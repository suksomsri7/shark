// ─────────────────────────────────────────────────────────────
// trips/agency-report-export.ts — ส่งออก CSV ของรายงานเอเจนซี่ฝั่งร้าน (4 แท็บ) · RUN TRIPS A2.5a2 (ใบ ledger/trips-briefs/A2.5-current.md §a2.5)
// exportAgencyReportCsv(ctx{tenantId,actorUserId}, {unitId, tab, from?, to?, basis?, productId?, agentId?, locale?}, opts?) ⇒ { ok:true, value } | { ok:false, code, message, field?, minutes? } — ไม่ throw (ยกเว้นฐานล่ม)
// 🔴 ลำดับด่าน: รูป → สิทธิ์ (ชุดเดียวกับจอ) → ช่วงวัน/ฐาน/สินค้า → ถัง 20/ชม. ร่วมกับไฟล์รายงานทัวร์ → อ่าน → audit → คืนไฟล์ (อินพุตผิดไม่กินถัง · audit ล้ม ⇒ ไม่คืนไฟล์)
// 🔴 ตัวเลขทุกช่องมาจากตัวอ่าน/ตัวคิดเดียวกับจอ (readAgencyReport + แกน) · ไม่มีสูตรในไฟล์นี้ · ผู้ไม่มีสิทธิ์ต้นทุน/สมุดไม่ได้คอลัมน์นั้นเลย
// 🔴 คอมมิชชัน = ใบจ่ายเงินต่อการจองที่ค้างจ่ายตอนนี้: ไม่ขึ้นกับช่วงวัน/ฐาน/สินค้า และไม่เรียก build · เกินเพดานอ่าน ⇒ ไม่ให้ไฟล์
// 🔴 ข้อมูลล้วน (ไม่มีบรรทัดรวม) · สตริงทุกช่องผ่าน reportCsv/csvCell (กันสูตร) · ไม่มีชื่อ/เบอร์ลูกค้า · audit ไม่มียอดเงิน/ชื่อ
// ─────────────────────────────────────────────────────────────
import { z } from "zod";
import { checkRateLimitDb } from "@/lib/core/rate-limit-db";
import enMessages from "@/messages/en/trips.json";
import thMessages from "@/messages/th/trips.json";
import { agencyAgentsOf, agencyDueRowsOf, type AgencyReportTab } from "./agency-report-core";
import {
  accountsOf,
  agencyProfitBlockOf,
  agencyQuotaBlockOf,
  agencyReportFilter,
  agencyReportGate,
  agencyTabAllowed,
  agentMissing,
  agentSoldInUnit,
  failOf,
  isFail,
  payableRowsOf,
  readAgencyReport,
  type AgencyReportFail,
  type AgencyReportFilter,
  type AgencyReportGate,
  type AgencyReportOpts,
} from "./agency-report";
import { tzOf } from "./costs";
import { utcToLocal } from "./departures-core";
import { tripsFail, type TripsScreenCtx } from "./pickup";
import { REPORT_EXPORT_RATE, TRIPS_REPORT_CSV_CAP, reportCsv, reportRangeOf, type ReportCell } from "./report-core";

export type AgencyReportCsvOut = { filename: string; csv: string; rows: number; total: number; truncated: boolean; withCost: boolean; withLedger: boolean };
type ExportFail = AgencyReportFail & { minutes?: number };
type Locale = "th" | "en";
const TEXT = { th: thMessages, en: enMessages } as const;
type Column = keyof typeof thMessages.agencyReport.csv;

const IN = z.strictObject({
  unitId: z.string().min(1).max(128),
  tab: z.string(),
  from: z.unknown().optional(),
  to: z.unknown().optional(),
  basis: z.unknown().optional(),
  productId: z.unknown().optional(),
  agentId: z.unknown().optional(),
  locale: z.enum(["th", "en"]).optional(),
});
const COLUMNS = {
  agents: ["agentCode", "agentName", "soldVia", "bookings", "seats", "noShow", "cancelled", "heldBookings", "pendingRefund", "cancelRatePct", "sales", "vat", "revenueExVat"],
  agentsCost: ["commission", "afterCommission"],
  agentsLedger: ["cancelFee", "balance"],
  commission: ["bookingCode", "travelDate", "agentCode", "agentName", "payStatus", "commissionDue", "commissionVat"],
  quota: ["agentCode", "agentName", "product", "slots", "qty", "used", "usedPct", "holding", "returned", "released", "dueBack", "left", "publicSeats"],
  profit: ["channelGroup", "channel", "bookings", "seats", "sales", "revenueExVat", "commission", "afterCommission", "cost", "grossProfit", "marginPct"],
} as const satisfies Record<string, readonly Column[]>;

const money = (v: number | null): ReportCell => (v === null ? null : { satang: v });
const cap = <T>(xs: readonly T[]): readonly T[] => xs.slice(0, TRIPS_REPORT_CSV_CAP);
/** total = จำนวนแถวก่อนตัดที่เพดาน */
type Sheet = { columns: readonly Column[]; lines: ReportCell[][]; total: number };

/** ใบจ่ายเงิน: ไม่ผ่าน build (ช่วงวันใหญ่ต้องไม่กันไฟล์นี้) */
async function commissionSheet(r: AgencyReportGate, agentId: string | null, locale: Locale, opts: AgencyReportOpts): Promise<Sheet | AgencyReportFail> {
  const [payable, accounts] = await Promise.all([payableRowsOf(r.g, agentId, opts), accountsOf(r.g, [], false, true)]);
  const missing = agentMissing(accounts, agentId);
  // เลิกรับหน่วยนี้แล้วและไม่มีค้างจ่าย แต่เคยขาย (จอเลือกได้) ⇒ ไฟล์ 0 แถว ไม่ใช่ "ไม่พบ"
  if (missing && !(agentId !== null && (await agentSoldInUnit(r.g, agentId)))) return missing;
  if (payable === null) return tripsFail("REPORT_TOO_LARGE", "รายการคอมมิชชันค้างจ่ายมากเกินไป — เลือกส่งออกทีละเอเจนซี่");
  const t = TEXT[locale].agencyReport.csvText;
  const accOf = new Map(accounts.map((a) => [a.id, a]));
  const due = agencyDueRowsOf(payable);
  const lines = cap(due).map((x): ReportCell[] => {
    const a = accOf.get(x.agentId);
    return [x.bookingCode, x.travelDate, a?.code ?? null, a?.name ?? t.unknownAgent, x.bucket === "earned" ? t.payEarned : t.payToClose, money(x.amountSatang), money(x.vatSatang)];
  });
  return { columns: COLUMNS.commission, lines, total: due.length };
}

async function reportSheet(r: AgencyReportGate, q: AgencyReportFilter, locale: Locale, opts: AgencyReportOpts): Promise<Sheet | AgencyReportFail> {
  const x = await readAgencyReport(r, q, opts);
  if (isFail(x)) return x;
  const { agencyReport, report } = TEXT[locale];
  const t = agencyReport.csvText;
  if (q.tab === "agents") {
    const { rows } = agencyAgentsOf({ bookings: x.bookings, accounts: x.accounts, agentId: q.agentId, costView: r.costView, ledger: x.ledger });
    const lines = cap(rows).map((a): ReportCell[] => [
      a.code,
      a.name ?? t.unknownAgent,
      [a.via.portal ? t.viaPortal : "", a.via.link ? t.viaLink : ""].filter(Boolean).join(" + "),
      a.bookings,
      a.seats,
      a.noShow,
      a.cancelled,
      a.held,
      a.pendingRefund,
      { bp: a.cancelRateBp },
      money(a.salesSatang),
      money(a.vatSatang),
      money(a.revenueExVatSatang),
      ...(r.costView ? [money(a.commissionCostSatang), money(a.afterCommissionSatang)] : []),
      ...(r.ledgerView ? [money(a.feeSatang), money(a.balanceSatang)] : []),
    ]);
    return { columns: [...COLUMNS.agents, ...(r.costView ? COLUMNS.agentsCost : []), ...(r.ledgerView ? COLUMNS.agentsLedger : [])], lines, total: rows.length };
  }
  if (q.tab === "quota") {
    const block = agencyQuotaBlockOf(x, q.agentId);
    if (!block) return tripsFail("FORBIDDEN");
    const lines = cap(block.rows).map((a): ReportCell[] => [
      a.code,
      a.name ?? t.unknownAgent,
      locale === "en" ? (a.titleEn ?? a.titleTh) : a.titleTh,
      a.slots,
      a.qty,
      a.used,
      { bp: a.usedBp },
      a.held,
      a.returned,
      a.released,
      a.dueBack,
      a.left,
      a.publicSeats,
    ]);
    return { columns: COLUMNS.quota, lines, total: block.rows.length };
  }
  const p = agencyProfitBlockOf(r, x.b);
  if (!p) return tripsFail("FORBIDDEN");
  const groupText: Record<string, string> = report.chgroup;
  const channelText: Record<string, string> = report.channel;
  const lines = p.groups.flatMap((g) =>
    g.channels.map((c): ReportCell[] => [
      groupText[g.group] ?? g.group,
      channelText[c.channel] ?? c.channel,
      c.bookings,
      c.seats,
      money(c.salesSatang),
      money(c.revenueExVatSatang),
      money(c.commissionCostSatang),
      money(c.afterCommissionSatang),
      p.totals.costRows > 0 ? money(c.costSatang) : null, // ทั้งช่วงยังไม่ใส่ต้นทุน ⇒ ว่าง (ไม่ใช่ 0)
      money(c.grossProfitSatang),
      { bp: c.marginBp },
    ]),
  );
  // แถวต้นทุนที่ไม่มีที่นั่งให้ปัน: กำไรของแถวนี้ = −ต้นทุน ⇒ Σ คอลัมน์ = ยอดรวมบนจอ
  if (p.unallocated.costSatang > 0) lines.push([t.unallocated, null, null, null, null, null, null, null, money(p.unallocated.costSatang), money(-p.unallocated.costSatang), null]);
  return { columns: COLUMNS.profit, lines: [...cap(lines)], total: lines.length };
}

export async function exportAgencyReportCsv(ctx: TripsScreenCtx, input: unknown, opts?: AgencyReportOpts): Promise<{ ok: true; value: AgencyReportCsvOut } | ExportFail> {
  const p = IN.safeParse(input);
  if (!p.success) return tripsFail("INVALID_INPUT");
  const r = await agencyReportGate(ctx, p.data.unitId);
  if (isFail(r)) return r;
  if (!p.data.tab) return { ...tripsFail("INVALID_INPUT"), field: "tab" };
  const q = agencyReportFilter(p.data);
  if (isFail(q)) return q;
  const { g } = r;
  const { f, agentId } = q;
  const tab: AgencyReportTab = q.tab;
  if (!agencyTabAllowed(r, tab)) return tripsFail("FORBIDDEN");
  if (tab === "profit" && f.basis === "booked") return { ...tripsFail("INVALID_INPUT"), field: "basis" };

  // เวลาเดียวทั้งคำขอ (ชื่อไฟล์ · ช่วงเริ่มต้น · ตัวอ่าน)
  const now = opts?.now instanceof Date && !Number.isNaN(opts.now.getTime()) ? opts.now : new Date();
  const isCommission = tab === "commission";
  const [tz, product] = await Promise.all([
    tzOf(g),
    f.productId !== null && !isCommission ? g.db.tripProduct.findFirst({ where: { tenantId: g.tenantId, unitId: g.unitId, id: f.productId }, select: { id: true } }) : null,
  ]);
  const today = utcToLocal(tz, now).ymd;
  const range = reportRangeOf({ from: f.from, to: f.to }, today);
  if (!isCommission) {
    if (!range.ok) return { ...tripsFail(range.code, range.code === "RANGE_TOO_LARGE" ? "เลือกช่วงได้ไม่เกิน 366 วัน" : undefined), field: "range" };
    if (f.productId !== null && !product) return { ...tripsFail("NOT_FOUND"), field: "product" };
  }

  // ถังเดียวกับไฟล์รายงานทัวร์ (trips/reports.ts) · ล้มระหว่างสร้างไฟล์ยังนับ (กันยิงงานหนักซ้ำ)
  const rl = await checkRateLimitDb(`trips:report:export:${g.tenantId}:${g.unitId}:${g.actorUserId}`, REPORT_EXPORT_RATE, now.getTime());
  if (!rl.ok) {
    const minutes = Math.max(1, Math.ceil((rl.retryAfterSec ?? 60) / 60));
    return { ...tripsFail("RATE_LIMITED", `ส่งออกบ่อยเกินไป — ลองใหม่ในอีก ${minutes} นาที`), minutes };
  }

  const locale = p.data.locale ?? "th";
  const at: AgencyReportOpts = { ...opts, now };
  const sheet = isCommission ? await commissionSheet(r, agentId, locale, at) : await reportSheet(r, q, locale, at);
  if (isFail(sheet)) return failOf(sheet);
  const head = TEXT[locale].agencyReport.csv;
  const truncated = sheet.total > sheet.lines.length;
  const from = range.ok ? range.from : null;
  const to = range.ok ? range.to : null;
  const value: AgencyReportCsvOut = {
    filename: `trips-agents-${tab}-${isCommission ? today : `${from}-${to}`}${truncated ? "-partial" : ""}.csv`,
    csv: reportCsv(sheet.columns.map((c) => head[c]), sheet.lines),
    rows: sheet.lines.length,
    total: sheet.total,
    truncated,
    withCost: tab === "agents" ? r.costView : tab !== "quota",
    withLedger: tab === "agents" && r.ledgerView,
  };
  try {
    await g.db.auditLog.create({
      data: {
        tenantId: g.tenantId,
        unitId: g.unitId,
        actorType: "USER",
        actorId: g.actorUserId,
        action: "trips.agency_report.exported",
        targetType: "BusinessUnit",
        targetId: g.unitId,
        // ฐาน/สินค้า = ที่ใช้กับไฟล์จริง (โควตานับวันเดินทางเสมอ · คอมมิชชันไม่ขึ้นกับทั้งสอง)
        after: {
          tab,
          from,
          to,
          basis: isCommission ? null : tab === "quota" ? "travel" : f.basis,
          productId: isCommission ? null : f.productId,
          agentId,
          rows: value.rows,
          total: value.total,
          truncated,
          withCost: value.withCost,
          withLedger: value.withLedger,
          locale,
        },
      },
    });
  } catch (err) {
    console.error("[trips.agency-report] export audit failed", { unitId: g.unitId, error: err instanceof Error ? err.message : String(err) });
    return tripsFail("BUSY", "ระบบกำลังยุ่ง — ลองส่งออกอีกครั้ง");
  }
  return { ok: true, value };
}
