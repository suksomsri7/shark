// QC — TRIPS W3.2 รอบ b · จอ "หน้าจองและช่องทาง" (ภาพ 06b · มติผู้คุม รอบ 4 D1–D5) — ชุดสั้นของผู้สร้าง (ระดับเบา · ≤ 25 ข้อ)
// กลุ่ม: P ตัวสร้างโค้ดฝัง/ฟังก์ชันบริสุทธิ์ · S VM + บริการ (ฐาน QC · ร้านชั่วคราว) · A หน้า/สิทธิ์ (ซอร์ส) · R เรนเดอร์คอมโพเนนต์ th/en · E embed.js focus trap (chromium · ไม่ยิงเครือข่าย)
// 🔴 ร้านชั่วคราว slug `trips-w32b-*` (ลบใน finally) · ไม่แตะร้าน seed · ไม่ยิงเครือข่ายออก (E ใช้ request interception ตอบทุกคำขอเอง)
// รัน: bash scripts/iso.sh bash scripts/qc-trips.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-trips-w3.2b.mts
import { readFileSync, existsSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash, randomBytes } from "node:crypto";
import { gzipSync } from "node:zlib";
import { isDeepStrictEqual } from "node:util";
import { AsyncLocalStorage } from "node:async_hooks";
import { createRequire } from "node:module";
import pg from "pg";
import { loadTripsQcEnv } from "./trips-qc-env.mjs";

const LABEL = "qc-trips-w3.2b";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
loadTripsQcEnv(LABEL);
if (process.env.APP_ENV === "production" || process.env.VERCEL_ENV === "production") { console.error(`🔴 ${LABEL}: APP_ENV=production`); process.exit(4); }
(globalThis as Record<string, unknown>).AsyncLocalStorage ??= AsyncLocalStorage;

type Rec = Record<string, unknown>;
type AnyFn = (...a: unknown[]) => unknown;
const cks: { id: string; ok: boolean; skip?: boolean }[] = [];
class AssertFail extends Error {}
class SkipErr extends Error {}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let BR: any = null;
const BR_CLOSE = async () => { if (BR) await BR.close(); BR = null; };
const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e)).replace(/\s+/g, " ").slice(0, 300);
const fmt = (v: unknown) => { try { return String(JSON.stringify(v)).slice(0, 300); } catch { return String(v); } };
const ok = (c: unknown, why: string) => { if (!c) throw new AssertFail(why); };
const eq = (a: unknown, b: unknown, what: string) => { if (!isDeepStrictEqual(a, b)) throw new AssertFail(`${what}: ได้ ${fmt(a)} ต้องเป็น ${fmt(b)}`); };
const read = (rel: string) => (existsSync(join(ROOT, rel)) ? readFileSync(join(ROOT, rel), "utf8") : "");
const R = (v: unknown): Rec => (v && typeof v === "object" && !Array.isArray(v) ? (v as Rec) : {});
const hex = (n = 4) => randomBytes(n).toString("hex");
const STAMP = `${Date.now().toString(36)}${hex(2)}`;
const rid = (p: string) => `w32bqc${p}${hex(5)}`;
const st = async (id: string, name: string, fn: () => unknown) => {
  try { await fn(); cks.push({ id, ok: true }); console.log(`  ✅ [${id}] ${name}`); }
  catch (e) {
    if (e instanceof SkipErr) { cks.push({ id, ok: true, skip: true }); console.log(`  ⏭️  [${id}] ${name} — ข้าม: ${e.message}`); return; } cks.push({ id, ok: false }); console.log(`  ❌ [${id}] ${name} — ${e instanceof AssertFail ? e.message : `throw: ${errMsg(e)} ${e instanceof Error ? String(e.stack).split("\n").slice(0, 4).join(" | ") : ""}`}`); }
};
const argOf = (k: string) => { const i = process.argv.indexOf(k); return i > 0 ? String(process.argv[i + 1] ?? "") : ""; };
const BASE = argOf("--base").replace(/\/$/, "");
if (BASE && !/^http:\/\/127\.0\.0\.1:\d+$/.test(BASE)) { console.error(`🔴 ${LABEL}: --base ต้องเป็น http://127.0.0.1:<port>`); process.exit(2); }
/** --dump <dir>: เขียน HTML ของฉาก "ไม่มีต้นทาง" (th/en) ไว้ถ่ายภาพ (ฉากนี้เปิดบนเซิร์ฟเวอร์ QC ไม่ได้เพราะ APP_URL ตั้งไว้) */
const DUMP = argOf("--dump");

const CORE = (await import("@/lib/modules/trips/channels-core")) as unknown as Rec;
const embedSnippetOf = CORE.embedSnippetOf as (i: Rec) => string | null;
const decode = (s: string) => s.replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&#39;|&#x27;/g, "'").replace(/&amp;/g, "&");
/** attribute ของแท็ก script ที่สร้าง (ตัวแยกแบบ HTML: ค่าใน "…" ไม่มี " ดิบ) */
const attrsOf = (code: string): Record<string, string> => Object.fromEntries([...code.matchAll(/\s([a-z-]+)="([^"]*)"/g)].map((m) => [m[1]!, decode(m[2]!)]));
const SCRIPT = "https://app.test/embed.js";

// ═══════════════ P ═══════════════
console.log(`\n===== ${LABEL} · ${new Date().toISOString()} =====\n── P: ตัวสร้างโค้ดฝัง + ฟังก์ชันบริสุทธิ์ ──`);
await st("P-1", "embedSnippetOf ปุ่ม: attribute จริงของ embed.js ตามลำดับ shop · mode · product · lang · label · อัตโนมัติ ⇒ ไม่มี data-lang · ป้ายว่าง ⇒ ไม่มี data-label", () => {
  const a = embedSnippetOf({ scriptUrl: SCRIPT, shop: "andaman-dive", product: "raya-daytrip", mode: "button", lang: "th", label: "จองทริปราชา" })!;
  eq(a, `<script src="${SCRIPT}"\n  data-shop="andaman-dive"\n  data-mode="button"\n  data-product="raya-daytrip"\n  data-lang="th"\n  data-label="จองทริปราชา"></script>`, "โค้ดปุ่ม th");
  const b = embedSnippetOf({ scriptUrl: SCRIPT, shop: "andaman-dive", mode: "button", lang: "auto", label: "  " })!;
  eq(attrsOf(b), { src: SCRIPT, "data-shop": "andaman-dive", "data-mode": "button" }, "อัตโนมัติ + ป้ายว่าง");
  eq(attrsOf(embedSnippetOf({ scriptUrl: SCRIPT, shop: "andaman-dive", mode: "button", lang: "en" })!)["data-lang"], "en", "en");
});
await st("P-2", "3 โหมด: page/calendar ไม่ใส่ data-label แม้ส่งมา · calendar ไม่มีทริป ⇒ null · page ทั้งร้านได้ · mode/lang ไม่รู้จัก ⇒ null", () => {
  const p = attrsOf(embedSnippetOf({ scriptUrl: SCRIPT, shop: "s1", mode: "page", lang: "auto", label: "x" })!);
  eq(p, { src: SCRIPT, "data-shop": "s1", "data-mode": "page" }, "page ทั้งร้าน");
  const c = attrsOf(embedSnippetOf({ scriptUrl: SCRIPT, shop: "s1", product: "p1", mode: "calendar", lang: "th", label: "x" })!);
  eq(c, { src: SCRIPT, "data-shop": "s1", "data-mode": "calendar", "data-product": "p1", "data-lang": "th" }, "calendar");
  eq([embedSnippetOf({ scriptUrl: SCRIPT, shop: "s1", mode: "calendar", lang: "th" }), embedSnippetOf({ scriptUrl: SCRIPT, shop: "s1", mode: "popup", lang: "th" }), embedSnippetOf({ scriptUrl: SCRIPT, shop: "s1", mode: "page", lang: "zh" })], [null, null, null], "null");
});
await st("P-3", "escape: ป้าย/slug ฉีด HTML ไม่ได้ — ป้าย `\"><script>` ⇒ อยู่ในค่า attribute เดียว (ถอดกลับ = ป้ายเดิม) · มี <script ครั้งเดียว · slug ผิดรูป ⇒ null · ป้าย > 40 ตัด · scriptUrl ว่าง/สัมพัทธ์/javascript: ⇒ null", () => {
  const evil = `"><script>alert(1)</script><img src=x onerror=alert(2)> & 'q'`;
  const code = embedSnippetOf({ scriptUrl: SCRIPT, shop: "s1", mode: "button", lang: "auto", label: evil })!;
  eq((code.match(/<script/g) ?? []).length, 1, "จำนวน <script");
  ok(!/<img|"><|onerror=alert\(2\)>/.test(code.replace(/data-label="[^"]*"/, "")), "นอก attribute มี HTML ที่ฉีด");
  eq(attrsOf(code)["data-label"], (CORE.embedLabelOf as AnyFn)(evil), "ถอดกลับ");
  eq([embedSnippetOf({ scriptUrl: SCRIPT, shop: 'a"b', mode: "page", lang: "th" }), embedSnippetOf({ scriptUrl: SCRIPT, shop: "s1", product: "<x>", mode: "page", lang: "th" }), embedSnippetOf({ scriptUrl: SCRIPT, shop: "S1", mode: "page", lang: "th" })], [null, null, null], "slug ผิดรูป");
  eq(attrsOf(embedSnippetOf({ scriptUrl: SCRIPT, shop: "s1", mode: "button", lang: "auto", label: "ก".repeat(55) })!)["data-label"], "ก".repeat(40), "ป้าย 40");
  eq([null, "", "/embed.js", "javascript:alert(1)//embed.js"].map((u) => embedSnippetOf({ scriptUrl: u, shop: "s1", mode: "page", lang: "th" })), [null, null, null, null], "scriptUrl");
});
await st("P-4", "ตรงกับ embed.js: ชื่อ data-* ที่โค้ดใช้ทุกตัวมี ds.<ชื่อ> ใน EMBED_SCRIPT · รูป slug เดียวกัน · ช่วงวัน/{wait}/เวลาร้าน", async () => {
  const ES = String(((await import("@/lib/platform/trips-embed-script")) as unknown as Rec).EMBED_SCRIPT);
  for (const k of ["shop", "mode", "product", "lang", "label"]) ok(ES.includes(`ds.${k}`), `embed.js ไม่อ่าน ds.${k}`);
  ok(ES.includes(`SL=${String(CORE.EMBED_SLUG_RE)}`), "รูป slug ไม่ตรง embed.js");
  eq((CORE.fromOfDays as AnyFn)("2026-12-09", 7), "2026-12-03", "7 วัน");
  eq([30, 125, 7260].map((s) => (CORE.waitPartsOf as AnyFn)(s)), [{ unit: "s", s: 30, m: 0, h: 0 }, { unit: "m", s: 0, m: 3, h: 0 }, { unit: "hm", s: 0, h: 2, m: 1 }], "{wait}");
  eq((CORE.localPartsOf as AnyFn)("2026-12-09T01:40:00.000Z", "Asia/Bangkok"), { ymd: "2026-12-09", hm: "08:40" }, "เวลาร้าน");
});

await st("P-5", "ข้อ 7 · {wait} ปัดถูก (78,000 วิ ⇒ 21 ชม. 40 นาที · 79,170 ⇒ 22 ชม. ไม่มี \"60 นาที\") · ข้อความตามรหัส: ขอตรวจ ≤ 60 วิ = เพิ่งตรวจ · > 60 วิ = เพดานรายชั่วโมง · เพิ่ม = รายวัน · INVALID_HOST ที่พิมพ์ TLD ภายใน = INTERNAL_TLD · รายการ TLD ภายในของจอ = ที่บริการปฏิเสธจริง", async () => {
  const W = CORE.waitPartsOf as AnyFn, K = CORE.domainErrKeyOf as AnyFn;
  eq([W(78_000), W(79_170), W(3_599), W(3_600)], [{ unit: "hm", s: 0, h: 21, m: 40 }, { unit: "h", s: 0, h: 22, m: 0 }, { unit: "h", s: 0, h: 1, m: 0 }, { unit: "h", s: 0, h: 1, m: 0 }], "{wait}");
  eq([K("TOO_SOON", "check", 45), K("TOO_SOON", "check", 1800), K("TOO_SOON", "add", 45)].map((x: unknown) => R(x).key), ["TOO_SOON_CHECK", "TOO_SOON_CHECK_HOURLY", "TOO_SOON_ADD"], "TOO_SOON");
  eq([K("INVALID_HOST", "add", undefined, "myshop.local"), K("INVALID_HOST", "add", undefined, "https://api.internal/"), K("INVALID_HOST", "add", undefined, "shop.com/x"), K("PENDING_CAP", "check", undefined), K("BUSY", "add", undefined)].map((x: unknown) => R(x).key), ["INTERNAL_TLD", "INTERNAL_TLD", "INVALID_HOST", "PENDING_CAP", ""], "รหัส ⇒ คีย์");
  const norm = ((await import("@/lib/modules/trips/embed-domains-core")) as unknown as Rec).normalizeEmbedHost as AnyFn;
  eq((CORE.SCREEN_INTERNAL_TLDS as string[]).filter((t) => R(norm(`shop.${t}`)).code !== "INVALID_HOST"), [], "TLD ที่บริการไม่ได้ปฏิเสธ");
});
await st("P-6", "ข้อ 8 · IDN: ถอด punycode กลับเป็นยูนิโค้ดตรงกับ node:url (ไทย · อีโมจิ · เยอรมัน · ญี่ปุ่นหลายป้าย) · hostTextOf = \"ยูนิโค้ด (punycode)\" · ชื่อ ASCII คงเดิม · ป้าย xn-- เพี้ยน ⇒ ไม่ถอด · ข้อ 9 www/apex: subdomain อื่นไม่ใช้", async () => {
  const { domainToASCII, domainToUnicode } = await import("node:url");
  const D = CORE.hostDisplayOf as (h: string) => Rec;
  const bad: string[] = [];
  for (const u of ["ร้านดำน้ำ-ae0c33.com", "🐠3d4cb7.com", "bücher.de", "例え.テスト.com"]) { const a = domainToASCII(u); if (D(a).unicode !== domainToUnicode(a)) bad.push(`${u}→${String(D(a).unicode)}`); }
  eq(bad, [], "ถอดไม่ตรง");
  eq([(CORE.hostTextOf as AnyFn)("xn--bcher-kva.de"), D("shop.com").unicode, D("xn--zz.com").unicode], ["bücher.de (xn--bcher-kva.de)", null, null], "แสดงผล");
  const P = CORE.wwwPairOf as AnyFn;
  eq([P(["book.x.com", "x.com"], "e.com"), P(["book.x.com"], "e.com"), P(["www.y.com"], "e.com")], [{ www: "www.x.com", apex: "x.com" }, { www: "www.e.com", apex: "e.com" }, { www: "www.y.com", apex: "y.com" }], "www/apex");
});
await st("P-7", "ข้อ 11 · normalizeEmbedHost: ป้ายขึ้นต้น/ลงท้ายด้วยขีด ⇒ INVALID_HOST · ตัวควบคุม a-b.com และ xn-- ผ่าน", async () => {
  const norm = ((await import("@/lib/modules/trips/embed-domains-core")) as unknown as Rec).normalizeEmbedHost as AnyFn;
  eq(["-bad-.com", "bad-.com", "x.-bad.com", "a-b.com", "xn--bcher-kva.de"].map((h) => R(norm(h)).ok === true ? "ok" : R(norm(h)).code), ["INVALID_HOST", "INVALID_HOST", "INVALID_HOST", "ok", "ok"], "ผล");
});

// ═══════════════ S (ฐาน QC) ═══════════════
console.log("\n── S: VM + บริการ (ร้านชั่วคราว) ──");
pg.defaults.parseInputDatesAsUTC = true;
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 4 });
pool.on("error", () => undefined);
const q = async <T extends pg.QueryResultRow = Rec>(sql: string, p: unknown[] = []) => (await pool.query<T>(sql, p)).rows;
const SLUG = "trips-w32b-";
const tenantIds: string[] = [];
async function cleanup() {
  const stale = (await q<{ id: string }>(`SELECT id FROM "Tenant" WHERE slug LIKE $1`, [`${SLUG}%`])).map((r) => r.id);
  const tids = [...new Set([...tenantIds, ...stale])];
  if (tids.length) {
    const tables = (await q<{ t: string }>(`SELECT c.table_name AS t FROM information_schema.columns c JOIN information_schema.tables t ON t.table_name = c.table_name AND t.table_schema = c.table_schema WHERE c.table_schema = current_schema() AND c.column_name = 'tenantId' AND t.table_type = 'BASE TABLE'`)).map((r) => r.t).filter((t) => t !== "Tenant");
    let pending = tables;
    for (let i = 0; i < 8 && pending.length; i++) { const next: string[] = []; for (const t of pending) { try { await pool.query(`DELETE FROM "${t}" WHERE "tenantId" = ANY($1::text[])`, [tids]); } catch { next.push(t); } } pending = next; }
    await pool.query(`DELETE FROM "Tenant" WHERE id = ANY($1::text[])`, [tids]);
  }
  // S-7: แถวชั่วคราวบนร้าน seed (id ขึ้นต้น w32bqc เท่านั้น)
  await pool.query(`DELETE FROM "TripEmbedDomain" WHERE "tenantId" = 'tripsqc-tenant-dive' AND id LIKE 'w32bqc%'`);
  await pool.query(`DELETE FROM "BusinessUnit" WHERE "tenantId" = 'tripsqc-tenant-dive' AND id LIKE 'w32bqc%'`).catch((e: unknown) => console.log(`  ⚠️ ลบหน่วยชั่วคราวของร้าน seed: ${errMsg(e)}`));
  const us = (await q<{ id: string }>(`SELECT id FROM "User" WHERE email LIKE 'trips-w32b-%'`)).map((r) => r.id);
  if (us.length) { for (const t of ["Membership", "Session"]) await pool.query(`DELETE FROM "${t}" WHERE "userId" = ANY($1::text[])`, [us]).catch(() => undefined); await pool.query(`DELETE FROM "User" WHERE id = ANY($1::text[])`, [us]); }
}
let exit = 1;
try {
  await cleanup();
  const T = rid("t"), U1 = rid("u1"), U2 = rid("u2");
  const USR: Record<string, string> = {};
  await q(`INSERT INTO "Tenant" (id, name, slug, status, "updatedAt") VALUES ($1, $2, $3, 'ACTIVE', now())`, [T, "ทดสอบ W3.2b", `${SLUG}${STAMP}`]); tenantIds.push(T);
  for (const [u, s] of [[U1, "a"], [U2, "b"]]) await q(`INSERT INTO "BusinessUnit" (id, "tenantId", type, status, name, slug, settings, "updatedAt") VALUES ($1, $2, 'TRIPS', 'ACTIVE', $3, $4, $5, now())`, [u, T, `หน่วย ${s}`, `${SLUG}${s}-${STAMP}`, JSON.stringify({ timezone: "Asia/Bangkok" })]);
  for (const [k, role, perms] of [["own", "OWNER", {}], ["vw", "STAFF", { "trips.booking.view": true }]] as const) {
    const id = rid(`us${k}`); USR[k] = id;
    await q(`INSERT INTO "User" (id, email, name, "updatedAt") VALUES ($1, $2, $3, now())`, [id, `trips-w32b-${k}-${STAMP}@qc.invalid`, `ผู้ทดสอบ ${k}`]);
    await q(`INSERT INTO "Membership" (id, "userId", "tenantId", role, "unitAccess", permissions, "acceptedAt", "updatedAt") VALUES ($1, $2, $3, $4, '["*"]', $5, now(), now())`, [rid("mb"), id, T, role, JSON.stringify(perms)]);
  }
  const ctx = (k: string) => ({ tenantId: T, actorUserId: USR[k]! });
  const TRI = (await import("@/lib/modules/trips")) as unknown as Rec;
  const SVC = (await import("@/lib/modules/trips/embed-domains")) as unknown as Rec;
  const loadVM = TRI.loadTripsChannelsVM as AnyFn;
  const tokOf = () => randomBytes(16).toString("base64url");
  const insertDomain = async (unit: string, host: string, status: string, o: Rec = {}) => {
    const v: Rec = { id: rid("d"), tenantId: T, unitId: unit, host, token: tokOf(), status, method: status === "VERIFIED" || status === "EXPIRED" ? "TXT" : null, verifiedAt: status === "VERIFIED" || status === "EXPIRED" ? new Date(Date.now() - 86_400_000) : null, failStreak: 0, softFails: 0, lastError: null, nextCheckAt: status === "PENDING" || status === "VERIFIED" ? new Date(Date.now() + 3_600_000) : null, pendingSince: status === "PENDING" ? new Date(Date.now() - 3_600_000) : null, createdById: USR.own, createdAt: new Date(), updatedAt: new Date(), ...o };
    const k = Object.keys(v);
    await q(`INSERT INTO "TripEmbedDomain" (${k.map((x) => `"${x}"`).join(",")}) VALUES (${k.map((_, i) => `$${i + 1}`).join(",")})`, k.map((x) => v[x]));
    return v;
  };
  const d0 = await insertDomain(U1, `p-${STAMP}.com`, "PENDING");
  await insertDomain(U1, `v-${STAMP}.com`, "VERIFIED", { failStreak: 1, lastError: "TIMEOUT" });
  await insertDomain(U2, `p2-${STAMP}.com`, "PENDING");

  await st("S-1", "VM ผู้แก้: shopSlug · timezone · nextCheckAt · pendingUntil = pendingSince + 48 ชม. · pendingShop นับ PENDING ทุกหน่วย (2) /20 · days 7 ⇒ ช่วง 7 วัน · scriptUrl เต็มหรือ null ตาม appOrigin", async () => {
    const r = R(await loadVM(ctx("own"), { unitId: U1, days: 7 })); ok(r.ok === true, fmt(r));
    const vm = R(r.vm), emb = R(vm.embed), v = R(vm.views);
    eq([vm.shopSlug, vm.timezone, emb.pendingShop, emb.pendingShopCap, v.days], [`${SLUG}${STAMP}`, "Asia/Bangkok", 2, 20, 7], "ช่องใหม่");
    eq((Date.parse(String(v.to)) - Date.parse(String(v.from))) / 86_400_000, 6, "ช่วง 7 วัน");
    const p = (emb.domains as Rec[]).find((d) => d.host === d0.host)!;
    eq([p.nextCheckAt, p.pendingUntil], [(d0.nextCheckAt as Date).toISOString(), new Date((d0.pendingSince as Date).getTime() + 48 * 3_600_000).toISOString()], "เวลา PENDING");
    ok(emb.scriptUrl === null || /^https?:\/\/[^/]+\/embed\.js$/.test(String(emb.scriptUrl)), `scriptUrl ${fmt(emb.scriptUrl)}`);
  });
  await st("S-2", "VM ผู้ดูอย่างเดียว (trips.booking.view): canEdit false · ไม่มี proof · ไม่มี token ใด ๆ ใน JSON ทั้งก้อน (= RSC payload ของหน้า)", async () => {
    const r = R(await loadVM(ctx("vw"), { unitId: U1 })); ok(r.ok === true, fmt(r));
    const toks = (await q<{ token: string }>(`SELECT token FROM "TripEmbedDomain" WHERE "tenantId" = $1`, [T])).map((x) => x.token);
    const js = JSON.stringify(r);
    eq([R(r.vm).canEdit, (R(R(r.vm).embed).domains as Rec[]).some((d) => "proof" in d), toks.filter((t) => js.includes(t)).length], [false, false, 0], "ผู้ดู");
    const ro = R(await loadVM(ctx("own"), { unitId: U1 })); ok(toks.some((t) => JSON.stringify(ro).includes(t)), "ตัวควบคุม: ผู้แก้ต้องเห็น token");
  });
  await st("S-3", "D1: PENDING ทั้งร้านครบ 20 ⇒ เพิ่ม = PENDING_CAP (ข้อความทั้งร้าน) · หน่วยครบ 20 ⇒ CAP_REACHED (ข้อความต่อหน่วย)", async () => {
    for (let i = 0; i < 18; i++) await insertDomain(U2, `q${i}-${STAMP}.com`, "PENDING");
    const a = R(await (SVC.addEmbedDomain as AnyFn)(ctx("own"), { unitId: U1, host: `new-${STAMP}.com` }));
    eq([a.ok, a.code], [false, "PENDING_CAP"], "เพดานทั้งร้าน");
    ok(/ทั้งร้าน/.test(String(a.message)), `ข้อความ ${fmt(a.message)}`);
    await q(`UPDATE "TripEmbedDomain" SET status = 'VERIFIED', method = 'TXT', "verifiedAt" = now(), "pendingSince" = NULL WHERE "unitId" = $1`, [U2]);
    await insertDomain(U2, `v20-${STAMP}.com`, "VERIFIED");
    const c = R(await (SVC.addEmbedDomain as AnyFn)(ctx("own"), { unitId: U2, host: `new2-${STAMP}.com` }));
    eq([c.ok, c.code], [false, "CAP_REACHED"], "เพดานหน่วย (U2 = 20 แถว)");
    ok(/ต่อหน่วย/.test(String(c.message)), `ข้อความ ${fmt(c.message)}`);
  });
  await st("S-4", "appOrigin ว่าง ⇒ shopUrl/products.url/scriptUrl = null (ไม่มีพาธสัมพัทธ์) · shopSlug ยังมี", async () => {
    const keep = [process.env.APP_URL, process.env.NEXT_PUBLIC_APP_URL];
    delete process.env.APP_URL; delete process.env.NEXT_PUBLIC_APP_URL;
    try {
      const r = R(await loadVM(ctx("own"), { unitId: U1 })); ok(r.ok === true, fmt(r));
      const vm = R(r.vm);
      eq([vm.shopUrl, R(vm.embed).scriptUrl, vm.shopSlug], [null, null, `${SLUG}${STAMP}`], "ไม่มีต้นทาง");
      ok(!JSON.stringify(vm).includes('"/embed.js"') && !JSON.stringify(vm).includes('"/book/'), "มีพาธสัมพัทธ์");
    } finally { if (keep[0] !== undefined) process.env.APP_URL = keep[0]; if (keep[1] !== undefined) process.env.NEXT_PUBLIC_APP_URL = keep[1]; }
  });
  // ═══ รอบ 5 (มติผู้คุม W3.2 รอบ 5) ═══
  const U3 = rid("u3");
  await q(`INSERT INTO "BusinessUnit" (id, "tenantId", type, status, name, slug, settings, "updatedAt") VALUES ($1, $2, 'TRIPS', 'ACTIVE', 'หน่วย c', $3, $4, now())`, [U3, T, `${SLUG}c-${STAMP}`, JSON.stringify({ timezone: "Asia/Bangkok" })]);
  await st("S-5", "ผู้ตรวจ 1 · PENDING_CAP ทางขอตรวจ: ร้านมี PENDING ครบ 20 ⇒ \"ตรวจอีกครั้ง\" ของแถว FAILED และ \"ยืนยันใหม่\" ของแถว EXPIRED ได้ code === \"PENDING_CAP\" ตรงตัว · แถวคงสถานะเดิม", async () => {
    const pend = Number((await q<{ n: string }>(`SELECT count(*)::text AS n FROM "TripEmbedDomain" WHERE "tenantId" = $1 AND status = 'PENDING'`, [T]))[0]!.n);
    for (let i = pend; i < 20; i++) await insertDomain(U3, `cap${i}-${STAMP}.com`, "PENDING");
    const old = new Date(Date.now() - 5 * 60_000);
    const f = await insertDomain(U1, `f-${STAMP}.com`, "FAILED", { lastCheckedAt: old }), x = await insertDomain(U1, `x-${STAMP}.com`, "EXPIRED", { lastCheckedAt: old, failStreak: 3 });
    const rf = R(await (SVC.requestEmbedDomainCheck as AnyFn)(ctx("own"), { unitId: U1, host: f.host })), rx = R(await (SVC.requestEmbedDomainCheck as AnyFn)(ctx("own"), { unitId: U1, host: x.host }));
    eq([rf.code, rx.code], ["PENDING_CAP", "PENDING_CAP"], "รหัส");
    eq((await q<{ status: string }>(`SELECT status FROM "TripEmbedDomain" WHERE id = ANY($1::text[]) ORDER BY host`, [[f.id, x.id]])).map((r) => r.status), ["FAILED", "EXPIRED"], "สถานะคงเดิม");
    await q(`DELETE FROM "TripEmbedDomain" WHERE "unitId" = $1`, [U3]);
  });
  await st("S-6", "ผู้ตรวจ 2 (ชั้นบริการที่ action เรียก) · ผู้อ่านอย่างเดียว: เพิ่ม/ลบ/ขอตรวจ ⇒ FORBIDDEN ไม่มี row/proof · หน่วยของร้านอื่น ⇒ FORBIDDEN/NOT_FOUND · action ทั้ง 3 ผ่าน guard (assertCan trips.settings.edit) — ยิง action จริงทาง HTTP อยู่ข้อ B-2", async () => {
    const outs = [await (SVC.addEmbedDomain as AnyFn)(ctx("vw"), { unitId: U1, host: `vw-${STAMP}.com` }), await (SVC.removeEmbedDomain as AnyFn)(ctx("vw"), { unitId: U1, host: d0.host }), await (SVC.requestEmbedDomainCheck as AnyFn)(ctx("vw"), { unitId: U1, host: d0.host })].map(R);
    eq(outs.map((o) => [o.ok, o.code, "row" in o || JSON.stringify(o).includes("shark-embed-verification")]), [[false, "FORBIDDEN", false], [false, "FORBIDDEN", false], [false, "FORBIDDEN", false]], "ผู้อ่านอย่างเดียว");
    const seedUnit = (await q<{ id: string }>(`SELECT id FROM "BusinessUnit" WHERE "tenantId" = 'tripsqc-tenant-dive' AND type = 'TRIPS' ORDER BY "createdAt" LIMIT 1`))[0]?.id;
    ok(seedUnit, "ไม่มีหน่วย seed");
    const cross = R(await (SVC.addEmbedDomain as AnyFn)(ctx("own"), { unitId: seedUnit, host: `cross-${STAMP}.com` }));
    ok(cross.ok === false && ["FORBIDDEN", "NOT_FOUND"].includes(String(cross.code)), `ร้านอื่น ${fmt(cross)}`);
    const src = read("src/lib/modules/trips/channel-actions.ts");
    eq((src.match(/const g = await guard\(unitSlug\);/g) ?? []).length, 3, "action ผ่าน guard");
  });
  await st("S-7", "ข้อ 10 · ตรรกะจริงของ openBookEmbed (trips-public.ts): เว็บ VERIFIED ในหน่วย B ⇒ หน้ารวมร้านฝังได้ · ทริปของหน่วย A ฝังไม่ได้ · เว็บ VERIFIED ในหน่วย A ⇒ ทริปของหน่วย A ฝังได้ (ร้าน seed + หน่วยทัวร์ชั่วคราว)", async () => {
    const PUB = (await import("@/lib/platform/trips-public")) as unknown as Rec;
    const seedT = "tripsqc-tenant-dive";
    const uA = (await q<{ id: string }>(`SELECT p."unitId" AS id FROM "TripProduct" p WHERE p."tenantId" = $1 AND p.slug = 'racha-yai-day-trip'`, [seedT]))[0]?.id;
    ok(uA, "ไม่มีทริป seed racha-yai-day-trip");
    const uB = rid("seedub");
    await q(`INSERT INTO "BusinessUnit" (id, "tenantId", type, status, name, slug, settings, "updatedAt") VALUES ($1, $2, 'TRIPS', 'ACTIVE', 'W3.2b qc B', $3, $4, now())`, [uB, seedT, `w32bqc-b-${STAMP}`, JSON.stringify({ timezone: "Asia/Bangkok" })]);
    const hA = `a-${STAMP}.com`, hB = `b-${STAMP}.com`;
    const ownerSeed = "tripsqc-user-dive-owner";
    await insertDomain(uA!, hA, "VERIFIED", { tenantId: seedT, createdById: ownerSeed });
    await insertDomain(uB, hB, "VERIFIED", { tenantId: seedT, createdById: ownerSeed });
    const ck = () => `pc_${randomBytes(20).toString("hex")}`;
    const emb = async (product: string | null, host: string) => R(await (PUB.openBookEmbed as AnyFn)({ shop: "andaman-dive", product, origin: `https://${host}`, clientKey: ck() })).ok;
    eq({ shopOnB: await emb(null, hB), tripAOnB: await emb("racha-yai-day-trip", hB), tripAOnA: await emb("racha-yai-day-trip", hA), shopOnA: await emb(null, hA) }, { shopOnB: true, tripAOnB: false, tripAOnA: true, shopOnA: true }, "ผลฝัง");
  });

  // ═══ B: เซิร์ฟเวอร์จริง (--base) ═══
  const sess = async (k: string) => {
    const token = `w32bqc${randomBytes(24).toString("base64url")}`;
    await q(`INSERT INTO "Session" (id, "userId", "tokenHash", "userAgent", "idleExpiresAt", "expiresAt") VALUES ($1, $2, $3, 'w32bqc', now() + interval '2 hours', now() + interval '2 hours')`, [rid("se"), USR[k], createHash("sha256").update(token).digest("hex")]);
    return `shark_session=${token}; shark_tenant=${T}; LOCALE=th`;
  };
  const PAGE_PATH = `/app/u/${SLUG}a-${STAMP}/trips/channels`;
  const skipNoBase = () => { if (!BASE) throw new SkipErr("ไม่มี --base"); };
  const tokensOfUnit = async () => (await q<{ token: string }>(`SELECT token FROM "TripEmbedDomain" WHERE "unitId" = $1`, [U1])).map((r) => r.token);
  await st("B-1", "ผู้ตรวจ 3 · HTML และ RSC payload (หัว RSC: 1) ของหน้าจริงสำหรับผู้อ่านอย่างเดียว ⇒ ไม่มี token ใดของหน่วย · ตัวควบคุม: ผู้แก้เห็น token", async () => {
    skipNoBase();
    const cv = await sess("vw"), co = await sess("own"), toks = await tokensOfUnit();
    ok(toks.length >= 3, "ฟิกซ์เจอร์ token");
    const get = async (cookie: string, rsc: boolean) => { const r = await fetch(`${BASE}${PAGE_PATH}`, { headers: { cookie, ...(rsc ? { RSC: "1" } : {}) }, redirect: "manual" }); return { s: r.status, b: await r.text() }; };
    const [vh, vr, oh] = [await get(cv, false), await get(cv, true), await get(co, false)];
    eq([vh.s, vr.s, oh.s], [200, 200, 200], "สถานะ");
    ok(vh.b.includes("trips-channels-readonly"), "หน้าผู้อ่านไม่ใช่จอช่องทาง");
    eq([toks.filter((x) => vh.b.includes(x)).length, toks.filter((x) => vr.b.includes(x)).length, /shark-embed-verification=/.test(vh.b + vr.b)], [0, 0, false], "ผู้อ่านอย่างเดียว");
    ok(toks.some((x) => oh.b.includes(x)), "ตัวควบคุม: ผู้แก้ต้องเห็น token");
  });
  const browser = async () => (BR ??= await ((await import("/root/dive3d/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js" as string)) as { default: { launch(o: object): Promise<unknown> } }).default.launch({ executablePath: "/usr/bin/chromium-browser", headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu", `--user-data-dir=/tmp/chr-w32b-qcb-${process.pid}`] }));
  const ownerPage = async () => {
    const b = await browser(); const ctxB = await b.createBrowserContext(); const p = await ctxB.newPage();
    await p.setViewport({ width: 1440, height: 1000 });
    const c = (await sess("own")).split("; ").map((kv: string) => { const [name, ...v] = kv.split("="); return { name, value: v.join("="), domain: new URL(BASE).hostname, path: "/" }; });
    await p.setCookie(...c);
    await p.goto(`${BASE}${PAGE_PATH}`, { waitUntil: "networkidle2", timeout: 120_000 });
    return { p, close: () => ctxB.close() };
  };
  const tid = (k: string) => `[data-testid="${k}"]`;
  const rowSel = (h: string) => `${tid("trips-channels-domain-row")}[data-host="${h}"]`;
  const waitText = async (p: any, sel: string, re: RegExp, ms = 20_000) => { // eslint-disable-line @typescript-eslint/no-explicit-any
    const t0 = Date.now(); let last = "";
    while (Date.now() - t0 < ms) { last = await p.evaluate((s: string) => document.querySelector(s)?.textContent ?? "", sel); if (re.test(last)) return last; await sleep(250); }
    throw new AssertFail(`รอ ${sel} ${re} ได้ "${last.slice(0, 120)}"`);
  };
  await st("B-2", "ผู้ตรวจ 2 · ยิง server action จริงทาง HTTP: จับ action ID ของ \"เพิ่มเว็บ\" จากหน้าผู้แก้ แล้วยิงซ้ำด้วยคุกกี้ผู้อ่านอย่างเดียว ⇒ FORBIDDEN · ไม่มีแถวใหม่ · ผลไม่มี proof", async () => {
    skipNoBase();
    const { p, close } = await ownerPage();
    try {
      let cap: { id: string; body: string; headers: Record<string, string> } | null = null;
      p.on("request", (r: any) => { const h = r.headers(); if (r.method() === "POST" && h["next-action"] && !cap) cap = { id: h["next-action"], body: r.postData() ?? "", headers: h }; }); // eslint-disable-line @typescript-eslint/no-explicit-any
      const host = `act-${STAMP}.com`;
      await p.type(tid("trips-channels-domain-input"), host); await p.click(tid("trips-channels-domain-add-btn"));
      await waitText(p, tid("trips-channels-domain-note"), new RegExp(host.replace(/\./g, "\\.")));
      ok(cap, "ไม่ได้ action ID");
      const c = cap as unknown as { id: string; body: string; headers: Record<string, string> };
      const evil = c.body.replace(host, `act2-${STAMP}.com`);
      const res = await fetch(`${BASE}${PAGE_PATH}`, { method: "POST", headers: { origin: BASE, "next-action": c.id, "content-type": c.headers["content-type"] ?? "text/plain;charset=UTF-8", accept: "text/x-component", cookie: await sess("vw") }, body: evil });
      const txt = await res.text();
      ok(/FORBIDDEN/.test(txt) && !/shark-embed-verification|proof/.test(txt), `ผล ${res.status} ${txt.slice(0, 200)}`);
      eq((await q(`SELECT 1 FROM "TripEmbedDomain" WHERE host = $1`, [`act2-${STAMP}.com`])).length, 0, "ไม่มีแถวใหม่");
    } finally { await close(); }
  });
  await st("B-3", "ข้อ 1 2 3 4 · กดเพิ่มสองครั้งเร็ว ๆ ⇒ แถวเดียว + ข้อความ \"เพิ่ม … แล้ว\" · ตรวจอีกครั้ง ⇒ \"กำลังรอตรวจ\" แล้วงานตรวจเขียนผล + เปลี่ยนช่วงวัน (router) ⇒ ปุ่มกดได้ · ลบ ⇒ โฟกัสช่องเพิ่ม + ประกาศ \"ลบ … แล้ว\" · เพิ่ม host เดิมกลับ ⇒ ปุ่มปกติ · เพิ่ม host ที่เป็น EXPIRED ⇒ บอกให้กด \"ยืนยันใหม่\"", async () => {
    skipNoBase();
    const fx = await insertDomain(U1, `fx-${STAMP}.com`, "FAILED", { lastCheckedAt: new Date(Date.now() - 5 * 60_000), lastError: "META_MISSING" });
    const ex = await insertDomain(U1, `ex-${STAMP}.com`, "EXPIRED", { lastCheckedAt: new Date(Date.now() - 5 * 60_000), failStreak: 3 });
    const { p, close } = await ownerPage();
    try {
      const host = `dbl-${STAMP}.com`;
      await p.type(tid("trips-channels-domain-input"), host);
      await p.evaluate((s: string) => { const b = document.querySelector(s) as HTMLButtonElement; b.click(); b.click(); }, tid("trips-channels-domain-add-btn"));
      await waitText(p, tid("trips-channels-domain-note"), /dbl-/);
      await waitText(p, rowSel(host), /dbl-/);
      eq((await q(`SELECT 1 FROM "TripEmbedDomain" WHERE host = $1`, [host])).length, 1, "แถวเดียว");
      const note = await p.$eval(tid("trips-channels-domain-note"), (e: Element) => e.textContent);
      ok(!/มีเว็บนี้อยู่แล้ว/.test(String(note)), `ข้อความสุดท้าย ${note}`);
      // MINOR-1: ตรวจอีกครั้ง ⇒ รอตรวจ ⇒ งานเขียนผล ⇒ เปลี่ยนช่วงวัน (router) ⇒ ปุ่มกลับมา
      const chk = `${rowSel(fx.host as string)} ${tid("trips-channels-domain-check")}`;
      await p.click(chk);
      await waitText(p, chk, /กำลังรอตรวจ/);
      await q(`UPDATE "TripEmbedDomain" SET "lastCheckedAt" = now(), "nextCheckAt" = now() + interval '1 hour', "lastError" = 'META_MISSING' WHERE id = $1`, [fx.id]);
      await p.click(`${tid("trips-channels-views-range")} a[href$="days=7"]`);
      await waitText(p, tid("trips-channels-views-range"), /./);
      await waitText(p, chk, /^ตรวจอีกครั้ง$/);
      ok(await p.$eval(chk, (e: Element) => !(e as HTMLButtonElement).disabled), "ปุ่มยัง disable");
      // MINOR-5: ลบ ⇒ โฟกัส + ประกาศ · เพิ่มกลับ ⇒ ปุ่มปกติ
      await p.click(`${rowSel(fx.host as string)} ${tid("trips-channels-domain-remove")}`);
      await p.waitForSelector(tid("trips-channels-dialog-ok"));
      await p.click(tid("trips-channels-dialog-ok"));
      await waitText(p, tid("trips-channels-domain-note"), /ลบ fx-/);
      await sleep(600);
      eq(await p.evaluate(() => (document.activeElement as HTMLElement | null)?.dataset?.testid ?? ""), "trips-channels-domain-input", "โฟกัสหลังลบ");
      eq(await p.evaluate((s: string) => document.querySelector(s)?.getAttribute("aria-live"), tid("trips-channels-domain-note")), "polite", "aria-live");
      await p.type(tid("trips-channels-domain-input"), fx.host as string); await p.click(tid("trips-channels-domain-add-btn"));
      await waitText(p, rowSel(fx.host as string), /fx-/);
      await waitText(p, chk, /^ตรวจอีกครั้ง$/);
      // m10
      await p.type(tid("trips-channels-domain-input"), ex.host as string); await p.click(tid("trips-channels-domain-add-btn"));
      await waitText(p, tid("trips-channels-domain-note"), /ยืนยันใหม่/);
    } finally { await close(); }
  });
  exit = 0;
} catch (e) { console.log(`  ⚠️ ฟิกซ์เจอร์: ${errMsg(e)}`); cks.push({ id: "S-setup", ok: false }); }
finally { try { await BR_CLOSE(); } catch { /* */ } try { await cleanup(); console.log("  🧹 ลบร้านชั่วคราวแล้ว"); } catch (e) { console.log(`  ⚠️ cleanup: ${errMsg(e)}`); } await pool.end().catch(() => undefined); }
void exit;

// ═══════════════ A (หน้า/สิทธิ์/ซอร์ส) ═══════════════
console.log("\n── A: หน้า · สิทธิ์ · ซอร์ส ──");
const PAGE = "src/app/app/u/[unitSlug]/trips/channels/page.tsx";
const NEW = [PAGE, "src/components/trips/TripsChannels.tsx", "src/components/trips/TripsChannelsLink.tsx", "src/components/trips/TripsChannelsEmbed.tsx", "src/components/trips/TripsChannelsDomains.tsx", "src/components/trips/TripsChannelsParts.tsx", "src/lib/modules/trips/channels-core.ts"];
await st("A-1", "หน้า channels ไม่ใช่ TripsNotYet · ผ่าน tripsPageGate(channels) · action ส่งเฉพาะ canEdit · action ตรวจ trips.settings.edit · แท็บเปิด (available) ไม่มีป้ายเร็ว ๆ นี้", () => {
  const p = read(PAGE);
  ok(!/TripsNotYet/.test(p) && /tripsPageGate\(ctx, \{ unitId: unit\.id, page: "channels" \}\)/.test(p) && /loadTripsChannelsVM/.test(p), "หน้า");
  ok(/r\.vm\.canEdit\s*\?/.test(p) && /:\s*null/.test(p), "action ไม่ผูก canEdit");
  ok(/action: "trips\.settings\.edit"/.test(read("src/lib/modules/trips/channel-actions.ts")), "channel-actions");
  ok(/key: "channels", path: "\/trips\/channels", available: true/.test(read("src/components/trips/trips-shared.ts")), "แท็บ");
});
await st("A-2", "D4: ลิงก์ต่อทริป = ชนิดที่มีหน้าจองสาธารณะจริง — findPublicProduct (/book/<ร้าน>/t/<สินค้า>) เปิดเฉพาะ TOUR และ VM กรองชนิดเดียวกัน", () => {
  ok(/export async function findPublicProduct[\s\S]{0,700}"productType" = 'TOUR'/.test(read("src/lib/modules/trips/public-catalog.ts")), "หน้าสาธารณะไม่ใช่ TOUR อย่างเดียวแล้ว — ปรับ VM ตาม");
  ok(/productType: "TOUR"/.test(read("src/lib/modules/trips/channels.ts")), "VM ไม่กรองชนิดเดียวกับหน้าสาธารณะ");
});
await st("A-3", "ไฟล์ใหม่ไม่มีชื่อโดเมนแพลตฟอร์มตายตัว (shark.in.th · vercel.app · app.example) · ไม่มี innerHTML/dangerouslySetInnerHTML · ไม่เรียกบริการ QR ภายนอก · ไม่มี fetch(", () => {
  const bad: string[] = [];
  const strip = (x: string) => x.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`\\])\/\/[^\n]*/g, "$1");
  for (const f of NEW) { const s = strip(read(f)); ok(s, `ไม่มีไฟล์ ${f}`); for (const re of [/shark\.in\.th/, /vercel\.app/, /app\.example/, /innerHTML/, /dangerouslySetInnerHTML/, /api\.qrserver|chart\.googleapis|quickchart/, /\bfetch\(/]) if (re.test(s)) bad.push(`${f}: ${re}`); }
  eq(bad, [], "พบ");
});

// ═══════════════ R (เรนเดอร์คอมโพเนนต์) ═══════════════
console.log("\n── R: เรนเดอร์คอมโพเนนต์ th/en ──");
// คอมโพเนนต์ .tsx ถูก tsx โหลดแบบ CJS ⇒ provider/react ต้องมาจากทาง require เดียวกัน (ไม่งั้น context ของ next-intl คนละสำเนา)
const REQ = createRequire(import.meta.url);
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const h0 = REQ("react").createElement as (...a: any[]) => unknown;
const { renderToString } = REQ("react-dom/server") as { renderToString: (el: unknown) => string };
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { NextIntlClientProvider } = REQ("next-intl") as { NextIntlClientProvider: any };
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { AppRouterContext } = REQ("next/dist/shared/lib/app-router-context.shared-runtime.js") as { AppRouterContext: any };
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const Screen = ((await import("@/components/trips/TripsChannels")) as unknown as { default: any }).default;
const MSG = { th: JSON.parse(read("src/messages/th/trips.json")), en: JSON.parse(read("src/messages/en/trips.json")) } as Record<string, Rec>;
const INTL_ERR: string[] = [];
const router = { push() {}, replace() {}, refresh() {}, back() {}, forward() {}, prefetch() {} };
const render = (vm: Rec, locale: "th" | "en", actions: unknown = { add: async () => ({ ok: true }), remove: async () => ({ ok: true }), check: async () => ({ ok: true }) }) =>
  renderToString(h0(AppRouterContext.Provider, { value: router }, h0(NextIntlClientProvider, { locale, messages: { trips: MSG[locale] } as never, timeZone: "Asia/Bangkok", onError: (e: Error) => { INTL_ERR.push(errMsg(e)); } }, h0(Screen, { vm, unitSlug: "u1", actions }))));
const TOK = "q3Vx9Lm2TfR8aKp0wYzB4c";
const proof = (h: string) => ({ metaTag: `<meta name="shark-embed-verification" content="${TOK}">`, txtName: `_shark-embed.${h}`, txtValue: `shark-embed-verification=${TOK}` });
const dom = (host: string, status: string, o: Rec = {}) => ({ host, status, method: status === "VERIFIED" || status === "EXPIRED" ? "TXT" : null, verifiedAt: status === "VERIFIED" || status === "EXPIRED" ? "2026-12-02T03:00:00.000Z" : null, lastCheckedAt: "2026-12-09T01:40:00.000Z", nextCheckAt: status === "PENDING" || status === "VERIFIED" ? "2026-12-10T01:40:00.000Z" : null, pendingUntil: status === "PENDING" ? "2026-12-11T02:00:00.000Z" : null, lastError: null, failStreak: 0, addedBy: "Napa S.", createdAt: "2026-12-02T07:05:00.000Z", proof: proof(host), ...o });
const vmOf = (o: Rec = {}): Rec => ({
  shopSlug: "andaman-dive", timezone: "Asia/Bangkok", shopUrl: "https://app.test/book/andaman-dive",
  products: [{ slug: "raya-daytrip", name: "Raya day trip", url: "https://app.test/book/andaman-dive/t/raya-daytrip" }],
  customDomainUrl: "https://book.andamandive.com/book/andaman-dive", canEdit: true,
  embed: { scriptUrl: "https://app.test/embed.js", cap: 20, pendingShop: 1, pendingShopCap: 20, verifiedShop: 2, domains: [dom("andamandive.com", "VERIFIED"), dom("blog.andamandive.com", "VERIFIED", { failStreak: 1, lastError: "UNREACHABLE" }), dom("booking.andamandive.com", "FAILED", { lastError: "REDIRECT" }), dom("old-andaman.net", "EXPIRED", { lastError: "UNREACHABLE" }), dom("www.andamandive.com", "PENDING", { lastError: "META_MISSING" })] },
  views: { from: "2026-11-10", to: "2026-12-09", days: 30, rows: [{ key: "WEB", views: 1284 }, { key: "EMBED", views: 312 }, { key: "LIFF", views: 0 }, { key: "AGENT_LINK", views: 205 }], note: "productOnly" },
  ...o,
});
const tids = (html: string) => new Set([...html.matchAll(/data-testid="([^"]+)"/g)].map((m) => m[1]!));
const MAIN_IDS = ["trips-channels", "trips-channels-link", "trips-channels-link-target", "trips-channels-link-host", "trips-channels-url", "trips-channels-copy", "trips-channels-qr", "trips-channels-qr-download", "trips-channels-products", "trips-channels-product-raya-daytrip", "trips-channels-custom", "trips-channels-embed", "trips-channels-embed-mode", "trips-channels-embed-product", "trips-channels-embed-lang", "trips-channels-embed-label", "trips-channels-embed-code", "trips-channels-embed-copy", "trips-channels-embed-preview", "trips-channels-domains", "trips-channels-domains-cap", "trips-channels-domain-add", "trips-channels-domain-input", "trips-channels-domain-add-btn", "trips-channels-domain-table", "trips-channels-domain-row", "trips-channels-domain-check", "trips-channels-domain-remove", "trips-channels-domain-proof-toggle", "trips-channels-domain-facts", "trips-channels-fact-shop", "trips-channels-fact-www", "trips-channels-fact-12h", "trips-channels-fact-cleanup", "trips-channels-views", "trips-channels-views-range", "trips-channels-views-WEB", "trips-channels-views-EMBED", "trips-channels-views-LIFF", "trips-channels-views-AGENT_LINK", "trips-channels-views-report"];
const H: Record<string, string> = {};
await st("R-1", "เรนเดอร์ฉากหลัก th + en (ไม่มี error ของข้อความ): testid ครบตาม 06b · 5 แถวโดเมน data-status ครบ 4 สถานะ · โค้ดฝังบนจอ = embedSnippetOf (ปุ่ม · ทั้งร้าน · อัตโนมัติ)", () => {
  for (const l of ["th", "en"] as const) {
    const e0 = INTL_ERR.length; const h = (H[l] = render(vmOf(), l)); const s = tids(h);
    eq(INTL_ERR.slice(e0), [], `${l} ข้อผิดพลาดของข้อความ`);
    eq(MAIN_IDS.filter((x) => !s.has(x)), [], `${l} testid ที่ขาด`);
    eq([...h.matchAll(/data-testid="trips-channels-domain-row" data-host="[^"]+" data-status="([A-Z]+)"/g)].map((m) => m[1]), ["VERIFIED", "VERIFIED", "FAILED", "EXPIRED", "PENDING"], `${l} แถว`);
    const pre = /<pre[^>]*data-testid="trips-channels-embed-code"[^>]*>([\s\S]*?)<\/pre>/.exec(h)?.[1] ?? "";
    eq(decode(pre.replace(/<!-- -->/g, "").replace(/<[^>]+>/g, "")), embedSnippetOf({ scriptUrl: "https://app.test/embed.js", shop: "andaman-dive", mode: "button", lang: "auto" }), `${l} โค้ดบนจอ`);
  }
});
await st("R-2", "ภาษา: ทุกคีย์ channels.* มีทั้ง th/en · จออังกฤษไม่มีอักษรไทย (ยกเว้นตัวเลือก \"ไทย\") · จอไทยมีหัวการ์ดไทย · ไม่มีชื่อคีย์ดิบหลุด", () => {
  const keys = (o: unknown, p = ""): string[] => Object.entries(R(o)).flatMap(([k, v]) => (v && typeof v === "object" ? keys(v, `${p}${k}.`) : [`${p}${k}`]));
  eq(keys(MSG.th!.channels).sort(), keys(MSG.en!.channels).sort(), "คีย์ th/en");
  const text = (h: string) => h.replace(/<[^>]+>/g, " ");
  const thai = text(H.en ?? "").replace(/ไทย/g, "").match(/[฀-๿]+/g) ?? [];
  eq(thai, [], "อักษรไทยบนจออังกฤษ");
  ok(/หน้าจองและช่องทาง/.test(text(H.th ?? "")) && /เว็บที่ฝังหน้าจองได้/.test(text(H.th ?? "")), "หัวไทย");
  ok(!/channels\.[a-zA-Z]+\.[a-zA-Z]/.test(text(H.th ?? "") + text(H.en ?? "")), "คีย์ดิบ");
});
await st("R-3", "อ่านอย่างเดียว (canEdit false · VM ไม่มี proof · actions null): ป้ายดูอย่างเดียว · ไม่มีช่องเพิ่ม/ปุ่มตรวจ/ลบ/วิธียืนยัน · ไม่มี token บนจอ", () => {
  const ro = vmOf({ canEdit: false }); (R(ro.embed).domains as Rec[]).forEach((d) => delete d.proof);
  for (const l of ["th", "en"] as const) {
    const h = render(ro, l, null); const s = tids(h);
    ok(s.has("trips-channels-readonly"), `${l} ไม่มีป้าย`);
    eq(["trips-channels-domain-add", "trips-channels-domain-check", "trips-channels-domain-remove", "trips-channels-domain-proof-toggle", "trips-channels-domain-proof"].filter((x) => s.has(x)), [], `${l} ของที่ต้องไม่มี`);
    ok(!h.includes(TOK), `${l} มี token`);
  }
});
await st("R-4", "ฉากสถานะ: ว่าง (domains-empty · views-empty · embed-unverified) · ไม่มีต้นทาง (no-origin · ไม่มี QR img · ไม่มีโค้ด) · ไม่มีโดเมนร้าน (custom-setup ลิงก์ /app/settings/domain · ไม่มีตัวสลับ)", () => {
  const e = render(vmOf({ embed: { ...R(vmOf().embed), domains: [], verifiedShop: 0 }, views: { ...R(vmOf().views), rows: ["WEB", "EMBED", "LIFF", "AGENT_LINK"].map((key) => ({ key, views: 0 })) } }), "th");
  eq(["trips-channels-domains-empty", "trips-channels-views-empty", "trips-channels-embed-unverified"].filter((x) => !tids(e).has(x)), [], "ว่าง");
  const noOrigin = vmOf({ shopUrl: null, products: [{ slug: "raya-daytrip", name: "Raya day trip", url: null }], customDomainUrl: null, embed: { ...R(vmOf().embed), scriptUrl: null } });
  const n = render(noOrigin, "en");
  if (DUMP) for (const l of ["th", "en"] as const) writeFileSync(join(DUMP, `no-origin-${l}.html`), render(noOrigin, l));
  ok(tids(n).has("trips-channels-no-origin") && !tids(n).has("trips-channels-embed-code") && !/<img/.test(n) && !tids(n).has("trips-channels-url"), "ไม่มีต้นทาง");
  ok(tids(n).has("trips-channels-custom-setup") && n.includes('href="/app/settings/domain"') && !tids(n).has("trips-channels-link-host"), "ไม่มีโดเมนร้าน");
});
await st("R-5", "ข้อความผิดพลาดทุกรหัส th/en: err.* ครอบรหัสของบริการ (INVALID_HOST PLATFORM_HOST CAP_REACHED PENDING_CAP TOO_SOON×2 NOT_FOUND FORBIDDEN) · why.* ครอบทุกรหัสหลัง embedErrorForScreen · {wait} แทนค่าได้", async () => {
  const EC = (await import("@/lib/modules/trips/embed-domains-core")) as unknown as Rec;
  const screen = [...new Set([...(EC.EMBED_VERIFY_CODES as string[]), "INVALID_HOST", "PLATFORM_HOST"].map((c) => (EC.embedErrorForScreen as AnyFn)(c) as string))];
  for (const l of ["th", "en"]) {
    const d = R(R(MSG[l]!.channels).domains);
    eq(["INVALID_HOST", "PLATFORM_HOST", "CAP_REACHED", "PENDING_CAP", "TOO_SOON_ADD", "TOO_SOON_CHECK", "TOO_SOON_CHECK_HOURLY", "INTERNAL_TLD", "NOT_FOUND", "FORBIDDEN"].filter((c) => typeof R(d.err)[c] !== "string"), [], `${l} err`);
    eq(screen.filter((c) => typeof R(d.why)[c] !== "string"), [], `${l} why`);
    ok(String(R(d.err).TOO_SOON_ADD).includes("{wait}") && String(R(d.err).TOO_SOON_CHECK).includes("{wait}"), `${l} {wait}`);
  }
  const src = read("src/components/trips/TripsChannelsDomains.tsx"), core = read("src/lib/modules/trips/channels-core.ts");
  ok(/domainErrKeyOf\(/.test(src) && /"PENDING_CAP"/.test(core) && /TOO_SOON_ADD/.test(core) && /TOO_SOON_CHECK_HOURLY/.test(core) && !/\.message\b/.test(src), "จอไม่ใช้ message ของบริการ / ไม่ครอบรหัส");
});

await st("R-6", "ข้อ 4 (MINOR-4) testid trips-channels-domain-status ตัวเดียวต่อแถว · ข้อ 8 IDN แสดงยูนิโค้ดคู่ punycode · ข้อ 6 (m9) คอลัมน์ \"เพิ่มโดย\" บรรทัดเดียวมี title", () => {
  const v = vmOf(); (R(v.embed).domains as Rec[]).push(dom("xn--bcher-kva.de", "PENDING", { addedBy: "ชื่อยาวมาก ๆ ของสมาชิกร้านที่ต้องตัด" }));
  const h = render(v, "th");
  eq((h.match(/data-testid="trips-channels-domain-status"/g) ?? []).length, (h.match(/data-testid="trips-channels-domain-row"/g) ?? []).length, "pill ต่อแถว");
  ok(h.includes("bücher.de") && /data-testid="trips-channels-domain-ascii"[^>]*>xn--bcher-kva\.de</.test(h), "IDN");
  ok(/data-testid="trips-channels-domain-addedby" title="ชื่อยาวมาก ๆ ของสมาชิกร้านที่ต้องตัด" class="[^"]*truncate/.test(h), "เพิ่มโดย");
});
await st("R-7", "ข้อ 5 (MINOR-3) โค้ดว่างบอกเหตุ: slug ร้านไม่ผ่านรูป ⇒ trips-channels-embed-why + ไม่มีโค้ด · ปกติ ⇒ ไม่มีเหตุ + ป้ายขอบเขตทั้งร้านใต้โค้ด", () => {
  const bad = render(vmOf({ shopSlug: "Bad_Slug" }), "th");
  ok(/data-testid="trips-channels-embed-why"[^>]*>[\s\S]*?ชื่อร้านหรือทริปในลิงก์/.test(bad) && /data-ready="0"/.test(bad), "slug ผิดรูป");
  const good = render(vmOf(), "en");
  ok(!good.includes('data-testid="trips-channels-embed-why"') && /data-testid="trips-channels-embed-scope"[^>]*>Whole-shop code/.test(good), "ปกติ");
});
await st("R-8", "ข้อ 10 · ถ้อยคำตามตรรกะจริง: ควรรู้ › ทั้งร้าน = หน้ารวม + ทริปของหน่วยนี้ (th/en) · ป้าย \"ยังไม่มีเว็บที่ยืนยัน\" (โค้ดทั้งร้าน) ดู VERIFIED ทั้งร้าน: หน่วยนี้ไม่มีแต่หน่วยอื่นมี ⇒ ไม่ขึ้น · ทั้งร้านไม่มี ⇒ ขึ้น", () => {
  const noUnit = { ...R(vmOf().embed), domains: [dom("p.com", "PENDING")] };
  const a = render(vmOf({ embed: { ...noUnit, verifiedShop: 2 } }), "th"), b = render(vmOf({ embed: { ...noUnit, verifiedShop: 0 } }), "th");
  eq([a.includes('data-testid="trips-channels-embed-unverified"'), b.includes('data-testid="trips-channels-embed-unverified"')], [false, true], "ป้ายเตือน");
  ok(/data-testid="trips-channels-fact-shop"[\s\S]*?หน้ารวมของร้านและทริปของหน่วยนี้[\s\S]*?ทริปของหน่วยอื่น/.test(a), "ควรรู้ th");
  ok(/trips of other units/.test(String(R(R(MSG.en!.channels).facts).shop)), "ควรรู้ en");
});

// ═══════════════ E (embed.js focus trap) ═══════════════
console.log("\n── E: embed.js ──");
const ES = String(((await import("@/lib/platform/trips-embed-script")) as unknown as Rec).EMBED_SCRIPT);
await st("E-1", "ขนาด ≤ 6 KB ดิบ · ≤ 2.5 KB gzip · ไม่มี innerHTML/eval · ตัวกั้นโฟกัส tabIndex 0 สองตัวในโมดัล", () => {
  const raw = Buffer.byteLength(ES), gz = gzipSync(Buffer.from(ES), { level: 9 }).length;
  ok(raw <= 6144 && gz <= 2560, `ดิบ ${raw} gzip ${gz}`);
  ok(!/innerHTML|eval\(|Function\(|document\.write/.test(ES), "API ต้องห้าม");
  ok(/e\.tabIndex=0/.test(ES) && /ov\.appendChild\(g1\);ov\.appendChild\(pane\);ov\.appendChild\(g2\)/.test(ES), "ตัวกั้นโฟกัส");
  console.log(`     embed.js ดิบ ${raw} B · gzip ${gz} B`);
});
await st("E-2", "[browser] focus trap: เปิดโมดัล ⇒ โฟกัสปุ่มปิด · Tab ⇒ เฟรม · Tab ออกท้ายเฟรม ⇒ ปุ่มปิด · Shift+Tab จากปุ่มปิด ⇒ เฟรม · Esc ⇒ ปิด + โฟกัสคืนปุ่มที่เปิด (หน้าแม่/เฟรมจำลองด้วย interception · ไม่ยิงเครือข่าย)", async () => {
  const pptr = ((await import("/root/dive3d/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js" as string)) as { default: { launch(o: object): Promise<any> } }).default; // eslint-disable-line @typescript-eslint/no-explicit-any
  const br = await pptr.launch({ executablePath: "/usr/bin/chromium-browser", headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu", `--user-data-dir=/tmp/chr-w32b-qc-${process.pid}`] });
  try {
    const p = await br.newPage();
    await p.setRequestInterception(true);
    p.on("request", (r: any) => { // eslint-disable-line @typescript-eslint/no-explicit-any
      const u = new URL(r.url());
      if (u.host === "shop.qc.invalid") return r.respond({ status: 200, contentType: "text/html", body: `<!doctype html><html lang="en"><body><a href="#a" id="before">before</a><main><script src="https://app.qc.invalid/embed.js" data-shop="andaman-dive" data-mode="button"></script></main><a href="#b" id="after">after</a></body></html>` });
      if (u.host === "app.qc.invalid" && u.pathname === "/embed.js") return r.respond({ status: 200, contentType: "text/javascript", body: ES });
      if (u.host === "app.qc.invalid") return r.respond({ status: 200, contentType: "text/html", body: `<!doctype html><html><body><button id="in1">one</button><button id="in2">two</button></body></html>` });
      return r.abort();
    });
    await p.goto("http://shop.qc.invalid/", { waitUntil: "load" });
    await p.click("main button");
    // รอเฟรมโหลดเสร็จก่อนกด Tab (ระหว่างโหลด Tab อาจตกที่ body ของเอกสารเฟรมว่าง)
    const t0 = Date.now();
    while (Date.now() - t0 < 10_000) { const f = p.frames().find((x: { url(): string }) => x.url().startsWith("https://app.qc.invalid/embed/")); if (f && (await f.evaluate("document.readyState").catch(() => "")) === "complete") break; await sleep(100); }
    await sleep(300);
    const where = () => p.evaluate(`(() => { const a = document.activeElement; const d = document.querySelector('[role="dialog"]'); if (!d) return "closed:" + (a && a.tagName); if (a && a.tagName === "IFRAME") return "iframe"; if (a && a.getAttribute("aria-label") && d.contains(a)) return "close"; return (d.contains(a) ? "in:" : "out:") + (a && (a.id || a.tagName)); })()`);
    const seq: string[] = [String(await where())];
    await p.keyboard.press("Tab"); seq.push(String(await where()));
    for (let i = 0; i < 4 && seq[seq.length - 1] !== "close"; i++) { await p.keyboard.press("Tab"); seq.push(String(await where())); }
    const back = seq[seq.length - 1];
    await p.keyboard.down("Shift"); await p.keyboard.press("Tab"); await p.keyboard.up("Shift"); seq.push(String(await where()));
    ok(seq.every((s) => s === "close" || s === "iframe"), `โฟกัสหลุดจากโมดัล ${seq.join(" → ")}`);
    eq([seq[0], seq[1], back, seq[seq.length - 1]], ["close", "iframe", "close", "iframe"], `ลำดับ (เปิด · Tab · วนกลับ · Shift+Tab) ${seq.join(" → ")}`);
    await p.evaluate(`document.querySelector('[role="dialog"] button[aria-label]').focus()`); // Esc ในเฟรมจริงส่ง close ผ่าน postMessage (เฟรมจำลองไม่มี) ⇒ กด Esc ที่หน้าแม่
    await p.keyboard.press("Escape");
    eq(await p.evaluate(`[!!document.querySelector('[role="dialog"]'), document.activeElement === document.querySelector("main button")]`), [false, true], "Esc + คืนโฟกัส");
  } finally { await br.close(); }
});

await st("E-3", "ผู้ตรวจ 5 · ข้อ 12 (MINOR-6) [browser] เฟรมไม่ ready ⇒ ลิงก์สำรอง: โฟกัสอยู่ในเฟรมตอนแทนที่ ⇒ ไปที่ลิงก์ (ไม่หลุดนอกโมดัล) · Tab จากลิงก์ ⇒ ปุ่มปิด · Shift+Tab จากปุ่มปิด ⇒ ลิงก์", async () => {
  const pptr = ((await import("/root/dive3d/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js" as string)) as { default: { launch(o: object): Promise<any> } }).default; // eslint-disable-line @typescript-eslint/no-explicit-any
  const br = await pptr.launch({ executablePath: "/usr/bin/chromium-browser", headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu", `--user-data-dir=/tmp/chr-w32b-qce-${process.pid}`] });
  try {
    const p = await br.newPage();
    await p.setRequestInterception(true);
    p.on("request", (r: any) => { // eslint-disable-line @typescript-eslint/no-explicit-any
      const u = new URL(r.url());
      if (u.host === "shop.qc.invalid") return r.respond({ status: 200, contentType: "text/html", body: `<!doctype html><html lang="en"><body><a href="#a" id="before">before</a><main><script src="https://app.qc.invalid/embed.js" data-shop="andaman-dive"></script></main><a href="#b" id="after">after</a></body></html>` });
      if (u.host === "app.qc.invalid" && u.pathname === "/embed.js") return r.respond({ status: 200, contentType: "text/javascript", body: ES });
      if (u.host === "app.qc.invalid") return r.respond({ status: 200, contentType: "text/html", body: `<!doctype html><html><body><button id="in1">one</button></body></html>` });
      return r.abort();
    });
    await p.goto("http://shop.qc.invalid/", { waitUntil: "load" });
    await p.click("main button");
    const t1 = Date.now();
    while (Date.now() - t1 < 5_000) { const f = p.frames().find((x: { url(): string }) => x.url().startsWith("https://app.qc.invalid/embed/")); if (f && (await f.evaluate("document.readyState").catch(() => "")) === "complete") break; await sleep(100); }
    await sleep(300);
    await p.keyboard.press("Tab");
    eq(await p.evaluate(`document.activeElement && document.activeElement.tagName`), "IFRAME", "โฟกัสในเฟรมก่อน fallback");
    await sleep(6600);
    const where = () => p.evaluate(`(() => { const a = document.activeElement, d = document.querySelector('[role="dialog"]'); if (!d) return "closed"; if (a && a.tagName === "A" && d.contains(a)) return "link"; if (a && a.getAttribute("aria-label") && d.contains(a)) return "close"; return (d.contains(a) ? "in:" : "out:") + (a && (a.id || a.tagName)); })()`);
    const seq = [String(await where())];
    await p.keyboard.press("Tab"); seq.push(String(await where()));
    await p.keyboard.down("Shift"); await p.keyboard.press("Tab"); await p.keyboard.up("Shift"); seq.push(String(await where()));
    eq(seq, ["link", "close", "link"], "ลำดับโฟกัส (หลัง fallback · Tab · Shift+Tab)");
  } finally { await br.close(); }
});
await st("E-4", "ผู้ตรวจ 6 · ป้ายผ่าน HTML parser จริง: </script> · &amp; · ' · U+2028 · อีโมจิคร่อมตำแหน่ง 40 ⇒ script.dataset.label = embedLabelOf(ป้าย) · มี <script> ตัวเดียว", async () => {
  const pptr = ((await import("/root/dive3d/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js" as string)) as { default: { launch(o: object): Promise<any> } }).default; // eslint-disable-line @typescript-eslint/no-explicit-any
  const br = await pptr.launch({ executablePath: "/usr/bin/chromium-browser", headless: true, args: ["--no-sandbox", "--disable-gpu", `--user-data-dir=/tmp/chr-w32b-qcl-${process.pid}`] });
  try {
    const labels = [`a</script><script>window.__x=1</script>`, `Tom &amp; Jerry's "deal"`, `line sep x`, `${"ก".repeat(39)}🐠🐠`, `${"x".repeat(38)}👩‍👩‍👧`];
    const bad: string[] = [];
    for (const lb of labels) {
      const code = embedSnippetOf({ scriptUrl: "https://app.qc.invalid/embed.js", shop: "s1", mode: "button", lang: "auto", label: lb })!;
      const p = await br.newPage();
      await p.setRequestInterception(true);
      p.on("request", (r: any) => (new URL(r.url()).host === "app.qc.invalid" ? r.respond({ status: 200, contentType: "text/javascript", body: "" }) : r.continue())); // eslint-disable-line @typescript-eslint/no-explicit-any
      await p.setContent(`<!doctype html><html><body>${code}</body></html>`, { waitUntil: "load" });
      const got = await p.evaluate(`({ n: document.querySelectorAll("script").length, label: document.querySelector("script").dataset.label ?? null, x: window.__x === 1 })`) as { n: number; label: string | null; x: boolean };
      const want = (CORE.embedLabelOf as AnyFn)(lb);
      if (got.n !== 1 || got.x || got.label !== want) bad.push(`${JSON.stringify(lb).slice(0, 30)} ⇒ ${JSON.stringify(got).slice(0, 80)} ต้อง ${JSON.stringify(want).slice(0, 40)}`);
      await p.close();
    }
    eq(bad, [], "ป้ายที่ไม่ตรง");
  } finally { await br.close(); }
});

const pass = cks.filter((c) => c.ok && !c.skip).length, skipped = cks.filter((c) => c.skip).length;
console.log(`\n===== สรุป ${LABEL}: ผ่าน ${pass}/${cks.length}${skipped ? ` · ข้าม ${skipped}` : ""} =====`);
await BR_CLOSE().catch(() => undefined);
process.exit(cks.every((c) => c.ok) ? 0 : 1);
