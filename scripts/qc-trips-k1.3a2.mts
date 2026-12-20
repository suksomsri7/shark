// QC — TRIPS K1.3 รอบ a2 (เต็ม) = ชั้นหน้าเว็บไม่ล็อกอิน «src/lib/platform/ticket-buy.ts» (+ ticket-buy-core.ts) · หนี้ a1 publicEventsOf
// oracle ของผู้เขียนข้อสอบรอบ 0 — ผู้สร้างห้ามแก้ไฟล์นี้ (แย้ง = wo-notes · ผู้คุมตัดสิน · ORACLE-EDIT เฉพาะผู้คุม/ผู้เขียนข้อสอบ)
// สัญญา: ledger/trips-briefs/K1.3-current.md (รอบ a2) · K1.3.md §3.6 §5 · OQ279 (Q8 Q10) · ตารางสัญญาที่ตรึง: ledger/wo-notes/trips-K1.3a2-oracle.md
//
// กลุ่ม: PC ตัวควบคุมบวก · G golden (เขียวทั้งก่อน/หลัง a2) · S กติกาไฟล์ (grep/diff) · D คุกกี้รหัสเครื่อง · R ถังกันยิง · N nonce/กดซ้ำ
//        T token ในคุกกี้ httpOnly · X ขโมย/เดา · M ตารางแปลงรหัส · W สวิตช์ · E หนี้ publicEventsOf · K ชุดคีย์เคร่ง/ไม่มี id ภายใน · O ต้นทาง/ปล่อย/ยกเลิก · I ตัวนับ
// NOTBUILT: ทุกข้อนอก PC/G ⇒ 🚧 เมื่อยังไม่มี `@/lib/platform/ticket-buy` (9 ฟังก์ชัน) หรือ core (`TICKET_COOKIES` `ticketBuyFailOf` `TICKET_BUY_ERROR_CODES`) · หลังสร้างต้องเขียวทุกข้อ
//
// ═══ ตัวกลายพันธุ์ที่ชุดนี้ต้องจับ (ผู้คุมพิสูจน์กัดหลังสร้าง · ≥ 10) ═══
// MU-1  clientKey = IP (หรือ HMAC ของ IP)                         ⇒ D-5 D-7
// MU-2  รับคุกกี้เครื่องโดยไม่ตรวจลายเซ็น (ใช้ส่วน id ตรง)          ⇒ D-3 D-4
// MU-3  ถังกันยิงใช้คีย์จากคุกกี้แทน IP                             ⇒ R-2
// MU-4  ถังพัง ⇒ ผ่าน (fail-open)                                  ⇒ R-4
// MU-5  ไม่ตรวจ nonce / ไม่ผูก purpose หรือร้าน                    ⇒ N-4
// MU-6  คีย์ hold/confirm สุ่มใหม่ทุกครั้ง (ไม่ผูก nonce)            ⇒ N-1 N-2
// MU-7  ยืนยันซ้ำ (token ว่าง) แล้วเขียน tk_ord ทับ                  ⇒ N-3
// MU-8  ส่ง token/holdId ออกในผล หรือ holdId ดิบ/base64 ใน tk_hold   ⇒ T-1 T-2 K-2
// MU-9  คุกกี้ไม่ httpOnly / SameSite ไม่ใช่ lax / path ผิด          ⇒ D-1 T-1 T-2
// MU-10 รับ code ออเดอร์จากพารามิเตอร์แล้วหา token เอง (ไม่ดูคุกกี้) ⇒ X-3
// MU-11 ส่ง details/messageTh ของบริการต่อ · รหัสหลุดตาราง            ⇒ M-1 M-2 M-4
// MU-12 ไม่ตรวจสวิตช์ (เส้นขายเปิดตอนปิด)                            ⇒ W-1 W-2
// MU-13 publicEventsOf ไม่กรองชั้น PRODUCT / วนอ่านต่ออีเวนต์           ⇒ E-1 E-2 W-3
// MU-14 ไม่มี SESSION_SECRET แล้วใช้กุญแจสำรอง                       ⇒ K-3
// MU-15 ไม่เทียบ seen กับยอดของ hold                                 ⇒ N-6
// MU-16 platform อ่านค่าตั้ง/ตารางเอง                                ⇒ S-1
//
// 🔴 ร้านชั่วคราว slug `trips-k13a2-*` ลบใน finally (กวาดค้างตอนเริ่ม) · แถวถัง `ChatRateBucket` key `ticket:%` ที่สร้างระหว่างรันลบใน finally
// 🔴 IP ทดสอบ = 198.18.x.y สุ่มต่อข้อ (ถังไม่ข้ามข้อ) · เวลาฟอร์มส่ง opts.now = เวลาออก nonce + 2 วิ · exit FAIL ⇒ 1 · NOTBUILT ⇒ 2 · เขียวครบ ⇒ 0
// รัน: bash scripts/iso.sh bash scripts/qc-trips.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-trips-k1.3a2.mts
import { createHash, randomBytes } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { isDeepStrictEqual } from "node:util";
import pg from "pg";
import { loadTripsQcEnv } from "./trips-qc-env.mjs";

const LABEL = "qc-trips-k1.3a2";
loadTripsQcEnv(LABEL);
if (process.env.CI) { console.error(`🔴 ${LABEL}: ห้าม export CI`); process.exit(4); }
pg.defaults.parseInputDatesAsUTC = true;
pg.types.setTypeParser(1114, (s: string) => new Date(`${s.replace(" ", "T")}Z`));
pg.types.setTypeParser(1082, (s: string) => s);
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

type Res = "PASS" | "FAIL" | "SKIP" | "NOTBUILT";
type Rec = Record<string, unknown>;
type AnyFn = (...a: unknown[]) => unknown;
const cks: { id: string; res: Res; why: string }[] = [];
class AssertFail extends Error {}
class NotBuilt extends Error {}
const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e)).replace(/\s+/g, " ").slice(0, 300);
const fmt = (v: unknown): string => { try { return (JSON.stringify(v) ?? String(v)).slice(0, 600); } catch { return String(v); } };
const ok = (c: unknown, why: string): void => { if (!c) throw new AssertFail(why); };
const eq = (a: unknown, e: unknown, what: string): void => { if (!isDeepStrictEqual(a, e)) throw new AssertFail(`${what}: ได้ ${fmt(a)} ต้องเป็น ${fmt(e)}`); };
const ONLY = (process.env.K13_ONLY ?? "").split(",").map((x) => x.trim()).filter(Boolean);
const record = (id: string, name: string, res: Res, why: string) => {
  cks.push({ id, res, why });
  const icon = res === "PASS" ? "✅" : res === "FAIL" ? "❌" : res === "NOTBUILT" ? "🚧" : "⏭️ ";
  console.log(`  ${icon} [${id}] ${name}${res !== "PASS" && why ? ` — ${res === "NOTBUILT" ? "ยังไม่สร้าง: " : ""}${why}` : ""}`);
};
const st = async (id: string, name: string, fn: () => unknown | Promise<unknown>) => {
  if (ONLY.length && !id.startsWith("PC-") && !ONLY.some((p) => id === p || id.startsWith(`${p}-`))) { record(id, name, "SKIP", "K13_ONLY"); return; }
  try { await fn(); record(id, name, "PASS", ""); }
  catch (e) { record(id, name, e instanceof NotBuilt ? "NOTBUILT" : "FAIL", e instanceof AssertFail || e instanceof NotBuilt ? e.message : `throw: ${errMsg(e)}`); }
};
const groupLine = (g: string) => { const m = cks.filter((c) => c.id.split("-")[0] === g); console.log(`  ── สรุป ${g}: ผ่าน ${m.filter((c) => c.res === "PASS").length}/${m.length} · ยังไม่สร้าง ${m.filter((c) => c.res === "NOTBUILT").length}`); };
const asRec = (v: unknown): Rec | null => (v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Rec) : null);
const asArr = (v: unknown): Rec[] => (Array.isArray(v) ? v.map((x) => asRec(x) ?? {}) : []);
const tryImport = async (spec: string): Promise<{ mod: Rec | null; err: string }> => { try { return { mod: asRec(await import(spec)), err: "" }; } catch (e) { return { mod: null, err: errMsg(e) }; } };
const STAMP = `${Date.now().toString(36)}${randomBytes(2).toString("hex")}`;
const hex = (n = 6) => randomBytes(n).toString("hex");
const rid = (p: string) => `k13a2_${p}_${Date.now().toString(36)}${hex(3)}`;
const ikey = () => `qck13a2${hex(6)}`;
const SLUG = "trips-k13a2-", EMAIL_PREFIX = "trips-k13a2-";
const addMin = (d: Date, m: number) => new Date(d.getTime() + m * 60_000);
const DAY = 86_400_000;
const ymd = (d: Date) => new Date(d.getTime() + 7 * 3_600_000).toISOString().slice(0, 10);
const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");
const keysOf = (o: unknown) => Object.keys(asRec(o) ?? {}).sort();
const keysEq = (o: unknown, want: string[], what: string) => eq(keysOf(o), [...want].sort(), `ชุดคีย์ ${what}`);
const usedIps = new Set<string>();
const newIp = (): string => { for (;;) { const ip = `198.18.${1 + Math.floor(Math.random() * 254)}.${1 + Math.floor(Math.random() * 254)}`; if (!usedIps.has(ip)) { usedIps.add(ip); return ip; } } };

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 20 });
const q = async <T extends pg.QueryResultRow = pg.QueryResultRow>(sql: string, params: unknown[] = []) => (await pool.query<T>(sql, params)).rows;
type ColRow = { column_name: string; data_type: string; is_nullable: string; column_default: string | null };
const colCache = new Map<string, ColRow[]>();
const cols = async (t: string) => { if (!colCache.has(t)) colCache.set(t, await q<ColRow>(`SELECT column_name, data_type, is_nullable, column_default FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = $1`, [t])); return colCache.get(t) ?? []; };
async function insertRow(table: string, vals: Rec): Promise<string> {
  const v: Rec = { ...vals }; const cs = await cols(table); const names = new Set(cs.map((c) => c.column_name));
  for (const k of Object.keys(v)) if (!names.has(k)) delete v[k];
  for (const c of cs) { if (c.column_name in v || c.is_nullable === "YES" || c.column_default !== null) continue; const t = c.data_type;
    if (c.column_name === "id") { v.id = rid("id"); continue; }
    v[c.column_name] = c.column_name.endsWith("At") || t.startsWith("timestamp") ? new Date() : t === "text" ? `qc${hex(4)}` : t === "integer" ? 0 : t === "boolean" ? false : t === "jsonb" ? "{}" : t === "date" ? "2027-03-01" : null; }
  const keys = Object.keys(v);
  await pool.query(`INSERT INTO "${table}" (${keys.map((k) => `"${k}"`).join(", ")}) VALUES (${keys.map((_, i) => `$${i + 1}`).join(", ")})`, keys.map((k) => { const x = v[k]; return x !== null && typeof x === "object" && !(x instanceof Date) && !Array.isArray(x) ? JSON.stringify(x) : x; }));
  return String(v.id ?? "");
}
async function cleanupTenants(tids: string[]) {
  if (!tids.length) return;
  let pending = (await q<{ t: string }>(`SELECT c.table_name AS t FROM information_schema.columns c JOIN information_schema.tables t ON t.table_name = c.table_name AND t.table_schema = c.table_schema WHERE c.table_schema = current_schema() AND c.column_name = 'tenantId' AND t.table_type = 'BASE TABLE'`)).map((r) => r.t).filter((t) => t !== "Tenant");
  for (let pass = 0; pass < 14 && pending.length; pass++) { const next: string[] = []; for (const t of pending) { try { await pool.query(`DELETE FROM "${t}" WHERE "tenantId" = ANY($1::text[])`, [tids]); } catch { next.push(t); } } pending = next; }
  if (pending.length) console.log(`  ⚠️ cleanup: ลบไม่หมด ${pending.join(", ")}`);
  try { await pool.query(`DELETE FROM "Tenant" WHERE id = ANY($1::text[])`, [tids]); } catch (e) { console.log(`  ⚠️ cleanup tenant: ${errMsg(e)}`); }
}
async function cleanupUsers() {
  try { const us = (await q<{ id: string }>(`SELECT id FROM "User" WHERE email LIKE $1`, [`${EMAIL_PREFIX}%`])).map((r) => r.id); if (!us.length) return;
    for (const t of ["Membership", "Session"]) { try { await pool.query(`DELETE FROM "${t}" WHERE "userId" = ANY($1::text[])`, [us]); } catch { /* */ } }
    await pool.query(`DELETE FROM "User" WHERE id = ANY($1::text[])`, [us]); } catch (e) { console.log(`  ⚠️ ลบ user: ${errMsg(e)}`); }
}
const tenantIds: string[] = [];

// ── ข้อคงที่ I-1/I-1c (สำเนาจาก qc-trips-k1.3a1 · นิยามเดียวกัน) ──
const GROUPS = ["WEB", "COUNTER", "AGENT_PORTAL", "OTA"];
const QG_SQL = (x: string) => `(CASE WHEN ${x} IN ('WEB','LIFF','EMBED','CHAT_AI','API','ONLINE') THEN 'WEB' WHEN ${x} IN ('COUNTER','POS','STAFF') THEN 'COUNTER' WHEN ${x} IN ('AGENT_PORTAL','AGENT_LINK','AGENT_API') THEN 'AGENT_PORTAL' WHEN ${x} IN ('OTA','IMPORT') THEN 'OTA' END)`;
const I1C_SQL = `SELECT
  (SELECT count(*)::int FROM "TicketAdmission" a JOIN "TicketOrder" o ON o.id = a."orderId" AND o."tenantId" = a."tenantId" JOIN "TicketType" t ON t.id = a."ticketTypeId" AND t."tenantId" = a."tenantId"
     JOIN "TicketEvent" e ON e.id = t."eventId" AND e."tenantId" = t."tenantId" JOIN "TicketSession" s ON s.id = $3 AND s."tenantId" = $1 AND s."unitId" = $2 AND s."eventId" = t."eventId"
     LEFT JOIN "TicketSession" own ON own.id = a."sessionId" AND own."tenantId" = a."tenantId" AND own."eventId" = t."eventId" LEFT JOIN "TicketHold" oh ON oh.id = o."holdId" AND oh."tenantId" = o."tenantId"
    WHERE a."tenantId" = $1 AND ($4::text IS NULL OR a."ticketTypeId" = $4) AND a.status::text <> 'VOID' AND o.status::text IN ('PENDING','PAID') AND (oh.id IS NULL OR oh.status <> 'ACTIVE')
      AND (own.id = s.id OR (own.id IS NULL AND s."startsAt" = e."startAt"))
      AND ($5::text IS NULL OR (CASE WHEN oh.id IS NOT NULL THEN ${QG_SQL("oh.channel")} WHEN o.channel = 'ONLINE' THEN 'WEB' ELSE 'COUNTER' END) = $5)) AS sold,
  (SELECT COALESCE(sum((l ->> 'qty')::int), 0)::int FROM "TicketHold" h CROSS JOIN LATERAL jsonb_array_elements(h.lines) l
    WHERE h."tenantId" = $1 AND h."unitId" = $2 AND h."sessionId" = $3 AND h.status = 'ACTIVE' AND ($4::text IS NULL OR COALESCE(l ->> 'ticketTypeId', l ->> 'paxTypeId') = $4) AND ($5::text IS NULL OR ${QG_SQL("h.channel")} = $5)) AS held`;
type QRow = { id: string; sessionId: string; ticketTypeId: string | null; channel: string; quota: number; sold: number; held: number };
async function balance(eventId: string): Promise<string[]> {
  const bad: string[] = []; let rows = 0;
  for (const s of await q<{ id: string; sold: number; held: number; tenantId: string; unitId: string }>(`SELECT id, sold, held, "tenantId", "unitId" FROM "TicketSession" WHERE "eventId" = $1`, [eventId])) {
    let ss = 0, sh = 0;
    for (const r of await q<QRow>(`SELECT * FROM "TicketChannelQuota" WHERE "sessionId" = $1`, [s.id])) {
      rows++;
      if (r.channel !== "*" && !GROUPS.includes(r.channel)) { bad.push(`ชื่อดิบ ${r.channel}`); continue; }
      const x = (await q<{ sold: number; held: number }>(I1C_SQL, [s.tenantId, s.unitId, s.id, r.ticketTypeId, r.channel === "*" ? null : r.channel]))[0];
      if (r.sold !== x.sold || r.held !== x.held) bad.push(`${s.id.slice(-5)} ${r.ticketTypeId ? "t" : "all"}/${r.channel} ${r.sold}/${r.held} ≠ ${x.sold}/${x.held}`);
      if (r.channel === "*" && r.ticketTypeId) { ss += r.sold; sh += r.held; }
    }
    if (s.sold !== ss || s.held !== sh) bad.push(`session ${s.id.slice(-5)} ${s.sold}/${s.held} ≠ Σ ${ss}/${sh}`);
  }
  if (rows === 0) bad.push("ไม่มีแถวตัวนับให้ตรวจ (ฟิกซ์เจอร์ผิด)");
  return bad;
}

// ── ตัวนับคำสั่ง SQL ของแอป (Prisma adapter-pg → pg.Client.prototype.query · ตัวควบคุมบวก PC-3) ──
let sqlCounting = false, sqlCount = 0;
{
  const proto = (pg.Client as unknown as { prototype: Rec }).prototype;
  const orig = proto.query as AnyFn;
  proto.query = function (this: unknown, ...a: unknown[]) { if (sqlCounting) sqlCount++; return orig.apply(this, a); };
}
const countSql = async (fn: () => Promise<unknown>): Promise<number> => { sqlCount = 0; sqlCounting = true; try { await fn(); } finally { sqlCounting = false; } return sqlCount; };

// ── คุกกี้: โถจำลองเบราว์เซอร์ ──
type Cookie = { name: string; value: string; maxAgeSec: number; path: string; httpOnly: boolean; sameSite: string; secure: boolean };
class Jar {
  m = new Map<string, string>();
  obj(): Record<string, string> { return Object.fromEntries(this.m); }
  apply(r: Rec): Rec { for (const c of asArr(r.setCookies)) { const name = String(c.name); if (typeof c.maxAgeSec === "number" && c.maxAgeSec <= 0) this.m.delete(name); else this.m.set(name, String(c.value)); } return r; }
  clone(): Jar { const j = new Jar(); for (const [k, v] of this.m) j.m.set(k, v); return j; }
}
const cookiesOf = (r: Rec, name: string): Cookie[] => asArr(r.setCookies).filter((c) => c.name === name) as unknown as Cookie[];
const body = (r: Rec): Rec => { const { setCookies: _x, ...rest } = r; return rest; };
const FAIL_KEYS = new Set(["ok", "code", "setCookies", "fields", "totalSatang", "retryAfterSec", "reason"]);
const failShapeOk = (r: Rec, what: string) => { ok(r.ok === false, `${what}: ต้องพลาด ${fmt(r)}`); const extra = Object.keys(r).filter((k) => !FAIL_KEYS.has(k)); eq(extra, [], `${what}: คีย์เกินในผลพลาด`); ok(Array.isArray(r.setCookies), `${what}: ไม่มี setCookies`); };
const ORDER_VIEW_KEYS = ["serverNow", "code", "status", "cancelReason", "source", "eventName", "session", "lines", "totalSatang", "holdExpiresAt", "phoneMasked", "policy", "slip", "tickets"];
const SELL_CODES = ["VALIDATION", "NOT_FOUND", "FORBIDDEN", "KIND_NOT_SUPPORTED", "CURRENCY_NOT_ALLOWED", "SOLD_OUT", "INSUFFICIENT_ALLOTMENT", "BERTH_TAKEN", "SLOT_CLOSED", "CUTOFF_PASSED", "PRICE_CHANGED", "BELOW_MIN_SELL_PRICE", "DISCOUNT_OVER_CAP", "HOLD_EXPIRED", "HOLD_NOT_FOUND", "HOLD_LIMIT", "AGENT_SUSPENDED", "CREDIT_LIMIT", "REQUIRES_APPROVAL", "IDEMPOTENCY_CONFLICT", "RATE_LIMITED", "BUSY", "STATE_CONFLICT"];
const PB_CODES = ["VALIDATION", "NOT_FOUND", "EVENT_CLOSED", "STATE_CONFLICT", "TOO_LATE", "NO_RECEIVER", "NO_PAYMENT_NEEDED", "HOLD_NOT_FOUND", "BUSY", "UNKNOWN"];
const CUSTOMER_CODES = ["NOT_FOUND", "RATE_LIMITED", "INVALID", "TOO_FAST", "STALE_FORM", "PRICE_CHANGED", "SOLD_OUT", "SLOT_CLOSED", "CUTOFF_PASSED", "HOLD_EXPIRED", "HOLD_LIMIT", "TOO_MANY", "TOO_LATE", "NO_RECEIVER", "EVENT_CLOSED", "STATE_CHANGED", "NO_PAYMENT_NEEDED", "BUSY", "UNAVAILABLE"];
const MAP: Record<string, string> = {
  NOT_FOUND: "NOT_FOUND", FORBIDDEN: "NOT_FOUND", HOLD_NOT_FOUND: "HOLD_EXPIRED", HOLD_EXPIRED: "HOLD_EXPIRED",
  SOLD_OUT: "SOLD_OUT", INSUFFICIENT_ALLOTMENT: "SOLD_OUT", BERTH_TAKEN: "SOLD_OUT",
  SLOT_CLOSED: "SLOT_CLOSED", CUTOFF_PASSED: "CUTOFF_PASSED", PRICE_CHANGED: "PRICE_CHANGED", HOLD_LIMIT: "HOLD_LIMIT", RATE_LIMITED: "RATE_LIMITED", BUSY: "BUSY",
  IDEMPOTENCY_CONFLICT: "STALE_FORM", STATE_CONFLICT: "STATE_CHANGED", VALIDATION: "UNAVAILABLE",
  KIND_NOT_SUPPORTED: "UNAVAILABLE", CURRENCY_NOT_ALLOWED: "UNAVAILABLE", BELOW_MIN_SELL_PRICE: "UNAVAILABLE", DISCOUNT_OVER_CAP: "UNAVAILABLE", AGENT_SUSPENDED: "UNAVAILABLE", CREDIT_LIMIT: "UNAVAILABLE", REQUIRES_APPROVAL: "UNAVAILABLE",
  EVENT_CLOSED: "EVENT_CLOSED", TOO_LATE: "TOO_LATE", NO_RECEIVER: "NO_RECEIVER", NO_PAYMENT_NEEDED: "NO_PAYMENT_NEEDED", UNKNOWN: "BUSY",
};

let exitCode = 1;
const appMods: Rec[] = [];
const touchedEvents: string[] = [];
let runStart: Date = new Date();
const savedSecret = process.env.SESSION_SECRET;
try {
  try { const stale = (await q<{ id: string }>(`SELECT id FROM "Tenant" WHERE slug LIKE $1`, [`${SLUG}%`])).map((r) => r.id); if (stale.length) await cleanupTenants(stale); await cleanupUsers(); } catch (e) { console.log(`  ⚠️ กวาดค้าง: ${errMsg(e)}`); }
  runStart = (await q<{ n: Date }>(`SELECT now() AS n`))[0].n;
  const DBI = await tryImport("@/lib/core/db"); if (DBI.mod) appMods.push(DBI.mod);
  const SVC = await tryImport("@/lib/modules/ticket/service");
  const FAC = await tryImport("@/lib/modules/ticket");
  const SET = await tryImport("@/lib/core/settings");
  const SF = await tryImport("@/lib/core/storefront");
  const TB = await tryImport("@/lib/platform/ticket-buy");
  const CORE = await tryImport("@/lib/platform/ticket-buy-core");
  const prisma = asRec(DBI.mod?.prisma);
  const svcFn = (n: string): AnyFn => { const f = SVC.mod?.[n] ?? FAC.mod?.[n]; if (typeof f !== "function") throw new AssertFail(`ticket ไม่มี ${n}`); return f as AnyFn; };
  const call = async (f: AnyFn, ...a: unknown[]): Promise<Rec> => { try { const r = await f(...a); return asRec(r) ?? { ok: "VOID", v: fmt(r) }; } catch (e) { if (e instanceof AssertFail || e instanceof NotBuilt) throw e; return { ok: "THROW", e: errMsg(e) }; } };
  const sellable = (): Rec => { const s = asRec(FAC.mod?.ticketSellable); if (!s) throw new AssertFail("ไม่มี ticketSellable"); return s; };
  const sm = async (m: string, ...a: unknown[]): Promise<Rec> => { try { return asRec(await (sellable()[m] as AnyFn).apply(sellable(), a)) ?? { ok: "NONE" }; } catch (e) { return { ok: "THROW", e: errMsg(e) }; } };
  const pbFn = (n: string): AnyFn => { const f = FAC.mod?.[n]; if (typeof f !== "function") throw new AssertFail(`ticket ไม่มี ${n}`); return f as AnyFn; };
  const FNS = ["loadTicketShop", "loadTicketPick", "startTicketHold", "loadTicketCheckout", "confirmTicketHold", "loadTicketOrder", "loadTicketPay", "releaseTicketHold", "cancelTicketOrder"];
  const builtWhy = (): string => {
    if (!TB.mod) return existsSync(join(ROOT, "src/lib/platform/ticket-buy.ts")) ? `โหลด platform/ticket-buy ไม่ได้ (${TB.err.slice(0, 80)})` : "ยังไม่มีไฟล์ src/lib/platform/ticket-buy.ts";
    const miss = FNS.filter((n) => typeof TB.mod?.[n] !== "function"); if (miss.length) return `ticket-buy ไม่มี ${miss.join(" ")}`;
    if (!CORE.mod) return existsSync(join(ROOT, "src/lib/platform/ticket-buy-core.ts")) ? `โหลด platform/ticket-buy-core ไม่ได้ (${CORE.err.slice(0, 80)})` : "ยังไม่มีไฟล์ src/lib/platform/ticket-buy-core.ts";
    if (!asRec(CORE.mod.TICKET_COOKIES) || typeof CORE.mod.ticketBuyFailOf !== "function" || !Array.isArray(CORE.mod.TICKET_BUY_ERROR_CODES)) return "core ไม่มี TICKET_COOKIES/ticketBuyFailOf/TICKET_BUY_ERROR_CODES";
    return "";
  };
  const needBuilt = () => { const w = builtWhy(); if (w) throw new NotBuilt(w); };
  const CK = () => { needBuilt(); const c = asRec(CORE.mod?.TICKET_COOKIES) ?? {}; return { dev: String(c.device), hold: String(c.hold), ord: String(c.order) }; };
  const tb = (n: string, input: unknown, opts?: unknown): Promise<Rec> => { needBuilt(); return call(TB.mod?.[n] as AnyFn, input, ...(opts ? [opts] : [])); };

  console.log("\n── PC: ตัวควบคุมบวก ──");
  await st("PC-1", "ฐานต่อได้ · seed · โมดูล ticket/service + facade + settings + storefront โหลดได้", async () => {
    eq((await q<{ n: number }>(`SELECT count(*)::int AS n FROM "Tenant" WHERE slug = 'andaman-dive'`))[0]?.n, 1, "seed");
    ok(SVC.mod && FAC.mod && SET.mod && SF.mod && prisma, `${SVC.err} ${FAC.err} ${SET.err} ${SF.err} ${DBI.err}`);
    console.log(`     ℹ️ สถานะของใหม่: ${builtWhy() || "สร้างแล้ว"}`);
  });
  await st("PC-2", "SESSION_SECRET ในสภาพแวดล้อมทดสอบยาว ≥ 32 (ด่าน §3 ข้อ 5 เปิดได้)", () => ok(typeof savedSecret === "string" && savedSecret.length >= 32, "ไม่มีกุญแจ/สั้น"));
  await st("PC-3", "ตัวนับ SQL เห็นคำสั่งของ Prisma ของแอป (ตัวควบคุมของ E-2)", async () => {
    const n = await countSql(async () => { await (prisma?.$queryRawUnsafe as AnyFn).call(prisma, "SELECT 1"); await (prisma?.$queryRawUnsafe as AnyFn).call(prisma, "SELECT 2"); });
    ok(n >= 2, `นับได้ ${n}`);
  });

  // ── ร้าน/หน่วย/ผู้ใช้ ──
  const tA = rid("tA"), tB = rid("tB");
  const uA = rid("uA"), uOff = rid("uOff"), uW = rid("uW"), uN1 = rid("uN1"), uN6 = rid("uN6"), uBk = rid("uBk"), uB = rid("uB");
  const tSlugA = `${SLUG}${STAMP}`, tSlugB = `${SLUG}b-${STAMP}`;
  const uSlug: Record<string, string> = {};
  let setupErr = ""; const U: Record<string, string> = {};
  try {
    await insertRow("Tenant", { id: tA, name: "ทดสอบ K1.3a2", slug: tSlugA, updatedAt: new Date() }); tenantIds.push(tA);
    await insertRow("Tenant", { id: tB, name: "ทดสอบ K1.3a2 ร้าน B", slug: tSlugB, updatedAt: new Date() }); tenantIds.push(tB);
    for (const [id, tag, t, type] of [[uA, "a", tA, "TICKET"], [uOff, "off", tA, "TICKET"], [uW, "w", tA, "TICKET"], [uN1, "n1", tA, "TICKET"], [uN6, "n6", tA, "TICKET"], [uBk, "bk", tA, "BOOKING"], [uB, "b", tB, "TICKET"]] as const) {
      uSlug[id] = `u${tag}-${STAMP}`;
      await insertRow("BusinessUnit", { id, tenantId: t, type, name: `หน่วย ${tag}`, slug: uSlug[id], settings: "{}", updatedAt: new Date() });
    }
    for (const [tag, t] of [["oa", tA], ["ob", tB]] as const) {
      const id = rid(`u${tag}`); U[tag] = id;
      await insertRow("User", { id, email: `${EMAIL_PREFIX}${tag}-${STAMP}@shark.local`, name: `ผู้ทดสอบ ${tag}`, updatedAt: new Date() });
      await insertRow("Membership", { id: rid(`mb${tag}`), userId: id, tenantId: t, role: "OWNER", unitAccess: JSON.stringify(["*"]), permissions: "{}", acceptedAt: new Date(), updatedAt: new Date() });
    }
    await insertRow("PaymentProfile", { id: rid("pp"), tenantId: tA, promptpayId: "0812345678", displayName: "ร้านทดสอบ K13a2", updatedAt: new Date() });
  } catch (e) { setupErr = errMsg(e); console.log(`  ⚠️ ตั้งร้านไม่สำเร็จ: ${setupErr}`); }
  const needSetup = () => ok(!setupErr, setupErr);
  const tenantOf = (unitId: string) => (unitId === uB ? tB : tA);
  const tSlugOf = (unitId: string) => (unitId === uB ? tSlugB : tSlugA);
  const C = (unitId = uA) => ({ tenantId: tenantOf(unitId), unitId });
  const START = new Date(Math.ceil((Date.now() + 30 * DAY) / 3_600_000) * 3_600_000);
  type Ev = { id: string; name: string; types: string[]; s: string; unitId: string };
  const mkEvent = async (name: string, o: { unitId?: string; quota?: number; price?: number } = {}): Promise<Ev> => {
    const unitId = o.unitId ?? uA; const ctx = C(unitId); const nm = `${name} ${STAMP}`;
    const ev = asRec(await svcFn("createEvent")(ctx, { name: nm, startAt: START, endAt: addMin(START, 120) })) ?? {}; const id = String(ev.id);
    const types = [String((asRec(await svcFn("addTicketType")(ctx, id, { name: `${nm} ปกติ`, priceSatang: o.price ?? 35_000, quota: o.quota ?? 50 })) ?? {}).id)];
    await svcFn("publishEvent")(ctx, id);
    const s = (await q<{ id: string }>(`SELECT id FROM "TicketSession" WHERE "eventId" = $1 ORDER BY "startsAt", id LIMIT 1`, [id]))[0]?.id ?? "";
    touchedEvents.push(id);
    return { id, name: nm, types, s, unitId };
  };
  const setActor = (u = "oa") => ({ role: "OWNER", unitAccess: ["*"], permissions: {}, userId: U[u] });
  const setSwitch = async (scope: "UNIT" | "PRODUCT", scopeId: string, value: boolean, tenantId = tA): Promise<void> => {
    const r = asRec(await (SET.mod?.setSettings as AnyFn)(setActor(tenantId === tB ? "ob" : "oa"), { tenantId }, [{ key: "ticket.sell.onlineEnabled", scope, scopeId, value }], { ackLegalWarn: true })) ?? {};
    ok(r.ok === true, `ตั้งสวิตช์ ${fmt(r)}`);
  };
  try { if (!setupErr) { for (const u of [uA, uW, uN1, uN6]) await setSwitch("UNIT", u, true); await setSwitch("UNIT", uB, true, tB); } } catch (e) { setupErr = `สวิตช์: ${errMsg(e)}`; console.log(`  ⚠️ ${setupErr}`); }
  const BUYER = "สมชาย ทดสอบลับ", PHONE = "0812345678";
  const holdsOf = async (sid: string) => q<{ id: string; status: string; capKeyHash: string; releasedReason: string | null; idempotencyKey: string; channel: string; orderId: string | null; expiresAt: Date }>(`SELECT id, status, "capKeyHash", "releasedReason", "idempotencyKey", channel, "orderId", "expiresAt" FROM "TicketHold" WHERE "sessionId" = $1 ORDER BY "createdAt", id`, [sid]);
  const ordersOf = async (sid: string) => q<{ id: string; status: string; code: string | null; holdId: string | null }>(`SELECT id, status::text AS status, code, "holdId" FROM "TicketOrder" WHERE "sessionId" = $1 ORDER BY "createdAt", id`, [sid]);
  const star = async (sid: string, t: string) => (await q<{ sold: number; held: number }>(`SELECT sold, held FROM "TicketChannelQuota" WHERE "sessionId" = $1 AND "ticketTypeId" = $2 AND channel = '*'`, [sid, t]))[0];
  const bal = async (ev: Ev) => eq(await balance(ev.id), [], "I-1/I-1c");
  const later = (sec = 2) => ({ now: new Date(Date.now() + sec * 1000) });
  const path = (unitId: string) => `/s/${tSlugOf(unitId)}/${uSlug[unitId]}/ticket`;
  const inp = (unitId: string, jar: Jar, ip: string, extra: Rec = {}) => ({ tenantSlug: tSlugOf(unitId), unitSlug: uSlug[unitId], ip, cookies: jar.obj(), ...extra });
  // ── เส้นลูกค้าผ่าน platform ──
  const shop = async (jar: Jar, ip: string, unitId = uA, opts?: Rec) => jar.apply(await tb("loadTicketShop", inp(unitId, jar, ip), opts));
  const refOf = async (ev: Ev, jar: Jar, ip: string): Promise<string> => { const r = await shop(jar, ip, ev.unitId); ok(r.ok === true, `shop ${fmt(r)}`); const e = asArr(r.events).find((x) => x.name === ev.name); ok(e, `ไม่พบอีเวนต์ ${ev.name} ในรายการ`); return String(e?.ref); };
  const pick = async (jar: Jar, ip: string, unitId: string, eventRef: string, opts?: Rec) => jar.apply(await tb("loadTicketPick", inp(unitId, jar, ip, { eventRef, from: ymd(START) }), opts));
  type Held = { r: Rec; ref: string; p: Rec; sRef: string; d: string; tRef: string };
  const hold = async (ev: Ev, jar: Jar, ip: string, qty = 1, o: { ref?: string; nonce?: unknown; now?: Rec; p?: string } = {}): Promise<Held> => {
    const ref = o.ref ?? (await refOf(ev, jar, ip));
    const p = await pick(jar, ip, ev.unitId, ref); ok(p.ok === true, `pick ${fmt(p)}`);
    const s = asArr(p.sessions).find((x) => x.startsAt === START.toISOString()) ?? asArr(p.sessions)[0]; ok(s, `ไม่มีรอบ ${fmt(p.sessions)}`);
    const tRef = String(asArr(p.types)[0]?.ref);
    const form = { e: ref, d: String(s.localDate), s: String(s.ref), p: o.p ?? `${tRef}:${qty}`, nonce: "nonce" in o ? o.nonce : p.nonce };
    const r = jar.apply(await tb("startTicketHold", inp(ev.unitId, jar, ip, { form }), o.now ?? later()));
    return { r, ref, p, sRef: String(s.ref), d: String(s.localDate), tRef };
  };
  const checkout = async (unitId: string, jar: Jar, ip: string, opts?: Rec) => jar.apply(await tb("loadTicketCheckout", inp(unitId, jar, ip), opts));
  const confirm = async (unitId: string, jar: Jar, ip: string, o: { phone?: string; seen?: string; nonce?: unknown; now?: Rec; apply?: boolean; name?: string } = {}) => {
    const c = await checkout(unitId, jar, ip); ok(c.ok === true, `checkout ${fmt(c)}`);
    const form = { name: o.name ?? "", phone: o.phone ?? PHONE, nonce: "nonce" in o ? o.nonce : c.nonce, seen: o.seen ?? String(asRec(c.vm)?.totalSatang) };
    const r = await tb("confirmTicketHold", inp(unitId, jar, ip, { form }), o.now ?? later());
    if (o.apply !== false) jar.apply(r);
    return { r, c, form };
  };
  const order = (unitId: string, jar: Jar, ip: string, code: string) => tb("loadTicketOrder", inp(unitId, jar, ip, { code }));
  /** ลูกค้าครบเส้น: ถือ → ยืนยัน ⇒ code */
  const buy = async (ev: Ev, jar = new Jar(), ip = newIp(), qty = 1) => {
    const h = await hold(ev, jar, ip, qty); ok(h.r.ok === true, `hold ${fmt(h.r)}`);
    const c = await confirm(ev.unitId, jar, ip); ok(c.r.ok === true, `confirm ${fmt(c.r)}`);
    return { jar, ip, code: String(c.r.code), h, c };
  };

  await st("PC-4", "บริการ a1: PUBLIC hold ผ่าน si เมื่อสวิตช์หน่วยเปิด · FORBIDDEN เมื่อปิด (ฟิกซ์เจอร์สวิตช์)", async () => {
    needSetup(); const ev = await mkEvent("PC4"); const evOff = await mkEvent("PC4 off", { unitId: uOff });
    const h = async (e: Ev) => { const ctx = { tenantId: tA, unitId: e.unitId, channel: "WEB", actor: { kind: "PUBLIC", clientKey: `ck-${hex(4)}` }, locale: "th" }; const lines = [{ productKind: "TICKET", unitId: e.unitId, productId: e.id, slotId: e.s, pax: [{ paxTypeId: e.types[0], qty: 1 }] }];
      const qq = await sm("quote", ctx, { lines }); return sm("hold", ctx, { quote: { lines }, quoteId: String(asRec(qq.value)?.quoteId ?? ""), idempotencyKey: ikey() }); };
    const a = await h(ev), b = await h(evOff);
    eq([a.ok, b.ok, b.code], [true, false, "FORBIDDEN"], "ผล");
  });
  await st("PC-5", "resolvePublicUnit(ร้าน, หน่วย, \"TICKET\") หาหน่วยทดสอบเจอ · หน่วย BOOKING ไม่เจอ", async () => {
    needSetup(); const f = SF.mod?.resolvePublicUnit as AnyFn;
    const a = asRec(await f(tSlugA, uSlug[uA], "TICKET")), b = await f(tSlugA, uSlug[uBk], "TICKET");
    eq([asRec(a?.unit)?.id, b], [uA, null], "ผล");
  });
  groupLine("PC");

  // ═══════════════ G golden ═══════════════
  console.log("\n── G: golden (ทาง STAFF / ทาง a1 เดิม) ──");
  await st("G-1", "STAFF hold+confirm ผ่าน si ช่องทาง COUNTER ⇒ ออเดอร์ PENDING · คีย์ hold ขึ้นต้น st: (ไม่เปลี่ยน)", async () => {
    needSetup(); const ev = await mkEvent("G1"); const ctx = { tenantId: tA, unitId: uA, channel: "COUNTER", actor: { kind: "STAFF", userId: U.oa }, locale: "th" };
    const lines = [{ productKind: "TICKET", unitId: uA, productId: ev.id, slotId: ev.s, pax: [{ paxTypeId: ev.types[0], qty: 2 }] }];
    const qq = await sm("quote", ctx, { lines }); const quoteId = String(asRec(qq.value)?.quoteId ?? "");
    const h = await sm("hold", ctx, { quote: { lines }, quoteId, idempotencyKey: ikey() }); ok(h.ok === true, fmt(h));
    const holdId = String((asRec(h.value)?.holdIds as unknown[])[0]);
    const c = await sm("confirm", ctx, { holdIds: [holdId], idempotencyKey: ikey(), quoteId, booker: { name: BUYER, phone: PHONE }, pay: { method: "PAY_NOW" } });
    eq([c.ok, (await holdsOf(ev.s))[0]?.idempotencyKey.startsWith(`st:${U.oa}:`), (await ordersOf(ev.s)).map((o) => o.status)], [true, true, ["PENDING"]], `ผล ${fmt(c).slice(0, 200)}`); await bal(ev);
  });
  await st("G-2", "ทาง a1 ตรง: PUBLIC si hold/confirm (clientKey ทึบ) ⇒ publicOrderOf(token) source WEB · releasePublicHold เจ้าของ ⇒ ok", async () => {
    needSetup(); const ev = await mkEvent("G2"); const ck = `ck-${hex(5)}`; const ctx = { tenantId: tA, unitId: uA, channel: "WEB", actor: { kind: "PUBLIC", clientKey: ck }, locale: "th" };
    const lines = [{ productKind: "TICKET", unitId: uA, productId: ev.id, slotId: ev.s, pax: [{ paxTypeId: ev.types[0], qty: 1 }] }];
    const mk = async () => { const qq = await sm("quote", ctx, { lines }); const quoteId = String(asRec(qq.value)?.quoteId ?? ""); const h = await sm("hold", ctx, { quote: { lines }, quoteId, idempotencyKey: ikey() }); return { quoteId, holdId: String((asRec(h.value)?.holdIds as unknown[] | undefined)?.[0] ?? "") }; };
    const a = await mk(); const c = await sm("confirm", ctx, { holdIds: [a.holdId], idempotencyKey: ikey(), quoteId: a.quoteId, booker: { phone: PHONE }, pay: { method: "PAY_NOW" } }); ok(c.ok === true, fmt(c));
    const tok = String(asArr(c.value)[0]?.publicToken); const o = await call(pbFn("publicOrderOf"), C(), tok);
    const ev2 = await mkEvent("G2b"); const lines2 = [{ ...lines[0], productId: ev2.id, slotId: ev2.s, pax: [{ paxTypeId: ev2.types[0], qty: 1 }] }];
    const qq2 = await sm("quote", ctx, { lines: lines2 }); const h2 = await sm("hold", ctx, { quote: { lines: lines2 }, quoteId: String(asRec(qq2.value)?.quoteId ?? ""), idempotencyKey: ikey() });
    const rel = await call(pbFn("releasePublicHold"), C(), { holdId: String((asRec(h2.value)?.holdIds as unknown[])[0]), clientKey: ck });
    eq([o.ok, asRec(o.order)?.source, rel.ok], [true, "WEB", true], "ผล"); await bal(ev); await bal(ev2);
  });
  await st("G-3", "publicEventsOf (หน่วยเปิด): รูปผลของ a1 ทุกคีย์ {id name nameEn venue cover minPriceSatang nextSession{startsAt}} · อีเวนต์ร้านอื่นไม่ปน", async () => {
    needSetup(); const ev = await mkEvent("G3"); const evB = await mkEvent("G3 B", { unitId: uB });
    const r = await call(pbFn("publicEventsOf"), C(), { from: ymd(new Date()), to: ymd(new Date(Date.now() + 60 * DAY)) }); ok(r.ok === true, fmt(r));
    const e = asArr(r.events).find((x) => x.id === ev.id); ok(e, "ไม่พบอีเวนต์");
    keysEq(e, ["id", "name", "nameEn", "venue", "cover", "minPriceSatang", "nextSession"], "การ์ด"); keysEq(e?.nextSession, ["startsAt"], "nextSession");
    eq([e?.minPriceSatang, asArr(r.events).some((x) => x.id === evB.id)], [35_000, false], "ผล");
  });
  groupLine("G");

  // ═══════════════ S กติกาไฟล์ ═══════════════
  console.log("\n── S: กติกาไฟล์ (platform ผ่านบริการเท่านั้น) ──");
  const read = (rel: string) => (existsSync(join(ROOT, rel)) ? readFileSync(join(ROOT, rel), "utf8") : "");
  const strip = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");
  await st("S-1", "ticket-buy(.ts|-core.ts): ไม่อ่านค่าตั้ง/ตารางเอง · ไม่ import next/headers · ไม่ import โมดูลอื่น/trips · ตารางเดียวที่อ้างคือ ChatRateBucket · ไม่ log ผู้ซื้อ", () => {
    needBuilt(); const bad: string[] = [];
    for (const f of ["src/lib/platform/ticket-buy.ts", "src/lib/platform/ticket-buy-core.ts"]) {
      const s = strip(read(f)); if (!s) { bad.push(`${f} ว่าง`); continue; }
      for (const [re, why] of [[/resolveSettings|@\/lib\/core\/settings/, "อ่านค่าตั้ง"], [/tenantDb\s*\(/, "tenantDb"], [/prisma\s*\.\s*(ticket|businessUnit|tenant|paymentProfile)\w*/i, "prisma.<ตาราง>"],
        [/from\s+["']next\/(headers|server)["']/, "next/headers"], [/from\s+["']@\/lib\/modules\/(trips|pos|agency|liveaboard)/, "โมดูลต้องห้าม"], [/from\s+["']\.\/trips-/, "import trips-*"],
        [/from\s+["']@\/lib\/modules\/ticket\/(?!public-buy["'])/, "import ไส้ในโมดูลตั๋ว (ใช้ @/lib/modules/ticket)"], [/console\.\w+\([^)]*\b(phone|booker|buyer|token)\b/i, "log ข้อมูลผู้ซื้อ/token"]] as [RegExp, string][]) if (re.test(s)) bad.push(`${f}: ${why}`);
      const tables = [...s.matchAll(/"([A-Z][A-Za-z]+)"/g)].map((m) => m[1]).filter((t) => /^(Ticket|Business|Tenant|Payment|Party|Setting|Chat|Pos)/.test(t));
      for (const t of new Set(tables)) if (t !== "ChatRateBucket") bad.push(`${f}: อ้างตาราง "${t}"`);
    }
    eq(bad, [], "ผิดกติกา");
  });
  await st("S-2", "diff จากฐาน session/trips: ไม่แตะไฟล์ต้องห้าม (src/app · components · proxy · trips-*/basket/sellables · โมดูลอื่น · ticket นอก public-buy/index · core · payment · prisma · qc เดิม · .env)", () => {
    needBuilt();
    let base = ""; try { base = execFileSync("git", ["merge-base", "HEAD", "origin/session/trips"], { cwd: ROOT, encoding: "utf8" }).trim(); } catch (e) { throw new AssertFail(`git: ${errMsg(e)}`); }
    const names = execFileSync("git", ["diff", "--name-only", base], { cwd: ROOT, encoding: "utf8" }).split("\n").filter(Boolean);
    // ORACLE-EDIT K1.3 a2 r1 ▸ ผู้คุมอนุมัติ: M-2 ไฟล์ร่วมตัวอ่าน IP (platform/client-ip.ts) · M-3 ทาง PUBLIC ของ si รับ token จากผู้เรียก (ticket/sellable-impl.ts) ◂
    const allowed = (f: string) => /^ledger\//.test(f) || f === "scripts/qc-trips-k1.3a2.mts" || /^src\/lib\/platform\/ticket-buy(-core)?\.ts$/.test(f) || f === "src/lib/modules/ticket/public-buy.ts" || f === "src/lib/modules/ticket/index.ts"
      || f === "src/lib/platform/client-ip.ts" || f === "src/lib/modules/ticket/sellable-impl.ts";
    eq(names.filter((f) => !allowed(f)), [], "ไฟล์นอกขอบเขต");
  });
  groupLine("S");

  // ═══════════════ D คุกกี้รหัสเครื่อง ═══════════════
  console.log("\n── D: คุกกี้รหัสเครื่อง (clientKey · ไม่ใช่ IP) ──");
  const devCookie = (r: Rec) => cookiesOf(r, CK().dev);
  await st("D-1", "ไม่มีคุกกี้ ⇒ ออก tk_dev 1 ตัว: httpOnly · SameSite lax · Secure · path /s/<ร้าน>/<หน่วย>/ticket · อายุ 30–400 วัน · ไม่มี IP ในค่า", async () => {
    needSetup(); needBuilt(); const jar = new Jar(), ip = newIp(); const r = await shop(jar, ip); ok(r.ok === true, fmt(r));
    const d = devCookie(r); eq(d.length, 1, "จำนวน tk_dev");
    const c = d[0]; eq([c.httpOnly, c.sameSite, c.secure, c.path], [true, "lax", true, path(uA)], "คุณสมบัติ");
    ok(c.maxAgeSec >= 30 * 86_400 && c.maxAgeSec <= 400 * 86_400, `อายุ ${c.maxAgeSec}`); ok(c.value.length >= 22 && !c.value.includes(ip), `ค่า ${c.value}`);
  });
  await st("D-2", "ส่ง tk_dev ที่ถูกกลับมา ⇒ ไม่ออกใหม่ (ทุกฟังก์ชันที่ผ่านด่านคุกกี้)", async () => {
    needSetup(); needBuilt(); const jar = new Jar(), ip = newIp(); await shop(jar, ip); const v = jar.m.get(CK().dev);
    const ev = await mkEvent("D2"); const h = await hold(ev, jar, ip, 1); ok(h.r.ok === true, fmt(h.r));
    eq([devCookie(await shop(jar, ip)).length, devCookie(h.p).length, devCookie(h.r).length, jar.m.get(CK().dev) === v], [0, 0, 0, true], "ออกซ้ำ");
  });
  await st("D-3", "แก้ลายเซ็น tk_dev ของเหยื่อ ⇒ ถือเป็นเครื่องใหม่ (ออก tk_dev ใหม่) · ถือรอบเดียวกันไม่ปล่อย hold ของเหยื่อ", async () => {
    needSetup(); needBuilt(); const ev = await mkEvent("D3"); const vj = new Jar(), ip = newIp();
    const v = await hold(ev, vj, ip, 1); ok(v.r.ok === true, fmt(v.r));
    const vv = String(vj.m.get(CK().dev)); const forged = vv.slice(0, -1) + (vv.endsWith("A") ? "B" : "A");
    const aj = new Jar(); aj.m.set(CK().dev, forged);
    const a = await hold(ev, aj, ip, 1, { ref: v.ref }); ok(a.r.ok === true, fmt(a.r));
    const nd = devCookie(a.p).concat(devCookie(a.r)); ok(nd.length >= 1 && nd.every((c) => c.value !== forged && c.value !== vv), `tk_dev ใหม่ ${fmt(nd)}`);
    const hs = await holdsOf(ev.s); eq([hs.map((h) => h.status), new Set(hs.map((h) => h.capKeyHash)).size], [["ACTIVE", "ACTIVE"], 2], "hold"); await bal(ev);
  });
  await st("D-4", "tk_dev ผิดรูปทุกแบบ (ว่าง · สั้น · 5KB · ต่อท้าย · ลายเซ็นสุ่ม) ⇒ ไม่ throw · ok + ออก tk_dev ใหม่ที่ไม่ใช่ค่าที่ส่ง", async () => {
    needSetup(); needBuilt(); const ip = newIp(); const base = new Jar(); await shop(base, ip); const vv = String(base.m.get(CK().dev));
    const cut = Math.max(vv.lastIndexOf("."), vv.length - 22);
    const bads = ["", "x", "a".repeat(5000), `${vv}x`, `${vv.slice(0, cut)}${randomBytes(32).toString("base64url").slice(0, vv.length - cut)}`, "%00%ff", "{\"id\":1}"];
    const got: string[] = [];
    for (const b of bads) { const j = new Jar(); j.m.set(CK().dev, b); const r = await shop(j, ip); const d = devCookie(r); got.push(r.ok === true && d.length === 1 && d[0].value !== b && d[0].value !== vv ? "ok" : `bad:${fmt(r).slice(0, 80)}`); }
    eq(got, bads.map(() => "ok"), "ผล");
  });
  await st("D-5", "สองเครื่อง IP เดียวกัน ถือรอบเดียวกัน ⇒ hold ACTIVE ทั้งคู่ (capKey ต่างกัน · ไม่เตะกัน · MU-1)", async () => {
    needSetup(); needBuilt(); const ev = await mkEvent("D5"); const ip = newIp(); const a = new Jar(), b = new Jar();
    const ha = await hold(ev, a, ip, 1), hb = await hold(ev, b, ip, 1, { ref: ha.ref }); ok(ha.r.ok === true && hb.r.ok === true, `${fmt(ha.r)} ${fmt(hb.r)}`);
    const hs = await holdsOf(ev.s); eq([hs.map((h) => h.status), new Set(hs.map((h) => h.capKeyHash)).size], [["ACTIVE", "ACTIVE"], 2], "hold"); await bal(ev);
  });
  await st("D-6", "เครื่องเดียวกันถือรอบเดิมใหม่ ⇒ ของเดิม RELEASED public.rehold · ของใหม่ ACTIVE · held = จำนวนของใหม่", async () => {
    needSetup(); needBuilt(); const ev = await mkEvent("D6"); const j = new Jar(), ip = newIp();
    const a = await hold(ev, j, ip, 2); ok(a.r.ok === true, fmt(a.r)); const b = await hold(ev, j, ip, 3, { ref: a.ref }); ok(b.r.ok === true, fmt(b.r));
    const hs = await holdsOf(ev.s); eq([hs.map((h) => [h.status, h.releasedReason]), (await star(ev.s, ev.types[0])).held], [[["RELEASED", "public.rehold"], ["ACTIVE", null]], 3], "ผล"); await bal(ev);
  });
  await st("D-7", "เครื่องเดียวกันเปลี่ยน IP ⇒ capKey เดิม (ถือใหม่ปล่อยของเดิม) · capKey ≠ sha256(ticket-holdcap:pu:<IP>) ของทั้งสอง IP", async () => {
    needSetup(); needBuilt(); const ev = await mkEvent("D7"); const j = new Jar(), ip1 = newIp(), ip2 = newIp();
    const a = await hold(ev, j, ip1, 1); ok(a.r.ok === true, fmt(a.r)); const b = await hold(ev, j, ip2, 1, { ref: a.ref }); ok(b.r.ok === true, fmt(b.r));
    const hs = await holdsOf(ev.s); const caps = new Set(hs.map((h) => h.capKeyHash));
    eq([hs.map((h) => h.status), caps.size], [["RELEASED", "ACTIVE"], 1], "hold");
    for (const ip of [ip1, ip2]) ok(!caps.has(sha256(`ticket-holdcap:pu:${ip}`)), `capKey มาจาก IP ${ip}`);
    await bal(ev);
  });
  groupLine("D");

  // ═══════════════ R ถังกันยิง ═══════════════
  console.log("\n── R: ถังกันยิง (ต่อ IP · ปิดเมื่อพัง) ──");
  await st("R-1", "ถือ 10 ครั้ง/ชม./IP/ร้าน: 10 เครื่องใหม่ IP เดียวกัน ⇒ ok · ครั้งที่ 11 ⇒ RATE_LIMITED reason LIMIT retryAfterSec 1..3600 · ไม่มี hold ที่ 11", async () => {
    needSetup(); needBuilt(); const ev = await mkEvent("R1"); const ip = newIp(); const ref = await refOf(ev, new Jar(), ip);
    const res: unknown[] = []; for (let i = 0; i < 10; i++) res.push((await hold(ev, new Jar(), ip, 1, { ref })).r.ok);
    eq(res, Array(10).fill(true), "10 ครั้งแรก");
    const x = (await hold(ev, new Jar(), ip, 1, { ref })).r; failShapeOk(x, "ครั้งที่ 11");
    ok(x.code === "RATE_LIMITED" && x.reason === "LIMIT" && typeof x.retryAfterSec === "number" && x.retryAfterSec >= 1 && x.retryAfterSec <= 3600, fmt(x));
    eq((await holdsOf(ev.s)).length, 10, "จำนวน hold"); await bal(ev);
  });
  await st("R-2", "ต่อ IP ไม่ใช่ต่อคุกกี้: ล้างคุกกี้ (โถใหม่) IP เดิมยังติดถังถือ · IP อื่นถือได้ทันที (MU-3)", async () => {
    needSetup(); needBuilt(); const ev = await mkEvent("R2"); const ip = newIp(); const j = new Jar(); const ref = await refOf(ev, j, ip);
    for (let i = 0; i < 10; i++) await hold(ev, j, ip, 1, { ref });
    const same = (await hold(ev, j, ip, 1, { ref })).r, fresh = (await hold(ev, new Jar(), ip, 1, { ref })).r, other = (await hold(ev, new Jar(), newIp(), 1, { ref })).r;
    eq([same.code, fresh.code, other.ok], ["RATE_LIMITED", "RATE_LIMITED", true], "ผล"); await bal(ev);
  });
  await st("R-3", "ถังอ่าน 60/นาที/IP: loadTicketShop 60 ครั้ง ok · ครั้งที่ 61 RATE_LIMITED · ร้านที่ไม่มีจริงจาก IP นี้ ⇒ RATE_LIMITED (ถังก่อนร้าน)", async () => {
    needSetup(); needBuilt(); const ip = newIp(); const j = new Jar(); const now = new Date(); const res: unknown[] = [];
    for (let i = 0; i < 60; i++) res.push((await tb("loadTicketShop", inp(uA, j, ip), { now })).ok);
    eq(res.filter((x) => x === true).length, 60, "60 ครั้งแรก");
    const x = await tb("loadTicketShop", inp(uA, j, ip), { now }); const y = await tb("loadTicketShop", { tenantSlug: `nope-${hex(3)}`, unitSlug: "nope", ip, cookies: {} }, { now });
    eq([x.code, y.code], ["RATE_LIMITED", "RATE_LIMITED"], "ผล");
  });
  await st("R-4", "ถังพัง (deps.query โยน) ⇒ RATE_LIMITED reason LIMITER_DOWN ทุกเส้นขาย · ไม่มี hold/ออเดอร์ใหม่ (ปิดเมื่อพัง · MU-4)", async () => {
    needSetup(); needBuilt(); const ev = await mkEvent("R4"); const j = new Jar(), ip = newIp(); const h = await hold(ev, j, ip, 1); ok(h.r.ok === true, fmt(h.r));
    const down = { now: new Date(Date.now() + 2000), deps: { query: async () => { throw new Error("db down"); } } };
    const form = { e: h.ref, d: h.d, s: h.sRef, p: `${h.tRef}:1`, nonce: h.p.nonce };
    const rs = [await tb("loadTicketShop", inp(uA, j, ip), down), await tb("loadTicketPick", inp(uA, j, ip, { eventRef: h.ref }), down), await tb("startTicketHold", inp(uA, j, ip, { form }), down),
      await tb("loadTicketCheckout", inp(uA, j, ip), down), await tb("confirmTicketHold", inp(uA, j, ip, { form: { phone: PHONE, nonce: "x", seen: "1" } }), down)];
    eq(rs.map((r) => [r.code, r.reason]), rs.map(() => ["RATE_LIMITED", "LIMITER_DOWN"]), "ผล");
    eq([(await holdsOf(ev.s)).length, (await ordersOf(ev.s)).length], [1, 0], "ไม่มีของใหม่"); await bal(ev);
  });
  await st("R-5", "IP ว่าง/ผิดรูป/ไม่ใช่สตริง ⇒ RATE_LIMITED reason NO_CLIENT · ไม่ออกคุกกี้", async () => {
    needSetup(); needBuilt(); const got: unknown[] = [];
    for (const ip of ["", "not-an-ip", null, 12345, "x".repeat(300)]) { const r = await tb("loadTicketShop", { tenantSlug: tSlugA, unitSlug: uSlug[uA], ip, cookies: {} }); got.push([r.code, r.reason, asArr(r.setCookies).length]); }
    eq(got, got.map(() => ["RATE_LIMITED", "NO_CLIENT", 0]), "ผล");
  });
  await st("R-6", "คีย์ถังที่ชุดนี้สร้างขึ้นต้น ticket: · ไม่มีคีย์ใดมี IP ดิบของชุดนี้", async () => {
    needSetup(); needBuilt(); const ks = (await q<{ key: string }>(`SELECT key FROM "ChatRateBucket" WHERE "createdAt" >= $1 AND key LIKE 'ticket:%'`, [runStart])).map((r) => r.key);
    ok(ks.length > 0, "ไม่พบคีย์ ticket: ที่สร้างในรอบนี้");
    const all = (await q<{ key: string }>(`SELECT key FROM "ChatRateBucket" WHERE "createdAt" >= $1`, [runStart])).map((r) => r.key);
    eq(all.filter((k) => [...usedIps].some((ip) => k.includes(ip))), [], "คีย์ที่มี IP ดิบ");
  });
  groupLine("R");

  // ═══════════════ N nonce · กดซ้ำ ═══════════════
  console.log("\n── N: nonce · กดซ้ำ ──");
  await st("N-1", "ส่งฟอร์มถือซ้ำ nonce เดิม 2 ครั้ง ⇒ ok ทั้งคู่ · hold แถวเดียว · held = จำนวนครั้งเดียว (MU-6)", async () => {
    needSetup(); needBuilt(); const ev = await mkEvent("N1"); const j = new Jar(), ip = newIp();
    const a = await hold(ev, j, ip, 2); ok(a.r.ok === true, fmt(a.r));
    const b = j.apply(await tb("startTicketHold", inp(uA, j, ip, { form: { e: a.ref, d: a.d, s: a.sRef, p: `${a.tRef}:2`, nonce: a.p.nonce } }), later(3)));
    eq([b.ok, (await holdsOf(ev.s)).length, (await star(ev.s, ev.types[0])).held], [true, 1, 2], "ผล"); await bal(ev);
  });
  await st("N-2", "ยืนยันซ้ำ nonce เดิม (ทีละครั้ง) ⇒ ok · code เดิม · ออเดอร์แถวเดียว · โถหลังสองคำตอบยังเปิดออเดอร์ได้", async () => {
    needSetup(); needBuilt(); const ev = await mkEvent("N2"); const j = new Jar(), ip = newIp(); await hold(ev, j, ip, 1);
    const a = await confirm(uA, j, ip); ok(a.r.ok === true, fmt(a.r));
    const b = j.apply(await tb("confirmTicketHold", inp(uA, j, ip, { form: a.form }), later(3)));
    const o = await order(uA, j, ip, String(a.r.code));
    eq([b.ok, b.code === a.r.code, (await ordersOf(ev.s)).length, o.ok], [true, true, 1, true], `ผล ${fmt(b)}`); await bal(ev);
  });
  await st("N-3", "ดับเบิลคลิกพร้อมกัน (สองคำขอใช้โถเดียวกันก่อนตอบ) ⇒ ออเดอร์แถวเดียว · อย่างน้อยหนึ่ง ok · ใช้ Set-Cookie ลำดับใดก็เปิดออเดอร์ได้ (MU-7)", async () => {
    needSetup(); needBuilt(); const ev = await mkEvent("N3"); const j = new Jar(), ip = newIp(); await hold(ev, j, ip, 1);
    const c = await checkout(uA, j, ip); const form = { name: "", phone: PHONE, nonce: c.nonce, seen: String(asRec(c.vm)?.totalSatang) };
    const [x, y] = await Promise.all([tb("confirmTicketHold", inp(uA, j, ip, { form }), later()), tb("confirmTicketHold", inp(uA, j, ip, { form }), later())]);
    const okOne = [x, y].find((r) => r.ok === true); ok(okOne, `ไม่มีคำตอบ ok ${fmt(x)} ${fmt(y)}`);
    for (const r of [x, y]) ok(r.ok === true || r.code === "BUSY", `ผลอื่น ${fmt(r)}`);
    eq((await ordersOf(ev.s)).length, 1, "จำนวนออเดอร์");
    const code = String(okOne?.code); const j1 = j.clone(); j1.apply(x); j1.apply(y); const j2 = j.clone(); j2.apply(y); j2.apply(x);
    eq([(await order(uA, j1, ip, code)).ok, (await order(uA, j2, ip, code)).ok], [true, true], "เปิดออเดอร์หลังสองคำตอบ"); await bal(ev);
  });
  await st("N-4", "nonce ไม่มี/แก้/ของร้านอื่น/ผิดวัตถุประสงค์ ⇒ INVALID fields [\"nonce\"] · ไม่มี hold/ออเดอร์ใหม่ (MU-5)", async () => {
    needSetup(); needBuilt(); const ev = await mkEvent("N4"); const evB = await mkEvent("N4 B", { unitId: uB }); const j = new Jar(), ip = newIp();
    const base = await hold(ev, j, ip, 1); ok(base.r.ok === true, fmt(base.r));
    const bj = new Jar(), bip = newIp(); const nb = String((await pick(bj, bip, uB, await refOf(evB, bj, bip))).nonce);
    const cnonce = String((await checkout(uA, j, ip)).nonce); const hn = String(base.p.nonce);
    const tamper = (s: string) => s.slice(0, -1) + (s.endsWith("A") ? "B" : "A");
    const holdWith = async (nonce: unknown) => tb("startTicketHold", inp(uA, j, ip, { form: { e: base.ref, d: base.d, s: base.sRef, p: `${base.tRef}:2`, ...(nonce === undefined ? {} : { nonce }) } }), later(5));
    const rs = [await holdWith(undefined), await holdWith(tamper(hn)), await holdWith(nb), await holdWith(cnonce),
      await tb("confirmTicketHold", inp(uA, j, ip, { form: { phone: PHONE, nonce: hn, seen: "35000" } }), later(5)),
      await tb("confirmTicketHold", inp(uA, j, ip, { form: { phone: PHONE, nonce: tamper(cnonce), seen: "35000" } }), later(5))];
    eq(rs.map((r) => [r.code, r.fields]), rs.map(() => ["INVALID", ["nonce"]]), "ผล");
    eq([(await holdsOf(ev.s)).map((h) => h.status), (await ordersOf(ev.s)).length], [["ACTIVE"], 0], "ไม่มีของใหม่"); await bal(ev);
  });
  await st("N-5", "nonce อายุ < 1 วิ ⇒ TOO_FAST · > 7200 วิ ⇒ STALE_FORM (เวลาจาก opts.now) · ไม่มี hold", async () => {
    needSetup(); needBuilt(); const ev = await mkEvent("N5"); const j = new Jar(), ip = newIp(); const T = new Date(); const ref = await refOf(ev, j, ip);
    const p = await pick(j, ip, uA, ref, { now: T }); const s = asArr(p.sessions)[0]; const tRef = String(asArr(p.types)[0]?.ref);
    const form = { e: ref, d: String(s?.localDate), s: String(s?.ref), p: `${tRef}:1`, nonce: p.nonce };
    const a = await tb("startTicketHold", inp(uA, j, ip, { form }), { now: T }); const b = await tb("startTicketHold", inp(uA, j, ip, { form }), { now: new Date(T.getTime() + 7201_000) });
    eq([a.code, b.code, (await holdsOf(ev.s)).length], ["TOO_FAST", "STALE_FORM", 0], "ผล");
  });
  await st("N-6", "ยืนยัน seen ≠ ยอดของ hold ⇒ PRICE_CHANGED totalSatang = ยอดจริง · ไม่มีออเดอร์ (MU-15)", async () => {
    needSetup(); needBuilt(); const ev = await mkEvent("N6"); const j = new Jar(), ip = newIp(); await hold(ev, j, ip, 2);
    const a = await confirm(uA, j, ip, { seen: "1" }); failShapeOk(a.r, "ผล");
    eq([a.r.code, a.r.totalSatang, (await ordersOf(ev.s)).length], ["PRICE_CHANGED", 70_000, 0], "ผล"); await bal(ev);
  });
  groupLine("N");

  // ═══════════════ T token ในคุกกี้ ═══════════════
  console.log("\n── T: token/hold ในคุกกี้ httpOnly · ผลไม่มีของดิบ ──");
  const b64variants = (v: string): string[] => v.split(/[.~:|]/).flatMap((seg) => { const out: string[] = []; for (const enc of ["base64url", "base64"] as const) { try { out.push(Buffer.from(seg, enc).toString("utf8")); } catch { /* */ } } return out; });
  await st("T-1", "ถือสำเร็จ: ผลไม่มี holdId/quoteId/id ใด · tk_hold httpOnly lax Secure path ถูก · ค่าไม่มี holdId ดิบ/base64 · อายุ 1..7200 วิ ≤ เวลาถือที่เหลือ + 120", async () => {
    needSetup(); needBuilt(); const ev = await mkEvent("T1"); const j = new Jar(), ip = newIp(); const h = await hold(ev, j, ip, 1); ok(h.r.ok === true, fmt(h.r));
    keysEq(h.r, ["ok", "expiresAt", "setCookies"], "ผลถือ");
    const hid = (await holdsOf(ev.s))[0].id; const s = JSON.stringify(body(h.r));
    for (const x of [hid, ev.id, ev.s, ev.types[0], tA, uA]) ok(!s.includes(x), `ผลมี id ${x}`);
    const c = cookiesOf(h.r, CK().hold); eq(c.length, 1, "tk_hold"); const k = c[0];
    eq([k.httpOnly, k.sameSite, k.secure, k.path], [true, "lax", true, path(uA)], "คุณสมบัติ");
    ok(!k.value.includes(hid) && !b64variants(k.value).some((d) => d.includes(hid)), "tk_hold มี holdId");
    const left = (Date.parse(String(h.r.expiresAt)) - Date.now()) / 1000; ok(k.maxAgeSec >= 1 && k.maxAgeSec <= 7200 && k.maxAgeSec <= left + 120, `อายุ ${k.maxAgeSec} เหลือ ${left}`);
  });
  await st("T-2", "ยืนยันสำเร็จ: ผล = {ok code setCookies} ไม่มี token/orderId · tk_ord httpOnly lax Secure path ถูก อายุ 1–400 วัน ไม่มี orderId · โถเดิมเปิดออเดอร์ได้ code ตรง", async () => {
    needSetup(); needBuilt(); const ev = await mkEvent("T2"); const b = await buy(ev);
    keysEq(b.c.r, ["ok", "code", "setCookies"], "ผลยืนยัน");
    const o = (await ordersOf(ev.s))[0]; const tok = (await q<{ h: string | null }>(`SELECT "publicTokenHash" h FROM "TicketOrder" WHERE id = $1`, [o.id]))[0].h;
    ok(!JSON.stringify(body(b.c.r)).includes(o.id), "ผลมี orderId"); eq(b.code, o.code, "code");
    const c = cookiesOf(b.c.r, CK().ord); eq(c.length, 1, "tk_ord"); const k = c[0];
    eq([k.httpOnly, k.sameSite, k.secure, k.path], [true, "lax", true, path(uA)], "คุณสมบัติ"); ok(k.maxAgeSec >= 86_400 && k.maxAgeSec <= 400 * 86_400, `อายุ ${k.maxAgeSec}`);
    ok(!k.value.includes(o.id) && !b64variants(k.value).some((d) => d.includes(o.id)), "tk_ord มี orderId"); ok(tok, "ไม่มี publicTokenHash");
    const r = await order(uA, b.jar, b.ip, b.code); eq([r.ok, asRec(r.order)?.code], [true, b.code], "เปิดออเดอร์");
  });
  await st("T-3", "โถเดียวซื้อ 2 ออเดอร์ (2 อีเวนต์) ⇒ เปิดได้ทั้งสอง (tk_ord เก็บหลายรายการ)", async () => {
    needSetup(); needBuilt(); const e1 = await mkEvent("T3a"), e2 = await mkEvent("T3b"); const j = new Jar(), ip = newIp();
    const a = await buy(e1, j, ip), b = await buy(e2, j, ip);
    eq([(await order(uA, j, ip, a.code)).ok, (await order(uA, j, ip, b.code)).ok], [true, true], "ผล");
  });
  groupLine("T");

  // ═══════════════ X ขโมย/เดา ═══════════════
  console.log("\n── X: ขโมย/เดา id ผ่านพารามิเตอร์/คุกกี้ ⇒ เท่ากับไม่พบ ──");
  await st("X-1", "ขโมย tk_hold ของเหยื่อไปใส่โถตัวเอง (nonce ยืนยันใช้ได้) ⇒ checkout/ยืนยัน/ปล่อย = ผลของ tk_hold มั่ว = HOLD_EXPIRED · hold เหยื่อไม่ถูกแตะ · เหยื่อยืนยันต่อได้", async () => {
    needSetup(); needBuilt(); const ev = await mkEvent("X1"); const vj = new Jar(), ip = newIp(); await hold(ev, vj, ip, 1);
    const vc = await checkout(uA, vj, ip); ok(vc.ok === true, fmt(vc)); const form = { phone: PHONE, nonce: vc.nonce, seen: String(asRec(vc.vm)?.totalSatang) };
    const tj = new Jar(); await shop(tj, ip); const junk = tj.clone(); junk.m.set(CK().hold, "x".repeat(40)); tj.m.set(CK().hold, String(vj.m.get(CK().hold)));
    const cf = async (j: Jar) => body(await tb("confirmTicketHold", inp(uA, j, ip, { form }), later(5)));
    const rl = async (j: Jar) => body(await tb("releaseTicketHold", inp(uA, j, ip), later(5)));
    const co = async (j: Jar) => { const r = body(await tb("loadTicketCheckout", inp(uA, j, ip), later(5))); return r; };
    const [e, f, a, b, c, d] = [await co(tj), await co(junk), await cf(tj), await cf(junk), await rl(tj), await rl(junk)];
    eq([e, a, c], [f, b, d], "ผลขโมย = ผลมั่ว"); eq([e.code, a.code, c.code], ["HOLD_EXPIRED", "HOLD_EXPIRED", "HOLD_EXPIRED"], "รหัส");
    eq([(await holdsOf(ev.s)).map((h) => [h.status, h.orderId]), (await ordersOf(ev.s)).length], [[["ACTIVE", null]], 0], "hold เหยื่อ");
    const v = await tb("confirmTicketHold", inp(uA, vj, ip, { form }), later(6)); eq([v.ok, (await ordersOf(ev.s)).length], [true, 1], `เหยื่อยืนยัน ${fmt(v)}`); await bal(ev);
  });
  await st("X-2", "รู้ code ออเดอร์ของเหยื่อ (ไม่มี tk_ord) ⇒ loadTicketOrder/loadTicketPay/cancelTicketOrder = ผลเดียวกับ code มั่ว (NOT_FOUND) · ออเดอร์เหยื่อ PENDING (MU-10)", async () => {
    needSetup(); needBuilt(); const ev = await mkEvent("X2"); const v = await buy(ev); const tj = new Jar(), ip = newIp(); await shop(tj, ip);
    const fake = `${v.code.slice(0, -2)}${v.code.endsWith("99") ? "98" : "99"}`;
    const run = async (fn: string, code: string) => body(await tb(fn, inp(uA, tj, ip, { code })));
    const got = [], want = [];
    for (const fn of ["loadTicketOrder", "loadTicketPay", "cancelTicketOrder"]) { got.push(await run(fn, v.code)); want.push(await run(fn, fake)); }
    eq(got, want, "ผลขโมย = ผลมั่ว"); eq(got.map((r) => r.code), ["NOT_FOUND", "NOT_FOUND", "NOT_FOUND"], "รหัส");
    eq((await ordersOf(ev.s)).map((o) => o.status), ["PENDING"], "ออเดอร์เหยื่อ"); await bal(ev);
  });
  await st("X-3", "tk_ord ของร้าน A ส่งไปร้าน B (code เดียวกัน) ⇒ NOT_FOUND · ref อีเวนต์ร้าน B ใช้ที่ร้าน A ⇒ NOT_FOUND · id ดิบแทน ref ⇒ NOT_FOUND", async () => {
    needSetup(); needBuilt(); const ev = await mkEvent("X3"); const evB = await mkEvent("X3 B", { unitId: uB }); const v = await buy(ev);
    const bj = new Jar(); bj.m.set(CK().ord, String(v.jar.m.get(CK().ord))); const ip = newIp();
    const refB = await refOf(evB, new Jar(), newIp());
    const r1 = await tb("loadTicketOrder", inp(uB, bj, ip, { code: v.code })), r2 = await pick(new Jar(), ip, uA, refB), r3 = await pick(new Jar(), ip, uA, ev.id);
    eq([r1.code, r2.code, r3.code], ["NOT_FOUND", "NOT_FOUND", "NOT_FOUND"], "ผล");
  });
  await st("X-4", "ฟอร์มถือ: ref รอบไม่รู้จัก ⇒ INVALID [\"s\"] · ref ประเภทไม่รู้จัก/p ผิดรูป ⇒ INVALID [\"p\"] · ไม่มี hold", async () => {
    needSetup(); needBuilt(); const ev = await mkEvent("X4"); const j = new Jar(), ip = newIp(); const ref = await refOf(ev, j, ip);
    const p = await pick(j, ip, uA, ref); const s = asArr(p.sessions)[0]; const tRef = String(asArr(p.types)[0]?.ref);
    const mk = (o: Rec) => tb("startTicketHold", inp(uA, j, ip, { form: { e: ref, d: String(s?.localDate), s: String(s?.ref), p: `${tRef}:1`, nonce: p.nonce, ...o } }), later());
    const rs = [await mk({ s: ev.s }), await mk({ s: "zzzzzzzzzzzz" }), await mk({ p: `${ev.types[0]}:1` }), await mk({ p: "garbage" }), await mk({ p: `${tRef}:-1` })];
    eq(rs.map((r) => [r.code, r.fields]), [["INVALID", ["s"]], ["INVALID", ["s"]], ["INVALID", ["p"]], ["INVALID", ["p"]], ["INVALID", ["p"]]], "ผล");
    eq((await holdsOf(ev.s)).length, 0, "hold");
  });
  groupLine("X");

  // ═══════════════ M ตารางแปลง ═══════════════
  console.log("\n── M: ตารางแปลงรหัสบริการ → ลูกค้า ──");
  const failOf = (r: unknown): Rec => { needBuilt(); try { return asRec((CORE.mod?.ticketBuyFailOf as AnyFn)(r)) ?? { v: "NONE" }; } catch (e) { return { ok: "THROW", e: errMsg(e) }; } };
  const leaky = { capKeyHash: "SECRETCAP0001", holdId: "HOLDID0001", expiresAt: "2099-01-01T00:00:00.000Z", sessionId: "SESS0001" };
  await st("M-1", "ticketBuyFailOf: ทุกรหัสของ si (23) + public-buy (10) ⇒ ตามตาราง §6 ทุกไบต์ {ok:false, code} · TICKET_BUY_ERROR_CODES = 19 รหัสตามใบ", () => {
    needBuilt(); eq([...(CORE.mod?.TICKET_BUY_ERROR_CODES as string[])].sort(), [...CUSTOMER_CODES].sort(), "รายการรหัสลูกค้า");
    const bad: string[] = [];
    for (const code of [...new Set([...SELL_CODES, ...PB_CODES])]) { const r = failOf({ ok: false, code, messageTh: "ข้อความภายใน", retryable: true, details: { ...leaky } }); if (!isDeepStrictEqual(r, { ok: false, code: MAP[code] })) bad.push(`${code}→${fmt(r)}`); }
    eq(bad, [], "ไม่ตรงตาราง");
  });
  await st("M-2", "VALIDATION: reason MAX_QTY ⇒ TOO_MANY · fields∋booker.phone ⇒ INVALID [\"phone\"] · อื่น ⇒ UNAVAILABLE · รหัสไม่รู้จัก/อินพุตเสีย/getter โยน ⇒ BUSY ไม่ throw", () => {
    needBuilt(); const evil = { ok: false, get code(): string { throw new Error("boom"); } };
    const got = [failOf({ ok: false, code: "VALIDATION", details: { reason: "MAX_QTY", ...leaky } }), failOf({ ok: false, code: "VALIDATION", details: { fields: ["booker.phone"], ...leaky } }), failOf({ ok: false, code: "VALIDATION", details: { fields: ["ctx"] } }),
      failOf({ ok: false, code: "WHATEVER" }), failOf(null), failOf("x"), failOf(evil)];
    eq(got, [{ ok: false, code: "TOO_MANY" }, { ok: false, code: "INVALID", fields: ["phone"] }, { ok: false, code: "UNAVAILABLE" }, { ok: false, code: "BUSY" }, { ok: false, code: "BUSY" }, { ok: false, code: "BUSY" }, { ok: false, code: "BUSY" }], "ผล");
  });
  await st("M-3", "ปลายทางจริง: จำนวน 21 ⇒ TOO_MANY · โควตา 1 ขอ 2 ⇒ SOLD_OUT · เบอร์ผิด ⇒ INVALID [\"phone\"] · hold หมดอายุแล้วยืนยัน ⇒ HOLD_EXPIRED · ทุกผลรูปผลพลาดเคร่ง", async () => {
    needSetup(); needBuilt(); const e1 = await mkEvent("M3a"), e2 = await mkEvent("M3b", { quota: 1 }), e3 = await mkEvent("M3c"), e4 = await mkEvent("M3d");
    const a = (await hold(e1, new Jar(), newIp(), 21)).r, b = (await hold(e2, new Jar(), newIp(), 2)).r;
    const j3 = new Jar(), ip3 = newIp(); await hold(e3, j3, ip3, 1); const c = (await confirm(uA, j3, ip3, { phone: "12" })).r;
    const j4 = new Jar(), ip4 = newIp(); await hold(e4, j4, ip4, 1); const ck = await checkout(uA, j4, ip4);
    await pool.query(`UPDATE "TicketHold" SET "expiresAt" = now() - interval '2 seconds' WHERE "sessionId" = $1`, [e4.s]);
    const d = await tb("confirmTicketHold", inp(uA, j4, ip4, { form: { phone: PHONE, nonce: ck.nonce, seen: String(asRec(ck.vm)?.totalSatang) } }), later());
    for (const [r, w] of [[a, "a"], [b, "b"], [c, "c"], [d, "d"]] as [Rec, string][]) failShapeOk(r, w);
    eq([a.code, b.code, [c.code, c.fields], d.code], ["TOO_MANY", "SOLD_OUT", ["INVALID", ["phone"]], "HOLD_EXPIRED"], "ผล");
    eq([(await ordersOf(e3.s)).length, (await ordersOf(e4.s)).length], [0, 0], "ไม่มีออเดอร์");
  });
  await st("M-4", "QR: PENDING ⇒ {ok amountSatang qrSvgDataUrl receiverName payBy serverNow setCookies} ยอดตรง · ยกเลิกแล้ว ⇒ STATE_CHANGED · ร้าน B ไม่มีผู้รับ ⇒ NO_RECEIVER", async () => {
    needSetup(); needBuilt(); const ev = await mkEvent("M4"); const v = await buy(ev, new Jar(), newIp(), 2);
    const p = await tb("loadTicketPay", inp(uA, v.jar, v.ip, { code: v.code }));
    keysEq(p, ["ok", "amountSatang", "qrSvgDataUrl", "receiverName", "payBy", "serverNow", "setCookies"], "QR"); eq([p.amountSatang, String(p.qrSvgDataUrl).startsWith("data:image/svg+xml")], [70_000, true], "ยอด/รูป");
    const cx = await tb("cancelTicketOrder", inp(uA, v.jar, v.ip, { code: v.code })); ok(cx.ok === true, fmt(cx));
    const p2 = await tb("loadTicketPay", inp(uA, v.jar, v.ip, { code: v.code }));
    const evB = await mkEvent("M4 B", { unitId: uB }); const vb = await buy(evB); const p3 = await tb("loadTicketPay", inp(uB, vb.jar, vb.ip, { code: vb.code }));
    eq([p2.code, p3.code], ["STATE_CHANGED", "NO_RECEIVER"], "ผล"); await bal(ev);
  });
  groupLine("M");

  // ═══════════════ W สวิตช์ ═══════════════
  console.log("\n── W: สวิตช์ ticket.sell.onlineEnabled ──");
  const NF = { ok: false, code: "NOT_FOUND", setCookies: [] };
  await st("W-1", "หน่วยสวิตช์ปิด (ค่าเริ่ม): เส้นขาย 5 ตัวคืน {ok:false, code:NOT_FOUND, setCookies:[]} ทุกไบต์ = ร้านไม่มีจริง · หน่วยไม่ใช่ตั๋ว (BOOKING) ⇒ เท่ากัน", async () => {
    needSetup(); needBuilt(); await mkEvent("W1", { unitId: uOff }); const j = new Jar(); await shop(j, newIp());
    const ins = (u: { t: string; u: string }) => [
      ["loadTicketShop", {}], ["loadTicketPick", { eventRef: "abcdefghijkl" }], ["startTicketHold", { form: { e: "abcdefghijkl", d: ymd(START), s: "abcdefghijkl", p: "abcdefghijkl:1", nonce: "x" } }],
      ["loadTicketCheckout", {}], ["confirmTicketHold", { form: { phone: PHONE, nonce: "x", seen: "1" } }]].map(([fn, x]) => [fn as string, { tenantSlug: u.t, unitSlug: u.u, ip: newIp(), cookies: j.obj(), ...(x as Rec) }] as const);
    const got: unknown[] = [], ghost: unknown[] = [], bk: unknown[] = [];
    for (const [fn, x] of ins({ t: tSlugA, u: uSlug[uOff] })) got.push(await tb(fn, x, later()));
    for (const [fn, x] of ins({ t: `${SLUG}ghost-${STAMP}`, u: "nope" })) ghost.push(await tb(fn, x, later()));
    for (const [fn, x] of ins({ t: tSlugA, u: uSlug[uBk] })) bk.push(await tb(fn, x, later()));
    eq(got, got.map(() => NF), "หน่วยปิด"); eq(ghost, got, "ร้านไม่มีจริง"); eq(bk, got, "หน่วย BOOKING");
  });
  await st("W-2", "เปิด → ซื้อ 1 ออเดอร์ + ถือค้าง → ปิด: shop/pick/hold/checkout/confirm ⇒ NOT_FOUND ไม่มีออเดอร์ใหม่ · หลังขาย (order/pay/cancel/release) ยังใช้ได้ (MU-12)", async () => {
    needSetup(); needBuilt(); await setSwitch("UNIT", uW, true); const ev = await mkEvent("W2", { unitId: uW }); const ev2 = await mkEvent("W2b", { unitId: uW });
    const v = await buy(ev); const hj = new Jar(), hip = newIp(); const h = await hold(ev2, hj, hip, 1); ok(h.r.ok === true, fmt(h.r)); const ck = await checkout(uW, hj, hip);
    await setSwitch("UNIT", uW, false);
    const rs = [await tb("loadTicketShop", inp(uW, hj, hip)), await pick(hj, hip, uW, h.ref), await tb("startTicketHold", inp(uW, hj, hip, { form: { e: h.ref, d: h.d, s: h.sRef, p: `${h.tRef}:1`, nonce: h.p.nonce } }), later(3)),
      await tb("loadTicketCheckout", inp(uW, hj, hip)), await tb("confirmTicketHold", inp(uW, hj, hip, { form: { phone: PHONE, nonce: ck.nonce, seen: String(asRec(ck.vm)?.totalSatang) } }), later(3))];
    eq(rs, rs.map(() => NF), "เส้นขาย"); eq((await ordersOf(ev2.s)).length, 0, "ไม่มีออเดอร์ใหม่");
    const o = await order(uW, v.jar, v.ip, v.code), p = await tb("loadTicketPay", inp(uW, v.jar, v.ip, { code: v.code })), rel = await tb("releaseTicketHold", inp(uW, hj, hip)), cx = await tb("cancelTicketOrder", inp(uW, v.jar, v.ip, { code: v.code }));
    eq([o.ok, p.ok, rel.ok, cx.ok], [true, true, true, true], `หลังขาย ${fmt([o.code, p.code, rel.code, cx.code])}`);
    await setSwitch("UNIT", uW, true); await bal(ev); await bal(ev2);
  });
  await st("W-3", "ปิดชั้น PRODUCT เฉพาะอีเวนต์ E2: loadTicketShop ไม่มี E2 (E1 ยังอยู่) · pick E2 ⇒ NOT_FOUND · ถือ E2 ⇒ NOT_FOUND ไม่มี hold (MU-13)", async () => {
    needSetup(); needBuilt(); const e1 = await mkEvent("W3a"), e2 = await mkEvent("W3b"); const j = new Jar(), ip = newIp();
    const r2 = await refOf(e2, j, ip); const p = await pick(j, ip, uA, r2); const s = asArr(p.sessions)[0]; const tRef = String(asArr(p.types)[0]?.ref);
    await setSwitch("PRODUCT", e2.id, false);
    const list = asArr((await shop(j, ip)).events).map((e) => e.name);
    const pk = await pick(j, ip, uA, r2); const h = await tb("startTicketHold", inp(uA, j, ip, { form: { e: r2, d: String(s?.localDate), s: String(s?.ref), p: `${tRef}:1`, nonce: p.nonce } }), later());
    eq([list.includes(e1.name), list.includes(e2.name), pk.code, h.code, (await holdsOf(e2.s)).length], [true, false, "NOT_FOUND", "NOT_FOUND", 0], "ผล");
  });
  groupLine("W");

  // ═══════════════ E หนี้ publicEventsOf ═══════════════
  console.log("\n── E: หนี้ a1 publicEventsOf (กรองชั้น PRODUCT · SQL คงที่) ──");
  await st("E-1", "publicEventsOf ตรง: อีเวนต์ปิดชั้น PRODUCT ไม่แสดง · หน่วยสวิตช์ปิด ⇒ NOT_FOUND", async () => {
    needSetup(); needBuilt(); const e1 = await mkEvent("E1a"), e2 = await mkEvent("E1b"); await setSwitch("PRODUCT", e2.id, false);
    const rg = { from: ymd(new Date()), to: ymd(new Date(Date.now() + 60 * DAY)) };
    const r = await call(pbFn("publicEventsOf"), C(), rg); const off = await call(pbFn("publicEventsOf"), C(uOff), rg);
    const ids = asArr(r.events).map((e) => e.id);
    eq([r.ok, ids.includes(e1.id), ids.includes(e2.id), off.ok, off.code], [true, true, false, false, "NOT_FOUND"], "ผล");
  });
  await st("E-2", "จำนวนคำสั่ง SQL ของ publicEventsOf คงที่: หน่วย 1 อีเวนต์ = หน่วย 6 อีเวนต์ (วัดหลังอุ่น · MU-13)", async () => {
    needSetup(); needBuilt(); await mkEvent("E2 1", { unitId: uN1 }); for (let i = 0; i < 6; i++) await mkEvent(`E2 6-${i}`, { unitId: uN6 });
    const rg = { from: ymd(new Date()), to: ymd(new Date(Date.now() + 60 * DAY)) }; const f = pbFn("publicEventsOf");
    const n1a = asArr((await f(C(uN1), rg) as Rec).events).length, n6a = asArr((await f(C(uN6), rg) as Rec).events).length; eq([n1a, n6a], [1, 6], "จำนวนอีเวนต์");
    const c1 = await countSql(async () => { await f(C(uN1), rg); }), c6 = await countSql(async () => { await f(C(uN6), rg); });
    ok(c1 > 0 && c1 === c6, `SQL 1 อีเวนต์ = ${c1} · 6 อีเวนต์ = ${c6}`);
  });
  groupLine("E");

  // ═══════════════ K ชุดคีย์เคร่ง · ไม่มี id ภายใน ═══════════════
  console.log("\n── K: ผลสาธารณะชุดคีย์เคร่ง · ไม่มี id ภายใน · ไม่มีกุญแจ ⇒ ปิด ──");
  await st("K-1", "ครบเส้น shop → pick → hold → checkout → confirm → order → pay: ทุกผล ok ชุดคีย์ตรงใบ §2 (ทุกชั้น) · ref ≠ id และคงที่ข้ามคำขอ", async () => {
    needSetup(); needBuilt(); const ev = await mkEvent("K1"); const j = new Jar(), ip = newIp();
    const s = await shop(j, ip); keysEq(s, ["ok", "shop", "events", "setCookies"], "shop"); keysEq(s.shop, ["name"], "shop.shop");
    const card = asArr(s.events).find((e) => e.name === ev.name); keysEq(card, ["ref", "name", "nameEn", "venue", "cover", "minPriceSatang", "nextStartsAt"], "การ์ด");
    const h = await hold(ev, j, ip, 2); const p = h.p;
    keysEq(p, ["ok", "event", "types", "sessions", "nonce", "serverNow", "setCookies"], "pick"); keysEq(p.event, ["ref", "name", "nameEn", "venue", "cover"], "pick.event");
    keysEq(asArr(p.types)[0], ["ref", "name", "nameEn", "description", "priceSatang"], "pick.types"); const ss = asArr(p.sessions)[0]; keysEq(ss, ["ref", "startsAt", "localDate", "status", "publicLeft", "left"], "pick.sessions");
    eq(keysOf(ss?.left), [h.tRef], "left คีย์เป็น ref ประเภท");
    const c = await checkout(uA, j, ip); keysEq(c, ["ok", "vm", "nonce", "serverNow", "setCookies"], "checkout"); keysEq(c.vm, ["eventName", "session", "lines", "totalSatang", "expiresAt"], "vm");
    keysEq(asRec(c.vm)?.session, ["startsAt", "localDate"], "vm.session"); keysEq(asArr(asRec(c.vm)?.lines)[0], ["typeName", "qty", "unitSatang"], "vm.lines"); eq(asRec(c.vm)?.totalSatang, 70_000, "ยอด");
    const cf = await confirm(uA, j, ip); const o = await order(uA, j, ip, String(cf.r.code)); keysEq(o, ["ok", "order", "setCookies"], "order"); keysEq(o.order, ORDER_VIEW_KEYS, "order.order");
    const refs = [h.ref, h.sRef, h.tRef]; for (const r of refs) ok(/^[A-Za-z0-9_-]{8,43}$/.test(r) && ![ev.id, ev.s, ev.types[0]].includes(r), `ref ${r}`);
    const p2 = await pick(j, ip, uA, h.ref); eq([String(asRec(p2.event)?.ref), String(asArr(p2.sessions)[0]?.ref), String(asArr(p2.types)[0]?.ref)], refs, "ref คงที่");
  });
  await st("K-2", "ผลทุกตัวของเส้นซื้อ (นอก setCookies) ไม่มี id ภายใน/token/เบอร์เต็ม/capKey · setCookies ไม่มี id ภายในดิบ (MU-8)", async () => {
    needSetup(); needBuilt(); const ev = await mkEvent("K2"); const j = new Jar(), ip = newIp(); const outs: Rec[] = [];
    const h = await hold(ev, j, ip, 1); outs.push(h.p, h.r); const c = await confirm(uA, j, ip); outs.push(c.c, c.r);
    outs.push(await order(uA, j, ip, String(c.r.code)), await tb("loadTicketPay", inp(uA, j, ip, { code: String(c.r.code) })), await shop(j, ip));
    const hr = (await holdsOf(ev.s))[0]; const o = (await ordersOf(ev.s))[0];
    const tokHash = (await q<{ h: string }>(`SELECT "publicTokenHash" h FROM "TicketOrder" WHERE id = $1`, [o.id]))[0].h;
    const quoteLike = (await q<{ k: string }>(`SELECT "requestHash" k FROM "TicketHold" WHERE id = $1`, [hr.id]))[0]?.k ?? "";
    const secrets = [tA, uA, ev.id, ev.s, ev.types[0], hr.id, o.id, hr.capKeyHash, tokHash, PHONE, quoteLike].filter((x) => x && x.length >= 6);
    const leakB = outs.flatMap((r) => secrets.filter((x) => JSON.stringify(body(r)).includes(x)));
    const leakC = outs.flatMap((r) => asArr(r.setCookies).flatMap((k) => [tA, uA, ev.id, ev.s, ev.types[0], hr.id, o.id].filter((x) => String(k.value).includes(x))));
    // token ดิบ: ผลต้องไม่มีสตริงใดที่ sha256 = publicTokenHash
    const strs = outs.flatMap((r) => JSON.stringify(body(r)).match(/[A-Za-z0-9_-]{16,}/g) ?? []); const tokLeak = strs.filter((x) => sha256(x) === tokHash);
    eq([leakB, leakC, tokLeak], [[], [], []], "รั่ว");
  });
  await st("K-3", "ไม่มีกุญแจ (SESSION_SECRET สั้น) ⇒ shop/pick/hold คืน UNAVAILABLE ไม่ออกคุกกี้ · ไม่มี hold (ไม่มีกุญแจสำรอง · MU-14)", async () => {
    needSetup(); needBuilt(); const ev = await mkEvent("K3"); const j = new Jar(), ip = newIp(); const ref = await refOf(ev, j, ip);
    const p = await pick(j, ip, uA, ref); const s0 = asArr(p.sessions)[0]; const tRef = String(asArr(p.types)[0]?.ref);
    let a: Rec = {}, b: Rec = {}, c: Rec = {};
    try { process.env.SESSION_SECRET = "short-secret"; const ip2 = newIp();
      a = await tb("loadTicketShop", inp(uA, new Jar(), ip2)); b = await tb("loadTicketPick", inp(uA, new Jar(), ip2, { eventRef: ref }));
      c = await tb("startTicketHold", inp(uA, j, ip2, { form: { e: ref, d: String(s0?.localDate), s: String(s0?.ref), p: `${tRef}:1`, nonce: p.nonce } }), later(5));
    } finally { process.env.SESSION_SECRET = savedSecret; }
    eq([a.code, asArr(a.setCookies).length, b.code, asArr(b.setCookies).length, c.code, asArr(c.setCookies).length, (await holdsOf(ev.s)).length], ["UNAVAILABLE", 0, "UNAVAILABLE", 0, "UNAVAILABLE", 0, 0], "ผล");
  });
  groupLine("K");

  // ═══════════════ O ต้นทาง · ปล่อย · ยกเลิก ═══════════════
  console.log("\n── O: ต้นทางออนไลน์ · ปล่อย · ยกเลิก ──");
  await st("O-1", "ออเดอร์จากหน้าเว็บ: hold.channel WEB · คีย์ pu: · order.source WEB · status PENDING · phoneMasked ไม่ใช่เบอร์เต็ม", async () => {
    needSetup(); needBuilt(); const ev = await mkEvent("O1"); const v = await buy(ev); const hr = (await holdsOf(ev.s))[0];
    const o = asRec((await order(uA, v.jar, v.ip, v.code)).order);
    eq([hr.channel, hr.idempotencyKey.startsWith("pu:"), o?.source, o?.status, o?.phoneMasked !== PHONE && String(o?.phoneMasked).endsWith("5678")], ["WEB", true, "WEB", "PENDING", true], "ผล"); await bal(ev);
  });
  await st("O-2", "releaseTicketHold: hold ของเครื่องนี้ RELEASED public.release · held กลับ 0 · ลบ tk_hold (maxAgeSec 0) · ปล่อยซ้ำ ⇒ พลาด ไม่ throw", async () => {
    needSetup(); needBuilt(); const ev = await mkEvent("O2"); const j = new Jar(), ip = newIp(); await hold(ev, j, ip, 2);
    const r = await tb("releaseTicketHold", inp(uA, j, ip)); const del = cookiesOf(r, CK().hold); j.apply(r);
    const again = await tb("releaseTicketHold", inp(uA, j, ip));
    eq([r.ok, (await holdsOf(ev.s)).map((h) => [h.status, h.releasedReason]), (await star(ev.s, ev.types[0])).held, del.map((c) => c.maxAgeSec), again.ok], [true, [["RELEASED", "public.release"]], 0, [0], false], "ผล");
    failShapeOk(again, "ปล่อยซ้ำ"); await bal(ev);
  });
  await st("O-3", "cancelTicketOrder: ค้างจ่าย ⇒ CANCELLED cancelReason SELF · held กลับ · ยกเลิกซ้ำ ⇒ STATE_CHANGED", async () => {
    needSetup(); needBuilt(); const ev = await mkEvent("O3"); const v = await buy(ev, new Jar(), newIp(), 2);
    const a = await tb("cancelTicketOrder", inp(uA, v.jar, v.ip, { code: v.code })); const b = await tb("cancelTicketOrder", inp(uA, v.jar, v.ip, { code: v.code }));
    const o = asRec((await order(uA, v.jar, v.ip, v.code)).order);
    eq([a.ok, b.code, o?.status, o?.cancelReason, await star(ev.s, ev.types[0])], [true, "STATE_CHANGED", "CANCELLED", "SELF", { sold: 0, held: 0 }], "ผล"); await bal(ev);
  });
  groupLine("O");

  // ═══════════════ Y รอบแก้ r1 (ORACLE-EDIT K1.3 a2 r1 · ผู้คุมอนุมัติ 8 ข้อ) ═══════════════
  console.log("\n── Y: รอบแก้ r1 (ผู้ตรวจโค้ดอิสระ) ──");
  // ORACLE-EDIT K1.3 a2 r1 (1) M-1 ▸ ฟอร์มยืนยันผูก hold ที่หน้ายืนยันแสดง ◂
  await st("Y-1", "ถือ X → เปิดหน้ายืนยัน X → ถือ Y ราคาเท่ากัน → ยืนยันด้วย nonce ของ X ⇒ STALE_FORM ไม่มีออเดอร์ (X และ Y) · nonce ของหน้ายืนยัน Y ยืนยันได้", async () => {
    needSetup(); needBuilt(); const ex = await mkEvent("Y1x"), ey = await mkEvent("Y1y"); const j = new Jar(), ip = newIp();
    ok((await hold(ex, j, ip, 1)).r.ok === true, "ถือ X"); const cx = await checkout(uA, j, ip); ok(cx.ok === true, fmt(cx));
    ok((await hold(ey, j, ip, 1)).r.ok === true, "ถือ Y");
    const a = await tb("confirmTicketHold", inp(uA, j, ip, { form: { phone: PHONE, nonce: cx.nonce, seen: String(asRec(cx.vm)?.totalSatang) } }), later(5)); failShapeOk(a, "nonce X");
    eq([a.code, (await ordersOf(ex.s)).length, (await ordersOf(ey.s)).length], ["STALE_FORM", 0, 0], "ผล");
    const b = await confirm(uA, j, ip, { now: later(6) }); eq([b.r.ok, (await ordersOf(ey.s)).length], [true, 1], `ยืนยัน Y ${fmt(b.r)}`); await bal(ex); await bal(ey);
  });
  // ORACLE-EDIT K1.3 a2 r1 (2) M-2 ▸ IP รูปมาตรฐาน: IPv6 ยุบ /64 · IPv4-mapped = IPv4 · รับรูป …::/64 ◂
  await st("Y-2", "ถังอ่าน: IPv6 สองที่อยู่ใน /64 เดียวกัน = ถังเดียว · รูป x::/64 ไม่ได้ NO_CLIENT (นับถังเดียวกัน) · ::ffff:a.b.c.d = a.b.c.d · /64 อื่นไม่ติด", async () => {
    needSetup(); needBuilt(); const now = new Date(); const ghost = { tenantSlug: `nope-${hex(3)}`, unitSlug: "nope", cookies: {} };
    const call6 = (ip: string) => tb("loadTicketShop", { ...ghost, ip }, { now });
    const pfx = `2001:db8:${hex(2)}:${hex(2)}`, pfx2 = `2001:db8:${hex(2)}:${hex(2)}`; const v4 = newIp();
    const r6: unknown[] = [], r4: unknown[] = [];
    for (let i = 0; i < 60; i++) r6.push((await call6(i % 2 ? `${pfx}::1` : `${pfx}:abcd:ef01:2345:6789`)).code);
    for (let i = 0; i < 60; i++) r4.push((await call6(i % 2 ? `::ffff:${v4}` : v4)).code);
    eq([r6.every((c) => c === "NOT_FOUND"), r4.every((c) => c === "NOT_FOUND")], [true, true], `60 ครั้งแรก ${fmt([r6.slice(0, 3), r4.slice(0, 3)])}`);
    const x = await call6(`${pfx}::/64`), y = await call6(`::ffff:${v4}`), z = await call6(`${pfx2}::9`);
    eq([[x.code, x.reason], [y.code, y.reason], z.code], [["RATE_LIMITED", "LIMIT"], ["RATE_LIMITED", "LIMIT"], "NOT_FOUND"], "ครั้งที่ 61");
  });
  // ORACLE-EDIT K1.3 a2 r1 (3) M-3 ▸ คำตอบยืนยันแรกหาย ⇒ คำตอบที่สอง (replay) เปิดออเดอร์ได้ + ลบ tk_hold ◂
  await st("Y-3", "ยืนยันแล้วทิ้งคำตอบแรก ใช้เฉพาะคำตอบที่สอง ⇒ code เดิม เปิดออเดอร์ได้ · ออเดอร์เดียว · tk_hold ถูกลบ · หน้ายืนยันหลังนั้น (มี tk_hold เดิม) ⇒ พาไปออเดอร์", async () => {
    needSetup(); needBuilt(); const ev = await mkEvent("Y3"); const j = new Jar(), ip = newIp(); await hold(ev, j, ip, 1);
    const keepHold = j.clone();
    const a = await confirm(uA, j, ip, { apply: false }); ok(a.r.ok === true, fmt(a.r));
    const b = j.apply(await tb("confirmTicketHold", inp(uA, j, ip, { form: a.form }), later(4)));
    const o = await order(uA, j, ip, String(b.code));
    const c = await tb("loadTicketCheckout", inp(uA, keepHold, ip), later(5));
    eq([b.ok, b.code === a.r.code, o.ok, j.m.has(CK().hold), (await ordersOf(ev.s)).length, c.ok, c.orderCode === a.r.code, cookiesOf(c, CK().hold).map((k) => k.maxAgeSec)], [true, true, true, false, 1, true, true, [0]], `ผล ${fmt([b, c])}`);
    await bal(ev);
  });
  // ORACLE-EDIT K1.3 a2 r1 (4) M-4 ▸ ประเภทราคา 0 = ทางตัน ⇒ ไม่สร้าง hold ◂
  await st("Y-4", "ประเภทราคา 0 ⇒ ถือได้ UNAVAILABLE (รูปผลพลาดเคร่ง) · ไม่มี hold/ออเดอร์ · ไม่ออก tk_hold", async () => {
    needSetup(); needBuilt(); const ev = await mkEvent("Y4", { price: 0 }); const h = await hold(ev, new Jar(), newIp(), 1); failShapeOk(h.r, "ถือ");
    eq([h.r.code, cookiesOf(h.r, CK().hold).length, (await holdsOf(ev.s)).length, (await ordersOf(ev.s)).length], ["UNAVAILABLE", 0, 0, 0], "ผล");
  });
  // ORACLE-EDIT K1.3 a2 r1 (5) m-4 ▸ tk_ord เต็ม 8 ⇒ ดันออเดอร์ที่ยกเลิกออกก่อน · ≤ 4KB ◂
  await st("Y-5", "โถเดียวซื้อ 9 ออเดอร์ (ยกเลิกออเดอร์ที่ 3 ก่อนซื้อที่ 9) ⇒ tk_ord ≤ 4KB · ที่ 3 (ยกเลิก) ถูกดันออก · ที่ 1 2 4–9 ยังเปิดได้", async () => {
    needSetup(); needBuilt(); const j = new Jar(); const codes: string[] = [];
    for (let i = 0; i < 9; i++) {
      const ev = await mkEvent(`Y5-${i}`);
      if (i === 8) { const cx = await tb("cancelTicketOrder", inp(uA, j, newIp(), { code: codes[2] })); ok(cx.ok === true, `ยกเลิก ${fmt(cx)}`); j.apply(cx); }
      codes.push((await buy(ev, j, newIp())).code);
    }
    const size = String(j.m.get(CK().ord) ?? "").length; const ip = newIp(); const open: unknown[] = [];
    for (const c of codes) open.push((await order(uA, j, ip, c)).ok === true ? "ok" : "nf");
    eq([size > 0 && size <= 4096, open], [true, ["ok", "ok", "nf", "ok", "ok", "ok", "ok", "ok", "ok"]], `ขนาด ${size}`);
  });
  // ORACLE-EDIT K1.3 a2 r1 (6) ▸ คุกกี้ผูกหน่วย (AAD มี unitId) ◂
  await st("Y-6", "tk_hold/tk_ord ของหน่วย A ใช้ที่หน่วย B ร้านเดียวกัน ⇒ checkout/ปล่อย HOLD_EXPIRED · เปิดออเดอร์ NOT_FOUND", async () => {
    needSetup(); needBuilt(); const ev = await mkEvent("Y6"); const v = await buy(ev); ok(v.jar.m.has(CK().hold) && v.jar.m.has(CK().ord), "ต้องมีทั้งสองคุกกี้");
    const ip = newIp(); const bj = v.jar.clone();
    const a = await tb("loadTicketCheckout", inp(uN1, bj, ip), later(3)), b = await tb("releaseTicketHold", inp(uN1, bj, ip)), c = await tb("loadTicketOrder", inp(uN1, bj, ip, { code: v.code }));
    eq([a.code, b.code, c.code], ["HOLD_EXPIRED", "HOLD_EXPIRED", "NOT_FOUND"], "ผล"); await bal(ev);
  });
  // ORACLE-EDIT K1.3 a2 r1 (7) ▸ หน้ายืนยันตรวจเวลาหมดของ hold ◂
  await st("Y-7", "หน้ายืนยันหลัง hold หมดเวลา (opts.now > expiresAt) ⇒ HOLD_EXPIRED ไม่ออก nonce", async () => {
    needSetup(); needBuilt(); const ev = await mkEvent("Y7"); const j = new Jar(), ip = newIp(); const h = await hold(ev, j, ip, 1); ok(h.r.ok === true, fmt(h.r));
    const c = await tb("loadTicketCheckout", inp(uA, j, ip), { now: new Date(Date.parse(String(h.r.expiresAt)) + 1000) }); failShapeOk(c, "checkout");
    eq(c.code, "HOLD_EXPIRED", "ผล");
  });
  // ORACLE-EDIT K1.3 a2 r1 (8) ▸ ถังยืนยัน 10/ชม./IP/ร้าน ◂
  await st("Y-8", "ถังยืนยัน: ยืนยัน 10 ครั้ง (ฟอร์มเสีย) จาก IP เดียว ⇒ INVALID ทุกครั้ง · ครั้งที่ 11 ⇒ RATE_LIMITED LIMIT", async () => {
    needSetup(); needBuilt(); const ip = newIp(); const j = new Jar(); const now = new Date(); const res: unknown[] = [];
    for (let i = 0; i < 10; i++) res.push((await tb("confirmTicketHold", inp(uA, j, ip, { form: { phone: PHONE, nonce: "x", seen: "1" } }), { now })).code);
    const x = await tb("confirmTicketHold", inp(uA, j, ip, { form: { phone: PHONE, nonce: "x", seen: "1" } }), { now });
    eq([res, x.code, x.reason], [Array(10).fill("INVALID"), "RATE_LIMITED", "LIMIT"], "ผล");
  });
  groupLine("Y");

  console.log("\n── I: ข้อคงที่ตัวนับทุกอีเวนต์ที่ชุดนี้แตะ ──");
  await st("I-1", "I-1/I-1c ตรงทุกอีเวนต์ของชุด", async () => {
    needSetup(); const bad: string[] = [];
    for (const e of touchedEvents) { const b = await balance(e); if (b.length && !(b.length === 1 && b[0].startsWith("ไม่มีแถว"))) bad.push(`${e.slice(-6)}: ${b.join(" ")}`); }
    eq(bad, [], "ทุกอีเวนต์");
  });

  exitCode = cks.some((c) => c.res === "FAIL") ? 1 : cks.some((c) => c.res === "NOTBUILT") ? 2 : 0;
} catch (e) { record("FATAL", "ชุดตรวจล้มกลางทาง", "FAIL", errMsg(e)); exitCode = 1; }
finally {
  process.env.SESSION_SECRET = savedSecret;
  try { await pool.query(`DELETE FROM "ChatRateBucket" WHERE key LIKE 'ticket:%' AND "createdAt" >= $1`, [runStart]); } catch (e) { console.log(`  ⚠️ ลบถัง: ${errMsg(e)}`); }
  try { await cleanupTenants(tenantIds); await cleanupUsers(); } catch (e) { console.log(`  ⚠️ cleanup: ${errMsg(e)}`); }
  try { const left = (await q<{ n: number }>(`SELECT count(*)::int n FROM "Tenant" WHERE slug LIKE $1`, [`${SLUG}%`]))[0].n; if (left) console.log(`  ⚠️ ร้านค้าง ${left}`); } catch { /* */ }
  try { for (const m of appMods) { const p = asRec(m.prisma); const dc = p?.$disconnect; if (typeof dc === "function") await (dc as AnyFn).call(p); } } catch { /* */ }
  await pool.end().catch(() => undefined);
}
const by = (r: Res) => cks.filter((c) => c.res === r).map((c) => c.id);
console.log(`\n===== QC TRIPS K1.3 a2 · ชั้นหน้าเว็บซื้อตั๋ว (platform/ticket-buy) =====\nผ่าน ${by("PASS").length}/${cks.length} · ยังไม่สร้าง ${by("NOTBUILT").length} · ไม่ผ่าน ${by("FAIL").length} (${by("FAIL").join(" ") || "-"}) · ข้าม ${by("SKIP").length}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ suite: LABEL, total: cks.length, passed: by("PASS").length, notBuilt: by("NOTBUILT"), failed: by("FAIL"), skipped: by("SKIP") })}`);
process.exit(exitCode);
