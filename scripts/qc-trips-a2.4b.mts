// QC — TRIPS A2.4b · คีย์ API ของเอเจนซี่ + จุดอ่าน 5 จุด (`/api/v1/agent/{shop}/…` อ่านอย่างเดียว) + บริการออก/รายการ/เพิกถอนคีย์ + สวิตช์ `agency.api.enabled` (ค่าเริ่มปิด)
// oracle ของผู้เขียนข้อสอบ (รอบ 0 · เขียนก่อนสร้าง) — ผู้สร้างห้ามแก้ไฟล์นี้ (แย้ง = wo-notes · ORACLE-EDIT เฉพาะผู้คุม/ผู้เขียนข้อสอบตามมติ)
// ใบ: ledger/trips-briefs/A2.4-current.md (รอบ b) · A2.4.md §3 §5 §8 · OQ280 (Q1–Q12 ค่าแนะนำ) · สัญญาที่ตรึง: ledger/wo-notes/trips-A2.4b-oracle.md
// ระดับเต็ม (TRIPS-PROCESS-LEAN §3 §9 ค): สิทธิ์ · แยกร้าน/บัญชี · ข้อมูลบุคคลออกนอกระบบ
// กลุ่ม: PC ตัวควบคุม · S ซอร์ส/การ import/ค่าตั้ง · I ออก/รายการ/เพิกถอนคีย์ (K1–K4) · V ประตูคีย์ (K5 K7–K10 K14) · E จุดอ่าน 5 จุด (K6 K11–K13 · ไม่เขียนฐาน)
// ผล: ✅ ผ่าน · 🚧 ยังไม่สร้าง (นับเป็นไม่ผ่าน · ไม่ throw ทั้งชุด) · ❌ พัง · ข้อ [ชั่วคราว] = provisional (เวลาตอบ)
// เรียก route handler ในโปรเซส (แบบ qc-account-api-core: GET(req, { params })) — ไม่ต้องมีเซิร์ฟเวอร์ · ไม่ใช้ --base
// ฟิกซ์เจอร์ = buildPortalFixture ของ qc-trips-a2.1b (ร้าน A/B · บัญชี X = acc.A (หน่วย uA เท่านั้น · ระดับ B) · บัญชีร้าน B · own/sal/acct)
//   + ของชุดนี้: หน่วยที่สองของร้าน A (สินค้า Z) · สินค้าซ่อน (DRAFT/ARCHIVED/Liveaboard THB+USD) · สินค้าเติม 22 ตัว (แบ่งหน้า) · บัญชี Y (ตัวตนที่สอง · ทุกหน่วย · บัตรคอมฯ 25% · โควตา)
//   · บัญชี W (ตัวตนที่สาม · ระดับ C · สวิตช์รายระดับ) · ADMIN 3 คนของ X · ผู้เดินทาง (PII) · สื่อ — อีเมล `trips-a21b-a24b-*` ตัวตน `a21bqc*` ⇒ กวาดพร้อมฟิกซ์เจอร์ · ถัง `agency:api:<keyId>` ลบเอง
// รัน: bash scripts/iso.sh bash scripts/qc-trips.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-trips-a2.4b.mts
//
// ═══════════════ mutant ที่ข้อสอบตั้งใจจับ (≥ 12) ═══════════════
//  M1  หา keyHash ทั้งฐาน (ไม่จำกัดร้านของ slug) → V-5 (คีย์ร้าน A ใช้บน slug ร้าน B ได้)
//  M2  401 ต่างกันตามเหตุ (key_expired / ข้อความ / หัว) → V-3…V-13 (เทียบ denial แบบเคร่ง)
//  M3  ไม่ตรวจ revokedAt / ไม่ตรวจ expiresAt (หรือใช้นาฬิกาจากคำขอ) → V-6 V-7
//  M4  ตรวจบทบาทผู้สร้างแค่ตอนออกคีย์ (ไม่ตรวจซ้ำทุกคำขอ) · ไม่ดู member.active · ไม่ดู AgentUser.status → V-8 V-9 V-10
//  M5  ตรวจสถานะบัญชีแค่ SUSPENDED (ปล่อย CLOSED/PENDING) → V-11 V-12 V-13
//  M6  สวิตช์ค่าเริ่มเปิด / ไม่อ่านชั้นระดับ / ชั้นบัญชีไม่ทับระดับ → S-3 V-14 V-15 I-11
//  M7  ฉายผลด้วย spread (ส่ง leadName/passengers/shopContact/slotId/allotLeft/namesMissing …) → E-3 E-5 E-8 E-10 E-13 (ชุดคีย์เคร่ง + สแกนลึก)
//  M8  จุดอ่านไม่ซ่อน Liveaboard/DRAFT/สินค้านอกหน่วยของบัญชี (ส่งต่อบริการที่ว่างตรง ๆ) → E-6
//  M9  เพดานอัตราหลังเรียกบริการ / ไม่ใช่ต่อคีย์ / ไม่มี Retry-After → V-18
//  M10 เขียน lastUsedAt ทุกคำขอ (หรือไม่เขียนเลย) → V-20
//  M11 รับคุกกี้ session เป็นทางสำรอง / คุกกี้ทับขอบเขตของคีย์ → V-16 V-17
//  M12 เก็บ raw key / ใส่ raw ใน audit/ops → I-1 I-4
//  M13 เพดาน 5 คีย์นับคีย์ที่เพิกถอน/หมดอายุ (หรือไม่บังคับ) → I-7 I-10
//  M14 SALES/ACCOUNTING ออก/ดู/เพิกถอนคีย์ได้ · ด่านบทบาทหลังแตะ id → I-5
//  M15 เพิกถอนคีย์ของบัญชีอื่น/ร้านอื่นด้วย id → I-8
//  M16 เมธอดนอก GET ทำงานเหมือน GET / 404 / เขียนฐาน → E-15 E-17
//  M17 ส่งพารามิเตอร์แปลก (q/limit) ต่อเข้าบริการ (ค้นชื่อลูกค้าได้) → E-7 E-11
//  M18 route import ประตูพอร์ทัล/agent-web/next/headers → S-1 S-2
//
// ═══════════════ สัญญาย่อ (ฉบับเต็ม ledger/wo-notes/trips-A2.4b-oracle.md) ═══════════════
// SN-1 ตัวห่อ (platform/agent-auth.ts · บล็อกต่อท้าย · ประตู session เดิม · ไม่ผ่าน = NOT_FOUND รูปประตู):
//   portalApiKeys(token, { shopSlug }) → { ok:true, enabled, max:5, keys:[{ id, name, last4, createdAt, expiresAt, lastUsedAt, revoked }] }
//   portalCreateApiKey(token, { shopSlug, name, ttlDays?: 90|365, formKey }) → { ok:true, id, rawKey, … ⊆ {name,last4,expiresAt,createdAt} }
//   portalRevokeApiKey(token, { shopSlug, id }) → { ok:true, … } (ซ้ำ = ok) · บทบาทอื่นนอก OWNER/ADMIN = FORBIDDEN ก่อนแตะ id · สวิตช์ปิด: รายการ enabled:false · สร้างไม่ได้ · เพิกถอนได้
// SN-2 คีย์ `shark_ag_` + 43 ตัว [A-Za-z0-9_-] · keyHash = sha256(rawKey ทั้งสตริง) hex · last4 = 4 ตัวท้าย · scopes ["read"] · ≤ 5 active (ไม่เพิกถอน ∧ ยังไม่หมดอายุ) → BAD_STATE
// SN-3 route `src/app/api/v1/agent/[shop]/[...path]/route.ts` (params { shop, path[] }) · GET เท่านั้น · POST/PUT/PATCH/DELETE = 405 method_not_allowed + Allow: GET
//   ซอง api/respond.ts · 401 unauthorized รูปเดียว (เทียบ: สถานะ + ทุกหัวยกเว้น x-request-id + body ยกเว้น requestId) · 400 validation · 404 not_found · 429 rate_limited + Retry-After
// SN-4 จุดอ่าน (data = รายการอนุญาตเคร่ง):
//   /products?cursor → data: [{ id, type, title{th,en}, requestFirst }] + nextCursor (ระดับบน)
//   /products/{id}/availability?from&to&date? (≤ 14 วัน · date ค่าเริ่ม from) → data: { tz, slots:[{ departureId, date, time, status, seatsLeft, requestFirst, price }] }
//        price = { collectFromCustomerSatang, remitToShopSatang, agentEarnsSatang } | null (เฉพาะรอบของ date) · status = saleBlock ?? "OPEN"
//   /bookings?status&from&to&cursor → data: [{ code, agentRef, productTitle{th,en}, travelDate, time, pax, status, holdExpiresAt }] + nextCursor
//   /bookings/{code} → data: { …8 ช่องข้างบน, lines:[{ paxType, qty }], remitSatang, commissionSatang, payMethod }
//   /media?productId → data: [{ id, title{th,en}, caption{th,en}, kind, url, bytes, product:{ id, title{th,en} } | null }]
//   พารามิเตอร์นอกรายการ ⇒ 400 · สินค้าที่บัญชีมองไม่เห็นในแค็ตตาล็อก (Liveaboard/สกุลอื่น/DRAFT/ARCHIVED/หน่วยอื่น/ร้านอื่น) ⇒ 404
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash, randomBytes } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import pg from "pg";
import { loadTripsQcEnv } from "./trips-qc-env.mjs";
import { buildPortalFixture, dropPortalFixture, type PortalFixture } from "./qc-trips-a2.1b.mjs";

const LABEL = "qc-trips-a2.4b";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
loadTripsQcEnv(LABEL);
if (process.env.CI) { console.error(`🔴 ${LABEL}: ห้าม export CI (with-gate-lock ข้าม flock)`); process.exit(4); }
if (process.env.APP_ENV === "production" || process.env.VERCEL_ENV === "production") { console.error(`🔴 ${LABEL}: APP_ENV=production`); process.exit(4); }
pg.defaults.parseInputDatesAsUTC = true;
(globalThis as unknown as Record<string, unknown>).AsyncLocalStorage ??= (await import("node:async_hooks")).AsyncLocalStorage;

type Rec = Record<string, unknown>;
type AnyFn = (...a: unknown[]) => Promise<unknown>;
// ═══════════════ harness ═══════════════
type Res = "PASS" | "FAIL" | "NOTBUILT";
const cks: { id: string; res: Res; why: string }[] = [];
class AssertFail extends Error {}
class NotBuilt extends Error {}
const PROVISIONAL: string[] = [];
const INFO: string[] = [];
const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e)).replace(/\s+/g, " ").slice(0, 300);
const fmt = (v: unknown): string => { try { return (JSON.stringify(v, (_k, x) => (typeof x === "bigint" ? `${x}n` : x)) ?? String(v)).slice(0, 320); } catch { return String(v); } };
function ok(cond: unknown, why: string): asserts cond { if (!cond) throw new AssertFail(why); }
const eq = (act: unknown, exp: unknown, what: string): void => { if (!isDeepStrictEqual(act, exp)) throw new AssertFail(`${what}: ได้ ${fmt(act)} ต้องเป็น ${fmt(exp)}`); };
const record = (id: string, name: string, res: Res, why: string) => {
  cks.push({ id, res, why });
  console.log(`  ${res === "PASS" ? "✅" : res === "FAIL" ? "❌" : "🚧"} [${id}] ${name}${res !== "PASS" && why ? ` — ${res === "NOTBUILT" ? "ยังไม่สร้าง: " : ""}${why}` : ""}`);
};
const st = async (id: string, name: string, fn: () => unknown | Promise<unknown>) => {
  if (/\[ชั่วคราว/.test(name)) PROVISIONAL.push(id);
  try { await fn(); record(id, name, "PASS", ""); } catch (e) {
    if (e instanceof NotBuilt) record(id, name, "NOTBUILT", e.message);
    else record(id, name, "FAIL", e instanceof AssertFail ? e.message : `throw: ${errMsg(e)}`);
  }
};
const section = (g: string, title: string) => console.log(`\n── ${g}: ${title} ──`);
const asRec = (v: unknown): Rec | null => (v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Rec) : null);
const R = (v: unknown): Rec => asRec(v) ?? {};
const A = (v: unknown): Rec[] => (Array.isArray(v) ? v.map((x) => asRec(x) ?? {}) : []);
const tryImport = async (spec: string): Promise<{ mod: Rec | null; err: string }> => { try { return { mod: asRec(await import(spec)), err: "" }; } catch (e) { return { mod: null, err: errMsg(e) }; } };
const hex = (n = 6) => randomBytes(n).toString("hex");
const STAMP = `${Date.now().toString(36)}${hex(2)}`;
const rid = (p: string) => `a24bqc${p}${Date.now().toString(36)}${hex(3)}`.toLowerCase();
const HOUR = 3_600_000, DAY = 86_400_000;
const sha256 = (s: string) => createHash("sha256").update(s, "utf8").digest("hex");
const KEY_RE = /^shark_ag_[A-Za-z0-9_-]{43}$/;
const KEY_ANY = /shark_ag_[A-Za-z0-9_-]{20,}/;
const fakeKey = () => `shark_ag_${randomBytes(32).toString("base64url")}`;
const formKey = () => randomBytes(24).toString("base64url").replace(/[^A-Za-z0-9]/g, "x").slice(0, 22);
const num = (v: unknown): number => (typeof v === "bigint" ? Number(v) : typeof v === "number" ? v : typeof v === "string" && /^-?\d+$/.test(v) ? Number(v) : NaN);
const ymdBkk = (ms: number) => new Date(ms + 7 * HOUR).toISOString().slice(0, 10);
const addDays = (ymd: string, n: number) => new Date(Date.parse(`${ymd}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
const read = (rel: string) => (existsSync(join(ROOT, rel)) ? readFileSync(join(ROOT, rel), "utf8") : "");
const strip = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`\\])\/\/[^\n]*/g, "$1");
const sortedKeys = (o: unknown) => Object.keys(R(o)).sort();
const keysAre = (o: unknown, want: string[], what: string) => eq(sortedKeys(o), [...want].sort(), `ชุดคีย์ ${what}`);

// ═══════════════ pg + พูลแอปที่นับคิวรีได้ (แบบ qc-trips-a2.3a) ═══════════════
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 8 });
pool.on("error", () => undefined);
const q = async <T extends pg.QueryResultRow = Rec>(sql: string, params: unknown[] = []) => (await pool.query<T>(sql, params)).rows;
const QLOG: string[] = [];
let QLOGGING = false;
let APP_POOL_ERR = "";
const appPool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 12 });
appPool.on("error", () => undefined);
appPool.on("connect", (client: pg.PoolClient) => {
  const cl = client as unknown as Rec; const orig = (cl.query as (...a: unknown[]) => unknown).bind(client);
  cl.query = (...a: unknown[]) => { if (QLOGGING) { const x = a[0]; QLOG.push(typeof x === "string" ? x : String(R(x).text ?? "")); } return orig(...a); };
});
async function presetAppPrisma(): Promise<void> {
  try {
    const g = globalThis as unknown as { prisma?: unknown };
    if (g.prisma) { APP_POOL_ERR = "มี prisma อยู่ก่อนแล้ว"; return; }
    const PCm = (await import("@prisma/client")) as unknown as Rec, AD = (await import("@prisma/adapter-pg")) as unknown as Rec;
    const adapter = new (AD.PrismaPg as new (p: unknown) => Rec)(appPool);
    g.prisma = new (PCm.PrismaClient as new (o: unknown) => unknown)({ adapter, transactionOptions: { timeout: 60_000, maxWait: 10_000 } });
  } catch (e) { APP_POOL_ERR = errMsg(e); }
}
const qcount = async <T,>(f: () => Promise<T>): Promise<{ r: T; n: number; log: string[] }> => {
  QLOG.length = 0; QLOGGING = true; let r: T; try { r = await f(); } finally { QLOGGING = false; } return { r, n: QLOG.length, log: [...QLOG] };
};
type ColRow = { column_name: string; data_type: string; is_nullable: string; column_default: string | null };
const colCache = new Map<string, ColRow[]>();
async function ins(table: string, vals: Rec): Promise<string> {
  let cs = colCache.get(table);
  if (!cs) { cs = await q<ColRow>(`SELECT column_name, data_type, is_nullable, column_default FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = $1`, [table]); colCache.set(table, cs); }
  if (!cs.length) throw new AssertFail(`ไม่มีตาราง ${table}`);
  const v: Rec = { ...vals }; const names = new Set(cs.map((c) => c.column_name));
  for (const k of Object.keys(v)) if (!names.has(k)) delete v[k];
  for (const c of cs) {
    if (c.column_name in v || c.is_nullable === "YES" || c.column_default !== null) continue;
    const t = c.data_type;
    if (c.column_name === "id") { v.id = rid("id"); continue; }
    if (c.column_name === "updatedAt" || c.column_name === "createdAt") { v[c.column_name] = new Date(); continue; }
    v[c.column_name] = t === "text" ? `qc${hex(4)}` : ["integer", "bigint", "numeric", "smallint"].includes(t) ? 0 : t === "boolean" ? false : t === "jsonb" || t === "json" ? "{}" : t.startsWith("timestamp") ? new Date() : t === "ARRAY" ? [] : null;
  }
  const keys = Object.keys(v);
  await pool.query(`INSERT INTO "${table}" (${keys.map((k) => `"${k}"`).join(", ")}) VALUES (${keys.map((_, i) => `$${i + 1}`).join(", ")})`,
    keys.map((k) => { const x = v[k]; return x !== null && typeof x === "object" && !(x instanceof Date) && !Array.isArray(x) ? JSON.stringify(x) : x; }));
  return String(v.id ?? "");
}

// ═══════════════ route ในโปรเซส ═══════════════
const ROUTE_FILE = "src/app/api/v1/agent/[shop]/[...path]/route.ts";
const API_FILE = "src/lib/platform/agent-api.ts";
const SVC_FILE = "src/lib/modules/agency/api-keys.ts";
type RouteFn = (req: Request, ctx: { params: Promise<{ shop: string; path: string[] }> }) => Promise<Response>;
let ROUTE: Rec | null = null;
async function route(): Promise<Rec> {
  if (ROUTE) return ROUTE;
  if (!existsSync(join(ROOT, ROUTE_FILE))) throw new NotBuilt(`ไม่มี ${ROUTE_FILE}`);
  const m = await tryImport("@/app/api/v1/agent/[shop]/[...path]/route");
  if (!m.mod) throw new AssertFail(`import route: ${m.err}`);
  ROUTE = m.mod; return m.mod;
}
type Hit = { status: number; headers: Headers; text: string; json: Rec; ms: number };
type HitOpts = { key?: string; auth?: string | null; cookie?: string; headers?: Record<string, string> };
async function hit(method: string, shop: string, segs: string[], query = "", o: HitOpts = {}): Promise<Hit> {
  const m = await route();
  const fn = m[method] as RouteFn | undefined;
  if (typeof fn !== "function") throw new NotBuilt(`route ไม่มี ${method}`);
  const h: Record<string, string> = { ...(o.headers ?? {}) };
  if (o.auth !== undefined && o.auth !== null) h.authorization = o.auth;
  else if (o.key) h.authorization = `Bearer ${o.key}`;
  if (o.cookie) h.cookie = o.cookie;
  const url = `http://127.0.0.1/api/v1/agent/${encodeURIComponent(shop)}/${segs.map(encodeURIComponent).join("/")}${query ? `?${query}` : ""}`;
  const t0 = performance.now();
  const res = await fn(new Request(url, { method, headers: h }), { params: Promise.resolve({ shop, path: segs }) });
  const text = await res.text();
  const ms = performance.now() - t0;
  let json: Rec = {};
  try { json = R(JSON.parse(text)); } catch { /* */ }
  return { status: res.status, headers: res.headers, text, json, ms };
}
const GET = (key: string | undefined, shop: string, p: string, o: HitOpts = {}) => { const [path, qs = ""] = p.split("?"); return hit("GET", shop, path.split("/").filter(Boolean), qs, { ...o, ...(key ? { key } : {}) }); };
/** รูปของการปฏิเสธ: สถานะ + ทุกหัวยกเว้น x-request-id + body ยกเว้น requestId (requestId สุ่มต่อคำตอบ) */
const denial = (h: Hit): Rec => {
  const heads = [...h.headers.entries()].map(([k, v]) => [k.toLowerCase(), v] as const).filter(([k]) => k !== "x-request-id").sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  const body = { ...h.json }; delete body.requestId;
  return { status: h.status, heads, body, bodyLenSansId: h.text.length - String(h.json.requestId ?? "").length };
};
const codeOf = (h: Hit) => String(R(h.json.error).code ?? "");
const okHit = (h: Hit, what: string) => ok(h.status === 200, `${what}: ${h.status} ${h.text.slice(0, 200)}`);

// ═══════════════ สแกนลึก ═══════════════
const FORBID_KEY = /^(tenantId|agentAccountId|agentUserId|memberId|identityId|unitId|unitIds|policySnapshot|priceTrace|cost\w*|keyHash|bookingId|holdId|slotId|leadName|lead|passengers|shopContact|booker|bookerName|phone|email|fullName|publicLeft|allotLeft|fields|partyId|createdByAgentUserId|secret\w*)$/i;
function forbiddenIn(v: unknown, path = "", out: string[] = []): string[] {
  if (Array.isArray(v)) v.forEach((x, i) => forbiddenIn(x, `${path}[${i}]`, out));
  else if (v !== null && typeof v === "object") for (const [k, x] of Object.entries(v as Rec)) { if (FORBID_KEY.test(k)) out.push(`${path}.${k}`); forbiddenIn(x, `${path}.${k}`, out); }
  return out;
}

// ═══════════════ สถานะของชุด ═══════════════
let fx: PortalFixture | null = null;
let exitCode = 1;
const keyIds = new Set<string>();
let tenantsForCleanup: string[] = [];

try {
  await presetAppPrisma();
  fx = await buildPortalFixture();
  const f = fx;
  const SA = f.SA, SB = f.SB, tA = f.tA, tB = f.tB, uA = f.uA;
  tenantsForCleanup = [tA, tB];
  const AU = R(await import("@/lib/platform/agent-auth" as string));
  const SET = R(await import("@/lib/core/settings" as string));
  const MED = R(await import("@/lib/modules/agency/media" as string));
  const T0 = new Date();

  // ── ผู้คนและบัญชีของฟิกซ์เจอร์ ──
  const accX = f.acc.A, accXB = f.acc.B;
  const memberOf = async (acc: string, role: string) => R((await q(`SELECT id, "agentUserId" FROM "AgentAccountMember" WHERE "agentAccountId" = $1 AND role = $2 ORDER BY "createdAt" LIMIT 1`, [acc, role]))[0]);
  const ownX = await memberOf(accX, "OWNER"), salX = await memberOf(accX, "SALES"), acctX = await memberOf(accX, "ACCOUNTING");
  const idnX = String(R((await q(`SELECT "identityId" FROM "AgentAccount" WHERE id = $1`, [accX]))[0]).identityId ?? "");
  const shopOwner = async (t: string) => String(R((await q(`SELECT "userId" FROM "Membership" WHERE "tenantId" = $1 AND role = 'OWNER' LIMIT 1`, [t]))[0]).userId ?? "");
  const ownerA = await shopOwner(tA), ownerB = await shopOwner(tB);
  const uB = String(R((await q(`SELECT id FROM "BusinessUnit" WHERE "tenantId" = $1 LIMIT 1`, [tB]))[0]).id ?? "");
  const tiers: Record<string, string> = {};
  for (const r of await q(`SELECT id, code FROM "AgentTier" WHERE "tenantId" = $1`, [tA])) tiers[String(r.code)] = String(r.id);
  const actorOf = (t: string) => ({ role: "OWNER", unitAccess: ["*"], permissions: {}, userId: t === tA ? ownerA : ownerB });
  const setV = async (t: string, changes: Rec[]): Promise<Rec> => R(await (SET.setSettings as AnyFn)(actorOf(t), { tenantId: t }, changes, { ackLegalWarn: true }));
  const DEF = (SET.getDef as (k: string) => unknown)("agency.api.enabled");
  let SWITCH_ERR = DEF ? "" : "ยังไม่มีค่าตั้ง agency.api.enabled";
  const needSwitch = () => { if (SWITCH_ERR) throw new NotBuilt(SWITCH_ERR); };
  const setSwitch = async (t: string, scope: "AGENT" | "AGENT_TIER", scopeId: string, value: boolean): Promise<void> => {
    needSwitch();
    const r = await setV(t, [{ key: "agency.api.enabled", scope, scopeId, value }]);
    if (r.ok !== true) throw new AssertFail(`setSettings agency.api.enabled ${scope}: ${fmt(r)}`);
  };

  // ── ล็อกอินผู้ใช้เอเจนซี่ (แบบฟิกซ์เจอร์ a2.1b) ──
  const mails: { to: string; code: string }[] = [];
  const deps = { sendAgentMail: async (m: unknown) => { const r = R(m); mails.push({ to: String(r.to ?? ""), code: typeof r.code === "string" ? r.code : "" }); }, rateLimit: async () => ({ ok: true, count: 1 }) };
  const b = () => randomBytes(1)[0];
  const lmeta = () => ({ clientKey: `qc-${hex(6)}`, ip: `10.${b()}.${b()}.${b()}`, userAgent: "qca24b", deps });
  const mkUser = async (identityId: string, tag: string, role: string): Promise<{ userId: string; token: string }> => {
    const userId = rid("agu"); const email = `trips-a21b-a24b-${tag}-${STAMP}@example.test`.toLowerCase();
    await ins("AgentUser", { id: userId, identityId, displayName: `qc ${tag}`, role, status: "ACTIVE" });
    await ins("AgentLogin", { id: rid("lg"), agentUserId: userId, kind: "EMAIL", providerId: "email", subject: email, verifiedAt: new Date() });
    const r1 = R(await (AU.requestAgentLoginCode as AnyFn)({ email }, lmeta())); if (r1.ok !== true) throw new Error(`ขอรหัส ${fmt(r1)}`);
    const code = [...mails].reverse().find((m) => m.to === email)?.code;
    const r2 = R(await (AU.verifyAgentLoginCode as AnyFn)({ email, codeId: r1.codeId, code }, lmeta())); if (r2.ok !== true) throw new Error(`ยืนยันรหัส ${fmt(r2)}`);
    return { userId, token: String(r2.token) };
  };
  const addMember = (t: string, acc: string, userId: string, role: string) => ins("AgentAccountMember", { id: rid("mem"), tenantId: t, agentAccountId: acc, agentUserId: userId, role, active: true, addedByAgentUserId: userId });
  const AL = "23456789ABCDEFGHJKMNPQRSTVWXYZ";
  const mkIdentity = async (name: string) => { const id = rid("idn"); await ins("AgentIdentity", { id, displayName: `a21bqc ${name}`, publicCode: `AG-${Array.from(randomBytes(6)).map((x) => AL[x % AL.length]).join("")}`, status: "ACTIVE" }); return id; };
  const mkAccount = async (k: string, identityId: string, tierId: string | null, unitIds: string[]) => {
    const acc = rid(`acc${k}`);
    await ins("AgentAccount", { id: acc, tenantId: tA, identityId, kind: "AGENT", code: `Q${k}${hex(2)}`.toUpperCase().slice(0, 20), status: "ACTIVE", tierId, partyId: rid("party"), unitIds, legalName: `a21bqc บจก. ${k}`, payeeType: "TH_JURISTIC", country: "TH", vatRegistered: false, approvedAt: new Date() });
    await ins("AgentBalance", { agentAccountId: acc, tenantId: tA });
    return acc;
  };
  const tok: Record<string, string> = { own: f.tok.own, sal: f.tok.sal, acct: f.tok.acct };
  const uid: Record<string, string> = { own: String(ownX.agentUserId), sal: String(salX.agentUserId), acct: String(acctX.agentUserId) };
  for (const tag of ["adm1", "adm2", "adm3"]) { const u = await mkUser(idnX, tag, "ADMIN"); await addMember(tA, accX, u.userId, "ADMIN"); tok[tag] = u.token; uid[tag] = u.userId; }
  // บัญชี Y (ตัวตนที่สอง · ทุกหน่วย · ระดับ A · บัตรคอมฯ 25% บนสินค้า R · โควตา 2 ที่บน R5)
  const idnY = await mkIdentity("Y");
  const accY = await mkAccount("Y", idnY, tiers.A ?? null, []);
  { const u = await mkUser(idnY, "yown", "OWNER"); await addMember(tA, accY, u.userId, "OWNER"); tok.yown = u.token; uid.yown = u.userId; }
  // บัญชี W (ตัวตนที่สาม · ระดับ C · ไม่มีสวิตช์รายบัญชี)
  const idnW = await mkIdentity("W");
  const accW = await mkAccount("W", idnW, tiers.C ?? null, [uA]);
  { const u = await mkUser(idnW, "wown", "OWNER"); await addMember(tA, accW, u.userId, "OWNER"); tok.wown = u.token; uid.wown = u.userId; }
  { const r = await setV(tA, [{ key: "agency.money.paymentMethod", scope: "AGENT", scopeId: accY, value: "CREDIT" }, { key: "agency.money.creditLimit", scope: "AGENT", scopeId: accY, value: 30_000_000 }]); if (r.ok !== true) throw new Error(`credit Y ${fmt(r)}`); }
  const cardY = await ins("AgentRateCard", { id: rid("card"), tenantId: tA, ownerKind: "AGENT", tierId: null, agentAccountId: accY, name: `qc Y ${hex(2)}`, status: "ACTIVE", validFrom: "2026-01-01", validTo: null, version: 1, priority: 0 });
  await ins("AgentRate", { id: rid("rate"), tenantId: tA, rateCardId: cardY, productKind: "TRIP", productId: f.prod.R.id, optionId: null, paxTypeId: null, cabinTypeId: null, currency: "THB", priority: 0, active: true, mode: "COMMISSION_PCT", valueBp: 2500, valueMinor: null });
  await ins("AgentAllotment", { id: rid("alt"), tenantId: tA, agentAccountId: accY, productKind: "TRIP", slotId: f.dep.R5, unitId: uA, productId: f.prod.R.id, slotDate: f.dates.d5, qty: 2, used: 0, held: 0, returnedToPublic: 0, releaseAt: new Date(Date.parse(`${f.dates.d5}T00:00:00+07:00`) - DAY) });

  // ── สินค้า: หน่วยที่สอง (Z) · ซ่อน · เติม ──
  const uA2 = rid("ua2");
  await ins("BusinessUnit", { id: uA2, tenantId: tA, type: "TRIPS", status: "ACTIVE", name: "ทริป a2", slug: `trips-a21b-ua2-${STAMP}`, settings: { timezone: "Asia/Bangkok" } });
  const BKK = (ymd: string, hm: string) => new Date(`${ymd}T${hm}:00+07:00`);
  const mkProduct = async (k: string, unitId: string, o: { type?: string; status?: string; currency?: string; title?: { th: string; en: string }; priced?: boolean; depDate?: string } = {}) => {
    const id = rid(`p${k}`);
    await ins("TripProduct", { id, tenantId: tA, unitId, slug: `a24bqc-${k}-${hex(3)}`.toLowerCase(), productType: o.type ?? "TOUR", sourceKind: "OWN", status: o.status ?? "ACTIVE", title: o.title ?? { th: `สินค้า ${k}`, en: `Product ${k}` }, body: {}, currency: o.currency ?? "THB", deepDive: false, crossBorder: false, publishedAt: new Date("2026-10-01T00:00:00Z") });
    if (o.priced || o.depDate) {
      const opt = rid(`o${k}`);
      await ins("TripOption", { id: opt, tenantId: tA, unitId, productId: id, name: { th: "ร่วมกลุ่ม", en: "Join-in" }, durationMin: 480, sortOrder: 1, active: true });
      const pt = await ins("TripPaxType", { id: rid("pt"), tenantId: tA, unitId, productId: id, code: "ADULT", label: { th: "ผู้ใหญ่", en: "Adult" }, ageMin: 12, ageMax: null, countsCapacity: true, active: true, sortOrder: 0 });
      await ins("TripPrice", { id: rid("pr"), tenantId: tA, unitId, productId: id, optionId: null, paxTypeId: pt, cabinTypeId: null, seasonId: null, departureId: null, currency: o.currency ?? "THB", amountMinor: 200_000, weekdayMask: null, priority: 0 });
      if (o.depDate) {
        const startsAt = BKK(o.depDate, "09:00");
        await ins("TripDeparture", { id: rid("d"), tenantId: tA, unitId, productId: id, optionId: opt, scheduleId: null, localDate: o.depDate, startsAt, endsAt: new Date(startsAt.getTime() + 8 * HOUR), status: "OPEN", capacity: 20, sold: 0, held: 0, reserved: 0, minPax: null, cutoffAt: startsAt, version: 0 });
      }
    }
    return id;
  };
  const P = {
    Z: await mkProduct("z", uA2, { title: { th: "เกาะเฮหน่วยสอง", en: "Coral unit two" }, depDate: f.dates.d4 }),
    DRAFT: await mkProduct("draft", uA, { status: "DRAFT", depDate: f.dates.d4 }),
    ARCH: await mkProduct("arch", uA, { status: "ARCHIVED", depDate: f.dates.d4 }),
    LVB: await mkProduct("lvb", uA, { type: "LIVEABOARD", depDate: f.dates.d4 }),
    LVBU: await mkProduct("lvbu", uA, { type: "LIVEABOARD", currency: "USD" }),
  };
  const fillers: string[] = [];
  for (let i = 0; i < 22; i++) fillers.push(await mkProduct(`f${i}`, uA, { title: { th: `เติม ${i}`, en: `Filler ${i}` } }));
  const hiddenX = [P.Z, P.DRAFT, P.ARCH, P.LVB, P.LVBU, f.prod.B.id];

  // ── การจองของ Y (ผ่านบริการพอร์ทัลเดิม) · PII ผู้เดินทางบนการจองของ X ──
  const pbook = async (tag: string, dep: string, ptId: string, qty: number) => {
    const qv = R(await (AU.portalQuote as AnyFn)(tok[tag], { shopSlug: SA, departureId: dep, pax: [{ paxTypeId: ptId, qty }] }));
    if (qv.ok !== true) throw new Error(`portalQuote ${tag} ${fmt(qv)}`);
    const r = R(await (AU.portalBook as AnyFn)(tok[tag], { shopSlug: SA, departureId: dep, pax: [{ paxTypeId: ptId, qty }], booker: { name: "Yuki Tanaka", phone: "+81900001111" }, agentRef: "YREF-1", expectedRemitSatang: qv.expectedRemitSatang, formKey: formKey() }));
    if (r.ok !== true) throw new Error(`portalBook ${tag} ${fmt(r)}`);
    return String(r.bookingId);
  };
  const bookY = await pbook("yown", f.dep.R6, f.prod.R.pt.ADULT, 1);
  const codeOfBooking = async (id: string) => String(R((await q(`SELECT code FROM "TripBooking" WHERE id = $1`, [id]))[0]).code ?? "");
  const codeX0 = await codeOfBooking(f.bookings[0]), codeX1 = await codeOfBooking(f.bookings[1]), codeY = await codeOfBooking(bookY);
  const PII = { name: "Kanokwan Srisuk", phone: "0899991234", booker: "Jonas Weber", bookerPhone: "+49151000220", yBooker: "Yuki Tanaka", yPhone: "+81900001111" };
  await ins("TripPassenger", { id: rid("px"), tenantId: tA, unitId: uA, bookingId: f.bookings[0], fullName: PII.name, phone: PII.phone, answers: {}, formStatus: "SUBMITTED", docLast4: "4321", isMinor: false });
  // ร้าน B มีการจอง 1 รายการของบัญชีร้าน B (own เป็นเจ้าของทั้งสองร้าน)
  let codeB = "";
  try {
    const qv = R(await (AU.portalQuote as AnyFn)(tok.own, { shopSlug: SB, departureId: f.dep.B2, pax: [{ paxTypeId: f.prod.B.pt.ADULT, qty: 1 }] }));
    const r = R(await (AU.portalBook as AnyFn)(tok.own, { shopSlug: SB, departureId: f.dep.B2, pax: [{ paxTypeId: f.prod.B.pt.ADULT, qty: 1 }], booker: { name: "B Booker" }, expectedRemitSatang: qv.expectedRemitSatang, formKey: formKey() }));
    if (r.ok === true) codeB = await codeOfBooking(String(r.bookingId)); else INFO.push(`จองร้าน B ไม่ได้: ${fmt(r)}`);
  } catch (e) { INFO.push(`จองร้าน B: ${errMsg(e)}`); }

  // ── สื่อ (ที่เก็บจำลอง) ──
  const storage = { put: async () => undefined, del: async () => 200, purge: async () => undefined };
  const PNG = new Uint8Array(Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64"));
  const ctxA = { tenantId: tA, actorUserId: ownerA }, ctxB = { tenantId: tB, actorUserId: ownerB };
  const addMedia = async (ctx: Rec, input: Rec) => { const r = R(await (MED.addAgentMedia as AnyFn)(ctx, { ...input, file: { contentType: "image/png", data: PNG } }, { storage })); if (r.ok !== true) throw new Error(`addAgentMedia ${fmt(r)}`); return String(r.id); };
  const MEDIA = {
    G: await addMedia(ctxA, { unitId: uA, titleTh: "สื่อทั่วไป a24b", captionTh: "คำบรรยาย" }),
    R: await addMedia(ctxA, { unitId: uA, productId: f.prod.R.id, titleTh: "สื่อราชา a24b", titleEn: "Racha media" }),
    Z: await addMedia(ctxA, { unitId: uA2, productId: P.Z, titleTh: "สื่อหน่วยสอง a24b" }),
    LVB: await addMedia(ctxA, { unitId: uA, productId: P.LVB, titleTh: "สื่อไลฟ์อะบอร์ด a24b" }),
    B: await addMedia(ctxB, { unitId: uB, titleTh: "สื่อร้านบี a24b" }),
  };

  // ── สวิตช์: X (ร้าน A) · บัญชีร้าน B · Y เปิดรายบัญชี · W ไม่ตั้ง (ค่าเริ่ม) ──
  if (!SWITCH_ERR) {
    for (const [t, acc] of [[tA, accX], [tB, accXB], [tA, accY]] as const) {
      const r = await setV(t, [{ key: "agency.api.enabled", scope: "AGENT", scopeId: acc, value: true }]);
      if (r.ok !== true) { SWITCH_ERR = `เปิดสวิตช์ไม่ได้: ${fmt(r)}`; break; }
    }
  }

  // ── ตัวช่วยบริการคีย์ ──
  const svcReady = () => typeof AU.portalCreateApiKey === "function" && typeof AU.portalApiKeys === "function" && typeof AU.portalRevokeApiKey === "function";
  const needSvc = () => { if (!svcReady()) throw new NotBuilt("agent-auth ยังไม่มี portalApiKeys/portalCreateApiKey/portalRevokeApiKey"); needSwitch(); };
  const create = async (tag: string, extra: Rec = {}, shop = SA): Promise<Rec> => { needSvc(); const r = R(await (AU.portalCreateApiKey as AnyFn)(tok[tag], { shopSlug: shop, name: `qc ${tag} ${hex(2)}`, formKey: formKey(), ...extra })); if (r.ok === true && typeof r.id === "string") keyIds.add(r.id); return r; };
  const list = async (tag: string, shop = SA): Promise<Rec> => { needSvc(); return R(await (AU.portalApiKeys as AnyFn)(tok[tag], { shopSlug: shop })); };
  const revoke = async (tag: string, id: string, shop = SA): Promise<Rec> => { needSvc(); return R(await (AU.portalRevokeApiKey as AnyFn)(tok[tag], { shopSlug: shop, id })); };
  const keyRow = async (id: string): Promise<Rec> => R((await q(`SELECT * FROM "AgentApiKey" WHERE id = $1`, [id]))[0]);
  const keyCount = async (acc: string) => num(R((await q(`SELECT count(*)::int AS n FROM "AgentApiKey" WHERE "agentAccountId" = $1`, [acc]))[0]).n);
  // คีย์ที่ใช้ร่วมกันระหว่างข้อ (ออกในกลุ่ม I · ข้อหลังที่ต้องใช้ ⇒ NOTBUILT ถ้ายังไม่มี)
  const K: Record<string, { id: string; raw: string }> = {};
  const needK = (...names: string[]) => { for (const n of names) if (!K[n]) throw new NotBuilt(`ยังไม่มีคีย์ ${n} (บริการออกคีย์ยังไม่พร้อม)`); };
  const mustCreate = async (name: string, tag: string, extra: Rec = {}, shop = SA) => {
    const r = await create(tag, extra, shop);
    ok(r.ok === true && typeof r.id === "string" && typeof r.rawKey === "string", `สร้างคีย์ ${name} (${tag}): ${fmt(r)}`);
    K[name] = { id: String(r.id), raw: String(r.rawKey) };
    return r;
  };

  // ── ลายนิ้วมือฐาน (ไม่เขียนฐานจากจุดอ่าน) ──
  const fingerprint = async (since: Date): Promise<string> => {
    const T = [tA, tB];
    const parts: string[] = [];
    for (const t of ["TripBooking", "TripHold", "TripPassenger", "TripDeparture", "AgentAccount", "AgentAccountMember", "AgentAllotment", "AgentMediaAsset", "FileAsset", "AuditLog", "OutboxEvent", "AgentLedgerEntry", "AgentRequest", "AgentBalance"]) {
      try { parts.push(`${t}:${String(R((await q(`SELECT md5(coalesce(string_agg(to_jsonb(x)::text, '|' ORDER BY x.id), '')) AS h FROM "${t}" x WHERE x."tenantId" = ANY($1::text[])`, [T]))[0]).h)}`); }
      catch { try { parts.push(`${t}:${String(R((await q(`SELECT md5(coalesce(string_agg(to_jsonb(x)::text, '|' ORDER BY to_jsonb(x)::text), '')) AS h FROM "${t}" x WHERE x."tenantId" = ANY($1::text[])`, [T]))[0]).h)}`); } catch (e) { parts.push(`${t}:ERR ${errMsg(e)}`); } }
    }
    parts.push(`K:${String(R((await q(`SELECT md5(coalesce(string_agg((to_jsonb(x) - 'lastUsedAt' - 'updatedAt')::text, '|' ORDER BY x.id), '')) AS h FROM "AgentApiKey" x WHERE x."tenantId" = ANY($1::text[])`, [T]))[0]).h)}`);
    parts.push(`S:${String(R((await q(`SELECT md5(coalesce(string_agg(to_jsonb(s)::text, '|' ORDER BY s.id), '')) AS h FROM "AgentSession" s WHERE s."agentUserId" = ANY($1::text[])`, [Object.values(uid)]))[0]).h)}`);
    parts.push(`OPS:${num(R((await q(`SELECT count(*)::int AS n FROM "OpsEvent" WHERE "createdAt" >= $1`, [since]))[0]).n)}`);
    return parts.join(" ");
  };

  // ═══════════════ PC ตัวควบคุม (เขียวก่อนมีงาน) ═══════════════
  section("PC", "ตัวควบคุมของข้อสอบ");
  await st("PC-1", "[db+pure] ตาราง AgentApiKey มีคอลัมน์ตามใบ (keyHash last4 scopes createdByAgentUserId lastUsedAt expiresAt revokedAt) · sha256 ของข้อสอบตรงเวกเตอร์มาตรฐาน · fakeKey ตรงรูป · พูลแอปนับคิวรีได้ (prisma ของแอปผ่านพูลนับ)", async () => {
    const cols = (await q<{ c: string }>(`SELECT column_name AS c FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = 'AgentApiKey'`)).map((r) => r.c);
    eq(["keyHash", "last4", "scopes", "createdByAgentUserId", "lastUsedAt", "expiresAt", "revokedAt", "tenantId", "agentAccountId", "name"].filter((c) => !cols.includes(c)), [], "คอลัมน์ขาด");
    eq(sha256("abc"), "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad", "sha256");
    ok(KEY_RE.test(fakeKey()) && !KEY_RE.test(`${fakeKey()}x`) && !KEY_RE.test("shark_ag_short"), "รูปคีย์");
    ok(!APP_POOL_ERR, `พูลแอป: ${APP_POOL_ERR}`);
    const DB = R(await import("@/lib/core/db" as string)); const c = await qcount(async () => (R(DB.prisma).$queryRawUnsafe as AnyFn)("SELECT 1"));
    ok(c.n >= 1, `นับคิวรีไม่ได้ (${c.n})`);
  });
  await st("PC-2", "[pure] ตัวเทียบ denial: ต่างแค่ requestId/x-request-id ⇒ เท่ากัน · ต่าง code/หัว/สถานะ ⇒ ไม่เท่า · ตัวสแกนจับคีย์ต้องห้ามซ้อนลึก (passengers ในอาร์เรย์ · tenantId ใต้ product) และไม่จับผลสะอาด", () => {
    const mk = (status: number, body: Rec, heads: Record<string, string>): Hit => { const h = new Headers(heads); return { status, headers: h, text: JSON.stringify(body), json: body, ms: 0 }; };
    const a = mk(401, { error: { code: "unauthorized", message_th: "x", message_en: "y" }, requestId: "req_0000000000000001" }, { "content-type": "application/json", "x-request-id": "req_0000000000000001" });
    const b2 = mk(401, { error: { code: "unauthorized", message_th: "x", message_en: "y" }, requestId: "req_0000000000000002" }, { "content-type": "application/json", "x-request-id": "req_0000000000000002" });
    const c = mk(401, { error: { code: "key_expired", message_th: "x", message_en: "y" }, requestId: "req_0000000000000003" }, { "content-type": "application/json", "x-request-id": "req_0000000000000003" });
    const d = mk(401, { error: { code: "unauthorized", message_th: "x", message_en: "y" }, requestId: "req_0000000000000004" }, { "content-type": "application/json", "x-request-id": "req_0000000000000004", "www-authenticate": "Bearer error=\"invalid_token\"" });
    eq([isDeepStrictEqual(denial(a), denial(b2)), isDeepStrictEqual(denial(a), denial(c)), isDeepStrictEqual(denial(a), denial(d))], [true, false, false], "denial");
    eq(forbiddenIn({ data: [{ code: "x", items: [{ passengers: [] }] }, { product: { id: "p", tenantId: "t" } }] }), [".data[0].items[0].passengers", ".data[1].product.tenantId"], "สแกน");
    eq(forbiddenIn({ data: [{ id: "p", title: { th: "a", en: "b" }, departureId: "d", code: "c", remitSatang: 1 }] }), [], "ผลสะอาด");
  });
  await st("PC-3", "[service] ฟิกซ์เจอร์ฝั่งพอร์ทัล (oracle ของความตรง): แค็ตตาล็อก own = 26 รายการ (R P Q N + เติม 22 · 2 หน้า) ไม่มีสินค้าซ่อน/Z · แค็ตตาล็อก Y มี Z · รายละเอียดการจอง X0 ของ own มีชื่อผู้เดินทาง PII (ตัวบวกของการสแกน) · การจองของ Y ไม่อยู่ในรายการของ X", async () => {
    const pages: Rec[] = []; let cur: string | null = null;
    do { const r = R(await (AU.portalCatalog as AnyFn)(tok.own, { shopSlug: SA, ...(cur ? { cursor: cur } : {}) })); ok(r.ok === true, fmt(r)); pages.push(...A(r.items)); cur = typeof r.nextCursor === "string" ? r.nextCursor : null; } while (cur);
    const ids = pages.map((x) => String(x.productId));
    eq([ids.length, hiddenX.filter((h) => ids.includes(h)), [f.prod.R.id, f.prod.P.id, f.prod.Q.id, f.prod.N.id, ...fillers].filter((x) => !ids.includes(x))], [26, [], []], "แค็ตตาล็อก own");
    const y = R(await (AU.portalCatalog as AnyFn)(tok.yown, { shopSlug: SA })); const y2 = y.nextCursor ? R(await (AU.portalCatalog as AnyFn)(tok.yown, { shopSlug: SA, cursor: y.nextCursor })) : { items: [] };
    ok([...A(y.items), ...A(y2.items)].some((x) => x.productId === P.Z), "Y ไม่เห็น Z");
    const d = R(await (AU.portalBooking as AnyFn)(tok.own, { shopSlug: SA, code: codeX0 })); ok(d.ok === true && JSON.stringify(d).includes(PII.name), `PII ไม่อยู่ในพอร์ทัล (ตัวบวก): ${fmt(d).slice(0, 200)}`);
    const l = R(await (AU.portalBookings as AnyFn)(tok.own, { shopSlug: SA })); const codes = A(l.items).map((x) => x.code);
    ok(codes.includes(codeX0) && !codes.includes(codeY) && codeY.length > 0, `รายการ X ${fmt(codes)} · Y ${codeY}`);
  });
  await st("PC-4", "[service] ตัวบวกของ K6: ราคา 3 ตัวเลขของ R วัน d4 ระหว่าง X (ระดับ B) กับ Y (บัตร 25%) ต่างกัน · ที่ว่างรอบ R5 ของ Y (โควตา 2) ≠ ของ X · สื่อ X ไม่มี Z/LVB/ร้าน B · สื่อ Y มี Z", async () => {
    const av = async (tag: string, date: string) => R(await (AU.portalAvailability as AnyFn)(tok[tag], { shopSlug: SA, productId: f.prod.R.id, from: f.dates.d2, to: f.dates.d8, date }));
    const x4 = await av("own", f.dates.d4), y4 = await av("yown", f.dates.d4);
    const p = (r: Rec) => A(r.items).filter((s) => s.perAdult).map((s) => R(s.perAdult).remitToShopSatang);
    ok(p(x4).length > 0 && !isDeepStrictEqual(p(x4), p(y4)), `ราคา X ${fmt(p(x4))} Y ${fmt(p(y4))}`);
    const left = (r: Rec) => A(r.items).find((s) => s.slotId === f.dep.R5)?.agentLeft;
    ok(left(x4) !== undefined && left(x4) !== left(y4), `ที่ว่าง R5 X ${left(x4)} Y ${left(y4)}`);
    const mx = A(R(await (AU.portalMedia as AnyFn)(tok.own, { shopSlug: SA })).items).map((x) => x.id), my = A(R(await (AU.portalMedia as AnyFn)(tok.yown, { shopSlug: SA })).items).map((x) => x.id);
    eq([mx.includes(MEDIA.G), mx.includes(MEDIA.R), mx.includes(MEDIA.Z), mx.includes(MEDIA.LVB), mx.includes(MEDIA.B), my.includes(MEDIA.Z)], [true, true, false, false, false, true], "สื่อ");
  });
  await st("PC-5", "[pure] ตัวบวกของการนับ/ค่าตั้ง: getDef อ่านค่าตั้งเดิมได้ (agency.quota.freeSale bool) · ลายนิ้วมือฐานคงที่เมื่อไม่มีอะไรเขียน และเปลี่ยนเมื่อแถวเปลี่ยน", async () => {
    const d = R((SET.getDef as (k: string) => unknown)("agency.quota.freeSale")); eq(d.type, "bool", "getDef ตัวบวก");
    const t = new Date(); const a = await fingerprint(t), b2 = await fingerprint(t);
    await q(`UPDATE "TripPassenger" SET "updatedAt" = now() + interval '1 second' WHERE "bookingId" = $1`, [f.bookings[0]]); const c = await fingerprint(t);
    eq([a === b2, a !== c], [true, true], "ลายนิ้วมือ");
  });

  // ═══════════════ S ซอร์ส/การ import/ค่าตั้ง ═══════════════
  section("S", "ซอร์ส · การ import · ค่าตั้ง");
  const importsOf = (src: string) => [...strip(src).matchAll(/(?:\bfrom\s*|\bimport\s*\(?\s*|\brequire\s*\(\s*)["'`]([^"'`\n]+)["'`]/g)].map((m) => m[1]);
  await st("S-1", "route บาง: import ได้เฉพาะ @/lib/platform/agent-api · ส่งออก GET POST PUT PATCH DELETE (ครบ · อย่างอื่นได้แค่ HEAD/OPTIONS) · ไม่มี next/headers/cookies()", () => {
    const src = read(ROUTE_FILE); if (!src) throw new NotBuilt(`ไม่มี ${ROUTE_FILE}`);
    eq(importsOf(src).filter((s) => s !== "@/lib/platform/agent-api"), [], "import ของ route");
    const ex = [...strip(src).matchAll(/^\s*export\s+(?:async\s+)?(?:function|const)\s+(\w+)/gm)].map((m) => m[1]).sort();
    eq(["DELETE", "GET", "PATCH", "POST", "PUT"].filter((x) => !ex.includes(x)), [], "เมธอดที่ต้องส่งออก");
    eq(ex.filter((x) => !["DELETE", "GET", "PATCH", "POST", "PUT", "HEAD", "OPTIONS"].includes(x)), [], "ส่งออกเกิน");
    ok(!/next\/headers|cookies\s*\(/.test(strip(src)), "route อ่านคุกกี้/หัวผ่าน next");
  });
  await st("S-2", "platform/agent-api.ts: ไม่ import ประตูพอร์ทัล/เว็บ (agent-web · next/headers · core/session · api-keys/* · api/require · agency/agent-side · agency/* ตรง) · ชื่อที่ดึงจาก agent-auth ขึ้นต้น agentApi เท่านั้น · ไม่อ่านคุกกี้ · ไม่มีหัว CORS · ไม่มี console.", () => {
    const src = read(API_FILE); if (!src) throw new NotBuilt(`ไม่มี ${API_FILE}`);
    const s = strip(src);
    const bad = importsOf(src).filter((x) => /agent-web|next\/headers|core\/session|api-keys\/|api\/require|modules\/agency\/|modules\/trips|@prisma\/client/.test(x));
    eq(bad, [], "import ต้องห้าม");
    const names: string[] = [];
    for (const m of s.matchAll(/import\s+(type\s+)?\{([^}]*)\}\s*from\s*["']@\/lib\/platform\/agent-auth["']/g)) {
      if (m[1]) continue;
      for (const part of m[2].split(",")) { const t = part.trim(); if (!t || t.startsWith("type ")) continue; names.push(t.split(/\s+as\s+/)[0].trim()); }
    }
    ok(!/import\s+\*\s+as\s+\w+\s+from\s+["']@\/lib\/platform\/agent-auth["']/.test(s), "import * จาก agent-auth");
    eq(names.filter((n) => !/^agentApi\w*$/.test(n)), [], "ชื่อจาก agent-auth (ต้องขึ้นต้น agentApi)");
    ok(!/\bcookie\b|cookies\s*\(|shark_agent/i.test(s), "อ่านคุกกี้");
    ok(!/access-control-allow/i.test(s), "หัว CORS");
    ok(!/\bconsole\./.test(s), "console.");
  });
  await st("S-3", "ค่าตั้ง agency.api.enabled: ชนิด bool · ค่าเริ่ม false ทุกแม่แบบ · chain มี AGENT_TIER และ AGENT (AGENT ท้ายสุด) · ไม่มี UNIT/PRODUCT", () => {
    needSwitch(); const d = R(DEF);
    eq([d.type, Object.values(R(d.defaults)).every((v) => v === false)], ["bool", true], "ชนิด/ค่าเริ่ม");
    const ch = (Array.isArray(d.chain) ? d.chain : []).map(String);
    eq([ch.includes("AGENT_TIER"), ch[ch.length - 1], ch.includes("UNIT"), ch.includes("PRODUCT")], [true, "AGENT", false, false], `chain ${fmt(ch)}`);
  });
  await st("S-4", "บริการ agency/api-keys.ts: มี · ใช้ sha256 · ไม่มี console. · ไม่มี localStorage/sessionStorage ในไฟล์ใหม่ (หมุด S4)", () => {
    const src = read(SVC_FILE); if (!src) throw new NotBuilt(`ไม่มี ${SVC_FILE}`);
    const s = strip(src);
    ok(/sha256/.test(s), "ไม่มี sha256"); ok(!/\bconsole\./.test(s), "console.");
    ok(![src, read(API_FILE), read(ROUTE_FILE)].some((x) => /localStorage|sessionStorage/.test(x)), "ที่เก็บของเบราว์เซอร์");
  });

  // ═══════════════ I ออก/รายการ/เพิกถอนคีย์ ═══════════════
  section("I", "ออก · รายการ · เพิกถอนคีย์ (K1–K4)");
  await st("I-1", "K1 own (OWNER) ออกคีย์ main (ไม่ระบุอายุ): rawKey ตรงรูป shark_ag_+43 · ผลไม่มี keyHash · ฐาน: keyHash = sha256(rawKey) · last4 = 4 ตัวท้าย · scopes [read] · ผู้สร้าง = own · ร้าน A/บัญชี X · expiresAt ≈ +365 วัน · แถวไม่มีส่วนลับ", async () => {
    const r = await mustCreate("main", "own");
    ok(KEY_RE.test(K.main.raw), `รูป raw ${K.main.raw.slice(0, 12)}…`);
    eq(Object.keys(r).filter((k) => !["ok", "id", "rawKey", "name", "last4", "expiresAt", "createdAt"].includes(k)), [], "คีย์ผลเกิน");
    const row = await keyRow(K.main.id);
    eq([row.keyHash, row.last4, row.scopes, row.createdByAgentUserId, row.tenantId, row.agentAccountId, row.revokedAt], [sha256(K.main.raw), K.main.raw.slice(-4), ["read"], uid.own, tA, accX, null], "แถว");
    const exp = new Date(String(row.expiresAt)).getTime(); ok(Math.abs(exp - (Date.now() + 365 * DAY)) < 10 * 60_000, `expiresAt ${fmt(row.expiresAt)}`);
    const secret = K.main.raw.slice("shark_ag_".length); const rowText = JSON.stringify(row);
    ok(!rowText.includes(secret) && !rowText.includes(secret.slice(0, 16)) && !rowText.includes(K.main.raw), "แถวมีส่วนลับ");
  });
  await st("I-2", "อายุ: ttlDays 90 ⇒ expiresAt ≈ +90 วัน · ค่าอื่น (30 · 0 · 366 · \"365\" · null · 90.5) ⇒ VALIDATION ไม่มีแถวใหม่", async () => {
    await mustCreate("k90", "own", { ttlDays: 90 });
    const exp = new Date(String((await keyRow(K.k90.id)).expiresAt)).getTime(); ok(Math.abs(exp - (Date.now() + 90 * DAY)) < 10 * 60_000, `expiresAt 90`);
    const n0 = await keyCount(accX); const got: string[] = [];
    for (const v of [30, 0, 366, "365", null, 90.5]) got.push(String((await create("own", { ttlDays: v })).code));
    eq([got, await keyCount(accX)], [["VALIDATION", "VALIDATION", "VALIDATION", "VALIDATION", "VALIDATION", "VALIDATION"], n0], "ttl ผิด");
  });
  await st("I-3", "ชื่อ/formKey: ชื่อว่าง · ช่องว่างล้วน · ยาว 200 · ไม่มี formKey · formKey ผิดรูป ⇒ VALIDATION · ใช้ formKey ซ้ำของคีย์ main ⇒ ไม่มีแถวใหม่และผลไม่มีคีย์ดิบ", async () => {
    needSvc(); const n0 = await keyCount(accX);
    const call = (inp: Rec) => (AU.portalCreateApiKey as AnyFn)(tok.own, { shopSlug: SA, ...inp }).then(R);
    const got = [await call({ name: "", formKey: formKey() }), await call({ name: "   ", formKey: formKey() }), await call({ name: "x".repeat(200), formKey: formKey() }), await call({ name: "ok" }), await call({ name: "ok", formKey: "short" })].map((x) => String(x.code));
    eq(got, ["VALIDATION", "VALIDATION", "VALIDATION", "VALIDATION", "VALIDATION"], "อินพุตผิด");
    const fk = formKey(); const first = await call({ name: "replay", formKey: fk }); ok(first.ok === true, fmt(first)); keyIds.add(String(first.id)); K.replay = { id: String(first.id), raw: String(first.rawKey) };
    const again = await call({ name: "replay", formKey: fk });
    ok(!KEY_ANY.test(JSON.stringify(again)), `ผลซ้ำมีคีย์ดิบ ${fmt(again).slice(0, 120)}`);
    eq(await keyCount(accX), n0 + 1, "แถวหลังส่งซ้ำ");
    ok((await revoke("own", K.replay.id)).ok === true, "เพิกถอนคีย์ replay");
  });
  // ORACLE-EDIT A2.4 b (ผู้คุม · คำตัดสินรอบ b): ชื่อคีย์ ≤ 80 ตัว — 81 ⇒ VALIDATION ไม่มีแถว · 80 ⇒ ออกได้ (เพิกถอนทันที ไม่กินเพดานของ I-7)
  await st("I-10", "ชื่อคีย์ยาว 81 ตัว ⇒ VALIDATION ไม่มีแถวใหม่ · 80 ตัวพอดี ⇒ ออกได้ (ชื่อในแถว = 80 ตัว) แล้วเพิกถอน", async () => {
    needSvc(); const n0 = await keyCount(accX);
    const r81 = R(await (AU.portalCreateApiKey as AnyFn)(tok.own, { shopSlug: SA, name: "ก".repeat(81), formKey: formKey() }));
    eq([r81.ok, r81.code, await keyCount(accX)], [false, "VALIDATION", n0], "ชื่อ 81");
    const r80 = R(await (AU.portalCreateApiKey as AnyFn)(tok.own, { shopSlug: SA, name: "ก".repeat(80), formKey: formKey() }));
    ok(r80.ok === true && typeof r80.id === "string", `ชื่อ 80: ${fmt(r80)}`); keyIds.add(String(r80.id));
    eq([String((await keyRow(String(r80.id))).name).length, await keyCount(accX)], [80, n0 + 1], "แถวชื่อ 80");
    ok((await revoke("own", String(r80.id))).ok === true, "เพิกถอนคีย์ชื่อ 80");
  });
  // ORACLE-EDIT A2.4 b r1 (ข้อ 9ก): ส่ง formKey เดียวกันพร้อมกัน 2 คำขอ ⇒ ทั้งคู่ ok · คีย์ดิบออกครั้งเดียว · แถวใหม่ 1 แถว (ไม่มี BUSY)
  await st("I-11", "formKey เดียวกันพร้อมกัน 2 คำขอ ⇒ ok ทั้งคู่ (ไม่มี BUSY) · rawKey 1 ตัว · id เดียวกัน · แถวใหม่ 1 แถว · แล้วเพิกถอน", async () => {
    needSvc(); const n0 = await keyCount(accX); const fk = formKey();
    const call = () => (AU.portalCreateApiKey as AnyFn)(tok.own, { shopSlug: SA, name: "race", formKey: fk }).then(R);
    const [a, b5] = await Promise.all([call(), call()]);
    eq([a.ok, b5.ok, [a, b5].filter((x) => typeof x.rawKey === "string").length, a.id === b5.id, await keyCount(accX)], [true, true, 1, true, n0 + 1], `แข่ง ${fmt(a).slice(0, 120)} ${fmt(b5).slice(0, 120)}`);
    keyIds.add(String(a.id)); ok((await revoke("own", String(a.id))).ok === true, "เพิกถอนคีย์ race");
  });
  await st("I-4", "K1 audit: agency.apikey.created ของ main/k90 (targetId = id) · agency.apikey.revoked ของ replay · AuditLog/OutboxEvent/OpsEvent ตั้งแต่เริ่มชุด ไม่มีคีย์ดิบ/ส่วนลับ/keyHash", async () => {
    needK("main", "k90", "replay");
    const rows = await q(`SELECT action, "targetId", to_jsonb(a)::text AS j FROM "AuditLog" a WHERE "tenantId" = $1 AND "createdAt" >= $2`, [tA, T0]);
    const has = (act: string, id: string) => rows.some((r) => r.action === act && r.targetId === id);
    eq([has("agency.apikey.created", K.main.id), has("agency.apikey.created", K.k90.id), has("agency.apikey.revoked", K.replay.id)], [true, true, true], "audit");
    const blobs = [...rows.map((r) => String(r.j)), ...(await q(`SELECT to_jsonb(o)::text AS j FROM "OutboxEvent" o WHERE "tenantId" = ANY($1::text[]) AND "createdAt" >= $2`, [[tA, tB], T0])).map((r) => String(r.j)), ...(await q(`SELECT to_jsonb(o)::text AS j FROM "OpsEvent" o WHERE "createdAt" >= $1`, [T0])).map((r) => String(r.j))].join("\n");
    const leaks = Object.entries(K).flatMap(([n, k]) => [k.raw, k.raw.slice(9, 30), sha256(k.raw)].filter((s) => blobs.includes(s)).map(() => n));
    eq(leaks, [], "รั่วใน audit/outbox/ops"); ok(!KEY_ANY.test(blobs), "พบรูปคีย์ดิบใน log");
  });
  await st("I-5", "K2 บทบาท: SALES/ACCOUNTING ออก/ดูรายการ/เพิกถอน (id จริง + id มั่ว) = FORBIDDEN ทั้งหมด (ก่อนแตะ id: ผลเท่ากันทุกไบต์) · ไม่มีแถวใหม่ · main ยังไม่ถูกเพิกถอน", async () => {
    needK("main"); const n0 = await keyCount(accX); const out: string[] = [];
    for (const tag of ["sal", "acct"]) {
      out.push(String((await create(tag)).code), String((await list(tag)).code));
      const a = await revoke(tag, K.main.id), z = await revoke(tag, rid("nokey"));
      out.push(String(a.code)); ok(isDeepStrictEqual(a, z), `${tag} เพิกถอน id จริง/มั่ว ต่างกัน ${fmt(a)} ${fmt(z)}`);
    }
    eq([out, await keyCount(accX), (await keyRow(K.main.id)).revokedAt], [["FORBIDDEN", "FORBIDDEN", "FORBIDDEN", "FORBIDDEN", "FORBIDDEN", "FORBIDDEN"], n0, null], "บทบาท");
  });
  await st("I-6", "รายการ (own): { ok, enabled:true, max:5, keys } · ชุดคีย์ต่อแถวเคร่ง {id name last4 createdAt expiresAt lastUsedAt revoked usable whyNot} · main อยู่ (last4 ถูก · revoked false) · replay revoked true · ทั้งผลไม่มี keyHash/คีย์ดิบ/แฮช", async () => {
    needK("main", "replay"); const r = await list("own");
    eq([r.ok, r.enabled, r.max], [true, true, 5], "หัวรายการ");
    for (const k of A(r.keys)) keysAre(k, ["id", "name", "last4", "createdAt", "expiresAt", "lastUsedAt", "revoked", "usable", "whyNot"], "แถวรายการ"); // ORACLE-EDIT A2.4 c: + ป้ายสถานะจริง usable/whyNot (ใบ A2.4 §4.5 · พฤติกรรมตรวจที่ a2.4c X-2)
    const m = A(r.keys).find((x) => x.id === K.main.id), rp = A(r.keys).find((x) => x.id === K.replay.id);
    eq([m?.last4, m?.revoked, rp?.revoked], [K.main.raw.slice(-4), false, true], "main/replay");
    const s = JSON.stringify(r); ok(!/keyHash/.test(s) && !KEY_ANY.test(s) && !s.includes(sha256(K.main.raw)), "รายการรั่ว");
  });
  await st("I-7", "K3 เพดาน 5 active: adm1 adm2 (ADMIN) + own (rev) ⇒ active = main k90 adm1 adm2 rev = 5 · adm3 ออกไม่ได้ (BAD_STATE · ไม่มีแถว) · own เพิกถอน rev (ซ้ำ = ok) ⇒ adm3 ออกได้", async () => {
    needK("main", "k90");
    await mustCreate("adm1", "adm1"); await mustCreate("adm2", "adm2"); await mustCreate("rev", "own");
    const n0 = await keyCount(accX); const r6 = await create("adm3");
    eq([r6.ok, r6.code, await keyCount(accX)], [false, "BAD_STATE", n0], "คีย์ที่ 6");
    const v1 = await revoke("own", K.rev.id), v2 = await revoke("own", K.rev.id);
    eq([v1.ok, v2.ok, (await keyRow(K.rev.id)).revokedAt !== null], [true, true, true], "เพิกถอน");
    await mustCreate("adm3", "adm3");
  });
  await st("I-8", "เพิกถอนข้ามขอบเขต: Y (OWNER บัญชีอื่นร้านเดียวกัน) เพิกถอน main ⇒ NOT_FOUND · own เพิกถอน id มั่ว ⇒ NOT_FOUND · own บน slug ร้าน B เพิกถอน main ⇒ NOT_FOUND · main ยังไม่ถูกเพิกถอน · ผล NOT_FOUND รูปเดียวกัน", async () => {
    needK("main"); const a = await revoke("yown", K.main.id), b3 = await revoke("own", rid("nokey")), c = await revoke("own", K.main.id, SB);
    eq([a.code, b3.code, c.code, (await keyRow(K.main.id)).revokedAt], ["NOT_FOUND", "NOT_FOUND", "NOT_FOUND", null], "ข้ามขอบเขต");
    eq([a, c], [b3, b3], "รูป NOT_FOUND");
  });
  await st("I-9", "คีย์ไม่ซ้ำ: raw และ keyHash ของทุกคีย์ที่ออกต่างกันทั้งหมด · last4 ของแถว = 4 ตัวท้ายของ raw ทุกแถว", async () => {
    needK("main", "k90", "adm1", "adm2", "adm3", "rev");
    const ks = Object.values(K); const rows = await Promise.all(ks.map((k) => keyRow(k.id)));
    eq([new Set(ks.map((k) => k.raw)).size, new Set(rows.map((r) => r.keyHash)).size, rows.every((r, i) => r.last4 === ks[i].raw.slice(-4) && r.keyHash === sha256(ks[i].raw))], [ks.length, ks.length, true], "ไม่ซ้ำ");
  });

  // ═══════════════ V ประตูคีย์ ═══════════════
  section("V", "ประตูคีย์ (K5 K7–K10 K14)");
  let REF: Rec | null = null;
  const ref = async (): Promise<Rec> => { if (!REF) { const h = await GET(fakeKey(), SA, "products"); eq([h.status, codeOf(h)], [401, "unauthorized"], "401 อ้างอิง (คีย์มั่วรูปถูก)"); REF = denial(h); } return REF; };
  const same401 = async (h: Hit, what: string) => { const d = denial(h), r0 = await ref(); if (!isDeepStrictEqual(d, r0)) throw new AssertFail(`${what}: ไม่ใช่ 401 รูปเดียวกัน ${fmt(d).slice(0, 240)} ≠ ${fmt(r0).slice(0, 160)}`); };
  await st("V-1", "คีย์ main (ไม่มีคุกกี้): GET /products ⇒ 200 · ซอง { data[], nextCursor, requestId } · requestId = req_+16hex = หัว x-request-id · content-type json", async () => {
    needK("main"); const h = await GET(K.main.raw, SA, "products"); okHit(h, "products");
    ok(Array.isArray(h.json.data) && "nextCursor" in h.json && /^req_[0-9a-f]{16}$/.test(String(h.json.requestId)) && h.headers.get("x-request-id") === h.json.requestId, `ซอง ${h.text.slice(0, 160)}`);
    ok(/application\/json/.test(h.headers.get("content-type") ?? ""), "content-type");
  });
  await st("V-2", "K8 Bearer ผิดรูป/ไม่มี ⇒ 401 รูปเดียวกับคีย์มั่ว: ไม่มีหัว · \"Bearer\" · Basic · shark_ag_short · raw+1 ตัว · คีย์ร้าน (shark_live_…) · ช่องว่างกลางคีย์", async () => {
    needK("main"); await route();
    for (const auth of ["", "Bearer", `Basic ${Buffer.from("a:b").toString("base64")}`, "Bearer shark_ag_short", `Bearer ${K.main.raw}x`, `Bearer shark_live_${hex(16)}`, `Bearer ${K.main.raw.slice(0, 20)} ${K.main.raw.slice(20)}`]) {
      await same401(await hit("GET", SA, ["products"], "", { auth: auth || null }), `auth "${auth.slice(0, 24)}"`);
    }
  });
  await st("V-3", "K8 Bearer ผิดรูป ⇒ ไม่แตะฐานเลย (0 คิวรีบนพูลแอป) · ตัวบวก: คีย์มั่วรูปถูก ⇒ มีคิวรี", async () => {
    await route(); const a = await qcount(() => hit("GET", SA, ["products"], "", { auth: "Bearer shark_ag_short" })); const b3 = await qcount(() => hit("GET", SA, ["products"], "", { key: fakeKey() }));
    eq([a.r.status, a.n, b3.r.status, b3.n > 0], [401, 0, 401, true], `คิวรี ${a.log.slice(0, 3).join(" | ").slice(0, 160)}`);
  });
  await st("V-4", "401 ไม่บอกว่าร้านมีจริง: slug ไม่มีจริง · slug รูปแปลก (../x · ยาว 200) · path อะไรก็ได้ (/nope) ด้วยคีย์มั่ว ⇒ 401 รูปเดียวกัน", async () => {
    await route();
    for (const [shop, p] of [[`trips-a21b-nope-${hex(3)}`, "products"], ["..%2Fx", "products"], ["a".repeat(200), "products"], [SA, "nope"], [SA, "bookings/TR-NOPE"]] as const) await same401(await GET(fakeKey(), shop, p), `${shop.slice(0, 20)} ${p}`);
  });
  await st("V-5", "K5 แยกร้าน: คีย์ main (ร้าน A) บน slug ร้าน B ⇒ 401 รูปเดียวกับคีย์มั่ว · คีย์ของบัญชีร้าน B (own ออกบน slug B) บน slug A ⇒ 401 รูปเดียวกัน · ตัวบวก: คีย์ร้าน B บน slug B ⇒ 200", async () => {
    needK("main"); if (!K.kb) await mustCreate("kb", "own", {}, SB);
    await same401(await GET(K.main.raw, SB, "products"), "main@B"); await same401(await GET(K.kb.raw, SA, "products"), "kb@A");
    await same401(await GET(K.main.raw, SB, "bookings"), "main@B bookings"); okHit(await GET(K.kb.raw, SB, "products"), "kb@B");
  });
  await st("V-6", "K7 เพิกถอน ⇒ 401 รูปเดียวกัน (คีย์ rev · replay)", async () => {
    needK("rev", "replay"); await same401(await GET(K.rev.raw, SA, "products"), "rev"); await same401(await GET(K.replay.raw, SA, "media"), "replay");
  });
  await st("V-7", "K7 หมดอายุ (นาฬิกาจริง): k90 ใช้ได้ก่อน ⇒ ตั้ง expiresAt = now − 1 วิ ⇒ 401 รูปเดียวกัน", async () => {
    needK("k90"); okHit(await GET(K.k90.raw, SA, "products"), "k90 ก่อนหมด");
    await q(`UPDATE "AgentApiKey" SET "expiresAt" = now() - interval '1 second' WHERE id = $1`, [K.k90.id]);
    await same401(await GET(K.k90.raw, SA, "products"), "k90 หมดอายุ");
  });
  await st("V-8", "K7 ผู้สร้างถูกลดบทบาท: adm1 ใช้ได้ก่อน ⇒ สมาชิก adm1 เป็น SALES ⇒ 401 · เป็น ACCOUNTING ⇒ 401 (รูปเดียวกัน)", async () => {
    needK("adm1"); okHit(await GET(K.adm1.raw, SA, "products"), "adm1 ก่อน");
    for (const role of ["SALES", "ACCOUNTING"]) { await q(`UPDATE "AgentAccountMember" SET role = $3 WHERE "agentAccountId" = $1 AND "agentUserId" = $2`, [accX, uid.adm1, role]); await same401(await GET(K.adm1.raw, SA, "products"), `adm1 → ${role}`); }
  });
  await st("V-9", "K7 สมาชิกผู้สร้างถูกปิด (active=false): adm2 ใช้ได้ก่อน ⇒ 401 รูปเดียวกัน", async () => {
    needK("adm2"); okHit(await GET(K.adm2.raw, SA, "products"), "adm2 ก่อน");
    await q(`UPDATE "AgentAccountMember" SET active = false WHERE "agentAccountId" = $1 AND "agentUserId" = $2`, [accX, uid.adm2]);
    await same401(await GET(K.adm2.raw, SA, "products"), "adm2 ปิดสมาชิก");
  });
  await st("V-10", "K7 ผู้ใช้เอเจนซี่ของผู้สร้างถูกระงับ (AgentUser DISABLED · สมาชิกยัง active): adm3 ใช้ได้ก่อน ⇒ 401 รูปเดียวกัน", async () => {
    needK("adm3"); okHit(await GET(K.adm3.raw, SA, "products"), "adm3 ก่อน");
    await q(`UPDATE "AgentUser" SET status = 'DISABLED' WHERE id = $1`, [uid.adm3]);
    await same401(await GET(K.adm3.raw, SA, "products"), "adm3 DISABLED");
  });
  const accStatus = async (st0: string) => { await q(`UPDATE "AgentAccount" SET status = $2 WHERE id = $1`, [accX, st0]); };
  for (const [id, s0] of [["V-11", "SUSPENDED"], ["V-12", "CLOSED"], ["V-13", "PENDING"]] as const) {
    await st(id, `K7 บัญชี X ${s0} ⇒ คีย์ main 401 รูปเดียวกัน · คืน ACTIVE ⇒ 200`, async () => {
      needK("main");
      try { await accStatus(s0); await same401(await GET(K.main.raw, SA, "products"), s0); } finally { await accStatus("ACTIVE"); }
      okHit(await GET(K.main.raw, SA, "products"), "คืน ACTIVE");
    });
  }
  await st("V-14", "K4 สวิตช์รายบัญชีปิด (X): main ⇒ 401 รูปเดียวกัน · รายการ enabled:false · ออกคีย์ไม่ได้ (FORBIDDEN/NOT_FOUND · ไม่มีแถว) · เพิกถอนยังได้ · เปิดคืน ⇒ 200", async () => {
    needK("main"); const extra = await create("own"); ok(extra.ok === true, `คีย์ extra (k90 หมดอายุ ⇒ ไม่นับเพดาน): ${fmt(extra)}`); K.extra = { id: String(extra.id), raw: String(extra.rawKey) };
    try {
      await setSwitch(tA, "AGENT", accX, false);
      await same401(await GET(K.main.raw, SA, "products"), "สวิตช์ปิด");
      const l = await list("own"); const n0 = await keyCount(accX); const c = await create("own");
      eq([l.ok, l.enabled, c.ok, ["FORBIDDEN", "NOT_FOUND"].includes(String(c.code)), await keyCount(accX)], [true, false, false, true, n0], `ปิด ${fmt(c)}`);
      eq((await revoke("own", K.extra.id)).ok, true, "เพิกถอนตอนปิด");
    } finally { await setSwitch(tA, "AGENT", accX, true); }
    okHit(await GET(K.main.raw, SA, "products"), "เปิดคืน");
  });
  await st("V-15", "K4 สวิตช์รายระดับ (W ระดับ C · ไม่มีชั้นบัญชี): ค่าเริ่ม ⇒ รายการ enabled:false + ออกไม่ได้ · ระดับ C เปิด ⇒ ออกได้ + 200 · ชั้นบัญชี W ปิด ⇒ 401 (บัญชีทับระดับ) · บัญชีเปิด + ระดับปิด ⇒ 200", async () => {
    needSvc(); ok(tiers.C, "ไม่มีระดับ C");
    const l0 = await list("wown"); const c0 = await create("wown");
    eq([l0.enabled, c0.ok, await keyCount(accW)], [false, false, 0], "ค่าเริ่มปิด");
    await setSwitch(tA, "AGENT_TIER", tiers.C, true);
    await mustCreate("w", "wown"); okHit(await GET(K.w.raw, SA, "products"), "ระดับเปิด");
    await setSwitch(tA, "AGENT", accW, false); await same401(await GET(K.w.raw, SA, "products"), "บัญชีปิดทับระดับ");
    await setSwitch(tA, "AGENT", accW, true); await setSwitch(tA, "AGENT_TIER", tiers.C, false); okHit(await GET(K.w.raw, SA, "products"), "บัญชีเปิดทับระดับปิด");
  });
  await st("V-16", "K9 คุกกี้ session อย่างเดียว (own · ไม่มี Authorization) ⇒ 401 รูปเดียวกัน · คุกกี้ + คีย์มั่ว ⇒ 401 รูปเดียวกัน", async () => {
    await route(); const ck = `${f.cookieName}=${tok.own}`;
    await same401(await hit("GET", SA, ["products"], "", { cookie: ck }), "คุกกี้อย่างเดียว");
    await same401(await hit("GET", SA, ["bookings"], "", { cookie: ck, key: fakeKey() }), "คุกกี้ + คีย์มั่ว");
  });
  await st("V-17", "K9 คุกกี้ไม่มีผลกับขอบเขต: คีย์ main + คุกกี้ของ sal (SALES เห็นเฉพาะของตัวเอง) ⇒ รายการการจองเท่ากับไม่มีคุกกี้ (OWNER เห็นทั้งบัญชี)", async () => {
    needK("main"); const a = await GET(K.main.raw, SA, "bookings"), b3 = await GET(K.main.raw, SA, "bookings", { cookie: `${f.cookieName}=${tok.sal}` });
    okHit(a, "ไม่มีคุกกี้"); okHit(b3, "มีคุกกี้"); eq(b3.json.data, a.json.data, "ข้อมูล");
  });
  const bucketSet = async (key: string, count: number) => { await q(`INSERT INTO "ChatRateBucket" (id, key, count, "windowStart", "createdAt", "updatedAt") VALUES (gen_random_uuid()::text, $1, $2, now(), now(), now()) ON CONFLICT (key) DO UPDATE SET count = $2, "windowStart" = now()`, [key, count]); };
  const bucketCount = async (key: string) => num(R((await q(`SELECT count FROM "ChatRateBucket" WHERE key = $1`, [key]))[0]).count ?? 0);
  await st("V-18", "K10 เพดาน agency:api:<keyId> 60/นาที: ถัง 59 ⇒ ผ่าน 1 แล้ว 429 · 429 = rate_limited + Retry-After 1–60 · ตอน 429 ถังอ่านพอร์ทัลของสมาชิกไม่ขยับ + ไม่มีคิวรีตารางสินค้า/การจอง/สื่อ (ตัดสินก่อนบริการ)", async () => {
    needK("main"); const bk = `agency:api:${K.main.id}`; const rk = `agency:portal:read:${tA}:${accX}:${String(ownX.id)}`;
    try {
      await bucketSet(bk, 59); okHit(await GET(K.main.raw, SA, "products"), "ครั้งที่ 60");
      const r0 = await bucketCount(rk); const c = await qcount(() => GET(K.main.raw, SA, "products"));
      const ra = Number(c.r.headers.get("retry-after"));
      eq([c.r.status, codeOf(c.r), Number.isInteger(ra) && ra >= 1 && ra <= 60, await bucketCount(rk)], [429, "rate_limited", true, r0], `429 ${c.r.text.slice(0, 120)}`);
      eq(c.log.filter((s) => /"(TripProduct|TripBooking|TripDeparture|AgentMediaAsset)"/.test(s)).length, 0, "คิวรีบริการตอน 429");
    } finally { await q(`DELETE FROM "ChatRateBucket" WHERE key = $1`, [bk]); }
  });
  // ORACLE-EDIT A2.4 b r1 (มติผู้คุม ข้อ 1): API ไม่นับถังอ่านพอร์ทัล — ถังของ API ต่อบัญชี agency:api:read:<t>:<acc> 3,000/ชม. เต็ม ⇒ 429 (เดิม: ถังอ่านพอร์ทัลของผู้สร้างเต็ม ⇒ 429)
  await st("V-19", "ถัง API ต่อบัญชี (agency:api:read:<t>:<acc> 3,000/ชม.) เต็ม ⇒ จุดอ่าน 429 rate_limited (+ Retry-After) ไม่ใช่ 500/401 · คืนถัง ⇒ 200", async () => {
    needK("main"); const ak = `agency:api:read:${tA}:${accX}`;
    try { await bucketSet(ak, 3000); const h = await GET(K.main.raw, SA, "media"); eq([h.status, codeOf(h), Number(h.headers.get("retry-after")) >= 1], [429, "rate_limited", true], h.text.slice(0, 120)); }
    finally { await q(`DELETE FROM "ChatRateBucket" WHERE key = $1`, [ak]); }
    okHit(await GET(K.main.raw, SA, "media"), "คืนถัง");
  });
  await st("V-20", "K14 lastUsedAt ≤ 1 ครั้ง/5 นาที: null ⇒ ใช้ ⇒ ≈ now · ใช้อีก ⇒ ไม่เปลี่ยน · ถอยไป 4 นาที ⇒ ไม่เปลี่ยน · ถอยไป 6 นาที ⇒ ≈ now · รายการแสดง lastUsedAt", async () => {
    needK("main"); const lu = async () => { const v = (await keyRow(K.main.id)).lastUsedAt; return v ? new Date(String(v)).getTime() : null; };
    await q(`UPDATE "AgentApiKey" SET "lastUsedAt" = NULL WHERE id = $1`, [K.main.id]); okHit(await GET(K.main.raw, SA, "media"), "ใช้ 1");
    const a = await lu(); ok(a !== null && Math.abs(a - Date.now()) < 60_000, `ครั้งแรก ${a}`);
    okHit(await GET(K.main.raw, SA, "media"), "ใช้ 2"); eq(await lu(), a, "ใช้ซ้ำทันที");
    await q(`UPDATE "AgentApiKey" SET "lastUsedAt" = now() - interval '4 minutes' WHERE id = $1`, [K.main.id]); const b4 = await lu(); okHit(await GET(K.main.raw, SA, "media"), "ใช้ 3"); eq(await lu(), b4, "4 นาที");
    await q(`UPDATE "AgentApiKey" SET "lastUsedAt" = now() - interval '6 minutes' WHERE id = $1`, [K.main.id]); okHit(await GET(K.main.raw, SA, "media"), "ใช้ 4");
    const c = await lu(); ok(c !== null && Math.abs(c - Date.now()) < 60_000, `6 นาที ${c}`);
    const m = A((await list("own")).keys).find((x) => x.id === K.main.id); ok(m && typeof m.lastUsedAt === "string", `รายการ ${fmt(m)}`);
  });
  await st("V-21", "[ชั่วคราว] เวลาตอบของ 401 ไม่ต่างตามเหตุอย่างมีนัย: มัธยฐาน (คีย์มั่ว · คีย์ร้าน B บน A · main บน B · เพิกถอน · หมดอายุ) ห่างกัน < 40 มิลลิวิ (15 ครั้ง/แบบ · สลับลำดับ)", async () => {
    needK("main", "kb", "rev", "k90");
    const kinds: [string, () => Promise<Hit>][] = [["มั่ว", () => GET(fakeKey(), SA, "products")], ["kb@A", () => GET(K.kb.raw, SA, "products")], ["main@B", () => GET(K.main.raw, SB, "products")], ["rev", () => GET(K.rev.raw, SA, "products")], ["k90", () => GET(K.k90.raw, SA, "products")]];
    const ms: Record<string, number[]> = {}; for (const [n] of kinds) ms[n] = [];
    for (let i = 0; i < 15; i++) for (const [n, fn] of i % 2 ? [...kinds].reverse() : kinds) { const h = await fn(); ok(h.status === 401, `${n} ${h.status}`); ms[n].push(h.ms); }
    const med = Object.fromEntries(Object.entries(ms).map(([n, xs]) => [n, [...xs].sort((a, b3) => a - b3)[7]]));
    const vals = Object.values(med); INFO.push(`V-21 มัธยฐาน 401: ${Object.entries(med).map(([n, v]) => `${n} ${v.toFixed(1)}`).join(" · ")}`);
    ok(Math.max(...vals) - Math.min(...vals) < 40, `ห่าง ${(Math.max(...vals) - Math.min(...vals)).toFixed(1)} มิลลิวิ`);
  });

  // ═══════════════ E จุดอ่าน 5 จุด ═══════════════
  section("E", "จุดอ่าน 5 จุด (K6 K11–K13 · ไม่เขียนฐาน)");
  const BODIES: Rec[] = [];
  const g = async (key: string, p: string, o: HitOpts = {}) => { const h = await GET(key, SA, p, o); if (h.status === 200) BODIES.push(h.json); return h; };
  const yKey = async () => { if (!K.y) await mustCreate("y", "yown"); return K.y.raw; };
  const productOf = (x: Rec) => ({ id: x.productId, type: x.productType, title: R(x.title), requestFirst: x.requestFirst });
  const portalPages = async (tag: string) => { const out: Rec[][] = []; let cur: string | null = null; do { const r = R(await (AU.portalCatalog as AnyFn)(tok[tag], { shopSlug: SA, ...(cur ? { cursor: cur } : {}) })); out.push(A(r.items).map(productOf)); cur = typeof r.nextCursor === "string" ? r.nextCursor : null; } while (cur); return out; };
  const apiPages = async (key: string) => { const out: Rec[][] = []; let cur: string | null = null; let n = 0; do { const h = await g(key, `products${cur ? `?cursor=${encodeURIComponent(cur)}` : ""}`); okHit(h, "products"); out.push(A(h.json.data)); cur = typeof h.json.nextCursor === "string" ? h.json.nextCursor : null; ok(h.json.nextCursor === null || typeof h.json.nextCursor === "string", "nextCursor"); } while (cur && ++n < 10); return out; };
  await st("E-1", "K12 /products (X): หน้าละ 20 · ไล่ cursor ได้ 2 หน้า (20 + 6) · ข้อมูล = แค็ตตาล็อกพอร์ทัล (ฉาย id type title requestFirst · ลำดับเดียวกัน) · หน้าสุดท้าย nextCursor null", async () => {
    needK("main"); const api = await apiPages(K.main.raw), por = await portalPages("own");
    eq([api.map((p) => p.length), api], [[20, 6], por], "หน้า/ข้อมูล");
  });
  await st("E-2", "ชุดคีย์เคร่งของสินค้า {id type title requestFirst} · title {th en} · ไม่มีสินค้าซ่อน (DRAFT ARCHIVED Liveaboard THB/USD · Z หน่วยอื่น · ร้าน B) · Y เห็น Z แต่ไม่เห็น Liveaboard/DRAFT/ARCHIVED", async () => {
    needK("main"); const x = (await apiPages(K.main.raw)).flat(); const y = (await apiPages(await yKey())).flat();
    for (const it of [...x, ...y]) { keysAre(it, ["id", "type", "title", "requestFirst"], "สินค้า"); keysAre(it.title, ["th", "en"], "title"); }
    eq([hiddenX.filter((h) => x.some((i) => i.id === h)), y.some((i) => i.id === P.Z), [P.DRAFT, P.ARCH, P.LVB, P.LVBU].filter((h) => y.some((i) => i.id === h))], [[], true, []], "ซ่อน");
  });
  const slotOf = (s: Rec) => ({ departureId: s.slotId, date: s.localDate, time: s.startTime, status: s.saleBlock ?? "OPEN", seatsLeft: s.agentLeft, requestFirst: s.requestFirst, price: s.perAdult ? { collectFromCustomerSatang: R(s.perAdult).collectFromCustomerSatang, remitToShopSatang: R(s.perAdult).remitToShopSatang, agentEarnsSatang: R(s.perAdult).agentEarnsSatang } : null });
  const availWant = async (tag: string, pid: string, from: string, to: string, date: string) => { const r = R(await (AU.portalAvailability as AnyFn)(tok[tag], { shopSlug: SA, productId: pid, from, to, date })); ok(r.ok === true, `portalAvailability ${fmt(r)}`); return { tz: r.tz, slots: A(r.items).map(slotOf) }; };
  await st("E-3", "K12 /products/{R}/availability?from=d2&to=d8&date=d4 (X): data = { tz, slots } · slot ชุดคีย์เคร่ง {departureId date time status seatsLeft requestFirst price} · ค่าตรงพอร์ทัล (ราคา 3 ตัวเลขเฉพาะรอบ d4 · อื่น null) · ไม่ส่ง date ⇒ ราคาของ d2", async () => {
    needK("main"); const p = `products/${f.prod.R.id}/availability`;
    const h = await g(K.main.raw, `${p}?from=${f.dates.d2}&to=${f.dates.d8}&date=${f.dates.d4}`); okHit(h, "availability");
    keysAre(h.json.data, ["tz", "slots"], "data");
    for (const s of A(R(h.json.data).slots)) { keysAre(s, ["departureId", "date", "time", "status", "seatsLeft", "requestFirst", "price"], "slot"); if (s.price !== null) keysAre(s.price, ["collectFromCustomerSatang", "remitToShopSatang", "agentEarnsSatang"], "price"); }
    eq(h.json.data, await availWant("own", f.prod.R.id, f.dates.d2, f.dates.d8, f.dates.d4), "ค่าตรงพอร์ทัล");
    ok(A(R(h.json.data).slots).some((s) => s.price !== null) && A(R(h.json.data).slots).every((s) => (s.price !== null) === (s.date === f.dates.d4) || s.status !== "OPEN"), "ราคาเฉพาะ d4");
    const h2 = await g(K.main.raw, `${p}?from=${f.dates.d2}&to=${f.dates.d8}`); okHit(h2, "ไม่ส่ง date"); eq(h2.json.data, await availWant("own", f.prod.R.id, f.dates.d2, f.dates.d8, f.dates.d2), "date ค่าเริ่ม = from");
  });
  await st("E-4", "K6 ราคา/ที่ว่างแยกบัญชี: Y ได้ราคา/ที่ว่าง (โควตา R5) ของ Y = พอร์ทัลของ Y · X = พอร์ทัลของ X · สองบัญชีต่างกัน (ราคา d4 · ที่ว่าง R5)", async () => {
    needK("main"); const p = `products/${f.prod.R.id}/availability?from=${f.dates.d2}&to=${f.dates.d8}&date=${f.dates.d4}`;
    const x = await g(K.main.raw, p), y = await g(await yKey(), p); okHit(x, "X"); okHit(y, "Y");
    eq([x.json.data, y.json.data], [await availWant("own", f.prod.R.id, f.dates.d2, f.dates.d8, f.dates.d4), await availWant("yown", f.prod.R.id, f.dates.d2, f.dates.d8, f.dates.d4)], "ตรงพอร์ทัลของตัวเอง");
    const pr = (h: Hit) => A(R(h.json.data).slots).filter((s) => s.price).map((s) => s.price); const lf = (h: Hit) => A(R(h.json.data).slots).find((s) => s.departureId === f.dep.R5)?.seatsLeft;
    ok(!isDeepStrictEqual(pr(x), pr(y)) && lf(x) !== lf(y), `X/Y เหมือนกัน ${fmt(pr(x))} ${lf(x)} ${lf(y)}`);
  });
  await st("E-5", "Liveaboard/สินค้าซ่อน: availability ของ Liveaboard THB (มีรอบ) · Liveaboard USD · DRAFT · ARCHIVED · Z (X ไม่ได้รับหน่วย) · สินค้าร้าน B · id ไม่มีจริง ⇒ 404 not_found รูปเดียวกัน (เทียบ body) · ตัวบวก Y บน Z ⇒ 200", async () => {
    needK("main"); const qs = `from=${f.dates.d2}&to=${f.dates.d8}`; const ds: Rec[] = [];
    for (const pid of [...hiddenX, rid("nopid")]) { const h = await g(K.main.raw, `products/${pid}/availability?${qs}`); eq([h.status, codeOf(h)], [404, "not_found"], `availability ${pid}`); ds.push(R(denial(h)).body as Rec); }
    ok(ds.every((d) => isDeepStrictEqual(d, ds[0])), `404 ต่างกัน ${fmt(ds).slice(0, 200)}`);
    okHit(await g(await yKey(), `products/${P.Z}/availability?${qs}`), "Y บน Z");
  });
  await st("E-6", "availability อินพุตผิด ⇒ 400 validation: ไม่มี from · to < from · ช่วง 15 วัน · 2026-02-30 · date นอกช่วง · พารามิเตอร์แปลก (limit) · from มี SQL · ตัวบวก ช่วง 14 วัน ⇒ 200", async () => {
    needK("main"); const p = `products/${f.prod.R.id}/availability`; const d2 = f.dates.d2;
    const bad = [`to=${d2}`, `from=${addDays(d2, 3)}&to=${d2}`, `from=${d2}&to=${addDays(d2, 14)}`, `from=2026-02-30&to=2026-03-01`, `from=${d2}&to=${addDays(d2, 3)}&date=${addDays(d2, 5)}`, `from=${d2}&to=${addDays(d2, 3)}&limit=5`, `from=${encodeURIComponent(`${d2}' OR 1=1--`)}&to=${d2}`];
    const got: string[] = []; for (const qs of bad) { const h = await g(K.main.raw, `${p}?${qs}`); got.push(`${h.status}:${codeOf(h)}`); }
    eq(got, bad.map(() => "400:validation"), "400"); okHit(await g(K.main.raw, `${p}?from=${d2}&to=${addDays(d2, 13)}`), "14 วัน");
  });
  const rowOf = (x: Rec) => ({ code: x.code, agentRef: x.agentRef, productTitle: R(x.product).titles, travelDate: x.travelDate, time: x.timeText, pax: x.pax, status: x.status, holdExpiresAt: x.holdExpiresAt });
  const ROW_KEYS = ["code", "agentRef", "productTitle", "travelDate", "time", "pax", "status", "holdExpiresAt"];
  await st("E-7", "K12 /bookings (X): ค่าเริ่มช่วง = พอร์ทัล · data = รายการพอร์ทัลฉาย 8 ช่อง · ชุดคีย์เคร่ง · productTitle {th en} · nextCursor null (รายการน้อย) · ทุก status (ALL HOLD ACTIVE NAMES_MISSING CANCELLED) ตรงพอร์ทัล", async () => {
    needK("main");
    for (const s of ["", "ALL", "HOLD", "ACTIVE", "NAMES_MISSING", "CANCELLED"]) {
      const h = await g(K.main.raw, `bookings${s ? `?status=${s}` : ""}`); okHit(h, `bookings ${s}`);
      const want = A(R(await (AU.portalBookings as AnyFn)(tok.own, { shopSlug: SA, ...(s ? { status: s } : {}) })).items).map(rowOf);
      eq([h.json.data, h.json.nextCursor], [want, null], `status ${s || "(ค่าเริ่ม)"}`);
      for (const r of A(h.json.data)) { keysAre(r, ROW_KEYS, "แถวการจอง"); keysAre(r.productTitle, ["th", "en"], "productTitle"); }
    }
    ok(A((await g(K.main.raw, "bookings")).json.data).some((r) => r.code === codeX0), "ไม่มีการจอง X0");
  });
  await st("E-8", "/bookings อินพุต: status แปลก · q=Jonas (ค้นชื่อลูกค้า — ไม่อยู่ในรายการพารามิเตอร์) · limit=1000 · cursor มั่ว · from ผิดรูป ⇒ 400 validation · from/to ช่วงที่ครอบ ⇒ ตรงพอร์ทัล", async () => {
    needK("main"); const got: string[] = [];
    for (const qs of ["status=NOPE", "q=Jonas", "limit=1000", `cursor=${hex(20)}`, "from=2026-13-01&to=2026-12-31"]) { const h = await g(K.main.raw, `bookings?${qs}`); got.push(`${h.status}:${codeOf(h)}`); }
    eq(got, ["400:validation", "400:validation", "400:validation", "400:validation", "400:validation"], "400");
    const rg = { from: f.dates.today, to: f.dates.d8 }; const h = await g(K.main.raw, `bookings?from=${rg.from}&to=${rg.to}`); okHit(h, "ช่วง");
    eq(h.json.data, A(R(await (AU.portalBookings as AnyFn)(tok.own, { shopSlug: SA, ...rg })).items).map(rowOf), "ช่วงตรงพอร์ทัล");
  });
  await st("E-9", "K12 /bookings/{X0}: ชุดคีย์เคร่ง (8 ช่อง + lines remitSatang commissionSatang payMethod) · lines ⊆ {paxType qty} · ค่าตรงพอร์ทัล · ไม่มี passengers/shopContact/leadName", async () => {
    needK("main"); const h = await g(K.main.raw, `bookings/${codeX0}`); okHit(h, "detail");
    keysAre(h.json.data, [...ROW_KEYS, "lines", "remitSatang", "commissionSatang", "payMethod"], "detail");
    for (const l of A(R(h.json.data).lines)) keysAre(l, ["paxType", "qty"], "line");
    const d = R(await (AU.portalBooking as AnyFn)(tok.own, { shopSlug: SA, code: codeX0 }));
    eq(h.json.data, { ...rowOf(d), lines: A(d.lines).map((l) => ({ paxType: l.paxType, qty: l.qty })), remitSatang: d.remitSatang, commissionSatang: d.commissionSatang, payMethod: d.payMethod }, "ตรงพอร์ทัล");
  });
  await st("E-10", "K6 การจองแยกบัญชี: รายการ X ไม่มีรหัสของ Y และกลับกัน · X ขอ /bookings/{Y} ⇒ 404 รูปเดียวกับรหัสไม่มีจริง · Y ขอ /bookings/{X0} ⇒ 404 · รหัสร้าน B บน slug A ⇒ 404 · ตัวบวก Y เห็นของตัวเอง", async () => {
    needK("main"); const yk = await yKey();
    const lx = A((await g(K.main.raw, "bookings")).json.data).map((r) => r.code), ly = A((await g(yk, "bookings")).json.data).map((r) => r.code);
    eq([lx.includes(codeY), ly.includes(codeX0), ly.includes(codeY)], [false, false, true], "รายการ");
    const none = denial(await g(K.main.raw, `bookings/TR-${hex(4).toUpperCase()}`)), xy = denial(await g(K.main.raw, `bookings/${codeY}`)), yx = denial(await g(yk, `bookings/${codeX0}`));
    eq([none.status, R(none.body).error && R(R(none.body).error).code], [404, "not_found"], "ไม่มีจริง");
    eq([R(xy).body, R(yx).body, R(xy).status, R(yx).status], [R(none).body, R(none).body, 404, 404], "ข้ามบัญชี");
    // ORACLE-EDIT A2.4 b (ผู้คุม): เลขจองนับต่อร้านต่อเดือน (trips/numbering.ts `TR-<งวด>-<seq>`) ⇒ รหัสแรกของร้าน B อาจชนรหัสของร้าน A ·
    //   (ก) รหัสร้าน B ที่ "ไม่มีในร้าน A" (คิวรีฐาน · ไม่พอ ⇒ จองร้าน B เพิ่มจนเลขพ้น) ⇒ 404 รูปเดียวกับรหัสไม่มีจริง
    //   (ข) รหัสที่ชนข้ามร้าน (ยืนยันด้วยคิวรี) ⇒ คีย์ร้าน A ได้การจองของร้าน A เท่านั้น (agentRef/วันเดินทาง = แถวร้าน A) หรือ 404 ถ้าแถวร้าน A ไม่ใช่ของ X
    if (codeB) {
      const inA = async (c: string) => R((await q(`SELECT "agentAccountId", "linkId", "agentRef", "travelDate"::text AS td FROM "TripBooking" WHERE "tenantId" = $1 AND code = $2`, [tA, c]))[0]);
      const freeB = async () => String(R((await q(`SELECT b.code FROM "TripBooking" b WHERE b."tenantId" = $1 AND NOT EXISTS (SELECT 1 FROM "TripBooking" a WHERE a."tenantId" = $2 AND a.code = b.code) ORDER BY b.code LIMIT 1`, [tB, tA]))[0]).code ?? "");
      let freeCode = await freeB();
      for (let i = 0; !freeCode && i < 12; i++) {
        const qv = R(await (AU.portalQuote as AnyFn)(tok.own, { shopSlug: SB, departureId: f.dep.B2, pax: [{ paxTypeId: f.prod.B.pt.ADULT, qty: 1 }] }));
        const r = R(await (AU.portalBook as AnyFn)(tok.own, { shopSlug: SB, departureId: f.dep.B2, pax: [{ paxTypeId: f.prod.B.pt.ADULT, qty: 1 }], booker: { name: "B Booker" }, expectedRemitSatang: qv.expectedRemitSatang, formKey: formKey() }));
        ok(r.ok === true, `จองร้าน B เพิ่ม ${fmt(r)}`); freeCode = await freeB();
      }
      ok(freeCode, "หารหัสร้าน B ที่ไม่ชนร้าน A ไม่ได้");
      eq(R(denial(await g(K.main.raw, `bookings/${freeCode}`))).body, R(none).body, `รหัสร้าน B ${freeCode} (ไม่มีในร้าน A)`);
      const rowA = await inA(codeB);
      INFO.push(`E-10 คิวรีฐาน: รหัสร้าน B ${codeB} ${rowA.td ? `ชนกับการจองร้าน A (td ${rowA.td} · agentRef ${String(rowA.agentRef)} · บัญชี ${rowA.agentAccountId === accX ? "X" : "อื่น"})` : "ไม่ชนร้าน A"} · ใช้ ${freeCode} เป็นรหัสร้าน B ที่ไม่ชน`);
      if (rowA.td) {
        const h = await g(K.main.raw, `bookings/${codeB}`);
        if (rowA.agentAccountId === accX && rowA.linkId === null) {
          okHit(h, "รหัสชน: คีย์ร้าน A");
          eq([R(h.json.data).code, R(h.json.data).agentRef, R(h.json.data).travelDate], [codeB, rowA.agentRef ?? null, rowA.td], "รหัสชน ⇒ การจองของร้าน A");
        } else eq(R(denial(h)).body, R(none).body, "รหัสชน (แถวร้าน A ไม่ใช่ของ X)");
      }
    }
    okHit(await g(yk, `bookings/${codeY}`), "Y ของตัวเอง");
  });
  const mediaWant = async (tag: string, extra: Rec = {}) => A(R(await (AU.portalMedia as AnyFn)(tok[tag], { shopSlug: SA, ...extra })).items);
  await st("E-11", "K12 /media: X = portalMedia ของ own (ชุดคีย์เคร่ง {id title caption kind url bytes product}) · ไม่มี Z/Liveaboard/ร้าน B · Y มี Z · ?productId=R ⇒ เฉพาะ R · ?productId=Z (X) ⇒ [] · พารามิเตอร์แปลก ⇒ 400", async () => {
    needK("main"); const h = await g(K.main.raw, "media"); okHit(h, "media");
    for (const it of A(h.json.data)) { keysAre(it, ["id", "title", "caption", "kind", "url", "bytes", "product"], "สื่อ"); if (it.product !== null) keysAre(it.product, ["id", "title"], "product"); }
    eq(h.json.data, await mediaWant("own"), "ตรงพอร์ทัล");
    const ids = A(h.json.data).map((x) => x.id); eq([ids.includes(MEDIA.Z), ids.includes(MEDIA.LVB), ids.includes(MEDIA.B), ids.includes(MEDIA.G)], [false, false, false, true], "ซ่อน");
    ok(A((await g(await yKey(), "media")).json.data).some((x) => x.id === MEDIA.Z), "Y ไม่เห็น Z");
    const r = await g(K.main.raw, `media?productId=${f.prod.R.id}`); okHit(r, "กรอง R"); eq(r.json.data, await mediaWant("own", { productId: f.prod.R.id }), "กรอง R ตรงพอร์ทัล");
    const z = await g(K.main.raw, `media?productId=${P.Z}`); eq([z.status, z.json.data], [200, []], "กรอง Z");
    const w = await g(K.main.raw, "media?kind=PDF"); eq([w.status, codeOf(w)], [400, "validation"], "พารามิเตอร์แปลก");
  });
  await st("E-12", "อินพุตแปลกที่ path: /bookings/<500 ตัว> · /bookings/' OR 1=1 -- · /products/<200 ตัว>/availability · /nope · /products/x/y/z · /bookings/{X0}/extra ⇒ ไม่ใช่ 200 และไม่ใช่ 5xx (400/404 · path ไม่รู้จัก = 404 not_found)", async () => {
    needK("main"); const got: string[] = [];
    const cases: [string[], string, number[]][] = [[["bookings", "A".repeat(500)], "", [400, 404]], [["bookings", "' OR 1=1 --"], "", [400, 404]], [["products", "x".repeat(200), "availability"], `from=${f.dates.d2}&to=${f.dates.d4}`, [400, 404]], [["nope"], "", [404]], [["products", "x", "y", "z"], "", [404]], [["bookings", codeX0, "extra"], "", [404]]];
    for (const [segs, qs, want] of cases) { const h = await hit("GET", SA, segs, qs, { key: K.main.raw }); if (!want.includes(h.status) || (want.length === 1 && codeOf(h) !== "not_found")) got.push(`${segs.join("/").slice(0, 30)} ⇒ ${h.status}:${codeOf(h)}`); }
    eq(got, [], "path แปลก");
  });
  await st("E-13", "K11 สแกนลึกทุกผล 200 ที่เก็บได้ (5 จุด · X และ Y): ไม่มีคีย์ต้องห้าม (tenantId agentAccountId unitId slotId leadName passengers shopContact phone email …) · ไม่มี PII (ชื่อ/เบอร์ผู้เดินทาง · ผู้จอง) · ไม่มีค่า id ภายใน (ร้าน บัญชี หน่วย สมาชิก ผู้ใช้ การจอง)", async () => {
    needK("main"); ok(BODIES.length >= 15, `เก็บผลได้น้อย ${BODIES.length}`);
    const keys = BODIES.flatMap((b4) => forbiddenIn(b4.data)); eq([...new Set(keys)].slice(0, 10), [], "คีย์ต้องห้าม");
    // ORACLE-EDIT A2.4 b (ผู้คุม · OQ280): URL CDN สาธารณะของสื่อมี `/t/<tenantId>/` ตั้งแต่ A2.4 a ⇒ ยกเว้นเฉพาะช่อง url ของรายการสื่อ (รูป {kind url bytes})
    //   จากการสแกนค่า — และ url นั้นเมื่อตัดส่วน `/t/<tA>/` ต้องไม่มีค่าต้องห้ามอื่น · ช่องอื่นทุกช่องสแกนตามเดิม
    const urls: string[] = [];
    const sansUrl = (v: unknown): unknown => Array.isArray(v) ? v.map(sansUrl) : v !== null && typeof v === "object"
      ? Object.fromEntries(Object.entries(v as Rec).map(([k, x]) => { const media = "kind" in (v as Rec) && "bytes" in (v as Rec); if (k === "url" && media && typeof x === "string") { urls.push(x); return [k, "<media-url>"]; } return [k, sansUrl(x)]; }))
      : v;
    const s = JSON.stringify(BODIES.map((b4) => sansUrl(b4.data)));
    const urlRest = urls.map((u) => u.split(`/t/${tA}/`).join("/t/<tA>/")).join("\n");
    eq([urls.length > 0, [tA, tB, uA, accX, accY, String(ownX.id), uid.own, PII.name].filter((v) => v && urlRest.includes(v))], [true, []], "url สื่อมีค่าต้องห้ามนอก /t/<tenantId>/");
    const vals: [string, string][] = [["ชื่อผู้เดินทาง", PII.name], ["เบอร์ผู้เดินทาง", PII.phone], ["ผู้จอง", PII.booker], ["เบอร์ผู้จอง", PII.bookerPhone], ["ผู้จอง Y", PII.yBooker], ["เบอร์ Y", PII.yPhone], ["tA", tA], ["tB", tB], ["uA", uA], ["uA2", uA2], ["accX", accX], ["accY", accY], ["member own", String(ownX.id)], ["user own", uid.own], ["booking X0", f.bookings[0]], ["booking Y", bookY]];
    eq(vals.filter(([, v]) => v && s.includes(v)).map(([n]) => n), [], "ค่าต้องห้าม");
  });
  await st("E-14", "ซอง: ผล 200 ทุกตัวมี requestId (req_+16hex) · ผลผิดพลาด 400/404 มี error{code message_th message_en} + requestId · ไม่มีหัว CORS แม้ส่ง Origin มา", async () => {
    needK("main"); ok(BODIES.every((b4) => /^req_[0-9a-f]{16}$/.test(String(b4.requestId)) && "data" in b4), "requestId ในผล 200");
    const e = await g(K.main.raw, "bookings?status=NOPE"); const er = R(e.json.error); ok(typeof er.message_th === "string" && typeof er.message_en === "string" && /^req_/.test(String(e.json.requestId)), `ซองผิดพลาด ${e.text.slice(0, 120)}`);
    const h = await g(K.main.raw, "products", { headers: { origin: "https://evil.example" } }); okHit(h, "origin");
    eq([...h.headers.keys()].filter((k) => /^access-control-/i.test(k)), [], "หัว CORS");
  });
  await st("E-15", "K13 เมธอดอื่น: POST PUT PATCH DELETE บน /products · /bookings/{X0} · /media (คีย์ถูก และไม่มีคีย์) ⇒ 405 method_not_allowed + Allow มี GET · ไม่ใช่ 200/404", async () => {
    needK("main"); const bad: string[] = [];
    for (const m of ["POST", "PUT", "PATCH", "DELETE"]) for (const segs of [["products"], ["bookings", codeX0], ["media"]]) for (const key of [K.main.raw, undefined]) {
      const h = await hit(m, SA, segs, "", key ? { key } : {}); if (h.status !== 405 || codeOf(h) !== "method_not_allowed" || !/\bGET\b/.test(h.headers.get("allow") ?? "")) bad.push(`${m} ${segs[0]} ${key ? "key" : "nokey"} ⇒ ${h.status}:${codeOf(h)} allow=${h.headers.get("allow")}`);
    }
    eq(bad.slice(0, 6), [], "405");
  });
  await st("E-16", "เพิกถอนมีผลคำขอถัดไป: คีย์ y ใช้ได้ ⇒ Y เพิกถอน ⇒ คำขอถัดไป 401 รูปเดียวกัน", async () => {
    const yk = await yKey(); okHit(await GET(yk, SA, "products"), "ก่อน"); ok((await revoke("yown", K.y.id)).ok === true, "เพิกถอน");
    await same401(await GET(yk, SA, "products"), "หลังเพิกถอน");
  });
  await st("E-17", "ไม่เขียนฐานจากจุดอ่าน: ลายนิ้วมือ (การจอง/hold/ผู้เดินทาง/รอบ/บัญชี/สมาชิก/โควตา/สื่อ/ไฟล์/audit/outbox/สมุด/คำขอ/คีย์ (ยกเว้น lastUsedAt)/session ของผู้ใช้ชุดนี้/OpsEvent) ก่อน = หลัง ชุดคำขอ 5 จุด + ผิดพลาด + 401 + 405", async () => {
    needK("main"); const t = new Date(); const a = await fingerprint(t);
    for (const p of ["products", `products/${f.prod.R.id}/availability?from=${f.dates.d2}&to=${f.dates.d8}&date=${f.dates.d4}`, "bookings", `bookings/${codeX0}`, "media", "bookings?status=NOPE", `bookings/${codeY}`, "nope"]) await GET(K.main.raw, SA, p);
    await GET(fakeKey(), SA, "bookings"); await GET(K.main.raw, SB, "bookings");
    for (const m of ["POST", "PUT", "PATCH", "DELETE"]) await hit(m, SA, ["bookings", codeX0], "", { key: K.main.raw });
    const b4 = await fingerprint(t); if (a !== b4) { const pa = a.split(" "), pb = b4.split(" "); throw new AssertFail(`ฐานเปลี่ยน: ${pa.filter((x, i) => x !== pb[i]).map((x) => x.split(":")[0]).join(", ")}`); }
  });

  // ORACLE-EDIT A2.4 b (ผู้คุม · คำตัดสินรอบ b): ซ่อนเรือ (Liveaboard) จากทางเอเจนซี่ทั้งหมดจนถึง L1.12 — การจองของสินค้า Liveaboard ไม่ออกทั้งรายการและรายละเอียด
  //   (วางท้ายกลุ่ม E: แถวการจองนี้ถูกสร้างหลัง E-7/E-17 ⇒ ไม่กระทบข้อเทียบพอร์ทัลเดิม · ล้างพร้อมฟิกซ์เจอร์)
  await st("E-18", "Liveaboard ซ่อนทั้งทาง: การจองของ X บนสินค้า Liveaboard (ตัวบวก: พอร์ทัลของ own เห็นในรายการ) ⇒ /bookings ไม่มีรหัสนี้ (ทุก status) · /bookings/{รหัส} ⇒ 404 body เท่ากับรหัสไม่มีจริง", async () => {
    needK("main");
    // ข้อนี้รันท้ายชุด: ถังต่อคีย์ (60/นาที) และถังอ่านของสมาชิก own ถูกใช้ไปมากโดยข้อก่อนหน้า ⇒ เริ่มถังใหม่ (แยกผลของข้อนี้จากเพดานอัตรา)
    await q(`DELETE FROM "ChatRateBucket" WHERE key = ANY($1::text[])`, [[`agency:api:${K.main.id}`, `agency:portal:read:${tA}:${accX}:${String(ownX.id)}`, `agency:portal:read:${tA}:${accX}`]]);
    const dep = R((await q(`SELECT id, "localDate"::text AS d FROM "TripDeparture" WHERE "productId" = $1 LIMIT 1`, [P.LVB]))[0]);
    ok(dep.id, "ไม่มีรอบของสินค้า Liveaboard");
    const lvbId = rid("bklvb"), lvbCode = `${codeX0.slice(0, Math.max(4, codeX0.length - 3))}${hex(1).toUpperCase()}V`.slice(0, 40);
    await q(`INSERT INTO "TripBooking" SELECT (jsonb_populate_record(NULL::"TripBooking", to_jsonb(b) || jsonb_build_object('id', $2::text, 'code', $3::text, 'publicTokenHash', $4::text, 'productId', $5::text, 'departureId', $6::text, 'travelDate', $7::text, 'agentRef', 'LVB-REF'))).* FROM "TripBooking" b WHERE b.id = $1`,
      [f.bookings[0], lvbId, lvbCode, sha256(`lvb-${lvbId}`), P.LVB, String(dep.id), String(dep.d)]);
    const por = A(R(await (AU.portalBookings as AnyFn)(tok.own, { shopSlug: SA })).items).map((x) => x.code);
    ok(por.includes(lvbCode), `ตัวบวก: พอร์ทัลไม่เห็นการจอง Liveaboard ${lvbCode} (${fmt(por)})`);
    INFO.push(`E-18 ข้อเท็จจริง: พอร์ทัล (portalBookings) แสดงการจอง Liveaboard ของเอเจนซี่ (${lvbCode}) — API ซ่อน`);
    for (const s0 of ["", "ALL", "ACTIVE"]) { const h = await GET(K.main.raw, SA, `bookings${s0 ? `?status=${s0}` : ""}`); okHit(h, `bookings ${s0}`); ok(!A(h.json.data).some((r) => r.code === lvbCode || r.agentRef === "LVB-REF"), `รายการ ${s0 || "(ค่าเริ่ม)"} มีการจอง Liveaboard`); }
    const none = denial(await GET(K.main.raw, SA, `bookings/TR-${hex(4).toUpperCase()}`)), lv = denial(await GET(K.main.raw, SA, `bookings/${lvbCode}`));
    eq([R(lv).status, R(lv).body], [404, R(none).body], "รายละเอียด Liveaboard");
  });
  // ═══════════════ ORACLE-EDIT A2.4 b r1 (ผู้คุม · รอบแก้จากผู้ตรวจโค้ดอิสระ) ═══════════════
  section("R1", "รอบแก้ r1: hold Liveaboard · cursor ทึบ · แค็ตตาล็อก · ตัวตน/INVITED · HEAD/OPTIONS · ถังแยกจากพอร์ทัล · ถัง IP");
  const yKey2 = async () => { if (!K.y2) await mustCreate("y2", "yown"); return K.y2.raw; }; // คีย์ y ถูกเพิกถอนใน E-16
  const resetApiBuckets = async () => { await q(`DELETE FROM "ChatRateBucket" WHERE key = ANY($1::text[])`, [[`agency:api:${K.main?.id ?? "-"}`, `agency:api:read:${tA}:${accX}`]]); };
  await st("R1-1", "hold ที่ไม่มีรหัสบนรอบ Liveaboard (ตัวบวก: พอร์ทัล HOLD เห็นแถวถือที่นี้) ไม่อยู่ใน /bookings?status=HOLD และ /bookings", async () => {
    needK("main"); await resetApiBuckets();
    const dep = R((await q(`SELECT id, "localDate"::text AS d FROM "TripDeparture" WHERE "productId" = $1 LIMIT 1`, [P.LVB]))[0]); ok(dep.id, "ไม่มีรอบ Liveaboard");
    const exp = new Date(Math.floor((Date.now() + 6 * HOUR) / 1000) * 1000);
    await ins("TripHold", { id: rid("hlvb"), tenantId: tA, unitId: uA, departureId: String(dep.id), channel: "AGENT_PORTAL", agentAccountId: accX, qtyPublic: 3, qtyAllot: 0, unitIds: [uA], purpose: "AGENT_HOLD", capKeyHash: `qc${hex(8)}`, requestHash: `qc${hex(8)}`, idempotencyKey: `qc-lvb-${hex(6)}`, status: "ACTIVE", expiresAt: exp });
    const sig = (r: Rec) => r.code === null && r.travelDate === dep.d && Number(r.pax) === 3 && r.holdExpiresAt === exp.toISOString();
    const por = A(R(await (AU.portalBookings as AnyFn)(tok.own, { shopSlug: SA, status: "HOLD" })).items);
    ok(por.some(sig), `ตัวบวก: พอร์ทัลไม่เห็น hold Liveaboard ${fmt(por).slice(0, 200)}`);
    for (const qs of ["bookings?status=HOLD", "bookings", "bookings?status=ALL"]) { const h = await GET(K.main.raw, SA, qs); okHit(h, qs); ok(!A(h.json.data).some(sig), `${qs} มี hold Liveaboard`); }
  });
  await st("R1-2", "nextCursor ทึบ: ถอด base64url แล้วไม่มี id สินค้าตัวท้ายหน้า/ร้าน/บัญชี · แก้ 1 ตัวอักษร ⇒ 400 · cursor ของบัญชี Y ใช้กับคีย์ X ⇒ 400 · cursor เดิม ⇒ 200", async () => {
    needK("main"); await resetApiBuckets();
    const h = await GET(K.main.raw, SA, "products"); okHit(h, "หน้า 1"); const cur = String(h.json.nextCursor ?? ""); ok(cur.length > 0, "ไม่มี nextCursor");
    const lastId = String(A(h.json.data).slice(-1)[0]?.id ?? ""); const dec = Buffer.from(cur, "base64url").toString("latin1");
    eq([cur.includes(lastId), dec.includes(lastId), [tA, accX, uA, lastId].filter((v) => v && (cur.includes(v) || dec.includes(v)))], [false, false, []], "cursor มี id ภายใน");
    const i0 = Math.floor(cur.length / 2); const bad = `${cur.slice(0, i0)}${cur[i0] === "A" ? "B" : "A"}${cur.slice(i0 + 1)}`;
    const hb = await GET(K.main.raw, SA, `products?cursor=${encodeURIComponent(bad)}`); eq([hb.status, codeOf(hb)], [400, "validation"], "cursor แก้ 1 ตัว");
    const hy = await GET(await yKey2(), SA, "products"); const cy = String(hy.json.nextCursor ?? "");
    if (cy) { const hx = await GET(K.main.raw, SA, `products?cursor=${encodeURIComponent(cy)}`); eq([hx.status, codeOf(hx)], [400, "validation"], "cursor ของ Y"); } else INFO.push("R1-2: Y ไม่มี nextCursor (ข้ามข้อ cursor ข้ามบัญชี)");
    okHit(await GET(K.main.raw, SA, `products?cursor=${encodeURIComponent(cur)}`), "cursor เดิม");
    const hbk = await GET(K.main.raw, SA, `bookings?cursor=${encodeURIComponent(cur)}`); eq([hbk.status, codeOf(hbk)], [400, "validation"], "cursor ของ products ใช้กับ bookings");
  });
  await st("R1-3", "แค็ตตาล็อก: สินค้าทัวร์ USD (ฐานไม่ยอม ⇒ ข้ามพร้อมเหตุผล) · สินค้าในหน่วยที่ปิด (PAUSED) ⇒ availability 404 รูปเดียว · ตัวบวก หน่วย ACTIVE ⇒ 200", async () => {
    needK("main"); await resetApiBuckets(); const yk = await yKey2();
    try { await mkProduct("usd", uA, { currency: "USD" }); throw new AssertFail("ฐานยอมสินค้าทัวร์ USD — ต้องทดสอบ availability 404"); }
    catch (e) { if (e instanceof AssertFail) throw e; INFO.push(`R1-3: ข้ามสินค้าทัวร์ USD — CHECK TripProduct_thb_unless_liveaboard_check ปฏิเสธ (${errMsg(e).slice(0, 80)})`); }
    const uC = rid("uc"); await ins("BusinessUnit", { id: uC, tenantId: tA, type: "TRIPS", status: "ACTIVE", name: "ทริป c", slug: `trips-a21b-uc-${STAMP}`, settings: { timezone: "Asia/Bangkok" } });
    const pC = await mkProduct("closed", uC, { depDate: f.dates.d4 }); const qs = `from=${f.dates.d2}&to=${f.dates.d8}`;
    okHit(await GET(yk, SA, `products/${pC}/availability?${qs}`), "ตัวบวก หน่วย ACTIVE");
    await q(`UPDATE "BusinessUnit" SET status = 'PAUSED' WHERE id = $1`, [uC]);
    const h = await GET(yk, SA, `products/${pC}/availability?${qs}`), none = await GET(yk, SA, `products/${rid("nopid")}/availability?${qs}`);
    eq([h.status, R(denial(h)).body], [404, R(denial(none)).body], "หน่วยปิด");
  });
  await st("R1-4", "ตัวตนของบัญชี X (AgentIdentity) ถูกระงับ ⇒ คีย์ main 401 รูปเดียวกัน · บัญชี X เป็น INVITED ⇒ 401 รูปเดียวกัน · คืนค่า ⇒ 200", async () => {
    needK("main"); await resetApiBuckets();
    const st0 = String(R((await q(`SELECT status FROM "AgentIdentity" WHERE id = $1`, [idnX]))[0]).status ?? "ACTIVE");
    try { await q(`UPDATE "AgentIdentity" SET status = 'SUSPENDED' WHERE id = $1`, [idnX]); await same401(await GET(K.main.raw, SA, "products"), "ตัวตนระงับ"); }
    finally { await q(`UPDATE "AgentIdentity" SET status = $2 WHERE id = $1`, [idnX, st0]); }
    try { await accStatus("INVITED"); await same401(await GET(K.main.raw, SA, "products"), "INVITED"); } finally { await accStatus("ACTIVE"); }
    okHit(await GET(K.main.raw, SA, "products"), "คืนค่า");
  });
  await st("R1-5", "HEAD ⇒ 405 + Allow: GET · OPTIONS ⇒ 204 + Allow = GET · ทั้งคู่ไม่มีหัว CORS (แม้ส่ง Origin) · ไม่แตะถังคีย์ · ไม่เขียน lastUsedAt", async () => {
    needK("main"); await resetApiBuckets(); await q(`UPDATE "AgentApiKey" SET "lastUsedAt" = NULL WHERE id = $1`, [K.main.id]);
    const bk = `agency:api:${K.main.id}`; const b0 = await bucketCount(bk);
    const o = { key: K.main.raw, headers: { origin: "https://evil.example", "access-control-request-method": "GET" } };
    const hd = await hit("HEAD", SA, ["products"], "", o), op = await hit("OPTIONS", SA, ["products"], "", o);
    eq([hd.status, /\bGET\b/.test(hd.headers.get("allow") ?? ""), op.status, op.headers.get("allow"), [...hd.headers.keys(), ...op.headers.keys()].filter((k) => /^access-control-/i.test(k))], [405, true, 204, "GET", []], "HEAD/OPTIONS");
    eq([await bucketCount(bk), (await keyRow(K.main.id)).lastUsedAt ?? null], [b0, null], "ถังคีย์/lastUsedAt");
  });
  await st("R1-6", "ถังแยก: ยิงจุดอ่าน 60 ครั้งด้วยคีย์ (5 จุด) ⇒ ถังอ่านพอร์ทัลของสมาชิก own และของบัญชีไม่ขยับ · ถังอ่านพอร์ทัลเต็ม (600/2,000) ⇒ API ทั้ง 5 จุดยัง 200", async () => {
    needK("main"); await resetApiBuckets();
    const rm = `agency:portal:read:${tA}:${accX}:${String(ownX.id)}`, ra = `agency:portal:read:${tA}:${accX}`;
    const paths = ["products", `products/${f.prod.R.id}/availability?from=${f.dates.d2}&to=${f.dates.d8}&date=${f.dates.d4}`, "bookings", `bookings/${codeX0}`, "media"];
    const m0 = await bucketCount(rm), a0 = await bucketCount(ra); const bad: string[] = [];
    for (let i = 0; i < 60; i++) { const p0 = paths[i % paths.length]; const h = await GET(K.main.raw, SA, p0); if (h.status !== 200) bad.push(`${p0.split("?")[0]} ${h.status}`); }
    eq([bad.slice(0, 5), await bucketCount(rm), await bucketCount(ra)], [[], m0, a0], "ถังพอร์ทัลขยับ/คำขอล้ม");
    await resetApiBuckets();
    try {
      await bucketSet(rm, 600); await bucketSet(ra, 2000); const got: string[] = [];
      for (const p0 of paths) { const h = await GET(K.main.raw, SA, p0); if (h.status !== 200) got.push(`${p0.split("?")[0]} ${h.status}:${codeOf(h)}`); }
      eq(got, [], "พอร์ทัลเต็ม ⇒ API ต้องไม่ติด");
    } finally { await q(`DELETE FROM "ChatRateBucket" WHERE key = ANY($1::text[])`, [[rm, ra]]); }
  });
  await st("R1-7", "ถัง IP (120/นาที ก่อนหาร้าน): คีย์มั่วจาก IP เดียว 120 ครั้ง ⇒ 401 · ครั้งที่ 121 ⇒ 429 rate_limited + Retry-After และไม่มีคิวรีตาราง Tenant/BusinessUnit · IP อื่น ⇒ 401", async () => {
    await route(); const ip = `10.${b()}.${b()}.${b()}`; const o = { headers: { "x-real-ip": ip } };
    const codes = new Set<number>(); for (let i = 0; i < 120; i++) codes.add((await GET(fakeKey(), SA, "products", o)).status);
    const c = await qcount(() => GET(fakeKey(), SA, "products", o)); const ra = Number(c.r.headers.get("retry-after"));
    eq([[...codes], c.r.status, codeOf(c.r), ra >= 1 && ra <= 60, c.log.filter((x) => /"(Tenant|BusinessUnit)"/.test(x)).length], [[401], 429, "rate_limited", true, 0], `ถัง IP ${c.r.text.slice(0, 100)}`);
    eq((await GET(fakeKey(), SA, "products", { headers: { "x-real-ip": `10.${b()}.${b()}.${b()}` } })).status, 401, "IP อื่น");
    await q(`DELETE FROM "ChatRateBucket" WHERE key LIKE 'agency:api:ip:%' AND "createdAt" >= $1`, [T0]);
  });
  if (INFO.length) for (const x of INFO) console.log(`  ℹ️ ${x}`);
  exitCode = cks.some((c) => c.res !== "PASS") ? 1 : 0;
} catch (e) {
  record("FATAL", "ข้อสอบล้มกลางทาง (ไม่ควรเกิด)", "FAIL", errMsg(e));
  exitCode = 1;
} finally {
  try {
    const ids = new Set(keyIds);
    if (tenantsForCleanup.length) for (const r of await q(`SELECT id FROM "AgentApiKey" WHERE "tenantId" = ANY($1::text[])`, [tenantsForCleanup])) ids.add(String(r.id));
    if (ids.size) await q(`DELETE FROM "ChatRateBucket" WHERE key = ANY($1::text[])`, [[...ids].map((i) => `agency:api:${i}`)]);
  } catch (e) { console.log(`  ⚠️ ลบถังคีย์: ${errMsg(e)}`); }
  try { await dropPortalFixture(); } catch (e) { console.log(`  ⚠️ dropPortalFixture: ${errMsg(e)}`); }
  try {
    const left = R((await q(`SELECT (SELECT count(*)::int FROM "Tenant" WHERE slug LIKE 'trips-a21b-%') AS t, (SELECT count(*)::int FROM "AgentApiKey" WHERE "tenantId" = ANY($1::text[])) AS k, (SELECT count(*)::int FROM "ChatRateBucket" WHERE key = ANY($2::text[])) AS b, (SELECT count(*)::int FROM "AgentIdentity" WHERE "displayName" LIKE 'a21bqc%') AS i, (SELECT count(*)::int FROM "AgentLogin" WHERE subject LIKE 'trips-a21b-a24b-%') AS l`, [tenantsForCleanup, [...keyIds].map((i) => `agency:api:${i}`)]))[0]);
    console.log(`  🧹 หลังลบ: ร้านชั่วคราว ${left.t} · คีย์ ${left.k} · ถังคีย์ ${left.b} · ตัวตน ${left.i} · ล็อกอิน ${left.l}`);
    if ([left.t, left.k, left.b, left.i, left.l].some((x) => num(x) !== 0)) { record("CLEAN", "ล้างฐานหลังชุดครบ", "FAIL", fmt(left)); exitCode = 1; }
  } catch (e) { console.log(`  ⚠️ ตรวจหลังลบ: ${errMsg(e)}`); }
  try { const gp = globalThis as unknown as { prisma?: { $disconnect?: () => Promise<void> } }; await gp.prisma?.$disconnect?.(); } catch { /* */ }
  await pool.end().catch(() => undefined); await appPool.end().catch(() => undefined);
}
const by = (r: Res) => cks.filter((c) => c.res === r).map((c) => c.id);
const groupsOut: Record<string, string> = {};
for (const c of cks) { const gk = c.id.replace(/-\d+$/, ""); const [p0, t0] = (groupsOut[gk] ?? "0/0").split("/").map(Number); groupsOut[gk] = `${(p0 ?? 0) + (c.res === "PASS" ? 1 : 0)}/${(t0 ?? 0) + 1}`; }
console.log(`\n===== QC TRIPS A2.4b · คีย์ API เอเจนซี่ + จุดอ่าน 5 จุด =====\nผ่าน ${by("PASS").length}/${cks.length} · ยังไม่สร้าง ${by("NOTBUILT").length} · พัง ${by("FAIL").length}`);
console.log(`ต่อกลุ่ม: ${Object.entries(groupsOut).map(([gk, v]) => `${gk} ${v}`).join(" · ")}${PROVISIONAL.length ? `\n[ชั่วคราว]: ${PROVISIONAL.join(", ")}` : ""}`);
if (by("FAIL").length) console.log(`พัง: ${by("FAIL").join(", ")}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ suite: LABEL, total: cks.length, passed: by("PASS").length, notBuilt: by("NOTBUILT"), failed: [...by("FAIL"), ...by("NOTBUILT")], broken: by("FAIL"), skipped: [], provisional: PROVISIONAL, groups: groupsOut })}`);
process.exit(exitCode);
