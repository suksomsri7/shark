// QC — TRIPS K1.3 รอบ b2c (จอเล็กปิดใบ) = ช่องทางติดต่อร้านบนหน้าลูกค้า · หนี้จอร้านเดิม (ป้ายต้นทาง · จับคู่เงินโอน · เตือนก่อนรับเงิน) · ยกเลิกขณะมีสลิป · ข้อความค้าง
// ใบสั่ง: ledger/wo-notes/trips-K1.3b2c.md · มติ Q9 ท้าย design-trips/02b-ticket-slip.md · ตัวช่วย/ฟิกซ์เจอร์ยกจาก qc-trips-k1.3b2.mts
// กลุ่ม: N ข้อความ/ไฟล์ · S บริการอ่านช่องทางติดต่อ (จำนวน SQL · แยกร้าน) · C จอลูกค้า · B จอร้าน · E ปิดท้าย — สลิปสร้างเป็นแถวในฐาน ไม่มีการอัปรูปในชุดนี้
// รัน: bash scripts/iso.sh bash scripts/qc-trips.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-trips-k1.3b2c.mts --base http://127.0.0.1:3244 [--shots <dir>] [--ids C-1,B]
// testid ใหม่: ลูกค้า tb-contact · tb-contact-phone · tb-contact-line · ร้าน ticket-order-source[data-source=ONLINE|COUNTER|…] · ticket-order-match · ticket-orders-online-note · ticket-cancel-slip[data-state=WAITING|APPLYING] · ticket-cancel-slip-link · ticket-cancel-online
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash, randomBytes } from "node:crypto";
import { createRequire } from "node:module";
import { deflateSync } from "node:zlib";
import { isDeepStrictEqual } from "node:util";
import { AsyncLocalStorage } from "node:async_hooks";
import pg from "pg";
import { loadTripsQcEnv } from "./trips-qc-env.mjs";

const LABEL = "qc-trips-k1.3b2c";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
loadTripsQcEnv(LABEL);
// 🔴 ที่เก็บจำลอง: ทับ SHARK_BUNNY_* + ดัก fetch ในโปรเซสนี้ ก่อนโหลดโมดูลใด ๆ ของแอป
const FAKE = createRequire(import.meta.url)("./qc-fake-bunny.cjs") as { DIR: string };
const tmpDirs: string[] = [];
if (process.env.APP_ENV === "production" || process.env.VERCEL_ENV === "production") { console.error(`🔴 ${LABEL}: APP_ENV=production`); process.exit(4); }
(globalThis as Record<string, unknown>).AsyncLocalStorage ??= AsyncLocalStorage;
pg.defaults.parseInputDatesAsUTC = true;

type Rec = Record<string, unknown>;
type AnyFn = (...a: unknown[]) => unknown;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const cks: { id: string; ok: boolean; skip?: boolean; notBuilt?: boolean; knownRed?: boolean }[] = [];
class AssertFail extends Error {}
class SkipErr extends Error {}
class NotBuilt extends Error {}
/** พฤติกรรมที่รู้ว่ายังไม่ถูก รอมติ (อ้างเลข OQ) — ไม่นับเป็นผ่าน ไม่ทำให้ชุดล้ม · แก้แล้วข้อจะเขียวเอง */
class KnownRed extends Error {}
const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e)).replace(/\s+/g, " ").slice(0, 300);
const fmt = (v: unknown) => { try { return String(JSON.stringify(v)).slice(0, 400); } catch { return String(v); } };
const ok = (c: unknown, why: string) => { if (!c) throw new AssertFail(why); };
const eq = (a: unknown, b: unknown, what: string) => { if (!isDeepStrictEqual(a, b)) throw new AssertFail(`${what}: ได้ ${fmt(a)} ต้องเป็น ${fmt(b)}`); };
const R = (v: unknown): Rec => (v && typeof v === "object" && !Array.isArray(v) ? (v as Rec) : {});
const hex = (n = 4) => randomBytes(n).toString("hex");
const STAMP = `${Date.now().toString(36)}${hex(2)}`;
const rid = (p: string) => `k13c${p}${hex(5)}`;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const argOf = (k: string) => { const i = process.argv.indexOf(k); return i > 0 ? String(process.argv[i + 1] ?? "") : ""; };
const ONLY_IDS = argOf("--ids").split(",").filter(Boolean);
const st = async (id: string, name: string, fn: () => unknown) => {
  if (ONLY_IDS.length && !ONLY_IDS.some((x) => id === x || id.startsWith(`${x}-`)) && id !== "E-1") { cks.push({ id, ok: true, skip: true }); return; }
  try { await fn(); cks.push({ id, ok: true }); console.log(`  ✅ [${id}] ${name}`); }
  catch (e) {
    if (e instanceof SkipErr) { cks.push({ id, ok: true, skip: true }); console.log(`  ⏭️  [${id}] ${name} — ข้าม: ${e.message}`); return; }
    if (e instanceof KnownRed) { cks.push({ id, ok: true, knownRed: true }); console.log(`  🟥 [${id}] ${name} — แดงที่รู้จัก: ${e.message}`); return; }
    if (e instanceof NotBuilt) { cks.push({ id, ok: true, notBuilt: true }); console.log(`  🚧 [${id}] ${name} — ยังไม่สร้าง: ${e.message}`); return; }
    cks.push({ id, ok: false }); console.log(`  ❌ [${id}] ${name} — ${e instanceof AssertFail ? e.message : `throw: ${errMsg(e)} ${e instanceof Error ? String(e.stack).split("\n").slice(1, 3).join(" | ") : ""}`}`);
  }
};
const BASE = argOf("--base").replace(/\/$/, "");
if (BASE && !/^http:\/\/127\.0\.0\.1:\d+$/.test(BASE)) { console.error(`🔴 ${LABEL}: --base ต้องเป็น http://127.0.0.1:<port>`); process.exit(2); }
const SHOTS = argOf("--shots");
const read = (p: string) => readFileSync(join(ROOT, p), "utf8");
const walk = (dir: string): string[] => { const abs = join(ROOT, dir); if (!existsSync(abs)) return []; return readdirSync(abs).flatMap((x) => { const p = join(abs, x); return statSync(p).isDirectory() ? walk(relative(ROOT, p)) : [relative(ROOT, p)]; }); };
const stripComments = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/.*$/gm, "$1");

// ── ไฟล์ของรอบ b1 ──
const PAGE_DIR = "src/app/(store)/s/[tenantSlug]/[unitSlug]/ticket";
const NEW_PAGES = [`${PAGE_DIR}/page.tsx`, `${PAGE_DIR}/actions.ts`, `${PAGE_DIR}/_buy/req.ts`, `${PAGE_DIR}/e/[eventRef]/page.tsx`, `${PAGE_DIR}/checkout/page.tsx`, `${PAGE_DIR}/order/[code]/page.tsx`];
const SCREEN_FILES = [...NEW_PAGES, ...walk("src/components/ticket-buy").filter((f) => /\.tsx?$/.test(f))];

// ── ตัวนับคำสั่ง SQL ของแอป (แบบ k1.3a2) ──
let sqlCounting = false, sqlCount = 0;
{ const proto = (pg.Client as unknown as { prototype: Rec }).prototype; const orig = proto.query as AnyFn; proto.query = function (this: unknown, ...a: unknown[]) { if (sqlCounting) sqlCount++; return orig.apply(this, a); }; }
const countSql = async (fn: () => Promise<unknown>): Promise<number> => { sqlCount = 0; sqlCounting = true; try { await fn(); } finally { sqlCounting = false; } return sqlCount; };

let BR: Any = null;
let exit = 1;
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 6 });
pool.on("error", () => undefined);
const q = async <T extends pg.QueryResultRow = Rec>(sql: string, p: unknown[] = []) => (await pool.query<T>(sql, p)).rows;
const n1 = async (sql: string, p: unknown[] = []) => Number(R((await q(sql, p))[0]).n ?? -1);
const SLUG = "trips-k13b2c-", EMAIL = "trips-k13b2c-";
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

// ── ข้อความ ──
type Node = { [k: string]: Node | string };
const flat = (o: Node, p = ""): Record<string, string> => Object.fromEntries(Object.entries(o).flatMap(([k, v]) => (typeof v === "string" ? [[`${p}${k}`, v]] : Object.entries(flat(v, `${p}${k}.`)))));
const MSG = { th: flat(JSON.parse(read("src/messages/th/ticket.json")) as Node), en: flat(JSON.parse(read("src/messages/en/ticket.json")) as Node) };

try {
  await cleanup();
  // ═══════════════ F ฟิกซ์เจอร์ ═══════════════
  console.log("\n── F: ฟิกซ์เจอร์ ──");
  type Ev = { id: string; ref?: string; name: string; types: string[]; sessions: string[] };
  type World = { tA: string; uA: string; tSlug: string; uSlug: string; tB: string; uB: string; tSlugB: string; uSlugB: string; own: string; ownB: string; ev: Ev; evFull: Ev; evB: Ev; day: string; names: string[]; dual: string[] };
  let W: World | null = null; let worldErr = "";
  const SVC = R(await import("@/lib/modules/ticket/service"));
  const SES = R(await import("@/lib/modules/ticket/sessions"));
  const SET = R(await import("@/lib/core/settings"));
  const svc = (n: string) => { const f = SVC[n] ?? SES[n]; ok(typeof f === "function", `ไม่มี ${n}`); return f as AnyFn; };
  const TH = 7 * 3_600_000;
  const day1 = new Date(Date.now() + TH + 86_400_000).toISOString().slice(0, 10); // พรุ่งนี้ (วันไทย)
  const at = (hm: string) => new Date(Date.parse(`${day1}T${hm}:00+07:00`));
  const setSwitch = async (w: World, scope: "UNIT" | "PRODUCT", scopeId: string, value: boolean, tenantId = w.tA, own = w.own) => {
    const r = R(await (SET.setSettings as AnyFn)({ role: "OWNER", unitAccess: ["*"], permissions: {}, userId: own }, { tenantId }, [{ key: "ticket.sell.onlineEnabled", scope, scopeId, value }], { ackLegalWarn: true }));
    ok(r.ok === true, `สวิตช์ ${fmt(r)}`);
  };
  const mkEvent = async (tenantId: string, unitId: string, own: string, o: { name: string; nameEn: string; types: [string, string, number, number][]; slots: [string, number | null][]; venue: string }): Promise<Ev> => {
    const ctx = { tenantId, unitId };
    const ev = R(await svc("createEvent")(ctx, { name: o.name, venue: o.venue, startAt: at("10:00"), endAt: at("11:00") })); const id = String(ev.id);
    await pool.query(`UPDATE "TicketEvent" SET "nameEn" = $2 WHERE id = $1`, [id, o.nameEn]);
    const types: string[] = [];
    for (const [nm, en, price, quota] of o.types) { const t = String(R(await svc("addTicketType")(ctx, id, { name: nm, priceSatang: price, quota, description: nm === "เด็ก" ? "สูง 90–140 ซม." : undefined })).id); await pool.query(`UPDATE "TicketType" SET "nameEn" = $2 WHERE id = $1`, [t, en]); types.push(t); }
    if (o.slots.length) for (const [hm, cap] of o.slots) { const r = R(await svc("createSessions")({ tenantId, actorUserId: own }, { unitId, eventId: id, mode: "SLOTS", slots: [{ startsAt: at(hm).toISOString(), endsAt: new Date(at(hm).getTime() + 3_600_000).toISOString() }], capacity: cap })); ok(r.ok !== false, `createSessions ${hm} ${fmt(r)}`); }
    await svc("publishEvent")(ctx, id);
    const sessions = (await q<{ id: string }>(`SELECT id FROM "TicketSession" WHERE "eventId" = $1 ORDER BY "startsAt", id`, [id])).map((r) => r.id);
    return { id, name: o.name, types, sessions };
  };
  const buildWorld = async (): Promise<World> => {
    const tA = rid("tA"), uA = rid("uA"), tB = rid("tB"), uB = rid("uB");
    const tSlug = `${SLUG}${STAMP}`, uSlug = `aq-${STAMP}`, tSlugB = `${SLUG}b-${STAMP}`, uSlugB = `bq-${STAMP}`;
    await ins("Tenant", { id: tA, name: "อควาเรียมอันดามัน (QC b2c)", slug: tSlug, updatedAt: new Date() }); tenantIds.push(tA);
    await ins("Tenant", { id: tB, name: "ร้านอื่น (QC b2c)", slug: tSlugB, updatedAt: new Date() }); tenantIds.push(tB);
    await ins("BusinessUnit", { id: uA, tenantId: tA, type: "TICKET", name: "อควาเรียมอันดามัน", slug: uSlug, settings: "{}", updatedAt: new Date() });
    await ins("BusinessUnit", { id: uB, tenantId: tB, type: "TICKET", name: "พิพิธภัณฑ์ร้านอื่น", slug: uSlugB, settings: "{}", updatedAt: new Date() });
    const own = rid("uown"), ownB = rid("uownb");
    for (const [id, t, tag] of [[own, tA, "a"], [ownB, tB, "b"]] as const) {
      await ins("User", { id, email: `${EMAIL}${tag}-${STAMP}@qc.local`, name: `เจ้าของ ${tag}`, updatedAt: new Date() });
      await ins("Membership", { id: rid("mb"), userId: id, tenantId: t, role: "OWNER", unitAccess: JSON.stringify(["*"]), permissions: "{}", acceptedAt: new Date(), updatedAt: new Date() });
    }
    await ins("PaymentProfile", { id: rid("pp"), tenantId: tA, promptpayId: "0812345678", displayName: "อควาเรียมอันดามัน จำกัด", updatedAt: new Date() });
    await ins("PaymentProfile", { id: rid("pp"), tenantId: tB, promptpayId: "0898765432", displayName: "ร้านอื่น จำกัด", updatedAt: new Date() });
    const ev = await mkEvent(tA, uA, own, { name: "บัตรเข้าชม + โชว์ให้อาหารฉลาม", nameEn: "Entry + reef feeding show", venue: "อาคารหลัก ชั้น 2", types: [["ผู้ใหญ่", "Adult", 35_000, 200], ["เด็ก", "Child", 20_000, 200], ["ผู้สูงอายุ 60+", "Senior 60+", 20_000, 200], ["ผู้ติดตามคนพิการ", "Disability companion", 0, 50]], slots: [["13:00", 8], ["15:30", 0], ["17:00", null]] });
    const evFull = await mkEvent(tA, uA, own, { name: "ทัวร์หลังบ้านรอบพิเศษ", nameEn: "Backstage tour special", venue: "อาคารวิจัย", types: [["ผู้ใหญ่", "Adult", 50_000, 0]], slots: [] });
    const evB = await mkEvent(tB, uB, ownB, { name: "นิทรรศการของร้านอื่น", nameEn: "Other shop exhibition", venue: "ห้อง B", types: [["ทั่วไป", "General", 10_000, 100]], slots: [] });
    const w: World = { tA, uA, tSlug, uSlug, tB, uB, tSlugB, uSlugB, own, ownB, ev, evFull, evB, day: day1, names: [], dual: [] };
    await setSwitch(w, "UNIT", uA, true); await setSwitch(w, "UNIT", uB, true, tB, ownB);
    w.names = ["อควาเรียมอันดามัน จำกัด", "อควาเรียมอันดามัน", "อาคารหลัก ชั้น 2", "อาคารวิจัย", "สูง 90–140 ซม."]; // ข้อมูลร้านที่มีภาษาเดียว (ไม่มีช่องอังกฤษ)
    w.dual = [ev.name, evFull.name, "ผู้ใหญ่", "เด็ก", "ผู้สูงอายุ 60+", "ผู้ติดตามคนพิการ"]; // มีชื่ออังกฤษ ⇒ จออังกฤษห้ามขึ้นไทย
    return w;
  };
  try { W = await buildWorld(); console.log(`  ℹ️ ร้าน ${W.tSlug}/${W.uSlug} · วัน ${W.day} · รอบ ${W.ev.sessions.length}`); } catch (e) { worldErr = errMsg(e); console.log(`  ⚠️ ฟิกซ์เจอร์: ${worldErr}`); }
  const world = (): World => { if (!W) throw new SkipErr(`ไม่มีฟิกซ์เจอร์${worldErr ? ` (${worldErr})` : ""}`); return W; };

  // ═══════════════ B เบราว์เซอร์ ═══════════════
  const exe = (() => { const d = join(process.env.HOME ?? "/root", ".cache/ms-playwright"); try { const c = readdirSync(d).filter((x) => x.startsWith("chromium-")).map((x) => join(d, x, "chrome-linux/chrome")).find((p) => existsSync(p)); if (c) return c; } catch { /* */ } return existsSync("/usr/bin/google-chrome") ? "/usr/bin/google-chrome" : "/usr/bin/chromium-browser"; })();
  const browser = async () => (BR ??= await (createRequire(import.meta.url)("/root/dive3d/node_modules/puppeteer-core") as Any).launch({ executablePath: exe, headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu"] }));
  const usedIp = new Set<string>();
  const newIp = () => { for (;;) { const ip = `198.19.${1 + Math.floor(Math.random() * 254)}.${1 + Math.floor(Math.random() * 254)}`; if (!usedIp.has(ip)) { usedIp.add(ip); return ip; } } };
  type Ctx = { c: Any; ip: string };
  const newCtx = async (): Promise<Ctx> => ({ c: await (await browser()).createBrowserContext(), ip: newIp() });
  const page = async (x: Ctx, width = 390): Promise<Any> => {
    const p = await x.c.newPage(); await p.setViewport({ width, height: width < 600 ? 844 : 900, deviceScaleFactor: 1 }); await p.setExtraHTTPHeaders({ "x-real-ip": x.ip });
    p.setDefaultTimeout(45_000); const logs: string[] = []; p.on("pageerror", (e: Error) => logs.push(errMsg(e))); (p as Rec).__logs = logs; return p;
  };
  const closeP = async (p: Any) => { const logs = (p.__logs ?? []) as string[]; if (logs.length) console.log(`     ↳ pageerror: ${logs.slice(0, 3).join(" | ")}`); await p.close().catch(() => undefined); };
  const closeC = async (x: Ctx | null) => { if (x) await x.c.close().catch(() => undefined); };
  const tid = (k: string) => `[data-testid="${k}"]`;
  const base = (w: World, b = false) => `/s/${b ? w.tSlugB : w.tSlug}/${b ? w.uSlugB : w.uSlug}/ticket`;
  const go = async (p: Any, url: string) => p.goto(`${BASE}${url}`, { waitUntil: "networkidle0" });
  const txt = async (p: Any, sel = "body") => String(await p.$eval(sel, (e: Any) => e.innerText)).replace(/\s+/g, " ").replace(/\u0E4D\u0E32/g, "\u0E33"); // ชื่อผู้รับจากชั้นพร้อมเพย์ใช้ "ํา" แยกตัว ⇒ เทียบแบบ "ำ"
  const count = async (p: Any, sel: string) => Number((await p.$$(sel)).length);
  const attr = async (p: Any, sel: string, a: string) => String(await p.$eval(sel, (e: Any, n: string) => e.getAttribute(n), a));
  const click = async (p: Any, sel: string) => { const h = await p.$(sel); ok(h, `ไม่มี ${sel}`); await h.evaluate((e: Any) => e.scrollIntoView({ block: "center" })); await h.click(); };
  const until = async <T,>(fn: () => Promise<T>, pred: (v: T) => boolean, what: string, ms = 30_000): Promise<T> => { const t0 = Date.now(); let v = await fn(); while (!pred(v) && Date.now() - t0 < ms) { await sleep(300); v = await fn(); } if (!pred(v)) throw new AssertFail(`${what}: ${fmt(v)}`); return v; };
  const waitUrl = async (p: Any, re: RegExp, sel: string) => { await until(async () => String(p.url()), (u) => re.test(u), `URL ${re}`); await p.waitForSelector(sel); await sleep(300); };
  const overflowOf = async (p: Any) => p.evaluate(() => { const Wd = document.documentElement.clientWidth; return [...document.querySelectorAll("body *")].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.right > Wd + 1 && getComputedStyle(e).position !== "fixed" && !e.closest("[class*='overflow-x-auto'],[class*='overflow-auto'],[class*='overflow-hidden'],details:not([open])"); }).length + (document.documentElement.scrollWidth > Wd + 1 ? 1000 : 0); }) as Promise<number>;
  const thaiIn = (w: World, s: string, extra: string[] = []) => { let x = s; for (const n of [...w.names, ...extra].sort((a, b) => b.length - a.length)) x = x.split(n).join(""); return [...x.matchAll(/[\u0E01-\u0E3A\u0E40-\u0E5B]+/g)].map((m) => m[0]).slice(0, 8); };
  const need = () => { if (!BASE) throw new SkipErr("ไม่มี --base"); return world(); };
  const orderRow = async (code: string) => R((await q(`SELECT o.id, o.status::text AS status, o."totalSatang", o."holdId", h.channel, h.status AS "holdStatus", h."idempotencyKey" FROM "TicketOrder" o LEFT JOIN "TicketHold" h ON h.id = o."holdId" WHERE o.code = $1`, [code]))[0]);
  /** ลูกค้าบนเบราว์เซอร์: หน้าเลือก (วัน/รอบ) → +ประเภท → ถือ ⇒ หน้ายืนยัน */
  const holdVia = async (w: World, x: Ctx, o: { ev?: Ev; ref?: string; session?: string; plus?: [number, number][]; lang?: string; width?: number } = {}): Promise<{ p: Any; ref: string }> => {
    const p = await page(x, o.width ?? 390); const lang = o.lang ?? "th";
    let ref = o.ref ?? "";
    if (!ref) { await go(p, `${base(w)}?lang=${lang}`); const cards = await p.$$eval(tid("tb-event-card"), (es: Any[]) => es.map((e) => [e.getAttribute("data-ref"), e.innerText])); const c = cards.find((c2: string[]) => c2[1]?.includes((o.ev ?? w.ev).name) || c2[1]?.includes("Entry")); ok(c, `ไม่พบการ์ดงาน ${fmt(cards)}`); ref = String(c[0]); }
    await go(p, `${base(w)}/e/${ref}?from=${w.day}&d=${w.day}${o.session ? `&s=${o.session}` : ""}&lang=${lang}`);
    await p.waitForSelector(tid("tb-pick-form"));
    for (const [i, n] of o.plus ?? [[0, 2], [1, 1]]) for (let k = 0; k < n; k++) { const bs = await p.$$(`${tid("tb-type")} ${tid("tb-type-plus")}`); ok(bs[i], `ไม่มีปุ่ม + ลำดับ ${i}`); await bs[i].evaluate((e: Any) => e.scrollIntoView({ block: "center" })); await bs[i].click(); } // แถบล่าง fixed ทับปุ่มแถวล่างที่ 390 ถ้าเลื่อนแค่พอเห็น
    const want = (o.plus ?? [[0, 2], [1, 1]]).reduce((a, [, n]) => a + n, 0);
    eq(Number(await attr(p, tid("tb-bar"), "data-count")), want, "จำนวนใบที่เลือกบนแถบล่าง");
    await sleep(1_300); // nonce อายุ ≥ 1 วิ (TOO_FAST)
    await click(p, tid("tb-submit"));
    return { p, ref };
  };

  // ═══════════════ ตัวช่วยของรอบ b2 ═══════════════
  const TB = R(await import("@/lib/platform/ticket-buy")), FAC = R(await import("@/lib/modules/ticket")), SV = R(await import("@/lib/payment/slip-verify")), OC = R(await import("@/lib/outbox-consumers"));
  const A = (v: unknown): Rec[] => (Array.isArray(v) ? v.map(R) : []);
  const DB_ERR = (e: unknown) => ({ ok: "THROW", e: errMsg(e) });
  const call = async (f: unknown, ...a: unknown[]): Promise<Rec> => { ok(typeof f === "function", "ไม่มีฟังก์ชัน"); try { return R(await (f as AnyFn)(...a)); } catch (e) { return DB_ERR(e); } };
  const setKey = async (tenantId: string, own: string, key: string, unitId: string, value: unknown) => { const r = R(await (SET.setSettings as AnyFn)({ role: "OWNER", unitAccess: ["*"], permissions: {}, userId: own }, { tenantId }, [{ key, scope: "UNIT", scopeId: unitId, value }], { ackLegalWarn: true })); ok(r.ok === true, `ตั้ง ${key} ${fmt(r)}`); };
  const SLIP_KEY = "ticket.sell.slipEnabled";
  const U: Record<string, string> = {};
  let uN = "", uSlugN = "", uOff = "", uSlugOff = "";
  try {
    if (W) {
      const w = W; U.own = w.own; U.ownB = w.ownB; uN = rid("uN"); uSlugN = `nq-${STAMP}`; uOff = rid("uOff"); uSlugOff = `off-${STAMP}`;
      for (const [id, slug] of [[uN, uSlugN], [uOff, uSlugOff]]) await ins("BusinessUnit", { id, tenantId: w.tA, type: "TICKET", name: "หน่วยตั๋วอื่น", slug, settings: "{}", updatedAt: new Date() });
      for (const [tag, perms] of [["rv", { "payments.slip.review": true }], ["sell", { "ticket.order.create": true }], ["rc", { "payments.slip.review": true, "ticket.order.cancel": true, "ticket.order.markPaid": true }]] as [string, Rec][]) {
        const id = rid(`u${tag}`); U[tag] = id;
        await ins("User", { id, email: `${EMAIL}${tag}-${STAMP}@qc.local`, name: `พนักงาน ${tag}`, updatedAt: new Date() });
        await ins("Membership", { id: rid("mb"), userId: id, tenantId: w.tA, role: "STAFF", unitAccess: JSON.stringify([w.uA]), permissions: JSON.stringify(perms), acceptedAt: new Date(), updatedAt: new Date() });
      }
      await setKey(w.tA, w.own, SLIP_KEY, w.uA, true); await setKey(w.tB, w.ownB, SLIP_KEY, w.uB, true); await setSwitch(w, "UNIT", uOff, true);
    }
  } catch (e) { worldErr = `b2: ${errMsg(e)}`; W = null; console.log(`  ⚠️ ฟิกซ์เจอร์ ${worldErr}`); }

  const evOf = (w: World, unitId: string, name: string) => mkEvent(w.tA, unitId, w.own, { name, nameEn: "Extra event", venue: "ห้อง C", types: [["ทั่วไป", "General", 10_000, 100]], slots: [["17:00", null]] });

  // ── ลูกค้าผ่าน platform (เร็วกว่าเบราว์เซอร์ · คุกกี้ลายเซ็นเดียวกับเซิร์ฟเวอร์) ──
  type Jar = Map<string, string>;
  const inp = (w: World, jar: Jar, ip: string, extra: Rec = {}, unitSlug = w.uSlug) => ({ tenantSlug: w.tSlug, unitSlug, ip, cookies: Object.fromEntries(jar), ...extra });
  const eat = (jar: Jar, r: Rec) => { for (const c of A(r.setCookies)) { if (Number(c.maxAgeSec) <= 0) jar.delete(String(c.name)); else jar.set(String(c.name), String(c.value)); } return r; };
  const soon = () => ({ now: new Date(Date.now() + 2_000) });
  type Buy = { jar: Jar; ip: string; code: string; orderId: string; holdId: string; total: number; unitSlug: string; unitId: string };
  const buy = async (w: World, o: { qty?: number; ev?: Ev; unitSlug?: string; unitId?: string; jar?: Jar } = {}): Promise<Buy> => {
    const jar: Jar = o.jar ?? new Map(), ip = newIp(), us = o.unitSlug ?? w.uSlug, ev = o.ev ?? w.ev;
    const shop = eat(jar, await call(TB.loadTicketShop, inp(w, jar, ip, {}, us))); const ref = A(shop.events).find((e) => e.name === ev.name)?.ref; ok(ref, `ไม่พบงาน ${fmt(shop)}`);
    const pk = eat(jar, await call(TB.loadTicketPick, inp(w, jar, ip, { eventRef: ref, from: w.day }, us))); const ses = A(pk.sessions).filter((s) => s.status === "OPEN").at(-1); ok(ses, `ไม่มีรอบ ${fmt(pk)}`);
    const h = eat(jar, await call(TB.startTicketHold, inp(w, jar, ip, { form: { e: ref, d: String(ses?.localDate), s: String(ses?.ref), p: `${A(pk.types)[0]?.ref}:${o.qty ?? 1}`, nonce: pk.nonce } }, us), soon())); ok(h.ok === true, `ถือ ${fmt(h)}`);
    const co = eat(jar, await call(TB.loadTicketCheckout, inp(w, jar, ip, {}, us))); const cf = eat(jar, await call(TB.confirmTicketHold, inp(w, jar, ip, { form: { name: "", phone: "0891231180", nonce: co.nonce, seen: String(R(co.vm).totalSatang) } }, us), soon())); ok(cf.ok === true, `ยืนยัน ${fmt(cf)}`);
    const x = R((await q(`SELECT id, "holdId", "totalSatang", "unitId" FROM "TicketOrder" WHERE code = $1 AND "tenantId" = $2`, [cf.code, w.tA]))[0]);
    return { jar, ip, code: String(cf.code), orderId: String(x.id), holdId: String(x.holdId), total: Number(x.totalSatang), unitSlug: us, unitId: String(x.unitId) };
  };
  // ── รูป ──
  const crcT = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = (b: Buffer) => { let c = 0xffffffff; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (t: string, d: Buffer) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
  /** PNG จริง (พิกเซลสุ่ม ⇒ บีบไม่ลง ไม่ซ้ำกันทุกใบ) */
  const pngOf = (n: number): Buffer => { const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(n, 0); ihdr.writeUInt32BE(n, 4); ihdr.set([8, 2, 0, 0, 0], 8); const raw = randomBytes(n * (n * 3 + 1)); for (let y = 0; y < n; y++) raw[y * (n * 3 + 1)] = 0; return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw, { level: 1 })), chunk("IEND", Buffer.alloc(0))]); };
  /** ส่งสลิปผ่าน platform (File จริง · ที่เก็บจำลองในโปรเซสนี้) */
  const sendSlip = async (w: World, b: Buy, img = pngOf(24)) => call(TB.submitTicketSlip, inp(w, b.jar, newIp(), { code: b.code, file: new File([new Uint8Array(img)], "slip.png", { type: "image/png" }) }, b.unitSlug));
  type SlipRow = { id: string; status: string; fileId: string; imageHash: string; createdAt: Date };
  const slips = async (orderId: string) => q<SlipRow>(`SELECT id, status, "fileId", "imageHash", "createdAt" FROM "PaymentSlip" WHERE "refId" = $1 ORDER BY "createdAt", id`, [orderId]);
  const mkSlip = async (w: World, b: { orderId: string; total: number }, o: { status?: string; at?: Date; amount?: number | null; partial?: boolean; domain?: string; unitId?: string } = {}) => ins("PaymentSlip", { id: rid("slip"), tenantId: w.tA, unitId: o.unitId ?? w.uA, domain: o.domain ?? "TICKET", refType: o.domain === "HOTEL" ? "HOTEL_DEPOSIT" : "TICKET_ORDER", refId: b.orderId, fileId: rid("file"), imageHash: hex(32), transRef: o.status === "APPROVED" ? hex(10).toUpperCase() : null, expectedSatang: b.total, amountSatang: o.amount ?? null, reviewReason: "UNVERIFIED", checks: { idempotencyKey: `qc-${hex(8)}`, items: {}, ...(o.status === "APPROVED" ? { decided: { decision: o.partial ? "APPROVE_PARTIAL" : "APPROVE", amountSatang: o.amount ?? b.total, ...(o.partial ? { partial: true } : {}) } } : {}) }, status: o.status ?? "NEEDS_REVIEW", createdAt: o.at ?? new Date() });
  const ctxA = (w: World, who = "own") => ({ tenantId: w.tA, actorUserId: U[who] });
  const deliver = async (w: World, slipId: string) => { const f = R(OC.consumers)["payment.slip.approved"]; return (f as AnyFn)({ id: rid("evt"), tenantId: w.tA, type: "payment.slip.approved", payload: { slipId }, systemId: null, unitId: w.uA }); };
  const stOf = async (b: { orderId: string }) => String(R((await q(`SELECT status::text AS s FROM "TicketOrder" WHERE id = $1`, [b.orderId]))[0]).s);


  // ── จอ ──
  const custPage = async (w: World, b: Buy, o: { width?: number; lang?: string; qs?: string; js?: boolean } = {}): Promise<{ p: Any; x: Ctx }> => {
    const x = await newCtx(); await x.c.setCookie(...[...b.jar].map(([name, value]) => ({ name, value, domain: "127.0.0.1", path: `/s/${w.tSlug}/${b.unitSlug}/ticket`, httpOnly: true, secure: true, sameSite: "Lax" })));
    const p = await page(x, o.width ?? 390); if (o.js === false) await p.setJavaScriptEnabled(false); await go(p, `/s/${w.tSlug}/${b.unitSlug}/ticket/order/${b.code}?lang=${o.lang ?? "th"}${o.qs ?? ""}`); await p.waitForSelector(tid("tb-order")); return { p, x };
  };
  const shopPage = async (w: World, who: string, path_: string, o: { width?: number; lang?: string } = {}): Promise<{ p: Any; x: Ctx; status: number }> => {
    const x = await newCtx(); const token = `k13c${randomBytes(24).toString("base64url")}`;
    await ins("Session", { id: rid("se"), userId: U[who], tokenHash: createHash("sha256").update(token).digest("hex"), userAgent: "k13b2qc", idleExpiresAt: new Date(Date.now() + 7_200_000), expiresAt: new Date(Date.now() + 7_200_000) });
    await x.c.setCookie(...[["shark_session", token], ["shark_tenant", who === "ownB" ? w.tB : w.tA], ["LOCALE", o.lang ?? "th"], ["lang", o.lang ?? "th"]].map(([name, value]) => ({ name, value, domain: "127.0.0.1", path: "/" })));
    const p = await page(x, o.width ?? 1440); const r = await go(p, path_); return { p, x, status: Number(r?.status() ?? 0) };
  };
  const SL = (w: World, unitSlug = w.uSlug) => `/app/u/${unitSlug}/ticket/slips`;
  const done = async (x: Ctx, p: Any) => { await closeP(p); await closeC(x); };
  // ═══════════════ ตัวช่วยของรอบ b2c ═══════════════
  /** ฟิกซ์เจอร์ช่องทางติดต่อ (เขียนฐานตรง — ไม่มีการเขียนผ่านบริการในรอบนี้) */
  const mkSys = async (tenantId: string, type: string, o: Rec = {}) => ins("AppSystem", { id: rid("sys"), tenantId, type, name: `ระบบ ${type}`, settings: "{}", active: true, updatedAt: new Date(), ...o });
  const mkBook = async (tenantId: string, phone: string | null, o: Rec = {}) => { const id = await mkSys(tenantId, "ACCOUNT", o); await ins("AccountSettings", { id: rid("as"), tenantId, systemId: id, orgName: "สมุดทดสอบ", phone, updatedAt: new Date() }); return id; };
  /** 🔴 ใส่ meta.basicId เอง = ทดสอบตัวเลือก/ตัวแสดงผลเท่านั้น — วันนี้ไม่มีโค้ดใดของระบบเขียนค่านี้ (OQ293) · ทางจริงของร้านอยู่ที่ S-8 */
  const mkLine = async (tenantId: string, basicId: string, o: Rec = {}) => ins("ChatChannelConnection", { id: rid("cc"), tenantId, systemId: rid("chat"), type: "LINE", displayName: "ช่องลับ", externalAccountId: rid("ext"), credentials: { secret: "SECRET-CRED" }, status: "CONNECTED", meta: { basicId }, updatedAt: new Date(), ...o });
  const setConn = (tenantId: string, own: string, unitId: string, v: unknown) => setKey(tenantId, own, "messaging.lineConnectionId", unitId, v);
  const contact = async (w: World, us: string, tenantSlug = w.tSlug) => call(TB.loadTicketContact, { ...inp(w, new Map(), newIp(), {}, us), tenantSlug });
  const OTHER_PHONE = "076-999-0000", PHONE = "076-111-2233", LINE = "@aquaqc", BOOK_PHONE = "089-555-0199", SECRET = ["089-555-0199", "0895550199", "076-999-0000", "@otherqc", "SECRET-CRED", "ช่องลับ"];
  /** ระบบ POS ที่ผูกหน่วย + เบอร์หัวใบเสร็จ */
  const mkPos = async (tenantId: string, unitId: string, receipt: Rec) => { const id = await mkSys(tenantId, "POS", { settings: JSON.stringify({ pos: { receipt } }) }); await ins("AppSystemUnit", { id: rid("su"), tenantId, systemId: id, unitId, type: "POS" }); return id; };
  /** ร้าน A: หน่วย uA มีเบอร์หัวใบเสร็จ + LINE (OA ของหน่วย) + เบอร์ในสมุดบัญชีที่ห้ามขึ้นหน้าเว็บ · ร้าน B มีของตัวเอง */
  let bookA = "", lineA = "";
  const seedContact = async (w: World) => { if (bookA) return; bookA = await mkBook(w.tA, BOOK_PHONE); await mkPos(w.tA, w.uA, { header: { phone: PHONE } }); lineA = await mkLine(w.tA, LINE, { defaultUnitId: w.uA }); await mkPos(w.tB, w.uB, { header: { phone: OTHER_PHONE } }); await mkLine(w.tB, "@otherqc"); };
  const clearContact = async (w: World) => { for (const t of ["AccountSystemLink", "AppSystemUnit", "AccountSettings", "ChatChannelConnection", "AppSystem"]) await pool.query(`DELETE FROM "${t}" WHERE "tenantId" = ANY($1::text[])`, [[w.tA, w.tB]]); await pool.query(`DELETE FROM "SettingValue" WHERE "tenantId" = ANY($1::text[]) AND key = 'messaging.lineConnectionId'`, [[w.tA, w.tB]]); bookA = ""; lineA = ""; };
  /** ทุกบล็อกข้อความบนหน้าที่บอกให้ติดต่อร้าน: จำนวนที่ไม่มีช่องทางตามหลัง (ต้องอยู่ในตัวข้อความเองหรือกล่องแม่ชั้นเดียว · หน้าเลือกใช้ up 3: ป้ายอยู่ในแถว ช่องทางอยู่ใต้รายการ) */
  const asks = async (p: Any, up = 1): Promise<{ n: number; miss: string[] }> => p.evaluate((up_: number) => {
    const out: { n: number; miss: string[] } = { n: 0, miss: [] };
    for (const e of document.querySelectorAll("p, div, span, h2")) {
      const own = [...e.childNodes].filter((x) => x.nodeType === 3).map((x) => x.textContent ?? "").join(" ");
      if (!/ติดต่อร้าน|contact the shop/i.test(own) || (e as HTMLElement).offsetParent === null) continue;
      out.n++; let a: Element | null = e, hit = false; for (let i = 0; i <= up_ && a; i++, a = a.parentElement) if (a.querySelector('[data-testid="tb-contact"]')) { hit = true; break; }
      if (!hit) out.miss.push(own.trim().slice(0, 60));
    }
    return out;
  }, up);
  const reachOf = async (p: Any) => p.$$eval(tid("tb-contact"), (es: Any[]) => es.map((e) => [...e.querySelectorAll("a")].map((a: Any) => `${a.innerText.trim()}|${a.getAttribute("href")}`)));
  const shotC = async (p: Any, name: string) => { if (!SHOTS) return; mkdirSync(SHOTS, { recursive: true }); await p.screenshot({ path: join(SHOTS, `${name}.png`), fullPage: true }); };
  const sellPage = async (w: World, orderId: string) => { const sid = String(R((await q(`SELECT "sessionId" AS s FROM "TicketOrder" WHERE id = $1`, [orderId]))[0]).s); return `/app/u/${w.uSlug}/ticket/event/${w.ev.id}?tab=sell&day=${w.day}&session=${sid}`; };
  const row = (id: string) => `${tid("ticket-order-row")}[data-order="${id}"]`;
  const counterOrder = async (w: World, like: string) => { const sid = String(R((await q(`SELECT "sessionId" AS s FROM "TicketOrder" WHERE id = $1`, [like]))[0]).s); const r = await call(FAC.sellAtCounterAs, ctxA(w), { unitId: w.uA, eventId: w.ev.id, sessionId: sid, requestId: crypto.randomUUID(), buyerName: "คุณหน้าร้าน", buyerPhone: "0812223344", lines: [{ ticketTypeId: w.ev.types[0], qty: 1 }], paid: false }); ok(r.ok === true, `ขายหน้าร้าน ${fmt(r)}`); return String(r.orderId); };

  // ═══════════════ N ข้อความ/ไฟล์ ═══════════════
  console.log("\n── N: ข้อความ · ไฟล์ ──");
  await st("N-1", "ข้อความ: ชุดคีย์ th/en เท่ากัน อังกฤษไม่มีไทย · slips.resolve = Mark as handled (ไม่ใช่ Done) · หมดเวลาจ่ายไม่อ้างว่าปล่อยที่แล้ว · okPaidSub ไม่สัญญาว่าพิมพ์/ส่งได้ · ไม่มีชื่อแพลตฟอร์มใน orders.* sell.okPaidSub buy.reach.*", () => {
    eq(Object.keys(MSG.th).sort(), Object.keys(MSG.en).sort(), "ชุดคีย์"); eq(Object.entries(MSG.en).filter(([k, v]) => /^(orders|slips|buy|sell)\./.test(k) && /[\u0E01-\u0E3A\u0E40-\u0E5B]/.test(v)).map(([k]) => k), [], "ไทยในอังกฤษ");
    eq([MSG.en["slips.resolve"], /\bdone\b/i.test(MSG.en["slips.err.STATE_CONFLICT"])], ["Mark as handled", false], "resolve");
    eq([/ปล่อยแล้ว/.test(MSG.th["buy.order.expiredBody"]), /released/i.test(MSG.en["buy.order.expiredBody"])], [false, false], "m8");
    ok(/ออกตั๋ว/.test(MSG.th["sell.okPaidSub"]) && /ไม่ได้/.test(MSG.th["sell.okPaidSub"]) && /can't/.test(MSG.en["sell.okPaidSub"]), "okPaidSub");
    const brand = Object.entries({ ...MSG.th, ...Object.fromEntries(Object.entries(MSG.en).map(([k, v]) => [`en.${k}`, v])) }).filter(([k, v]) => /^(en\.)?(orders\.|sell\.okPaidSub|buy\.reach\.)/.test(k) && /shark|lekaa|leka\b|lekha|เลขา/i.test(v)).map(([k]) => k); eq(brand, [], "แบรนด์");
  });
  await st("N-2", "ค่าคงที่ชื่อผู้ซื้อออนไลน์ของจอ = PUBLIC_DEFAULT_NAME ของบริการ · กล่องเตือนค่าตั้งขายออนไลน์พูดเรื่องพร้อมเพย์ POS รายสาขา · ชั้นจอลูกค้าไม่ import modules/ticket", async () => {
    const si = R(await import("@/lib/modules/ticket/sellable-impl")); const bn = R(await import("@/lib/modules/ticket/buyer-name")); eq([(bn.isOnlineBuyerDefault as AnyFn)(si.PUBLIC_DEFAULT_NAME), (bn.isOnlineBuyerDefault as AnyFn)("คุณหน้าร้าน")], [true, false], "ชื่อ");
    const NT = R(await import("../src/app/app/u/[unitSlug]/ticket/settings/ticket-settings-notes")); const n = R(R(NT.FIELD_NOTES)["ticket.sell.onlineEnabled"]); ok(/พร้อมเพย์/.test(String(n.body)) && /POS/.test(String(n.body)) && /ไม่ใช้กับตั๋วออนไลน์/.test(String(n.body)) && /เบอร์ใบเสร็จ/.test(String(n.body)) && /ไม่ได้ผูก POS.*ไม่เห็นเบอร์ร้าน/.test(String(n.body)), `กล่องเตือน ${fmt(n)}`);
    eq(SCREEN_FILES.filter((f) => /@\/lib\/modules\/ticket|@\/lib\/core\/db/.test(stripComments(read(f)))), [], "import");
  });

  // ═══════════════ S บริการ: ช่องทางติดต่อ ═══════════════
  console.log("\n── S: ช่องทางติดต่อ ──");
  await st("S-1", "ร้านไม่ได้ตั้ง ⇒ ชื่อร้านอย่างเดียว (null ทั้งคู่) · ตั้งแล้ว ⇒ เบอร์ + LINE · ชุดคีย์เคร่ง ไม่มี id/กุญแจ/ชื่อช่อง · ปิดสวิตช์ขายแล้วยังอ่านได้ · หน่วยไม่มีจริง ⇒ NOT_FOUND", async () => {
    const w = world(); await clearContact(w); const a = await contact(w, w.uSlug); eq([a.ok, R(a.shop)], [true, { name: "อควาเรียมอันดามัน", phone: null, line: null }], "ไม่ตั้ง");
    await seedContact(w); const b = await contact(w, w.uSlug); eq([Object.keys(b).sort(), R(b.shop)], [["ok", "setCookies", "shop"], { name: "อควาเรียมอันดามัน", phone: PHONE, line: LINE }], "ตั้ง"); ok(!SECRET.some((s) => JSON.stringify(b).includes(s)) && ![w.tA, w.uA, bookA, lineA].some((s) => JSON.stringify(b).includes(s)), "รั่ว");
    await setSwitch(w, "UNIT", w.uA, false); try { eq(R((await contact(w, w.uSlug)).shop).phone, PHONE, "ปิดสวิตช์"); eq((await call(TB.loadTicketShop, inp(w, new Map(), newIp()))).code, "NOT_FOUND", "ตัวควบคุม: loadTicketShop ปิด"); } finally { await setSwitch(w, "UNIT", w.uA, true); }
    eq((await contact(w, "no-such-unit")).code, "NOT_FOUND", "ไม่มีจริง");
  });
  await st("S-2", "แยกร้าน: ร้าน B เห็นของ B เท่านั้น · slug ร้าน A คู่หน่วยร้าน B ⇒ NOT_FOUND · ตั้ง LINE ชี้การเชื่อมต่อของร้านอื่น ⇒ ไม่แสดง", async () => {
    const w = world(); await seedContact(w); eq([R((await contact(w, w.uSlugB, w.tSlugB)).shop).phone, R((await contact(w, w.uSlugB, w.tSlugB)).shop).line], [OTHER_PHONE, "@otherqc"], "ร้าน B"); eq((await contact(w, w.uSlugB)).code, "NOT_FOUND", "สลับ slug");
    const other = String((await q(`SELECT id FROM "ChatChannelConnection" WHERE "tenantId" = $1`, [w.tB]))[0]?.id); await setConn(w.tA, w.own, w.uA, other); try { eq([R((await contact(w, w.uSlug)).shop).line, R((await contact(w, w.uSlug)).shop).phone], [null, PHONE], "ชี้ร้านอื่น"); } finally { await setConn(w.tA, w.own, w.uA, null); }
  });
  await st("S-3", "ลำดับเบอร์: เบอร์ใบเสร็จของสาขา → หัวใบเสร็จ POS · หน่วยที่ไม่ได้ผูก POS ⇒ ไม่มีเบอร์ · ค่าที่ไม่ใช่เบอร์ถูกทิ้ง/ตัดเฉพาะเลข", async () => {
    const w = world(); await clearContact(w); const get = async (us = w.uSlug) => R((await contact(w, us)).shop).phone;
    try { const pos = await mkPos(w.tA, w.uA, {}); const rc = (v: Rec) => pool.query(`UPDATE "AppSystem" SET settings = $2 WHERE id = $1`, [pos, JSON.stringify({ pos: { receipt: v } })]); eq(await get(), null, "POS ว่าง");
      await rc({ header: { phone: "โทร. 02-333-0000 ต่อ 12" } }); eq(await get(), "02-333-0000", "หัวใบเสร็จ"); await rc({ header: { phone: "02-333-0000" }, byUnit: { [w.uA]: { phone: "+66 81 234 5678" }, [uOff]: { phone: "02-444-0000" } } }); eq([await get(), await get(uSlugOff)], ["+66 81 234 5678", null], "สาขา · หน่วยที่ไม่ได้ผูก"); await rc({ byUnit: { [w.uA]: { phone: "<script>ไม่มี</script>" } } }); eq(await get(), null, "ไม่ใช่เบอร์");
      const got: unknown[] = []; const CASES: [string, string | null][] = [["02-123-4567-9", "02-123-4567"], ["02 123 4567 ถึง 9", "02 123 4567"], ["02-123-4567, 02-999-8888", "02-123-4567"], ["02-123-4567 02-999-8888", "02-123-4567"], ["081-234-5678-9", "081-234-5678"], ["076-123-456", "076-123-456"], ["+66 2 123 4567-9", "+66 2 123 4567"], ["+66 81 234 5678", "+66 81 234 5678"], ["1672", "1672"], ["02-1", null]]; for (const [v] of CASES) { await rc({ header: { phone: v } }); got.push(await get()); } eq(got, CASES.map(([, x]) => x), "[m3] เบอร์แบบช่วง/หลายเบอร์/ไม่ครบหลัก"); }
    finally { await clearContact(w); }
  });
  await st("S-7", "[มติผู้คุม] เบอร์มีเฉพาะในสมุดบัญชี (สมุดหลัก · สมุดที่ POS ผูก) ⇒ ไม่คืนเบอร์ — อาจเป็นเบอร์ส่วนตัวเจ้าของ · ตัวควบคุมบวก: ตั้งหัวใบเสร็จแล้วขึ้น", async () => {
    const w = world(); await clearContact(w); const get = async () => R(R((await contact(w, w.uSlug)).shop)); try { const book = await mkBook(w.tA, BOOK_PHONE); eq(await get(), { name: "อควาเรียมอันดามัน", phone: null, line: null }, "สมุดหลัก"); const pos = await mkPos(w.tA, w.uA, {}); await ins("AccountSystemLink", { id: rid("al"), tenantId: w.tA, systemId: book, linkedKind: "POS", linkedId: pos, enabled: true, updatedAt: new Date() }); eq((await get()).phone, null, "สมุดที่ POS ผูก"); await pool.query(`UPDATE "AppSystem" SET settings = $2 WHERE id = $1`, [pos, JSON.stringify({ pos: { receipt: { header: { phone: PHONE } } } })]); eq((await get()).phone, PHONE, "ตัวควบคุม"); } finally { await clearContact(w); }
  });
  await st("S-4", "LINE: ที่ตั้งให้สาขาชนะ · OA ของหน่วย · OA เดียวของร้านที่ไม่ติดป้าย · ก้ำกึ่ง/ติดป้ายหน่วยอื่น/ถูกตัดการเชื่อม/รูปผิด ⇒ ไม่แสดง", async () => {
    const w = world(); await clearContact(w); const get = async (us = w.uSlug) => R((await contact(w, us)).shop).line;
    try { const a = await mkLine(w.tA, "@one"); eq(await get(), "@one", "OA เดียว"); const b = await mkLine(w.tA, "@two"); eq(await get(), null, "ก้ำกึ่ง"); await setConn(w.tA, w.own, w.uA, b); eq([await get(), await get(uSlugOff)], ["@two", null], "ตั้งให้สาขา"); await setConn(w.tA, w.own, w.uA, null); await pool.query(`UPDATE "ChatChannelConnection" SET "defaultUnitId" = $2 WHERE id = $1`, [a, w.uA]); eq(await get(), "@one", "OA ของหน่วย");
      await pool.query(`DELETE FROM "ChatChannelConnection" WHERE id = $1`, [b]); eq(await get(uSlugOff), null, "ติดป้ายหน่วยอื่น"); await pool.query(`UPDATE "ChatChannelConnection" SET meta = $2 WHERE id = $1`, [a, JSON.stringify({ basicId: "@x\"><script>" })]); eq(await get(), null, "รูปผิด"); const st0 = String((await q(`SELECT unnest(enum_range(NULL::"ChatConnectionStatus"))::text AS s`)).map((r) => r.s).find((s) => s !== "CONNECTED")); await pool.query(`UPDATE "ChatChannelConnection" SET meta = $2, status = $3::"ChatConnectionStatus" WHERE id = $1`, [a, JSON.stringify({ basicId: "@one" }), st0]); eq(await get(), null, `สถานะ ${st0}`);
      await setConn(w.tA, w.own, w.uA, a); const got: Rec = {}; for (const x of ["CONNECTED", "DISABLED", "EXPIRED"]) { await pool.query(`UPDATE "ChatChannelConnection" SET status = $2::"ChatConnectionStatus" WHERE id = $1`, [a, x]); got[x] = await get(); } eq(got, { CONNECTED: "@one", DISABLED: null, EXPIRED: null }, "[m2] ที่ตั้งให้สาขาแต่ร้านปิด/หมดอายุ"); }
    finally { await clearContact(w); }
  });
  await st("S-8", "[OQ293] ร้านเชื่อม LINE OA ด้วยทางจริง (connectLine · LINE จำลองตอบ basicId) ⇒ หน้าลูกค้าควรมี LINE — วันนี้โมดูลแชทไม่เก็บ basicId จึงไม่ขึ้น", async () => {
    const w = world(); await clearContact(w); ok(process.env.APP_ENV !== "production", "APP_ENV"); let hits = 0; const old = process.env.LINE_API_BASE;
    const srv = createServer((rq, rs) => { if (rq.url === "/v2/bot/info") hits++; rs.setHeader("content-type", "application/json"); rs.end(JSON.stringify({ userId: `U${hex(16)}`, basicId: "@realoa", displayName: "OA จริง", chatMode: "chat", markAsReadMode: "auto" })); }); await new Promise<void>((r) => srv.listen(0, "127.0.0.1", () => r()));
    try { process.env.LINE_API_BASE = `http://127.0.0.1:${(srv.address() as { port: number }).port}`; const CH = R(await import("@/lib/modules/chat/service")); const sys = await mkSys(w.tA, "CHAT"); const r = await call(CH.connectLine, { tenantId: w.tA, systemId: sys, displayName: "OA จริง", channelAccessToken: "qc-token", channelSecret: "qc-secret" }); eq([r.ok, hits], [true, 1], `เชื่อม ${fmt(r)}`);
      const row_ = R((await q(`SELECT status::text AS status, meta FROM "ChatChannelConnection" WHERE id = $1`, [r.id]))[0]); eq(row_.status, "CONNECTED", "สถานะ"); await setConn(w.tA, w.own, w.uA, r.id); const line = R((await contact(w, w.uSlug)).shop).line; if (line === "@realoa") return; eq([line, R(row_.meta).basicId ?? null], [null, null], "พฤติกรรมที่ตรึงไว้"); throw new KnownRed("OQ293 — chat/service.connectLine ไม่เขียน meta.basicId ⇒ LINE ไม่ขึ้นหน้าลูกค้า (รอเจ้าของ)"); }
    finally { if (old === undefined) delete process.env.LINE_API_BASE; else process.env.LINE_API_BASE = old; srv.close(); await clearContact(w); }
  });
  await st("S-5", "จำนวน SQL: loadTicketContact (แทน loadTicketShop บนหน้าเลือก/ยืนยัน/ออเดอร์) ใช้น้อยกว่า loadTicketShop และไม่ขึ้นกับจำนวน OA · ถังอ่านนับ 1 · ถังเต็ม ⇒ RATE_LIMITED", async () => {
    const w = world(); await seedContact(w); await contact(w, w.uSlug); const shop = await countSql(() => call(TB.loadTicketShop, inp(w, new Map(), newIp()))), one = await countSql(() => contact(w, w.uSlug)); for (let i = 0; i < 5; i++) await mkLine(w.tA, `@m${i}`); const many = await countSql(() => contact(w, w.uSlug)); console.log(`     ℹ️ SQL ต่อคำขอ: loadTicketShop ${shop} · loadTicketContact ${one} (6 OA: ${many})`); ok(shop > 0 && one > 0 && one < shop, `${one} < ${shop}`); eq(many, one, "คงที่");
    const ip = newIp(); let n = 0; for (; n < 70; n++) { const r = await call(TB.loadTicketContact, inp(w, new Map(), ip)); if (r.ok !== true) { eq(r.code, "RATE_LIMITED", "รหัส"); break; } } eq(n, 60, "60/นาที/IP"); await clearContact(w);
  });
  await st("S-6", "listSessionOrders: online = ลูกค้าซื้อเอง (กติกาเดียวกับวิธีจ่าย) · หน้าร้าน = false · phoneMasked เหลือ 4 ตัวท้าย · redactOrders: ไม่มีสิทธิ์เงิน ⇒ ไม่มีเบอร์ปิดบัง", async () => {
    const w = world(); const b = await buy(w); const c = await counterOrder(w, b.orderId); const sid = String(R((await q(`SELECT "sessionId" AS s FROM "TicketOrder" WHERE id = $1`, [b.orderId]))[0]).s); const r = await call(FAC.listSessionOrders, ctxA(w), { unitId: w.uA, sessionId: sid, page: 1, pageSize: 50 }); const by = new Map(A(r.rows).map((x) => [String(x.id), x])); const on = by.get(b.orderId), co = by.get(c);
    eq([on?.online, on?.group, co?.online, co?.group], [true, "WEB", false, "COUNTER"], "ต้นทาง"); eq([on?.phoneMasked, co?.phoneMasked], ["••••••1180", "••••••3344"], "เบอร์"); const RD = R(await import("@/components/ticket/redact")); const red = (m: boolean) => R(A(R((RD.redactOrders as AnyFn)(r, m)).rows).find((x) => x.id === b.orderId)); eq([red(false).phoneMasked, red(false).online, red(true).phoneMasked, "buyerPhone" in red(true)], [null, true, "••••••1180", false], "ตัดช่อง");
  });

  // ═══════════════ C จอลูกค้า ═══════════════
  console.log("\n── C: จอลูกค้า ──");
  const want = (lang: string) => [`${lang === "en" ? "Call" : "โทร"} ${PHONE}|tel:0761112233`, `LINE ${LINE}|https://line.me/R/ti/p/${LINE}`];
  /** ฉากที่มีข้อความให้ติดต่อร้าน (ออเดอร์จริง + สลิปจริง/แถวสลิป) */
  const scenes = async (w: World): Promise<[string, Buy, string][]> => {
    const none = await buy(w), wait = await buy(w), appr = await buy(w), rej = await buy(w), limit = await buy(w), shopC = await buy(w), recv = await buy(w), rc = await buy(w);
    for (const [b, status, n] of [[wait, "NEEDS_REVIEW", 1], [appr, "APPROVED", 1], [rej, "REJECTED", 1], [limit, "REJECTED", 5], [recv, "NEEDS_REVIEW", 1]] as [Buy, string, number][]) for (let i = 0; i < n; i++) await mkSlip(w, b, { status, at: new Date(Date.now() - 60_000 + i * 1000) });
    for (const b of [shopC, recv]) { const r = await call(FAC.cancelOrderAs, ctxA(w), { unitId: w.uA, orderId: b.orderId }); ok(r.ok === true, fmt(r)); }
    await mkSlip(w, rc); const r = await call(FAC.decideTicketSlipAs, ctxA(w), { unitId: w.uA, slipId: (await slips(rc.orderId))[0].id, decision: "REJECT", reason: "SECRET-REASON" }); ok(r.ok === true, fmt(r)); ok((await call(FAC.cancelOrderAs, ctxA(w), { unitId: w.uA, orderId: rc.orderId })).ok === true, "ยกเลิก");
    return [["none", none, ""], ["waiting", wait, ""], ["approved", appr, ""], ["rejected", rej, ""], ["limit", limit, ""], ["cancelled-shop", shopC, ""], ["cancelled-received", recv, ""], ["cancelled-rejected", rc, ""], ["contact-shop", rej, "&serr=SLIP_CONTACT_SHOP&sat="]];
  };
  await st("C-1", "ร้านตั้งเบอร์+LINE ⇒ ทุกข้อความ \"ติดต่อร้าน\" บนหน้าออเดอร์ (9 ฉาก × ไทย/อังกฤษ) มีช่องทางจริงกดได้ในกล่องเดียวกัน · ไม่ล้น 390 · อังกฤษไม่มีไทย · ไม่มีข้อมูลร้านอื่น · ร้านไม่ได้ตั้ง ⇒ ไม่มีบรรทัดช่องทาง/ลิงก์ลอย", async () => {
    const w = need(); await clearContact(w); const sc = await scenes(w); const bad: string[] = [];
    for (const set of [false, true]) { if (set) await seedContact(w); for (const [name, b, qs0] of set ? sc : sc.filter(([n]) => ["none", "waiting", "limit", "cancelled-received"].includes(n))) for (const lang of ["th", "en"]) {
      const sl = (await slips(b.orderId)).at(-1); const { p, x } = await custPage(w, b, { lang, qs: qs0 ? `${qs0}${sl ? sl.createdAt.getTime() : 0}` : "" }); try { const a = await asks(p), r = await reachOf(p); const k = `${set ? "ตั้ง" : "ว่าง"}/${name}/${lang}`; if (!a.n) bad.push(`${k}: ไม่มีข้อความติดต่อร้าน`);
        if (set) { if (a.miss.length) bad.push(`${k}: ขาด ${a.miss.join(" / ")}`); if (!r.length || r.some((z: string[]) => !isDeepStrictEqual(z, want(lang)))) bad.push(`${k}: ช่องทาง ${fmt(r)}`); } else if (r.length || (await count(p, 'a[href^="tel:"], a[href*="line.me"]'))) bad.push(`${k}: บรรทัดลอย ${fmt(r)}`);
        const o = await overflowOf(p); if (o) bad.push(`${k}: ล้น ${o}`); const t = await txt(p); if (lang === "en") for (const z of thaiIn(w, t)) bad.push(`${k}: ไทย ${z}`); const html = String(await p.content()); for (const s of [...SECRET, "SECRET-REASON", bookA, lineA].filter(Boolean)) if (html.includes(s)) bad.push(`${k}: รั่ว ${s}`); if (set) await shotC(p, `c-order-${name}-${lang}-390`); } finally { await done(x, p); } } }
    for (const [name, b] of sc.filter(([n]) => n === "waiting" || n === "limit")) for (const lang of ["th", "en"]) { const { p, x } = await custPage(w, b, { lang, width: 1440 }); try { const o = await overflowOf(p); if (o) bad.push(`${name}-1440: ล้น`); await shotC(p, `c-order-${name}-${lang}-1440`); } finally { await done(x, p); } }
    eq(bad.slice(0, 12), [], "จอ");
  });
  await st("C-2", "ร้านปิดขายออนไลน์หลังลูกค้าสั่ง ⇒ หน้าออเดอร์ยังมีชื่อร้านและช่องทางติดต่อ", async () => {
    const w = need(); await clearContact(w); await seedContact(w); const b = await buy(w); await setSwitch(w, "UNIT", w.uA, false); try { const { p, x } = await custPage(w, b); try { eq([(await txt(p, tid("tb-shop-name"))).trim(), (await reachOf(p))[0]], ["อควาเรียมอันดามัน", want("th")], "หัว/ช่องทาง"); } finally { await done(x, p); } } finally { await setSwitch(w, "UNIT", w.uA, true); }
  });
  await st("C-3", "[m8] ส่งครบ 5 ครั้ง + เลยเวลา QR ทั้งที่ออเดอร์ยังค้างจ่าย ⇒ ไม่บอกว่าปล่อยที่แล้ว บอกอย่าโอนเพิ่ม + ช่องทางติดต่อ (ไทย/อังกฤษ) · ฐานยัง PENDING", async () => {
    const w = need(); await seedContact(w); const b = await buy(w); for (let i = 0; i < 5; i++) await mkSlip(w, b, { status: "REJECTED", at: new Date(Date.now() - 60_000 + i * 1000) }); await pool.query(`UPDATE "TicketHold" SET "expiresAt" = $2 WHERE id = $1`, [b.holdId, new Date(Date.now() + 120_000)]);
    for (const [lang, no, yes] of [["th", /ปล่อยแล้ว/, /อย่าโอน/], ["en", /released/i, /don't pay/i]] as const) { const { p, x } = await custPage(w, b, { lang }); try { const t = await txt(p, tid("tb-pay-expired")); eq([no.test(t), yes.test(t), await stOf(b), (await reachOf(p)).length > 0], [false, true, "PENDING", true], t.slice(0, 200)); await shotC(p, `c-late-limit-${lang}-390`); } finally { await done(x, p); } }
  });
  await st("C-4", "ร้านปฏิเสธสลิปก่อนแล้วยกเลิกออเดอร์จากรายการ ⇒ หน้าที่ลูกค้าเปิดค้างขึ้นเอง: ร้านยกเลิก + สลิปที่ส่งไม่ผ่าน + ติดต่อร้าน (มีช่องทาง) · ไม่เห็นเหตุผลของร้าน", async () => {
    const w = need(); await seedContact(w); const b = await buy(w); await mkSlip(w, b); const { p, x } = await custPage(w, b); try { ok((await call(FAC.decideTicketSlipAs, ctxA(w), { unitId: w.uA, slipId: (await slips(b.orderId))[0].id, decision: "REJECT", reason: "SECRET-REASON" })).ok === true, "ปฏิเสธ"); ok((await call(FAC.cancelOrderAs, ctxA(w), { unitId: w.uA, orderId: b.orderId })).ok === true, "ยกเลิก");
      await until(async () => attr(p, tid("tb-order"), "data-status").catch(() => ""), (v) => v === "CANCELLED", "ขึ้นเอง", 45_000); const t = await txt(p, tid("tb-cancelled")); ok(/ร้านยกเลิกออเดอร์นี้/.test(t) && /สลิปที่ส่งเมื่อ .*ไม่ผ่าน/.test(t) && t.includes(PHONE), t); ok(!String(await p.content()).includes("SECRET-REASON"), "เหตุผลรั่ว"); } finally { await done(x, p); }
  });
  await st("C-5", "หน้าเลือก (ประเภทราคา 0 \"ติดต่อร้าน\") และหน้ายืนยัน (ร้านไม่มีบัญชีรับเงิน/ปิดขาย) มีช่องทางเมื่อร้านตั้ง · ไม่ตั้ง ⇒ ไม่มี · ข้อความที่ไม่เกี่ยว (ใส่เบอร์ผิด) ไม่มี", async () => {
    const w = need(); await clearContact(w); const x = await newCtx(); try { const { p, ref } = await holdVia(w, x, { plus: [[0, 1]] }); await waitUrl(p, /\/checkout/, tid("tb-checkout")); const see = async (path_: string) => { await go(p, `${base(w)}${path_}`); return reachOf(p); }; const pick = `/e/${ref}?from=${w.day}&d=${w.day}`;
      eq([await see(`${pick}&lang=th`), await see("/checkout?err=NO_RECEIVER&lang=th")], [[], []], "ไม่ตั้ง"); await seedContact(w);
      for (const lang of ["th", "en"]) { eq((await see(`${pick}&lang=${lang}`)).at(-1), want(lang), `เลือก ${lang}`); eq((await asks(p, 3)).miss, [], "เลือก"); await shotC(p, `c-pick-${lang}-390`); eq((await see(`/checkout?err=NO_RECEIVER&lang=${lang}`))[0], want(lang), `ยืนยัน ${lang}`); await shotC(p, `c-checkout-${lang}-390`); } eq([await see("/checkout?err=INVALID&f=phone&lang=th"), await see("/checkout?lang=th")], [[], []], "ไม่เกี่ยว"); await closeP(p); } finally { await closeC(x); }
  });

  await st("C-6", "[มติผู้คุม] ร้านมีเบอร์เฉพาะในสมุดบัญชี ⇒ หน้าออเดอร์/ยืนยัน/เลือก ไม่มีเบอร์และไม่มีบรรทัดลอย (HTML ก็ไม่มี)", async () => {
    const w = need(); await clearContact(w); await mkBook(w.tA, BOOK_PHONE); const b = await buy(w); const bad: string[] = []; const see = async (p: Any, k: string) => { const html = String(await p.content()); if (/089-555-0199|0895550199/.test(html) || (await count(p, `${tid("tb-contact")}, a[href^="tel:"]`))) bad.push(k); };
    try { const { p, x } = await custPage(w, b); try { await see(p, "ออเดอร์"); } finally { await done(x, p); } const y = await newCtx(); try { const h = await holdVia(w, y, { plus: [[0, 1]] }); await waitUrl(h.p, /\/checkout/, tid("tb-checkout")); await go(h.p, `${base(w)}/checkout?err=NO_RECEIVER&lang=th`); await see(h.p, "ยืนยัน"); await go(h.p, `${base(w)}/e/${h.ref}?from=${w.day}&d=${w.day}&lang=th`); await see(h.p, "เลือก"); await closeP(h.p); } finally { await closeC(y); } } finally { await clearContact(w); } eq(bad, [], "เบอร์สมุดบัญชีหลุด");
  });

  // ═══════════════ B จอร้าน ═══════════════
  console.log("\n── B: จอร้าน ──");
  await st("B-1", "รายการออเดอร์: ป้ายออนไลน์/หน้าร้าน · ออนไลน์มีเวลาสั่ง + เบอร์ปิดบังไว้จับคู่เงินโอน · จออังกฤษไม่มี \"ผู้ซื้อออนไลน์\" · ไม่มีเบอร์เต็ม · 390 + 1440 ไม่ล้น", async () => {
    const w = need(); const b = await buy(w), c = await counterOrder(w, b.orderId), s = await buy(w); await mkSlip(w, s); const url = await sellPage(w, b.orderId); const bad: string[] = [];
    for (const lang of ["th", "en"]) for (const width of [390, 1440]) { const { p, x } = await shopPage(w, "own", url, { lang, width }); try { await p.waitForSelector(row(b.orderId)); const src_ = async (id: string) => `${await attr(p, `${row(id)} ${tid("ticket-order-source")}`, "data-source")}|${(await txt(p, `${row(id)} ${tid("ticket-order-source")}`)).trim()}`; eq([await src_(b.orderId), await src_(c)], lang === "th" ? ["ONLINE|ออนไลน์", "COUNTER|หน้าร้าน"] : ["ONLINE|Online", `COUNTER|${MSG.en["group.COUNTER"]}`], `ป้าย ${lang}`);
      const m = await txt(p, `${row(b.orderId)} ${tid("ticket-order-match")}`); ok(/\d{2}:\d{2}/.test(m) && m.includes("••••••1180"), `จับคู่ ${m}`); eq(await count(p, `${row(c)} ${tid("ticket-order-match")}`), 0, "หน้าร้านไม่มี"); const t = await txt(p, row(b.orderId)); ok(t.includes(lang === "th" ? "ผู้ซื้อออนไลน์" : "Online buyer"), t); if (lang === "en" && /[\u0E01-\u0E3A\u0E40-\u0E5B]/.test(t)) bad.push(`en: ${t}`); const html = String(await p.content()); if (html.includes("0891231180") || html.includes("0812223344")) bad.push("เบอร์เต็ม"); const o = await overflowOf(p); if (o) bad.push(`ล้น ${lang}-${width}:${o}`); await shotC(p, `b-orders-${lang}-${width}`); } finally { await done(x, p); } }
    eq(bad, [], "จอ");
  });
  await st("B-2", "เตือนก่อนรับเงินออเดอร์ออนไลน์ด้วยมือ: ชื่อบัญชีที่ลูกค้าโอนเข้า + ดูแอปธนาคาร + เลข POS อาจไม่ใช่ · ไม่มีบัญชีรับเงิน ⇒ ข้อความอีกแบบ · ไม่มีออเดอร์ออนไลน์ค้าง หรือไม่มีสิทธิ์รับเงิน ⇒ ไม่มีกล่อง · กดรับเงินได้ตามเดิม (PAID)", async () => {
    const w = need(); const b = await buy(w); const url = await sellPage(w, b.orderId); const NOTE = tid("ticket-orders-online-note");
    for (const lang of ["th", "en"]) { const { p, x } = await shopPage(w, "own", url, { lang }); try { await p.waitForSelector(row(b.orderId)); const t = await txt(p, NOTE); ok(t.includes("อควาเรียมอันดามัน จำกัด") && /POS/.test(t) && (lang === "th" ? /แอปธนาคาร/ : /bank app/).test(t), t); } finally { await done(x, p); } }
    await pool.query(`UPDATE "PaymentProfile" SET "promptpayId" = NULL WHERE "tenantId" = $1`, [w.tA]); try { const { p, x } = await shopPage(w, "own", url); try { await p.waitForSelector(row(b.orderId)); const t = await txt(p, NOTE); ok(/ยังไม่ได้ตั้งพร้อมเพย์/.test(t) && !t.includes("จำกัด"), t); } finally { await done(x, p); } } finally { await pool.query(`UPDATE "PaymentProfile" SET "promptpayId" = '0812345678' WHERE "tenantId" = $1`, [w.tA]); }
    const leak = async (p: Any) => { const h = String(await p.content()).normalize("NFKC"); return [h.includes("อควาเรียมอันดามัน จำกัด".normalize("NFKC")), h.includes("••••••1180")]; }; // ชื่อผู้รับจากชั้นรับเงินเป็นรูป NFKC (ำ แยกตัว) ⇒ เทียบดิบไม่เจอเสมอ
    const ow = await shopPage(w, "own", url); try { await ow.p.waitForSelector(row(b.orderId)); eq(await leak(ow.p), [true, true], "ตัวควบคุมบวก: เจ้าของต้องพบทั้งคู่"); } finally { await done(ow.x, ow.p); }
    const so = await shopPage(w, "sell", url); try { await so.p.waitForSelector(row(b.orderId)); eq([await count(so.p, NOTE), ...(await leak(so.p))], [0, false, false], "ขายอย่างเดียว"); } finally { await done(so.x, so.p); }
    const { p, x } = await shopPage(w, "own", url); try { await click(p, `${row(b.orderId)} ${tid("ticket-order-pay")}`); await until(() => stOf(b), (s) => s === "PAID", "รับเงิน"); } finally { await done(x, p); }
    const only = await evOf(w, w.uA, "งานหน้าร้านล้วน"); const r = await call(FAC.sellAtCounterAs, ctxA(w), { unitId: w.uA, eventId: only.id, sessionId: only.sessions.at(-1), requestId: crypto.randomUUID(), buyerName: "คุณหน้าร้าน", lines: [{ ticketTypeId: only.types[0], qty: 1 }], paid: false }); ok(r.ok === true, fmt(r)); const z = await shopPage(w, "own", `/app/u/${w.uSlug}/ticket/event/${only.id}?tab=sell&day=${w.day}&session=${only.sessions.at(-1)}`); try { await z.p.waitForSelector(row(String(r.orderId))); eq(await count(z.p, NOTE), 0, "ไม่มีออนไลน์"); } finally { await done(z.x, z.p); }
  });
  await st("B-3", "ยกเลิกขณะมีสลิปรอตรวจ ⇒ กล่องเตือนว่าลูกค้าอาจโอนแล้วจะติดต่อมา + ลิงก์แท็บสลิป (ไทย/อังกฤษ) · รอคิวลงเงิน ⇒ อีกข้อความ · ไม่มีสลิป ⇒ เตือนสั้นดูบัญชีก่อน · หน้าร้าน ⇒ ไม่เตือน · ปิดกล่อง = ไม่ยกเลิก", async () => {
    const w = need(); const a = await buy(w), ap = await buy(w), n = await buy(w); await mkSlip(w, a); await mkSlip(w, ap, { status: "APPROVED" }); const c = await counterOrder(w, a.orderId); const url = await sellPage(w, a.orderId);
    for (const [lang, width] of [["th", 390], ["en", 390], ["th", 1440], ["en", 1440]] as const) { const { p, x } = await shopPage(w, "own", url, { lang, width }); try { const open = async (id: string) => { await p.waitForSelector(row(id)); await click(p, `${row(id)} ${tid("ticket-order-cancel")}`); await p.waitForSelector(tid("ticket-confirm")); await sleep(300); const s = (await count(p, tid("ticket-cancel-slip"))) ? await attr(p, tid("ticket-cancel-slip"), "data-state") : "-"; return [s, await txt(p, tid("ticket-confirm")), String(await count(p, tid("ticket-cancel-online")))]; }; const close = async () => { await p.evaluate((s: string) => { const m = document.querySelector(s) as HTMLElement; ([...m.querySelectorAll("button")].find((z) => /^(ยกเลิก|Cancel|ปิด|Close)$/.test(z.innerText.trim())) as HTMLElement).click(); }, tid("ticket-confirm")); await until(() => count(p, tid("ticket-confirm")), (k) => k === 0, "ปิดกล่อง"); };
      const [s1, t1] = await open(a.orderId); await shotC(p, `b-cancel-waiting-${lang}-${width}`); eq(s1, "WAITING", "รอตรวจ"); ok((lang === "th" ? /อาจโอนเงินแล้วและจะติดต่อร้านมา/ : /may have paid and will contact you/).test(t1), t1); ok((await attr(p, tid("ticket-cancel-slip-link"), "href")).endsWith("/ticket/slips"), "ลิงก์"); eq(await overflowOf(p), 0, "ล้น"); if (lang === "en") ok(!/[\u0E01-\u0E3A\u0E40-\u0E5B]/.test(t1), t1); await close();
      const [s2, t2] = await open(ap.orderId); eq(s2, "APPLYING", "รอคิว"); ok(t2 !== t1, "ข้อความ"); await close(); const [s3, , o3] = await open(n.orderId); eq([s3, o3], ["-", "1"], "ไม่มีสลิป"); await close(); const [s4, , o4] = await open(c); eq([s4, o4], ["-", "0"], "หน้าร้าน"); await close(); } finally { await done(x, p); } }
    eq([await stOf(a), await stOf(ap), await stOf(n)], ["PENDING", "PENDING", "PENDING"], "ปิดกล่องไม่ยกเลิก");
  });
  await st("B-4", "จอเปิดค้าง: สลิปเข้าหลังโหลดหน้า ⇒ กด \"ยกเลิก\" แล้วคำเตือนขึ้นเองในกล่อง · ยืนยันต่อ ⇒ ยกเลิกได้ · ลูกค้าเห็นว่าร้านได้รับสลิปแล้ว + ติดต่อร้าน", async () => {
    const w = need(); await seedContact(w); const b = await buy(w); const { p, x } = await shopPage(w, "own", await sellPage(w, b.orderId)); try { await p.waitForSelector(row(b.orderId)); eq(await count(p, `${row(b.orderId)} ${tid("ticket-order-slip")}`), 0, "ก่อนมีสลิป"); await mkSlip(w, b); await click(p, `${row(b.orderId)} ${tid("ticket-order-cancel")}`); await p.waitForSelector(tid("ticket-confirm")); await until(() => count(p, tid("ticket-cancel-slip")), (k) => k === 1, "คำเตือนขึ้นเอง", 15_000); await click(p, tid("ticket-confirm-ok")); await until(() => stOf(b), (s) => s === "CANCELLED", "ยกเลิก"); } finally { await done(x, p); }
    const cu = await custPage(w, b); try { const t = await txt(cu.p, tid("tb-cancelled")); ok(/ร้านได้รับสลิปที่ส่งเมื่อ/.test(t) && t.includes(PHONE), t); } finally { await done(cu.x, cu.p); }
  });
  await st("B-5", "คิวสลิปภาษาอังกฤษ: ปุ่ม Mark as handled (ไม่มี Done) · ค่าตั้งตั๋ว: กล่องเตือนบัญชีรับเงินของสวิตช์ขายออนไลน์", async () => {
    const w = need(); const b = await buy(w); await mkSlip(w, b, { status: "APPROVED" }); ok((await call(FAC.cancelOrderAs, ctxA(w), { unitId: w.uA, orderId: b.orderId })).ok === true, "ยกเลิก"); await deliver(w, (await slips(b.orderId))[0].id);
    for (const [lang, width, label] of [["en", 390, "Mark as handled"], ["en", 1440, "Mark as handled"], ["th", 390, "จัดการแล้ว"], ["th", 1440, "จัดการแล้ว"]] as const) { const { p, x } = await shopPage(w, "own", SL(w), { lang, width }); try { await p.waitForSelector(tid("ticket-unapplied-resolve")); eq((await txt(p, tid("ticket-unapplied-resolve"))).trim(), label, `ปุ่ม ${lang}`); await shotC(p, `b-unapplied-${lang}-${width}`); } finally { await done(x, p); } }
    const z = await shopPage(w, "own", `/app/u/${w.uSlug}/ticket/settings`); try { const t = (await z.p.$$eval(tid("ticket-settings-note"), (es: Any[]) => es.map((e) => e.innerText))).join(" | "); ok(/เลขพร้อมเพย์รายสาขาที่ตั้งใน POS ไม่ใช้กับตั๋วออนไลน์/.test(t), t.slice(0, 300)); await shotC(z.p, "b-settings-th-1440"); } finally { await done(z.x, z.p); }
  });

  await st("B-6", "ขายหน้าร้าน + รับเงิน ⇒ กล่องสำเร็จบอกว่าออกตั๋วแล้วและหน้านี้ยังพิมพ์/ส่ง QR ไม่ได้ (ไทย/อังกฤษ)", async () => {
    const w = need(); const b = await buy(w); const url = await sellPage(w, b.orderId); for (const lang of ["th", "en"] as const) { const { p, x } = await shopPage(w, "own", url, { lang, width: 390 }); try { await p.waitForSelector(tid("ticket-sell-form")); await click(p, tid("ticket-sell-plus")); const h = await p.$(tid("ticket-sell-buyer")); await h.type("คุณซื้อเอง"); await until(() => attr(p, tid("ticket-sell-form"), "data-request"), (v) => !!v, "requestId"); await click(p, tid("ticket-sell-paid")); await p.waitForSelector(tid("ticket-sell-ok")); const t = await txt(p, tid("ticket-sell-ok")); ok(t.includes(MSG[lang]["sell.okPaidSub"]), t); eq(await overflowOf(p), 0, "ล้น"); await p.$eval(tid("ticket-sell-ok"), (e: Any) => e.scrollIntoView({ block: "center" })); if (SHOTS) { mkdirSync(SHOTS, { recursive: true }); await p.screenshot({ path: join(SHOTS, `b-sell-ok-${lang}-390.png`) }); } } finally { await done(x, p); } }
  });

  await st("B-7", "[m1] กล่องยกเลิกเปิดค้าง/จอเก่า: ออเดอร์มีสลิปถูกออเดอร์ใหม่ดันตกไปหน้า 2 ตอนโหลดซ้ำ ⇒ คำเตือนสลิปยังอยู่", async () => {
    const w = need(); const ev = await evOf(w, w.uA, "งานหลายหน้า"); const b = await buy(w, { ev }); await mkSlip(w, b); const sid = String(ev.sessions.at(-1)); const { p, x } = await shopPage(w, "own", `/app/u/${w.uSlug}/ticket/event/${ev.id}?tab=sell&day=${w.day}&session=${sid}`);
    try { await p.waitForSelector(row(b.orderId)); for (let i = 0; i < 20; i++) { const r = await call(FAC.sellAtCounterAs, ctxA(w), { unitId: w.uA, eventId: ev.id, sessionId: sid, requestId: crypto.randomUUID(), buyerName: "คุณหน้าร้าน", lines: [{ ticketTypeId: ev.types[0], qty: 1 }], paid: false }); ok(r.ok === true, fmt(r)); }
      await click(p, `${row(b.orderId)} ${tid("ticket-order-cancel")}`); await p.waitForSelector(tid("ticket-confirm")); await until(() => count(p, row(b.orderId)), (k) => k === 0, "แถวตกหน้า", 20_000); await sleep(500); eq([await count(p, tid("ticket-cancel-slip")), await count(p, tid("ticket-cancel-online"))], [1, 0], "คำเตือนสลิป"); await shotC(p, "b-cancel-pushed-th-1440"); } finally { await done(x, p); }
  });

  // ═══════════════ E ปิดท้าย ═══════════════
  console.log("\n── E: ปิดท้าย ──");
  await st("E-1", "ลบร้านชั่วคราว ⇒ ไม่เหลือร้าน/ผู้ใช้/อีเวนต์/ออเดอร์/hold ของชุด", async () => {
    if (!W) throw new SkipErr("ไม่ได้สร้างฟิกซ์เจอร์"); const t = [W.tA, W.tB];
    if (BR) { await BR.close().catch(() => undefined); BR = null; }
    await cleanup();
    eq([await n1(`SELECT count(*)::int n FROM "Tenant" WHERE slug LIKE $1`, [`${SLUG}%`]), await n1(`SELECT count(*)::int n FROM "TicketEvent" WHERE "tenantId" = ANY($1::text[])`, [t]), await n1(`SELECT count(*)::int n FROM "TicketOrder" WHERE "tenantId" = ANY($1::text[])`, [t]), await n1(`SELECT count(*)::int n FROM "TicketHold" WHERE "tenantId" = ANY($1::text[])`, [t]), await n1(`SELECT count(*)::int n FROM "User" WHERE email LIKE $1`, [`${EMAIL}%`])], [0, 0, 0, 0, 0], "ค้าง");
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
const notBuilt = cks.filter((c) => c.notBuilt).map((c) => c.id);
const passed = cks.filter((c) => c.ok && !c.skip && !c.notBuilt && !c.knownRed).length, knownRed = cks.filter((c) => c.knownRed).map((c) => c.id), failed = cks.filter((c) => !c.ok).map((c) => c.id), skipped = cks.filter((c) => c.skip).map((c) => c.id);
console.log(`\n${LABEL}: ${passed}/${cks.length} ผ่าน${notBuilt.length ? ` · ยังไม่สร้าง ${notBuilt.length}` : ""}${skipped.length ? ` · ข้าม ${skipped.join(", ")}` : ""}${knownRed.length ? ` · แดงที่รู้จัก ${knownRed.join(", ")}` : ""}${failed.length ? ` · แดง ${failed.join(", ")}` : ""}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ suite: LABEL, total: cks.length, passed, failed, knownRed, notBuilt, skipped })}`);
for (const d of tmpDirs) rmSync(d, { recursive: true, force: true });
process.exit(exit || (failed.length ? 1 : notBuilt.length ? 2 : 0));
