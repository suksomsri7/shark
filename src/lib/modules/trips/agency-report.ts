// ─────────────────────────────────────────────────────────────
// trips/agency-report.ts — ตัวอ่านรายงานเอเจนซี่ฝั่งร้าน (4 แท็บ: เอเจนซี่ · คอมมิชชัน · โควตา · กำไรต่อช่องทาง) · RUN TRIPS A2.5a1/a2 (ใบ ledger/trips-briefs/A2.5.md ร่าง 2 + A2.5-current.md §a2) · ส่งออก CSV = agency-report-export.ts
// loadAgencyReportVM(ctx{tenantId,actorUserId}, input, opts?{now,caps}) ⇒ { ok:true, vm } | { ok:false, code, message, field?, today? } — ไม่ throw (ยกเว้นฐานล่ม)
// 🔴 ลำดับด่าน: รูปคำขอ → ด่านรายงาน T1.7 (NOT_FOUND/FORBIDDEN) → agency.account.view → ตัวกรอง → build ของ T1.7
// 🔴 เงินต่อการจองมาจาก build() ของ reports.ts เท่านั้น (ห้ามอ่านการจองเอง/ห้ามมีสูตรซ้ำ) · เอเจนซี่ของการจอง = attributedAgentsOf
// 🔴 ไม่มีสิทธิ์ต้นทุน ⇒ ไม่ยิงคิวรีคอมฯ · ไม่มีสิทธิ์สมุด ⇒ ไม่ยิงคิวรีสมุด/ยอดคงเหลือ · ไม่มีสิทธิ์โควตา ⇒ ไม่ยิงคิวรีโควตา · ช่องเป็น null
// 🔴 แท็บโควตานับตามวันเดินทางเสมอ (แม้เลือกฐานวันจอง) · แท็บกำไรไม่ใช้ตัวกรองเอเจนซี่ และว่างเมื่อเลือกฐานวันจอง
// 🔴 ทุก SQL ผูก tenantId เอง (tenantDb ไม่กรอง SQL ดิบ) · ค้างจ่ายผูกหน่วยด้วย · ไม่มี await ในลูป · ไม่ใช้นาฬิกาฐาน · คิวรีคงที่ ≤ T1.7 + 5 · การจองกับโควตาอ่านใน snapshot เดียว (readQuotaPair)
// 🔴 อ่านอย่างเดียว (เขียนได้แค่ logOps เมื่อสมุด/โควตาไม่ตรงการจอง) · ไม่คืนชื่อ/เบอร์ผู้จอง เลขภาษี/บัญชี/ผู้ติดต่อของเอเจนซี่ (OQ158)
// ─────────────────────────────────────────────────────────────
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { logOps } from "@/lib/core/ops";
import { evaluate } from "@/lib/core/rbac";
import { agentHoldsCustomerMoney } from "./agency-collect-core";
import { attributedAgentsOf } from "./agency-link";
import {
  AGENCY_PAYABLE_CAP,
  AGENCY_REPORT_PAGE_SIZE,
  AGENCY_REPORT_TABS,
  agencyAgentsOf,
  agencyCommissionRangeOf,
  agencyIdsWithBookings,
  agencyPayableOf,
  agencyProfitOf,
  agencyQuotaDrifted,
  agencyQuotaOf,
  type AgencyAgentsBlock,
  type AgencyAllots,
  type AgencyCommissionRange,
  type AgencyLedgerSum,
  type AgencyPayable,
  type AgencyPayableIn,
  type AgencyProfitBlock,
  type AgencyQuotaBlock,
  type AgencyReportAccount,
  type AgencyReportBooking,
  type AgencyReportTab,
} from "./agency-report-core";
import { CHARGE_SET_KINDS } from "./agent-ledger-core";
import { tzOf, unitVatSettingsOf, vatRegisteredOf } from "./costs";
import { tripsFail, type TripsFail, type TripsScreenCtx, type TripsUnitGate } from "./pickup";
import { REPORT_PRODUCTS_MAX, bookingMoneyInOfRow, reportPresetsOf } from "./report-core";
import { build, enter, filtersOf, warningsOf, type Built, type TripReportVM } from "./reports";

export type AgencyReportField = "range" | "basis" | "product" | "agent" | "tab" | "page";
export type AgencyReportFail = TripsFail & { field?: AgencyReportField; today?: string };
/** caps ใช้ในข้อสอบเท่านั้น (หน้า/action ไม่ส่ง) */
export type AgencyReportOpts = { now?: Date; caps?: { departures?: number; bookings?: number; commissions?: number } };
export type AgencyReportVM = {
  unit: TripReportVM["unit"];
  filter: { from: string; to: string; days: number; basis: TripReportVM["filter"]["basis"]; productId: string | null; agentId: string | null; tab: AgencyReportTab; page: number };
  presets: TripReportVM["presets"];
  products: TripReportVM["products"];
  productsTotal: number;
  productsTruncated: boolean;
  agentOptions: { id: string; code: string; name: string }[];
  flags: {
    costView: boolean;
    ledgerView: boolean;
    quotaView: boolean;
    /** null = ไม่ได้อ่านยอด (ไม่มีสิทธิ์สมุด หรือไม่ใช่แท็บเอเจนซี่) */
    balanceComplete: boolean | null;
    exportAvailable: boolean;
    commissionWithVat: boolean | null;
  };
  warnings: TripReportVM["warnings"];
  agents: (AgencyAgentsBlock & { page: number; pageCount: number; total: number }) | null;
  commission: { payable: AgencyPayable; range: AgencyCommissionRange } | null;
  /** โควตาเอเจนซี่ × สินค้า · นับตามวันเดินทางเสมอ */
  quota: (AgencyQuotaBlock & { page: number; pageCount: number; total: number }) | null;
  /** กำไรต่อช่องทาง · null เมื่อไม่เห็นต้นทุนหรือเลือกฐานวันจอง */
  profit: AgencyProfitBlock | null;
};

const IN = z.strictObject({
  unitId: z.string().min(1).max(128),
  from: z.unknown().optional(),
  to: z.unknown().optional(),
  basis: z.unknown().optional(),
  productId: z.unknown().optional(),
  agentId: z.unknown().optional(),
  tab: z.unknown().optional(),
  page: z.unknown().optional(),
});
const ID_RE = /^[A-Za-z0-9_-]{1,128}$/;
const OPS_SOURCE = "trips.agency_report";
const AGENT_NOT_FOUND = "ไม่พบเอเจนซี่นี้ในหน่วยที่เลือก";
export const isFail = (x: object): x is TripsFail => "ok" in x && x.ok === false;
/** ผลผิดของตัวตรวจ/ตัวอ่าน T1.7 — ช่อง channel/group ไม่ถูกส่งเข้าไป จึงไม่มีวันเป็น field ของผลนี้ */
export const failOf = (x: TripsFail & { field?: string; today?: string }): AgencyReportFail => x as AgencyReportFail;
const opt = (v: unknown) => v === undefined || v === null || v === "";
const isTab = (v: unknown): v is AgencyReportTab => typeof v === "string" && (AGENCY_REPORT_TABS as readonly string[]).includes(v);
const int = (v: unknown): number => {
  const n = Number(v ?? 0);
  return Number.isSafeInteger(n) ? n : 0;
};

/** การจองของ build ⇒ แถวของรายงาน (เอเจนซี่ + ใครเก็บเงิน + payable ผ่านตัวแปลงแถวตัวเดียวของ T1.7) */
async function bookingsOf(g: TripsUnitGate, b: Built): Promise<AgencyReportBooking[]> {
  const all = b.calcs.flatMap((c) => c.perBooking.map((x) => ({ ...x, cancelled: c.dep.status === "CANCELLED" })));
  const agentOf = await attributedAgentsOf(g.tenantId, all.map(({ b: r }) => ({ id: r.id, agentAccountId: r.agentAccountId, linkId: r.linkId ?? null })));
  return all.map(({ b: r, m, cancelled }) => ({
    id: r.id,
    productId: r.productId,
    status: r.status,
    direct: !r.agentAccountId && !r.linkId,
    agentId: agentOf.get(r.id) ?? null,
    agentCollect: agentHoldsCustomerMoney(r),
    departureCancelled: cancelled,
    m,
    chargeSatang: bookingMoneyInOfRow(r, { unitVatRegistered: null, departureCancelled: cancelled }).input.payableSatang - r.passThroughSatang,
    commissionSatang: r.commissionSatang,
  }));
}

/**
 * สมุดของการจองในชุด (คิวรีเดียว · จำนวนแถว = จำนวนการจองที่เอเจนซี่เก็บเงิน): Σ CHARGE · ส่วนที่ผูกใบแจ้งยอดที่ออกแล้ว ·
 * ค่ายกเลิก = ชุด CHARGE + CANCELLATION + COMMISSION_CLAWBACK (ไม่นับแถวรับ/คืนเงินและปรับยอด) ·
 * sold = เคยยืนยันจริง ดูจากที่ถือที่แปลงเป็นขายแล้ว ไม่ดูจากสมุด (แถวในสมุดหายต้องยังเห็นส่วนต่าง)
 */
async function ledgerOf(g: TripsUnitGate, ids: readonly string[]): Promise<Map<string, AgencyLedgerSum>> {
  if (!ids.length) return new Map();
  const feeKinds = [...CHARGE_SET_KINDS, "CANCELLATION", "COMMISSION_CLAWBACK"];
  const rows = await g.db.$queryRaw<{ id: string; status: string; sold: boolean; charge: unknown; billed: unknown; fee: unknown }[]>`
    SELECT b."id", b."status",
      (b."payMethod" <> 'PAY_NOW' OR EXISTS (SELECT 1 FROM "TripHold" h WHERE h."bookingId" = b."id" AND h."tenantId" = ${g.tenantId} AND h."status" = 'CONVERTED')) AS "sold",
      l."charge", l."billed", l."fee"
    FROM "TripBooking" b
    LEFT JOIN LATERAL (
      SELECT sum(e."amountSatang") FILTER (WHERE e."kind" = 'CHARGE') AS "charge",
        sum(e."amountSatang") FILTER (WHERE e."kind" = 'CHARGE' AND s."status" IN ('ISSUED', 'PARTIAL', 'PAID')) AS "billed",
        sum(e."amountSatang") FILTER (WHERE e."kind" = ANY(${feeKinds}::text[])) AS "fee"
      FROM "AgentLedgerEntry" e LEFT JOIN "AgentStatement" s ON s."id" = e."statementId" AND s."tenantId" = ${g.tenantId}
      WHERE e."bookingId" = b."id" AND e."tenantId" = ${g.tenantId}
    ) l ON true
    WHERE b."tenantId" = ${g.tenantId} AND b."unitId" = ${g.unitId} AND b."id" = ANY(${[...ids]}::text[])`;
  return new Map(rows.map((r) => [r.id, { status: r.status, sold: r.sold, chargeSatang: int(r.charge), billedSatang: int(r.billed), feeSatang: int(r.fee) }]));
}

/** คอมฯ ของลิงก์ที่ยังไม่จ่าย ของหน่วยนี้ ทุกช่วงเวลา (§4.3 ก) · เกินเพดาน ⇒ null */
export async function payableRowsOf(g: TripsUnitGate, agentId: string | null, opts: AgencyReportOpts | undefined): Promise<AgencyPayableIn[] | null> {
  const c = opts?.caps?.commissions;
  const cap = typeof c === "number" && Number.isSafeInteger(c) && c > 0 ? c : AGENCY_PAYABLE_CAP;
  const agent = agentId === null ? Prisma.empty : Prisma.sql` AND c."agentAccountId" = ${agentId}`;
  const rows = await g.db.$queryRaw<{
    bookingId: string; bookingCode: string; agentId: string; status: string; commissionSatang: number; vatSatang: number; earnedSatang: number | null; earnedVatSatang: number | null;
    bookingStatus: string; travelDate: Date; clawbackRule: string | null; payable: string | null; pt: string | null; rcv: unknown; rcvPt: unknown; rfd: unknown; rfdPt: unknown;
  }[]>`
    SELECT c."bookingId", b."code" AS "bookingCode", c."agentAccountId" AS "agentId", c."status", c."commissionSatang", c."vatSatang", c."earnedSatang", c."earnedVatSatang",
      b."status" AS "bookingStatus", b."travelDate", b."policySnapshot"->'commission'->>'clawbackRule' AS "clawbackRule",
      b."policySnapshot"->'totals'->>'payableSatang' AS "payable", b."policySnapshot"->'totals'->>'passThroughSatang' AS "pt",
      e."rcv", e."rcvPt", e."rfd", e."rfdPt"
    FROM "AgentCommission" c
    JOIN "TripBooking" b ON b."id" = c."bookingId" AND b."tenantId" = ${g.tenantId} AND b."unitId" = ${g.unitId}
    LEFT JOIN LATERAL (
      SELECT sum(x."amountSatang") FILTER (WHERE x."kind" = 'RECEIVED') AS "rcv", sum(x."passThroughSatang") FILTER (WHERE x."kind" = 'RECEIVED') AS "rcvPt",
        sum(x."amountSatang") FILTER (WHERE x."kind" = 'REFUNDED') AS "rfd", sum(x."passThroughSatang") FILTER (WHERE x."kind" = 'REFUNDED') AS "rfdPt"
      FROM "TripMoneyEvent" x WHERE x."bookingId" = b."id" AND x."tenantId" = ${g.tenantId}
    ) e ON true
    WHERE c."tenantId" = ${g.tenantId} AND c."bookingKind" = 'TRIP' AND c."bookingUnitId" = ${g.unitId} AND c."settleMode" = 'PAYOUT' AND c."status" IN ('PENDING', 'EARNED')${agent}
    LIMIT ${cap + 1}`;
  if (rows.length > cap) return null;
  return rows.map((r) => ({
    bookingId: r.bookingId,
    bookingCode: r.bookingCode,
    agentId: r.agentId,
    status: r.status,
    vatSatang: r.vatSatang,
    earnedSatang: r.earnedSatang ?? 0,
    earnedVatSatang: r.earnedVatSatang ?? 0,
    travelDate: r.travelDate.toISOString().slice(0, 10),
    facts: {
      status: r.bookingStatus,
      commissionSatang: r.commissionSatang,
      clawbackRule: r.clawbackRule,
      payableSatang: int(r.payable),
      passThroughSatang: int(r.pt),
      receivedSatang: int(r.rcv),
      receivedPassThroughSatang: int(r.rcvPt),
      refundedSatang: int(r.rfd),
      refundedPassThroughSatang: int(r.rfdPt),
    },
  }));
}

/**
 * บัญชีเอเจนซี่ (คิวรีเดียว): รับหน่วยนี้ · ที่มีการจองในช่วง (extra) · ยังค้างจากหน่วยนี้แม้เลิกรับแล้ว (withBalance) · มีคอมฯ ลิงก์ของหน่วยนี้ที่ยังไม่จ่าย (withPayable)
 * owesUnit ไม่รู้ว่าหนี้ก้อนไหนจ่ายแล้ว: บัญชีที่เคยขายหน่วยนี้แล้วค้างใหม่ที่หน่วยอื่น ยังนับ (นับเกินดีกว่าหนี้หาย · มติ r1) · ยอดคงเหลืออ่านเฉพาะเมื่อ withBalance และเห็นทุกหน่วยของบัญชี (seesAll ของ agent-money.ts · OQ113) */
export async function accountsOf(g: TripsUnitGate, extra: readonly string[], withBalance: boolean, withPayable: boolean): Promise<AgencyReportAccount[]> {
  const balCol = withBalance ? Prisma.sql`, COALESCE(h."balanceSatang", 0) AS "balance", COALESCE(u."owes", false) AS "owesUnit"` : Prisma.empty;
  const balJoin = withBalance
    ? Prisma.sql` LEFT JOIN "AgentBalance" h ON h."agentAccountId" = a."id" AND h."tenantId" = ${g.tenantId}
      LEFT JOIN LATERAL (
        SELECT sum(e."amountSatang") <> 0 AS "owes" FROM "AgentLedgerEntry" e
        WHERE h."balanceSatang" <> 0 AND e."agentAccountId" = a."id" AND e."unitId" = ${g.unitId} AND e."tenantId" = ${g.tenantId}
      ) u ON true`
    : Prisma.empty;
  const orOwes = withBalance ? Prisma.sql` OR u."owes"` : Prisma.empty;
  const orPayable = withPayable
    ? Prisma.sql` OR EXISTS (SELECT 1 FROM "AgentCommission" c WHERE c."agentAccountId" = a."id" AND c."tenantId" = ${g.tenantId} AND c."bookingKind" = 'TRIP' AND c."bookingUnitId" = ${g.unitId} AND c."settleMode" = 'PAYOUT' AND c."status" IN ('PENDING', 'EARNED'))`
    : Prisma.empty;
  const rows = await g.db.$queryRaw<{ id: string; code: string; name: string; status: string; unitIds: string[]; balance?: unknown; owesUnit?: boolean }[]>`
    SELECT a."id", a."code", a."legalName" AS "name", a."status", a."unitIds"${balCol}
    FROM "AgentAccount" a${balJoin}
    WHERE a."tenantId" = ${g.tenantId} AND (cardinality(a."unitIds") = 0 OR ${g.unitId} = ANY(a."unitIds") OR a."id" = ANY(${[...extra]}::text[])${orOwes}${orPayable})
    ORDER BY a."code", a."id"`;
  const access = g.member.unitAccess;
  const unrestricted = g.member.role === "OWNER" || access.includes("*");
  return rows.map((a) => ({
    id: a.id,
    code: a.code,
    name: a.name,
    status: a.status,
    admits: a.unitIds.length === 0 || a.unitIds.includes(g.unitId),
    owesUnit: a.owesUnit === true,
    balanceSatang: withBalance && (unrestricted || (a.unitIds.length > 0 && a.unitIds.every((u) => access.includes(u)))) ? int(a.balance) : null,
  }));
}

/**
 * โควตาของรอบในชุดเดียวกับ build (ไม่รวมรอบยกเลิก · หน่วย/ช่วงวัน/สินค้าจึงตรงกันโดยโครง) · คิวรีเดียว · แถวกลุ่มว่าง = จำนวนรอบไม่ซ้ำ
 * เหลือ/รอระบบคืน = กติกาเดียวกับ allotLeftOf (ยังไม่คืน ∧ releaseAt > ตอนนี้) · qty 0 ⇒ ตัวนับทุกตัว 0 (CHECK ฐาน) จึงไม่อ่าน
 */
async function allotsOf(g: TripsUnitGate, b: Built): Promise<AgencyAllots> {
  const deps = b.calcs.filter((c) => c.dep.status !== "CANCELLED").map((c) => c.dep);
  if (!deps.length) return { rows: [], distinctSlots: 0, distinctDepartedSlots: 0 };
  const gone = deps.filter((d) => d.endsAt.getTime() <= b.now.getTime()).map((d) => d.id);
  const now = b.now.toISOString();
  type Row = { all: number; agentId: string | null; productId: string | null } & Record<"slots" | "qty" | "used" | "held" | "returned" | "released" | "dueBack" | "left" | "departedSlots" | "departedQty" | "departedUsed", unknown>;
  const rows = await g.db.$queryRaw<Row[]>`
    SELECT GROUPING(x."agentAccountId")::int AS "all", x."agentAccountId" AS "agentId", x."productId",
      count(DISTINCT x."slotId") AS "slots", sum(x."qty") AS "qty", sum(x."used") AS "used", sum(x."held") AS "held", sum(x."returnedToPublic") AS "returned",
      sum(x."releasedQty") FILTER (WHERE x."releasedAt" IS NOT NULL) AS "released",
      sum(x."rest") FILTER (WHERE x."releasedAt" IS NULL AND x."releaseAt" <= ${now}::timestamp) AS "dueBack",
      sum(x."rest") FILTER (WHERE x."releasedAt" IS NULL AND x."releaseAt" > ${now}::timestamp) AS "left",
      count(DISTINCT x."slotId") FILTER (WHERE x."gone") AS "departedSlots", sum(x."qty") FILTER (WHERE x."gone") AS "departedQty", sum(x."used") FILTER (WHERE x."gone") AS "departedUsed"
    FROM (
      SELECT a.*, a."qty" - a."used" - a."held" - a."returnedToPublic" AS "rest", a."slotId" = ANY(${gone}::text[]) AS "gone"
      FROM "AgentAllotment" a
      WHERE a."tenantId" = ${g.tenantId} AND a."unitId" = ${g.unitId} AND a."productKind" = 'TRIP' AND a."qty" > 0 AND a."slotId" = ANY(${deps.map((d) => d.id)}::text[])
    ) x
    GROUP BY GROUPING SETS ((x."agentAccountId", x."productId"), ())`;
  const all = rows.find((r) => r.all === 1);
  return {
    rows: rows.flatMap((r) =>
      r.agentId === null || r.productId === null
        ? []
        : [{ agentId: r.agentId, productId: r.productId, slots: int(r.slots), qty: int(r.qty), used: int(r.used), held: int(r.held), returned: int(r.returned), released: int(r.released), dueBack: int(r.dueBack), left: int(r.left), departedSlots: int(r.departedSlots), departedQty: int(r.departedQty), departedUsed: int(r.departedUsed) }],
    ),
    distinctSlots: int(all?.slots),
    distinctDepartedSlots: int(all?.departedSlots),
  };
}

/** ไม่ตรงการจอง ⇒ เหตุ ERROR ครั้งเดียวต่อ (เรื่อง, หน่วย, วันของหน่วย) · ไม่มีตัวเลขเงิน/ชื่อเอเจนซี่ */
async function reportMismatch(g: TripsUnitGate, b: Built, what: "ยอดการจองไม่ตรงสมุดเอเจนซี่" | "ตัวนับโควตาเกินที่นั่งที่ขาย"): Promise<void> {
  const message = `รายงานเอเจนซี่: ${what} (unit=${g.unitId} day=${b.today})`;
  const seen = await g.db.$queryRaw<{ x: number }[]>`SELECT 1 AS "x" FROM "OpsEvent" WHERE "source" = ${OPS_SOURCE} AND "tenantId" = ${g.tenantId} AND "message" = ${message} LIMIT 1`;
  if (!seen.length) await logOps("ERROR", OPS_SOURCE, message, { tenantId: g.tenantId, detail: JSON.stringify({ unitId: g.unitId, from: b.range.from, to: b.range.to, basis: b.f.basis }) });
}

// ═══════════════ ด่าน + ตัวกรอง + อ่าน (ตัวเดียวของจอและไฟล์) ═══════════════
type Entered = Exclude<Awaited<ReturnType<typeof enter>>, TripsFail>;
export type AgencyReportGate = { e: Entered; g: TripsUnitGate; costView: boolean; ledgerView: boolean; quotaView: boolean };
export async function agencyReportGate(ctx: TripsScreenCtx, unitId: string): Promise<AgencyReportGate | AgencyReportFail> {
  const e = await enter(ctx, unitId);
  if (isFail(e)) return failOf(e);
  const agencyCan = (action: string) => evaluate(e.g.member, { module: "agency", action });
  if (!agencyCan("agency.account.view")) return tripsFail("FORBIDDEN");
  return { e, g: e.g, costView: e.costView, ledgerView: agencyCan("agency.ledger.view"), quotaView: agencyCan("agency.quota.view") };
}

type Filters = Exclude<ReturnType<typeof filtersOf>, TripsFail>;
export type AgencyReportFilter = { f: Filters; tab: AgencyReportTab; agentId: string | null };
/** ตัวกรองร่วมตรวจด้วยตัวตรวจของ T1.7 (tab เป็นชุดของรายงานนี้ ⇒ ตรวจเอง) */
export function agencyReportFilter(d: { from?: unknown; to?: unknown; basis?: unknown; productId?: unknown; agentId?: unknown; tab?: unknown; page?: unknown }): AgencyReportFilter | AgencyReportFail {
  const f = filtersOf({ from: d.from, to: d.to, basis: d.basis, productId: d.productId, page: d.page });
  if (isFail(f)) return failOf(f);
  if (!opt(d.tab) && !isTab(d.tab)) return { ...tripsFail("INVALID_INPUT"), field: "tab" };
  if (!opt(d.agentId) && !(typeof d.agentId === "string" && ID_RE.test(d.agentId))) return { ...tripsFail("INVALID_INPUT"), field: "agent" };
  const tab: AgencyReportTab = isTab(d.tab) ? d.tab : "agents";
  // แท็บกำไรไม่ใช้ตัวกรองเอเจนซี่ (ตรวจแค่รูป)
  return { f, tab, agentId: tab !== "profit" && typeof d.agentId === "string" && d.agentId ? d.agentId : null };
}
/** ผู้ดูเปิดบล็อกของแท็บนี้ได้ไหม (= ส่งออกได้) */
export function agencyTabAllowed(r: AgencyReportGate, tab: AgencyReportTab): boolean {
  if (tab === "quota") return r.quotaView;
  return tab === "agents" || r.costView;
}

/** ตัวกรองเลือกได้ = ทุกบัญชีที่ accountsOf คืน · อื่นทั้งหมด ⇒ ข้อความเดียว (ไม่บอกว่ามีจริงที่อื่น) */
export const agentMissing = (accounts: readonly AgencyReportAccount[], agentId: string | null): AgencyReportFail | null =>
  agentId !== null && !accounts.some((a) => a.id === agentId) ? { ...tripsFail("NOT_FOUND", AGENT_NOT_FOUND), field: "agent" } : null;

/** เอเจนซี่เคยมีการจองในหน่วยนี้ (ตรงหรือผ่านลิงก์ขาย · ทุกช่วงเวลา) — ใช้ตัดสินว่า "ไม่พบ" หรือ "ไม่มีค้างจ่าย" เท่านั้น */
export async function agentSoldInUnit(g: TripsUnitGate, agentId: string): Promise<boolean> {
  const rows = await g.db.$queryRaw<{ x: number }[]>`
    SELECT 1 AS "x" FROM "AgentAccount" a
    JOIN "TripBooking" b ON b."tenantId" = ${g.tenantId} AND b."unitId" = ${g.unitId}
      AND (b."agentAccountId" = a."id" OR b."linkId" IN (SELECT l."id" FROM "AgentLink" l WHERE l."agentAccountId" = a."id" AND l."tenantId" = ${g.tenantId}))
    WHERE a."id" = ${agentId} AND a."tenantId" = ${g.tenantId} LIMIT 1`;
  return rows.length > 0;
}

export type AgencyReportData = {
  b: Built;
  bookings: AgencyReportBooking[];
  allots: AgencyAllots | null;
  ledger: Map<string, AgencyLedgerSum> | null;
  payable: AgencyPayableIn[] | null;
  accounts: AgencyReportAccount[];
  /** บัญชีที่มีการจองหรือโควตาในช่วง */
  active: Set<string>;
};
/**
 * การจอง + โควตาใน snapshot เดียว (REPEATABLE READ): ยืนยัน/ยกเลิกแทรกกลางไม่ทำให้ "ใช้" กับ "ที่กลาง" มาจากคนละเวลา
 * 🔴 ใน transaction ต้องอ่านผ่าน tx เท่านั้น — เขตเวลา/ค่าตั้ง/สินค้าอ่านก่อนเปิด (ใช้คนละการเชื่อมต่อ · ถือ tx แล้วรออีกเส้น = พูลค้างเมื่อเปิดพร้อมกันหลายคน)
 */
async function readQuotaPair(r: AgencyReportGate, f: Filters, opts: AgencyReportOpts | undefined) {
  const { g } = r;
  const now = opts?.now instanceof Date && !Number.isNaN(opts.now.getTime()) ? opts.now : new Date();
  const pre = await basicsOf(g, now);
  return g.db.$transaction(
    async (tx) => {
      const snap: TripsUnitGate = { ...g, db: tx as unknown as TripsUnitGate["db"] };
      const b = await build({ ...r.e, g: snap }, f, { ...opts, now }, pre);
      return { b, allots: isFail(b) ? null : await allotsOf(snap, b) };
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
  );
}
/** ของที่ build อ่านนอกตารางรอบ/การจอง/ต้นทุน — ต้องได้ผลเดียวกับ basicsOf ของ reports.ts (ซึ่งยังไม่ส่งออก) รวมลำดับสินค้า */
async function basicsOf(g: TripsUnitGate, now: Date): Promise<NonNullable<Parameters<typeof build>[3]>> {
  const [tz, vat, rows] = await Promise.all([
    tzOf(g),
    unitVatSettingsOf(g, now),
    g.db.tripProduct.findMany({ where: { tenantId: g.tenantId, unitId: g.unitId }, select: { id: true, title: true, sourceKind: true } }),
  ]);
  const textOf = (v: unknown, k: "th" | "en") => {
    const s = typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>)[k] : null;
    return typeof s === "string" ? s : "";
  };
  const products = rows
    .map((p) => ({ id: p.id, titleTh: textOf(p.title, "th"), titleEn: textOf(p.title, "en").trim() ? textOf(p.title, "en") : null, sourceKind: p.sourceKind }))
    .sort((a, b) => a.titleTh.localeCompare(b.titleTh, "th") || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return { tz, registered: vatRegisteredOf(vat), products };
}

export async function readAgencyReport(r: AgencyReportGate, q: AgencyReportFilter, opts: AgencyReportOpts | undefined): Promise<AgencyReportData | AgencyReportFail> {
  const { g } = r;
  const { tab, agentId } = q;
  const withQuota = tab === "quota" && r.quotaView;
  const f: Filters = tab === "quota" ? { ...q.f, basis: "travel" } : q.f;
  const pair = withQuota ? await readQuotaPair(r, f, opts) : { b: await build(r.e, f, opts), allots: null };
  if (isFail(pair.b)) return failOf(pair.b);
  const { b, allots } = pair;
  const bookings = await bookingsOf(g, b);
  // อ่านจาก snapshot เดียว ⇒ ติดลบ = ข้อมูลเพี้ยนจริง (ไม่ใช่การแข่งกัน)
  if (allots && agencyQuotaDrifted(bookings, allots, agentId)) await reportMismatch(g, b, "ตัวนับโควตาเกินที่นั่งที่ขาย");
  const withLedger = tab === "agents" && r.ledgerView;
  const withPayable = tab === "commission" && r.costView;
  const [ledger, payable] = await Promise.all([
    withLedger ? ledgerOf(g, bookings.filter((x) => x.agentCollect && (agentId === null || x.agentId === agentId)).map((x) => x.id)) : null,
    withPayable ? payableRowsOf(g, agentId, opts) : null,
  ]);
  const active = agencyIdsWithBookings(bookings);
  for (const a of allots?.rows ?? []) active.add(a.agentId);
  const accounts = await accountsOf(g, [...active], withLedger, withPayable);
  return agentMissing(accounts, agentId) ?? { b, bookings, allots, ledger, payable, accounts, active };
}
/** บล็อกโควตา/กำไรจากข้อมูลที่อ่านแล้ว (ยังไม่แบ่งหน้า) — จอและไฟล์ใช้ตัวเดียวกัน */
export const agencyQuotaBlockOf = (x: AgencyReportData, agentId: string | null): AgencyQuotaBlock | null =>
  x.allots && agencyQuotaOf({ bookings: x.bookings, allots: x.allots, accounts: x.accounts, products: x.b.products, agentId });
export const agencyProfitBlockOf = (r: AgencyReportGate, b: Built): AgencyProfitBlock | null =>
  r.costView && b.f.basis === "travel"
    ? agencyProfitOf(
        b.calcs.map((c) => ({
          cancelled: c.money.state === "CANCELLED",
          ended: c.money.state === "ENDED",
          supplier: c.product?.sourceKind === "SUPPLIER",
          costSatang: c.money.costSatang ?? 0,
          costRows: c.money.costRows ?? 0,
          bookings: c.perBooking.map((x) => ({ channel: x.b.channel, viaLink: Boolean(x.b.linkId), m: x.m })),
        })),
      )
    : null;

export async function loadAgencyReportVM(ctx: TripsScreenCtx, input: unknown, opts?: AgencyReportOpts): Promise<{ ok: true; vm: AgencyReportVM } | AgencyReportFail> {
  const p = IN.safeParse(input);
  if (!p.success) return tripsFail("INVALID_INPUT");
  const r = await agencyReportGate(ctx, p.data.unitId);
  if (isFail(r)) return r;
  const q = agencyReportFilter(p.data);
  if (isFail(q)) return q;
  const { g, costView, ledgerView, quotaView } = r;
  const { f, tab, agentId } = q;
  const x = await readAgencyReport(r, q, opts);
  if (isFail(x)) return x;
  const { b, bookings, ledger, payable, accounts, active } = x;
  // รายการตัวเลือกตัดบัญชีที่ยังไม่เปิดใช้และไม่มีการจอง (m3)
  const options = accounts.filter((a) => (a.status !== "INVITED" && a.status !== "PENDING") || active.has(a.id) || a.id === agentId);

  let page = 1;
  const paged = <T>(rows: readonly T[]) => {
    const pageCount = Math.max(1, Math.ceil(rows.length / AGENCY_REPORT_PAGE_SIZE));
    page = Math.min(f.page, pageCount);
    return { rows: rows.slice((page - 1) * AGENCY_REPORT_PAGE_SIZE, page * AGENCY_REPORT_PAGE_SIZE), page, pageCount, total: rows.length };
  };
  let agents: AgencyReportVM["agents"] = null;
  let balanceComplete: boolean | null = null;
  if (tab === "agents") {
    const { balanceComplete: complete, ...block } = agencyAgentsOf({ bookings, accounts, agentId, costView, ledger });
    balanceComplete = complete;
    agents = { ...block, ...paged(block.rows) };
    if (block.reconcile && block.reconcile.diffSatang !== 0) await reportMismatch(g, b, "ยอดการจองไม่ตรงสมุดเอเจนซี่");
  }
  const quotaBlock = agencyQuotaBlockOf(x, agentId);
  const quota = quotaBlock && { ...quotaBlock, ...paged(quotaBlock.rows) };
  const profit = tab === "profit" ? agencyProfitBlockOf(r, b) : null;
  return {
    ok: true,
    vm: {
      unit: { id: g.unitId, slug: g.unitSlug, tz: b.tz, today: b.today, nowIso: b.now.toISOString() },
      filter: { from: b.range.from, to: b.range.to, days: b.range.days, basis: f.basis, productId: f.productId, agentId, tab, page },
      presets: reportPresetsOf(b.today).filter((x) => !(f.basis === "booked" && x.key === "next30")),
      products: [...b.products.slice(0, REPORT_PRODUCTS_MAX), ...b.products.slice(REPORT_PRODUCTS_MAX).filter((x) => x.id === f.productId)].map((x) => ({ id: x.id, titleTh: x.titleTh, titleEn: x.titleEn })),
      productsTotal: b.products.length,
      productsTruncated: b.products.length > REPORT_PRODUCTS_MAX,
      agentOptions: options.map((a) => ({ id: a.id, code: a.code, name: a.name })),
      flags: {
        costView,
        ledgerView,
        quotaView,
        balanceComplete,
        exportAvailable: agencyTabAllowed(r, tab) && !(tab === "profit" && f.basis === "booked"),
        commissionWithVat: costView ? b.calcs.some((c) => c.perBooking.some((x) => x.commissionVatCounted)) : null,
      },
      warnings: warningsOf(b),
      agents,
      commission: tab === "commission" && costView ? { payable: agencyPayableOf(payable, accounts), range: agencyCommissionRangeOf(bookings, payable, accounts, agentId) } : null,
      quota,
      profit,
    },
  };
}
