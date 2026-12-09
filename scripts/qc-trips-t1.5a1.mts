// QC — TRIPS T1.5 รอบ a1 · migration ทั้งใบ + สิทธิ์ใหม่ + เช็กอิน/ยกเลิกเช็กอิน (รวมเหตุการณ์จากคิวออฟไลน์) + ลิงก์ทีมงาน (ออก · แลก · หมดอายุ · เพิกถอน · จำกัดอัตรา · ขอบเขตข้อมูล)
// oracle ของผู้เขียนข้อสอบรอบ 0 (เขียนก่อนมีโค้ด) — builder ห้ามแก้ไฟล์นี้ (แย้ง = wo-notes · ORACLE-EDIT เฉพาะผู้คุม/ผู้เขียนข้อสอบตามมติ)
// ใบสั่ง: ledger/trips-briefs/T1.5.md §2 §4 §5 + "มติผู้คุม รอบ 1" (ชนะตัวใบ) + scratchpad/t1.5/review-brief-money.md (ข้อความมติรายข้อ: M5 M7 · MINOR 1 2 8 9 12 14 · ข้อ 6 migration)
// 🔴 รอบ a1 ไม่มีแถวเงิน · ไม่เปลี่ยนสถานะการจอง · ไม่แตะค่าคอมฯ/สมุดเอเจนซี่ (กลุ่ม NM) — ปิดทริป/ไม่มา/เงิน = รอบ a2 (ไม่มีข้อสอบของ a2 ในไฟล์นี้)
//
// กลุ่ม: PC ตัวควบคุม · MG migration · PM สิทธิ์ · CK เช็กอิน/ยกเลิก · OF ออฟไลน์/idempotency/ลำดับ · CC ยิงพร้อมกัน · LK ลิงก์ทีมงาน · QR วอเชอร์
//        NM ไม่มีผลเงิน · NB เพื่อนบ้าน (NB-1…NB-5 = P0 ของเดิม เขียวตั้งแต่ก่อนสร้าง)
//   ของยังไม่มี ⇒ "ยังไม่สร้าง (not built)" · ผลรอบ 0 ที่ถูก: PC + NB-1…5 เขียว · ที่เหลือ "ยังไม่สร้าง" · พัง 0
// รอบตรวจซ้ำ (ผู้เขียนข้อสอบ 9 ธ.ค. · หลังโค้ดผู้สร้าง a1 da591e18e): ORACLE-EDIT MG-7 (ฟิกซ์เจอร์ whtSatang) + กลุ่มใหม่ตามมติรอบ 2–4:
//   UP ป้ายค้างชำระเอเจนซี่ (รอบ 2 ข้อ 8) · SR ตัวโหลดรายชื่อพนักงาน (รอบ 2 ค) · D1 จุดรับในรายชื่อลิงก์ + คนขับ (รอบ 3 D1) · CR บันทึกไกด์ (รอบ 3 D2)
//   UN ลิงก์ยกเลิกเช็กอินไม่ได้ (D3) · LR เหตุลิงก์ตาย + otherDay (D4) · AT ข้อโจมตี · CO closedOutAt (รอบ 4 ข้อ 6)
//   R5 (มติรอบ 5 หลังผู้ตรวจความปลอดภัย): CK-15 CK-16 LK-16…LK-23 PM-10 AU-1 TR-1 FT-1 RP-1 MG-14 + ORACLE-EDIT LK-8 (audit ฝั่งลิงก์ต้องมี) และค่าคงที่ CK3–CK5 (ย้ายรอบ)
//   ชื่อที่ข้อ R5 อ้าง (มติไม่ตรึง ⇒ ผู้เขียนข้อสอบตรึง): ร้านอ่านบันทึกทุกแถวผ่าน listCrewReports(ctx,{departureId}) ถ้ามี ไม่งั้น latestCrewReport (value อาร์เรย์ | {reports|rows|items}) ·
//   เพดานต่อลิงก์ ⇒ code RATE_LIMITED · ธงรายชื่อตัด vm.truncated · คุกกี้ต่อรอบ = ชื่อหรือ path ต่างกัน · ทางลิงก์ > 50 เหตุการณ์ ⇒ VALIDATION · ข้อความยาว ⇒ reason NOTE_TOO_LONG
//   ชื่อที่ข้อใหม่อ้าง (จากบันทึกผู้สร้าง ledger/wo-notes/trips-T1.5a1.md ข้อ 7 8 12): platform loadStaffCheckinRoster · submitCrewReport({shop, session, clientKey, incident?, equipment?}) ·
//   facade submitCrewReport(ctx, {departureId, incident?, equipment?}) · latestCrewReport(ctx, {departureId}) · ตาราง TripCrewReport · ธง vm.otherDay · details.reason EXPIRED|REVOKED|CANCELLED|INVALID
//
// ═══════════════ สัญญาชื่อ (ใบ/มติไม่ตรึง ⇒ ผู้เขียนข้อสอบตรึง · ผู้สร้างต้องทำตาม · แย้ง = wo-notes) ═══════════════
// SN-1 migration: โฟลเดอร์เดียว `<ts>_trips_t15` (เช่น 20270207000000_trips_t15) เรียงหลัง 20270206000000_agency_a18 + down.sql ข้าง ๆ (ไม่รันอัตโนมัติ)
//      ตาราง «TripDepartureClose» «TripCheckinEvent» «TripCrewLink» «TripPickupEvent» ตามใบ §2 + มติ M2 (`noShowFixUntil`) · TripBooking `checkedInPax` `checkinAt` `checkinEpoch`
//      (MINOR 8 · Int NOT NULL DEFAULT 0) · AgentCommission `earnedSatang` `earnedVatSatang` (M5) · ทะเบียน core/scope.ts ทั้ง 4 ตาราง = unit
// SN-2 ค่าตั้ง «trips.ops.crewLinkHours» int ค่าเริ่ม 24 (ทุกแม่แบบ) · สิทธิ์ trips.ops.checkin · trips.ops.share · trips.trip.close · trips.booking.fix
// SN-3 facade `@/lib/modules/trips` (ไฟล์ trips/ops.ts ตามใบ · แยก core ได้):
//      recordCheckinEvents(ctx, { departureId, events }) · undoCheckin(ctx, { bookingId, paxCount, expectedCheckedInPax, eventKey })
//      issueCrewLink(ctx, { departureId, role: "GUIDE"|"DRIVER", vehicleRunId? }) ⇒ value { link: { id, role, expiresAt }, url, token }
//      ออก/เพิกถอน = แถว AuditLog targetId = crewLinkId (ไม่มีโทเค็นใน before/after) · เหตุการณ์จากลิงก์ actorKind CREW_LINK actorRef = crewLinkId · audit ของลิงก์ actorType SYSTEM + crewLinkId (MINOR 12)
//      revokeCrewLink(ctx, { crewLinkId }) · listCrewLinks(ctx, { departureId }) ⇒ value { links: [...] } (ไม่มี token/tokenHash)
//      ctx = แบบ sell ctx ของ capacity.parseCtx: { tenantId, unitId, channel: "COUNTER", actor: { kind: "STAFF", userId }, now?, locale? }
//      ผล = { ok: true, value } | { ok: false, code, details? } · รหัสรูปผิด = VALIDATION (รับ INVALID_INPUT ด้วย)
// SN-4 เหตุการณ์เช็กอิน (ทุกทาง): { eventKey, bookingId | qr, paxCount, deviceId, epoch, deviceAt?, kind?: "CHECKIN" }
//      eventKey /^[A-Za-z0-9:_-]{8,120}$/ · paxCount int 0–999 · deviceId 1–64 ตัว · epoch int ≥ 0 (= checkinEpoch ที่เครื่องเห็น · MINOR 8) · deviceAt ISO (แสดงอย่างเดียว)
//      ≤ 200 เหตุการณ์/คำขอ · รูปผิดข้อใดข้อหนึ่ง / > 200 / kind UNDO ในชุด ⇒ ปฏิเสธทั้งคำขอ (VALIDATION) ไม่เขียนอะไร
//      ปัญหาเชิงความหมายต่อข้อ (การจองผิดรอบ/สถานะ/คำขอคืนเงินค้าง/QR ปลอม) ⇒ รายข้อ result REJECTED + reason (ข้ออื่นในชุดทำต่อ)
//      ผล value.results[] = { eventKey, bookingId?, result: APPLIED|DUPLICATE|NO_EFFECT|LATE_AFTER_CLOSE|REJECTED, reason?, checkedInPax?, unpaid?: boolean }
//      ส่งซ้ำ eventKey เดิม (เนื้อหาใดก็ได้) ⇒ result DUPLICATE ไม่มีแถวใหม่ ไม่เปลี่ยนการจอง
//      receivedAt และ checkinAt (ครั้งแรก) = ctx.now (นาฬิกาเซิร์ฟเวอร์ที่ฉีดได้ · ไม่มี ⇒ new Date()) — ไม่ใช้ deviceAt ตัดสินอะไรเลย · ทุกเหตุการณ์ (รวม NO_EFFECT/LATE/STALE_EPOCH) ถูกจดเป็นแถว ยกเว้น DUPLICATE
//      reason ที่ตรึง: WRONG_DEPARTURE (พนักงาน · ผลมีวันเดินทางของการจองนั้น) · NOT_THIS_TRIP (ผู้ถือลิงก์ · ไม่บอกวันที่ · MINOR 9) · STALE_EPOCH (NO_EFFECT · MINOR 8)
// SN-5 ยกเลิกเช็กอิน: CAS ไม่ตรง ⇒ code STALE (รับ STATE_CONFLICT) · paxCount ≥ ค่าปัจจุบัน ⇒ ปฏิเสธ · สำเร็จ ⇒ แถว UNDO APPLIED + checkinEpoch +1 · คีย์ซ้ำ ⇒ ไม่เพิ่ม epoch ซ้ำ
// SN-6 platform `@/lib/platform/trips-crew` (ทางลิงก์ทีมงาน · ไม่ใช้คุกกี้ /app · ทุกฟังก์ชันไม่ throw):
//      redeemCrewLink({ shop, token, clientKey }, opts?) ⇒ { ok: true, cookie: { name, value, path, httpOnly, expires|maxAge }, headers, location }
//        · cookie.path = `/crew/<shop>` · headers Referrer-Policy: no-referrer + Cache-Control: no-store · location ไม่มีโทเค็น
//      loadCrewRoster({ shop, session, clientKey }, opts?) ⇒ { ok: true, vm } · vm.rows[] มี voucherDigest = sha256 hex ของ bookVoucherQrPayload (ไม่มี payload ดิบ)
//      submitCrewCheckins({ shop, session, clientKey, events }, opts?) ⇒ { ok: true, results } (รูปเดียวกับ SN-4)
//      submitStaffCheckins(ctx, { departureId, events }, opts?) ⇒ ทาง QR ของพนักงาน (ตรวจ verifyBookVoucherQr แล้วส่ง bookingId เข้า facade)
//      session = cookie.value · ลิงก์เพิกถอน/หมดอายุ/ไม่รู้จัก ⇒ { ok: false, code: LINK_GONE | UNAUTHORIZED } (401/410 ของใบ §4) · จำกัดอัตรา ⇒ RATE_LIMITED
//      ถังอัตรา = ChatRateBucket key ขึ้นต้น `trips:crew:` และมี clientKey ที่ส่งเข้า (ใบ §5) · เกิน 100 ครั้ง/นาทีของคีย์เดียว ⇒ ต้องเจอ RATE_LIMITED
// SN-7 URL ของลิงก์ (issueCrewLink.url): โทเค็นอยู่ใน fragment (#) เท่านั้น — ไม่อยู่ใน pathname/query (มติ "ไม่อยู่ใน path ที่ติด log/Referer") · ไม่มี route `[token]` ใต้ src/app
// SN-8 ที่นั่งของการจอง = Σ qty ของ TripBookingItem active ชนิด SEAT/BERTH/CABIN · checkedInPax = max(เดิม, min(paxCount, ที่นั่ง))
//
// 🔴 ร้านชั่วคราว slug `trips-t15a1-*` (ผู้ใช้ `trips-t15a1-*@qc.invalid`) ลบใน finally + กวาดค้างตอนเริ่ม · ไม่แตะร้าน seed (อ่านอย่างเดียวใน MG-13)
// 🔴 ฟิกซ์เจอร์ SQL ตรง (ประกาศ): การจองทุกสถานะ + รายการ + ผู้จอง/ผู้เดินทาง + แถวเงิน RECEIVED + งวด + คำขอคืนเงิน + AgentCommission PENDING + แถวปิดรอบ (ข้อ LATE เท่านั้น — ไม่มีทางปิดใน a1)
// 🔴 ห้ามยิงเครือข่ายออก (fetch ถูกปิด · PC-11 ตรวจ) · นาฬิกา = ctx.now / opts.now
// รัน: bash scripts/iso.sh bash scripts/qc-trips.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-trips-t1.5a1.mts   (ห้าม timeout ครอบ · ห้าม kill กลางคัน)
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash, createHmac, randomBytes } from "node:crypto";
import { AsyncLocalStorage } from "node:async_hooks";
import { isDeepStrictEqual } from "node:util";
import pg from "pg";
import { loadTripsQcEnv } from "./trips-qc-env.mjs";

const LABEL = "qc-trips-t1.5a1";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
loadTripsQcEnv(LABEL);
(globalThis as Record<string, unknown>).AsyncLocalStorage ??= AsyncLocalStorage; // facade trips ดึง next/server ตอน import (แบบ qc-trips-a1.8a)
if (process.env.CI) { console.error(`🔴 ${LABEL}: ห้าม export CI (with-gate-lock ข้าม flock)`); process.exit(4); }
if (process.env.APP_ENV === "production" || process.env.VERCEL_ENV === "production") { console.error(`🔴 ${LABEL}: APP_ENV=production`); process.exit(4); }
pg.defaults.parseInputDatesAsUTC = true;

// ── ปิดเครือข่ายออก (แบบ qc-trips-t1.10a) ──
const REAL_FETCH = globalThis.fetch;
const BLOCKED: string[] = [];
globalThis.fetch = (async (input: unknown, init?: unknown): Promise<Response> => {
  const url = typeof input === "string" ? input : input instanceof URL ? input.href : String((input as { url?: unknown })?.url ?? "");
  let host = ""; try { host = new URL(url).hostname; } catch { /* */ }
  if (host === "127.0.0.1" || host === "localhost" || host.endsWith(".neon.tech")) return REAL_FETCH(input as RequestInfo, init as RequestInit);
  BLOCKED.push(host.slice(0, 80));
  return new Response(JSON.stringify({ message: "blocked by qc" }), { status: 503, headers: { "content-type": "application/json" } });
}) as typeof fetch;

type Rec = Record<string, unknown>;
type AnyFn = (...a: unknown[]) => unknown;
// ═══════════════ harness (แบบ qc-trips-a1.8a: ตัวดัก unhandledRejection + ตัวเฝ้าค่าคงที่ก่อน/หลังทุกข้อ) ═══════════════
type Res = "PASS" | "FAIL" | "SKIP";
const cks: { id: string; res: Res; why: string }[] = [];
class AssertFail extends Error {}
const NB = "ยังไม่สร้าง (not built)";
const INFO: string[] = [];
const UNHANDLED: string[] = [];
process.on("unhandledRejection", (e) => { UNHANDLED.push(`unhandledRejection: ${e instanceof Error ? e.message : String(e)}`.slice(0, 240)); });
process.on("uncaughtException", (e) => { UNHANDLED.push(`uncaughtException: ${e instanceof Error ? e.message : String(e)}`.slice(0, 240)); });
const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e)).replace(/\s+/g, " ").slice(0, 280);
const fmt = (v: unknown): string => { try { return (JSON.stringify(v, (_k, x) => (typeof x === "bigint" ? `${x}n` : x)) ?? String(v)).slice(0, 340); } catch { return String(v); } };
const ok = (cond: unknown, why: string): void => { if (!cond) throw new AssertFail(why); };
const eq = (act: unknown, exp: unknown, what: string): void => { if (!isDeepStrictEqual(act, exp)) throw new AssertFail(`${what}: ได้ ${fmt(act)} ต้องเป็น ${fmt(exp)}`); };
const nb = (what: string): never => { throw new AssertFail(`${NB}: ${what}`); };
const record = (id: string, name: string, res: Res, why: string) => {
  cks.push({ id, res, why });
  console.log(`  ${res === "PASS" ? "✅" : res === "FAIL" ? "❌" : "⏭️ "} [${id}] ${name}${res !== "PASS" && why ? ` — ${why}` : ""}`);
};
const tick = () => new Promise((r) => setImmediate(r));
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
let INV_TIDS: string[] = [];
let invGuard: ((tids: string[]) => Promise<string[]>) | null = null;
const st = async (id: string, name: string, fn: () => unknown | Promise<unknown>) => {
  let base: Set<string> | null = null;
  if (invGuard && INV_TIDS.length) { try { base = new Set(await invGuard(INV_TIDS)); } catch { base = null; } }
  const u0 = UNHANDLED.length;
  try {
    await fn();
    await tick(); await tick();
    if (UNHANDLED.length > u0) throw new AssertFail(`มี promise ล้มที่ไม่มีใครจับระหว่างข้อนี้: ${UNHANDLED.slice(u0, u0 + 2).join(" | ")}`);
    const b0 = base, g0 = invGuard;
    if (b0 && g0) { const left = (await g0(INV_TIDS)).filter((v) => !b0.has(v)); if (left.length) throw new AssertFail(`ข้อนี้ทิ้งค่าคงที่ผิดไว้: ${fmt(left.slice(0, 4))}`); }
    record(id, name, "PASS", "");
  } catch (e) { record(id, name, "FAIL", e instanceof AssertFail ? e.message : `throw: ${errMsg(e)}`); }
};
const section = (g: string, title: string) => console.log(`\n── ${g}: ${title} ──`);
const asRec = (v: unknown): Rec | null => (v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Rec) : null);
const R = (v: unknown): Rec => asRec(v) ?? {};
const asArr = (v: unknown): Rec[] => (Array.isArray(v) ? v.map((x) => asRec(x) ?? {}) : []);
const tryImport = async (spec: string): Promise<{ mod: Rec | null; err: string }> => { try { return { mod: asRec(await import(spec)), err: "" }; } catch (e) { return { mod: null, err: errMsg(e) }; } };
const read = (rel: string) => (existsSync(join(ROOT, rel)) ? readFileSync(join(ROOT, rel), "utf8") : "");
const stripComments = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`\\])\/\/[^\n]*/g, "$1");
const STAMP = `${Date.now().toString(36)}${randomBytes(2).toString("hex")}`;
const hex = (n = 6) => randomBytes(n).toString("hex");
const rid = (p: string) => `t15a1qc${p}${Date.now().toString(36)}${hex(3)}`.toLowerCase();
const SLUG = "trips-t15a1-";
const EMAIL_PREFIX = "trips-t15a1-";
const IDN_MARK = "t15a1qc";
const HOUR = 3_600_000, MIN = 60_000;
const sha256hex = (s: string) => createHash("sha256").update(s).digest("hex");
const isoOf = (x: unknown) => (x instanceof Date ? x.toISOString() : x ? new Date(String(x)).toISOString() : null);
const num = (v: unknown) => (typeof v === "bigint" ? Number(v) : typeof v === "string" && /^-?\d+$/.test(v) ? Number(v) : v);
const BKK = (ymd: string, hm: string) => new Date(`${ymd}T${hm}:00+07:00`);
const isDeadlock = (r: Rec) => /40P01|deadlock|P2034/i.test(`${String(r.e ?? "")} ${String(r.pg ?? "")} ${String(r.message ?? "")}`);
const withTimer = async <T,>(p: Promise<T>, ms: number, what: string): Promise<T> => {
  let t: NodeJS.Timeout | undefined;
  try { return await Promise.race([p, new Promise<never>((_, rej) => { t = setTimeout(() => rej(new AssertFail(`${what}: ค้างเกิน ${ms / 1000} วินาที`)), ms); })]); }
  finally { if (t) clearTimeout(t); }
};

// ═══════════════ สเปก ═══════════════
const MIG_RE = /^\d{14}_trips_t15$/;
const A18_DIR = "20270206000000_agency_a18";
const NEW_TABLES = ["TripDepartureClose", "TripCheckinEvent", "TripCrewLink", "TripPickupEvent"] as const;
const NEW_PERMS = ["trips.ops.checkin", "trips.ops.share", "trips.trip.close", "trips.booking.fix"] as const;
const VALIDATION = ["VALIDATION", "INVALID_INPUT"];
const STALE = ["STALE", "STATE_CONFLICT"];
const DENY = ["FORBIDDEN", "NOT_FOUND"];
const CREW_DEAD = ["LINK_GONE", "UNAUTHORIZED"];
const RESULTS = ["APPLIED", "DUPLICATE", "NO_EFFECT", "LATE_AFTER_CLOSE", "REJECTED"];
const SEAT_KINDS = ["SEAT", "BERTH", "CABIN"];
const OPS_FILES_RE = /^(ops|crew)[\w.-]*\.ts$/;
const CREW_PLATFORM = "src/lib/platform/trips-crew.ts";
const PRICE = 350_000, PARK = 60_000;
// ข้อมูลส่วนบุคคลที่ฝังในฟิกซ์เจอร์ (ต้องไม่โผล่ใน VM/ผลของผู้ถือลิงก์ · log)
const PII = { bookerName: "วิชัยคิวซี", bookerSurname: "ศรีทดสอบยาวมาก", bookerPhone: "0899912345", bookerPhoneIntl: "+66899912345", bookerEmail: "qc-booker-t15a1@qc.invalid", taxId: "0105561999123",
  paxSurname: "นามสกุลลับคิวซี", paxPhone: "0877765432", docLast4: "4826", docFull: "AB9994826", health: "แพ้กุ้งรุนแรงคิวซี" };

// ═══════════════ pg ═══════════════
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 30 });
pool.on("error", () => undefined);
const q = async <T extends pg.QueryResultRow = Rec>(sql: string, params: unknown[] = []) => {
  for (let i = 0; ; i++) {
    try { return (await pool.query<T>(sql, params)).rows; } catch (e) { if (i < 2 && /ECONNRESET|terminat|Connection terminated/i.test(errMsg(e))) { await sleep(1500); continue; } throw e; }
  }
};
type ColRow = { column_name: string; data_type: string; udt_name: string; is_nullable: string; column_default: string | null };
const colCache = new Map<string, ColRow[]>();
const cols = async (t: string, fresh = false) => { if (fresh || !colCache.has(t)) colCache.set(t, await q<ColRow>(`SELECT column_name, data_type, udt_name, is_nullable, column_default FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = $1 ORDER BY ordinal_position`, [t])); return colCache.get(t) ?? []; };
const hasCol = async (t: string, c: string, fresh = false) => (await cols(t, fresh)).some((x) => x.column_name === c);
const hasTable = async (t: string) => (await q<{ n: number }>(`SELECT count(*)::int AS n FROM information_schema.tables WHERE table_schema = current_schema() AND table_name = $1`, [t]))[0]?.n === 1;
const pgCode = (e: unknown) => String((e as { code?: unknown }).code ?? "");
async function insertSql(table: string, vals: Rec, strict = false): Promise<{ sql: string; params: unknown[]; id: string }> {
  const c0 = await cols(table); if (!c0.length) throw new AssertFail(`ยังไม่มีตาราง ${table}`);
  const v: Rec = { ...vals }; const names = new Set(c0.map((c) => c.column_name));
  if (!strict) for (const k of Object.keys(v)) if (!names.has(k)) delete v[k];
  for (const c of c0) {
    if (c.column_name in v || c.is_nullable === "YES" || c.column_default !== null) continue;
    const t = c.data_type;
    if (c.column_name === "id") { v.id = rid("id"); continue; }
    if (c.column_name === "updatedAt" || c.column_name === "createdAt") { v[c.column_name] = new Date(); continue; }
    v[c.column_name] = t === "text" ? `qc${hex(4)}` : ["integer", "bigint", "numeric", "smallint"].includes(t) ? 0 : t === "boolean" ? false : t === "jsonb" || t === "json" ? "{}" : t.startsWith("timestamp") ? new Date() : t === "date" ? "2027-03-01" : t === "ARRAY" ? [] : null;
  }
  const keys = Object.keys(v);
  return { sql: `INSERT INTO "${table}" (${keys.map((k) => `"${k}"`).join(", ")}) VALUES (${keys.map((_, i) => `$${i + 1}`).join(", ")})`, params: keys.map((k) => { const x = v[k]; return x !== null && typeof x === "object" && !(x instanceof Date) && !Array.isArray(x) ? JSON.stringify(x) : x; }), id: String(v.id ?? "") };
}
async function insertRow(table: string, vals: Rec, client: pg.Pool | pg.PoolClient = pool, strict = false): Promise<string> { const s = await insertSql(table, vals, strict); await client.query(s.sql, s.params); return s.id; }
async function pgTx<T>(f: (c: pg.PoolClient) => Promise<T>, commit = false): Promise<T> {
  const c = await pool.connect();
  try { await c.query("BEGIN"); const r = await f(c); await c.query(commit ? "COMMIT" : "ROLLBACK"); return r; }
  catch (e) { try { await c.query("ROLLBACK"); } catch { /* */ } throw e; } finally { c.release(); }
}
/** คำสั่งทีละตัวใน tx เดียว (savepoint) → "<code>:<constraint>" ("" = ผ่าน) · ROLLBACK ทั้งหมดเสมอ */
async function codesC(steps: (string | [string, Rec] | [string, unknown[]])[]): Promise<string[]> {
  return pgTx(async (c) => {
    const out: string[] = [];
    for (const s of steps) {
      await c.query("SAVEPOINT s");
      try {
        if (typeof s === "string") await c.query(s);
        else if (Array.isArray(s[1])) await c.query(s[0], s[1]);
        else await insertRow(s[0], s[1] as Rec, c, true);
        out.push(""); await c.query("RELEASE SAVEPOINT s");
      } catch (e) { if (e instanceof AssertFail) throw e; out.push(`${pgCode(e) || errMsg(e)}:${String(R(e).constraint ?? "")}`); await c.query("ROLLBACK TO SAVEPOINT s"); }
    }
    return out;
  });
}
const code5 = (xs: string[]) => xs.map((x) => x.split(":")[0] ?? "");
let TENANT_TABLES: string[] = [];
async function loadTenantTables() {
  TENANT_TABLES = (await q<{ t: string }>(`SELECT c.table_name AS t FROM information_schema.columns c JOIN information_schema.tables t ON t.table_name = c.table_name AND t.table_schema = c.table_schema
    WHERE c.table_schema = current_schema() AND c.column_name = 'tenantId' AND t.table_type = 'BASE TABLE' ORDER BY c.table_name`)).map((r) => r.t);
}
async function cleanupTenants(tids: string[]) {
  if (!tids.length) return;
  await loadTenantTables();
  try { await pgTx(async (c) => { await c.query(`SET LOCAL shark.ledger_purge = 'on'`); await c.query(`DELETE FROM "AgentLedgerEntry" WHERE "tenantId" = ANY($1::text[]) OR "agentAccountId" IN (SELECT id FROM "AgentAccount" WHERE "tenantId" = ANY($1::text[]))`, [tids]); }, true); } catch (e) { console.log(`  ⚠️ ลบสมุดทดสอบ: ${errMsg(e)}`); }
  try { await pool.query(`DELETE FROM "AgentBalance" WHERE "agentAccountId" IN (SELECT id FROM "AgentAccount" WHERE "tenantId" = ANY($1::text[]))`, [tids]); } catch { /* */ }
  try { await pool.query(`DELETE FROM "ChatRateBucket" WHERE key LIKE $1`, [`%${STAMP}%`]); } catch { /* ถัง */ }
  try { for (const t of tids) await pool.query(`DELETE FROM "ChatRateBucket" WHERE key LIKE $1`, [`trips:%${t}%`]); } catch { /* ถัง */ }
  try { await pool.query(`DELETE FROM "OpsEvent" WHERE "tenantId" = ANY($1::text[])`, [tids]); } catch { /* */ }
  let pending = TENANT_TABLES.filter((t) => t !== "Tenant");
  for (let pass = 0; pass < 14 && pending.length; pass++) { const next: string[] = []; for (const t of pending) { try { await pool.query(`DELETE FROM "${t}" WHERE "tenantId" = ANY($1::text[])`, [tids]); } catch { next.push(t); } } pending = next; }
  if (pending.length) console.log(`  ⚠️ cleanup: ลบไม่หมด ${pending.join(", ")}`);
  try { await pool.query(`DELETE FROM "Tenant" WHERE id = ANY($1::text[])`, [tids]); } catch (e) { console.log(`  ⚠️ cleanup tenant: ${errMsg(e)}`); }
}
async function cleanupUsers() {
  const us = (await q<{ id: string }>(`SELECT id FROM "User" WHERE email LIKE $1`, [`${EMAIL_PREFIX}%`])).map((r) => r.id);
  if (us.length) { for (const t of ["Membership", "Session"]) { try { await pool.query(`DELETE FROM "${t}" WHERE "userId" = ANY($1::text[])`, [us]); } catch { /* */ } } try { await pool.query(`DELETE FROM "User" WHERE id = ANY($1::text[])`, [us]); } catch (e) { console.log(`  ⚠️ ลบผู้ใช้: ${errMsg(e)}`); } }
  try { await pool.query(`DELETE FROM "AgentIdentity" WHERE "displayName" LIKE $1`, [`${IDN_MARK}%`]); } catch (e) { console.log(`  ⚠️ ลบตัวตนเอเจนซี่: ${errMsg(e)}`); }
}
const tenantIds: string[] = [];

// ═══════════════ ค่าคงที่ของเช็กอิน (ตรวจก่อน/หลังทุกข้อ · ทำงานเมื่อมีตาราง/คอลัมน์แล้ว) ═══════════════
// CK1 0 ≤ checkedInPax ≤ ที่นั่ง · CK2 checkedInPax > 0 ⇒ checkinAt ไม่ว่าง · CK3 ไม่มี UNDO APPLIED ⇒ checkedInPax = max(min(paxCount, ที่นั่ง)) ของ CHECKIN APPLIED (0 ถ้าไม่มี)
// CK4 checkedInPax > 0 ⇒ มีเหตุการณ์ APPLIED ที่ให้ค่านี้ · CK5 เหตุการณ์ APPLIED ผูกการจองของรอบ/ร้าน/หน่วยเดียวกับแถว · CK6 result/kind อยู่ในชุด
// ORACLE-EDIT T1.5a1 รอบตรวจซ้ำ (มติรอบ 5 MJ-1: ย้ายรอบ ⇒ ล้างค่าเช็กอิน + epoch +1 โดยไม่มีแถว UNDO): CK3/CK4 นับเฉพาะเหตุการณ์ของรอบปัจจุบันของการจอง ·
//   CK5 ยอมเหตุการณ์ APPLIED ของรอบเก่าเฉพาะเมื่อ epoch ของการจองขยับพ้นแล้ว (ย้ายโดยไม่ขยับ epoch ยังแดง) — การจองที่ไม่เคยย้ายได้เงื่อนไขเดิมทุกตัว
const SEATS_SQL = `(SELECT COALESCE(sum(i.qty), 0)::int FROM "TripBookingItem" i WHERE i."bookingId" = b.id AND i.active AND i.kind IN ('SEAT','BERTH','CABIN'))`;
const INV_SQL = `
WITH b AS (SELECT b.*, ${SEATS_SQL} AS seats FROM "TripBooking" b WHERE b."tenantId" = ANY($1::text[])),
e AS (SELECT * FROM "TripCheckinEvent" WHERE "tenantId" = ANY($1::text[]))
SELECT 'CK1 '||b.id AS v FROM b WHERE b."checkedInPax" < 0 OR b."checkedInPax" > b.seats
UNION ALL SELECT 'CK2 '||b.id FROM b WHERE b."checkedInPax" > 0 AND b."checkinAt" IS NULL
UNION ALL SELECT 'CK3 '||b.id FROM b WHERE NOT EXISTS (SELECT 1 FROM e WHERE e."bookingId" = b.id AND e."departureId" = b."departureId" AND e.kind = 'UNDO' AND e.result = 'APPLIED')
  AND b."checkedInPax" <> COALESCE((SELECT max(LEAST(e."paxCount", b.seats)) FROM e WHERE e."bookingId" = b.id AND e."departureId" = b."departureId" AND e.kind = 'CHECKIN' AND e.result = 'APPLIED'), 0)
UNION ALL SELECT 'CK4 '||b.id FROM b WHERE b."checkedInPax" > 0 AND NOT EXISTS (SELECT 1 FROM e WHERE e."bookingId" = b.id AND e."departureId" = b."departureId" AND e.result = 'APPLIED' AND ((e.kind = 'CHECKIN' AND LEAST(e."paxCount", b.seats) = b."checkedInPax") OR (e.kind = 'UNDO' AND e."paxCount" = b."checkedInPax")))
UNION ALL SELECT 'CK5 '||e.id FROM e LEFT JOIN "TripBooking" x ON x.id = e."bookingId" WHERE e.result = 'APPLIED' AND (x.id IS NULL OR (x."departureId" <> e."departureId" AND e.epoch >= x."checkinEpoch") OR x."tenantId" <> e."tenantId" OR x."unitId" <> e."unitId")
UNION ALL SELECT 'CK6 '||e.id FROM e WHERE e.result NOT IN ('APPLIED','DUPLICATE','NO_EFFECT','LATE_AFTER_CLOSE','REJECTED') OR e.kind NOT IN ('CHECKIN','UNDO')
LIMIT 200`;
let invReady: boolean | null = null;
async function invCk(tids: string[]): Promise<string[]> {
  if (invReady !== true) invReady = (await hasTable("TripCheckinEvent")) && (await hasCol("TripBooking", "checkedInPax", true)) && (await hasCol("TripBooking", "checkinAt"));
  if (!invReady) return [];
  return (await q<{ v: string }>(INV_SQL, [tids])).map((r) => r.v);
}
invGuard = invCk;

// ═══════════════ จับ log (console + OpsEvent + AuditLog + OutboxEvent) ═══════════════
const CAP: string[] = [];
async function captureConsole<T>(f: () => Promise<T>): Promise<T> {
  const saved = { log: console.log, warn: console.warn, error: console.error, info: console.info, debug: console.debug };
  const grab = (...a: unknown[]) => { CAP.push(a.map((x) => (typeof x === "string" ? x : fmt(x))).join(" ")); };
  console.log = grab; console.warn = grab; console.error = grab; console.info = grab; console.debug = grab;
  try { return await f(); } finally { Object.assign(console, saved); }
}
const RUN_T0 = new Date(Date.now() - 5_000);

let exitCode = 1;
try {
  try {
    const stale = (await q<{ id: string }>(`SELECT id FROM "Tenant" WHERE slug LIKE $1`, [`${SLUG}%`])).map((r) => r.id);
    if (stale.length) { console.log(`  🧹 กวาดร้านค้าง ${stale.length}`); await cleanupTenants(stale); }
    await cleanupUsers();
  } catch (e) { console.log(`  ⚠️ กวาดค้าง: ${errMsg(e)}`); }

  const probe = `qc-t15a1-probe-${hex(3)}`;
  void Promise.reject(new Error(probe)); await tick(); await tick(); await sleep(5);
  const trapOk = UNHANDLED.some((x) => x.includes(probe));
  for (let i = UNHANDLED.length - 1; i >= 0; i--) if ((UNHANDLED[i] ?? "").includes(probe)) UNHANDLED.splice(i, 1);

  const TRI = await tryImport("@/lib/modules/trips");
  const SETI = await tryImport("@/lib/core/settings");
  const DBI = await tryImport("@/lib/core/db");
  const BSI = await tryImport("@/lib/platform/trips-book");
  const CRW = await tryImport("@/lib/platform/trips-crew");
  const PERMI = await tryImport("@/lib/core/permissions");
  const LVI = await tryImport("@/lib/staff/levels"); // รอบตรวจซ้ำ PM-10 (มติรอบ 5 MJ-4)
  const MCI = await tryImport("@/lib/modules/trips/money-core");
  const STI = await tryImport("@/lib/modules/trips/state");
  /** facade trips: ไม่มีฟังก์ชัน ⇒ ยังไม่สร้าง (โหลด facade ไม่ได้ = พัง · PC-1) */
  const T = (n: string): AnyFn => { const f = TRI.mod?.[n]; if (typeof f !== "function") nb(`facade trips ไม่มี ${n}${TRI.err ? ` (${TRI.err.slice(0, 80)})` : ""}`); return f as AnyFn; };
  const CR = (n: string): AnyFn => { const f = CRW.mod?.[n]; if (typeof f !== "function") nb(`platform/trips-crew ไม่มี ${n}${CRW.err ? ` (${CRW.err.slice(0, 60)})` : ""}`); return f as AnyFn; };
  const P = (m: { mod: Rec | null; err: string }, n: string): AnyFn => { const f = m.mod?.[n]; if (typeof f !== "function") throw new AssertFail(`ไม่มี ${n} (${m.err.slice(0, 80)})`); return f as AnyFn; };
  const S = (n: string): AnyFn => P(SETI, n);
  const call = async (f: AnyFn, ...a: unknown[]): Promise<Rec> => { try { const r = await f(...a); return Array.isArray(r) ? { ok: true, value: r } : asRec(r) ?? { ok: "NONE", raw: r }; } catch (e) { if (e instanceof AssertFail) throw e; return { ok: "THROW", e: errMsg(e), pg: pgCode(e) }; } };
  const V = (r: Rec, what: string): Rec => { ok(r.ok === true, `${what}: ${fmt(r)}`); return R(r.value ?? r); };
  const codeR = (r: Rec, codes: string[], what: string) => ok(r.ok === false && codes.includes(String(r.code)), `${what}: ต้อง ok:false ${codes.join("|")} ได้ ${fmt(r)}`);
  const resultsOf = (r: Rec): Rec[] => { const v = R(r.value ?? r); return asArr(v.results ?? (Array.isArray(r.value) ? r.value : r.results)); };
  const itemOf = (r: Rec, key: string): Rec => { const it = resultsOf(r).find((x) => x.eventKey === key); ok(it, `ไม่มีผลของ ${key} ใน ${fmt(r)}`); return it as Rec; };

  // ═══════════════ ฟิกซ์เจอร์ ═══════════════
  const tA = rid("ta"), tB = rid("tb");
  const uA = rid("ua"), uA2 = rid("ub2"), uB = rid("ub");
  const SA = `${SLUG}${STAMP}-a`, SB = `${SLUG}${STAMP}-b`;
  const UNIT_TENANT: Record<string, string> = { [uA]: tA, [uA2]: tA, [uB]: tB };
  const USR: Record<string, string> = {};
  type Prod = { id: string; opt: string; unit: string; tenant: string; adult: string };
  const PRD: Record<string, Prod> = {};
  let ACC = "";
  let setupErr = "";
  const mkUser = async (tenant: string, k: string, role: string, perms: Rec = {}, unitAccess: string[] = ["*"]) => {
    const u = rid(`u${k}`);
    await insertRow("User", { id: u, email: `${EMAIL_PREFIX}${k}-${STAMP}@qc.invalid`, name: `ผู้ทดสอบ ${k}`, updatedAt: new Date() });
    await insertRow("Membership", { id: rid("mb"), userId: u, tenantId: tenant, role, unitAccess: JSON.stringify(unitAccess), permissions: JSON.stringify(perms), acceptedAt: new Date(), updatedAt: new Date() });
    USR[k] = u; return u;
  };
  const mkProd = async (k: string, unitId: string) => {
    const tenantId = UNIT_TENANT[unitId] as string; const id = rid(`p${k}`), opt = rid(`o${k}`);
    await insertRow("TripProduct", { id, tenantId, unitId, slug: `t15a1qc-${k}-${STAMP}`.toLowerCase(), productType: "TOUR", sourceKind: "OWN", status: "ACTIVE", title: JSON.stringify({ th: `ทดสอบ ${k}`, en: `Test ${k}` }), body: "{}", currency: "THB", deepDive: false, crossBorder: false, publishedAt: new Date("2026-10-01T00:00:00Z"), updatedAt: new Date() });
    await insertRow("TripOption", { id: opt, tenantId, unitId, productId: id, name: JSON.stringify({ th: "ร่วมกลุ่ม", en: "Join-in" }), durationMin: 480, sortOrder: 1, active: true, updatedAt: new Date() });
    const adult = await insertRow("TripPaxType", { id: rid("ptA"), tenantId, unitId, productId: id, code: "ADULT", label: JSON.stringify({ th: "ผู้ใหญ่", en: "Adult" }), ageMin: 12, ageMax: null, countsCapacity: true, active: true, sortOrder: 0, updatedAt: new Date() });
    PRD[k] = { id, opt, unit: unitId, tenant: tenantId, adult };
  };
  try {
    await loadTenantTables();
    for (const [t, k, slug] of [[tA, "a", SA], [tB, "b", SB]] as const) { await insertRow("Tenant", { id: t, name: `ทดสอบ T1.5a1 ${k}`, slug, status: "ACTIVE", updatedAt: new Date() }); tenantIds.push(t); }
    for (const u of [uA, uA2, uB]) await insertRow("BusinessUnit", { id: u, tenantId: UNIT_TENANT[u], type: "TRIPS", status: "ACTIVE", name: `หน่วย ${u.slice(-5)}`, slug: `${SLUG}${u.slice(-8)}-${STAMP}`, settings: JSON.stringify({ timezone: "Asia/Bangkok" }), updatedAt: new Date() });
    await mkUser(tA, "oa", "OWNER"); await mkUser(tB, "ob", "OWNER");
    await mkUser(tA, "s0", "STAFF", { "trips.booking.view": true, "trips.departure.view": true });
    await mkUser(tA, "ck", "STAFF", { "trips.ops.checkin": true, "trips.departure.view": true });
    await mkUser(tA, "ckU2", "STAFF", { "trips.ops.checkin": true, "trips.ops.share": true, "trips.departure.view": true }, [uA2]);
    await mkUser(tA, "sh", "STAFF", { "trips.ops.share": true, "trips.departure.view": true });
    await mkUser(tA, "nv", "STAFF", { "trips.booking.view": true }); // รอบตรวจซ้ำ (SR · CR): ไม่มีสิทธิ์ดูรอบ/เช็กอิน/ปิดทริป
    await mkProd("A", uA); await mkProd("A2", uA2); await mkProd("B", uB);
    // เอเจนซี่ (บัญชี + ยอดสมุด 1 แถว) — ฟิกซ์เจอร์ของ NM (คอมฯ PENDING ต้องไม่ขยับ)
    const identityId = rid("idn"); const AL = "23456789ABCDEFGHJKMNPQRSTVWXYZ";
    await insertRow("AgentIdentity", { id: identityId, displayName: `${IDN_MARK} ${STAMP}`, publicCode: `AG-${Array.from(randomBytes(6)).map((b) => AL[b % AL.length]).join("")}`, status: "ACTIVE", updatedAt: new Date() });
    ACC = rid("acc");
    await insertRow("AgentAccount", { id: ACC, tenantId: tA, identityId, kind: "AGENT", code: `Q${hex(3)}`.toUpperCase(), status: "ACTIVE", partyId: rid("party"), unitIds: [uA], legalName: `${IDN_MARK} บจก.`, payeeType: "TH_JURISTIC", country: "TH", vatRegistered: false, approvedAt: new Date(), updatedAt: new Date() });
    await insertRow("AgentBalance", { agentAccountId: ACC, tenantId: tA, updatedAt: new Date() });
    await insertRow("AgentLedgerEntry", { tenantId: tA, agentAccountId: ACC, unitId: null, seq: 1, kind: "ADJUSTMENT", amountSatang: 718_150, approvalId: "apfx", reasonCode: "OTHER", reason: "ยอดยกมา (ฟิกซ์เจอร์)", idempotencyKey: `fx:${hex()}`, actorId: "qc" });
    await q(`UPDATE "AgentBalance" SET "balanceSatang" = 718150, "lastSeq" = 1 WHERE "agentAccountId" = $1`, [ACC]);
  } catch (e) { setupErr = errMsg(e); console.log(`  ⚠️ ตั้งร้านชั่วคราวไม่สำเร็จ: ${setupErr}`); }
  INV_TIDS = [tA, tB];
  const needFx = () => ok(!setupErr && PRD.A && ACC, `ไม่มีฟิกซ์เจอร์ (${setupErr || "ยังไม่ตั้ง"})`);

  // ── รอบ + การจอง (SQL ตรง · ทุกสถานะ) ──
  let depN = 0;
  type Dep = { id: string; date: string; startsAt: Date; endsAt: Date; unit: string; tenant: string };
  const mkDep = async (k = "A", o: { date?: string } = {}): Promise<Dep> => {
    const p = PRD[k] as Prod; const n = depN++;
    const date = o.date ?? new Date(Date.UTC(2027, 2, 1 + (n % 28), 0, 0, 0)).toISOString().slice(0, 10);
    const startsAt = new Date(BKK(date, "08:00").getTime() + Math.floor(n / 28) * 7 * MIN); const endsAt = new Date(startsAt.getTime() + 8 * HOUR); const id = rid("d");
    await insertRow("TripDeparture", { id, tenantId: p.tenant, unitId: p.unit, productId: p.id, optionId: p.opt, scheduleId: null, localDate: date, startsAt, endsAt, status: "OPEN", capacity: 40, sold: 0, held: 0, reserved: 0, minPax: null, cutoffAt: startsAt, version: 0, updatedAt: new Date() });
    return { id, date, startsAt, endsAt, unit: p.unit, tenant: p.tenant };
  };
  type Bk = { id: string; code: string; seats: number; status: string };
  const mkBooking = async (dep: Dep, k: string, status: string, seats: number, o: { prod?: string; paid?: number; agent?: boolean; refund?: string; pii?: boolean } = {}): Promise<Bk> => {
    const p = PRD[o.prod ?? "A"] as Prod; const id = rid(`bk${k}`); const code = `TR-${hex(3).toUpperCase()}${depN}`;
    const gross = PRICE * seats + PARK * seats; const vat = Math.round((PRICE * seats * 7) / 107);
    let party: string | null = null;
    if (o.pii) party = await insertRow("Party", { id: rid("py"), tenantId: dep.tenant, kind: "PERSON", name: `${PII.bookerName} ${PII.bookerSurname}`, phone: PII.bookerPhone, phoneNorm: PII.bookerPhoneIntl, email: PII.bookerEmail, taxId: PII.taxId, updatedAt: new Date() });
    const paid = o.paid ?? (status === "PAID" ? gross : 0);
    await insertRow("TripBooking", { id, tenantId: dep.tenant, unitId: dep.unit, code, publicTokenHash: hex(32), status, productId: p.id, departureId: dep.id, travelDate: dep.date, channel: o.agent ? "AGENT_PORTAL" : "COUNTER",
      agentAccountId: o.agent ? ACC : null, collectMode: o.agent ? "AGENT" : "SHOP", payMethod: o.agent ? "CREDIT" : "PAY_NOW", contactRoute: o.agent ? "VIA_AGENT" : "DIRECT", bookerPartyId: party, currency: "THB",
      grossSatang: gross, discountSatang: 0, agentDiscountSatang: 0, passThroughSatang: PARK * seats, vatSatang: vat, commissionSatang: o.agent ? 52_500 * seats : 0, commissionVatSatang: 0, whtSatang: 0, netToShopSatang: gross,
      paidSatang: paid, refundedSatang: 0, accountingState: "NONE", policySnapshot: JSON.stringify({ v: 1 }), version: 3, cancelledAt: ["CANCELLED", "EXPIRED"].includes(status) ? new Date() : null, updatedAt: new Date() });
    await insertRow("TripBookingItem", { id: rid("it"), tenantId: dep.tenant, unitId: dep.unit, bookingId: id, departureId: dep.id, kind: "SEAT", paxTypeId: p.adult, qty: seats, unitPriceMinor: PRICE, amountMinor: PRICE * seats, amountSatang: PRICE * seats, vatSatang: vat, commissionable: true, discountable: true, passThrough: false, taxKind: "VAT7", priceSource: "RETAIL", active: true, updatedAt: new Date() });
    await insertRow("TripBookingItem", { id: rid("it"), tenantId: dep.tenant, unitId: dep.unit, bookingId: id, departureId: dep.id, kind: "EXTRA", paxTypeId: p.adult, qty: seats, unitPriceMinor: PARK, amountMinor: PARK * seats, amountSatang: PARK * seats, vatSatang: 0, commissionable: false, discountable: false, passThrough: true, taxKind: "NONE", priceSource: "RETAIL", active: true, updatedAt: new Date() });
    if (o.pii) await insertRow("TripPassenger", { id: rid("px"), tenantId: dep.tenant, unitId: dep.unit, bookingId: id, fullName: `สมหญิงคิวซี ${PII.paxSurname}`, nationality: "TH", dob: "1990-05-17", sex: "F", docType: "PASSPORT", docNumberEnc: `enc:${PII.docFull}`, docLast4: PII.docLast4, phone: PII.paxPhone, answers: JSON.stringify({ medical: { note: PII.health } }), formStatus: "SUBMITTED", updatedAt: new Date() });
    if (paid > 0) await insertRow("TripMoneyEvent", { id: rid("me"), tenantId: dep.tenant, unitId: dep.unit, bookingId: id, kind: "RECEIVED", amountSatang: paid, vatSatang: Math.round((Math.min(paid, PRICE * seats) * 7) / 107), passThroughSatang: Math.max(0, paid - PRICE * seats), tender: "TRANSFER", postingStatus: "UNPOSTED", postingAttempts: 0, idempotencyKey: `qc:${hex(8)}`, receivedAt: new Date(), updatedAt: new Date() });
    if (status === "PART_PAID" || status === "CONFIRMED") await insertRow("TripPaymentDue", { id: rid("due"), tenantId: dep.tenant, unitId: dep.unit, bookingId: id, seq: 1, kind: "BALANCE", dueAt: dep.startsAt, amountSatang: gross, vatableSatang: PRICE * seats, passThroughSatang: PARK * seats, paidSatang: paid, status: paid > 0 ? "PARTLY_PAID" : "OPEN", updatedAt: new Date() });
    if (o.agent) await insertRow("AgentCommission", { id: rid("cm"), tenantId: dep.tenant, agentAccountId: ACC, bookingKind: "TRIP", bookingId: id, bookingUnitId: dep.unit, baseSatang: PRICE * seats, rateBp: 1500, commissionSatang: 52_500 * seats, vatSatang: 0, whtMode: "FLAT", whtRateBp: 300, whtSatang: 1_575 * seats, clawbackSatang: 0, currency: "THB", status: "PENDING", settleMode: "NETTED", updatedAt: new Date() });
    if (o.refund) await insertRow("TripRefundRequest", { id: rid("rr"), tenantId: dep.tenant, unitId: dep.unit, bookingId: id, by: "CUSTOMER", reasonKind: "CUSTOMER", deductions: "[]", status: o.refund, computed: "{}", choice: "MONEY", amountSatang: 100_000, updatedAt: new Date() });
    return { id, code, seats, status };
  };
  type Scene = { dep: Dep; b: Record<string, Bk> };
  /** รอบใหม่ + การจองชุดมาตรฐาน (แต่ละข้อใช้ฉากของตัวเอง ไม่พึ่งข้ออื่น) */
  const scene = async (o: { prod?: string; date?: string; only?: string[] } = {}): Promise<Scene> => {
    const dep = await mkDep(o.prod ?? "A", { date: o.date }); const b: Record<string, Bk> = {}; const want = (k: string) => !o.only || o.only.includes(k);
    const pr = o.prod ?? "A";
    if (want("paid2")) b.paid2 = await mkBooking(dep, "paid2", "PAID", 2, { prod: pr, pii: true });
    if (want("part3")) b.part3 = await mkBooking(dep, "part3", "PART_PAID", 3, { prod: pr, paid: 315_000 });
    if (want("conf2")) b.conf2 = await mkBooking(dep, "conf2", "CONFIRMED", 2, { prod: pr });
    if (want("hold1")) b.hold1 = await mkBooking(dep, "hold1", "HOLD", 1, { prod: pr });
    if (want("pend1")) b.pend1 = await mkBooking(dep, "pend1", "PENDING", 1, { prod: pr });
    if (want("canc2")) b.canc2 = await mkBooking(dep, "canc2", "CANCELLED", 2, { prod: pr });
    if (want("exp1")) b.exp1 = await mkBooking(dep, "exp1", "EXPIRED", 1, { prod: pr });
    if (want("ref2")) b.ref2 = await mkBooking(dep, "ref2", "PAID", 2, { prod: pr, refund: "REQUESTED" });
    if (want("agt2")) b.agt2 = await mkBooking(dep, "agt2", "CONFIRMED", 2, { prod: pr, agent: true });
    return { dep, b };
  };
  const ctxOf = (u: string, dep: Dep, o: { now?: Date; unit?: string; tenant?: string } = {}): Rec => ({ tenantId: o.tenant ?? dep.tenant, unitId: o.unit ?? dep.unit, channel: "COUNTER", actor: { kind: "STAFF", userId: USR[u] }, now: o.now ?? new Date(dep.startsAt.getTime() + 30 * MIN), locale: "th" });
  const ON = (dep: Dep, ms = 30 * MIN) => new Date(dep.startsAt.getTime() + ms);
  let evN = 0;
  const ev = (bookingId: string, paxCount: number, o: { key?: string; dev?: string; epoch?: number; deviceAt?: string; qr?: string } = {}): Rec => {
    evN++; const e: Rec = { eventKey: o.key ?? `ck:${o.dev ?? "devA"}:${STAMP}${evN}${hex(3)}`, paxCount, deviceId: o.dev ?? "devA", epoch: o.epoch ?? 0 };
    if (o.qr) e.qr = o.qr; else e.bookingId = bookingId;
    if (o.deviceAt) e.deviceAt = o.deviceAt;
    return e;
  };
  const rec = (u: string, dep: Dep, events: Rec[], o: { now?: Date; unit?: string; tenant?: string } = {}) => call(T("recordCheckinEvents"), ctxOf(u, dep, o), { departureId: dep.id, events });
  const undo = (u: string, dep: Dep, input: Rec, o: { now?: Date } = {}) => call(T("undoCheckin"), ctxOf(u, dep, o), input);
  const bkRow = async (id: string) => (await q<Rec>(`SELECT * FROM "TripBooking" WHERE id = $1`, [id]))[0] ?? {};
  const ckOf = async (id: string) => { const b = await bkRow(id); return { pax: num(b.checkedInPax), epoch: num(b.checkinEpoch), at: b.checkinAt ?? null, status: b.status }; };
  const evRows = async (bookingId: string) => q<Rec>(`SELECT * FROM "TripCheckinEvent" WHERE "bookingId" = $1 ORDER BY "receivedAt", id`, [bookingId]);
  const evCountDep = async (depId: string) => Number((await q<{ n: number }>(`SELECT count(*)::int AS n FROM "TripCheckinEvent" WHERE "departureId" = $1`, [depId]))[0]?.n ?? -1);
  const needCK = async () => {
    T("recordCheckinEvents");
    if (!(await hasTable("TripCheckinEvent"))) nb("ไม่มีตาราง TripCheckinEvent");
    if (!(await hasCol("TripBooking", "checkedInPax", true))) nb("ไม่มีคอลัมน์ TripBooking.checkedInPax");
    needFx();
  };
  const needUndo = async () => { await needCK(); T("undoCheckin"); if (!(await hasCol("TripBooking", "checkinEpoch"))) nb("ไม่มีคอลัมน์ TripBooking.checkinEpoch"); };
  const needLK = async () => { T("issueCrewLink"); T("revokeCrewLink"); if (!(await hasTable("TripCrewLink"))) nb("ไม่มีตาราง TripCrewLink"); CR("redeemCrewLink"); CR("loadCrewRoster"); CR("submitCrewCheckins"); needFx(); };
  const needClose = async () => { if (!(await hasTable("TripDepartureClose"))) nb("ไม่มีตาราง TripDepartureClose"); };
  const closeRow = async (dep: Dep) => insertRow("TripDepartureClose", { id: rid("cl"), tenantId: dep.tenant, unitId: dep.unit, departureId: dep.id, closedAt: ON(dep, 9 * HOUR), closedByKind: "STAFF", closedById: USR.oa, planHash: hex(16), travelledCount: 0, noShowCount: 0, noShowFixUntil: ON(dep, 57 * HOUR), updatedAt: new Date() });
  // ── ลิงก์ทีมงาน ──
  let ckN = 0;
  const clientKey = () => `qc${STAMP}ck${++ckN}`;
  type Crew = { linkId: string; token: string; url: string; expiresAt: string; session: string; ckey: string; redeem: Rec };
  const issue = (u: string, dep: Dep, input: Rec, o: { now?: Date } = {}) => call(T("issueCrewLink"), ctxOf(u, dep, { now: o.now ?? new Date(dep.startsAt.getTime() - 2 * HOUR) }), { departureId: dep.id, ...input });
  const redeem = (shop: string, token: string, ckey: string, now: Date) => call(CR("redeemCrewLink"), { shop, token, clientKey: ckey }, { now });
  const roster = (shop: string, session: string, ckey: string, now: Date) => call(CR("loadCrewRoster"), { shop, session, clientKey: ckey }, { now });
  const submit = (shop: string, session: string, ckey: string, events: Rec[], now: Date) => call(CR("submitCrewCheckins"), { shop, session, clientKey: ckey, events }, { now });
  const crewOf = async (dep: Dep, role = "GUIDE", extra: Rec = {}, shop = SA): Promise<Crew> => {
    const v = V(await issue("oa", dep, { role, ...extra }), "issueCrewLink");
    const link = R(v.link); const token = String(v.token ?? ""); ok(link.id && token, `issueCrewLink: ไม่มี link.id/token ${fmt(v)}`);
    const ckey = clientKey(); const rd = await redeem(shop, token, ckey, new Date(dep.startsAt.getTime() - HOUR));
    ok(rd.ok === true, `redeemCrewLink: ${fmt(rd)}`);
    return { linkId: String(link.id), token, url: String(v.url ?? ""), expiresAt: String(link.expiresAt ?? ""), session: String(R(rd.cookie).value ?? ""), ckey, redeem: rd };
  };
  // ── ตัวสแกนข้อมูลส่วนบุคคล/เงินในก้อนผล (ทั้งก้อน ไม่ใช่เฉพาะช่องที่รู้จัก) ──
  const MONEY_KEY = /(satang|amount|price|paid|balance|owe|money|baht|vat|commission|refund|deposit|payable|outstanding)/i;
  const CONTACT_KEY = /(phone|tel$|mobile|email|line_?id|address|taxid)/i;
  const DOC_KEY = /(docnumber|doclast4|docno|passport|idcard|nationalid|^dob$|birth|docexpiry)/i;
  const HEALTH_KEY = /(health|medical|allerg|disease|condition|answers)/i;
  const piiFindings = (v: unknown, o: { extraStrings?: string[]; dropDigests?: boolean } = {}): string[] => {
    const out: string[] = [];
    const walk = (x: unknown, path: string, key: string) => {
      if (Array.isArray(x)) { x.forEach((y, i) => walk(y, `${path}[${i}]`, key)); return; }
      if (x !== null && typeof x === "object") { for (const [k, y] of Object.entries(x as Rec)) walk(y, path ? `${path}.${k}` : k, k); return; }
      if (key === "unpaid" && typeof x === "boolean") return;
      if (MONEY_KEY.test(key) && x !== null && typeof x !== "boolean") out.push(`เงิน ${path}=${fmt(x)}`);
      if (CONTACT_KEY.test(key) && x !== null && typeof x !== "boolean") out.push(`ติดต่อ ${path}`);
      if (DOC_KEY.test(key) && x !== null && typeof x !== "boolean") out.push(`เอกสาร ${path}`);
      if (HEALTH_KEY.test(key) && x !== null && typeof x !== "boolean") out.push(`สุขภาพ ${path}`);
      if (typeof x === "number" && Math.abs(x) > 9_999) out.push(`ตัวเลขใหญ่ ${path}=${x}`);
      if (typeof x === "string" && /฿|บาท|THB|\d{1,3}(,\d{3})+(\.\d\d)?/.test(x)) out.push(`ข้อความเงิน ${path}`);
    };
    walk(v, "", "");
    let s = JSON.stringify(v) ?? "";
    if (o.dropDigests) s = s.replace(/[0-9a-f]{64}/g, "#");
    for (const p of [PII.bookerSurname, PII.bookerPhone, PII.bookerPhone.slice(1), PII.bookerPhoneIntl, PII.bookerEmail, PII.taxId, PII.paxSurname, PII.paxPhone, PII.paxPhone.slice(1), PII.docLast4, PII.docFull, PII.health, ...(o.extraStrings ?? [])]) if (p && s.includes(p)) out.push(`มีข้อความ "${p.slice(0, 12)}…"`);
    return out;
  };
  // ── ภาพรวมเงิน (NM): ทุกอย่างที่ a1 ห้ามขยับ ──
  const moneySnap = async (tids: string[]): Promise<Rec> => {
    const one = async (sql: string) => (await q<{ v: unknown }>(sql, [tids]))[0]?.v ?? null;
    return {
      money: await one(`SELECT COALESCE(string_agg(id||'|'||kind||'|'||"amountSatang"||'|'||"vatSatang"||'|'||"passThroughSatang"||'|'||tender||'|'||"postingStatus"||'|'||"idempotencyKey", ',' ORDER BY id), '') AS v FROM "TripMoneyEvent" WHERE "tenantId" = ANY($1::text[])`),
      booking: await one(`SELECT COALESCE(string_agg(id||'|'||status||'|'||"paidSatang"||'|'||"refundedSatang"||'|'||"accountingState"||'|'||COALESCE("travelledAt"::text,'-')||'|'||COALESCE("cancelledAt"::text,'-')||'|'||"grossSatang"||'|'||"netToShopSatang"||'|'||"commissionSatang"||'|'||"vatSatang", ',' ORDER BY id), '') AS v FROM "TripBooking" WHERE "tenantId" = ANY($1::text[])`),
      comm: await one(`SELECT COALESCE(jsonb_agg(to_jsonb(c) - 'updatedAt' ORDER BY c.id), '[]'::jsonb)::text AS v FROM "AgentCommission" c WHERE "tenantId" = ANY($1::text[])`),
      ledger: await one(`SELECT count(*)::text||'|'||COALESCE(sum("amountSatang"),0)::text AS v FROM "AgentLedgerEntry" WHERE "tenantId" = ANY($1::text[])`),
      balance: await one(`SELECT COALESCE(string_agg("agentAccountId"||'|'||"balanceSatang"||'|'||"lastSeq"||'|'||version, ',' ORDER BY "agentAccountId"), '') AS v FROM "AgentBalance" WHERE "tenantId" = ANY($1::text[])`),
      dues: await one(`SELECT COALESCE(string_agg(id||'|'||status||'|'||"paidSatang"||'|'||"amountSatang", ',' ORDER BY id), '') AS v FROM "TripPaymentDue" WHERE "tenantId" = ANY($1::text[])`),
      deps: await one(`SELECT COALESCE(string_agg(id||'|'||status||'|'||sold||'|'||held||'|'||reserved, ',' ORDER BY id), '') AS v FROM "TripDeparture" WHERE "tenantId" = ANY($1::text[])`),
      refunds: await one(`SELECT COALESCE(string_agg(id||'|'||status||'|'||"amountSatang", ',' ORDER BY id), '') AS v FROM "TripRefundRequest" WHERE "tenantId" = ANY($1::text[])`),
      oldCheckin: await one(`SELECT count(*)::text AS v FROM "TripCheckin" WHERE "tenantId" = ANY($1::text[])`),
      outbox: await one(`SELECT count(*)::text AS v FROM "OutboxEvent" WHERE "tenantId" = ANY($1::text[]) AND (type ~ '^trips\\.(booking|payment|money|refund|commission)' OR type ~ '^agency\\.')`),
    };
  };
  const snapDiff = (a: Rec, b: Rec) => Object.keys(a).filter((k) => !isDeepStrictEqual(a[k], b[k]));

  // ═══════════════ PC ตัวควบคุม (เขียวก่อนมีงาน) ═══════════════
  section("PC", "ตัวควบคุม — ข้อสอบจับของผิดได้จริง · ฟิกซ์เจอร์ · ของเดิมโหลดได้");
  await st("PC-1", "[db] ตาราง/คอลัมน์เดิมที่ข้อสอบใช้มีครบ + facade trips / platform trips-book / settings / permissions โหลดได้", async () => {
    for (const [t, cs] of [["TripBooking", ["status", "departureId", "version", "paidSatang", "accountingState"]], ["TripBookingItem", ["qty", "kind", "active"]], ["TripMoneyEvent", ["tender", "kind"]], ["AgentCommission", ["status", "earnedAt", "commissionSatang", "vatSatang"]], ["AgentLedgerEntry", ["amountSatang"]], ["TripRefundRequest", ["status"]], ["TripPassenger", ["docLast4"]], ["ChatRateBucket", ["key"]], ["OpsEvent", ["message"]], ["AuditLog", ["action", "targetId"]], ["OutboxEvent", ["type"]], ["TripVehicleRun", ["departureId"]]] as const)
      for (const c of cs) ok(await hasCol(t, c), `ไม่มี ${t}.${c}`);
    eq([TRI.err, BSI.err, SETI.err, PERMI.err, MCI.err, STI.err].map((x) => x.slice(0, 60)), ["", "", "", "", "", ""], "import");
  });
  await st("PC-2", "[db] positive control ของประตู 'ยังไม่สร้าง': ตารางสมมติ TripQcNoSuch ⇒ hasTable false · TripBooking ⇒ true · ประตูที่ไม่มีของคืนข้อความ 'ยังไม่สร้าง' (ไม่ใช่พัง)", async () => {
    eq([await hasTable("TripQcNoSuch"), await hasTable("TripBooking")], [false, true], "hasTable");
    let msg = ""; try { T("qcNoSuchFunction"); } catch (e) { msg = errMsg(e); } ok(msg.includes(NB), `ประตู: ${msg}`);
    msg = ""; try { await codesC([["TripQcNoSuch", { id: "x" }]]); } catch (e) { msg = errMsg(e); } ok(/ยังไม่มีตาราง/.test(msg), `insert ตารางที่ไม่มี: ${msg}`);
  });
  await st("PC-3", "[db] ฟิกซ์เจอร์: ร้าน A (หน่วย uA · uA2) · ร้าน B · ผู้ใช้ 7 บทบาท · สินค้า 3 · เอเจนซี่ + สมุด 1 แถว · ฉากมาตรฐาน 9 การจองสร้างได้", async () => {
    needFx(); const s = await scene(); eq(Object.keys(s.b).length, 9, "การจองในฉาก");
    eq((await q<Rec>(`SELECT status FROM "TripBooking" WHERE "departureId" = $1 ORDER BY status`, [s.dep.id])).map((r) => r.status), ["CANCELLED", "CONFIRMED", "CONFIRMED", "EXPIRED", "HOLD", "PAID", "PAID", "PART_PAID", "PENDING"], "สถานะ");
  });
  await st("PC-4", "[pure] วอเชอร์ QR ของเดิม: bookVoucherQrPayload ⇒ `<code>.<16>` · verify ร้านเดียวกัน ⇒ code · ร้านอื่น/ปลอม/ตัดท้าย ⇒ null · digest = sha256 hex 64 ตัว", () => {
    const pay = P(BSI, "bookVoucherQrPayload"), ver = P(BSI, "verifyBookVoucherQr");
    const p = String(pay(tA, "TR-QC0001")); ok(/^TR-QC0001\.[A-Za-z0-9_-]{16}$/.test(p), `payload ${p}`);
    eq([ver(tA, p), ver(tB, p), ver(tA, "TR-QC0001.AAAAAAAAAAAAAAAA"), ver(tA, p.slice(0, -1)), ver(tA, 42)], ["TR-QC0001", null, null, null, null], "verify");
    ok(/^[0-9a-f]{64}$/.test(sha256hex(p)), "digest");
  });
  await st("PC-5", "[db] positive control ของ NM: ภาพรวมเงินเท่ากันเมื่อไม่แตะ · แถว TripMoneyEvent ใหม่ 1 แถว ⇒ ต่าง (ช่อง money) · ลบแล้วเท่าเดิม", async () => {
    needFx(); const s = await scene({ only: ["paid2"] });
    const a = await moneySnap([tA]); eq(snapDiff(a, await moneySnap([tA])), [], "ไม่แตะ");
    const id = await insertRow("TripMoneyEvent", { id: rid("me"), tenantId: tA, unitId: uA, bookingId: s.b.paid2?.id, kind: "RECEIVED", amountSatang: 1, vatSatang: 0, passThroughSatang: 0, tender: "CASH", postingStatus: "UNPOSTED", idempotencyKey: `qc:${hex(8)}`, updatedAt: new Date() });
    try { eq(snapDiff(a, await moneySnap([tA])), ["money"], "แถวเงินใหม่"); } finally { await q(`DELETE FROM "TripMoneyEvent" WHERE id = $1`, [id]); }
    await q(`UPDATE "AgentCommission" SET "earnedAt" = now() WHERE "tenantId" = $1`, [tA]);
    const c = await moneySnap([tA]); await q(`UPDATE "AgentCommission" SET "earnedAt" = NULL WHERE "tenantId" = $1`, [tA]);
    eq(snapDiff(a, c), (await q(`SELECT 1 FROM "AgentCommission" WHERE "tenantId" = $1`, [tA])).length ? ["comm"] : [], "คอมฯ");
    eq(snapDiff(a, await moneySnap([tA])), [], "หลังคืน");
  });
  await st("PC-6", "[pure] positive control ของตัวสแกนข้อมูลส่วนบุคคล: VM สมมติที่มีเบอร์/ยอดเงิน/ชื่อเต็ม/สุขภาพ/เลขเอกสาร/ข้อความ ฿ ⇒ จับครบ 6 ชนิด · VM สะอาด ⇒ ว่าง", () => {
    const dirty = { rows: [{ name: `${PII.bookerName} ${PII.bookerSurname}`, contact: { phone: "089-xxx-2345" }, balanceSatang: 505_000, label: "ค้าง ฿5,050", healthNote: "x", passport: "x" }] };
    const f = piiFindings(dirty);
    for (const k of ["เงิน", "ติดต่อ", "สุขภาพ", "เอกสาร", "ข้อความเงิน", "มีข้อความ"]) ok(f.some((x) => x.startsWith(k)), `ไม่จับ ${k}: ${fmt(f)}`);
    eq(piiFindings({ rows: [{ nameShort: "วิชัย ศ.", seats: 2, checkedInPax: 1, docsComplete: false, unpaid: true, voucherDigest: "a".repeat(64), epoch: 0 }] }, { dropDigests: true }), [], "VM สะอาด");
  });
  await st("PC-7", "[db] ตัวยิงพร้อมกันพร้อมจริง: 8 คำขอ pg_sleep(0.4) เสร็จใน < 1.6 วิ (pool ขนาน · ข้อ CC ไม่ใช่ยิงเรียง)", async () => {
    const t0 = Date.now(); await Promise.all(Array.from({ length: 8 }, () => q(`SELECT pg_sleep(0.4)`))); const ms = Date.now() - t0;
    ok(ms < 1_600, `ใช้ ${ms} ms`);
  });
  await st("PC-8", "[pure] ปิดเครือข่ายออกทำงาน (positive control: fetch ไป example.invalid ⇒ 503 + จดไว้) · ตัวจับ console ทำงาน · ตัวดัก unhandledRejection ทำงาน", async () => {
    const r = await fetch("https://example.invalid/qc"); eq(r.status, 503, "fetch");
    ok(BLOCKED.includes("example.invalid"), "ไม่จด"); BLOCKED.splice(BLOCKED.indexOf("example.invalid"), 1);
    const mark = `qcmark${hex(4)}`; await captureConsole(async () => { console.log(`x ${mark}`); console.error({ mark }); });
    ok(CAP.filter((x) => x.includes(mark)).length === 2, "console"); ok(trapOk, "ตัวดัก unhandledRejection");
  });

  // ═══════════════ NB-1…5 = P0 ของเดิม (เขียวตั้งแต่ก่อนสร้าง) ═══════════════
  section("NB", "เพื่อนบ้าน — ของเดิมไม่เปลี่ยน (NB-1…NB-5 = P0 เขียวตั้งแต่ก่อนสร้าง · NB-6… หลังมีงาน)");
  await st("NB-1", "[pure] state.ts คงเดิม (ใบ §8 ห้ามแตะ): 26 แถว · TRAVELLED/NO_SHOW เป็นสถานะจบ · TRAVELLED→PAID ไม่มี (B1 แก้ที่ money.ts ใน a2 ไม่ใช่ที่นี่) · NO_SHOW→TRAVELLED STAFF เท่านั้น", () => {
    const tr = STI.mod?.BOOKING_TRANSITIONS as Rec[] | undefined; const can = P(STI, "canTransitionBooking");
    eq(tr?.length, 26, "จำนวนแถว");
    eq([can("TRAVELLED", "PAID", "STAFF"), can("NO_SHOW", "TRAVELLED", "STAFF"), can("NO_SHOW", "TRAVELLED", "SYSTEM"), can("PAID", "NO_SHOW", "SYSTEM"), can("PAID", "TRAVELLED", "SYSTEM")], [false, true, false, false, true], "transition");
  });
  await st("NB-2", "[pure] TRIP_TENDERS = CASH PROMPTPAY TRANSFER CARD (ไม่มี NONE — MINOR 2: NONE อยู่ใน CHECK ของฐานเท่านั้น)", () => {
    eq([...((MCI.mod?.TRIP_TENDERS as string[]) ?? [])], ["CASH", "PROMPTPAY", "TRANSFER", "CARD"], "TRIP_TENDERS");
  });
  await st("NB-3", "[service] recordTripPayment tender 'NONE' ⇒ VALIDATION · ไม่มีแถวเงินใหม่ (MINOR 2 · ต้องเขียวทั้งก่อน/หลัง migration)", async () => {
    needFx(); const s = await scene({ only: ["conf2"] }); const before = await moneySnap([tA]);
    const r = await call(P(TRI, "recordTripPayment"), ctxOf("oa", s.dep), { bookingId: s.b.conf2?.id, amountSatang: 100_000, tender: "NONE", idempotencyKey: `qcpay${hex(6)}` });
    codeR(r, VALIDATION, "tender NONE"); eq((R(r.details).fields as string[] | undefined) ?? [], ["tender"], "ช่องที่ผิด (ข้อมูลอื่นถูกหมด)");
    eq(snapDiff(before, await moneySnap([tA])), [], "เงิน");
  });
  let NB_BASE: { dep: Dep | null; flat: Record<string, unknown> } = { dep: null, flat: {} };
  let NB_SCENE: Scene | null = null;
  const flatten = (v: unknown, p = "", out: Record<string, unknown> = {}): Record<string, unknown> => {
    if (Array.isArray(v)) v.forEach((x, i) => flatten(x, `${p}[${i}]`, out));
    else if (v !== null && typeof v === "object" && !(v instanceof Date)) for (const [k, x] of Object.entries(v as Rec)) flatten(x, p ? `${p}.${k}` : k, out);
    else out[p] = v instanceof Date ? v.toISOString() : v;
    return out;
  };
  await st("NB-4", "[service] ใบรายชื่อ T1.4 (loadManifestVM) โหลดฉากมาตรฐานได้ · เก็บค่าตั้งต้นไว้เทียบหลังเช็กอิน (NB-6)", async () => {
    needFx(); const s = await scene();
    const r = await call(P(TRI, "loadManifestVM"), { tenantId: tA, actorUserId: USR.oa }, { unitId: uA, departureId: s.dep.id }, { now: ON(s.dep, -HOUR) });
    ok(r.ok === true && asRec(r.vm), `loadManifestVM: ${fmt(r)}`);
    NB_BASE = { dep: s.dep, flat: flatten(r.vm) }; NB_SCENE = s;
    ok(Object.keys(NB_BASE.flat).length > 10, "VM ว่างเกินไป");
  });
  await st("NB-5", "[pure] สิทธิ์เดิมของทัวร์ยังอยู่ครบ (booking.view/create/edit/cancel · payment.record · passenger.view/health · departure.view/status · resource.edit)", () => {
    const isKey = P(PERMI, "isPermissionKey");
    eq(["trips.booking.view", "trips.booking.create", "trips.booking.edit", "trips.booking.cancel", "trips.payment.record", "trips.passenger.view", "trips.passenger.health", "trips.departure.view", "trips.departure.status", "trips.resource.edit"].filter((k) => !isKey(k)), [], "สิทธิ์ที่หาย");
  });

  // ═══════════════ MG migration ═══════════════
  section("MG", "migration ทั้งใบ (§2 + M2 M5 · MINOR 1 8 · ข้อ 6) — เพิ่มอย่างเดียว ยกเว้น CHECK tender");
  const migDirs = () => readdirSync(join(ROOT, "prisma/migrations")).filter((d) => MIG_RE.test(d));
  const needMG = () => { if (migDirs().length === 0) nb("ไม่มีโฟลเดอร์ migration <ts>_trips_t15"); };
  const migSql = () => read(`prisma/migrations/${migDirs()[0]}/migration.sql`);
  const downSql = () => read(`prisma/migrations/${migDirs()[0]}/down.sql`);
  const needTables = async () => { needMG(); for (const t of NEW_TABLES) if (!(await hasTable(t))) nb(`ตาราง ${t} ยังไม่ลงฐาน QC`); };
  await st("MG-1", "[code] โฟลเดอร์ใหม่ 1 ชุด `<ts>_trips_t15` เรียงหลัง 20270206000000_agency_a18 · มี migration.sql + down.sql (ไม่รันอัตโนมัติ)", () => {
    needMG(); const ds = migDirs(); eq(ds.length, 1, `จำนวนโฟลเดอร์ ${fmt(ds)}`);
    ok((ds[0] ?? "") > A18_DIR, `${ds[0]} ไม่เรียงหลัง ${A18_DIR}`);
    ok(migSql().trim(), "migration.sql ว่าง"); ok(downSql().trim(), "ไม่มี down.sql");
  });
  await st("MG-2", "[code] เพิ่มอย่างเดียว: คำสั่ง DROP ที่ยอมได้มีแค่ DROP CONSTRAINT (IF EXISTS) \"TripMoneyEvent_tender_check\" (OQ183) · ไม่มี ALTER COLUMN … TYPE / DROP NOT NULL / RENAME / DELETE / UPDATE ข้อมูล", () => {
    needMG(); const stmts = stripComments(migSql()).split(";").map((s) => s.replace(/\s+/g, " ").trim()).filter(Boolean);
    eq(stmts.filter((s) => /\bDROP\b/i.test(s) && !/DROP CONSTRAINT (IF EXISTS )?"TripMoneyEvent_tender_check"/i.test(s)), [], "DROP นอกข้อยกเว้น");
    eq(stmts.filter((s) => /ALTER COLUMN [^ ]+ (SET DATA )?TYPE|DROP NOT NULL|\bRENAME\b|^DELETE\b|^UPDATE\b|^TRUNCATE\b/i.test(s)), [], "คำสั่งที่แก้ของเดิม");
  });
  const colMap = async (t: string) => new Map((await cols(t, true)).map((c) => [c.column_name, c]));
  await st("MG-3", "[db] ตารางใหม่ 4 ตาราง มีคอลัมน์ครบตามใบ §2 + M2 (TripDepartureClose.noShowFixUntil NOT NULL)", async () => {
    await needTables();
    const need: Record<string, string[]> = {
      TripDepartureClose: ["tenantId", "unitId", "departureId", "closedAt", "closedByKind", "closedById", "planHash", "travelledCount", "noShowCount", "notes", "noShowFixUntil"],
      TripCheckinEvent: ["tenantId", "unitId", "departureId", "bookingId", "kind", "paxCount", "deviceId", "deviceAt", "receivedAt", "actorKind", "actorRef", "eventKey", "result", "reason"],
      TripCrewLink: ["tenantId", "unitId", "departureId", "role", "vehicleRunId", "tokenHash", "expiresAt", "revokedAt", "createdById", "lastUsedAt"],
      TripPickupEvent: ["tenantId", "unitId", "runId", "bookingId", "stage", "etaMin", "eventKey", "actorKind", "actorRef", "at"],
    };
    const miss: string[] = []; for (const [t, cs] of Object.entries(need)) { const m = await colMap(t); for (const c of cs) if (!m.has(c)) miss.push(`${t}.${c}`); }
    eq(miss, [], "คอลัมน์ที่ขาด");
    const cl = await colMap("TripDepartureClose"), ce = await colMap("TripCheckinEvent"), lk = await colMap("TripCrewLink");
    eq([cl.get("noShowFixUntil")?.is_nullable, cl.get("closedById")?.is_nullable, ce.get("deviceAt")?.is_nullable, ce.get("receivedAt")?.is_nullable, lk.get("revokedAt")?.is_nullable, lk.get("vehicleRunId")?.is_nullable, lk.get("tokenHash")?.is_nullable], ["NO", "YES", "YES", "NO", "YES", "YES", "NO"], "nullable");
  });
  await st("MG-4", "[db] คอลัมน์ที่เพิ่มในตารางเดิม: TripBooking checkedInPax/checkinEpoch int NOT NULL DEFAULT 0 · checkinAt NULL · AgentCommission earnedSatang/earnedVatSatang int NULL (M5)", async () => {
    needMG(); const b = await colMap("TripBooking"), c = await colMap("AgentCommission");
    if (!b.has("checkedInPax")) nb("TripBooking.checkedInPax ยังไม่ลงฐาน QC");
    const sh = (m: Map<string, ColRow>, k: string) => { const x = m.get(k); return x ? [x.udt_name, x.is_nullable, (x.column_default ?? "null").replace(/::\w+/g, "")] : null; };
    eq([sh(b, "checkedInPax"), sh(b, "checkinEpoch"), sh(b, "checkinAt")?.slice(1, 2), sh(c, "earnedSatang")?.slice(0, 2), sh(c, "earnedVatSatang")?.slice(0, 2)], [["int4", "NO", "0"], ["int4", "NO", "0"], ["YES"], ["int4", "YES"], ["int4", "YES"]], "ชนิด/ค่าเริ่ม");
  });
  const ckEvBase = (dep: Dep, bookingId: string, o: Rec = {}): Rec => ({ id: rid("ce"), tenantId: dep.tenant, unitId: dep.unit, departureId: dep.id, bookingId, kind: "CHECKIN", paxCount: 1, deviceId: "dqc", receivedAt: new Date(), actorKind: "STAFF", actorRef: USR.oa, eventKey: `qc:${hex(6)}`, result: "APPLIED", ...o });
  await st("MG-5", "[db] CHECK ของ TripCheckinEvent ทำงานจริง: kind/result/actorKind นอกชุด ⇒ 23514 · paxCount −1 ⇒ 23514 · แถวถูก ⇒ ผ่าน · TripBooking.checkedInPax −1 ⇒ 23514", async () => {
    await needTables(); needFx(); const s = await scene({ only: ["paid2"] }); const b = s.b.paid2?.id ?? "";
    const r = await codesC([["TripCheckinEvent", ckEvBase(s.dep, b)], ["TripCheckinEvent", ckEvBase(s.dep, b, { kind: "BOGUS" })], ["TripCheckinEvent", ckEvBase(s.dep, b, { result: "BOGUS" })], ["TripCheckinEvent", ckEvBase(s.dep, b, { actorKind: "BOGUS" })], ["TripCheckinEvent", ckEvBase(s.dep, b, { paxCount: -1 })],
      ...RESULTS.map((x) => ["TripCheckinEvent", ckEvBase(s.dep, b, { result: x })] as [string, Rec]), ["TripCheckinEvent", ckEvBase(s.dep, b, { kind: "UNDO", actorKind: "CREW_LINK", actorRef: "lnk" })],
      [`UPDATE "TripBooking" SET "checkedInPax" = -1 WHERE id = $1`, [b]]]);
    eq(code5(r), ["", "23514", "23514", "23514", "23514", "", "", "", "", "", "", "23514"], "รหัส");
  });
  await st("MG-6", "[db] CHECK ตารางใหม่อื่น: TripDepartureClose.closedByKind ∈ STAFF|SYSTEM · TripCrewLink.role ∈ GUIDE|DRIVER · TripPickupEvent.stage ∈ 5 ค่า — นอกชุด ⇒ 23514", async () => {
    await needTables(); needFx(); const s = await scene({ only: ["paid2"] });
    const close = (o: Rec = {}): Rec => ({ id: rid("cl"), tenantId: tA, unitId: uA, departureId: s.dep.id, closedAt: new Date(), closedByKind: "STAFF", planHash: "h", travelledCount: 0, noShowCount: 0, noShowFixUntil: new Date(), ...o });
    const link = (o: Rec = {}): Rec => ({ id: rid("lk"), tenantId: tA, unitId: uA, departureId: s.dep.id, role: "GUIDE", tokenHash: hex(32), expiresAt: new Date(), createdById: USR.oa, ...o });
    const pick = (o: Rec = {}): Rec => ({ id: rid("pk"), tenantId: tA, unitId: uA, runId: rid("run"), bookingId: s.b.paid2?.id, stage: "EN_ROUTE", eventKey: `qc:${hex(6)}`, actorKind: "CREW_LINK", actorRef: "x", at: new Date(), ...o });
    const r = await codesC([["TripDepartureClose", close({ closedByKind: "SYSTEM", departureId: rid("d") })], ["TripDepartureClose", close({ closedByKind: "BOGUS", departureId: rid("d") })],
      ["TripCrewLink", link({ role: "DRIVER" })], ["TripCrewLink", link({ role: "BOGUS" })],
      ...["EN_ROUTE", "ARRIVED", "PICKED", "NOT_FOUND", "DELAYED"].map((x) => ["TripPickupEvent", pick({ stage: x })] as [string, Rec]), ["TripPickupEvent", pick({ stage: "BOGUS" })]]);
    eq(code5(r), ["", "23514", "", "23514", "", "", "", "", "", "23514"], "รหัส");
  });
  await st("MG-7", "[db] CHECK คอมฯ (M5 + MINOR 1): earned ∈ [0, commission] · earnedVat ∈ [0, vat] · EARNED ⇒ earnedSatang ∧ earnedAt ไม่ว่าง · ค่าสุด 2,147,483,647 ไม่ล้น (cast bigint)", async () => {
    needMG(); if (!(await hasCol("AgentCommission", "earnedVatSatang", true))) nb("AgentCommission.earnedVatSatang ยังไม่ลงฐาน QC"); needFx();
    // ORACLE-EDIT T1.5a1 (ผู้เขียนข้อสอบ รอบตรวจซ้ำ · ยืนยันจากฐาน QC เอง 9 ธ.ค.): ฟิกซ์เจอร์เดิมไม่ใส่ whtSatang ⇒ ทุกแถวชน CHECK เดิม AgentCommission_wht_check
    //   (`whtSatang IS NOT NULL OR whtMode = 'M50_1'` ของ A1.x · whtMode ค่าเริ่ม FLAT) — ไม่ใช่ CHECK ใหม่ · เติม whtSatang: 0 ให้แถวผ่าน CHECK เดิม
    //   และไม่อ่อนลง: ข้อที่ต้องแดงต้องแดงด้วย CHECK ใหม่ของ earned* (ชื่อ constraint มี "earned") ไม่ใช่ CHECK เดิมตัวใด + positive control ว่าไม่มี whtSatang ⇒ wht_check จริง
    const cm = (o: Rec = {}): Rec => ({ id: rid("cm"), tenantId: tA, agentAccountId: ACC, bookingKind: "TRIP", bookingId: rid("b"), bookingUnitId: uA, baseSatang: 700_000, commissionSatang: 105_000, vatSatang: 7_350, whtSatang: 0, settleMode: "NETTED", status: "PENDING", ...o });
    const MAX = 2_147_483_647;
    const r = await codesC([["AgentCommission", cm()], ["AgentCommission", cm({ earnedSatang: 105_000, earnedVatSatang: 7_350 })], ["AgentCommission", cm({ earnedSatang: 105_001 })], ["AgentCommission", cm({ earnedSatang: -1 })],
      ["AgentCommission", cm({ earnedVatSatang: 7_351 })], ["AgentCommission", cm({ earnedVatSatang: -1 })], ["AgentCommission", cm({ status: "EARNED", earnedAt: new Date() })], ["AgentCommission", cm({ status: "EARNED", earnedSatang: 1, earnedAt: null })],
      ["AgentCommission", cm({ status: "EARNED", earnedSatang: 105_000, earnedVatSatang: 0, earnedAt: new Date() })], ["AgentCommission", cm({ commissionSatang: MAX, vatSatang: MAX, earnedSatang: MAX, earnedVatSatang: MAX })],
      ["AgentCommission", { ...cm(), whtSatang: null }]]);
    eq(code5(r), ["", "", "23514", "23514", "23514", "23514", "23514", "23514", "", "", "23514"], "รหัส (earned=105,001 > C ต้องแดงแม้ C+Vc = 112,350 — ความหมาย M5 ไม่รวม VAT)");
    const cons = r.map((x) => x.split(":")[1] ?? "");
    eq([2, 3, 4, 5, 6, 7].map((i) => /earned/i.test(cons[i] ?? "")), [true, true, true, true, true, true], `ต้องแดงด้วย CHECK ใหม่ของ earned* (ไม่ใช่ CHECK เดิม): ${fmt(cons)}`);
    eq([/earnedVat/i.test(cons[4] ?? "") && /earnedVat/i.test(cons[5] ?? ""), !/earnedVat/i.test(cons[2] ?? "") && !/earnedVat/i.test(cons[3] ?? "")], [true, true], `earned vs earnedVat แยก CHECK: ${fmt(cons)}`);
    eq(cons[10], "AgentCommission_wht_check", "positive control: ไม่มี whtSatang ⇒ CHECK เดิม wht_check");
  });
  await st("MG-8", "[db] CHECK tender ขยาย (OQ183): 'NONE' ผ่าน · CASH/PROMPTPAY/TRANSFER/CARD/AGENCY ผ่านเหมือนเดิม · 'BOGUS' ⇒ 23514 · ชื่อ constraint เดิม", async () => {
    needMG(); needFx(); const s = await scene({ only: ["paid2"] });
    const me = (tender: string): Rec => ({ id: rid("me"), tenantId: tA, unitId: uA, bookingId: s.b.paid2?.id, kind: "REVENUE_RECOGNISED", amountSatang: 1, vatSatang: 0, passThroughSatang: 0, tender, postingStatus: "UNPOSTED", idempotencyKey: `qc:${hex(8)}` });
    const r = await codesC(["NONE", "CASH", "PROMPTPAY", "TRANSFER", "CARD", "AGENCY", "BOGUS"].map((t) => ["TripMoneyEvent", me(t)] as [string, Rec]));
    eq(r, ["", "", "", "", "", "", "23514:TripMoneyEvent_tender_check"], "รหัส");
  });
  await st("MG-9", "[db] unique ทำงานจริง: แถวปิดรอบซ้ำ (tenantId, departureId) ⇒ 23505 · เหตุการณ์ (รอบ, actorRef, eventKey) ซ้ำ ⇒ 23505 · คีย์เดียวกันคนละรอบ/คนละผู้กระทำ ⇒ ผ่าน (MINOR 8) · tokenHash ซ้ำ ⇒ 23505 · Pickup eventKey ซ้ำ ⇒ 23505", async () => {
    await needTables(); needFx(); const s = await scene({ only: ["paid2"] }); const s2 = await scene({ only: ["paid2"] }); const b = s.b.paid2?.id ?? "", b2 = s2.b.paid2?.id ?? "";
    const close = (): Rec => ({ id: rid("cl"), tenantId: tA, unitId: uA, departureId: s.dep.id, closedAt: new Date(), closedByKind: "STAFF", planHash: "h", travelledCount: 0, noShowCount: 0, noShowFixUntil: new Date() });
    const K = `ck:dev:${hex(6)}`, H = hex(32), PK = `pk:${hex(6)}`, RUN = rid("run");
    const pick = (): Rec => ({ id: rid("pk"), tenantId: tA, unitId: uA, runId: RUN, bookingId: b, stage: "EN_ROUTE", eventKey: PK, actorKind: "CREW_LINK", actorRef: "x", at: new Date() });
    const link = (): Rec => ({ id: rid("lk"), tenantId: tA, unitId: uA, departureId: s.dep.id, role: "GUIDE", tokenHash: H, expiresAt: new Date(), createdById: USR.oa });
    const r = await codesC([["TripDepartureClose", close()], ["TripDepartureClose", close()],
      ["TripCheckinEvent", ckEvBase(s.dep, b, { eventKey: K })], ["TripCheckinEvent", ckEvBase(s.dep, b, { eventKey: K, paxCount: 2 })], ["TripCheckinEvent", ckEvBase(s2.dep, b2, { eventKey: K })], ["TripCheckinEvent", ckEvBase(s.dep, b, { eventKey: K, actorKind: "CREW_LINK", actorRef: "lnk-other" })],
      ["TripCrewLink", link()], ["TripCrewLink", link()], ["TripPickupEvent", pick()], ["TripPickupEvent", pick()]]);
    eq(code5(r), ["", "23505", "", "23505", "", "", "", "23505", "", "23505"], "รหัส");
  });
  const idx = async (t: string) => q<{ n: string; d: string }>(`SELECT indexname AS n, indexdef AS d FROM pg_indexes WHERE schemaname = current_schema() AND tablename = $1`, [t]);
  const colsOfIdx = (d: string) => (/\(([^)]*)\)/.exec(d)?.[1] ?? "").split(",").map((s) => s.trim().replace(/"/g, "").split(" ")[0] ?? "");
  await st("MG-10", "[db] ดัชนี: Close (tenantId, noShowFixUntil) (M2) · CheckinEvent (bookingId) · (departureId, receivedAt) · ไม่มี unique (tenantId, eventKey) แบบทั้งร้าน (MINOR 8) · CrewLink (departureId)", async () => {
    await needTables();
    const has = (xs: { d: string }[], cs: string[]) => xs.some((x) => isDeepStrictEqual(colsOfIdx(x.d), cs));
    const c = await idx("TripDepartureClose"), e = await idx("TripCheckinEvent"), l = await idx("TripCrewLink");
    ok(has(c, ["tenantId", "noShowFixUntil"]), `Close: ${fmt(c.map((x) => x.d))}`);
    ok(has(e, ["bookingId"]) && has(e, ["departureId", "receivedAt"]), `CheckinEvent: ${fmt(e.map((x) => x.d))}`);
    ok(!e.some((x) => /UNIQUE/i.test(x.d) && isDeepStrictEqual(colsOfIdx(x.d), ["tenantId", "eventKey"])), "มี unique (tenantId, eventKey) ทั้งร้าน");
    ok(l.some((x) => colsOfIdx(x.d)[0] === "departureId" || colsOfIdx(x.d).includes("departureId")), `CrewLink: ${fmt(l.map((x) => x.d))}`);
  });
  await st("MG-11", "[code] down.sql ย้อนครบ: DROP TABLE ทั้ง 4 · DROP COLUMN checkedInPax checkinAt checkinEpoch earnedSatang earnedVatSatang · คืน CHECK tender ชุดเดิม (ไม่มี NONE)", () => {
    needMG(); const d = stripComments(downSql());
    eq(NEW_TABLES.filter((t) => !new RegExp(`DROP\\s+TABLE[^;]*"${t}"`, "i").test(d)), [], "DROP TABLE ที่ขาด");
    eq(["checkedInPax", "checkinAt", "checkinEpoch", "earnedSatang", "earnedVatSatang"].filter((c) => !new RegExp(`DROP\\s+COLUMN[^;]*"${c}"`, "i").test(d)), [], "DROP COLUMN ที่ขาด");
    const add = /ADD\s+CONSTRAINT\s+"TripMoneyEvent_tender_check"\s+CHECK\s*\(([^;]*)\)/i.exec(d)?.[1] ?? "";
    ok(add && !/NONE/.test(add) && ["CASH", "PROMPTPAY", "TRANSFER", "CARD", "AGENCY"].every((t) => add.includes(`'${t}'`)), `CHECK tender ใน down.sql: ${add || "(ไม่มี)"}`);
  });
  await st("MG-12", "[code] schema + ทะเบียน: 4 model ใน trips.prisma · AgentCommission.earnedSatang/earnedVatSatang ใน agency.prisma · core/scope.ts ลง 4 ตาราง = unit · Prisma client มี delegate", async () => {
    needMG(); const tp = read("prisma/schema/trips.prisma"), ap = read("prisma/schema/agency.prisma"), sc = read("src/lib/core/scope.ts");
    eq(NEW_TABLES.filter((t) => !new RegExp(`^model ${t} \\{`, "m").test(tp)), [], "model ที่ขาด");
    ok(/earnedSatang\s+Int\?/.test(ap) && /earnedVatSatang\s+Int\?/.test(ap), "agency.prisma ไม่มี earnedSatang/earnedVatSatang Int?");
    ok(/checkedInPax\s+Int\s+@default\(0\)/.test(tp) && /checkinEpoch\s+Int\s+@default\(0\)/.test(tp), "trips.prisma ไม่มี checkedInPax/checkinEpoch Int @default(0)");
    eq(NEW_TABLES.filter((t) => !new RegExp(`\\b${t}:\\s*unit\\b`).test(sc)), [], "scope.ts ที่ขาด");
    const pr = R(DBI.mod?.prisma); eq(["tripDepartureClose", "tripCheckinEvent", "tripCrewLink", "tripPickupEvent"].filter((d) => typeof R(pr[d]).findMany !== "function"), [], "delegate ที่ขาด (prisma generate)");
  });
  await st("MG-13", "[db] แถวเดิมไม่กระทบ: การจองนอกร้านชั่วคราว checkedInPax = 0 ∧ checkinEpoch = 0 ∧ checkinAt NULL · AgentCommission นอกร้านชั่วคราว earned* NULL · ไม่มีเหตุการณ์/แถวปิด/ลิงก์ของร้านอื่นที่ผูกการจองของร้านชั่วคราว", async () => {
    await needTables(); if (!(await hasCol("TripBooking", "checkinEpoch"))) nb("TripBooking.checkinEpoch");
    const n = async (sql: string) => Number((await q<{ n: number }>(sql, [[tA, tB]]))[0]?.n ?? -1);
    eq([await n(`SELECT count(*)::int AS n FROM "TripBooking" WHERE NOT ("tenantId" = ANY($1::text[])) AND ("checkedInPax" <> 0 OR "checkinEpoch" <> 0 OR "checkinAt" IS NOT NULL) AND "tenantId" NOT IN (SELECT id FROM "Tenant" WHERE slug LIKE 'trips-%')`),
      await n(`SELECT count(*)::int AS n FROM "AgentCommission" WHERE NOT ("tenantId" = ANY($1::text[])) AND ("earnedSatang" IS NOT NULL OR "earnedVatSatang" IS NOT NULL) AND "tenantId" NOT IN (SELECT id FROM "Tenant" WHERE slug LIKE 'trips-%')`),
      await n(`SELECT count(*)::int AS n FROM "TripCheckinEvent" e JOIN "TripBooking" b ON b.id = e."bookingId" WHERE b."tenantId" = ANY($1::text[]) AND e."tenantId" <> b."tenantId"`)], [0, 0, 0], "แถวเดิม (seed)");
    const pre = await q<Rec>(`SELECT (SELECT count(*) FROM "TripBooking" WHERE status IN ('TRAVELLED','NO_SHOW') AND NOT ("tenantId" = ANY($1::text[])))::int AS tn, (SELECT count(*) FROM "TripMoneyEvent" WHERE kind = 'REVENUE_RECOGNISED')::int AS rr, (SELECT count(*) FROM "AgentCommission" WHERE "earnedAt" IS NOT NULL)::int AS ea`, [[tA, tB]]);
    INFO.push(`MG-13 คิวรีตรวจก่อนลง (ฐาน QC · ข้อมูล): ${fmt(pre[0])}`);
  });

  // ═══════════════ PM สิทธิ์ ═══════════════
  section("PM", "สิทธิ์ใหม่ 4 ตัว + ใครทำอะไรได้ · ข้ามร้าน/หน่วย/รอบ ⇒ ปฏิเสธ");
  await st("PM-1", "[pure] สิทธิ์ใหม่ trips.ops.checkin · trips.ops.share · trips.trip.close · trips.booking.fix ลงทะเบียน (isPermissionKey) ในโมดูล trips", () => {
    const isKey = P(PERMI, "isPermissionKey"), modOf = P(PERMI, "moduleOfPermissionKey");
    const miss = NEW_PERMS.filter((k) => !isKey(k)); if (miss.length === NEW_PERMS.length) nb("ยังไม่มีสิทธิ์ใหม่"); eq(miss, [], "สิทธิ์ที่ขาด");
    eq(NEW_PERMS.map((k) => modOf(k)), NEW_PERMS.map(() => "trips"), "โมดูล");
  });
  await st("PM-2", "[pure] ค่าตั้ง trips.ops.crewLinkHours: มีในทะเบียน · ค่าเริ่ม 24 · รับ 24 · ไม่รับ −1 / 1.5 / 'x'", () => {
    let d0: unknown = null; try { d0 = P(SETI, "getDef")("trips.ops.crewLinkHours"); } catch { d0 = null; } const d = asRec(d0); if (!d) nb("ไม่มีคีย์ trips.ops.crewLinkHours");
    const df = R(d?.defaults); eq(df._fallback ?? df.DIVE_SHOP ?? df.DAY_TOUR, 24, "ค่าเริ่ม");
    const sp = (v: unknown) => !!(d?.schema as { safeParse?: (x: unknown) => { success: boolean } } | undefined)?.safeParse?.(v).success;
    eq([sp(24), sp(-1), sp(1.5), sp("x")], [true, false, false, false], "schema");
  });
  await st("PM-3", "[service] เช็กอิน: STAFF ไม่มี trips.ops.checkin ⇒ FORBIDDEN · ไม่มีแถว · การจองไม่ขยับ", async () => {
    await needCK(); const s = await scene({ only: ["paid2"] });
    const r = await rec("s0", s.dep, [ev(s.b.paid2!.id, 2)]); codeR(r, ["FORBIDDEN"], "s0");
    eq([await evCountDep(s.dep.id), (await ckOf(s.b.paid2!.id)).pax], [0, 0], "ไม่เขียน");
  });
  await st("PM-4", "[service] เช็กอิน: STAFF ที่มี trips.ops.checkin (หน่วย *) ⇒ APPLIED · OWNER ⇒ APPLIED", async () => {
    await needCK(); const s = await scene({ only: ["paid2", "conf2"] });
    const k1 = ev(s.b.paid2!.id, 2), k2 = ev(s.b.conf2!.id, 1);
    eq(itemOf(await rec("ck", s.dep, [k1]), String(k1.eventKey)).result, "APPLIED", "ck"); eq(itemOf(await rec("oa", s.dep, [k2]), String(k2.eventKey)).result, "APPLIED", "owner");
  });
  await st("PM-5", "[service] ผู้ใช้ถูกจำกัดหน่วย (unitAccess [uA2]) เรียกด้วยหน่วย uA ⇒ FORBIDDEN|NOT_FOUND ไม่เขียน · เรียกรอบของ uA โดยอ้างหน่วย uA2 ⇒ NOT_FOUND (รอบไม่ใช่ของหน่วยนี้)", async () => {
    await needCK(); const s = await scene({ only: ["paid2"] });
    codeR(await rec("ckU2", s.dep, [ev(s.b.paid2!.id, 2)]), DENY, "หน่วยนอกสิทธิ์");
    codeR(await rec("ckU2", s.dep, [ev(s.b.paid2!.id, 2)], { unit: uA2 }), ["NOT_FOUND"], "รอบของหน่วยอื่น");
    eq([await evCountDep(s.dep.id), (await ckOf(s.b.paid2!.id)).pax], [0, 0], "ไม่เขียน");
  });
  await st("PM-6", "[service] ข้ามร้าน: OWNER ร้าน B เรียกรอบของร้าน A (ctx ร้าน B หน่วย uB) ⇒ NOT_FOUND · ctx ร้าน B อ้างหน่วย uA ⇒ NOT_FOUND|FORBIDDEN · ไม่เขียน", async () => {
    await needCK(); const s = await scene({ only: ["paid2"] });
    codeR(await rec("ob", s.dep, [ev(s.b.paid2!.id, 2)], { tenant: tB, unit: uB }), ["NOT_FOUND"], "รอบร้านอื่น");
    codeR(await rec("ob", s.dep, [ev(s.b.paid2!.id, 2)], { tenant: tB }), DENY, "หน่วยร้านอื่น");
    eq([await evCountDep(s.dep.id), (await ckOf(s.b.paid2!.id)).pax], [0, 0], "ไม่เขียน");
  });
  await st("PM-7", "[service] ยกเลิกเช็กอินต้องมี trips.ops.checkin: s0 ⇒ FORBIDDEN · ค่าคงเดิม · epoch คงเดิม", async () => {
    await needUndo(); const s = await scene({ only: ["paid2"] }); const b = s.b.paid2!.id;
    V(await rec("oa", s.dep, [ev(b, 2)]), "เช็กอิน");
    codeR(await undo("s0", s.dep, { bookingId: b, paxCount: 0, expectedCheckedInPax: 2, eventKey: `un:${hex(6)}x` }), ["FORBIDDEN"], "s0");
    eq([(await ckOf(b)).pax, (await ckOf(b)).epoch], [2, 0], "ไม่ขยับ");
  });
  await st("PM-8", "[service] ออก/เพิกถอนลิงก์ทีมงานต้องมี trips.ops.share: ck (มีแค่ checkin) ⇒ FORBIDDEN · sh ⇒ ออกได้ · ck เพิกถอน ⇒ FORBIDDEN · ckU2 ออกลิงก์รอบของ uA ⇒ FORBIDDEN|NOT_FOUND", async () => {
    await needLK(); const s = await scene({ only: ["paid2"] });
    codeR(await issue("ck", s.dep, { role: "GUIDE" }), ["FORBIDDEN"], "ck ออก");
    const v = V(await issue("sh", s.dep, { role: "GUIDE" }), "sh ออก"); const id = String(R(v.link).id);
    codeR(await call(T("revokeCrewLink"), ctxOf("ck", s.dep), { crewLinkId: id }), ["FORBIDDEN"], "ck เพิกถอน");
    codeR(await issue("ckU2", s.dep, { role: "GUIDE" }), DENY, "ckU2");
    eq(Number((await q<{ n: number }>(`SELECT count(*)::int AS n FROM "TripCrewLink" WHERE "departureId" = $1 AND "revokedAt" IS NULL`, [s.dep.id]))[0]?.n), 1, "ลิงก์ที่ใช้ได้");
  });
  await st("PM-9", "[service] ทางลิงก์: GUIDE ยกเลิกเช็กอินไม่ได้ (ชุดที่มี kind UNDO ⇒ VALIDATION ทั้งคำขอ) · DRIVER เช็กอินไม่ได้ (FORBIDDEN) · ไม่เขียน", async () => {
    await needLK(); const s = await scene({ only: ["paid2"] }); const g = await crewOf(s.dep, "GUIDE");
    const run = await insertRow("TripVehicleRun", { id: rid("run"), tenantId: tA, unitId: uA, departureId: s.dep.id, resourceId: rid("res"), stops: "[]", updatedAt: new Date() });
    const d = await crewOf(s.dep, "DRIVER", { vehicleRunId: run });
    codeR(await submit(SA, g.session, g.ckey, [{ ...ev(s.b.paid2!.id, 0), kind: "UNDO" }], ON(s.dep)), VALIDATION, "GUIDE UNDO");
    codeR(await submit(SA, d.session, d.ckey, [ev(s.b.paid2!.id, 2)], ON(s.dep)), ["FORBIDDEN"], "DRIVER เช็กอิน");
    eq([await evCountDep(s.dep.id), (await ckOf(s.b.paid2!.id)).pax], [0, 0], "ไม่เขียน");
  });

  // ═══════════════ CK เช็กอิน ═══════════════
  section("CK", "เช็กอิน/ยกเลิกเช็กอิน (§4 · SN-4 SN-5 SN-8) — สถานะ · ที่นั่ง · ป้ายค้างชำระ · checkedInPax ตรงกับเหตุการณ์");
  await st("CK-1", "[db] positive control ของค่าคงที่ CK1–CK4: ตั้ง checkedInPax ดิบ = 5 บนการจอง 2 ที่ ⇒ จับ CK1 · คืนแล้วหาย", async () => {
    await needCK(); const s = await scene({ only: ["paid2"] }); const b = s.b.paid2!.id;
    await q(`UPDATE "TripBooking" SET "checkedInPax" = 5, "checkinAt" = now() WHERE id = $1`, [b]);
    try { const f = await invCk([tA]); ok(f.includes(`CK1 ${b}`) && f.includes(`CK3 ${b}`), `ไม่จับ: ${fmt(f)}`); }
    finally { await q(`UPDATE "TripBooking" SET "checkedInPax" = 0, "checkinAt" = NULL WHERE id = $1`, [b]); }
    eq((await invCk([tA])).filter((x) => x.endsWith(b)), [], "หลังคืน");
  });
  await st("CK-2", "[service] ทั้งการจอง: PAID 2 ที่ paxCount 2 ⇒ APPLIED · checkedInPax 2 · checkinAt = เวลาเซิร์ฟเวอร์ (ctx.now) · แถว CHECKIN APPLIED actorKind STAFF actorRef = userId · unpaid false", async () => {
    await needCK(); const s = await scene({ only: ["paid2"] }); const b = s.b.paid2!.id; const now = ON(s.dep); const e = ev(b, 2);
    const it = itemOf(await rec("ck", s.dep, [e], { now }), String(e.eventKey));
    eq([it.result, num(it.checkedInPax), it.unpaid], ["APPLIED", 2, false], "ผล");
    const c = await ckOf(b); eq([c.pax, isoOf(c.at)], [2, now.toISOString()], "การจอง");
    const rows = await evRows(b); eq(rows.map((r) => [r.kind, r.result, num(r.paxCount), r.actorKind, r.actorRef, r.deviceId, r.departureId, r.unitId]), [["CHECKIN", "APPLIED", 2, "STAFF", USR.ck, "devA", s.dep.id, uA]], "แถว");
  });
  await st("CK-3", "[service] รายคน: ขึ้นทีละคน 1 → 2 → 3 (PART_PAID 3 ที่) ⇒ APPLIED ทุกครั้ง · ค่า 3 · checkinAt = เวลาครั้งแรก (ไม่ขยับ)", async () => {
    await needCK(); const s = await scene({ only: ["part3"] }); const b = s.b.part3!.id; const t1 = ON(s.dep, 10 * MIN);
    for (const [i, p] of [1, 2, 3].entries()) { const e = ev(b, p); eq(itemOf(await rec("ck", s.dep, [e], { now: new Date(t1.getTime() + i * MIN) }), String(e.eventKey)).result, "APPLIED", `คน ${p}`); }
    const c = await ckOf(b); eq([c.pax, isoOf(c.at)], [3, t1.toISOString()], "ค่า/เวลาแรก");
  });
  await st("CK-4", "[service] เกินจำนวนคน: paxCount 5 บนการจอง 2 ที่ ⇒ APPLIED แต่ตัดเหลือ 2 · ส่งซ้ำด้วยค่า 9 (คีย์ใหม่) ⇒ NO_EFFECT · ไม่เกินที่นั่งไม่ว่าทางใด", async () => {
    await needCK(); const s = await scene({ only: ["conf2"] }); const b = s.b.conf2!.id;
    const e1 = ev(b, 5), e2 = ev(b, 9);
    const it1 = itemOf(await rec("ck", s.dep, [e1]), String(e1.eventKey)); eq([it1.result, num(it1.checkedInPax)], ["APPLIED", 2], "ตัด");
    eq(itemOf(await rec("ck", s.dep, [e2]), String(e2.eventKey)).result, "NO_EFFECT", "เกินซ้ำ"); eq((await ckOf(b)).pax, 2, "ค่า");
  });
  await st("CK-5", "[service] paxCount 0 / ค่าน้อยกว่าเดิม ⇒ NO_EFFECT (รวมแบบ max · ไม่ลดค่า) · แถวถูกจดเป็น NO_EFFECT", async () => {
    await needCK(); const s = await scene({ only: ["part3"] }); const b = s.b.part3!.id;
    const e0 = ev(b, 0), e2 = ev(b, 2), e1 = ev(b, 1);
    const r = await rec("ck", s.dep, [e0, e2, e1]);
    eq([itemOf(r, String(e0.eventKey)).result, itemOf(r, String(e2.eventKey)).result, itemOf(r, String(e1.eventKey)).result], ["NO_EFFECT", "APPLIED", "NO_EFFECT"], "ผล");
    eq([(await ckOf(b)).pax, (await evRows(b)).map((x) => x.result).sort()], [2, ["APPLIED", "NO_EFFECT", "NO_EFFECT"]], "การจอง/แถว");
  });
  await st("CK-6", "[service] สถานะที่เช็กอินไม่ได้: HOLD · PENDING · CANCELLED · EXPIRED · คำขอคืนเงินค้าง (REQUESTED) ⇒ REJECTED + reason ไม่ว่าง · ข้ออื่นในชุดเดียวกัน (PAID) ยัง APPLIED · ไม่มีการจองใดถูกเช็กอินผิด", async () => {
    await needCK(); const s = await scene(); const bad = ["hold1", "pend1", "canc2", "exp1", "ref2"]; const es = bad.map((k) => ev(s.b[k]!.id, 1)); const good = ev(s.b.paid2!.id, 2);
    const r = await rec("ck", s.dep, [...es, good]); ok(r.ok === true, `คำขอ: ${fmt(r)}`);
    eq(es.map((e) => itemOf(r, String(e.eventKey)).result), bad.map(() => "REJECTED"), "ผลสถานะผิด");
    ok(es.every((e) => typeof itemOf(r, String(e.eventKey)).reason === "string" && String(itemOf(r, String(e.eventKey)).reason).length > 0), "reason ว่าง");
    eq(itemOf(r, String(good.eventKey)).result, "APPLIED", "PAID ในชุดเดียวกัน");
    eq(await Promise.all(bad.map(async (k) => (await ckOf(s.b[k]!.id)).pax)), [0, 0, 0, 0, 0], "checkedInPax ของการจองที่ปฏิเสธ");
  });
  await st("CK-7", "[service] คำขอคืนเงินค้างทุกสถานะเปิด (QUOTED · APPROVED · EXECUTING · FAILED) ⇒ REJECTED · คำขอที่จบแล้ว (REJECTED · WITHDRAWN) ⇒ APPLIED (OQ191/CC :715)", async () => {
    await needCK(); const dep = await mkDep(); const open = ["QUOTED", "APPROVED", "EXECUTING", "FAILED"], done = ["REJECTED", "WITHDRAWN"];
    const bs = await Promise.all([...open, ...done].map((x, i) => mkBooking(dep, `rf${i}`, "PAID", 2, { refund: x }))); const es = bs.map((b) => ev(b.id, 2));
    const r = await rec("ck", dep, es); eq(es.map((e) => itemOf(r, String(e.eventKey)).result), [...open.map(() => "REJECTED"), ...done.map(() => "APPLIED")], "ผล");
  });
  await st("CK-8", "[service] ค้างชำระเช็กอินได้ + ป้าย (OQ191): PART_PAID ⇒ APPLIED unpaid true · CONFIRMED ยังไม่จ่าย ⇒ APPLIED unpaid true · PAID ⇒ unpaid false", async () => {
    await needCK(); const s = await scene({ only: ["paid2", "part3", "conf2"] }); const es = [ev(s.b.part3!.id, 1), ev(s.b.conf2!.id, 1), ev(s.b.paid2!.id, 1)];
    const r = await rec("ck", s.dep, es); eq(es.map((e) => [itemOf(r, String(e.eventKey)).result, itemOf(r, String(e.eventKey)).unpaid]), [["APPLIED", true], ["APPLIED", true], ["APPLIED", false]], "ผล/ป้าย");
  });
  await st("CK-9", "[service] การจองของรอบอื่น (ร้านเดียวกัน) ผ่านพนักงาน ⇒ REJECTED WRONG_DEPARTURE + ผลบอกวันเดินทางของการจองนั้น · การจองไม่ถูกเช็กอิน · การจองไม่มีจริง ⇒ REJECTED", async () => {
    await needCK(); const s = await scene({ only: ["paid2"] }); const o = await scene({ only: ["paid2"], date: "2027-04-17" });
    const e = ev(o.b.paid2!.id, 2), x = ev(rid("nobk"), 1); const r = await rec("ck", s.dep, [e, x]); const it = itemOf(r, String(e.eventKey));
    eq([it.result, it.reason, itemOf(r, String(x.eventKey)).result], ["REJECTED", "WRONG_DEPARTURE", "REJECTED"], "ผล");
    ok(fmt(it).includes("2027-04-17"), `ไม่บอกวันที่: ${fmt(it)}`); eq((await ckOf(o.b.paid2!.id)).pax, 0, "การจองรอบอื่น");
  });
  await st("CK-10", "[service] การจองของร้านอื่น/หน่วยอื่น ⇒ REJECTED · ไม่บอกวันที่/รหัสของร้านอื่น · ไม่มีแถว APPLIED ผูกการจองนั้น", async () => {
    await needCK(); const s = await scene({ only: ["paid2"] }); const ob = await scene({ prod: "B", only: ["paid2"], date: "2027-05-23" }); const ou = await scene({ prod: "A2", only: ["paid2"] });
    const e1 = ev(ob.b.paid2!.id, 2), e2 = ev(ou.b.paid2!.id, 2); const r = await rec("ck", s.dep, [e1, e2]);
    eq([itemOf(r, String(e1.eventKey)).result, itemOf(r, String(e2.eventKey)).result], ["REJECTED", "REJECTED"], "ผล");
    ok(!fmt(itemOf(r, String(e1.eventKey))).includes("2027-05-23") && !fmt(itemOf(r, String(e1.eventKey))).includes(ob.b.paid2!.code), "รั่วข้อมูลร้านอื่น");
    eq([(await ckOf(ob.b.paid2!.id)).pax, (await ckOf(ou.b.paid2!.id)).pax, Number((await q<{ n: number }>(`SELECT count(*)::int AS n FROM "TripCheckinEvent" WHERE "bookingId" = ANY($1::text[]) AND result = 'APPLIED'`, [[ob.b.paid2!.id, ou.b.paid2!.id]]))[0]?.n)], [0, 0, 0], "ไม่เขียน");
  });
  await st("CK-11", "[service] ยกเลิกเช็กอิน (CAS): 3 → 1 expected 3 ⇒ ok · checkedInPax 1 · epoch +1 · แถว UNDO APPLIED paxCount 1 · คีย์ UNDO เดิมส่งซ้ำ ⇒ ไม่เพิ่ม epoch/แถว", async () => {
    await needUndo(); const s = await scene({ only: ["part3"] }); const b = s.b.part3!.id; V(await rec("ck", s.dep, [ev(b, 3)]), "เช็กอิน");
    const key = `un:${STAMP}${hex(4)}`; const u1 = await undo("ck", s.dep, { bookingId: b, paxCount: 1, expectedCheckedInPax: 3, eventKey: key }); V(u1, "undo");
    eq([(await ckOf(b)).pax, (await ckOf(b)).epoch], [1, 1], "หลัง undo");
    const u2 = await undo("ck", s.dep, { bookingId: b, paxCount: 1, expectedCheckedInPax: 3, eventKey: key }); ok(u2.ok === true || STALE.includes(String(u2.code)), `ส่งซ้ำ: ${fmt(u2)}`);
    eq([(await ckOf(b)).epoch, (await evRows(b)).filter((x) => x.kind === "UNDO").map((x) => [x.result, num(x.paxCount)])], [1, [["APPLIED", 1]]], "ไม่ซ้ำ");
  });
  await st("CK-12", "[service] ยกเลิกเช็กอิน CAS ไม่ตรง ⇒ STALE (expected 2 แต่จริง 3) · paxCount ≥ ค่าปัจจุบัน ⇒ ปฏิเสธ · paxCount −1 ⇒ VALIDATION · ไม่ขยับทุกกรณี", async () => {
    await needUndo(); const s = await scene({ only: ["part3"] }); const b = s.b.part3!.id; V(await rec("ck", s.dep, [ev(b, 3)]), "เช็กอิน");
    codeR(await undo("ck", s.dep, { bookingId: b, paxCount: 0, expectedCheckedInPax: 2, eventKey: `un:${hex(6)}a` }), STALE, "CAS");
    const up = await undo("ck", s.dep, { bookingId: b, paxCount: 3, expectedCheckedInPax: 3, eventKey: `un:${hex(6)}b` }); ok(up.ok === false, `paxCount = ปัจจุบัน: ${fmt(up)}`);
    codeR(await undo("ck", s.dep, { bookingId: b, paxCount: -1, expectedCheckedInPax: 3, eventKey: `un:${hex(6)}c` }), VALIDATION, "−1");
    eq([(await ckOf(b)).pax, (await ckOf(b)).epoch, (await evRows(b)).filter((x) => x.kind === "UNDO" && x.result === "APPLIED").length], [3, 0, 0], "ไม่ขยับ");
  });
  await st("CK-13", "[service] หลังปิดรอบ (มีแถว TripDepartureClose): CHECKIN ⇒ LATE_AFTER_CLOSE ไม่เปลี่ยนการจอง · แถวถูกจด result LATE_AFTER_CLOSE (M7 · ให้ร้านเห็นป้าย) · UNDO หลังปิด ⇒ ปฏิเสธ ค่าไม่ขยับ", async () => {
    await needUndo(); await needClose(); const s = await scene({ only: ["paid2", "part3"] }); V(await rec("ck", s.dep, [ev(s.b.part3!.id, 2)]), "ก่อนปิด"); await closeRow(s.dep);
    const e = ev(s.b.paid2!.id, 2); const it = itemOf(await rec("ck", s.dep, [e], { now: ON(s.dep, 10 * HOUR) }), String(e.eventKey));
    eq([it.result, (await ckOf(s.b.paid2!.id)).pax, (await evRows(s.b.paid2!.id)).map((x) => x.result)], ["LATE_AFTER_CLOSE", 0, ["LATE_AFTER_CLOSE"]], "LATE");
    const u = await undo("ck", s.dep, { bookingId: s.b.part3!.id, paxCount: 0, expectedCheckedInPax: 2, eventKey: `un:${hex(6)}l` }, { now: ON(s.dep, 10 * HOUR) });
    ok(u.ok === false, `UNDO หลังปิด: ${fmt(u)}`); eq((await ckOf(s.b.part3!.id)).pax, 2, "ไม่ขยับ");
  });
  await st("CK-14", "[code] ตาราง TripCheckinEvent ต่อท้ายอย่างเดียว: ไม่มี .tripCheckinEvent.update/delete/upsert หรือ UPDATE/DELETE \"TripCheckinEvent\" ใน src/ · ตาราง TripCheckin เดิมไม่ถูกเขียน", async () => {
    await needCK();
    const walk = (d: string): string[] => readdirSync(join(ROOT, d)).flatMap((f) => { const p = `${d}/${f}`; return statSync(join(ROOT, p)).isDirectory() ? walk(p) : /\.tsx?$/.test(f) ? [p] : []; });
    const files = walk("src");
    const bad = files.flatMap((f) => { const s = stripComments(read(f)); return [...s.matchAll(/\.tripCheckinEvent\s*\.\s*(update|updateMany|delete|deleteMany|upsert)\b|(UPDATE|DELETE\s+FROM)\s+"TripCheckinEvent"|\.tripCheckin\s*\.\s*(create|createMany|update|upsert)\b|INSERT\s+INTO\s+"TripCheckin"\s/gi)].map((m) => `${f}: ${m[0]}`); });
    eq(bad, [], "เขียน/แก้เหตุการณ์");
  });

  // ═══════════════ OF ออฟไลน์ / idempotency / ลำดับ ═══════════════
  section("OF", "เหตุการณ์จากคิวออฟไลน์ — idempotency · eventKey ต่อรอบ · สองเครื่อง · ผิดลำดับ · UNDO ไม่ถูกย้อน (epoch) · นาฬิกาเครื่อง · ชุดใหญ่/ผิดรูป");
  await st("OF-1", "[service] ส่งซ้ำ eventKey เดิม (เนื้อหาเดิม) ⇒ DUPLICATE · ไม่มีแถวใหม่ · ค่าเดิม", async () => {
    await needCK(); const s = await scene({ only: ["paid2"] }); const b = s.b.paid2!.id; const e = ev(b, 1);
    V(await rec("ck", s.dep, [e]), "ครั้งแรก"); const it = itemOf(await rec("ck", s.dep, [e]), String(e.eventKey));
    eq([it.result, (await evRows(b)).length, (await ckOf(b)).pax], ["DUPLICATE", 1, 1], "ซ้ำ");
  });
  await st("OF-2", "[service] คีย์เดิมเนื้อหาต่าง (paxCount 1 → 2 / bookingId อื่น) ⇒ DUPLICATE คืนผลเดิม · ไม่เปลี่ยนการจองใด (ใบ §9 I)", async () => {
    await needCK(); const s = await scene({ only: ["paid2", "conf2"] }); const e = ev(s.b.paid2!.id, 1);
    V(await rec("ck", s.dep, [e]), "ครั้งแรก");
    const r = await rec("ck", s.dep, [{ ...e, paxCount: 2 }, { ...e, bookingId: s.b.conf2!.id }]);
    eq(resultsOf(r).map((x) => x.result), ["DUPLICATE", "DUPLICATE"], "ผล");
    eq([(await ckOf(s.b.paid2!.id)).pax, (await ckOf(s.b.conf2!.id)).pax, await evCountDep(s.dep.id)], [1, 0, 1], "ไม่เปลี่ยน");
  });
  await st("OF-3", "[service] eventKey unique ต่อรอบ (MINOR 8): คีย์เดียวกันที่รอบอื่น ⇒ APPLIED ทั้งสองรอบ (ไม่ชนทั้งร้าน)", async () => {
    await needCK(); const s1 = await scene({ only: ["paid2"] }), s2 = await scene({ only: ["paid2"] }); const K = `ck:shared:${STAMP}${hex(4)}`;
    const a = itemOf(await rec("ck", s1.dep, [ev(s1.b.paid2!.id, 2, { key: K })]), K), b = itemOf(await rec("ck", s2.dep, [ev(s2.b.paid2!.id, 2, { key: K })]), K);
    eq([a.result, b.result, (await ckOf(s1.b.paid2!.id)).pax, (await ckOf(s2.b.paid2!.id)).pax], ["APPLIED", "APPLIED", 2, 2], "สองรอบ");
  });
  await st("OF-4", "[service] สองเครื่องคนละคีย์บนการจองเดียวกัน: เครื่อง A ส่ง 1 · เครื่อง B ส่ง 2 · A ส่ง 1 อีก ⇒ ค่า 2 (รวมแบบ max) · ผล APPLIED/APPLIED/NO_EFFECT", async () => {
    await needCK(); const s = await scene({ only: ["part3"] }); const b = s.b.part3!.id; const a1 = ev(b, 1, { dev: "devA" }), b2 = ev(b, 2, { dev: "devB" }), a1b = ev(b, 1, { dev: "devA" });
    const r = [itemOf(await rec("ck", s.dep, [a1]), String(a1.eventKey)), itemOf(await rec("ck", s.dep, [b2]), String(b2.eventKey)), itemOf(await rec("ck", s.dep, [a1b]), String(a1b.eventKey))];
    eq([r.map((x) => x.result), (await ckOf(b)).pax], [["APPLIED", "APPLIED", "NO_EFFECT"], 2], "max");
  });
  await st("OF-5", "[service] เหตุการณ์มาผิดลำดับ (deviceAt ใหม่กว่ามาก่อน): 3 (09:10) มาก่อน 1 (09:00) ⇒ ค่า 3 · ลำดับการมาถึงไม่ทำให้ค่าลด", async () => {
    await needCK(); const s = await scene({ only: ["part3"] }); const b = s.b.part3!.id;
    const late = ev(b, 3, { deviceAt: BKK(s.dep.date, "09:10").toISOString() }), early = ev(b, 1, { deviceAt: BKK(s.dep.date, "09:00").toISOString() });
    V(await rec("ck", s.dep, [late]), "มาก่อน"); eq(itemOf(await rec("ck", s.dep, [early]), String(early.eventKey)).result, "NO_EFFECT", "มาทีหลัง"); eq((await ckOf(b)).pax, 3, "ค่า");
  });
  await st("OF-6", "[service] UNDO ไม่ถูกคิวเก่าย้อน (MINOR 8): เช็กอิน 2 → UNDO เป็น 0 (epoch 1) → คิวออฟไลน์เก่า epoch 0 ส่ง 2 ⇒ NO_EFFECT reason STALE_EPOCH (แถวถูกจด) · ค่า 0 · ส่งใหม่ epoch 1 ⇒ APPLIED", async () => {
    await needUndo(); const s = await scene({ only: ["paid2"] }); const b = s.b.paid2!.id;
    V(await rec("ck", s.dep, [ev(b, 2, { epoch: 0 })]), "เช็กอิน"); V(await undo("ck", s.dep, { bookingId: b, paxCount: 0, expectedCheckedInPax: 2, eventKey: `un:${STAMP}${hex(4)}` }), "undo");
    const old = ev(b, 2, { epoch: 0, dev: "devOff", deviceAt: BKK(s.dep.date, "08:05").toISOString() }); const it = itemOf(await rec("ck", s.dep, [old]), String(old.eventKey));
    eq([it.result, it.reason, (await ckOf(b)).pax], ["NO_EFFECT", "STALE_EPOCH", 0], "คิวเก่า");
    eq((await evRows(b)).filter((x) => x.eventKey === old.eventKey).map((x) => [x.result, x.reason]), [["NO_EFFECT", "STALE_EPOCH"]], "แถว");
    const fresh = ev(b, 1, { epoch: 1 }); eq([itemOf(await rec("ck", s.dep, [fresh]), String(fresh.eventKey)).result, (await ckOf(b)).pax], ["APPLIED", 1], "epoch ปัจจุบัน");
  });
  await st("OF-7", "[service] epoch ปลอม (มากกว่าปัจจุบัน) ⇒ ไม่ APPLIED (REJECTED|NO_EFFECT) · ค่าไม่ขยับ — กันเครื่องข้าม UNDO ด้วยการเดา epoch", async () => {
    await needUndo(); const s = await scene({ only: ["paid2"] }); const b = s.b.paid2!.id; const e = ev(b, 2, { epoch: 7 });
    const it = itemOf(await rec("ck", s.dep, [e]), String(e.eventKey)); ok(["REJECTED", "NO_EFFECT"].includes(String(it.result)), `epoch 7: ${fmt(it)}`); eq((await ckOf(b)).pax, 0, "ค่า");
  });
  await st("OF-8", "[service] นาฬิกาเครื่องปลอม: deviceAt ปี 2099 / ปี 2000 ⇒ ผลเหมือนไม่มี deviceAt · receivedAt = นาฬิกาเซิร์ฟเวอร์ (ctx.now) ไม่ใช่ deviceAt · checkinAt = ctx.now", async () => {
    await needCK(); const s = await scene({ only: ["paid2", "part3"] }); const now = ON(s.dep, 45 * MIN);
    const f = ev(s.b.paid2!.id, 2, { deviceAt: "2099-01-01T00:00:00.000Z" }), p = ev(s.b.part3!.id, 1, { deviceAt: "2000-01-01T00:00:00.000Z" });
    const r = await rec("ck", s.dep, [f, p], { now }); eq([itemOf(r, String(f.eventKey)).result, itemOf(r, String(p.eventKey)).result], ["APPLIED", "APPLIED"], "ผล");
    const rows = [...(await evRows(s.b.paid2!.id)), ...(await evRows(s.b.part3!.id))];
    eq(rows.map((x) => isoOf(x.receivedAt)), [now.toISOString(), now.toISOString()], "receivedAt");
    eq(isoOf((await ckOf(s.b.paid2!.id)).at), now.toISOString(), "checkinAt");
  });
  await st("OF-9", "[service] ชุดใหญ่: 200 เหตุการณ์ (4 การจอง · คีย์ไม่ซ้ำ) ⇒ ok · 200 แถว · ค่าตรงกับ max · < 60 วิ — 201 เหตุการณ์ ⇒ VALIDATION ทั้งคำขอ ไม่มีแถว", async () => {
    await needCK(); const s = await scene({ only: ["paid2", "part3", "conf2", "agt2"] }); const ks = ["paid2", "part3", "conf2", "agt2"];
    const evs = Array.from({ length: 200 }, (_, i) => ev(s.b[ks[i % 4] as string]!.id, (i % 3) + 1, { dev: `dev${i % 5}` }));
    const t0 = Date.now(); const r = await withTimer(rec("ck", s.dep, evs), 90_000, "200 เหตุการณ์"); const ms = Date.now() - t0;
    ok(r.ok === true && resultsOf(r).length === 200, `200: ${fmt(r).slice(0, 200)}`); ok(ms < 60_000, `${ms} ms`);
    eq([await evCountDep(s.dep.id), ...(await Promise.all(ks.map(async (k) => (await ckOf(s.b[k]!.id)).pax)))], [200, 2, 3, 2, 2], "แถว/ค่า");
    const s2 = await scene({ only: ["paid2"] }); codeR(await rec("ck", s2.dep, Array.from({ length: 201 }, () => ev(s2.b.paid2!.id, 1))), VALIDATION, "201");
    eq(await evCountDep(s2.dep.id), 0, "201 ไม่เขียน");
  });
  await st("OF-10", "[service] ชุดผิดรูป ⇒ VALIDATION ทั้งคำขอ ไม่มีแถว แม้ข้ออื่นถูก: paxCount −1 · paxCount 1.5 · eventKey มีช่องว่าง/ยาว 121/สั้น 7 · ช่องแปลก (strict) · deviceAt ไม่ใช่วันที่ · epoch −1 · ไม่มีทั้ง bookingId และ qr · events ไม่ใช่อาร์เรย์", async () => {
    await needCK(); const s = await scene({ only: ["paid2"] }); const b = s.b.paid2!.id; const good = () => ev(b, 1);
    const bads: [string, unknown][] = [["pax −1", [good(), { ...good(), paxCount: -1 }]], ["pax 1.5", [good(), { ...good(), paxCount: 1.5 }]], ["คีย์ช่องว่าง", [good(), { ...good(), eventKey: "ck dev 1234" }]], ["คีย์ 121", [good(), { ...good(), eventKey: "k".repeat(121) }]], ["คีย์ 7", [good(), { ...good(), eventKey: "ck:1234" }]],
      ["ช่องแปลก", [good(), { ...good(), amountSatang: 1 }]], ["deviceAt", [good(), { ...good(), deviceAt: "เมื่อวาน" }]], ["epoch −1", [good(), { ...good(), epoch: -1 }]], ["ไม่มีเป้า", [good(), { eventKey: `ck:x:${hex(5)}`, paxCount: 1, deviceId: "d", epoch: 0 }]], ["ไม่ใช่อาร์เรย์", { a: good() }]];
    const out: string[] = [];
    for (const [n, events] of bads) { const r = await call(T("recordCheckinEvents"), ctxOf("ck", s.dep), { departureId: s.dep.id, events }); if (!(r.ok === false && VALIDATION.includes(String(r.code)))) out.push(`${n}: ${fmt(r).slice(0, 100)}`); }
    eq(out, [], "ไม่ปฏิเสธทั้งคำขอ"); eq([await evCountDep(s.dep.id), (await ckOf(b)).pax], [0, 0], "ไม่เขียน");
  });

  // ═══════════════ CC ยิงพร้อมกัน ═══════════════
  section("CC", "ยิงพร้อมกันจริง (≥ 8 คำขอ) — ไม่เกินที่นั่ง · ไม่มีแถวซ้ำ · ไม่มี deadlock");
  await st("CC-1", "[service] 10 คำขอพร้อมกัน คีย์ต่างกัน บนการจอง 3 ที่ (paxCount 1,2,3,2,1,3,2,1,5,0) ⇒ ทุกคำขอ ok · ค่า 3 · APPLIED ≤ 3 · 10 แถว · ค่าคงที่ CK1–CK4 ผ่าน", async () => {
    await needCK(); const s = await scene({ only: ["part3"] }); const b = s.b.part3!.id; const ps = [1, 2, 3, 2, 1, 3, 2, 1, 5, 0];
    const rs = await withTimer(Promise.all(ps.map((p, i) => rec("ck", s.dep, [ev(b, p, { dev: `cc${i}` })]))), 90_000, "CC-1");
    eq(rs.filter((r) => r.ok !== true).map((r) => fmt(r).slice(0, 80)), [], "คำขอล้ม");
    const rows = await evRows(b); eq([(await ckOf(b)).pax, rows.length], [3, 10], "ค่า/แถว");
    ok(rows.filter((x) => x.result === "APPLIED").length <= 3, `APPLIED ${rows.filter((x) => x.result === "APPLIED").length}`);
    eq((await invCk([tA])).filter((x) => x.endsWith(b)), [], "ค่าคงที่");
  });
  await st("CC-2", "[service] 8 คำขอพร้อมกัน eventKey เดียวกัน ⇒ ทุกคำขอ ok · APPLIED 1 · DUPLICATE 7 · 1 แถว · ไม่มี BUSY/THROW", async () => {
    await needCK(); const s = await scene({ only: ["paid2"] }); const b = s.b.paid2!.id; const e = ev(b, 2);
    const rs = await withTimer(Promise.all(Array.from({ length: 8 }, () => rec("ck", s.dep, [e]))), 90_000, "CC-2");
    eq(rs.filter((r) => r.ok !== true).map((r) => fmt(r).slice(0, 80)), [], "คำขอล้ม");
    eq(rs.map((r) => itemOf(r, String(e.eventKey)).result).sort(), ["APPLIED", ...Array(7).fill("DUPLICATE")], "ผล");
    eq([(await evRows(b)).length, (await ckOf(b)).pax], [1, 2], "แถว/ค่า");
  });
  await st("CC-3", "[service] 12 คำขอพร้อมกัน แต่ละคำขอมีเหตุการณ์ของ 3 การจองในลำดับสลับกัน (ABC/CBA/BAC…) ⇒ ไม่มี 40P01/THROW · ทุกคำขอ ok · ค่าแต่ละการจอง = max ที่ส่ง", async () => {
    await needCK(); const s = await scene({ only: ["paid2", "part3", "conf2"] }); const B = [s.b.paid2!, s.b.part3!, s.b.conf2!];
    const orders = [[0, 1, 2], [2, 1, 0], [1, 0, 2], [2, 0, 1], [0, 2, 1], [1, 2, 0]];
    const rs = await withTimer(Promise.all(Array.from({ length: 12 }, (_, i) => rec("ck", s.dep, (orders[i % 6] as number[]).map((j) => ev(B[j]!.id, 1 + ((i + j) % 3), { dev: `cc3${i}` }))))), 120_000, "CC-3");
    eq(rs.filter((r) => isDeadlock(r)).length, 0, "deadlock"); eq(rs.filter((r) => r.ok !== true).map((r) => fmt(r).slice(0, 80)), [], "คำขอล้ม");
    eq(await Promise.all(B.map(async (x) => (await ckOf(x.id)).pax)), [2, 3, 2], "ค่า");
  });
  await st("CC-4", "[service] ยกเลิกเช็กอินพร้อมกัน 8 คำขอ expected เดียวกัน (3 → 0 · คีย์ต่างกัน) ⇒ สำเร็จ 1 · ที่เหลือ STALE · epoch +1 ครั้งเดียว · แถว UNDO APPLIED 1", async () => {
    await needUndo(); const s = await scene({ only: ["part3"] }); const b = s.b.part3!.id; V(await rec("ck", s.dep, [ev(b, 3)]), "เช็กอิน");
    const rs = await withTimer(Promise.all(Array.from({ length: 8 }, (_, i) => undo("ck", s.dep, { bookingId: b, paxCount: 0, expectedCheckedInPax: 3, eventKey: `un:cc4:${STAMP}${i}` }))), 90_000, "CC-4");
    eq([rs.filter((r) => r.ok === true).length, rs.filter((r) => r.ok === false && STALE.includes(String(r.code))).length], [1, 7], "ผล");
    eq([(await ckOf(b)).pax, (await ckOf(b)).epoch, (await evRows(b)).filter((x) => x.kind === "UNDO" && x.result === "APPLIED").length], [0, 1, 1], "การจอง");
  });
  await st("CC-5", "[service] เช็กอิน ∥ ยกเลิกเช็กอิน (5 CHECKIN epoch 0 + 3 UNDO → 0 พร้อมกัน) ⇒ ไม่มีคำขอ THROW · ค่าคงที่ CK1–CK4 ผ่าน · มี UNDO สำเร็จ ⇒ ค่า 0 และ epoch = จำนวน UNDO สำเร็จ (CHECKIN epoch 0 ที่มาหลังเป็น STALE_EPOCH)", async () => {
    await needUndo(); const s = await scene({ only: ["part3"] }); const b = s.b.part3!.id; V(await rec("ck", s.dep, [ev(b, 2)]), "เช็กอิน");
    const ps = await withTimer(Promise.all([...Array.from({ length: 5 }, (_, i) => rec("ck", s.dep, [ev(b, 3, { epoch: 0, dev: `cc5${i}` })])), ...Array.from({ length: 3 }, (_, i) => undo("ck", s.dep, { bookingId: b, paxCount: 0, expectedCheckedInPax: i === 0 ? 2 : 3, eventKey: `un:cc5:${STAMP}${i}` }))]), 90_000, "CC-5");
    eq(ps.filter((r) => r.ok === "THROW" || isDeadlock(r)).map((r) => fmt(r).slice(0, 80)), [], "THROW");
    eq((await invCk([tA])).filter((x) => x.endsWith(b)), [], "ค่าคงที่");
    const c = await ckOf(b); const rows = await evRows(b); const undone = rows.filter((x) => x.kind === "UNDO" && x.result === "APPLIED");
    // CHECKIN ทุกตัวส่ง epoch 0 และ UNDO ทุกตัวไปที่ 0 ⇒ ถ้ามี UNDO สำเร็จ CHECKIN ที่มาหลังต้องเป็น STALE_EPOCH ⇒ ค่าสุดท้ายต้องเป็น 0 · epoch = จำนวน UNDO ที่สำเร็จ
    if (undone.length) eq([c.pax, c.epoch], [0, undone.length], "หลัง UNDO สำเร็จ CHECKIN epoch 0 ต้องไม่ย้อนค่า");
    else eq(c.pax, 3, "ไม่มี UNDO สำเร็จ ⇒ max");
  });

  // ═══════════════ LK ลิงก์ทีมงาน ═══════════════
  section("LK", "ลิงก์ทีมงาน (§5 · MINOR 9 12 · M7) — โทเค็น · hash · หมดอายุ · เพิกถอน · ผูกรอบ/ร้าน/บทบาท · จำกัดอัตรา · ไม่อยู่ใน path/log · ข้อมูลที่ผู้ถือลิงก์เห็น");
  await st("LK-1", "[service] ออกลิงก์ GUIDE: โทเค็น base64url ถอดได้ ≥ 16 ไบต์ (≥ 128 บิต · MINOR 9 แนะนำ 32) · 20 ลิงก์โทเค็นไม่ซ้ำ · ในฐานเก็บ tokenHash = sha256(token) (hex หรือ base64url) · ไม่มีโทเค็นดิบในคอลัมน์ใด", async () => {
    await needLK(); const s = await scene({ only: ["paid2"] }); const toks: string[] = [];
    for (let i = 0; i < 20; i++) { const v = V(await issue("oa", s.dep, { role: "GUIDE" }), `ออก ${i}`); toks.push(String(v.token)); }
    eq(new Set(toks).size, 20, "ไม่ซ้ำ"); ok(toks.every((t) => /^[A-Za-z0-9_-]+$/.test(t) && Buffer.from(t, "base64url").length >= 16), `ความยาว ${toks[0]?.length}`);
    if (Buffer.from(toks[0] ?? "", "base64url").length < 32) INFO.push(`LK-1 โทเค็น ${Buffer.from(toks[0] ?? "", "base64url").length} ไบต์ (< 32 ที่ MINOR 9 แนะนำ)`);
    const rows = await q<Rec>(`SELECT * FROM "TripCrewLink" WHERE "departureId" = $1`, [s.dep.id]); eq(rows.length, 20, "แถว");
    const hashes = new Set(rows.map((r) => String(r.tokenHash)));
    eq(toks.filter((t) => !hashes.has(sha256hex(t)) && !hashes.has(createHash("sha256").update(t).digest("base64url"))), [], "tokenHash ไม่ใช่ sha256(token)");
    ok(!toks.some((t) => JSON.stringify(rows).includes(t)), "มีโทเค็นดิบในแถว");
  });
  await st("LK-2", "[service] URL ของลิงก์ (SN-7): โทเค็นอยู่ใน fragment เท่านั้น — ไม่อยู่ใน pathname/query · มี /crew/<shop> · ไม่มี route [token] ใต้ src/app", async () => {
    await needLK(); const s = await scene({ only: ["paid2"] }); const v = V(await issue("oa", s.dep, { role: "GUIDE" }), "ออก"); const t = String(v.token);
    const u = new URL(String(v.url), "https://qc.invalid"); ok(!u.pathname.includes(t) && !u.search.includes(t) && u.hash.includes(t), `url ${String(v.url).replace(t, "<token>")}`);
    ok(u.pathname.includes(`/crew/${SA}`), `pathname ${u.pathname}`);
    const walk = (d: string): string[] => existsSync(join(ROOT, d)) ? readdirSync(join(ROOT, d)).flatMap((f) => { const p = `${d}/${f}`; return statSync(join(ROOT, p)).isDirectory() ? [p, ...walk(p)] : []; }) : [];
    eq(walk("src/app").filter((d) => /crew/i.test(d) && /\[(token|t|code|key)\]/i.test(d)), [], "route ที่มีโทเค็นใน path");
  });
  await st("LK-3", "[service] แลกโทเค็น (MINOR 9): ok · คุกกี้ httpOnly path /crew/<shop> หมดไม่เกิน expiresAt ของลิงก์ · Referrer-Policy no-referrer · Cache-Control no-store · location ไม่มีโทเค็น", async () => {
    await needLK(); const s = await scene({ only: ["paid2"] }); const c = await crewOf(s.dep); const rd = c.redeem; const ck = R(rd.cookie); const h = Object.fromEntries(Object.entries(R(rd.headers)).map(([k, v]) => [k.toLowerCase(), String(v)]));
    eq([ck.httpOnly, ck.path, h["referrer-policy"], /no-store/.test(h["cache-control"] ?? "")], [true, `/crew/${SA}`, "no-referrer", true], "คุกกี้/หัว");
    const exp = ck.expires ? new Date(String(ck.expires)).getTime() : new Date(s.dep.startsAt.getTime() - HOUR).getTime() + Number(ck.maxAge ?? 0) * 1000;
    ok(exp <= new Date(c.expiresAt).getTime() + MIN, `คุกกี้อยู่เกินลิงก์ ${new Date(exp).toISOString()} > ${c.expiresAt}`);
    ok(typeof rd.location === "string" && !String(rd.location).includes(c.token), `location ${String(rd.location).replace(c.token, "<token>")}`);
    ok(c.session.length >= 22, "session สั้น");
  });
  await st("LK-4", "[service] หมดอายุ = endsAt + crewLinkHours (ค่าเริ่ม 24 · ตั้ง 6 ที่หน่วย ⇒ +6) · พ้นเวลา ⇒ แลก/รายชื่อ/ส่ง ⇒ LINK_GONE|UNAUTHORIZED · ไม่มีแถวเหตุการณ์", async () => {
    await needLK(); const s = await scene({ only: ["paid2"] });
    const c = await crewOf(s.dep); eq(new Date(c.expiresAt).toISOString(), new Date(s.dep.endsAt.getTime() + 24 * HOUR).toISOString(), "ค่าเริ่ม 24");
    const late = new Date(s.dep.endsAt.getTime() + 24 * HOUR + MIN);
    codeR(await redeem(SA, c.token, clientKey(), late), CREW_DEAD, "แลกหลังหมด"); codeR(await roster(SA, c.session, c.ckey, late), CREW_DEAD, "รายชื่อหลังหมด"); codeR(await submit(SA, c.session, c.ckey, [ev(s.b.paid2!.id, 2)], late), CREW_DEAD, "ส่งหลังหมด");
    eq(await evCountDep(s.dep.id), 0, "ไม่เขียน");
    const setS = S("setSettings"); const r = R(await setS({ role: "OWNER", unitAccess: ["*"], permissions: {}, userId: USR.oa }, { tenantId: tA }, [{ key: "trips.ops.crewLinkHours", scope: "UNIT", scopeId: uA, value: 6 }], { ackLegalWarn: true }));
    ok(r.ok === true, `ตั้งค่า 6: ${fmt(r)}`);
    try { const s2 = await scene({ only: ["paid2"] }); const v = V(await issue("oa", s2.dep, { role: "GUIDE" }), "ออก (6 ชม.)"); eq(new Date(String(R(v.link).expiresAt)).toISOString(), new Date(s2.dep.endsAt.getTime() + 6 * HOUR).toISOString(), "+6"); }
    finally { await setS({ role: "OWNER", unitAccess: ["*"], permissions: {}, userId: USR.oa }, { tenantId: tA }, [{ key: "trips.ops.crewLinkHours", scope: "UNIT", scopeId: uA, value: 24 }], { ackLegalWarn: true }); }
  });
  await st("LK-5", "[service] เพิกถอนมีผลทันที: session ที่แลกไว้แล้ว ⇒ รายชื่อ/ส่ง LINK_GONE|UNAUTHORIZED ในคำขอถัดไป · แลกโทเค็นเดิมใหม่ไม่ได้ · ไม่มีแถว · revokedAt ถูกตั้ง", async () => {
    await needLK(); const s = await scene({ only: ["paid2"] }); const c = await crewOf(s.dep);
    V(await roster(SA, c.session, c.ckey, ON(s.dep)), "ก่อนเพิกถอน"); V(await call(T("revokeCrewLink"), ctxOf("sh", s.dep), { crewLinkId: c.linkId }), "เพิกถอน");
    codeR(await roster(SA, c.session, c.ckey, ON(s.dep)), CREW_DEAD, "รายชื่อ"); codeR(await submit(SA, c.session, c.ckey, [ev(s.b.paid2!.id, 2)], ON(s.dep)), CREW_DEAD, "ส่ง"); codeR(await redeem(SA, c.token, clientKey(), ON(s.dep)), CREW_DEAD, "แลกใหม่");
    eq([await evCountDep(s.dep.id), (await q<Rec>(`SELECT "revokedAt" FROM "TripCrewLink" WHERE id = $1`, [c.linkId]))[0]?.revokedAt !== null], [0, true], "ไม่เขียน/revokedAt");
  });
  await st("LK-6", "[service] ผูกร้าน: แลกโทเค็นของร้าน A ด้วย shop ร้าน B ⇒ UNAUTHORIZED|LINK_GONE · session ร้าน A ใช้กับ shop B ไม่ได้ · โทเค็นสุ่ม/ว่าง/ยาวผิด ⇒ UNAUTHORIZED ไม่ throw", async () => {
    await needLK(); const s = await scene({ only: ["paid2"] }); const v = V(await issue("oa", s.dep, { role: "GUIDE" }), "ออก"); const tok = String(v.token);
    codeR(await redeem(SB, tok, clientKey(), ON(s.dep, -HOUR)), CREW_DEAD, "shop B");
    const c = await crewOf(s.dep); codeR(await roster(SB, c.session, c.ckey, ON(s.dep)), CREW_DEAD, "session ข้ามร้าน");
    for (const t of [randomBytes(32).toString("base64url"), "", "x".repeat(5000), "../../etc"]) codeR(await redeem(SA, t, clientKey(), ON(s.dep, -HOUR)), [...CREW_DEAD, ...VALIDATION], `โทเค็น ${t.slice(0, 8)}`);
  });
  await st("LK-7", "[service] ผูกรอบ: ผู้ถือลิงก์ส่งการจองของรอบอื่น (ร้านเดียวกัน) ⇒ REJECTED NOT_THIS_TRIP ไม่บอกวันที่/รหัสของการจองนั้น (MINOR 9) · การจองไม่ถูกเช็กอิน · รายชื่อไม่มีการจองของรอบอื่น", async () => {
    await needLK(); const s = await scene({ only: ["paid2"] }); const o = await scene({ only: ["paid2"], date: "2027-04-21" }); const c = await crewOf(s.dep);
    const e = ev(o.b.paid2!.id, 2); const it = itemOf(await submit(SA, c.session, c.ckey, [e], ON(s.dep)), String(e.eventKey));
    eq([it.result, it.reason, (await ckOf(o.b.paid2!.id)).pax], ["REJECTED", "NOT_THIS_TRIP", 0], "ผล");
    const txt = fmt(it); ok(!txt.includes("2027-04-21") && !/21\/0?4|21 เม\.ย/.test(txt) && !txt.includes(o.b.paid2!.code), `รั่ว: ${txt}`);
    const vm = R(V(await roster(SA, c.session, c.ckey, ON(s.dep)), "รายชื่อ").vm); ok(!JSON.stringify(vm).includes(o.b.paid2!.code) && !JSON.stringify(vm).includes(o.b.paid2!.id), "รายชื่อมีการจองรอบอื่น");
  });
  await st("LK-8", "[service] ผู้ถือลิงก์เช็กอินได้: APPLIED · แถว actorKind CREW_LINK actorRef = crewLinkId (ไม่ใช่โทเค็น/session) · lastUsedAt ถูกตั้ง · audit ฝั่งลิงก์ต้องมี (แลก · มติรอบ 5 MN-1) และใช้ actorType SYSTEM + crewLinkId ไม่มีโทเค็น (MINOR 12)", async () => {
    await needLK(); const s = await scene({ only: ["paid2"] }); const c = await crewOf(s.dep); const e = ev(s.b.paid2!.id, 2, { dev: "guide1" });
    eq(itemOf(await submit(SA, c.session, c.ckey, [e], ON(s.dep)), String(e.eventKey)).result, "APPLIED", "ผล");
    eq((await evRows(s.b.paid2!.id)).map((x) => [x.actorKind, x.actorRef]), [["CREW_LINK", c.linkId]], "ผู้กระทำ");
    ok((await q<Rec>(`SELECT "lastUsedAt" FROM "TripCrewLink" WHERE id = $1`, [c.linkId]))[0]?.lastUsedAt, "lastUsedAt");
    // ORACLE-EDIT T1.5a1 รอบตรวจซ้ำ (มติรอบ 5 MN-1 · MINOR 12): เดิมผ่านเพราะไม่มีแถว audit ฝั่งลิงก์ให้ตรวจ ⇒ ต้องมีแถวฝั่งลิงก์ (อย่างน้อยการแลก) และทุกแถวที่ไม่ใช่ของผู้ออก/เพิกถอน (USER) = actorType SYSTEM อ้าง crewLinkId · ไม่มีโทเค็น/คุกกี้
    const au = await q<Rec>(`SELECT "actorType"::text AS t, "actorId", action, "targetId", "before", "after" FROM "AuditLog" WHERE "tenantId" = $1 AND ("after"::text LIKE $2 OR "before"::text LIKE $2 OR "targetId" = $3 OR "actorId" = $3) AND "actorId" IS DISTINCT FROM $4`, [tA, `%${c.linkId}%`, c.linkId, USR.oa]);
    ok(au.length >= 1, "ไม่มีแถว audit ฝั่งลิงก์ (แลกลิงก์ · MN-1)");
    eq(au.filter((a) => a.t !== "SYSTEM").map((a) => `${a.t}:${a.action}`), [], "audit ฝั่งลิงก์ actorType");
    const auTxt = JSON.stringify(au); eq([c.token, c.session].filter((x) => auTxt.includes(x)).length, 0, "audit มีโทเค็น/คุกกี้");
  });
  await st("LK-9", "[service] หลังปิดรอบ ลิงก์ที่ยังไม่หมดอายุส่งได้ ⇒ LATE_AFTER_CLOSE (ไม่ใช่ 401/410 · M7) · การจองไม่ขยับ · แถวถูกจด", async () => {
    await needLK(); await needClose(); const s = await scene({ only: ["paid2"] }); const c = await crewOf(s.dep); await closeRow(s.dep);
    const e = ev(s.b.paid2!.id, 2); const r = await submit(SA, c.session, c.ckey, [e], ON(s.dep, 11 * HOUR));
    eq([itemOf(r, String(e.eventKey)).result, (await ckOf(s.b.paid2!.id)).pax, (await evRows(s.b.paid2!.id)).map((x) => x.result)], ["LATE_AFTER_CLOSE", 0, ["LATE_AFTER_CLOSE"]], "LATE");
  });
  await st("LK-10", "[service] สิ่งที่ผู้ถือลิงก์เห็น (รายชื่อ VM ทั้งก้อน): ไม่มียอดเงิน/ตัวเลขเงิน/ข้อความ ฿ · ไม่มีเบอร์/อีเมล/เลขภาษี · ไม่มีเลขเอกสาร/วันเกิด · ไม่มีข้อมูลสุขภาพ · ไม่มีนามสกุลเต็ม · ไม่มี payload QR ดิบ · มีแถวของการจองที่เช็กอินได้", async () => {
    await needLK(); const s = await scene(); const c = await crewOf(s.dep); const vm = R(V(await roster(SA, c.session, c.ckey, ON(s.dep)), "รายชื่อ").vm);
    const pays = Object.values(s.b).map((b) => String(P(BSI, "bookVoucherQrPayload")(tA, b.code)));
    eq(piiFindings(vm, { dropDigests: true, extraStrings: [...pays, USR.oa, ACC] }), [], "ข้อมูลที่ไม่ควรเห็น");
    const rows = asArr(vm.rows); ok(rows.length >= 3, `แถว ${rows.length}`);
    for (const k of ["paid2", "part3", "conf2"]) ok(JSON.stringify(rows).includes(s.b[k]!.code) || rows.some((r) => r.bookingId === s.b[k]!.id), `ไม่มี ${k}`);
  });
  await st("LK-11", "[service] ผลการส่งของผู้ถือลิงก์ทั้งก้อน: ไม่มีเงิน/เบอร์/วันที่ของการจองอื่น · การจองค้างชำระ ⇒ APPLIED unpaid true (ไม่มียอด · 'ติดต่อร้าน' ฝั่งจอ)", async () => {
    await needLK(); const s = await scene({ only: ["paid2", "part3", "conf2"] }); const c = await crewOf(s.dep); const es = [ev(s.b.paid2!.id, 2), ev(s.b.part3!.id, 1), ev(s.b.conf2!.id, 1)];
    const r = await submit(SA, c.session, c.ckey, es, ON(s.dep)); eq(piiFindings(R(r)), [], "ผล");
    eq(es.map((e) => [itemOf(r, String(e.eventKey)).result, itemOf(r, String(e.eventKey)).unpaid]), [["APPLIED", false], ["APPLIED", true], ["APPLIED", true]], "ป้าย");
  });
  await st("LK-12", "[service] จำกัดอัตรา (ใบ §5 · SN-6): แลกโทเค็นผิด 100 ครั้งจาก clientKey เดียว ⇒ เจอ RATE_LIMITED · clientKey อื่นยังแลกโทเค็นถูกได้ · ถังขึ้นต้น trips:crew: และมี clientKey", async () => {
    await needLK(); const s = await scene({ only: ["paid2"] }); const bad = clientKey(); let limited = -1;
    for (let i = 0; i < 100 && limited < 0; i++) { const r = await redeem(SA, randomBytes(32).toString("base64url"), bad, ON(s.dep, -HOUR)); if (r.code === "RATE_LIMITED") limited = i; }
    ok(limited >= 0, "100 ครั้งไม่เจอ RATE_LIMITED");
    const v = V(await issue("oa", s.dep, { role: "GUIDE" }), "ออก"); V(await redeem(SA, String(v.token), clientKey(), ON(s.dep, -HOUR)), "clientKey อื่น");
    ok((await q(`SELECT 1 FROM "ChatRateBucket" WHERE key LIKE 'trips:crew:%' AND key LIKE $1`, [`%${bad}%`])).length >= 1, "ไม่มีถัง trips:crew:<clientKey>");
    INFO.push(`LK-12 RATE_LIMITED ที่ครั้งที่ ${limited + 1}`);
  });
  await st("LK-13", "[service] โทเค็น/session ไม่อยู่ใน log: ตลอดเส้นออก→แลก→รายชื่อ→ส่ง→เพิกถอน ไม่มีโทเค็นหรือ session ใน console · OpsEvent · AuditLog · OutboxEvent · TripCheckinEvent ของร้าน (MINOR 9)", async () => {
    await needLK(); const s = await scene({ only: ["paid2"] }); const c0 = CAP.length;
    const c = await captureConsole(async () => { const x = await crewOf(s.dep); await roster(SA, x.session, x.ckey, ON(s.dep)); await submit(SA, x.session, x.ckey, [ev(s.b.paid2!.id, 2)], ON(s.dep)); await redeem(SA, randomBytes(32).toString("base64url"), clientKey(), ON(s.dep)); await call(T("revokeCrewLink"), ctxOf("oa", s.dep), { crewLinkId: x.linkId }); await submit(SA, x.session, x.ckey, [ev(s.b.paid2!.id, 2)], ON(s.dep)); return x; });
    const secrets = [c.token, c.session].filter((x) => x.length >= 16);
    const logs = CAP.slice(c0).join("\n");
    const db = JSON.stringify([...(await q(`SELECT message, detail FROM "OpsEvent" WHERE "createdAt" >= $1`, [RUN_T0])), ...(await q(`SELECT action, "before", "after" FROM "AuditLog" WHERE "tenantId" = $1`, [tA])), ...(await q(`SELECT type, payload FROM "OutboxEvent" WHERE "tenantId" = $1`, [tA])), ...(await q(`SELECT * FROM "TripCheckinEvent" WHERE "tenantId" = $1`, [tA]))]);
    eq(secrets.filter((x) => logs.includes(x)).length, 0, "console มีโทเค็น/session"); eq(secrets.filter((x) => db.includes(x)).length, 0, "ฐาน (log/audit/outbox/เหตุการณ์) มีโทเค็น/session");
  });
  await st("LK-14", "[service] รายการลิงก์ของรอบ (listCrewLinks): มีลิงก์ที่ออก · ไม่มี token/tokenHash/โทเค็นดิบในผล · audit การออก/เพิกถอนมี targetId = link id", async () => {
    await needLK(); T("listCrewLinks"); const s = await scene({ only: ["paid2"] }); const v = V(await issue("oa", s.dep, { role: "GUIDE" }), "ออก"); const id = String(R(v.link).id); V(await call(T("revokeCrewLink"), ctxOf("oa", s.dep), { crewLinkId: id }), "เพิกถอน");
    const l = V(await call(T("listCrewLinks"), ctxOf("oa", s.dep), { departureId: s.dep.id }), "list"); const txt = JSON.stringify(l);
    ok(txt.includes(id) && !txt.includes(String(v.token)) && !/tokenHash/i.test(txt) && !/"token"/.test(txt), `list: ${txt.slice(0, 200)}`);
    ok((await q(`SELECT 1 FROM "AuditLog" WHERE "tenantId" = $1 AND "targetId" = $2`, [tA, id])).length >= 2, "audit ออก/เพิกถอน");
  });
  await st("LK-15", "[service] ลิงก์ DRIVER: ไม่มี vehicleRunId ⇒ VALIDATION · รถของรอบอื่น ⇒ ปฏิเสธ · รถของรอบนี้ ⇒ ok · GUIDE ไม่ต้องมี vehicleRunId", async () => {
    await needLK(); const s = await scene({ only: ["paid2"] }); const o = await scene({ only: ["paid2"] });
    const mine = await insertRow("TripVehicleRun", { id: rid("run"), tenantId: tA, unitId: uA, departureId: s.dep.id, resourceId: rid("res"), stops: "[]", updatedAt: new Date() });
    const other = await insertRow("TripVehicleRun", { id: rid("run"), tenantId: tA, unitId: uA, departureId: o.dep.id, resourceId: rid("res"), stops: "[]", updatedAt: new Date() });
    codeR(await issue("oa", s.dep, { role: "DRIVER" }), VALIDATION, "ไม่มีรถ");
    const x = await issue("oa", s.dep, { role: "DRIVER", vehicleRunId: other }); ok(x.ok === false, `รถรอบอื่น: ${fmt(x)}`);
    V(await issue("oa", s.dep, { role: "DRIVER", vehicleRunId: mine }), "รถรอบนี้"); V(await issue("oa", s.dep, { role: "GUIDE" }), "GUIDE");
  });

  // ═══════════════ QR วอเชอร์ ═══════════════
  section("QR", "การตรวจวอเชอร์ (§4 · MINOR 14) — digest ในเครื่อง · เซิร์ฟเวอร์ตรวจซ้ำ · ร้าน/รอบอื่น · ปลอม");
  const pay = (tenant: string, code: string) => String(P(BSI, "bookVoucherQrPayload")(tenant, code));
  await st("QR-1", "[service] รายชื่อของผู้ถือลิงก์: ทุกแถวมี voucherDigest = sha256 hex ของ bookVoucherQrPayload(ร้าน, code) · ไม่มี payload ดิบ", async () => {
    await needLK(); const s = await scene({ only: ["paid2", "part3", "conf2"] }); const c = await crewOf(s.dep); const rows = asArr(R(V(await roster(SA, c.session, c.ckey, ON(s.dep)), "รายชื่อ").vm).rows);
    const digests = new Set(rows.map((r) => String(r.voucherDigest))); eq(["paid2", "part3", "conf2"].filter((k) => !digests.has(sha256hex(pay(tA, s.b[k]!.code)))), [], "digest ที่ขาด/ผิด");
    ok(!["paid2", "part3", "conf2"].some((k) => JSON.stringify(rows).includes(pay(tA, s.b[k]!.code))), "มี payload ดิบ");
  });
  await st("QR-2", "[service] สแกน QR ของการจองในรอบนี้ผ่านลิงก์ ⇒ APPLIED (เซิร์ฟเวอร์ verifyBookVoucherQr แล้วผูก bookingId)", async () => {
    await needLK(); const s = await scene({ only: ["paid2"] }); const c = await crewOf(s.dep); const e = ev("", 2, { qr: pay(tA, s.b.paid2!.code) });
    eq([itemOf(await submit(SA, c.session, c.ckey, [e], ON(s.dep)), String(e.eventKey)).result, (await ckOf(s.b.paid2!.id)).pax], ["APPLIED", 2], "ผล");
  });
  await st("QR-3", "[service] QR ปลอม (ลายเซ็นผิด / code ของรอบนี้แต่ MAC สุ่ม / ไม่มีจุด) ⇒ REJECTED · การจองไม่ขยับ", async () => {
    await needLK(); const s = await scene({ only: ["paid2"] }); const c = await crewOf(s.dep);
    const es = [`${s.b.paid2!.code}.AAAAAAAAAAAAAAAA`, `${s.b.paid2!.code}.${randomBytes(12).toString("base64url")}`, s.b.paid2!.code].map((qr) => ev("", 2, { qr }));
    const r = await submit(SA, c.session, c.ckey, es, ON(s.dep)); eq(es.map((e) => itemOf(r, String(e.eventKey)).result), ["REJECTED", "REJECTED", "REJECTED"], "ผล"); eq((await ckOf(s.b.paid2!.id)).pax, 0, "ไม่ขยับ");
  });
  await st("QR-4", "[service] QR ของร้านอื่น (ลายเซ็นถูกของร้าน B) ⇒ REJECTED · ไม่รั่ววันที่/รหัส · การจองร้าน B ไม่ขยับ", async () => {
    await needLK(); const s = await scene({ only: ["paid2"] }); const ob = await scene({ prod: "B", only: ["paid2"], date: "2027-05-29" }); const c = await crewOf(s.dep);
    const e = ev("", 2, { qr: pay(tB, ob.b.paid2!.code) }); const it = itemOf(await submit(SA, c.session, c.ckey, [e], ON(s.dep)), String(e.eventKey));
    eq([it.result, (await ckOf(ob.b.paid2!.id)).pax], ["REJECTED", 0], "ผล"); ok(!fmt(it).includes("2027-05-29") && !fmt(it).includes(ob.b.paid2!.id), `รั่ว ${fmt(it)}`);
  });
  await st("QR-5", "[service] QR ของรอบอื่นร้านเดียวกัน: ผู้ถือลิงก์ ⇒ REJECTED NOT_THIS_TRIP ไม่บอกวันที่ · พนักงาน (submitStaffCheckins) ⇒ REJECTED WRONG_DEPARTURE บอกวันที่", async () => {
    await needLK(); CR("submitStaffCheckins"); const s = await scene({ only: ["paid2"] }); const o = await scene({ only: ["paid2"], date: "2027-04-25" }); const c = await crewOf(s.dep); const qr = pay(tA, o.b.paid2!.code);
    const e1 = ev("", 2, { qr }), e2 = ev("", 2, { qr });
    const a = itemOf(await submit(SA, c.session, c.ckey, [e1], ON(s.dep)), String(e1.eventKey)); const b = itemOf(await call(CR("submitStaffCheckins"), ctxOf("ck", s.dep), { departureId: s.dep.id, events: [e2] }, { now: ON(s.dep) }), String(e2.eventKey));
    eq([a.result, a.reason, b.result, b.reason], ["REJECTED", "NOT_THIS_TRIP", "REJECTED", "WRONG_DEPARTURE"], "ผล");
    ok(!fmt(a).includes("2027-04-25") && fmt(b).includes("2027-04-25"), `วันที่: ลิงก์ ${fmt(a)} · พนักงาน ${fmt(b)}`); eq((await ckOf(o.b.paid2!.id)).pax, 0, "ไม่ขยับ");
  });
  await st("QR-6", "[service] พนักงานสแกน QR ของรอบนี้ (submitStaffCheckins) ⇒ APPLIED · QR ของการจองที่ยกเลิก ⇒ REJECTED · สิทธิ์ s0 ⇒ FORBIDDEN", async () => {
    await needCK(); CR("submitStaffCheckins"); const s = await scene({ only: ["paid2", "canc2"] });
    const e = ev("", 2, { qr: pay(tA, s.b.paid2!.code) }), x = ev("", 2, { qr: pay(tA, s.b.canc2!.code) });
    const r = await call(CR("submitStaffCheckins"), ctxOf("ck", s.dep), { departureId: s.dep.id, events: [e, x] }, { now: ON(s.dep) });
    eq([itemOf(r, String(e.eventKey)).result, itemOf(r, String(x.eventKey)).result, (await ckOf(s.b.canc2!.id)).pax], ["APPLIED", "REJECTED", 0], "ผล");
    codeR(await call(CR("submitStaffCheckins"), ctxOf("s0", s.dep), { departureId: s.dep.id, events: [ev("", 1, { qr: pay(tA, s.b.paid2!.code) })] }, { now: ON(s.dep) }), ["FORBIDDEN"], "s0");
  });

  // ═══════════════ NM ไม่มีผลเงิน ═══════════════
  section("NM", "รอบ a1 ไม่เขียนแถวเงิน · ไม่เปลี่ยนสถานะการจอง · ไม่แตะค่าคอมฯ/สมุดเอเจนซี่ (ทุกสตางค์)");
  await st("NM-1", "[service] หลังทุกการกระทำของ a1 บนฉากเต็ม (เช็กอินพนักงาน · ยกเลิกเช็กอิน · เหตุการณ์ปฏิเสธ/ซ้ำ/เก่า · ออก/แลก/ส่ง/เพิกถอนลิงก์ · QR): TripMoneyEvent · สถานะ/ยอดการจอง · AgentCommission · สมุด/ยอดเอเจนซี่ · งวด · รอบ · คำขอคืนเงิน · TripCheckin เดิม · outbox เงิน/การจอง — เท่าเดิมทุกตัว", async () => {
    await needUndo(); await needLK(); const s = await scene(); const before = await moneySnap([tA, tB]);
    V(await rec("ck", s.dep, Object.values(s.b).map((b) => ev(b.id, b.seats))), "เช็กอินทุกการจอง");
    V(await undo("ck", s.dep, { bookingId: s.b.paid2!.id, paxCount: 1, expectedCheckedInPax: 2, eventKey: `un:nm:${STAMP}` }), "undo");
    await rec("ck", s.dep, [ev(s.b.paid2!.id, 2, { epoch: 0 })]);
    const c = await crewOf(s.dep); await roster(SA, c.session, c.ckey, ON(s.dep)); await submit(SA, c.session, c.ckey, [ev("", 3, { qr: pay(tA, s.b.part3!.code) }), ev(s.b.agt2!.id, 2)], ON(s.dep));
    await call(T("revokeCrewLink"), ctxOf("oa", s.dep), { crewLinkId: c.linkId });
    eq(snapDiff(before, await moneySnap([tA, tB])), [], "ช่องที่ขยับ");
  });
  await st("NM-2", "[service] สถานะการจองหลังเช็กอินครบทุกคน = สถานะเดิม (PAID/PART_PAID/CONFIRMED ไม่กลายเป็น TRAVELLED) · accountingState NONE · travelledAt NULL · AgentCommission ของการจองเอเจนซี่ PENDING earned* NULL", async () => {
    await needCK(); const s = await scene({ only: ["paid2", "part3", "agt2"] }); V(await rec("ck", s.dep, Object.values(s.b).map((b) => ev(b.id, b.seats))), "เช็กอิน");
    eq(await Promise.all(["paid2", "part3", "agt2"].map(async (k) => { const b = await bkRow(s.b[k]!.id); return [b.status, b.accountingState, b.travelledAt]; })), [["PAID", "NONE", null], ["PART_PAID", "NONE", null], ["CONFIRMED", "NONE", null]], "การจอง");
    const cm = (await q<Rec>(`SELECT * FROM "AgentCommission" WHERE "bookingId" = $1`, [s.b.agt2!.id]))[0] ?? {}; eq([cm.status, cm.earnedAt, cm.earnedSatang ?? null, cm.earnedVatSatang ?? null], ["PENDING", null, null, null], "คอมฯ");
  });
  await st("NM-3", "[code] ไฟล์ของ a1 (trips/ops*.ts · trips/crew*.ts · platform/trips-crew.ts) ไม่เขียนเงิน/สถานะ: ไม่มี .tripMoneyEvent/.agentCommission/.agentLedgerEntry/.agentBalance/.tripPaymentDue · INSERT/UPDATE ตารางเงิน · transitionBooking* · status: \"TRAVELLED\"|\"NO_SHOW\" · ไม่ emit trips.booking.travelled", () => {
    const files = [...readdirSync(join(ROOT, "src/lib/modules/trips")).filter((f) => OPS_FILES_RE.test(f)).map((f) => `src/lib/modules/trips/${f}`), ...(existsSync(join(ROOT, CREW_PLATFORM)) ? [CREW_PLATFORM] : [])];
    if (!files.length) nb("ยังไม่มีไฟล์ trips/ops*.ts / platform/trips-crew.ts");
    const bad = files.flatMap((f) => [...stripComments(read(f)).matchAll(/\.(tripMoneyEvent|agentCommission|agentLedgerEntry|agentBalance|tripPaymentDue)\s*\.\s*\w+|(INSERT\s+INTO|UPDATE)\s+"(TripMoneyEvent|AgentCommission|AgentLedgerEntry|AgentBalance|TripPaymentDue)"|transitionBooking\w*|status\s*:\s*["'](TRAVELLED|NO_SHOW)["']|SET\s+"?status"?\s*=\s*'(TRAVELLED|NO_SHOW)'|trips\.booking\.travelled/gi)].map((m) => `${f}: ${m[0]}`));
    eq(bad, [], "เขียนเงิน/สถานะ");
  });

  // ═══════════════ รอบตรวจซ้ำ (ผู้เขียนข้อสอบ 9 ธ.ค.) — ข้อตามมติผู้คุม รอบ 2 (ข้อ 8 · ค · ง) · รอบ 3 (D1 D2 D4) · รอบ 4 (ข้อ 6) + ข้อโจมตี ═══════════════
  // ทุกข้อเรียกของจริง (facade trips · platform/trips-crew) · ฉากของตัวเอง · ไม่พึ่งข้ออื่น
  const rowsOfVm = (r: Rec): Rec[] => asArr(R(r.vm ?? R(r.value).vm).rows);
  const rowOf = (rows: Rec[], id: string): Rec => rows.find((x) => x.bookingId === id) ?? {};
  const reasonOf = (r: Rec) => String(R(r.details).reason ?? "");
  const staffRoster = (u: string, dep: Dep, o: { now?: Date; unit?: string; tenant?: string } = {}) => call(CR("loadStaffCheckinRoster"), ctxOf(u, dep, o), { departureId: dep.id });
  const crewReport = (shop: string, session: string, ckey: string, body: Rec, now: Date) => call(CR("submitCrewReport"), { shop, session, clientKey: ckey, ...body }, { now });
  const staffReport = (u: string, dep: Dep, body: Rec, o: { now?: Date; unit?: string; tenant?: string } = {}) => call(T("submitCrewReport"), ctxOf(u, dep, o), { departureId: dep.id, ...body });
  const latestReport = (u: string, dep: Dep, o: { now?: Date; unit?: string; tenant?: string } = {}) => call(T("latestCrewReport"), ctxOf(u, dep, o), { departureId: dep.id });
  const alpha = (n: number) => Array.from(randomBytes(n)).map((x) => "abcdefghijklmnopqrstuvwxyz"[x % 26]).join(""); // เครื่องหมายไม่มีตัวเลข (ตัวกรองเบอร์ของบันทึก)
  /** ผลของ latestCrewReport / listCrewReports → รายการบันทึก (มติรอบ 5 MJ-3: ร้านเห็นทุกแถวของรอบ — ชื่อ/รูปไม่ตรึง: value เดี่ยว | อาร์เรย์ | {reports|rows|items}) */
  const reportsOfRes = (r: Rec): Rec[] => { const v = r.value; if (Array.isArray(v)) return asArr(v); const o = asRec(v); if (!o) return []; for (const k of ["reports", "rows", "items", "list"]) if (Array.isArray(o[k])) return asArr(o[k]); return [o]; };
  const newestOf = (xs: Rec[]): Rec => [...xs].sort((a, b) => String(b.createdAt ?? "").localeCompare(String(a.createdAt ?? "")))[0] ?? {};
  const shopReports = (u: string, dep: Dep, o: { now?: Date; unit?: string; tenant?: string } = {}) => call(typeof TRI.mod?.listCrewReports === "function" ? T("listCrewReports") : T("latestCrewReport"), ctxOf(u, dep, o), { departureId: dep.id });
  const reportRows = async (depId: string) => q<Rec>(`SELECT * FROM "TripCrewReport" WHERE "departureId" = $1 ORDER BY "createdAt", id`, [depId]);
  const needCR = async () => { await needLK(); T("submitCrewReport"); T("latestCrewReport"); CR("submitCrewReport"); if (!(await hasTable("TripCrewReport"))) nb("ไม่มีตาราง TripCrewReport"); };
  const A1_FILES = () => [...readdirSync(join(ROOT, "src/lib/modules/trips")).filter((f) => OPS_FILES_RE.test(f)).map((f) => `src/lib/modules/trips/${f}`), ...(existsSync(join(ROOT, CREW_PLATFORM)) ? [CREW_PLATFORM] : [])];
  const issueB = async (dep: Dep) => V(await call(T("issueCrewLink"), ctxOf("ob", dep, { now: new Date(dep.startsAt.getTime() - 2 * HOUR) }), { departureId: dep.id, role: "GUIDE" }), "ออกลิงก์ร้าน B");

  section("UP", "ป้ายค้างชำระ (มติรอบ 2 ข้อ 8) — การจองที่เอเจนซี่เป็นผู้เก็บเงิน ⇒ ไม่แสดงทุกทาง · ตัวควบคุม = การจองตรงที่ค้าง");
  await st("UP-1", "[service] เอเจนซี่เก็บเงิน (collectMode AGENT · CONFIRMED · ยังไม่จ่ายร้าน) ⇒ unpaid false ใน ผลเช็กอินพนักงาน · ผลส่งของลิงก์ · รายชื่อลิงก์ · รายชื่อพนักงาน — การจองตรง CONFIRMED ไม่จ่าย ⇒ true ทุกทาง (positive control)", async () => {
    await needLK(); CR("loadStaffCheckinRoster"); const s = await scene({ only: ["agt2", "conf2", "paid2"] }); const A = s.b.agt2!.id, C = s.b.conf2!.id;
    const e1 = ev(A, 1), e2 = ev(C, 1); const r = await rec("ck", s.dep, [e1, e2]);
    eq([itemOf(r, String(e1.eventKey)).unpaid, itemOf(r, String(e2.eventKey)).unpaid], [false, true], "เช็กอินพนักงาน [เอเจนซี่, ตรง]");
    const c = await crewOf(s.dep); const e3 = ev(A, 2), e4 = ev(C, 2); const r2 = await submit(SA, c.session, c.ckey, [e3, e4], ON(s.dep));
    eq([itemOf(r2, String(e3.eventKey)).unpaid, itemOf(r2, String(e4.eventKey)).unpaid], [false, true], "ผลส่งของลิงก์ [เอเจนซี่, ตรง]");
    const cr = rowsOfVm(V(await roster(SA, c.session, c.ckey, ON(s.dep)), "รายชื่อลิงก์"));
    eq([rowOf(cr, A).unpaid, rowOf(cr, C).unpaid], [false, true], "รายชื่อลิงก์ [เอเจนซี่, ตรง]");
    const sr = await staffRoster("ck", s.dep); ok(sr.ok === true, `รายชื่อพนักงาน: ${fmt(sr)}`);
    eq([rowOf(rowsOfVm(sr), A).unpaid, rowOf(rowsOfVm(sr), C).unpaid], [false, true], "รายชื่อพนักงาน [เอเจนซี่, ตรง]");
  });

  section("SR", "ตัวโหลดรายชื่อทางพนักงาน (มติรอบ 2 ข้อ ค) — voucherDigest · รูปเดียวกับทางลิงก์ · สิทธิ์");
  await st("SR-1", "[service] loadStaffCheckinRoster (ck): ok · มีการจองที่เช็กอินได้ครบ (PAID/PART_PAID/CONFIRMED/เอเจนซี่) ไม่มี HOLD/PENDING/CANCELLED/EXPIRED · ทุกแถว voucherDigest = sha256(bookVoucherQrPayload) · ไม่มี payload ดิบ · canUndo true · ช่องของแถวลิงก์มีครบในแถวพนักงาน (รูปเดียวกัน)", async () => {
    await needLK(); CR("loadStaffCheckinRoster"); const s = await scene();
    const r = await staffRoster("ck", s.dep); ok(r.ok === true, `ck: ${fmt(r)}`); const rows = rowsOfVm(r); const ids = new Set(rows.map((x) => String(x.bookingId)));
    eq(["paid2", "part3", "conf2", "agt2"].filter((k) => !ids.has(s.b[k]!.id)), [], "การจองที่ขาด");
    eq(["hold1", "pend1", "canc2", "exp1"].filter((k) => ids.has(s.b[k]!.id)), [], "การจองที่ไม่ควรอยู่");
    eq(["paid2", "part3", "conf2", "agt2"].filter((k) => rowOf(rows, s.b[k]!.id).voucherDigest !== sha256hex(pay(tA, s.b[k]!.code))), [], "digest ที่ผิด/ขาด");
    ok(!["paid2", "part3", "conf2", "agt2"].some((k) => JSON.stringify(rows).includes(pay(tA, s.b[k]!.code))), "มี payload ดิบ");
    eq(R(r.vm).canUndo, true, "canUndo (มี trips.ops.checkin)");
    const c = await crewOf(s.dep); const crow = rowsOfVm(V(await roster(SA, c.session, c.ckey, ON(s.dep)), "รายชื่อลิงก์"))[0] ?? {}; const srow = rowOf(rows, String(crow.bookingId));
    eq(Object.keys(crow).filter((k) => !(k in srow)), [], "ช่องของแถวลิงก์ที่แถวพนักงานไม่มี");
    eq(await evCountDep(s.dep.id), 0, "อ่านอย่างเดียว");
  });
  await st("SR-2", "[service] สิทธิ์ของตัวโหลดพนักงาน: s0 (departure.view) ⇒ ok canUndo false · nv (booking.view อย่างเดียว) ⇒ FORBIDDEN · ckU2 (หน่วย uA2) ⇒ FORBIDDEN|NOT_FOUND · ร้าน B ⇒ NOT_FOUND · อ้างหน่วย uA2 กับรอบของ uA ⇒ NOT_FOUND · ไม่มีแถวรั่วในผลที่ปฏิเสธ", async () => {
    await needCK(); CR("loadStaffCheckinRoster"); const s = await scene({ only: ["paid2"] });
    const a = await staffRoster("s0", s.dep); ok(a.ok === true && R(a.vm).canUndo === false, `s0: ${fmt(a)}`);
    codeR(await staffRoster("nv", s.dep), ["FORBIDDEN"], "nv");
    codeR(await staffRoster("ckU2", s.dep), DENY, "ckU2");
    codeR(await staffRoster("ob", s.dep, { tenant: tB, unit: uB }), ["NOT_FOUND"], "ร้าน B");
    codeR(await staffRoster("ob", s.dep, { tenant: tB }), DENY, "ร้าน B อ้างหน่วย uA");
    codeR(await staffRoster("oa", s.dep, { unit: uA2 }), ["NOT_FOUND"], "รอบของหน่วยอื่น");
    for (const u of ["nv", "ckU2"]) { const x = await staffRoster(u, s.dep); ok(!fmt(x).includes(s.b.paid2!.code), `${u} รั่วรหัสการจอง`); }
  });

  section("D1", "รายชื่อของลิงก์ (มติรอบ 3 D1 แก้รอบ 2 ข้อ ง) — ไกด์เห็นสถานที่รับ + เวลารับ · ไม่เห็นเลขห้อง/หมายเหตุจุดรับ/เบอร์/อีเมล/เอกสาร/สุขภาพ/เงิน · คนขับเห็นเฉพาะรถตัวเอง");
  const PK = { p1: "ท่าเรือรัษฎาคิวซี", t1: "07:15", n1: "ห้อง 1407 รอหน้าล็อบบี้ลับคิวซี", p2: "โรงแรมกะตะคิวซี", t2: "07:40", n2: "โทร 0811112222 ก่อนถึงคิวซี", p3: "หาดป่าตองคิวซี", t3: "06:55", n3: "ห้อง 3318 ประตูหลังคิวซี", hotel: "โรงแรมลับคิวซี ห้อง 2209" };
  const PK_DECOYS = [PK.n1, "ห้อง 1407", "ล็อบบี้ลับคิวซี", PK.n2, "0811112222", "811112222", PK.n3, "ห้อง 3318", PK.hotel, "ห้อง 2209"];
  /** รถ 2 คัน: run1 = paid2 + part3 · run2 = conf2 · หมายเหตุจุดรับ (เลขห้อง/เบอร์) + โรงแรมในแบบฟอร์มผู้เดินทาง = ค่าล่อ */
  const pickupScene = async () => {
    const s = await scene({ only: ["paid2", "part3", "conf2", "agt2"] });
    const run1 = await insertRow("TripVehicleRun", { id: rid("run"), tenantId: tA, unitId: uA, departureId: s.dep.id, resourceId: rid("res"), stops: JSON.stringify([{ bookingId: s.b.paid2!.id, place: PK.p1, note: PK.n1, time: PK.t1 }, { bookingId: s.b.part3!.id, place: PK.p2, note: PK.n2, time: PK.t2 }]), updatedAt: new Date() });
    const run2 = await insertRow("TripVehicleRun", { id: rid("run"), tenantId: tA, unitId: uA, departureId: s.dep.id, resourceId: rid("res"), stops: JSON.stringify([{ bookingId: s.b.conf2!.id, place: PK.p3, note: PK.n3, time: PK.t3 }]), updatedAt: new Date() });
    await insertRow("TripPassenger", { id: rid("px"), tenantId: tA, unitId: uA, bookingId: s.b.part3!.id, fullName: "ผู้โดยสารคิวซี ทดสอบ", nationality: "TH", docType: "PASSPORT", answers: JSON.stringify({ fields: { pickupHotel: PK.hotel } }), formStatus: "SUBMITTED", updatedAt: new Date() });
    return { ...s, run1, run2 };
  };
  await st("D1-1", "[service] ลิงก์ GUIDE: แถวของการจองที่มีจุดรับมีชื่อสถานที่ + เวลารับ (3 การจองจาก 2 คัน) · ทั้งก้อน VM ไม่มีหมายเหตุจุดรับ/เลขห้อง/เบอร์ในหมายเหตุ/โรงแรมในแบบฟอร์ม + ไม่มีเงิน/เบอร์/อีเมล/เอกสาร/สุขภาพ (ค่าล่อในฟิกซ์เจอร์)", async () => {
    await needLK(); const s = await pickupScene(); const c = await crewOf(s.dep); const vm = R(V(await roster(SA, c.session, c.ckey, ON(s.dep)), "รายชื่อ").vm); const rows = asArr(vm.rows);
    const has = (k: string, p: string, t: string) => { const j = JSON.stringify(rowOf(rows, s.b[k]!.id)); return j.includes(p) && j.includes(t); };
    eq([has("paid2", PK.p1, PK.t1), has("part3", PK.p2, PK.t2), has("conf2", PK.p3, PK.t3)], [true, true, true], "สถานที่ + เวลารับในแถว");
    const pays = Object.values(s.b).map((b) => pay(tA, b.code));
    eq(piiFindings(vm, { dropDigests: true, extraStrings: [...PK_DECOYS, ...pays, USR.oa, ACC] }), [], "ข้อมูลที่ไม่ควรเห็น");
  });
  await st("D1-2", "[service] ลิงก์ DRIVER (run1): รายชื่อมีเฉพาะการจองบนรถตัวเอง (paid2 + part3 · ไม่มี conf2 ของ run2 / agt2 ที่ไม่มีจุดรับ) · ไม่มีค่าล่อ/เงิน/เบอร์ · เช็กอินทั้งแตะชื่อและ QR ⇒ FORBIDDEN ไม่มีแถว ไม่ขยับ", async () => {
    await needLK(); const s = await pickupScene(); const d = await crewOf(s.dep, "DRIVER", { vehicleRunId: s.run1 });
    const vm = R(V(await roster(SA, d.session, d.ckey, ON(s.dep)), "รายชื่อคนขับ").vm); const ids = asArr(vm.rows).map((x) => String(x.bookingId)).sort();
    eq(ids, [s.b.paid2!.id, s.b.part3!.id].sort(), "การจองที่คนขับเห็น");
    const j = JSON.stringify(vm); ok(!j.includes(s.b.conf2!.code) && !j.includes(s.b.agt2!.code) && !j.includes(PK.p3), "เห็นการจอง/จุดรับของรถคันอื่น");
    eq(piiFindings(vm, { dropDigests: true, extraStrings: [...PK_DECOYS, USR.oa, ACC] }), [], "ข้อมูลที่ไม่ควรเห็น");
    codeR(await submit(SA, d.session, d.ckey, [ev(s.b.paid2!.id, 2)], ON(s.dep)), ["FORBIDDEN"], "แตะชื่อ");
    codeR(await submit(SA, d.session, d.ckey, [ev("", 2, { qr: pay(tA, s.b.part3!.code) })], ON(s.dep)), ["FORBIDDEN"], "QR");
    eq([await evCountDep(s.dep.id), (await ckOf(s.b.paid2!.id)).pax, (await ckOf(s.b.part3!.id)).pax], [0, 0, 0], "ไม่เขียน");
  });

  section("CR", "บันทึกไกด์ TripCrewReport (มติรอบ 3 D2) — ต่อท้ายอย่างเดียว · ตัวเลขคิดที่เซิร์ฟเวอร์ · ≤ 500 · จำกัดอัตรา · ผูกรอบ/ร้าน · ลิงก์ตาย · ไม่เข้า log · ไม่มีผลเงิน/สถานะ");
  const fakeNums = { bookingsCheckedIn: 99, bookingsNotCheckedIn: 0, paxCheckedIn: 99, paxExpected: 99 };
  const numsOf = (x: Rec) => [num(x.bookingsCheckedIn), num(x.bookingsNotCheckedIn), num(x.paxCheckedIn), num(x.paxExpected)];
  await st("CR-1", "[service] ลิงก์ GUIDE ส่งบันทึก ⇒ ok · แถว CREW_LINK actorRef = crewLinkId · ตัวเลข [การจองที่มา 2, ไม่มา 2, คนที่มา 3, คนที่คาด 9] คิดที่เซิร์ฟเวอร์ · ตัวเลขปลอมในคำขอ (ลิงก์/พนักงาน) ถูกเมินหรือปฏิเสธทั้งคำขอ — ไม่มีแถวใดได้ 99 · latestCrewReport คืนฉบับล่าสุด · nv ⇒ FORBIDDEN", async () => {
    await needCR(); const s = await scene({ only: ["paid2", "part3", "conf2", "agt2"] });
    V(await rec("ck", s.dep, [ev(s.b.paid2!.id, 2), ev(s.b.conf2!.id, 1)]), "เช็กอิน");
    const c = await crewOf(s.dep); const m1 = `qcrepa${alpha(8)}`, m2 = `qcrepb${alpha(8)}`, m3 = `qcrepc${alpha(8)}`, m4 = `qcrepd${alpha(8)}`;
    V(await crewReport(SA, c.session, c.ckey, { incident: m1 }, ON(s.dep, 60 * MIN)), "ส่งครั้งแรก");
    const fk = await crewReport(SA, c.session, c.ckey, { incident: m2, ...fakeNums }, ON(s.dep, 70 * MIN)); ok(fk.ok === true || VALIDATION.includes(String(fk.code)), `ลิงก์ + ตัวเลขปลอม: ${fmt(fk)}`);
    const sk = await staffReport("ck", s.dep, { incident: m3, ...fakeNums }, { now: ON(s.dep, 80 * MIN) }); ok(sk.ok === true || VALIDATION.includes(String(sk.code)), `พนักงาน + ตัวเลขปลอม: ${fmt(sk)}`);
    V(await staffReport("ck", s.dep, { incident: m4 }, { now: ON(s.dep, 90 * MIN) }), "พนักงานส่ง");
    const rows = await reportRows(s.dep.id);
    eq(rows.map((x) => numsOf(x)), rows.map(() => [2, 2, 3, 9]), "ตัวเลขทุกแถว");
    eq(rows.filter((x) => String(x.incident ?? "").includes(m1)).map((x) => [x.actorKind, x.actorRef]), [["CREW_LINK", c.linkId]], "ผู้ส่งทางลิงก์");
    eq(rows.filter((x) => String(x.incident ?? "").includes(m4)).map((x) => [x.actorKind, x.actorRef]), [["STAFF", USR.ck]], "ผู้ส่งทางพนักงาน");
    const lr = await latestReport("s0", s.dep, { now: ON(s.dep, 2 * HOUR) }); ok(lr.ok === true, `latest: ${fmt(lr)}`);
    const lt = newestOf(reportsOfRes(lr)); ok(fmt(lt).includes(m4), `ฉบับใหม่สุดที่ร้านเห็นไม่ใช่ฉบับล่าสุด: ${fmt(lt).slice(0, 200)}`); eq(numsOf(lt), [2, 2, 3, 9], "ตัวเลขในฉบับล่าสุด");
    codeR(await latestReport("nv", s.dep), ["FORBIDDEN"], "nv");
  });
  await st("CR-2", "[code+service] ต่อท้ายอย่างเดียว: ไม่มี .tripCrewReport.update/delete/upsert หรือ UPDATE/DELETE \"TripCrewReport\" ใน src/ · ส่งซ้ำ ⇒ แถวใหม่ แถวเดิมไม่เปลี่ยนแม้แต่ช่องเดียว · ทะเบียน scope.ts = unit + Prisma delegate", async () => {
    await needCR();
    const walk = (d: string): string[] => readdirSync(join(ROOT, d)).flatMap((f) => { const p = `${d}/${f}`; return statSync(join(ROOT, p)).isDirectory() ? walk(p) : /\.tsx?$/.test(f) ? [p] : []; });
    const bad = walk("src").flatMap((f) => [...stripComments(read(f)).matchAll(/\.tripCrewReport\s*\.\s*(update|updateMany|delete|deleteMany|upsert)\b|(UPDATE|DELETE\s+FROM)\s+"TripCrewReport"/gi)].map((m) => `${f}: ${m[0]}`));
    eq(bad, [], "แก้/ลบบันทึก");
    ok(/\bTripCrewReport:\s*unit\b/.test(read("src/lib/core/scope.ts")), "scope.ts ไม่มี TripCrewReport: unit");
    ok(typeof R(R(DBI.mod?.prisma).tripCrewReport).findMany === "function", "ไม่มี delegate tripCrewReport");
    const s = await scene({ only: ["paid2"] }); const c = await crewOf(s.dep);
    V(await crewReport(SA, c.session, c.ckey, { incident: "ฉบับแรกคิวซี" }, ON(s.dep, 60 * MIN)), "ครั้งแรก"); const r1 = await reportRows(s.dep.id);
    V(await crewReport(SA, c.session, c.ckey, { incident: "ฉบับสองคิวซี" }, ON(s.dep, 61 * MIN)), "ครั้งสอง"); const r2 = await reportRows(s.dep.id);
    eq([r1.length, r2.length], [1, 2], "จำนวนแถว"); eq(fmt(r2.find((x) => x.id === r1[0]?.id)), fmt(r1[0]), "แถวเดิม");
  });
  await st("CR-3", "[service] ข้อความ ≤ 500 ตัวอักษร: incident 500 ตัว (ไทย) ⇒ ok เก็บครบ 500 · 501 ตัว ⇒ VALIDATION ไม่มีแถว · equipment 501 ⇒ VALIDATION · พนักงาน 501 ⇒ VALIDATION", async () => {
    await needCR(); const s = await scene({ only: ["paid2"] }); const c = await crewOf(s.dep);
    codeR(await crewReport(SA, c.session, c.ckey, { incident: "ก".repeat(501) }, ON(s.dep)), VALIDATION, "incident 501");
    codeR(await crewReport(SA, c.session, c.ckey, { equipment: "ข".repeat(501) }, ON(s.dep)), VALIDATION, "equipment 501");
    codeR(await staffReport("ck", s.dep, { incident: "ค".repeat(501) }), VALIDATION, "พนักงาน 501");
    eq((await reportRows(s.dep.id)).length, 0, "ไม่มีแถว");
    V(await crewReport(SA, c.session, c.ckey, { incident: "ก".repeat(500), equipment: "ข".repeat(500) }, ON(s.dep)), "500");
    eq((await reportRows(s.dep.id)).map((x) => [[...String(x.incident)].length, [...String(x.equipment)].length]), [[500, 500]], "เก็บครบ");
  });
  await st("CR-4", "[service] จำกัดอัตรา (D2): ส่งบันทึกซ้ำจาก clientKey เดียว ≤ 100 ครั้ง ⇒ ต้องเจอ RATE_LIMITED · แถวที่ถูกจด < 100 · ลิงก์อื่น/clientKey อื่นยังส่งได้", async () => {
    await needCR(); const s = await scene({ only: ["paid2"] }); const c = await crewOf(s.dep); const k = clientKey(); let limited = -1;
    for (let i = 0; i < 100 && limited < 0; i++) { const r = await crewReport(SA, c.session, k, { incident: `ถี่${i}` }, ON(s.dep)); if (r.code === "RATE_LIMITED") limited = i; }
    ok(limited >= 0, "100 ครั้งไม่เจอ RATE_LIMITED"); ok((await reportRows(s.dep.id)).length < 100, "แถวไม่ถูกจำกัด");
    const c2 = await crewOf(s.dep); V(await crewReport(SA, c2.session, clientKey(), { incident: "คีย์อื่น" }, ON(s.dep)), "ลิงก์อื่น + clientKey อื่น"); // มติรอบ 5 MJ-3: ลิงก์เดิมชนเพดานสะสมต่อลิงก์ได้โดยชอบ ⇒ ตัวควบคุมใช้ลิงก์อื่น
    INFO.push(`CR-4 RATE_LIMITED ที่ครั้งที่ ${limited + 1}`);
  });
  await st("CR-5", "[service] ข้ามรอบ/ร้านไม่ได้: ลิงก์รอบ 1 แนบ departureId ของรอบ 2 ⇒ ไม่มีแถวในรอบ 2 (ปฏิเสธ หรือจดในรอบของลิงก์) · session ร้าน A กับ shop B ⇒ UNAUTHORIZED|LINK_GONE · พนักงานร้าน B ⇒ NOT_FOUND · ckU2 ⇒ FORBIDDEN|NOT_FOUND · latestCrewReport ของรอบ 2 ไม่เห็นบันทึกรอบ 1 · ร้าน B อ่าน latest ของรอบร้าน A ⇒ NOT_FOUND", async () => {
    await needCR(); const s1 = await scene({ only: ["paid2"] }), s2 = await scene({ only: ["paid2"] }); const c = await crewOf(s1.dep); const mk = `qcx${alpha(8)}`;
    const r = await crewReport(SA, c.session, c.ckey, { incident: mk, departureId: s2.dep.id }, ON(s1.dep)); ok(r.ok === true || VALIDATION.includes(String(r.code)), `แนบรอบอื่น: ${fmt(r)}`);
    eq([(await reportRows(s2.dep.id)).length, (await reportRows(s1.dep.id)).every((x) => x.departureId === s1.dep.id)], [0, true], "แถวรอบ 2");
    codeR(await crewReport(SB, c.session, c.ckey, { incident: "ข้ามร้าน" }, ON(s1.dep)), CREW_DEAD, "shop B");
    codeR(await staffReport("ob", s1.dep, { incident: "ข้ามร้าน" }, { tenant: tB, unit: uB }), ["NOT_FOUND"], "พนักงานร้าน B");
    codeR(await staffReport("ckU2", s1.dep, { incident: "หน่วยอื่น" }), DENY, "ckU2");
    const l2 = await latestReport("oa", s2.dep); ok(l2.ok === true && !fmt(l2).includes(mk), `latest รอบ 2: ${fmt(l2)}`);
    codeR(await latestReport("ob", s1.dep, { tenant: tB, unit: uB }), ["NOT_FOUND"], "ร้าน B อ่าน latest");
    eq((await q<Rec>(`SELECT 1 FROM "TripCrewReport" WHERE "tenantId" = $1`, [tB])).length, 0, "แถวในร้าน B");
  });
  await st("CR-6", "[service] ลิงก์ที่เพิกถอน/หมดอายุ ⇒ ส่งบันทึกไม่ได้ (LINK_GONE|UNAUTHORIZED) ไม่มีแถว · ลิงก์ DRIVER ที่ยังใช้ได้ ⇒ ไม่เขียนข้อมูลของการจองอื่น (ถ้ารับ ต้องเป็นแถวของรอบลิงก์)", async () => {
    await needCR(); const s = await scene({ only: ["paid2"] }); const c = await crewOf(s.dep), x = await crewOf(s.dep);
    V(await call(T("revokeCrewLink"), ctxOf("oa", s.dep), { crewLinkId: c.linkId }), "เพิกถอน");
    codeR(await crewReport(SA, c.session, c.ckey, { incident: "หลังเพิกถอน" }, ON(s.dep)), CREW_DEAD, "เพิกถอน");
    codeR(await crewReport(SA, x.session, x.ckey, { incident: "หลังหมดอายุ" }, new Date(new Date(x.expiresAt).getTime() + MIN)), CREW_DEAD, "หมดอายุ");
    eq((await reportRows(s.dep.id)).length, 0, "ไม่มีแถว");
  });
  await st("CR-7", "[service] ข้อความบันทึกไม่เข้า log ดิบ: เครื่องหมายใน incident/equipment ไม่อยู่ใน console · OpsEvent · AuditLog · OutboxEvent · TripCheckinEvent (ทั้งทางลิงก์และพนักงาน)", async () => {
    await needCR(); const s = await scene({ only: ["paid2"] }); const mi = `qcinc${alpha(10)}`, me = `qcequ${alpha(10)}`, ms = `qcstf${alpha(10)}`; const c0 = CAP.length;
    await captureConsole(async () => { const c = await crewOf(s.dep); V(await crewReport(SA, c.session, c.ckey, { incident: `เหตุ ${mi}`, equipment: `อุปกรณ์ ${me}` }, ON(s.dep)), "ลิงก์"); V(await staffReport("ck", s.dep, { incident: `พนักงาน ${ms}` }), "พนักงาน"); });
    const logs = CAP.slice(c0).join("\n");
    const db = JSON.stringify([...(await q(`SELECT message, detail FROM "OpsEvent" WHERE "createdAt" >= $1`, [RUN_T0])), ...(await q(`SELECT action, "before", "after" FROM "AuditLog" WHERE "tenantId" = $1`, [tA])), ...(await q(`SELECT type, payload FROM "OutboxEvent" WHERE "tenantId" = $1`, [tA])), ...(await q(`SELECT * FROM "TripCheckinEvent" WHERE "tenantId" = $1`, [tA]))]);
    eq([mi, me, ms].filter((m) => logs.includes(m)), [], "console"); eq([mi, me, ms].filter((m) => db.includes(m)), [], "ฐาน log/audit/outbox/เหตุการณ์");
    eq((await reportRows(s.dep.id)).length, 2, "แถวบันทึก (ตัวควบคุม: ข้อความอยู่ในตารางบันทึกเท่านั้น)");
  });
  await st("CR-8", "[service] บันทึกไม่มีผลต่อเงิน/สถานะ/เช็กอิน: ภาพรวมเงิน (NM) เท่าเดิม · checkedInPax/checkinEpoch/version/status ทุกการจองเท่าเดิม · ไม่มีแถวเหตุการณ์เช็กอินใหม่ · ไม่มีแถวปิดรอบ", async () => {
    await needCR(); const s = await scene(); V(await rec("ck", s.dep, [ev(s.b.part3!.id, 2)]), "เช็กอิน"); const c = await crewOf(s.dep);
    const snapB = async () => fmt(await q<Rec>(`SELECT id, status, version, "checkedInPax", "checkinEpoch", "checkinAt" FROM "TripBooking" WHERE "departureId" = $1 ORDER BY id`, [s.dep.id]));
    const m0 = await moneySnap([tA, tB]), b0 = await snapB(), e0 = await evCountDep(s.dep.id);
    V(await crewReport(SA, c.session, c.ckey, { incident: "ลูกค้า 2 คนไม่มา ยกเลิกเช็กอินด้วย", equipment: "หน้ากากหาย 1" }, ON(s.dep)), "ลิงก์"); V(await staffReport("ck", s.dep, { incident: "ปิดทริปได้เลย" }), "พนักงาน");
    eq([snapDiff(m0, await moneySnap([tA, tB])), await snapB() === b0, await evCountDep(s.dep.id) - e0], [[], true, 0], "ไม่ขยับ");
    if (await hasTable("TripDepartureClose")) eq((await q(`SELECT 1 FROM "TripDepartureClose" WHERE "departureId" = $1`, [s.dep.id])).length, 0, "แถวปิดรอบ");
  });

  section("UN", "ผู้ถือลิงก์ยกเลิกเช็กอินไม่ได้ทุกทาง (มติรอบ 3 D3 · ใบ §5)");
  await st("UN-1", "[service] ลิงก์ GUIDE ลดค่าไม่ได้: kind UNDO ⇒ VALIDATION · ช่อง expectedCheckedInPax ⇒ VALIDATION · paxCount ต่ำกว่า ⇒ NO_EFFECT · epoch เดา (+1) ⇒ ไม่ APPLIED · platform ไม่มีฟังก์ชัน undo · facade undoCheckin ด้วย actor CREW_LINK / userId = crewLinkId ⇒ ปฏิเสธ · หลังพนักงาน UNDO คิวเก่าของลิงก์ไม่ย้อน · ค่าไม่ลดเพราะลิงก์ตลอด", async () => {
    await needUndo(); await needLK(); const s = await scene({ only: ["part3"] }); const b = s.b.part3!.id; const c = await crewOf(s.dep);
    V(await rec("ck", s.dep, [ev(b, 3)]), "เช็กอิน 3");
    codeR(await submit(SA, c.session, c.ckey, [{ ...ev(b, 0), kind: "UNDO" }], ON(s.dep)), VALIDATION, "kind UNDO");
    codeR(await submit(SA, c.session, c.ckey, [{ ...ev(b, 1), expectedCheckedInPax: 3 }], ON(s.dep)), VALIDATION, "expectedCheckedInPax");
    const lo = ev(b, 0); eq(itemOf(await submit(SA, c.session, c.ckey, [lo], ON(s.dep)), String(lo.eventKey)).result, "NO_EFFECT", "paxCount 0");
    const ep = ev(b, 0, { epoch: 1 }); ok(itemOf(await submit(SA, c.session, c.ckey, [ep], ON(s.dep)), String(ep.eventKey)).result !== "APPLIED", "epoch เดา");
    eq(Object.keys(CRW.mod ?? {}).filter((k) => /undo|uncheck|reset|revert/i.test(k)), [], "ฟังก์ชันยกเลิกเช็กอินใน platform/trips-crew");
    const fu = T("undoCheckin");
    for (const actor of [{ kind: "CREW_LINK", userId: c.linkId }, { kind: "CREW_LINK", crewLinkId: c.linkId }, { kind: "STAFF", userId: c.linkId }]) {
      const r = await call(fu, { ...ctxOf("ck", s.dep), actor }, { bookingId: b, paxCount: 0, expectedCheckedInPax: 3, eventKey: `un:lk:${hex(5)}` }); ok(r.ok === false, `undo ด้วย ${fmt(actor)}: ${fmt(r)}`);
    }
    eq([(await ckOf(b)).pax, (await ckOf(b)).epoch], [3, 0], "ก่อนพนักงาน undo");
    V(await undo("ck", s.dep, { bookingId: b, paxCount: 1, expectedCheckedInPax: 3, eventKey: `un:st:${STAMP}${hex(3)}` }), "พนักงาน undo");
    const old = ev(b, 3, { epoch: 0, dev: "guideOff" }), z = ev(b, 0, { epoch: 1 }); const r = await submit(SA, c.session, c.ckey, [old, z], ON(s.dep));
    eq([itemOf(r, String(old.eventKey)).result, itemOf(r, String(z.eventKey)).result, (await ckOf(b)).pax], ["NO_EFFECT", "NO_EFFECT", 1], "หลัง undo");
    eq((await evRows(b)).filter((x) => x.kind === "UNDO").map((x) => x.actorKind), ["STAFF"], "แถว UNDO มีแต่ของพนักงาน");
  });

  section("LR", "ลิงก์ใช้ไม่ได้แยกเหตุ (12b-guide §5 · บันทึกผู้สร้างข้อ 8) + ธง otherDay ไม่บล็อก (มติรอบ 3 D4)");
  await st("LR-1", "[service] details.reason: โทเค็น/คุกกี้ไม่รู้จัก ⇒ INVALID · พ้น expiresAt ⇒ EXPIRED · เพิกถอน ⇒ REVOKED · รอบถูกยกเลิก ⇒ CANCELLED — ทุกทาง (แลก/รายชื่อ/ส่ง) · รหัสอยู่ใน LINK_GONE|UNAUTHORIZED · ไม่มีแถว", async () => {
    await needLK(); const s = await scene({ only: ["paid2"] }); const s2 = await scene({ only: ["paid2"] });
    const out: string[] = []; const want = (what: string, r: Rec, reason: string) => { if (!(r.ok === false && CREW_DEAD.includes(String(r.code)) && reasonOf(r) === reason)) out.push(`${what}: ${fmt(r).slice(0, 120)}`); };
    want("แลกโทเค็นสุ่ม", await redeem(SA, randomBytes(32).toString("base64url"), clientKey(), ON(s.dep, -HOUR)), "INVALID");
    want("คุกกี้ปลอม", await roster(SA, `cs1.${rid("lk")}.${"A".repeat(43)}`, clientKey(), ON(s.dep)), "INVALID");
    const ex = await crewOf(s.dep); const late = new Date(new Date(ex.expiresAt).getTime() + MIN);
    want("แลก·หมดอายุ", await redeem(SA, ex.token, clientKey(), late), "EXPIRED"); want("รายชื่อ·หมดอายุ", await roster(SA, ex.session, ex.ckey, late), "EXPIRED"); want("ส่ง·หมดอายุ", await submit(SA, ex.session, ex.ckey, [ev(s.b.paid2!.id, 1)], late), "EXPIRED");
    const rv = await crewOf(s.dep); V(await call(T("revokeCrewLink"), ctxOf("oa", s.dep), { crewLinkId: rv.linkId }), "เพิกถอน");
    want("แลก·เพิกถอน", await redeem(SA, rv.token, clientKey(), ON(s.dep)), "REVOKED"); want("รายชื่อ·เพิกถอน", await roster(SA, rv.session, rv.ckey, ON(s.dep)), "REVOKED"); want("ส่ง·เพิกถอน", await submit(SA, rv.session, rv.ckey, [ev(s.b.paid2!.id, 1)], ON(s.dep)), "REVOKED");
    const cc = await crewOf(s2.dep); await q(`UPDATE "TripDeparture" SET status = 'CANCELLED' WHERE id = $1`, [s2.dep.id]);
    want("แลก·รอบยกเลิก", await redeem(SA, cc.token, clientKey(), ON(s2.dep)), "CANCELLED"); want("รายชื่อ·รอบยกเลิก", await roster(SA, cc.session, cc.ckey, ON(s2.dep)), "CANCELLED"); want("ส่ง·รอบยกเลิก", await submit(SA, cc.session, cc.ckey, [ev(s2.b.paid2!.id, 1)], ON(s2.dep)), "CANCELLED");
    eq(out, [], "เหตุที่ผิด"); eq([await evCountDep(s.dep.id), await evCountDep(s2.dep.id)], [0, 0], "ไม่เขียน");
  });
  await st("LR-2", "[service] otherDay (D4): เปิดรายชื่อวันเดินทาง (เวลาไทย) ⇒ false · วันก่อนหน้า ⇒ true แต่ไม่บล็อก — รายชื่อ ok และเช็กอินวันนั้น ⇒ APPLIED", async () => {
    await needLK(); const s = await scene({ only: ["paid2"] }); const c = await crewOf(s.dep); const prev = new Date(s.dep.startsAt.getTime() - 26 * HOUR);
    const same = R(V(await roster(SA, c.session, c.ckey, ON(s.dep)), "วันเดินทาง").vm), other = await roster(SA, c.session, c.ckey, prev);
    ok(other.ok === true, `วันอื่นถูกบล็อก: ${fmt(other)}`); eq([same.otherDay, R(other.vm).otherDay], [false, true], "otherDay");
    const e = ev(s.b.paid2!.id, 2); eq([itemOf(await submit(SA, c.session, c.ckey, [e], prev), String(e.eventKey)).result, (await ckOf(s.b.paid2!.id)).pax], ["APPLIED", 2], "เช็กอินวันอื่น");
  });

  section("AT", "ข้อโจมตี — คุกกี้ปลอม/ข้ามร้าน/หลังเพิกถอน · eventKey ชนข้ามผู้กระทำ · เช็กอินพร้อมกันขณะลดจำนวนคน · สถานะ HOLD/CANCELLED/NO_SHOW/TRAVELLED");
  await st("AT-1", "[service] คุกกี้ลิงก์ปลอม: MAC สุ่ม · สลับ linkId (MAC ของลิงก์อื่น) · userId พนักงาน · ตัดท้าย/ต่อท้าย · ชนิดอื่น ⇒ UNAUTHORIZED ไม่ throw · คุกกี้ร้าน B ใช้กับ shop A / แปลง linkId ร้าน A ด้วย MAC ร้าน B ⇒ ปฏิเสธ · หลังเพิกถอน + ออกลิงก์ใหม่ คุกกี้เดิมยังตาย · ไม่มีแถว", async () => {
    await needLK(); const s = await scene({ only: ["paid2"] }); const c = await crewOf(s.dep), c2 = await crewOf(s.dep);
    const [, , mac1] = c.session.split(".");
    const bad: unknown[] = [`cs1.${c.linkId}.${randomBytes(32).toString("base64url")}`, `cs1.${c2.linkId}.${mac1}`, `cs1.${USR.ck}.${mac1}`, `cs1.${c.linkId}`, `${c.session}x`, c.session.slice(0, -1), `cs2.${c.linkId}.${mac1}`, "", 42, null, { v: c.session }, [c.session]];
    const out: string[] = [];
    for (const f of bad) { for (const r of [await roster(SA, f as string, clientKey(), ON(s.dep)), await submit(SA, f as string, clientKey(), [ev(s.b.paid2!.id, 2)], ON(s.dep))]) if (!(r.ok === false && CREW_DEAD.includes(String(r.code)))) out.push(`${fmt(f).slice(0, 30)}: ${fmt(r).slice(0, 80)}`); }
    eq(out, [], "คุกกี้ปลอมที่ผ่าน");
    const sB = await scene({ prod: "B", only: ["paid2"] }); const vB = await issueB(sB.dep); const kB = clientKey();
    const rdB = await redeem(SB, String(vB.token), kB, new Date(sB.dep.startsAt.getTime() - HOUR)); ok(rdB.ok === true, `แลกร้าน B (ตัวควบคุม): ${fmt(rdB)}`); const sessB = String(R(rdB.cookie).value);
    V(await roster(SB, sessB, kB, ON(sB.dep)), "คุกกี้ร้าน B กับ shop B (ตัวควบคุม)");
    const [, linkB, macB] = sessB.split(".");
    codeR(await roster(SA, sessB, clientKey(), ON(s.dep)), CREW_DEAD, "คุกกี้ร้าน B กับ shop A");
    codeR(await roster(SA, `cs1.${c.linkId}.${macB}`, clientKey(), ON(s.dep)), CREW_DEAD, "linkId ร้าน A + MAC ร้าน B");
    codeR(await roster(SB, `cs1.${c.linkId}.${macB}`, clientKey(), ON(s.dep)), CREW_DEAD, "linkId ร้าน A ที่ shop B");
    codeR(await roster(SB, `cs1.${c.linkId}.${mac1}`, clientKey(), ON(s.dep)), CREW_DEAD, "คุกกี้ร้าน A ทั้งก้อนที่ shop B");
    ok(linkB !== c.linkId, "linkId ซ้ำข้ามร้าน");
    V(await call(T("revokeCrewLink"), ctxOf("oa", s.dep), { crewLinkId: c.linkId }), "เพิกถอน"); await crewOf(s.dep);
    codeR(await roster(SA, c.session, c.ckey, ON(s.dep)), CREW_DEAD, "คุกกี้เดิมหลังออกลิงก์ใหม่");
    eq([await evCountDep(s.dep.id), await evCountDep(sB.dep.id)], [0, 0], "ไม่เขียน");
  });
  await st("AT-2", "[service] eventKey ชนข้ามผู้กระทำ (มติรอบ 2 ข้อ 1): ลิงก์ G1 · ลิงก์ G2 · พนักงาน ส่งคีย์เดียวกันบนการจองเดียว ⇒ แต่ละรายได้ผลของตัวเอง (APPLIED ×3 · ไม่ใช่ DUPLICATE · ไม่เห็นผลของผู้อื่น) · 3 แถว actorRef ต่างกัน · G1 ส่งซ้ำ ⇒ DUPLICATE ค่าไม่ขยับ", async () => {
    await needLK(); const s = await scene({ only: ["part3"] }); const b = s.b.part3!.id; const g1 = await crewOf(s.dep), g2 = await crewOf(s.dep); const K = `ck:same:${STAMP}${hex(3)}`;
    const a = itemOf(await submit(SA, g1.session, g1.ckey, [ev(b, 1, { key: K })], ON(s.dep)), K);
    const bb = itemOf(await submit(SA, g2.session, g2.ckey, [ev(b, 2, { key: K })], ON(s.dep)), K);
    const cc = itemOf(await rec("ck", s.dep, [ev(b, 3, { key: K })]), K);
    eq([a.result, bb.result, cc.result, (await ckOf(b)).pax], ["APPLIED", "APPLIED", "APPLIED", 3], "ผล");
    ok(!("originalResult" in bb) && !("originalResult" in cc), `เห็นผลของผู้อื่น: ${fmt([bb, cc])}`);
    const rows = await q<Rec>(`SELECT "actorRef" FROM "TripCheckinEvent" WHERE "departureId" = $1 AND "eventKey" = $2 ORDER BY "actorRef"`, [s.dep.id, K]);
    eq(rows.map((x) => x.actorRef), [g1.linkId, g2.linkId, USR.ck].sort(), "แถว");
    const d = itemOf(await submit(SA, g1.session, g1.ckey, [ev(b, 3, { key: K })], ON(s.dep)), K); eq([d.result, (await ckOf(b)).pax, await evCountDep(s.dep.id)], ["DUPLICATE", 3, 3], "G1 ส่งซ้ำ");
  });
  await st("AT-3", "[service] เช็กอินพร้อมกันขณะการจองถูกลดจำนวนคน: ธุรกรรมอื่นถือการจอง FOR UPDATE + ลดที่นั่ง 3 → 2 · 8 เช็กอิน paxCount 3 ยิงระหว่างนั้น · commit ⇒ ทุกคำขอ ok · ค่า 2 (ใช้ที่นั่งใหม่ใต้ล็อก) · ไม่เกินที่นั่ง · ค่าคงที่ CK1–CK4 ผ่าน", async () => {
    await needCK(); const s = await scene({ only: ["part3"] }); const b = s.b.part3!.id;
    const it = (await q<Rec>(`SELECT id FROM "TripBookingItem" WHERE "bookingId" = $1 AND kind = 'SEAT'`, [b]))[0]; ok(it, "ไม่มีรายการที่นั่ง");
    const cl = await pool.connect(); let rs: Rec[] = [];
    try {
      await cl.query("BEGIN"); await cl.query(`SELECT id FROM "TripBooking" WHERE id = $1 FOR UPDATE`, [b]);
      await cl.query(`UPDATE "TripBookingItem" SET qty = 2, "amountMinor" = $2, "amountSatang" = $2 WHERE id = $1`, [it!.id, PRICE * 2]);
      const ps = Promise.all(Array.from({ length: 8 }, (_, i) => rec("ck", s.dep, [ev(b, 3, { dev: `rd${i}` })])));
      await sleep(600); await cl.query("COMMIT");
      rs = await withTimer(ps, 90_000, "AT-3");
    } catch (e) { try { await cl.query("ROLLBACK"); } catch { /* */ } throw e; } finally { cl.release(); }
    eq(rs.filter((r) => r.ok !== true).map((r) => fmt(r).slice(0, 80)), [], "คำขอล้ม");
    eq((await ckOf(b)).pax, 2, "ค่า (ที่นั่งใหม่)"); eq((await invCk([tA])).filter((x) => x.endsWith(b)), [], "ค่าคงที่");
  });
  await st("AT-4", "[service] สถานะ: TRAVELLED · NO_SHOW (ยังไม่มีแถวปิด) · HOLD · CANCELLED ⇒ เช็กอินพนักงาน/ลิงก์ REJECTED ค่า 0 · ไม่อยู่ในรายชื่อลิงก์/พนักงาน · การจองที่ถูกยกเลิกหลังเช็กอิน (มติรอบ 2 ก): checkedInPax คงเดิม · undo ⇒ ปฏิเสธ · เช็กอินใหม่ ⇒ REJECTED · แถวเหตุการณ์เดิมยังอยู่", async () => {
    await needUndo(); await needLK(); CR("loadStaffCheckinRoster"); const s = await scene({ only: ["hold1", "canc2", "conf2"] });
    const tr = await mkBooking(s.dep, "tr2", "TRAVELLED", 2), ns = await mkBooking(s.dep, "ns2", "NO_SHOW", 2); const bad = [tr, ns, s.b.hold1!, s.b.canc2!];
    const es = bad.map((x) => ev(x.id, 1)); const r = await rec("ck", s.dep, es); eq(es.map((e) => itemOf(r, String(e.eventKey)).result), bad.map(() => "REJECTED"), "พนักงาน");
    const c = await crewOf(s.dep); const es2 = bad.map((x) => ev(x.id, 1)); const r2 = await submit(SA, c.session, c.ckey, es2, ON(s.dep)); eq(es2.map((e) => itemOf(r2, String(e.eventKey)).result), bad.map(() => "REJECTED"), "ลิงก์");
    const es3 = bad.map((x) => ev("", 1, { qr: pay(tA, x.code) })); const r3 = await submit(SA, c.session, c.ckey, es3, ON(s.dep)); eq(es3.map((e) => itemOf(r3, String(e.eventKey)).result), bad.map(() => "REJECTED"), "ลิงก์ QR");
    eq(await Promise.all(bad.map(async (x) => (await ckOf(x.id)).pax)), [0, 0, 0, 0], "ค่า");
    const cr = rowsOfVm(V(await roster(SA, c.session, c.ckey, ON(s.dep)), "รายชื่อลิงก์")).map((x) => x.bookingId), sr = await staffRoster("ck", s.dep); const srIds = rowsOfVm(sr).map((x) => x.bookingId);
    eq(bad.filter((x) => cr.includes(x.id) || srIds.includes(x.id)).map((x) => x.status), [], "อยู่ในรายชื่อ");
    const b = s.b.conf2!.id; V(await rec("ck", s.dep, [ev(b, 2)]), "เช็กอินก่อนยกเลิก"); const n0 = (await evRows(b)).length;
    await q(`UPDATE "TripBooking" SET status = 'CANCELLED', "cancelledAt" = now() WHERE id = $1`, [b]);
    const u = await undo("ck", s.dep, { bookingId: b, paxCount: 0, expectedCheckedInPax: 2, eventKey: `un:cx:${hex(5)}` }); ok(u.ok === false, `undo หลังยกเลิก: ${fmt(u)}`);
    const e = ev(b, 2); eq(itemOf(await rec("ck", s.dep, [e]), String(e.eventKey)).result, "REJECTED", "เช็กอินหลังยกเลิก");
    eq([(await ckOf(b)).pax, (await ckOf(b)).epoch, (await evRows(b)).filter((x) => x.result === "APPLIED").length, (await evRows(b)).length - n0], [2, 0, 1, 1], "ค่าคงเดิม · ประวัติคงอยู่ · แถว REJECTED ใหม่ 1");
  });

  // ═══════════════ NB-6… หลังมีงาน ═══════════════
  await st("NB-6", "[service] ใบรายชื่อ T1.4 หลังเช็กอิน/ยกเลิกเช็กอิน/ลิงก์ บนรอบเดียวกัน: ทุกใบไม้ของ VM ตั้งต้น (NB-4) เท่าเดิม (ช่องใหม่ที่เพิ่มไม่นับ)", async () => {
    await needUndo(); await needLK(); const s = NB_SCENE; ok(s && NB_BASE.dep, "ไม่มีค่าตั้งต้น (NB-4 ล้ม)");
    V(await rec("ck", s!.dep, Object.values(s!.b).map((b) => ev(b.id, b.seats))), "เช็กอิน");
    await undo("ck", s!.dep, { bookingId: s!.b.part3!.id, paxCount: 1, expectedCheckedInPax: 3, eventKey: `un:nb:${STAMP}` });
    const c = await crewOf(s!.dep); await submit(SA, c.session, c.ckey, [ev(s!.b.conf2!.id, 2)], ON(s!.dep));
    const r = await call(P(TRI, "loadManifestVM"), { tenantId: tA, actorUserId: USR.oa }, { unitId: uA, departureId: s!.dep.id }, { now: ON(s!.dep, -HOUR) });
    ok(r.ok === true, `loadManifestVM: ${fmt(r)}`); const after = flatten(r.vm);
    eq(Object.entries(NB_BASE.flat).filter(([k, v]) => !isDeepStrictEqual(after[k], v)).slice(0, 5).map(([k, v]) => `${k}: ${fmt(v)} → ${fmt(after[k])}`), [], "ใบไม้ที่เปลี่ยน");
  });
  await st("NB-7", "[service] วอเชอร์เดิม: payload ของการจองที่เช็กอินแล้วเท่าเดิม และ verify ยังได้ code เดิม (เช็กอินไม่หมุน/ไม่เผาวอเชอร์)", async () => {
    await needCK(); const s = await scene({ only: ["paid2"] }); const p0 = pay(tA, s.b.paid2!.code);
    V(await rec("ck", s.dep, [ev(s.b.paid2!.id, 2)]), "เช็กอิน");
    eq([pay(tA, s.b.paid2!.code), P(BSI, "verifyBookVoucherQr")(tA, p0)], [p0, s.b.paid2!.code], "วอเชอร์");
  });

  // ═══════════════ มติผู้คุม รอบ 5 (หลังผู้ตรวจความปลอดภัยอิสระ · scratchpad/t1.5/review-code-a1.md) — ข้อที่โค้ด da591e18e ยังแดงจนกว่ารอบแก้เดียวจะเสร็จ ═══════════════
  section("R5", "มติรอบ 5: CK-15 CK-16 · LK-16…LK-23 · PM-10 · FT-1 · RP-1 · MG-14 (MJ-1…MJ-4 · MN-1 MN-2 MN-4 MN-5 MN-7 MN-8 MN-9 MN-11 MN-13)");
  await st("CK-15", "[service] ย้ายการจองไปรอบอื่นหลังเช็กอิน (MJ-1 · เส้นจริง T1.6: ร้านยกเลิกรอบ → ทางออก MOVE): ที่รอบปลายทาง checkedInPax 0 · checkinAt NULL · checkinEpoch เพิ่ม · รายชื่อรอบปลายทางแสดง 0 · คิวเก่า (epoch เดิม) ที่ส่งเข้ารอบปลายทาง ⇒ ไม่ APPLIED", async () => {
    await needCK(); const cancel = T("cancelDepartureWithBookings"), resolve = T("resolveCancelledBooking"); CR("loadStaffCheckinRoster");
    // การจองต้องมี snapshot จริง (เส้นย้ายของ T1.6 อ่าน lines/travel/paymentSchedule) ⇒ จองด้วยบริการขายจริง quoteTrips + bookTripsNow (PAY_LATER ⇒ CONFIRMED) แบบ qc-trips-t1.6 mkBk
    const src = await mkDep("A"), dst = await mkDep("A", { date: new Date(Date.parse(`${src.date}T00:00:00Z`) + 3 * 24 * HOUR).toISOString().slice(0, 10) }); const pA = PRD.A as Prod;
    await q(`UPDATE "TripDeparture" SET "startsAt" = "startsAt" + interval '3 minutes', "endsAt" = "endsAt" + interval '3 minutes', "cutoffAt" = "cutoffAt" + interval '3 minutes' WHERE id = $1`, [dst.id]); /* นอกตาราง 7 นาทีของ mkDep — กันชน unique (สินค้า, ตัวเลือก, startsAt) กับรอบที่ข้ออื่นสร้างทีหลัง */
    if (!(await q(`SELECT 1 FROM "TripPrice" WHERE "productId" = $1`, [pA.id])).length) await insertRow("TripPrice", { id: rid("pr"), tenantId: tA, unitId: uA, productId: pA.id, optionId: null, paxTypeId: pA.adult, cabinTypeId: null, seasonId: null, departureId: null, currency: "THB", amountMinor: PRICE, weekdayMask: null, priority: 0, updatedAt: new Date() });
    const t00 = new Date(src.startsAt.getTime() - 10 * 24 * HOUR); /* ก่อนเวลาปิดรับจอง (T6 cutoff) */ const sctx = ctxOf("oa", src, { now: t00 }); const lines = [{ productKind: "TRIP", unitId: uA, productId: pA.id, slotId: src.id, optionId: pA.opt, pax: [{ paxTypeId: pA.adult, qty: 2 }], extras: [] }];
    const qt = V(await call(T("quoteTrips"), sctx, { lines }, {}), "ฉากย้ายรอบ: quoteTrips");
    const bk = await call(T("bookTripsNow"), sctx, { quote: { lines }, quoteId: qt.quoteId, quoteExpiresAt: qt.expiresAt, idempotencyKey: `n${hex(6)}`, booker: { name: "ลูกค้าย้ายรอบ ทดสอบ", phone: `08${String(10_000_000 + Number.parseInt(hex(3), 16)).slice(-8)}` }, pay: { method: "PAY_LATER" } }, {});
    ok(bk.ok === true, `ฉากย้ายรอบ: bookTripsNow ${fmt(bk)}`); const b = { id: String(R(asArr(bk.value)[0]).bookingId) };
    const t0 = new Date(src.startsAt.getTime() - 3 * HOUR), tC = new Date(src.startsAt.getTime() - 2 * HOUR), tM = new Date(tC.getTime() + 30 * MIN);
    V(await rec("ck", src, [ev(b.id, 2)], { now: t0 }), "เช็กอินที่รอบต้นทาง"); eq((await ckOf(b.id)).pax, 2, "ก่อนย้าย");
    const tc = { tenantId: tA, actorUserId: USR.oa };
    const cr = await call(cancel, tc, { unitId: uA, departureId: src.id, expectedVersion: num((await q<Rec>(`SELECT version FROM "TripDeparture" WHERE id = $1`, [src.id]))[0]?.version), kind: "EXTERNAL", reason: "คลื่นลมแรง ประกาศเตือนภัย ทดสอบ", confirmBookings: 1, idempotencyKey: `cd${hex(6)}` }, { now: tC });
    ok(cr.ok === true, `ฉากย้ายรอบ (T1.6 ยกเลิกรอบ) ตั้งไม่สำเร็จ: ${fmt(cr)}`);
    const mv = await call(resolve, tc, { unitId: uA, bookingId: b.id, expectedVersion: num((await bkRow(b.id)).version), choice: "MOVE", targetDepartureId: dst.id, consent: { channel: "PHONE", at: new Date(tM.getTime() - 10 * MIN).toISOString(), note: "ลูกค้ายินยอมย้ายวันทางโทรศัพท์ ทดสอบเช็กอิน" }, idempotencyKey: `mv${hex(6)}` }, { now: tM });
    ok(mv.ok === true, `ฉากย้ายรอบ (T1.6 MOVE) ตั้งไม่สำเร็จ: ${fmt(mv)}`);
    const row = await bkRow(b.id); eq(row.departureId, dst.id, "การจองอยู่รอบปลายทาง");
    eq([num(row.checkedInPax), row.checkinAt ?? null, Number(num(row.checkinEpoch)) >= 1], [0, null, true], "ค่าเช็กอินที่รอบปลายทาง [pax, checkinAt, epoch เพิ่ม]");
    const sr = await staffRoster("ck", dst, { now: ON(dst) }); ok(sr.ok === true, `รายชื่อรอบปลายทาง: ${fmt(sr)}`); eq(num(rowOf(rowsOfVm(sr), b.id).checkedInPax), 0, "รายชื่อรอบปลายทาง");
    const old = ev(b.id, 2, { epoch: 0, dev: "offOld" }); const it = itemOf(await rec("ck", dst, [old], { now: ON(dst) }), String(old.eventKey));
    ok(it.result !== "APPLIED", `คิวเก่า epoch 0 ที่รอบปลายทาง: ${fmt(it)}`); eq((await ckOf(b.id)).pax, 0, "หลังคิวเก่า");
  });
  await st("CK-16", "[service] ลดที่นั่งหลังเช็กอิน (MN-2): เช็กอิน 3 แล้วร้านลดเหลือ 2 ที่ ⇒ ค่าที่ส่งออก (รายชื่อพนักงาน/ลิงก์ · ผลเหตุการณ์ถัดไป · บันทึกไกด์) ไม่เกิน 2 — ฐานจะเก็บค่าเดิมก็ได้ (ไม่ต้องเขียนกลับ)", async () => {
    await needCR(); CR("loadStaffCheckinRoster"); const s = await scene({ only: ["part3"] }); const b = s.b.part3!.id;
    V(await rec("ck", s.dep, [ev(b, 3)]), "เช็กอิน 3"); const it = (await q<Rec>(`SELECT id FROM "TripBookingItem" WHERE "bookingId" = $1 AND kind = 'SEAT'`, [b]))[0];
    await q(`UPDATE "TripBookingItem" SET qty = 2, "amountMinor" = $2, "amountSatang" = $2 WHERE id = $1`, [it?.id, PRICE * 2]);
    try {
      const c = await crewOf(s.dep);
      const sr = rowOf(rowsOfVm(await staffRoster("ck", s.dep)), b), cr = rowOf(rowsOfVm(V(await roster(SA, c.session, c.ckey, ON(s.dep)), "รายชื่อลิงก์")), b);
      const e = ev(b, 3); const r = itemOf(await rec("ck", s.dep, [e]), String(e.eventKey));
      V(await crewReport(SA, c.session, c.ckey, { incident: "ลดที่นั่ง" }, ON(s.dep)), "บันทึก"); const rp = (await reportRows(s.dep.id))[0] ?? {};
      eq([num(sr.checkedInPax), num(cr.checkedInPax), num(r.checkedInPax), num(rp.paxCheckedIn) as number <= (num(rp.paxExpected) as number)], [2, 2, 2, true], "ค่าที่ส่งออก [พนักงาน, ลิงก์, ผลเหตุการณ์, บันทึก ≤ ที่คาด]");
    } finally { await q(`UPDATE "TripBookingItem" SET qty = 3, "amountMinor" = $2, "amountSatang" = $2 WHERE id = $1`, [it?.id, PRICE * 3]); }
  });
  await st("LK-16", "[service] ลิงก์คนขับ (MJ-2): รถผูก 1 การจองจาก 3 ⇒ รายชื่อแถวเดียว · มีชื่อย่อ/จำนวน/จุดรับ+เวลา · ทั้งก้อนไม่มีคีย์ unpaid · docsIncomplete · code · voucherDigest · ไม่มีรหัสการจองใดของรอบ · การจองที่ไม่อยู่บนรถไม่ปรากฏ id", async () => {
    await needLK(); const s = await scene({ only: ["part3", "conf2", "paid2"] });
    const run = await insertRow("TripVehicleRun", { id: rid("run"), tenantId: tA, unitId: uA, departureId: s.dep.id, resourceId: rid("res"), stops: JSON.stringify([{ bookingId: s.b.conf2!.id, place: PK.p2, note: PK.n2, time: PK.t2 }]), updatedAt: new Date() });
    const d = await crewOf(s.dep, "DRIVER", { vehicleRunId: run }); const vm = R(V(await roster(SA, d.session, d.ckey, ON(s.dep)), "รายชื่อคนขับ").vm); const rows = asArr(vm.rows);
    eq(rows.length, 1, "จำนวนแถว"); const j = JSON.stringify(rows[0]); ok(j.includes(PK.p2) && j.includes(PK.t2), `จุดรับ/เวลา: ${j.slice(0, 200)}`);
    const keys: string[] = []; const walk = (x: unknown) => { if (Array.isArray(x)) x.forEach(walk); else if (x && typeof x === "object") for (const [k, v] of Object.entries(x as Rec)) { keys.push(k); walk(v); } }; walk(vm);
    eq([...new Set(keys.filter((k) => /^(unpaid|docsIncomplete|code|voucherDigest)$/.test(k)))], [], "คีย์ต้องห้ามของคนขับ");
    const all = JSON.stringify(vm); eq(Object.values(s.b).filter((x) => all.includes(x.code)).map((x) => x.status), [], "รหัสการจองในก้อน");
    ok(!all.includes(s.b.part3!.id) && !all.includes(s.b.paid2!.id), "การจองที่ไม่อยู่บนรถ");
  });
  await st("LK-17", "[service] เพดานต่อลิงก์ (MJ-3): ลิงก์เดียว เปลี่ยน clientKey ทุกคำขอ ⇒ ต้องเจอ RATE_LIMITED ภายใน 250 คำขอ/นาที · เหตุการณ์ขยะ (การจองสุ่ม ถูกปฏิเสธ) 50 ต่อคำขอ เวลาเดินทีละ 2 นาที ⇒ ต้องชนเพดานสะสมภายใน 2,000 เหตุการณ์ · ลิงก์อื่นของรอบเดียวกันยังใช้ได้", async () => {
    await needLK(); const s = await scene({ only: ["paid2"] }); const c = await crewOf(s.dep); let a = -1;
    for (let i = 0; i < 250 && a < 0; i++) { const r = await roster(SA, c.session, clientKey(), ON(s.dep)); if (r.code === "RATE_LIMITED") a = i; }
    ok(a >= 0, "250 คำขอ (clientKey ใหม่ทุกครั้ง) ไม่เจอ RATE_LIMITED"); INFO.push(`LK-17 เพดานต่อลิงก์/นาที: RATE_LIMITED ที่ครั้งที่ ${a + 1}`);
    const j = await crewOf(s.dep); let b = -1;
    for (let i = 0; i < 40 && b < 0; i++) { const r = await submit(SA, j.session, clientKey(), Array.from({ length: 50 }, () => ev(rid("junk"), 1)), new Date(ON(s.dep).getTime() + i * 2 * MIN)); if (r.code === "RATE_LIMITED") b = i; else ok(r.ok === true || VALIDATION.includes(String(r.code)), `ชุดขยะ ${i}: ${fmt(r).slice(0, 120)}`); }
    ok(b >= 0, "เหตุการณ์ขยะ 2,000 รายการไม่ชนเพดานสะสมต่อลิงก์"); INFO.push(`LK-17 เพดานสะสม: RATE_LIMITED ที่ชุดที่ ${b + 1} (×50)`);
    const o = await crewOf(s.dep); V(await roster(SA, o.session, o.ckey, ON(s.dep)), "ลิงก์อื่น");
  });
  await st("LK-18", "[service] บันทึกไกด์ ≤ 20 แถวต่อลิงก์ (MJ-3): ส่ง 21 ครั้ง (clientKey ใหม่ · เวลาเดิน) ⇒ ครั้งที่ 21 ปฏิเสธ (RATE_LIMITED) · 20 แถว · ร้านอ่านได้ทุกแถวของรอบ (2 ลิงก์ + พนักงาน = 22 แถว · ไม่ใช่เฉพาะล่าสุด)", async () => {
    await needCR(); const s = await scene({ only: ["paid2"] }); const c = await crewOf(s.dep), c2 = await crewOf(s.dep); const rs: Rec[] = [];
    for (let i = 0; i < 21; i++) rs.push(await crewReport(SA, c.session, clientKey(), { incident: `บันทึก ${alpha(6)}` }, new Date(ON(s.dep).getTime() + i * 2 * MIN)));
    eq([rs.slice(0, 20).every((r) => r.ok === true), rs[20]?.ok === false && String(rs[20]?.code) === "RATE_LIMITED"], [true, true], `ผล 20 แรก ok · ครั้งที่ 21 RATE_LIMITED (${fmt(rs[20]).slice(0, 120)})`);
    V(await crewReport(SA, c2.session, clientKey(), { incident: "ลิงก์สอง" }, ON(s.dep, 3 * HOUR)), "ลิงก์ที่สอง"); V(await staffReport("ck", s.dep, { incident: "พนักงาน" }, { now: ON(s.dep, 3 * HOUR) }), "พนักงาน");
    eq((await reportRows(s.dep.id)).length, 22, "แถวในฐาน");
    const lr = await shopReports("oa", s.dep, { now: ON(s.dep, 4 * HOUR) }); ok(lr.ok === true, `ร้านอ่าน: ${fmt(lr)}`); eq(reportsOfRes(lr).length, 22, "แถวที่ร้านเห็น");
  });
  await st("LK-19", "[service] ทางลิงก์ ≤ 50 เหตุการณ์/คำขอ (MJ-3 ข): 51 ⇒ VALIDATION ทั้งคำขอ ไม่มีแถว · 50 ⇒ ok · ทางพนักงานยัง 200 (ตัวควบคุม)", async () => {
    await needLK(); const s = await scene({ only: ["paid2", "part3"] }); const c = await crewOf(s.dep);
    codeR(await submit(SA, c.session, c.ckey, Array.from({ length: 51 }, () => ev(s.b.paid2!.id, 1)), ON(s.dep)), VALIDATION, "ลิงก์ 51"); eq(await evCountDep(s.dep.id), 0, "51 ไม่เขียน");
    const r = await submit(SA, c.session, clientKey(), Array.from({ length: 50 }, () => ev(s.b.paid2!.id, 1)), ON(s.dep)); ok(r.ok === true && resultsOf(r).length === 50, `ลิงก์ 50: ${fmt(r).slice(0, 120)}`);
    const st2 = await rec("ck", s.dep, Array.from({ length: 200 }, () => ev(s.b.part3!.id, 1))); ok(st2.ok === true && resultsOf(st2).length === 200, `พนักงาน 200: ${fmt(st2).slice(0, 120)}`);
  });
  await st("LK-20", "[service] หน่วยที่ปิดใช้ (MN-5): ลิงก์ของหน่วย uA2 ที่ถูกตั้ง ARCHIVED / PAUSED ⇒ แลก/รายชื่อ/ส่ง ⇒ LINK_GONE|UNAUTHORIZED ไม่มีแถว · คืน ACTIVE ⇒ ใช้ได้ (ตัวควบคุม)", async () => {
    await needLK(); const s = await scene({ prod: "A2", only: ["paid2"] }); const c = await crewOf(s.dep); const out: string[] = [];
    try {
      for (const stt of ["ARCHIVED", "PAUSED"]) {
        await q(`UPDATE "BusinessUnit" SET status = $2 WHERE id = $1`, [uA2, stt]);
        for (const [n, r] of [["แลก", await redeem(SA, c.token, clientKey(), ON(s.dep))], ["รายชื่อ", await roster(SA, c.session, c.ckey, ON(s.dep))], ["ส่ง", await submit(SA, c.session, clientKey(), [ev(s.b.paid2!.id, 2)], ON(s.dep))]] as [string, Rec][])
          if (!(r.ok === false && CREW_DEAD.includes(String(r.code)))) out.push(`${stt}·${n}: ${fmt(r).slice(0, 80)}`);
      }
    } finally { await q(`UPDATE "BusinessUnit" SET status = 'ACTIVE' WHERE id = $1`, [uA2]); }
    eq(out, [], "ลิงก์ของหน่วยที่ปิดใช้ที่ยังใช้ได้"); eq(await evCountDep(s.dep.id), 0, "ไม่เขียน");
    V(await roster(SA, c.session, clientKey(), ON(s.dep)), "คืน ACTIVE");
  });
  await st("LK-21", "[service] ชื่อย่อ (MN-9): \"นาย สมชาย ใจดี\" ⇒ \"สมชาย ใ.\" · \"นางสาว มาลี ศรีสุข\" ⇒ \"มาลี ศ.\" · \"Mr. John Smith\" ⇒ \"John S.\" · ช่องชื่อเป็นเบอร์ \"0812345678\" / อีเมล \"somchai@x.com\" ⇒ ไม่มีตัวเลข/อีเมลในรายชื่อ (null ได้)", async () => {
    await needLK(); const dep = await mkDep("A"); const names = ["นาย สมชาย ใจดี", "นางสาว มาลี ศรีสุข", "Mr. John Smith", "0812345678", "somchai@x.com"]; const bs: Bk[] = [];
    for (const [i, n] of names.entries()) { const b = await mkBooking(dep, `nm${i}`, "PAID", 1); const py = await insertRow("Party", { id: rid("py"), tenantId: tA, kind: "PERSON", name: n, updatedAt: new Date() }); await q(`UPDATE "TripBooking" SET "bookerPartyId" = $2 WHERE id = $1`, [b.id, py]); bs.push(b); }
    const c = await crewOf(dep); const rows = rowsOfVm(V(await roster(SA, c.session, c.ckey, ON(dep)), "รายชื่อ")); const j = (i: number) => JSON.stringify(rowOf(rows, bs[i]!.id));
    eq([j(0).includes("สมชาย ใ.") && !j(0).includes("นาย"), j(1).includes("มาลี ศ.") && !j(1).includes("นางสาว"), j(2).includes("John S.") && !j(2).includes("Mr")], [true, true, true], `คำนำหน้า: ${[j(0), j(1), j(2)].map((x) => x.slice(0, 90)).join(" | ")}`);
    eq([j(3).includes("0812345678") || j(3).includes("812345678"), j(4).includes("@")], [false, false], `เบอร์/อีเมลในช่องชื่อ: ${j(3).slice(0, 90)} | ${j(4).slice(0, 90)}`);
  });
  await st("LK-22", "[service] คุกกี้ (MN-7 · ใบ §5): ลิงก์สองรอบของร้านเดียวกัน ⇒ คุกกี้แยกกัน (ชื่อหรือ path ต่างกัน) และใช้พร้อมกันได้แต่ละรอบเห็นรอบตัวเอง · คุกกี้ที่เซ็นด้วยกุญแจอื่น (กุญแจเก่า) ⇒ UNAUTHORIZED · คุกกี้รอบ 1 ส่งการจองรอบ 2 ⇒ NOT_THIS_TRIP", async () => {
    await needLK(); const s1 = await scene({ only: ["paid2"] }), s2 = await scene({ only: ["paid2"] }); const c1 = await crewOf(s1.dep), c2 = await crewOf(s2.dep);
    const k1 = R(c1.redeem.cookie), k2 = R(c2.redeem.cookie); ok(k1.name !== k2.name || k1.path !== k2.path, `คุกกี้สองรอบชนกัน (ชื่อ ${String(k1.name)} path ${String(k1.path)}) — แลกลิงก์ที่สองทับลิงก์แรก`);
    const v1 = JSON.stringify(R(V(await roster(SA, c1.session, c1.ckey, ON(s1.dep)), "รอบ 1").vm)), v2 = JSON.stringify(R(V(await roster(SA, c2.session, c2.ckey, ON(s2.dep)), "รอบ 2").vm));
    ok(v1.includes(s1.b.paid2!.id) && !v1.includes(s2.b.paid2!.id) && v2.includes(s2.b.paid2!.id) && !v2.includes(s1.b.paid2!.id), "รายชื่อปนรอบ");
    const oldMac = createHmac("sha256", `qc-old-secret-${"x".repeat(40)}`).update(`trips.crew.session.v1:${tA}:${c1.linkId}`).digest("base64url");
    codeR(await roster(SA, `cs1.${c1.linkId}.${oldMac}`, clientKey(), ON(s1.dep)), CREW_DEAD, "กุญแจเก่า");
    const e = ev(s2.b.paid2!.id, 2); eq(itemOf(await submit(SA, c1.session, c1.ckey, [e], ON(s1.dep)), String(e.eventKey)).reason, "NOT_THIS_TRIP", "ข้ามรอบ");
  });
  await st("LK-23", "[service] ไม่มีกุญแจ (SESSION_SECRET ว่าง/สั้น) ⇒ แลก/รายชื่อ/ส่ง ปิดทั้งหมด (ok:false · ไม่ throw) ไม่มีแถว — ตัวนับอัตราล่มฉีดไม่ได้โดยไม่แก้โค้ดผลิตภัณฑ์ ⇒ ตรวจโค้ด: platform/trips-crew.ts ไม่ใช้ผลแบบปล่อยผ่านของ checkRateLimitDb (ต้องมีทางปิดเมื่อตัวนับล่ม แบบ trips-public)", async () => {
    await needLK(); const s = await scene({ only: ["paid2"] }); const c = await crewOf(s.dep); const saved = process.env.SESSION_SECRET; const out: string[] = [];
    try {
      for (const k of ["", "short"]) {
        process.env.SESSION_SECRET = k;
        for (const [n, r] of [["แลก", await redeem(SA, c.token, clientKey(), ON(s.dep))], ["รายชื่อ", await roster(SA, c.session, clientKey(), ON(s.dep))], ["ส่ง", await submit(SA, c.session, clientKey(), [ev(s.b.paid2!.id, 2)], ON(s.dep))]] as [string, Rec][])
          if (r.ok !== false) out.push(`กุญแจ "${k ? "สั้น" : "ว่าง"}"·${n}: ${fmt(r).slice(0, 80)}`);
      }
    } finally { if (saved === undefined) delete process.env.SESSION_SECRET; else process.env.SESSION_SECRET = saved; }
    eq(out, [], "ทางที่ไม่ปิดเมื่อไม่มีกุญแจ"); eq(await evCountDep(s.dep.id), 0, "ไม่เขียน");
    const src = stripComments(read(CREW_PLATFORM));
    ok(!/checkRateLimitDb\s*\(/.test(src) || /count\s*===?\s*undefined|LIMITER_DOWN|limiterDown/.test(src), "platform/trips-crew.ts ใช้ checkRateLimitDb แบบปล่อยผ่านเมื่อตัวนับล่ม (ไม่มีทางปิด)");
  });
  await st("PM-10", "[pure] ระดับ \"ใช้งาน\" (MJ-4): permissionsForLevel(trips, USE) ไม่มี trips.trip.close · trips.booking.fix · trips.ops.share · มี trips.ops.checkin · isSensitiveKey ของ 3 คีย์ = true · ของ checkin = false", () => {
    const pfl = P(LVI, "permissionsForLevel"), sens = P(LVI, "isSensitiveKey"); const use = R(pfl("trips", "USE", {}));
    eq([use["trips.trip.close"] === true, use["trips.booking.fix"] === true, use["trips.ops.share"] === true, use["trips.ops.checkin"] === true], [false, false, false, true], "ระดับใช้งาน");
    eq(["trips.trip.close", "trips.booking.fix", "trips.ops.share", "trips.ops.checkin"].map((k) => sens(k) === true), [true, true, true, false], "isSensitiveKey");
  });
  await st("AU-1", "[service] audit ฝั่งลิงก์ (MN-1): แลกลิงก์ ⇒ มีแถว audit ใหม่อ้างลิงก์ · ผู้ถือลิงก์ส่งบันทึก ⇒ มีแถว audit ใหม่อ้างลิงก์ · ทุกแถวไม่มีโทเค็น/คุกกี้/ข้อความบันทึก", async () => {
    await needCR(); const s = await scene({ only: ["paid2"] }); const v = V(await issue("oa", s.dep, { role: "GUIDE" }), "ออก"); const id = String(R(v.link).id); const tok = String(v.token);
    const cnt = async () => (await q<Rec>(`SELECT action, "actorType"::text AS t, "before", "after", "targetId", "actorId" FROM "AuditLog" WHERE "tenantId" = $1 AND ("targetId" = $2 OR "actorId" = $2 OR "after"::text LIKE $3 OR "before"::text LIKE $3)`, [tA, id, `%${id}%`]));
    const a0 = (await cnt()).length; const k = clientKey(); const rd = await redeem(SA, tok, k, ON(s.dep, -HOUR)); ok(rd.ok === true, `แลก: ${fmt(rd)}`); const a1 = (await cnt()).length;
    const mk = `qcaud${alpha(10)}`; V(await crewReport(SA, String(R(rd.cookie).value), k, { incident: mk }, ON(s.dep)), "ส่งบันทึก"); const rows = await cnt();
    eq([a1 > a0, rows.length > a1], [true, true], `แถว audit [หลังแลก ${a0}→${a1}, หลังบันทึก →${rows.length}]`);
    const txt = JSON.stringify(rows); eq([tok, String(R(rd.cookie).value), mk].filter((x) => txt.includes(x)).length, 0, "audit มีโทเค็น/คุกกี้/ข้อความ");
  });
  await st("TR-1", "[service] รายชื่อเกินเพดาน (MN-4): รอบที่มีการจองเช็กอินได้ 530 รายการ ⇒ ถ้ารายชื่อตัด (แถว < 530) ต้องมีธง truncated = true (ทั้งลิงก์ไกด์และพนักงาน) · คนขับเห็นการจองบนรถของตัวเองแม้รหัสเรียงท้ายสุด (กรองก่อน LIMIT)", async () => {
    await needLK(); CR("loadStaffCheckinRoster"); const dep = await mkDep("A"); const base = await mkBooking(dep, "tc", "PAID", 1);
    await q(`INSERT INTO "TripBooking" SELECT (jsonb_populate_record(NULL::"TripBooking", to_jsonb(b) || jsonb_build_object('id', b.id || 'x' || g, 'code', 'TR-QA' || lpad(g::text, 4, '0'), 'publicTokenHash', md5(b.id || g::text) || md5(g::text || b.id)))).* FROM "TripBooking" b, generate_series(1, 529) g WHERE b.id = $1`, [base.id]);
    await q(`INSERT INTO "TripBookingItem" SELECT (jsonb_populate_record(NULL::"TripBookingItem", to_jsonb(i) || jsonb_build_object('id', i.id || 'x' || g, 'bookingId', i."bookingId" || 'x' || g))).* FROM "TripBookingItem" i, generate_series(1, 529) g WHERE i."bookingId" = $1`, [base.id]);
    const last = `${base.id}x529`; await q(`UPDATE "TripBooking" SET code = 'TR-ZZZZ9' WHERE id = $1`, [last]);
    const run = await insertRow("TripVehicleRun", { id: rid("run"), tenantId: tA, unitId: uA, departureId: dep.id, resourceId: rid("res"), stops: JSON.stringify([{ bookingId: last, place: PK.p1, time: PK.t1 }]), updatedAt: new Date() });
    const c = await crewOf(dep); const gv = R(V(await roster(SA, c.session, c.ckey, ON(dep)), "ไกด์").vm); const sv = await staffRoster("ck", dep); ok(sv.ok === true, `พนักงาน: ${fmt(sv).slice(0, 120)}`);
    const out: string[] = []; for (const [n, vm] of [["ไกด์", gv], ["พนักงาน", R(sv.vm)]] as [string, Rec][]) { const len = asArr(vm.rows).length; if (len < 530 && vm.truncated !== true) out.push(`${n}: ${len} แถว truncated=${fmt(vm.truncated)}`); if (len >= 530) INFO.push(`TR-1 ${n} ไม่ตัด (${len})`); }
    eq(out, [], "ตัดเงียบ");
    const d = await crewOf(dep, "DRIVER", { vehicleRunId: run }); const dv = R(V(await roster(SA, d.session, d.ckey, ON(dep)), "คนขับ").vm);
    eq(asArr(dv.rows).map((x) => x.bookingId), [last], "คนขับเห็นการจองบนรถ (รหัสเรียงท้าย)");
  });
  await st("FT-1", "[code] (MN-13) มีเพียง src/lib/platform/trips-crew.ts ที่เรียกบริการฝั่งลิงก์ crewRoster|crewRecordCheckins|crewSubmitReport|crewSessionOf|crewLinkByToken (นอกจากไฟล์ที่ประกาศ trips/crew.ts และ facade trips/index.ts)", () => {
    const walk = (d: string): string[] => readdirSync(join(ROOT, d)).flatMap((f) => { const p = `${d}/${f}`; return statSync(join(ROOT, p)).isDirectory() ? walk(p) : /\.tsx?$/.test(f) ? [p] : []; });
    const users = walk("src").filter((f) => !["src/lib/modules/trips/crew.ts", "src/lib/modules/trips/index.ts"].includes(f) && /\b(crewRoster|crewRecordCheckins|crewSubmitReport|crewSessionOf|crewLinkByToken)\b/.test(stripComments(read(f))));
    eq(users, [CREW_PLATFORM], "ไฟล์ที่เรียกบริการฝั่งลิงก์");
  });
  await st("RP-1", "[service] บันทึกไกด์ (MN-8 · NT-6): ข้อความ <script> เก็บดิบและคืนดิบ (จอ escape เอง) · เลขไทย ๐๘๑๒๓๔๕๖๗๘ ⇒ VALIDATION NOTE_HAS_CONTACT · 501 และ 1,001 ตัว ⇒ VALIDATION NOTE_TOO_LONG · ไม่ข้ามหน่วย (บันทึกของรอบหน่วย uA2 ไม่อยู่ในรอบ uA · อ่านรอบ uA โดยอ้างหน่วย uA2 ⇒ NOT_FOUND)", async () => {
    await needCR(); const s = await scene({ only: ["paid2"] }); const s2 = await scene({ prod: "A2", only: ["paid2"] }); const c = await crewOf(s.dep), c2 = await crewOf(s2.dep);
    const xss = `<script>alert("qc${alpha(5)}")</script> & "x"`; V(await crewReport(SA, c.session, c.ckey, { incident: xss }, ON(s.dep)), "script");
    eq((await reportRows(s.dep.id)).map((x) => x.incident), [xss], "เก็บดิบ"); const lr = await shopReports("oa", s.dep); ok(reportsOfRes(lr).some((x) => x.incident === xss), `คืนดิบ: ${fmt(lr).slice(0, 160)}`);
    const th = await crewReport(SA, c.session, c.ckey, { incident: "โทรหาลูกค้าที่ ๐๘๑๒๓๔๕๖๗๘" }, ON(s.dep)); eq([th.code, reasonOf(th)], ["VALIDATION", "NOTE_HAS_CONTACT"], "เลขไทย");
    for (const n of [501, 1001]) { const r = await crewReport(SA, c.session, c.ckey, { incident: "ก".repeat(n) }, ON(s.dep)); eq([r.code, reasonOf(r)], ["VALIDATION", "NOTE_TOO_LONG"], `${n} ตัว`); }
    const mk = `qcuaii${alpha(8)}`; V(await crewReport(SA, c2.session, c2.ckey, { incident: mk }, ON(s2.dep)), "รอบหน่วย uA2");
    ok(!fmt(await shopReports("oa", s.dep)).includes(mk), "บันทึกข้ามหน่วย"); codeR(await shopReports("oa", s.dep, { unit: uA2 }), ["NOT_FOUND"], "อ้างหน่วย uA2");
  });
  await st("MG-14", "[db|code] tender NONE ใช้ได้กับแถวรับรู้รายได้เท่านั้น (MN-11 ข): แบบ CHECK ในฐาน (RECEIVED/REFUNDED/RETAINED/PASS_THROUGH_PAID/CREDIT_ISSUED + NONE ⇒ 23514 · REVENUE_RECOGNISED + NONE ผ่าน) หรือแบบบังคับในบริการ (ทุกจุดในโค้ดที่เขียน tender NONE อยู่คู่ REVENUE_RECOGNISED + ทางรับเงินปฏิเสธ NONE) — บันทึกว่าพบแบบใด", async () => {
    needMG(); needFx(); const s = await scene({ only: ["paid2"] });
    const me = (kind: string): Rec => ({ id: rid("me"), tenantId: tA, unitId: uA, bookingId: s.b.paid2?.id, kind, amountSatang: 1, vatSatang: 0, passThroughSatang: 0, tender: "NONE", postingStatus: "UNPOSTED", idempotencyKey: `qc:${hex(8)}` });
    const kinds = ["REVENUE_RECOGNISED", "RECEIVED", "REFUNDED", "RETAINED", "PASS_THROUGH_PAID", "CREDIT_ISSUED"]; const full = await codesC(kinds.map((k) => ["TripMoneyEvent", me(k)] as [string, Rec])); const r = code5(full);
    if (r[0] === "" && full.slice(1).every((x) => /^23514:.*tender/i.test(x))) { INFO.push(`MG-14 พบแบบ CHECK ในฐาน (${fmt(full.slice(1).map((x) => x.split(":")[1]))})`); return; }
    eq(r[0], "", "REVENUE_RECOGNISED + NONE ต้องผ่าน");
    const walk = (d: string): string[] => readdirSync(join(ROOT, d)).flatMap((f) => { const p = `${d}/${f}`; return statSync(join(ROOT, p)).isDirectory() ? walk(p) : /\.tsx?$/.test(f) ? [p] : []; });
    const bad: string[] = [];
    for (const f of walk("src/lib")) { const L = stripComments(read(f)).split("\n"); L.forEach((l, i) => { if (/tender["']?\s*[:=,]\s*["'`]NONE["'`]|'NONE'\s*(,|\))/.test(l) && /TripMoneyEvent|tender/.test(L.slice(Math.max(0, i - 6), i + 6).join(" ")) && !/REVENUE_RECOGNISED/.test(L.slice(Math.max(0, i - 6), i + 6).join(" "))) bad.push(`${f}:${i + 1}`); }); }
    const pr = await call(P(TRI, "recordTripPayment"), ctxOf("oa", s.dep), { bookingId: s.b.paid2?.id, amountSatang: 1, tender: "NONE", idempotencyKey: `qcpay${hex(6)}` });
    eq([bad, pr.ok === false], [[], true], `แบบบังคับในบริการ (CHECK ในฐานได้ ${fmt(r)})`); INFO.push(`MG-14 ไม่พบ CHECK ในฐาน (${fmt(r)}) — ผ่านแบบบังคับในบริการ`);
  });

  section("CO", "คอลัมน์ TripBooking.closedOutAt (มติรอบ 4 ข้อ 6) — nullable · รอบ a1 ไม่มีโค้ดเขียน");
  await st("CO-1", "[db+code] closedOutAt: timestamp NULL ไม่มีค่าเริ่ม · down.sql DROP COLUMN · ไฟล์ของ a1 (trips/ops*.ts · crew*.ts · platform/trips-crew.ts) ไม่อ้างถึง · หลังทุกข้อของชุดนี้ การจองของร้านชั่วคราวมี closedOutAt NULL ทั้งหมด", async () => {
    needMG(); const m = await colMap("TripBooking"); const c = m.get("closedOutAt"); if (!c) nb("TripBooking.closedOutAt ยังไม่ลงฐาน QC");
    eq([c!.udt_name, c!.is_nullable, c!.column_default], ["timestamp", "YES", null], "ชนิด");
    ok(/DROP\s+COLUMN[^;]*"closedOutAt"/i.test(stripComments(downSql())), "down.sql ไม่ DROP closedOutAt");
    const files = A1_FILES(); ok(files.length >= 3, `ไฟล์ a1 ${fmt(files)}`); eq(files.filter((f) => /closedOutAt/.test(stripComments(read(f)))), [], "ไฟล์ a1 ที่อ้าง closedOutAt");
    eq(Number((await q<{ n: number }>(`SELECT count(*)::int AS n FROM "TripBooking" WHERE "tenantId" = ANY($1::text[]) AND "closedOutAt" IS NOT NULL`, [[tA, tB]]))[0]?.n), 0, "การจองที่มี closedOutAt");
  });

  await st("PC-11", "[service] ปิดท้าย: ไม่มีคำขอออกนอกเครื่องตลอดการรัน · ค่าคงที่เช็กอินของร้านชั่วคราวสะอาด", async () => {
    eq(BLOCKED, [], "คำขอออกนอก"); eq(await invCk([tA, tB]), [], "ค่าคงที่");
  });
  exitCode = cks.some((c) => c.res !== "PASS") ? 1 : 0;
} catch (e) {
  record("FATAL", "ข้อสอบล้มกลางทาง (ไม่ควรเกิด)", "FAIL", errMsg(e));
  exitCode = 1;
} finally {
  try { await cleanupTenants(tenantIds); await cleanupUsers(); } catch (e) { console.log(`  ⚠️ cleanup: ${errMsg(e)}`); }
  try { const left = await q<{ n: number }>(`SELECT count(*)::int AS n FROM "Tenant" WHERE slug LIKE $1`, [`${SLUG}%`]); const lu = await q<{ n: number }>(`SELECT count(*)::int AS n FROM "User" WHERE email LIKE $1`, [`${EMAIL_PREFIX}%`]); console.log(`  ฟิกซ์เจอร์ค้างหลังลบ: ${left[0]?.n ?? "?"} ร้าน · ${lu[0]?.n ?? "?"} ผู้ใช้`); } catch { /* */ }
  try { const dbm = await tryImport("@/lib/core/db"); const p = asRec(dbm.mod?.prisma); const dc = p?.$disconnect; if (typeof dc === "function") await (dc as AnyFn).call(p); } catch { /* */ }
  await pool.end().catch(() => undefined);
  globalThis.fetch = REAL_FETCH;
}

const failed = cks.filter((c) => c.res === "FAIL"), skipped = cks.filter((c) => c.res === "SKIP");
const passed = cks.length - failed.length - skipped.length;
const groupsOut: Record<string, string> = {};
for (const c of cks) { const g = c.id.replace(/-(\d+|X)$/, ""); const [p0, t0] = (groupsOut[g] ?? "0/0").split("/").map(Number); groupsOut[g] = `${(p0 ?? 0) + (c.res === "PASS" ? 1 : 0)}/${(t0 ?? 0) + 1}`; }
const P0_IDS = /^(PC-\d+|NB-[1-5])$/;
const notBuilt = failed.filter((c) => c.why.includes(NB)).map((c) => c.id);
const broken = failed.filter((c) => !notBuilt.includes(c.id) && (P0_IDS.test(c.id) || c.id === "FATAL")).map((c) => c.id);
const otherRed = failed.filter((c) => !notBuilt.includes(c.id) && !broken.includes(c.id)).map((c) => c.id);
console.log(`\n===== QC TRIPS T1.5a1 · migration + สิทธิ์ + เช็กอิน/ออฟไลน์ + ลิงก์ทีมงาน =====\nผ่าน ${passed}/${cks.length} · ไม่ผ่าน ${failed.length} · ข้าม ${skipped.length}`);
console.log(`ต่อกลุ่ม: ${Object.entries(groupsOut).map(([g, v]) => `${g} ${v}`).join(" · ")}`);
console.log(`แดง "ยังไม่สร้าง": ${notBuilt.join(" ") || "ไม่มี"} · พัง (ข้อสอบ/ฟิกซ์เจอร์/P0): ${broken.join(" ") || "ไม่มี"} · แดงอื่น: ${otherRed.join(" ") || "ไม่มี"}`);
for (const i of INFO) console.log(`ℹ️ ${i}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ suite: LABEL, total: cks.length, passed, failed: failed.map((c) => c.id), notBuilt, broken, otherRed, skipped: skipped.map((c) => c.id), groups: groupsOut })}`);
process.exit(exitCode);
