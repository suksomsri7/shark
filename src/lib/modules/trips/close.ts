// ─────────────────────────────────────────────────────────────
// trips/close.ts — ปิดทริป = จุดเงิน (RUN TRIPS T1.5 รอบ a2 · ใบ ledger/trips-briefs/T1.5.md §3 §7 + มติผู้คุม รอบ 1–4)
//   previewTripClose → planHash · closeTrip (ยืนยันด้วย planHash) · confirmNoShowFix (แก้ไม่มา) · closeLateBooking (ขายหลังปิด · M4) ·
//   listTripsAwaitingClose (รายการรอปิด/ต้องดู · M8) · ทางของงาน trips.autoClose (เรียกจาก trips/jobs.ts เท่านั้น · ไม่ส่งออกทาง facade)
// 🔴 ไม่ลงบัญชี V2 (ทุกแถว UNPOSTED · ไม่เรียกพอร์ตลงบัญชี) · ไม่เขียน AgentLedgerEntry (A1.8) · ไม่จ่ายคอมฯ/ไม่หัก ณ ที่จ่าย · ไม่มีจอ
// 🔴 ลำดับล็อก (CC :496 · มติ B2): 1a รอบ FOR UPDATE (รอเช็กอินที่ถือ FOR SHARE) → 2b การจองที่ขายแล้วของรอบ FOR UPDATE เรียง id →
//    คำนวณแผนใหม่ใต้ล็อก + เทียบ planHash + ตรวจคำขอคืนเงินเปิดใต้ล็อก → แถวปิด → 2b CAS สถานะ → 2d แถวเงิน (ON CONFLICT DO NOTHING) →
//    2e AgentCommission (WHERE status='PENDING') → 2h outbox + audit · ไม่แตะชั้น 2f
//    แก้ไม่มา/สรุปไม่มา: 2b การจอง → 2d → 2e → 2h (ไม่ถือรอบ) · ขายหลังปิด: 1a → 2b → 2d → 2e → 2h
// 🔴 ตัวบอก "สรุปไม่มาแล้ว" = TripBooking.accountingState = 'RECOGNISED' อ่านใต้ล็อก 2b (M2) · ช่วงแก้ = noShowFixUntil ที่ตรึงในแถวปิด
//    (ขายหลังปิด: closedOutAt + ความยาวช่วงของแถวปิด · มติรอบ 4 ข้อ 6) · ไม่อ่านค่าตั้ง X19 ซ้ำหลังปิด
// 🔴 สิทธิ์ตรวจในบริการจาก membership เอง (gateAll) · ผู้ถือลิงก์ทีมงาน (ไม่มี membership) ⇒ NOT_FOUND · นาฬิกา = opts.now ที่ฉีด
// 🔴 payload/audit ไม่มีข้อมูลบุคคล (id · สถานะ · สตางค์)
// ─────────────────────────────────────────────────────────────
import { createHash } from "node:crypto";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { tenantDb } from "@/lib/core/db";
import { logOps } from "@/lib/core/ops";
import { resolveSettings } from "@/lib/core/settings";
import { agentHoldsCustomerMoney } from "./agency-collect-core";
import { runTripsTx, transitionBookingInTx } from "./booking";
import { seatsOfSnapshot, type SnapshotShape } from "./booking-core";
import type { Gate as CGate, Tx } from "./capacity";
import { gateAll, type CancelFail } from "./cancel-departure";
import { consentNoteHasPii } from "./cancel-departure-core";
import {
  AUTO_CLOSE_JOB,
  CLOSE_OPEN_REFUND,
  CLOSE_OVERDUE_HOURS,
  CLOSE_SOLD_STATUSES,
  CLOSE_UNFINISHED_STATUSES,
  clawbackRuleOf,
  closeMessage,
  earnedOf,
  planHashOf,
  planRowsOf,
  retainedOfReceipt,
  revenueOfSnapshot,
  snapshotTotalsOf,
  type EarnedDecision,
  type PlanRow,
} from "./close-core";
import { emitMoney, moneyRowId, type MoneyEvt } from "./money";
import { remainingReceiptsOf } from "./money-core";
import { mulDivHalfUp } from "./money-math";
import { auditTx, lockDeparture, systemGate, type Gate, type TripCtx, type TripOpts } from "./resources";
import { snapshotValue } from "./snapshot";

// ── T1.5a2 close ──
const HOUR = 3_600_000;
const sha256hex = (s: string) => createHash("sha256").update(s).digest("hex");
const isRec = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const ID = z.string().trim().min(1).max(128);
const IDEM_KEY = z.string().regex(/^[A-Za-z0-9_-]{8,90}$/);
const NOTE = z.string().max(500);
const P_CLOSE = "trips.trip.close";
const P_FIX = "trips.booking.fix";
const P_VIEW_BOOKING = "trips.booking.view";
const P_VIEW_DEP = "trips.departure.view";
const K_X19 = "trips.ops.noShowFixHours";
const SOLD: readonly string[] = CLOSE_SOLD_STATUSES;
const OPEN_REFUND: string[] = [...CLOSE_OPEN_REFUND];
const OPEN_DUE: string[] = ["OPEN", "PARTLY_PAID", "OVERDUE"];
const AWAIT_CAP = 200;

export type CloseFail = { ok: false; code: string; details?: Record<string, unknown>; message: string };
const fail = (code: string, reason?: string, extra?: Record<string, unknown>): CloseFail => ({
  ok: false,
  code,
  ...(reason || extra ? { details: { ...(reason ? { reason } : {}), ...(extra ?? {}) } } : {}),
  message: closeMessage(code, reason ?? null),
});
class CloseAbort extends Error {
  constructor(readonly fail: CloseFail) {
    super(fail.code);
  }
}
const abort = (code: string, reason?: string, extra?: Record<string, unknown>): never => {
  throw new CloseAbort(fail(code, reason, extra));
};
const fromCancelFail = (f: CancelFail): CloseFail => ({ ok: false, code: f.code, ...(f.details ? { details: f.details } : {}), message: closeMessage(f.code, typeof f.details?.reason === "string" ? f.details.reason : null) });
async function txOf<T>(g: CGate, fn: (tx: Tx) => Promise<T>): Promise<{ ok: true; value: T } | CloseFail> {
  try {
    const r = await runTripsTx(g, fn);
    if (r.ok) return { ok: true, value: r.value };
    const reason = typeof r.details?.reason === "string" ? r.details.reason : null;
    return { ok: false, code: r.code, ...(r.details ? { details: r.details } : {}), message: closeMessage(r.code, reason) };
  } catch (e) {
    if (e instanceof CloseAbort) return e.fail;
    throw e;
  }
}
const isFailOf = <T extends object>(x: T | CancelFail): x is CancelFail => "ok" in x && (x as { ok: unknown }).ok === false;
const nowOf = (opts?: TripOpts): Date | null => {
  const n = opts?.now ?? new Date();
  return n instanceof Date && Number.isFinite(n.getTime()) ? n : null;
};
const fieldsOf = (e: z.ZodError) => [...new Set(e.issues.map((i) => i.path.join(".") || "(root)"))].slice(0, 8);

// ═══════════════ ผู้กระทำ ═══════════════
type Actor = { kind: "STAFF"; userId: string } | { kind: "SYSTEM" };
type Unit = { g: Gate; cg: CGate; actor: Actor };
const unitOf = (g: Gate, actor: Actor): Unit => ({ g, cg: { tenantId: g.tenantId, unitId: g.unitId, tz: g.tz }, actor });
const sellCtxOf = (u: Unit, now: Date) => ({
  tenantId: u.g.tenantId,
  unitId: u.g.unitId,
  channel: "COUNTER" as const,
  actor: u.actor.kind === "STAFF" ? { kind: "STAFF" as const, userId: u.actor.userId } : { kind: "SYSTEM" as const, job: AUTO_CLOSE_JOB },
  now,
});
async function staffUnit(ctx: TripCtx, unitId: unknown, actions: readonly string[]): Promise<Unit | CloseFail> {
  const g = await gateAll(ctx, unitId, actions);
  if (isFailOf(g)) return fromCancelFail(g);
  return unitOf(g, { kind: "STAFF", userId: ctx.actorUserId });
}

// ═══════════════ ตัวอ่าน ═══════════════
type DepRow = { id: string; productId: string; status: string; cancelKind: string | null; startsAt: Date; endsAt: Date; localDate: string };
async function readDeparture(db: Tx, g: { tenantId: string; unitId: string }, id: string): Promise<DepRow | null> {
  const rows = await db.$queryRaw<DepRow[]>`
    SELECT "id", "productId", "status", "cancelKind", "startsAt", "endsAt", to_char("localDate", 'YYYY-MM-DD') AS "localDate"
    FROM "TripDeparture" WHERE "id" = ${id} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId}`;
  return rows[0] ?? null;
}
type BRow = {
  id: string;
  code: string;
  status: string;
  version: number;
  departureId: string;
  checkedInPax: number;
  paidSatang: number;
  refundedSatang: number;
  channel: string;
  collectMode: string;
  agentAccountId: string | null;
  linkId: string | null;
  accountingState: string;
  closedOutAt: Date | null;
  updatedAt: Date;
  policySnapshot: unknown;
};
const B_COLS = Prisma.raw(
  `"id", "code", "status", "version", "departureId", "checkedInPax", "paidSatang", "refundedSatang", "channel", "collectMode", "agentAccountId", "linkId", "accountingState", "closedOutAt", "updatedAt", "policySnapshot"`,
);
/** การจองที่ขายแล้วของรอบ (เรียง id) · lock = FOR UPDATE (2b) */
async function soldOf(db: Tx, g: { tenantId: string; unitId: string }, departureId: string, lock: boolean): Promise<BRow[]> {
  return db.$queryRaw<BRow[]>`
    SELECT ${B_COLS} FROM "TripBooking"
    WHERE "departureId" = ${departureId} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "status" = ANY(${SOLD as string[]}::text[])
    ORDER BY "id" ${lock ? Prisma.sql`FOR UPDATE` : Prisma.empty}`;
}
async function lockBooking(tx: Tx, g: { tenantId: string; unitId: string }, id: string): Promise<BRow | null> {
  const rows = await tx.$queryRaw<BRow[]>`SELECT ${B_COLS} FROM "TripBooking" WHERE "id" = ${id} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} FOR UPDATE`;
  return rows[0] ?? null;
}
/**
 * มติรอบ 6 MJ-2 — "รอบมีเหตุการณ์เช็กอิน" = มีแถว TripCheckinEvent ของรอบที่ result = 'APPLIED' (CHECKIN หรือ UNDO ที่มีผลกับการจอง) ·
 * ไม่นับ REJECTED / LATE_AFTER_CLOSE / DUPLICATE / NO_EFFECT (สแกนผิด/คำขอขยะจากลิงก์ต้องไม่เปลี่ยนทางปิด) ·
 * นิยามเดียว (ส่วน SQL นี้) ใช้ทั้ง 3 จุด: งานปิดเอง · ตัวเลือก "ทุกคนเดินทาง" (หน้าตัวอย่าง + closeTrip) · รายการรอปิด (PARTIAL_SCAN)
 */
const appliedCheckinSql = (tenantId: Prisma.Sql, departureId: Prisma.Sql): Prisma.Sql =>
  Prisma.sql`EXISTS (SELECT 1 FROM "TripCheckinEvent" e WHERE e."tenantId" = ${tenantId} AND e."departureId" = ${departureId} AND e."result" = 'APPLIED')`;
async function hasCheckinEventsOf(db: Tx, tenantId: string, departureId: string): Promise<boolean> {
  const r = await db.$queryRaw<{ x: boolean }[]>`SELECT ${appliedCheckinSql(Prisma.sql`${tenantId}`, Prisma.sql`${departureId}`)} AS "x"`;
  return r[0]?.x === true;
}
type RefundRow = { requestId: string; bookingId: string; code: string; status: string; createdAt: Date };
async function openRefundsOf(db: Tx, g: { tenantId: string; unitId: string }, bookingIds: readonly string[]): Promise<RefundRow[]> {
  if (!bookingIds.length) return [];
  return db.$queryRaw<RefundRow[]>`
    SELECT r."id" AS "requestId", r."bookingId", b."code", r."status", r."createdAt" FROM "TripRefundRequest" r
    JOIN "TripBooking" b ON b."id" = r."bookingId" AND b."tenantId" = r."tenantId"
    WHERE r."bookingId" = ANY(${[...bookingIds]}::text[]) AND r."tenantId" = ${g.tenantId} AND r."unitId" = ${g.unitId} AND r."status" = ANY(${OPEN_REFUND}::text[])
    ORDER BY r."createdAt", r."id"`;
}
type CloseRow = { id: string; closedAt: Date; closedByKind: string; closedById: string | null; planHash: string; travelledCount: number; noShowCount: number; noShowFixUntil: Date };
/** แถวปิดของรอบ — กรองหน่วยด้วย (มติรอบ 6 MN-4: คิวรีดิบไม่ถูก tenantDb กรองหน่วย ⇒ ผลการปิดของหน่วยอื่นต้องไม่รั่ว) */
async function closeRowOf(db: Tx, g: { tenantId: string; unitId: string }, departureId: string): Promise<CloseRow | null> {
  const rows = await db.$queryRaw<CloseRow[]>`
    SELECT "id", "closedAt", "closedByKind", "closedById", "planHash", "travelledCount", "noShowCount", "noShowFixUntil" FROM "TripDepartureClose"
    WHERE "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "departureId" = ${departureId}`;
  return rows[0] ?? null;
}
/** ช่วงแก้ "ไม่มา" ของการจอง (M2 · มติรอบ 4 ข้อ 6): ปิดพร้อมรอบ ⇒ noShowFixUntil ของแถวปิด · ปิดรายการทีหลัง ⇒ closedOutAt + ความยาวช่วงของแถวปิด */
const fixUntilOf = (row: CloseRow, closedOutAt: Date | null): Date =>
  closedOutAt ? new Date(new Date(closedOutAt).getTime() + (new Date(row.noShowFixUntil).getTime() - new Date(row.closedAt).getTime())) : new Date(row.noShowFixUntil);
type MoneySums = { rcv: number; rcvPt: number; rfd: number; rfdPt: number };
async function moneySumsOf(db: Tx, tenantId: string, bookingId: string): Promise<MoneySums> {
  const r = (
    await db.$queryRaw<{ rcv: bigint; rcvPt: bigint; rfd: bigint; rfdPt: bigint }[]>`
      SELECT COALESCE(sum("amountSatang") FILTER (WHERE "kind" = 'RECEIVED'), 0)::bigint AS "rcv", COALESCE(sum("passThroughSatang") FILTER (WHERE "kind" = 'RECEIVED'), 0)::bigint AS "rcvPt",
        COALESCE(sum("amountSatang") FILTER (WHERE "kind" = 'REFUNDED'), 0)::bigint AS "rfd", COALESCE(sum("passThroughSatang") FILTER (WHERE "kind" = 'REFUNDED'), 0)::bigint AS "rfdPt"
      FROM "TripMoneyEvent" WHERE "bookingId" = ${bookingId} AND "tenantId" = ${tenantId}`
  )[0];
  return { rcv: Number(r?.rcv ?? 0), rcvPt: Number(r?.rcvPt ?? 0), rfd: Number(r?.rfd ?? 0), rfdPt: Number(r?.rfdPt ?? 0) };
}
async function idemAuditOf(db: Tx, tenantId: string, action: string, targetId: string, keyHash: string): Promise<Record<string, unknown> | null> {
  const rows = await db.$queryRaw<{ after: unknown }[]>`
    SELECT "after" FROM "AuditLog" WHERE "tenantId" = ${tenantId} AND "action" = ${action} AND "targetId" = ${targetId} AND "after"->>'idemKeyHash' = ${keyHash} LIMIT 1`;
  const a = rows[0]?.after;
  return isRec(a) ? a : null;
}
async function fixHoursOf(g: { tenantId: string; unitId: string }, now: Date): Promise<number> {
  const v = (await resolveSettings({ tenantId: g.tenantId }, [K_X19], { unitId: g.unitId }, now))[K_X19]?.value;
  return typeof v === "number" && Number.isSafeInteger(v) && v >= 0 ? v : 48;
}
const earnedAtRuleOf = (snap: unknown): "AFTER_TRAVEL" | "ON_CONFIRM" => {
  try {
    return snapshotValue(snap, "agency", "agency.comm.earnedAt") === "ON_CONFIRM" ? "ON_CONFIRM" : "AFTER_TRAVEL";
  } catch {
    return "AFTER_TRAVEL";
  }
};

// ═══════════════ แผน ═══════════════
type Plan = { rows: PlanRow[]; hash: string; byId: Map<string, BRow> };
function planOf(departureId: string, bookings: readonly BRow[], allTravelled: boolean): Plan {
  const rows = planRowsOf(
    bookings.map((b) => ({ id: b.id, status: b.status, version: Number(b.version), checkedInPax: Number(b.checkedInPax), paidSatang: Number(b.paidSatang), revenueOk: revenueOfSnapshot(b.policySnapshot) !== null })),
    { allTravelled },
  );
  return { rows, hash: planHashOf(departureId, allTravelled, rows), byId: new Map(bookings.map((b) => [b.id, b])) };
}

// ═══════════════ เขียน (ในธุรกรรมของผู้เรียก) ═══════════════
type CommissionRow = { id: string; agentAccountId: string; settleMode: string; commissionSatang: number; vatSatang: number; clawbackSatang: number };
export type Skipped = { bookingId: string; commissionId: string; reason: string };
/** 2e: ตัดสินคอมฯ PENDING ของการจอง (สถานะหลังการกระทำ = status) แล้วเขียน WHERE status='PENDING' · ไม่ทับ earnedAt ที่มีอยู่ (OQ186 แก้) */
async function settleCommissionsInTx(tx: Tx, g: Gate, b: BRow, status: string, at: Date, sums: MoneySums | null): Promise<{ earned: number; voided: number; skipped: Skipped[] }> {
  const rows = await tx.$queryRaw<CommissionRow[]>`
    SELECT "id", "agentAccountId", "settleMode", "commissionSatang", "vatSatang", "clawbackSatang" FROM "AgentCommission"
    WHERE "tenantId" = ${g.tenantId} AND "bookingKind" = 'TRIP' AND "bookingId" = ${b.id} AND "status" = 'PENDING' ORDER BY "id"`;
  const out = { earned: 0, voided: 0, skipped: [] as Skipped[] };
  if (!rows.length) return out;
  const totals = snapshotTotalsOf(b.policySnapshot);
  const s = sums ?? (await moneySumsOf(tx, g.tenantId, b.id));
  const rule = earnedAtRuleOf(b.policySnapshot);
  for (const c of rows) {
    const d: EarnedDecision = !totals
      ? { kind: "SKIP", reason: "SNAPSHOT_INVALID" }
      : earnedOf({
          settleMode: c.settleMode,
          commissionSatang: Number(c.commissionSatang),
          vatSatang: Number(c.vatSatang),
          clawbackSatang: Number(c.clawbackSatang),
          agentAccountId: c.agentAccountId,
          bookingStatus: status,
          bookingAgentAccountId: b.agentAccountId,
          linkId: b.linkId,
          payableSatang: totals.payableSatang,
          passThroughSatang: totals.passThroughSatang,
          clawbackRule: clawbackRuleOf(b.policySnapshot),
          receivedSatang: s.rcv,
          receivedPassThroughSatang: s.rcvPt,
          refundedSatang: s.rfd,
          refundedPassThroughSatang: s.rfdPt,
        });
    if (d.kind === "SKIP") {
      out.skipped.push({ bookingId: b.id, commissionId: c.id, reason: d.reason });
      continue;
    }
    if (d.kind === "VOID") {
      const vd = await tx.$queryRaw<{ id: string }[]>`UPDATE "AgentCommission" SET "status" = 'VOID', "updatedAt" = now() WHERE "id" = ${c.id} AND "tenantId" = ${g.tenantId} AND "status" = 'PENDING' RETURNING "id"`;
      if (vd.length !== 1) abort("STATE_CONFLICT", "INTEGRITY", { commissionId: c.id }); // NIT-1 (ใต้ล็อกการจอง ⇒ ไม่ควรเกิด)
      out.voided++;
      continue;
    }
    const ed = await tx.$queryRaw<{ id: string }[]>`
      UPDATE "AgentCommission" SET "status" = 'EARNED', "earnedSatang" = ${d.earnedSatang}, "earnedVatSatang" = ${d.earnedVatSatang},
        "earnedAt" = COALESCE("earnedAt", CASE WHEN ${rule === "ON_CONFIRM"} THEN "createdAt" ELSE ${at.toISOString()}::timestamp END), "updatedAt" = now()
      WHERE "id" = ${c.id} AND "tenantId" = ${g.tenantId} AND "status" = 'PENDING' RETURNING "id"`;
    if (ed.length !== 1) abort("STATE_CONFLICT", "INTEGRITY", { commissionId: c.id });
    out.earned++;
  }
  return out;
}
/** แถวเงินของใบนี้ (UNPOSTED · ไม่มีเอกสารบัญชี · คีย์กันซ้ำ) — ซ้ำ ⇒ false */
async function insertMoneyRowInTx(tx: Tx, g: Gate, r: { bookingId: string; kind: "REVENUE_RECOGNISED" | "RETAINED"; amountSatang: number; vatSatang: number; tender: string; key: string; refEventId: string | null; at: Date }): Promise<boolean> {
  const iso = r.at.toISOString();
  const ins = await tx.$queryRaw<{ id: string }[]>`
    INSERT INTO "TripMoneyEvent" ("id", "tenantId", "unitId", "bookingId", "kind", "amountSatang", "vatSatang", "passThroughSatang", "dueId", "tender",
      "postingStatus", "postingAttempts", "idempotencyKey", "receivedAt", "refEventId", "createdAt", "updatedAt")
    VALUES (${moneyRowId("tme_")}, ${g.tenantId}, ${g.unitId}, ${r.bookingId}, ${r.kind}, ${r.amountSatang}, ${r.vatSatang}, 0, NULL, ${r.tender},
      'UNPOSTED', 0, ${r.key}, ${iso}::timestamp, ${r.refEventId}::text, ${iso}::timestamp, ${iso}::timestamp)
    ON CONFLICT ("tenantId", "idempotencyKey") DO NOTHING RETURNING "id"`;
  return ins.length === 1;
}
/** คอมฯ PENDING ของการจองเป็นรายการ "ข้าม" (ใช้เมื่อข้อมูลราคาอ่านไม่ได้ · ไม่เขียนคอมฯ) */
async function pendingAsSkipped(tx: Tx, g: Gate, bookingId: string, reason: string): Promise<Skipped[]> {
  const rows = await tx.$queryRaw<{ id: string }[]>`
    SELECT "id" FROM "AgentCommission" WHERE "tenantId" = ${g.tenantId} AND "bookingKind" = 'TRIP' AND "bookingId" = ${bookingId} AND "status" = 'PENDING' ORDER BY "id"`;
  return rows.map((r) => ({ bookingId, commissionId: r.id, reason }));
}
/** 2h trips.booking.travelled (ครั้งเดียวต่อการจอง · คีย์ outbox = การจอง · ซ้ำ = ข้าม) */
async function emitTravelledInTx(tx: Tx, u: Unit, b: BRow, sums: MoneySums): Promise<void> {
  const evt: MoneyEvt = {
    type: "trips.booking.travelled",
    key: b.id,
    payload: {
      bookingId: b.id,
      unitId: u.g.unitId,
      departureId: b.departureId,
      status: "TRAVELLED",
      channel: b.channel,
      amountSatang: Math.max(0, sums.rcv - sums.rcvPt - (sums.rfd - sums.rfdPt)),
      ...(b.agentAccountId ? { agentAccountId: b.agentAccountId } : {}),
    },
  };
  await emitMoney(tx, u.g, [evt]);
}
/**
 * ส่วนเงินของ "เดินทางแล้ว" (ใต้ล็อก 2b ของผู้เรียก · การจองเป็น TRAVELLED แล้ว · accountingState ยังไม่ RECOGNISED):
 * accountingState RECOGNISED (CAS) → 2d REVENUE_RECOGNISED `trips-rev:<id>` (M1 · tender NONE · receivedAt = at) → 2e คอมฯ → 2h event
 * ใช้ทั้งทางปิดปกติและทางซ่อม (closeLateBooking · มติรอบ 6 MN-1) · คีย์เดิม ⇒ ไม่เกิดซ้ำ
 */
async function recogniseTravelInTx(tx: Tx, u: Unit, b: BRow, rev: { amountSatang: number; vatSatang: number }, at: Date): Promise<{ skipped: Skipped[] }> {
  const iso = at.toISOString();
  const st = await tx.$queryRaw<{ id: string }[]>`
    UPDATE "TripBooking" SET "accountingState" = 'RECOGNISED', "updatedAt" = GREATEST("updatedAt", ${iso}::timestamp)
    WHERE "id" = ${b.id} AND "tenantId" = ${u.g.tenantId} AND "unitId" = ${u.g.unitId} AND "status" = 'TRAVELLED' AND "accountingState" <> 'RECOGNISED' RETURNING "id"`;
  if (st.length !== 1) abort("STATE_CONFLICT", "INTEGRITY", { bookingId: b.id });
  if (!(await insertMoneyRowInTx(tx, u.g, { bookingId: b.id, kind: "REVENUE_RECOGNISED", amountSatang: rev.amountSatang, vatSatang: rev.vatSatang, tender: "NONE", key: `trips-rev:${b.id}`, refEventId: null, at }))) {
    abort("STATE_CONFLICT", "INTEGRITY", { bookingId: b.id });
  }
  const sums = await moneySumsOf(tx, u.g.tenantId, b.id);
  const cm = await settleCommissionsInTx(tx, u.g, b, "TRAVELLED", at, sums);
  await emitTravelledInTx(tx, u, b, sums);
  return { skipped: cm.skipped };
}
/**
 * การจองหนึ่งรายการ → เดินทางแล้ว (ใต้ล็อก 2b ของผู้เรียก · b = แถวที่ล็อก): CAS สถานะ (state.ts ตัดสินผู้กระทำ) → ส่วนเงิน (recogniseTravelInTx) ·
 * มติรอบ 4 ข้อ 5 / รอบ 6 MN-1: snapshot อ่านยอดไม่ได้ ⇒ สถานะยังเปลี่ยน · ข้ามแถวรับรู้และค่าคอมฯ (accountingState คงเดิม · คอมฯ PENDING) ·
 * event travelled ยังยิง (สถานะจริง) · ขึ้นรายการ NEEDS_REVIEW · ซ่อมทีหลังด้วย closeLateBooking (TRAVELLED → เขียนส่วนเงินที่ขาด)
 */
async function travelInTx(tx: Tx, u: Unit, b: BRow, at: Date, o: { closedOutAt?: Date } = {}): Promise<{ skipped: Skipped[] }> {
  const tr = await transitionBookingInTx(tx, sellCtxOf(u, at), { bookingId: b.id, from: b.status, to: "TRAVELLED", expectedVersion: Number(b.version) });
  if (!tr.ok) abort(tr.code);
  if (o.closedOutAt) {
    await tx.$queryRaw`UPDATE "TripBooking" SET "closedOutAt" = ${o.closedOutAt.toISOString()}::timestamp WHERE "id" = ${b.id} AND "tenantId" = ${u.g.tenantId} AND "status" = 'TRAVELLED' RETURNING "id"`;
  }
  const rev = revenueOfSnapshot(b.policySnapshot);
  if (rev) return recogniseTravelInTx(tx, u, b, rev, at);
  await emitTravelledInTx(tx, u, b, await moneySumsOf(tx, u.g.tenantId, b.id));
  return { skipped: await pendingAsSkipped(tx, u.g, b.id, "SNAPSHOT_INVALID") };
}
async function noShowInTx(tx: Tx, u: Unit, b: BRow, at: Date, o: { closedOutAt?: Date } = {}): Promise<void> {
  const tr = await transitionBookingInTx(tx, sellCtxOf(u, at), { bookingId: b.id, from: b.status, to: "NO_SHOW", expectedVersion: Number(b.version) });
  if (!tr.ok) abort(tr.code);
  if (o.closedOutAt) {
    await tx.$queryRaw`UPDATE "TripBooking" SET "closedOutAt" = ${o.closedOutAt.toISOString()}::timestamp WHERE "id" = ${b.id} AND "tenantId" = ${u.g.tenantId} AND "status" = 'NO_SHOW' RETURNING "id"`;
  }
}
/**
 * OQ184 · M8(3) · มติรอบ 6 MJ-1/MN-6: คอมฯ PENDING ของการจองที่ยกเลิกแล้วในรอบ (ยอดที่มีผล > 0 ⇒ EARNED · = 0 ⇒ VOID · สูตร earnedOf เดิม) ·
 * ผู้เรียกถือล็อกรอบ (1a) แล้ว ⇒ 2b ล็อกการจองที่ยกเลิก FOR UPDATE เรียง id ก่อนอ่านยอดเงิน · คำขอคืนเงินเปิดตรวจใต้ล็อก (มี ⇒ ข้ามการจองนั้น ไว้รอบงานถัดไป)
 */
async function settleCancelledCommissionsInTx(tx: Tx, g: Gate, departureId: string, at: Date): Promise<{ earned: number; voided: number; skipped: Skipped[] }> {
  const locked = await tx.$queryRaw<BRow[]>`
    SELECT ${B_COLS} FROM "TripBooking" b WHERE b."departureId" = ${departureId} AND b."tenantId" = ${g.tenantId} AND b."unitId" = ${g.unitId} AND b."status" = 'CANCELLED'
      AND EXISTS (SELECT 1 FROM "AgentCommission" c WHERE c."tenantId" = b."tenantId" AND c."bookingKind" = 'TRIP' AND c."bookingId" = b."id" AND c."status" = 'PENDING')
    ORDER BY b."id" FOR UPDATE OF b`;
  const out = { earned: 0, voided: 0, skipped: [] as Skipped[] };
  if (!locked.length) return out;
  const blocked = new Set((await openRefundsOf(tx, g, locked.map((b) => b.id))).map((r) => r.bookingId));
  for (const b of locked) {
    if (blocked.has(b.id) || b.status !== "CANCELLED") continue;
    const r = await settleCommissionsInTx(tx, g, b, "CANCELLED", at, null);
    out.earned += r.earned;
    out.voided += r.voided;
    out.skipped.push(...r.skipped);
  }
  return out;
}
async function warnSkipped(g: Gate, what: string, skipped: readonly Skipped[]): Promise<void> {
  if (!skipped.length) return;
  await logOps("WARN", "trips.close", `${what}: ข้ามค่าคอมฯ ${skipped.length} รายการ (คง PENDING · ต้องตรวจ)`, { tenantId: g.tenantId, detail: JSON.stringify({ unitId: g.unitId, skipped: skipped.slice(0, 50) }) }).catch(() => undefined);
}

// ═══════════════ แกนปิดรอบ (ร้าน + งานอัตโนมัติ) ═══════════════
export type CloseValue = { departureId: string; replayed: boolean; closedAt: string; closedByKind: string; travelledCount: number; noShowCount: number; skippedCount: number; noShowFixUntil: string; planHash: string };
type CoreIn = { departureId: string; planHash: string; allTravelled: boolean; confirmNoShow: boolean; confirmEarly: boolean; notes: { incident: string | null; equipment: string | null } | null; keyHash: string; fixHours: number; now: Date };
const valueOfRow = (departureId: string, r: CloseRow, replayed: boolean, skippedCount = 0): CloseValue => ({
  departureId,
  replayed,
  closedAt: new Date(r.closedAt).toISOString(),
  closedByKind: r.closedByKind,
  travelledCount: Number(r.travelledCount),
  noShowCount: Number(r.noShowCount),
  skippedCount,
  noShowFixUntil: new Date(r.noShowFixUntil).toISOString(),
  planHash: r.planHash,
});
async function closeCoreTx(tx: Tx, u: Unit, v: CoreIn): Promise<{ value: CloseValue; skipped: Skipped[] }> {
  const g = u.g;
  // 1a รอบ (FOR UPDATE · เช็กอินที่ถือ FOR SHARE ต้องจบก่อน · เช็กอินใหม่รอจนเรา commit แล้วเห็นแถวปิด)
  const dep = await lockDeparture(tx, g, v.departureId);
  if (!dep) return abort("NOT_FOUND");
  const prior = await closeRowOf(tx, g, dep.id);
  if (prior) {
    if (await idemAuditOf(tx, g.tenantId, "trips.trip.close", dep.id, v.keyHash)) return { value: valueOfRow(dep.id, prior, true), skipped: [] };
    return abort("STATE_CONFLICT", "ALREADY_CLOSED", { first: valueOfRow(dep.id, prior, true) });
  }
  const cancelKind = (await tx.$queryRaw<{ k: string | null }[]>`SELECT "cancelKind" AS "k" FROM "TripDeparture" WHERE "id" = ${dep.id} AND "tenantId" = ${g.tenantId}`)[0]?.k ?? null;
  if (dep.status === "CANCELLED" || cancelKind !== null) return abort("STATE_CONFLICT", "CANCELLED");
  if (v.now.getTime() < new Date(dep.startsAt).getTime()) return abort("STATE_CONFLICT", "BEFORE_START");
  if (v.now.getTime() < new Date(dep.endsAt).getTime() && !v.confirmEarly) return abort("STATE_CONFLICT", "BEFORE_END");
  // 2b การจองที่ขายแล้ว เรียง id → แผนใหม่ใต้ล็อก (B2)
  const locked = await soldOf(tx, g, dep.id, true);
  const hasEvents = await hasCheckinEventsOf(tx, g.tenantId, dep.id);
  if (v.allTravelled && hasEvents) return abort("STATE_CONFLICT", "ALL_TRAVELLED_NOT_ALLOWED");
  const plan = planOf(dep.id, locked, v.allTravelled);
  if (plan.hash !== v.planHash) return abort("STATE_CONFLICT", "PLAN_CHANGED");
  const refunds = await openRefundsOf(tx, g, locked.map((b) => b.id));
  if (refunds.length) return abort("STATE_CONFLICT", "OPEN_REFUND", { refunds: refunds.map((r) => ({ requestId: r.requestId, bookingId: r.bookingId, code: r.code, status: r.status })) });
  const noShows = plan.rows.filter((r) => r.outcome === "NO_SHOW");
  const travels = plan.rows.filter((r) => r.outcome === "TRAVELLED");
  if (noShows.length && u.actor.kind === "SYSTEM") return abort("STATE_CONFLICT", "PARTIAL_SCAN");
  if (noShows.length && !v.confirmNoShow) return abort("VALIDATION", "CONFIRM_NO_SHOW_REQUIRED", { noShow: noShows.length });
  // แถวปิด (unique ต่อรอบ)
  const iso = v.now.toISOString();
  const fixUntil = new Date(v.now.getTime() + v.fixHours * HOUR);
  const ins = await tx.$queryRaw<{ id: string }[]>`
    INSERT INTO "TripDepartureClose" ("id", "tenantId", "unitId", "departureId", "closedAt", "closedByKind", "closedById", "planHash", "travelledCount", "noShowCount", "notes", "noShowFixUntil", "createdAt")
    VALUES (${moneyRowId("tdc_")}, ${g.tenantId}, ${g.unitId}, ${dep.id}, ${iso}::timestamp, ${u.actor.kind}, ${u.actor.kind === "STAFF" ? u.actor.userId : null}::text, ${plan.hash},
      ${travels.length}, ${noShows.length}, ${v.notes ? JSON.stringify(v.notes) : null}::jsonb, ${fixUntil.toISOString()}::timestamp, ${iso}::timestamp)
    ON CONFLICT ("tenantId", "departureId") DO NOTHING RETURNING "id"`;
  if (ins.length !== 1) return abort("STATE_CONFLICT", "ALREADY_CLOSED");
  const skipped: Skipped[] = [];
  for (const r of plan.rows) {
    const b = plan.byId.get(r.id) as BRow;
    if (r.outcome === "TRAVELLED") skipped.push(...(await travelInTx(tx, u, b, v.now)).skipped);
    else if (r.outcome === "NO_SHOW") await noShowInTx(tx, u, b, v.now);
  }
  const cx = await settleCancelledCommissionsInTx(tx, g, dep.id, v.now);
  skipped.push(...cx.skipped);
  const row: CloseRow = { id: ins[0]?.id ?? "", closedAt: v.now, closedByKind: u.actor.kind, closedById: u.actor.kind === "STAFF" ? u.actor.userId : null, planHash: plan.hash, travelledCount: travels.length, noShowCount: noShows.length, noShowFixUntil: fixUntil };
  const skippedRows = plan.rows.filter((r) => r.reason === "SNAPSHOT_INVALID");
  await auditTx(tx, g, "trips.trip.close", "TripDeparture", dep.id, {
    closedByKind: u.actor.kind,
    planHash: plan.hash,
    allTravelled: v.allTravelled,
    confirmEarly: v.confirmEarly,
    travelled: travels.map((r) => r.id),
    noShow: noShows.map((r) => r.id),
    skipped: skippedRows.map((r) => ({ bookingId: r.id, reason: r.reason })),
    commissionsSkipped: skipped.map((s) => ({ bookingId: s.bookingId, commissionId: s.commissionId, reason: s.reason })),
    cancelledCommissions: { earned: cx.earned, voided: cx.voided },
    noShowFixUntil: fixUntil.toISOString(),
    idemKeyHash: v.keyHash,
  });
  return { value: valueOfRow(dep.id, row, false, skippedRows.length), skipped };
}

// ═══════════════ ดูตัวอย่าง ═══════════════
const previewInput = z.strictObject({ unitId: ID, departureId: ID, allTravelled: z.boolean().optional() });
export type ClosePreviewBooking = {
  bookingId: string;
  code: string;
  status: string;
  channel: string;
  agency: boolean;
  seats: number;
  checkedInPax: number;
  outcome: "TRAVELLED" | "NO_SHOW";
  /** SNAPSHOT_INVALID = เดินทางแล้วแต่ข้อมูลราคาอ่านไม่ได้ ⇒ ไม่มีแถวรับรู้/คอมฯ ตอนปิด (ต้องดู · ซ่อมด้วย closeLateBooking) */
  reason: string | null;
  outstandingSatang: number | null;
  /** เก็บแทนของคนที่ไม่มา (การจองไม่มาทั้งใบ = เก็บแทนที่รับแล้ว/ของ snapshot ถ้าเอเจนซี่เก็บ · มาบางคน = ประมาณตามที่นั่ง) · MINOR 5 */
  noShowPassThroughSatang: number;
  commissions: { agentAccountId: string; settleMode: string; earnedSatang: number | null; status: "EARN" | "VOID" | "LATER" | "SKIP" }[];
};
export type ClosePreviewValue = {
  planHash: string;
  unfinished: { bookingId: string; code: string; status: string }[];
  openRefunds: { requestId: string; bookingId: string; code: string; status: string; createdAt: string }[];
  hasCheckinEvents: boolean;
  /** MN-10: การจองที่จะเป็น "ไม่มา" และยังค้างเงิน (ยอดค้างจะถูกยกเลิกตอนสรุปไม่มา · OQ194) — แยกให้ร้านเห็นก่อนยืนยัน · ยอดเมื่อมีสิทธิ์ trips.booking.view */
  noShowOwing: { bookingId: string; code: string; outstandingSatang: number | null }[];
  allTravelled: boolean;
  departureId: string;
  previewAt: string;
  beforeStart: boolean;
  beforeEnd: boolean;
  cancelled: boolean;
  closed: { closedAt: string; closedByKind: string; closedById: string | null; travelledCount: number; noShowCount: number; noShowFixUntil: string } | null;
  noShowFixUntilIfClosedNow: string;
  vatRegistered: boolean | null;
  counts: { travelled: number; noShow: number; skipped: number };
  bookings: ClosePreviewBooking[];
  crewReport: { createdAt: string; bookingsCheckedIn: number; bookingsNotCheckedIn: number; paxCheckedIn: number; paxExpected: number; incident: string | null; equipment: string | null } | null;
};
/**
 * ดูตัวอย่างผลการปิด (12b-guide §5): สิทธิ์ trips.trip.close · อ่านไม่ล็อก (หน้าตัวอย่างเท่านั้น · ตัดสินจริงใต้ล็อกใน closeTrip) ·
 * allTravelled บนรอบที่มีเหตุการณ์เช็กอิน ⇒ ALL_TRAVELLED_NOT_ALLOWED · ยอดค้างแสดงเมื่อมีสิทธิ์ trips.booking.view
 */
export async function previewTripClose(ctx: TripCtx, input: unknown, opts?: TripOpts): Promise<{ ok: true; value: ClosePreviewValue } | CloseFail> {
  const u = await staffUnit(ctx, isRec(input) ? input.unitId : undefined, [P_CLOSE]);
  if (isFailOf(u)) return u;
  const p = previewInput.safeParse(input);
  if (!p.success) return fail("VALIDATION", undefined, { fields: fieldsOf(p.error) });
  const now = nowOf(opts);
  if (!now) return fail("VALIDATION", undefined, { fields: ["now"] });
  const g = u.g;
  const db = tenantDb({ tenantId: g.tenantId, unitId: g.unitId }) as unknown as Tx;
  const dep = await readDeparture(db, g, p.data.departureId);
  if (!dep) return fail("NOT_FOUND");
  const allTravelled = p.data.allTravelled === true;
  const canView = !isFailOf(await gateAll(ctx, g.unitId, [P_CLOSE, P_VIEW_BOOKING]));
  const [sold, hasEvents, closed, unfinished, fixHours, crew] = await Promise.all([
    soldOf(db, g, dep.id, false),
    hasCheckinEventsOf(db, g.tenantId, dep.id),
    closeRowOf(db, g, dep.id),
    db.$queryRaw<{ bookingId: string; code: string; status: string }[]>`
      SELECT "id" AS "bookingId", "code", "status" FROM "TripBooking" WHERE "departureId" = ${dep.id} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId}
        AND "status" = ANY(${[...CLOSE_UNFINISHED_STATUSES]}::text[]) ORDER BY "id" LIMIT 200`,
    fixHoursOf(g, now),
    db.$queryRaw<{ createdAt: Date; bookingsCheckedIn: number; bookingsNotCheckedIn: number; paxCheckedIn: number; paxExpected: number; incident: string | null; equipment: string | null }[]>`
      SELECT "createdAt", "bookingsCheckedIn", "bookingsNotCheckedIn", "paxCheckedIn", "paxExpected", "incident", "equipment" FROM "TripCrewReport"
      WHERE "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "departureId" = ${dep.id} ORDER BY "createdAt" DESC, "id" DESC LIMIT 1`,
  ]);
  if (allTravelled && hasEvents) return fail("STATE_CONFLICT", "ALL_TRAVELLED_NOT_ALLOWED");
  const plan = planOf(dep.id, sold, allTravelled);
  const refunds = await openRefundsOf(db, g, sold.map((b) => b.id));
  const comms = sold.length
    ? await db.$queryRaw<(CommissionRow & { bookingId: string })[]>`
        SELECT "id", "bookingId", "agentAccountId", "settleMode", "commissionSatang", "vatSatang", "clawbackSatang" FROM "AgentCommission"
        WHERE "tenantId" = ${g.tenantId} AND "bookingKind" = 'TRIP' AND "bookingId" = ANY(${sold.map((b) => b.id)}::text[]) AND "status" = 'PENDING' ORDER BY "id"`
    : [];
  const bookings: ClosePreviewBooking[] = [];
  let vatRegistered: boolean | null = null;
  for (const r of plan.rows) {
    const b = plan.byId.get(r.id) as BRow;
    const snap = b.policySnapshot;
    const tot = snapshotTotalsOf(snap);
    if (vatRegistered === null && isRec(snap) && isRec(snap.tax) && typeof snap.tax.vatRegistered === "boolean") vatRegistered = snap.tax.vatRegistered;
    let seats = 0;
    try {
      seats = isRec(snap) && Array.isArray(snap.lines) ? seatsOfSnapshot(snap as unknown as SnapshotShape) : 0;
    } catch {
      seats = 0;
    }
    const agentCollect = agentHoldsCustomerMoney(b);
    const sums = await moneySumsOf(db, g.tenantId, b.id);
    const ptPaid = agentCollect ? (tot?.passThroughSatang ?? 0) : Math.max(0, sums.rcvPt - sums.rfdPt);
    const pax = Number(b.checkedInPax);
    const noShowPt = r.outcome === "NO_SHOW" ? ptPaid : r.outcome === "TRAVELLED" && seats > 0 && pax < seats && tot ? mulDivHalfUp(tot.passThroughSatang, seats - pax, seats) : 0; // NIT-3
    const mine = comms.filter((c) => c.bookingId === b.id);
    bookings.push({
      bookingId: b.id,
      code: b.code,
      status: b.status,
      channel: b.channel,
      agency: b.agentAccountId !== null || agentCollect,
      seats,
      checkedInPax: pax,
      outcome: r.outcome,
      reason: r.reason,
      outstandingSatang: canView && tot && !agentCollect ? Math.max(0, tot.payableSatang - Number(b.paidSatang)) : null,
      noShowPassThroughSatang: noShowPt,
      commissions: mine.map((c) => {
        if (r.outcome !== "TRAVELLED" || !tot || r.reason === "SNAPSHOT_INVALID") return { agentAccountId: c.agentAccountId, settleMode: c.settleMode, earnedSatang: null, status: r.outcome === "NO_SHOW" ? ("LATER" as const) : ("SKIP" as const) };
        const d = earnedOf({
          settleMode: c.settleMode, commissionSatang: Number(c.commissionSatang), vatSatang: Number(c.vatSatang), clawbackSatang: Number(c.clawbackSatang), agentAccountId: c.agentAccountId,
          bookingStatus: "TRAVELLED", bookingAgentAccountId: b.agentAccountId, linkId: b.linkId, payableSatang: tot.payableSatang, passThroughSatang: tot.passThroughSatang,
          clawbackRule: clawbackRuleOf(snap), receivedSatang: sums.rcv, receivedPassThroughSatang: sums.rcvPt, refundedSatang: sums.rfd, refundedPassThroughSatang: sums.rfdPt,
        });
        return { agentAccountId: c.agentAccountId, settleMode: c.settleMode, earnedSatang: d.kind === "EARN" ? d.earnedSatang : null, status: d.kind };
      }),
    });
  }
  const cr = crew[0];
  return {
    ok: true,
    value: {
      planHash: plan.hash,
      unfinished,
      openRefunds: refunds.map((r) => ({ requestId: r.requestId, bookingId: r.bookingId, code: r.code, status: r.status, createdAt: new Date(r.createdAt).toISOString() })),
      hasCheckinEvents: hasEvents,
      noShowOwing: bookings.filter((b) => b.outcome === "NO_SHOW" && owesOf(plan.byId.get(b.bookingId) as BRow)).map((b) => ({ bookingId: b.bookingId, code: b.code, outstandingSatang: b.outstandingSatang })),
      allTravelled,
      departureId: dep.id,
      previewAt: now.toISOString(),
      beforeStart: now.getTime() < new Date(dep.startsAt).getTime(),
      beforeEnd: now.getTime() < new Date(dep.endsAt).getTime(),
      cancelled: dep.status === "CANCELLED" || dep.cancelKind !== null,
      closed: closed
        ? { closedAt: new Date(closed.closedAt).toISOString(), closedByKind: closed.closedByKind, closedById: closed.closedById, travelledCount: Number(closed.travelledCount), noShowCount: Number(closed.noShowCount), noShowFixUntil: new Date(closed.noShowFixUntil).toISOString() }
        : null,
      noShowFixUntilIfClosedNow: new Date(now.getTime() + fixHours * HOUR).toISOString(),
      vatRegistered,
      counts: { travelled: plan.rows.filter((r) => r.outcome === "TRAVELLED").length, noShow: plan.rows.filter((r) => r.outcome === "NO_SHOW").length, skipped: plan.rows.filter((r) => r.reason === "SNAPSHOT_INVALID").length },
      bookings,
      crewReport: cr
        ? { createdAt: new Date(cr.createdAt).toISOString(), bookingsCheckedIn: Number(cr.bookingsCheckedIn), bookingsNotCheckedIn: Number(cr.bookingsNotCheckedIn), paxCheckedIn: Number(cr.paxCheckedIn), paxExpected: Number(cr.paxExpected), incident: cr.incident, equipment: cr.equipment }
        : null,
    },
  };
}

const owesOf = (b: BRow): boolean => {
  const t = snapshotTotalsOf(b.policySnapshot);
  return !agentHoldsCustomerMoney(b) && t !== null && t.payableSatang > Number(b.paidSatang);
};

// ═══════════════ ปิดทริป ═══════════════
const closeInput = z.strictObject({
  unitId: ID,
  departureId: ID,
  planHash: z.string().regex(/^[0-9a-f]{64}$/),
  idempotencyKey: IDEM_KEY,
  confirmNoShow: z.boolean().optional(),
  allTravelled: z.boolean().optional(),
  confirmEarly: z.boolean().optional(),
  notes: z.strictObject({ incident: NOTE.optional(), equipment: NOTE.optional() }).optional(),
});
const cleanNote = (s: string | undefined): string | null => {
  const t = (s ?? "").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim();
  return t ? t.slice(0, 500) : null;
};
/**
 * ปิดทริป (ใบ §3 · มติ B2 M2 MINOR 7 10): สิทธิ์ trips.trip.close · planHash จากหน้าตัวอย่าง · มี "ไม่มา" ต้อง confirmNoShow · ก่อน endsAt ต้อง confirmEarly ·
 * คีย์เดิม ⇒ ผลเดิม (replayed) · คีย์ใหม่บนรอบที่ปิดแล้ว ⇒ ALREADY_CLOSED + ผลของการปิดครั้งแรก
 */
export async function closeTrip(ctx: TripCtx, input: unknown, opts?: TripOpts): Promise<{ ok: true; value: CloseValue } | CloseFail> {
  const u = await staffUnit(ctx, isRec(input) ? input.unitId : undefined, [P_CLOSE]);
  if (isFailOf(u)) return u;
  const p = closeInput.safeParse(input);
  if (!p.success) return fail("VALIDATION", undefined, { fields: fieldsOf(p.error) });
  const v = p.data;
  const now = nowOf(opts);
  if (!now) return fail("VALIDATION", undefined, { fields: ["now"] });
  const notes = v.notes ? { incident: cleanNote(v.notes.incident), equipment: cleanNote(v.notes.equipment) } : null;
  if (notes && [notes.incident, notes.equipment].some((s) => s !== null && consentNoteHasPii(s))) return fail("VALIDATION", "NOTES_HAVE_CONTACT", { fields: ["notes"] });
  const g = u.g;
  const db = tenantDb({ tenantId: g.tenantId, unitId: g.unitId }) as unknown as Tx;
  const keyHash = sha256hex(`tripclose:${g.unitId}:${v.departureId}:${v.idempotencyKey}`);
  // ทางเร็วนอก tx (ตัดสินจริงใต้ล็อกซ้ำ)
  const prior = await closeRowOf(db, g, v.departureId);
  if (prior) {
    if (await idemAuditOf(db, g.tenantId, "trips.trip.close", v.departureId, keyHash)) return { ok: true, value: valueOfRow(v.departureId, prior, true) };
    return fail("STATE_CONFLICT", "ALREADY_CLOSED", { first: valueOfRow(v.departureId, prior, true) });
  }
  const fixHours = await fixHoursOf(g, now);
  const r = await txOf(u.cg, (tx) =>
    closeCoreTx(tx, u, { departureId: v.departureId, planHash: v.planHash, allTravelled: v.allTravelled === true, confirmNoShow: v.confirmNoShow === true, confirmEarly: v.confirmEarly === true, notes: notes && (notes.incident || notes.equipment) ? notes : null, keyHash, fixHours, now }),
  );
  if (!r.ok) return r;
  await warnSkipped(g, "trips.trip.close", r.value.skipped);
  return { ok: true, value: r.value.value };
}

// ═══════════════ แก้ไม่มา ═══════════════
const fixInput = z.strictObject({ unitId: ID, bookingId: ID, idempotencyKey: IDEM_KEY });
export type FixValue = { bookingId: string; status: "TRAVELLED"; replayed: boolean };
/**
 * แก้ "ไม่มา" → "เดินทางแล้ว" (CC :702 · ใบ §3 · M2): สิทธิ์ trips.booking.fix · ใต้ล็อก 2b: ยังไม่สรุป (accountingState ≠ RECOGNISED) ∧ now < ช่วงแก้ที่ตรึง ·
 * ไม่ผ่าน ⇒ FIX_WINDOW_PASSED · เขียนแบบเดินทางแล้ว (แถวรับรู้ · คอมฯ · event) · คีย์เดิม ⇒ replayed
 */
export async function confirmNoShowFix(ctx: TripCtx, input: unknown, opts?: TripOpts): Promise<{ ok: true; value: FixValue } | CloseFail> {
  const u = await staffUnit(ctx, isRec(input) ? input.unitId : undefined, [P_FIX]);
  if (isFailOf(u)) return u;
  const p = fixInput.safeParse(input);
  if (!p.success) return fail("VALIDATION", undefined, { fields: fieldsOf(p.error) });
  const v = p.data;
  const now = nowOf(opts);
  if (!now) return fail("VALIDATION", undefined, { fields: ["now"] });
  const g = u.g;
  const db = tenantDb({ tenantId: g.tenantId, unitId: g.unitId }) as unknown as Tx;
  const keyHash = sha256hex(`tripfix:${g.unitId}:${v.bookingId}:${v.idempotencyKey}`);
  if (await idemAuditOf(db, g.tenantId, "trips.booking.no_show_fix", v.bookingId, keyHash)) return { ok: true, value: { bookingId: v.bookingId, status: "TRAVELLED", replayed: true } };
  const r = await txOf(u.cg, async (tx): Promise<{ value: FixValue; skipped: Skipped[] }> => {
    const b = await lockBooking(tx, g, v.bookingId); // 2b
    if (!b) return abort("NOT_FOUND");
    if (await idemAuditOf(tx, g.tenantId, "trips.booking.no_show_fix", b.id, keyHash)) return { value: { bookingId: b.id, status: "TRAVELLED", replayed: true }, skipped: [] };
    if (b.status !== "NO_SHOW") return abort("STATE_CONFLICT", "NOT_NO_SHOW");
    const row = await closeRowOf(tx, g, b.departureId);
    if (!row) return abort("STATE_CONFLICT", "NOT_CLOSED");
    const until = fixUntilOf(row, b.closedOutAt);
    if (b.accountingState === "RECOGNISED" || now.getTime() >= until.getTime()) return abort("STATE_CONFLICT", "FIX_WINDOW_PASSED", { fixUntil: until.toISOString() });
    const t = await travelInTx(tx, u, b, now);
    await auditTx(tx, g, "trips.booking.no_show_fix", "TripBooking", b.id, { from: "NO_SHOW", to: "TRAVELLED", departureId: b.departureId, fixUntil: until.toISOString(), idemKeyHash: keyHash }, { status: b.status, version: Number(b.version) });
    return { value: { bookingId: b.id, status: "TRAVELLED", replayed: false }, skipped: t.skipped };
  });
  if (!r.ok) return r;
  await warnSkipped(g, "trips.booking.no_show_fix", r.value.skipped);
  return { ok: true, value: r.value.value };
}

// ═══════════════ ปิดรายการที่ขายหลังปิดทริป (M4(3)) ═══════════════
const lateInput = z.strictObject({ unitId: ID, bookingId: ID, outcome: z.enum(["TRAVELLED", "NO_SHOW"]), idempotencyKey: IDEM_KEY });
export type LateCloseValue = { bookingId: string; outcome: "TRAVELLED" | "NO_SHOW"; closedOutAt: string; noShowFixUntil: string | null; replayed: boolean };
/**
 * การจอง CONFIRMED/PART_PAID/PAID ของรอบที่ปิดแล้ว ⇒ ปิดทีละรายการด้วยกติกาเงินเดียวกับ §3 (สิทธิ์ trips.trip.close) ·
 * closedOutAt = now · ไม่มา ⇒ ช่วงแก้ของการจองนี้ = closedOutAt + ความยาวช่วงของแถวปิด (D8 · คืน noShowFixUntil) · รอบยังไม่ปิด ⇒ NOT_CLOSED
 * ทางซ่อม (มติรอบ 6 MN-1): การจอง TRAVELLED ที่ยังไม่ RECOGNISED (ข้อมูลราคาอ่านไม่ได้ตอนปิด) + outcome TRAVELLED ⇒ เขียนส่วนเงินที่ขาด
 * (แถวรับรู้ `trips-rev:<id>` · คอมฯ · คีย์เดิม · ไม่เปลี่ยนสถานะ/closedOutAt) · ยังอ่านไม่ได้ ⇒ SNAPSHOT_INVALID
 */
export async function closeLateBooking(ctx: TripCtx, input: unknown, opts?: TripOpts): Promise<{ ok: true; value: LateCloseValue } | CloseFail> {
  const u = await staffUnit(ctx, isRec(input) ? input.unitId : undefined, [P_CLOSE]);
  if (isFailOf(u)) return u;
  const p = lateInput.safeParse(input);
  if (!p.success) return fail("VALIDATION", undefined, { fields: fieldsOf(p.error) });
  const v = p.data;
  const now = nowOf(opts);
  if (!now) return fail("VALIDATION", undefined, { fields: ["now"] });
  const g = u.g;
  const db = tenantDb({ tenantId: g.tenantId, unitId: g.unitId }) as unknown as Tx;
  const keyHash = sha256hex(`triplate:${g.unitId}:${v.bookingId}:${v.idempotencyKey}`);
  const replay = (a: Record<string, unknown>): LateCloseValue => ({
    bookingId: v.bookingId,
    outcome: a.outcome === "NO_SHOW" ? "NO_SHOW" : "TRAVELLED",
    closedOutAt: String(a.closedOutAt ?? ""),
    noShowFixUntil: typeof a.noShowFixUntil === "string" ? a.noShowFixUntil : null,
    replayed: true,
  });
  const prior = await idemAuditOf(db, g.tenantId, "trips.booking.close_late", v.bookingId, keyHash);
  if (prior) return { ok: true, value: replay(prior) };
  const pre = (await db.$queryRaw<{ departureId: string }[]>`SELECT "departureId" FROM "TripBooking" WHERE "id" = ${v.bookingId} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId}`)[0];
  if (!pre) return fail("NOT_FOUND");
  const r = await txOf(u.cg, async (tx): Promise<{ value: LateCloseValue; skipped: Skipped[] }> => {
    const dep = await lockDeparture(tx, g, pre.departureId); // 1a
    if (!dep) return abort("NOT_FOUND");
    const b = await lockBooking(tx, g, v.bookingId); // 2b
    if (!b || b.departureId !== dep.id) return abort("STATE_CONFLICT");
    const again = await idemAuditOf(tx, g.tenantId, "trips.booking.close_late", b.id, keyHash);
    if (again) return { value: replay(again), skipped: [] };
    const row = await closeRowOf(tx, g, dep.id);
    if (!row) return abort("STATE_CONFLICT", "NOT_CLOSED");
    if (b.status === "TRAVELLED" && b.accountingState !== "RECOGNISED") {
      if (v.outcome !== "TRAVELLED") return abort("STATE_CONFLICT", "NOT_SOLD");
      const rev = revenueOfSnapshot(b.policySnapshot);
      if (!rev) return abort("STATE_CONFLICT", "SNAPSHOT_INVALID", { bookingId: b.id });
      // เวลาของแถวเงิน/earnedAt = เวลาปิดของการจองนี้ (มติรอบ 4: receivedAt ของแถวรับรู้ = closedAt) ไม่ใช่เวลาซ่อม
      const closedAtOfBooking = new Date(b.closedOutAt ?? row.closedAt);
      const t = await recogniseTravelInTx(tx, u, b, rev, closedAtOfBooking);
      const outAt = closedAtOfBooking.toISOString();
      await auditTx(tx, g, "trips.booking.close_late", "TripBooking", b.id, { outcome: "TRAVELLED", repair: true, departureId: dep.id, closedOutAt: outAt, noShowFixUntil: null, idemKeyHash: keyHash }, { status: b.status, accountingState: b.accountingState, version: Number(b.version) });
      return { value: { bookingId: b.id, outcome: "TRAVELLED", closedOutAt: outAt, noShowFixUntil: null, replayed: false }, skipped: t.skipped };
    }
    if (!SOLD.includes(b.status)) return abort("STATE_CONFLICT", "NOT_SOLD");
    if ((await openRefundsOf(tx, g, [b.id])).length) return abort("STATE_CONFLICT", "OPEN_REFUND", { bookingIds: [b.id] });
    let skipped: Skipped[] = [];
    let fixUntil: Date | null = null;
    if (v.outcome === "TRAVELLED") skipped = (await travelInTx(tx, u, b, now, { closedOutAt: now })).skipped;
    else {
      await noShowInTx(tx, u, b, now, { closedOutAt: now });
      fixUntil = fixUntilOf(row, now);
    }
    const after = { outcome: v.outcome, departureId: dep.id, closedOutAt: now.toISOString(), noShowFixUntil: fixUntil ? fixUntil.toISOString() : null, idemKeyHash: keyHash };
    await auditTx(tx, g, "trips.booking.close_late", "TripBooking", b.id, after, { status: b.status, version: Number(b.version) });
    return { value: { bookingId: b.id, outcome: v.outcome, closedOutAt: now.toISOString(), noShowFixUntil: after.noShowFixUntil, replayed: false }, skipped };
  });
  if (!r.ok) return r;
  await warnSkipped(g, "trips.booking.close_late", r.value.skipped);
  return { ok: true, value: r.value.value };
}

// ═══════════════ รายการรอปิดทริป / ต้องดูหลังปิด (M4 M6 M7 M8 · 12b-guide §5) ═══════════════
export const AWAITING_REASONS = ["OVERDUE", "PARTIAL_SCAN", "OPEN_REFUND", "UNSCANNED", "LATE_SALE", "LATE_CHECKIN", "OWED_AFTER_TRAVEL", "PASS_THROUGH_TO_RETURN", "NEEDS_REVIEW"] as const;
export type AwaitingReason = (typeof AWAITING_REASONS)[number];
export type AwaitingItem = {
  departureId: string;
  localDate: string;
  startsAt: string;
  endsAt: string;
  closedAt: string | null;
  noShowFixUntil: string | null;
  reasons: AwaitingReason[];
  /** การจองต่อเหตุ (เฉพาะเหตุระดับการจอง) */
  bookings: Partial<Record<AwaitingReason, string[]>>;
};
const awaitingInput = z.strictObject({ unitId: ID });
/** งานสรุปไม่มาที่ถูกข้าม (มติรอบ 6 MN-2) — audit ต่อการจองต่อสถานะแถว (version + updatedAt) · งานไม่หยิบซ้ำ · รายการรอปิดขึ้น NEEDS_REVIEW */
export const SETTLE_BLOCKED_ACTION = "trips.booking.no_show_settle_blocked";
/**
 * รายการของหน่วย (สิทธิ์ trips.trip.close หรือ trips.departure.view) · มติรอบ 6 MN-3: ไม่มีขอบล่างของเวลา (รอบที่ค้างนานไม่หายเงียบ) ·
 * เพดาน 200 รอบต่อชนิด เรียงใหม่ → เก่า · ปิดแล้ว = เฉพาะรอบที่ยังมีเรื่องต้องดู ·
 * NEEDS_REVIEW = คอมฯ ค้าง PENDING หลังรับรู้ · เดินทางแล้วแต่ยังไม่มีส่วนเงิน (MN-1) · สรุปไม่มาถูกข้าม (MN-2) · การจอง EXPIRED ที่คอมฯ ค้างเมื่อพ้น startsAt (MN-8 · ไม่ VOID) ·
 * NIT-7: ทางสำรองสิทธิ์ trips.departure.view ไม่เห็นรหัสการจองของเหตุเงิน (OWED_AFTER_TRAVEL)
 */
export async function listTripsAwaitingClose(ctx: TripCtx, input: unknown, opts?: TripOpts): Promise<{ ok: true; value: { items: AwaitingItem[] } } | CloseFail> {
  const unitId = isRec(input) ? input.unitId : undefined;
  let u = await staffUnit(ctx, unitId, [P_CLOSE]);
  let canViewMoney = true;
  if (isFailOf(u) && u.code === "FORBIDDEN") {
    u = await staffUnit(ctx, unitId, [P_VIEW_DEP]);
    canViewMoney = !isFailOf(u) && !isFailOf(await gateAll(ctx, unitId, [P_VIEW_DEP, P_VIEW_BOOKING]));
  }
  if (isFailOf(u)) return u;
  const p = awaitingInput.safeParse(input);
  if (!p.success) return fail("VALIDATION", undefined, { fields: fieldsOf(p.error) });
  const now = nowOf(opts);
  if (!now) return fail("VALIDATION", undefined, { fields: ["now"] });
  const g = u.g;
  const db = tenantDb({ tenantId: g.tenantId, unitId: g.unitId }) as unknown as Tx;
  const iso = now.toISOString();
  const sold = SOLD as string[];
  // ก. รอบที่จบแล้วยังไม่ปิด (มีการจองที่ขายแล้ว)
  const open = await db.$queryRaw<{ id: string; localDate: string; startsAt: Date; endsAt: Date; zero: number; scanned: boolean; refund: boolean }[]>`
    SELECT d."id", to_char(d."localDate", 'YYYY-MM-DD') AS "localDate", d."startsAt", d."endsAt",
      (SELECT count(*)::int FROM "TripBooking" b WHERE b."departureId" = d."id" AND b."tenantId" = d."tenantId" AND b."status" = ANY(${sold}::text[]) AND b."checkedInPax" = 0) AS "zero",
      ${appliedCheckinSql(Prisma.sql`d."tenantId"`, Prisma.sql`d."id"`)} AS "scanned",
      EXISTS (SELECT 1 FROM "TripRefundRequest" r JOIN "TripBooking" b ON b."id" = r."bookingId" AND b."tenantId" = r."tenantId"
        WHERE b."departureId" = d."id" AND r."tenantId" = d."tenantId" AND r."status" = ANY(${OPEN_REFUND}::text[])) AS "refund"
    FROM "TripDeparture" d
    WHERE d."tenantId" = ${g.tenantId} AND d."unitId" = ${g.unitId} AND d."status" <> 'CANCELLED' AND d."cancelKind" IS NULL
      AND d."endsAt" <= ${iso}::timestamp
      AND NOT EXISTS (SELECT 1 FROM "TripDepartureClose" c WHERE c."departureId" = d."id" AND c."tenantId" = d."tenantId")
      AND EXISTS (SELECT 1 FROM "TripBooking" b WHERE b."departureId" = d."id" AND b."tenantId" = d."tenantId" AND b."status" = ANY(${sold}::text[]))
    ORDER BY d."endsAt" DESC, d."id" LIMIT ${AWAIT_CAP}`;
  const items: AwaitingItem[] = [];
  const byDep = new Map<string, AwaitingItem>();
  for (const d of open) {
    const reasons: AwaitingReason[] = [];
    if (new Date(d.endsAt).getTime() + CLOSE_OVERDUE_HOURS * HOUR <= now.getTime()) reasons.push("OVERDUE");
    if (d.scanned && Number(d.zero) > 0) reasons.push("PARTIAL_SCAN");
    if (d.refund) reasons.push("OPEN_REFUND");
    if (!reasons.length) reasons.push("UNSCANNED");
    const it: AwaitingItem = { departureId: d.id, localDate: d.localDate, startsAt: new Date(d.startsAt).toISOString(), endsAt: new Date(d.endsAt).toISOString(), closedAt: null, noShowFixUntil: null, reasons, bookings: {} };
    items.push(it);
    byDep.set(d.id, it);
  }
  type BkReasonRow = { departureId: string; localDate: string; startsAt: Date; endsAt: Date; closedAt: Date | null; noShowFixUntil: Date | null; bookingId: string; reason: AwaitingReason };
  const add = (r: BkReasonRow) => {
    let it = byDep.get(r.departureId);
    if (!it) {
      it = {
        departureId: r.departureId, localDate: r.localDate, startsAt: new Date(r.startsAt).toISOString(), endsAt: new Date(r.endsAt).toISOString(),
        closedAt: r.closedAt ? new Date(r.closedAt).toISOString() : null, noShowFixUntil: r.noShowFixUntil ? new Date(r.noShowFixUntil).toISOString() : null, reasons: [], bookings: {},
      };
      byDep.set(r.departureId, it);
      items.push(it);
    }
    if (!it.reasons.includes(r.reason)) it.reasons.push(r.reason);
    if (r.reason === "OWED_AFTER_TRAVEL" && !canViewMoney) return;
    (it.bookings[r.reason] ??= []).push(r.bookingId);
  };
  // ข. รอบที่ปิดแล้วที่ยังมีเรื่องต้องดู (ไม่มีขอบเวลา · 200 รอบล่าสุดที่มีเรื่อง)
  const rows = await db.$queryRaw<BkReasonRow[]>`
    WITH x AS (
      SELECT b."departureId", b."id" AS "bookingId", c."closedAt",
        CASE
          WHEN b."status" = ANY(${sold}::text[]) THEN 'LATE_SALE'
          WHEN b."status" = 'NO_SHOW' AND b."accountingState" <> 'RECOGNISED'
            AND (CASE WHEN b."closedOutAt" IS NULL THEN c."noShowFixUntil" ELSE b."closedOutAt" + (c."noShowFixUntil" - c."closedAt") END) > ${iso}::timestamp
            AND EXISTS (SELECT 1 FROM "TripCheckinEvent" e WHERE e."bookingId" = b."id" AND e."tenantId" = b."tenantId" AND e."result" = 'LATE_AFTER_CLOSE') THEN 'LATE_CHECKIN'
          WHEN (b."status" = 'TRAVELLED' AND b."accountingState" <> 'RECOGNISED')
            OR (b."status" = 'NO_SHOW' AND b."accountingState" <> 'RECOGNISED'
              AND EXISTS (SELECT 1 FROM "AuditLog" a WHERE a."action" = ${SETTLE_BLOCKED_ACTION} AND a."tenantId" = b."tenantId" AND a."targetId" = b."id"))
            OR (b."status" IN ('TRAVELLED', 'NO_SHOW') AND b."accountingState" = 'RECOGNISED'
              AND EXISTS (SELECT 1 FROM "AgentCommission" m WHERE m."tenantId" = b."tenantId" AND m."bookingKind" = 'TRIP' AND m."bookingId" = b."id" AND m."status" = 'PENDING')) THEN 'NEEDS_REVIEW'
          WHEN b."status" = 'TRAVELLED' AND b."collectMode" <> 'AGENT'
            AND EXISTS (SELECT 1 FROM "TripPaymentDue" q WHERE q."bookingId" = b."id" AND q."tenantId" = b."tenantId" AND q."status" = ANY(${OPEN_DUE}::text[])) THEN 'OWED_AFTER_TRAVEL'
          WHEN b."status" = 'NO_SHOW' AND b."accountingState" = 'RECOGNISED' AND (
            (b."collectMode" = 'AGENT' AND COALESCE((b."policySnapshot"->'totals'->>'passThroughSatang')::bigint, 0) > 0)
            OR (b."collectMode" <> 'AGENT' AND (SELECT COALESCE(sum(CASE WHEN e."kind" = 'RECEIVED' THEN e."passThroughSatang" WHEN e."kind" = 'REFUNDED' THEN -e."passThroughSatang" ELSE 0 END), 0)
              FROM "TripMoneyEvent" e WHERE e."bookingId" = b."id" AND e."tenantId" = b."tenantId") > 0)) THEN 'PASS_THROUGH_TO_RETURN'
          ELSE NULL
        END AS "reason"
      FROM "TripDepartureClose" c JOIN "TripBooking" b ON b."departureId" = c."departureId" AND b."tenantId" = c."tenantId" AND b."unitId" = ${g.unitId}
      WHERE c."tenantId" = ${g.tenantId} AND c."unitId" = ${g.unitId} AND b."status" IN ('CONFIRMED', 'PART_PAID', 'PAID', 'TRAVELLED', 'NO_SHOW')
    ), deps AS (
      SELECT x."departureId", max(x."closedAt") AS "closedAt" FROM x WHERE x."reason" IS NOT NULL GROUP BY x."departureId" ORDER BY 2 DESC, 1 LIMIT ${AWAIT_CAP}
    )
    SELECT x."departureId", to_char(d."localDate", 'YYYY-MM-DD') AS "localDate", d."startsAt", d."endsAt", c."closedAt", c."noShowFixUntil", x."bookingId", x."reason"
    FROM x JOIN deps ON deps."departureId" = x."departureId"
      JOIN "TripDepartureClose" c ON c."departureId" = x."departureId" AND c."tenantId" = ${g.tenantId} AND c."unitId" = ${g.unitId}
      JOIN "TripDeparture" d ON d."id" = x."departureId" AND d."tenantId" = ${g.tenantId}
    WHERE x."reason" IS NOT NULL ORDER BY c."closedAt" DESC, x."departureId", x."bookingId"`;
  for (const r of rows) add(r);
  // ค. MN-8: การจอง EXPIRED ที่คอมฯ ยังค้าง PENDING เมื่อรอบพ้น startsAt (ไม่ VOID — จ่ายช้าฟื้นได้) ⇒ ต้องดู (รอบปิดแล้วหรือยังก็ได้)
  const expired = await db.$queryRaw<BkReasonRow[]>`
    SELECT d."id" AS "departureId", to_char(d."localDate", 'YYYY-MM-DD') AS "localDate", d."startsAt", d."endsAt", c."closedAt", c."noShowFixUntil", b."id" AS "bookingId", 'NEEDS_REVIEW' AS "reason"
    FROM "TripBooking" b JOIN "TripDeparture" d ON d."id" = b."departureId" AND d."tenantId" = b."tenantId"
      LEFT JOIN "TripDepartureClose" c ON c."departureId" = d."id" AND c."tenantId" = d."tenantId"
    WHERE b."tenantId" = ${g.tenantId} AND b."unitId" = ${g.unitId} AND b."status" = 'EXPIRED' AND d."startsAt" <= ${iso}::timestamp
      AND EXISTS (SELECT 1 FROM "AgentCommission" m WHERE m."tenantId" = b."tenantId" AND m."bookingKind" = 'TRIP' AND m."bookingId" = b."id" AND m."status" = 'PENDING')
    ORDER BY d."startsAt" DESC, d."id", b."id" LIMIT ${AWAIT_CAP * 5}`;
  for (const r of expired) add(r);
  return { ok: true, value: { items } };
}

// ═══════════════ ทางของงาน trips.autoClose (เรียกจาก trips/jobs.ts เท่านั้น) ═══════════════
export type AutoCloseOutcome = "CLOSED" | "PARTIAL_SCAN" | "OPEN_REFUND" | "NEEDS_REVIEW" | "NOT_ELIGIBLE" | "RACED";
/**
 * ปิดเองหนึ่งรอบ (X17 ผ่านแล้ว — ผู้เรียกตัดสินเวลา): ผู้กระทำ SYSTEM · รอบไม่มีเหตุการณ์เช็กอินที่มีผล (APPLIED · MJ-2) ⇒ ทุกการจองเดินทาง ·
 * มีเช็กอินแต่บางการจอง 0 คน ⇒ ไม่ปิด (SYSTEM ทำ NO_SHOW ไม่ได้ · state.ts) · มีคำขอคืนเงินเปิด ⇒ ไม่ปิด · ข้อมูลราคาอ่านไม่ได้ ⇒ ยังปิด (MN-1 · การจองนั้นต้องดู) ·
 * หน่วยที่ปิดใช้ ⇒ ไม่ปิดเอง (MN-7 · สรุปไม่มา/คอมฯ ยกเลิกยังทำต่อ) · ชนคนกด ⇒ RACED (แถวปิด unique)
 */
export async function autoCloseDepartureForJob(tenantId: string, unitId: string, departureId: string, now: Date): Promise<AutoCloseOutcome> {
  const g = await systemGate(tenantId, unitId);
  if (!g) return "NOT_ELIGIBLE";
  const unit = await tenantDb({ tenantId }).businessUnit.findFirst({ where: { id: unitId }, select: { status: true } });
  if (unit?.status !== "ACTIVE") return "NOT_ELIGIBLE";
  const u = unitOf(g, { kind: "SYSTEM" });
  const db = tenantDb({ tenantId, unitId }) as unknown as Tx;
  const dep = await readDeparture(db, g, departureId);
  if (!dep || dep.status === "CANCELLED" || dep.cancelKind !== null || now.getTime() < new Date(dep.endsAt).getTime()) return "NOT_ELIGIBLE";
  if (await closeRowOf(db, g, departureId)) return "RACED";
  const [sold, hasEvents] = await Promise.all([soldOf(db, g, departureId, false), hasCheckinEventsOf(db, tenantId, departureId)]);
  if (!sold.length) return "NOT_ELIGIBLE";
  const plan = planOf(departureId, sold, !hasEvents);
  if (plan.rows.some((r) => r.outcome === "NO_SHOW")) return "PARTIAL_SCAN";
  if ((await openRefundsOf(db, g, sold.map((b) => b.id))).length) return "OPEN_REFUND";
  const fixHours = await fixHoursOf(g, now);
  const r = await txOf(u.cg, (tx) => closeCoreTx(tx, u, { departureId, planHash: plan.hash, allTravelled: !hasEvents, confirmNoShow: false, confirmEarly: false, notes: null, keyHash: sha256hex(`tripclose:auto:${departureId}`), fixHours, now }));
  if (!r.ok) {
    const reason = r.details?.reason;
    if (reason === "ALREADY_CLOSED" || reason === "PLAN_CHANGED" || r.code === "BUSY") return "RACED";
    if (reason === "OPEN_REFUND") return "OPEN_REFUND";
    if (reason === "PARTIAL_SCAN" || reason === "ALL_TRAVELLED_NOT_ALLOWED") return "PARTIAL_SCAN";
    throw new Error(`trips.autoClose: ${r.code}${typeof reason === "string" ? `:${reason}` : ""}`);
  }
  await warnSkipped(g, AUTO_CLOSE_JOB, r.value.skipped);
  return "CLOSED";
}
export type SettleOutcome = "SETTLED" | "RACED" | "SKIPPED" | "BLOCKED";
/** ตราสถานะแถวการจองของ audit "สรุปไม่มาถูกข้าม" (MN-2): version + updatedAt (ms) — ซ่อมข้อมูลแล้วขยับอย่างใดอย่างหนึ่ง ⇒ งานลองใหม่ (และเตือนใหม่ครั้งเดียว) */
const blockStampOf = (b: BRow) => ({ version: String(Number(b.version)), updatedAtMs: String(new Date(b.updatedAt).getTime()) });
/**
 * สรุปไม่มาหนึ่งการจอง (M2 M3 MINOR 4 · ทุกร้าน ไม่ขึ้นกับ X17 · M8(1)) — 2b การจอง FOR UPDATE: ยัง NO_SHOW ∧ ยังไม่ RECOGNISED ∧ พ้นช่วงแก้ที่ตรึง →
 * 2d แถว RETAINED (ตรง: ต่อใบรับ `trips-ns:<id>:<rcvId>` · เอเจนซี่เก็บ: แถวเดียว `trips-ns:<id>:agent` tender AGENCY) · งวดค้าง → CANCELLED (OQ194) ·
 * accountingState RECOGNISED → 2e คอมฯ → audit · ไม่มี event travelled · มีแถวคืนเงินอยู่ก่อน ⇒ RETAINED = ส่วนคงเหลือของใบรับหลังหักแถวคืน (X1) · ผูกแถวคืนกับใบรับไม่ได้ ⇒ ข้าม + WARN (ไม่เดา)
 * มติรอบ 6 MN-2: ข้าม ⇒ audit SETTLE_BLOCKED_ACTION (ตรา version/updatedAt ของแถว) ในธุรกรรมเดียวกัน + WARN ครั้งเดียว · งานไม่หยิบการจองที่มีตราตรงซ้ำ ·
 * รายการรอปิดขึ้น NEEDS_REVIEW
 */
export async function settleNoShowForJob(tenantId: string, unitId: string, bookingId: string, now: Date): Promise<SettleOutcome> {
  const g = await systemGate(tenantId, unitId);
  if (!g) return "SKIPPED";
  const u = unitOf(g, { kind: "SYSTEM" });
  let warn: string | null = null;
  const r = await txOf(u.cg, async (tx): Promise<{ outcome: SettleOutcome; skipped: Skipped[] }> => {
    const b = await lockBooking(tx, g, bookingId); // 2b
    if (!b || b.status !== "NO_SHOW" || b.accountingState === "RECOGNISED") return { outcome: "RACED", skipped: [] };
    const row = await closeRowOf(tx, g, b.departureId);
    if (!row) return { outcome: "RACED", skipped: [] };
    if (now.getTime() < fixUntilOf(row, b.closedOutAt).getTime()) return { outcome: "RACED", skipped: [] };
    const stamp = blockStampOf(b);
    const seen = await tx.$queryRaw<{ x: number }[]>`
      SELECT 1 AS "x" FROM "AuditLog" WHERE "action" = ${SETTLE_BLOCKED_ACTION} AND "tenantId" = ${tenantId} AND "targetId" = ${b.id}
        AND "after"->>'version' = ${stamp.version} AND "after"->>'updatedAtMs' = ${stamp.updatedAtMs} LIMIT 1`;
    if (seen.length) return { outcome: "BLOCKED", skipped: [] };
    const blocked = async (reason: string): Promise<{ outcome: SettleOutcome; skipped: Skipped[] }> => {
      warn = reason;
      await auditTx(tx, g, SETTLE_BLOCKED_ACTION, "TripBooking", b.id, { reason, departureId: b.departureId, ...stamp });
      return { outcome: "BLOCKED", skipped: [] };
    };
    const iso = now.toISOString();
    const keys: string[] = [];
    if (agentHoldsCustomerMoney(b)) {
      const rev = revenueOfSnapshot(b.policySnapshot);
      if (!rev) return blocked("SNAPSHOT_INVALID");
      const key = `trips-ns:${b.id}:agent`;
      if (await insertMoneyRowInTx(tx, g, { bookingId: b.id, kind: "RETAINED", amountSatang: rev.amountSatang, vatSatang: rev.vatSatang, tender: "AGENCY", key, refEventId: null, at: now })) keys.push(key);
    } else {
      const ev = await tx.$queryRaw<{ id: string; kind: string; amountSatang: number; vatSatang: number; passThroughSatang: number; tender: string; idempotencyKey: string }[]>`
        SELECT "id", "kind", "amountSatang", "vatSatang", "passThroughSatang", "tender", "idempotencyKey" FROM "TripMoneyEvent"
        WHERE "bookingId" = ${b.id} AND "tenantId" = ${tenantId} AND "kind" IN ('RECEIVED', 'REFUNDED', 'RETAINED') ORDER BY "createdAt", "id"`;
      if (ev.some((e) => e.kind === "RETAINED")) return blocked("RETAINED_BEFORE_SETTLE"); // ไม่เดา (กันเก็บซ้ำ)
      // ผู้คุม X1 (ใบ §3): มีแถว REFUNDED อยู่ก่อน ⇒ RETAINED ต่อใบรับ = ส่วนคงเหลือของใบรับหลังหักแถวคืนที่อ้างใบรับนั้น (remainingReceiptsOf เดียวกับ refund.ts ·
      //   คีย์ `trips-ref:<คำขอ>:<ใบรับ>` · ไม่ติดลบ — ผูกไม่ได้/ติดลบ ⇒ ข้าม REFUND_SHAPE + NEEDS_REVIEW) · ส่วนเก็บแทน/VAT หักตามแถวคืน
      const num = (e: (typeof ev)[number]) => ({ amountSatang: Number(e.amountSatang), vatSatang: Number(e.vatSatang), passThroughSatang: Number(e.passThroughSatang) });
      const left = remainingReceiptsOf(
        ev.filter((e) => e.kind === "RECEIVED").map((e) => ({ id: e.id, tender: e.tender, ...num(e) })),
        ev.filter((e) => e.kind === "REFUNDED").map((e) => ({ idempotencyKey: e.idempotencyKey, ...num(e) })),
      );
      if (!left.ok) return blocked("REFUND_SHAPE");
      for (const e of left.value) {
        const x = retainedOfReceipt({ amountSatang: e.amountSatang, vatSatang: e.vatSatang, passThroughSatang: e.passThroughSatang });
        if (!x) return blocked("RECEIPT_SHAPE");
        if (x.amountSatang === 0 && x.vatSatang === 0) continue;
        const key = `trips-ns:${b.id}:${e.id}`;
        if (await insertMoneyRowInTx(tx, g, { bookingId: b.id, kind: "RETAINED", amountSatang: x.amountSatang, vatSatang: x.vatSatang, tender: e.tender, key, refEventId: e.id, at: now })) keys.push(key);
      }
    }
    const dues = await tx.$queryRaw<{ id: string }[]>`
      UPDATE "TripPaymentDue" SET "status" = 'CANCELLED', "updatedAt" = ${iso}::timestamp
      WHERE "bookingId" = ${b.id} AND "tenantId" = ${tenantId} AND "unitId" = ${unitId} AND "status" = ANY(${OPEN_DUE}::text[]) RETURNING "id"`;
    await tx.$queryRaw`UPDATE "TripBooking" SET "accountingState" = 'RECOGNISED', "updatedAt" = ${iso}::timestamp WHERE "id" = ${b.id} AND "tenantId" = ${tenantId} AND "status" = 'NO_SHOW' RETURNING "id"`;
    const cm = await settleCommissionsInTx(tx, g, b, "NO_SHOW", now, null);
    await auditTx(tx, g, "trips.booking.no_show_settled", "TripBooking", b.id, { departureId: b.departureId, retainedKeys: keys, duesCancelled: dues.length, commissionsEarned: cm.earned, commissionsVoided: cm.voided, commissionsSkipped: cm.skipped.length });
    return { outcome: "SETTLED", skipped: cm.skipped };
  });
  if (!r.ok) throw new Error(`trips.autoClose.settle: ${r.code}`);
  if (warn) await logOps("WARN", "trips.close", `${AUTO_CLOSE_JOB}: ข้ามการสรุปไม่มา (${warn})`, { tenantId, detail: JSON.stringify({ unitId, bookingId, reason: warn }) }).catch(() => undefined);
  await warnSkipped(g, `${AUTO_CLOSE_JOB} สรุปไม่มา`, r.value.skipped);
  return r.value.outcome;
}
/**
 * M8(3) · มติรอบ 6 MJ-1: รอบใดก็ได้ที่พ้น startsAt (ร้านยกเลิกหรือไม่ · ปิดแล้วหรือยัง — รวมการจองที่ขายหลังปิดแล้วถูกยกเลิกทีหลัง) ⇒
 * ปิดเฉพาะคอมฯ PENDING ของการจองที่ยกเลิก (สูตร earnedOf เดิม · WHERE status='PENDING' · ไม่เขียนสมุดเอเจนซี่) · ไม่สร้างแถวปิด · ไม่แตะการจอง ·
 * ลำดับล็อก 1a รอบ FOR UPDATE → 2b การจองที่ยกเลิก FOR UPDATE เรียง id → อ่านยอด · คืนรายการที่ข้าม (ผู้เรียกเตือนวันละครั้ง)
 */
export async function settleCancelledDepartureForJob(tenantId: string, unitId: string, departureId: string, now: Date): Promise<{ earned: number; voided: number; skipped: Skipped[] }> {
  const g = await systemGate(tenantId, unitId);
  if (!g) return { earned: 0, voided: 0, skipped: [] };
  const u = unitOf(g, { kind: "SYSTEM" });
  const r = await txOf(u.cg, async (tx) => {
    const dep = await lockDeparture(tx, g, departureId); // 1a
    if (!dep || now.getTime() < new Date(dep.startsAt).getTime()) return { earned: 0, voided: 0, skipped: [] as Skipped[] };
    const x = await settleCancelledCommissionsInTx(tx, g, departureId, now);
    if (x.earned || x.voided) await auditTx(tx, g, "trips.departure.commissions_settled", "TripDeparture", departureId, { earned: x.earned, voided: x.voided, skipped: x.skipped.length });
    return x;
  });
  if (!r.ok) throw new Error(`trips.autoClose.cancelled: ${r.code}`);
  return r.value;
}
