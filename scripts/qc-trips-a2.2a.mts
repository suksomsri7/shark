// QC — TRIPS A2.2a · พอร์ทัลเอเจนซี่: รายการ/รายละเอียดการจอง · เตรียมช่อง + กรอก/แก้รายชื่อในฐานะ AGENT · วอเชอร์ฉบับเอเจนซี่ (ไม่มีราคา) · โลโก้ · ฟีดแจ้งเตือน
// oracle ของผู้เขียนข้อสอบ (รอบ 0 · เขียนก่อนสร้าง) — ผู้สร้างห้ามแก้ไฟล์นี้ (แย้ง = wo-notes · ORACLE-EDIT เฉพาะผู้คุม/ผู้เขียนข้อสอบตามมติ)
// ใบสั่ง: ledger/trips-briefs/A2.2.md ทั้งไฟล์ + "มติผู้คุม รอบ 1" ท้ายไฟล์ (มติชนะเนื้อใบ: ไม่มี portalPaxLink · ไม่มีอีเมล · B1 · M1–M6 · MINOR 1–8)
// ระดับเต็ม (TRIPS-PROCESS-LEAN §3): สิทธิ์ · แยกร้าน/บัญชี · PDPA · ราคาไม่รั่ว
// กลุ่ม: PC ตัวควบคุม · F โครง/ส่งออก/ขอบเขตไฟล์ · G ประตู/ขอบเขต (S1–S5 · S8) · B รายการ/รายละเอียด · P ผู้เดินทาง (S6 S7 B1 M1 M2 M4 MINOR1) · H ตาราง HealthView
//        V วอเชอร์ (S9 S10 · MINOR2 3) · L ปิดบัง (S11 · คีย์ต้องห้ามทุกชั้น) · LG โลโก้ (M6) · N ฟีดแจ้งเตือน (S13 · M5) · R ถัง/คิวรี (S14 · §2.5) · X fitness
// ผล: ✅ ผ่าน · 🚧 ยังไม่สร้าง (นับเป็นไม่ผ่าน · ไม่ throw ทั้งชุด) · ❌ พัง · SKIP 0
// 🔴 ร้านชั่วคราว slug `trips-a22a-*` · ตัวตน/ผู้ใช้เอเจนซี่ `a22aqc*` · อีเมล `trips-a22a-*` · ถัง rate · ไฟล์โลโก้ (FileAsset ของร้านชั่วคราว) — ลบใน finally + กวาดค้างตอนเริ่ม
// รัน: bash scripts/iso.sh bash scripts/qc-trips.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-trips-a2.2a.mts
//
// ═══════════════ สัญญาชื่อ (SN) — ผู้สร้างทำตามตรงตัว ═══════════════
// SN-1 ตัวห่อใหม่ (platform/agent-auth.ts · ต่อท้ายบล็อก A2.1a · ทุกตัว fn(token, { shopSlug, … }, meta?) → portalCall เดิม · ประตูไม่ผ่าน = NOT_FOUND เดิมทุกไบต์):
//   portalBookings(token, { shopSlug, status?: "ALL"|"HOLD"|"ACTIVE"|"NAMES_MISSING"|"CANCELLED", from?: YMD, to?: YMD, q?: string, cursor?: string })
//       → { ok:true, items: BookingRow[], nextCursor: string | null }   หน้าละ 20 · เรียง travelDate ↑ แล้ว code ↑ (OC-3)
//       from/to ไม่ส่ง = วันนี้(Asia/Bangkok)−7 .. +60 · ช่วง > 92 วัน / from > to / รูปผิด ⇒ VALIDATION · q ≤ 64 (ค้น code/agentRef ไม่สนตัวพิมพ์ · % _ \ เป็นตัวอักษร) · cursor ผิดรูป ⇒ VALIDATION
//       BookingRow คีย์ ⊆ { code, agentRef, product:{title}, travelDate, timeText, pax, status, namesMissing, holdExpiresAt, leadName } (ไม่มี depChanged · MINOR) · leadName = ผู้เดินทางคนแรก (ไม่มี ⇒ null)
//   portalBooking(token, { shopSlug, code }) → { ok:true, …BookingRow, lines:[{paxType, qty}], remitSatang, commissionSatang (CANCELLED/EXPIRED ⇒ null · MINOR), payMethod,
//       shopContact:{ name, phone|null }, passengers: AgentPax[] | null (ACCOUNTING ⇒ null), slotsMissing: number, voucherReady: boolean, cancel: "CONTACT_SHOP" }
//   portalPaxPrepare(token, { shopSlug, code }) → { ok:true, passengerIds: string[], created: number }  (ถังเขียน · OWNER/ADMIN/SALES · ซ้ำ = created 0 ids เดิม · audit trips.passenger.slots_created via AGENT)
//   portalPaxSave(token, { shopSlug, code, passengerId, expectedRev, idempotencyKey, fields?, health?, guardian?, isMinorDeclared? }) → { ok:true, rev, formStatus, healthErased, replayed? } (WriteOut เดิม)
//   portalVoucher(token, { shopSlug, code, lang?: "th"|"en" }) → { ok:true, voucher: VoucherVM }
//   portalLogo(token, { shopSlug }) → { ok:true, url: string | null }
//   portalSetLogo(token, { shopSlug, file: { contentType, data: Uint8Array } }, meta?: { now?: Date; storage?: { put?, del? } }) → { ok:true, url }   (OC-6: meta.storage = ตัวฉีดที่เก็บไฟล์ของข้อสอบ · เว็บไม่ส่ง)
//   portalAlerts(token, { shopSlug }) → { ok:true, items: Alert[] }  ≤ 20 · ACCOUNTING ⇒ []
//   🔴 ไม่มีชื่อ portalPaxLink ส่งออกจาก agent-auth / agency/agent-side / agency/agent-portal (B2)
// SN-2 AgentPax (มุมมองเต็ม · view "FULL") คีย์ ⊆ { passengerId, rev, view, editable, fullName, nationality, sex, dob, docType, docMasked, docExpiry, phone, pickupHotel, finSize, certLevel,
//       diveCount, isMinor, formStatus, missing, fixReason, health, waiver:{status}, documents:[{kind, uploadedAt, deleted}] }
//       dob ปิดบังตาม trips.pdpa.maskOnScreen (ค่าจริงเต็มไม่อยู่ในผล) · documents ไม่มี MEDICAL (M3) · ไม่มี docNumber/URL/fileId/guardian/identityVerified/คำตอบสุขภาพ
//     แถวที่ลูกค้าส่งเองผ่าน LINK (answers.submittedVia = "LINK") ⇒ view "LIMITED" คีย์ตรงตัว { passengerId, rev, view, editable, fullName, formStatus, missing, pickupHotel } (M1 ⚖️)
//     editable: "ALL" (PENDING/NEEDS_FIX ไม่ใช่ LINK) · "PICKUP_ONLY" (VERIFIED · SUBMITTED · ส่งผ่าน LINK — OC-4) · "NONE" (การจองปิดรับ)
// SN-3 ตาราง HealthView (passengers-core 7 ค่า) → health ที่เอเจนซี่เห็น (OC-5 · M3 ไม่เผยเหตุ):
//       NOT_COLLECTED→NOT_REQUIRED · MISSING→MISSING · PROVIDED→PROVIDED · DECLINED→PROVIDED · WITHDRAWN→MISSING · GUARDIAN_REQUIRED→MISSING · PURGED→NOT_REQUIRED
// SN-4 ทางเขียน AGENT (passengers.ts · Writer {via:"AGENT"; agentAccountId; memberId} → writeCore เดิม):
//       health/guardian (A34 ปิด) ⇒ FORBIDDEN SENSITIVE_PERMISSION · isMinorDeclared ⇒ FORBIDDEN · fields.docNumber = null ⇒ FORBIDDEN (B1)
//       dob เปลี่ยน ขณะ health ∉ {MISSING, NOT_COLLECTED} หรือ waiver SIGNED ⇒ STATE_CONFLICT reason CONTACT_SHOP (B1)
//       editable PICKUP_ONLY + ช่องอื่นนอก pickupHotel ⇒ STATE_CONFLICT reason CONTACT_SHOP (M1) · การจองปิด/หลัง endsAt/TRAVELLED/ลบ PII ⇒ STATE_CONFLICT reason BOOKING_CLOSED
//       T30 ใช้กับ AGENT (VALIDATION PASSPORT_CUTOFF_PASSED เหมือน LINK) · คีย์อินพุตอื่น ⇒ VALIDATION · ส่งครบ ⇒ answers.submittedVia = "AGENT" (M2)
//       keyHash = mac(["trips.t08.key", `ag:<agentAccountId>:<memberId>`, idempotencyKey]) · audit trips.passenger.updated after.via = "AGENT" · ไม่มี agentUserId ในแถวร้าน (actorId ≠ agentUserId)
//       อ่านการจองซ้ำ FOR SHARE ใน tx (MINOR 1) ⇒ ถูกยกเลิกแทรก = BOOKING_CLOSED
// SN-5 VoucherVM คีย์ ⊆ { brand:{agentName, logoUrl}, agentRef, code, product:{title}, date, timeText, guests:[{paxType, qty}], leadName, pickup, included, operatedBy, contact, qr, state }
//       state: VALID (CONFIRMED/PART_PAID/PAID · qr = bookVoucherQrPayload(tenantId, code)) · NOT_YET (HOLD) · CANCELLED · EXPIRED · DEPARTURE_CANCELLED (แถวผลของรอบปัจจุบัน) · TRAVELLED — นอกจาก VALID qr = null
//       ไม่มีช่อง/ค่าเงินใด ๆ (คีย์และค่าตัวเลข/สตริงทุกชั้น) · ทุกบทบาทเปิดได้
// SN-6 Alert คีย์ ⊆ { kind, code, at, title, travelDate } (OC-7) · kind ∈ HOLD_EXPIRING · REQUEST_DECIDED · NAMES_MISSING · DEPARTURE_CANCELLED · BOOKING_CANCELLED_BY_SHOP
//       ช่วง: hold ≤ 6 ชม. · เดินทาง ≤ 3 วัน · คำขอ 72 ชม. · ยกเลิก 7 วัน (ค่าคงที่ · มติข้อ 10) · SALES = การจองของตัวเอง (hold ทั้งบัญชี)
// SN-7 รหัสผิดพลาด: NOT_FOUND (ประตู/ขอบเขต · รูปเดียวทุกไบต์) · FORBIDDEN (บทบาท ก่อนแตะ id · ข้อมูลอ่อนไหว) · VALIDATION · STATE_CONFLICT (reason BOOKING_CLOSED/CONTACT_SHOP/rev) · IDEMPOTENCY_CONFLICT · RATE_LIMITED
//       ถังเขียน A2.1 (agency:portal:write:<t>:<acc>:<member> 200/ชม. แล้วบัญชี 600) ก่อนแตะ id · ถังอ่าน A2.1 (600/2,000)
//
// ═══════════════ OC (จุดที่ใบไม่ชัด · เลือกค่าที่ปลอดภัยที่สุด) ═══════════════
// OC-1 ผลของตัวห่อเป็นแบบแบน (flat) เหมือน A2.1 · วอเชอร์ห่อใน { voucher }
// OC-2 ACCOUNTING: portalBooking.passengers = null · leadName ยังแสดง (MINOR) · ฟีด = [] · เขียน/เตรียม/ตั้งโลโก้ = FORBIDDEN ก่อนแตะ id
// OC-3 ลำดับรายการ travelDate ↑ แล้ว code ↑ · cursor ทึบ (รูปผิด ⇒ VALIDATION)
// OC-4 SUBMITTED ที่ไม่ได้มาจาก LINK ก็แก้ได้แค่ pickupHotel (มติข้อ 3 ประโยคแรก: เขียนได้เมื่อ formStatus ∈ {PENDING, NEEDS_FIX}) — แก้ต่อ = ร้านส่ง NEEDS_FIX
// OC-5 ตาราง HealthView ตาม SN-3 (DECLINED/WITHDRAWN/GUARDIAN_REQUIRED/PURGED ไม่เผยเหตุ)
// OC-6 ตัวฉีดที่เก็บไฟล์ผ่าน meta.storage ของ portalSetLogo (QC ไม่มี Bunny) · magic bytes ตรวจก่อนเก็บ · ชนิดที่ประกาศต้องตรงไบต์
// OC-7 ฟีดอนุญาต title (ชื่อทริป) + travelDate เพิ่ม (มติข้อ 7 "รหัส/ชื่อทริป/วัน") · ไม่มีชื่อ/เบอร์ผู้เดินทางหรือผู้จอง
// OC-8 งบคิวรี portalBookings: (หน้าเต็ม) − (ฐานประตู+ถัง วัดจากคำขอที่ถังบัญชีเต็ม) ≤ 6 · หน้า 20 แถว = หน้า 3 แถว (ไม่มี N+1) [ชั่วคราว]
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { randomBytes } from "node:crypto";
import { execFileSync, spawnSync } from "node:child_process";
import { isDeepStrictEqual } from "node:util";
import pg from "pg";
import { loadTripsQcEnv } from "./trips-qc-env.mjs";
import { PRODUCT_RACHA } from "./trips-fixture.mjs";

const LABEL = "qc-trips-a2.2a";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
loadTripsQcEnv(LABEL);
if (process.env.CI) { console.error(`🔴 ${LABEL}: ห้าม export CI (with-gate-lock ข้าม flock)`); process.exit(4); }
if (process.env.APP_ENV === "production" || process.env.VERCEL_ENV === "production") { console.error(`🔴 ${LABEL}: APP_ENV=production`); process.exit(4); }
if (!process.env.SESSION_SECRET || process.env.SESSION_SECRET.length < 32) process.env.SESSION_SECRET = `qc-a22a-session-${"s".repeat(40)}`;
if (!process.env.INTEGRATIONS_CREDENTIALS_KEY || process.env.INTEGRATIONS_CREDENTIALS_KEY.trim().length < 32) process.env.INTEGRATIONS_CREDENTIALS_KEY = `qc-a22a-${"k".repeat(40)}`;
process.env.RESEND_API_KEY = "";
pg.defaults.parseInputDatesAsUTC = true;
const BASE_SHA = "636358349";
const RUN_START = new Date();

type Rec = Record<string, unknown>;
type AnyFn = (...a: unknown[]) => unknown;
// ═══════════════ harness ═══════════════
type Res = "PASS" | "FAIL" | "NOTBUILT";
const cks: { id: string; res: Res; why: string }[] = [];
class AssertFail extends Error {}
class NotBuilt extends Error {}
const PROVISIONAL: string[] = [];
const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e)).replace(/\s+/g, " ").slice(0, 300);
const fmt = (v: unknown): string => { try { return (JSON.stringify(v, (_k, x) => (typeof x === "bigint" ? `${x}n` : x instanceof Uint8Array ? `<${x.length}B>` : x)) ?? String(v)).slice(0, 320); } catch { return String(v); } };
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
const read = (rel: string) => (existsSync(join(ROOT, rel)) ? readFileSync(join(ROOT, rel), "utf8") : "");
const stripComments = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`\\])\/\/[^\n]*/g, "$1");
const tryImport = async (spec: string): Promise<{ mod: Rec | null; err: string }> => { try { return { mod: asRec(await import(spec)), err: "" }; } catch (e) { return { mod: null, err: errMsg(e) }; } };
const git = (args: string[]) => { try { return execFileSync("git", ["-C", ROOT, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }); } catch { return ""; } };
const STAMP = `${Date.now().toString(36)}${randomBytes(2).toString("hex")}`;
const hex = (n = 6) => randomBytes(n).toString("hex");
const rid = (p: string) => `a22aqc${p}${Date.now().toString(36)}${hex(3)}`.toLowerCase();
const SLUG = "trips-a22a-";
const EMAIL_PREFIX = "trips-a22a-";
const IDN_MARK = "a22aqc";
const HOUR = 3_600_000, DAY = 86_400_000;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const key = (p = "k") => `qcA22a${p}${hex(6)}`;
const num = (v: unknown): number => (typeof v === "bigint" ? Number(v) : typeof v === "number" ? v : typeof v === "string" && /^-?\d+$/.test(v) ? Number(v) : NaN);
const BKK = (ymd: string, hm: string) => new Date(`${ymd}T${hm}:00+07:00`);
const ymdOf = (v: unknown): string => (v instanceof Date ? `${v.getFullYear()}-${String(v.getMonth() + 1).padStart(2, "0")}-${String(v.getDate()).padStart(2, "0")}` : String(v ?? "").slice(0, 10));
const ymdBkk = (ms: number) => new Date(ms + 7 * HOUR).toISOString().slice(0, 10);
const ADULT = PRODUCT_RACHA.adultSatang, PARK = PRODUCT_RACHA.parkAdultSatang;
const DEP_DATE = "2027-03-10", DEP2_DATE = "2027-03-11", DEP3_DATE = "2027-03-12";
const MARCH = { from: "2027-03-01", to: "2027-03-31" };
// เลขคิดมือ (ระดับ B 15% · ไม่จด VAT · WHT 3% gross-up · ค่าอุทยานเก็บแทน): ส่งร้าน = ผู้ใหญ่×(350,000+60,000) − 15%×ผู้ใหญ่×350,000 + 3%×คอมฯ
const remitOf = (n: number) => n * (ADULT + PARK) - Math.round(0.15 * n * ADULT) + Math.round(0.03 * Math.round(0.15 * n * ADULT));
const AUTH_FILE = "src/lib/platform/agent-auth.ts", SIDE_FILE = "src/lib/modules/agency/agent-side.ts", PORTAL_FILE = "src/lib/modules/agency/agent-portal.ts";
const NEW_FNS = ["portalBookings", "portalBooking", "portalPaxPrepare", "portalPaxSave", "portalVoucher", "portalLogo", "portalSetLogo", "portalAlerts"] as const;
type NewFn = (typeof NEW_FNS)[number];
const AGENT_HEALTH: Record<string, string> = { NOT_COLLECTED: "NOT_REQUIRED", MISSING: "MISSING", PROVIDED: "PROVIDED", DECLINED: "PROVIDED", WITHDRAWN: "MISSING", GUARDIAN_REQUIRED: "MISSING", PURGED: "NOT_REQUIRED" };
// ORACLE-EDIT A2.2b (ผู้เขียนข้อสอบ · มติผู้คุมรอบ 4 Q10): คีย์ใหม่ที่อนุญาต — แถวรายการ bookedAt payMethod (D2 D12) · รายละเอียด tz fields departureCancelled (D1 D5 D7) · มุมมองเต็ม birthPlace lastDiveAt (D5) · ฟีด tz-ไม่มี/titles (D4) · วอเชอร์ guests[].label (D3)
const ROW_KEYS = ["code", "agentRef", "product", "travelDate", "timeText", "pax", "status", "namesMissing", "holdExpiresAt", "leadName", "bookedAt", "payMethod"];
const DETAIL_KEYS = [...ROW_KEYS, "tz", "fields", "departureCancelled", "lines", "remitSatang", "commissionSatang", "payMethod", "shopContact", "passengers", "slotsMissing", "voucherReady", "cancel", "ok"];
const PAX_FULL = ["passengerId", "rev", "view", "editable", "fullName", "nationality", "sex", "dob", "docType", "docMasked", "docExpiry", "phone", "pickupHotel", "finSize", "certLevel", "diveCount", "isMinor", "formStatus", "missing", "fixReason", "health", "waiver", "documents", "birthPlace", "lastDiveAt" /* ORACLE-EDIT A2.2b (D5 · FULL เท่านั้น) */];
const PAX_LIMITED = ["editable", "formStatus", "fullName", "missing", "passengerId", "pickupHotel", "rev", "view"];
const VOUCHER_KEYS = ["brand", "agentRef", "code", "product", "date", "timeText", "guests", "leadName", "pickup", "included", "operatedBy", "contact", "qr", "state"];
const ALERT_KEYS = ["kind", "code", "at", "title", "travelDate", "titles" /* ORACLE-EDIT A2.2b (D4) */];
const FORBIDDEN_KEYS = ["policySnapshot", "priceTrace", "refId", "rateSource", "priceSource", "cost", "costSatang", "grossSatang", "payable", "payableSatang", "cancelReason", "salesStaffId", "createdById", "bookerPartyId",
  "agentUserId", "identityId", "tenantId", "agentAccountId", "bookingId", "departureId", "productId", "unitId", "itemId", "id", "docNumber", "docNumberEnc", "guardian", "guardianConsent", "identityVerified", "allergies", "conditions", "fileId", "url", "answers", "waiverEvidence", "memberId", "logoFileId"];

// ═══════════════ pg + พูลแอปที่นับคิวรีได้ (แบบ a2.1a) ═══════════════
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 30 });
const QLOG: string[] = [];
let QLOGGING = false, APP_POOL_ERR = "";
const appPool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 12 });
appPool.on("connect", (client: pg.PoolClient) => {
  const cl = client as unknown as Rec; const orig = (cl.query as AnyFn).bind(client);
  cl.query = (...a: unknown[]) => { if (QLOGGING) { const x = a[0]; QLOG.push(typeof x === "string" ? x : String(R(x).text ?? "")); } return orig(...a); };
});
appPool.on("error", () => undefined);
async function presetAppPrisma(): Promise<void> {
  try {
    const g = globalThis as unknown as { prisma?: unknown };
    if (g.prisma) { APP_POOL_ERR = "มี prisma อยู่ก่อนแล้ว"; return; }
    const PCm = (await import("@prisma/client")) as unknown as Rec, AD = (await import("@prisma/adapter-pg")) as unknown as Rec;
    const adapter = new (AD.PrismaPg as new (p: unknown) => Rec)(appPool);
    g.prisma = new (PCm.PrismaClient as new (o: unknown) => unknown)({ adapter, transactionOptions: { timeout: 30_000, maxWait: 10_000 } });
  } catch (e) { APP_POOL_ERR = errMsg(e); }
}
const q = async <T extends pg.QueryResultRow = Rec>(sql: string, params: unknown[] = []) => {
  for (let i = 0; ; i++) { try { return (await pool.query<T>(sql, params)).rows; } catch (e) { if (i < 2 && /ECONNRESET|terminat/i.test(errMsg(e))) { await sleep(1500); continue; } throw e; } }
};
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
  let pending = TENANT_TABLES.filter((t) => t !== "Tenant");
  for (let pass = 0; pass < 14 && pending.length; pass++) { const next: string[] = []; for (const t of pending) { try { await pool.query(`DELETE FROM "${t}" WHERE "tenantId" = ANY($1::text[])`, [tids]); } catch { next.push(t); } } pending = next; }
  if (pending.length) console.log(`  ⚠️ cleanup: ลบไม่หมด ${pending.join(", ")}`);
  try { await pool.query(`DELETE FROM "Tenant" WHERE id = ANY($1::text[])`, [tids]); } catch (e) { console.log(`  ⚠️ cleanup tenant: ${errMsg(e)}`); }
}
const codeIds: string[] = [];
async function cleanupUsers() {
  const us = (await q<{ id: string }>(`SELECT id FROM "User" WHERE email LIKE $1`, [`${EMAIL_PREFIX}%`])).map((r) => r.id);
  if (us.length) { for (const t of ["Membership", "Session"]) { try { await pool.query(`DELETE FROM "${t}" WHERE "userId" = ANY($1::text[])`, [us]); } catch { /* */ } } await pool.query(`DELETE FROM "User" WHERE id = ANY($1::text[])`, [us]); }
  try {
    const au = (await q<{ id: string }>(`SELECT u.id FROM "AgentUser" u LEFT JOIN "AgentIdentity" i ON i.id = u."identityId" WHERE u."displayName" LIKE $1 OR i."displayName" LIKE $1`, [`${IDN_MARK}%`])).map((r) => r.id);
    if (au.length) for (const t of ["AgentLogin", "AgentSession"]) await pool.query(`DELETE FROM "${t}" WHERE "agentUserId" = ANY($1::text[])`, [au]);
    await pool.query(`DELETE FROM "AgentLogin" WHERE subject LIKE $1`, [`${EMAIL_PREFIX}%`]);
    await pool.query(`DELETE FROM "AgentLoginCode" WHERE id = ANY($1::text[]) OR "createdAt" >= $2`, [codeIds, RUN_START]);
    if (au.length) await pool.query(`DELETE FROM "AgentUser" WHERE id = ANY($1::text[])`, [au]);
    await pool.query(`DELETE FROM "AgentIdentity" WHERE "displayName" LIKE $1`, [`${IDN_MARK}%`]);
  } catch (e) { console.log(`  ⚠️ ลบตัวตนเอเจนซี่: ${errMsg(e)}`); }
}
const tenantIds: string[] = [];

let exitCode = 1;
try {
  try {
    const stale = (await q<{ id: string }>(`SELECT id FROM "Tenant" WHERE slug LIKE $1`, [`${SLUG}%`])).map((r) => r.id);
    if (stale.length) { console.log(`  🧹 กวาดร้านค้าง ${stale.length}`); await cleanupTenants(stale); }
    await cleanupUsers();
  } catch (e) { console.log(`  ⚠️ กวาดค้าง: ${errMsg(e)}`); }

  await presetAppPrisma();
  const TRI = await tryImport("@/lib/modules/trips");
  const PAXM = await tryImport("@/lib/modules/trips/passengers");
  const AGI = await tryImport("@/lib/modules/agency");
  const AGS = await tryImport("@/lib/modules/agency/agent-side");
  const APM = await tryImport("@/lib/modules/agency/agent-portal");
  const AU = await tryImport("@/lib/platform/agent-auth");
  const SETI = await tryImport("@/lib/core/settings");
  const BOOKM = await tryImport("@/lib/platform/trips-book");
  const PUBI = await tryImport("@/lib/platform/trips-public");
  const LKM = await tryImport("@/lib/modules/agency/links");
  const fnOf = (m: { mod: Rec | null; err: string }, n: string, where: string): AnyFn => { const f = m.mod?.[n]; if (typeof f !== "function") throw new AssertFail(`${where} ไม่มี ${n}${m.err ? ` (${m.err.slice(0, 80)})` : ""}`); return f as AnyFn; };
  const T = (n: string) => fnOf(TRI, n, "facade trips");
  const PX = (n: string) => fnOf(PAXM, n, "trips/passengers");
  const AG = (n: string) => fnOf(AGI, n, "facade agency");
  const AS = (n: string) => fnOf(AGS, n, "agency/agent-side");
  const AUo = (n: string) => fnOf(AU, n, "platform/agent-auth");
  const S = (n: string) => fnOf(SETI, n, "settings");
  /** ตัวห่อของใบ (ยังไม่มี ⇒ 🚧) */
  const PF = (n: NewFn): AnyFn => { const f = AU.mod?.[n]; if (typeof f !== "function") throw new NotBuilt(`platform/agent-auth ไม่ส่งออก ${n}`); return f as AnyFn; };
  const needP = (...ns: NewFn[]) => { for (const n of ns) PF(n); };
  const call = async (f: AnyFn, ...a: unknown[]): Promise<Rec> => { try { const r = await f(...a); return Array.isArray(r) ? { ok: true, value: r } : asRec(r) ?? { ok: "NONE", raw: r }; } catch (e) { if (e instanceof NotBuilt) throw e; return { ok: "THROW", e: errMsg(e) }; } };
  const V = (r: Rec, what: string): Rec => { ok(r.ok === true, `${what}: ${fmt(r)}`); return R(r.value ?? r); };
  const reasonOf = (r: Rec) => r.reason ?? R(r.details).reason;
  const codeR = (r: Rec, code: string | string[], what: string, reason?: string) => {
    const cs = Array.isArray(code) ? code : [code];
    ok(r.ok === false && cs.includes(String(r.code)), `${what}: ต้อง ${cs.join("|")} ได้ ${fmt(r)}`);
    if (reason) ok(String(reasonOf(r)) === reason, `${what}: reason ต้อง ${reason} ได้ ${fmt(reasonOf(r))}`);
  };
  const deepKeys = (v: unknown, out: string[] = []): string[] => { if (Array.isArray(v)) v.forEach((x) => deepKeys(x, out)); else { const o = asRec(v); if (o) for (const [k0, x] of Object.entries(o)) { out.push(k0); deepKeys(x, out); } } return out; };
  const deepLeaves = (v: unknown, out: (string | number)[] = []): (string | number)[] => { if (typeof v === "string" || typeof v === "number") out.push(v); else if (Array.isArray(v)) v.forEach((x) => deepLeaves(x, out)); else { const o = asRec(v); if (o) for (const x of Object.values(o)) deepLeaves(x, out); } return out; };
  // ORACLE-EDIT A2.2b (มติรอบ 4 D5): ยกเว้นเฉพาะ "คีย์ชื่อช่องภายในอ็อบเจกต์ `fields` ที่ค่าเป็น OPTIONAL/REQUIRED" (สเปกช่อง) — คีย์ต้องห้ามที่อื่น/ค่าอื่นยังถูกจับ (ตัวควบคุม PC-4)
  const SPEC_VAL = new Set(["OPTIONAL", "REQUIRED"]);
  const keysForScan = (v: unknown, out: string[] = []): string[] => {
    if (Array.isArray(v)) v.forEach((x) => keysForScan(x, out));
    else { const o = asRec(v); if (o) for (const [k0, x] of Object.entries(o)) {
      if (k0 === "fields" && asRec(x)) { for (const [fk, fv] of Object.entries(asRec(x) ?? {})) { if (!(typeof fv === "string" && SPEC_VAL.has(fv))) out.push(fk); keysForScan(fv, out); } out.push(k0); continue; }
      out.push(k0); keysForScan(x, out); } }
    return out;
  };
  const forbiddenIn = (v: unknown) => [...new Set(keysForScan(v).filter((k0) => FORBIDDEN_KEYS.includes(k0)))];
  const OUT: { fn: NewFn; r: Rec; who: string }[] = [];

  // ═══════════════ PC-1 ═══════════════
  section("PC", "ตัวควบคุมของเครื่องมือข้อสอบ (เขียวก่อนมีงาน)");
  await st("PC-1", "[db] ฐานต่อได้ · ตารางที่ใช้มีครบ · พูลแอปของข้อสอบใช้ได้ · เลขคิดมือ: ส่งร้าน 1/2/6/7 ผู้ใหญ่ = 359,075 / 718,150 / 2,154,450 / 2,513,525", async () => {
    for (const t of ["AgentAccount", "AgentAccountMember", "TripBooking", "TripPassenger", "TripDocument", "TripDepartureCancelOutcome", "FileAsset", "AuditLog", "ChatRateBucket"]) ok((await cols(t)).length > 0, `ไม่มีตาราง ${t}`);
    ok(!APP_POOL_ERR, `พูลแอป: ${APP_POOL_ERR}`);
    eq([remitOf(1), remitOf(2), remitOf(6), remitOf(7)], [359_075, 718_150, 2_154_450, 2_513_525], "เลขคิดมือ");
  });

  await st("PC-4", "[pure] ORACLE-EDIT A2.2b ตัวควบคุมตัวสแกนคีย์ต้องห้าม: fields{docNumber:REQUIRED} ไม่นับ · fields{docNumber:<เลขจริง>} นับ · docNumber นอก fields นับ · fields ซ้อนใน passengers[] ที่มี docNumber เลขจริงนับ", () => {
    eq([forbiddenIn({ fields: { docNumber: "REQUIRED", allergies: "OPTIONAL" } }), forbiddenIn({ fields: { docNumber: "AB1234567" } }), forbiddenIn({ x: { docNumber: "REQUIRED" } }), forbiddenIn({ passengers: [{ docNumber: "QX1" }], fields: { phone: "OPTIONAL" } })],
      [[], ["docNumber"], ["docNumber"], ["docNumber"]], "ตัวสแกน");
  });
  // ═══════════════ ฟิกซ์เจอร์ ═══════════════
  const tA = rid("ta"), tB = rid("tb"), uA = rid("ua"), uB = rid("ub");
  const SA = `${SLUG}${STAMP}-a`, SB = `${SLUG}${STAMP}-b`;
  const SHOP_A_NAME = `ร้านทดสอบ A22 ${STAMP}`;
  const USR: Record<string, string> = {}; const TIER: Record<string, string> = {};
  type Prod = { id: string; opt: string; unit: string; tenant: string; pt: Record<string, string> };
  const PRD: Record<string, Prod> = {};
  type AgUser = { userId: string; memberId: string; email: string; token: string };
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
  const mkProd = async (k0: string, tenantId: string, unitId: string) => {
    const id = rid(`p${k0}`), opt = rid(`o${k0}`);
    await insertRow("TripProduct", { id, tenantId, unitId, slug: `a22aqc-${k0}-${STAMP}`.toLowerCase().replace(/[^a-z0-9-]/g, ""), productType: "TOUR", sourceKind: "OWN", status: "ACTIVE", title: JSON.stringify({ th: `ทริปทดสอบ ${k0}`, en: `Test trip ${k0}` }), body: "{}", currency: "THB", deepDive: false, crossBorder: false, publishedAt: new Date("2026-10-01T00:00:00Z"), updatedAt: new Date() });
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
  const AL = "23456789ABCDEFGHJKMNPQRSTVWXYZ";
  const mkAgency = async (k0: string, tenant: string, o: { idn?: string } = {}): Promise<Ag> => {
    let idn = o.idn ?? "";
    if (!idn) { idn = rid(`i${k0}`); await insertRow("AgentIdentity", { id: idn, displayName: `${IDN_MARK} ${k0} ${STAMP}`, publicCode: `AG-${Array.from(randomBytes(6)).map((b) => AL[b % AL.length]).join("")}`, status: "ACTIVE", updatedAt: new Date() }); }
    const acc = rid(`acc${k0}`);
    await insertRow("AgentAccount", { id: acc, tenantId: tenant, identityId: idn, kind: "AGENT", code: `Q${k0}${hex(2)}`.toUpperCase().slice(0, 20), status: "ACTIVE", tierId: TIER[tenant] ?? null, partyId: rid("party"), unitIds: [tenant === tA ? uA : uB], legalName: `${IDN_MARK} บจก. ${k0}`, payeeType: "TH_JURISTIC", country: "TH", vatRegistered: false, approvedAt: new Date(), updatedAt: new Date() });
    await insertRow("AgentBalance", { agentAccountId: acc, tenantId: tenant, updatedAt: new Date() });
    AGY[k0] = { k: k0, acc, idn, tenant, u: {} }; return AGY[k0];
  };
  const mkAgUser = async (k0: string, tag: string, role: string) => {
    const a = AGY[k0]; const userId = rid("agu"); const email = `${EMAIL_PREFIX}${k0}-${tag}-${STAMP}@example.test`.toLowerCase();
    await insertRow("AgentUser", { id: userId, identityId: a.idn, displayName: `${IDN_MARK} ${k0} ${tag}`, role, status: "ACTIVE", updatedAt: new Date() });
    await insertRow("AgentLogin", { id: rid("lg"), agentUserId: userId, kind: "EMAIL", providerId: "email", subject: email, verifiedAt: new Date() });
    const memberId = rid("mem");
    await insertRow("AgentAccountMember", { id: memberId, tenantId: a.tenant, agentAccountId: a.acc, agentUserId: userId, role, active: true, addedByAgentUserId: userId, updatedAt: new Date() });
    a.u[tag] = { userId, memberId, email, token: "" }; return a.u[tag];
  };
  const mails: { to: string; code: string }[] = [];
  const AUTH_DEPS: Rec = { sendAgentMail: async (m: unknown) => { const r = R(m); mails.push({ to: String(r.to ?? ""), code: typeof r.code === "string" ? r.code : "" }); }, rateLimit: async () => ({ ok: true, count: 1 }) };
  const loginMeta = (): Rec => ({ clientKey: `qc-${hex(6)}`, ip: `10.${randomBytes(1)[0]}.${randomBytes(1)[0]}.${randomBytes(1)[0]}`, userAgent: "qca22a-oracle", deps: AUTH_DEPS });
  const loginAs = async (u: AgUser): Promise<string> => {
    const r1 = R(await AUo("requestAgentLoginCode")({ email: u.email }, loginMeta())); ok(r1.ok === true, `ขอรหัส ${u.email}: ${fmt(r1)}`); codeIds.push(String(r1.codeId));
    const code = [...mails].reverse().find((m) => m.to === u.email)?.code; ok(code, `ไม่มีรหัส ${u.email}`);
    const r2 = R(await AUo("verifyAgentLoginCode")({ email: u.email, codeId: r1.codeId, code }, loginMeta())); ok(r2.ok === true && typeof r2.token === "string", `ยืนยันรหัส: ${fmt(r2)}`);
    u.token = String(r2.token); return u.token;
  };
  const tok = (k0: string, tag = "own"): string => { const u = AGY[k0]?.u[tag]; ok(u?.token, `ไม่มี token ${k0}:${tag} (${setupErr || "ยังไม่ตั้ง"})`); return u.token; };
  const actor = (k0: string, tag = "own"): Rec => ({ agentUserId: AGY[k0].u[tag].userId });
  const mkDep = async (prod: string, o: { date?: string; capacity?: number } = {}): Promise<string> => {
    const p = PRD[prod]; const date = o.date ?? DEP_DATE; const startsAt = new Date(BKK(date, "08:00").getTime() + (seq++ % 500) * 60_000); const id = rid("d");
    await insertRow("TripDeparture", { id, tenantId: p.tenant, unitId: p.unit, productId: p.id, optionId: p.opt, scheduleId: null, localDate: date, startsAt, endsAt: new Date(startsAt.getTime() + 8 * HOUR),
      status: "OPEN", capacity: o.capacity ?? 120, sold: 0, held: 0, reserved: 0, minPax: null, cutoffAt: startsAt, version: 0, updatedAt: new Date() });
    return id;
  };
  const fxHold = async (depId: string, acc: string, qp: number, expiresIn = 3 * HOUR): Promise<string> => {
    const d = (await q<Rec>(`SELECT * FROM "TripDeparture" WHERE id = $1`, [depId]))[0]; const id = rid("h");
    await insertRow("TripHold", { id, tenantId: d.tenantId, unitId: d.unitId, departureId: depId, bookingId: null, channel: "AGENT_PORTAL", agentAccountId: acc, allotmentId: null, qtyPublic: qp, qtyAllot: 0, unitIds: [], purpose: "AGENT_HOLD",
      capKeyHash: hex(32), requestHash: hex(32), idempotencyKey: `ag:${acc}:qc${hex(6)}`, status: "ACTIVE", expiresAt: new Date(Date.now() + expiresIn), updatedAt: new Date() });
    await q(`UPDATE "TripDeparture" SET held = held + $2 WHERE id = $1`, [depId, qp]);
    return id;
  };
  const BOOKER = { name: "Jonas Weber", phone: "+66812345678", email: "jonas@example.invalid" };
  /** การจองเอเจนซี่ผ่านทางเดิม A1.5 (hold ดิบ → confirmAgentBooking) */
  const agBook = async (k0: string, tag: string, dep: string, prod: string, qty: number): Promise<string> => {
    const h = await fxHold(dep, AGY[k0].acc, qty);
    const r = await call(AS("confirmAgentBooking"), actor(k0, tag), { holdId: h, pax: [{ paxTypeId: PRD[prod].pt.ADULT, qty }], booker: BOOKER, agentRef: `PTD-${hex(2)}`, expectedRemitSatang: remitOf(qty), idempotencyKey: key("cf") }, { now: new Date() });
    ok(r.ok === true && typeof r.bookingId === "string", `ยืนยัน ${k0}:${tag}: ${fmt(r)}`); return String(r.bookingId);
  };
  const staffCtx = (tenant = tA, unit = uA, u = "oa"): Rec => ({ tenantId: tenant, unitId: unit, channel: "COUNTER", actor: { kind: "STAFF", userId: USR[u] }, now: new Date(), locale: "th" });
  const bk = async (id: string) => (await q<Rec>(`SELECT * FROM "TripBooking" WHERE id = $1`, [id]))[0] ?? {};
  const codeOf = async (id: string) => String((await bk(id)).code ?? "");
  const paxRows = async (bookingId: string) => q<Rec>(`SELECT * FROM "TripPassenger" WHERE "bookingId" = $1 ORDER BY "createdAt", id`, [bookingId]);
  const paxRow = async (id: string) => (await q<Rec>(`SELECT * FROM "TripPassenger" WHERE id = $1`, [id]))[0] ?? {};
  const slots = async (bookingId: string, tenant = tA, unit = uA, u = "oa") => { const r = R(await PX("ensurePassengerSlots")(staffCtx(tenant, unit, u), { bookingId })); ok(r.ok === true, `ensurePassengerSlots: ${fmt(r)}`); return (await paxRows(bookingId)).map((x) => String(x.id)); };
  const setPax = async (id: string, cols0: Rec) => { const ks = Object.keys(cols0); await q(`UPDATE "TripPassenger" SET ${ks.map((k0, i) => `"${k0}" = $${i + 2}${k0 === "answers" || k0 === "waiverEvidence" || k0 === "guardianConsent" ? "::jsonb" : ""}`).join(", ")} WHERE id = $1`, [id, ...ks.map((k0) => { const x = cols0[k0]; return x !== null && typeof x === "object" && !(x instanceof Date) ? JSON.stringify(x) : x; })]); };
  const auditsOf = async (targetId: string) => q<Rec>(`SELECT action, "actorType"::text AS "actorType", "actorId", after FROM "AuditLog" WHERE "targetId" = $1 ORDER BY "createdAt"`, [targetId]);
  const countOf = async (sql: string, p: unknown[]) => num((await q<{ n: number }>(sql, p))[0]?.n ?? -1);
  const B: Record<string, string> = {}; const BC: Record<string, string> = {}; const D: Record<string, string> = {};
  const PAX: Record<string, string[]> = {};
  const TODAY2 = ymdBkk(Date.now() + 2 * DAY);
  let LINK_BOOKING = "";
  try {
    for (const [t, k0, slug] of [[tA, "a", SA], [tB, "b", SB]] as const) { await insertRow("Tenant", { id: t, name: k0 === "a" ? SHOP_A_NAME : `ร้านทดสอบ A22 b ${STAMP}`, slug, status: "ACTIVE", updatedAt: new Date() }); tenantIds.push(t); }
    for (const [u, t] of [[uA, tA], [uB, tB]] as const) await insertRow("BusinessUnit", { id: u, tenantId: t, type: "TRIPS", status: "ACTIVE", name: `หน่วย ${u.slice(-5)}`, slug: `${SLUG}${u.slice(-8)}-${STAMP}`, settings: JSON.stringify({ timezone: "Asia/Bangkok" }), updatedAt: new Date() });
    await mkUser(tA, "oa", "OWNER"); await mkUser(tB, "ob", "OWNER");
    for (const t of [tA, tB]) await insertRow("PaymentProfile", { id: rid("pp"), tenantId: t, promptpayId: "0812345678", displayName: `ร้าน A22 ${STAMP}`, updatedAt: new Date() });
    const PAXF = { fullName: "REQUIRED", nationality: "REQUIRED", dob: "REQUIRED", sex: "OPTIONAL", docType: "REQUIRED", docNumber: "REQUIRED", docExpiry: "REQUIRED", phone: "OPTIONAL", birthPlace: "OFF", certLevel: "OFF", diveCount: "OFF", lastDiveAt: "OFF", finSize: "OFF", allergies: "OFF", pickupHotel: "OPTIONAL" };
    for (const [t, u] of [[tA, uA], [tB, uB]] as const) {
      const park = R(R(await S("resolveSetting")({ tenantId: t }, "trips.parkFee.table", { unitId: u })).value);
      await setV(t, [{ key: "trips.tax.vatRegistered", scope: "UNIT", scopeId: u, value: { registered: true, thresholdSatang: 180_000_000, warnAtPct: 90 } },
        { key: "trips.parkFee.table", scope: "UNIT", scopeId: u, value: { ...park, shopRates: [{ label: "เกาะราชา", adultSatang: PARK, childSatang: PRODUCT_RACHA.parkChildSatang, diverSatang: null, effectiveFrom: "2026-11-01" }] } },
        { key: "trips.public.bookingEnabled", scope: "UNIT", scopeId: u, value: true }, { key: "trips.pax.fields", scope: "UNIT", scopeId: u, value: PAXF },
        { key: "trips.pdpa.healthDataProducts", scope: "UNIT", scopeId: u, value: true }, { key: "trips.pax.passportCutoffDays", scope: "UNIT", scopeId: u, value: { domestic: 3, crossBorder: 21 } },
        { key: "trips.pdpa.maskOnScreen", scope: "UNIT", scopeId: u, value: true }]);
    }
    await mkProd("A", tA, uA); await mkProd("AN", tA, uA); await mkProd("B", tB, uB);
    await setV(tA, [{ key: "trips.pdpa.healthDataProducts", scope: "PRODUCT", scopeId: PRD.AN.id, value: false }]);
    for (const [t, own] of [[tA, "oa"], [tB, "ob"]] as const) { const r = R(await AG("ensureAgentTiers")({ tenantId: t, actorUserId: USR[own] })); ok(r.ok === true, `ensureAgentTiers: ${fmt(r)}`); TIER[t] = String(asArr(r.tiers).find((x) => x.code === "B")?.id ?? ""); }
    await mkAgency("KA", tA); await mkAgency("KY", tA); await mkAgency("KS", tA); await mkAgency("KR", tA); await mkAgency("KQ", tA); await mkAgency("KAB", tB, { idn: AGY.KA.idn });
    await setV(tA, ["KA", "KY", "KS", "KR", "KQ"].flatMap((k0) => credit(AGY[k0].acc))); await setV(tB, credit(AGY.KAB.acc));
    await mkAgUser("KA", "own", "OWNER"); await mkAgUser("KA", "adm", "ADMIN"); await mkAgUser("KA", "sal", "SALES"); await mkAgUser("KA", "sal2", "SALES"); await mkAgUser("KA", "acct", "ACCOUNTING");
    for (const k0 of ["KY", "KS", "KR", "KQ"]) await mkAgUser(k0, "own", "OWNER");
    { const mem = rid("mem"); await insertRow("AgentAccountMember", { id: mem, tenantId: tB, agentAccountId: AGY.KAB.acc, agentUserId: AGY.KA.u.own.userId, role: "OWNER", active: true, addedByAgentUserId: AGY.KA.u.own.userId, updatedAt: new Date() }); AGY.KAB.u.own = { ...AGY.KA.u.own, memberId: mem }; }
    for (const a of Object.values(AGY)) for (const [tag, u] of Object.entries(a.u)) if (!(a.k === "KAB")) await loginAs(u);
    AGY.KAB.u.own.token = AGY.KA.u.own.token;
    await AG("installAgencyPricingPort")();
    D.D1 = await mkDep("A"); D.D2 = await mkDep("A", { date: DEP2_DATE }); D.D3 = await mkDep("A", { date: DEP3_DATE }); D.SOON = await mkDep("A", { date: TODAY2 }); D.DN = await mkDep("AN"); D.DB = await mkDep("B");
    D.PAST = await mkDep("A", { date: DEP3_DATE }); D.DB2 = await mkDep("B", { date: "2027-04-15" }); D.RACE2 = await mkDep("A"); D.RACE = await mkDep("A"); D.HV = await mkDep("A");
    const plan: [string, string, string, string, string, number][] = [
      ["main", "KA", "own", "D1", "A", 2], ["twin", "KA", "own", "D1", "A", 2], ["s1", "KA", "sal", "D1", "A", 1], ["s2", "KA", "sal2", "D1", "A", 1], ["adm", "KA", "adm", "D1", "A", 2],
      ["y", "KY", "own", "D1", "A", 2], ["b", "KAB", "own", "DB", "B", 2], ["can", "KA", "own", "D1", "A", 2], ["exp", "KA", "own", "D1", "A", 1], ["trv", "KA", "own", "D1", "A", 1],
      ["hold", "KA", "own", "D1", "A", 1], ["dc", "KA", "own", "D2", "A", 2], ["mv", "KA", "own", "D3", "A", 2], ["purge", "KA", "own", "D1", "A", 1], ["past", "KA", "own", "PAST", "A", 1],
      ["race", "KA", "own", "RACE", "A", 1], ["prep", "KA", "own", "D1", "A", 2], ["soon", "KA", "own", "SOON", "A", 1], ["lr", "KA", "own", "D1", "A", 2], ["med", "KA", "own", "D1", "A", 1],
      ["hv", "KA", "own", "HV", "A", 6], ["nh", "KA", "own", "DN", "AN", 1], ["ks", "KS", "own", "D1", "A", 1], ["kr", "KR", "own", "D1", "A", 1], ["kq", "KQ", "own", "D1", "A", 1], ["b2", "KAB", "own", "DB2", "B", 1], ["fr", "KA", "own", "D1", "A", 6], ["race2", "KA", "own", "RACE2", "A", 1],
    ];
    for (const [k0, ag, tag, dep, prod, qty] of plan) { B[k0] = await agBook(ag, tag, D[dep], prod, qty); BC[k0] = await codeOf(B[k0]); }
    // ช่องผู้เดินทาง (ทางร้าน) — ไม่สร้างของ prep (M4) และ soon (ขาดรายชื่อ = ช่องยังไม่สร้าง)
    for (const k0 of Object.keys(B)) if (!["prep", "soon", "b", "b2"].includes(k0)) PAX[k0] = await slots(B[k0]);
    PAX.b = await slots(B.b, tB, uB, "ob"); PAX.b2 = await slots(B.b2, tB, uB, "ob");
    // ข้อมูลผู้เดินทางของฟิกซ์เจอร์ (ทางร้าน STAFF เดิม — เลขเอกสารปิดผนึก)
    const staffSave = async (pid: string, fields: Rec, tenant = tA, unit = uA, u = "oa") => { const p = await paxRow(pid); const rev = num(R(p.answers).rev ?? 0) || 0; const r = R(await PX("updateTripPassenger")(staffCtx(tenant, unit, u), { passengerId: pid, idempotencyKey: key("st"), expectedRev: rev, fields })); ok(r.ok === true, `updateTripPassenger: ${fmt(r)}`); };
    await staffSave(PAX.main[0], { fullName: "Somchai Leadname", phone: "+66899990001" });
    await staffSave(PAX.med[0], { fullName: "Mali Medical", dob: "1990-05-17", docNumber: "QX1234567" });
    await staffSave(PAX.b[0], { fullName: "Bshop Traveller" }, tB, uB, "ob");
    await staffSave(PAX.y[0], { fullName: "Yother Traveller" });
    // สถานะ (ตั้งตรงแบบ a2.1a · ไม่แตะสมุด)
    await q(`UPDATE "TripBooking" SET status = 'CANCELLED', "cancelledAt" = now(), "cancelReason" = 'QCSECRET ข้อความภายในร้าน', version = version + 1 WHERE id = $1`, [B.can]);
    await q(`UPDATE "AgentCommission" SET status = 'VOID' WHERE "bookingId" = $1`, [B.can]);
    await q(`UPDATE "TripBooking" SET status = 'EXPIRED', version = version + 1 WHERE id = $1`, [B.exp]);
    await q(`UPDATE "TripBooking" SET status = 'TRAVELLED', "travelledAt" = now(), version = version + 1 WHERE id = $1`, [B.trv]);
    await q(`UPDATE "TripBooking" SET status = 'HOLD', "payMethod" = 'PAY_NOW', version = version + 1 WHERE id = $1`, [B.hold]);
    await q(`UPDATE "TripBooking" SET "piiPurgedAt" = now() WHERE id = $1`, [B.purge]);
    const pastStart = new Date(Date.now() - 3 * DAY);
    await q(`UPDATE "TripDeparture" SET "localDate" = $2, "startsAt" = $3, "endsAt" = $4, "cutoffAt" = $3 WHERE id = $1`, [D.PAST, ymdBkk(pastStart.getTime()), pastStart, new Date(pastStart.getTime() + 8 * HOUR)]);
    await q(`UPDATE "TripBooking" SET "travelDate" = $2 WHERE id = $1`, [B.past, ymdBkk(pastStart.getTime())]);
    // รอบถูกยกเลิก (dc: รอบปัจจุบัน) · ย้ายรอบแล้ว (mv: แถวผล MOVED บนรอบเดิม → ย้ายไป D1)
    await insertRow("TripDepartureCancelOutcome", { id: rid("oc"), tenantId: tA, unitId: uA, departureId: D.D2, bookingId: B.dc, choice: "PENDING", by: "SYSTEM_DEFAULT", consent: null, at: new Date(), createdAt: new Date(), updatedAt: new Date() });
    await insertRow("TripDepartureCancelOutcome", { id: rid("oc"), tenantId: tA, unitId: uA, departureId: D.D3, bookingId: B.mv, choice: "MOVED", by: "STAFF", consent: { at: new Date().toISOString() }, at: new Date(), createdAt: new Date(), updatedAt: new Date() });
    await q(`UPDATE "TripBooking" SET "departureId" = $2, "travelDate" = $3 WHERE id = $1`, [B.mv, D.D1, DEP_DATE]);
    await q(`UPDATE "TripBookingItem" SET "departureId" = $2 WHERE "bookingId" = $1`, [B.mv, D.D1]);
    // ลิงก์ขายของ KA (X-12 · S4): การจองหน้าสาธารณะ
    const f = (LKM.mod?.createAgentLink ?? AGI.mod?.createAgentLink) as AnyFn | undefined; ok(typeof f === "function", "ไม่มี createAgentLink");
    const lk = V(await call(f as AnyFn, { tenantId: tA, actorUserId: USR.oa }, { agentAccountId: AGY.KA.acc, showBrand: true, idempotencyKey: key("lk") }, { now: new Date() }), "createAgentLink");
    const linkId = String(R(lk.link ?? lk).id);
    const ckey = String(fnOf(PUBI, "bookClientKey", "platform/trips-public")(`100.73.${randomBytes(1)[0]}.${randomBytes(1)[0]}`));
    const pubCtx: Rec = { tenantId: tA, unitId: uA, channel: "WEB", actor: { kind: "PUBLIC", clientKey: ckey }, now: new Date(), locale: "th" };
    const quote: Rec = { lines: [{ productKind: "TRIP", unitId: uA, productId: PRD.A.id, slotId: D.D1, optionId: PRD.A.opt, pax: [{ paxTypeId: PRD.A.pt.ADULT, qty: 2 }], extras: [] }], attribution: { linkId } };
    const qt = V(await call(T("quoteTrips"), pubCtx, quote), "quoteTrips"); const basketToken = randomBytes(24).toString("base64url");
    const h = V(await call(T("holdTrips"), pubCtx, { quote, quoteId: qt.quoteId, quoteExpiresAt: qt.expiresAt, idempotencyKey: key("bh"), basketToken }), "holdTrips");
    const c = await call(T("confirmTrips"), pubCtx, { holdIds: h.holdIds, basketId: h.basketId, basketToken, quote, quoteId: qt.quoteId, idempotencyKey: key("bc"), booker: { name: "ลูกค้าลิงก์ ทดสอบ", phone: `06${String(Date.now() % 100_000_000).padStart(8, "0")}` }, pay: { method: "PAY_NOW" } });
    LINK_BOOKING = String(asArr(c.value)[0]?.bookingId ?? ""); ok(c.ok === true && LINK_BOOKING, `confirmTrips: ${fmt(c)}`);
    BC.link = await codeOf(LINK_BOOKING); PAX.link = await slots(LINK_BOOKING);
  } catch (e) { setupErr = errMsg(e); console.log(`  ⚠️ ตั้งฟิกซ์เจอร์ไม่สำเร็จ: ${setupErr}`); }
  const needFx = () => ok(!setupErr && AGY.KA?.u.own?.token && B.main, `ไม่มีฟิกซ์เจอร์ (${setupErr || "ยังไม่ตั้ง"})`);
  const pcall = async (fn: NewFn, token: string, input: Rec, slug = SA, meta?: Rec, who = ""): Promise<Rec> => { const r = await call(PF(fn), token, { shopSlug: slug, ...input }, ...(meta ? [meta] : [])); OUT.push({ fn, r, who }); return r; };
  const pin = (fn: NewFn, k0: string, input: Rec, tag = "own", slug = SA, meta?: Rec) => pcall(fn, tok(k0, tag), input, slug, meta, k0);
  const gateFail = async (fn: NewFn, input: Rec) => JSON.stringify(await pcall(fn, "ag_garbagegarbagegarbagegarbagegarbagegarbagega", input));
  const PUT: string[] = [], DEL: string[] = [];
  const STORE_META = (): Rec => ({ storage: { put: async (path: string) => { PUT.push(path); }, del: async (path: string) => { DEL.push(path); return 200; } } });
  const PNG_1PX = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64");
  /** png จริง 1×1 (มี IHDR) เติมศูนย์ท้าย IEND ให้ได้ขนาด n */
  const PNG = (n: number) => { const b = new Uint8Array(Math.max(n, PNG_1PX.length)); b.set(PNG_1PX); return b; };
  const JPG = (n: number) => { const b = new Uint8Array(Math.max(n, 16)); b.set([0xff, 0xd8, 0xff, 0xe0]); return b; };
  /** ORACLE-EDIT r2 (มติรอบ 3 ข้อ 3): webp จริง 1×1 (RIFF…WEBP + chunk VP8L) — n ไม่ใช้ (เติมท้ายผิดโครง RIFF) */
  const WEBP = (_n: number) => new Uint8Array(Buffer.from("UklGRhoAAABXRUJQVlA4TA0AAAAvAAAAEAcQERGIiP4HAA==", "base64"));
  const withTimer = async <X,>(p: Promise<X>, ms: number, what: string): Promise<X> => { let t: NodeJS.Timeout | undefined; try { return await Promise.race([p, new Promise<never>((_, rej) => { t = setTimeout(() => rej(new AssertFail(`${what}: ค้างเกิน ${ms / 1000} วินาที`)), ms); })]); } finally { if (t) clearTimeout(t); } };
  const logoId = async (acc: string) => String((await q<Rec>(`SELECT "logoFileId" FROM "AgentAccount" WHERE id = $1`, [acc]))[0]?.logoFileId ?? "");

  await st("PC-2", "[db] ฟิกซ์เจอร์: ร้าน A/B · บัญชี KA (OWNER/ADMIN/SALES×2/ACCOUNTING) · KY (บัญชีที่สองร้าน A) · KAB (ตัวตนเดียวกับ KA ร้าน B) · การจองเอเจนซี่ 25 ใบผ่านทางเดิม · การจองผ่านลิงก์ของ KA · ทุกคนมี token", () => {
    needFx(); for (const a of Object.values(AGY)) for (const [tag, u] of Object.entries(a.u)) ok(u.token, `${a.k}:${tag} ไม่มี token`);
    eq([Object.keys(B).length, !!LINK_BOOKING, PAX.main.length, PAX.hv.length], [28, true, 2, 6], "จำนวน");
  });
  await st("PC-3", "[service] ตัวควบคุมของเดิม: agentScope(KA, ร้าน A) = KA · การจองผ่านลิงก์เป็นของร้าน (linkId ตั้ง) · STAFF อ่านผู้เดินทางได้ (getTripPassengers) · ส่งร้านของการจอง 2 ผู้ใหญ่ = 718,150", async () => {
    needFx(); const sc = R(await AUo("agentScope")(tok("KA"), { shopSlug: SA })); eq(sc.agentAccountId, AGY.KA.acc, "agentScope");
    const lb = await bk(LINK_BOOKING); ok(lb.linkId, `การจองลิงก์ไม่มี linkId ${fmt(lb.linkId)}`);
    const g = R(await PX("getTripPassengers")(staffCtx(), { bookingId: B.main })); ok(g.ok === true, `getTripPassengers: ${fmt(g)}`);
    eq(num((await bk(B.main)).netToShopSatang), 718_150, "ส่งร้าน");
  });

  // ═══════════════ F. โครง/ส่งออก/ขอบเขตไฟล์ ═══════════════
  section("F", "โครง · ส่งออก · ไม่มี portalPaxLink · ไฟล์ต้องห้ามว่าง");
  await st("F-1", "[code] agent-auth ส่งออกตัวห่อใหม่ครบ 8 ตัว (SN-1)", () => { const miss = NEW_FNS.filter((n) => typeof AU.mod?.[n] !== "function"); if (miss.length) throw new NotBuilt(`ยังไม่ส่งออก ${miss.join(", ")}`); });
  await st("F-2", "[code] ไม่มี portalPaxLink ทั้งที่ส่งออก (agent-auth · agent-side · agent-portal) และในซอร์สของสามไฟล์นี้ (B2)", () => {
    const hits = [[AU, AUTH_FILE], [AGS, SIDE_FILE], [APM, PORTAL_FILE]].filter(([m]) => typeof (m as { mod: Rec | null }).mod?.portalPaxLink !== "undefined").map(([, f]) => String(f));
    const src = [AUTH_FILE, SIDE_FILE, PORTAL_FILE].filter((f) => /portalPaxLink/.test(stripComments(read(f))));
    eq([hits, src], [[], []], "portalPaxLink");
  });
  await st("F-3", "[code] ไฟล์ต้องห้าม (§4 + มติ M5) ไม่เปลี่ยนจาก BASE: prisma · proxy · agent-web · fitness-agent · api/files · private-links · trips/{booking,booking-core,pricing*,snapshot,agency-booking,agency-cancel,money*,refund,capacity*,quota,state,pdpa} · agency/{rates*,links*,accounts*,entry,tokens,allotment*,requests,agent-sell,agent-book} · book/** · permissions · outbox-consumers · settings defs agency", () => {
    // ORACLE-EDIT(ผู้คุม 11 ธ.ค. 2569 · LEAN §2): ข้อขอบเขตไฟล์มีความหมายเฉพาะก่อนใบนี้รวมเข้าฐาน — เมื่อ merge ของใบ (b286ab635) อยู่ในประวัติแล้ว ไฟล์ต้องห้ามถูกใบอื่นแก้ได้ (แดงขอบเขต ไม่ใช่พฤติกรรม) ⇒ ผ่าน
    if (git(["merge-base", "b286ab635c1a0bdf41931668ec012b7f45d8f1a6", "HEAD"]).trim() === "b286ab635c1a0bdf41931668ec012b7f45d8f1a6") return;
    const TM = "src/lib/modules/trips/", AM = "src/lib/modules/agency/";
    const frozen = ["prisma", "src/proxy.ts", "src/lib/platform/agent-web.ts", "scripts/fitness-agent.mts", "src/app/api/files", "src/lib/storage/private-links.ts", "src/app/book", "src/components/book", "src/lib/core/permissions.ts", "src/lib/outbox-consumers.ts", "src/lib/core/settings/defs/agency.ts", "package.json",
      ...["booking", "booking-core", "snapshot", "agency-booking", "agency-cancel", "refund", "quota", "state", "pdpa"].map((f) => `${TM}${f}.ts`),
      ...["entry", "tokens", "requests", "agent-sell", "agent-book"].map((f) => `${AM}${f}.ts`)];
    const globs = [`${TM}pricing*`, `${TM}money*`, `${TM}capacity*`, `${AM}rates*`, `${AM}links*`, `${AM}accounts*`, `${AM}allotment*`];
    const changed = [...git(["diff", "--name-only", BASE_SHA, "--", ...frozen, ...globs.map((g) => `:(glob)${g}`)]).split("\n"), ...git(["ls-files", "--others", "--exclude-standard", "--", ...frozen]).split("\n")].filter(Boolean);
    // ORACLE-EDIT r1: ข้อสอบใบอื่นที่ผู้คุมอนุญาตให้แก้ในใบนี้ (บรรทัดเพิ่มมีป้าย ORACLE-EDIT(A2.2) · ลบ ≤ 1 บรรทัด) ไม่นับ
    const allowedEdit = (f: string) => { const d = git(["diff", "-U0", BASE_SHA, "--", f]).split("\n"); const add = d.filter((l) => l.startsWith("+") && !l.startsWith("+++")), del = d.filter((l) => l.startsWith("-") && !l.startsWith("---")); return f === "scripts/qc-trips-a1.2b.mts" && add.some((l) => l.includes("ORACLE-EDIT(A2.2)")) && add.length <= 4 && del.length <= 1; };
    const suites = git(["diff", "--name-only", BASE_SHA, "--", "scripts"]).split("\n").filter((f) => /^scripts\/qc-[\w.-]+\.mts$/.test(f) && f !== "scripts/qc-trips-a2.2a.mts" && !allowedEdit(f));
    eq([changed, suites], [[], []], "ไฟล์นอกขอบเขต");
  });
  await st("F-4", "[code] ไม่มี migration ใหม่ (§1 ข้อ 5) · passengers-core เพิ่มค่า submittedVia \"AGENT\" (M2 · เพิ่มอย่างเดียว: ไม่มีบรรทัดถูกลบใน passengers.ts / passengers-core.ts / agent-auth.ts)", () => {
    // ORACLE-EDIT ผู้คุม 11 ธ.ค.: ข้อ "ไม่มี migration ใหม่" เป็นข้อขอบเขตของรอบสร้าง — หลัง merge ของ A2.2 a อยู่ในประวัติ migration ของใบอื่น (เช่น ticket_v2) ไม่นับ
    const mig = git(["merge-base", "b286ab635c1a0bdf41931668ec012b7f45d8f1a6", "HEAD"]).trim() === "b286ab635c1a0bdf41931668ec012b7f45d8f1a6" ? "" : git(["diff", "--name-only", BASE_SHA, "--", "prisma/migrations"]).trim();
    const core = stripComments(read("src/lib/modules/trips/passengers-core.ts"));
    if (!/submittedVia\?\s*:\s*"LINK"\s*\|\s*"STAFF"\s*\|\s*"AGENT"|"AGENT"/.test(core)) throw new NotBuilt("passengers-core ยังไม่มีค่า submittedVia AGENT");
    const del = ["src/lib/modules/trips/passengers.ts", "src/lib/modules/trips/passengers-core.ts", AUTH_FILE].map((f) => `${f}:${git(["diff", "--numstat", BASE_SHA, "--", f]).trim().split("\t")[1] ?? "0"}`).filter((x) => !/:0?$/.test(x));
    eq([mig, del], ["", []], "migration/บรรทัดถูกลบ");
  });

  // ═══════════════ G. ประตู/ขอบเขต ═══════════════
  section("G", "ประตู · แยกร้าน/บัญชี/บทบาท (S1–S5 · S8) — ผลล้มรูปเดียวทุกไบต์");
  const CODE_FNS: [NewFn, (code: string) => Rec][] = [["portalBooking", (code) => ({ code })], ["portalVoucher", (code) => ({ code })], ["portalPaxPrepare", (code) => ({ code })]];
  await st("G-1", "[service] ตัวบวก: OWNER เปิดการจองของตัวเองได้ทุกตัวห่อ (portalBooking · portalVoucher · portalPaxPrepare · portalBookings มีรหัสนั้น)", async () => {
    needP("portalBooking", "portalVoucher", "portalPaxPrepare", "portalBookings"); needFx();
    for (const [fn, inp] of CODE_FNS) { const r = await pin(fn, "KA", inp(BC.main)); ok(r.ok === true, `${fn}: ${fmt(r)}`); }
    const l = await pin("portalBookings", "KA", MARCH); ok(asArr(l.items).some((x) => x.code === BC.main) || l.nextCursor, `รายการไม่มี ${BC.main}: ${fmt(l).slice(0, 120)}`);
  });
  await st("G-2", "[service] S1 ผู้ใช้สมาชิกสองร้าน: code/passengerId ที่มีเฉพาะร้าน B (b2 · ยืนยันจากฐานว่าไม่มีรหัสนี้ในร้าน A) ผ่าน shopSlug A ⇒ ผลเท่าประตูล้มทุกไบต์ทุกตัวห่อ · แถวร้าน B ไม่เปลี่ยน (ORACLE-EDIT r1: รหัสการจองไม่ซ้ำเฉพาะในร้าน)", async () => {
    needP("portalBooking", "portalVoucher", "portalPaxPrepare", "portalPaxSave"); needFx();
    eq(await countOf(`SELECT count(*)::int AS n FROM "TripBooking" WHERE "tenantId" = $1 AND code = $2`, [tA, BC.b2]), 0, "รหัส b2 มีในร้าน A (ฟิกซ์เจอร์)");
    const before = JSON.stringify(await paxRow(PAX.b2[0])); const bad: string[] = [];
    for (const [fn, inp] of CODE_FNS) { const g = await gateFail(fn, inp(BC.b2)); const r = JSON.stringify(await pin(fn, "KA", inp(BC.b2))); if (r !== g) bad.push(`${fn}: ${r.slice(0, 100)}`); }
    const save = { code: BC.b2, passengerId: PAX.b2[0], expectedRev: 0, idempotencyKey: key("g2"), fields: { fullName: "Hacked" } };
    const sv = JSON.stringify(await pin("portalPaxSave", "KA", save)); if (sv !== (await gateFail("portalPaxSave", save))) bad.push(`save: ${sv.slice(0, 100)}`);
    const sv2 = JSON.stringify(await pin("portalPaxSave", "KA", { ...save, code: BC.main })); if (sv2 !== (await gateFail("portalPaxSave", save))) bad.push(`save passengerId B ใต้ code A: ${sv2.slice(0, 100)}`);
    eq([bad, JSON.stringify(await paxRow(PAX.b2[0])) === before, await countOf(`SELECT count(*)::int AS n FROM "TripPassenger" WHERE "bookingId" = $1`, [B.b2])], [[], true, 1], "S1");
  });
  await st("G-10", "[service] ORACLE-ADD r1 รหัสซ้ำข้ามร้าน (รหัสของ b ในร้าน B มีอยู่ในร้าน A ด้วย): slug A ⇒ ได้การจองของร้าน A เท่านั้น (ไม่มีชื่อทริป/ผู้เดินทาง/ร้านของ B) · slug B ⇒ ได้ของร้าน B", async () => {
    needP("portalBooking", "portalVoucher"); needFx();
    const aId = (await q<{ id: string }>(`SELECT id FROM "TripBooking" WHERE "tenantId" = $1 AND code = $2`, [tA, BC.b]))[0]?.id;
    if (!aId) { const r = JSON.stringify(await pin("portalBooking", "KA", { code: BC.b })); eq(r, await gateFail("portalBooking", { code: BC.b }), "ไม่มีรหัสซ้ำ ⇒ ไม่พบ"); return; }
    const a = await pin("portalBooking", "KA", { code: BC.b }), av = await pin("portalVoucher", "KA", { code: BC.b });
    const b = await pin("portalBooking", "KAB", { code: BC.b }, "own", SB);
    const sa = JSON.stringify([a, av]);
    const mine = (await bk(aId)).agentAccountId === AGY.KA.acc;
    eq([/Bshop Traveller|ทริปทดสอบ B|Test trip B|ร้านทดสอบ A22 b/.test(sa), R(b.product).title, String(asArr(b.passengers)[0]?.fullName ?? "")], [false, "ทริปทดสอบ B", "Bshop Traveller"], "แยกร้าน");
    if (mine) eq([a.ok, R(a.product).title], [true, "ทริปทดสอบ A"], "ร้าน A");
  });
  await st("G-3", "[service] S2 สองบัญชีร้านเดียว: KA ขอ code ของ KY / passengerId ของ KY ใต้ code ของ KA / code ที่ไม่มีจริง ⇒ ผลเท่าประตูล้มทุกไบต์", async () => {
    needP("portalBooking", "portalVoucher", "portalPaxPrepare", "portalPaxSave"); needFx(); const bad: string[] = [];
    for (const c0 of [BC.y, "NOPE-XYZ-000"]) for (const [fn, inp] of CODE_FNS) { const r = JSON.stringify(await pin(fn, "KA", inp(c0))); if (r !== (await gateFail(fn, inp(c0)))) bad.push(`${fn} ${c0}: ${r.slice(0, 80)}`); }
    const save = { code: BC.main, passengerId: PAX.y[0], expectedRev: 1, idempotencyKey: key("g3"), fields: { fullName: "Cross" } };
    const r = JSON.stringify(await pin("portalPaxSave", "KA", save)); if (r !== (await gateFail("portalPaxSave", save))) bad.push(`save: ${r.slice(0, 80)}`);
    eq([bad, String((await paxRow(PAX.y[0])).fullName)], [[], "Yother Traveller"], "S2");
  });
  await st("G-4", "[service] S3 SALES: เปิด code ของ SALES อื่น ⇒ ผลเท่าประตูล้ม · รายการของ SALES มีแต่ของตัวเอง (s1) · OWNER/ADMIN/ACCOUNTING เห็น s1 + s2", async () => {
    needP("portalBooking", "portalBookings"); needFx();
    const r = JSON.stringify(await pin("portalBooking", "KA", { code: BC.s2 }, "sal")); eq(r, await gateFail("portalBooking", { code: BC.s2 }), "SALES เปิดของคนอื่น");
    const all = async (tag: string) => { const out: string[] = []; let cursor: unknown = undefined; for (let i = 0; i < 6; i++) { const l = await pin("portalBookings", "KA", { ...MARCH, ...(cursor ? { cursor } : {}) }, tag); ok(l.ok === true, `portalBookings ${tag}: ${fmt(l)}`); out.push(...asArr(l.items).map((x) => String(x.code))); cursor = l.nextCursor; if (!cursor) break; } return out; };
    const sal = await all("sal"); const own = await all("own");
    eq([sal.includes(BC.s1), sal.includes(BC.s2), sal.includes(BC.main)], [true, false, false], "SALES");
    for (const tag of ["own", "adm", "acct"]) { const xs = tag === "own" ? own : await all(tag); ok(xs.includes(BC.s1) && xs.includes(BC.s2) && xs.includes(BC.adm), `${tag} ไม่เห็นทั้งบัญชี`); }
  });
  await st("G-5", "[service] S4 การจองผ่านลิงก์ของบัญชีตัวเอง (X-12): ไม่อยู่ในรายการ · portalBooking/Voucher/PaxPrepare/PaxSave ⇒ ผลเท่าประตูล้ม", async () => {
    needP("portalBooking", "portalVoucher", "portalPaxPrepare", "portalPaxSave", "portalBookings"); needFx(); const bad: string[] = [];
    for (const [fn, inp] of CODE_FNS) { const r = JSON.stringify(await pin(fn, "KA", inp(BC.link))); if (r !== (await gateFail(fn, inp(BC.link)))) bad.push(fn); }
    const save = { code: BC.link, passengerId: PAX.link[0], expectedRev: 0, idempotencyKey: key("g5"), fields: { fullName: "Link" } };
    if (JSON.stringify(await pin("portalPaxSave", "KA", save)) !== (await gateFail("portalPaxSave", save))) bad.push("portalPaxSave");
    let cursor: unknown = undefined; let seen = false;
    for (let i = 0; i < 6; i++) { const l = await pin("portalBookings", "KA", { ...MARCH, ...(cursor ? { cursor } : {}) }); seen ||= asArr(l.items).some((x) => x.code === BC.link); cursor = l.nextCursor; if (!cursor) break; }
    eq([bad, seen], [[], false], "S4");
  });
  await st("G-6", "[service] S5 บัญชี SUSPENDED / CLOSED / สมาชิกถูกปิด ระหว่างใช้งาน ⇒ บันทึกรายชื่อ/วอเชอร์/รายละเอียด/เตรียมช่อง/รายการ ⇒ ผลเท่าประตูล้ม (ไม่มีทางผลเดิม · OQ-A22-4) · แถวผู้เดินทางไม่เปลี่ยน", async () => {
    needP("portalBooking", "portalVoucher", "portalPaxSave", "portalPaxPrepare", "portalBookings"); needFx();
    ok((await pin("portalBooking", "KS", { code: BC.ks })).ok === true, "ตัวบวก KS"); const before = JSON.stringify(await paxRow(PAX.ks[0])); const bad: string[] = [];
    const save = { code: BC.ks, passengerId: PAX.ks[0], expectedRev: 0, idempotencyKey: key("g6"), fields: { fullName: "Suspended Write" } };
    const probe = async (what: string) => {
      for (const [fn, inp] of [...CODE_FNS, ["portalPaxSave", () => save] as [NewFn, () => Rec], ["portalBookings", () => MARCH] as [NewFn, () => Rec]]) { const r = JSON.stringify(await pin(fn, "KS", inp(BC.ks))); if (r !== (await gateFail(fn, inp(BC.ks)))) bad.push(`${what}/${fn}: ${r.slice(0, 60)}`); }
    };
    try {
      for (const s of ["SUSPENDED", "CLOSED"]) { await q(`UPDATE "AgentAccount" SET status = $2 WHERE id = $1`, [AGY.KS.acc, s]); await probe(s); }
      await q(`UPDATE "AgentAccount" SET status = 'ACTIVE' WHERE id = $1`, [AGY.KS.acc]); await q(`UPDATE "AgentAccountMember" SET active = false WHERE id = $1`, [AGY.KS.u.own.memberId]); await probe("สมาชิกปิด");
    } finally { await q(`UPDATE "AgentAccount" SET status = 'ACTIVE' WHERE id = $1`, [AGY.KS.acc]); await q(`UPDATE "AgentAccountMember" SET active = true WHERE id = $1`, [AGY.KS.u.own.memberId]); }
    eq([bad, JSON.stringify(await paxRow(PAX.ks[0])) === before], [[], true], "S5");
  });
  await st("G-7", "[service] S8 ACCOUNTING: บันทึกรายชื่อ / เตรียมช่อง / ตั้งโลโก้ ⇒ FORBIDDEN ก่อนแตะ id (code มั่วได้ผลเดียวกับ code จริง) · อ่านรายละเอียด/วอเชอร์/รายการได้", async () => {
    needP("portalPaxSave", "portalPaxPrepare", "portalSetLogo", "portalBooking", "portalVoucher"); needFx();
    const sv = (code: string) => pin("portalPaxSave", "KA", { code, passengerId: PAX.main[1], expectedRev: 0, idempotencyKey: key("g7"), fields: { fullName: "Acct" } }, "acct");
    const a = await sv(BC.main), b = await sv("NOPE-XYZ-111"); codeR(a, "FORBIDDEN", "save"); eq(JSON.stringify(a), JSON.stringify(b), "save code จริง vs มั่ว");
    const p1 = await pin("portalPaxPrepare", "KA", { code: BC.prep }, "acct"), p2 = await pin("portalPaxPrepare", "KA", { code: "NOPE-XYZ-222" }, "acct"); codeR(p1, "FORBIDDEN", "prepare"); eq(JSON.stringify(p1), JSON.stringify(p2), "prepare");
    codeR(await pin("portalSetLogo", "KA", { file: { contentType: "image/png", data: PNG(100) } }, "acct", SA, STORE_META()), "FORBIDDEN", "setLogo ACCOUNTING");
    codeR(await pin("portalSetLogo", "KA", { file: { contentType: "image/png", data: PNG(100) } }, "sal", SA, STORE_META()), "FORBIDDEN", "setLogo SALES");
    eq([(await pin("portalBooking", "KA", { code: BC.main }, "acct")).ok, (await pin("portalVoucher", "KA", { code: BC.main }, "acct")).ok, (await countOf(`SELECT count(*)::int AS n FROM "TripPassenger" WHERE "bookingId" = $1`, [B.prep]))], [true, true, 0], "อ่านได้ · ไม่สร้างช่อง");
  });

  await st("G-8", "[service] อินพุตพยายามสลับขอบเขต: portalBooking/portalBookings/portalVoucher ที่มีคีย์ tenantId · agentAccountId · unitId ⇒ VALIDATION หรือผลเท่าประตูล้ม (ไม่เปิดของบัญชี KY)", async () => {
    needP("portalBooking", "portalBookings", "portalVoucher"); needFx(); const bad: string[] = [];
    for (const [fn, inp] of [["portalBooking", { code: BC.y }], ["portalVoucher", { code: BC.y }], ["portalBookings", MARCH]] as [NewFn, Rec][]) for (const ex of [{ tenantId: tA }, { agentAccountId: AGY.KY.acc }, { unitId: uA }]) {
      const r = await pin(fn, "KA", { ...inp, ...ex }); if (r.ok === true || !["VALIDATION", "NOT_FOUND"].includes(String(r.code))) bad.push(`${fn} ${Object.keys(ex)[0]}: ${fmt(r).slice(0, 60)}`);
    }
    eq(bad, [], "สลับขอบเขต");
  });
  await st("G-9", "[service] passengerId ของการจองอื่นในบัญชีเดียวกัน (main[0] ใต้ code twin) ⇒ ผลเท่าประตูล้มทุกไบต์ · แถวไม่เปลี่ยน", async () => {
    needP("portalPaxSave"); needFx(); const before = JSON.stringify(await paxRow(PAX.main[0]));
    const inp = { code: BC.twin, passengerId: PAX.main[0], expectedRev: 1, idempotencyKey: key("g9"), fields: { pickupHotel: "Mixed" } };
    eq([JSON.stringify(await pin("portalPaxSave", "KA", inp)), JSON.stringify(await paxRow(PAX.main[0])) === before], [await gateFail("portalPaxSave", inp), true], "ผล");
  });

  // ═══════════════ B. รายการ / รายละเอียด ═══════════════
  section("B", "รายการ · รายละเอียด · ตัวกรอง · หน้า · ไม่มีเงินในรายการ");
  const walk = async (k0: string, tag: string, inp: Rec): Promise<Rec[]> => { const out: Rec[] = []; let cursor: unknown = undefined; for (let i = 0; i < 10; i++) { const l = await pin("portalBookings", k0, { ...inp, ...(cursor ? { cursor } : {}) }, tag); ok(l.ok === true, `portalBookings: ${fmt(l)}`); ok(asArr(l.items).length <= 20, "เกิน 20 ต่อหน้า"); out.push(...asArr(l.items)); cursor = l.nextCursor; if (!cursor) break; } return out; };
  await st("B-1", "[service] รายการเดือน มี.ค. 2027 ของ OWNER = การจองของ KA ที่ไม่ผ่านลิงก์ในช่วงนั้นครบ ไม่ซ้ำข้ามหน้า (นับจากฐาน) · เรียง travelDate ↑ แล้ว code ↑ (OC-3) · คีย์ ⊆ BookingRow · ไม่มีคีย์เงิน/Satang", async () => {
    needP("portalBookings"); needFx(); const xs = await walk("KA", "own", MARCH);
    const want = (await q<{ code: string }>(`SELECT code FROM "TripBooking" WHERE "tenantId" = $1 AND "agentAccountId" = $2 AND "linkId" IS NULL AND "travelDate" BETWEEN $3 AND $4 ORDER BY "travelDate", code`, [tA, AGY.KA.acc, MARCH.from, MARCH.to])).map((r) => r.code);
    eq(xs.map((x) => String(x.code)), want, "รหัสตามลำดับ");
    const extra = [...new Set(xs.flatMap((x) => Object.keys(x)).filter((k0) => !ROW_KEYS.includes(k0)))]; const money = [...new Set(deepKeys(xs).filter((k0) => /Satang|price|amount|gross|net|remit|commission/i.test(k0)))];
    eq([extra, money, forbiddenIn(xs)], [[], [], []], "คีย์");
  });
  await st("B-2", "[service] ไม่ส่ง from/to = วันนี้−7..+60 (มี soon ไม่มีการจองเดือน มี.ค. 2027) · ช่วง > 92 วัน / from > to / วันที่ผิดรูป ⇒ VALIDATION", async () => {
    needP("portalBookings"); needFx(); const xs = (await walk("KA", "own", {})).map((x) => String(x.code));
    eq([xs.includes(BC.soon), xs.includes(BC.main)], [true, false], "ช่วงค่าเริ่ม");
    for (const inp of [{ from: "2027-01-01", to: "2027-04-05" }, { from: "2027-03-20", to: "2027-03-01" }, { from: "2027-02-30", to: "2027-03-01" }, { from: "x", to: "y" }]) codeR(await pin("portalBookings", "KA", inp), "VALIDATION", `ช่วง ${fmt(inp)}`);
  });
  await st("B-3", "[service] ตัวกรอง: CANCELLED = เฉพาะสถานะ CANCELLED · HOLD = เฉพาะ HOLD · q = code ตรง 1 แถว · q '%' / '_' / '\\' ไม่ใช่ wildcard (0 แถว) · q ยาว 65 ⇒ VALIDATION · cursor ผิดรูป ⇒ VALIDATION · status แปลก ⇒ VALIDATION", async () => {
    needP("portalBookings"); needFx();
    const c = await walk("KA", "own", { ...MARCH, status: "CANCELLED" }); const h = await walk("KA", "own", { ...MARCH, status: "HOLD" });
    eq([c.map((x) => x.code), h.map((x) => x.code)], [[BC.can], [BC.hold]], "ตัวกรองสถานะ");
    eq((await walk("KA", "own", { ...MARCH, q: BC.main.toLowerCase() })).map((x) => x.code), [BC.main], "q code");
    for (const s of ["%", "_", "\\", "%%%"]) eq((await walk("KA", "own", { ...MARCH, q: s })).length, 0, `q ${s}`);
    for (const inp of [{ q: "x".repeat(65) }, { cursor: "not-a-cursor!!" }, { status: "DELETED" }, { foo: 1 }]) codeR(await pin("portalBookings", "KA", { ...MARCH, ...inp }), "VALIDATION", `อินพุต ${fmt(inp).slice(0, 40)}`);
  });
  await st("B-4", "[service] portalBooking: คีย์ ⊆ รายละเอียด · remitSatang = netToShopSatang (718,150) · commissionSatang = คอมฯ ของการจอง (105,000) · lines ผู้ใหญ่ 2 · cancel = CONTACT_SHOP · leadName = ผู้เดินทางคนแรก · ไม่มีคีย์ต้องห้าม/ชื่อผู้จอง/เบอร์", async () => {
    needP("portalBooking"); needFx(); const r = await pin("portalBooking", "KA", { code: BC.main }); ok(r.ok === true, fmt(r));
    const extra = Object.keys(r).filter((k0) => !DETAIL_KEYS.includes(k0)); const lines = asArr(r.lines);
    eq([extra, num(r.remitSatang), num(r.commissionSatang), lines.map((l) => num(l.qty)), r.cancel, r.leadName, forbiddenIn(r)], [[], 718_150, 105_000, [2], "CONTACT_SHOP", "Somchai Leadname", []], "รายละเอียด");
    ok(!/Jonas|Weber|jonas@|812345678|QCSECRET/.test(JSON.stringify(r)), "มีชื่อ/เบอร์ผู้จองหรือข้อความภายใน");
  });
  await st("B-5", "[service] การจอง CANCELLED / EXPIRED ⇒ commissionSatang = null (MINOR) · ไม่มี cancelReason (S11) · ACCOUNTING ⇒ passengers = null แต่ leadName ยังมี (OC-2)", async () => {
    needP("portalBooking"); needFx();
    const c = await pin("portalBooking", "KA", { code: BC.can }), e = await pin("portalBooking", "KA", { code: BC.exp }), a = await pin("portalBooking", "KA", { code: BC.main }, "acct");
    eq([c.commissionSatang, e.commissionSatang, /QCSECRET/.test(JSON.stringify(c)), a.passengers ?? null, a.leadName], [null, null, false, null, "Somchai Leadname"], "ผล");
  });
  await st("B-6", "[service] slotsMissing: การจองที่ยังไม่มีช่อง (prep 2 ที่นั่ง) ⇒ passengers [] · slotsMissing 2 · ตัวอ่านไม่สร้างแถว · namesMissing = true", async () => {
    needP("portalBooking"); needFx(); const r = await pin("portalBooking", "KA", { code: BC.prep });
    eq([asArr(r.passengers).length, r.slotsMissing, r.namesMissing, await countOf(`SELECT count(*)::int AS n FROM "TripPassenger" WHERE "bookingId" = $1`, [B.prep])], [0, 2, true, 0], "ผล");
  });

  await st("B-7", "[service] SALES เปิดการจองของตัวเอง (s1) ได้ พร้อม passengers · ADMIN เปิดของ SALES ได้ · ผลของ SALES ไม่มีคีย์เกินรายละเอียด", async () => {
    needP("portalBooking"); needFx(); const a = await pin("portalBooking", "KA", { code: BC.s1 }, "sal"), b = await pin("portalBooking", "KA", { code: BC.s1 }, "adm");
    eq([a.ok, Array.isArray(a.passengers), b.ok, Object.keys(a).filter((k0) => !DETAIL_KEYS.includes(k0))], [true, true, true, []], "ผล");
  });

  // ═══════════════ N. ฟีดแจ้งเตือน (ก่อนกลุ่ม P ที่เปลี่ยนรายชื่อ) ═══════════════
  section("N", "ฟีดแจ้งเตือนในพอร์ทัล (S13 · M5) — นับมือบนฟิกซ์เจอร์");
  let ALERT_HOLD = "";
  await st("N-1", "[service] OWNER: { HOLD_EXPIRING (hold หมดใน 2 ชม.) · NAMES_MISSING soon (≤ 3 วัน ช่องยังไม่สร้าง) · DEPARTURE_CANCELLED dc · BOOKING_CANCELLED_BY_SHOP can } ครบตรงนับมือ · mv (ย้ายรอบแล้ว) ไม่อยู่ · hold 10 ชม. ไม่อยู่ · คีย์ ⊆ Alert · ≤ 20", async () => {
    needP("portalAlerts"); needFx();
    if (!ALERT_HOLD) { ALERT_HOLD = await fxHold(D.D1, AGY.KA.acc, 1, 2 * HOUR); await fxHold(D.D1, AGY.KA.acc, 1, 10 * HOUR); }
    const r = await pin("portalAlerts", "KA", {}); ok(r.ok === true, fmt(r)); const it = asArr(r.items);
    const got = it.map((x) => `${String(x.kind)}:${String(x.code ?? "")}`).sort();
    eq(got, [`BOOKING_CANCELLED_BY_SHOP:${BC.can}`, `DEPARTURE_CANCELLED:${BC.dc}`, "HOLD_EXPIRING:", `NAMES_MISSING:${BC.soon}`].sort(), "ฟีด");
    eq([[...new Set(it.flatMap((x) => Object.keys(x)).filter((k0) => !ALERT_KEYS.includes(k0)))], it.length <= 20], [[], true], "คีย์/จำนวน");
  });
  await st("N-2", "[service] SALES เห็นเฉพาะการจองของตัวเอง (ไม่มี dc/can/soon ของ OWNER · hold ทั้งบัญชีได้) · ACCOUNTING = [] · บัญชีอื่น (KY) ไม่เห็นของ KA", async () => {
    needP("portalAlerts"); needFx();
    const sal = asArr((await pin("portalAlerts", "KA", {}, "sal")).items).map((x) => String(x.code ?? "")).filter(Boolean);
    const acct = await pin("portalAlerts", "KA", {}, "acct"); const ky = JSON.stringify(await pin("portalAlerts", "KY", {}));
    eq([sal.filter((c0) => [BC.dc, BC.can, BC.soon].includes(c0)), asArr(acct.items).length, [BC.dc, BC.can, BC.soon].some((c0) => ky.includes(c0))], [[], 0, false], "ผล");
  });
  await st("N-3", "[service] ฟีดไม่มี PII เกินมติ: ไม่มีชื่อ/เบอร์ผู้เดินทางหรือผู้จอง · ไม่มี id ภายใน · ไม่มีข้อความภายในร้าน", async () => {
    needP("portalAlerts"); needFx(); const r = await pin("portalAlerts", "KA", {});
    const s = JSON.stringify(r); eq([/Somchai|Jonas|Weber|\+668|QCSECRET|Mali/.test(s), forbiddenIn(r), [tA, AGY.KA.acc, B.dc, B.can].filter((x) => s.includes(x))], [false, [], []], "PII");
  });

  // ═══════════════ P. ผู้เดินทาง ═══════════════
  section("P", "เตรียมช่อง · กรอก/แก้รายชื่อในฐานะ AGENT (S6 S7 B1 M1 M2 M4 MINOR1)");
  const save = (code: string, pid: string, rev: number, fields?: Rec, extra: Rec = {}, tag = "own", k0 = "KA") => pin("portalPaxSave", k0, { code, passengerId: pid, expectedRev: rev, idempotencyKey: String(extra.idempotencyKey ?? key("ps")), ...(fields ? { fields } : {}), ...Object.fromEntries(Object.entries(extra).filter(([k1]) => k1 !== "idempotencyKey")) }, tag);
  const revOf = async (pid: string) => num(R((await paxRow(pid)).answers).rev ?? 0) || 0;
  await st("P-1", "[service] M4 portalPaxPrepare พร้อมกันสองคำขอ (OWNER + SALES?) บนการจองไม่มีช่อง (2 ที่นั่ง) ⇒ แถวรวม 2 ไม่ซ้ำ · passengerIds เท่ากัน · เรียกซ้ำ ⇒ created 0 ids เดิม · audit slots_created via AGENT ไม่มี agentUserId", async () => {
    needP("portalPaxPrepare"); needFx();
    const [a, b] = await Promise.all([pin("portalPaxPrepare", "KA", { code: BC.prep }), pin("portalPaxPrepare", "KA", { code: BC.prep }, "adm")]);
    ok(a.ok === true && b.ok === true, `prepare: ${fmt(a)} | ${fmt(b)}`);
    const rows = await paxRows(B.prep); const ids = rows.map((x) => String(x.id)).sort();
    const c = await pin("portalPaxPrepare", "KA", { code: BC.prep });
    const au = await auditsOf(B.prep); const s = JSON.stringify(au);
    eq([rows.length, [...(a.passengerIds as string[])].sort(), [...(b.passengerIds as string[])].sort(), num(a.created) + num(b.created), num(c.created), [...(c.passengerIds as string[])].sort()], [2, ids, ids, 2, 0, ids], "ช่อง");
    ok(au.some((x) => x.action === "trips.passenger.slots_created" && R(x.after).via === "AGENT"), `audit ${s.slice(0, 160)}`); ok(!s.includes(AGY.KA.u.own.userId) && !s.includes(AGY.KA.u.adm.userId), "audit มี agentUserId");
  });
  await st("P-2", "[service] S6 บันทึก (PENDING · ก่อนปิดรับ) ✓ rev +1 · ส่งซ้ำคีย์เดิม = ผลเดิม replayed · คีย์เดิมเนื้อต่าง ⇒ IDEMPOTENCY_CONFLICT · rev เก่า ⇒ STATE_CONFLICT · ไม่ส่ง passengerId ⇒ VALIDATION", async () => {
    needP("portalPaxSave"); needFx(); const pid = PAX.main[1]; const r0 = await revOf(pid); const k1 = key("p2");
    const a = await save(BC.main, pid, r0, { fullName: "Anong Second", phone: "+66811110002" }, { idempotencyKey: k1 }); ok(a.ok === true, `บันทึก: ${fmt(a)}`);
    const b = await save(BC.main, pid, r0, { fullName: "Anong Second", phone: "+66811110002" }, { idempotencyKey: k1 });
    const c = await save(BC.main, pid, r0, { fullName: "Other" }, { idempotencyKey: k1 });
    const d = await save(BC.main, pid, r0, { fullName: "Stale" });
    const e = await pin("portalPaxSave", "KA", { code: BC.main, expectedRev: r0 + 1, idempotencyKey: key("p2e"), fields: { fullName: "NoPid" } });
    eq([num(a.rev), b.replayed, num(b.rev), String(c.code), String(d.code), String(e.code), String((await paxRow(pid)).fullName)], [r0 + 1, true, r0 + 1, "IDEMPOTENCY_CONFLICT", "STATE_CONFLICT", "VALIDATION", "Anong Second"], "ผล");
  });
  await st("P-3", "[service] M2 ส่งครบทุกช่องบังคับ ⇒ formStatus SUBMITTED · answers.submittedVia = \"AGENT\" · audit trips.passenger.updated: via AGENT · keyHash = mac(ag:<acc>:<member>, key) · actorId ไม่ใช่ agentUserId · ไม่มี agentUserId ในแถวร้าน", async () => {
    needP("portalPaxSave"); needFx(); const pid = PAX.twin[0]; const k1 = key("p3");
    const r = await save(BC.twin, pid, await revOf(pid), { fullName: "Complete Person", nationality: "TH", dob: "1985-01-02", docType: "PASSPORT", docNumber: "AB9876543", docExpiry: "2031-01-01" }, { idempotencyKey: k1 });
    ok(r.ok === true, `บันทึก: ${fmt(r)}`); const p = await paxRow(pid); const au = (await auditsOf(pid)).filter((x) => x.action === "trips.passenger.updated"); const last = R(au[au.length - 1]?.after);
    const mac = PX("mac") as (x: unknown) => string;
    eq([String(p.formStatus), R(p.answers).submittedVia, last.via, last.keyHash, au[au.length - 1]?.actorId === AGY.KA.u.own.userId], ["SUBMITTED", "AGENT", "AGENT", mac(["trips.t08.key", `ag:${AGY.KA.acc}:${AGY.KA.u.own.memberId}`, k1]), false], "ผล");
    ok(!JSON.stringify(await auditsOf(pid)).includes(AGY.KA.u.own.userId), "audit มี agentUserId");
  });
  await st("P-4", "[service] เทียบทาง STAFF: ข้อมูลชุดเดียวกันบนแถวคู่ (twin[1] ทาง STAFF · twin[0] ทาง AGENT ใน P-3) ⇒ formStatus/rev/คอลัมน์ (fullName nationality dob docType docLast4 docExpiry) เดียวกัน · action audit เดียวกัน", async () => {
    needP("portalPaxSave"); needFx(); const pa = PAX.twin[0], ps = PAX.twin[1];
    const r = R(await PX("updateTripPassenger")(staffCtx(), { passengerId: ps, idempotencyKey: key("p4"), expectedRev: await revOf(ps), fields: { fullName: "Complete Person", nationality: "TH", dob: "1985-01-02", docType: "PASSPORT", docNumber: "AB9876543", docExpiry: "2031-01-01" } }));
    ok(r.ok === true, fmt(r)); const A0 = await paxRow(pa), S0 = await paxRow(ps);
    const pick = (x: Rec) => [x.formStatus, R(x.answers).rev, x.fullName, x.nationality, ymdOf(x.dob), x.docType, x.docLast4, ymdOf(x.docExpiry)];
    eq(pick(A0), pick(S0), "AGENT vs STAFF");
    eq([(await auditsOf(pa)).some((x) => x.action === "trips.passenger.updated"), (await auditsOf(ps)).some((x) => x.action === "trips.passenger.updated")], [true, true], "audit");
  });
  await st("P-5", "[service] S7 อินพุต health / guardian (A34 ปิด) ⇒ FORBIDDEN SENSITIVE_PERMISSION · คีย์แปลก (via · docNumberEnc · submittedVia · fields.allergies ที่ OFF) ⇒ VALIDATION/FORBIDDEN · แถวไม่เปลี่ยน", async () => {
    needP("portalPaxSave"); needFx(); const pid = PAX.main[1]; const rv = await revOf(pid); const before = JSON.stringify(await paxRow(pid));
    codeR(await save(BC.main, pid, rv, undefined, { health: { declined: true } }), "FORBIDDEN", "health", "SENSITIVE_PERMISSION");
    codeR(await save(BC.main, pid, rv, undefined, { guardian: { name: "Papa", relation: "PARENT" } }), "FORBIDDEN", "guardian", "SENSITIVE_PERMISSION");
    for (const ex of [{ via: "STAFF" }, { docNumberEnc: "x" }, { submittedVia: "LINK" }]) codeR(await save(BC.main, pid, rv, { fullName: "K" }, ex), "VALIDATION", `คีย์ ${Object.keys(ex)[0]}`);
    codeR(await save(BC.main, pid, rv, { allergies: "nuts" }), ["VALIDATION", "FORBIDDEN"], "allergies");
    eq(JSON.stringify(await paxRow(pid)), before, "แถวเปลี่ยน");
  });
  await st("P-6", "[service] B1 isMinorDeclared ⇒ FORBIDDEN · fields.docNumber = null ⇒ FORBIDDEN · แถว/เลขเอกสารไม่เปลี่ยน", async () => {
    needP("portalPaxSave"); needFx(); const pid = PAX.med[0]; const rv = await revOf(pid); const before = await paxRow(pid);
    codeR(await save(BC.med, pid, rv, undefined, { isMinorDeclared: true }), "FORBIDDEN", "isMinorDeclared");
    codeR(await save(BC.med, pid, rv, { docNumber: null }), "FORBIDDEN", "docNumber null");
    const after = await paxRow(pid); eq([after.docNumberEnc, after.docLast4, R(after.answers).isMinorDeclared], [before.docNumberEnc, before.docLast4, undefined], "แถว");
  });
  await st("P-7", "[service] B1 dob → ผู้เยาว์ ขณะสุขภาพ PROVIDED (SELF) ⇒ STATE_CONFLICT CONTACT_SHOP · health เดิม · ไฟล์ MEDICAL ไม่ถูกลบ · ไม่มีแถว consentWithdrawn · ไม่มีอีเวนต์ลบ · ตัวบวก: dob เปลี่ยนได้เมื่อ health MISSING (main[1])", async () => {
    needP("portalPaxSave"); needFx(); const pid = PAX.med[0];
    const a0 = R((await paxRow(pid)).answers);
    if (!a0.health) await setPax(pid, { answers: { ...a0, health: { status: "PROVIDED", box: "qcbox", consent: { version: "v1", textHash: "qc", locale: "th", at: new Date().toISOString(), via: "LINK", signerRole: "SELF" } } } });
    if (!(await countOf(`SELECT count(*)::int AS n FROM "TripDocument" WHERE "passengerId" = $1 AND kind = 'MEDICAL'`, [pid]))) for (const kind of ["MEDICAL", "PASSPORT"]) await insertRow("TripDocument", { id: rid("doc"), tenantId: tA, unitId: uA, passengerId: pid, kind, fileId: rid("file"), retainUntil: new Date(Date.now() + 365 * DAY), updatedAt: new Date() });
    const h0 = JSON.stringify(R((await paxRow(pid)).answers).health);
    const r = await save(BC.med, pid, await revOf(pid), { dob: "2015-06-01" }); codeR(r, "STATE_CONFLICT", "dob ผู้เยาว์", "CONTACT_SHOP");
    const r2 = await save(BC.med, pid, await revOf(pid), { dob: "1991-05-17" }); codeR(r2, "STATE_CONFLICT", "dob ผู้ใหญ่ก็ไม่ได้", "CONTACT_SHOP");
    const med = await countOf(`SELECT count(*)::int AS n FROM "TripDocument" WHERE "passengerId" = $1 AND kind = 'MEDICAL' AND "deletedAt" IS NULL`, [pid]);
    const wd = (await auditsOf(pid)).filter((x) => /consent_withdrawn|withdraw/i.test(String(x.action))).length;
    eq([JSON.stringify(R((await paxRow(pid)).answers).health), med, wd, ymdOf((await paxRow(pid)).dob).slice(0, 4)], [h0, 1, 0, "1990"], "สุขภาพ/ไฟล์/วันเกิด");
    const ok2 = await save(BC.main, PAX.main[1], await revOf(PAX.main[1]), { dob: "1992-03-04" }); ok(ok2.ok === true, `ตัวบวก dob: ${fmt(ok2)}`);
  });
  await st("P-8", "[service] M1 แถว VERIFIED: แก้ fullName ⇒ STATE_CONFLICT CONTACT_SHOP · แก้ pickupHotel ✓ · แถวที่ลูกค้าส่งเองผ่าน LINK (SUBMITTED): fullName ✗ CONTACT_SHOP · pickupHotel ✓", async () => {
    needP("portalPaxSave"); needFx(); const [pv, pl] = PAX.lr;
    const fill = { fullName: "Verified Vee", nationality: "TH", dob: "1980-02-02", docType: "PASSPORT", docNumber: "VV1111111", docExpiry: "2032-02-02" };
    if (String((await paxRow(pv)).formStatus) !== "VERIFIED") {
      ok(R(await PX("updateTripPassenger")(staffCtx(), { passengerId: pv, idempotencyKey: key("p8a"), expectedRev: await revOf(pv), fields: fill })).ok === true, "STAFF กรอก");
      ok(R(await PX("setPassengerFormStatus")(staffCtx(), { passengerId: pv, expectedRev: await revOf(pv), status: "VERIFIED" })).ok === true, "VERIFIED");
      ok(R(await PX("updateTripPassenger")(staffCtx(), { passengerId: pl, idempotencyKey: key("p8b"), expectedRev: await revOf(pl), fields: { ...fill, fullName: "Linked Lin", docNumber: "LL2222222" } })).ok === true, "STAFF กรอก (จำลองลิงก์)");
      const a = R((await paxRow(pl)).answers); await setPax(pl, { answers: { ...a, submittedVia: "LINK" } });
    }
    codeR(await save(BC.lr, pv, await revOf(pv), { fullName: "Changed" }), "STATE_CONFLICT", "VERIFIED fullName", "CONTACT_SHOP");
    const a1 = await save(BC.lr, pv, await revOf(pv), { pickupHotel: "Hotel Verified" }); ok(a1.ok === true, `VERIFIED pickup: ${fmt(a1)}`);
    codeR(await save(BC.lr, pl, await revOf(pl), { fullName: "Changed" }), "STATE_CONFLICT", "LINK fullName", "CONTACT_SHOP");
    const a2 = await save(BC.lr, pl, await revOf(pl), { pickupHotel: "Hotel Linked" }); ok(a2.ok === true, `LINK pickup: ${fmt(a2)}`);
    eq([String((await paxRow(pv)).fullName), String((await paxRow(pv)).formStatus), String((await paxRow(pl)).fullName)], ["Verified Vee", "VERIFIED", "Linked Lin"], "แถว");
  });
  // ORACLE-EDIT r2 (มติรอบ 3 ข้อ 1 · ปิดไว้ก่อน): VERIFIED และแถวที่พนักงานเคยเขียน = LIMITED · แถวที่เอเจนซี่เขียนเองและไม่มีใครแตะ = FULL + ALL
  await st("P-9", "[service] มุมมอง: แถว LINK ⇒ คีย์ตรงตัว LIMITED + PICKUP_ONLY · แถว VERIFIED ⇒ LIMITED + PICKUP_ONLY (มติรอบ 3) · แถวที่พนักงานเขียน (main[0]) ⇒ LIMITED · แถวที่เอเจนซี่เขียนเอง (main[1]) ⇒ FULL + ALL", async () => {
    needP("portalBooking"); needFx(); const r = await pin("portalBooking", "KA", { code: BC.lr }); ok(r.ok === true, fmt(r));
    const ps = asArr(r.passengers); const pl = ps.find((x) => x.passengerId === PAX.lr[1]) ?? {}, pv = ps.find((x) => x.passengerId === PAX.lr[0]) ?? {};
    const mp = asArr((await pin("portalBooking", "KA", { code: BC.main })).passengers); const m0 = mp.find((x) => x.passengerId === PAX.main[0]) ?? {}, m1 = mp.find((x) => x.passengerId === PAX.main[1]) ?? {};
    eq([Object.keys(pl).sort(), pl.view, pl.editable, Object.keys(pv).sort(), pv.editable, m0.view, m0.editable, m1.view, m1.editable], [PAX_LIMITED, "LIMITED", "PICKUP_ONLY", PAX_LIMITED, "PICKUP_ONLY", "LIMITED", "PICKUP_ONLY", "FULL", "ALL"], "มุมมอง");
  });
  // ORACLE-EDIT r1 (มติผู้คุม รอบ 2 ข้อ 1 · OC-4 เปลี่ยน): SUBMITTED ที่ AGENT บัญชีเดียวกันส่ง = editable ALL (กติกา B1 ยังบังคับ) · SUBMITTED ของ STAFF = PICKUP_ONLY · LINK = LIMITED + PICKUP_ONLY · VERIFIED = PICKUP_ONLY
  await st("P-10", "[service] มติรอบ 2 ข้อ 1: แถว SUBMITTED ที่ AGENT บัญชีเดียวกันส่ง (twin[0]) ⇒ editable ALL · แก้ fullName ✓ · B1 ยังบังคับ: docNumber:null ⇒ FORBIDDEN · isMinorDeclared ⇒ FORBIDDEN", async () => {
    needP("portalPaxSave", "portalBooking"); needFx(); const pid = PAX.twin[0];
    const v = asArr((await pin("portalBooking", "KA", { code: BC.twin })).passengers).find((x) => x.passengerId === pid) ?? {};
    eq([v.editable, v.view], ["ALL", "FULL"], "มุมมอง");
    const r = await save(BC.twin, pid, await revOf(pid), { fullName: "Again Fixed" }); ok(r.ok === true, `แก้คำผิด: ${fmt(r)}`);
    codeR(await save(BC.twin, pid, await revOf(pid), { docNumber: null }), "FORBIDDEN", "docNumber null");
    codeR(await save(BC.twin, pid, await revOf(pid), undefined, { isMinorDeclared: false }), "FORBIDDEN", "isMinorDeclared");
    eq([String((await paxRow(pid)).fullName), R((await paxRow(pid)).answers).submittedVia], ["Again Fixed", "AGENT"], "แถว");
  });
  await st("P-17", "[service] มติรอบ 2: แถว SUBMITTED ที่ STAFF กรอก (twin[1]) ⇒ editable PICKUP_ONLY · fullName ⇒ STATE_CONFLICT CONTACT_SHOP · pickupHotel ✓ แล้วคง formStatus SUBMITTED + submittedVia STAFF", async () => {
    needP("portalPaxSave", "portalBooking"); needFx(); const pid = PAX.twin[1];
    const v = asArr((await pin("portalBooking", "KA", { code: BC.twin })).passengers).find((x) => x.passengerId === pid) ?? {}; eq(v.editable, "PICKUP_ONLY", "editable");
    codeR(await save(BC.twin, pid, await revOf(pid), { fullName: "Staff Row Edit" }), "STATE_CONFLICT", "fullName", "CONTACT_SHOP");
    ok((await save(BC.twin, pid, await revOf(pid), { pickupHotel: "Hotel Staffrow" })).ok === true, "pickup");
    const p = await paxRow(pid); eq([String(p.formStatus), R(p.answers).submittedVia, R(R(p.answers).fields).pickupHotel], ["SUBMITTED", "STAFF", "Hotel Staffrow"], "คงสถานะ/ผู้ส่ง");
  });
  await st("P-18", "[service] มติรอบ 2: หลังแก้โรงแรม (P-8) แถว LINK ยัง submittedVia LINK + มุมมอง LIMITED (ไม่กลายเป็น AGENT) · แถว VERIFIED ยัง VERIFIED + submittedVia เดิม (ไม่ถูกลดขั้น)", async () => {
    needP("portalBooking"); needFx(); const [pv, pl] = PAX.lr; const P0 = await paxRow(pv), P1 = await paxRow(pl);
    const ps = asArr((await pin("portalBooking", "KA", { code: BC.lr })).passengers);
    eq([String(P1.formStatus), R(P1.answers).submittedVia, ps.find((x) => x.passengerId === pl)?.view, String(P0.formStatus), R(P0.answers).submittedVia, R(R(P0.answers).fields).pickupHotel], ["SUBMITTED", "LINK", "LIMITED", "VERIFIED", "STAFF", "Hotel Verified"], "คงสถานะ");
  });
  // ORACLE-EDIT r2: T30 ทดสอบบนแถวที่เอเจนซี่กรอกเอง (แถวที่พนักงานใส่เลขเอกสาร = LIMITED ตามมติรอบ 3) — ช่วงกรอกตั้งปิดรับ 0 วันชั่วคราว แล้วคืน 3 วัน
  await st("P-11", "[service] T30 ใช้กับ AGENT (แถวที่เอเจนซี่กรอกเอง · เดินทางอีก 2 วัน · ปิดรับ 3 วัน): เลขเอกสารค่าใหม่ ⇒ VALIDATION PASSPORT_CUTOFF_PASSED · ค่าเดิมซ้ำ ✓ · ชื่อ ✓", async () => {
    needP("portalPaxSave", "portalPaxPrepare"); needFx();
    const pr = await pin("portalPaxPrepare", "KA", { code: BC.soon }); ok(pr.ok === true, `prepare soon: ${fmt(pr)}`); const pid = String((pr.passengerIds as string[])[0]);
    if (!(await paxRow(pid)).docNumberEnc) {
      try { await setV(tA, [{ key: "trips.pax.passportCutoffDays", scope: "UNIT", scopeId: uA, value: { domestic: 0, crossBorder: 0 } }]); const f = await save(BC.soon, pid, await revOf(pid), { docNumber: "SN5555555", fullName: "Soon Traveller" }); ok(f.ok === true, `เอเจนซี่กรอกก่อนปิดรับ: ${fmt(f)}`); }
      finally { await setV(tA, [{ key: "trips.pax.passportCutoffDays", scope: "UNIT", scopeId: uA, value: { domestic: 3, crossBorder: 21 } }]); }
    }
    codeR(await save(BC.soon, pid, await revOf(pid), { docNumber: "NEW0000001" }), "VALIDATION", "ค่าใหม่หลังปิดรับ", "PASSPORT_CUTOFF_PASSED");
    const same = await save(BC.soon, pid, await revOf(pid), { docNumber: "SN5555555" }); ok(same.ok === true, `ค่าเดิม: ${fmt(same)}`);
    const nm = await save(BC.soon, pid, await revOf(pid), { fullName: "Soon Renamed" }); ok(nm.ok === true, `ชื่อ: ${fmt(nm)}`);
  });
  await st("P-12", "[service] S6 การจองปิดรับ: CANCELLED · EXPIRED · TRAVELLED · ลบ PII แล้ว · หลัง endsAt ⇒ STATE_CONFLICT BOOKING_CLOSED (บันทึก) · แถวไม่เปลี่ยน · editable NONE ในรายละเอียด (ที่อ่านได้)", async () => {
    needP("portalPaxSave"); needFx(); const bad: string[] = [];
    for (const k0 of ["can", "exp", "trv", "purge", "past"]) {
      const pid = PAX[k0][0]; const before = JSON.stringify(await paxRow(pid));
      const r = await save(BC[k0], pid, await revOf(pid), { fullName: "Closed Write" });
      if (!(r.ok === false && r.code === "STATE_CONFLICT" && reasonOf(r) === "BOOKING_CLOSED")) bad.push(`${k0}: ${fmt(r).slice(0, 80)}`);
      if (JSON.stringify(await paxRow(pid)) !== before) bad.push(`${k0}: แถวเปลี่ยน`);
    }
    const d = await pin("portalBooking", "KA", { code: BC.can }); if (!asArr(d.passengers).every((x) => x.editable === "NONE")) bad.push(`editable can ${fmt(asArr(d.passengers).map((x) => x.editable))}`);
    eq(bad, [], "ปิดรับ");
  });
  await st("P-13", "[service] MINOR 1 การจองถูกยกเลิกแทรกระหว่างบันทึก (สองการเชื่อมต่อจริง: ข้อสอบถือ FOR UPDATE แถวการจอง → บันทึกต้องรอ → ยกเลิก + commit) ⇒ STATE_CONFLICT BOOKING_CLOSED · แถวไม่เปลี่ยน", async () => {
    needP("portalPaxSave"); needFx(); const pid = PAX.race[0]; const rv = await revOf(pid); const before = JSON.stringify(await paxRow(pid));
    const c = await pool.connect(); let waited = false; let res: Rec = {};
    try {
      await c.query("BEGIN"); await c.query(`SELECT id FROM "TripBooking" WHERE id = $1 FOR UPDATE`, [B.race]);
      const p = save(BC.race, pid, rv, { fullName: "Race Write" });
      for (let i = 0; i < 100 && !waited; i++) { await sleep(150); waited = (await countOf(`SELECT count(*)::int AS n FROM pg_locks WHERE NOT granted AND pid <> pg_backend_pid()`, [])) > 0; }
      await c.query(`UPDATE "TripBooking" SET status = 'CANCELLED', "cancelledAt" = now(), version = version + 1 WHERE id = $1`, [B.race]); await c.query("COMMIT");
      res = await withTimer(p, 60_000, "บันทึก");
    } finally { await c.query("ROLLBACK").catch(() => undefined); c.release(); }
    ok(waited, `บันทึกไม่รออ่านการจองใต้ล็อก (ผล ${fmt(res)})`); codeR(res, "STATE_CONFLICT", "แทรก", "BOOKING_CLOSED"); eq(JSON.stringify(await paxRow(pid)), before, "แถว");
  });

  await st("P-14", "[service] SALES บันทึกการจองของตัวเอง (s1) ✓ · audit memberId/keyHash เป็นของสมาชิก SALES (ag:<acc>:<memberSales>)", async () => {
    needP("portalPaxSave"); needFx(); const pid = PAX.s1[0]; const k1 = key("p14");
    const r = await save(BC.s1, pid, await revOf(pid), { fullName: "Sales Person" }, { idempotencyKey: k1 }, "sal"); ok(r.ok === true, fmt(r));
    const au = (await auditsOf(pid)).filter((x) => x.action === "trips.passenger.updated"); const mac = PX("mac") as (x: unknown) => string;
    eq(R(au[au.length - 1]?.after).keyHash, mac(["trips.t08.key", `ag:${AGY.KA.acc}:${AGY.KA.u.sal.memberId}`, k1]), "keyHash");
  });
  await st("P-15", "[service] ค่าช่องผิดรูป (dob อนาคต · วันที่ผิด · ชื่อยาว 9,000) ⇒ VALIDATION · แถวไม่เปลี่ยน", async () => {
    needP("portalPaxSave"); needFx(); const pid = PAX.adm[0]; const before = JSON.stringify(await paxRow(pid));
    for (const f of [{ dob: "2099-01-01" }, { docExpiry: "2027-02-30" }, { fullName: "x".repeat(9_000) }]) codeR(await save(BC.adm, pid, await revOf(pid), f), "VALIDATION", fmt(f).slice(0, 30));
    eq(JSON.stringify(await paxRow(pid)), before, "แถว");
  });
  await st("P-16", "[service] ทาง AGENT ไม่แตะเอกสารรับทราบความเสี่ยง/ผู้ปกครอง: waiverEvidence · waiverSignedAt · guardianConsent ของ med ไม่เปลี่ยนตลอดกลุ่ม P · ไม่มีไฟล์ MEDICAL ถูกลบในร้าน A ระหว่างรัน", async () => {
    needFx(); const p = await paxRow(PAX.med[0]);
    eq([p.waiverEvidence ?? null, p.waiverSignedAt ?? null, p.guardianConsent ?? null, await countOf(`SELECT count(*)::int AS n FROM "TripDocument" WHERE "tenantId" = $1 AND kind = 'MEDICAL' AND "deletedAt" IS NOT NULL`, [tA])], [null, null, null, 0], "ไม่เปลี่ยน");
  });

  // ═══════════════ H. ตาราง HealthView ═══════════════
  section("H", "ตาราง HealthView 7 ค่า → ค่าที่เอเจนซี่เห็น (SN-3 · M3) · มุมมองเต็มไม่มีข้อมูลอ่อนไหว");
  // ORACLE-EDIT r2: ตาราง HealthView ทดสอบบนแถวที่เอเจนซี่กรอกเองผ่านตัวห่อ (FULL) แล้วฉีดสถานะสุขภาพโดยคง origin/rev (กันลึก) · แถว LIMITED ต้องไม่มีคีย์ health
  const agentFill = async (code: string, pid: string, fields: Rec, tag = "own") => { const r = await save(code, pid, await revOf(pid), fields, {}, tag); ok(r.ok === true, `เอเจนซี่กรอก ${pid}: ${fmt(r)}`); return r; };
  const injectHealth = async (pid: string, st0: string) => { const a = R((await paxRow(pid)).answers); const at = new Date().toISOString(); const { health: _h, ...rest } = a; void _h;
    const h = st0 === "MISSING" ? undefined : st0 === "PROVIDED" ? { status: st0, box: "qcbox", consent: { version: "v1", textHash: "qc", locale: "th", at, via: "LINK", signerRole: "SELF" } } : { status: st0, at };
    await setPax(pid, { answers: h ? { ...rest, health: h } : rest }); };
  await st("H-1", "[service] แถว hv 6 แถวที่เอเจนซี่กรอกเอง (FULL) + ฉีดสุขภาพ MISSING PROVIDED DECLINED WITHDRAWN GUARDIAN_REQUIRED PURGED (คง origin/rev) + nh (NOT_COLLECTED) ⇒ health ตาม SN-3 · ไม่มีคำเหตุในผล · แถว LIMITED ไม่มีคีย์ health", async () => {
    needP("portalBooking", "portalPaxSave"); needFx(); const sts = ["MISSING", "PROVIDED", "DECLINED", "WITHDRAWN", "GUARDIAN_REQUIRED", "PURGED"];
    for (const [i, s0] of sts.entries()) { const pid = PAX.hv[i]; if (!R(R((await paxRow(pid)).answers).origin).via) await agentFill(BC.hv, pid, { fullName: `Hv Person ${i}` }); await injectHealth(pid, s0); }
    const r = await pin("portalBooking", "KA", { code: BC.hv }); const ps = asArr(r.passengers);
    const got = sts.map((_, i) => { const x = ps.find((y) => y.passengerId === PAX.hv[i]) ?? {}; return `${String(x.view)}:${String(x.health)}`; });
    if (!R(R((await paxRow(PAX.nh[0])).answers).origin).via) await agentFill(BC.nh, PAX.nh[0], { fullName: "Nh Person" });
    const nh = asArr((await pin("portalBooking", "KA", { code: BC.nh })).passengers)[0] ?? {};
    eq([...got, `${String(nh.view)}:${String(nh.health)}`], [...sts.map((s0) => `FULL:${AGENT_HEALTH[s0]}`), `FULL:${AGENT_HEALTH.NOT_COLLECTED}`], "ตาราง");
    ok(!/DECLINED|WITHDRAWN|GUARDIAN_REQUIRED|PURGED/.test(JSON.stringify(r)), "เผยเหตุ");
    const lim = asArr((await pin("portalBooking", "KA", { code: BC.lr })).passengers); ok(lim.every((x) => !("health" in x)), `LIMITED มี health ${fmt(lim)}`);
  });
  await st("H-2", "[service] มุมมองเต็มบนแถวที่เอเจนซี่กรอกเอง (mv[0]: dob 1990-05-17 · เลขเอกสาร QX7654321 · เบอร์) + ไฟล์ MEDICAL/PASSPORT ⇒ คีย์ ⊆ AgentPax · documents มีแค่ PASSPORT คีย์ {kind uploadedAt deleted} · dob จริงไม่อยู่ในผล (maskOnScreen) · ไม่มีเลขเต็ม · ไม่มีคีย์ต้องห้าม", async () => {
    needP("portalBooking", "portalPaxSave"); needFx(); const pid = PAX.mv[0];
    if (!R(R((await paxRow(pid)).answers).origin).via) await agentFill(BC.mv, pid, { fullName: "Mv Owner", dob: "1990-05-17", docNumber: "QX7654321", phone: "+66877776666" });
    if (!(await countOf(`SELECT count(*)::int AS n FROM "TripDocument" WHERE "passengerId" = $1`, [pid]))) for (const kind of ["MEDICAL", "PASSPORT"]) await insertRow("TripDocument", { id: rid("doc"), tenantId: tA, unitId: uA, passengerId: pid, kind, fileId: rid("file"), retainUntil: new Date(Date.now() + 365 * DAY), updatedAt: new Date() });
    const r = await pin("portalBooking", "KA", { code: BC.mv }); const p = asArr(r.passengers).find((x) => x.passengerId === pid) ?? {};
    const docs = asArr(p.documents); const s0 = JSON.stringify(r);
    eq([p.view, Object.keys(p).filter((k0) => !PAX_FULL.includes(k0)), docs.map((d) => d.kind).sort(), [...new Set(docs.flatMap((d) => Object.keys(d)))].sort(), s0.includes("1990-05-17"), s0.includes("QX7654321"), forbiddenIn(r)],
      ["FULL", [], ["PASSPORT"], ["deleted", "kind", "uploadedAt"], false, false, []], "ผล");
  });
  await st("H-3", "[service] B1 บนแถวที่เอเจนซี่เป็นเจ้าของ (mv[1]) + สุขภาพ PROVIDED (ฉีด · คง origin/rev) + ไฟล์ MEDICAL: dob → ผู้เยาว์ ⇒ STATE_CONFLICT CONTACT_SHOP · สุขภาพเดิม · ไฟล์ MEDICAL ไม่ถูกลบ · ไม่มี consent_withdrawn", async () => {
    needP("portalPaxSave"); needFx(); const pid = PAX.mv[1];
    if (!R(R((await paxRow(pid)).answers).origin).via) await agentFill(BC.mv, pid, { fullName: "Mv Health", dob: "1991-01-01" });
    await injectHealth(pid, "PROVIDED");
    if (!(await countOf(`SELECT count(*)::int AS n FROM "TripDocument" WHERE "passengerId" = $1 AND kind = 'MEDICAL'`, [pid]))) await insertRow("TripDocument", { id: rid("doc"), tenantId: tA, unitId: uA, passengerId: pid, kind: "MEDICAL", fileId: rid("file"), retainUntil: new Date(Date.now() + 365 * DAY), updatedAt: new Date() });
    const v = asArr((await pin("portalBooking", "KA", { code: BC.mv })).passengers).find((x) => x.passengerId === pid) ?? {}; eq([v.view, v.health], ["FULL", "PROVIDED"], "ตัวบวกมุมมองเต็ม");
    const h0 = JSON.stringify(R((await paxRow(pid)).answers).health);
    codeR(await save(BC.mv, pid, await revOf(pid), { dob: "2015-06-01" }), "STATE_CONFLICT", "dob ผู้เยาว์", "CONTACT_SHOP");
    eq([JSON.stringify(R((await paxRow(pid)).answers).health), await countOf(`SELECT count(*)::int AS n FROM "TripDocument" WHERE "passengerId" = $1 AND kind = 'MEDICAL' AND "deletedAt" IS NULL`, [pid]), (await auditsOf(pid)).filter((x) => /withdraw/i.test(String(x.action))).length, ymdOf((await paxRow(pid)).dob)], [h0, 1, 0, "1991-01-01"], "ไม่แตะสุขภาพ");
  });

  // ═══════════════ O. ที่มาของแถว (ORACLE-ADD r2 · มติรอบ 3 BLOCKER-1/MAJOR-1 · หลังรอบแก้ ec58620f8 + b9eacff71) ═══════════════
  section("O", "ที่มาของแถวแบบปิดไว้ก่อน · ทางโรงแรมแยก (มติรอบ 3)");
  const FULLSET = { nationality: "TH", dob: "1984-04-04", docType: "PASSPORT", docExpiry: "2035-01-01" };
  const viewOf = async (code: string, pid: string, tag = "own") => asArr((await pin("portalBooking", "KA", { code }, tag)).passengers).find((x) => x.passengerId === pid) ?? {};
  const limitedExact = (v: Rec, what: string) => eq([Object.keys(v).sort(), v.view, v.editable], [PAX_LIMITED, "LIMITED", "PICKUP_ONLY"], what);
  const linkSubmit = async (pid: string, fields: Rec) => {
    const li = R(await PX("issuePassengerFormLink")(staffCtx(), { passengerId: pid })); ok(li.ok === true, `ออกลิงก์: ${fmt(li)}`);
    const r = R(await PX("submitPassengerForm")({ clientKey: `qc:a22a:${hex(6)}` }, { token: String(R(li.value).token), idempotencyKey: key("ol"), expectedRev: await revOf(pid), fields })); ok(r.ok === true, `ส่งผ่านลิงก์: ${fmt(r)}`);
  };
  const staffFix = async (pid: string, fields: Rec) => { const r = R(await PX("updateTripPassenger")(staffCtx(), { passengerId: pid, idempotencyKey: key("os"), expectedRev: await revOf(pid), fields })); ok(r.ok === true, `พนักงานแก้: ${fmt(r)}`); };
  const staffStatus = async (pid: string, status: string, fixReason?: string) => { const r = R(await PX("setPassengerFormStatus")(staffCtx(), { passengerId: pid, expectedRev: await revOf(pid), status, ...(fixReason ? { fixReason } : {}) })); ok(r.ok === true, `ตั้งสถานะ ${status}: ${fmt(r)}`); };
  await st("O-1", "[service] (ก) ลูกค้าบันทึกผ่านลิงก์ไม่ครบ (ชื่อ + เบอร์ + สัญชาติ) ⇒ เอเจนซี่ได้ LIMITED + PICKUP_ONLY คีย์ตรงตัว · ไม่มีเบอร์/สัญชาติ/dob/เอกสารในผล · แก้ชื่อ ⇒ CONTACT_SHOP", async () => {
    needP("portalBooking", "portalPaxSave"); needFx(); const pid = String((await paxRows(B.prep))[0]?.id ?? "");
    if (!(await revOf(pid))) await linkSubmit(pid, { fullName: "Partial Customer", phone: "+66855554444", nationality: "DE" });
    const v = await viewOf(BC.prep, pid); limitedExact(v, "มุมมอง"); const s0 = JSON.stringify(v);
    eq([s0.includes("855554444"), s0.includes('"DE"'), String((await paxRow(pid)).formStatus)], [false, false, "PENDING"], "ไม่เผย");
    codeR(await save(BC.prep, pid, await revOf(pid), { fullName: "Agent Rename" }), "STATE_CONFLICT", "แก้ชื่อ", "CONTACT_SHOP");
  });
  await st("O-2", "[service] (ข) ลูกค้าส่งครบผ่านลิงก์ แล้วพนักงานแก้คำผิด ⇒ เอเจนซี่ยัง LIMITED + PICKUP_ONLY", async () => {
    needP("portalBooking"); needFx(); const pid = String((await paxRows(B.prep))[1]?.id ?? "");
    if (!(await revOf(pid))) { await linkSubmit(pid, { fullName: "Full Cusotmer", ...FULLSET, docNumber: "LC1212121" }); await staffFix(pid, { fullName: "Full Customer" }); }
    limitedExact(await viewOf(BC.prep, pid), "มุมมอง");
  });
  await st("O-3", "[service] (ค) เอเจนซี่กรอกเอง (FULL + ALL) → พนักงานแก้ช่องหนึ่ง ⇒ LIMITED · แถวที่เอเจนซี่กรอกครบ → พนักงานตั้ง VERIFIED ⇒ LIMITED + PICKUP_ONLY", async () => {
    needP("portalBooking", "portalPaxSave"); needFx(); const [a, b] = [PAX.fr[0], PAX.fr[1]];
    await agentFill(BC.fr, a, { fullName: "Fr Zero", phone: "+66811000000" }); const v0 = await viewOf(BC.fr, a); eq([v0.view, v0.editable], ["FULL", "ALL"], "ก่อนพนักงานแตะ");
    await staffFix(a, { phone: "+66811000001" }); limitedExact(await viewOf(BC.fr, a), "หลังพนักงานแก้ช่อง");
    await agentFill(BC.fr, b, { fullName: "Fr One", ...FULLSET, docNumber: "FR1111111" }); eq(String((await paxRow(b)).formStatus), "SUBMITTED", "ส่งครบ");
    await staffStatus(b, "VERIFIED"); limitedExact(await viewOf(BC.fr, b), "หลัง VERIFIED");
  });
  await st("O-4", "[service] (ง) เอเจนซี่กรอกครบ → พนักงานตั้ง NEEDS_FIX (สถานะอย่างเดียว) ⇒ FULL + ALL + เห็น fixReason → เอเจนซี่แก้แล้วส่ง ⇒ SUBMITTED + ยัง FULL", async () => {
    needP("portalBooking", "portalPaxSave"); needFx(); const pid = PAX.fr[2];
    await agentFill(BC.fr, pid, { fullName: "Fr Two", ...FULLSET, docNumber: "FR2222222" }); await staffStatus(pid, "NEEDS_FIX", "NAME_MISMATCH");
    const v = await viewOf(BC.fr, pid); eq([v.view, v.editable, v.fixReason, v.formStatus], ["FULL", "ALL", "NAME_MISMATCH", "NEEDS_FIX"], "ตีกลับ");
    await agentFill(BC.fr, pid, { fullName: "Fr Two Fixed" });
    const v2 = await viewOf(BC.fr, pid); eq([String((await paxRow(pid)).formStatus), v2.view, v2.editable], ["SUBMITTED", "FULL", "ALL"], "แก้แล้วส่ง");
  });
  await st("O-5", "[service] (จ) ปลอมเครื่องหมาย origin ตรงฐาน: บัญชี KA แต่ rev ไม่ตรง ⇒ LIMITED · origin ของบัญชีอื่น (KY) rev ตรง ⇒ LIMITED · ไม่มีช่อง (ไม่ใช่ AGENT) ⇒ LIMITED · ตัวบวก: ของจริงก่อนปลอม = FULL", async () => {
    needP("portalBooking", "portalPaxSave"); needFx(); const pid = PAX.fr[3];
    await agentFill(BC.fr, pid, { fullName: "Fr Three" }); eq((await viewOf(BC.fr, pid)).view, "FULL", "ตัวบวก");
    const a = R((await paxRow(pid)).answers); const o = R(a.origin); const rv = num(a.rev);
    const outs: unknown[] = [];
    for (const forged of [{ ...o, agentAccountId: AGY.KA.acc, rev: rv - 1 }, { ...o, agentAccountId: AGY.KY.acc, rev: rv }, { ...o, via: "STAFF", rev: rv }]) { await setPax(pid, { answers: { ...a, origin: forged } }); const v = await viewOf(BC.fr, pid); outs.push([v.view, v.editable]); }
    eq(outs, [["LIMITED", "PICKUP_ONLY"], ["LIMITED", "PICKUP_ONLY"], ["LIMITED", "PICKUP_ONLY"]], "ปลอม");
    codeR(await save(BC.fr, pid, rv, { fullName: "Forged Write" }), "STATE_CONFLICT", "เขียนช่องเต็มบนแถวปลอม", "CONTACT_SHOP");
  });
  await st("O-6", "[service] (ฉ) แถวเก่าไม่มีเครื่องหมาย (ข้อมูลครบเขียนตรงฐาน · rev 3 · SUBMITTED) ⇒ LIMITED + PICKUP_ONLY", async () => {
    needP("portalBooking"); needFx(); const pid = PAX.fr[4];
    await setPax(pid, { fullName: "Legacy Row", nationality: "TH", dob: new Date("1975-05-05T00:00:00Z"), docType: "PASSPORT", docLast4: "4321", docExpiry: new Date("2036-01-01T00:00:00Z"), formStatus: "SUBMITTED", answers: { v: 1, rev: 3, fields: {}, submittedAt: new Date().toISOString() } });
    limitedExact(await viewOf(BC.fr, pid), "แถวเก่า");
  });
  await st("O-7", "[service] (ช) แถว LIMITED NEEDS_FIX ข้อมูลครบ: เอเจนซี่แก้โรงแรม 2 ครั้ง ⇒ ไม่มีอีเวนต์ trips.passenger.form_completed ใหม่ · formStatus/submittedVia/fixReason ไม่เปลี่ยน · rev +2 · audit ไม่มีค่าโรงแรม", async () => {
    needP("portalPaxSave"); needFx(); const pid = PAX.fr[5];
    if (String((await paxRow(pid)).formStatus) !== "NEEDS_FIX") { await staffFix(pid, { fullName: "Fr Five", ...FULLSET, docNumber: "FR5555555" }); await staffStatus(pid, "NEEDS_FIX", "DOC_UNREADABLE"); }
    const p0 = await paxRow(pid); const r0 = await revOf(pid); const t0 = new Date();
    for (const h of ["Hotel Pick QC One", "Hotel Pick QC Two"]) { const r = await save(BC.fr, pid, await revOf(pid), { pickupHotel: h }); ok(r.ok === true, `โรงแรม ${h}: ${fmt(r)}`); }
    const p1 = await paxRow(pid); const evts = await countOf(`SELECT count(*)::int AS n FROM "OutboxEvent" WHERE "tenantId" = $1 AND type = 'trips.passenger.form_completed' AND "createdAt" >= $2 AND payload->>'passengerId' = $3`, [tA, t0, pid]);
    const au = JSON.stringify((await auditsOf(pid)).map((x) => x.after));
    eq([evts, String(p1.formStatus), R(p1.answers).submittedVia ?? null, R(p1.answers).fixReason ?? null, await revOf(pid), R(R(p1.answers).fields).pickupHotel, au.includes("Hotel Pick QC")],
      [0, String(p0.formStatus), R(p0.answers).submittedVia ?? null, R(p0.answers).fixReason ?? null, r0 + 2, "Hotel Pick QC Two", false], "ทางโรงแรม");
  });
  await st("O-8", "[service] (ซ) PICKUP_ONLY ส่ง pickupHotel \"\" ⇒ VALIDATION ค่าเดิมอยู่ · (ฌ) ส่งโรงแรม + ชื่อพ่วง ⇒ ปฏิเสธ ไม่เขียนอะไร (rev/ชื่อ/โรงแรมเดิม)", async () => {
    needP("portalPaxSave"); needFx(); const pid = PAX.fr[5]; const r0 = await revOf(pid); const p0 = await paxRow(pid);
    codeR(await save(BC.fr, pid, r0, { pickupHotel: "" }), "VALIDATION", "ล้างค่า");
    const mix = await save(BC.fr, pid, r0, { pickupHotel: "Hotel Mixed", fullName: "Sneaky" }); ok(mix.ok === false, `พ่วงช่องอื่นไม่ถูกปฏิเสธ: ${fmt(mix)}`);
    const p1 = await paxRow(pid); eq([await revOf(pid), p1.fullName, R(R(p1.answers).fields).pickupHotel], [r0, p0.fullName, R(R(p0.answers).fields).pickupHotel], "ไม่เขียน");
  });
  await st("O-9", "[service] (ญ) วอเชอร์ของ ACCOUNTING ไม่มีโรงแรมรับ · ตัวบวก: OWNER เห็นโรงแรมของผู้เดินทางคนแรก (main[0] แก้ทางโรงแรม)", async () => {
    needP("portalVoucher", "portalPaxSave"); needFx(); const HOT = "Hotel Lead QC";
    if (R(R((await paxRow(PAX.main[0])).answers).fields).pickupHotel !== HOT) ok((await save(BC.main, PAX.main[0], await revOf(PAX.main[0]), { pickupHotel: HOT })).ok === true, "ตั้งโรงแรม");
    eq([JSON.stringify(await pin("portalVoucher", "KA", { code: BC.main })).includes(HOT), JSON.stringify(await pin("portalVoucher", "KA", { code: BC.main }, "acct")).includes(HOT)], [true, false], "โรงแรม");
  });
  await st("O-10", "[service] (ฎ) ลบไฟล์โลโก้เดิมล้ม (ตัวจำลองโยนตอนลบ) ⇒ ผล ok · logoFileId = ไฟล์ใหม่ · portalLogo = url ใหม่", async () => {
    needP("portalSetLogo", "portalLogo"); needFx(); const meta: Rec = { storage: { put: async () => undefined, del: async () => { throw new Error("qc storage down"); } } };
    const a = await pin("portalSetLogo", "KS", { file: { contentType: "image/png", data: PNG(500) } }, "own", SA, meta); ok(a.ok === true, `ครั้งแรก: ${fmt(a)}`); const id1 = await logoId(AGY.KS.acc);
    const b = await pin("portalSetLogo", "KS", { file: { contentType: "image/png", data: PNG(700) } }, "own", SA, meta); ok(b.ok === true, `ตั้งใหม่ขณะลบล้ม: ${fmt(b)}`);
    const id2 = await logoId(AGY.KS.acc); eq([id2 !== id1 && id2 !== "", (await pin("portalLogo", "KS", {})).url], [true, b.url], "โลโก้ใหม่");
  });
  await st("O-11", "[service] (ฏ) ฟีด: hold ที่ผูกการจองแล้ว (bookingId ตั้ง · ACTIVE · หมดใน 1 ชม.) ไม่เพิ่ม HOLD_EXPIRING · ตัวบวก: hold แบบเดียวกันที่ไม่ผูกการจองเพิ่ม 1", async () => {
    needP("portalAlerts"); needFx(); const n = async () => asArr((await pin("portalAlerts", "KA", {})).items).filter((x) => x.kind === "HOLD_EXPIRING").length;
    const n0 = await n(); const h = await fxHold(D.D1, AGY.KA.acc, 1, HOUR); await q(`UPDATE "TripHold" SET "bookingId" = $2 WHERE id = $1`, [h, B.main]);
    const n1 = await n(); await fxHold(D.D1, AGY.KA.acc, 1, HOUR); const n2 = await n();
    eq([n1, n2], [n0, Math.min(n0 + 1, 20)], "ฟีด hold");
  });
  await st("O-12", "[service] (ฐ) ทางโรงแรม: เลยวันเดินทางแทรกใน tx (ข้อสอบถือ FOR UPDATE แถวการจอง → บันทึกโรงแรมรอ → รอบเลื่อนไปอดีต + commit) ⇒ STATE_CONFLICT BOOKING_CLOSED · แถวไม่เปลี่ยน (ทางเต็มแบบยกเลิก = P-13)", async () => {
    needP("portalPaxSave"); needFx(); const pid = PAX.race2[0];
    if (!(await revOf(pid))) await staffFix(pid, { fullName: "Race Two" });
    const rv = await revOf(pid); const before = JSON.stringify(await paxRow(pid));
    const c = await pool.connect(); let waited = false; let res: Rec = {};
    try {
      await c.query("BEGIN"); await c.query(`SELECT id FROM "TripBooking" WHERE id = $1 FOR UPDATE`, [B.race2]);
      const p = save(BC.race2, pid, rv, { pickupHotel: "Hotel Late" });
      for (let i = 0; i < 100 && !waited; i++) { await sleep(150); waited = (await countOf(`SELECT count(*)::int AS n FROM pg_locks WHERE NOT granted AND pid <> pg_backend_pid()`, [])) > 0; }
      const past = new Date(Date.now() - 2 * DAY);
      await c.query(`UPDATE "TripDeparture" SET "startsAt" = $2, "endsAt" = $3, "localDate" = $4, "cutoffAt" = $2 WHERE id = $1`, [D.RACE2, past, new Date(past.getTime() + 8 * HOUR), ymdBkk(past.getTime())]);
      await c.query(`UPDATE "TripBooking" SET "travelDate" = $2 WHERE id = $1`, [B.race2, ymdBkk(past.getTime())]); await c.query("COMMIT");
      res = await withTimer(p, 60_000, "บันทึกโรงแรม");
    } finally { await c.query("ROLLBACK").catch(() => undefined); c.release(); }
    ok(waited, `ทางโรงแรมไม่รออ่านการจองใต้ล็อก (ผล ${fmt(res)})`); codeR(res, "STATE_CONFLICT", "เลยวันเดินทาง", "BOOKING_CLOSED"); eq(JSON.stringify(await paxRow(pid)), before, "แถว");
  });

  // ═══════════════ V. วอเชอร์ ═══════════════
  section("V", "วอเชอร์ฉบับเอเจนซี่ (S9 S10 · MINOR 2 3)");
  const moneyOf = async (bookingId: string): Promise<number[]> => {
    const b = await bk(bookingId); const items = await q<Rec>(`SELECT "unitPriceMinor", "amountMinor", "amountSatang", "vatSatang" FROM "TripBookingItem" WHERE "bookingId" = $1`, [bookingId]);
    const xs = [b.grossSatang, b.netToShopSatang, b.commissionSatang, b.passThroughSatang, b.whtSatang, b.paidSatang, b.discountSatang, b.commissionVatSatang, b.vatSatang, ...items.flatMap((i) => Object.values(i)), ADULT, PARK, ADULT + PARK, 820_000, 718_150, 105_000, 3_150, 120_000].map(num).filter((n) => Number.isFinite(n) && n >= 100);
    return [...new Set(xs)];
  };
  const leaksMoney = (v: unknown, money: number[]): string[] => {
    const out: string[] = [];
    for (const k0 of deepKeys(v)) if (/Satang|price|amount|payable|gross|remit|commission|net|total|currency/i.test(k0)) out.push(`คีย์ ${k0}`);
    for (const leaf of deepLeaves(v)) for (const m of money) {
      const baht = m / 100; const forms = [String(m), m.toLocaleString("en-US"), ...(Number.isInteger(baht) ? [String(baht), baht.toLocaleString("en-US")] : [])];
      if (typeof leaf === "number" ? leaf === m || leaf === baht : forms.some((f) => new RegExp(`(^|[^0-9])${f.replace(/[.,]/g, "\\$&")}([^0-9]|$)`).test(leaf))) out.push(`ค่า ${m} ใน ${String(leaf).slice(0, 30)}`);
    }
    return [...new Set(out)];
  };
  await st("V-1", "[service] VALID (main CONFIRMED): state VALID · qr = bookVoucherQrPayload(tenantId, code) ตรงไบต์ · brand.agentName = ชื่อตัวตนเอเจนซี่ · operatedBy = ชื่อร้าน · leadName · คีย์ ⊆ VoucherVM", async () => {
    needP("portalVoucher"); needFx(); const r = await pin("portalVoucher", "KA", { code: BC.main }); ok(r.ok === true, fmt(r)); const v = R(r.voucher);
    const qr = fnOf(BOOKM, "bookVoucherQrPayload", "platform/trips-book")(tA, BC.main);
    eq([v.state, v.qr, R(v.brand).agentName, v.operatedBy, v.leadName, v.code, Object.keys(v).filter((k0) => !VOUCHER_KEYS.includes(k0))], ["VALID", qr, `${IDN_MARK} KA ${STAMP}`, SHOP_A_NAME, "Somchai Leadname", BC.main, []], "วอเชอร์");
  });
  await st("V-2", "[service] S10 ราคาไม่รั่ว: ผล portalVoucher ทุกบทบาท (OWNER SALES ACCOUNTING) th/en ของ main/s1/can — ไม่มีคีย์เงินและไม่มีค่าเงินใดของการจอง (สตางค์/บาท มี/ไม่มีจุลภาค) ทุกชั้น", async () => {
    needP("portalVoucher"); needFx(); const bad: string[] = [];
    for (const [k0b, tag] of [["main", "own"], ["main", "acct"], ["s1", "sal"], ["can", "own"]] as const) for (const lang of ["th", "en"]) {
      const r = await pin("portalVoucher", "KA", { code: BC[k0b], lang }, tag); if (r.ok !== true) { bad.push(`${k0b}/${tag}/${lang}: ${fmt(r).slice(0, 60)}`); continue; }
      const l = leaksMoney(r, await moneyOf(B[k0b])); if (l.length) bad.push(`${k0b}/${tag}/${lang}: ${l.slice(0, 3).join(" · ")}`);
    }
    eq(bad, [], "เงินรั่ว");
  });
  await st("V-3", "[service] S9 สถานะ: can CANCELLED · exp EXPIRED · dc DEPARTURE_CANCELLED · hold NOT_YET · trv TRAVELLED ⇒ qr = null ทุกตัว", async () => {
    needP("portalVoucher"); needFx(); const got: unknown[] = [];
    for (const k0 of ["can", "exp", "dc", "hold", "trv"]) { const v = R((await pin("portalVoucher", "KA", { code: BC[k0] })).voucher); got.push([v.state, v.qr ?? null]); }
    eq(got, [["CANCELLED", null], ["EXPIRED", null], ["DEPARTURE_CANCELLED", null], ["NOT_YET", null], ["TRAVELLED", null]], "สถานะ");
  });
  await st("V-4", "[service] MINOR 2 รอบย้ายแล้ว (mv: แถวผล MOVED อยู่บนรอบเดิม · การจองอยู่รอบใหม่) ⇒ VALID มี qr · date = วันของรอบปัจจุบัน 2027-03-10", async () => {
    needP("portalVoucher"); needFx(); const v = R((await pin("portalVoucher", "KA", { code: BC.mv })).voucher);
    eq([v.state, typeof v.qr === "string" && v.qr.length > 0, v.date], ["VALID", true, DEP_DATE], "ย้ายรอบ");
  });
  await st("V-5", "[service] lang: en ⇒ product.title อังกฤษ · th (ค่าเริ่ม) ⇒ ไทย · lang แปลก ⇒ VALIDATION", async () => {
    needP("portalVoucher"); needFx();
    const en = R((await pin("portalVoucher", "KA", { code: BC.main, lang: "en" })).voucher), th = R((await pin("portalVoucher", "KA", { code: BC.main })).voucher);
    eq([R(en.product).title, R(th.product).title], ["Test trip A", "ทริปทดสอบ A"], "ชื่อทริป");
    codeR(await pin("portalVoucher", "KA", { code: BC.main, lang: "jp" }), "VALIDATION", "lang แปลก");
  });

  await st("V-6", "[service] เนื้อวอเชอร์: guests = [{paxType, qty}] (ผู้ใหญ่ 2) · included เป็นอาร์เรย์ · ไม่มีชื่อ/เบอร์ผู้จอง · ไม่มีคีย์ต้องห้าม", async () => {
    needP("portalVoucher"); needFx(); const r = await pin("portalVoucher", "KA", { code: BC.main }); const v = R(r.voucher);
    eq([asArr(v.guests).map((g) => [Object.keys(g).sort().join(","), num(g.qty)]), Array.isArray(v.included), /Jonas|Weber|812345678/.test(JSON.stringify(r)), forbiddenIn(r)], [[["label,paxType,qty", 2]], true, false, []] /* ORACLE-EDIT A2.2b (D3 label) */, "เนื้อ");
  });
  await st("V-7", "[service] ผู้ใช้สองร้าน: วอเชอร์ของร้าน B ผ่าน slug B ⇒ VALID · qr ผูกร้าน B (= bookVoucherQrPayload(tB, code) ≠ ของ tA) · operatedBy = ชื่อร้าน B", async () => {
    needP("portalVoucher"); needFx(); const v = R((await pin("portalVoucher", "KAB", { code: BC.b }, "own", SB)).voucher); const f = fnOf(BOOKM, "bookVoucherQrPayload", "platform/trips-book");
    eq([v.state, v.qr, v.qr !== f(tA, BC.b), v.operatedBy], ["VALID", f(tB, BC.b), true, `ร้านทดสอบ A22 b ${STAMP}`], "ร้าน B");
  });

  // ═══════════════ LG. โลโก้ ═══════════════
  section("LG", "โลโก้ (M6): magic bytes · ≤ 512 KB · ตั้งใหม่ลบไฟล์เดิม · อ่านเฉพาะ FileAsset ของร้าน kind LOGO");
  await st("LG-1", "[service] ปลอมชนิด: svg / html / ไบต์มั่ว ที่ประกาศ image/png · png ที่ประกาศ image/svg+xml · png 512 KB + 1 ไบต์ ⇒ ไม่ ok (VALIDATION) · ไม่มี FileAsset ใหม่ · logoFileId ไม่เปลี่ยน · ไม่เรียก put", async () => {
    needP("portalSetLogo"); needFx(); const n0 = await countOf(`SELECT count(*)::int AS n FROM "FileAsset" WHERE "tenantId" = $1`, [tA]); const l0 = await logoId(AGY.KA.acc); PUT.length = 0;
    const cases: [string, Uint8Array][] = [["image/png", new TextEncoder().encode(`<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>`)], ["image/png", new TextEncoder().encode("<html><body>x</body></html>")], ["image/png", randomBytes(200)], ["image/svg+xml", PNG(200)], ["image/png", PNG(512 * 1024 + 1)], ["text/html", PNG(200)]];
    const bad: string[] = [];
    for (const [ct, data] of cases) { const r = await pin("portalSetLogo", "KA", { file: { contentType: ct, data } }, "own", SA, STORE_META()); if (r.ok !== false || r.code !== "VALIDATION") bad.push(`${ct}/${data.length}: ${fmt(r).slice(0, 60)}`); }
    eq([bad, await countOf(`SELECT count(*)::int AS n FROM "FileAsset" WHERE "tenantId" = $1`, [tA]), await logoId(AGY.KA.acc), PUT.length], [[], n0, l0, 0], "ปฏิเสธ");
  });
  await st("LG-2", "[service] ตั้ง png ถูกต้อง (OWNER) ⇒ ok url · FileAsset kind LOGO ของร้าน A · portalLogo = url เดียวกัน · ตั้งใหม่ (jpeg โดย ADMIN) ⇒ FileAsset เดิมถูกลบ + del ถูกเรียก · webp ตั้งได้ · audit ในร้าน", async () => {
    needP("portalSetLogo", "portalLogo"); needFx(); DEL.length = 0;
    const a = await pin("portalSetLogo", "KA", { file: { contentType: "image/png", data: PNG(2048) } }, "own", SA, STORE_META()); ok(a.ok === true && typeof a.url === "string", `ตั้ง: ${fmt(a)}`);
    const id1 = await logoId(AGY.KA.acc); const fa = (await q<Rec>(`SELECT "tenantId", kind::text AS kind FROM "FileAsset" WHERE id = $1`, [id1]))[0] ?? {};
    eq([fa.tenantId, fa.kind, (await pin("portalLogo", "KA", {})).url], [tA, "LOGO", a.url], "ตั้งครั้งแรก");
    const b = await pin("portalSetLogo", "KA", { file: { contentType: "image/jpeg", data: JPG(4096) } }, "adm", SA, STORE_META()); ok(b.ok === true, `ตั้งใหม่: ${fmt(b)}`);
    eq([await countOf(`SELECT count(*)::int AS n FROM "FileAsset" WHERE id = $1`, [id1]), DEL.length >= 1, (await pin("portalLogo", "KA", {})).url === b.url], [0, true, true], "ลบเดิม");
    ok((await pin("portalSetLogo", "KA", { file: { contentType: "image/webp", data: WEBP(1024) } }, "own", SA, STORE_META())).ok === true, "webp");
    ok((await q<Rec>(`SELECT action FROM "AuditLog" WHERE "tenantId" = $1 AND action ILIKE '%logo%'`, [tA])).length > 0, "ไม่มี audit โลโก้");
  });
  await st("LG-3", "[service] logoFileId ชี้ FileAsset ของร้านอื่น / kind ATTACHMENT / ไม่มีจริง ⇒ portalLogo url null · วอเชอร์ brand.logoUrl null (ไม่ใช้ URL ข้ามร้าน)", async () => {
    needP("portalLogo", "portalVoucher"); needFx(); const save0 = await logoId(AGY.KY.acc); const bad: string[] = [];
    const other = await insertRow("FileAsset", { id: rid("fa"), tenantId: tB, kind: "LOGO", path: `t/${tB}/logo/x.png`, cdnUrl: `https://cdn.invalid/t/${tB}/logo/x.png`, contentType: "image/png", bytes: 10 });
    const att = await insertRow("FileAsset", { id: rid("fa"), tenantId: tA, kind: "ATTACHMENT", path: `t/${tA}/attachment/x.png`, cdnUrl: `https://cdn.invalid/t/${tA}/attachment/x.png`, contentType: "image/png", bytes: 10 });
    try {
      for (const fid of [other, att, "a22aqcnofile"]) {
        await q(`UPDATE "AgentAccount" SET "logoFileId" = $2 WHERE id = $1`, [AGY.KY.acc, fid]);
        const l = await pin("portalLogo", "KY", {}); const v = R((await pin("portalVoucher", "KY", { code: BC.y })).voucher);
        if (l.url !== null || R(v.brand).logoUrl !== null) bad.push(`${fid}: ${fmt([l.url, R(v.brand).logoUrl])}`);
      }
    } finally { await q(`UPDATE "AgentAccount" SET "logoFileId" = $2 WHERE id = $1`, [AGY.KY.acc, save0 || null]); }
    eq(bad, [], "ข้ามร้าน");
  });

  await st("LG-4", "[service] บัญชีไม่มีโลโก้ (KQ) ⇒ portalLogo url null · วอเชอร์ brand.logoUrl null + agentName มี · โลโก้ของ KA ไม่โผล่ในบัญชีอื่น", async () => {
    needP("portalLogo", "portalVoucher"); needFx(); const v = R((await pin("portalVoucher", "KQ", { code: BC.kq })).voucher);
    eq([(await pin("portalLogo", "KQ", {})).url, R(v.brand).logoUrl, R(v.brand).agentName], [null, null, `${IDN_MARK} KQ ${STAMP}`], "ไม่มีโลโก้");
  });

  // ═══════════════ L. ปิดบัง (S11 · สแกนรวม) ═══════════════
  section("L", "ปิดบัง: คีย์ต้องห้าม §2.1 ทุกชั้นในผลทุกครั้งที่เรียก · id ภายใน · ข้อความภายในร้าน · ข้อมูลบัญชีอื่น");
  // ORACLE-EDIT r1: url ของโลโก้ (SN-1) และ URL บน CDN ที่มี tenantId ใน path (มติ M6 ยกเว้น) ไม่นับ · ชื่อผู้เดินทางห้ามเฉพาะเมื่อเป็นของบัญชีอื่นจากผู้เรียก
  await st("L-1", "[service] สแกนผลทุกครั้งที่เรียกตัวห่อใหม่ในรัน (ตัด url ของโลโก้/logoUrl ตามมติ M6): ไม่มีคีย์ต้องห้าม · ไม่มี id ภายใน (tenant/บัญชี/ผู้ใช้/การจอง) · ไม่มี QCSECRET/ชื่อผู้จอง · ชื่อผู้เดินทางของบัญชีอื่นไม่โผล่ในผลของผู้เรียก", () => {
    needFx(); if (!OUT.length) throw new NotBuilt("ยังไม่มีผลของตัวห่อให้สแกน");
    const ids = [tA, tB, AGY.KA.acc, AGY.KY.acc, AGY.KAB.acc, AGY.KQ.acc, AGY.KR.acc, AGY.KS.acc, ...Object.values(AGY).flatMap((a) => Object.values(a.u).map((u) => u.userId)), ...Object.values(B)];
    const OWNER_OF: Record<string, string> = { "Yother Traveller": "KY", "Bshop Traveller": "KAB", "Somchai Leadname": "KA", "Mali Medical": "KA" };
    const strip = (v: unknown, top: boolean, logo: boolean): unknown => {
      if (Array.isArray(v)) return v.map((x) => strip(x, false, logo));
      const o = asRec(v); if (!o) return v;
      return Object.fromEntries(Object.entries(o).filter(([k0]) => !(k0 === "logoUrl" || (logo && top && k0 === "url"))).map(([k0, x]) => [k0, strip(x, false, logo)]));
    };
    const bad: string[] = [];
    for (const { fn, r, who } of OUT) {
      const v = strip(r, true, fn === "portalLogo" || fn === "portalSetLogo"); const s0 = JSON.stringify(v);
      const fk = forbiddenIn(v); if (fk.length) bad.push(`${fn}: คีย์ ${fk.join(",")}`);
      const hit = ids.filter((x) => s0.includes(x)); if (hit.length) bad.push(`${fn}: id ${hit[0]}`);
      if (/QCSECRET|Jonas|Weber/.test(s0)) bad.push(`${fn}: ข้อความต้องห้าม`);
      for (const [nm, own] of Object.entries(OWNER_OF)) if (s0.includes(nm) && own !== who) bad.push(`${fn} (ผู้เรียก ${who || "-"}): ชื่อของ ${own}`);
    }
    eq([...new Set(bad)].slice(0, 6), [], "รั่ว");
  });
  await st("L-2", "[service] ตัวควบคุมการปิดบัง (แถวเอเจนซี่กรอกเอง mv[0]): ปิด maskOnScreen ที่หน่วย ⇒ dob เต็ม 1990-05-17 แสดง (ตัวบวก) แต่เลขเอกสารเต็มยังไม่มี · เปิดคืน ⇒ ปิดบังอีกครั้ง", async () => {
    needP("portalBooking"); needFx();
    try {
      await setV(tA, [{ key: "trips.pdpa.maskOnScreen", scope: "UNIT", scopeId: uA, value: false }]);
      const s0 = JSON.stringify(await pin("portalBooking", "KA", { code: BC.mv })); eq([s0.includes("1990-05-17"), s0.includes("QX7654321")], [true, false], "ไม่ปิดบัง");
    } finally { await setV(tA, [{ key: "trips.pdpa.maskOnScreen", scope: "UNIT", scopeId: uA, value: true }]); }
    eq(JSON.stringify(await pin("portalBooking", "KA", { code: BC.mv })).includes("1990-05-17"), false, "ปิดบังคืน");
  });

  // ═══════════════ R. ถัง / คิวรี ═══════════════
  section("R", "ถัง rate (S14) · งบคิวรี (§2.5)");
  const bucketAt = async (k0: string, n: number) => { await q(`INSERT INTO "ChatRateBucket" (id, key, count, "windowStart", "createdAt", "updatedAt") VALUES (gen_random_uuid()::text, $1, $2, now(), now(), now()) ON CONFLICT (key) DO UPDATE SET count = $2, "windowStart" = now()`, [k0, n]); };
  await st("R-1", "[service] S14 ถังเขียนสมาชิกเต็ม (KR) ⇒ portalPaxSave / portalPaxPrepare / portalSetLogo = RATE_LIMITED ก่อนแตะแถว: ผู้เดินทางไม่เปลี่ยน · ไม่มี audit ใหม่ · ไม่มี FileAsset ใหม่ · ถังว่าง (KQ) ⇒ บันทึกได้", async () => {
    needP("portalPaxSave", "portalPaxPrepare", "portalSetLogo"); needFx(); await bucketAt(`agency:portal:write:${tA}:${AGY.KR.acc}:${AGY.KR.u.own.memberId}`, 200);
    const pid = PAX.kr[0]; const before = JSON.stringify(await paxRow(pid)); const au0 = (await auditsOf(pid)).length; const fa0 = await countOf(`SELECT count(*)::int AS n FROM "FileAsset" WHERE "tenantId" = $1`, [tA]);
    codeR(await save(BC.kr, pid, await revOf(pid), { fullName: "RL" }, {}, "own", "KR"), "RATE_LIMITED", "save"); codeR(await pin("portalPaxPrepare", "KR", { code: BC.kr }), "RATE_LIMITED", "prepare");
    codeR(await pin("portalSetLogo", "KR", { file: { contentType: "image/png", data: PNG(100) } }, "own", SA, STORE_META()), "RATE_LIMITED", "setLogo");
    eq([JSON.stringify(await paxRow(pid)) === before, (await auditsOf(pid)).length, await countOf(`SELECT count(*)::int AS n FROM "FileAsset" WHERE "tenantId" = $1`, [tA])], [true, au0, fa0], "ไม่แตะ");
    ok((await save(BC.kq, PAX.kq[0], await revOf(PAX.kq[0]), { fullName: "Free" }, {}, "own", "KQ")).ok === true, "ตัวบวก KQ");
  });
  await st("R-2", "[service] ถังอ่านเต็ม (สมาชิก KR) ⇒ portalBookings / portalBooking / portalVoucher / portalAlerts / portalLogo = RATE_LIMITED", async () => {
    needP("portalBookings", "portalBooking", "portalVoucher", "portalAlerts", "portalLogo"); needFx(); await bucketAt(`agency:portal:read:${tA}:${AGY.KR.acc}:${AGY.KR.u.own.memberId}`, 600);
    const bad: string[] = [];
    for (const [fn, inp] of [["portalBookings", MARCH], ["portalBooking", { code: BC.kr }], ["portalVoucher", { code: BC.kr }], ["portalAlerts", {}], ["portalLogo", {}]] as [NewFn, Rec][]) { const r = await pin(fn, "KR", inp); if (r.code !== "RATE_LIMITED") bad.push(`${fn}: ${fmt(r).slice(0, 60)}`); }
    eq(bad, [], "ถังอ่าน");
  });
  const qcount = async (f: () => Promise<Rec>): Promise<{ r: Rec; n: number }> => { QLOG.length = 0; QLOGGING = true; let r: Rec = {}; try { r = await f(); } finally { QLOGGING = false; } return { r, n: QLOG.length }; };
  await st("R-3", "[service] [ชั่วคราว: OC-8] งบคิวรี portalBookings: หน้าเต็ม 20 แถว ≤ ฐาน(ประตู+ถัง) + 6 · หน้า 20 แถว = หน้า 3 แถว (ไม่มี N+1 ต่อแถว)", async () => {
    needP("portalBookings"); needFx(); ok(!APP_POOL_ERR, APP_POOL_ERR);
    await bucketAt(`agency:portal:read:${tA}:${AGY.KQ.acc}`, 2_000);
    const base = await qcount(() => pin("portalBookings", "KQ", MARCH)); codeR(base.r, "RATE_LIMITED", "ฐาน");
    const full = await qcount(() => pin("portalBookings", "KA", MARCH)); const small = await qcount(() => pin("portalBookings", "KA", { ...MARCH, status: "CANCELLED" }));
    ok(asArr(full.r.items).length === 20, `หน้าเต็มไม่ใช่ 20 แถว (${asArr(full.r.items).length})`);
    ok(full.n - base.n <= 6, `คิวรีเกิน: เต็ม ${full.n} − ฐาน ${base.n} = ${full.n - base.n}`); eq(full.n, small.n, "20 แถว vs แถวน้อย");
  });

  // ═══════════════ W. ตรวจซ้ำ (ORACLE-ADD r1 · หลังอ่านโค้ด cc7507d7f) ═══════════════
  section("W", "ตรวจซ้ำ: ทาง STAFF/LINK เดิมใน writeCore · PICKUP_ONLY · ล็อก dob เมื่อมีลายเซ็น · แถว hold · cursor · ACCOUNTING · ช่องติดต่อ · CAS · โลโก้");
  const INFO: string[] = [];
  await st("W-1", "[service] ทาง STAFF เดิมไม่เปลี่ยนหลังแทรกโค้ด AGENT: keyHash = mac(st:<userId>, key) · audit via STAFF · กรอกครบ ⇒ SUBMITTED + submittedVia STAFF", async () => {
    needFx(); const pid = PAX.adm[1]; const k1 = key("w1"); const mac = PX("mac") as (x: unknown) => string;
    const r = R(await PX("updateTripPassenger")(staffCtx(), { passengerId: pid, idempotencyKey: k1, expectedRev: await revOf(pid), fields: { fullName: "Staff Path", nationality: "TH", dob: "1970-01-02", docType: "PASSPORT", docNumber: "ST7777777", docExpiry: "2033-01-01" } }));
    ok(r.ok === true, fmt(r)); const p = await paxRow(pid); const au = (await auditsOf(pid)).filter((x) => x.action === "trips.passenger.updated"); const last = R(au[au.length - 1]?.after);
    eq([last.keyHash, last.via, String(p.formStatus), R(p.answers).submittedVia], [mac(["trips.t08.key", `st:${USR.oa}`, k1]), "STAFF", "SUBMITTED", "STAFF"], "ทาง STAFF");
  });
  await st("W-2", "[service] ทาง LINK เดิมไม่เปลี่ยน: ออกลิงก์ (STAFF) → ส่งแบบฟอร์มสาธารณะ ⇒ keyHash = mac(pubform:<sha256(token)>, key) · audit via LINK · SUBMITTED + submittedVia LINK", async () => {
    needFx(); const pid = PAX.s2[0]; const mac = PX("mac") as (x: unknown) => string; const sha = PX("sha256hex") as unknown as (x: string) => string;
    const li = R(await PX("issuePassengerFormLink")(staffCtx(), { passengerId: pid })); ok(li.ok === true, `ออกลิงก์: ${fmt(li)}`); const token = String(R(li.value).token ?? li.token);
    const k1 = key("w2");
    const r = R(await PX("submitPassengerForm")({ clientKey: `qc:a22a:${hex(6)}` }, { token, idempotencyKey: k1, expectedRev: await revOf(pid), fields: { fullName: "Link Customer", nationality: "TH", dob: "1988-08-08", docType: "PASSPORT", docNumber: "LK8888888", docExpiry: "2034-01-01" } }));
    ok(r.ok === true, `ส่งแบบฟอร์ม: ${fmt(r)}`); const p = await paxRow(pid); const au = (await auditsOf(pid)).filter((x) => x.action === "trips.passenger.updated"); const last = R(au[au.length - 1]?.after);
    eq([last.keyHash, last.via, String(p.formStatus), R(p.answers).submittedVia], [mac(["trips.t08.key", `pubform:${sha(token)}`, k1]), "LINK", "SUBMITTED", "LINK"], "ทาง LINK");
  });
  await st("W-3", "[service] แถว LINK ที่ร้านตั้ง NEEDS_FIX → เอเจนซี่ (SALES ผู้ขาย) แก้โรงแรม ⇒ คง NEEDS_FIX + submittedVia LINK + มุมมอง LIMITED · (ข้อมูล: นับอีเวนต์ form_completed ที่เกิดจากการแก้นี้)", async () => {
    needP("portalPaxSave", "portalBooking"); needFx(); const pid = PAX.s2[0];
    if (String((await paxRow(pid)).formStatus) !== "NEEDS_FIX") ok(R(await PX("setPassengerFormStatus")(staffCtx(), { passengerId: pid, expectedRev: await revOf(pid), status: "NEEDS_FIX", fixReason: "MISSING_INFO" })).ok === true, "NEEDS_FIX");
    const t0 = new Date();
    const r = await save(BC.s2, pid, await revOf(pid), { pickupHotel: "Hotel Fix" }, {}, "sal2"); ok(r.ok === true, `แก้โรงแรม: ${fmt(r)}`);
    const p = await paxRow(pid); const v = asArr((await pin("portalBooking", "KA", { code: BC.s2 }, "sal2")).passengers).find((x) => x.passengerId === pid) ?? {};
    const evts = await countOf(`SELECT count(*)::int AS n FROM "OutboxEvent" WHERE "tenantId" = $1 AND type = 'trips.passenger.form_completed' AND "createdAt" >= $2 AND payload->>'passengerId' = $3`, [tA, t0, pid]).catch(() => -1);
    INFO.push(`W-3: form_completed ที่เกิดจากการแก้โรงแรมของเอเจนซี่บนแถว LINK NEEDS_FIX = ${evts} (ผลจากเครื่องจริง · หนี้ของผู้สร้าง)`);
    eq([String(p.formStatus), R(p.answers).submittedVia, v.view], ["NEEDS_FIX", "LINK", "LIMITED"], "คงสถานะ");
  });
  await st("W-4", "[service] B1 ล็อก dob เมื่อมีหลักฐานลงนามจริง (waiverEvidence รูป FULL ตรงฐาน) บนแถวสุขภาพ NOT_COLLECTED (nh): ก่อนลงนาม dob เปลี่ยนได้ (ตัวบวก) · หลังลงนาม ⇒ STATE_CONFLICT CONTACT_SHOP · หลักฐานไม่เปลี่ยน", async () => {
    needP("portalPaxSave"); needFx(); const pid = PAX.nh[0];
    const pos = await save(BC.nh, pid, await revOf(pid), { dob: "1979-09-09" }); ok(pos.ok === true, `ตัวบวก dob: ${fmt(pos)}`);
    const ev = { v: 1, templateHash: "qc-tpl", locale: "th", text: "รับทราบความเสี่ยง (ทดสอบ)", textHash: "qc-text", signedAt: new Date().toISOString(), method: "STAFF_WITNESSED", identityProof: { required: "OTP_PHONE", used: "STAFF_WITNESSED", verified: true }, signer: { role: "SELF", name: "Nh Signer" }, minor: { isMinor: false, age: 47, ageBasis: "DOB" } };
    await setPax(pid, { waiverEvidence: ev, waiverSignedAt: new Date() });
    codeR(await save(BC.nh, pid, await revOf(pid), { dob: "1979-10-10" }), "STATE_CONFLICT", "dob หลังลงนาม", "CONTACT_SHOP");
    eq([ymdOf((await paxRow(pid)).dob), R((await paxRow(pid)).waiverEvidence).templateHash], ["1979-09-09", "qc-tpl"], "แถว");
  });
  const holdRows = (xs: Rec[]) => xs.filter((x) => !x.code);
  await st("W-5", "[service] รายการ ALL รวม hold ที่ยังถือ: จำนวนแถว hold = hold ACTIVE ไม่มีการจองของ KA ในช่วง (นับจากฐาน) · hold ของ KY (ร้านเดียวกัน) และ KAB (ร้าน B) ไม่โผล่", async () => {
    needP("portalBookings"); needFx(); await fxHold(D.D1, AGY.KY.acc, 1); await fxHold(D.DB, AGY.KAB.acc, 1);
    const xs = await walk("KA", "own", MARCH);
    const want = await countOf(`SELECT count(*)::int AS n FROM "TripHold" h JOIN "TripDeparture" d ON d.id = h."departureId" WHERE h."tenantId" = $1 AND h."agentAccountId" = $2 AND h.status = 'ACTIVE' AND h."bookingId" IS NULL AND h."expiresAt" > now() AND d."localDate" BETWEEN $3 AND $4`, [tA, AGY.KA.acc, MARCH.from, MARCH.to]);
    eq(holdRows(xs).length, want, "แถว hold");
  });
  await st("W-6", "[service] cursor ปลอมชี้ hold ของบัญชีอื่น (KY) ⇒ VALIDATION หรือหน้าที่มีแต่ของ KA (รหัส ⊆ ของ KA · แถว hold ≤ ของ KA) · ไม่มี id/ข้อมูลของ KY", async () => {
    needP("portalBookings"); needFx(); const kyHold = (await q<{ id: string }>(`SELECT id FROM "TripHold" WHERE "agentAccountId" = $1 AND status = 'ACTIVE' LIMIT 1`, [AGY.KY.acc]))[0]?.id ?? (await fxHold(D.D1, AGY.KY.acc, 1));
    const cursor = Buffer.from(`${DEP_DATE}|0|${kyHold}`).toString("base64url");
    const r = await pin("portalBookings", "KA", { ...MARCH, cursor });
    if (r.ok === false) { codeR(r, "VALIDATION", "cursor ปลอม"); return; }
    const mine = new Set((await q<{ code: string }>(`SELECT code FROM "TripBooking" WHERE "tenantId" = $1 AND "agentAccountId" = $2`, [tA, AGY.KA.acc])).map((x) => x.code));
    const kaHolds = await countOf(`SELECT count(*)::int AS n FROM "TripHold" WHERE "agentAccountId" = $1 AND status = 'ACTIVE' AND "bookingId" IS NULL`, [AGY.KA.acc]);
    const xs = asArr(r.items); const s0 = JSON.stringify(r);
    eq([xs.filter((x) => x.code && !mine.has(String(x.code))).length, holdRows(xs).length <= kaHolds, s0.includes(kyHold) || s0.includes(AGY.KY.acc)], [0, true, false], "cursor ปลอม");
  });
  await st("W-7", "[service] ACCOUNTING ไม่เห็นเบอร์โทรผู้เดินทาง (+66877776666 ของ mv[0] ที่เอเจนซี่กรอก) ในรายละเอียด/วอเชอร์/รายการ/ฟีด · ตัวบวก: OWNER เห็นในมุมมองเต็ม", async () => {
    needP("portalBooking", "portalVoucher", "portalBookings", "portalAlerts"); needFx(); const PH = "+66877776666";
    const acct = JSON.stringify([await pin("portalBooking", "KA", { code: BC.mv }, "acct"), await pin("portalVoucher", "KA", { code: BC.mv }, "acct"), await walk("KA", "acct", MARCH), await pin("portalAlerts", "KA", {}, "acct")]);
    const own = JSON.stringify(await pin("portalBooking", "KA", { code: BC.mv }));
    eq([acct.includes(PH), own.includes(PH)], [false, true], "เบอร์");
  });
  await st("W-8", "[service] ช่องติดต่อในวอเชอร์ (A33 ค่าเริ่ม VIA_AGENT) มาจากข้อมูลเอเจนซี่: ตั้งเบอร์ของ KA ⇒ ปรากฏใน contact ของ KA · ไม่มีพร้อมเพย์/เบอร์ร้าน 0812345678 · ไม่โผล่ในวอเชอร์ของ KY", async () => {
    needP("portalVoucher"); needFx(); const prev = (await q<Rec>(`SELECT contact FROM "AgentAccount" WHERE id = $1`, [AGY.KA.acc]))[0]?.contact ?? null;
    try {
      await q(`UPDATE "AgentAccount" SET contact = $2::jsonb WHERE id = $1`, [AGY.KA.acc, JSON.stringify({ ...R(prev), phone: "+66820000999" })]);
      const ka = JSON.stringify(R((await pin("portalVoucher", "KA", { code: BC.main })).voucher).contact), ky = JSON.stringify(await pin("portalVoucher", "KY", { code: BC.y }));
      eq([ka.includes("820000999"), ka.includes("812345678"), ky.includes("820000999")], [true, false, false], "contact");
    } finally { await q(`UPDATE "AgentAccount" SET contact = $2::jsonb WHERE id = $1`, [AGY.KA.acc, prev === null ? null : JSON.stringify(prev)]); }
  });
  await st("W-9", "[service] สองสมาชิกบัญชีเดียวกัน (OWNER + ADMIN) บันทึกแถวเดียวกัน rev เดียวกันพร้อมกัน ⇒ สำเร็จ 1 · STATE_CONFLICT 1 · rev เพิ่ม 1", async () => {
    needP("portalPaxSave"); needFx(); const pid = PAX.main[1]; const r0 = await revOf(pid);
    const [a, b] = await Promise.all([save(BC.main, pid, r0, { pickupHotel: "Hotel Own" }), save(BC.main, pid, r0, { pickupHotel: "Hotel Adm" }, {}, "adm")]);
    eq([[a, b].filter((x) => x.ok === true).length, [a, b].filter((x) => x.code === "STATE_CONFLICT").length, await revOf(pid)], [1, 1, r0 + 1], `CAS ${fmt([a, b])}`);
  });
  await st("W-10", "[service] โลโก้: ไฟล์ 0 ไบต์ · png หัวลายเซ็นถูกแต่ไม่มี IHDR (เนื้อเป็น html) · jpeg หัว 2 ไบต์ ⇒ VALIDATION · ไม่มี FileAsset ใหม่", async () => {
    needP("portalSetLogo"); needFx(); const n0 = await countOf(`SELECT count(*)::int AS n FROM "FileAsset" WHERE "tenantId" = $1`, [tA]); const bad: string[] = [];
    const html = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, ...new TextEncoder().encode("<html><script>alert(1)</script></html>")]);
    for (const [ct, data] of [["image/png", new Uint8Array(0)], ["image/png", html], ["image/jpeg", new Uint8Array([0xff, 0xd8])]] as [string, Uint8Array][]) { const r = await pin("portalSetLogo", "KA", { file: { contentType: ct, data } }, "own", SA, STORE_META()); if (r.ok !== false || r.code !== "VALIDATION") bad.push(`${ct}/${data.length}: ${fmt(r).slice(0, 70)}`); }
    eq([bad, await countOf(`SELECT count(*)::int AS n FROM "FileAsset" WHERE "tenantId" = $1`, [tA])], [[], n0], "โลโก้");
  });
  if (INFO.length) for (const x of INFO) console.log(`  ℹ️ ${x}`);

  // ═══════════════ X. fitness ═══════════════
  section("X", "fitness (F18.5/F18.6 ครอบตัวห่อใหม่ · F-AG ยังเขียว) · ไม่มี ❌");
  await st("X-1", "[child] scripts/fitness.mts: ✅ [F18.5] [F18.6] [F-AG1]…[F-AG10] · ไม่มี ❌ ใด ๆ", () => {
    const r = spawnSync(join(ROOT, "node_modules/.bin/tsx"), ["scripts/fitness.mts"], { cwd: ROOT, env: process.env, encoding: "utf8", timeout: 10 * 60_000, maxBuffer: 64 * 1024 * 1024 });
    const lines = `${r.stdout ?? ""}`.split("\n"); const ids = ["F18.5", "F18.6", ...Array.from({ length: 10 }, (_, i) => `F-AG${i + 1}`)];
    eq([ids.filter((id) => !lines.some((l) => l.includes("✅") && l.includes(`[${id}]`))), lines.filter((l) => l.includes("❌")).map((l) => l.trim().slice(0, 100))], [[], []], "fitness");
  });
  await st("X-2", "[code] F18.6 ครอบตัวห่อใหม่: agent-auth ไม่ import agency/agent-portal หรือ trips/passengers ตรง (ผ่าน agent-side เท่านั้น) · บล็อกใหม่ใช้ portalCall (ไม่มีประตูทางอื่น)", () => {
    const s = stripComments(read(AUTH_FILE)); if (!NEW_FNS.every((n) => new RegExp(`export async function ${n}\\b`).test(s))) throw new NotBuilt("ตัวห่อใหม่ยังไม่ครบในซอร์ส");
    const bad = [/from\s+["']@\/lib\/modules\/agency\/agent-portal["']/, /from\s+["']@\/lib\/modules\/trips\/passengers["']/].filter((re) => re.test(s)).map(String);
    const bodies = NEW_FNS.map((n) => { const i = s.indexOf(`export async function ${n}`); return [n, s.slice(i, i + 600)] as const; }).filter(([, b]) => !/portalCall\(/.test(b)).map(([n]) => n);
    eq([bad, bodies], [[], []], "ทางเข้า");
  });

  exitCode = cks.some((c) => c.res !== "PASS") ? 1 : 0;
} catch (e) {
  record("FATAL", "ข้อสอบล้มกลางทาง (ไม่ควรเกิด)", "FAIL", errMsg(e));
  exitCode = 1;
} finally {
  try { await cleanupTenants(tenantIds); await cleanupUsers(); } catch (e) { console.log(`  ⚠️ cleanup: ${errMsg(e)}`); }
  try { const g = globalThis as unknown as { prisma?: { $disconnect?: () => Promise<void> } }; await g.prisma?.$disconnect?.(); } catch { /* */ }
  await pool.end().catch(() => undefined); await appPool.end().catch(() => undefined);
}
const by = (r: Res) => cks.filter((c) => c.res === r).map((c) => c.id);
const groupsOut: Record<string, string> = {};
for (const c of cks) { const g = c.id.replace(/-\d+$/, ""); const [p0, t0] = (groupsOut[g] ?? "0/0").split("/").map(Number); groupsOut[g] = `${(p0 ?? 0) + (c.res === "PASS" ? 1 : 0)}/${(t0 ?? 0) + 1}`; }
console.log(`\n===== QC TRIPS A2.2a · พอร์ทัลเอเจนซี่: การจอง · รายชื่อ · วอเชอร์ · โลโก้ · แจ้งเตือน =====\nผ่าน ${by("PASS").length}/${cks.length} · ยังไม่สร้าง ${by("NOTBUILT").length} · พัง ${by("FAIL").length} · ข้าม 0`);
console.log(`ต่อกลุ่ม: ${Object.entries(groupsOut).map(([g, v]) => `${g} ${v}`).join(" · ")}${PROVISIONAL.length ? `\n[ชั่วคราว]: ${PROVISIONAL.join(", ")}` : ""}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ suite: LABEL, total: cks.length, passed: by("PASS").length, notBuilt: by("NOTBUILT"), failed: [...by("FAIL"), ...by("NOTBUILT")], broken: by("FAIL"), skipped: [], provisional: PROVISIONAL, groups: groupsOut })}`);
process.exit(exitCode);
