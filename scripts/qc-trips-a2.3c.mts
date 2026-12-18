// QC — TRIPS A2.3c · อีเมลแจ้งเอเจนซี่: ร้านยกเลิกรอบ (DEP_CANCELLED) · ร้านยกเลิกการจอง (BOOKING_CANCELLED) · ร้านไม่อนุมัติคำขอ (REQUEST_REJECTED)
// oracle ของผู้เขียนข้อสอบ (รอบ 0 · เขียนก่อนสร้าง) — ผู้สร้างห้ามแก้ไฟล์นี้ (แย้ง = wo-notes · ORACLE-EDIT เฉพาะผู้คุม/ผู้เขียนข้อสอบตามมติ)
// ใบสั่ง: ledger/trips-briefs/A2.3-current.md §1 (แถว :34–:40) · §4 ทั้งส่วน · §5 OQ-A23c-1/2 · มติผู้คุมรอบ 3 (ท้ายไฟล์)
//         + reviews/A2.3-brief-review.md B1 · M7 · MINOR 14 (ข้อความในใบ current ชนะ)
// ระดับเต็ม (TRIPS-PROCESS-LEAN §3): ส่งซ้ำ/ตกหล่น · PDPA · ไม่ฝังข้อขอบเขตไฟล์/งบบรรทัด (LEAN §2)
// กลุ่ม: PC ตัวควบคุม · B เหตุ/แม่แบบ (B1 สี่แถว) · R ผู้รับ (M7) · M กันซ้ำ/ทนล้ม/ถัง (M7) · S เนื้อหา (S17) · T แม่แบบในค่าตั้ง (X27) · W ไม่ถดถอย
// ผล: ✅ ผ่าน · 🚧 ยังไม่สร้าง (นับเป็นไม่ผ่าน · ไม่ throw ทั้งชุด) · ❌ พัง · SKIP 0
// 🔴 ไม่มีอีเมลจริงออกนอกเครื่อง: ข้อสอบตั้ง RESEND_API_KEY ปลอม (ให้ sendEmailRich ยิง fetch จริงของโค้ด) แล้วครอบ globalThis.fetch —
//    api.resend.com ⇒ ตัวจำลองในโปรเซส (บันทึกเนื้อหา · ตอบ 200/500/โยนตามโหมด) · โฮสต์นอกเครื่องอื่น ⇒ 503 + จด · 127.0.0.1/*.neon.tech ผ่าน
//    ผู้รับทุกคนเป็น @example.test · APP_URL = https://qc-a23c-portal.invalid · EMAIL_FROM = qc-from@qc-a23c.invalid (ค่าตั้งเซิร์ฟเวอร์ · ใช้ตรวจว่าไม่ฝังโดเมน)
// 🔴 ร้านชั่วคราว slug `trips-a23c-*` · ตัวตน/ผู้ใช้เอเจนซี่ `a23cqc*` · อีเมล `trips-a23c-*` · ถัง agency:notify ของร้านชั่วคราว — ลบใน finally + กวาดค้างตอนเริ่ม
// 🔴 ไม่เรียก drainOutbox (ฐาน QC ใช้ร่วม): ข้อสอบอ่านแถว OutboxEvent ของร้านชั่วคราวเองแล้วส่งเข้า consumers[type] (ทางจริงของคิว) หรือ onAgencyNotifyEvent ตรง
// รอบแก้ r1 (ผู้คุมสั่งผู้สร้างเพิ่มในไฟล์นี้ · reviews/A2.3c-code-review.md M1 + หนี้ 1 + หนี้ 5): M-13..M-18 ใหม่ · Z-1 เปลี่ยนคำตอบตามหนี้ 1 (ไม่มีช่วงเผื่อ 1 นาที)
// รัน: bash scripts/iso.sh bash scripts/qc-trips.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-trips-a2.3c.mts
//
// ═══════════════ สัญญาชื่อ (SN) — จากใบ §4 ═══════════════
// SN-1 `onAgencyNotifyEvent(evt)` ส่งออกจาก `@/lib/modules/agency` (index) · evt = รูป OutboxHandler { id, tenantId, type, payload, systemId, unitId } ·
//      **ไม่ throw ทุกกรณี** (มติรอบ 4 ข้อ 1–2) · งานที่ยังส่งไม่ได้ (ส่งล้ม · ถังเต็ม) ค้างในแถว ServiceMessageLog สถานะลองใหม่ได้ · ไม่ใช่เอเจนซี่ ⇒ จบเงียบ
// SN-2 `consumers["trips.booking.cancel_choice_offered"]` และ `consumers["trips.booking.cancelled"]` ของ `@/lib/outbox-consumers` ไปถึง SN-1 (compose · + กฎอัตโนมัติ/เว็บฮุคเดิม)
// SN-3 แถว ServiceMessageLog: domain "agency" · channel "EMAIL" · unitId = หน่วยของการจอง · messageKey = ชื่อแม่แบบ ·
//      dedupeKey: DEP_CANCELLED ⇒ `agency:dep:<departureId>:<memberId>` · อื่น ⇒ `agency:<bookingId>:<BOOKING_CANCELLED|REQUEST_REJECTED>:<memberId>` ·
//      สถานะ SENDING (claim) → SENT | FAILED (ลองใหม่ได้) · ไม่มีผู้ให้บริการ ⇒ SKIPPED_NO_PROVIDER (จบ) · SENDING ค้าง > 2 นาที ⇒ ยึดคืน
// SN-4 แม่แบบ X27: `agency.msg.departureCancelled` · `agency.msg.bookingCancelled` · `agency.msg.requestRejected` (type template · th + en · ตัวแปร ⊆ {codes trip date shop link})
// SN-5 ถัง `agency:notify:<tenantId>:<member>` 60/ชม. (ข้อสอบเติมทั้งแบบ memberId และ agentUserId) · เต็ม ⇒ ไม่ส่ง · ค้างแถวลองใหม่ได้ (ไม่ใช่ SENT/SENDING) · logOps WARN
// SN-6 ผู้รับ = สมาชิก active ของบัญชีของการจอง role OWNER/ADMIN + ผู้ขาย (ยัง active · ไม่ใช่ ACCOUNTING) ∧ AgentUser ACTIVE ∧ ล็อกอิน EMAIL ∧ บัญชีไม่ถูกปิดทั้งบัญชี · 1 ฉบับต่อผู้รับ (to ผู้เดียว)
//      ร้านยกเลิกรอบ: OWNER/ADMIN ได้รหัสทั้งบัญชีในรอบ · SALES ได้เฉพาะรหัสที่ตัวเองขาย (มติรอบ 4 ข้อ 3) · บัญชีถูกถอนหน่วยยังได้ (ข้อ 5)
// SN-7 ตัวส่งซ้ำ `runAgentNotifyRetry({ tenantIds, now })` ส่งออกจาก `@/lib/modules/agency` (มติรอบ 4 ข้อ 1 · route cron รายชั่วโมงเรียก — ข้อสอบเรียกตรงด้วย tenantIds ของร้านชั่วคราว) ·
//      ส่งแถว FAILED/ค้างจากถังเต็ม/SENDING ค้าง · ไม่ส่งแถว SENT · พร้อมกันหลายรอบ = ส่งครั้งเดียว · ลองไม่เกิน 5 ครั้งต่อแถวแล้วหยุด + logOps ERROR "…ตกค้าง…" (ก่อนหน้า = WARN)
// SN-8 ฉบับเดียวสองภาษา: ไทยก่อนอังกฤษทั้งหัวเรื่องและเนื้อ · ไม่มี Reply-To · เนื้อมี "ติดต่อร้านโดยตรง" + เบอร์จาก trips.public.shopContact (ข้อ 4 · 6)
//
// ═══════════════ มติผู้คุมรอบ 4 (ledger/trips-briefs/A2.3c-rulings.md) แทน OC รอบ 0 · ข้อที่ยังกำกวมเหลือ ═══════════════
// OC-7 "อีเมลไม่ยืนยัน": AgentLogin.verifiedAt NOT NULL ในสคีมา ⇒ สร้างไม่ได้ · ใช้ล็อกอิน LINE อย่างเดียวแทน (ใบ §4.2)
// OC-8 ใบไม่มีค่าตั้งเปิด/ปิดอีเมลเอเจนซี่ ⇒ ไม่มีข้อ "ปิดแล้วไม่ส่ง" · เอเจนซี่ยกเลิกเองไม่มีทาง (พอร์ทัล cancel = CONTACT_SHOP · ถอนคำขอไม่สร้างการจอง) ⇒ ไม่มีข้อ
// OC-9 "ตายหลังส่งก่อนบันทึก" จำลองด้วยการพลิกแถวที่ SENT แล้วกลับเป็น SENDING อายุ 3 นาที ⇒ ส่งซ้ำได้ ≤ 1 ครั้งแล้วนิ่ง (ใบ: ยอมรับเป็นข้อจำกัด)
// OC-10 ตัวส่งซ้ำอาจมีช่วงห่างก่อนลองแถว FAILED ⇒ ข้อสอบส่ง now ล่วงหน้าทีละ 2 ชม. ทุกครั้งที่เรียก (เว้น M-4/M-7 ที่ทดสอบ SENDING ค้างด้วยเวลาจริง)
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { randomBytes } from "node:crypto";
import { spawnSync } from "node:child_process";
import { isDeepStrictEqual } from "node:util";
import pg from "pg";
import { loadTripsQcEnv } from "./trips-qc-env.mjs";
import { PRODUCT_RACHA } from "./trips-fixture.mjs";

const LABEL = "qc-trips-a2.3c";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SELF = fileURLToPath(import.meta.url);
const CHILD = process.env.QC_A23C_CHILD ?? ""; // โหมดลูก (M-10 ไม่มีผู้ให้บริการ): รับ id ของ OutboxEvent · ไม่สร้าง/ไม่ลบฟิกซ์เจอร์
loadTripsQcEnv(LABEL);
if (process.env.CI) { console.error(`🔴 ${LABEL}: ห้าม export CI (with-gate-lock ข้าม flock)`); process.exit(4); }
if (process.env.APP_ENV === "production" || process.env.VERCEL_ENV === "production") { console.error(`🔴 ${LABEL}: APP_ENV=production`); process.exit(4); }
if (!process.env.SESSION_SECRET || process.env.SESSION_SECRET.length < 32) process.env.SESSION_SECRET = `qc-a23c-session-${"s".repeat(40)}`;
if (!process.env.INTEGRATIONS_CREDENTIALS_KEY || process.env.INTEGRATIONS_CREDENTIALS_KEY.trim().length < 32) process.env.INTEGRATIONS_CREDENTIALS_KEY = `qc-a23c-${"k".repeat(40)}`;
// ตั้งก่อน import โมดูลแอปใด ๆ (env.ts อ่านตอนโหลด) — ทุก import ของแอปด้านล่างเป็น dynamic
process.env.RESEND_API_KEY = CHILD ? "" : "re_qc_a23c_fake_key_not_real";
const FROM_ADDR = "qc-from@qc-a23c.invalid";
process.env.EMAIL_FROM = `QC Sender <${FROM_ADDR}>`;
const APP_ORIGIN = "https://qc-a23c-portal.invalid";
process.env.APP_URL = APP_ORIGIN;
process.env.NEXT_PUBLIC_APP_URL = APP_ORIGIN;
pg.defaults.parseInputDatesAsUTC = true;
const RUN_START = new Date();

type Rec = Record<string, unknown>;
type AnyFn = (...a: unknown[]) => unknown;
// ═══════════════ harness (แบบ qc-trips-a2.2a) ═══════════════
type Res = "PASS" | "FAIL" | "NOTBUILT";
const cks: { id: string; res: Res; why: string }[] = [];
class AssertFail extends Error {}
class NotBuilt extends Error {}
const PROVISIONAL: string[] = [];
const INFO: string[] = [];
const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e)).replace(/\s+/g, " ").slice(0, 300);
const fmt = (v: unknown): string => { try { return (JSON.stringify(v, (_k, x) => (typeof x === "bigint" ? `${x}n` : x)) ?? String(v)).slice(0, 360); } catch { return String(v); } };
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
const asArr = (v: unknown): Rec[] => (Array.isArray(v) ? v.map((x) => asRec(x) ?? {}) : []);
const tryImport = async (spec: string): Promise<{ mod: Rec | null; err: string }> => { try { return { mod: asRec(await import(spec)), err: "" }; } catch (e) { return { mod: null, err: errMsg(e) }; } };
const STAMP = `${Date.now().toString(36)}${randomBytes(2).toString("hex")}`;
const hex = (n = 6) => randomBytes(n).toString("hex");
const rid = (p: string) => `a23cqc${p}${Date.now().toString(36)}${hex(3)}`.toLowerCase();
const SLUG = "trips-a23c-";
const EMAIL_PREFIX = "trips-a23c-";
const IDN_MARK = "a23cqc";
const HOUR = 3_600_000, MIN = 60_000;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const key = (p = "k") => `qcA23c${p}${hex(6)}`;
const num = (v: unknown): number => (typeof v === "bigint" ? Number(v) : typeof v === "number" ? v : typeof v === "string" && /^-?\d+$/.test(v) ? Number(v) : NaN);
const BKK = (ymd: string, hm: string) => new Date(`${ymd}T${hm}:00+07:00`);
const ADULT = PRODUCT_RACHA.adultSatang, PARK = PRODUCT_RACHA.parkAdultSatang;
// เลขคิดมือ (ระดับ B 15% · WHT 3% gross-up · ค่าอุทยานเก็บแทน) — แบบ qc-trips-a2.2a
const remitOf = (n: number) => n * (ADULT + PARK) - Math.round(0.15 * n * ADULT) + Math.round(0.03 * Math.round(0.15 * n * ADULT));
const T_DEP = "trips.booking.cancel_choice_offered", T_CXL = "trips.booking.cancelled";
const TPL = { DEP: "agency.msg.departureCancelled", BKG: "agency.msg.bookingCancelled", REJ: "agency.msg.requestRejected" } as const;
const SECRET_DEP = "QCSECRET-เหตุภายในร้าน คลื่นลมแรง";
const SECRET_BKG = "QCSECRET2-เหตุภายในร้าน ลูกค้าโทรมา";
const BOOKER = { name: "Jonas QCbooker", phone: "+66812345678", email: "jonas-qcbooker@example.invalid" };
const PAX_NAME = "Somsri QCpaxname";
const TRIP_TH = `ทริปทดสอบ A23c ${STAMP}`, TRIP_EN = `QC trip A23c ${STAMP}`;
const SHOP_A_NAME = `ร้านทดสอบ A23c ${STAMP}`, SHOP_B_NAME = `ร้านบี A23c ${STAMP}`;
const SHOP_A_PHONE = "076-111-222";
const PLATFORM_RE = /shark|lekaa|shark\.in\.th|lekaa\.ai/i;

// ═══════════════ pg ═══════════════
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 20 });
pool.on("error", () => undefined);
const q = async <T extends pg.QueryResultRow = Rec>(sql: string, params: unknown[] = []) => {
  for (let i = 0; ; i++) { try { return (await pool.query<T>(sql, params)).rows; } catch (e) { if (i < 2 && /ECONNRESET|terminat/i.test(errMsg(e))) { await sleep(1500); continue; } throw e; } }
};

// ═══════════════ ตัวจำลองผู้ให้บริการอีเมล (ครอบ fetch) ═══════════════
type Mail = { seq: number; to: string[]; cc: string[]; bcc: string[]; from: string; replyTo: string; subject: string; html: string; text: string; all: string; snap: { k: string; s: string }[]; status: number };
const MAILS: Mail[] = []; // ส่งสำเร็จ (ตอบ 200)
const ATTEMPTS: Mail[] = []; // ทุกคำขอถึง api.resend.com (รวมที่ตอบผิดพลาด)
let MAIL_MODE: "ok" | "500" | "throw" | "hang" = "ok";
let SNAP_TENANTS: string[] = [];
const BLOCKED: string[] = [];
const REAL_FETCH = globalThis.fetch;
const strArr = (v: unknown): string[] => (Array.isArray(v) ? v.map(String) : typeof v === "string" ? [v] : []);
globalThis.fetch = (async (input: unknown, init?: RequestInit): Promise<Response> => {
  const url = typeof input === "string" ? input : input instanceof URL ? input.href : String(R(input).url ?? "");
  let host = "";
  try { host = new URL(url).hostname; } catch { /* */ }
  if (host === "api.resend.com") {
    let b: Rec = {};
    try { b = R(JSON.parse(String(init?.body ?? "{}"))); } catch { /* */ }
    let snap: { k: string; s: string }[] = [];
    if (SNAP_TENANTS.length) { try { snap = await q<{ k: string; s: string }>(`SELECT "dedupeKey" AS k, status AS s FROM "ServiceMessageLog" WHERE "tenantId" = ANY($1::text[]) AND domain = 'agency'`, [SNAP_TENANTS]); } catch { /* */ } }
    const subject = String(b.subject ?? ""), html = String(b.html ?? ""), text = String(b.text ?? "");
    const m: Mail = { seq: ATTEMPTS.length + 1, to: strArr(b.to), cc: strArr(b.cc), bcc: strArr(b.bcc), from: String(b.from ?? ""), replyTo: String(b.reply_to ?? b.replyTo ?? ""), subject, html, text, all: `${subject}\n${html}\n${text}`, snap, status: 0 };
    ATTEMPTS.push(m);
    if (MAIL_MODE === "throw") { m.status = -1; throw new TypeError("qc: transport down"); }
    if (MAIL_MODE === "hang") { // ผู้ให้บริการค้าง: ไม่ตอบจนกว่าสัญญาณยกเลิกของผู้เรียกจะทำงาน (ไม่มีสัญญาณ = ค้างตลอดไป · แบบ fetch จริง)
      m.status = -2; const sig = init?.signal;
      await new Promise<never>((_, rej) => { if (!sig) return; if (sig.aborted) rej(sig.reason); else sig.addEventListener("abort", () => rej(sig.reason ?? new Error("aborted")), { once: true }); });
    }
    if (MAIL_MODE === "500") { m.status = 500; return new Response(JSON.stringify({ message: "qc provider error" }), { status: 500, headers: { "content-type": "application/json" } }); }
    m.status = 200; MAILS.push(m);
    return new Response(JSON.stringify({ id: `qcmail_${m.seq}` }), { status: 200, headers: { "content-type": "application/json" } });
  }
  if (host === "127.0.0.1" || host === "localhost" || host.endsWith(".neon.tech")) return REAL_FETCH(input as Parameters<typeof fetch>[0], init);
  BLOCKED.push(host.slice(0, 80));
  return new Response(JSON.stringify({ message: "blocked by qc" }), { status: 503, headers: { "content-type": "application/json" } });
}) as typeof fetch;
/** ฉบับถึงผู้ใช้เอเจนซี่ของข้อสอบ (ตัดอีเมลแจ้งเตือนผู้ดูแลของ logOps ERROR ออก) */
const agMails = (from = 0) => MAILS.slice(from).filter((m) => m.to.some((a) => a.startsWith(EMAIL_PREFIX)));
const mark = () => MAILS.length;

// ═══════════════ โหมดลูก (M-10): ไม่มีผู้ให้บริการ (RESEND_API_KEY ว่าง) ═══════════════
if (CHILD) {
  let threw = "", res: unknown = null;
  try {
    const ag = R(await import("@/lib/modules/agency"));
    const row = (await q<Rec>(`SELECT id, "tenantId", type, payload, "systemId", "unitId" FROM "OutboxEvent" WHERE id = $1`, [CHILD]))[0];
    if (!row) throw new Error("ไม่มีแถว OutboxEvent");
    if (typeof ag.onAgencyNotifyEvent !== "function") throw new Error("ไม่มี onAgencyNotifyEvent");
    res = await (ag.onAgencyNotifyEvent as AnyFn)({ id: row.id, tenantId: row.tenantId, type: row.type, payload: row.payload, systemId: row.systemId, unitId: row.unitId });
  } catch (e) { threw = errMsg(e); }
  console.log(`A23C_CHILD ${JSON.stringify({ threw, resend: ATTEMPTS.length, res: fmt(res).slice(0, 120) })}`);
  try { const g = globalThis as unknown as { prisma?: { $disconnect?: () => Promise<void> } }; await g.prisma?.$disconnect?.(); } catch { /* */ }
  await pool.end().catch(() => undefined);
  process.exit(0);
}

// ═══════════════ ฟิกซ์เจอร์: ตัวช่วยฐาน ═══════════════
type ColRow = { column_name: string; data_type: string; is_nullable: string; column_default: string | null };
const colCache = new Map<string, ColRow[]>();
const cols = async (t: string) => { if (!colCache.has(t)) colCache.set(t, await q<ColRow>(`SELECT column_name, data_type, is_nullable, column_default FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = $1 ORDER BY ordinal_position`, [t])); return colCache.get(t) ?? []; };
async function insertRow(table: string, vals: Rec): Promise<string> {
  const c0 = await cols(table); if (!c0.length) throw new AssertFail(`ยังไม่มีตาราง ${table}`);
  const v: Rec = { ...vals }; const names = new Set(c0.map((c) => c.column_name));
  for (const k of Object.keys(v)) if (!names.has(k)) delete v[k];
  for (const c of c0) {
    if (c.column_name in v || c.is_nullable === "YES" || c.column_default !== null) continue;
    const t = c.data_type;
    if (c.column_name === "id") { v.id = rid("id"); continue; }
    if (c.column_name === "updatedAt" || c.column_name === "createdAt") { v[c.column_name] = new Date(); continue; }
    v[c.column_name] = t === "text" ? `qc${hex(4)}` : ["integer", "bigint", "numeric", "smallint"].includes(t) ? 0 : t === "boolean" ? false : t === "jsonb" || t === "json" ? "{}" : t.startsWith("timestamp") ? new Date() : t === "date" ? "2027-03-01" : t === "ARRAY" ? [] : null;
  }
  const keys = Object.keys(v);
  await pool.query(`INSERT INTO "${table}" (${keys.map((k) => `"${k}"`).join(", ")}) VALUES (${keys.map((_, i) => `$${i + 1}`).join(", ")})`,
    keys.map((k) => { const x = v[k]; return x !== null && typeof x === "object" && !(x instanceof Date) && !Array.isArray(x) ? JSON.stringify(x) : x; }));
  return String(v.id ?? "");
}
let TENANT_TABLES: string[] = [];
async function cleanupTenants(tids: string[]) {
  if (!tids.length) return;
  if (!TENANT_TABLES.length) TENANT_TABLES = (await q<{ t: string }>(`SELECT c.table_name AS t FROM information_schema.columns c JOIN information_schema.tables t ON t.table_name = c.table_name AND t.table_schema = c.table_schema WHERE c.table_schema = current_schema() AND c.column_name = 'tenantId' AND t.table_type = 'BASE TABLE' ORDER BY c.table_name`)).map((r) => r.t);
  try { await pool.query(`DELETE FROM "ChatRateBucket" WHERE key LIKE 'agency:%' AND key LIKE ANY($1::text[])`, [tids.map((t) => `%${t}%`)]); } catch { /* */ }
  try {
    const c = await pool.connect();
    try { await c.query("BEGIN"); await c.query(`SET LOCAL shark.ledger_purge = 'on'`); await c.query(`DELETE FROM "AgentLedgerEntry" WHERE "tenantId" = ANY($1::text[]) OR "agentAccountId" IN (SELECT id FROM "AgentAccount" WHERE "tenantId" = ANY($1::text[]))`, [tids]); await c.query("COMMIT"); }
    catch (e) { await c.query("ROLLBACK").catch(() => undefined); console.log(`  ⚠️ ลบสมุดทดสอบ: ${errMsg(e)}`); } finally { c.release(); }
  } catch { /* */ }
  try { await pool.query(`DELETE FROM "AgentBalance" WHERE "agentAccountId" IN (SELECT id FROM "AgentAccount" WHERE "tenantId" = ANY($1::text[]))`, [tids]); } catch { /* */ }
  try { await pool.query(`DELETE FROM "WebhookDelivery" WHERE "tenantId" = ANY($1::text[])`, [tids]); } catch { /* */ }
  let pending = TENANT_TABLES.filter((t) => t !== "Tenant");
  for (let pass = 0; pass < 14 && pending.length; pass++) { const next: string[] = []; for (const t of pending) { try { await pool.query(`DELETE FROM "${t}" WHERE "tenantId" = ANY($1::text[])`, [tids]); } catch { next.push(t); } } pending = next; }
  if (pending.length) console.log(`  ⚠️ cleanup: ลบไม่หมด ${pending.join(", ")}`);
  try { await pool.query(`DELETE FROM "Tenant" WHERE id = ANY($1::text[])`, [tids]); } catch (e) { console.log(`  ⚠️ cleanup tenant: ${errMsg(e)}`); }
}
async function cleanupUsers() {
  const us = (await q<{ id: string }>(`SELECT id FROM "User" WHERE email LIKE $1`, [`${EMAIL_PREFIX}%`])).map((r) => r.id);
  if (us.length) { for (const t of ["Membership", "Session"]) { try { await pool.query(`DELETE FROM "${t}" WHERE "userId" = ANY($1::text[])`, [us]); } catch { /* */ } } await pool.query(`DELETE FROM "User" WHERE id = ANY($1::text[])`, [us]); }
  try {
    const au = (await q<{ id: string }>(`SELECT u.id FROM "AgentUser" u LEFT JOIN "AgentIdentity" i ON i.id = u."identityId" WHERE u."displayName" LIKE $1 OR i."displayName" LIKE $1`, [`${IDN_MARK}%`])).map((r) => r.id);
    if (au.length) for (const t of ["AgentLogin", "AgentSession"]) await pool.query(`DELETE FROM "${t}" WHERE "agentUserId" = ANY($1::text[])`, [au]);
    await pool.query(`DELETE FROM "AgentLogin" WHERE subject LIKE $1 OR subject LIKE $2`, [`${EMAIL_PREFIX}%`, `Ua23cqc%`]);
    if (au.length) await pool.query(`DELETE FROM "AgentUser" WHERE id = ANY($1::text[])`, [au]);
    await pool.query(`DELETE FROM "AgentIdentity" WHERE "displayName" LIKE $1`, [`${IDN_MARK}%`]);
  } catch (e) { console.log(`  ⚠️ ลบตัวตนเอเจนซี่: ${errMsg(e)}`); }
  try { await pool.query(`DELETE FROM "OpsEvent" WHERE "createdAt" >= $1 AND "tenantId" IS NULL AND source ILIKE '%agency%'`, [RUN_START]); } catch { /* */ }
}
const tenantIds: string[] = [];

let exitCode = 1;
try {
  try {
    const stale = (await q<{ id: string }>(`SELECT id FROM "Tenant" WHERE slug LIKE $1`, [`${SLUG}%`])).map((r) => r.id);
    if (stale.length) { console.log(`  🧹 กวาดร้านค้าง ${stale.length}`); await cleanupTenants(stale); }
    await cleanupUsers();
  } catch (e) { console.log(`  ⚠️ กวาดค้าง: ${errMsg(e)}`); }

  const TRI = await tryImport("@/lib/modules/trips");
  const PAXM = await tryImport("@/lib/modules/trips/passengers");
  const AGI = await tryImport("@/lib/modules/agency");
  const AGS = await tryImport("@/lib/modules/agency/agent-side");
  const SETI = await tryImport("@/lib/core/settings");
  const PUBI = await tryImport("@/lib/platform/trips-public");
  const EMI = await tryImport("@/lib/core/email");
  const ENVI = await tryImport("@/lib/env");
  const RLI = await tryImport("@/lib/core/rate-limit-db");
  const OCI = await tryImport("@/lib/outbox-consumers");
  const ENTRY = await tryImport("@/lib/modules/agency/entry");
  const fnOf = (m: { mod: Rec | null; err: string }, n: string, where: string): AnyFn => { const f = m.mod?.[n]; if (typeof f !== "function") throw new AssertFail(`${where} ไม่มี ${n}${m.err ? ` (${m.err.slice(0, 100)})` : ""}`); return f as AnyFn; };
  const T = (n: string) => fnOf(TRI, n, "facade trips");
  const PX = (n: string) => fnOf(PAXM, n, "trips/passengers");
  const AG = (n: string) => fnOf(AGI, n, "facade agency");
  const AS = (n: string) => fnOf(AGS, n, "agency/agent-side");
  const S = (n: string) => fnOf(SETI, n, "settings");
  const call = async (f: AnyFn, ...a: unknown[]): Promise<Rec> => { try { const r = await f(...a); return Array.isArray(r) ? { ok: true, value: r } : asRec(r) ?? { ok: "NONE", raw: r }; } catch (e) { return { ok: "THROW", e: errMsg(e) }; } };
  const V = (r: Rec, what: string): Rec => { ok(r.ok === true, `${what}: ${fmt(r)}`); return R(r.value ?? r); };
  /** ของที่ใบสร้าง: onAgencyNotifyEvent ใน facade agency (SN-1) */
  const notifier = (): AnyFn => { const f = AGI.mod?.onAgencyNotifyEvent; if (typeof f !== "function") throw new NotBuilt(`@/lib/modules/agency ไม่ส่งออก onAgencyNotifyEvent${AGI.err ? ` (${AGI.err.slice(0, 80)})` : ""}`); return f as AnyFn; };
  const needBuilt = () => { notifier(); };
  const defOf = (k: string): Rec | null => { const f = SETI.mod?.getDef; return typeof f === "function" ? asRec((f as AnyFn)(k)) : null; };
  const needDefs = () => { const miss = Object.values(TPL).filter((k) => !defOf(k)); if (miss.length) throw new NotBuilt(`ค่าตั้งแม่แบบยังไม่มี: ${miss.join(", ")}`); };
  const withTimer = async <X,>(p: Promise<X>, ms: number, what: string): Promise<X> => { let t: NodeJS.Timeout | undefined; try { return await Promise.race([p, new Promise<never>((_, rej) => { t = setTimeout(() => rej(new AssertFail(`${what}: ค้างเกิน ${ms / 1000} วินาที`)), ms); })]); } finally { if (t) clearTimeout(t); } };

  // ═══════════════ ฟิกซ์เจอร์ ═══════════════
  const tA = rid("ta"), tB = rid("tb"), uA = rid("ua"), uA2 = rid("uaz"), uB = rid("ub");
  const SA = `${SLUG}${STAMP}-a`, SB = `${SLUG}${STAMP}-b`;
  SNAP_TENANTS = [tA, tB];
  const USR: Record<string, string> = {}; const TIER: Record<string, string> = {};
  type Prod = { id: string; opt: string; unit: string; tenant: string; pt: Record<string, string> };
  const PRD: Record<string, Prod> = {};
  type AgUser = { userId: string; memberId: string; email: string };
  type Ag = { k: string; acc: string; idn: string; tenant: string; u: Record<string, AgUser> };
  const AGY: Record<string, Ag> = {};
  let setupErr = "", seq = 0;
  const actorOf = (role: string, userId: string) => ({ role, unitAccess: ["*"], permissions: {}, userId });
  const mkUser = async (tenant: string, k0: string, role: string) => {
    const u = rid(`u${k0}`);
    await insertRow("User", { id: u, email: `${EMAIL_PREFIX}${k0}-${STAMP}@qc.invalid`, name: `ผู้ทดสอบ ${k0}`, updatedAt: new Date() });
    await insertRow("Membership", { id: rid("mb"), userId: u, tenantId: tenant, role, unitAccess: JSON.stringify(["*"]), permissions: JSON.stringify({}), acceptedAt: new Date(), updatedAt: new Date() });
    USR[k0] = u; return u;
  };
  const mkProd = async (k0: string, tenantId: string, unitId: string, title: Rec) => {
    const id = rid(`p${k0}`), opt = rid(`o${k0}`);
    await insertRow("TripProduct", { id, tenantId, unitId, slug: `a23cqc-${k0}-${STAMP}`.toLowerCase().replace(/[^a-z0-9-]/g, ""), productType: "TOUR", sourceKind: "OWN", status: "ACTIVE", title: JSON.stringify(title), body: "{}", currency: "THB", deepDive: false, crossBorder: false, publishedAt: new Date("2026-10-01T00:00:00Z"), updatedAt: new Date() });
    await insertRow("TripOption", { id: opt, tenantId, unitId, productId: id, name: JSON.stringify({ th: "ร่วมกลุ่ม", en: "Join-in" }), durationMin: 480, sortOrder: 1, active: true, updatedAt: new Date() });
    const pt: Record<string, string> = {};
    for (const [i, code] of ["ADULT", "CHILD", "INFANT"].entries()) pt[code] = await insertRow("TripPaxType", { id: rid(`pt${code}`), tenantId, unitId, productId: id, code, label: JSON.stringify({ th: code, en: code }), countsCapacity: code !== "INFANT", active: true, sortOrder: i, updatedAt: new Date() });
    await insertRow("TripExtra", { id: rid("xpark"), tenantId, unitId, productId: id, kind: "PARK_FEE", basis: "PER_PAX", mandatory: true, priceMinor: PARK, currency: "THB", commissionable: false, discountable: false, passThrough: true, taxKind: "NONE", name: JSON.stringify({ th: "ค่าอุทยาน", en: "Park fee" }), paxPrices: JSON.stringify({ ADULT: PARK, CHILD: PRODUCT_RACHA.parkChildSatang }), active: true, sortOrder: 0, updatedAt: new Date() });
    for (const [code, amt] of [["ADULT", ADULT], ["CHILD", PRODUCT_RACHA.childSatang], ["INFANT", 0]] as const) await insertRow("TripPrice", { id: rid("pr"), tenantId, unitId, productId: id, optionId: null, paxTypeId: pt[code], cabinTypeId: null, seasonId: null, departureId: null, currency: "THB", amountMinor: amt, weekdayMask: null, priority: 0, updatedAt: new Date() });
    PRD[k0] = { id, opt, unit: unitId, tenant: tenantId, pt }; return PRD[k0];
  };
  const setV = async (tenant: string, changes: Rec[]) => {
    for (let i = 0; i < changes.length; i += 15) { const r = R(await S("setSettings")(actorOf("OWNER", tenant === tA ? USR.oa : USR.ob), { tenantId: tenant }, changes.slice(i, i + 15), { ackLegalWarn: true })); ok(r.ok === true, `setSettings: ${fmt(r)}`); }
  };
  const agentSet = (acc: string, k0: string, value: unknown): Rec => ({ key: k0, scope: "AGENT", scopeId: acc, value });
  const credit = (acc: string) => [agentSet(acc, "agency.money.paymentMethod", "CREDIT"), agentSet(acc, "agency.money.creditLimit", 2_000_000_000), agentSet(acc, "agency.money.overLimitAction", "BLOCK_NEW")];
  const payNow = (acc: string) => [agentSet(acc, "agency.money.paymentMethod", "PAY_NOW")];
  const AL = "23456789ABCDEFGHJKMNPQRSTVWXYZ";
  const mkAgency = async (k0: string, tenant: string, o: { idn?: string } = {}): Promise<Ag> => {
    let idn = o.idn ?? "";
    if (!idn) { idn = rid(`i${k0}`); await insertRow("AgentIdentity", { id: idn, displayName: `${IDN_MARK} ${k0} ${STAMP}`, publicCode: `AG-${Array.from(randomBytes(6)).map((b) => AL[b % AL.length]).join("")}`, status: "ACTIVE", updatedAt: new Date() }); }
    const acc = rid(`acc${k0}`);
    await insertRow("AgentAccount", { id: acc, tenantId: tenant, identityId: idn, kind: "AGENT", code: `Q${k0}${hex(2)}`.toUpperCase().slice(0, 20), status: "ACTIVE", tierId: TIER[tenant] ?? null, partyId: rid("party"), unitIds: [tenant === tA ? uA : uB], legalName: `${IDN_MARK} บจก. ${k0}`, payeeType: "TH_JURISTIC", country: "TH", vatRegistered: false, approvedAt: new Date(), updatedAt: new Date() });
    await insertRow("AgentBalance", { agentAccountId: acc, tenantId: tenant, updatedAt: new Date() });
    AGY[k0] = { k: k0, acc, idn, tenant, u: {} }; return AGY[k0];
  };
  const ALL_EMAILS = new Set<string>();
  const mkAgUser = async (k0: string, tag: string, role: string, o: { login?: "EMAIL" | "LINE"; status?: string } = {}) => {
    const a = AGY[k0]; const userId = rid("agu"); const email = `${EMAIL_PREFIX}${k0}-${tag}-${STAMP}@example.test`.toLowerCase();
    await insertRow("AgentUser", { id: userId, identityId: a.idn, displayName: `${IDN_MARK} ${k0} ${tag}`, role, status: o.status ?? "ACTIVE", updatedAt: new Date() });
    if ((o.login ?? "EMAIL") === "EMAIL") await insertRow("AgentLogin", { id: rid("lg"), agentUserId: userId, kind: "EMAIL", providerId: "email", subject: email, verifiedAt: new Date() });
    else await insertRow("AgentLogin", { id: rid("lg"), agentUserId: userId, kind: "LINE", providerId: `qc-a23c-line-${STAMP}`, subject: `Ua23cqc${hex(12)}`, verifiedAt: new Date() });
    const memberId = rid("mem");
    await insertRow("AgentAccountMember", { id: memberId, tenantId: a.tenant, agentAccountId: a.acc, agentUserId: userId, role, active: true, addedByAgentUserId: userId, updatedAt: new Date() });
    a.u[tag] = { userId, memberId, email }; ALL_EMAILS.add(email); return a.u[tag];
  };
  /** สมาชิกเพิ่มของผู้ใช้เดิมในบัญชีอื่น (memberId ใหม่) */
  const addMember = async (k0: string, tag: string, user: AgUser, role: string) => {
    const a = AGY[k0]; const memberId = rid("mem");
    await insertRow("AgentAccountMember", { id: memberId, tenantId: a.tenant, agentAccountId: a.acc, agentUserId: user.userId, role, active: true, addedByAgentUserId: user.userId, updatedAt: new Date() });
    a.u[tag] = { ...user, memberId }; return a.u[tag];
  };
  const actor = (k0: string, tag = "own"): Rec => ({ agentUserId: AGY[k0].u[tag].userId });
  const DEP_DATE = "2027-03-10";
  const mkDep = async (prod: string, date = DEP_DATE): Promise<string> => {
    const p = PRD[prod]; const startsAt = new Date(BKK(date, "08:00").getTime() + (seq++ % 500) * 60_000); const id = rid("d");
    await insertRow("TripDeparture", { id, tenantId: p.tenant, unitId: p.unit, productId: p.id, optionId: p.opt, scheduleId: null, localDate: date, startsAt, endsAt: new Date(startsAt.getTime() + 8 * HOUR),
      status: "OPEN", capacity: 200, sold: 0, held: 0, reserved: 0, minPax: null, cutoffAt: startsAt, version: 0, updatedAt: new Date() });
    return id;
  };
  const fxHold = async (depId: string, acc: string, qp: number): Promise<string> => {
    const d = (await q<Rec>(`SELECT * FROM "TripDeparture" WHERE id = $1`, [depId]))[0]; const id = rid("h");
    await insertRow("TripHold", { id, tenantId: d.tenantId, unitId: d.unitId, departureId: depId, bookingId: null, channel: "AGENT_PORTAL", agentAccountId: acc, allotmentId: null, qtyPublic: qp, qtyAllot: 0, unitIds: [], purpose: "AGENT_HOLD",
      capKeyHash: hex(32), requestHash: hex(32), idempotencyKey: `ag:${acc}:qc${hex(6)}`, status: "ACTIVE", expiresAt: new Date(Date.now() + 3 * HOUR), updatedAt: new Date() });
    await q(`UPDATE "TripDeparture" SET held = held + $2 WHERE id = $1`, [depId, qp]);
    return id;
  };
  /** การจองเอเจนซี่ผ่านทางเดิม A1.5 (hold ดิบ → confirmAgentBooking) · ผู้ขาย = tag · CREDIT ⇒ CONFIRMED · PAY_NOW ⇒ HOLD */
  const agBook = async (k0: string, tag: string, dep: string, prod = "A", qty = 2): Promise<string> => {
    const h = await fxHold(dep, AGY[k0].acc, qty);
    const r = await call(AS("confirmAgentBooking"), actor(k0, tag), { holdId: h, pax: [{ paxTypeId: PRD[prod].pt.ADULT, qty }], booker: BOOKER, agentRef: `PTD-${hex(2)}`, expectedRemitSatang: remitOf(qty), idempotencyKey: key("cf") }, { now: new Date() });
    ok(r.ok === true && typeof r.bookingId === "string", `ยืนยัน ${k0}:${tag}: ${fmt(r)}`); return String(r.bookingId);
  };
  const staffCtx = (tenant = tA, unit = uA, u = "oa"): Rec => ({ tenantId: tenant, unitId: unit, channel: "COUNTER", actor: { kind: "STAFF", userId: USR[u] }, now: new Date(), locale: "th" });
  const bk = async (id: string) => (await q<Rec>(`SELECT * FROM "TripBooking" WHERE id = $1`, [id]))[0] ?? {};
  const codeOf = async (id: string) => String((await bk(id)).code ?? "");
  const countOf = async (sql: string, p: unknown[]) => num((await q<{ n: number }>(sql, p))[0]?.n ?? -1);
  const B: Record<string, string> = {}; const BC: Record<string, string> = {}; const D: Record<string, string> = {};
  /** การจองตรงของร้าน (STAFF · bookTripsNow) */
  const lineOf = (dep: string, prod = "A"): Rec => ({ productKind: "TRIP", unitId: PRD[prod].unit, productId: PRD[prod].id, slotId: dep, optionId: PRD[prod].opt, pax: [{ paxTypeId: PRD[prod].pt.ADULT, qty: 2 }], extras: [] });
  const mkDirect = async (dep: string, pay: "PAY_LATER" | "PAY_NOW"): Promise<string> => {
    const lines = [lineOf(dep)]; const qt = V(await call(T("quoteTrips"), staffCtx(), { lines }, {}), "quoteTrips (การจองตรง)");
    const r = await call(T("bookTripsNow"), staffCtx(), { quote: { lines }, quoteId: qt.quoteId, quoteExpiresAt: qt.expiresAt, idempotencyKey: key("dir"), booker: { name: `ลูกค้าตรง QC ${STAMP}`, phone: `08${String(10_000_000 + (Number.parseInt(hex(3), 16) % 89_999_999)).slice(-8)}` }, pay: { method: pay } }, {});
    ok(r.ok === true, `bookTripsNow (การจองตรง): ${fmt(r)}`); const id = String((asArr(r.value)[0] ?? {}).bookingId ?? ""); ok(id, `ไม่มี bookingId: ${fmt(r)}`); return id;
  };
  /** การจองผ่านลิงก์ขายของ KA (ลูกค้าของร้าน · linkId ตั้ง · agentAccountId null) — แบบ qc-trips-a2.2a */
  let LINK_ID = "";
  const mkLinkBooking = async (dep: string): Promise<string> => {
    const ckey = String(fnOf(PUBI, "bookClientKey", "platform/trips-public")(`100.73.${randomBytes(1)[0]}.${randomBytes(1)[0]}`));
    const pubCtx: Rec = { tenantId: tA, unitId: uA, channel: "WEB", actor: { kind: "PUBLIC", clientKey: ckey }, now: new Date(), locale: "th" };
    const quote: Rec = { lines: [{ productKind: "TRIP", unitId: uA, productId: PRD.A.id, slotId: dep, optionId: PRD.A.opt, pax: [{ paxTypeId: PRD.A.pt.ADULT, qty: 2 }], extras: [] }], attribution: { linkId: LINK_ID } };
    const qt = V(await call(T("quoteTrips"), pubCtx, quote), "quoteTrips (ลิงก์)"); const basketToken = randomBytes(24).toString("base64url");
    const h = V(await call(T("holdTrips"), pubCtx, { quote, quoteId: qt.quoteId, quoteExpiresAt: qt.expiresAt, idempotencyKey: key("bh"), basketToken }), "holdTrips (ลิงก์)");
    const c = await call(T("confirmTrips"), pubCtx, { holdIds: h.holdIds, basketId: h.basketId, basketToken, quote, quoteId: qt.quoteId, idempotencyKey: key("bc"), booker: { name: `ลูกค้าลิงก์ QC ${STAMP}`, phone: `06${String(Date.now() % 100_000_000).padStart(8, "0")}` }, pay: { method: "PAY_NOW" } });
    const id = String(asArr(c.value)[0]?.bookingId ?? ""); ok(c.ok === true && id, `confirmTrips (ลิงก์): ${fmt(c)}`); return id;
  };
  const book = async (tag: string, f: () => Promise<string>) => { B[tag] = await f(); BC[tag] = await codeOf(B[tag]); return B[tag]; };
  try {
    for (const [t, k0, slug, name] of [[tA, "a", SA, SHOP_A_NAME], [tB, "b", SB, SHOP_B_NAME]] as const) { await insertRow("Tenant", { id: t, name, slug, status: "ACTIVE", updatedAt: new Date() }); tenantIds.push(t); void k0; }
    for (const [u, t] of [[uA, tA], [uA2, tA], [uB, tB]] as const) await insertRow("BusinessUnit", { id: u, tenantId: t, type: "TRIPS", status: "ACTIVE", name: `หน่วย ${u.slice(-5)}`, slug: `${SLUG}${u.slice(-8)}-${STAMP}`, settings: JSON.stringify({ timezone: "Asia/Bangkok" }), updatedAt: new Date() });
    await mkUser(tA, "oa", "OWNER"); await mkUser(tB, "ob", "OWNER");
    for (const t of [tA, tB]) await insertRow("PaymentProfile", { id: rid("pp"), tenantId: t, promptpayId: "0812345678", displayName: `ร้าน A23c ${STAMP}`, updatedAt: new Date() });
    const PAXF = { fullName: "REQUIRED", nationality: "OPTIONAL", dob: "OPTIONAL", sex: "OPTIONAL", docType: "OPTIONAL", docNumber: "OPTIONAL", docExpiry: "OPTIONAL", phone: "OPTIONAL", birthPlace: "OFF", certLevel: "OFF", diveCount: "OFF", lastDiveAt: "OFF", finSize: "OFF", allergies: "OFF", pickupHotel: "OPTIONAL" };
    for (const [t, u] of [[tA, uA], [tB, uB]] as const) {
      const park = R(R(await S("resolveSetting")({ tenantId: t }, "trips.parkFee.table", { unitId: u })).value);
      await setV(t, [{ key: "trips.tax.vatRegistered", scope: "UNIT", scopeId: u, value: { registered: true, thresholdSatang: 180_000_000, warnAtPct: 90 } },
        { key: "trips.parkFee.table", scope: "UNIT", scopeId: u, value: { ...park, shopRates: [{ label: "เกาะราชา", adultSatang: PARK, childSatang: PRODUCT_RACHA.parkChildSatang, diverSatang: null, effectiveFrom: "2026-11-01" }] } },
        { key: "trips.public.bookingEnabled", scope: "UNIT", scopeId: u, value: true }, { key: "trips.pax.fields", scope: "UNIT", scopeId: u, value: PAXF },
        { key: "trips.public.shopContact", scope: "UNIT", scopeId: u, value: { phone: u === uA ? SHOP_A_PHONE : "076-222-333", line: null, address: null } }]);
    }
    await mkProd("A", tA, uA, { th: TRIP_TH, en: TRIP_EN }); await mkProd("B", tB, uB, { th: `ทริปร้านบี ${STAMP}`, en: `Shop B trip ${STAMP}` });
    for (const [t, own] of [[tA, "oa"], [tB, "ob"]] as const) { const r = R(await AG("ensureAgentTiers")({ tenantId: t, actorUserId: USR[own] })); ok(r.ok === true, `ensureAgentTiers: ${fmt(r)}`); TIER[t] = String(asArr(r.tiers).find((x) => x.code === "B")?.id ?? ""); }
    // บัญชี: KA (หลัก) · KY (บัญชีที่สองร้าน A) · KS (จะถูกระงับ) · KU (จะถูกถอนหน่วย) · KM (PAY_NOW · ข้อ M) · KAB (ร้าน B · ตัวตนเดียวกับ KA)
    await mkAgency("KA", tA); await mkAgency("KY", tA); await mkAgency("KS", tA); await mkAgency("KU", tA); await mkAgency("KM", tA); await mkAgency("KAB", tB, { idn: AGY.KA.idn });
    await setV(tA, [...["KA", "KY", "KS", "KU"].flatMap((k0) => credit(AGY[k0].acc)), ...payNow(AGY.KM.acc)]); await setV(tB, credit(AGY.KAB.acc));
    await mkAgUser("KA", "own", "OWNER"); await mkAgUser("KA", "adm", "ADMIN"); await mkAgUser("KA", "sal", "SALES"); await mkAgUser("KA", "sal2", "SALES"); await mkAgUser("KA", "acct", "ACCOUNTING");
    await mkAgUser("KA", "line", "ADMIN", { login: "LINE" }); await mkAgUser("KA", "dis", "ADMIN", { status: "DISABLED" });
    for (const k0 of ["KY", "KS", "KU"]) await mkAgUser(k0, "own", "OWNER");
    await mkAgUser("KM", "own", "OWNER"); await mkAgUser("KM", "adm", "ADMIN");
    await addMember("KY", "kaadm", AGY.KA.u.adm, "ADMIN"); // ผู้ใช้คนเดียว 2 บัญชี (R-2)
    await addMember("KAB", "own", AGY.KA.u.own, "OWNER"); // ข้ามร้าน (R-3)
    await AG("installAgencyPricingPort")();
    D.DX = await mkDep("A"); D.DX2 = await mkDep("A"); D.DZ = await mkDep("A"); D.DO = await mkDep("A", "2027-03-11"); D.DB = await mkDep("B");
    // ── DX (ร้านจะยกเลิกทั้งรอบ · B1): KA ขายแล้ว 3 (ผู้ขาย own · sal · sal2) + KA HOLD PAY_NOW (ผู้ขาย sal) · KY · KS · KU · การจองตรง (ขายแล้ว) · การจองลิงก์ (ยังไม่จ่าย)
    await book("c1", () => agBook("KA", "own", D.DX)); await book("c2", () => agBook("KA", "sal", D.DX)); await book("c3", () => agBook("KA", "sal2", D.DX));
    await book("y1", () => agBook("KY", "own", D.DX)); await book("ks1", () => agBook("KS", "own", D.DX)); await book("ku1", () => agBook("KU", "own", D.DX));
    await setV(tA, payNow(AGY.KA.acc));
    await book("h1", () => agBook("KA", "sal", D.DX)); await book("s2", () => agBook("KA", "own", D.DO)); await book("r1", () => agBook("KA", "sal", D.DO));
    await book("z1", () => agBook("KA", "own", D.DZ)); await book("z3", () => agBook("KA", "own", D.DZ));
    await setV(tA, credit(AGY.KA.acc));
    await book("z2", () => agBook("KA", "own", D.DZ));
    await book("s1", () => agBook("KA", "sal", D.DO));
    await book("p1", () => agBook("KA", "own", D.DX2)); await book("p2", () => agBook("KA", "own", D.DX2));
    for (const t of ["m1", "m2", "m3", "m4", "m6", "m7", "m8", "m9", "m10", "m11", "t1", "x1"]) await book(t, () => agBook("KM", "own", D.DO));
    await book("b1", () => agBook("KAB", "own", D.DB, "B"));
    await book("d1", () => mkDirect(D.DX, "PAY_LATER")); await book("d2", () => mkDirect(D.DO, "PAY_NOW"));
    const lk = V(await call(AG("createAgentLink"), { tenantId: tA, actorUserId: USR.oa }, { agentAccountId: AGY.KA.acc, showBrand: true, idempotencyKey: key("lk") }, { now: new Date() }), "createAgentLink");
    LINK_ID = String(R(lk.link ?? lk).id); ok(LINK_ID, `ไม่มี linkId: ${fmt(lk)}`);
    await book("L1", () => mkLinkBooking(D.DX)); await book("L2", () => mkLinkBooking(D.DO));
    // ชื่อผู้เดินทาง (ข้อมูลส่วนบุคคลที่ห้ามอยู่ในอีเมล)
    try {
      const r = R(await PX("ensurePassengerSlots")(staffCtx(), { bookingId: B.c2 })); ok(r.ok === true, `ensurePassengerSlots: ${fmt(r)}`);
      const p0 = (await q<Rec>(`SELECT id, answers FROM "TripPassenger" WHERE "bookingId" = $1 ORDER BY "createdAt", id LIMIT 1`, [B.c2]))[0];
      const w = R(await PX("updateTripPassenger")(staffCtx(), { passengerId: p0.id, idempotencyKey: key("px"), expectedRev: num(R(p0.answers).rev ?? 0) || 0, fields: { fullName: PAX_NAME, phone: "+66899990001" } }));
      ok(w.ok === true, `updateTripPassenger: ${fmt(w)}`);
    } catch (e) { setupErr = `ผู้เดินทาง: ${errMsg(e)}`; }
    // สถานะสมาชิก/บัญชีหลังขาย: sal2 ไม่ active · KS ระงับ · KU ถอนหน่วย uA
    await q(`UPDATE "AgentAccountMember" SET active = false WHERE id = $1`, [AGY.KA.u.sal2.memberId]);
    await q(`UPDATE "AgentAccount" SET status = 'SUSPENDED' WHERE id = $1`, [AGY.KS.acc]);
    await q(`UPDATE "AgentAccount" SET "unitIds" = $2 WHERE id = $1`, [AGY.KU.acc, [uA2]]);
  } catch (e) { setupErr = setupErr || errMsg(e); if (!setupErr.includes(errMsg(e))) setupErr += ` · ${errMsg(e)}`; console.log(`  ⚠️ ตั้งฟิกซ์เจอร์ไม่สำเร็จ: ${setupErr}`); }
  const needFx = () => ok(!setupErr && B.L2 && B.x1, `ไม่มีฟิกซ์เจอร์ (${setupErr || "ยังไม่ตั้ง"})`);

  // ═══════════════ ตัวช่วยของข้อสอบ ═══════════════
  type Evt = { id: string; tenantId: string; type: string; payload: unknown; systemId: string | null; unitId: string | null };
  const evRows = async (ids: string[], types = [T_DEP, T_CXL]): Promise<Evt[]> => (await q<Rec>(
    `SELECT id, "tenantId", type, payload, "systemId", "unitId" FROM "OutboxEvent" WHERE "tenantId" = ANY($1::text[]) AND type = ANY($2::text[]) AND (payload->>'bookingId' = ANY($3::text[]) OR payload->>'id' = ANY($3::text[])) ORDER BY "createdAt", id`,
    [tenantIds, types, ids])).map((r) => ({ id: String(r.id), tenantId: String(r.tenantId), type: String(r.type), payload: r.payload, systemId: (r.systemId as string | null) ?? null, unitId: (r.unitId as string | null) ?? null }));
  const consumerOf = (type: string): AnyFn => { const c = R(OCI.mod?.consumers)[type]; if (typeof c !== "function") throw new AssertFail(`outbox-consumers ไม่มี consumer ${type} (${OCI.err.slice(0, 80)})`); return c as AnyFn; };
  /** ส่งแถว OutboxEvent ของการจองเหล่านี้เข้า consumer จริง (ทางของคิว) · คืน error ที่โยน */
  const pump = async (ids: string[], via: "consumer" | "direct" = "consumer"): Promise<{ n: number; errors: string[] }> => {
    const evs = await evRows(ids); const errors: string[] = [];
    for (const e of evs) { try { await withTimer(Promise.resolve(via === "consumer" ? consumerOf(e.type)(e) : notifier()(e)), 120_000, `pump ${e.type}`); } catch (x) { errors.push(`${e.type}: ${errMsg(x).slice(0, 120)}`); } }
    return { n: evs.length, errors };
  };
  const logs = async (tenant = tA) => q<{ dedupeKey: string; status: string; messageKey: string; domain: string; channel: string; unitId: string; at: Date }>(`SELECT "dedupeKey", status, "messageKey", domain, channel, "unitId", at FROM "ServiceMessageLog" WHERE "tenantId" = $1 AND domain = 'agency' ORDER BY at, "dedupeKey"`, [tenant]);
  const logRow = async (dk: string, tenant = tA) => (await q<Rec>(`SELECT * FROM "ServiceMessageLog" WHERE "tenantId" = $1 AND "dedupeKey" = $2`, [tenant, dk]))[0] ?? null;
  const kDep = (dep: string, mem: string) => `agency:dep:${dep}:${mem}`;
  const kBk = (bid: string, kind: "BOOKING_CANCELLED" | "REQUEST_REJECTED", mem: string) => `agency:${bid}:${kind}:${mem}`;
  const to1 = (m: Mail) => m.to[0] ?? "";
  const countTo = (ms: Mail[], email: string) => ms.filter((m) => m.to.includes(email)).length;
  /** ผู้รับ (เรียง) ของชุดฉบับ */
  const rcpts = (ms: Mail[]) => ms.map(to1).sort();
  const cancelDep = async (dep: string, tenant = tA, unit = uA, u = "oa") => {
    const d = (await q<Rec>(`SELECT version FROM "TripDeparture" WHERE id = $1`, [dep]))[0] ?? {};
    const n = await countOf(`SELECT count(*)::int AS n FROM "TripBooking" WHERE "departureId" = $1 AND status IN ('CONFIRMED','PART_PAID','PAID')`, [dep]);
    return call(T("cancelDepartureWithBookings"), { tenantId: tenant, actorUserId: USR[u] }, { unitId: unit, departureId: dep, expectedVersion: Number(d.version), kind: "EXTERNAL", reason: SECRET_DEP, confirmBookings: n, idempotencyKey: key("cd") }, { now: new Date() });
  };
  /** ร้านยกเลิก/ปิดเรื่องการจองเอเจนซี่ที่ขายแล้ว (A1.5a4 · QUOTE ก่อนเพื่อได้ยอดยืนยัน) */
  const agencyCancel = async (bid: string, reasonKind: "EXTERNAL" | "SHOP_FAULT") => {
    const qt = await call(T("cancelAgencyBooking"), staffCtx(), { bookingId: bid, mode: "QUOTE", reasonKind, reason: SECRET_BKG });
    const b = await bk(bid);
    return call(T("cancelAgencyBooking"), staffCtx(), { bookingId: bid, mode: "EXECUTE", reasonKind, reason: SECRET_BKG, expectedVersion: Number(b.version ?? 0), idempotencyKey: key("cx"), expectedCancellationSatang: qt.ok === true ? Number(R(qt.value).cancellationSatang) : 0 });
  };
  /** ร้านยกเลิกการจองที่ยังไม่จ่าย (HOLD) ทางทั่วไป */
  const shopCancelUnpaid = async (bid: string) => call(T("cancelTripBooking"), staffCtx(), { bookingId: bid, mode: "EXECUTE", reason: SECRET_BKG, idempotencyKey: key("cu") });
  const fillBucket = async (tenant: string, u: AgUser) => { for (const k of [`agency:notify:${tenant}:${u.memberId}`, `agency:notify:${tenant}:${u.userId}`]) await q(`INSERT INTO "ChatRateBucket" (id, key, count, "windowStart", "createdAt", "updatedAt") VALUES (gen_random_uuid()::text, $1, 1000000, $2, now(), now()) ON CONFLICT (key) DO UPDATE SET count = 1000000, "windowStart" = $2`, [k, new Date()]); };
  const clearBucket = async (tenant: string, u: AgUser) => { await q(`DELETE FROM "ChatRateBucket" WHERE key = ANY($1::text[])`, [[`agency:notify:${tenant}:${u.memberId}`, `agency:notify:${tenant}:${u.userId}`]]); };
  const opsSince = async (since: Date, level: string) => q<Rec>(`SELECT level, source, message, detail, "tenantId" FROM "OpsEvent" WHERE "createdAt" >= $1 AND level = $2 AND ("tenantId" = ANY($3::text[]) OR "tenantId" IS NULL) AND source <> 'outbox' ORDER BY "createdAt"`, [since, level, tenantIds]);
  const KA = () => AGY.KA.u, KM = () => AGY.KM.u;
  /** ร้านของฉบับจากลิงก์ในเนื้อ (รหัสการจองนับต่อร้าน — b1 ของร้าน B อาจ = c1 ของร้าน A ทุกไบต์ · ใช้สตริงรหัสแยกร้านไม่ได้) */
  const shopOf = (m: Mail): "A" | "B" | "?" | "AB" => { const a = m.all.includes(`/agent/${SA}/`), b = m.all.includes(`/agent/${SB}/`); return a && b ? "AB" : a ? "A" : b ? "B" : "?"; };

  // ═══════════════ PC ═══════════════
  section("PC", "ตัวควบคุมของเครื่องมือข้อสอบ (เขียวก่อนมีงาน)");
  await st("PC-1", "[db] ตารางที่ใช้มีครบ (ServiceMessageLog · OutboxEvent · OpsEvent · ChatRateBucket · AgentAccountMember · AgentLogin · WebhookEndpoint/Delivery) · เลขคิดมือส่งร้าน 2 ผู้ใหญ่ = 718,150", async () => {
    for (const t of ["ServiceMessageLog", "OutboxEvent", "OpsEvent", "ChatRateBucket", "AgentAccountMember", "AgentLogin", "TripDepartureCancelOutcome", "WebhookEndpoint", "WebhookDelivery"]) ok((await cols(t)).length > 0, `ไม่มีตาราง ${t}`);
    eq(remitOf(2), 718_150, "เลขคิดมือ");
  });
  await st("PC-2", "[service] ตัวจำลองอีเมล: emailEnabled = true (กุญแจปลอม) · sendEmailRich ของจริงยิงเข้าตัวจำลอง 1 ครั้ง (ok · providerId จากตัวจำลอง) · โหมด 500 ⇒ ok:false · ไม่มีโฮสต์นอกเครื่องถูกเรียก", async () => {
    ok(ENVI.mod?.emailEnabled === true, `emailEnabled ต้อง true (${ENVI.err})`);
    const m0 = ATTEMPTS.length; const f = fnOf(EMI, "sendEmailRich", "core/email");
    const r1 = R(await f({ to: [`qc-ping-${STAMP}@example.test`], subject: "qc ping", html: "<p>qc</p>" }));
    MAIL_MODE = "500"; const r2 = R(await f({ to: [`qc-ping-${STAMP}@example.test`], subject: "qc ping 2", html: "<p>qc</p>" })); MAIL_MODE = "ok";
    eq([r1.ok, String(r1.providerId ?? "").startsWith("qcmail_"), r2.ok, ATTEMPTS.length - m0, BLOCKED.length], [true, true, false, 2, 0], "ตัวจำลอง");
  });
  await st("PC-3", "[db] ฟิกซ์เจอร์: ร้าน A/B · KA (OWNER/ADMIN/SALES×2/ACCOUNTING/ADMIN LINE/ADMIN DISABLED) · KY · KS · KU · KM · KAB · การจองครบ 32 (เอเจนซี่ 28 · ตรง 2 · ลิงก์ 2) · สถานะตามแผน", async () => {
    needFx();
    const st0 = async (t: string) => String((await bk(B[t])).status);
    eq([await st0("c1"), await st0("c2"), await st0("h1"), await st0("s1"), await st0("s2"), await st0("r1"), await st0("m1"), await st0("d1"), await st0("d2")], ["CONFIRMED", "CONFIRMED", "HOLD", "CONFIRMED", "HOLD", "HOLD", "HOLD", "CONFIRMED", "HOLD"], "สถานะ");
    const l1 = await bk(B.L1); eq([!!l1.linkId, l1.agentAccountId ?? null, Object.keys(B).length], [true, null, 32], "ลิงก์/จำนวน");
    eq([(await bk(B.c2)).agentUserId, (await bk(B.c3)).agentUserId, (await bk(B.h1)).agentUserId], [KA().sal.userId, KA().sal2.userId, KA().sal.userId], "ผู้ขาย");
    eq(num((await bk(B.c1)).netToShopSatang), 718_150, "ส่งร้าน");
  });
  await st("PC-4", "[service] ถัง: เติม agency:notify:<t>:<member> แล้ว checkRateLimitDb(… 60/ชม.) ⇒ ไม่ผ่าน · ลบแล้วผ่าน (ตัวควบคุมของ M-7)", async () => {
    needFx(); const f = fnOf(RLI, "checkRateLimitDb", "core/rate-limit-db"); const u = KM().adm; const k0 = `agency:notify:${tA}:${u.memberId}`;
    await fillBucket(tA, u); const a = R(await f(k0, { limit: 60, windowMs: HOUR })); await clearBucket(tA, u); const b = R(await f(k0, { limit: 60, windowMs: HOUR })); await clearBucket(tA, u);
    eq([a.ok, b.ok], [false, true], "ถัง");
  });
  // ── ร้านยกเลิกรอบ DX (ของเดิม T1.6/A1.5) ──
  let DX_OK = false;
  await st("PC-5", "[service] ของเดิม: ร้านยกเลิกรอบ DX ⇒ ขายแล้ว (c1 c2 c3 y1 ks1 ku1 d1) ได้ cancel_choice_offered (เอเจนซี่ recipient AGENT + agentAccountId · ตรง CUSTOMER) · ยังไม่จ่าย (h1 L1) ได้ trips.booking.cancelled · แถวผล AGENCY_MONEY_HELD", async () => {
    needFx(); const r = await cancelDep(D.DX); ok(r.ok === true, `cancelDepartureWithBookings: ${fmt(r)}`); DX_OK = true;
    const evs = await evRows([B.c1, B.c2, B.c3, B.y1, B.ks1, B.ku1, B.d1, B.h1, B.L1]);
    const by = (t: string) => evs.filter((e) => R(e.payload).bookingId === B[t]).map((e) => `${e.type === T_DEP ? "OFFER" : "CXL"}:${String(R(e.payload).recipient ?? "")}`);
    eq(["c1", "c2", "c3", "y1", "ks1", "ku1", "d1", "h1", "L1"].map(by), [["OFFER:AGENT"], ["OFFER:AGENT"], ["OFFER:AGENT"], ["OFFER:AGENT"], ["OFFER:AGENT"], ["OFFER:AGENT"], ["OFFER:CUSTOMER"], ["CXL:"], ["CXL:"]], "เหตุ");
    eq(R(evs.find((e) => R(e.payload).bookingId === B.c1)?.payload).agentAccountId, AGY.KA.acc, "agentAccountId");
    eq(String((await q<Rec>(`SELECT choice FROM "TripDepartureCancelOutcome" WHERE "bookingId" = $1`, [B.c1]))[0]?.choice), "AGENCY_MONEY_HELD", "แถวผล");
  });
  await st("PC-6", "[service] ของเดิม: ร้านปฏิเสธคำขอ PENDING (r1 ตั้ง PENDING) ⇒ CANCELLED + audit trips.booking.reject + trips.booking.cancelled · รอบ DO ยัง OPEN", async () => {
    needFx(); await q(`UPDATE "TripBooking" SET status = 'PENDING' WHERE id = $1`, [B.r1]); const b = await bk(B.r1);
    const r = await call(T("approveTripBooking"), staffCtx(), { bookingId: B.r1, expectedVersion: Number(b.version), decision: "REJECT", reason: SECRET_BKG }); ok(r.ok === true, `approveTripBooking REJECT: ${fmt(r)}`);
    eq([String((await bk(B.r1)).status), await countOf(`SELECT count(*)::int AS n FROM "AuditLog" WHERE "targetId" = $1 AND action = 'trips.booking.reject'`, [B.r1]), (await evRows([B.r1])).map((e) => e.type),
      String((await q<Rec>(`SELECT status FROM "TripDeparture" WHERE id = $1`, [D.DO]))[0]?.status)], ["CANCELLED", 1, [T_CXL], "OPEN"], "ปฏิเสธ");
  });
  await st("PC-7", "[code] consumers ของทั้งสองเหตุมีอยู่ (ของเดิม) · ยังไม่ส่งอีเมลใดในระหว่างตั้งฟิกซ์เจอร์ (ไม่มีอีเมลแทรกในธุรกรรมหลัก)", () => {
    consumerOf(T_DEP); consumerOf(T_CXL); eq(agMails().length, 0, "อีเมลก่อนระบายคิว");
  });

  // ═══════════════ B เหตุ/แม่แบบ (B1) ═══════════════
  section("B", "เหตุที่ฟัง 2 ตัว · เลือกแม่แบบจากสถานะรอบ · B1 สี่แถว");
  let DX_MAILS: Mail[] = [];
  const DX_IDS = () => [B.c1, B.c2, B.c3, B.h1, B.y1, B.ks1, B.ku1, B.d1, B.L1];
  await st("B-1", "[service] ระบายเหตุของรอบ DX ผ่าน consumers ⇒ ฉบับ 'ร้านยกเลิกรอบ' 1 ฉบับต่อสมาชิกต่อบัญชี: KA own · KA adm · KA sal · KY own · KY(ผู้ใช้ KA adm) · KU own (ถูกถอนหน่วยยังได้ · มติข้อ 5) = 6 ฉบับพอดี · ไม่มี error", async () => {
    needBuilt(); needFx(); ok(DX_OK, "รอบ DX ยังไม่ถูกยกเลิก (PC-5)"); const m0 = mark();
    const p = await pump(DX_IDS()); DX_MAILS = agMails(m0);
    eq(p.errors, [], "error ของ consumer");
    eq(rcpts(DX_MAILS), [KA().own.email, KA().adm.email, KA().adm.email, KA().sal.email, AGY.KY.u.own.email, AGY.KU.u.own.email].sort(), "ผู้รับ");
  });
  await st("B-2", "[service] แถว log ของรอบ DX: คีย์ agency:dep:<DX>:<memberId> ต่อสมาชิก 6 แถว SENT · domain agency · channel EMAIL · messageKey agency.msg.departureCancelled · unitId = หน่วยของการจอง · ไม่มีคีย์ BOOKING_CANCELLED/REQUEST_REJECTED ของการจองใน DX", async () => {
    needBuilt(); needFx(); const rows = (await logs()).filter((r) => DX_IDS().some((id) => r.dedupeKey.includes(id)) || r.dedupeKey.startsWith(`agency:dep:${D.DX}:`));
    const exp = [KA().own, KA().adm, KA().sal, AGY.KY.u.own, AGY.KY.u.kaadm, AGY.KU.u.own].map((u) => kDep(D.DX, u.memberId)).sort();
    eq(rows.map((r) => r.dedupeKey).sort(), exp, "คีย์");
    eq([...new Set(rows.map((r) => `${r.status}|${r.domain}|${r.channel}|${r.messageKey}|${r.unitId}`))], [`SENT|agency|EMAIL|${TPL.DEP}|${uA}`], "ช่องของแถว");
  });
  await st("B-3", "[service] ฉบับรอบ DX ของ OWNER/ADMIN KA มีรหัส c1 c2 c3 h1 ครบ (ฉบับเดียวรวม · OQ-A23c-1) · ไม่มีรหัสของ KY/KS/KU/การจองตรง/ลิงก์ · ฉบับของ KY มี y1 และไม่มีรหัส KA · ฉบับของ SALES มีเฉพาะรหัสที่ตัวเองขาย (c2 h1 · ไม่มี c1 c3 · มติข้อ 3) · ฉบับ KU มีแค่ ku1", async () => {
    needBuilt(); needFx(); ok(DX_MAILS.length, "ยังไม่มีฉบับ (B-1)");
    const ka = [BC.c1, BC.c2, BC.c3, BC.h1], others = [BC.y1, BC.ks1, BC.ku1, BC.d1, BC.L1];
    const kaOf = (email: string) => DX_MAILS.filter((m) => to1(m) === email && m.all.includes(BC.c1));
    const bad: string[] = [];
    for (const u of [KA().own, KA().adm]) { const ms = kaOf(u.email); if (ms.length !== 1) bad.push(`${u.email}: ${ms.length} ฉบับของ KA`); for (const m of ms) { for (const c of ka) if (!m.all.includes(c)) bad.push(`ขาด ${c}`); for (const c of others) if (m.all.includes(c)) bad.push(`เกิน ${c}`); } }
    const ky = DX_MAILS.filter((m) => m.all.includes(BC.y1));
    if (ky.length !== 2) bad.push(`ฉบับที่มี y1 = ${ky.length}`);
    for (const m of ky) for (const c of [...ka, BC.ks1, BC.ku1, BC.d1, BC.L1]) if (m.all.includes(c)) bad.push(`ฉบับ KY มี ${c}`);
    const sal = DX_MAILS.filter((m) => to1(m) === KA().sal.email);
    if (sal.length !== 1 || !sal[0].all.includes(BC.c2) || !sal[0].all.includes(BC.h1)) bad.push("ฉบับ SALES ไม่มีรหัสของตัวเอง");
    if (sal.some((m) => m.all.includes(BC.c1) || m.all.includes(BC.c3))) bad.push("ฉบับ SALES มีรหัสที่คนอื่นขาย");
    const ku = DX_MAILS.filter((m) => to1(m) === AGY.KU.u.own.email);
    if (ku.length !== 1 || !ku[0].all.includes(BC.ku1) || [...ka, BC.y1, BC.ks1].some((c) => ku[0].all.includes(c))) bad.push("ฉบับ KU");
    eq(bad, [], "รหัสในฉบับ");
  });
  await st("B-4", "[service] เหตุเดิมถูกส่งซ้ำ (outbox ลองใหม่ · ระบาย DX อีก 2 รอบ) ⇒ ไม่มีฉบับใหม่ · แถว log เท่าเดิม", async () => {
    needBuilt(); needFx(); ok(DX_MAILS.length, "ยังไม่มีฉบับ (B-1)"); const m0 = mark(), n0 = (await logs()).length;
    await pump(DX_IDS()); await pump(DX_IDS(), "direct");
    eq([agMails(m0).length, (await logs()).length], [0, n0], "ส่งซ้ำ");
  });
  await st("B-5", "[service] ร้านปิดเรื่องการจองที่ขายแล้วของรอบที่ยกเลิก (agency-cancel c1 c2 ⇒ trips.booking.cancelled ใหม่) ⇒ ไม่มีฉบับใหม่ (คีย์รอบเดียวกัน) · ตัวควบคุม: เหตุใหม่เกิดจริง + แถวผล AGENCY_SETTLED", async () => {
    needBuilt(); needFx(); ok(DX_MAILS.length, "ยังไม่มีฉบับ (B-1)"); const m0 = mark();
    for (const t of ["c1", "c2"]) { const r = await agencyCancel(B[t], "EXTERNAL"); ok(r.ok === true, `agency-cancel ${t}: ${fmt(r)}`); }
    const cx = (await evRows([B.c1, B.c2], [T_CXL])).length; const oc = (await q<Rec>(`SELECT choice FROM "TripDepartureCancelOutcome" WHERE "bookingId" = ANY($1::text[])`, [[B.c1, B.c2]])).map((r) => r.choice);
    const p = await pump([B.c1, B.c2]);
    eq([cx, oc, p.errors, agMails(m0).length, (await logs()).filter((r) => r.dedupeKey.includes(B.c1) || r.dedupeKey.includes(B.c2)).length], [2, ["AGENCY_SETTLED", "AGENCY_SETTLED"], [], 0, 0], "ปิดเรื่องภายหลัง");
  });
  let BK_MAILS: Mail[] = [], REJ_MAILS: Mail[] = [];
  await st("B-6", "[service] ร้านยกเลิกการจองเดี่ยวที่ขายแล้ว (s1 · รอบ DO ยังเปิด · agency-cancel SHOP_FAULT) ⇒ 'ร้านยกเลิกการจอง' ถึง KA own · adm · sal(ผู้ขาย) คนละ 1 · คีย์ agency:<s1>:BOOKING_CANCELLED:<memberId> · messageKey bookingCancelled", async () => {
    needBuilt(); needFx(); const m0 = mark(); const r = await agencyCancel(B.s1, "SHOP_FAULT"); ok(r.ok === true, `agency-cancel s1: ${fmt(r)}`);
    const p = await pump([B.s1]); const ms = agMails(m0); BK_MAILS.push(...ms);
    eq([p.errors, rcpts(ms)], [[], [KA().own.email, KA().adm.email, KA().sal.email].sort()], "ผู้รับ");
    const rows = (await logs()).filter((r) => r.dedupeKey.includes(B.s1));
    eq(rows.map((x) => `${x.dedupeKey}|${x.status}|${x.messageKey}`).sort(), [KA().own, KA().adm, KA().sal].map((u) => `${kBk(B.s1, "BOOKING_CANCELLED", u.memberId)}|SENT|${TPL.BKG}`).sort(), "แถว log");
    ok(ms.every((m) => m.all.includes(BC.s1)), "ไม่มีรหัส s1 ในฉบับ");
  });
  await st("B-7", "[service] ร้านยกเลิกการจองเดี่ยวที่ยังไม่จ่าย (s2 HOLD PAY_NOW ผู้ขาย own · cancelTripBooking) ⇒ 'ร้านยกเลิกการจอง' ถึง own · adm (2 ฉบับ) · messageKey bookingCancelled", async () => {
    needBuilt(); needFx(); const m0 = mark(); const r = await shopCancelUnpaid(B.s2); ok(r.ok === true, `cancelTripBooking s2: ${fmt(r)}`);
    const p = await pump([B.s2]); const ms = agMails(m0); BK_MAILS.push(...ms);
    eq([p.errors, rcpts(ms), [...new Set((await logs()).filter((x) => x.dedupeKey.includes(B.s2)).map((x) => `${x.status}|${x.messageKey}`))]],
      [[], [KA().own.email, KA().adm.email].sort(), [`SENT|${TPL.BKG}`]], "ผล");
  });
  await st("B-8", "[service] ร้านไม่อนุมัติคำขอ PENDING (r1 · ปฏิเสธใน PC-6) ⇒ 'ไม่อนุมัติคำขอ' ถึง own · adm · sal(ผู้ขาย) · คีย์ agency:<r1>:REQUEST_REJECTED:<memberId> · messageKey requestRejected", async () => {
    needBuilt(); needFx(); ok(String((await bk(B.r1)).status) === "CANCELLED", "r1 ยังไม่ถูกปฏิเสธ (PC-6)"); const m0 = mark();
    const p = await pump([B.r1]); const ms = agMails(m0); REJ_MAILS = ms;
    eq([p.errors, rcpts(ms)], [[], [KA().own.email, KA().adm.email, KA().sal.email].sort()], "ผู้รับ");
    eq((await logs()).filter((x) => x.dedupeKey.includes(B.r1)).map((x) => `${x.dedupeKey}|${x.status}|${x.messageKey}`).sort(),
      [KA().own, KA().adm, KA().sal].map((u) => `${kBk(B.r1, "REQUEST_REJECTED", u.memberId)}|SENT|${TPL.REJ}`).sort(), "แถว log");
  });
  await st("B-9", "[service] สามชนิดข่าวใช้ข้อความต่างกัน: หัวเรื่องของ DEP / BOOKING / REJECT ต่างกันคู่ต่อคู่ (ผู้รับคนเดียวกัน KA own) · เนื้อ (ตัดรหัสออก) ต่างกัน", async () => {
    needBuilt(); needFx(); const pick = (ms: Mail[]) => ms.find((m) => to1(m) === KA().own.email);
    const a = pick(DX_MAILS.filter((m) => m.all.includes(BC.c1))), b = pick(BK_MAILS.filter((m) => m.all.includes(BC.s1))), c = pick(REJ_MAILS);
    ok(a && b && c, `ไม่ครบสามชนิด (${!!a}/${!!b}/${!!c})`);
    const strip = (m: Mail) => Object.values(BC).reduce((s, c0) => s.split(c0).join("#"), `${m.html}\n${m.text}`);
    eq([a.subject !== b.subject, b.subject !== c.subject, a.subject !== c.subject, strip(a) !== strip(b), strip(b) !== strip(c)], [true, true, true, true, true], `หัวเรื่อง ${fmt([a.subject, b.subject, c.subject])}`);
  });
  await st("B-10", "[service] ไม่ใช่ของเอเจนซี่ ⇒ ไม่ส่ง: การจองตรง (d2 HOLD ยกเลิกเดี่ยว) · การจองลิงก์ของ KA (L2 · ลูกค้าของร้าน) · ตัวควบคุม: เหตุ cancelled เกิดจริงทั้งคู่ · รวมทั้ง d1 L1 ใน DX: ไม่มีฉบับ/แถว log ที่อ้างการจองเหล่านี้", async () => {
    needBuilt(); needFx(); const m0 = mark();
    for (const t of ["d2", "L2"]) { const r = await shopCancelUnpaid(B[t]); ok(r.ok === true, `cancelTripBooking ${t}: ${fmt(r)}`); }
    const ev = (await evRows([B.d2, B.L2], [T_CXL])).length; const p = await pump([B.d2, B.L2]);
    const codes = [BC.d1, BC.d2, BC.L1, BC.L2]; const ids = [B.d1, B.d2, B.L1, B.L2];
    eq([ev, p.errors, agMails(m0).length, MAILS.filter((m) => codes.some((c) => m.all.includes(c))).length, (await logs()).filter((r) => ids.some((id) => r.dedupeKey.includes(id))).length], [2, [], 0, 0, 0], "ไม่ใช่เอเจนซี่");
  });

  // ═══════════════ R ผู้รับ (M7) ═══════════════
  section("R", "ผู้รับ: บทบาท · สถานะสมาชิก/ผู้ใช้/บัญชี · ล็อกอิน · ข้ามบัญชี/ร้าน");
  await st("R-1", "[service] รอบ DX: ไม่มีฉบับถึง ACCOUNTING · ผู้ขายที่สมาชิกไม่ active (sal2 ผู้ขาย c3) · ADMIN ล็อกอิน LINE อย่างเดียว · ADMIN ที่ AgentUser DISABLED · บัญชี KS (SUSPENDED) · ตัวควบคุม: ฉบับของ KA มีจริง", async () => {
    needBuilt(); needFx(); ok(DX_MAILS.some((m) => to1(m) === KA().own.email), "ตัวควบคุม: ไม่มีฉบับถึง KA own (B-1)");
    const none = [KA().acct.email, KA().sal2.email, KA().line.email, KA().dis.email, AGY.KS.u.own.email];
    eq(none.map((e) => countTo(MAILS, e)), none.map(() => 0), "ฉบับถึงผู้ที่ไม่ควรได้");
    eq((await logs()).filter((r) => [KA().acct, KA().sal2, KA().line, KA().dis, AGY.KS.u.own].some((u) => r.dedupeKey.endsWith(`:${u.memberId}`))).length, 0, "แถว log ของผู้ที่ไม่ควรได้");
  });
  await st("R-2", "[service] ผู้ใช้คนเดียวเป็นสมาชิก 2 บัญชี (KA adm = ADMIN ของ KY ด้วย) ⇒ 2 ฉบับแยกบัญชี: ฉบับ KA ไม่มี y1 · ฉบับ KY ไม่มีรหัส KA · คีย์คนละ memberId", async () => {
    needBuilt(); needFx(); const ms = DX_MAILS.filter((m) => to1(m) === KA().adm.email);
    eq([ms.length, ms.filter((m) => m.all.includes(BC.c1) && !m.all.includes(BC.y1)).length, ms.filter((m) => m.all.includes(BC.y1) && !m.all.includes(BC.c1) && !m.all.includes(BC.h1)).length], [2, 1, 1], "แยกบัญชี");
    ok((await logRow(kDep(D.DX, KA().adm.memberId))) && (await logRow(kDep(D.DX, AGY.KY.u.kaadm.memberId))), "แถว log ของสอง memberId");
  });
  await st("R-3", "[service] ข้ามร้าน: ร้าน B ยกเลิกรอบ DB (การจอง b1 ของ KAB · ผู้ใช้ KA own) ⇒ 1 ฉบับถึง KA own: ชื่อร้าน B ไม่มีชื่อร้าน A · ลิงก์ชี้ /agent/<slug ร้าน B>/ เท่านั้น · แถว log อยู่ร้าน B · ฉบับร้าน A (ตามลิงก์) ไม่มีลิงก์/ชื่อร้าน/ชื่อทริปของร้าน B และกลับกัน (รหัสนับต่อร้าน — ไม่ใช้สตริงรหัสแยกร้าน)", async () => {
    needBuilt(); needFx(); const m0 = mark(); const r = await cancelDep(D.DB, tB, uB, "ob"); ok(r.ok === true, `cancelDep DB: ${fmt(r)}`);
    const p = await pump([B.b1]); const ms = agMails(m0);
    eq([p.errors, rcpts(ms)], [[], [KA().own.email]], "ผู้รับ");
    const m = ms[0]; const urls = m.all.match(/https?:\/\/[^\s"'<>)]+/g) ?? [];
    eq([m.all.includes(BC.b1), m.all.includes(SHOP_B_NAME), m.all.includes(SHOP_A_NAME), urls.length > 0 && urls.every((u) => u.startsWith(`${APP_ORIGIN}/agent/${SB}/`))], [true, true, false, true], `เนื้อ ${fmt(urls)}`);
    const leakA = agMails().filter((x) => shopOf(x) !== "B" && (x.all.includes(`/agent/${SB}/`) || x.all.includes(SHOP_B_NAME) || x.all.includes(`ทริปร้านบี ${STAMP}`) || x.all.includes(`Shop B trip ${STAMP}`))).length;
    const leakB = agMails().filter((x) => shopOf(x) === "B" && (x.all.includes(`/agent/${SA}/`) || x.all.includes(SHOP_A_NAME) || x.all.includes(TRIP_TH) || x.all.includes(TRIP_EN))).length;
    eq([(await logs(tB)).map((x) => x.dedupeKey), agMails().filter((x) => shopOf(x) === "B").length, agMails().filter((x) => shopOf(x) === "?" || shopOf(x) === "AB").length, leakA, leakB], [[kDep(D.DB, AGY.KAB.u.own.memberId)], 1, 0, 0, 0], "แยกร้าน");
  });
  await st("R-4", "[service] บัญชีถูกถอนหน่วยของการจอง (KU unitIds ไม่มีหน่วยของรอบ DX) ⇒ ยังได้ข่าวของการจองที่มีอยู่ (มติข้อ 5): KU own 1 ฉบับ มี ku1 · บัญชีปิดทั้งบัญชี (KS SUSPENDED) ⇒ ไม่ส่ง", async () => {
    needBuilt(); needFx(); ok(DX_MAILS.length, "ยังไม่มีฉบับ (B-1)");
    eq([countTo(MAILS, AGY.KU.u.own.email), MAILS.filter((m) => m.all.includes(BC.ku1)).map(to1), countTo(MAILS, AGY.KS.u.own.email), MAILS.filter((m) => m.all.includes(BC.ks1)).length], [1, [AGY.KU.u.own.email], 0, 0], "KU/KS");
  });

  // ═══════════════ M กันซ้ำ/ทนล้ม/ถัง (M7) ═══════════════
  section("M", "claim → ส่ง → บันทึก · ซ้ำ · พร้อมกัน · ยึดคืน · ส่งล้ม · ถังเต็ม · ตัวส่งซ้ำ (มติรอบ 4) · ไม่มีผู้ให้บริการ");
  const KMR = () => [KM().own.email, KM().adm.email].sort();
  await st("M-1", "[service] ลำดับ claim → ส่ง → บันทึก: ทุกฉบับที่ส่งในข้อ B/R ณ ตอนยิง มีแถว log ของผู้รับนั้นสถานะ SENDING อยู่แล้ว (ไม่มีฉบับที่ยิงก่อน claim) · หลังจบแถวเป็น SENT", async () => {
    needBuilt(); needFx(); const ms = agMails(); ok(ms.length >= 10, `ฉบับน้อยเกินไป ${ms.length} (B ยังไม่ผ่าน)`);
    const memOf = (email: string) => Object.values(AGY).flatMap((a) => Object.values(a.u)).filter((u) => u.email === email).map((u) => u.memberId);
    const bad = ms.filter((m) => !m.snap.some((r) => r.s === "SENDING" && memOf(to1(m)).some((mem) => r.k.endsWith(`:${mem}`)))).map((m) => `${to1(m)}#${m.seq}`);
    eq(bad, [], "ฉบับที่ยิงโดยไม่มี claim SENDING");
    eq((await logs()).filter((r) => r.status === "SENDING").length, 0, "แถว SENDING ค้างหลังจบ");
  });
  await st("M-2", "[service] consumer รันซ้ำ 3 ครั้งตามกัน (m1) ⇒ 2 ฉบับ (own · adm) · 1 ฉบับต่อผู้รับ · ฉบับละผู้รับเดียว ไม่มี cc/bcc", async () => {
    needBuilt(); needFx(); const r = await shopCancelUnpaid(B.m1); ok(r.ok === true, `cancel m1: ${fmt(r)}`); const m0 = mark();
    for (let i = 0; i < 3; i++) await pump([B.m1]);
    const ms = agMails(m0); eq([rcpts(ms), ms.map((m) => [m.to.length, m.cc.length, m.bcc.length])], [KMR(), [[1, 0, 0], [1, 0, 0]]], "ซ้ำตามกัน");
  });
  await st("M-3", "[service] สองตัวรับเหตุพร้อมกัน: เหตุเดียว (m2) × 4 พร้อมกัน ⇒ 2 ฉบับ · และรอบ DX2 สองเหตุ offered (p1 p2) × 2 พร้อมกัน ⇒ KA own/adm คนละ 1 ฉบับ (คีย์รอบ) · ไม่มี SENDING ค้าง", async () => {
    needBuilt(); needFx(); const r = await shopCancelUnpaid(B.m2); ok(r.ok === true, `cancel m2: ${fmt(r)}`);
    const e = await evRows([B.m2]); ok(e.length === 1, `เหตุ m2 ${e.length}`); const m0 = mark();
    await withTimer(Promise.allSettled([0, 1, 2, 3].map(() => consumerOf(e[0].type)(e[0]))), 180_000, "พร้อมกัน m2");
    const a = rcpts(agMails(m0));
    const r2 = await cancelDep(D.DX2); ok(r2.ok === true, `cancelDep DX2: ${fmt(r2)}`); const ev2 = await evRows([B.p1, B.p2]); ok(ev2.length === 2, `เหตุ DX2 ${ev2.length}`); const m1 = mark();
    await withTimer(Promise.allSettled([...ev2, ...ev2].map((x) => consumerOf(x.type)(x))), 180_000, "พร้อมกัน DX2");
    eq([a, rcpts(agMails(m1)), (await logs()).filter((x) => x.status === "SENDING").length], [KMR(), [KA().own.email, KA().adm.email].sort(), 0], "พร้อมกัน");
  });
  /** ตัวส่งซ้ำ (SN-7) · now ล่วงหน้า (OC-10) */
  let RETRY_SHIFT = 0;
  const retry = async (o: { now?: Date; deps?: Rec } = {}) => {
    const f = AGI.mod?.runAgentNotifyRetry; if (typeof f !== "function") throw new NotBuilt("@/lib/modules/agency ไม่ส่งออก runAgentNotifyRetry");
    const now = o.now ?? new Date(Date.now() + (RETRY_SHIFT += 2) * HOUR);
    return withTimer(Promise.resolve((f as AnyFn)({ tenantIds: [tA, tB], now, ...(o.deps ? { deps: o.deps } : {}) })), 180_000, "runAgentNotifyRetry");
  };
  const needRetry = () => { if (typeof AGI.mod?.runAgentNotifyRetry !== "function") throw new NotBuilt("@/lib/modules/agency ไม่ส่งออก runAgentNotifyRetry"); };
  const withCode = (ms: Mail[], code: string) => ms.filter((m) => m.all.includes(code));
  const keysOf = (bid: string) => [KM().own, KM().adm].map((u) => kBk(bid, "BOOKING_CANCELLED", u.memberId));
  const statusOf = async (k0: string) => String((await logRow(k0))?.status ?? "-");
  const RETRYABLE_NOT = new Set(["SENT", "SENDING", "SKIPPED_NO_PROVIDER", "-"]);
  await st("M-4", "[service] ตายหลัง claim ก่อนส่ง: แถว SENDING อายุ 3 นาทีของ own ⇒ ตัวรับเหตุ + ตัวส่งซ้ำ (เวลาจริง) ยึดคืนแล้วส่ง 1 ฉบับ (SENT) · แถว SENDING สด (อายุ 0) ของ adm ⇒ ไม่ส่ง แถวยังเป็น SENDING", async () => {
    needBuilt(); needRetry(); needFx(); const r = await shopCancelUnpaid(B.m3); ok(r.ok === true, `cancel m3: ${fmt(r)}`);
    const [ko, ka] = keysOf(B.m3);
    for (const [k0, at] of [[ko, new Date(Date.now() - 3 * MIN)], [ka, new Date()]] as const) await insertRow("ServiceMessageLog", { id: rid("sml"), tenantId: tA, unitId: uA, domain: "agency", messageKey: TPL.BKG, dedupeKey: k0, channel: "EMAIL", status: "SENDING", partyId: null, at });
    const m0 = mark(); await pump([B.m3]); await retry({ now: new Date() });
    eq([rcpts(withCode(agMails(m0), BC.m3)), await statusOf(ko), await statusOf(ka)], [[KM().own.email], "SENT", "SENDING"], "ยึดคืน");
  });
  await st("M-5", "[service] ตัวส่งล้ม (ผู้ให้บริการตอบ 500) ⇒ ตัวรับเหตุไม่โยน · ตัวส่งถูกเรียกจริง · แถว FAILED (ไม่บันทึกว่าส่งแล้ว) · ตัวส่งซ้ำรอบถัดไป ⇒ ส่งครบ 2 ฉบับ SENT · รอบถัดไปอีก ⇒ 0 (ไม่ส่งแถว SENT ซ้ำ)", async () => {
    needBuilt(); needRetry(); needFx(); const r = await shopCancelUnpaid(B.m4); ok(r.ok === true, `cancel m4: ${fmt(r)}`);
    const a0 = ATTEMPTS.length, m0 = mark(); MAIL_MODE = "500"; let threw = "";
    try { await notifier()((await evRows([B.m4]))[0]); } catch (e) { threw = errMsg(e); } finally { MAIL_MODE = "ok"; }
    const keys = keysOf(B.m4); const s1 = await Promise.all(keys.map(statusOf));
    const tried = withCode(ATTEMPTS.slice(a0), BC.m4).filter((m) => m.status === 500).length, ok1 = withCode(agMails(m0), BC.m4).length;
    const m1 = mark(); await retry(); const sent = rcpts(withCode(agMails(m1), BC.m4)); const s2 = await Promise.all(keys.map(statusOf));
    const m2 = mark(); await retry(); await pump([B.m4]);
    eq([threw, tried, s1, ok1, sent, s2, withCode(agMails(m2), BC.m4).length], ["", 2, ["FAILED", "FAILED"], 0, KMR(), ["SENT", "SENT"], 0], "ส่งล้มแล้วส่งซ้ำ");
  });
  await st("M-6", "[service] ตัวส่งโยน (เครือข่ายล่ม) ⇒ ตัวรับเหตุไม่โยน (มติข้อ 1–2) · แถวของผู้รับอยู่ในสถานะลองใหม่ได้ (ไม่ใช่ SENT/SENDING) · ตัวส่งซ้ำส่งครบภายหลัง", async () => {
    needBuilt(); needRetry(); needFx(); const r = await shopCancelUnpaid(B.m6); ok(r.ok === true, `cancel m6: ${fmt(r)}`);
    const e = (await evRows([B.m6]))[0]; ok(e, "ไม่มีเหตุ m6"); MAIL_MODE = "throw"; let threw = "";
    try { await notifier()(e); } catch (x) { threw = errMsg(x); } finally { MAIL_MODE = "ok"; }
    const s1 = await Promise.all(keysOf(B.m6).map(statusOf)); const m0 = mark(); await retry();
    eq([threw, s1.filter((x) => RETRYABLE_NOT.has(x)), rcpts(withCode(agMails(m0), BC.m6))], ["", [], KMR()], `โยน/แถว ${fmt(s1)}`);
  });
  await st("M-7", "[service] ตายหลังส่งก่อนบันทึก (OC-9: แถวที่ SENT ของ own พลิกเป็น SENDING อายุ 3 นาที) ⇒ ตัวรับเหตุ/ตัวส่งซ้ำส่งซ้ำไม่เกิน 1 ฉบับถึง own เท่านั้น แล้วนิ่ง · แถวกลับเป็น SENT", async () => {
    needBuilt(); needRetry(); needFx(); const ko = keysOf(B.m1)[0]; ok((await logRow(ko))?.status === "SENT", "m1 ยังไม่ SENT (M-2)");
    await q(`UPDATE "ServiceMessageLog" SET status = 'SENDING', at = $3 WHERE "tenantId" = $1 AND "dedupeKey" = $2`, [tA, ko, new Date(Date.now() - 3 * MIN)]);
    const m0 = mark(); await pump([B.m1]); await retry({ now: new Date() }); const a = rcpts(withCode(agMails(m0), BC.m1)); const m1 = mark(); await pump([B.m1]); await retry();
    eq([a.length <= 1, a.every((x) => x === KM().own.email), withCode(agMails(m1), BC.m1).length, await statusOf(ko)], [true, true, 0, "SENT"], `ส่งซ้ำ ${fmt(a)}`);
  });
  await st("M-8", "[service] ถังเต็ม (own) ⇒ ตัวรับเหตุไม่โยน · own ไม่ได้ฉบับ · แถวของ own ค้างแบบลองใหม่ได้ · logOps WARN (ไม่มีที่อยู่อีเมล) · adm ได้ 1 · ล้างถังแล้วตัวส่งซ้ำ ⇒ own ได้ 1 · adm รวม 1 (ไม่ส่งซ้ำ)", async () => {
    needBuilt(); needRetry(); needFx(); const r = await shopCancelUnpaid(B.m7); ok(r.ok === true, `cancel m7: ${fmt(r)}`);
    const e = (await evRows([B.m7]))[0]; ok(e, "ไม่มีเหตุ m7"); const [ko] = keysOf(B.m7);
    await fillBucket(tA, KM().own); const t0 = new Date(Date.now() - 2_000); const m0 = mark(); let threw = "";
    try { await notifier()(e); } catch (x) { threw = errMsg(x); }
    const first = withCode(agMails(m0), BC.m7); const st1 = await statusOf(ko); const warns = await opsSince(t0, "WARN");
    await clearBucket(tA, KM().own); await retry(); const all = withCode(agMails(m0), BC.m7);
    eq([threw, countTo(first, KM().own.email), countTo(first, KM().adm.email), RETRYABLE_NOT.has(st1), warns.length > 0, warns.filter((w) => `${w.message} ${w.detail ?? ""}`.includes("@")).length, countTo(all, KM().own.email), countTo(all, KM().adm.email), await statusOf(ko)],
      ["", 0, 1, false, true, 0, 1, 1, "SENT"], `ถังเต็ม ${fmt([st1, warns.map((w) => w.message)])}`);
  });
  await st("M-9", "[service] เหตุถูกส่งซ้ำจาก outbox ขณะถังเต็ม+ตัวส่งล่ม: consumers[trips.booking.cancelled] ไม่โยน (outbox ปิดเหตุ · ตัวรับเหตุอื่นไม่ถูกเรียกเพิ่มเพราะตัวแจ้งเอเจนซี่) · เรียก consumer ซ้ำ ⇒ เว็บฮุคของเหตุนี้ 1 แถว · ภายหลังตัวส่งซ้ำส่งคนละ 1 ไม่มีฉบับซ้ำ", async () => {
    needBuilt(); needRetry(); needFx(); const r = await shopCancelUnpaid(B.m8); ok(r.ok === true, `cancel m8: ${fmt(r)}`);
    const ep = await insertRow("WebhookEndpoint", { id: rid("wh"), tenantId: tA, url: "http://127.0.0.1:9/qc-a23c-hook-m9", secret: `qcsec${hex(8)}`, eventsJson: JSON.stringify([T_CXL]), active: true, updatedAt: new Date() });
    const e = (await evRows([B.m8]))[0]; ok(e, "ไม่มีเหตุ m8"); await fillBucket(tA, KM().own); await fillBucket(tA, KM().adm); MAIL_MODE = "throw"; const errs: string[] = []; const m0 = mark();
    try { for (let i = 0; i < 2; i++) { try { await withTimer(Promise.resolve(consumerOf(e.type)(e)), 120_000, "consumer"); } catch (x) { errs.push(errMsg(x)); } } } finally { MAIL_MODE = "ok"; await clearBucket(tA, KM().own); await clearBucket(tA, KM().adm); }
    const wh = await countOf(`SELECT count(*)::int AS n FROM "WebhookDelivery" WHERE "endpointId" = $1`, [ep]);
    await retry(); await pump([B.m8]); await retry();
    await q(`UPDATE "WebhookEndpoint" SET active = false WHERE id = $1`, [ep]);
    eq([errs, wh, rcpts(withCode(agMails(m0), BC.m8))], [[], 1, KMR()], "outbox ส่งซ้ำ");
  });
  await st("M-10", "[service] ส่งล้มตลอด ⇒ ลองไม่เกิน 5 ครั้งต่อแถวแล้วหยุด (ตัวส่งซ้ำ 8 รอบ ⇒ คำขอถึงผู้ให้บริการของ own = 5) · logOps WARN ระหว่างทาง + ERROR 'ตกค้าง' เมื่อหยุด (ไม่มีที่อยู่อีเมล) · ผู้ให้บริการกลับมาแล้วก็ไม่ส่งแถวที่หยุดแล้ว", async () => {
    needBuilt(); needRetry(); needFx(); const r = await shopCancelUnpaid(B.m10); ok(r.ok === true, `cancel m10: ${fmt(r)}`);
    const t0 = new Date(Date.now() - 2_000); const a0 = ATTEMPTS.length, m0 = mark(); MAIL_MODE = "500";
    try { await pump([B.m10], "direct"); for (let i = 0; i < 8; i++) await retry(); } finally { MAIL_MODE = "ok"; }
    const n = withCode(ATTEMPTS.slice(a0), BC.m10).filter((m) => to1(m) === KM().own.email).length;
    const warns = (await opsSince(t0, "WARN")).length; const errs = (await opsSince(t0, "ERROR")).filter((x) => /ตกค้าง/.test(String(x.message)));
    for (let i = 0; i < 2; i++) await retry();
    eq([n, warns > 0, errs.length > 0, errs.filter((x) => `${x.message} ${x.detail ?? ""}`.includes("@")).length, withCode(agMails(m0), BC.m10).length], [5, true, true, 0, 0], `ครบ 5 ครั้ง ${fmt(errs.map((x) => x.message))}`);
  });
  await st("M-12", "[service] ตัวส่งซ้ำสองรอบ (สามตัว) พร้อมกันบนแถว FAILED เดียวกัน (claim ชนกันจริง) ⇒ ส่งครั้งเดียวต่อผู้รับ · ไม่มี SENDING ค้าง", async () => {
    needBuilt(); needRetry(); needFx(); const r = await shopCancelUnpaid(B.m11); ok(r.ok === true, `cancel m11: ${fmt(r)}`);
    MAIL_MODE = "500"; try { await pump([B.m11], "direct"); } finally { MAIL_MODE = "ok"; }
    const s1 = await Promise.all(keysOf(B.m11).map(statusOf)); ok(s1.every((x) => x === "FAILED"), `แถวต้อง FAILED ก่อน: ${fmt(s1)}`);
    const now = new Date(Date.now() + (RETRY_SHIFT += 2) * HOUR); const m0 = mark();
    await Promise.allSettled([0, 1, 2].map(() => retry({ now })));
    eq([rcpts(withCode(agMails(m0), BC.m11)), (await Promise.all(keysOf(B.m11).map(statusOf)))], [KMR(), ["SENT", "SENT"]], "พร้อมกัน");
  });
  await st("M-11", "[child] ไม่มีผู้ให้บริการ (โปรเซสลูก RESEND_API_KEY ว่าง) ⇒ ไม่โยน · ไม่ยิงผู้ให้บริการ · แถว SKIPPED_NO_PROVIDER ต่อผู้รับ (สถานะจบ: ตัวรับเหตุ/ตัวส่งซ้ำรอบถัดไปในโปรเซสหลักไม่ส่ง) · logOps WARN", async () => {
    needBuilt(); needRetry(); needFx(); const r = await shopCancelUnpaid(B.m9); ok(r.ok === true, `cancel m9: ${fmt(r)}`);
    const e = (await evRows([B.m9]))[0]; ok(e, "ไม่มีเหตุ m9"); const t0 = new Date(Date.now() - 2_000);
    const c = spawnSync(join(ROOT, "node_modules/.bin/tsx"), [SELF], { cwd: ROOT, env: { ...process.env, QC_A23C_CHILD: e.id, RESEND_API_KEY: "" }, encoding: "utf8", timeout: 5 * 60_000, maxBuffer: 32 * 1024 * 1024 });
    const line = `${c.stdout ?? ""}`.split("\n").find((l) => l.startsWith("A23C_CHILD ")); ok(line, `ลูกไม่ตอบ: ${String(c.stderr ?? "").slice(-300)}`);
    const out = R(JSON.parse(line.slice("A23C_CHILD ".length)));
    const keys = [KM().own, KM().adm].map((u) => kBk(B.m9, "BOOKING_CANCELLED", u.memberId));
    const sts = await Promise.all(keys.map(async (k0) => String((await logRow(k0))?.status ?? "-"))); const warns = await opsSince(t0, "WARN");
    const m0 = mark(); await pump([B.m9]); await retry();
    eq([out.threw, out.resend, sts, warns.length > 0, agMails(m0).length], ["", 0, ["SKIPPED_NO_PROVIDER", "SKIPPED_NO_PROVIDER"], true, 0], `ลูก ${fmt(out)}`);
  });

  // ── รอบแก้ r1: M1 (ล้มก่อนมีแถว log) · หนี้ 5 (ตัวส่งมีเวลาจำกัด) — การจอง KM ใหม่ต่อข้อ (n*) · ฉีดผ่าน deps ของ onAgencyNotifyEvent/runAgentNotifyRetry ──
  const evKey = (bid: string, t: "OFFERED" | "CANCELLED" = "CANCELLED") => `agency:evt:${bid}:${t}`;
  /** ตัวห่อที่โยนเฉพาะเรียกครั้งแรก (ฐานล้มชั่วคราว) แล้วส่งต่อของจริง */
  const failOnce = (real: AnyFn) => { const o = { n: 0, fn: async (...a: unknown[]) => { o.n++; if (o.n === 1) throw new Error("qc: db down once"); return real(...a); } }; return o; };
  const newKm = async (tag: string): Promise<Evt> => {
    await book(tag, () => agBook("KM", "own", D.DO)); const r = await shopCancelUnpaid(B[tag]); ok(r.ok === true, `cancel ${tag}: ${fmt(r)}`);
    const e = (await evRows([B[tag]]))[0]; ok(e, `ไม่มีเหตุ ${tag}`); return e;
  };
  const rcptRows = async (bid: string) => (await logs()).filter((r) => r.dedupeKey.includes(bid) && !r.dedupeKey.startsWith("agency:evt:")).length;
  await st("M-13", "[service] r1 M1 (ก): agentMemberEmailsOf ล้ม 1 ครั้งตอนรับเหตุ (n1) ⇒ ไม่โยน · ไม่มีฉบับ/แถวผู้รับ · แถวพัก agency:evt:<n1>:CANCELLED = FAILED · agentNotifyPendingOf คืนแถวพัก · ตัวส่งซ้ำ ⇒ own/adm คนละ 1 ฉบับพอดี + แถวพัก SENT · ตัวส่งซ้ำอีก 2 รอบ + outbox ส่งเหตุซ้ำ ⇒ ไม่มีฉบับเพิ่ม", async () => {
    needBuilt(); needRetry(); needFx(); const e = await newKm("n1"); const mem = failOnce(fnOf(ENTRY, "agentMemberEmailsOf", "agency/entry"));
    const m0 = mark(); let threw = "";
    try { await notifier()(e, { membersOf: mem.fn }); } catch (x) { threw = errMsg(x); }
    const s0 = [agMails(m0).length, await rcptRows(B.n1), await statusOf(evKey(B.n1))];
    const pend = asArr(await fnOf(ENTRY, "agentNotifyPendingOf", "agency/entry")({ tenantIds: [tA], failedBefore: new Date(Date.now() + 3 * HOUR), staleBefore: new Date(Date.now() - 2 * MIN), statuses: { failed: ["FAILED"], held: "HELD_RATE", sending: ["SENDING"] }, limit: 1000 })).map((r) => String(r.dedupeKey));
    await retry(); const first = rcpts(withCode(agMails(m0), BC.n1)); const st1 = await statusOf(evKey(B.n1));
    const m1 = mark(); await retry(); await retry(); await pump([B.n1]);
    eq([threw, mem.n, s0, pend.includes(evKey(B.n1)), first, st1, withCode(agMails(m1), BC.n1).length], ["", 1, [0, 0, "FAILED"], true, KMR(), "SENT", 0], "พักแล้วส่งซ้ำ");
  });
  await st("M-14", "[service] r1 M1 (ก): อ่าน facts ล้ม 1 ครั้งตอนรับเหตุ (n2) ⇒ ไม่โยน · แถวพัก FAILED · ตัวส่งซ้ำ ⇒ own/adm คนละ 1 ฉบับ + แถวพัก SENT · รอบถัดไปไม่มีฉบับเพิ่ม", async () => {
    needBuilt(); needRetry(); needFx(); const e = await newKm("n2"); const fx = failOnce(T("agentNotifyFactsOf"));
    const m0 = mark(); let threw = "";
    try { await notifier()(e, { factsOf: fx.fn }); } catch (x) { threw = errMsg(x); }
    const s0 = [agMails(m0).length, await rcptRows(B.n2), await statusOf(evKey(B.n2))];
    await retry(); const first = rcpts(withCode(agMails(m0), BC.n2)); const st1 = await statusOf(evKey(B.n2)); const m1 = mark(); await retry();
    eq([threw, fx.n, s0, first, st1, withCode(agMails(m1), BC.n2).length], ["", 1, [0, 0, "FAILED"], KMR(), "SENT", 0], "พักแล้วส่งซ้ำ");
  });
  await st("M-15", "[service] r1 M1: แถวพักอยู่ใต้เพดาน 5 ครั้ง — facts ล้มตลอด (n3) ⇒ ตัวรับเหตุ 1 + ตัวส่งซ้ำ 4 ⇒ แถวพัก STUCK + logOps ERROR 'ตกค้าง' (คีย์แถวพัก · ไม่มีที่อยู่อีเมล) · ตัวส่งซ้ำอีก 3 รอบไม่เรียกเส้นทางอีก (ไม่วนไม่จบ)", async () => {
    needBuilt(); needRetry(); needFx(); const e = await newKm("n3"); const real = T("agentNotifyFactsOf");
    const bad = { n: 0, fn: async (qq: unknown) => { if (R(qq).bookingId !== B.n3) return real(qq); bad.n++; throw new Error("qc: db down"); } };
    const t0 = new Date(Date.now() - 2_000); let threw = "";
    try { await notifier()(e, { factsOf: bad.fn }); } catch (x) { threw = errMsg(x); }
    const trail: string[] = [await statusOf(evKey(B.n3))];
    for (let i = 0; i < 4; i++) { await retry({ deps: { factsOf: bad.fn } }); trail.push(await statusOf(evKey(B.n3))); }
    const n5 = bad.n; for (let i = 0; i < 3; i++) await retry({ deps: { factsOf: bad.fn } });
    const errs = (await opsSince(t0, "ERROR")).filter((x) => /ตกค้าง/.test(String(x.message)) && String(x.detail ?? "").includes(evKey(B.n3)));
    eq([threw, trail, n5, bad.n, errs.length, errs.filter((x) => `${x.message} ${x.detail ?? ""}`.includes("@")).length, await rcptRows(B.n3)], ["", ["FAILED", "FAILED_2", "FAILED_3", "FAILED_4", "STUCK"], 5, 5, 1, 0, 0], "เพดาน");
  });
  await st("M-16", "[service] r1 M1 (ข): checkRateLimitDb ล้มก่อน claim (ถังของ own · n4) ⇒ ไม่โยน · ถือว่าถังเต็ม: แถวของ own = HELD_RATE (ไม่ส่ง) · adm ได้ 1 (SENT) · ตัวส่งซ้ำ ⇒ own ได้ 1 · adm รวม 1", async () => {
    needBuilt(); needRetry(); needFx(); const e = await newKm("n4"); const rl = fnOf(RLI, "checkRateLimitDb", "core/rate-limit-db");
    const rate = async (k0: unknown, o: unknown, now: unknown) => { if (String(k0).endsWith(`:${KM().own.memberId}`)) throw new Error("qc: rate db down"); return rl(k0, o, now); };
    const [ko, ka] = keysOf(B.n4); const m0 = mark(); let threw = "";
    try { await notifier()(e, { rateLimit: rate }); } catch (x) { threw = errMsg(x); }
    const first = withCode(agMails(m0), BC.n4); const s1 = [await statusOf(ko), await statusOf(ka)];
    await retry(); const all = withCode(agMails(m0), BC.n4);
    eq([threw, countTo(first, KM().own.email), countTo(first, KM().adm.email), s1, countTo(all, KM().own.email), countTo(all, KM().adm.email), await statusOf(ko)], ["", 0, 1, ["HELD_RATE", "SENT"], 1, 1, "SENT"], "ถังล้ม");
  });
  await st("M-17", "[service] r1 M1 (ค): facts ล้ม + เขียนแถวพักไม่ได้ (n5) ⇒ ไม่โยน · logOps ERROR ที่มีคำว่า 'ตกค้าง' + คีย์แถวพัก (ไม่มีที่อยู่อีเมล) · ไม่มีแถวพัก", async () => {
    needBuilt(); needFx(); const e = await newKm("n5"); const fx = failOnce(T("agentNotifyFactsOf"));
    const t0 = new Date(Date.now() - 2_000); let threw = ""; let parks = 0;
    try { await notifier()(e, { factsOf: fx.fn, park: async () => { parks++; throw new Error("qc: park down"); } }); } catch (x) { threw = errMsg(x); }
    const errs = (await opsSince(t0, "ERROR")).filter((x) => /ตกค้าง/.test(String(x.message)) && String(x.detail ?? "").includes(evKey(B.n5)));
    eq([threw, parks, errs.length, errs.filter((x) => `${x.message} ${x.detail ?? ""}`.includes("@")).length, await statusOf(evKey(B.n5))], ["", 1, 1, 0, "-"], "พักไม่ได้");
  });
  await st("M-18", "[service] r1 หนี้ 5 (จ): ผู้ให้บริการค้างไม่ตอบ (n6 · timeout ที่ฉีด 300 มิลลิวินาที) ⇒ ตัวรับเหตุจบเองภายใน 20 วิ ไม่โยน · ตัวส่งถูกเรียก 2 ครั้ง · แถว own/adm = FAILED (ลองใหม่ได้) · ผู้ให้บริการกลับมา ⇒ ตัวส่งซ้ำส่งคนละ 1", async () => {
    needBuilt(); needRetry(); needFx(); const e = await newKm("n6"); const a0 = ATTEMPTS.length; let threw = "";
    MAIL_MODE = "hang";
    try { await withTimer(Promise.resolve(notifier()(e, { sendTimeoutMs: 300 })), 20_000, "ตัวรับเหตุ (ผู้ให้บริการค้าง)"); } catch (x) { threw = errMsg(x); } finally { MAIL_MODE = "ok"; }
    const tried = withCode(ATTEMPTS.slice(a0), BC.n6).length; const s1 = await Promise.all(keysOf(B.n6).map(statusOf));
    const m0 = mark(); await retry();
    eq([threw, tried, s1, rcpts(withCode(agMails(m0), BC.n6))], ["", 2, ["FAILED", "FAILED"], KMR()], "หมดเวลา");
  });

  // ═══════════════ S เนื้อหา (S17 · §4.4) ═══════════════
  section("S", "เนื้อหา: ไม่มีข้อมูลผู้เดินทาง/เงิน/เหตุภายใน/ชื่อแพลตฟอร์ม · ลิงก์จากค่าตั้ง · ผู้ส่ง");
  const moneyStrs = async (): Promise<string[]> => {
    const rows = await q<Rec>(`SELECT "netToShopSatang" AS a, "commissionSatang" AS b, "grossSatang" AS c, ("policySnapshot"->'totals'->>'payableSatang')::int AS d FROM "TripBooking" WHERE "tenantId" = ANY($1::text[]) AND "agentAccountId" IS NOT NULL`, [tenantIds]);
    const out = new Set<string>();
    for (const r of rows) for (const v of [r.a, r.b, r.c, r.d].map(num)) {
      if (!Number.isFinite(v) || v < 10_000) continue;
      const baht = v / 100; out.add(String(v)); out.add(baht.toFixed(2)); out.add(baht.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
      if (v % 100 === 0) out.add(baht.toLocaleString("en-US"));
    }
    return [...out];
  };
  await st("S-1", "[service] ทุกฉบับ (หัวเรื่อง + html + text): ไม่มีชื่อผู้จอง/เบอร์/อีเมลผู้จอง · ไม่มีชื่อ/เบอร์ผู้เดินทาง · ไม่มีเหตุยกเลิกภายในของร้าน (QCSECRET)", async () => {
    needBuilt(); needFx(); const ms = agMails(); ok(ms.length >= 10, `ฉบับน้อยเกินไป ${ms.length}`);
    const pii = [BOOKER.name, "Jonas", BOOKER.phone, "0812345678", "812345678", BOOKER.email, PAX_NAME, "Somsri", "+66899990001", "0899990001", "QCSECRET"];
    eq(ms.flatMap((m) => pii.filter((p) => m.all.includes(p)).map((p) => `${to1(m)}#${m.seq}:${p}`)), [], "ข้อมูลต้องห้าม");
  });
  await st("S-2", "[service] ทุกฉบับไม่มีตัวเลขเงินของการจองเอเจนซี่ (ส่งร้าน/คอมฯ/ยอดเต็ม/ยอดเก็บ · สตางค์และบาท) และไม่มีสัญลักษณ์/คำหน่วยเงิน (฿ · THB · บาท)", async () => {
    needBuilt(); needFx(); const ms = agMails(); ok(ms.length >= 10, `ฉบับน้อยเกินไป ${ms.length}`); const money = await moneyStrs(); ok(money.includes("718150"), "ตัวควบคุม: ชุดตัวเลขเงินไม่มี 718150");
    eq(ms.flatMap((m) => [...money.filter((s) => m.all.includes(s)), ...(/฿|THB|บาท/.test(m.all) ? ["หน่วยเงิน"] : [])].map((s) => `${to1(m)}#${m.seq}:${s}`)).slice(0, 8), [], "เงิน");
  });
  await st("S-3", "[service] ไม่มีชื่อแพลตฟอร์ม (SHARK · Lekaa · โดเมนแพลตฟอร์ม) ในหัวเรื่องและเนื้อ · ทุก URL ขึ้นต้นด้วยต้นทาง APP_URL + /agent/<slug ร้าน>/ · ฉบับเดี่ยวมีลิงก์ /agent/<slug>/bookings/<รหัส> ของการจองนั้น", async () => {
    needBuilt(); needFx(); const ms = agMails(); ok(ms.length >= 10, `ฉบับน้อยเกินไป ${ms.length}`); const bad: string[] = [];
    for (const m of ms) {
      if (PLATFORM_RE.test(`${m.subject}\n${m.html}\n${m.text}`)) bad.push(`${m.seq}: ชื่อแพลตฟอร์ม`);
      const urls = m.all.match(/https?:\/\/[^\s"'<>)]+/g) ?? [];
      if (!urls.length) bad.push(`${m.seq}: ไม่มีลิงก์`);
      for (const u of urls) if (!(u.startsWith(`${APP_ORIGIN}/agent/${SA}/`) || u.startsWith(`${APP_ORIGIN}/agent/${SB}/`))) bad.push(`${m.seq}: ${u.slice(0, 80)}`);
    }
    for (const [t, ms0] of [["s1", BK_MAILS], ["r1", REJ_MAILS]] as const) for (const m of ms0.filter((x) => x.all.includes(BC[t]))) if (!m.all.includes(`${APP_ORIGIN}/agent/${SA}/bookings/${BC[t]}`)) bad.push(`${m.seq}: ไม่มีลิงก์การจอง ${t}`);
    eq(bad.slice(0, 8), [], "แพลตฟอร์ม/ลิงก์");
  });
  await st("S-4", "[service] ผู้ส่ง = EMAIL_FROM ของเซิร์ฟเวอร์ (ที่อยู่ qc-from@qc-a23c.invalid · ไม่ฝังในโค้ด) · ชื่อผู้ส่งไม่มีชื่อแพลตฟอร์ม · ไม่มี Reply-To (มติข้อ 6) · ผู้รับ 1 คนต่อฉบับ ไม่มี cc/bcc", async () => {
    needBuilt(); needFx(); const ms = agMails(); ok(ms.length >= 10, `ฉบับน้อยเกินไป ${ms.length}`);
    eq(ms.filter((m) => !m.from.includes(FROM_ADDR) || PLATFORM_RE.test(m.from) || m.replyTo !== "" || m.to.length !== 1 || m.cc.length || m.bcc.length).map((m) => fmt([m.from, m.replyTo, m.to, m.cc, m.bcc])).slice(0, 4), [], "หัวจดหมาย");
  });
  await st("S-5", "[service] เนื้อมีชื่อทริปภาษาไทยของสินค้า + ชื่อร้าน + รหัสการจอง + 'ติดต่อร้านโดยตรง' + เบอร์ร้านจาก trips.public.shopContact (ฉบับร้าน A ทุกฉบับ · มติข้อ 6)", async () => {
    needBuilt(); needFx(); const ms = agMails().filter((m) => shopOf(m) !== "B"); ok(ms.length >= 10, `ฉบับน้อยเกินไป ${ms.length}`);
    const codesA = Object.entries(BC).filter(([t]) => t !== "b1").map(([, c]) => c);
    eq(ms.filter((m) => !m.all.includes(TRIP_TH) || !m.all.includes(SHOP_A_NAME) || !m.all.includes("ติดต่อร้านโดยตรง") || !m.all.includes(SHOP_A_PHONE) || !codesA.some((c) => m.all.includes(c))).map((m) => `${m.seq}:${m.subject.slice(0, 60)}`).slice(0, 5), [], "เนื้อหาหลัก");
  });
  await st("S-6", "[service] ฉบับเดียวสองภาษา ไทยก่อนอังกฤษ (มติข้อ 4): หัวเรื่องมีไทยและอังกฤษ ไทยมาก่อน · เนื้อ (text และ html ที่มี) มีชื่อทริป th และ en โดย th มาก่อน", async () => {
    needBuilt(); needFx(); const ms = agMails(); ok(ms.length >= 10, `ฉบับน้อยเกินไป ${ms.length}`);
    const TH = /[\u0E00-\u0E7F]/, EN = /[A-Za-z]{3,}/;
    const strip = (x: string) => [...Object.values(BC), STAMP, FROM_ADDR, APP_ORIGIN].reduce((a, c) => a.split(c).join(" "), x).replace(/https?:\/\/\S+/g, " ");
    const thTitleOf = (m: Mail) => (shopOf(m) === "B" ? `ทริปร้านบี ${STAMP}` : TRIP_TH), enTitleOf = (m: Mail) => (shopOf(m) === "B" ? `Shop B trip ${STAMP}` : TRIP_EN); // ร้านจากลิงก์ (รหัสนับต่อร้าน)
    const bad: string[] = [];
    for (const m of ms) {
      const sub = strip(m.subject); const iT = sub.search(TH), iE = sub.search(EN);
      if (iT < 0 || iE < 0 || iT > iE) bad.push(`${m.seq} หัวเรื่อง: ${m.subject.slice(0, 70)}`);
      for (const body of [m.text, m.html].filter((x) => x.trim())) { const a = body.indexOf(thTitleOf(m)), b = body.indexOf(enTitleOf(m)); if (a < 0 || b < 0 || a > b) bad.push(`${m.seq} เนื้อ th@${a} en@${b}`); }
    }
    eq(bad.slice(0, 6), [], "สองภาษา");
  });
  await st("S-7", "[service] logOps/แถว log ไม่มีที่อยู่อีเมล/ชื่อผู้จอง: OpsEvent ของร้านชั่วคราวตั้งแต่เริ่มรัน · แถว ServiceMessageLog ทุกช่อง", async () => {
    needBuilt(); needFx(); ok(agMails().length >= 10, "ยังไม่มีฉบับ");
    const ops = await q<Rec>(`SELECT message, detail FROM "OpsEvent" WHERE "createdAt" >= $1 AND ("tenantId" = ANY($2::text[]) OR source ILIKE '%agency%')`, [RUN_START, tenantIds]);
    const lg = await q<Rec>(`SELECT * FROM "ServiceMessageLog" WHERE "tenantId" = ANY($1::text[])`, [tenantIds]);
    eq([...ops, ...lg].map((r) => JSON.stringify(r)).filter((s) => s.includes(EMAIL_PREFIX) || s.includes("@example.test") || s.includes("QCbooker")).length, 0, "ข้อมูลบุคคลใน log");
  });

  // ═══════════════ T แม่แบบในค่าตั้ง (X27 · MINOR 14) ═══════════════
  section("T", "แม่แบบ X27 ในค่าตั้ง agency");
  await st("T-1", "[code] ค่าตั้งแม่แบบ 3 ตัว (departureCancelled · bookingCancelled · requestRejected): type template · ค่าเริ่ม th + en ไม่ว่าง · ข้อความต่างกัน · ตัวแปร ⊆ {codes trip date shop link} · ไม่มีชื่อแพลตฟอร์ม · ไม่มีตัวแปรเงิน", () => {
    needDefs(); const bad: string[] = []; const ths: string[] = [];
    for (const k of Object.values(TPL)) {
      const d = R(defOf(k)); const v = R(R(d.defaults)._fallback); const th = String(v.th ?? ""), en = String(v.en ?? ""); ths.push(th);
      if (d.type !== "template") bad.push(`${k}: type ${String(d.type)}`);
      if (!th.trim() || !en.trim()) bad.push(`${k}: ค่าเริ่มว่าง`);
      if (PLATFORM_RE.test(`${th} ${en}`)) bad.push(`${k}: ชื่อแพลตฟอร์ม`);
      const vars = [...`${th} ${en}`.matchAll(/\{([^{}\s]+)\}/g)].map((m) => m[1]);
      const extra = vars.filter((x) => !["codes", "trip", "date", "shop", "link"].includes(x)); if (extra.length) bad.push(`${k}: ตัวแปร ${extra.join(",")}`);
      if (/฿|THB|บาท|satang|amount/i.test(`${th} ${en}`)) bad.push(`${k}: เงิน`);
    }
    if (new Set(ths).size !== 3) bad.push("ข้อความซ้ำกัน");
    eq(bad, [], "แม่แบบ");
  });
  await st("T-2", "[service] ร้านแก้แม่แบบ bookingCancelled (ชั้นแรกที่ตั้งได้ของ chain · มติข้อ 6) เป็นข้อความเครื่องหมาย ⇒ ฉบับถัดไป (x1) ใช้ข้อความที่แก้ทั้ง th และ en (th ก่อน) + แทน {codes} ด้วยรหัสการจอง", async () => {
    needBuilt(); needDefs(); needFx(); const d = R(defOf(TPL.BKG)); const chain = Array.isArray(d.chain) ? d.chain.map(String) : [];
    const scope = chain.find((s) => ["UNIT", "AGENT", "TENANT"].includes(s)); ok(scope, `chain ไม่มีชั้นที่ตั้งได้: ${fmt(chain)}`);
    const scopeId = scope === "UNIT" ? uA : scope === "AGENT" ? AGY.KM.acc : tA;
    await setV(tA, [{ key: TPL.BKG, scope, scopeId, value: { th: "QCTPL-TH {codes} ที่ {shop}", en: "QCTPL-EN {codes}" } }]);
    const r = await shopCancelUnpaid(B.x1); ok(r.ok === true, `cancel x1: ${fmt(r)}`); const m0 = mark(); await pump([B.x1]); const ms = agMails(m0);
    eq([rcpts(ms), ms.every((m) => m.all.includes(`QCTPL-TH ${BC.x1}`) && m.all.includes(`QCTPL-EN ${BC.x1}`) && m.all.indexOf("QCTPL-TH") < m.all.indexOf("QCTPL-EN"))], [KMR(), true], `แม่แบบที่แก้ ${fmt(ms.map((m) => m.text.slice(0, 80)))}`);
  });

  // ═══════════════ W ไม่ถดถอย ═══════════════
  // ═══════════════ Z จุดเบี่ยงของผู้สร้าง (ตรวจซ้ำ · wo-notes/trips-A2.3c.md "จุดเบี่ยง") ═══════════════
  section("Z", "จุดเบี่ยง: ยกเลิกการจองก่อนยกเลิกรอบไม่นาน · ตัวส่งซ้ำเคารพ tenantIds/deadline");
  await st("Z-1", "[service] r1 หนี้ 1 (ง): ร้านยกเลิกการจองเดี่ยว z1 '30 วินาทีก่อน' ยกเลิกรอบ DZ (z2 ขายแล้ว · z3 ยกเลิก 5 นาทีก่อน) ⇒ z1 ได้ข่าวชนิดของตัวเอง: own/adm ได้ฉบับที่มีรหัส z1 คนละ 1 ฉบับพอดี = ฉบับ 'ร้านยกเลิกการจอง' (แถว BOOKING_CANCELLED ของ z1 ต่อ own/adm) · ฉบับรอบ DZ ไม่มีรหัส z1 · พฤติกรรมของ z3 จดเป็นข้อมูล", async () => {
    needBuilt(); needFx();
    for (const t of ["z1", "z3"]) { const r = await shopCancelUnpaid(B[t]); ok(r.ok === true, `cancel ${t}: ${fmt(r)}`); }
    const r = await cancelDep(D.DZ); ok(r.ok === true, `cancelDep DZ: ${fmt(r)}`);
    const dAt = new Date(String((await q<Rec>(`SELECT "cancelledAt" FROM "TripDeparture" WHERE id = $1`, [D.DZ]))[0]?.cancelledAt)); ok(Number.isFinite(dAt.getTime()), "รอบไม่มี cancelledAt");
    await q(`UPDATE "TripBooking" SET "cancelledAt" = $2 WHERE id = $1`, [B.z1, new Date(dAt.getTime() - 30_000)]);
    await q(`UPDATE "TripBooking" SET "cancelledAt" = $2 WHERE id = $1`, [B.z3, new Date(dAt.getTime() - 5 * MIN)]);
    const m0 = mark(); const p = await pump([B.z1, B.z2, B.z3]); const ms = agMails(m0);
    const z3log = (await logs()).filter((x) => x.dedupeKey.includes(B.z3)).map((x) => x.dedupeKey.split(":")[2]);
    const z3m = ms.filter((m) => m.all.includes(BC.z3)).map((m) => `${to1(m).split("-")[3]}:${m.subject.slice(0, 40)}`);
    INFO.push(`Z-1 z3 (ยกเลิก 5 นาทีก่อนยกเลิกรอบ): แถว log ${fmt(z3log)} · ฉบับที่มีรหัส z3 ${fmt(z3m)}`);
    const z1to = (e: string) => ms.filter((m) => to1(m) === e && m.all.includes(BC.z1)).length;
    const depMails = ms.filter((m) => m.all.includes(BC.z2));
    eq([p.errors, z1to(KA().own.email), z1to(KA().adm.email), (await logs()).filter((x) => x.dedupeKey.includes(B.z1)).map((x) => x.dedupeKey).sort(), depMails.length > 0, depMails.filter((m) => m.all.includes(BC.z1)).length, !!(await logRow(kDep(D.DZ, KA().own.memberId)))],
      [[], 1, 1, [KA().own, KA().adm].map((u) => kBk(B.z1, "BOOKING_CANCELLED", u.memberId)).sort(), true, 0, true], "z1");
  });
  await st("Z-2", "[service] ตัวส่งซ้ำเคารพ tenantIds และ deadline: แถว FAILED ค้างของร้าน A ⇒ เรียกด้วย tenantIds [ร้าน B] ไม่แตะแถวร้าน A · deadline ผ่านไปแล้ว ⇒ ไม่แตะ/ไม่ส่ง · ตัวควบคุม: เรียกปกติ ⇒ แถวเปลี่ยน", async () => {
    needBuilt(); needRetry(); needFx(); const f = AGI.mod?.runAgentNotifyRetry as AnyFn;
    const k0 = kBk(B.z2, "BOOKING_CANCELLED", KA().own.memberId); const at0 = new Date(Date.now() - 3 * HOUR);
    await insertRow("ServiceMessageLog", { id: rid("sml"), tenantId: tA, unitId: uA, domain: "agency", messageKey: TPL.BKG, dedupeKey: k0, channel: "EMAIL", status: "FAILED", partyId: null, at: at0 });
    const snap = async () => { const r0 = await logRow(k0); return `${String(r0?.status)}|${new Date(String(r0?.at)).getTime()}`; };
    const s0 = await snap(); const a0 = ATTEMPTS.length;
    await withTimer(Promise.resolve(f({ tenantIds: [tB], now: new Date() })), 120_000, "retry ร้าน B");
    const s1 = await snap();
    await withTimer(Promise.resolve(f({ tenantIds: [tA], now: new Date(), deadline: Date.now() - 1_000 })), 120_000, "retry deadline");
    const s2 = await snap(); const a1 = ATTEMPTS.length;
    await withTimer(Promise.resolve(f({ tenantIds: [tA], now: new Date() })), 120_000, "retry ปกติ"); const s3 = await snap();
    await q(`DELETE FROM "ServiceMessageLog" WHERE "tenantId" = $1 AND "dedupeKey" = $2`, [tA, k0]);
    eq([s1 === s0, s2 === s0, a1 - a0, s3 !== s0], [true, true, 0, true], `แถว ${fmt([s0, s1, s2, s3])}`);
  });

  section("W", "ไม่ถดถอย: ธุรกรรมหลักไม่ขึ้นกับตัวแจ้ง · กฎอัตโนมัติ/เว็บฮุคของสองเหตุยังทำงาน");
  await st("W-1", "[service] [ไม่ถดถอย · ตัวควบคุม] ตัวส่งล่ม + ถังของผู้รับเต็ม ⇒ ร้านยกเลิกการจอง (t1) ยังสำเร็จ (CANCELLED) และไม่มีอีเมล/แถว log เกิดระหว่างคำสั่งยกเลิก (ตัวแจ้งไม่อยู่ในธุรกรรมหลัก)", async () => {
    needFx(); await fillBucket(tA, KM().own); await fillBucket(tA, KM().adm); MAIL_MODE = "throw"; const a0 = ATTEMPTS.length;
    let r: Rec;
    try { r = await shopCancelUnpaid(B.t1); } finally { MAIL_MODE = "ok"; await clearBucket(tA, KM().own); await clearBucket(tA, KM().adm); }
    eq([r.ok, String((await bk(B.t1)).status), ATTEMPTS.length - a0, (await logs()).filter((x) => x.dedupeKey.includes(B.t1)).length], [true, "CANCELLED", 0, 0], "ธุรกรรมหลัก");
  });
  await st("W-2", "[service] [ไม่ถดถอย] เว็บฮุคของร้านที่สมัครสองเหตุยังถูกจองการส่งต่อเหตุ (consumers[…] → dispatchWebhooks) — แถว WebhookDelivery ต่อเหตุของ t1 และ offered ของรอบ DX", async () => {
    needFx(); const ep = await insertRow("WebhookEndpoint", { id: rid("wh"), tenantId: tA, url: "http://127.0.0.1:9/qc-a23c-hook", secret: `qcsec${hex(8)}`, eventsJson: JSON.stringify([T_DEP, T_CXL]), active: true, updatedAt: new Date() });
    const evs = [...(await evRows([B.t1])), ...(await evRows([B.c3], [T_DEP]))]; ok(evs.length === 2, `เหตุ ${evs.length}`);
    for (const e of evs) { try { await withTimer(Promise.resolve(consumerOf(e.type)(e)), 60_000, "webhook"); } catch { /* ตัวแจ้งโยนได้ — เว็บฮุคต้องยังจอง */ } }
    eq((await q<Rec>(`SELECT "eventType" FROM "WebhookDelivery" WHERE "endpointId" = $1`, [ep])).map((r) => String(r.eventType)).sort(), [T_DEP, T_CXL].sort(), "เว็บฮุค");
  });
  await st("W-3", "[service] ไม่มีโฮสต์นอกเครื่องถูกเรียกตลอดการรัน (ทุกอีเมลไปตัวจำลอง)", () => { eq(BLOCKED.filter((h) => h !== "127.0.0.1"), [], "โฮสต์นอกเครื่อง"); });

  exitCode = cks.some((c) => c.res !== "PASS") ? 1 : 0;
} catch (e) {
  record("FATAL", "ข้อสอบล้มกลางทาง (ไม่ควรเกิด)", "FAIL", errMsg(e));
  exitCode = 1;
} finally {
  MAIL_MODE = "ok";
  try { await cleanupTenants(tenantIds); await cleanupUsers(); } catch (e) { console.log(`  ⚠️ cleanup: ${errMsg(e)}`); }
  try { const g = globalThis as unknown as { prisma?: { $disconnect?: () => Promise<void> } }; await g.prisma?.$disconnect?.(); } catch { /* */ }
  await pool.end().catch(() => undefined);
}
for (const x of INFO) console.log(`  ℹ️ ${x}`);
const by = (r: Res) => cks.filter((c) => c.res === r).map((c) => c.id);
const groupsOut: Record<string, string> = {};
for (const c of cks) { const g = c.id.replace(/-\d+$/, ""); const [p0, t0] = (groupsOut[g] ?? "0/0").split("/").map(Number); groupsOut[g] = `${(p0 ?? 0) + (c.res === "PASS" ? 1 : 0)}/${(t0 ?? 0) + 1}`; }
console.log(`\n===== QC TRIPS A2.3c · อีเมลแจ้งเอเจนซี่ (ยกเลิกรอบ · ยกเลิกการจอง · ไม่อนุมัติคำขอ) =====\nผ่าน ${by("PASS").length}/${cks.length} · ยังไม่สร้าง ${by("NOTBUILT").length} · พัง ${by("FAIL").length} · ข้าม 0 · อีเมลถึงตัวจำลอง ${ATTEMPTS.length} · โฮสต์ที่ถูกกัน ${BLOCKED.length}`);
console.log(`ต่อกลุ่ม: ${Object.entries(groupsOut).map(([g, v]) => `${g} ${v}`).join(" · ")}${PROVISIONAL.length ? `\n[ชั่วคราว]: ${PROVISIONAL.join(", ")}` : ""}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ suite: LABEL, total: cks.length, passed: by("PASS").length, notBuilt: by("NOTBUILT"), failed: [...by("FAIL"), ...by("NOTBUILT")], broken: by("FAIL"), skipped: [], provisional: PROVISIONAL, groups: groupsOut })}`);
process.exit(exitCode);
