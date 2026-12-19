// QC — TRIPS K1.2 รอบ b2 (เบา) · จอค่าตั้งตั๋ว B6 (ภาพ ledger/design-trips/26-ticket-shop-settings* · ใบ K1.2-current §8.4.1 แถว b2 · มติรอบ 3 Q4 Q5 Q6 Q7)
// ชุดของผู้สร้าง (≤ 15 ข้อ · แบบ qc-trips-l1.3b) — N = ไม่ใช้เบราว์เซอร์ (ไฟล์/ทะเบียน + บริการค่าตั้งบนฐาน QC) · B = เซิร์ฟเวอร์จริง (--base) · E ปิดท้าย
//   ไม่มี --base ⇒ ข้อ B ข้าม · --shots <dir> = ภาพ 360/1024/1440 (เจ้าของ ชั้นทั้งร้าน · พนักงานไม่มีสิทธิ์เงิน · ชั้นอีเวนต์)
// 🔴 ร้านชั่วคราว slug `trips-k12b2-*` ลบใน finally + กวาดค้างตอนเริ่ม · ไม่ยิงเครือข่ายออก (นอกจาก --base 127.0.0.1)
// 🔴 ค่าที่คาดอ่านจากบริการกลาง (loadSettingsForm · resolveSettings · setSettings) — ไม่คิดเอง
// เบราว์เซอร์: puppeteer-core จาก /root/dive3d
// รัน: bash scripts/iso.sh bash scripts/qc-trips.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-trips-k1.2b2.mts [--base http://127.0.0.1:<port>] [--shots <dir>] [--ids N-1,B-2]
//
// ═══ สัญญา data-testid (จอ b2) ═══
// ticket-settings [data-scope=UNIT|PRODUCT] · ticket-settings-tabs · ticket-settings-nav · ticket-settings-nav-item [data-group] · ticket-settings-summary [data-differs]
// ticket-settings-scope (select ชั้น) · ticket-settings-legend · ticket-settings-history(-list)
// ticket-settings-group [data-group] · ticket-settings-edit [data-group] · ticket-settings-readonly · ticket-settings-editor [data-group] · ticket-settings-close
// ticket-settings-row [data-key data-editable data-masked data-differs data-own] (ป้าย [data-badge=default|adjusted|eventOwn|perEvent|review|ownerOnly|notInEffect]) · ticket-settings-value · ticket-settings-locked
// ticket-settings-note [data-key data-tone=legal|info] · ticket-settings-forbidden
// ช่องในฟอร์มกลาง: id="f-<key>" (SettingsForm)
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

const LABEL = "qc-trips-k1.2b2";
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
const rid = (p: string) => `k12b2${p}${hex(5)}`;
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
const SCREEN_DIR = "src/app/app/u/[unitSlug]/ticket/settings";
const SCREEN_FILES = [...walk(SCREEN_DIR), ...walk("src/components/ticket").filter((f) => /\/settings/.test(f))].filter((f) => /\.(tsx?)$/.test(f));
const ALLOWED = [/^src\/app\/app\/u\/\[unitSlug\]\/ticket\/settings\//, /^src\/components\/ticket\/settings/, /^scripts\/qc-trips-k1\.2b2\.mts$/, /^ledger\/wo-notes\/trips-K1\.2b2\.md$/];
const BASE_SHA = "532f12fec";
const CORE_CMDS = ["createOrder", "markPaid", "cancelOrder", "checkIn", "setChannelQuota", "createEvent", "addTicketType", "updateTicketType", "setEventStatus", "archiveEvent", "deactivateTicketType"];
const MONEY_KEYS = ["ticket.sell.holdMinutes", "ticket.sell.cutoffMinutes", "ticket.sell.orderPrefix", "ticket.sell.openDatedEnabled", "ticket.cancel.refund", "ticket.cancel.venueCancelRefundPct", "ticket.agent.batch"];
const OWNER_KEYS = ["ticket.tax.vatMode", "ticket.tax.invoiceForm", "ticket.tax.resellerBase", "ticket.pdpa.buyerRetentionDays"];

let BR: Any = null;
let exit = 1;
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 6 });
pool.on("error", () => undefined);
const q = async <T extends pg.QueryResultRow = Rec>(sql: string, p: unknown[] = []) => (await pool.query<T>(sql, p)).rows;
const n1 = async (sql: string, p: unknown[] = []) => Number(R((await q(sql, p))[0]).n ?? -1);
const SLUG = "trips-k12b2-", EMAIL = "trips-k12b2-";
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
  const SET = R(await import("@/lib/core/settings"));
  const FORM = R(await import("@/lib/core/settings/form"));
  const TDEF = R(await import("@/lib/core/settings/defs/ticket"));
  const NOTES = R(await import("../src/app/app/u/[unitSlug]/ticket/settings/ticket-settings-notes"));
  const KEYS = (TDEF.TICKET_SETTING_KEYS ?? []) as string[];

  // ═══════════════ N: ไม่ใช้เบราว์เซอร์ ═══════════════
  console.log("\n── N: ทะเบียน · ไฟล์ · บริการ ──");
  await st("N-1", "ทุกคีย์ของทะเบียนตั๋ว (17) แสดงที่ชั้นทั้งร้าน: chain มี UNIT · ไม่ซ่อน · unitTypes มี TICKET · หมวดอยู่ใน GROUP_ORDER ของจอ · ป้าย \"ยังไม่มีผล\"/กล่องคำเตือนอ้างคีย์ที่มีจริง", () => {
    eq(KEYS.length, 19, "จำนวนคีย์ทะเบียน"); // ORACLE-EDIT K1.3 a1 (ผู้คุมอนุมัติ): 17 → 19 (+ticket.sell.onlineEnabled +ticket.sell.slipEnabled) ok(KEYS.includes("ticket.sell.openDatedEnabled"), "สวิตช์ ⚖️");
    const listDefs = SET.listDefs as AnyFn; ok(typeof listDefs === "function", "ไม่มี listDefs");
    const defs = A(listDefs("ticket")); eq(defs.map((d) => d.key).sort(), [...KEYS].sort(), "listDefs");
    const order = NOTES.GROUP_ORDER as string[]; const bad: string[] = [];
    for (const d of defs) { if (!((d.chain ?? []) as string[]).includes("UNIT")) bad.push(`${d.key}:noUNIT`); if (d.hiddenUntil) bad.push(`${d.key}:hidden`); if (!((d.unitTypes ?? []) as string[]).includes("TICKET")) bad.push(`${d.key}:unitType`); if (!order.includes(String(d.group))) bad.push(`${d.key}:group`); }
    eq(bad, [], "คีย์ที่จะไม่แสดง");
    const ref = [...Object.keys(R(NOTES.NOT_IN_EFFECT)), ...Object.keys(R(NOTES.FIELD_NOTES))].filter((k) => !KEYS.includes(k)); eq(ref, [], "คีย์ในรายการคงที่ที่ทะเบียนไม่มี");
  });
  await st("N-2", "D11 รายการคงที่ยังจริง: คีย์ที่ติดป้าย \"ยังไม่มีผล\" ไม่มีผู้อ่านใน src/lib/modules/** (นอกทะเบียน/snapshot) · K7 vatMode มีกล่อง \"ยังไม่มีผลกับใบเสร็จ\" · K12 ไม่ติดป้าย", () => {
    const files = walk("src/lib/modules").filter((f) => /\.tsx?$/.test(f) && !/snapshot\.ts$/.test(f));
    const hits: string[] = [];
    // ORACLE-EDIT K1.3 a1 (ผู้คุมอนุมัติ · ทางเลือก ก): ยกเว้นเฉพาะคู่ (public-buy.ts, ticket.change.session) — อ่านเพื่อแสดงนโยบายให้ลูกค้าเท่านั้น · ป้าย "ยังไม่มีผล" ยังจริง (เปลี่ยนรอบทำไม่ได้จน K1.4)
    const DISPLAY_ONLY = new Set(["ticket.change.session@src/lib/modules/ticket/public-buy.ts"]); // ORACLE-EDIT K1.3 a1
    for (const k of Object.keys(R(NOTES.NOT_IN_EFFECT))) for (const f of files) if (read(f).includes(`"${k}"`) && !DISPLAY_ONLY.has(`${k}@${f}`)) hits.push(`${k}@${f}`);
    eq(hits, [], "มีผู้อ่านแล้ว (ถอดป้ายออก)");
    ok(R(R(NOTES.FIELD_NOTES)["ticket.tax.vatMode"]).title === "ยังไม่มีผลกับใบเสร็จ", "กล่อง K7");
    ok(!("ticket.scan.duplicate" in R(NOTES.NOT_IN_EFFECT)) && !("ticket.channel.quotaPct" in R(NOTES.NOT_IN_EFFECT)), "K11/K12 ไม่ติดป้าย");
  });
  await st("N-3", "ขอบเขตไฟล์: ทุกไฟล์ที่เปลี่ยนจากฐาน (รวมที่ยังไม่ commit) อยู่ใน ticket/settings/** · components/ticket/settings* · ชุดตรวจนี้ · wo-notes · ไม่แตะไฟล์ต้องห้าม", () => {
    const base = execFileSync("git", ["merge-base", "HEAD", BASE_SHA], { cwd: ROOT }).toString().trim();
    const changed = execFileSync("git", ["diff", "--name-only", base], { cwd: ROOT }).toString().split("\n").filter(Boolean);
    const untracked = execFileSync("git", ["ls-files", "--others", "--exclude-standard", "--", "src", "scripts", "ledger", "prisma"], { cwd: ROOT }).toString().split("\n").filter(Boolean);
    const out = [...new Set([...changed, ...untracked])].filter((f) => !ALLOWED.some((re) => re.test(f)));
    eq(out, [], "ไฟล์นอกขอบเขต");
    ok(SCREEN_FILES.some((f) => f.endsWith("ticket/settings/page.tsx")), "ไม่มีหน้า ticket/settings/page.tsx");
  });
  await st("N-4", "โค้ดจอ: ไม่เรียกคำสั่งแกนของตั๋ว · ใช้ loadSettingsForm + saveSettingsAction/resetSettingAction กลาง + ตัวอ่าน a2v loadTicketListVM · ผู้กระทำจาก session (auth.user.id / auth.active) ไม่มี actorUserId จากฟอร์ม · ไม่ import prisma/service ของตั๋ว · ไม่มีชื่อแพลตฟอร์มบนจอ", () => {
    const re = new RegExp(`\\b(${CORE_CMDS.join("|")})\\(`, "g"); const hits: string[] = [];
    for (const f of SCREEN_FILES) for (const m of read(f).matchAll(re)) hits.push(`${f}:${m[1]}`);
    eq(hits, [], "คำสั่งแกน");
    const page = stripComments(read(`${SCREEN_DIR}/page.tsx`));
    ok(/loadSettingsForm\(/.test(page) && /saveSettingsAction/.test(page) && /resetSettingAction/.test(page) && /@\/lib\/core\/settings\/actions/.test(page), "ตัวอ่าน/ตัวเขียนกลาง");
    ok(/loadTicketListVM\(/.test(page) && /actorUserId:\s*auth\.user\.id/.test(page) && /userId:\s*auth\.active\.userId/.test(page), "ผู้กระทำจาก session");
    const all = SCREEN_FILES.map((f) => stripComments(read(f))).join("\n");
    ok(!/formData|actorUserId:\s*(?![\s]|auth\.)/.test(all), "รับผู้กระทำจาก client"); ok(!/@\/lib\/core\/db|modules\/ticket\/service|modules\/ticket\/sessions/.test(all), "import ตรงถึงฐาน/แกน");
    ok(!/\bshark\b|SHARK|Shark/.test(all.replace(/data-testid="[^"]*"/g, "")), "ชื่อแพลตฟอร์ม");
  });

  // ═══════════════ F ฟิกซ์เจอร์ + บริการ ═══════════════
  console.log("\n── F: ฟิกซ์เจอร์ + บริการค่าตั้ง ──");
  type World = { tA: string; uA: string; slug: string; U: Record<string, string>; ev: string; ev2: string };
  let W: World | null = null; let worldErr = "";
  const ACT = (w: World, who: string): Rec => who === "own" ? { role: "OWNER", unitAccess: ["*"], permissions: {}, userId: w.U.own } : { role: "STAFF", unitAccess: [w.uA], permissions: { "ticket.settings.edit": true, "ticket.order.create": true }, userId: w.U[who] };
  const buildWorld = async (): Promise<World> => {
    const tA = rid("tA"), uA = rid("uA"), slug = `${SLUG}a-${STAMP}`;
    await ins("Tenant", { id: tA, name: "อควาเรียมอันดามัน (QC b2)", slug: `${SLUG}${STAMP}`, updatedAt: new Date() }); tenantIds.push(tA);
    await ins("BusinessUnit", { id: uA, tenantId: tA, type: "TICKET", name: "อควาเรียมอันดามัน", slug, settings: "{}", updatedAt: new Date() });
    const U: Record<string, string> = {};
    for (const [tag, role, perms] of [["own", "OWNER", {}], ["staff", "STAFF", { "ticket.settings.edit": true, "ticket.order.create": true }]] as const) {
      const id = rid(`u${tag}`); U[tag] = id;
      await ins("User", { id, email: `${EMAIL}${tag}-${STAMP}@qc.local`, name: `ผู้ทดสอบ ${tag}`, updatedAt: new Date() });
      await ins("Membership", { id: rid("mb"), userId: id, tenantId: tA, role, unitAccess: JSON.stringify(role === "OWNER" ? ["*"] : [uA]), permissions: JSON.stringify(perms), acceptedAt: new Date(), updatedAt: new Date() });
    }
    const svc = R(await import("@/lib/modules/ticket/service"));
    const start = new Date(Date.now() + 3 * 86_400_000);
    const mk = async (name: string) => String(R(await (svc.createEvent as AnyFn)({ tenantId: tA, unitId: uA }, { name, venue: "อาคารหลัก", startAt: start, endAt: new Date(start.getTime() + 3_600_000) })).id);
    const ev = await mk("อควาเรียมรอบชมปกติ"), ev2 = await mk("โชว์ให้อาหารฉลาม");
    const w: World = { tA, uA, slug, U, ev, ev2 };
    const own = ACT(w, "own"), ctx = { tenantId: tA };
    const ap = R(await (SET.applyTemplate as AnyFn)(own, ctx, { unitId: uA, domain: "ticket", templateKey: "ATTRACTION", overwrite: "KEEP_CUSTOM" })); ok(ap.ok === true, `applyTemplate ${fmt(ap)}`);
    const s1 = R(await (SET.setSettings as AnyFn)(own, ctx, [{ key: "ticket.channel.quotaPct", scope: "UNIT", scopeId: uA, value: { WEB: null, COUNTER: 25, AGENT_PORTAL: 10, OTA: null } }], { ackLegalWarn: true })); ok(s1.ok === true, `K11 ${fmt(s1)}`);
    return w;
  };
  const world = (): World => { if (!W) throw new SkipErr(`ไม่มีฟิกซ์เจอร์${worldErr ? ` (${worldErr})` : ""}`); return W; };
  const resolve = async (w: World, key: string, eventId?: string) => R(R(await (SET.resolveSettings as AnyFn)({ tenantId: w.tA }, [key], eventId ? { unitId: w.uA, productId: eventId } : { unitId: w.uA }))[key]).value;
  const form = async (w: World, who: string, eventId?: string) => R(await (FORM.loadSettingsForm as AnyFn)(ACT(w, who), { tenantId: w.tA }, { domains: ["ticket"], unitType: "TICKET", unitId: w.uA, ...(eventId ? { scope: "PRODUCT", scopeId: eventId } : { scope: "UNIT" }) }));
  const fieldsOf = (m: Rec) => A(m.groups).flatMap((g) => A(g.fields));
  try { W = await buildWorld(); } catch (e) { worldErr = errMsg(e); console.log(`  ⚠️ ฟิกซ์เจอร์: ${worldErr}`); }

  await st("N-5", "บริการ (ชั้นทั้งร้าน): เจ้าของเห็น 17 ช่องแก้ได้ทุกช่อง · พนักงานไม่มีสิทธิ์เงิน: ช่องเงิน 7 ช่อง (รวมสวิตช์ ⚖️) + ภาษี/PDPA ล็อกพร้อมเหตุ · PDPA ซ่อนค่า · ส่งคำขอแก้ตรง (setSettings) ถูกปฏิเสธ PERMISSION ไม่เขียนแถว", async () => {
    const w = world();
    const fo = fieldsOf(await form(w, "own")); eq(fo.map((f) => f.key).sort(), [...KEYS].sort(), "ช่องเจ้าของ"); eq(fo.filter((f) => f.editable !== true).map((f) => f.key), [], "เจ้าของแก้ไม่ได้");
    const fs = fieldsOf(await form(w, "staff")); const byK = new Map(fs.map((f) => [String(f.key), f]));
    eq([...MONEY_KEYS, ...OWNER_KEYS].filter((k) => byK.get(k)?.editable !== false || !String(byK.get(k)?.lockedReasonTh ?? "").trim()), [], "ช่องที่ต้องล็อก+เหตุ");
    eq([byK.get("ticket.pdpa.buyerRetentionDays")?.masked, byK.get("ticket.pdpa.buyerRetentionDays")?.value], [true, null], "PDPA ซ่อน");
    eq(byK.get("ticket.types")?.editable, true, "ช่องไม่ใช่เงินแก้ได้");
    const before = await n1(`SELECT count(*)::int n FROM "SettingValue" WHERE "tenantId" = $1 AND key = 'ticket.sell.openDatedEnabled'`, [w.tA]);
    for (const [key, value] of [["ticket.sell.openDatedEnabled", true], ["ticket.sell.holdMinutes", 30]] as const) {
      const r = R(await (SET.setSettings as AnyFn)(ACT(w, "staff"), { tenantId: w.tA }, [{ key, scope: "UNIT", scopeId: w.uA, value }], { ackLegalWarn: true }));
      eq([r.ok, r.code], [false, "PERMISSION"], `ปฏิเสธ ${key}`);
    }
    eq(await n1(`SELECT count(*)::int n FROM "SettingValue" WHERE "tenantId" = $1 AND key = 'ticket.sell.openDatedEnabled'`, [w.tA]), before, "ไม่เขียนแถว");
    eq(await resolve(w, "ticket.sell.openDatedEnabled"), false, "สวิตช์ยังปิด");
  });
  await st("N-6", "X4 อักษรนำ \"TO\" ถูกบริการปฏิเสธ VALIDATION ที่คีย์ ticket.sell.orderPrefix พร้อมข้อความไทยอ่านรู้เรื่อง · จอมีคำอธิบาย TO (Q4) · D12 ชั้นรายอีเวนต์: loadSettingsForm(PRODUCT, eventId) ไม่ null และมีเฉพาะคีย์ที่ chain มี PRODUCT · อีเวนต์ข้ามหน่วย ⇒ null", async () => {
    const w = world();
    const r = R(await (SET.setSettings as AnyFn)(ACT(w, "own"), { tenantId: w.tA }, [{ key: "ticket.sell.orderPrefix", scope: "UNIT", scopeId: w.uA, value: "TO" }], {}));
    eq([r.ok, r.code], [false, "VALIDATION"], "TO"); const iss = A(r.issues)[0] ?? {}; eq(iss.key, "ticket.sell.orderPrefix", "คีย์ของข้อผิด"); ok(/[ก-๛]/.test(String(iss.messageTh)) && String(iss.messageTh).length > 10, `ข้อความ: ${fmt(iss)}`);
    eq(await resolve(w, "ticket.sell.orderPrefix"), "TK", "ค่าไม่เปลี่ยน");
    ok(/TO/.test(String(R(R(NOTES.FIELD_NOTES)["ticket.sell.orderPrefix"]).body)), "คำอธิบาย TO");
    const m = await form(w, "own", w.ev); ok(m.scope === "PRODUCT", `D12 ${fmt(m)}`);
    const want = A((SET.listDefs as AnyFn)("ticket")).filter((d) => (d.chain as string[]).includes("PRODUCT")).map((d) => String(d.key)).sort();
    eq(fieldsOf(m).map((f) => String(f.key)).sort(), want, "ช่องชั้นอีเวนต์");
    const other = await (FORM.loadSettingsForm as AnyFn)(ACT(w, "own"), { tenantId: w.tA }, { domains: ["ticket"], unitType: "TICKET", unitId: w.uA, scope: "PRODUCT", scopeId: "nope-event" }); eq(other, null, "อีเวนต์ไม่มีจริง");
  });

  // ═══════════════ B เบราว์เซอร์ ═══════════════
  const browserOk = !!BASE;
  const sess = async (w: World, who: string) => {
    const token = `k12b2${randomBytes(24).toString("base64url")}`;
    await ins("Session", { id: rid("se"), userId: w.U[who], tokenHash: sha256hex(token), userAgent: "k12b2qc", idleExpiresAt: new Date(Date.now() + 2 * 3_600_000), expiresAt: new Date(Date.now() + 2 * 3_600_000) });
    return [{ name: "shark_session", value: token }, { name: "shark_tenant", value: w.tA }, { name: "LOCALE", value: "th" }];
  };
  const exe = (() => { const d = join(process.env.HOME ?? "/root", ".cache/ms-playwright"); try { const c = readdirSync(d).filter((x) => x.startsWith("chromium-")).map((x) => join(d, x, "chrome-linux/chrome")).find((p) => existsSync(p)); if (c) return c; } catch { /* */ } return existsSync("/usr/bin/google-chrome") ? "/usr/bin/google-chrome" : "/usr/bin/chromium-browser"; })();
  const browser = async () => (BR ??= await (createRequire(import.meta.url)("/root/dive3d/node_modules/puppeteer-core") as Any).launch({ executablePath: exe, headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu"] }));
  const page = async (w: World, o: { w?: number; who?: string } = {}): Promise<Any> => {
    const b = await browser(); const c = await b.createBrowserContext(); const p = await c.newPage();
    await p.setViewport({ width: o.w ?? 1440, height: 900, deviceScaleFactor: 1 });
    const ck = (await sess(w, o.who ?? "own")).map((x) => ({ ...x, domain: "127.0.0.1", path: "/" }));
    if (typeof c.setCookie === "function") await c.setCookie(...ck); else await p.setCookie(...ck);
    p.setDefaultTimeout(45_000); const logs: string[] = []; p.on("pageerror", (e: Error) => logs.push(errMsg(e))); (p as Rec).__logs = logs; (p as Rec).__ctx = c;
    return p;
  };
  const close = async (p: Any) => { const logs = (p.__logs ?? []) as string[]; if (logs.length) console.log(`     ↳ pageerror: ${logs.slice(0, 3).join(" | ")}`); await p.__ctx.close().catch(() => undefined); };
  const tid = (k: string) => `[data-testid="${k}"]`;
  const fid = (key: string) => `[id="f-${key}"]`;
  const go = async (p: Any, url: string) => { await p.goto(`${BASE}${url}`, { waitUntil: "networkidle0" }); };
  const txt = async (p: Any, sel: string) => String(await p.$eval(sel, (e: Any) => e.innerText)).replace(/\s+/g, " ");
  const count = async (p: Any, sel: string) => Number((await p.$$(sel)).length);
  const attrs = async (p: Any, sel: string, names: string[]) => p.$$eval(sel, (es: Any[], ns: string[]) => es.map((e) => Object.fromEntries(ns.map((n) => [n, e.getAttribute(`data-${n}`)]))), names) as Promise<Rec[]>;
  const setVal = async (p: Any, sel: string, v: string) => { const h = await p.$(sel); ok(h, `ไม่มี ${sel}`); await h.evaluate((el: Any, val: string) => { (Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value") as Any).set.call(el, val); el.dispatchEvent(new Event("input", { bubbles: true })); el.dispatchEvent(new Event("change", { bubbles: true })); }, v); };
  const click = async (p: Any, sel: string) => { const h = await p.$(sel); ok(h, `ไม่มี ${sel}`); await h.click(); };
  const clickText = async (p: Any, scope: string, text: string) => { const ok2 = await p.$$eval(`${scope} button`, (bs: Any[], t: string) => { const b = bs.find((x) => x.innerText.trim() === t && !x.disabled); if (b) { b.click(); return true; } return false; }, text); ok(ok2, `ไม่มีปุ่ม "${text}" ที่กดได้ใน ${scope}`); };
  const until = async <T,>(fn: () => Promise<T>, pred: (v: T) => boolean, what: string, ms = 25_000): Promise<T> => { const t0 = Date.now(); let v = await fn(); while (!pred(v) && Date.now() - t0 < ms) { await sleep(300); v = await fn(); } if (!pred(v)) throw new AssertFail(`${what}: ${fmt(v)}`); return v; };
  const overflowOf = async (p: Any) => p.evaluate(() => { const Wd = document.documentElement.clientWidth; return [...document.querySelectorAll("body *")].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.right > Wd + 1 && getComputedStyle(e).position !== "fixed" && !e.closest("[class*='overflow-x-auto'],[class*='overflow-auto'],[class*='overflow-hidden']"); }).length; }) as Promise<number>;
  const overflowSample = async (p: Any) => p.evaluate(() => { const Wd = document.documentElement.clientWidth; return [...document.querySelectorAll("body *")].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.right > Wd + 1 && getComputedStyle(e).position !== "fixed" && !e.closest("[class*='overflow-x-auto'],[class*='overflow-auto'],[class*='overflow-hidden']"); }).slice(-3).map((e) => `${e.tagName.toLowerCase()}[${Math.round(e.getBoundingClientRect().right)}] ${String((e as HTMLElement).innerText ?? "").slice(0, 40)}`).join(" | "); }) as Promise<string>;
  const URL_ = (w: World, qs = "") => `/app/u/${w.slug}/ticket/settings${qs}`;
  const need = () => { if (!browserOk) throw new SkipErr("ไม่มี --base"); return world(); };

  console.log("\n── B: จอบนเบราว์เซอร์ ──");
  await st("B-1", "#1 เจ้าของ ชั้นทั้งร้าน: แท็บ อีเวนต์/เช็กอิน/ค่าตั้งตั๋ว · 17 แถวตรงฟอร์มกลาง (ลำดับคีย์ครบ) แก้ได้ทุกแถว · สรุป \"ปรับจากแม่แบบ n ข้อ\" = differsCount · ป้าย \"ยังไม่มีผล\" = รายการคงที่ · คำเตือน ⚖️ สวิตช์ไม่ระบุวัน (หมดอายุไม่คืนเงิน · นับจากวันซื้อ · ที่ปรึกษากฎหมาย) · กล่อง K7 · ไม่มีชื่อแพลตฟอร์ม", async () => {
    const w = need(); const m = await form(w, "own"); const p = await page(w);
    try {
      await go(p, URL_(w)); await p.waitForSelector(tid("ticket-settings"));
      eq(await p.$eval(tid("ticket-settings"), (e: Any) => e.getAttribute("data-scope")), "UNIT", "scope");
      const tabs = await txt(p, tid("ticket-settings-tabs")); for (const t of ["อีเวนต์", "เช็กอิน", "ค่าตั้งตั๋ว"]) ok(tabs.includes(t), `แท็บ ${t}`);
      const rows = await attrs(p, tid("ticket-settings-row"), ["key", "editable"]);
      eq(rows.map((r) => r.key).sort(), [...KEYS].sort(), "แถว"); eq(rows.filter((r) => r.editable !== "1").map((r) => r.key), [], "แก้ไม่ได้");
      eq(await p.$eval(tid("ticket-settings-summary"), (e: Any) => e.getAttribute("data-differs")), String(m.differsCount), "differsCount"); ok(Number(m.differsCount) >= 1, "ฟิกซ์เจอร์ปรับ K11");
      const nie = await p.$$eval(`${tid("ticket-settings-row")}:has([data-badge="notInEffect"])`, (es: Any[]) => es.map((e) => e.getAttribute("data-key")));
      eq([...nie].sort(), Object.keys(R(NOTES.NOT_IN_EFFECT)).sort(), "ป้ายยังไม่มีผล");
      const od = await txt(p, `${tid("ticket-settings-note")}[data-key="ticket.sell.openDatedEnabled"]`);
      for (const s of ["ไม่คืนเงิน", "วันซื้อ", "ที่ปรึกษากฎหมาย"]) ok(od.includes(s), `คำเตือนสวิตช์: ${s}`);
      ok((await txt(p, `${tid("ticket-settings-note")}[data-key="ticket.tax.vatMode"]`)).includes("ยังไม่มีผลกับใบเสร็จ"), "กล่อง K7");
      ok((await txt(p, `${tid("ticket-settings-row")}[data-key="ticket.sell.orderPrefix"]`)).includes("TO"), "คำอธิบาย TO");
      ok(!/\bshark\b|shark\.in\.th/i.test(await txt(p, tid("ticket-settings"))), "ชื่อแพลตฟอร์มบนจอ");
    } finally { await close(p); }
  });
  await st("B-2", "เจ้าของแก้ → บันทึก ผ่านฟอร์มกลาง: ถือตั๋ว 10 → 15 นาที ⇒ ค่าที่อ่านกลับจากบริการ = 15 และจอแสดง 15 · อักษรนำ \"TO\" ⇒ ข้อความผิดภาษาไทยในฟอร์ม · ค่าไม่เปลี่ยน", async () => {
    const w = need(); const p = await page(w);
    try {
      await go(p, URL_(w)); await click(p, `${tid("ticket-settings-edit")}[data-group="sell"]`); await p.waitForSelector(`${tid("ticket-settings-editor")}[data-group="sell"] ${fid("ticket.sell.holdMinutes")}`);
      await setVal(p, fid("ticket.sell.holdMinutes"), "15"); await clickText(p, tid("ticket-settings-editor"), "บันทึก");
      await until(() => resolve(w, "ticket.sell.holdMinutes"), (v) => v === 15, "บริการอ่านกลับ");
      await until(async () => (await txt(p, tid("ticket-settings-editor"))).includes("บันทึกแล้ว"), (v) => v, "ข้อความบันทึกแล้ว");
      await click(p, tid("ticket-settings-close")); await p.waitForSelector(`${tid("ticket-settings-row")}[data-key="ticket.sell.holdMinutes"]`);
      ok((await txt(p, `${tid("ticket-settings-row")}[data-key="ticket.sell.holdMinutes"] ${tid("ticket-settings-value")}`)).includes("15"), "จอแสดง 15");
      await click(p, `${tid("ticket-settings-edit")}[data-group="sell"]`); await p.waitForSelector(fid("ticket.sell.orderPrefix"));
      await setVal(p, fid("ticket.sell.orderPrefix"), "TO"); await clickText(p, tid("ticket-settings-editor"), "บันทึก");
      const ed = await until(async () => txt(p, tid("ticket-settings-editor")), (t) => /นอกช่วง|ใช้กับเลขเอกสาร|ไม่ถูกต้อง|ไม่สำเร็จ/.test(t), "ข้อความผิดของ TO");
      ok(/[ก-๛]/.test(ed), "ข้อความไทย"); eq(await resolve(w, "ticket.sell.orderPrefix"), "TK", "ค่าไม่เปลี่ยน");
    } finally { await close(p); }
  });
  await st("B-3", "#2 พนักงานไม่มีสิทธิ์เงิน: หมวด การขาย/ยกเลิก/เอเจนซี่/ภาษี = \"ดูอย่างเดียว\" ไม่มีปุ่มแก้ · แถวเงิน+ภาษี+PDPA data-editable=0 พร้อมเหตุ 🔒 · PDPA ค่า \"ซ่อนไว้\" · สวิตช์ ⚖️ ล็อก + คำเตือนยังแสดง · หมวดที่ไม่ใช่เงิน (ประเภทตั๋ว) แก้ได้", async () => {
    const w = need(); const p = await page(w, { who: "staff" });
    try {
      await go(p, URL_(w)); await p.waitForSelector(tid("ticket-settings"));
      for (const g of ["sell", "cancel", "agent", "tax", "pdpa"]) { eq(await count(p, `${tid("ticket-settings-edit")}[data-group="${g}"]`), 0, `ปุ่มแก้ ${g}`); eq(await count(p, `${tid("ticket-settings-group")}[data-group="${g}"] ${tid("ticket-settings-readonly")}`), 1, `ดูอย่างเดียว ${g}`); }
      eq(await count(p, `${tid("ticket-settings-edit")}[data-group="types"]`), 1, "ประเภทตั๋วแก้ได้");
      const rows = await attrs(p, tid("ticket-settings-row"), ["key", "editable", "masked"]); const byK = new Map(rows.map((r) => [String(r.key), r]));
      eq([...MONEY_KEYS, ...OWNER_KEYS].filter((k) => byK.get(k)?.editable !== "0"), [], "แถวที่ต้องล็อก");
      for (const k of [...MONEY_KEYS, ...OWNER_KEYS]) ok(await count(p, `${tid("ticket-settings-row")}[data-key="${k}"] ${tid("ticket-settings-locked")}`) === 1, `เหตุล็อก ${k}`);
      eq(byK.get("ticket.pdpa.buyerRetentionDays")?.masked, "1", "PDPA masked"); ok((await txt(p, `${tid("ticket-settings-row")}[data-key="ticket.pdpa.buyerRetentionDays"] ${tid("ticket-settings-value")}`)).includes("ซ่อนไว้"), "ซ่อนไว้");
      ok(!(await txt(p, `${tid("ticket-settings-row")}[data-key="ticket.pdpa.buyerRetentionDays"]`)).includes("365"), "ค่า PDPA หลุด");
      eq(await count(p, `${tid("ticket-settings-note")}[data-key="ticket.sell.openDatedEnabled"]`), 1, "คำเตือนสวิตช์");
    } finally { await close(p); }
  });
  await st("B-4", "#3 ชั้นรายอีเวนต์ (?scope=PRODUCT&id=): เลือกจากตัวเลือกชั้น · แถว = คีย์ที่ตั้งรายอีเวนต์ได้เท่านั้น · แก้ปิดขายก่อนรอบ 15 นาทีที่อีเวนต์ ⇒ บริการอ่านกลับรายอีเวนต์ 15 ชั้นทั้งร้านยังเดิม อีเวนต์อื่นไม่เปลี่ยน · แถวขึ้น \"ตั้งที่อีเวนต์นี้\" + \"ทั้งร้าน: …\" · อีเวนต์ไม่มีจริง ⇒ 404", async () => {
    const w = need(); const unitBefore = await resolve(w, "ticket.sell.cutoffMinutes"); const p = await page(w);
    try {
      await go(p, URL_(w)); await p.waitForSelector(tid("ticket-settings-scope"));
      await Promise.all([p.waitForNavigation({ waitUntil: "networkidle0" }), p.select(tid("ticket-settings-scope"), w.ev)]);
      await p.waitForSelector(`${tid("ticket-settings")}[data-scope="PRODUCT"]`);
      const want = A((SET.listDefs as AnyFn)("ticket")).filter((d) => (d.chain as string[]).includes("PRODUCT")).map((d) => String(d.key)).sort();
      eq((await attrs(p, tid("ticket-settings-row"), ["key"])).map((r) => String(r.key)).sort(), want, "แถวชั้นอีเวนต์");
      await click(p, tid("ticket-settings-edit")); await p.waitForSelector(fid("ticket.sell.cutoffMinutes"));
      await setVal(p, fid("ticket.sell.cutoffMinutes"), "15"); await clickText(p, tid("ticket-settings-editor"), "บันทึก");
      await until(() => resolve(w, "ticket.sell.cutoffMinutes", w.ev), (v) => v === 15, "อ่านกลับรายอีเวนต์");
      eq([await resolve(w, "ticket.sell.cutoffMinutes"), await resolve(w, "ticket.sell.cutoffMinutes", w.ev2)], [unitBefore, unitBefore], "ชั้นทั้งร้าน/อีเวนต์อื่นไม่เปลี่ยน");
      await click(p, tid("ticket-settings-close"));
      const row = await until(async () => txt(p, `${tid("ticket-settings-row")}[data-key="ticket.sell.cutoffMinutes"]`), (t) => t.includes("ตั้งที่อีเวนต์นี้"), "ป้ายตั้งที่อีเวนต์นี้");
      ok(row.includes("ทั้งร้าน:"), `บรรทัดทั้งร้าน: ${row}`);
      const res = await p.goto(`${BASE}${URL_(w, "?scope=PRODUCT&id=nope-event")}`, { waitUntil: "networkidle0" });
      eq(await count(p, tid("ticket-settings")), 0, "อีเวนต์ไม่มีจริงต้องไม่แสดงจอ"); ok(res?.status() === 404 || /404|ไม่พบ|not found/i.test(String(await p.$eval("body", (e: Any) => e.innerText))), `อีเวนต์ไม่มีจริง ⇒ ไม่พบ (status ${res?.status()})`);
    } finally { await close(p); }
  });
  await st("B-5", "ภาพ 360/1024/1440 (เจ้าของทั้งร้าน · พนักงานไม่มีสิทธิ์เงิน · ชั้นอีเวนต์ · เปิดฟอร์มแก้หมวดการขาย) ไม่มีเลื่อนแนวนอน", async () => {
    const w = need(); const shots: { name: string; width: number; over: number }[] = [];
    const shoot = async (name: string, url: string, o: { who?: string; act?: (p: Any) => Promise<void> } = {}) => {
      for (const width of [1440, 1024, 360]) {
        const p = await page(w, { w: width, who: o.who });
        try { await go(p, url); await p.waitForSelector(tid("ticket-settings")); if (o.act) { await o.act(p); await sleep(400); } const over = await overflowOf(p); shots.push({ name, width, over }); if (over) console.log(`     ↳ ล้น ${name}-${width}: ${await overflowSample(p)}`); if (SHOTS) { mkdirSync(SHOTS, { recursive: true }); await p.screenshot({ path: join(SHOTS, `${name}-${width}.png`), fullPage: true }); } }
        catch (e) { shots.push({ name, width, over: -1 }); console.log(`  ⚠️ ภาพ ${name}-${width}: ${errMsg(e)}`); } finally { await close(p); }
      }
    };
    await shoot("b6-01-owner", URL_(w)); await shoot("b6-02-staff", URL_(w), { who: "staff" }); await shoot("b6-03-event", URL_(w, `?scope=PRODUCT&id=${w.ev}`));
    await shoot("b6-04-edit-sell", URL_(w), { act: async (p) => { await click(p, `${tid("ticket-settings-edit")}[data-group="sell"]`); await p.waitForSelector(tid("ticket-settings-editor")); } });
    // ภาพ viewport 1440×900 ขณะเลื่อนกลางฟอร์มแก้ (ไม่ใช่ fullPage) — ดูแถบบันทึก sticky ของฟอร์มกลางว่าทับช่องไหม (รายงานอย่างเดียว · ฟอร์มกลางห้ามแก้)
    { const p = await page(w, { w: 1440 });
      try {
        await go(p, URL_(w)); await click(p, `${tid("ticket-settings-edit")}[data-group="sell"]`); await p.waitForSelector(fid("ticket.sell.orderPrefix"));
        await p.$eval(fid("ticket.sell.orderPrefix"), (e: Any) => e.scrollIntoView({ block: "center" })); await sleep(400);
        const cover = await p.evaluate(() => { const bar = [...document.querySelectorAll("[data-testid='ticket-settings-editor'] div")].find((d) => getComputedStyle(d).position === "sticky"); if (!bar) return "ไม่พบแถบ sticky"; const b = bar.getBoundingClientRect(); const hit = [...document.querySelectorAll("[data-testid='ticket-settings-editor'] input, [data-testid='ticket-settings-editor'] button[role='switch'], [data-testid='ticket-settings-editor'] label")].filter((e) => !bar.contains(e)).filter((e) => { const r = e.getBoundingClientRect(); return r.height > 0 && r.bottom > b.top + 1 && r.top < b.bottom - 1; }); return `แถบ y=${Math.round(b.top)}–${Math.round(b.bottom)} · ช่องที่ทับ ${hit.length}${hit.length ? ` (${hit.map((e) => e.id || e.tagName).slice(0, 3).join(", ")})` : ""}`; });
        console.log(`     ↳ viewport แก้หมวดการขาย: ${cover}`);
        if (SHOTS) { mkdirSync(SHOTS, { recursive: true }); await p.screenshot({ path: join(SHOTS, "b6-04-edit-viewport-1440.png") }); }
      } finally { await close(p); } }
    eq(shots.filter((s) => s.over !== 0), [], "ภาพล้นแนวนอน/ถ่ายไม่ได้"); eq(shots.length, 12, "จำนวนภาพ");
  });

  // ═══════════════ E ปิดท้าย ═══════════════
  console.log("\n── E: ปิดท้าย ──");
  await st("E-1", "ลบร้านชั่วคราว ⇒ ไม่เหลือร้าน/ผู้ใช้/อีเวนต์/ค่าตั้งของชุด", async () => {
    if (!W) throw new SkipErr("ไม่ได้สร้างฟิกซ์เจอร์"); const t = W.tA;
    if (BR) { await BR.close().catch(() => undefined); BR = null; }
    await cleanup();
    eq([await n1(`SELECT count(*)::int n FROM "Tenant" WHERE slug LIKE $1`, [`${SLUG}%`]), await n1(`SELECT count(*)::int n FROM "TicketEvent" WHERE "tenantId" = $1`, [t]), await n1(`SELECT count(*)::int n FROM "SettingValue" WHERE "tenantId" = $1`, [t]), await n1(`SELECT count(*)::int n FROM "User" WHERE email LIKE $1`, [`${EMAIL}%`])], [0, 0, 0, 0], "ค้าง");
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
