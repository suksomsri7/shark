// ─────────────────────────────────────────────────────────────
// trips/agency-portal-read.ts — ตัวอ่านสรุปหน้าแรกของพอร์ทัลเอเจนซี่ (ตาราง TripBooking) · RUN TRIPS A2.1a (ใบสั่ง ledger/trips-briefs/A2.1.md §6 + มติผู้คุม D6 · รอบ 2 ข้อ 2 ข้อ 11)
//   agentSalesOf: ยอดขาย · การจอง · คน · คอมฯ หักแล้ว (NETTED ไม่ VOID) · คอมฯ ลิงก์ (effectiveLinkCommission ตัวเดียวกับผลลิงก์) · เดินทางแล้ว — ตามวันสร้างการจองในเขตเวลาร้าน
//   agentUpcomingOf: การจองของบัญชีที่เดินทางวันนี้..+7 วัน (≤ 10 แถว · รหัส · วัน · คน · สถานะ · ไม่มีข้อมูลผู้จอง OQ158)
//
// 🔴 ผู้เรียก = agency/agent-portal.ts หลังประตูพอร์ทัลเท่านั้น (fitness F18.5) — tenantId/agentAccountId/agentUserId มาจากขอบเขตที่ประตูสร้าง ไม่ใช่จากคำขอ
// 🔴 "การจองของบัญชีนี้" = agentAccountId ?? บัญชีของลิงก์ (กติกาเดียวกับ attributedAgentOf · ทำในคิวรีเดียว) · SALES ⇒ + agentUserId = ตัวเอง (D6)
// 🔴 หน่วย = AgentAccount.unitIds ของบัญชี (ว่าง = ทุกหน่วย) · ไม่มีสูตรเงินใหม่ (ยอดจาก snapshot · คอมฯ จากแถว AgentCommission / effectiveLinkCommission)
// 🔴 อ่านอย่างเดียว · tenantDb เท่านั้น
// ─────────────────────────────────────────────────────────────
import { Prisma } from "@prisma/client";
import { tenantDb } from "@/lib/core/db";
import { effectiveLinkCommission } from "./agency-link-core";
import { clawbackSplitOf } from "./close-core"; // TRIPS A2.5a1 ▸ แยกคอมฯ/VAT ของส่วนที่คืน (ตัวเดียวกับปิดทริป) ◂
import { localToUtc, normalizeTimezone, utcToLocal } from "./departures-core";
import { mulDivHalfUp } from "./money-math"; // TRIPS A2.5a1 ◂
import { allotLeftOf } from "./quota"; // TRIPS A2.3a ▸ โควตาที่เหลือ (ตัวเดียวกับทางขาย) ◂

const ID_RE = /^[A-Za-z0-9_-]{1,128}$/;
/** สถานะ "ขายแล้ว" (§G.1) — ไม่นับ HOLD (รอรับยอดส่ง) PENDING EXPIRED CANCELLED */
const SOLD: ReadonlySet<string> = new Set(["CONFIRMED", "PART_PAID", "PAID", "TRAVELLED", "NO_SHOW"]);
const AFTER_TRAVEL: ReadonlySet<string> = new Set(["TRAVELLED", "NO_SHOW"]);
/** TRIPS A2.3a M2 ▸ คอมฯ "รอเดินทาง" = netted ของการจองที่ยืนยันแล้วและยังไม่เดินทาง (ชุดเดียวกับ ACTIVE_SQL) ◂ */
const AWAITING: ReadonlySet<string> = new Set(["CONFIRMED", "PART_PAID", "PAID"]);
const num = (v: unknown): number => (typeof v === "bigint" ? Number(v) : typeof v === "number" ? v : typeof v === "string" && /^-?\d+$/.test(v) ? Number(v) : 0);
const isRec = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
/** ชื่อทริปสองภาษา (en ว่าง ⇒ th · กติกาเดียวกับแค็ตตาล็อกพอร์ทัล) */
const titleOf = (v: Record<string, unknown>): { th: string; en: string } => {
  const th = typeof v.th === "string" ? v.th : "";
  return { th, en: typeof v.en === "string" ? v.en : th };
};

export type AgentPortalReadQuery = { tenantId: string; agentAccountId: string; agentUserId: string | null; now: Date };
export type AgentSalesValue = {
  bookings: number; pax: number; saleSatang: number; nettedSatang: number; linkSatang: number; travelledSatang: number; fromYmd: string; toYmd: string;
  /** TRIPS A2.3a M2: Σ netted ของ CONFIRMED/PART_PAID/PAID (ลูปเดิม · ไม่เพิ่มคิวรี) — portalHome ไม่ส่งช่องนี้ */
  awaitingSatang: number;
};
/** งานเสริมหลังจอ b (A2.1): title {th,en} ของทริป · localDate ของรอบ · startsAt (ISO) · startTime "HH:mm" เวลาของหน่วยของการจอง — join ในคิวรีเดิม (ไม่เพิ่มคิวรี) */
export type AgentUpcomingRow = { code: string; travelDate: string; pax: number; status: string; title: { th: string; en: string } | null; localDate: string | null; startsAt: string | null; startTime: string | null };

type Scope = { tenantId: string; agentAccountId: string; agentUserId: string | null; units: string[]; tz: string };
const okQuery = (q: unknown): q is AgentPortalReadQuery =>
  isRec(q) && typeof q.tenantId === "string" && ID_RE.test(q.tenantId) && typeof q.agentAccountId === "string" && ID_RE.test(q.agentAccountId) &&
  (q.agentUserId === null || (typeof q.agentUserId === "string" && ID_RE.test(q.agentUserId))) && q.now instanceof Date && Number.isFinite(q.now.getTime());

/** หน่วยของบัญชี + เขตเวลาร้าน (หน่วยแรกของบัญชี · ว่าง = หน่วย TRIPS แรกของร้าน) — บัญชีไม่มีในร้าน ⇒ null */
async function scopeOf(q: AgentPortalReadQuery): Promise<Scope | null> {
  const db = tenantDb({ tenantId: q.tenantId });
  const acc = (await db.$queryRaw<{ unitIds: string[] }[]>`SELECT "unitIds" FROM "AgentAccount" WHERE "id" = ${q.agentAccountId} AND "tenantId" = ${q.tenantId}`)[0];
  if (!acc) return null;
  const units = acc.unitIds ?? [];
  const u = (await db.$queryRaw<{ settings: unknown }[]>`
    SELECT "settings" FROM "BusinessUnit" WHERE "tenantId" = ${q.tenantId} AND "type" = 'TRIPS' AND (cardinality(${units}::text[]) = 0 OR "id" = ANY(${units}::text[])) ORDER BY "id" LIMIT 1`)[0];
  const tz = normalizeTimezone(isRec(u?.settings) ? u.settings.timezone : null);
  return { tenantId: q.tenantId, agentAccountId: q.agentAccountId, agentUserId: q.agentUserId, units, tz };
}

/** ช่วงวันสร้างการจอง [from, to) ของเดือน/ปีปัจจุบันในเขตเวลาร้าน */
function periodOf(tz: string, now: Date, period: "MONTH" | "YEAR"): { from: Date; to: Date; fromYmd: string; toYmd: string } {
  const ymd = utcToLocal(tz, now).ymd;
  const y = Number(ymd.slice(0, 4)), m = Number(ymd.slice(5, 7));
  const pad = (n: number) => String(n).padStart(2, "0");
  const fromYmd = period === "YEAR" ? `${y}-01-01` : `${y}-${pad(m)}-01`;
  const toYmd = period === "YEAR" ? `${y + 1}-01-01` : m === 12 ? `${y + 1}-01-01` : `${y}-${pad(m + 1)}-01`;
  return { from: localToUtc(tz, fromYmd, 0), to: localToUtc(tz, toYmd, 0), fromYmd, toYmd };
}

/**
 * TRIPS A2.5a1 ▸ คอมฯ สุทธิ (ไม่รวม VAT) ของแถว NETTED ที่ไม่ VOID: EARNED ⇒ earnedSatang · อื่น ⇒ C − Cr — clawbackSatang ที่เก็บไว้รวม VAT ของคอมฯ แล้ว (Cr + Vcr)
 * ห้ามลบออกจาก C ตรง ๆ · แยกไม่ได้ (ข้อมูลเก่าผิดรูป) ⇒ ตามสัดส่วน C / (C + Vc) · ไม่ต่ำกว่า 0 ◂
 */
function nettedCommissionOf(c: { status: string | null; C: number; Vc: number; S: number; earned: number | null }, payableSatang: number, passThroughSatang: number): number {
  if (c.status === null) return 0;
  if (c.status === "EARNED" && c.earned !== null) return c.earned;
  const split = clawbackSplitOf({ C: c.C, Vc: c.Vc, S: c.S, base: payableSatang - passThroughSatang, payableSatang, passThroughSatang });
  const back = split ? split.Cr : c.C + c.Vc > 0 ? mulDivHalfUp(c.S, c.C, c.C + c.Vc) : 0;
  return Math.max(0, c.C - back);
}

/**
 * สรุปยอดของบัญชี (OWNER/ADMIN/ACCOUNTING = ทั้งบัญชี · SALES = agentUserId ตัวเอง) ตามวันสร้างการจองในช่วงเดือน/ปีนี้ของร้าน:
 * การจอง/คน/ยอดขาย = การจองที่ขายแล้ว (Σ snapshot.totals.payableSatang) ทั้งทางพอร์ทัลและลิงก์ · คอมฯ หักแล้ว = AgentCommission NETTED ไม่ VOID (คอมฯ − ส่วนที่คืน ไม่รวม VAT ทั้งคู่) ·
 * คอมฯ ลิงก์ = effectiveLinkCommission (สองบรรทัดไม่หักกลบ · A1.8 :167) · เดินทางแล้ว = คอมฯ หักแล้วของการจอง TRAVELLED/NO_SHOW (คอมฯ ลิงก์ "ถึงกำหนด" = หนี้ มติรอบ 2 ข้อ 11)
 */
export async function agentSalesOf(q: AgentPortalReadQuery & { period?: "MONTH" | "YEAR" }): Promise<AgentSalesValue | null> {
  if (!okQuery(q)) return null;
  const s = await scopeOf(q);
  if (!s) return null;
  const p = periodOf(s.tz, q.now, q.period === "YEAR" ? "YEAR" : "MONTH");
  const sales = s.agentUserId;
  const rows = await tenantDb({ tenantId: s.tenantId }).$queryRaw<{
    status: string; isLink: boolean; payable: unknown; pt: unknown; clawbackRule: string | null; snapComm: unknown; pax: unknown; cStatus: string | null; cComm: unknown; cVat: unknown; cBack: unknown; cEarned: unknown; payout: unknown; rcv: unknown; rcvPt: unknown; rfd: unknown; rfdPt: unknown;
  }[]>`
    SELECT b."status", (b."agentAccountId" IS NULL) AS "isLink",
      b."policySnapshot"->'totals'->>'payableSatang' AS "payable", b."policySnapshot"->'totals'->>'passThroughSatang' AS "pt",
      b."policySnapshot"->'commission'->>'clawbackRule' AS "clawbackRule", b."policySnapshot"->'commission'->>'commissionSatang' AS "snapComm",
      (SELECT COALESCE(sum(i."qty"), 0)::int FROM "TripBookingItem" i WHERE i."bookingId" = b."id" AND i."tenantId" = b."tenantId" AND i."kind" = 'SEAT' AND i."active") AS "pax",
      n."status" AS "cStatus", n."commissionSatang" AS "cComm", n."vatSatang" AS "cVat", n."clawbackSatang" AS "cBack", n."earnedSatang" AS "cEarned",
      (SELECT c."commissionSatang" FROM "AgentCommission" c WHERE c."bookingKind" = 'TRIP' AND c."bookingId" = b."id" AND c."tenantId" = b."tenantId" AND c."settleMode" = 'PAYOUT' ORDER BY c."id" LIMIT 1) AS "payout",
      (SELECT COALESCE(sum(e."amountSatang"), 0)::bigint FROM "TripMoneyEvent" e WHERE e."bookingId" = b."id" AND e."tenantId" = b."tenantId" AND e."kind" = 'RECEIVED') AS "rcv",
      (SELECT COALESCE(sum(e."passThroughSatang"), 0)::bigint FROM "TripMoneyEvent" e WHERE e."bookingId" = b."id" AND e."tenantId" = b."tenantId" AND e."kind" = 'RECEIVED') AS "rcvPt",
      (SELECT COALESCE(sum(e."amountSatang"), 0)::bigint FROM "TripMoneyEvent" e WHERE e."bookingId" = b."id" AND e."tenantId" = b."tenantId" AND e."kind" = 'REFUNDED') AS "rfd",
      (SELECT COALESCE(sum(e."passThroughSatang"), 0)::bigint FROM "TripMoneyEvent" e WHERE e."bookingId" = b."id" AND e."tenantId" = b."tenantId" AND e."kind" = 'REFUNDED') AS "rfdPt"
    FROM "TripBooking" b LEFT JOIN "AgentLink" l ON l."id" = b."linkId" AND l."tenantId" = b."tenantId"
      LEFT JOIN "AgentCommission" n ON n."bookingKind" = 'TRIP' AND n."bookingId" = b."id" AND n."tenantId" = b."tenantId" AND n."agentAccountId" = ${s.agentAccountId} AND n."settleMode" = 'NETTED' AND n."status" <> 'VOID' /* ≤ 1 แถว: UNIQUE (bookingKind, bookingId, agentAccountId) */
    WHERE b."tenantId" = ${s.tenantId} AND b."createdAt" >= ${p.from} AND b."createdAt" < ${p.to}
      AND (b."agentAccountId" = ${s.agentAccountId} OR (b."agentAccountId" IS NULL AND l."agentAccountId" = ${s.agentAccountId}))
      AND (${sales === null}::boolean OR b."agentUserId" = ${sales ?? ""})
      AND (cardinality(${s.units}::text[]) = 0 OR b."unitId" = ANY(${s.units}::text[]))`;
  const out: AgentSalesValue = { bookings: 0, pax: 0, saleSatang: 0, nettedSatang: 0, linkSatang: 0, travelledSatang: 0, fromYmd: p.fromYmd, toYmd: p.toYmd, awaitingSatang: 0 };
  for (const r of rows) {
    if (SOLD.has(r.status)) {
      out.bookings += 1;
      out.pax += num(r.pax);
      out.saleSatang += num(r.payable);
    }
    const netted = nettedCommissionOf({ status: r.cStatus, C: num(r.cComm), Vc: num(r.cVat), S: num(r.cBack), earned: r.cEarned === null ? null : num(r.cEarned) }, num(r.payable), num(r.pt)); // TRIPS A2.5a1 ◂
    out.nettedSatang += netted;
    if (AFTER_TRAVEL.has(r.status)) out.travelledSatang += netted;
    if (AWAITING.has(r.status)) out.awaitingSatang += netted; // TRIPS A2.3a M2 ◂
    if (r.isLink) {
      out.linkSatang += effectiveLinkCommission({
        status: r.status,
        commissionSatang: r.payout === null || r.payout === undefined ? num(r.snapComm) : num(r.payout),
        clawbackRule: typeof r.clawbackRule === "string" ? r.clawbackRule : null,
        payableSatang: num(r.payable),
        passThroughSatang: num(r.pt),
        receivedSatang: num(r.rcv),
        receivedPassThroughSatang: num(r.rcvPt),
        refundedSatang: num(r.rfd),
        refundedPassThroughSatang: num(r.rfdPt),
      });
    }
  }
  return out;
}

/** การจองของบัญชี (ทางพอร์ทัล) ที่เดินทางวันนี้..+7 วันของร้าน · ไม่ยกเลิก/หมดอายุ · ≤ 10 แถว · SALES = ของตัวเอง */
export async function agentUpcomingOf(q: AgentPortalReadQuery): Promise<AgentUpcomingRow[] | null> {
  if (!okQuery(q)) return null;
  const s = await scopeOf(q);
  if (!s) return null;
  const today = utcToLocal(s.tz, q.now).ymd;
  const until = new Date(Date.parse(`${today}T00:00:00Z`) + 7 * 86_400_000).toISOString().slice(0, 10);
  const sales = s.agentUserId;
  const rows = await tenantDb({ tenantId: s.tenantId }).$queryRaw<{ code: string; travelDate: Date; status: string; pax: unknown; title: unknown; depDate: unknown; startsAt: unknown; settings: unknown }[]>`
    SELECT b."code", b."travelDate", b."status",
      (SELECT COALESCE(sum(i."qty"), 0)::int FROM "TripBookingItem" i WHERE i."bookingId" = b."id" AND i."tenantId" = b."tenantId" AND i."kind" = 'SEAT' AND i."active") AS "pax",
      p."title", d."localDate" AS "depDate", d."startsAt", u."settings"
    FROM "TripBooking" b
      LEFT JOIN "TripProduct" p ON p."id" = b."productId" AND p."tenantId" = b."tenantId"
      LEFT JOIN "TripDeparture" d ON d."id" = b."departureId" AND d."tenantId" = b."tenantId"
      LEFT JOIN "BusinessUnit" u ON u."id" = b."unitId" AND u."tenantId" = b."tenantId"
    WHERE b."tenantId" = ${s.tenantId} AND b."agentAccountId" = ${s.agentAccountId} AND b."travelDate" BETWEEN ${today}::date AND ${until}::date
      AND b."status" NOT IN ('CANCELLED', 'EXPIRED')
      AND (${sales === null}::boolean OR b."agentUserId" = ${sales ?? ""})
      AND (cardinality(${s.units}::text[]) = 0 OR b."unitId" = ANY(${s.units}::text[]))
    ORDER BY b."travelDate", b."code" LIMIT 10`;
  return rows.map((r) => {
    const at = r.startsAt instanceof Date && Number.isFinite(r.startsAt.getTime()) ? r.startsAt : null;
    const m = at ? utcToLocal(isRec(r.settings) ? r.settings.timezone : null, at).minutes : null;
    return {
      code: r.code, travelDate: r.travelDate instanceof Date ? r.travelDate.toISOString().slice(0, 10) : String(r.travelDate).slice(0, 10), pax: num(r.pax), status: r.status,
      title: isRec(r.title) ? titleOf(r.title) : null,
      localDate: r.depDate instanceof Date ? r.depDate.toISOString().slice(0, 10) : typeof r.depDate === "string" ? r.depDate.slice(0, 10) : null,
      startsAt: at ? at.toISOString() : null,
      startTime: m === null ? null : `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`,
    };
  });
}

// ═══════════════ TRIPS A2.2a ▸ การจองของฉัน · รายละเอียด · ฟีดแจ้งเตือน (ใบ A2.2 §2.1 §2.4 · มติรอบ 1 MINOR 1–8 · รอบ 2 ข้อ 3) ═══════════════
// 🔴 ผู้เรียก = agency/agent-portal.ts หลังประตูพอร์ทัลเท่านั้น (fitness F18.5) · "ของฉัน" = b.agentAccountId = บัญชีนี้ ∧ b.linkId IS NULL (การจองผ่านลิงก์ = ลูกค้าของร้าน · X-12)
// 🔴 ทุกคิวรีกรอง tenantId + agentAccountId + หน่วยของบัญชี (unitIds ว่าง = ทุกหน่วย) · SALES ⇒ + agentUserId = ตัวเอง (D6) · hold ทั้งบัญชี (TripHold ไม่เก็บผู้ถือ)
// 🔴 ผลเป็นแถวดิบภายใน trips — ผู้เรียกสร้าง VM จากรายการช่องอนุญาต (portal-core) · ไม่มีสูตรเงิน (ยอดส่งร้าน/คอมฯ = คอลัมน์ของการจอง)
// 🔴 รายการ = คิวรีเดียวต่อหน้า (คอลัมน์ย่อยต่อแถวอยู่ใน SQL เดียว · ไม่มี N+1 จากโค้ด)
export type AgentBookingsStatus = "ALL" | "HOLD" | "ACTIVE" | "NAMES_MISSING" | "CANCELLED";
export type AgentBookingsCursor = { td: string; k: 0 | 1; key: string };
/** A2.2b D1: from/to = null ⇒ ค่าเริ่ม วันนี้ (เขตเวลาร้าน) −7 / +60 คิดในคิวรีของขอบเขต (ไม่มีคิวรีเพิ่ม) */
export type AgentBookingsQuery = AgentPortalReadQuery & { status: AgentBookingsStatus; from: string | null; to: string | null; q: string | null; cursor: AgentBookingsCursor | null; limit: number };
/** ค่าเริ่มช่วงวันของ "การจองของฉัน" (วันนี้ตามเขตเวลาร้าน −7 · +60) */
export const AGENT_BOOKINGS_DEFAULT_DAYS = { before: 7, after: 60 } as const;
const addYmd = (ymd: string, n: number): string => new Date(Date.parse(`${ymd}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
export type AgentBookingRaw = {
  k: 0 | 1;
  key: string;
  code: string | null;
  agentRef: string | null;
  status: string;
  travelDate: string;
  title: unknown;
  startsAt: Date;
  pax: number;
  slots: number;
  pending: number;
  lead: string | null;
  holdExpiresAt: Date | null;
  /** A2.2b D2: เวลาที่จอง (TripBooking.createdAt) · แถวถือที่ = null */
  bookedAt: Date | null;
  /** A2.2b D12: วิธีจ่ายของการจอง · แถวถือที่ = null */
  payMethod: string | null;
};
/** สถานะที่ยังแก้รายชื่อ/ขาดรายชื่อได้ (ตรง passengers.ts AGENT_OPEN_STATUSES) */
const OPEN_SQL = ["HOLD", "PENDING", "CONFIRMED", "PART_PAID", "PAID"];
const ACTIVE_SQL = ["CONFIRMED", "PART_PAID", "PAID"];
const ymdText = (v: unknown): string => (v instanceof Date ? v.toISOString().slice(0, 10) : typeof v === "string" ? v.slice(0, 10) : "");
/** เขตเวลาของบัญชี (หน่วยแรก · ไม่มี ⇒ Asia/Bangkok) — ให้ผู้เรียกคิดค่าเริ่มของช่วงวัน */
export async function agentPortalTzOf(q: AgentPortalReadQuery): Promise<{ tz: string; units: string[] } | null> {
  if (!okQuery(q)) return null;
  const s = await scopeOf(q);
  return s ? { tz: s.tz, units: s.units } : null;
}
/** วันนี้ (เขตเวลาร้าน) */
export const agentTodayYmd = (tz: string, now: Date): string => utcToLocal(tz, now).ymd;
/** เวลาออกเดินทาง HH:MM ตามเขตเวลาร้าน */
export const agentTimeText = (tz: string, d: Date | string | null): string | null => {
  if (!d) return null;
  const m = utcToLocal(tz, new Date(d)).minutes;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
};
const likeOf = (q: string): string => `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

/**
 * หน้าเดียวของ "การจองของฉัน" (≤ limit+1 แถว · เรียง travelDate ↑ → hold ที่ยังถือ (k 0) ก่อนการจอง (k 1) → รหัส ↑) ·
 * hold ที่ยังถือ (ACTIVE ยังไม่หมด ไม่มีการจอง) แสดงเป็นแถว "ถือที่" ในมุมมอง ALL/HOLD (ไม่มีรหัส) · q ค้นรหัส/agentRef แบบไม่สนตัวพิมพ์ (% _ \ เป็นตัวอักษร)
 */
export async function agentBookingsOf(q: AgentBookingsQuery): Promise<{ rows: AgentBookingRaw[]; tz: string; from: string; to: string } | null>;
export async function agentBookingsOf(q: AgentBookingsQuery & AgentBookingsMoneyOpts): Promise<AgentBookingsMoneyValue | null>;
export async function agentBookingsOf(q: AgentBookingsQuery & Partial<AgentBookingsMoneyOpts>): Promise<{ rows: AgentBookingRaw[]; tz: string; from: string; to: string } | AgentBookingsMoneyValue | null> {
  if (!okQuery(q)) return null;
  // TRIPS A2.3a ▸ money:true = ทางตาราง/ส่งออก (คอลัมน์เงิน + ผู้ขาย + รอบยกเลิก · holds · counts) — money:false = SELECT เดิมทุกไบต์ (portalBookings) ◂
  if (q.money === true) return agentBookingsMoneyOf(q as AgentBookingsQuery & AgentBookingsMoneyOpts);
  const s = await scopeOf(q);
  if (!s) return null;
  // A2.2b D1: ค่าเริ่มช่วงวันคิดจากวันนี้ตามเขตเวลาร้าน (เลิกฝัง Asia/Bangkok)
  const today = utcToLocal(s.tz, q.now).ymd;
  const from = q.from ?? addYmd(today, -AGENT_BOOKINGS_DEFAULT_DAYS.before);
  const to = q.to ?? addYmd(today, AGENT_BOOKINGS_DEFAULT_DAYS.after);
  const sales = s.agentUserId;
  const st = q.status;
  const term = q.q === null ? null : likeOf(q.q);
  const withHolds = (st === "ALL" || st === "HOLD") && term === null;
  const c = q.cursor;
  const rows = await tenantDb({ tenantId: s.tenantId }).$queryRaw<(Omit<AgentBookingRaw, "travelDate" | "pax" | "slots" | "pending"> & { travelDate: unknown; pax: unknown; slots: unknown; pending: unknown })[]>`
    SELECT x.* FROM (
      SELECT 1 AS "k", b."code" AS "key", b."code", b."agentRef", b."status", b."travelDate", pr."title", d."startsAt", b."createdAt" AS "bookedAt", b."payMethod"::text AS "payMethod",
        (SELECT COALESCE(sum(i."qty"), 0)::int FROM "TripBookingItem" i WHERE i."bookingId" = b."id" AND i."tenantId" = b."tenantId" AND i."kind" = 'SEAT' AND i."active") AS "pax",
        (SELECT count(*)::int FROM "TripPassenger" p WHERE p."bookingId" = b."id" AND p."tenantId" = b."tenantId") AS "slots",
        (SELECT count(*)::int FROM "TripPassenger" p WHERE p."bookingId" = b."id" AND p."tenantId" = b."tenantId" AND p."formStatus" IN ('PENDING', 'NEEDS_FIX')) AS "pending",
        (SELECT NULLIF(p."fullName", '') FROM "TripPassenger" p WHERE p."bookingId" = b."id" AND p."tenantId" = b."tenantId" ORDER BY p."createdAt", p."id" LIMIT 1) AS "lead",
        (SELECT min(h."expiresAt") FROM "TripHold" h WHERE h."bookingId" = b."id" AND h."tenantId" = b."tenantId" AND h."status" = 'ACTIVE') AS "holdExpiresAt"
      FROM "TripBooking" b
        JOIN "TripProduct" pr ON pr."id" = b."productId" AND pr."tenantId" = b."tenantId"
        JOIN "TripDeparture" d ON d."id" = b."departureId" AND d."tenantId" = b."tenantId"
      WHERE b."tenantId" = ${s.tenantId} AND b."agentAccountId" = ${s.agentAccountId} AND b."linkId" IS NULL
        AND b."travelDate" BETWEEN ${from}::date AND ${to}::date
        AND (${sales === null}::boolean OR b."agentUserId" = ${sales ?? ""})
        AND (cardinality(${s.units}::text[]) = 0 OR b."unitId" = ANY(${s.units}::text[]))
        AND (${term === null}::boolean OR b."code" ILIKE ${term ?? ""} ESCAPE '\\' OR COALESCE(b."agentRef", '') ILIKE ${term ?? ""} ESCAPE '\\')
        AND (${st}::text <> 'HOLD' OR b."status" = 'HOLD')
        AND (${st}::text <> 'ACTIVE' OR b."status" = ANY(${ACTIVE_SQL}::text[]))
        AND (${st}::text <> 'CANCELLED' OR b."status" = 'CANCELLED')
        AND (${st}::text <> 'NAMES_MISSING' OR b."status" = ANY(${OPEN_SQL}::text[]))
      UNION ALL
      SELECT 0 AS "k", h."id" AS "key", NULL::text AS "code", NULL::text AS "agentRef", 'HOLD'::text AS "status", d."localDate" AS "travelDate", pr."title", d."startsAt", NULL::timestamp AS "bookedAt", NULL::text AS "payMethod",
        (h."qtyPublic" + h."qtyAllot")::int AS "pax", 0 AS "slots", 0 AS "pending", NULL::text AS "lead", h."expiresAt" AS "holdExpiresAt"
      FROM "TripHold" h
        JOIN "TripDeparture" d ON d."id" = h."departureId" AND d."tenantId" = h."tenantId"
        JOIN "TripProduct" pr ON pr."id" = d."productId" AND pr."tenantId" = d."tenantId"
      WHERE ${withHolds}::boolean AND h."tenantId" = ${s.tenantId} AND h."agentAccountId" = ${s.agentAccountId} AND h."status" = 'ACTIVE' AND h."bookingId" IS NULL
        AND h."expiresAt" > ${q.now} AND d."localDate" BETWEEN ${from}::date AND ${to}::date
        AND (cardinality(${s.units}::text[]) = 0 OR h."unitId" = ANY(${s.units}::text[]))
    ) x
    WHERE (${st}::text <> 'NAMES_MISSING' OR (x."k" = 1 AND (x."slots" < x."pax" OR x."pending" > 0)))
      AND (${c === null}::boolean OR (x."travelDate", x."k", x."key") > (${c?.td ?? "1970-01-01"}::date, ${c?.k ?? 0}::int, ${c?.key ?? ""}::text))
    ORDER BY x."travelDate", x."k", x."key" LIMIT ${q.limit + 1}`;
  return {
    tz: s.tz,
    from,
    to,
    rows: rows.map((r) => ({
      ...r, k: num(r.k) === 0 ? 0 : 1, travelDate: ymdText(r.travelDate), pax: num(r.pax), slots: num(r.slots), pending: num(r.pending),
      bookedAt: r.bookedAt instanceof Date && Number.isFinite(r.bookedAt.getTime()) ? r.bookedAt : null, payMethod: typeof r.payMethod === "string" ? r.payMethod : null,
    })),
  };
}

export type AgentBookingFacts = {
  id: string;
  unitId: string;
  code: string;
  agentRef: string | null;
  status: string;
  travelDate: string;
  departureId: string;
  productId: string;
  payMethod: string;
  netToShopSatang: number;
  commissionSatang: number;
  piiPurgedAt: Date | null;
  /** A2.2b D2 */
  createdAt: Date | null;
  title: unknown;
  localDate: string;
  startsAt: Date;
  endsAt: Date;
  shopName: string;
  pax: number;
  slots: number;
  pending: number;
  lead: string | null;
  leadPickupHotel: string | null;
  holdExpiresAt: Date | null;
  /** A2.2b D3: label = TripPaxType.label ของสินค้า (JSON {th,en} ดิบ · ผู้เรียกทำ VM) */
  lines: { paxType: string; qty: number; label: unknown }[];
  depCancelled: boolean;
  zone: { name: string; nameEn: string | null; pickupOffsetMin: number; windowMin: number | null } | null;
  tz: string;
};
const CODE_RE = /^[A-Za-z0-9_-]{1,40}$/;
/** การจองหนึ่งรายการของฉันตามรหัส (ขอบเขตเดียวกับรายการ) — ไม่มี/นอกขอบเขต ⇒ null (ผู้เรียกตอบ NOT_FOUND รูปเดียวกับประตู) */
export async function agentBookingOf(q: AgentPortalReadQuery & { code: string }): Promise<AgentBookingFacts | null> {
  if (!okQuery(q) || typeof q.code !== "string" || !CODE_RE.test(q.code)) return null;
  const s = await scopeOf(q);
  if (!s) return null;
  const sales = s.agentUserId;
  const rows = await tenantDb({ tenantId: s.tenantId }).$queryRaw<Record<string, unknown>[]>`
    SELECT b."id", b."unitId", b."code", b."agentRef", b."status", b."travelDate", b."departureId", b."productId", b."payMethod", b."netToShopSatang", b."commissionSatang", b."piiPurgedAt", b."createdAt",
      pr."title", d."localDate", d."startsAt", d."endsAt", t."name" AS "shopName",
      (SELECT COALESCE(sum(i."qty"), 0)::int FROM "TripBookingItem" i WHERE i."bookingId" = b."id" AND i."tenantId" = b."tenantId" AND i."kind" = 'SEAT' AND i."active") AS "pax",
      (SELECT count(*)::int FROM "TripPassenger" p WHERE p."bookingId" = b."id" AND p."tenantId" = b."tenantId") AS "slots",
      (SELECT count(*)::int FROM "TripPassenger" p WHERE p."bookingId" = b."id" AND p."tenantId" = b."tenantId" AND p."formStatus" IN ('PENDING', 'NEEDS_FIX')) AS "pending",
      (SELECT NULLIF(p."fullName", '') FROM "TripPassenger" p WHERE p."bookingId" = b."id" AND p."tenantId" = b."tenantId" ORDER BY p."createdAt", p."id" LIMIT 1) AS "lead",
      (SELECT NULLIF(p."answers"->'fields'->>'pickupHotel', '') FROM "TripPassenger" p WHERE p."bookingId" = b."id" AND p."tenantId" = b."tenantId" ORDER BY p."createdAt", p."id" LIMIT 1) AS "leadPickupHotel",
      (SELECT min(h."expiresAt") FROM "TripHold" h WHERE h."bookingId" = b."id" AND h."tenantId" = b."tenantId" AND h."status" = 'ACTIVE') AS "holdExpiresAt",
      (SELECT COALESCE(json_agg(json_build_object('paxType', COALESCE(pt."code", '?'), 'qty', s0."qty", 'label', pt."label") ORDER BY pt."sortOrder", pt."code"), '[]'::json)
        FROM (SELECT i."paxTypeId", sum(i."qty")::int AS "qty" FROM "TripBookingItem" i WHERE i."bookingId" = b."id" AND i."tenantId" = b."tenantId" AND i."kind" = 'SEAT' AND i."active" GROUP BY i."paxTypeId") s0
        LEFT JOIN "TripPaxType" pt ON pt."id" = s0."paxTypeId" AND pt."tenantId" = b."tenantId") AS "lines",
      EXISTS (SELECT 1 FROM "TripDepartureCancelOutcome" o WHERE o."bookingId" = b."id" AND o."departureId" = b."departureId" AND o."tenantId" = b."tenantId") AS "depCancelled",
      z."name" AS "zoneName", z."nameEn" AS "zoneNameEn", z."pickupOffsetMin" AS "zoneOffset", z."windowMin" AS "zoneWindow"
    FROM "TripBooking" b
      JOIN "TripProduct" pr ON pr."id" = b."productId" AND pr."tenantId" = b."tenantId"
      JOIN "TripDeparture" d ON d."id" = b."departureId" AND d."tenantId" = b."tenantId"
      JOIN "Tenant" t ON t."id" = b."tenantId"
      LEFT JOIN "TripPickupZone" z ON z."id" = b."pickupZoneId" AND z."tenantId" = b."tenantId"
    WHERE b."tenantId" = ${s.tenantId} AND b."code" = ${q.code} AND b."agentAccountId" = ${s.agentAccountId} AND b."linkId" IS NULL
      AND (${sales === null}::boolean OR b."agentUserId" = ${sales ?? ""})
      AND (cardinality(${s.units}::text[]) = 0 OR b."unitId" = ANY(${s.units}::text[]))`;
  const r = rows[0];
  if (!r) return null;
  const str = (v: unknown): string | null => (typeof v === "string" ? v : null);
  const lines = (Array.isArray(r.lines) ? r.lines : []).flatMap((x) => (isRec(x) && typeof x.paxType === "string" ? [{ paxType: x.paxType, qty: num(x.qty), label: x.label ?? null }] : []));
  return {
    id: String(r.id),
    unitId: String(r.unitId),
    code: String(r.code),
    agentRef: str(r.agentRef),
    status: String(r.status),
    travelDate: ymdText(r.travelDate),
    departureId: String(r.departureId),
    productId: String(r.productId),
    payMethod: String(r.payMethod),
    netToShopSatang: num(r.netToShopSatang),
    commissionSatang: num(r.commissionSatang),
    piiPurgedAt: r.piiPurgedAt instanceof Date ? r.piiPurgedAt : null,
    createdAt: r.createdAt instanceof Date ? r.createdAt : null,
    title: r.title,
    localDate: ymdText(r.localDate),
    startsAt: new Date(r.startsAt as Date),
    endsAt: new Date(r.endsAt as Date),
    shopName: String(r.shopName ?? ""),
    pax: num(r.pax),
    slots: num(r.slots),
    pending: num(r.pending),
    lead: str(r.lead),
    leadPickupHotel: str(r.leadPickupHotel),
    holdExpiresAt: r.holdExpiresAt instanceof Date ? r.holdExpiresAt : null,
    lines,
    depCancelled: r.depCancelled === true,
    zone: typeof r.zoneName === "string" ? { name: r.zoneName, nameEn: str(r.zoneNameEn), pickupOffsetMin: num(r.zoneOffset), windowMin: r.zoneWindow === null || r.zoneWindow === undefined ? null : num(r.zoneWindow) } : null,
    tz: s.tz,
  };
}

/** ช่วงเวลาของฟีด (มติรอบ 1 ข้อ 10 · OQ-A22-6: ค่าคงที่ป้องกันระบบ · หนี้ = ค่าตั้ง agency.alert.*) */
export const AGENT_ALERT_WINDOWS = { holdExpiringMs: 6 * 3_600_000, namesMissingDays: 3, requestDecidedMs: 72 * 3_600_000, cancelledByShopMs: 7 * 86_400_000 } as const;
export type AgentAlertKind = "HOLD_EXPIRING" | "REQUEST_DECIDED" | "NAMES_MISSING" | "DEPARTURE_CANCELLED" | "BOOKING_CANCELLED_BY_SHOP";
export type AgentAlertRaw = {
  kind: AgentAlertKind; code: string | null; at: Date; title: unknown; travelDate: string;
  /** TRIPS A2.3a D11: hold ของรายการ (HOLD_EXPIRING = hold นั้น · REQUEST_DECIDED = hold ของคำขอ) · ผลของคำขอ — ใช้เฉพาะ portalDesk (portalAlerts ไม่ส่ง) */
  holdId: string | null; decision: string | null;
};
/**
 * ฟีดแจ้งเตือน (คิดจากสถานะตอนอ่าน · ไม่มีตาราง/อ่านแล้ว) ≤ limit — hold ใกล้หมด (ทั้งบัญชี) · คำขอที่ร้านตัดสิน (SALES = ที่ตัวเองขอ) ·
 * ขาดรายชื่อ (เดินทางวันนี้..+3 วัน) · รอบถูกยกเลิก (แถวผล PENDING/AGENCY_MONEY_HELD ของรอบปัจจุบัน) · ร้านยกเลิกการจอง (7 วัน)
 */
export async function agentAlertsOf(q: AgentPortalReadQuery & { limit: number }): Promise<{ items: AgentAlertRaw[]; tz: string } | null> {
  if (!okQuery(q)) return null;
  const s = await scopeOf(q);
  if (!s) return null;
  const W = AGENT_ALERT_WINDOWS;
  const sales = s.agentUserId;
  const today = utcToLocal(s.tz, q.now).ymd;
  const until = new Date(Date.parse(`${today}T00:00:00Z`) + W.namesMissingDays * 86_400_000).toISOString().slice(0, 10);
  const holdUntil = new Date(q.now.getTime() + W.holdExpiringMs);
  const reqSince = new Date(q.now.getTime() - W.requestDecidedMs);
  const cancelSince = new Date(q.now.getTime() - W.cancelledByShopMs);
  const units = s.units;
  const rows = await tenantDb({ tenantId: s.tenantId }).$queryRaw<{ kind: AgentAlertKind; code: string | null; at: Date; title: unknown; travelDate: unknown; holdId: string | null; decision: string | null }[]>`
    SELECT * FROM (
      SELECT 'HOLD_EXPIRING'::text AS "kind", NULL::text AS "code", h."expiresAt" AS "at", pr."title", d."localDate" AS "travelDate", h."id" AS "holdId", NULL::text AS "decision"
      FROM "TripHold" h JOIN "TripDeparture" d ON d."id" = h."departureId" AND d."tenantId" = h."tenantId" JOIN "TripProduct" pr ON pr."id" = d."productId" AND pr."tenantId" = d."tenantId"
      WHERE h."tenantId" = ${s.tenantId} AND h."agentAccountId" = ${s.agentAccountId} AND h."status" = 'ACTIVE' AND h."bookingId" IS NULL AND h."expiresAt" > ${q.now} AND h."expiresAt" <= ${holdUntil}
        AND (cardinality(${units}::text[]) = 0 OR h."unitId" = ANY(${units}::text[]))
      UNION ALL
      SELECT 'REQUEST_DECIDED'::text, NULL::text, r."decidedAt", pr."title", d."localDate", r."holdId", r."status"::text
      FROM "AgentRequest" r JOIN "TripDeparture" d ON d."id" = r."slotId" AND d."tenantId" = r."tenantId" JOIN "TripProduct" pr ON pr."id" = d."productId" AND pr."tenantId" = d."tenantId"
      WHERE r."tenantId" = ${s.tenantId} AND r."agentAccountId" = ${s.agentAccountId} AND r."kind" = 'BOOKING' AND r."productKind" = 'TRIP' AND r."decidedAt" IS NOT NULL AND r."decidedAt" >= ${reqSince}
        AND (r."status" = 'REJECTED' OR (r."status" = 'APPROVED' AND r."bookingId" IS NULL))
        AND (${sales === null}::boolean OR r."requestedByAgentUserId" = ${sales ?? ""})
        AND (cardinality(${units}::text[]) = 0 OR d."unitId" = ANY(${units}::text[]))
      UNION ALL
      SELECT 'NAMES_MISSING'::text, b."code", d."startsAt", pr."title", b."travelDate", NULL::text, NULL::text
      FROM "TripBooking" b JOIN "TripDeparture" d ON d."id" = b."departureId" AND d."tenantId" = b."tenantId" JOIN "TripProduct" pr ON pr."id" = b."productId" AND pr."tenantId" = b."tenantId"
      WHERE b."tenantId" = ${s.tenantId} AND b."agentAccountId" = ${s.agentAccountId} AND b."linkId" IS NULL AND b."status" = ANY(${OPEN_SQL}::text[]) AND b."piiPurgedAt" IS NULL
        AND b."travelDate" BETWEEN ${today}::date AND ${until}::date AND d."endsAt" > ${q.now}
        AND (${sales === null}::boolean OR b."agentUserId" = ${sales ?? ""})
        AND (cardinality(${units}::text[]) = 0 OR b."unitId" = ANY(${units}::text[]))
        AND ((SELECT count(*) FROM "TripPassenger" p WHERE p."bookingId" = b."id" AND p."tenantId" = b."tenantId" AND p."formStatus" IN ('PENDING', 'NEEDS_FIX')) > 0
          OR (SELECT count(*) FROM "TripPassenger" p WHERE p."bookingId" = b."id" AND p."tenantId" = b."tenantId")
            < (SELECT COALESCE(sum(i."qty"), 0) FROM "TripBookingItem" i WHERE i."bookingId" = b."id" AND i."tenantId" = b."tenantId" AND i."kind" = 'SEAT' AND i."active"))
      UNION ALL
      SELECT 'DEPARTURE_CANCELLED'::text, b."code", o."at", pr."title", b."travelDate", NULL::text, NULL::text
      FROM "TripDepartureCancelOutcome" o JOIN "TripBooking" b ON b."id" = o."bookingId" AND b."tenantId" = o."tenantId" AND b."departureId" = o."departureId"
        JOIN "TripProduct" pr ON pr."id" = b."productId" AND pr."tenantId" = b."tenantId"
      WHERE o."tenantId" = ${s.tenantId} AND o."choice" IN ('PENDING', 'AGENCY_MONEY_HELD') AND b."agentAccountId" = ${s.agentAccountId} AND b."linkId" IS NULL
        AND (${sales === null}::boolean OR b."agentUserId" = ${sales ?? ""})
        AND (cardinality(${units}::text[]) = 0 OR b."unitId" = ANY(${units}::text[]))
      UNION ALL
      SELECT 'BOOKING_CANCELLED_BY_SHOP'::text, b."code", b."cancelledAt", pr."title", b."travelDate", NULL::text, NULL::text
      FROM "TripBooking" b JOIN "TripProduct" pr ON pr."id" = b."productId" AND pr."tenantId" = b."tenantId"
      WHERE b."tenantId" = ${s.tenantId} AND b."agentAccountId" = ${s.agentAccountId} AND b."linkId" IS NULL AND b."status" = 'CANCELLED' AND b."cancelledAt" >= ${cancelSince}
        AND (${sales === null}::boolean OR b."agentUserId" = ${sales ?? ""})
        AND (cardinality(${units}::text[]) = 0 OR b."unitId" = ANY(${units}::text[]))
    ) a ORDER BY a."at", a."kind", a."code" NULLS FIRST LIMIT ${Math.max(1, Math.min(q.limit, 100))}`;
  return { tz: s.tz, items: rows.map((r) => ({ kind: r.kind, code: r.code, at: new Date(r.at), title: r.title, travelDate: ymdText(r.travelDate), holdId: typeof r.holdId === "string" ? r.holdId : null, decision: typeof r.decision === "string" ? r.decision : null })) };
}
// ◂ TRIPS A2.2a


// ═══════════════ TRIPS A2.3a ▸ ตาราง/ส่งออกของพอร์ทัลจอใหญ่ · โควตา (ใบ A2.3 §2.3 §2.4 §2.7 · M6 M8 MINOR 7 8 9) ═══════════════
// 🔴 ผู้เรียก = agency/agent-portal.ts หลังประตูพอร์ทัลเท่านั้น (fitness F18.5) · ขอบเขตเดียวกับ agentBookingsOf (บัญชี ∧ linkId IS NULL ∧ หน่วย ∧ SALES ⇒ ของตัวเอง)
// 🔴 เงิน = คอลัมน์/snapshot ของการจอง (collectFromCustomerSatang/remitToShopSatang/agentEarnsSatang ชุดเดียวกัน · MINOR 7) — ไม่มีสูตรใหม่ · VM อยู่ที่ portal-core
// 🔴 คิวรี: แถว 1 + counts 1 (เมื่อขอ) หลัง scopeOf — ไม่มีคิวรีต่อแถวจากโค้ด
export type AgentBookingsMoneyOpts = { money: true; holds?: boolean; counts?: boolean };
export type AgentBookingMoneyRaw = AgentBookingRaw & {
  collectMode: string | null; mode: string | null; grossUp: boolean; collect: number | null; remit: number | null; earn: number | null; netToShop: number | null; seller: string | null; depCancelled: boolean;
};
export type AgentBookingsCounts = { ALL: number; HOLD: number; ACTIVE: number; NAMES_MISSING: number; CANCELLED: number };
export type AgentBookingsMoneyValue = { rows: AgentBookingMoneyRaw[]; tz: string; from: string; to: string; counts: AgentBookingsCounts | null };
const numOrNull = (v: unknown): number | null => (v === null || v === undefined || v === "" ? null : typeof v === "bigint" ? Number(v) : typeof v === "number" ? v : typeof v === "string" && /^-?\d+$/.test(v) ? Number(v) : null);
async function agentBookingsMoneyOf(q: AgentBookingsQuery & AgentBookingsMoneyOpts): Promise<AgentBookingsMoneyValue | null> {
  const s = await scopeOf(q);
  if (!s) return null;
  const today = utcToLocal(s.tz, q.now).ymd;
  const from = q.from ?? addYmd(today, -AGENT_BOOKINGS_DEFAULT_DAYS.before);
  const to = q.to ?? addYmd(today, AGENT_BOOKINGS_DEFAULT_DAYS.after);
  const sales = s.agentUserId;
  const st = q.status;
  const term = q.q === null ? null : likeOf(q.q);
  const holdsOk = q.holds !== false && term === null; // M6: ส่งออกไม่มีแถวถือที่ · ระหว่างค้นไม่มีแถวถือที่ (กติกาเดิม)
  const withHolds = (st === "ALL" || st === "HOLD") && holdsOk;
  const c = q.cursor;
  const db = tenantDb({ tenantId: s.tenantId });
  // แกนร่วมของแถวและ counts (ไม่กรองชิป · ไม่มี cursor) — ชิปกรองที่ชั้นนอก
  const base = (holdArm: boolean) => Prisma.sql`
      SELECT 1 AS "k", b."code" AS "key", b."code", b."agentRef", b."status"::text AS "status", b."travelDate", pr."title", d."startsAt", b."createdAt" AS "bookedAt", b."payMethod"::text AS "payMethod",
        (SELECT COALESCE(sum(i."qty"), 0)::int FROM "TripBookingItem" i WHERE i."bookingId" = b."id" AND i."tenantId" = b."tenantId" AND i."kind" = 'SEAT' AND i."active") AS "pax",
        (SELECT count(*)::int FROM "TripPassenger" p WHERE p."bookingId" = b."id" AND p."tenantId" = b."tenantId") AS "slots",
        (SELECT count(*)::int FROM "TripPassenger" p WHERE p."bookingId" = b."id" AND p."tenantId" = b."tenantId" AND p."formStatus" IN ('PENDING', 'NEEDS_FIX')) AS "pending",
        (SELECT NULLIF(p."fullName", '') FROM "TripPassenger" p WHERE p."bookingId" = b."id" AND p."tenantId" = b."tenantId" ORDER BY p."createdAt", p."id" LIMIT 1) AS "lead",
        (SELECT min(h."expiresAt") FROM "TripHold" h WHERE h."bookingId" = b."id" AND h."tenantId" = b."tenantId" AND h."status" = 'ACTIVE') AS "holdExpiresAt",
        b."collectMode"::text AS "collectMode", b."netToShopSatang"::text AS "netToShop", b."agentUserId" AS "seller",
        b."policySnapshot"->'commission'->>'mode' AS "mode", (b."policySnapshot"->'commission'->'wht'->>'grossUp') = 'true' AS "grossUp",
        b."policySnapshot"->'commission'->>'collectFromCustomerSatang' AS "collect", b."policySnapshot"->'commission'->>'remitToShopSatang' AS "remit",
        b."policySnapshot"->'commission'->>'agentEarnsSatang' AS "earn",
        (d."status"::text = 'CANCELLED' OR EXISTS (SELECT 1 FROM "TripDepartureCancelOutcome" o WHERE o."bookingId" = b."id" AND o."departureId" = b."departureId" AND o."tenantId" = b."tenantId")) AS "depCancelled"
      FROM "TripBooking" b
        JOIN "TripProduct" pr ON pr."id" = b."productId" AND pr."tenantId" = b."tenantId"
        JOIN "TripDeparture" d ON d."id" = b."departureId" AND d."tenantId" = b."tenantId"
      WHERE b."tenantId" = ${s.tenantId} AND b."agentAccountId" = ${s.agentAccountId} AND b."linkId" IS NULL
        AND b."travelDate" BETWEEN ${from}::date AND ${to}::date
        AND (${sales === null}::boolean OR b."agentUserId" = ${sales ?? ""})
        AND (cardinality(${s.units}::text[]) = 0 OR b."unitId" = ANY(${s.units}::text[]))
        AND (${term === null}::boolean OR b."code" ILIKE ${term ?? ""} ESCAPE '\\' OR COALESCE(b."agentRef", '') ILIKE ${term ?? ""} ESCAPE '\\')
      UNION ALL
      SELECT 0 AS "k", h."id" AS "key", NULL::text AS "code", NULL::text AS "agentRef", 'HOLD'::text AS "status", d."localDate" AS "travelDate", pr."title", d."startsAt", NULL::timestamp AS "bookedAt", NULL::text AS "payMethod",
        (h."qtyPublic" + h."qtyAllot")::int AS "pax", 0 AS "slots", 0 AS "pending", NULL::text AS "lead", h."expiresAt" AS "holdExpiresAt",
        NULL::text AS "collectMode", NULL::text AS "netToShop", NULL::text AS "seller", NULL::text AS "mode", false AS "grossUp", NULL::text AS "collect", NULL::text AS "remit", NULL::text AS "earn",
        (d."status"::text = 'CANCELLED') AS "depCancelled"
      FROM "TripHold" h
        JOIN "TripDeparture" d ON d."id" = h."departureId" AND d."tenantId" = h."tenantId"
        JOIN "TripProduct" pr ON pr."id" = d."productId" AND pr."tenantId" = d."tenantId"
      WHERE ${holdArm}::boolean AND h."tenantId" = ${s.tenantId} AND h."agentAccountId" = ${s.agentAccountId} AND h."status" = 'ACTIVE' AND h."bookingId" IS NULL
        AND h."expiresAt" > ${q.now} AND d."localDate" BETWEEN ${from}::date AND ${to}::date
        AND (cardinality(${s.units}::text[]) = 0 OR h."unitId" = ANY(${s.units}::text[]))`;
  const rows = await db.$queryRaw<Record<string, unknown>[]>`
    SELECT x.* FROM (${base(withHolds)}) x
    WHERE (${st}::text <> 'HOLD' OR x."status" = 'HOLD')
      AND (${st}::text <> 'ACTIVE' OR (x."k" = 1 AND x."status" = ANY(${ACTIVE_SQL}::text[])))
      AND (${st}::text <> 'CANCELLED' OR (x."k" = 1 AND x."status" = 'CANCELLED'))
      AND (${st}::text <> 'NAMES_MISSING' OR (x."k" = 1 AND x."status" = ANY(${OPEN_SQL}::text[]) AND (x."slots" < x."pax" OR x."pending" > 0)))
      AND (${c === null}::boolean OR (x."travelDate", x."k", x."key") > (${c?.td ?? "1970-01-01"}::date, ${c?.k ?? 0}::int, ${c?.key ?? ""}::text))
    ORDER BY x."travelDate", x."k", x."key" LIMIT ${q.limit + 1}`;
  let counts: AgentBookingsCounts | null = null;
  if (q.counts === true) {
    // M8: คิวรีเดียว · ไม่ขึ้นกับชิปที่เลือก · ช่วง/คำค้น/ขอบเขตเดียวกับแถว · แถวถือที่นับเฉพาะชิป ALL/HOLD (กติกาเดียวกับแถว)
    const n = (await db.$queryRaw<Record<string, unknown>[]>`
      SELECT count(*) AS "ALL", count(*) FILTER (WHERE x."status" = 'HOLD') AS "HOLD",
        count(*) FILTER (WHERE x."k" = 1 AND x."status" = ANY(${ACTIVE_SQL}::text[])) AS "ACTIVE",
        count(*) FILTER (WHERE x."k" = 1 AND x."status" = ANY(${OPEN_SQL}::text[]) AND (x."slots" < x."pax" OR x."pending" > 0)) AS "NAMES_MISSING",
        count(*) FILTER (WHERE x."k" = 1 AND x."status" = 'CANCELLED') AS "CANCELLED"
      FROM (${base(holdsOk)}) x`)[0] ?? {};
    counts = { ALL: num(n.ALL), HOLD: num(n.HOLD), ACTIVE: num(n.ACTIVE), NAMES_MISSING: num(n.NAMES_MISSING), CANCELLED: num(n.CANCELLED) };
  }
  return {
    tz: s.tz,
    from,
    to,
    counts,
    rows: rows.map((r) => ({
      k: num(r.k) === 0 ? 0 : 1,
      key: String(r.key),
      code: typeof r.code === "string" ? r.code : null,
      agentRef: typeof r.agentRef === "string" ? r.agentRef : null,
      status: String(r.status),
      travelDate: ymdText(r.travelDate),
      title: r.title,
      startsAt: new Date(r.startsAt as Date),
      pax: num(r.pax),
      slots: num(r.slots),
      pending: num(r.pending),
      lead: typeof r.lead === "string" ? r.lead : null,
      holdExpiresAt: r.holdExpiresAt instanceof Date ? r.holdExpiresAt : null,
      bookedAt: r.bookedAt instanceof Date && Number.isFinite(r.bookedAt.getTime()) ? r.bookedAt : null,
      payMethod: typeof r.payMethod === "string" ? r.payMethod : null,
      collectMode: typeof r.collectMode === "string" ? r.collectMode : null,
      mode: typeof r.mode === "string" ? r.mode : null,
      grossUp: r.grossUp === true,
      collect: numOrNull(r.collect),
      remit: numOrNull(r.remit),
      earn: numOrNull(r.earn),
      netToShop: numOrNull(r.netToShop),
      seller: typeof r.seller === "string" ? r.seller : null,
      depCancelled: r.depCancelled === true,
    })),
  };
}

/** แถวโควตา (MINOR 9): taken = used + held (บวกในตัวอ่าน) · left = allotLeftOf (คืนแล้ว/เลย releaseAt ⇒ 0) */
export type AgentQuotaRow = { title: { th: string; en: string }; localDate: string; startTime: string | null; qty: number; taken: number; left: number; releaseAt: Date | null; released: boolean };
/**
 * โควตาของบัญชี (AgentAllotment · TRIP) ที่วันรอบอยู่ในวันนี้..+days ตามเขตเวลาร้าน · หน่วยของบัญชี · รอบไม่ CANCELLED · เรียงวัน → เวลา · ≤ 50 แถว
 * 🔴 คิวรีเดียว (บัญชี/หน่วย/เขตเวลาอยู่ในคิวรีเดียวกัน) — วันของร้านคิดในโค้ด · ช่วงในคิวรี = วันนี้ UTC −1..+days+1 (วันท้องถิ่นทุกเขตเวลาอยู่ใน UTC ±1 วัน)
 * 🔴 r1 BLOCKER-1: เงื่อนไขรอบ (มีจริง ∧ ไม่ CANCELLED) อยู่ใน join ฝั่งขวาเป็นก้อนเดียว ⇒ บัญชีมีจริงได้อย่างน้อย 1 แถวเสมอ (แถวว่าง = ไม่มีโควตา) ·
 *    ผลว่าง (0 แถว) = ไม่มีบัญชีในร้านเท่านั้น
 * 🔴 r1 MINOR-1: กรองช่วงวันใน SQL ก่อน LIMIT (ขอบล่าง UTC −1 แทน −2) — หนี้ที่เหลือ: แถวของวัน UTC −1 ที่เลยวันร้านแล้ว > 150 แถวในวันเดียวยังดันแถวในช่วงได้
 */
export async function agentQuotaOf(q: AgentPortalReadQuery & { days: number; limit: number }): Promise<{ rows: AgentQuotaRow[]; tz: string } | null> {
  if (!okQuery(q) || !Number.isInteger(q.days) || q.days < 1 || q.days > 14) return null;
  const lo = addYmd(q.now.toISOString().slice(0, 10), -1), hi = addYmd(q.now.toISOString().slice(0, 10), q.days + 1);
  const rows = await tenantDb({ tenantId: q.tenantId }).$queryRaw<Record<string, unknown>[]>`
    WITH acc AS (SELECT "unitIds" FROM "AgentAccount" WHERE "id" = ${q.agentAccountId} AND "tenantId" = ${q.tenantId}),
      unit AS (SELECT u."settings" FROM "BusinessUnit" u, acc WHERE u."tenantId" = ${q.tenantId} AND u."type" = 'TRIPS'
        AND (cardinality(acc."unitIds") = 0 OR u."id" = ANY(acc."unitIds")) ORDER BY u."id" LIMIT 1)
    SELECT (SELECT "settings" FROM unit) AS "settings", a."qty", a."used", a."held", a."returnedToPublic", a."releaseAt", a."releasedAt",
      to_char(a."slotDate", 'YYYY-MM-DD') AS "slotDate", d."startsAt", pr."title"
    FROM acc LEFT JOIN ("AgentAllotment" a
        JOIN "TripDeparture" d ON d."id" = a."slotId" AND d."tenantId" = a."tenantId" AND d."status"::text <> 'CANCELLED'
        LEFT JOIN "TripProduct" pr ON pr."id" = d."productId" AND pr."tenantId" = d."tenantId")
      ON a."tenantId" = ${q.tenantId} AND a."agentAccountId" = ${q.agentAccountId} AND a."productKind" = 'TRIP'
        AND a."slotDate" BETWEEN ${lo}::date AND ${hi}::date AND (cardinality(acc."unitIds") = 0 OR a."unitId" = ANY(acc."unitIds"))
    ORDER BY a."slotDate", d."startsAt", a."id" LIMIT 200`;
  if (!rows.length) return null; // ไม่มีบัญชีในร้าน (บัญชีมีจริง ⇒ ≥ 1 แถวเสมอ)
  const tz = normalizeTimezone(isRec(rows[0]!.settings) ? (rows[0]!.settings as Record<string, unknown>).timezone : null);
  const today = utcToLocal(tz, q.now).ymd;
  const until = addYmd(today, q.days);
  const out: AgentQuotaRow[] = [];
  for (const r of rows) {
    const day = typeof r.slotDate === "string" ? r.slotDate : "";
    if (!day || day < today || day > until) continue;
    const at = r.startsAt instanceof Date && Number.isFinite(r.startsAt.getTime()) ? r.startsAt : null;
    const releaseAt = r.releaseAt instanceof Date ? r.releaseAt : null;
    const releasedAt = r.releasedAt instanceof Date ? r.releasedAt : null;
    const a = { qty: num(r.qty), used: num(r.used), held: num(r.held), returnedToPublic: num(r.returnedToPublic), releaseAt, releasedAt };
    out.push({
      title: isRec(r.title) ? titleOf(r.title) : { th: "", en: "" },
      localDate: day,
      startTime: at ? agentTimeText(tz, at) : null,
      qty: a.qty,
      taken: a.used + a.held,
      left: allotLeftOf(a, q.now),
      releaseAt,
      released: releasedAt !== null,
    });
    if (out.length >= Math.max(1, Math.min(q.limit, 50))) break;
  }
  return { rows: out, tz }; // tz = เขตเวลาร้านของบัญชี (หน่วยแรก · กติกาเดียวกับ scopeOf) — portalDesk ใช้แทนคิวรี tz แยก
}
// ◂ TRIPS A2.3a
// TRIPS A2.3c ▸ ข้อเท็จจริงของอีเมลแจ้งเอเจนซี่ (ใบ A2.3 §4.1 · มติรอบ 4) — ผู้เรียก = agency/agent-notify.ts เท่านั้น (fitness F18.5)
//   คิวรีเดียว: การจอง (ด้วย id หรือ "การจองแรกของบัญชีในรอบ") · รอบ · สินค้า · ร้าน · มี audit ปฏิเสธคำขอหรือไม่ · การจองของบัญชีเดียวกันในรอบ (ขอบเขตลิงก์ไม่นับ)
//   withDeparture = รอบ CANCELLED ∧ (การจองยังไม่ยกเลิก ∨ ถูกยกเลิกพร้อม/หลังรอบ) — การจองที่ร้านยกเลิกก่อนยกเลิกรอบไม่นับเป็นข่าวรอบ
//     "พร้อม/หลังรอบ" เทียบตรง (ไม่มีช่วงเผื่อ · รอบ r1 หนี้ 1): การจองที่ยกเลิกในธุรกรรมยกเลิกรอบใช้นาฬิกาเดียวกับรอบ
//     (cancel-departure.ts iso = now.toISOString() · transitionBookingInTx → parseCtx clock.iso จาก now เดียวกัน → casStatus) ⇒ cancelledAt เท่ากันทุกไบต์
//   🔴 ไม่มีข้อมูลผู้จอง/ผู้เดินทาง/เงิน · tenantId ผูกทุกตาราง
export type AgentNotifyFacts = {
  bookingId: string; code: string; status: string; agentAccountId: string | null; agentUserId: string | null; linkId: string | null; unitId: string; departureId: string;
  depStatus: string; withDeparture: boolean; localDate: string; title: { th: string; en: string }; shopName: string; shopSlug: string; rejected: boolean;
  /** การจองของบัญชีนี้ในรอบ (≤ 200 · เรียงรหัส) — เปิดอยู่ หรือยกเลิกพร้อม/หลังรอบ */
  depBookings: { code: string; agentUserId: string | null }[];
};
export async function agentNotifyFactsOf(q: { tenantId: string; bookingId?: string | null; departureId?: string | null; agentAccountId?: string | null }): Promise<AgentNotifyFacts | null> {
  if (!isRec(q) || typeof q.tenantId !== "string" || !ID_RE.test(q.tenantId)) return null;
  const bid = typeof q.bookingId === "string" && ID_RE.test(q.bookingId) ? q.bookingId : "";
  const dep = typeof q.departureId === "string" && ID_RE.test(q.departureId) ? q.departureId : "";
  const acc = typeof q.agentAccountId === "string" && ID_RE.test(q.agentAccountId) ? q.agentAccountId : "";
  if (!bid && !(dep && acc)) return null;
  const rows = await tenantDb({ tenantId: q.tenantId }).$queryRaw<(Omit<AgentNotifyFacts, "title" | "depBookings"> & { title: unknown; depBookings: unknown; createdAt: Date })[]>`
    WITH base AS (
      SELECT * FROM "TripBooking" b0
      WHERE b0."tenantId" = ${q.tenantId}
        AND ((${bid} <> '' AND b0."id" = ${bid}) OR (${bid} = '' AND b0."departureId" = ${dep} AND b0."agentAccountId" = ${acc} AND b0."linkId" IS NULL))
      ORDER BY b0."code" LIMIT 1
    )
    SELECT b."id" AS "bookingId", b."code", b."status", b."agentAccountId", b."agentUserId", b."linkId", b."unitId", b."departureId", b."createdAt",
      d."status" AS "depStatus",
      (d."status" = 'CANCELLED' AND (b."status" <> 'CANCELLED' OR (b."cancelledAt" IS NOT NULL AND d."cancelledAt" IS NOT NULL AND b."cancelledAt" >= d."cancelledAt"))) AS "withDeparture",
      to_char(d."localDate", 'YYYY-MM-DD') AS "localDate", p."title", t."name" AS "shopName", t."slug" AS "shopSlug",
      EXISTS (SELECT 1 FROM "AuditLog" a WHERE a."tenantId" = b."tenantId" AND a."createdAt" >= b."createdAt" AND a."targetId" = b."id" AND a."action" = 'trips.booking.reject') AS "rejected",
      (SELECT COALESCE(json_agg(json_build_object('code', x."code", 'agentUserId', x."agentUserId") ORDER BY x."code"), '[]'::json) FROM (
        SELECT b2."code", b2."agentUserId" FROM "TripBooking" b2
        WHERE b2."tenantId" = b."tenantId" AND b2."departureId" = b."departureId" AND b2."agentAccountId" = b."agentAccountId" AND b2."linkId" IS NULL
          AND (b2."status" IN ('HOLD', 'PENDING', 'CONFIRMED', 'PART_PAID', 'PAID')
            OR (b2."status" = 'CANCELLED' AND b2."cancelledAt" IS NOT NULL AND d."cancelledAt" IS NOT NULL AND b2."cancelledAt" >= d."cancelledAt"))
        ORDER BY b2."code" LIMIT 200) x) AS "depBookings"
    FROM base b
    JOIN "TripDeparture" d ON d."id" = b."departureId" AND d."tenantId" = b."tenantId"
    JOIN "TripProduct" p ON p."id" = b."productId" AND p."tenantId" = b."tenantId"
    JOIN "Tenant" t ON t."id" = b."tenantId"`;
  const r = rows[0];
  if (!r) return null;
  const deps = Array.isArray(r.depBookings) ? r.depBookings : [];
  return {
    bookingId: r.bookingId, code: r.code, status: r.status, agentAccountId: r.agentAccountId ?? null, agentUserId: r.agentUserId ?? null, linkId: r.linkId ?? null,
    unitId: r.unitId, departureId: r.departureId, depStatus: r.depStatus, withDeparture: r.withDeparture === true, localDate: String(r.localDate ?? ""),
    title: titleOf(isRec(r.title) ? r.title : {}), shopName: String(r.shopName ?? ""), shopSlug: String(r.shopSlug ?? ""), rejected: r.rejected === true,
    depBookings: deps.filter(isRec).map((x) => ({ code: String(x.code ?? ""), agentUserId: typeof x.agentUserId === "string" ? x.agentUserId : null })).filter((x) => x.code),
  };
}
// ◂ TRIPS A2.3c
// TRIPS A2.4c ▸ ข้อเท็จจริงของ webhook ขาออกของเอเจนซี่ (ใบ A2.4 §4.3) — ผู้เรียก = agency/agent-webhooks.ts เท่านั้น (fitness F18.5)
//   หนึ่งอ้างอิงต่อครั้ง: การจอง · hold (qty = ที่นั่งที่ถือ) · คำขอจองแบบ "ต้องขอก่อน" (kind BOOKING · วัน/สินค้า = ของรอบ) — อ่านจากแถว ไม่ใช้ payload
//   🔴 ไม่ select ชื่อคน/ผู้ติดต่อ/เงิน/เหตุผลภายใน · tenantId ผูกทุกตาราง · productType คืนให้ผู้เรียกกรอง Liveaboard
export type AgentWebhookFacts = {
  ref: "BOOKING" | "HOLD" | "REQUEST"; agentAccountId: string | null; linkId: string | null; productType: string; productId: string; travelDate: string; pax: number; shopSlug: string;
  bookingCode: string | null; agentRef: string | null;
  /** hold: วัตถุประสงค์ + ผูกการจองหรือไม่ (ใช้กรองข่าวซ้ำ) · การจอง/คำขอ = null/false */
  holdPurpose: string | null; holdHasBooking: boolean;
  /** hold: เวลาหมดของแถว · คำขอ: เวลาหมดของ hold ที่ยัง ACTIVE */
  holdExpiresAt: Date | null;
};
export type AgentWebhookRef = { bookingId: string } | { holdId: string } | { requestId: string };
export async function agentWebhookFactsOf(q: { tenantId: string } & AgentWebhookRef): Promise<AgentWebhookFacts | null> {
  const id = "bookingId" in q ? q.bookingId : "holdId" in q ? q.holdId : q.requestId;
  if (typeof q.tenantId !== "string" || !ID_RE.test(q.tenantId) || typeof id !== "string" || !ID_RE.test(id)) return null;
  const db = tenantDb({ tenantId: q.tenantId });
  const rows = "bookingId" in q
    ? await db.$queryRaw<AgentWebhookFacts[]>`
      SELECT 'BOOKING' AS "ref", b."agentAccountId", b."linkId", p."productType"::text AS "productType", b."productId", to_char(b."travelDate", 'YYYY-MM-DD') AS "travelDate", t."slug" AS "shopSlug",
        (SELECT COALESCE(sum(i."qty"), 0)::int FROM "TripBookingItem" i WHERE i."bookingId" = b."id" AND i."tenantId" = b."tenantId" AND i."kind" = 'SEAT' AND i."active") AS "pax",
        b."code" AS "bookingCode", b."agentRef", NULL::text AS "holdPurpose", false AS "holdHasBooking", NULL::timestamp AS "holdExpiresAt"
      FROM "TripBooking" b
      JOIN "TripProduct" p ON p."id" = b."productId" AND p."tenantId" = b."tenantId"
      JOIN "Tenant" t ON t."id" = b."tenantId"
      WHERE b."id" = ${id} AND b."tenantId" = ${q.tenantId}`
    : "holdId" in q
      ? await db.$queryRaw<AgentWebhookFacts[]>`
      SELECT 'HOLD' AS "ref", h."agentAccountId", NULL::text AS "linkId", p."productType"::text AS "productType", d."productId", to_char(d."localDate", 'YYYY-MM-DD') AS "travelDate", t."slug" AS "shopSlug",
        (h."qtyPublic" + h."qtyAllot")::int AS "pax", NULL::text AS "bookingCode", NULL::text AS "agentRef", h."purpose" AS "holdPurpose", (h."bookingId" IS NOT NULL) AS "holdHasBooking", h."expiresAt" AS "holdExpiresAt"
      FROM "TripHold" h
      JOIN "TripDeparture" d ON d."id" = h."departureId" AND d."tenantId" = h."tenantId"
      JOIN "TripProduct" p ON p."id" = d."productId" AND p."tenantId" = d."tenantId"
      JOIN "Tenant" t ON t."id" = h."tenantId"
      WHERE h."id" = ${id} AND h."tenantId" = ${q.tenantId}`
      : await db.$queryRaw<AgentWebhookFacts[]>`
      SELECT 'REQUEST' AS "ref", r."agentAccountId", NULL::text AS "linkId", p."productType"::text AS "productType", d."productId", to_char(d."localDate", 'YYYY-MM-DD') AS "travelDate", t."slug" AS "shopSlug",
        COALESCE(r."qty", 0)::int AS "pax", NULL::text AS "bookingCode", NULL::text AS "agentRef", NULL::text AS "holdPurpose", false AS "holdHasBooking",
        (SELECT h."expiresAt" FROM "TripHold" h WHERE h."id" = r."holdId" AND h."tenantId" = r."tenantId" AND h."status" = 'ACTIVE') AS "holdExpiresAt"
      FROM "AgentRequest" r
      JOIN "TripDeparture" d ON d."id" = r."slotId" AND d."tenantId" = r."tenantId"
      JOIN "TripProduct" p ON p."id" = d."productId" AND p."tenantId" = d."tenantId"
      JOIN "Tenant" t ON t."id" = r."tenantId"
      WHERE r."id" = ${id} AND r."tenantId" = ${q.tenantId} AND r."kind" = 'BOOKING' AND r."productKind" = 'TRIP'`;
  return rows[0] ?? null;
}
// ◂ TRIPS A2.4c
