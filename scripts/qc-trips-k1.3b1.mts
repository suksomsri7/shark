// QC — TRIPS K1.3 รอบ b1 (จอซื้อตั๋วออนไลน์ของลูกค้า จอ ก + ข · รอบจอแบบสั้น · ใบ ledger/trips-briefs/K1.3.md §4 §4.1 · ภาพ ledger/design-trips/02-ticket-customer.png)
// ชุดของผู้สร้าง (≤ 25 ข้อ · แบบ qc-trips-k1.2b2) — N = ไม่ใช้เบราว์เซอร์ (ไฟล์/ข้อความ) · B = เซิร์ฟเวอร์จริง (--base) · E ปิดท้าย
//   ไม่มี --base ⇒ ข้อ B ข้าม · --shots <dir> = ภาพทุกสถานะ 390/1024/1440 ไทย+อังกฤษ
// 🔴 ร้านชั่วคราว slug `trips-k13b1-*` ลบใน finally + กวาดค้างตอนเริ่ม · ไม่ยิงเครือข่ายออก (นอกจาก --base 127.0.0.1)
// 🔴 ค่าที่คาดอ่านจากบริการ/ฐาน (ยอดออเดอร์ · สถานะ · ตัวนับ) — ชุดนี้ไม่คิดเงินเอง
// IP ของเบราว์เซอร์ = หัว x-real-ip สุ่มต่อหน้า (เซิร์ฟเวอร์ production ไม่รับ loopback · ถังกันยิงต่อ IP)
// รัน: bash scripts/iso.sh bash scripts/qc-trips.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-trips-k1.3b1.mts [--base http://127.0.0.1:3244] [--shots <dir>] [--ids B-1,B-2]
//
// ═══ สัญญา data-testid (จอ b1) ═══
// tb-shell · tb-shop-name · tb-home · tb-shop · tb-shop-empty · tb-event-card[data-ref] · tb-error[data-code] · tb-go-order
// tb-pick[data-event] · tb-event-name · tb-day[data-date data-selected] · tb-day-other · tb-prev7 · tb-next7 · tb-no-days · tb-session[data-ref data-state=open|low|full|past|closed data-selected] · tb-all-full
// tb-pick-form · tb-type[data-ref data-left data-free data-qty] · tb-type-plus/minus/qty · tb-type-out · tb-type-contact · tb-bar[data-count] · tb-submit
// tb-checkout · tb-timer[data-until data-expired] · tb-phone · tb-name · tb-pdpa · tb-confirm · tb-rehold · tb-again · tb-expired · tb-checkout-stop[data-code] · tb-sync · tb-sum-event · tb-line · tb-total[data-satang]
// tb-order[data-status data-code data-reason] · tb-status · tb-pay · tb-pay-qr · tb-amount[data-satang] · tb-receiver · tb-paynote · tb-pay-expired · tb-pay-stop · tb-tickets · tb-ticket[data-code] · tb-cancelled · tb-cancel · tb-forget · tb-policy · tb-poll · tb-last-order · tb-event-price
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash, randomBytes } from "node:crypto";
import { createRequire } from "node:module";
import { isDeepStrictEqual } from "node:util";
import { AsyncLocalStorage } from "node:async_hooks";
import pg from "pg";
import { loadTripsQcEnv } from "./trips-qc-env.mjs";

const LABEL = "qc-trips-k1.3b1";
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
const hex = (n = 4) => randomBytes(n).toString("hex");
const STAMP = `${Date.now().toString(36)}${hex(2)}`;
const rid = (p: string) => `k13b1${p}${hex(5)}`;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const argOf = (k: string) => { const i = process.argv.indexOf(k); return i > 0 ? String(process.argv[i + 1] ?? "") : ""; };
const ONLY_IDS = argOf("--ids").split(",").filter(Boolean);
const st = async (id: string, name: string, fn: () => unknown) => {
  if (ONLY_IDS.length && !ONLY_IDS.includes(id) && id !== "E-1") { cks.push({ id, ok: true, skip: true }); return; }
  try { await fn(); cks.push({ id, ok: true }); console.log(`  ✅ [${id}] ${name}`); }
  catch (e) {
    if (e instanceof SkipErr) { cks.push({ id, ok: true, skip: true }); console.log(`  ⏭️  [${id}] ${name} — ข้าม: ${e.message}`); return; }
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
const SLUG = "trips-k13b1-", EMAIL = "trips-k13b1-";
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

  // ═══════════════ N: ไม่ใช้เบราว์เซอร์ ═══════════════
  console.log("\n── N: ไฟล์ · ข้อความ ──");
  await st("N-1", "ทางเข้า: ไฟล์จอใหม่เรียกบริการผ่าน platform/ticket-buy เท่านั้น (ไม่ import modules/ticket · prisma · db) · IP = clientIpFromHeaders · createPublicTicketOrderAction ถูกลบ · ไม่มี route handler ใต้ ticket/ · ปล่อย/ยกเลิก/ลบออเดอร์อยู่ในไฟล์ \"use server\" เท่านั้น", () => {
    for (const f of SCREEN_FILES) ok(existsSync(join(ROOT, f)), `ไม่มีไฟล์ ${f}`);
    const bad: string[] = [];
    for (const f of SCREEN_FILES) { const s = stripComments(read(f)); if (/@\/lib\/modules\/ticket|@\/lib\/core\/db|@prisma\/client|from "pg"/.test(s)) bad.push(f); }
    eq(bad, [], "import ตรงถึงบริการ/ฐาน");
    ok(/clientIpFromHeaders\(/.test(read(`${PAGE_DIR}/_buy/req.ts`)) && /@\/lib\/platform\/client-ip/.test(read(`${PAGE_DIR}/_buy/req.ts`)), "IP ไม่ผ่าน clientIpFromHeaders");
    const grepAll = walk("src").filter((f) => /\.tsx?$/.test(f)).filter((f) => stripComments(read(f)).includes("createPublicTicketOrderAction"));
    eq(grepAll, [], "ยังมีผู้ใช้ createPublicTicketOrderAction");
    eq(walk(PAGE_DIR).filter((f) => /\/route\.tsx?$/.test(f)), [], "route handler");
    const act = read(`${PAGE_DIR}/actions.ts`); ok(/^"use server";/m.test(act), "actions.ts ไม่ใช่ use server");
    for (const fn of ["releaseTicketHold", "cancelTicketOrder"]) for (const f of SCREEN_FILES.filter((x) => !x.endsWith("actions.ts"))) ok(!stripComments(read(f)).includes(`${fn}(`), `${fn} ถูกเรียกนอก server action (${f})`);
  });
  await st("N-2", "ข้อความ: buy.* ไทย = อังกฤษ ชุดคีย์เดียวกัน · รหัสลูกค้า 19 ตัวมีข้อความสองภาษา · อังกฤษไม่มีอักษรไทย · คีย์ t(\"…\") คงที่ทุกตัวในจอมีจริง", () => {
    const kt = Object.keys(MSG.th).filter((k) => k.startsWith("buy.")).sort(), ke = Object.keys(MSG.en).filter((k) => k.startsWith("buy.")).sort();
    eq(kt, ke, "ชุดคีย์ buy.*"); ok(kt.length >= 80, `คีย์น้อยผิดปกติ ${kt.length}`);
    eq(CODES.filter((c) => !MSG.th[`buy.err.${c}`]?.trim() || !MSG.en[`buy.err.${c}`]?.trim()), [], "ข้อความรหัสลูกค้า");
    eq(Object.entries(MSG.en).filter(([k, v]) => (k.startsWith("buy.") || k.startsWith("cal.")) && /[\u0E01-\u0E3A\u0E40-\u0E5B]/.test(v)).map(([k]) => k), [], "อังกฤษมีอักษรไทย");
    const used = new Set<string>();
    for (const f of SCREEN_FILES) for (const m of stripComments(read(f)).matchAll(/\bt\(\s*"([a-zA-Z0-9_.]+)"/g)) used.add(m[1] ?? "");
    eq([...used].filter((k) => !MSG.th[`buy.${k}`] || !MSG.en[`buy.${k}`]), [], "คีย์ที่จอใช้แต่ไม่มีข้อความ"); ok(used.size >= 40, `คีย์ที่พบ ${used.size}`);
  });
  await st("N-3", "จอไม่คิดเลขเงิน: ไม่มีการคูณ/บวก/รวมค่าสตางค์ในไฟล์จอ (ยอดทุกตัวมาจาก platform) · แถบล่างหน้าเลือกแสดงจำนวนใบ ไม่ใช่ยอดเงิน", () => {
    const hits: string[] = [];
    for (const f of SCREEN_FILES) { const s = stripComments(read(f)); for (const m of s.matchAll(/[^\n]*(?:[Ss]atang\s*[*+\-]\s*\w|\w\s*[*+]\s*[\w.]*[Ss]atang\b|reduce\([^)]*[Ss]atang)[^\n]*/g)) hits.push(`${f}: ${m[0].trim().slice(0, 90)}`); }
    eq(hits, [], "คิดเลขเงินในจอ");
  });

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
    await ins("Tenant", { id: tA, name: "อควาเรียมอันดามัน (QC b1)", slug: tSlug, updatedAt: new Date() }); tenantIds.push(tA);
    await ins("Tenant", { id: tB, name: "ร้านอื่น (QC b1)", slug: tSlugB, updatedAt: new Date() }); tenantIds.push(tB);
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

  console.log("\n── B: จอบนเบราว์เซอร์ ──");
  let paidCode = "", pendCode = ""; let pendCtx: Ctx | null = null;
  await st("B-1", "ครบวง (ไทย 390): รายการงาน → เลือกวัน/รอบ/ประเภท (ผู้ใหญ่ 2 เด็ก 1) → ถือ → หน้ายืนยัน (นาฬิกา · ยอดจากบริการ = ราคา×จำนวนจากฐาน) → เบอร์ → ออเดอร์ค้างจ่าย: QR + ยอด = totalSatang ของออเดอร์ + ผู้รับ + นโยบาย + ตัวตรวจสถานะ · ฐาน: ออเดอร์ PENDING hold ช่องทาง WEB คีย์ pu:", async () => {
    const w = need(); const x = await newCtx(); pendCtx = x;
    const { p } = await holdVia(w, x);
    try {
      await waitUrl(p, /\/checkout/, tid("tb-checkout"));
      eq(await attr(p, tid("tb-timer"), "data-expired"), "false", "นาฬิกาถือ"); ok(/\d\d:\d\d/.test(await txt(p, tid("tb-timer"))), "นาฬิกาไม่มีเวลา");
      const total = Number(await attr(p, tid("tb-total"), "data-satang"));
      const prices = (await q<{ price: number }>(`SELECT "priceSatang" AS price FROM "TicketType" WHERE id = ANY($1::text[]) ORDER BY "sortOrder", "createdAt"`, [w.ev.types.slice(0, 2)])).map((r) => Number(r.price));
      eq(total, prices[0] * 2 + prices[1] * 1, "ยอดหน้ายืนยัน (ค่าคาดจากราคาในฐาน)"); eq(await count(p, tid("tb-line")), 2, "บรรทัด"); ok((await txt(p, tid("tb-pdpa"))).length > 20, "PDPA");
      pendCode = await confirmVia(p);
      const o = await orderRow(pendCode); eq([o.status, o.channel, String(o.idempotencyKey).startsWith("pu:"), o.holdStatus], ["PENDING", "WEB", true, "ACTIVE"], "ฐาน");
      eq([await attr(p, tid("tb-order"), "data-status"), Number(await attr(p, tid("tb-amount"), "data-satang")), Number(await attr(p, tid("tb-total"), "data-satang"))], ["PENDING", Number(o.totalSatang), Number(o.totalSatang)], "ยอดบนจอ = ออเดอร์");
      ok((await attr(p, tid("tb-pay-qr"), "src")).startsWith("data:image/svg+xml"), "QR"); ok((await txt(p, tid("tb-receiver"))).includes("อควาเรียมอันดามัน จำกัด"), "ผู้รับ");
      ok((await txt(p, tid("tb-paynote"))).length > 5 && (await txt(p, tid("tb-policy"))).length > 10, "ร้านยืนยัน/นโยบาย"); eq(await count(p, tid("tb-poll")), 1, "ตัวตรวจสถานะ");
      ok((await txt(p, tid("tb-phone-masked"))).includes("1180") && !(await txt(p)).includes("0891231180"), "เบอร์ไม่ปิดบัง");
    } finally { await closeP(p); }
  });
  await st("B-2", "ตรวจสถานะทุก 10 วิ: ร้านรับเงิน (markPaid) ขณะหน้าเปิด ⇒ หน้าออเดอร์เปลี่ยนเป็นจ่ายแล้วเอง · ตั๋วรายใบ QR = จำนวนใบในฐาน · ไม่มี QR จ่ายเงิน", async () => {
    const w = need(); ok(pendCode && pendCtx, "ไม่มีออเดอร์จาก B-1"); const p = await page(pendCtx as Ctx);
    try {
      await go(p, `${base(w)}/order/${pendCode}?lang=th`); await p.waitForSelector(tid("tb-poll"));
      const o = await orderRow(pendCode); await svc("markPaid")({ tenantId: w.tA, unitId: w.uA }, String(o.id));
      await until(async () => (await p.$(`${tid("tb-order")}[data-status="PAID"]`)) !== null, (v) => v, "หน้าเปลี่ยนเป็น PAID ภายใน 25 วิ", 25_000);
      const n = await n1(`SELECT count(*)::int n FROM "TicketAdmission" WHERE "orderId" = $1`, [o.id]);
      eq([await count(p, tid("tb-ticket")), await count(p, tid("tb-pay"))], [n, 0], "ตั๋วรายใบ/QR จ่าย"); ok(n === 3, `จำนวนใบในฐาน ${n}`); paidCode = pendCode;
    } finally { await closeP(p); }
  });
  await st("B-3", "ยกเลิกออเดอร์ค้างจ่ายของตัวเอง (POST) ⇒ สถานะยกเลิก เหตุ SELF ข้อความ \"คุณยกเลิก\" · ที่ถือคืน (held 0) · ไม่มีปุ่มยกเลิกซ้ำ", async () => {
    const w = need(); const x = await newCtx(); const { p } = await holdVia(w, x, { plus: [[0, 1]] });
    const heldOf = async (holdId: unknown) => { const a = R((await q(`SELECT s.id, s.held FROM "TicketSession" s JOIN "TicketHold" h ON h."sessionId" = s.id WHERE h.id = $1`, [holdId]))[0]); return [Number(a.held), await n1(`SELECT COALESCE(sum(held), 0)::int n FROM "TicketChannelQuota" WHERE "sessionId" = $1`, [a.id])]; };
    try {
      const code = await confirmVia(p); const holdId = (await orderRow(code)).holdId; const during = await heldOf(holdId); ok(during[0] === 1 && during[1] >= 1, `ก่อนยกเลิกต้องถืออยู่ 1 ${fmt(during)}`); await click(p, tid("tb-cancel"));
      await until(async () => (await p.$(`${tid("tb-order")}[data-status="CANCELLED"]`)) !== null, (v) => v, "ยกเลิก");
      eq([await attr(p, tid("tb-cancelled"), "data-reason"), await count(p, tid("tb-cancel")), (await orderRow(code)).status], ["SELF", 0, "CANCELLED"], "ผล"); eq(await heldOf(holdId), [0, 0], "held ของรอบ/โควตาหลังยกเลิก"); ok((await txt(p, tid("tb-cancelled"))).includes("ถ้าโอนเงินแล้วกรุณาติดต่อร้าน"), "ข้อความคนที่โอนแล้ว");
      eq((await txt(p, tid("tb-cancelled"))).trim().length > 5, true, "ข้อความเหตุ");
    } finally { await closeP(p); await closeC(x); }
  });
  await st("B-4", "หน้ายืนยัน \"ยกเลิก/เลือกใหม่\" (POST) ⇒ ปล่อยที่ (hold RELEASED) · กลับหน้าเลือกของงานเดิม · หน้ายืนยันซ้ำ ⇒ หมดเวลา (ไม่มี hold แล้ว)", async () => {
    const w = need(); const x = await newCtx(); const { p } = await holdVia(w, x, { plus: [[0, 1]] });
    try {
      await waitUrl(p, /\/checkout/, tid("tb-checkout"));
      const h = R((await q(`SELECT id FROM "TicketHold" WHERE "unitId" = $1 AND status = 'ACTIVE' ORDER BY "createdAt" DESC LIMIT 1`, [w.uA]))[0]);
      await click(p, tid("tb-rehold")); await waitUrl(p, /\/e\//, tid("tb-pick"));
      eq(R((await q(`SELECT status, "releasedReason" FROM "TicketHold" WHERE id = $1`, [h.id]))[0]).status, "RELEASED", "hold");
      await go(p, `${base(w)}/checkout?lang=th`); eq(await count(p, tid("tb-expired")), 1, "หน้ายืนยันหลังปล่อย");
    } finally { await closeP(p); await closeC(x); }
  });
  await st("B-5", "เต็ม/หมด: รอบความจุ 8 = \"เหลือ\" (low) · รอบความจุ 0 = เต็ม กดไม่ได้ · งานที่โควตา 0 ทุกรอบ ⇒ \"เต็มทุกรอบ\" + ปุ่มถือปิด · ประเภทราคา 0 = \"ติดต่อร้าน\" ไม่มีปุ่ม +/−", async () => {
    const w = need(); const x = await newCtx(); const p = await page(x);
    try {
      await go(p, `${base(w)}?lang=th`); const refs = await p.$$eval(tid("tb-event-card"), (es: Any[]) => es.map((e) => [e.getAttribute("data-ref"), e.innerText]));
      const rMain = String(refs.find((r: string[]) => r[1].includes(w.ev.name))?.[0]), rFull = String(refs.find((r: string[]) => r[1].includes(w.evFull.name))?.[0]);
      await go(p, `${base(w)}/e/${rMain}?from=${w.day}&d=${w.day}&lang=th`); await p.waitForSelector(tid("tb-session"));
      const states = await p.$$eval(tid("tb-session"), (es: Any[]) => es.map((e) => [e.getAttribute("data-state"), e.tagName, e.innerText.replace(/\s+/g, " ")]));
      ok(states.some((s: string[]) => s[0] === "low" && /8/.test(s[2])), `รอบเหลือน้อย ${fmt(states)}`); ok(states.some((s: string[]) => s[0] === "full" && s[1] === "SPAN"), `รอบเต็มกดไม่ได้ ${fmt(states)}`);
      const free = await p.$$eval(`${tid("tb-type")}[data-free="true"]`, (es: Any[]) => es.map((e) => [e.querySelector('[data-testid="tb-type-contact"]') !== null, e.querySelector('[data-testid="tb-type-plus"]') !== null]));
      eq(free, [[true, false]], "ราคา 0 ติดต่อร้าน");
      await go(p, `${base(w)}/e/${rFull}?from=${w.day}&d=${w.day}&lang=th`); await p.waitForSelector(tid("tb-pick"));
      eq([await count(p, tid("tb-all-full")), await p.$eval(tid("tb-submit"), (e: Any) => e.disabled)], [1, true], "เต็มทุกรอบ");
      const lefts = await p.$$eval(tid("tb-type"), (es: Any[]) => es.map((e) => e.getAttribute("data-left"))); eq(lefts, ["0"], "ประเภทหมด (ต้องมีประเภทบนจอ)");
    } finally { await closeP(p); await closeC(x); }
  });
  await st("B-6", "หมดเวลาถือ: hold หมดในฐานแล้วกดยืนยัน ⇒ กล่อง \"ที่ถูกปล่อยแล้ว\" + ปุ่มเลือกใหม่ ไม่มีออเดอร์ · ออเดอร์ที่เลยเวลาจ่าย (expiresAt−180 วิ) ⇒ ไม่มี QR แสดง \"ถ้าโอนแล้วติดต่อร้าน\"", async () => {
    const w = need(); const x = await newCtx(); const { p } = await holdVia(w, x, { plus: [[1, 1]] });
    try {
      await waitUrl(p, /\/checkout/, tid("tb-checkout"));
      const before = await n1(`SELECT count(*)::int n FROM "TicketOrder" WHERE "unitId" = $1`, [w.uA]);
      await pool.query(`UPDATE "TicketHold" SET "expiresAt" = now() - interval '5 seconds' WHERE "unitId" = $1 AND status = 'ACTIVE' AND "orderId" IS NULL`, [w.uA]);
      await p.type(tid("tb-phone"), "0891231180"); await sleep(1_200); await click(p, tid("tb-confirm"));
      await until(async () => count(p, tid("tb-expired")), (n) => n === 1, "กล่องหมดเวลา"); eq(await count(p, tid("tb-again")), 1, "ปุ่มเลือกใหม่");
      eq(await n1(`SELECT count(*)::int n FROM "TicketOrder" WHERE "unitId" = $1`, [w.uA]), before, "ไม่มีออเดอร์ใหม่");
      const x2 = await newCtx(); const h2 = await holdVia(w, x2, { plus: [[0, 1]] });
      try {
        const code = await confirmVia(h2.p); const o = await orderRow(code);
        await pool.query(`UPDATE "TicketHold" SET "expiresAt" = now() + interval '60 seconds' WHERE id = $1`, [o.holdId]);
        await go(h2.p, `${base(w)}/order/${code}?lang=th`);
        eq([await count(h2.p, tid("tb-pay-expired")), await count(h2.p, tid("tb-pay-qr"))], [1, 0], "เลยเวลาจ่าย"); ok((await txt(h2.p, tid("tb-pay-expired"))).includes("ติดต่อร้าน"), "ข้อความติดต่อร้าน");
      } finally { await closeP(h2.p); await closeC(x2); }
    } finally { await closeP(p); await closeC(x); }
  });
  await st("B-7", "HOLD_LIMIT: มีออเดอร์ค้างจ่ายของรอบนี้แล้ว (หลังคุกกี้ถือหมดอายุ) ถือใหม่ ⇒ หน้าเลือกแสดง \"มีออเดอร์ค้างจ่าย\" + ลิงก์ไปหน้าออเดอร์เดิม (tk_last) ⇒ เปิดได้", async () => {
    const w = need(); const x = await newCtx(); const { p } = await holdVia(w, x, { plus: [[0, 1]] });
    try {
      const code = await confirmVia(p);
      const ck = await x.c.cookies(); await x.c.deleteCookie(...ck.filter((c: Any) => c.name === "tk_hold"));
      await p.close(); const r = await holdVia(w, x, { plus: [[0, 1]] }); const p2 = r.p;
      try {
        await waitUrl(p2, /err=HOLD_LIMIT/, `${tid("tb-error")}[data-code="HOLD_LIMIT"]`);
        ok((await attr(p2, tid("tb-go-order"), "href")).includes(`/order/${code}`), "ลิงก์ไปออเดอร์"); await click(p2, tid("tb-go-order"));
        await waitUrl(p2, /\/order\//, `${tid("tb-order")}[data-code="${code}"]`);
      } finally { await closeP(p2); }
    } finally { await closeC(x); }
  });
  await st("B-8", "สวิตช์ ticket.sell.onlineEnabled: หน่วยปิด ⇒ รายการงาน/หน้าเลือก/หน้ายืนยัน 404 ไม่มีจอซื้อ (ออเดอร์เดิมยังเปิดได้) · เปิดหน่วยแต่ปิดชั้นอีเวนต์ ⇒ งานนั้นไม่อยู่ในรายการ · เปิดคืน ⇒ กลับมา", async () => {
    const w = need(); const x = await newCtx(); const p = await page(x);
    const { p: hp } = await holdVia(w, x, { plus: [[0, 1]] }); const code = await confirmVia(hp); await closeP(hp);
    try {
      await go(p, `${base(w)}?lang=th`); const ref = String(await p.$eval(tid("tb-event-card"), (e: Any) => e.getAttribute("data-ref")));
      await setSwitch(w, "UNIT", w.uA, false);
      for (const u of [`${base(w)}`, `${base(w)}/e/${ref}`, `${base(w)}/checkout`]) { const r = await go(p, `${u}?lang=th`); eq([r?.status(), await count(p, tid("tb-shell"))], [404, 0], `ปิดแล้ว ${u}`); }
      const ro = await go(p, `${base(w)}/order/${code}?lang=th`); eq([ro?.status(), await count(p, tid("tb-order"))], [200, 1], "ออเดอร์เดิม");
      await setSwitch(w, "UNIT", w.uA, true); await setSwitch(w, "PRODUCT", w.evFull.id, false);
      await go(p, `${base(w)}?lang=th`); const names = await txt(p, tid("tb-shop")); ok(names.includes(w.ev.name) && !names.includes(w.evFull.name), `ชั้นอีเวนต์ปิด: ${names.slice(0, 200)}`);
      await setSwitch(w, "PRODUCT", w.evFull.id, true); await go(p, `${base(w)}?lang=th`); ok((await txt(p, tid("tb-shop"))).includes(w.evFull.name), "เปิดคืน");
    } finally { await setSwitch(w, "UNIT", w.uA, true).catch(() => undefined); await closeP(p); await closeC(x); }
  });
  await st("B-9", "แยกร้าน: รายการงานร้าน A ไม่มีงานร้าน B และกลับกัน · ออเดอร์ร้าน A เปิดที่ path ร้าน B ⇒ 404 · คุกกี้ tk_* ทุกตัว httpOnly + Secure + SameSite=Lax + path = /s/<ร้าน>/<หน่วย>/ticket", async () => {
    const w = need(); ok(paidCode && pendCtx, "ไม่มีออเดอร์จาก B-1"); const x = pendCtx as Ctx; const p = await page(x);
    try {
      await go(p, `${base(w)}?lang=th`); ok(!(await txt(p)).includes(w.evB.name), "ร้าน A เห็นงานร้าน B");
      await go(p, `${base(w, true)}?lang=th`); const b = await txt(p); ok(b.includes(w.evB.name) && !b.includes(w.ev.name), "ร้าน B");
      const r = await go(p, `${base(w, true)}/order/${paidCode}?lang=th`); eq([r?.status(), await count(p, tid("tb-order"))], [404, 0], "ออเดอร์ข้ามร้าน");
      const ck = (await x.c.cookies()).filter((c: Any) => c.name.startsWith("tk_"));
      ok(ck.some((c: Any) => c.name === "tk_ord") && ck.some((c: Any) => c.name === "tk_dev"), `คุกกี้ ${fmt(ck.map((c: Any) => c.name))}`);
      eq(ck.filter((c: Any) => !(c.httpOnly && c.secure && c.sameSite === "Lax" && c.path === base(w))).map((c: Any) => `${c.name}:${c.path}:${c.httpOnly}:${c.secure}:${c.sameSite}`), [], "คุณสมบัติคุกกี้");
    } finally { await closeP(p); }
  });
  await st("B-10", "หน้าที่อ่าน tk_hold/tk_ord ตอบ no-store (หน้ายืนยัน · หน้าออเดอร์) · ลบออเดอร์ออกจากเครื่อง (POST) ⇒ คุกกี้ tk_* หายทุกตัว · เปิดออเดอร์เดิม ⇒ 404 · ออเดอร์ในฐานไม่ถูกยกเลิก", async () => {
    const w = need(); ok(paidCode && pendCtx, "ไม่มีออเดอร์จาก B-1"); const x = pendCtx as Ctx; const p = await page(x);
    try {
      const r1 = await go(p, `${base(w)}/checkout?lang=th`); const r2 = await go(p, `${base(w)}/order/${paidCode}?lang=th`);
      for (const [n, r] of [["checkout", r1], ["order", r2]] as const) ok(/no-store/.test(String(r?.headers()["cache-control"] ?? "")), `${n} cache-control ${r?.headers()["cache-control"]}`);
      await click(p, tid("tb-forget")); await waitUrl(p, /\/ticket(\?|$)/, tid("tb-shop"));
      const left = (await x.c.cookies()).filter((c: Any) => c.name.startsWith("tk_")); eq(left.map((c: Any) => c.name), [], "คุกกี้ที่เหลือ");
      const r = await go(p, `${base(w)}/order/${paidCode}?lang=th`); eq(r?.status(), 404, "เปิดออเดอร์หลังลบ"); eq((await orderRow(paidCode)).status, "PAID", "ออเดอร์ในฐาน");
    } finally { await closeP(p); await closeC(x); pendCtx = null; }
  });

  // ── รอบแก้ r1 (ผู้ตรวจโค้ด · M-1..M-4 · MINOR 1–6) ──
  /** ถังอ่านของ IP นี้ (คีย์เดียวกับ platform/ticket-buy openShop): n = จำนวนที่นับแล้ว · null = รีเซ็ต */
  const setBucket = async (ip: string, n: number | null) => {
    const key = `ticket:r:${createHash("sha256").update(`ticket.ip.v1:${ip}`).digest("hex")}`; await pool.query(`DELETE FROM "ChatRateBucket" WHERE key = $1`, [key]);
    if (n !== null) await ins("ChatRateBucket", { id: rid("rb"), key, count: n, windowStart: new Date(), updatedAt: new Date() });
  };
  const sessionRefs = async (w: World, x: Ctx, ref: string): Promise<string[]> => { const p = await page(x); try { await go(p, `${base(w)}/e/${ref}?from=${w.day}&d=${w.day}&lang=th`); return await p.$$eval(`a${tid("tb-session")}`, (es: Any[]) => es.map((e) => e.getAttribute("data-ref"))); } finally { await closeP(p); } };
  await st("B-13", "ลบออเดอร์ออกจากเครื่อง (ค้างจ่าย) แล้วคนถัดไปใช้เครื่องเดียวกัน: ย้อนกลับ · เปิด /checkout · ถือรอบเดิม ⇒ ไม่เห็นออเดอร์เก่า ถือใหม่ได้เป็นเครื่องใหม่ · ออเดอร์เก่ายัง PENDING", async () => {
    const w = need(); const x = await newCtx(); const { p, ref } = await holdVia(w, x, { plus: [[0, 1]] });
    try {
      const code = await confirmVia(p); await click(p, tid("tb-forget")); await waitUrl(p, /\/ticket(\?|$)/, tid("tb-shop"));
      const clean = async (what: string) => { ok(!String(p.url()).includes(code) && !(await txt(p)).includes(code) && (await count(p, tid("tb-sync"))) === 0, `${what}: เห็นออเดอร์เก่า ${p.url()}`); };
      await clean("รายการงาน"); eq(await count(p, tid("tb-last-order")), 0, "ลิงก์ออเดอร์ล่าสุด");
      await p.goBack().catch(() => null); await sleep(2_500); eq([await count(p, tid("tb-order")), await count(p, tid("tb-pay-qr"))], [0, 0], "กดย้อนกลับหลังลบ");
      await go(p, `${base(w)}/checkout?lang=th`); await sleep(2_500); await clean("/checkout"); eq(await count(p, tid("tb-expired")), 1, "หน้ายืนยันว่าง");
      const h = await holdVia(w, x, { ref, plus: [[0, 1]] }); await waitUrl(h.p, /\/checkout/, tid("tb-checkout")); ok(!(await txt(h.p)).includes(code), "ถือรอบเดิมเห็นออเดอร์เก่า"); await closeP(h.p);
      eq((await orderRow(code)).status, "PENDING", "ออเดอร์เก่าในฐาน");
    } finally { await closeP(p); await closeC(x); }
  });
  await st("B-14", "ถังอ่านเต็มขณะหน้า QR เปิด ⇒ QR ยังอยู่หลังตัวตรวจทำงาน · โหลดหน้าตอนถังเต็ม / QR โหลดไม่ได้อย่างเดียว ⇒ พอถังรีเซ็ต QR กลับมาเองโดยไม่ต้องโหลดใหม่", async () => {
    const w = need(); const x = await newCtx(); const { p } = await holdVia(w, x, { plus: [[0, 1]] });
    try {
      const code = await confirmVia(p); const url = `${base(w)}/order/${code}?lang=th`; await go(p, url); eq(await count(p, tid("tb-pay-qr")), 1, "QR ก่อน");
      await setBucket(x.ip, 1_000); await until(async () => Number(await p.$eval(tid("tb-poll"), (e: Any) => e.getAttribute("data-n")).catch(() => 1)), (n) => n >= 1, "ตัวตรวจทำงาน", 15_000); await sleep(3_000);
      ok((await (await fetch(`${BASE}${base(w)}`, { headers: { "x-real-ip": x.ip } })).text()).includes('data-code="RATE_LIMITED"'), "ตัวควบคุม: ถังไม่ได้เต็มจริง"); eq(await count(p, tid("tb-pay-qr")), 1, "QR หายเมื่อถังเต็ม");
      await setBucket(x.ip, 1_000); await go(p, url); eq([await count(p, tid("tb-pay-qr")), await count(p, `${tid("tb-error")}[data-code="RATE_LIMITED"]`)], [0, 1], "โหลดตอนถังเต็ม");
      await setBucket(x.ip, null); await until(async () => count(p, tid("tb-pay-qr")), (n) => n === 1, "QR ไม่กลับมาเอง (หน้าออเดอร์ถังเต็ม)", 25_000);
      await setBucket(x.ip, 58); await go(p, url); eq([await count(p, tid("tb-order")), await count(p, tid("tb-pay-qr")), await count(p, `${tid("tb-pay-stop")}[data-code="RATE_LIMITED"]`)], [1, 0, 1], "QR โหลดไม่ได้อย่างเดียว (คำขอที่ 61)");
      await setBucket(x.ip, null); await until(async () => count(p, tid("tb-pay-qr")), (n) => n === 1, "QR ไม่กลับมาเอง (QR พลาด)", 25_000);
    } finally { await setBucket(x.ip, null); await closeP(p); await closeC(x); }
  });
  await st("B-15", "งานที่มีประเภทราคา 0 ⇒ การ์ดไม่แสดงราคา ฿0 · งานที่ทุกประเภทมีราคา ⇒ แสดงราคาเริ่ม", async () => {
    const w = need(); const x = await newCtx(); const p = await page(x);
    try {
      for (const lang of ["th", "en"]) {
        await go(p, `${base(w)}?lang=${lang}`); const cards: string[] = await p.$$eval(tid("tb-event-card"), (es: Any[]) => es.map((e) => e.innerText)); eq(cards.length, 2, "การ์ด");
        eq(cards.filter((c) => /฿0(?![\d,.])/.test(c)), [], `฿0 บนการ์ด ${lang}`); eq(cards.filter((c) => c.includes("฿500")).length, 1, `ราคาเริ่มของงานปกติ ${lang}`);
      }
    } finally { await closeP(p); await closeC(x); }
  });
  await st("B-16", "ยิง action ยกเลิกตรงด้วยรหัส + tk_last / ไม่มีคุกกี้ / tk_dev+tk_hold แต่ไม่มี tk_ord ⇒ ออเดอร์ยัง PENDING · ตัวควบคุมบวก: คำขอเดียวกันพร้อม tk_ord ⇒ CANCELLED", async () => {
    const w = need(); const x = await newCtx(); const { p } = await holdVia(w, x, { plus: [[0, 1]] });
    try {
      const code = await confirmVia(p); let c: Any = null; await p.setRequestInterception(true);
      p.on("request", (r: Any) => { if (r.method() === "POST" && r.headers()["next-action"]) { c = { h: r.headers(), body: r.postData(), url: r.url() }; void r.abort(); } else void r.continue(); });
      await click(p, tid("tb-cancel")); await until(async () => c !== null && String(c.body).includes(code), (v) => v, "จับคำขอยกเลิก", 10_000);
      const all = (await x.c.cookies()).filter((k: Any) => k.name.startsWith("tk_")); ok(["tk_ord", "tk_last", "tk_dev", "tk_hold"].every((n) => all.some((k: Any) => k.name === n)), `คุกกี้ ${fmt(all.map((k: Any) => k.name))}`);
      const fire = async (names: string[]) => { const r = await fetch(c.url, { method: "POST", redirect: "manual", body: c.body, headers: { "x-real-ip": newIp(), "next-action": c.h["next-action"], accept: "text/x-component", "content-type": c.h["content-type"], origin: BASE, cookie: all.filter((k: Any) => names.includes(k.name)).map((k: Any) => `${k.name}=${k.value}`).join("; ") } }); await r.text(); return (await orderRow(code)).status; };
      eq([await fire([]), await fire(["tk_last"]), await fire(["tk_dev", "tk_hold", "tk_last"])], ["PENDING", "PENDING", "PENDING"], "ยกเลิกโดยไม่มี tk_ord"); eq(await fire(["tk_dev", "tk_ord"]), "CANCELLED", "ตัวควบคุมบวก");
    } finally { await closeP(p); await closeC(x); }
  });
  await st("B-17", "สองออเดอร์สองรอบ: HOLD_LIMIT ของรอบแรก ⇒ ลิงก์ไปออเดอร์ของรอบแรก ไม่ใช่ออเดอร์ล่าสุด · เครื่องจำรอบนั้นไม่ได้ ⇒ ป้าย \"ดูออเดอร์ล่าสุดของเครื่องนี้\"", async () => {
    const w = need(); const x = await newCtx(); const a = await holdVia(w, x, { plus: [[0, 1]] });
    try {
      const ca = await confirmVia(a.p); await closeP(a.p); const ss = await sessionRefs(w, x, a.ref); ok(ss.length >= 2, `รอบขายได้ ${ss.length}`);
      const b = await holdVia(w, x, { ref: a.ref, session: ss[1], plus: [[0, 1]] }); const cb = await confirmVia(b.p); await closeP(b.p);
      const link = async () => { const c = await holdVia(w, x, { ref: a.ref, session: ss[0], plus: [[0, 1]] }); try { await waitUrl(c.p, /err=HOLD_LIMIT/, tid("tb-go-order")); return [(await attr(c.p, tid("tb-go-order"), "href")).split("/order/")[1]?.split("?")[0], await txt(c.p, tid("tb-go-order"))]; } finally { await closeP(c.p); } };
      eq(await link(), [ca, MSG.th["buy.err.goOrder"]], "รอบตรง");
      const last = (await x.c.cookies()).find((k: Any) => k.name === "tk_last"); ok(last, "ไม่มี tk_last"); const [h, c1, r1] = String(last.value).split("."); eq(c1, cb, "ออเดอร์ล่าสุดอยู่หน้าสุด"); await x.c.setCookie({ ...last, value: [h, c1, r1].join(".") });
      eq(await link(), [cb, MSG.th["buy.order.viewLast"]], "รอบไม่ตรง");
    } finally { await closeC(x); }
  });
  await st("B-18", "ฟอร์มที่โหลดก่อนปิดสวิตช์แล้วส่งหลังปิด: ถือ ⇒ ไม่พบ ไม่มี hold ใหม่ · ยืนยัน ⇒ ไม่พบ ไม่มีออเดอร์ใหม่", async () => {
    const w = need(); const x = await newCtx(); const x2 = await newCtx(); const nHold = () => n1(`SELECT count(*)::int n FROM "TicketHold" WHERE "unitId" = $1`, [w.uA]); const nOrd = () => n1(`SELECT count(*)::int n FROM "TicketOrder" WHERE "unitId" = $1`, [w.uA]);
    const c = await holdVia(w, x, { plus: [[0, 1]] }); const p = await page(x2);
    try {
      await waitUrl(c.p, /\/checkout/, tid("tb-checkout")); await c.p.type(tid("tb-phone"), "0891231180");
      await go(p, `${base(w)}/e/${c.ref}?from=${w.day}&d=${w.day}&lang=th`); await click(p, tid("tb-type-plus")); await sleep(1_300); const before = [await nHold(), await nOrd()];
      await setSwitch(w, "UNIT", w.uA, false); let posts = 0; for (const z of [p, c.p]) z.on("response", (r: Any) => { if (r.request().method() === "POST") posts++; });
      await click(p, tid("tb-submit")); await until(async () => count(p, tid("tb-shell")), (n) => n === 0, "ถือหลังปิด: ยังเห็นจอซื้อ");
      await c.p.bringToFront(); await click(c.p, tid("tb-confirm")); await until(async () => count(c.p, tid("tb-shell")), (n) => n === 0, "ยืนยันหลังปิด: ยังเห็นจอซื้อ");
      ok(posts >= 2, `ฟอร์มถูกส่งจริง ${posts}`); eq([await nHold(), await nOrd()], before, "hold/ออเดอร์ใหม่");
    } finally { await setSwitch(w, "UNIT", w.uA, true); await closeP(p); await closeP(c.p); await closeC(x); await closeC(x2); }
  });
  await st("B-19", "ตั๋วไม่ระบุวัน (OPEN_DATED) ที่ช่วงเริ่มแล้วแต่ยังไม่หมด ⇒ รอบกดได้ ถือ → ยืนยัน → ออเดอร์ค้างจ่ายได้", async () => {
    const w = need(); const x = await newCtx(); const ev = await mkEvent(w.tA, w.uA, w.own, { name: "บัตรไม่ระบุวัน", nameEn: "Open ticket", venue: "อาคารหลัก ชั้น 2", types: [["ทั่วไป", "GA", 10_000, 50]], slots: [] });
    const od = async (value: boolean) => ok(R(await (SET.setSettings as AnyFn)({ role: "OWNER", unitAccess: ["*"], permissions: {}, userId: w.own }, { tenantId: w.tA }, [{ key: "ticket.sell.openDatedEnabled", scope: "UNIT", scopeId: w.uA, value }], { ackLegalWarn: true })).ok === true, "สวิตช์ OPEN_DATED");
    const p = await page(x);
    try {
      await pool.query(`UPDATE "TicketEvent" SET "saleMode" = 'OPEN_DATED', "startAt" = now() - interval '2 days', "endAt" = now() + interval '30 days' WHERE id = $1`, [ev.id]);
      await pool.query(`UPDATE "TicketSession" SET "startsAt" = now() - interval '2 days', "endsAt" = now() + interval '30 days', "localDate" = (now() - interval '2 days')::date, "cutoffAt" = NULL WHERE "eventId" = $1`, [ev.id]); await od(true);
      await go(p, `${base(w)}?lang=th`); const cards = await p.$$eval(tid("tb-event-card"), (es: Any[]) => es.map((e) => [e.getAttribute("href"), e.innerText])); const c = cards.find((k: string[]) => k[1].includes(ev.name)); ok(c, "ไม่มีการ์ด");
      await go(p, c[0]); eq(await p.$$eval(tid("tb-session"), (es: Any[]) => es.map((e) => [e.tagName, ["open", "low"].includes(e.getAttribute("data-state"))])), [["A", true]], "รอบกดได้");
      await click(p, tid("tb-type-plus")); await sleep(1_300); await click(p, tid("tb-submit")); const code = await confirmVia(p); eq([(await orderRow(code)).status, await count(p, tid("tb-pay-qr"))], ["PENDING", 1], "ออเดอร์");
    } finally { await Promise.resolve(svc("setEventStatus")({ tenantId: w.tA, unitId: w.uA }, ev.id, "CANCELLED")).catch(() => undefined); await od(false).catch(() => undefined); await closeP(p); await closeC(x); }
  });
  await st("B-20", "ทางกลับไปออเดอร์: หน้ารายการงาน + กล่องหมดเวลาถือมีลิงก์ออเดอร์ล่าสุด เปิดได้ · ปล่อยที่ตอนถังเต็ม ⇒ กลับหน้ายืนยันพร้อม err=RATE_LIMITED hold ยัง ACTIVE", async () => {
    const w = need(); const x = await newCtx(); const { p, ref } = await holdVia(w, x, { plus: [[0, 1]] });
    try {
      const code = await confirmVia(p); await go(p, `${base(w)}?lang=th`); ok((await attr(p, tid("tb-last-order"), "href")).includes(`/order/${code}`), "ลิงก์หน้ารายการงาน");
      await x.c.deleteCookie(...(await x.c.cookies()).filter((c: Any) => c.name === "tk_hold")); await go(p, `${base(w)}/checkout?lang=th`); eq(await count(p, tid("tb-expired")), 1, "กล่องหมดเวลา"); await click(p, tid("tb-last-order")); await waitUrl(p, /\/order\//, `${tid("tb-order")}[data-code="${code}"]`);
      const ss = await sessionRefs(w, x, ref); const h = await holdVia(w, x, { ref, session: ss[1], plus: [[0, 1]] }); await waitUrl(h.p, /\/checkout/, tid("tb-checkout"));
      const hold = R((await q(`SELECT id FROM "TicketHold" WHERE "unitId" = $1 AND status = 'ACTIVE' AND "orderId" IS NULL ORDER BY "createdAt" DESC LIMIT 1`, [w.uA]))[0]).id;
      await setBucket(x.ip, 1_000); await click(h.p, tid("tb-rehold")); await waitUrl(h.p, /\/checkout\?.*err=RATE_LIMITED/, `${tid("tb-error")}[data-code="RATE_LIMITED"]`); await setBucket(x.ip, null);
      eq(R((await q(`SELECT status FROM "TicketHold" WHERE id = $1`, [hold]))[0]).status, "ACTIVE", "hold"); await closeP(h.p);
    } finally { await setBucket(x.ip, null); await closeP(p); await closeC(x); }
  });

  // ── ภาพ + ข้อความทุกสถานะ ──
  type Shot = { name: string; ctx: Ctx; url: string; sel: string; pre?: () => Promise<unknown> };
  const states: Shot[] = []; const ctxs: Ctx[] = [];
  const prep = async (w: World) => {
    if (states.length) return;
    const mk = async () => { const x = await newCtx(); ctxs.push(x); return x; };
    const xs = await mk(); const p0 = await page(xs); await go(p0, `${base(w)}?lang=th`); const refs = await p0.$$eval(tid("tb-event-card"), (es: Any[]) => es.map((e) => [e.getAttribute("data-ref"), e.innerText])); await closeP(p0);
    const rMain = String(refs.find((r: string[]) => r[1].includes(w.ev.name))?.[0]), rFull = String(refs.find((r: string[]) => r[1].includes(w.evFull.name))?.[0]);
    states.push({ name: "01-shop", ctx: xs, url: `${base(w)}`, sel: tid("tb-shop") });
    states.push({ name: "02-pick", ctx: xs, url: `${base(w)}/e/${rMain}?from=${w.day}&d=${w.day}`, sel: tid("tb-pick") });
    states.push({ name: "03-pick-full", ctx: xs, url: `${base(w)}/e/${rFull}?from=${w.day}&d=${w.day}`, sel: tid("tb-all-full") });
    const xc = await mk(); const hc = await holdVia(w, xc, { ref: rMain }); await waitUrl(hc.p, /\/checkout/, tid("tb-checkout")); await closeP(hc.p);
    states.push({ name: "04-checkout", ctx: xc, url: `${base(w)}/checkout?e=${rMain}`, sel: tid("tb-checkout") });
    const xe = await mk(); const he = await holdVia(w, xe, { ref: rMain, plus: [[0, 1]] }); await waitUrl(he.p, /\/checkout/, tid("tb-checkout")); await closeP(he.p);
    states.push({ name: "05-checkout-expired", ctx: xe, url: `${base(w)}/checkout?e=${rMain}&err=HOLD_EXPIRED`, sel: tid("tb-expired") });
    const xo = await mk(); const ho = await holdVia(w, xo, { ref: rMain }); const code = await confirmVia(ho.p); await closeP(ho.p);
    states.push({ name: "06-order-pending", ctx: xo, url: `${base(w)}/order/${code}`, sel: tid("tb-pay") });
    const xp = await mk(); const hp = await holdVia(w, xp, { ref: rMain, plus: [[0, 2], [1, 1]] }); const pc = await confirmVia(hp.p); await closeP(hp.p);
    await svc("markPaid")({ tenantId: w.tA, unitId: w.uA }, String((await orderRow(pc)).id));
    states.push({ name: "07-order-paid", ctx: xp, url: `${base(w)}/order/${pc}`, sel: tid("tb-tickets") });
    const xx = await mk(); const hx = await holdVia(w, xx, { ref: rMain, plus: [[1, 1]] }); const cc = await confirmVia(hx.p); await click(hx.p, tid("tb-cancel")); await until(async () => (await hx.p.$(`${tid("tb-order")}[data-status="CANCELLED"]`)) !== null, (v) => v, "ยกเลิก"); await closeP(hx.p);
    states.push({ name: "08-order-cancelled", ctx: xx, url: `${base(w)}/order/${cc}`, sel: tid("tb-cancelled") });
    const xl = await mk(); const hl = await holdVia(w, xl, { ref: rMain, plus: [[0, 1]] }); const lc = await confirmVia(hl.p); await closeP(hl.p);
    const lHold = (await orderRow(lc)).holdId; // เลยเวลาจ่าย (expiresAt − 180 วิ < ตอนนี้) แต่ hold ยังไม่หมด ⇒ ตั้งใหม่ก่อนถ่ายทุกภาพ (ตัวกวาดไม่ยกเลิกระหว่างถ่าย)
    states.push({ name: "09-order-toolate", ctx: xl, url: `${base(w)}/order/${lc}`, sel: tid("tb-pay-expired"), pre: () => pool.query(`UPDATE "TicketHold" SET "expiresAt" = now() + interval '120 seconds' WHERE id = $1`, [lHold]) });
    states.push({ name: "10-pick-holdlimit", ctx: xo, url: `${base(w)}/e/${rMain}?from=${w.day}&d=${w.day}&err=HOLD_LIMIT`, sel: `${tid("tb-error")}[data-code="HOLD_LIMIT"]` });
  };
  const seen: Record<string, string> = {};
  await st("B-11", "ภาพทุกสถานะ (รายการงาน · หน้าเลือก · เต็มทุกรอบ · หน้ายืนยัน · หมดเวลาถือ · ออเดอร์ค้างจ่าย/จ่ายแล้ว/ยกเลิก/เลยเวลาจ่าย · มีออเดอร์ค้าง) × 390/1024/1440 × ไทย/อังกฤษ = 60 ภาพ ไม่ล้นแนวนอน", async () => {
    const w = need(); await prep(w); const bad: string[] = []; let n = 0;
    for (const s of states) for (const lang of ["th", "en"]) for (const width of [390, 1024, 1440]) {
      const p = await page(s.ctx, width);
      try {
        if (s.pre) await s.pre();
        await go(p, `${s.url}${s.url.includes("?") ? "&" : "?"}lang=${lang}`); await p.waitForSelector(s.sel, { timeout: 20_000 }); await sleep(300);
        const over = await overflowOf(p); if (over) bad.push(`${s.name}-${lang}-${width}:${over}`);
        seen[`${s.name}-${lang}-${width}`] = await txt(p);
        if (SHOTS) { mkdirSync(SHOTS, { recursive: true }); await p.screenshot({ path: join(SHOTS, `${s.name}-${lang}-${width}.png`), fullPage: true }); }
        n++;
      } catch (e) { bad.push(`${s.name}-${lang}-${width}:ERR ${errMsg(e).slice(0, 80)}`); } finally { await closeP(p); }
    }
    eq(bad, [], "ล้นแนวนอน/ถ่ายไม่ได้"); eq(n, 60, "จำนวนภาพ");
  });
  await st("B-12", "ไม่มีคีย์ข้อความดิบ / รหัสดิบ (HOLD_EXPIRED · PENDING …) / ตัวแปรค้าง / undefined บนจอทุกสถานะทั้งสองภาษา · จออังกฤษไม่มีอักษรไทย (ยกเว้นข้อมูลร้านที่มีภาษาเดียว · ชื่องาน/ประเภทบนหน้ายืนยัน+ออเดอร์ = หนี้ platform) · ไม่มีชื่อแพลตฟอร์ม", async () => {
    need(); ok(Object.keys(seen).length >= 20, `ข้อความจาก B-11 ${Object.keys(seen).length}`); const w = world();
    const leaks = Object.entries(seen).flatMap(([k, s]) => rawLeaks(s).map((x) => `${k}:${x}`)); eq([...new Set(leaks)].slice(0, 12), [], "ดิบบนจอ");
    const th = Object.entries(seen).filter(([k]) => k.includes("-en-")).flatMap(([k, s]) => thaiIn(w, s, /^0[4-9]-/.test(k) ? w.dual : []).map((x) => `${k}:${x}`)); // หนี้ MINOR 8: หน้ายืนยัน/ออเดอร์ได้ชื่องาน/ประเภทจาก platform ที่ไม่คืน nameEn ⇒ ข้ามเฉพาะชื่อเหล่านี้เฉพาะสองหน้านั้น
    eq([...new Set(th)].slice(0, 12), [], "อักษรไทยบนจออังกฤษ");
    ok(!Object.values(seen).some((s) => /\bshark\b|shark\.in\.th/i.test(s)), "ชื่อแพลตฟอร์ม");
  });

  // ═══════════════ E ปิดท้าย ═══════════════
  console.log("\n── E: ปิดท้าย ──");
  await st("E-1", "ลบร้านชั่วคราว ⇒ ไม่เหลือร้าน/ผู้ใช้/อีเวนต์/ออเดอร์/hold ของชุด", async () => {
    if (!W) throw new SkipErr("ไม่ได้สร้างฟิกซ์เจอร์"); const t = [W.tA, W.tB];
    for (const x of ctxs) await closeC(x);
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
const passed = cks.filter((c) => c.ok && !c.skip).length, failed = cks.filter((c) => !c.ok).map((c) => c.id), skipped = cks.filter((c) => c.skip).map((c) => c.id);
console.log(`\n${LABEL}: ${passed}/${cks.length} ผ่าน${skipped.length ? ` · ข้าม ${skipped.join(", ")}` : ""}${failed.length ? ` · แดง ${failed.join(", ")}` : ""}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ suite: LABEL, total: cks.length, passed, failed, skipped })}`);
process.exit(exit || (failed.length ? 1 : 0));
