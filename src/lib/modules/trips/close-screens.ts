// ─────────────────────────────────────────────────────────────
// trips/close-screens.ts — ตัวอ่านของจอ T1.5 รอบ b (ภาพ 12b ฉาก 6–9 · ใบ ledger/trips-briefs/T1.5.md + มติผู้คุม รอบ 1–6)
//   loadCloseScreenVM   — หน้า /departures/[id]/close: หัวรอบ · สิทธิ์ · ตัวอย่าง (previewTripClose — บริการเดิม ไม่คิดเงินใหม่) · ข้อมูลประกอบต่อการจอง
//                          (ชื่อผู้จอง · ช่องทาง · ยอดค้าง · ผลหลังปิด · เช็กอินมาช้า · ขายหลังปิด) · สรุปหลังปิด (ไม่มียอดรายได้ — มติรอบ 3 D7)
//   loadAwaitingCardVM  — การ์ด "รอปิดทริป" ในหน้ารอบและที่ว่าง (D5) = listTripsAwaitingClose (บริการเดิม) + ชื่อรอบ/ตัวนับเช็กอิน/เวลาปิดเอง
//   loadCrewLinksVM     — รายการลิงก์ทีมงานของรอบ (listCrewLinks เดิม) + ชื่อผู้ออก (หนี้ a1)
// 🔴 อ่านอย่างเดียว · ไม่เขียนแถวเงิน/สถานะ · ไม่แตะ close.ts/close-core.ts/jobs.ts/ops*.ts (เรียกผ่าน export เดิม) · ยอดเงินออกเฉพาะผู้มี trips.booking.view
// 🔴 สิทธิ์: ดูรอบ (trips.departure.view) หรือปิดทริป (trips.trip.close) · ร้าน/หน่วยมาจาก membership สด (opsStaffGate) — ไม่เชื่อค่าจากผู้เรียก
// ─────────────────────────────────────────────────────────────
import { z } from "zod";
import { tenantDb } from "@/lib/core/db";
import { resolveSettings } from "@/lib/core/settings";
import { listBriefsByIds } from "@/lib/modules/party";
import { agentHoldsCustomerMoney } from "./agency-collect-core";
import { typedBookerOf } from "./booking-view-core";
import { CLOSE_OVERDUE_HOURS, snapshotTotalsOf } from "./close-core";
import { listTripsAwaitingClose, previewTripClose, type AwaitingReason, type ClosePreviewBooking, type ClosePreviewValue } from "./close";
import { listCrewLinks, type CrewLinkView } from "./crew";
import { hhmm, utcToLocal } from "./departures-core";
import { opsClient, opsStaffGate, readOpsDeparture, type OpsStaffGate } from "./ops";
import { CHECKIN_SEAT_KINDS, type OpsFail } from "./ops-core";
import type { TripCtx } from "./resources";

const HOUR = 3_600_000;
const ID = z.string().trim().min(1).max(128);
const P_VIEW_DEP = "trips.departure.view";
const P_CLOSE = "trips.trip.close";
const P_FIX = "trips.booking.fix";
const P_SHARE = "trips.ops.share";
const P_CHECKIN = "trips.ops.checkin";
const P_VIEW_BOOKING = "trips.booking.view";
const SEAT_KINDS = [...CHECKIN_SEAT_KINDS] as string[];
const SCREEN_STATUSES = ["HOLD", "PENDING", "CONFIRMED", "PART_PAID", "PAID", "TRAVELLED", "NO_SHOW"];
const SOLD = ["CONFIRMED", "PART_PAID", "PAID"];
const OPEN_DUE = ["OPEN", "PARTLY_PAID", "OVERDUE"];
const BOOKING_CAP = 500;
const isRec = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const titleOf = (v: unknown): { th: string; en: string | null } => {
  const r = isRec(v) ? v : {};
  return { th: typeof r.th === "string" ? r.th : "", en: typeof r.en === "string" && r.en ? r.en : null };
};
type Fail = { ok: false; code: string; message: string; details?: Record<string, unknown> };
const staffCtxOf = (ctx: TripCtx, unitId: string, now: Date) => ({ tenantId: ctx.tenantId, unitId, actor: { kind: "STAFF", userId: ctx.actorUserId }, now });

export type ScreenCaps = { canClose: boolean; canFix: boolean; canShare: boolean; canCheckin: boolean; canViewMoney: boolean };
const capsOf = (g: OpsStaffGate): ScreenCaps => ({ canClose: g.can(P_CLOSE), canFix: g.can(P_FIX), canShare: g.can(P_SHARE), canCheckin: g.can(P_CHECKIN), canViewMoney: g.can(P_VIEW_BOOKING) });
async function screenGate(ctx: TripCtx, unitId: unknown, now: Date): Promise<OpsStaffGate | OpsFail> {
  if (!isRec(ctx) || typeof ctx.tenantId !== "string" || typeof ctx.actorUserId !== "string" || typeof unitId !== "string") return { ok: false, code: "NOT_FOUND", message: "" } as OpsFail;
  return opsStaffGate(staffCtxOf(ctx, unitId, now), [P_VIEW_DEP, P_CLOSE]);
}
/** ชื่อผู้ใช้ของร้าน (ผู้ปิด/ผู้ออกลิงก์) */
async function userNames(tenantId: string, ids: readonly string[]): Promise<Map<string, string>> {
  const uniq = [...new Set(ids.filter(Boolean))];
  if (!uniq.length) return new Map();
  const rows = await tenantDb({ tenantId }).membership.findMany({ where: { tenantId, userId: { in: uniq } }, select: { userId: true, user: { select: { name: true } } } });
  return new Map(rows.map((r) => [r.userId, r.user?.name?.trim() || ""]));
}

// ═══════════════ หัวรอบ ═══════════════
export type CloseScreenHead = { id: string; title: { th: string; en: string | null }; localDate: string; timeText: string; endTimeText: string; endLocalDate: string; startsAt: string; endsAt: string; status: string };
async function headOf(g: OpsStaffGate, departureId: string): Promise<CloseScreenHead | null> {
  const db = opsClient(g);
  const dep = await readOpsDeparture(db, g, departureId);
  if (!dep) return null;
  const prod = (await db.$queryRaw<{ title: unknown }[]>`SELECT "title" FROM "TripProduct" WHERE "id" = ${dep.productId} AND "tenantId" = ${g.tenantId}`)[0];
  const s = utcToLocal(g.tz, dep.startsAt);
  const e = utcToLocal(g.tz, dep.endsAt);
  return { id: dep.id, title: titleOf(prod?.title), localDate: dep.localDate, timeText: hhmm(s.minutes), endTimeText: hhmm(e.minutes), endLocalDate: e.ymd, startsAt: dep.startsAt.toISOString(), endsAt: dep.endsAt.toISOString(), status: dep.status };
}
/** เวลาร้าน (สำหรับแสดง) ของเวลา ISO — คิดที่เซิร์ฟเวอร์ (จอไม่อ่านนาฬิกาเครื่อง/เขตเวลาเครื่อง) */
export type LocalStamp = { ymd: string; time: string };
const stampOf = (tz: string, iso: string | Date | null | undefined): LocalStamp | null => {
  if (!iso) return null;
  const d = iso instanceof Date ? iso : new Date(iso);
  if (!Number.isFinite(d.getTime())) return null;
  const l = utcToLocal(tz, d);
  return { ymd: l.ymd, time: hhmm(l.minutes) };
};

// ═══════════════ ข้อมูลประกอบต่อการจอง ═══════════════
export type CloseBookingFacts = {
  bookingId: string;
  code: string;
  status: string;
  /** ชื่อผู้จอง (พนักงาน · ข้อมูลถูกลบ ⇒ null) */
  booker: string | null;
  channel: string;
  agentCode: string | null;
  agentCollect: boolean;
  seats: number;
  checkedInPax: number;
  accountingState: string;
  /** ยอดค้าง (สตางค์ · เฉพาะ trips.booking.view · เอเจนซี่เก็บ ⇒ 0) */
  outstandingSatang: number | null;
  /** งวดที่ยังเปิด (TRAVELLED ⇒ ลูกหนี้หลังเดินทาง) · ไม่มี trips.booking.view ⇒ false เสมอ (มติรอบ 7 ข้อ 1) */
  openDue: boolean;
  /** ช่วงแก้ "ไม่มา" ของการจองนี้ (NO_SHOW · ปิดพร้อมรอบ = ของแถวปิด · ปิดทีหลัง = closedOutAt + ความยาวช่วง) */
  fixUntil: LocalStamp | null;
  fixUntilIso: string | null;
  /** เก็บแทนของคนไม่มาที่ร้านยังถืออยู่ (NO_SHOW เท่านั้น · สตางค์ · เฉพาะ trips.booking.view) */
  passThroughSatang: number | null;
  /** เวลารับเงินล่าสุด · ไม่มี trips.booking.view ⇒ null (มติรอบ 7 ข้อ 1) */
  paidAt: LocalStamp | null;
};
export type LateCheckin = { bookingId: string; paxCount: number; deviceAt: LocalStamp | null; receivedAt: LocalStamp | null };
export type ClosedSummary = {
  closedAt: LocalStamp;
  closedByKind: string;
  closedBy: string | null;
  travelledBookings: number;
  /** คนที่เดินทาง: รอบไม่มีเหตุการณ์เช็กอิน APPLIED (ทุกคนเดินทาง/ปิดเอง) ⇒ ที่นั่งของการจอง TRAVELLED · มีสแกน ⇒ ตามสแกน (มติรอบ 7 ข้อ 3 · ตรงกับจอตัวอย่าง) */
  travelledPax: number;
  paxBasis: "SEATS" | "SCAN";
  noShowBookings: number;
  /** ค่าคอมฯ ที่ได้สิทธิ์แล้ว (ไม่รวม VAT) · ไม่มีสิทธิ์ดูการจอง ⇒ null */
  commissionEarnedSatang: number | null;
  commissionAgents: number;
  /** เก็บแทนค้างคืน (หลังสรุปไม่มา) · ไม่มีสิทธิ์ ⇒ null */
  passThroughToReturnSatang: number | null;
  noShowFixUntil: LocalStamp;
};
/** ตัวอย่างการปิดของจอ: ไม่มี trips.booking.view ⇒ เก็บแทนของคนไม่มา + ค่าคอมฯ ที่จะได้สิทธิ์ = null (ตัดที่ชั้นตัวอ่าน · มติรอบ 7 ข้อ 1) */
export type CloseScreenPreviewBooking = Omit<ClosePreviewBooking, "noShowPassThroughSatang"> & { noShowPassThroughSatang: number | null };
export type CloseScreenPreview = Omit<ClosePreviewValue, "bookings"> & { bookings: CloseScreenPreviewBooking[] };
const maskPreview = (v: ClosePreviewValue, canViewMoney: boolean): CloseScreenPreview =>
  canViewMoney
    ? v
    : {
        ...v,
        noShowOwing: v.noShowOwing.map((x) => ({ ...x, outstandingSatang: null })),
        bookings: v.bookings.map((b) => ({ ...b, outstandingSatang: null, noShowPassThroughSatang: null, commissions: b.commissions.map((c) => ({ ...c, earnedSatang: null })) })),
      };
export type CloseScreenVM = {
  head: CloseScreenHead;
  caps: ScreenCaps;
  unit: { tz: string; now: LocalStamp; nowIso: string };
  preview: CloseScreenPreview | null;
  /** ดูตัวอย่างไม่ได้ (สิทธิ์ · ข้อผิดพลาดของบริการ) — รหัส */
  previewError: { code: string; reason: string | null; message: string } | null;
  bookings: CloseBookingFacts[];
  lateCheckins: LateCheckin[];
  closed: ClosedSummary | null;
  /** เวลาแสดงของค่าต่าง ๆ ในตัวอย่าง (คิดตามเขตเวลาร้าน) */
  stamps: { previewAt: LocalStamp | null; fixIfNow: LocalStamp | null; crewReportAt: LocalStamp | null; autoCloseAt: LocalStamp | null };
  vatRegistered: boolean | null;
  truncated: boolean;
};
const closeScreenInput = z.strictObject({ unitId: ID, departureId: ID, allTravelled: z.boolean().optional() });

type FactRow = {
  id: string; code: string; status: string; channel: string; collectMode: string; agentAccountId: string | null; agentCode: string | null; checkedInPax: number; accountingState: string;
  closedOutAt: Date | null; paidSatang: number; policySnapshot: unknown; bookerPartyId: string | null; piiPurgedAt: Date | null; typedBooker: unknown; seats: number; openDue: boolean;
  ptNet: number; lastPaidAt: Date | null;
};
async function bookingFacts(g: OpsStaffGate, departureId: string, canViewMoney: boolean, closeRow: { closedAt: Date; noShowFixUntil: Date } | null): Promise<{ list: CloseBookingFacts[]; truncated: boolean }> {
  const db = opsClient(g);
  const rows = await db.$queryRaw<FactRow[]>`
    SELECT b."id", b."code", b."status", b."channel", b."collectMode", b."agentAccountId", a."code" AS "agentCode", b."checkedInPax", b."accountingState", b."closedOutAt", b."paidSatang",
      b."policySnapshot", b."bookerPartyId", b."piiPurgedAt", b."policySnapshot"->'booker' AS "typedBooker",
      (SELECT COALESCE(sum(i."qty"), 0)::int FROM "TripBookingItem" i WHERE i."tenantId" = b."tenantId" AND i."bookingId" = b."id" AND i."active" = true AND i."kind" = ANY(${SEAT_KINDS}::text[])) AS "seats",
      EXISTS (SELECT 1 FROM "TripPaymentDue" q WHERE q."bookingId" = b."id" AND q."tenantId" = b."tenantId" AND q."status" = ANY(${OPEN_DUE}::text[])) AS "openDue",
      (SELECT COALESCE(sum(CASE WHEN e."kind" = 'RECEIVED' THEN e."passThroughSatang" WHEN e."kind" = 'REFUNDED' THEN -e."passThroughSatang" ELSE 0 END), 0)::bigint
        FROM "TripMoneyEvent" e WHERE e."bookingId" = b."id" AND e."tenantId" = b."tenantId") AS "ptNet",
      (SELECT max(e."receivedAt") FROM "TripMoneyEvent" e WHERE e."bookingId" = b."id" AND e."tenantId" = b."tenantId" AND e."kind" = 'RECEIVED') AS "lastPaidAt"
    FROM "TripBooking" b LEFT JOIN "AgentAccount" a ON a."id" = b."agentAccountId" AND a."tenantId" = b."tenantId"
    WHERE b."tenantId" = ${g.tenantId} AND b."unitId" = ${g.unitId} AND b."departureId" = ${departureId} AND b."status" = ANY(${SCREEN_STATUSES}::text[])
    ORDER BY b."code", b."id" LIMIT ${BOOKING_CAP + 1}`;
  const truncated = rows.length > BOOKING_CAP;
  const list = truncated ? rows.slice(0, BOOKING_CAP) : rows;
  const partyIds = [...new Set(list.filter((r) => r.piiPurgedAt === null && !typedBookerOf(r.typedBooker)?.name && r.bookerPartyId).map((r) => r.bookerPartyId as string))];
  const names = new Map((partyIds.length ? await listBriefsByIds(g.tenantId, partyIds) : []).map((p) => [p.id, p.name]));
  const span = closeRow ? closeRow.noShowFixUntil.getTime() - closeRow.closedAt.getTime() : 0;
  return {
    truncated,
    list: list.map((r) => {
      const agentCollect = agentHoldsCustomerMoney(r);
      const tot = snapshotTotalsOf(r.policySnapshot);
      const fix = r.status === "NO_SHOW" && closeRow ? (r.closedOutAt ? new Date(new Date(r.closedOutAt).getTime() + span) : closeRow.noShowFixUntil) : null;
      const ptHeld = agentCollect ? (tot?.passThroughSatang ?? 0) : Math.max(0, Number(r.ptNet));
      return {
        bookingId: r.id,
        code: r.code,
        status: r.status,
        booker: r.piiPurgedAt ? null : (typedBookerOf(r.typedBooker)?.name ?? (r.bookerPartyId ? (names.get(r.bookerPartyId) ?? null) : null)),
        channel: r.channel,
        agentCode: r.agentCode,
        agentCollect,
        seats: Number(r.seats),
        checkedInPax: Math.min(Number(r.checkedInPax), Number(r.seats)),
        accountingState: r.accountingState,
        outstandingSatang: canViewMoney ? (agentCollect || !tot ? 0 : Math.max(0, tot.payableSatang - Number(r.paidSatang))) : null,
        openDue: canViewMoney && Boolean(r.openDue) && !agentCollect,
        fixUntil: fix ? stampOf(g.tz, fix) : null,
        fixUntilIso: fix ? fix.toISOString() : null,
        passThroughSatang: canViewMoney && r.status === "NO_SHOW" ? ptHeld : null,
        paidAt: canViewMoney ? stampOf(g.tz, r.lastPaidAt) : null,
      };
    }),
  };
}

/**
 * VM ของหน้า "ปิดทริป" (ฉาก 7 · 8 · E1–E12): ผู้มี trips.trip.close ได้ตัวอย่างจาก previewTripClose (allTravelled ส่งต่อ) · ไม่มี ⇒ ดูอย่างเดียว (previewError FORBIDDEN)
 * รอบปิดแล้ว ⇒ closed (ผู้ปิด · ตัวนับสดจากการจอง · คอมฯ ได้สิทธิ์ · เก็บแทนค้างคืน) + เช็กอินมาช้า (LATE_AFTER_CLOSE) — ไม่มียอดรายได้ (มติรอบ 3 D7)
 */
export async function loadCloseScreenVM(ctx: TripCtx, input: unknown, opts?: { now?: Date }): Promise<{ ok: true; vm: CloseScreenVM } | Fail> {
  const now = opts?.now ?? new Date();
  const p = closeScreenInput.safeParse(input);
  if (!p.success) return { ok: false, code: "NOT_FOUND", message: "" };
  const g = await screenGate(ctx, p.data.unitId, now);
  if ("ok" in g) return g;
  const head = await headOf(g, p.data.departureId);
  if (!head) return { ok: false, code: "NOT_FOUND", message: "" };
  const caps = capsOf(g);
  const db = opsClient(g);
  const closeRow = (
    await db.$queryRaw<{ closedAt: Date; closedByKind: string; closedById: string | null; noShowFixUntil: Date }[]>`
      SELECT "closedAt", "closedByKind", "closedById", "noShowFixUntil" FROM "TripDepartureClose" WHERE "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "departureId" = ${head.id}`
  )[0];
  let preview: CloseScreenPreview | null = null;
  let previewError: CloseScreenVM["previewError"] = null;
  if (caps.canClose) {
    const r = await previewTripClose(ctx, { unitId: g.unitId, departureId: head.id, ...(p.data.allTravelled ? { allTravelled: true } : {}) }, { now });
    if (r.ok) preview = maskPreview(r.value, caps.canViewMoney);
    else previewError = { code: r.code, reason: typeof r.details?.reason === "string" ? r.details.reason : null, message: r.message };
  } else previewError = { code: "FORBIDDEN", reason: null, message: "" };
  const cr = closeRow ? { closedAt: new Date(closeRow.closedAt), noShowFixUntil: new Date(closeRow.noShowFixUntil) } : null;
  const facts = await bookingFacts(g, head.id, caps.canViewMoney, cr);
  let lateCheckins: LateCheckin[] = [];
  let closed: ClosedSummary | null = null;
  if (closeRow) {
    const late = await db.$queryRaw<{ bookingId: string; paxCount: number; deviceAt: Date | null; receivedAt: Date }[]>`
      SELECT "bookingId", "paxCount", "deviceAt", "receivedAt" FROM "TripCheckinEvent"
      WHERE "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "departureId" = ${head.id} AND "result" = 'LATE_AFTER_CLOSE' AND "bookingId" IS NOT NULL
      ORDER BY "receivedAt" DESC, "id" DESC LIMIT 200`;
    const seen = new Set<string>();
    lateCheckins = late
      .filter((e) => (seen.has(e.bookingId) ? false : (seen.add(e.bookingId), true)))
      .map((e) => ({ bookingId: e.bookingId, paxCount: Number(e.paxCount), deviceAt: stampOf(g.tz, e.deviceAt), receivedAt: stampOf(g.tz, e.receivedAt) }));
    const ids = facts.list.map((b) => b.bookingId);
    const comm = caps.canViewMoney && ids.length
      ? (await db.$queryRaw<{ n: number; s: bigint | number | null }[]>`
          SELECT count(DISTINCT "agentAccountId")::int AS "n", sum("earnedSatang")::bigint AS "s" FROM "AgentCommission"
          WHERE "tenantId" = ${g.tenantId} AND "bookingKind" = 'TRIP' AND "bookingId" = ANY(${ids}::text[]) AND "status" = 'EARNED'`)[0]
      : null;
    const who = closeRow.closedById ? (await userNames(g.tenantId, [closeRow.closedById])).get(closeRow.closedById) ?? null : null;
    const trav = facts.list.filter((b) => b.status === "TRAVELLED");
    // นิยามเดียวกับบริการ (มติรอบ 6 MJ-2): "มีเหตุการณ์เช็กอิน" = แถว APPLIED ของรอบ
    const scanned = (await db.$queryRaw<{ x: boolean }[]>`SELECT EXISTS (SELECT 1 FROM "TripCheckinEvent" e WHERE e."tenantId" = ${g.tenantId} AND e."departureId" = ${head.id} AND e."result" = 'APPLIED') AS "x"`)[0]?.x === true;
    const settledNs = facts.list.filter((b) => b.status === "NO_SHOW" && b.accountingState === "RECOGNISED");
    closed = {
      closedAt: stampOf(g.tz, closeRow.closedAt) as LocalStamp,
      closedByKind: closeRow.closedByKind,
      closedBy: who,
      travelledBookings: trav.length,
      travelledPax: trav.reduce((s, b) => s + (scanned ? b.checkedInPax : b.seats), 0),
      paxBasis: scanned ? "SCAN" : "SEATS",
      noShowBookings: facts.list.filter((b) => b.status === "NO_SHOW").length,
      commissionEarnedSatang: comm ? Number(comm.s ?? 0) : null,
      commissionAgents: comm ? Number(comm.n) : 0,
      passThroughToReturnSatang: caps.canViewMoney ? settledNs.reduce((s, b) => s + (b.passThroughSatang ?? 0), 0) : null,
      noShowFixUntil: stampOf(g.tz, closeRow.noShowFixUntil) as LocalStamp,
    };
  }
  let autoCloseAt: LocalStamp | null = null;
  if (!closeRow) {
    const ac = (await resolveSettings({ tenantId: g.tenantId }, ["trips.ops.autoCloseHoursAfterEnd"], { unitId: g.unitId, departureId: head.id }, now))["trips.ops.autoCloseHoursAfterEnd"]?.value;
    if (typeof ac === "number" && Number.isFinite(ac)) autoCloseAt = stampOf(g.tz, new Date(new Date(head.endsAt).getTime() + ac * HOUR));
  }
  return {
    ok: true,
    vm: {
      head,
      caps,
      unit: { tz: g.tz, now: stampOf(g.tz, now) as LocalStamp, nowIso: now.toISOString() },
      preview,
      previewError,
      bookings: facts.list,
      lateCheckins,
      closed,
      stamps: {
        previewAt: preview ? stampOf(g.tz, preview.previewAt) : null,
        fixIfNow: preview ? stampOf(g.tz, preview.noShowFixUntilIfClosedNow) : null,
        crewReportAt: preview?.crewReport ? stampOf(g.tz, preview.crewReport.createdAt) : null,
        autoCloseAt,
      },
      vatRegistered: preview?.vatRegistered ?? null,
      truncated: facts.truncated,
    },
  };
}

// ═══════════════ การ์ด "รอปิดทริป" (ฉาก 6 · D5) ═══════════════
export type AwaitingRowVM = {
  departureId: string;
  title: { th: string; en: string | null };
  localDate: string;
  timeText: string;
  end: LocalStamp;
  endsAt: string;
  hoursSinceEnd: number;
  closed: LocalStamp | null;
  fixUntil: LocalStamp | null;
  bookings: number;
  seats: number;
  checkedPax: number;
  arrivedBookings: number;
  scanned: boolean;
  guideSent: boolean;
  autoCloseAt: LocalStamp | null;
  reasons: AwaitingReason[];
  counts: Partial<Record<AwaitingReason, number>>;
  /** การจองที่ "สแกนไม่ครบ" (0 คนบนรอบที่มีสแกน) */
  zeroBookings: number;
};
export type AwaitingCardVM = { open: AwaitingRowVM[]; attention: AwaitingRowVM[]; canClose: boolean; overdueHours: number };
export async function loadAwaitingCardVM(ctx: TripCtx, input: unknown, opts?: { now?: Date }): Promise<{ ok: true; vm: AwaitingCardVM } | Fail> {
  const now = opts?.now ?? new Date();
  const p = z.strictObject({ unitId: ID }).safeParse(input);
  if (!p.success) return { ok: false, code: "NOT_FOUND", message: "" };
  const g = await screenGate(ctx, p.data.unitId, now);
  if ("ok" in g) return g;
  const r = await listTripsAwaitingClose(ctx, { unitId: g.unitId }, { now });
  if (!r.ok) return { ok: false, code: r.code, message: r.message };
  const items = r.value.items.slice(0, 50);
  const ids = items.map((i) => i.departureId);
  const db = opsClient(g);
  const facts = ids.length
    ? await db.$queryRaw<{ id: string; title: unknown; startsAt: Date; bookings: number; seats: number; checkedPax: number; arrived: number; zero: number; scanned: boolean; guideSent: boolean }[]>`
        SELECT d."id", p."title", d."startsAt",
          (SELECT count(*)::int FROM "TripBooking" b WHERE b."departureId" = d."id" AND b."tenantId" = d."tenantId" AND b."status" = ANY(${[...SOLD, "TRAVELLED", "NO_SHOW"]}::text[])) AS "bookings",
          (SELECT COALESCE(sum(i."qty"), 0)::int FROM "TripBookingItem" i JOIN "TripBooking" b ON b."id" = i."bookingId" AND b."tenantId" = i."tenantId"
            WHERE b."departureId" = d."id" AND b."tenantId" = d."tenantId" AND i."active" = true AND i."kind" = ANY(${SEAT_KINDS}::text[]) AND b."status" = ANY(${[...SOLD, "TRAVELLED", "NO_SHOW"]}::text[])) AS "seats",
          (SELECT COALESCE(sum(b."checkedInPax"), 0)::int FROM "TripBooking" b WHERE b."departureId" = d."id" AND b."tenantId" = d."tenantId" AND b."status" = ANY(${[...SOLD, "TRAVELLED", "NO_SHOW"]}::text[])) AS "checkedPax",
          (SELECT count(*)::int FROM "TripBooking" b WHERE b."departureId" = d."id" AND b."tenantId" = d."tenantId" AND b."status" = ANY(${[...SOLD, "TRAVELLED", "NO_SHOW"]}::text[]) AND b."checkedInPax" > 0) AS "arrived",
          (SELECT count(*)::int FROM "TripBooking" b WHERE b."departureId" = d."id" AND b."tenantId" = d."tenantId" AND b."status" = ANY(${SOLD}::text[]) AND b."checkedInPax" = 0) AS "zero",
          EXISTS (SELECT 1 FROM "TripCheckinEvent" e WHERE e."departureId" = d."id" AND e."tenantId" = d."tenantId" AND e."result" = 'APPLIED') AS "scanned",
          EXISTS (SELECT 1 FROM "TripCrewReport" c WHERE c."departureId" = d."id" AND c."tenantId" = d."tenantId") AS "guideSent"
        FROM "TripDeparture" d JOIN "TripProduct" p ON p."id" = d."productId" AND p."tenantId" = d."tenantId"
        WHERE d."tenantId" = ${g.tenantId} AND d."unitId" = ${g.unitId} AND d."id" = ANY(${ids}::text[])`
    : [];
  const byId = new Map(facts.map((f) => [f.id, f]));
  const out: AwaitingRowVM[] = [];
  for (const it of items) {
    const f = byId.get(it.departureId);
    if (!f) continue;
    let autoCloseAt: LocalStamp | null = null;
    if (!it.closedAt && it.reasons.includes("UNSCANNED") && !f.scanned) {
      const ac = (await resolveSettings({ tenantId: g.tenantId }, ["trips.ops.autoCloseHoursAfterEnd"], { unitId: g.unitId, departureId: it.departureId }, now))["trips.ops.autoCloseHoursAfterEnd"]?.value;
      if (typeof ac === "number" && Number.isFinite(ac)) autoCloseAt = stampOf(g.tz, new Date(new Date(it.endsAt).getTime() + ac * HOUR));
    }
    const counts: Partial<Record<AwaitingReason, number>> = {};
    for (const [k, v] of Object.entries(it.bookings)) counts[k as AwaitingReason] = (v ?? []).length;
    out.push({
      departureId: it.departureId,
      title: titleOf(f.title),
      localDate: it.localDate,
      timeText: hhmm(utcToLocal(g.tz, new Date(f.startsAt)).minutes),
      end: stampOf(g.tz, it.endsAt) as LocalStamp,
      endsAt: it.endsAt,
      hoursSinceEnd: Math.max(0, Math.floor((now.getTime() - new Date(it.endsAt).getTime()) / HOUR)),
      closed: stampOf(g.tz, it.closedAt),
      fixUntil: stampOf(g.tz, it.noShowFixUntil),
      bookings: Number(f.bookings),
      seats: Number(f.seats),
      checkedPax: Math.min(Number(f.checkedPax), Number(f.seats)),
      arrivedBookings: Number(f.arrived),
      scanned: Boolean(f.scanned),
      guideSent: Boolean(f.guideSent),
      autoCloseAt,
      reasons: it.reasons,
      counts,
      zeroBookings: Number(f.zero),
    });
  }
  return { ok: true, vm: { open: out.filter((x) => !x.closed), attention: out.filter((x) => x.closed), canClose: g.can(P_CLOSE), overdueHours: CLOSE_OVERDUE_HOURS } };
}

// ═══════════════ ลิงก์ทีมงานของรอบ (ฉาก 9) ═══════════════
export type CrewLinkRowVM = Omit<CrewLinkView, "createdById"> & { createdBy: string | null; createdAtLocal: LocalStamp; lastUsedLocal: LocalStamp | null; expiresLocal: LocalStamp };
export async function loadCrewLinksVM(ctx: TripCtx, input: unknown, opts?: { now?: Date }): Promise<{ ok: true; vm: { links: CrewLinkRowVM[]; expiresIfNew: LocalStamp | null; crewLinkHours: number } } | Fail> {
  const now = opts?.now ?? new Date();
  const p = z.strictObject({ unitId: ID, departureId: ID }).safeParse(input);
  if (!p.success) return { ok: false, code: "NOT_FOUND", message: "" };
  const sctx = staffCtxOf(ctx, p.data.unitId, now);
  const r = await listCrewLinks(sctx, { departureId: p.data.departureId });
  if (!r.ok) return { ok: false, code: r.code, message: r.message };
  const g = await opsStaffGate(sctx, [P_SHARE]);
  if ("ok" in g) return g;
  const dep = await readOpsDeparture(opsClient(g), g, p.data.departureId);
  if (!dep) return { ok: false, code: "NOT_FOUND", message: "" };
  const hv = (await resolveSettings({ tenantId: g.tenantId }, ["trips.ops.crewLinkHours"], { unitId: g.unitId, productId: dep.productId, departureId: dep.id }, now))["trips.ops.crewLinkHours"]?.value;
  const hours = typeof hv === "number" && Number.isSafeInteger(hv) && hv >= 1 ? hv : 24;
  const exp = new Date(dep.endsAt.getTime() + hours * HOUR);
  const names = await userNames(g.tenantId, r.value.links.map((l) => l.createdById));
  return {
    ok: true,
    vm: {
      crewLinkHours: hours,
      expiresIfNew: exp.getTime() > now.getTime() && dep.status !== "CANCELLED" ? stampOf(g.tz, exp) : null,
      links: r.value.links.map(({ createdById, ...l }) => ({
        ...l,
        createdBy: names.get(createdById) || null,
        createdAtLocal: stampOf(g.tz, l.createdAt) as LocalStamp,
        lastUsedLocal: stampOf(g.tz, l.lastUsedAt),
        expiresLocal: stampOf(g.tz, l.expiresAt) as LocalStamp,
      })),
    },
  };
}

/** ค่าตั้งของหน้าเช็กอินพนักงาน: เวลาร้านของ endsAt/expires (หัวจอ) */
export const stampOfTz = stampOf;

/** ปุ่มของใบรายชื่อ (ฉาก 9): "ส่งให้ไกด์" (trips.ops.share) · "ปิดทริป" (trips.trip.close) — membership สด · ไม่ผ่านด่าน ⇒ ไม่แสดงทั้งคู่ */
export async function loadManifestOpsCaps(ctx: TripCtx, input: unknown, opts?: { now?: Date }): Promise<{ canShare: boolean; canClose: boolean }> {
  const p = z.strictObject({ unitId: ID }).safeParse(input);
  if (!p.success || !isRec(ctx) || typeof ctx.tenantId !== "string" || typeof ctx.actorUserId !== "string") return { canShare: false, canClose: false };
  const g = await opsStaffGate(staffCtxOf(ctx, p.data.unitId, opts?.now ?? new Date()), [P_VIEW_DEP, P_CLOSE, P_SHARE]);
  if ("ok" in g) return { canShare: false, canClose: false };
  return { canShare: g.can(P_SHARE), canClose: g.can(P_CLOSE) };
}
