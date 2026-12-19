// QC — TRIPS A2.4a · คลังสื่อการขายของเอเจนซี่ (ระดับเบา · ชุดของผู้สร้าง ≤ 25 ข้อ · ใบ ledger/trips-briefs/A2.4-current.md §2 ข้อ 12 · OQ280)
// กลุ่ม: C ซอร์ส/ข้อความ · P อัปโหลด/ที่อยู่ไฟล์ · T ชนิด/ขนาด/เพดาน · S สิทธิ์ร้าน · I แยกร้าน/บัญชี (ฝั่งเอเจนซี่) · U แก้/เลื่อน/ลบ · H หน้าจริง (ต้องมี --base)
// ผล: ✅ · ❌ · ⏭️ SKIP (เฉพาะ H เมื่อไม่มี --base — ไม่นับ)
// ฟิกซ์เจอร์ = buildPortalFixture ของ qc-trips-a2.1b (ร้าน A/B · บัญชีเอเจนซี่ · ผู้ใช้ own/sal/acct) + ผู้ใช้ร้านของชุดนี้ (อีเมล trips-a21b-a24a-* → กวาดพร้อมฟิกซ์เจอร์)
// ที่เก็บไฟล์ = ตัวฉีด put/del/purge (ไม่ยิง Bunny จริง)
// รัน: bash scripts/iso.sh bash scripts/qc-trips.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-trips-a2.4a.mts [--base http://127.0.0.1:<port>] [--app-url <url>]
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash, randomBytes } from "node:crypto";
import { execFileSync } from "node:child_process";
import { request as httpRequest, createServer, type Server } from "node:http";
import { isDeepStrictEqual } from "node:util";
import pg from "pg";
import { loadTripsQcEnv } from "./trips-qc-env.mjs";
import { buildPortalFixture, dropPortalFixture, type PortalFixture } from "./qc-trips-a2.1b.mjs";

const LABEL = "qc-trips-a2.4a";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
loadTripsQcEnv(LABEL);
if (process.env.CI) { console.error(`🔴 ${LABEL}: ห้าม export CI`); process.exit(4); }
if (process.env.APP_ENV === "production" || process.env.VERCEL_ENV === "production") { console.error(`🔴 ${LABEL}: APP_ENV=production`); process.exit(4); }
pg.defaults.parseInputDatesAsUTC = true;
const argv = process.argv.slice(2);
const argOf = (k: string) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : undefined; };
const BASE_URL = (argOf("--base") ?? process.env.QC_BASE_URL ?? "").replace(/\/+$/, "");
const SHOTS = argOf("--shots") ?? "/root/trips-runs/a24a-shots";

type Rec = Record<string, unknown>;
type AnyFn = (...a: unknown[]) => Promise<unknown>;
type Res = "PASS" | "FAIL" | "SKIP";
const cks: { id: string; res: Res; why: string }[] = [];
class AssertFail extends Error {}
class Skip extends Error {}
const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e)).replace(/\s+/g, " ").slice(0, 300);
const fmt = (v: unknown): string => { try { return (JSON.stringify(v) ?? String(v)).slice(0, 320); } catch { return String(v); } };
function ok(cond: unknown, why: string): asserts cond { if (!cond) throw new AssertFail(why); }
const eq = (act: unknown, exp: unknown, what: string): void => { if (!isDeepStrictEqual(act, exp)) throw new AssertFail(`${what}: ได้ ${fmt(act)} ต้องเป็น ${fmt(exp)}`); };
const st = async (id: string, name: string, fn: () => unknown | Promise<unknown>) => {
  let res: Res = "PASS", why = "";
  try { await fn(); } catch (e) { res = e instanceof Skip ? "SKIP" : "FAIL"; why = e instanceof AssertFail || e instanceof Skip ? e.message : `throw: ${errMsg(e)}`; }
  cks.push({ id, res, why });
  console.log(`  ${res === "PASS" ? "✅" : res === "FAIL" ? "❌" : "⏭️ "} [${id}] ${name}${why ? ` — ${why}` : ""}`);
};
const section = (g: string, title: string) => console.log(`\n── ${g}: ${title} ──`);
const R = (v: unknown): Rec => (v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Rec) : {});
const A = (v: unknown): Rec[] => (Array.isArray(v) ? v.map(R) : []);
const hex = (n = 6) => randomBytes(n).toString("hex");
const rid = (p: string) => `a24aqc${p}${Date.now().toString(36)}${hex(3)}`.toLowerCase();
const read = (f: string) => readFileSync(join(ROOT, f), "utf8");

// ── ไฟล์ตัวอย่าง ──
const PNG = new Uint8Array(Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64"));
const jpg = (h: number, w: number, sof = true, n = 400) => { const b = new Uint8Array(n); b.set([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00]); if (sof) b.set([0xff, 0xc0, 0x00, 0x11, 0x08, h >> 8, h & 255, w >> 8, w & 255, 0x03, 0x01, 0x22, 0x00, 0x02, 0x11, 0x01, 0x03, 0x11, 0x01, 0xff, 0xda, 0x00, 0x08], 20); b[n - 2] = 0xff; b[n - 1] = 0xd9; return b; };
const JPG = jpg(1, 1);
const JPG_BIG = jpg(20_000, 10);
const JPG_NOSOF = jpg(1, 1, false);
const PDF = new Uint8Array(Buffer.from("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n", "latin1"));
const PDF_JS = new Uint8Array(Buffer.from("%PDF-1.4\n1 0 obj<</OpenAction<</S/JavaScript/JS(app.alert(1))>>>>endobj\n%%EOF\n", "latin1"));
const PDF_LAUNCH = new Uint8Array(Buffer.from("%PDF-1.4\n1 0 obj<</AA<</O<</S/Launch/F(cmd.exe)>>>>>>endobj\n%%EOF\n", "latin1"));
const PNG_BIG = (() => { const b = new Uint8Array(PNG); b.set([0x00, 0x00, 0x27, 0x11], 16); return b; })(); // กว้าง 10,001 px
const PDF_NOEOF = new Uint8Array(Buffer.from("%PDF-1.4\n<html><script>alert(1)</script></html>\n", "latin1"));
const HTML = new Uint8Array(Buffer.from("<!doctype html><html><script>alert(document.cookie)</script></html>", "utf8"));
const SVG = new Uint8Array(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"></svg>', "utf8"));
const GIF = new Uint8Array(Buffer.from("R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7", "base64"));

let pool: pg.Pool | null = null;
const q = async <T extends pg.QueryResultRow = Rec>(sql: string, p: unknown[] = []) => (await (pool as pg.Pool).query<T>(sql, p)).rows;
let fx: PortalFixture | null = null;
let exitCode = 1;
let browser = null as Rec | null; let proxy = null as Server | null;
const puts: string[] = [];
const dels: string[] = [];
const storage = { put: async (path: string) => { puts.push(path); }, del: async (path: string) => { dels.push(path); return 200; }, purge: async () => undefined };

try {
  fx = await buildPortalFixture();
  pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 6 });
  const f = fx;
  const M = R(await import("@/lib/modules/agency/media" as string));
  const AU = R(await import("@/lib/platform/agent-auth" as string));
  const PERM = R(await import("@/lib/core/permissions" as string));
  const add = (ctx: Rec, input: Rec) => (M.addAgentMedia as AnyFn)(ctx, input, { storage }).then(R);
  const upd = (ctx: Rec, input: Rec) => (M.updateAgentMedia as AnyFn)(ctx, input).then(R);
  const mv = (ctx: Rec, input: Rec) => (M.moveAgentMedia as AnyFn)(ctx, input).then(R);
  const rm = (ctx: Rec, input: Rec) => (M.removeAgentMedia as AnyFn)(ctx, input, { storage }).then(R);
  const load = (ctx: Rec, unitId: string) => (M.loadAgentMediaVM as AnyFn)(ctx, { unitId }).then(R);
  const media = (tag: string, shop: string, extra: Rec = {}) => (AU.portalMedia as AnyFn)(f.tok[tag], { shopSlug: shop, ...extra }).then(R);
  // ผู้ใช้ร้าน
  const ownerOf = async (t: string) => String((await q<{ userId: string }>(`SELECT "userId" FROM "Membership" WHERE "tenantId" = $1 AND role = 'OWNER' LIMIT 1`, [t]))[0]?.userId ?? "");
  const uB = String((await q<{ id: string }>(`SELECT id FROM "BusinessUnit" WHERE "tenantId" = $1 LIMIT 1`, [f.tB]))[0]?.id ?? "");
  const ctxA = { tenantId: f.tA, actorUserId: await ownerOf(f.tA) };
  const ctxB = { tenantId: f.tB, actorUserId: await ownerOf(f.tB) };
  const mkStaff = async (tag: string, role: string, unitAccess: string[], permissions: Rec) => {
    const id = rid(`u${tag}`);
    await q(`INSERT INTO "User" (id, email, name, "createdAt", "updatedAt") VALUES ($1, $2, $3, now(), now())`, [id, `trips-a21b-a24a-${tag}-${hex(3)}@qc.invalid`, `qc ${tag}`]);
    await q(`INSERT INTO "Membership" (id, "userId", "tenantId", role, "unitAccess", permissions, "acceptedAt", "createdAt", "updatedAt") VALUES ($1, $2, $3, $4::"Role", $5::jsonb, $6::jsonb, now(), now(), now())`, [rid("mb"), id, f.tA, role, JSON.stringify(unitAccess), JSON.stringify(permissions)]);
    return { tenantId: f.tA, actorUserId: id };
  };
  const ctxView = await mkStaff("view", "STAFF", ["*"], { "agency.account.view": true, "trips.booking.view": true }); // trips.* ตัวใดก็ได้ ⇒ ผ่านด่านแท็บ trips (จอดูอย่างเดียว)
  const ctxNone = await mkStaff("none", "STAFF", ["*"], {});
  const ctxMgrU = await mkStaff("mgru", "MANAGER", [f.uA], {});
  const ctxStaffMgr = await mkStaff("smg", "STAFF", ["*"], { "agency.media.manage": true });
  // สินค้า Liveaboard ในหน่วย A (เอเจนซี่ไม่เห็นสื่อของสินค้านี้ — ไม่อยู่ในแค็ตตาล็อกพอร์ทัล)
  const LVB = rid("plvb");
  await q(`INSERT INTO "TripProduct" (id, "tenantId", "unitId", "productType", "sourceKind", slug, status, title, body, currency, "deepDive", "crossBorder", "createdAt", "updatedAt")
    VALUES ($1, $2, $3, 'LIVEABOARD', 'OWN', $4, 'ACTIVE', $5::jsonb, '{}'::jsonb, 'THB', false, false, now(), now())`, [LVB, f.tA, f.uA, `a24aqc-lvb-${hex(3)}`, JSON.stringify({ th: "ไลฟ์อะบอร์ด qc", en: "LVB qc" })]);
  const ids: Record<string, string> = {};
  const titleOf = (k: string) => `a24a ${k} ${hex(2)}`;
  const T: Record<string, string> = { G: titleOf("ทั่วไป"), R: titleOf("ราชา"), P: titleOf("พีพี pdf"), L: titleOf("lvb"), H: titleOf("ซ่อน"), B: titleOf("ร้านบี") };

  // ═══════════════ C ═══════════════
  section("C", "ซอร์ส/ข้อความ");
  await st("C-1", "ไฟล์ใหม่ครบ · สิทธิ์ agency.media.manage ลงทะเบียน · media-actions \"use server\" บรรทัดแรก ส่งออกเฉพาะ async function · ข้อความ th/en คีย์ตรงกัน", () => {
    const files = ["src/lib/modules/agency/media.ts", "src/lib/modules/agency/media-actions.ts", "src/app/agent/[shop]/media/page.tsx", "src/app/agent/_ui/portal-media.tsx", "src/app/app/u/[unitSlug]/trips/agents/media/page.tsx", "src/components/trips/AgentMedia.tsx"];
    eq(files.filter((x) => !existsSync(join(ROOT, x))), [], "ไฟล์");
    ok(JSON.stringify(PERM.PERMISSION_MODULES ?? PERM).includes("agency.media.manage") || read("src/lib/core/permissions.ts").includes('"agency.media.manage"'), "สิทธิ์");
    const act = read("src/lib/modules/agency/media-actions.ts");
    ok(act.startsWith('"use server";'), "use server");
    eq([...act.matchAll(/^export (?!async function|type )(\S+)/gm)].map((m) => m[1]), [], "ส่งออกที่ไม่ใช่ async function");
    const keys = (o: unknown, p = ""): string[] => Object.entries(R(o)).flatMap(([k, v]) => (typeof v === "object" && v !== null ? keys(v, `${p}${k}.`) : [`${p}${k}`])).sort();
    const J = (l: string, n: string) => JSON.parse(read(`src/messages/${l}/${n}.json`)) as Rec;
    eq(keys(J("th", "trips").agentMedia), keys(J("en", "trips").agentMedia), "trips.agentMedia th/en");
    eq(keys(R(J("th", "agent").portal).media), keys(R(J("en", "agent").portal).media), "agent.portal.media th/en");
    ok(keys(J("th", "trips").agentMedia).length > 20 && R(R(J("en", "agent").portal).home).media && R(R(J("th", "agent").portal).desk).mediaGo, "คีย์หลัก");
  });
  await st("C-2", "จอใหม่: ไม่มีที่เก็บของเบราว์เซอร์ (หมุด S4) · ไม่มี dangerouslySetInnerHTML · ลิงก์ไฟล์ rel=noopener noreferrer · หน้าเอเจนซี่ import เฉพาะ agent-auth/agent-web/ไฟล์ใต้ src/app/agent", () => {
    const ui = ["src/app/agent/[shop]/media/page.tsx", "src/app/agent/_ui/portal-media.tsx", "src/components/trips/AgentMedia.tsx"].map(read).join("\n");
    ok(!/localStorage|sessionStorage|indexedDB|document\.cookie/.test(ui), "ที่เก็บของเบราว์เซอร์");
    ok(!/dangerouslySetInnerHTML/.test(ui), "HTML ดิบ");
    const blank = [...ui.matchAll(/target="_blank"[^>]*/g)].map((m) => m[0]);
    ok(blank.length >= 2 && blank.every((x) => x.includes('rel="noopener noreferrer"')), `ลิงก์แท็บใหม่ ${fmt(blank)}`);
    const imps = [...read("src/app/agent/[shop]/media/page.tsx").matchAll(/from "([^"]+)"/g)].map((m) => m[1]).filter((s) => s.startsWith("@/") && !/^@\/lib\/platform\/agent-(auth|web)$/.test(s));
    eq(imps, [], "import ของหน้าเอเจนซี่");
  });

  // ═══════════════ P ═══════════════
  section("P", "อัปโหลด · ที่อยู่ไฟล์");
  await st("P-1", "เจ้าของร้าน A เพิ่มรูป PNG (สื่อทั่วไป) + JPG (สินค้า R) + PDF (สินค้า P) — ชนิดเก็บตามเนื้อไฟล์ · audit ใน tx · path = t/<ร้าน A>/attachment/<32 hex>.<ext> (สุ่ม ไม่เดาได้ · ไม่มีชื่อไฟล์ผู้ส่ง)", async () => {
    const n0 = puts.length;
    const g = await add(ctxA, { unitId: f.uA, titleTh: T.G, captionTh: "บรรทัด 1\nบรรทัด 2", file: { contentType: "image/png", data: PNG, name: "../../../t/other/evil.png" } });
    ok(g.ok === true, `PNG ${fmt(g)}`); ids.G = String(g.id);
    const r = await add(ctxA, { unitId: f.uA, productId: f.prod.R.id, titleTh: T.R, titleEn: "Racha", file: { contentType: "image/jpeg", data: JPG } });
    ok(r.ok === true, `JPG ${fmt(r)}`); ids.R = String(r.id);
    const p = await add(ctxA, { unitId: f.uA, productId: f.prod.P.id, titleTh: T.P, file: { contentType: "application/pdf", data: PDF } });
    ok(p.ok === true, `PDF ${fmt(p)}`); ids.P = String(p.id);
    eq(puts.length - n0, 3, "ครั้งที่อัปโหลด");
    const rows = await q<{ id: string; path: string; contentType: string; kind: string; tenantId: string }>(`SELECT m.id, f.path, f."contentType", f.kind::text AS kind, f."tenantId" FROM "AgentMediaAsset" m JOIN "FileAsset" f ON f.id = m."fileId" WHERE m.id = ANY($1::text[]) ORDER BY m."sortOrder"`, [[ids.G, ids.R, ids.P]]);
    eq(rows.map((x) => [x.contentType, x.kind, x.tenantId]), [["image/png", "ATTACHMENT", f.tA], ["image/jpeg", "ATTACHMENT", f.tA], ["application/pdf", "ATTACHMENT", f.tA]], "ไฟล์");
    const re = new RegExp(`^t/${f.tA}/attachment/[0-9a-f]{32}\\.(png|jpg|pdf)$`);
    ok(rows.every((x) => re.test(x.path)) && new Set(rows.map((x) => x.path)).size === 3, `path ${fmt(rows.map((x) => x.path))}`);
    ok(puts.slice(n0).every((x) => !x.includes("evil") && !x.includes("..")), "ชื่อไฟล์ผู้ส่งรั่วเข้าที่อยู่");
    const au = await q<{ n: number }>(`SELECT count(*)::int AS n FROM "AuditLog" WHERE "tenantId" = $1 AND action = 'agency.media.added' AND "targetId" = ANY($2::text[])`, [f.tA, [ids.G, ids.R, ids.P]]);
    eq(au[0]?.n, 3, "audit");
  });

  // ═══════════════ T ═══════════════
  section("T", "ชนิด · ขนาด · เพดาน");
  await st("T-1", "ชนิดจากเนื้อไฟล์: HTML ปลอมเป็น .png · SVG (onload) · PNG ประกาศเป็น jpeg · PDF ไม่มี %%EOF (polyglot) · GIF · ไฟล์ว่าง ⇒ VALIDATION MEDIA_TYPE/SIZE และไม่อัปโหลด", async () => {
    const n0 = puts.length;
    const bad: [string, Uint8Array, string][] = [["image/png", HTML, "MEDIA_TYPE"], ["image/svg+xml", SVG, "MEDIA_TYPE"], ["image/jpeg", PNG, "MEDIA_TYPE"], ["application/pdf", PDF_NOEOF, "MEDIA_TYPE"], ["image/gif", GIF, "MEDIA_TYPE"], ["text/html", HTML, "MEDIA_TYPE"], ["image/png", new Uint8Array(0), "MEDIA_SIZE"]];
    const got: string[] = [];
    for (const [ct, data] of bad) { const r = await add(ctxA, { unitId: f.uA, titleTh: "x", file: { contentType: ct, data, name: "a.png" } }); got.push(`${r.code}:${r.reason}`); }
    eq(got, bad.map((b) => `VALIDATION:${b[2]}`), "ผล");
    eq(puts.length, n0, "อัปโหลดแม้ถูกปฏิเสธ");
  });
  await st("T-2", "ขนาด: 8 MB + 1 ไบต์ ⇒ MEDIA_SIZE ก่อนอัปโหลด · ชื่อมีอักขระกลับทิศ (U+202E) / ว่าง / เกิน 120 ⇒ VALIDATION BAD_INPUT", async () => {
    const n0 = puts.length;
    const big = new Uint8Array(8 * 1024 * 1024 + 1); big.set(PNG);
    const r = await add(ctxA, { unitId: f.uA, titleTh: "ใหญ่", file: { contentType: "image/png", data: big } });
    eq([r.code, r.reason], ["VALIDATION", "MEDIA_SIZE"], "ใหญ่");
    for (const t of ["abc\u202egnp.exe", "   ", "ก".repeat(121)]) { const x = await add(ctxA, { unitId: f.uA, titleTh: t, file: { contentType: "image/png", data: PNG } }); eq([x.code, x.reason], ["VALIDATION", "BAD_INPUT"], `ชื่อ ${JSON.stringify(t.slice(0, 12))}`); }
    eq(puts.length, n0, "อัปโหลด");
  });
  await st("T-3", "เพดาน 200 ต่อร้าน: เติมแถวถึง 199 แล้วยิงพร้อมกัน 2 คำขอ ⇒ สำเร็จ 1 · MEDIA_LIMIT 1 (ไฟล์ของคำขอที่แพ้ถูกลบจริง: แถว FileAsset หาย + del ด้วย path) · ครบ 200 แล้วไม่อัปโหลดเลย", async () => {
    const have = Number((await q<{ n: number }>(`SELECT count(*)::int AS n FROM "AgentMediaAsset" WHERE "tenantId" = $1`, [f.tA]))[0]?.n);
    const fill = 199 - have; ok(fill > 0, `มีอยู่แล้ว ${have}`);
    await q(`INSERT INTO "AgentMediaAsset" (id, "tenantId", "productKind", "productId", "fileId", title, "sortOrder", active, "createdAt", "updatedAt")
      SELECT 'a24aqcfill' || g, $1, NULL, NULL, 'a24aqcnofile' || g, '{"th":"fill"}'::jsonb, 1000 + g, false, now(), now() FROM generate_series(1, $2::int) g`, [f.tA, fill]);
    const n0 = puts.length, d0 = dels.length;
    const rs = await Promise.all([0, 1].map(() => add(ctxA, { unitId: f.uA, titleTh: "แข่ง", file: { contentType: "image/png", data: PNG } })));
    const okN = rs.filter((x) => x.ok === true).length, lim = rs.filter((x) => x.reason === "MEDIA_LIMIT").length;
    eq([okN, lim], [1, 1], `ผล ${fmt(rs)}`);
    eq(Number((await q<{ n: number }>(`SELECT count(*)::int AS n FROM "AgentMediaAsset" WHERE "tenantId" = $1`, [f.tA]))[0]?.n), 200, "จำนวน");
    const up2 = puts.slice(n0); const kept = (await q<{ path: string }>(`SELECT path FROM "FileAsset" WHERE path = ANY($1::text[])`, [up2])).map((r) => r.path);
    ok(up2.length === 1 || (up2.length === 2 && kept.length === 1 && dels.slice(d0).includes(up2.find((x) => !kept.includes(x)) ?? "?")), `ไฟล์ของผู้แพ้ไม่ถูกลบ (อัป ${up2.length} เหลือ ${kept.length} ลบ ${fmt(dels.slice(d0))})`);
    const n1 = puts.length; const x = await add(ctxA, { unitId: f.uA, titleTh: "เกิน", file: { contentType: "image/png", data: PNG } });
    eq([x.code, x.reason, puts.length - n1], ["VALIDATION", "MEDIA_LIMIT", 0], "ครบแล้ว");
    const win = rs.find((r) => r.ok === true); if (win) await rm(ctxA, { unitId: f.uA, id: String(win.id) });
    await q(`DELETE FROM "AgentMediaAsset" WHERE "tenantId" = $1 AND id LIKE 'a24aqcfill%'`, [f.tA]);
  });

  await st("T-4", "ไฟล์ชนิดถูกแต่อันตราย ⇒ VALIDATION INVALID_FILE ไม่อัปโหลด: PNG กว้าง 10,001 · JPEG สูง 20,000 · JPEG ไม่มี SOF · PDF มี /OpenAction+/JavaScript · PDF มี /Launch", async () => {
    const n0 = puts.length;
    const bad: [string, Uint8Array][] = [["image/png", PNG_BIG], ["image/jpeg", JPG_BIG], ["image/jpeg", JPG_NOSOF], ["application/pdf", PDF_JS], ["application/pdf", PDF_LAUNCH]];
    const got: string[] = [];
    for (const [ct, data] of bad) { const r = await add(ctxA, { unitId: f.uA, titleTh: "อันตราย", file: { contentType: ct, data } }); got.push(`${r.code}:${r.reason}`); }
    eq(got, bad.map(() => "VALIDATION:INVALID_FILE"), "ผล");
    eq(puts.length, n0, "อัปโหลด");
  });
  await st("T-5", "[บันทึกพฤติกรรม] หัว JPEG จริงต่อท้ายด้วย HTML ⇒ รับเป็น image/jpeg นามสกุล .jpg เท่านั้น (ไม่มีทางเป็น .html/text) · ลบทิ้งหลังตรวจ", async () => {
    const data = new Uint8Array([...JPG, ...HTML]);
    const r = await add(ctxA, { unitId: f.uA, titleTh: "jpeg+html", file: { contentType: "image/jpeg", data, name: "x.html" } }); ok(r.ok === true, fmt(r));
    const row = (await q<{ path: string; contentType: string }>(`SELECT f.path, f."contentType" FROM "AgentMediaAsset" m JOIN "FileAsset" f ON f.id = m."fileId" WHERE m.id = $1`, [String(r.id)]))[0];
    ok(row && row.contentType === "image/jpeg" && /\.jpg$/.test(row.path), fmt(row));
    ok((await rm(ctxA, { unitId: f.uA, id: String(r.id) })).ok === true, "ลบ");
  });

  // ═══════════════ S ═══════════════
  section("S", "สิทธิ์ฝั่งร้าน");
  await st("S-1", "STAFF มีแค่ agency.account.view: โหลดจอได้ (canManage false) · เพิ่ม/แก้/เลื่อน/ลบ = FORBIDDEN และแถวไม่เปลี่ยน · STAFF ไม่มีสิทธิ์ agency = FORBIDDEN แม้แต่อ่าน", async () => {
    const v = await load(ctxView, f.uA); ok(v.ok === true && R(v.vm).canManage === false && A(R(v.vm).items).length >= 3, `โหลด ${fmt(v)}`);
    const n0 = puts.length;
    const r = [await add(ctxView, { unitId: f.uA, titleTh: "x", file: { contentType: "image/png", data: PNG } }), await upd(ctxView, { unitId: f.uA, id: ids.R, titleTh: "แฮก" }), await mv(ctxView, { unitId: f.uA, id: ids.R, dir: "up" }), await rm(ctxView, { unitId: f.uA, id: ids.R })];
    eq(r.map((x) => x.code), ["FORBIDDEN", "FORBIDDEN", "FORBIDDEN", "FORBIDDEN"], "ผล");
    eq(puts.length, n0, "อัปโหลด");
    eq(R((await q<Rec>(`SELECT title FROM "AgentMediaAsset" WHERE id = $1`, [ids.R]))[0]?.title).th, T.R, "ชื่อไม่เปลี่ยน");
    eq((await load(ctxNone, f.uA)).code, "FORBIDDEN", "ไม่มีสิทธิ์อ่าน");
    eq((await add(ctxNone, { unitId: f.uA, titleTh: "x", file: { contentType: "image/png", data: PNG } })).code, "FORBIDDEN", "ไม่มีสิทธิ์เพิ่ม");
  });
  await st("S-2", "STAFF มี agency.media.manage เพิ่มได้ · ผู้จัดการจำกัดหน่วย: สื่อของสินค้าในหน่วยตัวเองได้ · สื่อทั่วไป เพิ่ม/แก้/ลบ = FORBIDDEN · หน่วยร้าน B = NOT_FOUND", async () => {
    const s = await add(ctxStaffMgr, { unitId: f.uA, productId: f.prod.Q.id, titleTh: "สตาฟ", file: { contentType: "image/png", data: PNG } }); ok(s.ok === true, `STAFF manage ${fmt(s)}`); ids.S = String(s.id);
    const m = await add(ctxMgrU, { unitId: f.uA, productId: f.prod.Q.id, titleTh: "ผู้จัดการ", file: { contentType: "image/png", data: PNG } }); ok(m.ok === true, `ผู้จัดการ สินค้า ${fmt(m)}`); ids.M = String(m.id);
    eq([(await add(ctxMgrU, { unitId: f.uA, titleTh: "ทั่วไป", file: { contentType: "image/png", data: PNG } })).code, (await upd(ctxMgrU, { unitId: f.uA, id: ids.G, titleTh: "x" })).code, (await rm(ctxMgrU, { unitId: f.uA, id: ids.G })).code], ["FORBIDDEN", "FORBIDDEN", "FORBIDDEN"], "สื่อทั่วไป");
    const vm = await load(ctxMgrU, f.uA); ok(vm.ok === true && A(R(vm.vm).items).find((x) => x.id === ids.G)?.canEdit === false && A(R(vm.vm).items).find((x) => x.id === ids.M)?.canEdit === true, "canEdit ของจอ");
    eq((await load(ctxMgrU, uB)).code, "NOT_FOUND", "หน่วยร้าน B");
  });

  // ═══════════════ I ═══════════════
  section("I", "แยกร้าน · แยกบัญชี");
  await st("I-1", "ร้าน B (เจ้าของ) แตะ id สื่อร้าน A ทุกทาง = NOT_FOUND · ส่ง unitId ของร้าน A = NOT_FOUND · productId ร้าน B ในร้าน A = MEDIA_PRODUCT · แถวร้าน A ไม่เปลี่ยน", async () => {
    const b = await add(ctxB, { unitId: uB, productId: f.prod.B.id, titleTh: T.B, file: { contentType: "image/png", data: PNG } }); ok(b.ok === true, `ร้าน B เพิ่ม ${fmt(b)}`); ids.B = String(b.id);
    const r = [await upd(ctxB, { unitId: uB, id: ids.R, titleTh: "x" }), await mv(ctxB, { unitId: uB, id: ids.R, dir: "down" }), await rm(ctxB, { unitId: uB, id: ids.R }), await upd(ctxB, { unitId: f.uA, id: ids.R, titleTh: "x" }), await load(ctxB, f.uA)];
    eq(r.map((x) => x.code), ["NOT_FOUND", "NOT_FOUND", "NOT_FOUND", "NOT_FOUND", "NOT_FOUND"], "ร้าน B");
    const vB = await load(ctxB, uB); eq(A(R(vB.vm).items).map((x) => x.id), [ids.B], "จอร้าน B เห็นเฉพาะของตัวเอง");
    const x = await add(ctxA, { unitId: f.uA, productId: f.prod.B.id, titleTh: "ข้าม", file: { contentType: "image/png", data: PNG } }); eq([x.code, x.reason], ["VALIDATION", "MEDIA_PRODUCT"], "สินค้าร้าน B");
    eq(R((await q<Rec>(`SELECT title FROM "AgentMediaAsset" WHERE id = $1`, [ids.R]))[0]?.title).th, T.R, "แถวร้าน A");
  });
  await st("I-2", "เอเจนซี่ (own สมาชิกทั้งสองร้าน): slug ร้าน A เห็น ทั่วไป + R + P (+ Q) ไม่เห็นของร้าน B / Liveaboard / ที่ซ่อน · slug ร้าน B เห็นเฉพาะของร้าน B · ช่องผลตามรายการอนุญาต", async () => {
    const l = await add(ctxA, { unitId: f.uA, productId: LVB, titleTh: T.L, file: { contentType: "image/png", data: PNG } }); ok(l.ok === true, `LVB ${fmt(l)}`); ids.L = String(l.id);
    const h = await add(ctxA, { unitId: f.uA, titleTh: T.H, file: { contentType: "image/png", data: PNG } }); ok(h.ok === true, "H"); ids.H = String(h.id);
    ok((await upd(ctxA, { unitId: f.uA, id: ids.H, active: false })).ok === true, "ซ่อน");
    const a = await media("own", f.SA); ok(a.ok === true, `portalMedia A ${fmt(a)}`);
    const seen = A(a.items).map((x) => String(x.id));
    eq([ids.G, ids.R, ids.P, ids.S, ids.M].filter((x) => !seen.includes(x)), [], "ต้องเห็น");
    eq([ids.B, ids.L, ids.H].filter((x) => seen.includes(x)), [], "ต้องไม่เห็น");
    eq(Object.keys(A(a.items)[0] ?? {}).sort(), ["bytes", "caption", "id", "kind", "product", "title", "url"], "ช่อง");
    ok(!/tenantId|fileId|agentAccountId|"path"/.test(JSON.stringify(a)), "คีย์ภายใน");
    const it = A(a.items).find((x) => x.id === ids.P); eq([it?.kind, R(it?.product).id], ["PDF", f.prod.P.id], "PDF/สินค้า");
    eq(R(A(a.items).find((x) => x.id === ids.G)?.caption).th, "บรรทัด 1\nบรรทัด 2", "คำบรรยาย");
    const b = await media("own", f.SB); ok(b.ok === true, `portalMedia B ${fmt(b)}`); eq(A(b.items).map((x) => x.id), [ids.B], "ร้าน B");
  });
  await st("I-3", "ทุกบทบาทอ่านได้ (SALES · ACCOUNTING) · กรองสินค้า ?productId: R ⇒ เฉพาะ R · สินค้าร้าน B ⇒ ว่าง · productId ผิดรูป ⇒ VALIDATION", async () => {
    for (const tag of ["sal", "acct"]) { const r = await media(tag, f.SA); ok(r.ok === true && A(r.items).some((x) => x.id === ids.R), `${tag} ${fmt(r)}`); }
    eq(A((await media("own", f.SA, { productId: f.prod.R.id })).items).map((x) => x.id), [ids.R], "กรอง R");
    eq(A((await media("own", f.SA, { productId: f.prod.B.id })).items), [], "สินค้าร้าน B");
    eq((await media("own", f.SA, { productId: { $ne: 1 } })).code, "VALIDATION", "ผิดรูป");
  });
  await st("I-4", "บัญชีเอเจนซี่ SUSPENDED / PENDING (ยังไม่อนุมัติ) / สมาชิกถูกปิด ⇒ NOT_FOUND รูปเดียวกับร้านที่ไม่มี · กลับ ACTIVE ⇒ เห็น", async () => {
    const none = await media("own", "trips-a24a-no-such-shop");
    try {
      for (const stt of ["SUSPENDED", "PENDING"]) {
        await q(`UPDATE "AgentAccount" SET status = $2 WHERE id = $1`, [f.acc.A, stt]);
        const r = await media("own", f.SA); eq([r.ok, r.code, r.message], [false, "NOT_FOUND", none.message], stt);
      }
      await q(`UPDATE "AgentAccount" SET status = 'ACTIVE' WHERE id = $1`, [f.acc.A]);
      await q(`UPDATE "AgentAccountMember" SET active = false WHERE "agentAccountId" = $1 AND role = 'SALES'`, [f.acc.A]);
      eq((await media("sal", f.SA)).code, "NOT_FOUND", "สมาชิกถูกปิด");
    } finally {
      await q(`UPDATE "AgentAccount" SET status = 'ACTIVE' WHERE id = $1`, [f.acc.A]);
      await q(`UPDATE "AgentAccountMember" SET active = true WHERE "agentAccountId" = $1`, [f.acc.A]);
    }
    ok((await media("own", f.SA)).ok === true, "กลับมา");
  });
  await st("I-5", "ลิงก์ดาวน์โหลด: URL ของร้าน A อยู่ใต้ t/<ร้าน A>/ เท่านั้น · ส่วนสุ่ม 32 hex ไม่ซ้ำ · ไม่มีลิงก์ส่วนตัว (private:)", async () => {
    const a = await media("own", f.SA);
    const urls = A(a.items).map((x) => String(x.url));
    ok(urls.length >= 5 && urls.every((u) => new RegExp(`/t/${f.tA}/attachment/[0-9a-f]{32}\\.(png|jpg|pdf)$`).test(u)), fmt(urls));
    eq(new Set(urls).size, urls.length, "ซ้ำ");
    const b = await media("own", f.SB); ok(A(b.items).every((x) => String(x.url).includes(`/t/${f.tB}/`)), "ร้าน B");
  });

  // ═══════════════ U ═══════════════
  section("U", "แก้ · เลื่อน · ลบ");
  await st("U-1", "แก้ชื่อ/คำบรรยาย (ล้างคำบรรยายด้วยค่าว่าง) · ซ่อน/แสดง · audit agency.media.updated · id ที่ไม่มี = NOT_FOUND", async () => {
    ok((await upd(ctxA, { unitId: f.uA, id: ids.R, titleTh: `${T.R} ใหม่`, titleEn: "Racha new", captionTh: "คำบรรยาย" })).ok === true, "แก้");
    ok((await upd(ctxA, { unitId: f.uA, id: ids.R, captionTh: "" })).ok === true, "ล้าง");
    eq(R((await q<Rec>(`SELECT title FROM "AgentMediaAsset" WHERE id = $1`, [ids.R]))[0]?.title), { th: `${T.R} ใหม่`, en: "Racha new" }, "title");
    ok((await upd(ctxA, { unitId: f.uA, id: ids.H, active: true })).ok === true && A((await media("own", f.SA)).items).some((x) => x.id === ids.H), "แสดงกลับ");
    eq((await upd(ctxA, { unitId: f.uA, id: "a24aqcnope", titleTh: "x" })).code, "NOT_FOUND", "ไม่มี");
    ok(Number((await q<{ n: number }>(`SELECT count(*)::int AS n FROM "AuditLog" WHERE "tenantId" = $1 AND action = 'agency.media.updated' AND "targetId" = $2`, [f.tA, ids.R]))[0]?.n) >= 2, "audit");
  });
  await st("U-2", "เลื่อนลำดับ: ลง 1 ⇒ ลำดับในจอร้านและพอร์ทัลเปลี่ยนตรงกัน · บนสุดเลื่อนขึ้น = ok ไม่เปลี่ยน", async () => {
    const order = async () => A(R((await load(ctxA, f.uA)).vm).items).map((x) => String(x.id));
    const o0 = await order(); const k = o0.indexOf(ids.G); ok(k >= 0 && k < o0.length - 1, "ตำแหน่ง");
    ok((await mv(ctxA, { unitId: f.uA, id: ids.G, dir: "down" })).ok === true, "ลง");
    const o1 = await order(); eq([o1[k], o1[k + 1]], [o0[k + 1], ids.G], "ลำดับใหม่");
    const p = A((await media("own", f.SA)).items).map((x) => String(x.id)); eq(p, o1.filter((x) => p.includes(x)), "พอร์ทัลเรียงเหมือนจอร้าน");
    ok((await mv(ctxA, { unitId: f.uA, id: o1[0], dir: "up" })).ok === true && isDeepStrictEqual(await order(), o1), "บนสุด");
  });
  await st("U-3", "ลบ: แถว + FileAsset หาย · เรียก del ด้วย path ของไฟล์ · audit agency.media.removed · พอร์ทัลไม่เห็น · ลบซ้ำ = NOT_FOUND", async () => {
    const path = String((await q<{ path: string }>(`SELECT f.path FROM "AgentMediaAsset" m JOIN "FileAsset" f ON f.id = m."fileId" WHERE m.id = $1`, [ids.P]))[0]?.path ?? "");
    ok(path, "path");
    ok((await rm(ctxA, { unitId: f.uA, id: ids.P })).ok === true, "ลบ");
    eq([(await q(`SELECT 1 FROM "AgentMediaAsset" WHERE id = $1`, [ids.P])).length, (await q(`SELECT 1 FROM "FileAsset" WHERE path = $1`, [path])).length], [0, 0], "แถว");
    ok(dels.includes(path), "del");
    ok((await q(`SELECT 1 FROM "AuditLog" WHERE "tenantId" = $1 AND action = 'agency.media.removed' AND "targetId" = $2`, [f.tA, ids.P])).length === 1, "audit");
    ok(!A((await media("own", f.SA)).items).some((x) => x.id === ids.P), "พอร์ทัล");
    eq((await rm(ctxA, { unitId: f.uA, id: ids.P })).code, "NOT_FOUND", "ซ้ำ");
  });

  // ═══════════════ N (ร้านหลายหน่วย · รอบแก้ผู้ตรวจ) ═══════════════
  section("N", "ร้านหลายหน่วย · สถานะสินค้า · หน่วยของบัญชี");
  const uA2 = rid("ua2");
  await q(`INSERT INTO "BusinessUnit" (id, "tenantId", type, status, name, slug, settings, "createdAt", "updatedAt") VALUES ($1, $2, 'TRIPS'::"UnitType", 'ACTIVE'::"UnitStatus", 'ทริป a2', $3, '{"timezone":"Asia/Bangkok"}'::jsonb, now(), now())`, [uA2, f.tA, `trips-a21b-a24a-u2-${hex(3)}`]);
  const mkP = async (k: string, unit: string, status: string, currency = "THB") => { // USD ยอมเฉพาะ LIVEABOARD (CHECK TripProduct_thb_unless_liveaboard_check)
    const id = rid(`p${k}`);
    await q(`INSERT INTO "TripProduct" (id, "tenantId", "unitId", "productType", "sourceKind", slug, status, title, body, currency, "deepDive", "crossBorder", "createdAt", "updatedAt")
      VALUES ($1, $2, $3, $8, 'OWN', $4, $5, $6::jsonb, '{}'::jsonb, $7, false, false, now(), now())`, [id, f.tA, unit, `a24aqc-${k}-${hex(3)}`, status, JSON.stringify({ th: `สินค้า ${k}`, en: k }), currency, currency === "THB" ? "TOUR" : "LIVEABOARD"]);
    return id;
  };
  const X2 = await mkP("x2", uA2, "ACTIVE"), PD = await mkP("dr", f.uA, "DRAFT"), PU = await mkP("usd", f.uA, "ACTIVE", "USD"), PA = await mkP("ar", f.uA, "ACTIVE");
  const sortsOf = async () => Object.fromEntries((await q<{ id: string; sortOrder: number }>(`SELECT id, "sortOrder" FROM "AgentMediaAsset" WHERE "tenantId" = $1`, [f.tA])).map((r) => [r.id, r.sortOrder]));
  await st("N-1", "ผู้จัดการจำกัดหน่วย A: แก้/ลบ/เลื่อน สื่อของสินค้าหน่วย A2 (ส่งหน่วย A หรือหน่วย A2) ⇒ ปฏิเสธ (NOT_FOUND) แถวไม่เปลี่ยน · ผูกสื่อกับสินค้าหน่วย A2 จากหน้าหน่วย A ⇒ MEDIA_PRODUCT", async () => {
    const x = await add(ctxA, { unitId: uA2, productId: X2, titleTh: "หน่วยสอง", file: { contentType: "image/png", data: PNG } }); ok(x.ok === true, `เจ้าของเพิ่มในหน่วย A2 ${fmt(x)}`); ids.X2 = String(x.id);
    const before = await q<Rec>(`SELECT title, "sortOrder", active FROM "AgentMediaAsset" WHERE id = $1`, [ids.X2]);
    const r = [] as string[];
    for (const unitId of [f.uA, uA2]) r.push(String((await upd(ctxMgrU, { unitId, id: ids.X2, titleTh: "แฮก", active: false })).code), String((await rm(ctxMgrU, { unitId, id: ids.X2 })).code), String((await mv(ctxMgrU, { unitId, id: ids.X2, dir: "up" })).code));
    eq(r, Array(6).fill("NOT_FOUND"), "ผล");
    eq(await q<Rec>(`SELECT title, "sortOrder", active FROM "AgentMediaAsset" WHERE id = $1`, [ids.X2]), before, "แถว");
    const b = await add(ctxA, { unitId: f.uA, productId: X2, titleTh: "ข้ามหน่วย", file: { contentType: "image/png", data: PNG } }); eq([b.code, b.reason], ["VALIDATION", "MEDIA_PRODUCT"], "ผูกข้ามหน่วย");
  });
  await st("N-2", "เลื่อนลำดับ: ผู้จัดการจำกัดหน่วยเลื่อนสื่อสินค้าที่ข้างบนเป็นสื่อทั่วไป ⇒ FORBIDDEN · เลื่อนสื่อทั่วไปเอง ⇒ FORBIDDEN · สื่อทั่วไปไม่ถูกเขียน · เจ้าของเลื่อน ⇒ เขียนแค่สองแถว (สื่อหน่วย A2 ไม่ขยับ)", async () => {
    const gm = await add(ctxA, { unitId: f.uA, titleTh: "ทั่วไป N2", file: { contentType: "image/png", data: PNG } }); ok(gm.ok === true, "gm"); ids.GM = String(gm.id);
    const mm = await add(ctxMgrU, { unitId: f.uA, productId: f.prod.Q.id, titleTh: "สินค้า N2", file: { contentType: "image/png", data: PNG } }); ok(mm.ok === true, "mm"); ids.MM = String(mm.id);
    const s0 = await sortsOf();
    eq([(await mv(ctxMgrU, { unitId: f.uA, id: ids.MM, dir: "up" })).code, (await mv(ctxMgrU, { unitId: f.uA, id: ids.GM, dir: "down" })).code], ["FORBIDDEN", "FORBIDDEN"], "ผู้จัดการ");
    eq(await sortsOf(), s0, "ไม่มีแถวใดถูกเขียน");
    ok((await mv(ctxA, { unitId: f.uA, id: ids.MM, dir: "up" })).ok === true, "เจ้าของเลื่อน");
    const s1 = await sortsOf();
    eq(Object.keys(s1).filter((k) => s1[k] !== s0[k]).sort(), [ids.GM, ids.MM].sort(), "แถวที่เปลี่ยน");
    eq([s1[ids.GM], s1[ids.MM]], [s0[ids.MM], s0[ids.GM]], "สลับค่า");
  });
  await st("N-3", "พอร์ทัล: สื่อของสินค้า DRAFT · ARCHIVED (เก็บหลังอัป) · USD (ฐานยอม USD เฉพาะ Liveaboard) ไม่โผล่ · บัญชี unitIds=[A] ไม่เห็นสื่อหน่วย A2 · เปลี่ยนเป็น unitIds=[A2] ⇒ เห็นสื่อ A2 + ทั่วไป ไม่เห็นสื่อสินค้าหน่วย A", async () => {
    for (const [k, pid] of [["DR", PD], ["USD", PU], ["AR", PA]] as const) { const r = await add(ctxA, { unitId: f.uA, productId: pid, titleTh: `สถานะ ${k}`, file: { contentType: "image/png", data: PNG } }); ok(r.ok === true, `${k} ${fmt(r)}`); ids[k] = String(r.id); }
    await q(`UPDATE "TripProduct" SET status = 'ARCHIVED' WHERE id = $1`, [PA]);
    const seen = A((await media("own", f.SA)).items).map((x) => String(x.id));
    eq([ids.DR, ids.USD, ids.AR, ids.X2].filter((x) => seen.includes(x)), [], "ต้องไม่เห็น");
    ok(seen.includes(ids.R) && seen.includes(ids.G), "ของเดิมยังเห็น");
    try {
      await q(`UPDATE "AgentAccount" SET "unitIds" = $2::text[] WHERE id = $1`, [f.acc.A, [uA2]]);
      const s2 = A((await media("own", f.SA)).items).map((x) => String(x.id));
      ok(s2.includes(ids.X2) && s2.includes(ids.G) && !s2.includes(ids.R) && !s2.includes(ids.MM), `unitIds=[A2] ${fmt(s2)}`);
    } finally { await q(`UPDATE "AgentAccount" SET "unitIds" = $2::text[] WHERE id = $1`, [f.acc.A, [f.uA]]); }
  });

  // ═══════════════ H (ต้องมี --base) ═══════════════
  section("H", "หน้าจริง (SSR)");
  const page = async (path: string, tag: string | null): Promise<{ status: number; body: string; location: string }> => {
    if (!BASE_URL) throw new Skip("ต้องมี --base (เซิร์ฟเวอร์ QC)");
    const b = new URL(BASE_URL); const appUrl = argOf("--app-url");
    const headers: Record<string, string> = { host: appUrl ? new URL(appUrl).host : f.appHost, "user-agent": "Mozilla/5.0 qc-a24a", "x-real-ip": `2001:db8:${hex(2)}::${(randomBytes(1)[0]! % 250) + 1}`, cookie: `${tag ? `${f.cookieName}=${f.tok[tag]}; ` : ""}LOCALE=th` };
    return await new Promise((resolve, reject) => {
      const rq = httpRequest({ host: b.hostname, port: b.port || 80, path, method: "GET", headers, timeout: 120_000 }, (res) => { const cs: Buffer[] = []; res.on("data", (c: Buffer) => cs.push(c)); res.on("end", () => resolve({ status: res.statusCode ?? 0, body: Buffer.concat(cs).toString("utf8"), location: String(res.headers.location ?? "") })); });
      rq.on("error", reject); rq.on("timeout", () => rq.destroy(new Error("timeout"))); rq.end();
    });
  };
  await st("H-1", "[http] /agent/<ร้าน A>/media (เจ้าของ): 200 มีชื่อสื่อ ทั่วไป + R · ไม่มีชื่อสื่อร้าน B/Liveaboard · ?p=<R> เหลือ R · /agent/<ร้าน B>/media มีแค่ของร้าน B · ไม่มีคุกกี้ ⇒ ไม่ใช่ 200", async () => {
    const a = await page(`/agent/${f.SA}/media`, "own"); eq(a.status, 200, "A");
    ok(a.body.includes(T.G) && a.body.includes(`${T.R} ใหม่`) && !a.body.includes(T.B) && !a.body.includes(T.L), "เนื้อหา A");
    const fr = await page(`/agent/${f.SA}/media?p=${f.prod.R.id}`, "own"); ok(fr.status === 200 && fr.body.includes(`${T.R} ใหม่`) && !fr.body.includes(T.G), "กรอง");
    const b = await page(`/agent/${f.SB}/media`, "own"); ok(b.status === 200 && b.body.includes(T.B) && !b.body.includes(T.G), "B");
    const anon = await page(`/agent/${f.SA}/media`, null); ok(anon.status !== 200 || !anon.body.includes(T.G), `ไม่ล็อกอิน ${anon.status}`);
  });

  // ═══════════════ B (เบราว์เซอร์ · ต้องมี --base) ═══════════════
  section("B", "เบราว์เซอร์ (puppeteer-core · ฟอร์มจริง · ภาพ 390/1024/1440 · ภาพคู่)");
  const PROXY_PORT = 3298;
  type PPage = Rec & { goto: (u: string, o?: unknown) => Promise<unknown>; evaluate: (f: string) => Promise<unknown>; waitForSelector: (s: string, o?: unknown) => Promise<unknown>; screenshot: (o: unknown) => Promise<unknown>; close: () => Promise<void>; setViewport: (v: unknown) => Promise<void>; setCookie: (...c: unknown[]) => Promise<void>; click: (s: string) => Promise<void>; type: (s: string, t: string) => Promise<void>; select: (s: string, v: string) => Promise<unknown>; $: (s: string) => Promise<Rec | null>; on: (e: string, fn: (r: Rec) => void) => void };
  const errs: string[] = [];
  const appHost = () => (argOf("--app-url") ? new URL(String(argOf("--app-url"))).host : f.appHost);
  const appOrigin = () => (argOf("--app-url") ? new URL(String(argOf("--app-url"))).origin : f.appOrigin);
  const staffCookie = async (userId: string, tenantId: string) => {
    const token = `a24aqc${randomBytes(24).toString("base64url")}`;
    await q(`INSERT INTO "Session" (id, "userId", "tokenHash", "userAgent", "expiresAt", "idleExpiresAt", "createdAt") VALUES ($1, $2, $3, 'a24aqc', now() + interval '2 hours', now() + interval '2 hours', now())`, [rid("se"), userId, createHash("sha256").update(token).digest("hex")]);
    return [{ name: "shark_session", value: token }, { name: "shark_tenant", value: tenantId }];
  };
  const open = async (width: number, locale: string, cookies: { name: string; value: string }[]): Promise<PPage> => {
    if (!BASE_URL) throw new Skip("ต้องมี --base (เซิร์ฟเวอร์ QC)");
    if (!browser) {
      const b = new URL(BASE_URL);
      proxy = createServer((ri, ro) => {
        const h: Record<string, unknown> = { ...ri.headers, host: appHost(), "x-real-ip": `2001:db8:${hex(2)}::${(randomBytes(1)[0]! % 250) + 1}` };
        delete h["accept-encoding"]; if (h.origin) h.origin = appOrigin();
        const o = httpRequest({ host: b.hostname, port: b.port || 80, path: ri.url, method: ri.method, headers: h as Record<string, string> }, (rs) => { ro.writeHead(rs.statusCode ?? 502, rs.headers); rs.pipe(ro); });
        o.on("error", () => { ro.writeHead(502); ro.end(); }); ri.pipe(o);
      });
      await new Promise<void>((r) => proxy!.listen(PROXY_PORT, "127.0.0.1", r));
      const PROFILE = `/root/snap/chromium/common/a24a-prof-${process.pid}`; mkdirSync(PROFILE, { recursive: true });
      const pp = R(R(await import("/root/dive3d/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js" as string)).default);
      browser = R(await (pp.launch as AnyFn)({ executablePath: "/usr/bin/chromium-browser", headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu", `--user-data-dir=${PROFILE}`] }));
    }
    const p = (await (browser.newPage as () => Promise<unknown>)()) as PPage;
    p.on("pageerror", (e) => { errs.push(`pageerror: ${errMsg(e)}`); });
    p.on("console", (c) => { const ty = String((c.type as () => string)()); const tx = String((c.text as () => string)()); if (ty === "error" && !/favicon/i.test(tx)) errs.push(`console: ${tx.slice(0, 200)}`); });
    await p.setViewport({ width, height: 900 });
    const url = `http://127.0.0.1:${PROXY_PORT}`;
    await p.setCookie({ name: "LOCALE", value: locale, url }, ...cookies.map((c) => ({ ...c, url })));
    return p;
  };
  const go = (p: PPage, path: string) => p.goto(`http://127.0.0.1:${PROXY_PORT}${path}`, { waitUntil: "networkidle0", timeout: 120_000 });
  const until = async (fn: () => Promise<boolean>, what: string, ms = 30_000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await fn()) return; await new Promise((r) => setTimeout(r, 500)); } throw new AssertFail(`รอ ${what} ไม่ทัน`); };
  const unitSlug = async (id: string) => String((await q<{ slug: string }>(`SELECT slug FROM "BusinessUnit" WHERE id = $1`, [id]))[0]?.slug ?? "");
  const shopPath = async (unit: string) => `/app/u/${await unitSlug(unit)}/trips/agents/media`;
  const agentCk = (tag: string) => [{ name: f.cookieName, value: f.tok[tag]! }];
  const FILES = join(SHOTS, "_files");
  const titleRow = async (t: string) => (await q<{ id: string; active: boolean; sortOrder: number }>(`SELECT id, active, "sortOrder" FROM "AgentMediaAsset" WHERE "tenantId" = $1 AND title->>'th' = $2`, [f.tA, t]))[0];
  // คลิกปุ่มในการ์ดที่มีชื่อ t (ตาม data-testid หรือ aria-label)
  const clickIn = (p: PPage, t: string, sel: string) => p.evaluate(`(() => { const li = [...document.querySelectorAll('[data-testid="trips-agent-media-item"]')].find((e) => e.textContent.includes(${JSON.stringify(t)})); const b = li && li.querySelector(${JSON.stringify(sel)}); if (!b) return false; b.click(); return true; })()`);
  await st("B-1", "[browser] ฟอร์มจริง (FormData → server action): อัปรูป 1 + PDF 1 (ผูกสินค้า R) · ไฟล์อันตรายเห็นข้อความ INVALID_FILE · ซ่อน · เลื่อน · ลบ · จอเอเจนซี่เห็น PDF ไม่เห็นรูปที่ซ่อน", async () => {
    mkdirSync(FILES, { recursive: true });
    writeFileSync(join(FILES, "photo.png"), PNG); writeFileSync(join(FILES, "price.pdf"), PDF); writeFileSync(join(FILES, "huge.png"), PNG_BIG);
    const own = await staffCookie(ctxA.actorUserId, f.tA);
    const path = await shopPath(f.uA);
    const Tpng = `ฟอร์มรูป ${hex(2)}`, Tpdf = `ฟอร์มพีดีเอฟ ${hex(2)}`;
    const p = await open(1440, "th", own);
    try {
      await go(p, path); await p.waitForSelector('[data-testid="trips-agent-media-form"]');
      const up = async (file: string, title: string, product?: string) => {
        const inp = await p.$('[data-testid="trips-agent-media-form"] input[type=file]'); ok(inp, "ช่องไฟล์");
        await (inp.uploadFile as AnyFn)(join(FILES, file));
        await p.evaluate(`(() => { const i = document.querySelector('[data-testid="trips-agent-media-form"] input[name="titleTh"]'); i.value = ""; })()`);
        await p.type('[data-testid="trips-agent-media-form"] input[name="titleTh"]', title);
        if (product) await p.select('[data-testid="trips-agent-media-form"] select[name="productId"]', product);
        await p.click('[data-testid="trips-agent-media-submit"]');
      };
      await up("photo.png", Tpng); await until(async () => !!(await titleRow(Tpng)), "แถวรูป");
      await go(p, path); await up("price.pdf", Tpdf, f.prod.R.id); await until(async () => !!(await titleRow(Tpdf)), "แถว PDF");
      await go(p, path); await up("huge.png", `อันตราย ${hex(2)}`);
      await p.waitForSelector('[data-testid="trips-agent-media-error"]', { timeout: 30_000 });
      const err = String(await p.evaluate(`document.querySelector('[data-testid="trips-agent-media-error"]').textContent`));
      ok(err.includes(String(R(R(JSON.parse(read("src/messages/th/trips.json")).agentMedia).err).INVALID_FILE)), `ข้อความผิด: ${err}`);
      await p.screenshot({ path: join(SHOTS, "shop-error-th-1440.png"), fullPage: true });
      await go(p, path);
      ok(await clickIn(p, Tpng, '[data-testid="trips-agent-media-toggle"]'), "ปุ่มซ่อน"); await until(async () => (await titleRow(Tpng))?.active === false, "ซ่อน");
      const s0 = (await titleRow(Tpdf))!.sortOrder;
      await go(p, path); ok(await clickIn(p, Tpdf, 'button[aria-label="เลื่อนขึ้น"]'), "ปุ่มเลื่อน"); await until(async () => (await titleRow(Tpdf))!.sortOrder !== s0, "เลื่อน");
      const ag = await open(390, "th", agentCk("own"));
      try { await go(ag, `/agent/${f.SA}/media`); const html = String(await ag.evaluate("document.body.innerText")); ok(html.includes(Tpdf) && !html.includes(Tpng), "จอเอเจนซี่"); } finally { await ag.close(); }
      await go(p, path); ok(await clickIn(p, Tpng, '[data-testid="trips-agent-media-delete"]'), "ปุ่มลบ");
      await new Promise((r) => setTimeout(r, 300)); ok(await clickIn(p, Tpng, '[data-testid="trips-agent-media-delete-confirm"]'), "ยืนยันลบ"); await until(async () => !(await titleRow(Tpng)), "ลบ");
    } finally { await p.close(); }
  });
  await st("B-2", "[browser] ภาพจริง 390/1024/1440 th+en (จอร้าน: มีรายการ · ว่าง · ข้อความผิด · ดูอย่างเดียว · ไม่มีสิทธิ์ | จอเอเจนซี่: มีรายการ · ว่าง | การ์ดหน้าแรก/เดสก์) · ไม่ล้นแนวนอน · ไม่มี console/page error · โหมดอังกฤษไม่มีไทยในส่วนจอ (ไม่นับข้อมูลผู้ใช้) · ภาพคู่ต้นแบบ|ของจริง", async () => {
    if (!BASE_URL) throw new Skip("ต้องมี --base (เซิร์ฟเวอร์ QC)");
    mkdirSync(join(SHOTS, "pairs"), { recursive: true }); errs.length = 0;
    if (ids.B) await rm(ctxB, { unitId: uB, id: ids.B }); // ร้าน B ว่าง
    const own = await staffCookie(ctxA.actorUserId, f.tA), ownB = await staffCookie(ctxB.actorUserId, f.tB), view = await staffCookie(ctxView.actorUserId, f.tA), none = await staffCookie(ctxNone.actorUserId, f.tA);
    const pA = await shopPath(f.uA), pB = await shopPath(uB), links = `/app/u/${await unitSlug(f.uA)}/trips/agents/links`;
    const bad: string[] = [];
    const THAI = /[\u0E00-\u0E7F]/;
    // ข้อมูลผู้ใช้ (ไม่ใช่ข้อความของจอ): ชื่อร้าน/หน่วย
    const DATA = (await q<{ n: string }>(`SELECT name AS n FROM "Tenant" WHERE id = ANY($1::text[]) UNION SELECT name FROM "BusinessUnit" WHERE "tenantId" = ANY($1::text[])`, [[f.tA, f.tB]])).map((r) => r.n).sort((a, b) => b.length - a.length);
    const shot = async (name: string, path: string, w: number, loc: string, ck: { name: string; value: string }[], uiSel?: string) => {
      const p = await open(w, loc, ck);
      try {
        await go(p, path); await new Promise((r) => setTimeout(r, 400));
        const over = Number(await p.evaluate("document.documentElement.scrollWidth - window.innerWidth"));
        if (over > 0) bad.push(`${name}: ล้นแนวนอน ${over}px`);
        if (loc === "en" && uiSel) { const tx = DATA.reduce((acc, d) => acc.split(d).join(""), String(await p.evaluate(`[...document.querySelectorAll(${JSON.stringify(uiSel)})].map((e) => e.innerText).join(" | ")`))); if (THAI.test(tx)) bad.push(`${name}: ไทยในโหมดอังกฤษ "${tx.match(/.{0,30}[\u0E00-\u0E7F].{0,30}/)?.[0]}"`); }
        await p.screenshot({ path: join(SHOTS, `${name}.png`), fullPage: true });
      } finally { await p.close(); }
    };
    const SHOP_UI = 'h1, h2, label > span, [data-testid="trips-agent-media-public-note"], [data-testid="trips-agent-media-empty"], [data-testid="trips-agent-media-submit"], [data-testid="trips-agent-media-toggle"], nav[data-testid="trips-agent-links-subnav"]';
    const AGENT_UI = '.note, .soon, label > span, button[type=submit], [data-testid="agent-media-open"], h1';
    for (const loc of ["th", "en"]) for (const w of [390, 1024, 1440]) {
      await shot(`shop-items-${loc}-${w}`, pA, w, loc, own, SHOP_UI);
      await shot(`agent-items-${loc}-${w}`, `/agent/${f.SA}/media`, w, loc, agentCk("own"), AGENT_UI);
    }
    for (const loc of ["th", "en"]) for (const w of [390, 1440]) {
      await shot(`shop-empty-${loc}-${w}`, pB, w, loc, ownB, SHOP_UI);
      await shot(`agent-empty-${loc}-${w}`, `/agent/${f.SB}/media`, w, loc, agentCk("own"), AGENT_UI);
      await shot(`agent-home-${loc}-${w}`, `/agent/${f.SA}`, w, loc, agentCk("own"));
    }
    for (const w of [390, 1024, 1440]) {
      const p = await open(w, "th", own);
      try {
        await go(p, pA);
        const inp = await p.$('[data-testid="trips-agent-media-form"] input[type=file]'); ok(inp, "ช่องไฟล์");
        await (inp.uploadFile as AnyFn)(join(FILES, "huge.png")); await p.type('[data-testid="trips-agent-media-form"] input[name="titleTh"]', "ภาพใหญ่เกิน"); await p.click('[data-testid="trips-agent-media-submit"]');
        await p.waitForSelector('[data-testid="trips-agent-media-error"]', { timeout: 30_000 });
        if (Number(await p.evaluate("document.documentElement.scrollWidth - window.innerWidth")) > 0) bad.push(`shop-error-${w}: ล้น`);
        // ข้อผิดของฟอร์มเพิ่มอยู่ชิดปุ่มอัปโหลด (ไม่ต้องเลื่อนขึ้นไปหา · รอบจอ)
        const gap = Number(await p.evaluate(`(() => { const e = document.querySelector('[data-testid="trips-agent-media-error"]').getBoundingClientRect(); const b = document.querySelector('[data-testid="trips-agent-media-submit"]').getBoundingClientRect(); return b.top - e.bottom; })()`));
        if (!(gap >= 0 && gap <= 40)) bad.push(`shop-error-${w}: ข้อความผิดห่างปุ่มอัปโหลด ${gap}px`);
        await p.screenshot({ path: join(SHOTS, `shop-error-th-${w}.png`), fullPage: true });
      } finally { await p.close(); }
      await shot(`shop-view-th-${w}`, pA, w, "th", view);
      await shot(`shop-forbidden-th-${w}`, pA, w, "th", none);
    }
    // ปุ่ม "ซ่อนจากพอร์ทัล…" ไม่ล้นกรอบที่ 390
    {
      const p = await open(390, "th", own);
      try { await go(p, pA); const o = String(await p.evaluate(`[...document.querySelectorAll('[data-testid="trips-agent-media-toggle"]')].filter((b) => b.scrollWidth > b.clientWidth + 1 || b.getBoundingClientRect().right > window.innerWidth).length`)); if (o !== "0") bad.push(`ปุ่มซ่อนล้น ${o}`); } finally { await p.close(); }
    }
    // ต้นแบบ + ภาพคู่ (ต้นแบบ | ของจริง)
    for (const w of [390, 1440]) {
      await shot(`proto-agent-links-th-${w}`, `/agent/${f.SA}/links`, w, "th", agentCk("own"));
      await shot(`proto-shop-links-th-${w}`, links, w, "th", own);
      for (const [pair, a, b] of [[`pair-agent-${w}`, `proto-agent-links-th-${w}`, `agent-items-th-${w}`], [`pair-shop-${w}`, `proto-shop-links-th-${w}`, `shop-items-th-${w}`]] as const) {
        execFileSync("python3", ["-c", "import sys\nfrom PIL import Image\na,b=Image.open(sys.argv[1]),Image.open(sys.argv[2])\nh=max(a.height,b.height)\nc=Image.new('RGB',(a.width+b.width+24,h),(200,200,200))\nc.paste(a,(0,0));c.paste(b,(a.width+24,0))\nc.save(sys.argv[3])", join(SHOTS, `${a}.png`), join(SHOTS, `${b}.png`), join(SHOTS, "pairs", `${pair}.png`)]);
      }
    }
    eq([...bad, ...errs], [], "ปัญหาที่พบ");
  });

  exitCode = cks.some((c) => c.res === "FAIL") ? 1 : 0;
} catch (e) {
  cks.push({ id: "FATAL", res: "FAIL", why: errMsg(e) }); console.log(`  ❌ FATAL ${errMsg(e)}`); exitCode = 1;
} finally {
  try { await (browser?.close as (() => Promise<void>) | undefined)?.call(browser); } catch { /* */ }
  try { proxy?.close(); } catch { /* */ }
  if (fx) await dropPortalFixture().catch(() => undefined);
  await pool?.end().catch(() => undefined);
}
const by = (r: Res) => cks.filter((c) => c.res === r).map((c) => c.id);
const groups: Record<string, string> = {};
for (const c of cks) { const g = c.id.replace(/-\d+$/, ""); const [p0, t0] = (groups[g] ?? "0/0").split("/").map(Number); groups[g] = `${(p0 ?? 0) + (c.res === "PASS" ? 1 : 0)}/${(t0 ?? 0) + 1}`; }
console.log(`\n===== QC TRIPS A2.4 รอบ a · คลังสื่อการขาย =====\nผ่าน ${by("PASS").length}/${cks.length} · พัง ${by("FAIL").length} · ข้าม ${by("SKIP").length}${BASE_URL ? "" : " (ไม่มี --base — H ไม่นับ)"}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ suite: LABEL, base: BASE_URL || null, total: cks.length, passed: by("PASS").length, failed: by("FAIL"), skipped: by("SKIP"), groups })}`);
process.exit(exitCode);
