// QC — TRIPS K1.3 รอบ b2 (งานเงิน) = จอแนบสลิปของลูกค้า + คิวตรวจสลิปตั๋วของพนักงานร้าน + บริการที่ขาด · ใบ ledger/trips-briefs/K1.3-current.md · ภาพ ledger/design-trips/02b-* 02c-*
// ผู้เขียนข้อสอบแยกจากผู้สร้าง — ผู้สร้างห้ามแก้ (เสนอ ORACLE-EDIT) · ข้อของที่ยังไม่สร้าง: ฟิกซ์เจอร์รันจริงก่อนแล้วขึ้น 🚧 NOTBUILT (ไม่ใช่ FAIL)
// กลุ่ม: PC ตัวควบคุมบวก (โค้ดเดิม) · N ไฟล์/ข้อความ · A บริการ (b2a) · B จอร้าน (b2a) · C จอลูกค้า (b2b) · W ครบวง (ปิด b2b) · E ปิดท้าย
// 🔴 ต้องใช้เซิร์ฟเวอร์ที่ใช้ที่เก็บจำลอง: `bash scripts/qc-trips-serve-slip.sh 3244` (ปิดเซิร์ฟเวอร์เดิมของเลนก่อน) — .env.qc-trips มีค่า SHARK_BUNNY_* ที่ใช้งานได้ เซิร์ฟเวอร์ปกติจะอัปรูปขึ้นที่เก็บจริง · ไม่พบเครื่องหมาย ⇒ ข้อที่อัปผ่านจอถูกข้าม
// รัน: bash scripts/iso.sh bash scripts/qc-trips.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-trips-k1.3b2.mts --base http://127.0.0.1:3244 [--shots <dir>] [--ids A-1,B-2 | --ids A,PC]
//
// ═══ สัญญาบริการ (ticket/index.ts) ═══
// decideTicketSlipAs(ctx, {unitId, slipId, decision:"APPROVE"|"REJECT"|"REJECT_CANCEL", transRef?, reason?, seenOrderStatus?}) ⇒ {ok:true, status, orderCancelled?} | {ok:false, code: NOT_FOUND FORBIDDEN VALIDATION{fields} INVALID_STATE DUPLICATE ORDER_CHANGED{status} UNKNOWN}
// resolveTicketSlipUnapplied(ctx, {unitId, slipId}) ⇒ {ok:true} | NOT_FOUND FORBIDDEN STATE_CONFLICT · audit ticket.slip.unapplied.resolved · ticketSlipImageAs(ctx, {unitId, slipId}) ⇒ {ok:true, url, expiresAt}
// loadTicketSlip เพิ่มคีย์ remaining (ORACLE-EDIT qc-trips-k1.3c2 L-1)
// ═══ สัญญา data-testid ═══
// ลูกค้า: tb-slip[data-state=NONE|REJECTED|WAITING|APPROVED|LIMIT|CLOSED data-left] · tb-slip-form · tb-slip-file (input type=file) · tb-slip-submit · tb-slip-note[data-code] (รหัสผล · EXISTING) · tb-slip-until[data-until] · tb-cancelled[data-slip=received] · ผลส่งกลับทาง query serr=<รหัส>
// ร้าน: ticket-slips[data-waiting] · ticket-slips-forbidden · ticket-slip-row[data-slip data-order-status] · ticket-slip-image-open/-image/-image-close · ticket-slip-ref · ticket-slip-approve/-reject/-reject-cancel · ticket-slip-warn[data-status] · ticket-slip-ack · ticket-slip-confirm/-reason/-confirm-ok · ticket-slip-error[data-code]
//       ticket-slip-warn[data-status=EVENT_CLOSED] · ticket-slip-notice-close (r1)
//       ticket-unapplied-row[data-slip data-reason] · ticket-unapplied-pay/-resolve · ticket-order-slip (ลิงก์ในรายการออเดอร์)
//
// ═══ ตัวกลายพันธุ์ที่ต้องจับ ═══
// MU-1 REJECT_CANCEL ใช้ cancelOrderAs เดิม (ยกเลิก PAID ได้) ⇒ A-11 · MU-2 ยกเลิกก่อนปฏิเสธ ⇒ A-4 · MU-3 ไม่ดู seenOrderStatus ⇒ A-5 B-3 · MU-4 ไม่ตรวจโดเมน/หน่วย ⇒ A-6 A-9 · MU-5 ลืม scheduleDrain ⇒ B-1 W-1
// MU-6 ลายเซ็นตรวจ 10 วิไม่รวมสลิป ⇒ C-2 · MU-7 นาฬิกาไม่รีเซ็ตหลังยืดเวลา ⇒ C-14 (C-1 จับไม่ได้: QR/นาฬิกาถูกถอดก่อนขณะรอตรวจ) · MU-8 QR ยังอยู่ขณะรอตรวจ ⇒ C-1 · MU-9 formOf กลืนไฟล์ ⇒ C-1 · MU-10 markPaidAction ไม่กันสลิปรอตรวจ ⇒ B-5 · MU-11 ย่อรูปเล็กด้วย (ทำลายตัวกันรูปซ้ำ) ⇒ C-1 C-5
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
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

const LABEL = "qc-trips-k1.3b2";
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
const cks: { id: string; ok: boolean; skip?: boolean; notBuilt?: boolean }[] = [];
class AssertFail extends Error {}
class SkipErr extends Error {}
class NotBuilt extends Error {}
const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e)).replace(/\s+/g, " ").slice(0, 300);
const fmt = (v: unknown) => { try { return String(JSON.stringify(v)).slice(0, 400); } catch { return String(v); } };
const ok = (c: unknown, why: string) => { if (!c) throw new AssertFail(why); };
const eq = (a: unknown, b: unknown, what: string) => { if (!isDeepStrictEqual(a, b)) throw new AssertFail(`${what}: ได้ ${fmt(a)} ต้องเป็น ${fmt(b)}`); };
const R = (v: unknown): Rec => (v && typeof v === "object" && !Array.isArray(v) ? (v as Rec) : {});
const hex = (n = 4) => randomBytes(n).toString("hex");
const STAMP = `${Date.now().toString(36)}${hex(2)}`;
const rid = (p: string) => `k13b2${p}${hex(5)}`;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const argOf = (k: string) => { const i = process.argv.indexOf(k); return i > 0 ? String(process.argv[i + 1] ?? "") : ""; };
const ONLY_IDS = argOf("--ids").split(",").filter(Boolean);
const st = async (id: string, name: string, fn: () => unknown) => {
  if (ONLY_IDS.length && !ONLY_IDS.some((x) => id === x || id.startsWith(`${x}-`)) && id !== "E-1") { cks.push({ id, ok: true, skip: true }); return; }
  try { await fn(); cks.push({ id, ok: true }); console.log(`  ✅ [${id}] ${name}`); }
  catch (e) {
    if (e instanceof SkipErr) { cks.push({ id, ok: true, skip: true }); console.log(`  ⏭️  [${id}] ${name} — ข้าม: ${e.message}`); return; }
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
const CODES = ["NOT_FOUND", "RATE_LIMITED", "INVALID", "TOO_FAST", "STALE_FORM", "PRICE_CHANGED", "SOLD_OUT", "SLOT_CLOSED", "CUTOFF_PASSED", "HOLD_EXPIRED", "HOLD_LIMIT", "TOO_MANY", "TOO_LATE", "NO_RECEIVER", "EVENT_CLOSED", "STATE_CHANGED", "NO_PAYMENT_NEEDED", "BUSY", "UNAVAILABLE"];

let BR: Any = null;
let exit = 1;
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 6 });
pool.on("error", () => undefined);
const q = async <T extends pg.QueryResultRow = Rec>(sql: string, p: unknown[] = []) => (await pool.query<T>(sql, p)).rows;
const n1 = async (sql: string, p: unknown[] = []) => Number(R((await q(sql, p))[0]).n ?? -1);
const SLUG = "trips-k13b2-", EMAIL = "trips-k13b2-";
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
    await ins("Tenant", { id: tA, name: "อควาเรียมอันดามัน (QC b2)", slug: tSlug, updatedAt: new Date() }); tenantIds.push(tA);
    await ins("Tenant", { id: tB, name: "ร้านอื่น (QC b2)", slug: tSlugB, updatedAt: new Date() }); tenantIds.push(tB);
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
  /** ข้อความบนจอ: ไม่มีคีย์ข้อความดิบ / รหัสดิบ / ตัวแปรค้าง / undefined (ข้อมูลฟิกซ์เจอร์ไม่นับ) */
  const rawLeaks = (s: string) => [...s.matchAll(/\b(?:buy|err|pick|order|checkout|shop|shell|cal)\.[a-zA-Z][\w.]*|\b[A-Z]{2,}_[A-Z_]{2,}\b|\{[a-z]+\}|\bundefined\b|\bnull\b|\bNaN\b|\b(?:PENDING|PAID|CANCELLED|VALID|CHECKED_IN|LADDER|NO_REFUND|EXPIRED|SELF|SHOP)\b/g)].map((m) => m[0]);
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
  const confirmVia = async (p: Any, phone = "0891231180") => {
    await waitUrl(p, /\/checkout/, tid("tb-checkout")); await p.type(tid("tb-phone"), phone); await sleep(1_200); await click(p, tid("tb-confirm"));
    await waitUrl(p, /\/order\//, tid("tb-order")); return decodeURIComponent(String(p.url()).split("/order/")[1]?.split("?")[0] ?? "");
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
      for (const [tag, perms] of [["rv", { "payments.slip.review": true }], ["mk", { "ticket.order.markPaid": true }], ["rc", { "payments.slip.review": true, "ticket.order.cancel": true, "ticket.order.markPaid": true }]] as [string, Rec][]) {
        const id = rid(`u${tag}`); U[tag] = id;
        await ins("User", { id, email: `${EMAIL}${tag}-${STAMP}@qc.local`, name: `พนักงาน ${tag}`, updatedAt: new Date() });
        await ins("Membership", { id: rid("mb"), userId: id, tenantId: w.tA, role: "STAFF", unitAccess: JSON.stringify([w.uA]), permissions: JSON.stringify(perms), acceptedAt: new Date(), updatedAt: new Date() });
      }
      await setKey(w.tA, w.own, SLIP_KEY, w.uA, true); await setKey(w.tB, w.ownB, SLIP_KEY, w.uB, true); await setSwitch(w, "UNIT", uOff, true);
    }
  } catch (e) { worldErr = `b2: ${errMsg(e)}`; W = null; console.log(`  ⚠️ ฟิกซ์เจอร์ ${worldErr}`); }

  /** งานในหน่วยที่ปิดสวิตช์สลิป / งานแยกที่ยกเลิกได้ (สร้างครั้งแรกที่ใช้) */
  let offEv: Ev | null = null, xEv: Ev | null = null;
  const evOf = (w: World, unitId: string, name: string) => mkEvent(w.tA, unitId, w.own, { name, nameEn: "Extra event", venue: "ห้อง C", types: [["ทั่วไป", "General", 10_000, 100]], slots: [["17:00", null]] });
  const offEvent = async (w: World) => (offEv ??= await evOf(w, uOff, "งานหน่วยปิดสลิป")); const extraEvent = async (w: World) => (xEv ??= await evOf(w, w.uA, "งานที่จะถูกยกเลิก"));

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
  const TMP = mkdtempSync(join(tmpdir(), "k13b2-")); tmpDirs.push(TMP);
  const fileAt = (b: Buffer, name = `slip-${hex(3)}.png`) => { const p = join(TMP, name); writeFileSync(p, b); return p; };
  /** ส่งสลิปผ่าน platform (File จริง · ที่เก็บจำลองในโปรเซสนี้) */
  const sendSlip = async (w: World, b: Buy, img = pngOf(24)) => call(TB.submitTicketSlip, inp(w, b.jar, newIp(), { code: b.code, file: new File([new Uint8Array(img)], "slip.png", { type: "image/png" }) }, b.unitSlug));
  const slipState = async (w: World, b: Buy) => call(TB.loadTicketSlip, inp(w, b.jar, newIp(), { code: b.code }, b.unitSlug));
  type SlipRow = { id: string; status: string; fileId: string; imageHash: string; createdAt: Date };
  const slips = async (orderId: string) => q<SlipRow>(`SELECT id, status, "fileId", "imageHash", "createdAt" FROM "PaymentSlip" WHERE "refId" = $1 ORDER BY "createdAt", id`, [orderId]);
  const mkSlip = async (w: World, b: { orderId: string; total: number }, o: { status?: string; at?: Date; amount?: number | null; partial?: boolean; domain?: string; unitId?: string } = {}) => ins("PaymentSlip", { id: rid("slip"), tenantId: w.tA, unitId: o.unitId ?? w.uA, domain: o.domain ?? "TICKET", refType: o.domain === "HOTEL" ? "HOTEL_DEPOSIT" : "TICKET_ORDER", refId: b.orderId, fileId: rid("file"), imageHash: hex(32), transRef: o.status === "APPROVED" ? hex(10).toUpperCase() : null, expectedSatang: b.total, amountSatang: o.amount ?? null, reviewReason: "UNVERIFIED", checks: { idempotencyKey: `qc-${hex(8)}`, items: {}, ...(o.status === "APPROVED" ? { decided: { decision: o.partial ? "APPROVE_PARTIAL" : "APPROVE", amountSatang: o.amount ?? b.total, ...(o.partial ? { partial: true } : {}) } } : {}) }, status: o.status ?? "NEEDS_REVIEW", createdAt: o.at ?? new Date() });
  const setSlip = (id: string, status: string) => pool.query(`UPDATE "PaymentSlip" SET status = $2 WHERE id = $1`, [id, status]);
  const ctxA = (w: World, who = "own") => ({ tenantId: w.tA, actorUserId: U[who] });
  const REF = () => `QC${hex(8).toUpperCase()}`;
  const decideRaw = (w: World, slipId: string, decision: string, extra: Rec = {}, who = "own") => call(SV.decideSlip, { userId: U[who] }, { tenantId: w.tA }, slipId, { decision, reason: "ทดสอบ", ...(decision === "REJECT" ? {} : { transRef: REF() }), ...extra });
  const deliver = async (w: World, slipId: string) => { const f = R(OC.consumers)["payment.slip.approved"]; return (f as AnyFn)({ id: rid("evt"), tenantId: w.tA, type: "payment.slip.approved", payload: { slipId }, systemId: null, unitId: w.uA }); };
  const stOf = async (b: { orderId: string }) => String(R((await q(`SELECT status::text AS s FROM "TicketOrder" WHERE id = $1`, [b.orderId]))[0]).s);
  const paidAudits = (b: { orderId: string }) => n1(`SELECT count(*)::int n FROM "AuditLog" WHERE action = 'ticket.order.paidBySlip' AND "targetId" = $1`, [b.orderId]);
  const heldOf = async (b: Buy) => { const h = R((await q(`SELECT h.status, h."sessionId" FROM "TicketHold" h WHERE h.id = $1`, [b.holdId]))[0]); return { hold: String(h.status), held: await n1(`SELECT held AS n FROM "TicketSession" WHERE id = $1`, [h.sessionId]) }; };

  // ── สร้างแล้วหรือยัง ──
  const src = (p: string) => (existsSync(join(ROOT, p)) ? stripComments(read(p)) : "");
  const SLIPS_PAGE = "src/app/app/u/[unitSlug]/ticket/slips/page.tsx";
  const svcMiss = (...n: string[]) => { const m = n.filter((x) => typeof FAC[x] !== "function"); if (m.length) throw new NotBuilt(`ticket ไม่มี ${m.join(" ")}`); };
  const shopMiss = () => { if (!existsSync(join(ROOT, SLIPS_PAGE))) throw new NotBuilt(SLIPS_PAGE); };
  const custSrc = () => src(`${PAGE_DIR}/order/[code]/page.tsx`) + walk("src/components/ticket-buy").map(src).join("\n");
  const custMiss = () => { if (!/tb-slip-form/.test(custSrc())) throw new NotBuilt("ส่วนสลิปของหน้าออเดอร์ (tb-slip-form)"); };
  /** เซิร์ฟเวอร์ --base ใช้ที่เก็บจำลอง (โปรเซสที่ฟังพอร์ตมีเครื่องหมาย pid) — ไม่ใช่ ⇒ ห้ามอัปผ่านเบราว์เซอร์ (จะขึ้นที่เก็บจริง) */
  const stubOk = (): boolean => { try { const pid = execFileSync("ss", ["-ltnpH", `sport = :${BASE.split(":").at(-1)}`], { encoding: "utf8" }).match(/pid=(\d+)/)?.[1]; return !!pid && existsSync(join(FAKE.DIR, `pid-${pid}`)); } catch { return false; } };
  const needB = () => { const w = need(); if (!stubOk()) throw new SkipErr("เซิร์ฟเวอร์ --base ไม่ได้ใช้ที่เก็บจำลอง — เปิดด้วย scripts/qc-trips-serve-slip.sh"); return w; };

  // ── จอ ──
  const custPage = async (w: World, b: Buy, o: { width?: number; lang?: string; qs?: string; js?: boolean } = {}): Promise<{ p: Any; x: Ctx }> => {
    const x = await newCtx(); await x.c.setCookie(...[...b.jar].map(([name, value]) => ({ name, value, domain: "127.0.0.1", path: `/s/${w.tSlug}/${b.unitSlug}/ticket`, httpOnly: true, secure: true, sameSite: "Lax" })));
    const p = await page(x, o.width ?? 390); if (o.js === false) await p.setJavaScriptEnabled(false); await go(p, `/s/${w.tSlug}/${b.unitSlug}/ticket/order/${b.code}?lang=${o.lang ?? "th"}${o.qs ?? ""}`); await p.waitForSelector(tid("tb-order")); return { p, x };
  };
  const upload = async (p: Any, file: string) => { const h = await p.$(tid("tb-slip-file")); ok(h, "ไม่มีช่องไฟล์"); await h.uploadFile(file); await sleep(300); await click(p, tid("tb-slip-submit")); };
  const slipSt = async (p: Any) => ((await count(p, tid("tb-slip"))) ? attr(p, tid("tb-slip"), "data-state") : "-");
  const waitSlip = (p: Any, s: string, ms = 45_000) => until(async () => { try { return await slipSt(p); } catch { return "?"; } }, (v) => v === s, `ส่วนสลิป = ${s}`, ms);
  const shopPage = async (w: World, who: string, path_: string, o: { width?: number; lang?: string } = {}): Promise<{ p: Any; x: Ctx; status: number }> => {
    const x = await newCtx(); const token = `k13b2${randomBytes(24).toString("base64url")}`;
    await ins("Session", { id: rid("se"), userId: U[who], tokenHash: createHash("sha256").update(token).digest("hex"), userAgent: "k13b2qc", idleExpiresAt: new Date(Date.now() + 7_200_000), expiresAt: new Date(Date.now() + 7_200_000) });
    await x.c.setCookie(...[["shark_session", token], ["shark_tenant", who === "ownB" ? w.tB : w.tA], ["LOCALE", o.lang ?? "th"], ["lang", o.lang ?? "th"]].map(([name, value]) => ({ name, value, domain: "127.0.0.1", path: "/" })));
    const p = await page(x, o.width ?? 1440); const r = await go(p, path_); return { p, x, status: Number(r?.status() ?? 0) };
  };
  const SL = (w: World, unitSlug = w.uSlug) => `/app/u/${unitSlug}/ticket/slips`;
  const rowSel = (id: string) => `${tid("ticket-slip-row")}[data-slip="${id}"]`;
  const typeIn = async (p: Any, sel: string, v: string) => { const h = await p.$(sel); ok(h, `ไม่มี ${sel}`); await h.click({ clickCount: 3 }); await h.type(v); };
  const done = async (x: Ctx, p: Any) => { await closeP(p); await closeC(x); };
  const EVENT_KEY = (id: string) => `ticket.order.paidAfterCancel#${id}`;
  const unapplied = async (w: World, slipId: string, who = "own") => A((await call(FAC.listTicketSlipUnapplied, ctxA(w, who), { unitId: w.uA })).items).find((i) => i.slipId === slipId);

  // ═══════════════ PC ตัวควบคุมบวก (โค้ดที่มีแล้ว) ═══════════════
  console.log("\n── PC: ตัวควบคุมบวก ──");
  await st("PC-1", "เส้นเดิมครบวงระดับบริการ: ซื้อ → แนบ File จริง → คิวร้านเห็น → อนุมัติ → consumer ⇒ PAID + ตั๋ว + หลักฐานผู้จ่าย 1 · ปิดสวิตช์ ⇒ enabled false", async () => {
    const w = world(); const b = await buy(w, { qty: 2 }); eq(R(await slipState(w, b)).canSubmit, true, "ส่งได้"); const s = await sendSlip(w, b); ok(s.ok === true, fmt(s));
    const row = A((await call(FAC.listTicketSlipQueue, ctxA(w, "rv"), { unitId: w.uA })).items).find((i) => i.orderId === b.orderId); eq([row?.orderCode, row?.orderStatus, row?.expectedSatang], [b.code, "PENDING", b.total], "คิว");
    const d = await decideRaw(w, String(row?.slipId), "APPROVE"); ok(d.ok === true, fmt(d)); await deliver(w, String(row?.slipId)); await deliver(w, String(row?.slipId));
    const o = R(R(await call(TB.loadTicketOrder, inp(w, b.jar, newIp(), { code: b.code }))).order); eq([o.status, A(o.tickets).length, await paidAudits(b)], ["PAID", 2, 1], "ผล");
    const off = await buy(w, { unitSlug: uSlugOff, ev: await offEvent(w) }); eq([R(await slipState(w, off)).enabled, R(await sendSlip(w, off)).code], [false, "UNAVAILABLE"], "สวิตช์ปิด");
  });
  await st("PC-2", "รูปสลิป: ผู้มีสิทธิ์เปิดได้ด้วยลิงก์ชั่วคราว · ไม่มีลายเซ็น · ไม่ล็อกอิน · พนักงานอื่นใช้ลิงก์ของคนอื่น · ร้านอื่น ⇒ เปิดไม่ได้ · ผู้ไม่มีสิทธิ์ตรวจสลิปขอลิงก์ไม่ได้ · ไบต์ตรงกับที่ลูกค้าส่ง", async () => {
    const w = needB(); const b = await buy(w); const img = pngOf(32); const s = await sendSlip(w, b, img); ok(s.ok === true, fmt(s)); const [sl] = await slips(b.orderId);
    const lk = await call(SV.slipFileUrl, { userId: U.rv }, { tenantId: w.tA }, sl.id); ok(lk.ok === true, fmt(lk)); const url = String(lk.url).replace(/^https?:\/\/[^/]+/, ""); ok(Date.parse(String(lk.expiresAt)) - Date.now() <= 301_000, "อายุ ≤ 300 วิ");
    const get = async (p: Any, u: string) => p.evaluate(async (x: string) => { const r = await fetch(x); return [r.status, (await r.arrayBuffer()).byteLength]; }, u) as Promise<number[]>;
    const base0 = `/s/${w.tSlug}/${w.uSlug}/ticket`; const rv = await shopPage(w, "rv", base0), mk = await shopPage(w, "mk", base0), ob = await shopPage(w, "ownB", base0), an = await custPage(w, b);
    try { eq(await get(rv.p, url), [200, img.length], "ผู้มีสิทธิ์"); eq([(await get(rv.p, url.split("?")[0]))[0], (await get(an.p, url))[0], (await get(mk.p, url))[0], (await get(ob.p, url))[0]], [403, 403, 403, 403], "ไม่มีลายเซ็น/ลูกค้า/พนักงานอื่น/ร้านอื่น"); }
    finally { for (const z of [rv, mk, ob, an]) await done(z.x, z.p); }
    eq([(await call(SV.slipFileUrl, { userId: U.mk }, { tenantId: w.tA }, sl.id)).code, (await call(SV.slipFileUrl, { userId: U.ownB }, { tenantId: w.tB }, sl.id)).code], ["PERMISSION_DENIED", "NOT_FOUND"], "ขอลิงก์");
  });
  await st("PC-3", "สวิตช์ปิด (หน่วยอื่น): หน้าออเดอร์ไม่มีส่วนสลิป มี QR ยอด นาฬิกา ปุ่มยกเลิกครบเหมือนเดิม · กดยกเลิกได้", async () => {
    const w = need(); const b = await buy(w, { unitSlug: uSlugOff, ev: await offEvent(w) }); const { p, x } = await custPage(w, b);
    try { eq([await count(p, '[data-testid^="tb-slip"]'), await count(p, 'input[type="file"]'), await count(p, tid("tb-pay-qr")), Number(await attr(p, tid("tb-amount"), "data-satang")), await count(p, tid("tb-timer")), await count(p, tid("tb-cancel"))], [0, 0, 1, b.total, 1, 1], "หน้าเดิม"); await click(p, tid("tb-cancel")); await until(() => stOf(b), (s) => s === "CANCELLED", "ยกเลิก"); }
    finally { await done(x, p); }
  });

  // ═══════════════ N ไฟล์/ข้อความ ═══════════════
  console.log("\n── N: ไฟล์ · ข้อความ ──");
  const missMsg = (keys: string[]) => keys.filter((k) => !MSG.th[k]?.trim() || !MSG.en[k]?.trim()); const thaiEn = (pre: string) => Object.entries(MSG.en).filter(([k, v]) => k.startsWith(pre) && /[ก-ฺเ-๛]/.test(v)).map(([k]) => k);
  await st("N-1", "[b2b] ข้อความลูกค้า: 3 รหัสสลิป + ทุกสถานะของส่วนสลิป มีไทย/อังกฤษ ชุดคีย์เท่ากัน อังกฤษไม่มีอักษรไทย · ตัวกรอง err รับ TICKET_SLIP_ERROR_CODES ในสามไฟล์", () => {
    custMiss(); eq(missMsg(["SLIP_LIMIT", "SLIP_PENDING", "SLIP_CONTACT_SHOP"].map((c) => `buy.err.${c}`)), [], "รหัส"); eq(missMsg(["NONE", "REJECTED", "WAITING", "APPROVED", "LIMIT", "CLOSED"].map((c) => `buy.slip.state.${c}`).concat(["existing", "sending", "left", "seatUntil", "noCancel", "received", "file", "send"].map((c) => `buy.slip.${c}`))), [], "สถานะ");
    eq(Object.keys(MSG.th).filter((k) => k.startsWith("buy.")).sort(), Object.keys(MSG.en).filter((k) => k.startsWith("buy.")).sort(), "ชุดคีย์"); eq(thaiEn("buy."), [], "ไทยในอังกฤษ");
    for (const f of [`${PAGE_DIR}/actions.ts`, `${PAGE_DIR}/order/[code]/page.tsx`, `${PAGE_DIR}/checkout/page.tsx`]) ok(/TICKET_SLIP_ERROR_CODES|isTicketBuyErrorCode/.test(src(f)), `ตัวกรอง ${f}`);
  });
  await st("N-2", "[b2a] ข้อความร้าน slips.*: เหตุ 16 ตัวของชั้นสลิป · เหตุเงินไม่ลง 6 + PAID ที่ยอดขาด · รหัสผลของคำสั่ง · ไทย/อังกฤษครบ อังกฤษไม่มีอักษรไทย", async () => {
    shopMiss(); const SH = R(await import("@/lib/payment/slip-shared")); const reasons = Object.keys(R(SH.SLIP_REASON_TH)); eq(reasons.length, 16, "จำนวนเหตุ"); eq(missMsg(reasons.map((r) => `slips.reason.${r}`)), [], "เหตุ");
    eq(missMsg(["NOT_APPLIED", "PAY_FAILED", "AMOUNT_SHORT", "AMOUNT_SHORT_PAID", "ORDER_CANCELLED", "EVENT_CANCELLED", "DUPLICATE_PAYMENT"].map((r) => `slips.unapplied.${r}`)), [], "เงินไม่ลง"); eq(missMsg(["FORBIDDEN", "VALIDATION", "INVALID_STATE", "DUPLICATE", "ORDER_CHANGED", "UNKNOWN"].map((r) => `slips.err.${r}`)), [], "รหัส"); eq(thaiEn("slips."), [], "ไทยในอังกฤษ"); eq(Object.keys(MSG.th).filter((k) => k.startsWith("slips.")).sort(), Object.keys(MSG.en).filter((k) => k.startsWith("slips.")).sort(), "ชุดคีย์");
  });
  await st("N-3", "[b2a] ทางเข้าร้าน: action เรียกบริการของตั๋ว (ไม่เรียก decideSlip/slipFileUrl/prisma ตรงจากจอหรือ action) · มี scheduleDrain ในทางตัดสิน · แถบแท็บมีลิงก์ /ticket/slips", () => {
    shopMiss(); svcMiss("decideTicketSlipAs"); const act = src("src/lib/modules/ticket/actions.ts"); const scr = [SLIPS_PAGE, ...walk("src/components/ticket")].map(src).join("\n"); ok(/decideTicketSlipAs/.test(act) && /ticketSlipImageAs/.test(act), "action"); ok(!/slip-verify/.test(act + scr), "ห้ามเรียกชั้นสลิปกลางตรง"); ok(!/@\/lib\/core\/db|@prisma\/client/.test(scr), "จออ่านฐานตรง"); ok(/scheduleDrain/.test(act + src("src/lib/modules/ticket/slip-review.ts")), "scheduleDrain"); ok(/\/slips`/.test(src("src/components/ticket/TicketTabs.tsx")), "แท็บ");
  });
  await st("N-4", "[b2b] action ส่งสลิปของลูกค้า: ผ่าน platform submitTicketSlip · ส่งค่าจากฟอร์มตรง (ไม่ arrayBuffer) · ไม่ส่ง opts/deps · ไม่มี route handler ใต้ ticket/ · จอไม่คิดเลขเงิน", () => {
    custMiss(); const act = src(`${PAGE_DIR}/actions.ts`); ok(/submitTicketSlip\(/.test(act), "ไม่เรียก submitTicketSlip"); ok(!/arrayBuffer|deps\s*:|\bput\s*:/.test(act), "อ่านไบต์/ส่ง deps"); eq(walk(PAGE_DIR).filter((f) => /\/route\.tsx?$/.test(f)), [], "route handler");
    const hits = [...custSrc().matchAll(/[^\n]*(?:[Ss]atang\s*[*+\-]\s*\w|\w\s*[*+]\s*[\w.]*[Ss]atang\b)[^\n]*/g)].map((m) => m[0].trim().slice(0, 90)); eq(hits, [], "คิดเลขเงิน");
  });

  // ═══════════════ A บริการที่ขาด (b2a) ═══════════════
  console.log("\n── A: บริการตัดสินสลิปของตั๋ว ──");
  const dec = (w: World, slipId: string, decision: string, extra: Rec = {}, who = "own") => call(FAC.decideTicketSlipAs, ctxA(w, who), { unitId: w.uA, slipId, decision, ...(decision === "APPROVE" ? { transRef: REF(), seenOrderStatus: "PENDING" } : { reason: "ไม่พบยอดในบัญชี" }), ...extra });
  const withSlip = async (w: World, o: Parameters<typeof buy>[1] = {}) => { const b = await buy(w, o); const s = await sendSlip(w, b); ok(s.ok === true, fmt(s)); return { b, id: (await slips(b.orderId))[0].id }; };
  await st("A-1", "อนุมัติ ⇒ ok APPROVED · consumer ลงเงินแล้ว PAID + หลักฐานผู้จ่าย 1 · ปฏิเสธ ⇒ REJECTED ออเดอร์ยัง PENDING ลูกค้าส่งใบใหม่ได้", async () => {
    const w = world(); const x = await withSlip(w), y = await withSlip(w); svcMiss("decideTicketSlipAs"); const a = await dec(w, x.id, "APPROVE"); eq([a.ok, a.status], [true, "APPROVED"], fmt(a)); await deliver(w, x.id); eq([await stOf(x.b), await paidAudits(x.b)], ["PAID", 1], "ลงเงิน");
    const r = await dec(w, y.id, "REJECT"); eq([r.ok, r.status, r.orderCancelled ?? false, await stOf(y.b)], [true, "REJECTED", false, "PENDING"], fmt(r)); const s2 = await sendSlip(w, y.b); eq([s2.ok, (await slips(y.b.orderId)).map((s) => s.status)], [true, ["REJECTED", "NEEDS_REVIEW"]], "ส่งใหม่");
  });
  await st("A-2", "ปฏิเสธ + ยกเลิก ⇒ สลิป REJECTED · ออเดอร์ CANCELLED · hold RELEASED · held ของรอบลดเท่าจำนวนใบทันที · ลูกค้าเห็นเหตุ SHOP", async () => {
    const w = world(); const x = await withSlip(w); const h0 = await heldOf(x.b); svcMiss("decideTicketSlipAs"); const r = await dec(w, x.id, "REJECT_CANCEL"); const h1 = await heldOf(x.b); eq([r.ok, r.status, r.orderCancelled, await stOf(x.b), h1.hold, h0.held - h1.held, (await slips(x.b.orderId))[0].status], [true, "REJECTED", true, "CANCELLED", "RELEASED", 1, "REJECTED"], fmt(r));
    eq(R(R(await call(TB.loadTicketOrder, inp(w, x.b.jar, newIp(), { code: x.b.code }))).order).cancelReason, "SHOP", "เหตุ");
  });
  await st("A-3", "ปฏิเสธ + ยกเลิก ห้ามยกเลิกออเดอร์ที่จ่ายแล้ว: ร้านรับเงินไปก่อน ⇒ ORDER_CHANGED · ออเดอร์ยัง PAID บิลไม่ถูก void · สลิปยังรอตรวจ", async () => {
    const w = world(); const x = await withSlip(w); const m = await call(FAC.markPaidAs, ctxA(w), { unitId: w.uA, orderId: x.b.orderId }); ok(m.ok === true, fmt(m)); svcMiss("decideTicketSlipAs"); const r = await dec(w, x.id, "REJECT_CANCEL"); eq([r.ok, r.code, R(r.details).status, await stOf(x.b), (await slips(x.b.orderId))[0].status], [false, "ORDER_CHANGED", "PAID", "PAID", "NEEDS_REVIEW"], fmt(r));
  });
  await st("A-4", "พร้อมกัน: อนุมัติสองคน ⇒ ชนะ 1 แพ้ INVALID_STATE · ลงเงินครั้งเดียว · อนุมัติ ∥ ปฏิเสธ+ยกเลิก ⇒ ไม่มีทางที่สลิป APPROVED แล้วออเดอร์ถูกคำสั่งนี้ยกเลิก (6 คู่)", async () => {
    const w = world(); const x = await withSlip(w); const pairs = []; for (let i = 0; i < 6; i++) pairs.push(await withSlip(w)); svcMiss("decideTicketSlipAs");
    const [a, b] = await Promise.all([dec(w, x.id, "APPROVE"), dec(w, x.id, "APPROVE", {}, "rc")]); eq([[a.ok, b.ok].filter((v) => v === true).length, [a, b].find((r) => r.ok !== true)?.code], [1, "INVALID_STATE"], fmt([a, b])); await Promise.all([deliver(w, x.id), deliver(w, x.id)]); eq([await stOf(x.b), await paidAudits(x.b)], ["PAID", 1], "ลงเงินครั้งเดียว");
    const bad: unknown[] = []; for (const y of pairs) { const [p, c] = await Promise.all([dec(w, y.id, "APPROVE"), dec(w, y.id, "REJECT_CANCEL", {}, "rc")]); const s = (await slips(y.b.orderId))[0].status, o = await stOf(y.b); if ((p.ok === true) === (c.ok === true) || (s === "APPROVED") !== (p.ok === true) || (s === "APPROVED" && o === "CANCELLED")) bad.push([p, c, s, o]); } eq(bad, [], "คู่แข่ง");
  });
  await st("A-5", "ออเดอร์ถูกยกเลิกแล้ว: seenOrderStatus PENDING ⇒ ORDER_CHANGED{status:CANCELLED} สลิปยังรอตรวจ · seen CANCELLED (รับทราบ) ⇒ อนุมัติได้ · ไม่ออกตั๋ว · ขึ้นรายการเงินไม่ลง ORDER_CANCELLED · ไม่ส่ง seen ⇒ VALIDATION", async () => {
    const w = world(); const x = await withSlip(w); const c = await call(FAC.cancelOrderAs, ctxA(w), { unitId: w.uA, orderId: x.b.orderId }); ok(c.ok === true, fmt(c)); svcMiss("decideTicketSlipAs"); const n = await dec(w, x.id, "APPROVE", { seenOrderStatus: undefined }); eq(n.code, "VALIDATION", "ไม่ส่ง seen");
    const r = await dec(w, x.id, "APPROVE"); eq([r.ok, r.code, R(r.details).status, (await slips(x.b.orderId))[0].status], [false, "ORDER_CHANGED", "CANCELLED", "NEEDS_REVIEW"], fmt(r)); const y = await dec(w, x.id, "APPROVE", { seenOrderStatus: "CANCELLED" }); eq(y.ok, true, fmt(y)); await deliver(w, x.id); eq([await stOf(x.b), await paidAudits(x.b), (await unapplied(w, x.id))?.reason], ["CANCELLED", 0, "ORDER_CANCELLED"], "ผล");
  });
  await st("A-6", "สิทธิ์: ผู้ตรวจสลิปอนุมัติ/ปฏิเสธได้ แต่ปฏิเสธ+ยกเลิกต้องมี ticket.order.cancel ด้วย (ไม่มี ⇒ FORBIDDEN สลิปไม่ถูกแตะ) · รับเงินอย่างเดียว ⇒ FORBIDDEN · ร้านอื่น/หน่วยอื่น/สลิปโดเมนอื่น/ไม่มีจริง ⇒ NOT_FOUND · อินพุตเกิน ⇒ VALIDATION", async () => {
    const w = world(); const x = await withSlip(w), y = await withSlip(w); const hot = await mkSlip(w, y.b, { domain: "HOTEL" }), oth = await mkSlip(w, y.b, { unitId: uN }); svcMiss("decideTicketSlipAs");
    const got = [await dec(w, x.id, "REJECT_CANCEL", {}, "rv"), await dec(w, x.id, "APPROVE", {}, "mk"), await call(FAC.decideTicketSlipAs, { tenantId: w.tB, actorUserId: U.ownB }, { unitId: w.uB, slipId: x.id, decision: "REJECT", reason: "x" }), await dec(w, x.id, "REJECT", { unitId: uN }), await dec(w, hot, "REJECT"), await dec(w, oth, "REJECT"), await dec(w, "ไม่มีจริง", "REJECT"), await dec(w, x.id, "REJECT", { tenantId: w.tB })].map((r) => r.code);
    eq(got, ["FORBIDDEN", "FORBIDDEN", "NOT_FOUND", "NOT_FOUND", "NOT_FOUND", "NOT_FOUND", "NOT_FOUND", "VALIDATION"], "ตาราง"); eq([(await slips(x.b.orderId))[0].status, await stOf(x.b), R((await q(`SELECT status FROM "PaymentSlip" WHERE id = $1`, [hot]))[0]).status], ["NEEDS_REVIEW", "PENDING", "NEEDS_REVIEW"], "ไม่ถูกแตะ"); const r = await dec(w, x.id, "REJECT", {}, "rv"); eq(r.ok, true, `ตัวควบคุมบวก ${fmt(r)}`);
  });
  await st("A-7", "อินพุต: อนุมัติไม่มี/ผิดรูปเลขอ้างอิง ⇒ VALIDATION fields transRef · เลขซ้ำใบอื่น ⇒ DUPLICATE · ปฏิเสธไม่มีเหตุผล ⇒ VALIDATION fields reason · ตัดสินไปแล้ว ⇒ INVALID_STATE · decision APPROVE_PARTIAL ⇒ VALIDATION", async () => {
    const w = world(); const x = await withSlip(w), y = await withSlip(w); svcMiss("decideTicketSlipAs"); const f = (r: Rec) => [r.code, R(r.details).fields]; const ref = REF();
    eq([f(await dec(w, x.id, "APPROVE", { transRef: "" })), f(await dec(w, x.id, "APPROVE", { transRef: "!!" })), f(await dec(w, x.id, "REJECT", { reason: "  " })), (await dec(w, x.id, "APPROVE_PARTIAL", { reason: "x" })).code], [["VALIDATION", ["transRef"]], ["VALIDATION", ["transRef"]], ["VALIDATION", ["reason"]], "VALIDATION"], "ช่อง"); eq((await dec(w, x.id, "APPROVE", { transRef: ref })).ok, true, "ใบแรก"); eq([(await dec(w, y.id, "APPROVE", { transRef: ref })).code, (await dec(w, x.id, "REJECT")).code], ["DUPLICATE", "INVALID_STATE"], "ซ้ำ/ตัดสินแล้ว");
  });
  await st("A-8", "จัดการแล้ว: ออเดอร์ยกเลิก/จ่ายซ้ำ ⇒ ok ซ้ำได้ แถวหายจากรายการ · audit 1 แถว (ผู้กด · ไม่มีชื่อ/เบอร์) · ออเดอร์ยัง PENDING ⇒ STATE_CONFLICT แถวอยู่ · สลิปที่ไม่อยู่ในรายการ ⇒ NOT_FOUND · ไม่มีสิทธิ์ ⇒ FORBIDDEN", async () => {
    const w = world(); const a = await buy(w), p = await buy(w), ok1 = await withSlip(w); await call(FAC.cancelOrderAs, ctxA(w), { unitId: w.uA, orderId: a.orderId }); const sa = await mkSlip(w, a, { status: "APPROVED" }), sp = await mkSlip(w, p, { status: "APPROVED", amount: 100, partial: true }); await deliver(w, sa); await deliver(w, sp); ok((await unapplied(w, sa)) && (await unapplied(w, sp)), "ฟิกซ์เจอร์ต้องอยู่ในรายการ"); svcMiss("resolveTicketSlipUnapplied");
    const rs = (id: string, who = "rv") => call(FAC.resolveTicketSlipUnapplied, ctxA(w, who), { unitId: w.uA, slipId: id }); eq((await rs(sa, "mk")).code, "FORBIDDEN", "สิทธิ์"); const two = await Promise.all([rs(sa), rs(sa)]); eq(two.map((r) => r.ok), [true, true], fmt(two)); eq([await unapplied(w, sa), (await rs(sp)).code, !!(await unapplied(w, sp)), (await rs(ok1.id)).code], [undefined, "STATE_CONFLICT", true, "NOT_FOUND"], "ผล");
    const au = await q(`SELECT "actorId", "after"::text AS a FROM "AuditLog" WHERE action = 'ticket.slip.unapplied.resolved' AND "tenantId" = $1`, [w.tA]); eq([au.length, au[0]?.actorId, /0891231180|ผู้ซื้อ/.test(String(au[0]?.a))], [1, U.rv, false], "audit");
  });
  await st("A-9", "รูปสลิป ticketSlipImageAs: ผู้ตรวจ ⇒ url อายุ ≤ 300 วิ · รับเงินอย่างเดียว ⇒ FORBIDDEN · หน่วย/ร้าน/โดเมนอื่น ⇒ NOT_FOUND", async () => {
    const w = world(); const x = await withSlip(w); const hot = await mkSlip(w, x.b, { domain: "HOTEL" }); svcMiss("ticketSlipImageAs"); const g = (id: string, who = "rv", unitId = w.uA) => call(FAC.ticketSlipImageAs, ctxA(w, who), { unitId, slipId: id }); const r = await g(x.id); ok(r.ok === true && /^\/api\/files\//.test(String(r.url).replace(/^https?:\/\/[^/]+/, "")) && Date.parse(String(r.expiresAt)) - Date.now() <= 301_000, fmt(r)); eq([(await g(x.id, "mk")).code, (await g(hot)).code, (await g(x.id, "own", uN)).code, (await call(FAC.ticketSlipImageAs, { tenantId: w.tB, actorUserId: U.ownB }, { unitId: w.uB, slipId: x.id })).code], ["FORBIDDEN", "NOT_FOUND", "NOT_FOUND", "NOT_FOUND"], "ปฏิเสธ");
  });
  await st("A-10", "จำนวนครั้งที่เหลือ loadTicketSlip.remaining: 5 → ถูกปฏิเสธทีละใบ 4 3 2 1 0 · 0 ⇒ canSubmit false และส่งจริงได้ SLIP_LIMIT · ใบรอตรวจ = นับแล้ว", async () => {
    const w = world(); const b = await buy(w); const s0 = await slipState(w, b); ok(s0.ok === true, fmt(s0)); if (!("remaining" in s0)) throw new NotBuilt("loadTicketSlip.remaining"); const got = [s0.remaining]; for (let i = 0; i < 5; i++) { await mkSlip(w, b, { status: "REJECTED" }); got.push((await slipState(w, b)).remaining); } eq(got, [5, 4, 3, 2, 1, 0], "เหลือ"); eq([(await slipState(w, b)).canSubmit, (await sendSlip(w, b)).code], [false, "SLIP_LIMIT"], "ครบ"); const c = await buy(w); await sendSlip(w, c); eq((await slipState(w, c)).remaining, 4, "รอตรวจ");
  });

  await st("A-11", "ปฏิเสธ + ยกเลิก แข่งกับการรับเงิน (เงินเข้าหลังตรวจสถานะ ก่อนถึงขั้นยกเลิก · จัดจังหวะด้วยล็อกแถวออเดอร์) ⇒ ไม่ยกเลิกออเดอร์ที่จ่ายแล้ว · ตอบความจริง orderCancelled false", async () => {
    const w = world(); const x = await withSlip(w); svcMiss("decideTicketSlipAs"); const c = await pool.connect(); let r: Rec = {};
    try { await c.query("BEGIN"); await c.query(`UPDATE "TicketOrder" SET status = 'PAID', "paidAt" = now() WHERE id = $1`, [x.b.orderId]); const run = dec(w, x.id, "REJECT_CANCEL"); await until(async () => (await slips(x.b.orderId))[0].status, (s) => s === "REJECTED", "ถึงขั้นหลังปฏิเสธ", 4_000); await sleep(300); await c.query("COMMIT"); r = await run; } finally { await c.query("ROLLBACK").catch(() => undefined); c.release(); }
    eq([r.ok, r.status, r.orderCancelled, await stOf(x.b)], [true, "REJECTED", false, "PAID"], fmt(r));
  });

  await st("A-12", "แจ้งเตือนสลิปเข้า: ผู้มีสิทธิ์ตรวจสลิปของหน่วย (เจ้าของ rv rc) คนละ 1 · รับเงินอย่างเดียวไม่ได้ · ส่งซ้ำ/พร้อมกันไม่แจ้งซ้ำ · ไม่มีเลขออเดอร์/เบอร์ · ร้านอื่น 0 · สลิปที่ถูกตีซ้ำทันทีไม่แจ้ง", async () => {
    const w = world(); const notes = async () => q<{ recipientUserId: string; title: string; body: string }>(`SELECT "recipientUserId", title, body FROM "AppNotification" WHERE "tenantId" = $1 AND title LIKE '%รอตรวจ%'`, [w.tA]); await pool.query(`DELETE FROM "AppNotification" WHERE "tenantId" = $1`, [w.tA]);
    const b = await buy(w), img = pngOf(24); const rs = await Promise.all([sendSlip(w, b, img), sendSlip(w, b, pngOf(24))]); ok(rs.some((r) => r.ok === true), fmt(rs)); await sendSlip(w, b, pngOf(24)); const n = await notes(); eq(n.map((x) => x.recipientUserId).sort(), [U.own, U.rv, U.rc].sort(), "ผู้รับ");
    ok(!n.some((x) => `${x.title}${x.body}`.includes("1180") || `${x.title}${x.body}`.includes(b.code)) && /฿350\.00/.test(n[0].body) && /กันที่นั่งไว้ถึง \d\d:\d\d/.test(n[0].body), n[0].body); eq(await n1(`SELECT count(*)::int n FROM "AppNotification" WHERE "tenantId" = $1`, [w.tB]), 0, "ร้านอื่น");
    const kept = await q<{ status: string }>(`SELECT status FROM "PaymentSlip" WHERE "refId" = $1 AND "imageHash" = $2`, [b.orderId, createHash("sha256").update(img).digest("hex")]); const c = await buy(w); const im2 = kept.length ? img : pngOf(24); if (!kept.length) { const z = await buy(w); await sendSlip(w, z, im2); } const before = (await notes()).length; await sendSlip(w, c, im2); eq([(await slips(c.orderId))[0]?.status, (await notes()).length], ["REJECTED", before], "ถูกตีซ้ำ");
  });
  await st("A-13", "รับเงินขณะสลิปรอตรวจ (บริการ markPaidNoSlipAs): STATE_CONFLICT/SLIP_WAITING ออเดอร์ยัง PENDING ทั้งเจ้าของและผู้รับเงินอย่างเดียว · ปฏิเสธสลิปแล้ว ⇒ รับได้ · ไม่มีสิทธิ์ ⇒ FORBIDDEN · หน่วยอื่น ⇒ NOT_FOUND", async () => {
    const w = world(); const x = await withSlip(w); svcMiss("markPaidNoSlipAs"); const pay = (who: string, unitId = w.uA) => call(FAC.markPaidNoSlipAs, ctxA(w, who), { unitId, orderId: x.b.orderId }); const a = await pay("own"), b = await pay("mk"); eq([a.code, a.reason, b.code, b.reason, await stOf(x.b)], ["STATE_CONFLICT", "SLIP_WAITING", "STATE_CONFLICT", "SLIP_WAITING", "PENDING"], fmt([a, b])); eq((await pay("own", uN)).code, "NOT_FOUND", "หน่วยอื่น");
    ok((await dec(w, x.id, "REJECT")).ok === true, "ปฏิเสธ"); eq([(await pay("rv")).code, (await pay("mk")).ok, await stOf(x.b)], ["FORBIDDEN", true, "PAID"], "หลังปฏิเสธ");
  });
  await st("A-14", "ยอดในสลิปต่ำกว่ายอดออเดอร์ ⇒ อนุมัติไม่ได้ (fields amountSatang) · ปฏิเสธ+ยกเลิกบนออเดอร์ที่ยกเลิกแล้ว ⇒ ORDER_CHANGED · NOT_APPLIED ของออเดอร์ที่ยกเลิก ⇒ จัดการไม่ได้จนคิวสรุปเหตุ · จำนวนบนแท็บ = คิว", async () => {
    const w = world(); const b = await buy(w); const s = await mkSlip(w, b, { amount: 100 }); svcMiss("decideTicketSlipAs", "ticketSlipWaitingCount"); const r = await dec(w, s, "APPROVE"); eq([r.code, R(r.details).fields], ["VALIDATION", ["amountSatang"]], fmt(r)); await call(FAC.cancelOrderAs, ctxA(w), { unitId: w.uA, orderId: b.orderId }); const c = await dec(w, s, "REJECT_CANCEL"); eq([c.code, R(c.details).status], ["ORDER_CHANGED", "CANCELLED"], fmt(c));
    const n = await mkSlip(w, b, { status: "APPROVED" }); const rs = () => call(FAC.resolveTicketSlipUnapplied, ctxA(w), { unitId: w.uA, slipId: n }); eq((await rs()).code, "STATE_CONFLICT", "NOT_APPLIED"); await deliver(w, n); eq((await rs()).ok, true, "หลังคิวสรุป");
    eq([(await call(FAC.ticketSlipWaitingCount, ctxA(w, "rv"), { unitId: w.uA })).total, (await call(FAC.ticketSlipWaitingCount, ctxA(w, "mk"), { unitId: w.uA })).code], [(await call(FAC.listTicketSlipQueue, ctxA(w), { unitId: w.uA })).total, "FORBIDDEN"], "จำนวน");
  });
  /** หน่วยตั๋วแยกที่ผูก POS (บิลจริง) — ไม่กระทบหน่วย uA ของข้ออื่น */
  let posU: { id: string; slug: string; ev: Ev } | null = null;
  const posUnit = async (w: World) => { if (posU) return posU; const id = rid("uP"), slug = `pq-${STAMP}`; await ins("BusinessUnit", { id, tenantId: w.tA, type: "TICKET", name: "หน่วยตั๋วผูก POS", slug, settings: "{}", updatedAt: new Date() }); await setSwitch(w, "UNIT", id, true); await setKey(w.tA, w.own, SLIP_KEY, id, true); await pool.query(`UPDATE "Membership" SET "unitAccess" = $2::jsonb WHERE "userId" = $1`, [U.rc, JSON.stringify([w.uA, id])]);
    const SYS = R(await import("@/lib/modules/system/service")); const ps = String(R(await (SYS.createSystem as AnyFn)(w.tA, "POS", "POS ตั๋ว b2")).id); await (SYS.linkUnit as AnyFn)(w.tA, ps, id); posU = { id, slug, ev: await evOf(w, id, "งานหน่วยผูก POS") }; return posU; };
  const saleOf = async (id: string) => (await q(`SELECT status::text AS s FROM "PosSale" WHERE "idempotencyKey" = $1`, [`ticket-sale-${id}`])).map((r) => String(r.s));
  /** ตัวนับ sold/held ของทุกรอบในหน่วย = ตั๋วของออเดอร์ที่จ่ายแล้ว / hold ที่ยัง ACTIVE */
  const counters = async (unitId: string) => { const rows = await q(`SELECT s.sold, s.held, (SELECT count(*)::int FROM "TicketAdmission" a JOIN "TicketOrder" o ON o.id = a."orderId" WHERE o."sessionId" = s.id AND o.status = 'PAID' AND a.status <> 'VOID') AS padm, (SELECT COALESCE(sum((l->>'qty')::int), 0)::int FROM "TicketHold" h, jsonb_array_elements(h.lines) l WHERE h."sessionId" = s.id AND h.status = 'ACTIVE') AS hq FROM "TicketSession" s WHERE s."unitId" = $1`, [unitId]); eq(rows.filter((r) => r.sold !== r.padm || r.held !== r.hq), [], "ตัวนับรอบ sold/held"); };
  await st("A-15", "ปฏิเสธ+ยกเลิก ∥ รับเงิน บนหน่วยที่ผูก POS 8 คู่ เหลื่อมจังหวะ ⇒ ไม่มีบิลค้างบนออเดอร์ที่ยกเลิก · ออเดอร์จ่ายแล้วไม่ถูกยกเลิก · orderCancelled = ความจริง · ตัวนับที่นั่งตรง", async () => {
    const w = world(); svcMiss("decideTicketSlipAs"); const P = await posUnit(w); const ps = []; for (let i = 0; i < 8; i++) ps.push(await withSlip(w, { unitSlug: P.slug, ev: P.ev })); const bad: unknown[] = [], seen = new Set<string>();
    for (const [i, y] of ps.entries()) { const [c, m] = await Promise.all([dec(w, y.id, "REJECT_CANCEL", { unitId: P.id }, "rc"), sleep(i * 60).then(() => call(FAC.markPaidAs, ctxA(w), { unitId: P.id, orderId: y.b.orderId }))]); const o = await stOf(y.b), sl = await saleOf(y.b.orderId); seen.add(o); if ((o === "PAID") !== (m.ok === true) || (o === "PAID" && sl[0] !== "PAID") || (o === "CANCELLED" && sl.includes("PAID")) || (c.ok === true && (c.orderCancelled === true) !== (o === "CANCELLED")) || c.ok === "THROW" || m.ok === "THROW") bad.push([i, c, m, o, sl]); }
    eq(bad, [], "คู่ผิด"); ok([...seen].every((s) => s === "PAID" || s === "CANCELLED"), fmt([...seen])); await counters(P.id);
  });
  await st("A-16", "ปฏิเสธ+ยกเลิก ∥ คนที่สองกดเหมือนกัน (3) · ∥ ลูกค้ากดยกเลิกถี่ (3) · ∥ ตัวกวาดหมดเวลา (3) ⇒ ชนะเดียว ออเดอร์ CANCELLED ตอบความจริง ไม่ throw · ตัวนับที่นั่งตรง", async () => {
    const w = world(); svcMiss("decideTicketSlipAs"); const P = await posUnit(w); const bad: unknown[] = []; const mk = () => withSlip(w, { unitSlug: P.slug, ev: P.ev }); const rcn = (id: string, who = "rc") => dec(w, id, "REJECT_CANCEL", { unitId: P.id }, who); const JOB = R(await import("@/lib/modules/ticket/jobs")), DB = R(await import("@/lib/core/db"));
    for (let i = 0; i < 3; i++) { const y = await mk(); const r = await Promise.all([rcn(y.id), rcn(y.id, "own")]); if (r.filter((x) => x.ok === true).length !== 1 || (await stOf(y.b)) !== "CANCELLED") bad.push(["สองคน", r]); }
    for (let i = 0; i < 3; i++) { const y = await mk(); let stop = false; const cust = (async () => { for (let k = 0; k < 40 && !stop; k++) if ((await call(TB.cancelTicketOrder, inp(w, y.b.jar, newIp(), { code: y.b.code }, P.slug))).ok === true) return; })(); await sleep(300); const c = await rcn(y.id); stop = true; await cust; if (c.orderCancelled !== true || (await stOf(y.b)) !== "CANCELLED") bad.push(["ลูกค้า", c]); }
    for (let i = 0; i < 3; i++) { const y = await mk(); await pool.query(`UPDATE "TicketHold" SET "expiresAt" = now() - interval '5 seconds' WHERE id = $1`, [y.b.holdId]); const [c] = await Promise.all([rcn(y.id), sleep(150 * i).then(() => (JOB.expireHolds as AnyFn)(DB.prisma, new Date()))]); if ((await stOf(y.b)) !== "CANCELLED" || (c.ok === true && c.orderCancelled !== true) || c.ok === "THROW") bad.push(["กวาด", c]); }
    eq(bad, [], "ผิด"); await counters(P.id);
  });

  // ── รอบแก้ r1 (ผลผู้ตรวจโค้ดอิสระ 23 ธ.ค. · reviews-K1.3b2a-code.md) ──
  const evtRow = (w: World, b: { orderId: string; total: number }, slipId: string, reason: string) => ins("OutboxEvent", { id: rid("ev"), tenantId: w.tA, unitId: w.uA, type: "ticket.order.paidAfterCancel", idempotencyKey: `${EVENT_KEY(slipId)}${reason === "PAY_FAILED" ? "#PAY_FAILED" : ""}`, payload: { orderId: b.orderId, unitId: w.uA, slipId, reason, amountSatang: b.total }, status: "DONE" });
  await st("A-17", "ผู้ช่วย AI ticket_mark_paid ขณะสลิปรอตรวจ / อนุมัติแล้วรอคิวลงเงิน ⇒ throw ข้อความไทย ออเดอร์ยัง PENDING · ปฏิเสธสลิปแล้ว ⇒ รับได้ (M1)", async () => {
    const w = world(); const AI = R(await import("@/lib/ai/proposals")); const run = async (b: Buy) => { const no = String(R((await q(`SELECT "orderNo" FROM "TicketOrder" WHERE id = $1`, [b.orderId]))[0]).orderNo); try { return `ok ${String(await (AI.runKind as AnyFn)({ role: "STAFF", unitAccess: [w.uA], permissions: { "ticket.order.markPaid": true } }, w.tA, "ticket_mark_paid", { orderNo: no }, `qc-${hex()}`, U.mk))}`; } catch (e) { return `throw ${errMsg(e)}`; } };
    const x = await withSlip(w), y = await withSlip(w); svcMiss("decideTicketSlipAs"); ok((await dec(w, y.id, "APPROVE")).ok === true, "อนุมัติ"); const a = await run(x.b), b = await run(y.b); eq([/^throw มีสลิปรอตรวจ ให้ตัดสินที่แท็บสลิปก่อน/.test(a), await stOf(x.b), b.startsWith("throw "), await stOf(y.b)], [true, "PENDING", true, "PENDING"], fmt([a, b]));
    ok((await dec(w, x.id, "REJECT")).ok === true, "ปฏิเสธ"); const c = await run(x.b); eq([c.startsWith("ok "), await stOf(x.b)], [true, "PAID"], `ตัวควบคุมบวก ${c}`);
  });
  await st("A-18", "อนุมัติแล้วรอคิวลงเงิน (ยังไม่มีเหตุ) ⇒ รับเงินซ้อนไม่ได้ · PAY_FAILED / AMOUNT_SHORT ⇒ ร้านกดรับเงินได้ (m1)", async () => {
    const w = world(); const x = await withSlip(w); svcMiss("markPaidNoSlipAs"); const pay = (b: { orderId: string }) => call(FAC.markPaidNoSlipAs, ctxA(w, "mk"), { unitId: w.uA, orderId: b.orderId }); ok((await dec(w, x.id, "APPROVE")).ok === true, "อนุมัติ"); const r = await pay(x.b); eq([r.code, r.reason, await stOf(x.b)], ["STATE_CONFLICT", "SLIP_WAITING", "PENDING"], fmt(r)); await deliver(w, x.id); eq([await stOf(x.b), await paidAudits(x.b)], ["PAID", 1], "คิวลงเงินเอง");
    const f = await buy(w), s = await buy(w); await evtRow(w, f, await mkSlip(w, f, { status: "APPROVED" }), "PAY_FAILED"); const ss = await mkSlip(w, s, { status: "APPROVED", amount: 100, partial: true }); await deliver(w, ss); eq((await unapplied(w, ss))?.reason, "AMOUNT_SHORT", "ฟิกซ์เจอร์"); eq([(await pay(f)).ok, (await pay(s)).ok, await stOf(f), await stOf(s)], [true, true, "PAID", "PAID"], "ตัวควบคุมบวก");
  });
  await st("A-19", "ล็อกของตัวแจ้งเตือนค้าง 10 วิ ⇒ ส่งสลิปยังสำเร็จ และตอบภายใน ~4 วิ (m3)", async () => {
    const w = world(); const x = await withSlip(w); await pool.query(`DELETE FROM "AuditLog" WHERE action = 'ticket.slip.waiting.notified' AND "targetId" = $1`, [x.id]); const c = await pool.connect(); let timer: ReturnType<typeof setTimeout> | null = null;
    try { await c.query("BEGIN"); await c.query(`SELECT pg_advisory_xact_lock(hashtextextended($1::text, 0))`, [`ticket.slip.waiting.notified:${w.tA}:${x.id}`]); timer = setTimeout(() => void c.query("ROLLBACK").catch(() => undefined), 10_000); const t0 = Date.now(); const s = await sendSlip(w, x.b); const ms = Date.now() - t0; eq([s.ok, s.existing], [true, true], fmt(s)); ok(ms > 2_500 && ms < 5_500, `ใช้ ${ms} ms`); } finally { if (timer) clearTimeout(timer); await c.query("ROLLBACK").catch(() => undefined); c.release(); }
  });
  await st("A-20", "รายละเอียดผล: ปฏิเสธ+ยกเลิกที่ขาดสิทธิ์ยกเลิก ⇒ details.action ticket.order.cancel · ขาดสิทธิ์ตรวจสลิป ⇒ payments.slip.review (m7) · ปฏิเสธ ok ⇒ orderStatus จริง: PENDING / CANCELLED (m5) · ธงงานถูกยกเลิก (m4)", async () => {
    const w = world(); const x = await withSlip(w), y = await withSlip(w); svcMiss("decideTicketSlipAs"); const act = async (d: string, who: string) => R((await dec(w, x.id, d, {}, who)).details).action; eq([await act("REJECT_CANCEL", "rv"), await act("REJECT_CANCEL", "mk"), await act("REJECT", "mk")], ["ticket.order.cancel", "payments.slip.review", "payments.slip.review"], "สิทธิ์ที่ขาด");
    await call(FAC.cancelOrderAs, ctxA(w), { unitId: w.uA, orderId: y.b.orderId }); eq([(await dec(w, x.id, "REJECT")).orderStatus, (await dec(w, y.id, "REJECT")).orderStatus], ["PENDING", "CANCELLED"], "orderStatus");
    svcMiss("ticketSlipOrderFlags"); const ev = await extraEvent(w); const e = await withSlip(w, { ev }), n = await withSlip(w); try { await pool.query(`UPDATE "TicketEvent" SET status = 'CANCELLED' WHERE id = $1`, [ev.id]); eq(await call(FAC.ticketSlipOrderFlags, ctxA(w, "rv"), { unitId: w.uA, orderIds: [e.b.orderId, n.b.orderId, x.b.orderId] }), { ok: true, waiting: [e.b.orderId, n.b.orderId], applying: [], eventClosed: [e.b.orderId] }, "ธง"); } finally { await pool.query(`UPDATE "TicketEvent" SET status = 'PUBLISHED' WHERE id = $1`, [ev.id]); }
  });

  // ═══════════════ B จอร้าน (b2a) ═══════════════
  console.log("\n── B: จอคิวสลิปของร้าน ──");
  const openRow = async (w: World, id: string, who = "own", o: { width?: number; lang?: string } = {}) => { const z = await shopPage(w, who, SL(w), o); await z.p.waitForSelector(rowSel(id)); return z; };
  const act = async (p: Any, id: string, btn: string, o: { ref?: string; reason?: string; ack?: boolean } = {}) => { if (o.ack) await click(p, `${rowSel(id)} ${tid("ticket-slip-ack")}`); if (o.ref !== undefined) await typeIn(p, `${rowSel(id)} ${tid("ticket-slip-ref")}`, o.ref); await click(p, `${rowSel(id)} ${tid(`ticket-slip-${btn}`)}`); if (o.reason !== undefined) { await p.waitForSelector(tid("ticket-slip-confirm")); await typeIn(p, tid("ticket-slip-reason"), o.reason); await click(p, tid("ticket-slip-confirm-ok")); } };
  await st("B-1", "คิว: เลขออเดอร์ ยอดที่ต้องจ่าย เบอร์ปิดบัง เหตุ เวลา สถานะออเดอร์ · จำนวนบนหัว = บริการ · เก่าสุดก่อน · รูปเปิดจากปุ่ม (โหลดได้จริง) · อนุมัติ ⇒ ออเดอร์ PAID เอง (scheduleDrain) แถวหาย", async () => {
    const w = needB(); const x = await withSlip(w); shopMiss(); const { p, x: c } = await openRow(w, x.id, "rv"); try {
      const t = await txt(p, rowSel(x.id)); ok(t.includes(x.b.code) && t.includes("1180") && !t.includes("0891231180") && t.includes((x.b.total / 100).toLocaleString("en-US", { minimumFractionDigits: 2 })), t); eq(await attr(p, rowSel(x.id), "data-order-status"), "PENDING", "สถานะ");
      const it = A((await call(FAC.listTicketSlipQueue, ctxA(w), { unitId: w.uA })).items).map((i) => i.slipId); eq([await p.$$eval(tid("ticket-slip-row"), (es: Any[]) => es.map((e) => e.getAttribute("data-slip"))), Number(await attr(p, tid("ticket-slips"), "data-waiting"))], [it, it.length], "ลำดับ/จำนวน");
      await click(p, `${rowSel(x.id)} ${tid("ticket-slip-image-open")}`); await until(async () => p.evaluate((s: string) => { const i = document.querySelector(s) as Any; return !!i && i.complete && i.naturalWidth > 0; }, tid("ticket-slip-image")), (v) => v === true, "รูปโหลด"); eq(await count(p, `${rowSel(x.id)} ${tid("ticket-slip-reject-cancel")}`), 0, "ไม่มีสิทธิ์ยกเลิก ⇒ ไม่มีปุ่ม");
      if (await count(p, tid("ticket-slip-image-close"))) await click(p, tid("ticket-slip-image-close")); await act(p, x.id, "approve", { ref: REF() }); await until(() => stOf(x.b), (s) => s === "PAID", "PAID โดยไม่รอ cron", 40_000); await until(async () => count(p, rowSel(x.id)), (n) => n === 0, "แถวหาย"); eq(await paidAudits(x.b), 1, "ลงเงินครั้งเดียว");
    } finally { await done(c, p); }
  });
  await st("B-2", "ปฏิเสธ (กล่องยืนยัน + เหตุผล) ⇒ REJECTED ออเดอร์อยู่ · ปฏิเสธ+ยกเลิก ⇒ CANCELLED ที่นั่งคืน · อนุมัติโดยไม่ใส่เลขอ้างอิง ⇒ ข้อความผิด ไม่ตัดสิน · สลิปที่คนอื่นตัดสินไปแล้ว ⇒ INVALID_STATE บนจอ", async () => {
    const w = needB(); const a = await withSlip(w), b = await withSlip(w), c = await withSlip(w); shopMiss(); const { p, x } = await openRow(w, a.id, "rc"); try {
      await click(p, `${rowSel(a.id)} ${tid("ticket-slip-approve")}`); await sleep(800); eq((await slips(a.b.orderId))[0].status, "NEEDS_REVIEW", "ไม่มีเลขอ้างอิง"); await act(p, a.id, "reject", { reason: "ไม่พบยอด" }); await until(async () => (await slips(a.b.orderId))[0].status, (s) => s === "REJECTED", "ปฏิเสธ"); eq(await stOf(a.b), "PENDING", "ออเดอร์อยู่");
      await act(p, b.id, "reject-cancel", { reason: "รูปปลอม" }); await until(() => stOf(b.b), (s) => s === "CANCELLED", "ยกเลิก"); eq((await heldOf(b.b)).hold, "RELEASED", "ที่นั่ง"); await until(async () => count(p, rowSel(b.id)), (n) => n === 0, "แถว b หาย"); await decideRaw(w, c.id, "REJECT"); await act(p, c.id, "approve", { ref: REF() }); await until(async () => count(p, `${tid("ticket-slip-error")}[data-code="INVALID_STATE"]`), (n) => n === 1, "ข้อความตัดสินแล้ว");
    } finally { await done(x, p); }
  });
  await st("B-3", "ออเดอร์ยกเลิกแล้ว: คำเตือน (ลูกค้าอาจมีออเดอร์ใหม่) · ปุ่มอนุมัติปิดจนติ๊กรับทราบ · ไม่มีปุ่มปฏิเสธ+ยกเลิก · อนุมัติ ⇒ ไม่ออกตั๋ว ขึ้นรายการเงินไม่ลง → กดจัดการแล้ว ⇒ หาย · ยกเลิกระหว่างเปิดจอ ⇒ ORDER_CHANGED + คำเตือนขึ้น", async () => {
    const w = needB(); const a = await withSlip(w), b = await withSlip(w); await call(FAC.cancelOrderAs, ctxA(w), { unitId: w.uA, orderId: a.b.orderId }); shopMiss(); const { p, x } = await openRow(w, a.id); try {
      eq([await count(p, `${rowSel(a.id)} ${tid("ticket-slip-warn")}[data-status="CANCELLED"]`), await p.$eval(`${rowSel(a.id)} ${tid("ticket-slip-approve")}`, (e: Any) => e.disabled), await count(p, `${rowSel(a.id)} ${tid("ticket-slip-reject-cancel")}`)], [1, true, 0], "คำเตือน"); ok((await txt(p, `${rowSel(a.id)} ${tid("ticket-slip-warn")}`)).includes("ออเดอร์ใหม่"), "ข้อความ");
      await call(FAC.cancelOrderAs, ctxA(w), { unitId: w.uA, orderId: b.b.orderId }); await act(p, b.id, "approve", { ref: REF() }); await until(async () => count(p, `${tid("ticket-slip-error")}[data-code="ORDER_CHANGED"]`), (n) => n === 1, "ORDER_CHANGED"); await until(async () => count(p, `${rowSel(b.id)} ${tid("ticket-slip-warn")}`), (n) => n === 1, "คำเตือนใหม่"); eq((await slips(b.b.orderId))[0].status, "NEEDS_REVIEW", "ยังไม่ตัดสิน");
      await act(p, a.id, "approve", { ref: REF(), ack: true }); await until(async () => (await unapplied(w, a.id))?.reason, (r) => r === "ORDER_CANCELLED", "รายการเงินไม่ลง", 40_000); eq([await stOf(a.b), await paidAudits(a.b)], ["CANCELLED", 0], "ไม่ออกตั๋ว"); await go(p, SL(w)); const ur = `${tid("ticket-unapplied-row")}[data-slip="${a.id}"]`; eq([await attr(p, ur, "data-reason"), await count(p, `${ur} ${tid("ticket-unapplied-pay")}`)], ["ORDER_CANCELLED", 0], "แถว"); await click(p, `${ur} ${tid("ticket-unapplied-resolve")}`); await until(async () => count(p, ur), (n) => n === 0, "จัดการแล้ว");
    } finally { await done(x, p); }
  });
  await st("B-4", "เงินไม่ลง: PAY_FAILED + PENDING ⇒ ปุ่มรับเงิน → PAID แถวหาย · AMOUNT_SHORT PENDING กับ PAID ข้อความต่างกัน · NOT_APPLIED ไม่มีปุ่ม ไม่ใช่กล่องแดง", async () => {
    const w = needB(); const f = await buy(w), s1 = await buy(w), s2 = await buy(w), n = await buy(w); const at = (i: number) => new Date(Date.now() + i * 1000); const sf = await mkSlip(w, f, { status: "APPROVED", at: at(1) }), a1 = await mkSlip(w, s1, { status: "APPROVED", amount: 100, partial: true, at: at(2) }), a2 = await mkSlip(w, s2, { status: "APPROVED", amount: 100, partial: true, at: at(3) }), na = await mkSlip(w, n, { status: "APPROVED", at: at(4) });
    await ins("OutboxEvent", { id: rid("ev"), tenantId: w.tA, unitId: w.uA, type: "ticket.order.paidAfterCancel", idempotencyKey: `${EVENT_KEY(sf)}#PAY_FAILED`, payload: { orderId: f.orderId, unitId: w.uA, slipId: sf, reason: "PAY_FAILED", amountSatang: f.total }, status: "DONE" }); await deliver(w, a1); await deliver(w, a2); await call(FAC.markPaidAs, ctxA(w), { unitId: w.uA, orderId: s2.orderId }); eq((await Promise.all([sf, a1, a2, na].map((i) => unapplied(w, i)))).map((r) => `${r?.reason}/${r?.orderStatus}`), ["PAY_FAILED/PENDING", "AMOUNT_SHORT/PENDING", "AMOUNT_SHORT/PAID", "NOT_APPLIED/PENDING"], "ฟิกซ์เจอร์"); shopMiss();
    const { p, x } = await shopPage(w, "own", SL(w)); const U_ = (id: string) => `${tid("ticket-unapplied-row")}[data-slip="${id}"]`; try { await p.waitForSelector(U_(sf)); ok((await txt(p, U_(a1))) !== (await txt(p, U_(a2))) && (await count(p, `${U_(a2)} ${tid("ticket-unapplied-pay")}`)) === 0, "ยอดขาดสองแบบ"); eq([await count(p, `${U_(na)} button`), await count(p, `${U_(na)} [role="alert"]`)], [0, 0], "NOT_APPLIED"); await click(p, `${U_(sf)} ${tid("ticket-unapplied-pay")}`); if (await count(p, tid("ticket-slip-confirm-ok"))) await click(p, tid("ticket-slip-confirm-ok")); await until(() => stOf(f), (s) => s === "PAID", "รับเงิน"); await until(async () => count(p, U_(sf)), (k) => k === 0, "แถวหาย"); } finally { await done(x, p); }
  });
  await st("B-5", "รายการออเดอร์ของรอบ: ออเดอร์ที่มีสลิปรอตรวจมีธง + ลิงก์ไปคิวแทนปุ่มรับเงิน · ออเดอร์อื่นปุ่มเดิม · จอเก่าที่เปิดค้าง (ก่อนมีสลิป) กดรับเงิน ⇒ ถูกปฏิเสธ ออเดอร์ยัง PENDING", async () => {
    const w = needB(); const a = await withSlip(w), b = await buy(w); const sid = String(R((await q(`SELECT "sessionId" AS s FROM "TicketOrder" WHERE id = $1`, [a.b.orderId]))[0]).s); shopMiss(); const { p, x } = await shopPage(w, "own", `/app/u/${w.uSlug}/ticket/event/${w.ev.id}?tab=sell&day=${w.day}&session=${sid}`); const row = (id: string) => `${tid("ticket-order-row")}[data-order="${id}"]`;
    try { await p.waitForSelector(row(a.b.orderId)); eq([await count(p, `${row(a.b.orderId)} ${tid("ticket-order-slip")}`), await count(p, `${row(a.b.orderId)} ${tid("ticket-order-pay")}`), await count(p, `${row(b.orderId)} ${tid("ticket-order-slip")}`), await count(p, `${row(b.orderId)} ${tid("ticket-order-pay")}`)], [1, 0, 0, 1], "ธง/ปุ่ม"); ok((await attr(p, `${row(a.b.orderId)} ${tid("ticket-order-slip")}`, "href")).includes("/ticket/slips"), "ลิงก์"); const s = await sendSlip(w, b); ok(s.ok === true, fmt(s)); await click(p, `${row(b.orderId)} ${tid("ticket-order-pay")}`); await until(async () => count(p, tid("ticket-order-error")), (n) => n === 1, "ข้อความ"); eq(await stOf(b), "PENDING", "ไม่รับเงินซ้อน"); } finally { await done(x, p); }
  });
  await st("B-6", "สิทธิ์จอ: รับเงินอย่างเดียว ⇒ กล่องไม่มีสิทธิ์ ไม่มีแถว/เลขออเดอร์ · ผู้มีแค่สิทธิ์ตรวจสลิปเปิดได้ · ร้านอื่น ⇒ ไม่พบ", async () => {
    const w = needB(); const x = await withSlip(w); shopMiss(); const a = await shopPage(w, "mk", SL(w)), b = await shopPage(w, "rv", SL(w)), c = await shopPage(w, "ownB", SL(w)); try { eq([await count(a.p, tid("ticket-slips-forbidden")), await count(a.p, tid("ticket-slip-row")), (await a.p.content()).includes(x.b.code)], [1, 0, false], "ไม่มีสิทธิ์"); ok((await count(b.p, rowSel(x.id))) === 1, "ผู้ตรวจ"); ok(!(await c.p.content()).includes(x.b.code) && (await count(c.p, tid("ticket-slips"))) === 0, "ร้านอื่น"); } finally { for (const z of [a, b, c]) await done(z.x, z.p); }
  });
  await st("B-7", "360/390/1440 ไทย+อังกฤษ: คิว + รายการเงินไม่ลง + ว่าง ไม่ล้น · ไม่มีคีย์/รหัสดิบ · อังกฤษไม่มีอักษรไทย (ยกเว้นข้อมูลร้าน) · ถ่ายภาพเมื่อ --shots", async () => {
    const w = needB(); await withSlip(w); await mkSlip(w, await buy(w), { status: "APPROVED" }); await pool.query(`DELETE FROM "PaymentSlip" WHERE "unitId" = $1`, [uN]); shopMiss(); const bad: string[] = []; for (const [scene, slug] of [["queue", w.uSlug], ["empty", uSlugN]]) for (const lang of ["th", "en"]) for (const width of [360, 390, 1440]) { const { p, x } = await shopPage(w, "own", SL(w, slug), { lang, width }); try { await p.waitForSelector(tid("ticket-slips")); eq([await count(p, tid("ticket-slips-empty")), (await count(p, tid("ticket-slip-row"))) > 0, (await count(p, tid("ticket-unapplied-row"))) > 0], scene === "empty" ? [1, false, false] : [0, true, true], `ฉาก ${scene}`); const o = await overflowOf(p); if (o) bad.push(`${scene}-${lang}-${width}:ล้น${o}`); const t = await txt(p, tid("ticket-slips")); for (const l of rawLeaks(t).concat([...t.matchAll(/\bslips\.[\w.]+/g)].map((m) => m[0]))) bad.push(`${lang}:${l}`); if (lang === "en") for (const l of thaiIn(w, t, ["หน่วยตั๋วอื่น"])) bad.push(`en:${l}`); if (SHOTS) { mkdirSync(SHOTS, { recursive: true }); await p.screenshot({ path: join(SHOTS, `shop-slips-${scene}-${lang}-${width}.png`), fullPage: true }); } } finally { await done(x, p); } } eq([...new Set(bad)].slice(0, 12), [], "จอ");
  });

  await st("B-8", "ยิง server action ตรงด้วย action id จริง: ผู้ไม่มีสิทธิ์ · ผู้ตรวจที่ยกเลิกไม่ได้ · ร้านอื่น (slug ร้าน A / slug ตัวเอง + id ร้าน A) · หน่วยอื่น ⇒ สลิป/ออเดอร์ไม่ถูกแตะ ไม่ได้ลิงก์รูป · HTML ไม่มีลิงก์/รหัสไฟล์/เบอร์เต็ม · ลิงก์สลับไฟล์/ต่ออายุ ⇒ 403 · ผู้มีสิทธิ์ยิงแบบเดียวกัน ⇒ สำเร็จ", async () => {
    const w = needB(); const y = await withSlip(w), z = await withSlip(w); shopMiss(); const o = await openRow(w, y.id, "own"); const cap: Record<string, string> = {};
    o.p.on("request", (r: Any) => { const h = r.headers()["next-action"]; if (h) { const b = String(r.postData() ?? ""); cap[/"decision"/.test(b) ? "decide" : "img"] ??= h; } });
    const fire = (p: Any, id: string, args: unknown[]) => p.evaluate(async (i: string, a: string, u: string) => { const r = await fetch(u, { method: "POST", headers: { "next-action": i, accept: "text/x-component", "content-type": "text/plain;charset=UTF-8" }, body: a, redirect: "manual" }); return (await r.text()).match(/^1:.*$/m)?.[0] ?? `ไม่มีผล ${r.status}`; }, id, JSON.stringify(args), p.url()) as Promise<string>;
    const others: { p: Any; x: Ctx }[] = [];
    try {
      const [fy, fz] = [(await slips(y.b.orderId))[0].fileId, (await slips(z.b.orderId))[0].fileId]; const html = String(await o.p.content()); eq([/api\/files\/|[?&]sig=/.test(html), html.includes("0891231180"), html.includes(fy)], [false, false, false], "HTML ก่อนกด");
      await click(o.p, `${rowSel(y.id)} ${tid("ticket-slip-image-open")}`); await o.p.waitForSelector(tid("ticket-slip-image")); const url = await attr(o.p, tid("ticket-slip-image"), "src"); const get = (u: string) => o.p.evaluate(async (x: string) => (await fetch(x)).status, u); const swapped = url.replace(fy, fz), late = url.replace(/exp=(\d+)/, (_, e) => `exp=${Number(e) + 3600}`); ok(swapped !== url && late !== url, "ไม่ได้แก้ลิงก์"); eq([await get(url), await get(swapped), await get(late)], [200, 403, 403], "ลายเซ็น");
      await act(o.p, z.id, "reject", { reason: "x" }); await until(async () => (await slips(z.b.orderId))[0].status, (s) => s === "REJECTED", "ปฏิเสธ"); ok(cap.decide && cap.img, `จับ action ไม่ได้ ${fmt(cap)}`);
      const D = (decision: string, x: Rec = {}) => ({ slipId: y.id, decision, transRef: REF(), reason: "x", seenOrderStatus: "PENDING", ...x }); const mk = await shopPage(w, "mk", SL(w)), rv = await shopPage(w, "rv", SL(w)), ob = await shopPage(w, "ownB", SL(w, w.uSlugB)); others.push(mk, rv, ob);
      const got = [await fire(mk.p, cap.decide, [w.uSlug, D("APPROVE")]), await fire(mk.p, cap.img, [w.uSlug, { slipId: y.id }]), await fire(rv.p, cap.decide, [w.uSlug, D("REJECT_CANCEL")]), await fire(ob.p, cap.decide, [w.uSlug, D("APPROVE")]), await fire(ob.p, cap.decide, [w.uSlugB, D("APPROVE", { tenantId: w.tA, unitId: w.uA, actorUserId: U.own })]), await fire(ob.p, cap.img, [w.uSlugB, { slipId: y.id }]), await fire(o.p, cap.decide, [uSlugN, D("APPROVE")])];
      eq(got.map((t) => /"ok":true|sig=/.test(t)), got.map(() => false), `ต้องถูกปฏิเสธทุกคำขอ ${fmt(got)}`); eq([(await slips(y.b.orderId))[0].status, await stOf(y.b)], ["NEEDS_REVIEW", "PENDING"], "ไม่ถูกแตะ");
      ok(/"ok":true/.test(await fire(rv.p, cap.decide, [w.uSlug, D("APPROVE")])), "ตัวควบคุมบวก"); await until(() => stOf(y.b), (s) => s === "PAID", "PAID ผ่านคิวของเซิร์ฟเวอร์", 40_000); eq(await paidAudits(y.b), 1, "ลงเงินครั้งเดียว");
    } finally { for (const v of others) await done(v.x, v.p); await done(o.x, o.p); }
  });

  await st("B-9", "งานถูกยกเลิกแต่ออเดอร์ยังค้าง: การ์ดมีคำเตือน + ต้องรับทราบก่อนอนุมัติ · หลังอนุมัติรายการเงินไม่ลงบอกให้รอระบบยกเลิก ไม่มีปุ่ม (m4) · ปฏิเสธขณะออเดอร์ถูกยกเลิกแล้ว ⇒ ไม่บอกว่าลูกค้าส่งใหม่ได้ (m5) · ข้อความผิดของสลิปอื่นไม่หายเมื่อทำใบถัดไป และปิดเองได้ (m6)", async () => {
    const w = needB(); const ev = await extraEvent(w); const e = await withSlip(w, { ev }), a = await withSlip(w), b = await withSlip(w), c = await withSlip(w); shopMiss(); await pool.query(`UPDATE "TicketEvent" SET status = 'CANCELLED' WHERE id = $1`, [ev.id]); const { p, x } = await openRow(w, e.id); const done1 = () => txt(p, tid("ticket-slip-done")).catch(() => "");
    try {
      eq([await count(p, `${rowSel(e.id)} ${tid("ticket-slip-warn")}[data-status="EVENT_CLOSED"]`), await p.$eval(`${rowSel(e.id)} ${tid("ticket-slip-approve")}`, (z: Any) => z.disabled), await count(p, `${rowSel(a.id)} ${tid("ticket-slip-warn")}`)], [1, true, 0], "คำเตือนงานถูกยกเลิก"); ok(!(await txt(p, `${rowSel(e.id)} ${tid("ticket-slip-reject")}`)).includes("ส่งใหม่"), "ปุ่มปฏิเสธไม่ชวนส่งใหม่");
      await decideRaw(w, a.id, "REJECT"); await act(p, a.id, "approve", { ref: REF() }); await until(async () => count(p, `${tid("ticket-slip-error")}[data-code="INVALID_STATE"]`), (n) => n === 1, "ข้อความผิดของ a");
      await call(FAC.cancelOrderAs, ctxA(w), { unitId: w.uA, orderId: b.b.orderId }); await act(p, b.id, "reject", { reason: "x" }); const t = await until(done1, (s) => s !== "", "ผลปฏิเสธ"); ok(t.includes(b.b.code) && !t.includes("ส่งใหม่"), t); eq(await count(p, `${tid("ticket-slip-error")}[data-code="INVALID_STATE"]`), 1, "ข้อความผิดของ a ยังอยู่");
      await act(p, c.id, "reject", { reason: "x" }); await until(done1, (s) => s.includes("ส่งใหม่"), "ออเดอร์ยังค้าง ⇒ ส่งใหม่ได้"); await click(p, `${tid("ticket-slip-error")}[data-code="INVALID_STATE"] ~ ${tid("ticket-slip-notice-close")}`); await until(async () => count(p, tid("ticket-slip-error")), (n) => n === 0, "ปิดเอง");
      await act(p, e.id, "approve", { ref: REF(), ack: true }); await until(async () => (await unapplied(w, e.id))?.reason, (r) => r === "EVENT_CANCELLED", "เหตุ", 40_000); await go(p, SL(w)); const ur = `${tid("ticket-unapplied-row")}[data-slip="${e.id}"]`; await p.waitForSelector(ur); ok((await txt(p, ur)).includes("รอระบบยกเลิกออเดอร์"), await txt(p, ur)); eq([await count(p, `${ur} button`), await paidAudits(e.b)], [0, 0], "ไม่มีปุ่ม/ไม่ลงเงิน");
    } finally { await pool.query(`UPDATE "TicketEvent" SET status = 'PUBLISHED' WHERE id = $1`, [ev.id]); await done(x, p); }
  });

  // ═══════════════ C จอลูกค้า (b2b) ═══════════════
  console.log("\n── C: จอลูกค้า ──");
  await st("C-1", "ยังไม่ส่ง ⇒ NONE มีฟอร์ม · เลือกรูป → ส่ง ⇒ WAITING: ไม่มีฟอร์ม ไม่มี QR (กันโอนซ้ำ) ไม่มีปุ่มยกเลิก · เวลากันที่บนจอ = hold ใหม่ในฐาน (≈ +120 นาที ไม่ค้างค่าเดิม) · ฐาน 1 สลิป ไฟล์เล็กไม่ถูกแปลง · ไม่มีคำว่าชำระแล้ว", async () => {
    const w = needB(); const b = await buy(w); custMiss(); const { p, x } = await custPage(w, b); try { eq([await slipSt(p), await count(p, tid("tb-slip-form")), await count(p, tid("tb-pay-qr"))], ["NONE", 1, 1], "ก่อนส่ง"); const img = pngOf(40); await upload(p, fileAt(img)); await waitSlip(p, "WAITING");
      const h = R((await q(`SELECT "expiresAt" FROM "TicketHold" WHERE id = $1`, [b.holdId]))[0]).expiresAt as Date; eq([await count(p, tid("tb-slip-form")), await count(p, tid("tb-pay-qr")), await count(p, tid("tb-cancel")), new Date(await attr(p, tid("tb-slip-until"), "data-until")).getTime()], [0, 0, 0, h.getTime()], "หลังส่ง"); ok(h.getTime() - Date.now() > 110 * 60_000, "ยืด"); ok(!(await txt(p, tid("tb-order"))).includes("ชำระแล้ว"), "ไม่บอกว่าจ่ายแล้ว"); const s = await slips(b.orderId); eq([s.length, s[0]?.imageHash], [1, createHash("sha256").update(img).digest("hex")], "สลิป"); } finally { await done(x, p); }
  });
  await st("C-2", "หน้าเปิดค้างเปลี่ยนเอง ≤ 25 วิ: ร้านปฏิเสธ ⇒ REJECTED + ฟอร์ม + เหลือ 4 (แม้สถานะออเดอร์/เวลาไม่เปลี่ยน) → ส่งใหม่ ⇒ WAITING → อนุมัติ ⇒ PAID ตั๋วขึ้น ไม่มีส่วนสลิป", async () => {
    const w = needB(); const b = await buy(w); await sendSlip(w, b); custMiss(); const { p, x } = await custPage(w, b); try { eq(await slipSt(p), "WAITING", "เริ่ม"); await decideRaw(w, (await slips(b.orderId))[0].id, "REJECT"); await waitSlip(p, "REJECTED", 30_000); eq([await count(p, tid("tb-slip-form")), await attr(p, tid("tb-slip"), "data-left"), await count(p, tid("tb-pay-qr"))], [1, "4", 1], "ถูกปฏิเสธ"); await upload(p, fileAt(pngOf(40))); await waitSlip(p, "WAITING"); const s = (await slips(b.orderId)).at(-1); await decideRaw(w, String(s?.id), "APPROVE"); await deliver(w, String(s?.id)); await until(async () => attr(p, tid("tb-order"), "data-status").catch(() => ""), (v) => v === "PAID", "PAID", 30_000); eq([await count(p, tid("tb-ticket")), await slipSt(p)], [1, "-"], "ตั๋ว"); } finally { await done(x, p); }
  });
  await st("C-3", "ตารางสถานะ → จอ: ครบ 5 ⇒ LIMIT ไม่มีฟอร์ม · APPROVED ∧ PENDING ⇒ APPROVED \"ติดต่อร้าน\" ไม่มี QR/ยกเลิก · เลยเวลา QR ⇒ ยังมีฟอร์ม · งานปิด ⇒ CLOSED ฟอร์มพับ ไม่มี QR · ยกเลิกแล้ว+มีสลิป ⇒ ข้อความร้านได้รับสลิป · ปิดสวิตช์หลังส่ง ⇒ ยังเห็น WAITING", async () => {
    const w = needB(); const lim = await buy(w), ap = await buy(w), tl = await buy(w), ca = await buy(w), cl = await buy(w, { ev: await extraEvent(w) }); for (let i = 0; i < 5; i++) await mkSlip(w, lim, { status: "REJECTED" }); await mkSlip(w, ap, { status: "APPROVED" }); await pool.query(`UPDATE "TicketHold" SET "expiresAt" = now() + interval '100 seconds' WHERE id = $1`, [tl.holdId]); await sendSlip(w, ca); await call(FAC.cancelOrderAs, ctxA(w), { unitId: w.uA, orderId: ca.orderId }); await pool.query(`UPDATE "TicketEvent" SET status = 'CANCELLED' WHERE id = (SELECT "eventId" FROM "TicketOrder" WHERE id = $1)`, [cl.orderId]); custMiss();
    const see = async (b: Buy) => { const { p, x } = await custPage(w, b); try { return { s: await slipSt(p), form: await count(p, tid("tb-slip-form")), qr: await count(p, tid("tb-pay-qr")), cancel: await count(p, tid("tb-cancel")), open: await p.$$eval(`details[open] ${tid("tb-slip-form")}`, (e: Any[]) => e.length), t: await txt(p, tid("tb-order")), rec: await count(p, `${tid("tb-cancelled")}[data-slip="received"]`) }; } finally { await done(x, p); } };
    const a = await see(lim), c = await see(ap), d = await see(tl), e = await see(cl), f = await see(ca); eq([[a.s, a.form], [c.s, c.form, c.qr, c.cancel], [d.form, d.qr], [e.s, e.form, e.qr, e.open], f.rec], [["LIMIT", 0], ["APPROVED", 0, 0, 0], [1, 0], ["CLOSED", 1, 0, 0], 1], "ตาราง"); for (const z of [a, c, f]) ok(z.t.includes("ติดต่อร้าน"), z.t.slice(0, 200)); const off = await buy(w); await sendSlip(w, off); await setKey(w.tA, w.own, SLIP_KEY, w.uA, false); try { const g = await see(off); eq([g.s, g.form], ["WAITING", 0], "ปิดสวิตช์หลังส่ง"); } finally { await setKey(w.tA, w.own, SLIP_KEY, w.uA, true); }
  });
  await st("C-4", "จอเก่า: กดยกเลิกขณะสลิปรอตรวจ ⇒ ออเดอร์ยังอยู่ + ข้อความ SLIP_PENDING · ส่งจากแท็บเก่าขณะมีใบรอ ⇒ ข้อความ existing ฐานยัง 1 ใบ · ออเดอร์ถูกยกเลิกแล้วส่ง ⇒ หน้า CANCELLED ไม่ขึ้นว่าส่งสำเร็จ", async () => {
    const w = needB(); const a = await buy(w), b = await buy(w), c = await buy(w); custMiss(); const pa = await custPage(w, a), pb = await custPage(w, b), pc = await custPage(w, c); try { await sendSlip(w, a); await click(pa.p, tid("tb-cancel")); await until(async () => count(pa.p, `${tid("tb-order")} [data-code="SLIP_PENDING"]`), (n) => n >= 1, "SLIP_PENDING"); eq(await stOf(a), "PENDING", "ยังอยู่"); await sendSlip(w, b); await upload(pb.p, fileAt(pngOf(40))); await until(async () => count(pb.p, `${tid("tb-slip-note")}[data-code="EXISTING"]`), (n) => n === 1, "existing"); eq((await slips(b.orderId)).length, 1, "ใบเดียว"); await call(FAC.cancelOrderAs, ctxA(w), { unitId: w.uA, orderId: c.orderId }); await upload(pc.p, fileAt(pngOf(40))); await until(async () => attr(pc.p, tid("tb-order"), "data-status").catch(() => ""), (v) => v === "CANCELLED", "ยกเลิก"); eq([(await slips(c.orderId)).length, await count(pc.p, `${tid("tb-cancelled")}[data-slip="received"]`)], [0, 0], "ไม่มีสลิป"); } finally { for (const z of [pa, pb, pc]) await done(z.x, z.p); }
  });
  await st("C-5", "ผลพลาด: รูปซ้ำออเดอร์อื่น ⇒ SLIP_CONTACT_SHOP + ฟอร์มยังอยู่ (ส่งใหม่ได้) · ซ้ำจนครบ ⇒ ไม่มีฟอร์ม · ไฟล์ไม่ใช่รูป ⇒ INVALID ไม่มีสลิป · BUSY ⇒ มีสลิปที่ร้าน = แสดง WAITING ไม่ขึ้นข้อผิด / ไม่มี = ชวนส่งใหม่ · ทุกข้อความไม่มีรหัสดิบ", async () => {
    const w = needB(); const o1 = await buy(w), o2 = await buy(w), bad = await buy(w), b1 = await buy(w), b2 = await buy(w); const img = pngOf(40); await sendSlip(w, o1, img); await sendSlip(w, b1); custMiss(); const a = await custPage(w, o2), c = await custPage(w, bad), d = await custPage(w, b1, { qs: "&serr=BUSY" }), e = await custPage(w, b2, { qs: "&serr=BUSY" }); const note = (p: Any, k: string) => count(p, `${tid("tb-slip-note")}[data-code="${k}"]`);
    try { await upload(a.p, fileAt(img)); await until(() => note(a.p, "SLIP_CONTACT_SHOP"), (n) => n === 1, "CONTACT"); eq([await count(a.p, tid("tb-slip-form")), await attr(a.p, tid("tb-slip"), "data-left")], [1, "4"], "ส่งใหม่ได้"); const t1 = await txt(a.p, tid("tb-slip")); for (let i = 0; i < 3; i++) await mkSlip(w, o2, { status: "REJECTED" }); await upload(a.p, fileAt(img)); await until(async () => count(a.p, tid("tb-slip-form")), (n) => n === 0, "ครบแล้ว"); ok((await txt(a.p, tid("tb-slip"))) !== t1, "ข้อความแยกตาม canSubmit"); await upload(c.p, fileAt(Buffer.from("ไม่ใช่รูป"), "x.png")); await until(() => note(c.p, "INVALID"), (n) => n === 1, "INVALID"); eq((await slips(bad.orderId)).length, 0, "ไม่มีสลิป"); eq([await slipSt(d.p), await note(d.p, "BUSY"), await slipSt(e.p), await note(e.p, "BUSY"), await count(e.p, tid("tb-slip-form"))], ["WAITING", 0, "NONE", 1, 1], "BUSY"); eq(rawLeaks(await txt(a.p, tid("tb-slip"))).concat(rawLeaks(await txt(c.p, tid("tb-slip")))), [], "รหัสดิบ"); } finally { for (const z of [a, c, d, e]) await done(z.x, z.p); }
  });
  await st("C-6", "ปิด JavaScript: ฟอร์มสลิปยังส่งได้ (POST multipart) ⇒ หน้า WAITING · รูปใหญ่ > 5 MB เปิด JS ⇒ ย่อในเครื่องแล้วส่งได้ ไฟล์ที่เก็บ ≤ 3 MB", async () => {
    const w = needB(); const a = await buy(w), b = await buy(w); custMiss(); const n = await custPage(w, a, { js: false }); try { const h = await n.p.$(tid("tb-slip-file")); await h.uploadFile(fileAt(pngOf(40))); await Promise.all([n.p.waitForNavigation({ waitUntil: "load" }), click(n.p, tid("tb-slip-submit"))]); eq([await attr(n.p, tid("tb-slip"), "data-state"), (await slips(a.orderId)).length], ["WAITING", 1], "ไม่มี JS"); } finally { await done(n.x, n.p); }
    const big = pngOf(1500); ok(big.length > 5 * 1024 * 1024, `ฟิกซ์เจอร์ ${big.length}`); const y = await custPage(w, b); try { await upload(y.p, fileAt(big)); await waitSlip(y.p, "WAITING", 60_000); const s = (await slips(b.orderId))[0]; const bytes = await n1(`SELECT bytes AS n FROM "FileAsset" WHERE id = $1`, [s.fileId]); ok(bytes > 0 && bytes <= 3 * 1024 * 1024, `ขนาด ${bytes}`); } finally { await done(y.x, y.p); }
  });
  await st("C-7", "HTML ลูกค้าไม่มี id ภายใน (ออเดอร์ สลิป ไฟล์ hold หน่วย ร้าน งาน) ทุกสถานะ · จออังกฤษใช้ชื่องาน/ประเภทอังกฤษ (loadTicketNames) ไม่มีอักษรไทย · 360/390/1440 ไม่ล้น · ไม่มีคีย์/รหัสดิบ", async () => {
    const w = needB(); const none = await buy(w), wait = await buy(w), rej = await buy(w); await sendSlip(w, wait); await sendSlip(w, rej); await decideRaw(w, (await slips(rej.orderId))[0].id, "REJECT"); custMiss(); const bad: string[] = []; for (const [nm, b] of [["none", none], ["wait", wait], ["rej", rej]] as [string, Buy][]) { const s = (await slips(b.orderId))[0]; const ids = [b.orderId, b.holdId, w.uA, w.tA, w.ev.id, s?.id, s?.fileId].filter(Boolean) as string[]; for (const lang of ["th", "en"]) for (const width of [360, 390, 1440]) { const { p, x } = await custPage(w, b, { lang, width }); try { const html = String(await p.content()); for (const i of ids) if (html.includes(i)) bad.push(`${nm}:id ${i.slice(0, 9)}`); const o = await overflowOf(p); if (o) bad.push(`${nm}-${lang}-${width}:ล้น${o}`); const t = await txt(p); for (const l of rawLeaks(t)) bad.push(`${nm}:${l}`); if (lang === "en") for (const l of thaiIn(w, t)) bad.push(`${nm}-en:${l}`); if (SHOTS) { mkdirSync(SHOTS, { recursive: true }); await p.screenshot({ path: join(SHOTS, `cust-${nm}-${lang}-${width}.png`), fullPage: true }); } } finally { await done(x, p); } } } eq([...new Set(bad)].slice(0, 12), [], "จอ");
  });

  // ── รอบแก้ r1 ของ b2b (ผู้ตรวจโค้ดอิสระ · ผู้คุมอนุมัติเพิ่ม) ──
  const noteAny = (p: Any) => count(p, tid("tb-slip-note")); const noteIs = (p: Any, k: string) => count(p, `${tid("tb-slip-note")}[data-code="${k}"]`); const orderTxt = (p: Any) => txt(p, tid("tb-order"));
  /** ตัดคำขอส่งสลิปครั้งแรก (ก่อนตัดทำ before — จำลองร้านได้สลิปแล้วแต่คำตอบหาย) */
  const dropSend = async (p: Any, before?: () => Promise<unknown>) => { let hit = false; await p.setRequestInterception(true); p.on("request", async (r: Any) => { if (!hit && r.method() === "POST" && /multipart/.test(r.headers()["content-type"] ?? "")) { hit = true; if (before) await before(); await r.abort("connectionreset"); } else await r.continue(); }); };
  await st("C-8", "[M1] เน็ตหลุดตอนกดส่ง (ตัดเน็ตทั้งหน้า / คำขอขาด): หน้าออเดอร์ยังอยู่ URL เดิม ไฟล์ที่เลือกยังอยู่ มีข้อความ ⇒ ต่อเน็ตแล้วกดส่งได้โดยไม่เลือกรูปใหม่ ฐาน 1 สลิป", async () => {
    const w = needB(); custMiss(); for (const cut of ["offline", "reset"]) { const b = await buy(w); const { p, x } = await custPage(w, b); try {
      const url = String(p.url()), f = fileAt(pngOf(40)); if (cut === "reset") await dropSend(p); const h = await p.$(tid("tb-slip-file")); await h.uploadFile(f); await sleep(300); if (cut === "offline") await p.setOfflineMode(true); await click(p, tid("tb-slip-submit")); await sleep(4_000);
      eq([await count(p, tid("tb-order")), String(p.url()), await count(p, tid("tb-pay-qr"))], [1, url, 1], `${cut}: หน้าออเดอร์`); eq([await noteAny(p), await txt(p, tid("tb-slip-name")), await p.$eval(tid("tb-slip-submit"), (e: Any) => e.disabled)], [1, f.split("/").at(-1), false], `${cut}: ข้อความ/ไฟล์/ปุ่ม`); eq((await slips(b.orderId)).length, 0, "ยังไม่มีสลิป");
      if (cut === "offline") await p.setOfflineMode(false); await click(p, tid("tb-slip-submit")); await waitSlip(p, "WAITING"); eq([(await slips(b.orderId)).length, await noteAny(p)], [1, 0], `${cut}: ส่งใหม่ได้`);
    } finally { await done(x, p); } }
  });
  await st("C-9", "[M2] ข้อความผลส่งไม่ค้างหลังสถานะเปลี่ยน: คำตอบหายแต่ร้านได้สลิป ⇒ WAITING เอง → ร้านปฏิเสธ ⇒ ไม่มี BUSY/\"ยังไม่ได้รับ\" · รูปซ้ำ (CONTACT) แล้วใบถัดไปถูกปฏิเสธ ⇒ ข้อความ CONTACT หาย · EXISTING แล้วใบนั้นถูกปฏิเสธและมีใบใหม่ ⇒ หาย · BUSY ลอยบนออเดอร์ที่มีสลิปถูกปฏิเสธ ⇒ ไม่ขึ้น", async () => {
    const w = needB(); custMiss(); const a = await buy(w), b = await buy(w), c = await buy(w), o = await buy(w); const last = async (z: Buy) => String((await slips(z.orderId)).at(-1)?.id); const bad = async (p: Any, what: string) => { eq([await noteAny(p), /ยังไม่ได้รับสลิป|ยังไม่ยืนยัน|ไม่รับรูปนี้|รูปที่เพิ่งส่งไม่ถูกเก็บ/.test(await orderTxt(p))], [0, false], what); };
    const pa = await custPage(w, a); try { await dropSend(pa.p, () => sendSlip(w, a)); await upload(pa.p, fileAt(pngOf(40))); await waitSlip(pa.p, "WAITING"); await decideRaw(w, await last(a), "REJECT"); await waitSlip(pa.p, "REJECTED", 30_000); await bad(pa.p, "คำตอบหาย → ปฏิเสธ"); } finally { await done(pa.x, pa.p); }
    const img = pngOf(40); await sendSlip(w, o, img); const pb = await custPage(w, b); try { await upload(pb.p, fileAt(img)); await until(() => noteIs(pb.p, "SLIP_CONTACT_SHOP"), (n) => n === 1, "CONTACT"); await sendSlip(w, b); await decideRaw(w, await last(b), "REJECT"); await until(() => attr(pb.p, tid("tb-slip"), "data-left").catch(() => ""), (v) => v === "3", "รีเฟรช", 30_000); eq(await slipSt(pb.p), "REJECTED", "สถานะ"); await bad(pb.p, "CONTACT ค้าง"); } finally { await done(pb.x, pb.p); }
    const pc = await custPage(w, c); try { await sendSlip(w, c); await upload(pc.p, fileAt(pngOf(40))); await until(() => noteIs(pc.p, "EXISTING"), (n) => n === 1, "EXISTING"); await decideRaw(w, await last(c), "REJECT"); await waitSlip(pc.p, "REJECTED", 30_000); await bad(pc.p, "EXISTING หลังปฏิเสธ"); await sendSlip(w, c); await waitSlip(pc.p, "WAITING", 30_000); await bad(pc.p, "EXISTING บนใบใหม่"); } finally { await done(pc.x, pc.p); }
    const pd = await custPage(w, a, { qs: "&serr=BUSY" }); try { await bad(pd.p, "BUSY ลอย"); } finally { await done(pd.x, pd.p); }
  });
  await st("C-10", "[m3] รหัสสลิปใน err ที่ไม่ตรงสถานะไม่แสดง: SLIP_LIMIT/SLIP_CONTACT_SHOP/SLIP_PENDING บนออเดอร์จ่ายแล้ว · บนค้างจ่ายไม่มีสลิป · หน้ายืนยัน · ตัวควบคุมบวก: BUSY ยังขึ้น", async () => {
    const w = needB(); custMiss(); const a = await buy(w), b = await buy(w); await call(FAC.markPaidAs, ctxA(w), { unitId: w.uA, orderId: a.orderId }); const n = async (z: Buy, k: string) => { const { p, x } = await custPage(w, z, { qs: `&err=${k}` }); try { return await count(p, tid("tb-error")); } finally { await done(x, p); } };
    const got: number[] = []; for (const z of [a, b]) for (const k of ["SLIP_LIMIT", "SLIP_CONTACT_SHOP", "SLIP_PENDING"]) got.push(await n(z, k)); eq(got, [0, 0, 0, 0, 0, 0], "รหัสสลิป"); eq(await n(b, "BUSY"), 1, "ตัวควบคุม");
    const x = await newCtx(); const { p } = await holdVia(w, x, {}); try { await p.waitForSelector(tid("tb-checkout")); const u = String(p.url()).replace(BASE, ""); const at = async (k: string) => { await go(p, `${u}&err=${k}`); return count(p, tid("tb-error")); }; eq([await at("SLIP_LIMIT"), await at("SLIP_PENDING"), await at("BUSY")], [0, 0, 1], "หน้ายืนยัน"); } finally { await done(x, p); }
  });
  await st("C-11", "[m2 m6] ออเดอร์ถูกยกเลิกก่อนส่ง ⇒ บอกว่าร้านไม่ได้รับสลิปที่เพิ่งส่ง + ติดต่อร้าน (สองภาษา) · ร้านปฏิเสธ+ยกเลิก ⇒ หน้ายกเลิกบอกว่าสลิปไม่ผ่าน · ยกเลิกโดยไม่เคยส่ง ⇒ ไม่พูดเรื่องสลิป", async () => {
    const w = needB(); custMiss(); const cancel = (z: Buy) => call(FAC.cancelOrderAs, ctxA(w), { unitId: w.uA, orderId: z.orderId }); const isC = (p: Any) => until(async () => attr(p, tid("tb-order"), "data-status").catch(() => ""), (v) => v === "CANCELLED", "ยกเลิก");
    for (const [lang, re] of [["th", /ร้านไม่ได้รับสลิปที่เพิ่งส่ง.*ติดต่อร้าน/], ["en", /didn't receive the slip you just sent.*contact the shop/]] as const) { const a = await buy(w); const { p, x } = await custPage(w, a, { lang }); try { await p.evaluate("Object.defineProperty(document, 'hidden', { value: true, configurable: true })"); await cancel(a); await upload(p, fileAt(pngOf(40))); await isC(p); await until(() => orderTxt(p), (t) => re.test(t), `ไม่ได้รับ ${lang}`, 5_000); eq((await slips(a.orderId)).length, 0, "ไม่มีสลิป"); } finally { await done(x, p); } }
    const b = await buy(w), c = await buy(w); await sendSlip(w, b); const r = await call(FAC.decideTicketSlipAs, ctxA(w), { unitId: w.uA, slipId: (await slips(b.orderId))[0].id, decision: "REJECT_CANCEL", reason: "SECRET-REASON", seenOrderStatus: "PENDING" }); ok(r.ok === true, fmt(r)); await cancel(c);
    const pb = await custPage(w, b), pc = await custPage(w, c); try { const t = await orderTxt(pb.p); ok(/สลิปที่ส่งเมื่อ .*ไม่ผ่าน/.test(t) && !t.includes("ร้านได้รับสลิป"), t.slice(0, 200)); ok(!String(await pb.p.content()).includes("SECRET-REASON"), "เหตุผลร้านรั่ว"); ok(!(await txt(pc.p, tid("tb-cancelled"))).includes("สลิป"), "ไม่เคยส่ง"); } finally { await done(pb.x, pb.p); await done(pc.x, pc.p); }
  });
  await st("C-12", "[m1] งานถูกยกเลิกขณะสลิปรอตรวจ ⇒ ไม่สัญญาว่าตั๋วจะขึ้น (สองภาษา) แต่บอกว่าผลตรวจจะขึ้นที่หน้านี้", async () => {
    const w = needB(); custMiss(); const ev = await extraEvent(w); await pool.query(`UPDATE "TicketEvent" SET status = 'PUBLISHED' WHERE id = $1`, [ev.id]); const b = await buy(w, { ev }); await sendSlip(w, b); await pool.query(`UPDATE "TicketEvent" SET status = 'CANCELLED' WHERE id = $1`, [ev.id]);
    for (const [lang, no, yes] of [["th", /ตั๋วจะขึ้น/, /ผลตรวจจะขึ้นที่หน้านี้เอง/], ["en", /tickets will appear/i, /The result will appear on this page/]] as const) { const { p, x } = await custPage(w, b, { lang }); try { const t = await orderTxt(p); eq([await slipSt(p), no.test(t), yes.test(t)], ["WAITING", false, true], t.slice(0, 200)); } finally { await done(x, p); } }
  });
  await st("C-13", "[m5] ชนิดไฟล์จริงไม่ตรงนามสกุล: JPEG ชื่อ .png · PNG ชื่อ .jpg ⇒ ส่งได้ ไบต์ไม่เปลี่ยน", async () => {
    const w = needB(); custMiss(); const jpg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 16]), Buffer.from("JFIF\0"), randomBytes(3_000), Buffer.from([0xff, 0xd9])]); for (const [buf, name] of [[jpg, `a-${hex(3)}.png`], [pngOf(40), `b-${hex(3)}.jpg`]] as [Buffer, string][]) { const b = await buy(w); const { p, x } = await custPage(w, b); try { await upload(p, fileAt(buf, name)); await until(async () => [await slipSt(p).catch(() => "?"), await noteAny(p).catch(() => 0)] as [string, number], (v) => v[0] === "WAITING" || v[1] > 0, name); eq([await slipSt(p), (await slips(b.orderId))[0]?.imageHash], ["WAITING", createHash("sha256").update(buf).digest("hex")], name); } finally { await done(x, p); } }
  });
  await st("C-14", "[MU-7] นาฬิกา: หน้า NONE เปิดค้าง (แท็บซ่อน) สลิปเข้าและถูกปฏิเสธระหว่างนั้น ⇒ กลับมาแล้วเป็น REJECTED ไม่ผ่าน WAITING และนาฬิกานับเวลาที่ยืดแล้ว (≈ 1:5x) ไม่ค้างค่าเดิม", async () => {
    const w = needB(); custMiss(); const b = await buy(w); const { p, x } = await custPage(w, b); const hide = (v: boolean) => p.evaluate(`Object.defineProperty(document, "hidden", { value: ${v}, configurable: true })`); try { ok(!/1:5\d:\d\d/.test(await txt(p, tid("tb-timer"))), "ก่อน"); await hide(true); await sendSlip(w, b); await decideRaw(w, (await slips(b.orderId))[0].id, "REJECT"); await sleep(12_000); eq(await slipSt(p), "NONE", "ยังไม่รีเฟรช"); await hide(false); await waitSlip(p, "REJECTED", 30_000); await sleep(1_200); const t = await txt(p, tid("tb-timer")); ok(/1:5\d:\d\d/.test(t), t); } finally { await done(x, p); }
  });
  await st("C-15", "กดรัว: รูปซ้ำของออเดอร์อื่น ⇒ คำขอเดียว กินโควตา 1 ใบ · รูปใหม่กดสองครั้งในจังหวะเดียว ⇒ 1 ใบ ไม่มีข้อความ EXISTING", async () => {
    const w = needB(); custMiss(); const img = pngOf(40), o = await buy(w), d = await buy(w), e = await buy(w); await sendSlip(w, o, img); const { p, x } = await custPage(w, d); let posts = 0; p.on("request", (r: Any) => { if (r.method() === "POST" && /multipart/.test(r.headers()["content-type"] ?? "")) posts++; }); try { const h = await p.$(tid("tb-slip-file")); await h.uploadFile(fileAt(img)); await sleep(300); await p.evaluate(`window.__i=setInterval(()=>{const e=document.querySelector('[data-testid="tb-slip-submit"]');if(e&&!e.disabled)e.click()},40);setTimeout(()=>clearInterval(window.__i),7000)`); await sleep(8_000); eq([posts, (await slips(d.orderId)).length, await noteIs(p, "SLIP_CONTACT_SHOP")], [1, 1, 1], "กดรัว"); } finally { await done(x, p); }
    const z = await custPage(w, e); try { const h = await z.p.$(tid("tb-slip-file")); await h.uploadFile(fileAt(pngOf(40))); await sleep(300); await z.p.evaluate(`(() => { const f = document.querySelector('[data-testid="tb-slip-form"]'); f.requestSubmit(); f.requestSubmit(); })()`); await waitSlip(z.p, "WAITING"); eq([(await slips(e.orderId)).length, await noteAny(z.p)], [1, 0], "สองครั้ง"); } finally { await done(z.x, z.p); }
  });
  await st("C-16", "ยิง action ส่งสลิปตรง: ไม่มีคุกกี้ · สลับ code · สลับร้าน · ไฟล์เป็นสตริง ⇒ ไม่มีสลิป · ฟิลด์เกิน (ยอด/สถานะ/ออเดอร์อื่น/deps) ⇒ ถูกเมิน สลิปผูกออเดอร์ตัวเอง ยอดจากฐาน รอตรวจ", async () => {
    const w = needB(); custMiss(); const b = await buy(w), v = await buy(w); const n = await custPage(w, b, { js: false }); let hid: [string, string][] = []; try { hid = await n.p.$$eval(`${tid("tb-slip-form")} input[type=hidden]`, (e: Any[]) => e.map((k) => [k.name, k.value])); } finally { await done(n.x, n.p); } ok(hid.some(([k]) => k.startsWith("$ACTION")), fmt(hid));
    const url = `${BASE}/s/${w.tSlug}/${w.uSlug}/ticket/order/${b.code}?lang=th`; const png = () => new File([new Uint8Array(pngOf(24))], "a.png", { type: "image/png" }); const post = async (edit: (s: string) => string, o: { cookie?: string; file?: File | string; extra?: Record<string, string> } = {}) => { const fd = new FormData(); for (const [k, z] of hid) fd.append(k, edit(z)); for (const [k, z] of Object.entries(o.extra ?? {})) fd.append(k, z); fd.append("slip", (o.file ?? png()) as string); return (await fetch(url, { method: "POST", body: fd, redirect: "manual", headers: { cookie: o.cookie ?? [...b.jar].map(([k, z]) => `${k}=${z}`).join("; "), "x-real-ip": newIp(), origin: BASE } })).status; };
    await post((z) => z, { cookie: "" }); await post((z) => z.replaceAll(b.code, v.code)); await post((z) => z.replaceAll(w.tSlug, w.tSlugB).replaceAll(w.uSlug, w.uSlugB)); await post((z) => z, { file: "abc" }); eq([(await slips(b.orderId)).length, (await slips(v.orderId)).length, await n1(`SELECT count(*)::int n FROM "PaymentSlip" WHERE "tenantId" = $1`, [w.tB])], [0, 0, 0], "ถูกปฏิเสธ");
    await post((z) => z, { extra: { deps: "{}", opts: "{}", orderId: v.orderId, amountSatang: "1", code: v.code, tenantId: w.tB, status: "APPROVED", expectedSatang: "1", seen: "x" } }); const r = await q(`SELECT "refId", "expectedSatang", "amountSatang", status FROM "PaymentSlip" WHERE "refId" = ANY($1::text[])`, [[b.orderId, v.orderId]]); eq(r.map((k) => [k.refId === b.orderId, Number(k.expectedSatang), k.amountSatang, k.status]), [[true, b.total, null, "NEEDS_REVIEW"]], "แถว");
  });
  await st("C-17", "รหัสแปลก/ค้างใน URL ไม่ทำให้จอโกหก: SLIP_PENDING+EXISTING หลังปฏิเสธ · UNAVAILABLE ตอนเปิด · serr=PAID · ไฟล์เสีย 13 MB ไม่ถูกส่ง · ปฏิเสธแล้วปิดสวิตช์ ⇒ ไม่ชวนแนบ ให้ติดต่อร้าน · ปิดสวิตช์+UNAVAILABLE ⇒ บอก · หน้ายืนยันอังกฤษไม่มีไทย", async () => {
    const w = needB(); custMiss(); const r = await buy(w), n = await buy(w), big = await buy(w); await sendSlip(w, r); await decideRaw(w, (await slips(r.orderId))[0].id, "REJECT"); const look = async (b: Buy, qs: string) => { const { p, x } = await custPage(w, b, { qs }); try { return { v: [await slipSt(p), await noteAny(p), await count(p, tid("tb-error")), await count(p, tid("tb-slip-form"))], t: await orderTxt(p) }; } finally { await done(x, p); } };
    eq((await look(r, "&err=SLIP_PENDING&serr=EXISTING")).v, ["REJECTED", 0, 0, 1], "ค้าง"); eq((await look(n, "&serr=UNAVAILABLE&err=HACK")).v, ["NONE", 0, 0, 1], "แปลก"); eq((await look(n, "&serr=PAID")).v, ["NONE", 0, 0, 1], "PAID");
    const y = await custPage(w, big); try { await upload(y.p, fileAt(randomBytes(13 * 1024 * 1024), "x.jpg")); await until(() => noteIs(y.p, "INVALID"), (k) => k === 1, "INVALID"); eq([await slipSt(y.p), (await slips(big.orderId)).length], ["NONE", 0], "ไม่ส่ง"); } finally { await done(y.x, y.p); }
    await setKey(w.tA, w.own, SLIP_KEY, w.uA, false); try { const g = await look(r, ""); eq([g.v[0], g.v[3]], ["REJECTED", 0], "ปิดสวิตช์"); ok(!g.t.includes("แนบใหม่") && g.t.includes("ติดต่อร้าน"), g.t.slice(0, 200)); eq((await look(n, "&serr=UNAVAILABLE")).v, ["-", 1, 0, 0], "UNAVAILABLE"); } finally { await setKey(w.tA, w.own, SLIP_KEY, w.uA, true); }
    const x = await newCtx(); const h = await holdVia(w, x, { lang: "en" }); try { await h.p.waitForSelector(tid("tb-checkout")); eq(thaiIn(w, await txt(h.p)), [], "หน้ายืนยัน"); } finally { await done(x, h.p); }
  });

  // ═══════════════ W ครบวงบนเบราว์เซอร์ทั้งสองฝั่ง ═══════════════
  console.log("\n── W: ครบวง ──");
  await st("W-1", "ลูกค้าซื้อบนจอ → แนบสลิป → พนักงานเห็นในคิว → อนุมัติบนจอ → ออเดอร์ PAID → หน้าลูกค้าที่เปิดค้างขึ้นตั๋วเอง ครบจำนวน · ลงเงินครั้งเดียว", async () => {
    const w = needB(); const x = await newCtx(); const { p } = await holdVia(w, x, { plus: [[0, 2]] }); let s: { p: Any; x: Ctx } | null = null; try { const code = await confirmVia(p); const oid = String((await orderRow(code)).id); custMiss(); shopMiss(); await upload(p, fileAt(pngOf(40))); await waitSlip(p, "WAITING"); const id = (await slips(oid))[0].id; s = await openRow(w, id, "rv"); await act(s.p, id, "approve", { ref: REF() }); await until(async () => attr(p, tid("tb-order"), "data-status").catch(() => ""), (v) => v === "PAID", "หน้าลูกค้า", 60_000); eq([await count(p, tid("tb-ticket")), await paidAudits({ orderId: oid })], [2, 1], "ตั๋ว"); } finally { if (s) await done(s.x, s.p); await done(x, p); }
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
const passed = cks.filter((c) => c.ok && !c.skip && !c.notBuilt).length, failed = cks.filter((c) => !c.ok).map((c) => c.id), skipped = cks.filter((c) => c.skip).map((c) => c.id);
console.log(`\n${LABEL}: ${passed}/${cks.length} ผ่าน${notBuilt.length ? ` · ยังไม่สร้าง ${notBuilt.length}` : ""}${skipped.length ? ` · ข้าม ${skipped.join(", ")}` : ""}${failed.length ? ` · แดง ${failed.join(", ")}` : ""}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ suite: LABEL, total: cks.length, passed, failed, notBuilt, skipped })}`);
for (const d of tmpDirs) rmSync(d, { recursive: true, force: true });
process.exit(exit || (failed.length ? 1 : notBuilt.length ? 2 : 0));
