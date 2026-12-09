// QC — TRIPS W3.2 รอบ b · จอ "หน้าจองและช่องทาง" (ภาพ 06b · มติผู้คุม รอบ 4 D1–D5) — ชุดสั้นของผู้สร้าง (ระดับเบา · ≤ 25 ข้อ)
// กลุ่ม: P ตัวสร้างโค้ดฝัง/ฟังก์ชันบริสุทธิ์ · S VM + บริการ (ฐาน QC · ร้านชั่วคราว) · A หน้า/สิทธิ์ (ซอร์ส) · R เรนเดอร์คอมโพเนนต์ th/en · E embed.js focus trap (chromium · ไม่ยิงเครือข่าย)
// 🔴 ร้านชั่วคราว slug `trips-w32b-*` (ลบใน finally) · ไม่แตะร้าน seed · ไม่ยิงเครือข่ายออก (E ใช้ request interception ตอบทุกคำขอเอง)
// รัน: bash scripts/iso.sh bash scripts/qc-trips.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-trips-w3.2b.mts
import { readFileSync, existsSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { randomBytes } from "node:crypto";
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
const cks: { id: string; ok: boolean }[] = [];
class AssertFail extends Error {}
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
  catch (e) { cks.push({ id, ok: false }); console.log(`  ❌ [${id}] ${name} — ${e instanceof AssertFail ? e.message : `throw: ${errMsg(e)} ${e instanceof Error ? String(e.stack).split("\n").slice(0, 4).join(" | ") : ""}`}`); }
};
const argOf = (k: string) => { const i = process.argv.indexOf(k); return i > 0 ? String(process.argv[i + 1] ?? "") : ""; };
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
  exit = 0;
} catch (e) { console.log(`  ⚠️ ฟิกซ์เจอร์: ${errMsg(e)}`); cks.push({ id: "S-setup", ok: false }); }
finally { try { await cleanup(); console.log("  🧹 ลบร้านชั่วคราวแล้ว"); } catch (e) { console.log(`  ⚠️ cleanup: ${errMsg(e)}`); } await pool.end().catch(() => undefined); }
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
  embed: { scriptUrl: "https://app.test/embed.js", cap: 20, pendingShop: 1, pendingShopCap: 20, domains: [dom("andamandive.com", "VERIFIED"), dom("blog.andamandive.com", "VERIFIED", { failStreak: 1, lastError: "UNREACHABLE" }), dom("booking.andamandive.com", "FAILED", { lastError: "REDIRECT" }), dom("old-andaman.net", "EXPIRED", { lastError: "UNREACHABLE" }), dom("www.andamandive.com", "PENDING", { lastError: "META_MISSING" })] },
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
  const e = render(vmOf({ embed: { ...R(vmOf().embed), domains: [] }, views: { ...R(vmOf().views), rows: ["WEB", "EMBED", "LIFF", "AGENT_LINK"].map((key) => ({ key, views: 0 })) } }), "th");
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
    eq(["INVALID_HOST", "PLATFORM_HOST", "CAP_REACHED", "PENDING_CAP", "TOO_SOON_ADD", "TOO_SOON_CHECK", "NOT_FOUND", "FORBIDDEN"].filter((c) => typeof R(d.err)[c] !== "string"), [], `${l} err`);
    eq(screen.filter((c) => typeof R(d.why)[c] !== "string"), [], `${l} why`);
    ok(String(R(d.err).TOO_SOON_ADD).includes("{wait}") && String(R(d.err).TOO_SOON_CHECK).includes("{wait}"), `${l} {wait}`);
  }
  const src = read("src/components/trips/TripsChannelsDomains.tsx");
  ok(/"PENDING_CAP"/.test(src) && /TOO_SOON_ADD/.test(src) && /TOO_SOON_CHECK/.test(src) && !/\.message\b/.test(src), "จอไม่ใช้ message ของบริการ / ไม่ครอบรหัส");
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
    await new Promise((r) => setTimeout(r, 400));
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

const pass = cks.filter((c) => c.ok).length;
console.log(`\n===== สรุป ${LABEL}: ผ่าน ${pass}/${cks.length} =====`);
process.exit(pass === cks.length ? 0 : 1);
