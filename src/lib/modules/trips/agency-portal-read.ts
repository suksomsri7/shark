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
import { tenantDb } from "@/lib/core/db";
import { effectiveLinkCommission } from "./agency-link-core";
import { localToUtc, normalizeTimezone, utcToLocal } from "./departures-core";

const ID_RE = /^[A-Za-z0-9_-]{1,128}$/;
/** สถานะ "ขายแล้ว" (§G.1) — ไม่นับ HOLD (รอรับยอดส่ง) PENDING EXPIRED CANCELLED */
const SOLD: ReadonlySet<string> = new Set(["CONFIRMED", "PART_PAID", "PAID", "TRAVELLED", "NO_SHOW"]);
const AFTER_TRAVEL: ReadonlySet<string> = new Set(["TRAVELLED", "NO_SHOW"]);
const num = (v: unknown): number => (typeof v === "bigint" ? Number(v) : typeof v === "number" ? v : typeof v === "string" && /^-?\d+$/.test(v) ? Number(v) : 0);
const isRec = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
/** ชื่อทริปสองภาษา (en ว่าง ⇒ th · กติกาเดียวกับแค็ตตาล็อกพอร์ทัล) */
const titleOf = (v: Record<string, unknown>): { th: string; en: string } => {
  const th = typeof v.th === "string" ? v.th : "";
  return { th, en: typeof v.en === "string" ? v.en : th };
};

export type AgentPortalReadQuery = { tenantId: string; agentAccountId: string; agentUserId: string | null; now: Date };
export type AgentSalesValue = { bookings: number; pax: number; saleSatang: number; nettedSatang: number; linkSatang: number; travelledSatang: number; fromYmd: string; toYmd: string };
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
 * สรุปยอดของบัญชี (OWNER/ADMIN/ACCOUNTING = ทั้งบัญชี · SALES = agentUserId ตัวเอง) ตามวันสร้างการจองในช่วงเดือน/ปีนี้ของร้าน:
 * การจอง/คน/ยอดขาย = การจองที่ขายแล้ว (Σ snapshot.totals.payableSatang) ทั้งทางพอร์ทัลและลิงก์ · คอมฯ หักแล้ว = AgentCommission NETTED ไม่ VOID (คอมฯ − หักคืน) ·
 * คอมฯ ลิงก์ = effectiveLinkCommission (สองบรรทัดไม่หักกลบ · A1.8 :167) · เดินทางแล้ว = คอมฯ หักแล้วของการจอง TRAVELLED/NO_SHOW (คอมฯ ลิงก์ "ถึงกำหนด" = หนี้ มติรอบ 2 ข้อ 11)
 */
export async function agentSalesOf(q: AgentPortalReadQuery & { period?: "MONTH" | "YEAR" }): Promise<AgentSalesValue | null> {
  if (!okQuery(q)) return null;
  const s = await scopeOf(q);
  if (!s) return null;
  const p = periodOf(s.tz, q.now, q.period === "YEAR" ? "YEAR" : "MONTH");
  const sales = s.agentUserId;
  const rows = await tenantDb({ tenantId: s.tenantId }).$queryRaw<{
    status: string; isLink: boolean; payable: unknown; pt: unknown; clawbackRule: string | null; snapComm: unknown; pax: unknown; netted: unknown; payout: unknown; rcv: unknown; rcvPt: unknown; rfd: unknown; rfdPt: unknown;
  }[]>`
    SELECT b."status", (b."agentAccountId" IS NULL) AS "isLink",
      b."policySnapshot"->'totals'->>'payableSatang' AS "payable", b."policySnapshot"->'totals'->>'passThroughSatang' AS "pt",
      b."policySnapshot"->'commission'->>'clawbackRule' AS "clawbackRule", b."policySnapshot"->'commission'->>'commissionSatang' AS "snapComm",
      (SELECT COALESCE(sum(i."qty"), 0)::int FROM "TripBookingItem" i WHERE i."bookingId" = b."id" AND i."tenantId" = b."tenantId" AND i."kind" = 'SEAT' AND i."active") AS "pax",
      (SELECT COALESCE(sum(c."commissionSatang" - c."clawbackSatang"), 0)::bigint FROM "AgentCommission" c
        WHERE c."bookingKind" = 'TRIP' AND c."bookingId" = b."id" AND c."tenantId" = b."tenantId" AND c."agentAccountId" = ${s.agentAccountId} AND c."settleMode" = 'NETTED' AND c."status" <> 'VOID') AS "netted",
      (SELECT c."commissionSatang" FROM "AgentCommission" c WHERE c."bookingKind" = 'TRIP' AND c."bookingId" = b."id" AND c."tenantId" = b."tenantId" AND c."settleMode" = 'PAYOUT' ORDER BY c."id" LIMIT 1) AS "payout",
      (SELECT COALESCE(sum(e."amountSatang"), 0)::bigint FROM "TripMoneyEvent" e WHERE e."bookingId" = b."id" AND e."tenantId" = b."tenantId" AND e."kind" = 'RECEIVED') AS "rcv",
      (SELECT COALESCE(sum(e."passThroughSatang"), 0)::bigint FROM "TripMoneyEvent" e WHERE e."bookingId" = b."id" AND e."tenantId" = b."tenantId" AND e."kind" = 'RECEIVED') AS "rcvPt",
      (SELECT COALESCE(sum(e."amountSatang"), 0)::bigint FROM "TripMoneyEvent" e WHERE e."bookingId" = b."id" AND e."tenantId" = b."tenantId" AND e."kind" = 'REFUNDED') AS "rfd",
      (SELECT COALESCE(sum(e."passThroughSatang"), 0)::bigint FROM "TripMoneyEvent" e WHERE e."bookingId" = b."id" AND e."tenantId" = b."tenantId" AND e."kind" = 'REFUNDED') AS "rfdPt"
    FROM "TripBooking" b LEFT JOIN "AgentLink" l ON l."id" = b."linkId" AND l."tenantId" = b."tenantId"
    WHERE b."tenantId" = ${s.tenantId} AND b."createdAt" >= ${p.from} AND b."createdAt" < ${p.to}
      AND (b."agentAccountId" = ${s.agentAccountId} OR (b."agentAccountId" IS NULL AND l."agentAccountId" = ${s.agentAccountId}))
      AND (${sales === null}::boolean OR b."agentUserId" = ${sales ?? ""})
      AND (cardinality(${s.units}::text[]) = 0 OR b."unitId" = ANY(${s.units}::text[]))`;
  const out: AgentSalesValue = { bookings: 0, pax: 0, saleSatang: 0, nettedSatang: 0, linkSatang: 0, travelledSatang: 0, fromYmd: p.fromYmd, toYmd: p.toYmd };
  for (const r of rows) {
    if (SOLD.has(r.status)) {
      out.bookings += 1;
      out.pax += num(r.pax);
      out.saleSatang += num(r.payable);
    }
    const netted = num(r.netted);
    out.nettedSatang += netted;
    if (AFTER_TRAVEL.has(r.status)) out.travelledSatang += netted;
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
