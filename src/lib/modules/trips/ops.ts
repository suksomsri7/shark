// ─────────────────────────────────────────────────────────────
// trips/ops.ts — เช็กอินหน้างาน (RUN TRIPS T1.5 รอบ a1 · ใบ ledger/trips-briefs/T1.5.md §4 + มติผู้คุม รอบ 1–3)
//   recordCheckinEvents (พนักงาน · รับเหตุการณ์จากคิวออฟไลน์ได้) · undoCheckin (ออนไลน์เท่านั้น · CAS) · loadCheckinRoster (รายชื่อของรอบ)
//   submitCrewReportStaff · latestCrewReport (บันทึกไกด์ · มติรอบ 3 D2) · แกนที่ลิงก์ทีมงาน (crew.ts) ใช้ร่วม: recordCheckinCore · buildCheckinRoster · insertCrewReport
// 🔴 ไม่มีแถวเงิน · ไม่เปลี่ยนสถานะการจอง · ไม่แตะค่าคอมฯ/สมุดเอเจนซี่ · ไม่ส่ง event (รอบ a2)
// 🔴 ลำดับล็อก (CC :496): 1a รอบ FOR SHARE (กันชนกับปิดทริปที่ถือรอบ FOR UPDATE) → 2b การจองเรียง id FOR UPDATE → INSERT เหตุการณ์ → UPDATE การจอง
// 🔴 ตารางเหตุการณ์ต่อท้ายอย่างเดียว (INSERT … ON CONFLICT DO NOTHING) · คีย์ซ้ำต่อ (ร้าน, รอบ, ผู้กระทำ) ⇒ DUPLICATE ไม่มีแถวใหม่
// 🔴 นาฬิกา = ctx.now ของเซิร์ฟเวอร์ (ฉีดได้) · deviceAt เก็บแสดงอย่างเดียว ไม่ใช้ตัดสิน · ไม่บันทึกข้อมูลบุคคลลง log/audit
// 🔴 สิทธิ์ตรวจจาก membership สดในบริการ (แบบ cancel-departure.gateAll) · หน่วย/ร้านอื่น ⇒ NOT_FOUND
// ─────────────────────────────────────────────────────────────
import { randomBytes } from "node:crypto";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { tenantDb } from "@/lib/core/db";
import { canAccessUnit, evaluate, type MembershipCtx } from "@/lib/core/rbac";
import { resolveSettings } from "@/lib/core/settings";
import { listBriefsByIds } from "@/lib/modules/party";
import { typedBookerOf } from "./booking-view-core";
import { consentNoteHasPii } from "./cancel-departure-core";
import { hhmm, normalizeTimezone, utcToLocal } from "./departures-core";
import { pickupFactsOf } from "./manifest";
import { TRIP_REFUND_OPEN_STATUSES } from "./money-core";
import {
  CHECKIN_BOOKING_STATUSES,
  CHECKIN_SEAT_KINDS,
  cleanReportText,
  decideCheckin,
  departureRefInput,
  fieldsOf,
  opsFail,
  recordCheckinInput,
  reportTooLong,
  shortNameOf,
  thaiDigitsToArabic,
  staffCrewReportInput,
  statusBlockOf,
  undoCheckinInput,
  unpaidOf,
  type CheckinEventInput,
  type CheckinReason,
  type CheckinResult,
  type OpsFail,
  type OpsLocale,
} from "./ops-core";

type Tx = Prisma.TransactionClient;
const TX_OPTS = { maxWait: 20_000, timeout: 60_000 } as const;
const LOCK_RETRIES = 3;
const ROSTER_CAP = 500;
const P_CHECKIN = "trips.ops.checkin";
const isRec = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const newId = (p: string) => `${p}${Date.now().toString(36)}${randomBytes(8).toString("hex")}`;
const ymdOf = (d: unknown): string | null => (d instanceof Date ? d.toISOString().slice(0, 10) : typeof d === "string" ? d.slice(0, 10) : null);
const OPEN_REFUND = [...TRIP_REFUND_OPEN_STATUSES] as string[];
const OK_STATUS = [...CHECKIN_BOOKING_STATUSES] as string[];
const SEAT_KINDS = [...CHECKIN_SEAT_KINDS] as string[];

// ═══════════════ ctx · ด่าน ═══════════════
/** ctx แบบ sell ctx (SN-3): { tenantId, unitId, channel, actor: { kind: "STAFF", userId }, now?, locale? } — ช่องอื่นไม่ใช้ */
const STAFF_CTX = z.object({
  tenantId: z.string().min(1).max(128),
  unitId: z.string().min(1).max(128),
  actor: z.object({ kind: z.string(), userId: z.string().min(1).max(128).optional() }),
  now: z.date().optional(),
  locale: z.enum(["th", "en"]).optional(),
});
export type OpsUnit = { tenantId: string; unitId: string; tz: string };
export type OpsStaffGate = OpsUnit & { userId: string; now: Date; locale: OpsLocale; member: MembershipCtx; can(action: string): boolean };
export type OpsOpts = { now?: Date };

/** membership สด → หน่วยของร้าน + canAccessUnit + TRIPS (ไม่ได้ ⇒ NOT_FOUND) → สิทธิ์อย่างน้อยหนึ่งตัวใน anyOf (ไม่ได้ ⇒ FORBIDDEN) */
export async function opsStaffGate(ctx: unknown, anyOf: readonly string[]): Promise<OpsStaffGate | OpsFail> {
  const p = STAFF_CTX.safeParse(ctx);
  if (!p.success) return opsFail("VALIDATION", { fields: ["ctx"] });
  const c = p.data;
  const locale: OpsLocale = c.locale ?? "th";
  const now = c.now ?? new Date();
  if (!Number.isFinite(now.getTime())) return opsFail("VALIDATION", { fields: ["ctx.now"] }, locale);
  if (c.actor.kind !== "STAFF" || !c.actor.userId) return opsFail("FORBIDDEN", undefined, locale);
  const db = tenantDb({ tenantId: c.tenantId });
  const mem = await db.membership.findFirst({ where: { tenantId: c.tenantId, userId: c.actor.userId, acceptedAt: { not: null } }, select: { role: true, unitAccess: true, permissions: true } });
  if (!mem) return opsFail("NOT_FOUND", undefined, locale);
  const member: MembershipCtx = {
    role: mem.role,
    unitAccess: Array.isArray(mem.unitAccess) ? mem.unitAccess.filter((x): x is string => typeof x === "string") : [],
    permissions: isRec(mem.permissions) ? mem.permissions : {},
  };
  const unit = await db.businessUnit.findFirst({ where: { id: c.unitId, tenantId: c.tenantId, status: "ACTIVE" }, select: { id: true, type: true, settings: true } });
  if (!unit || unit.type !== "TRIPS" || !canAccessUnit(member, unit.id)) return opsFail("NOT_FOUND", undefined, locale);
  const can = (action: string) => evaluate(member, { module: "trips", action, unitId: unit.id });
  if (!anyOf.some(can)) return opsFail("FORBIDDEN", undefined, locale);
  return { tenantId: c.tenantId, unitId: unit.id, tz: normalizeTimezone(isRec(unit.settings) ? unit.settings.timezone : null), userId: c.actor.userId, now, locale, member, can };
}
/** หน่วยของร้าน (ทางลิงก์ทีมงาน — ผู้เรียกตรวจลิงก์แล้ว) */
export async function opsUnitOf(tenantId: string, unitId: string): Promise<OpsUnit | null> {
  const u = await tenantDb({ tenantId }).businessUnit.findFirst({ where: { id: unitId, tenantId, type: "TRIPS", status: "ACTIVE" } /* MN-5 ▸ หน่วยที่ปิดใช้ ⇒ ลิงก์ใช้ไม่ได้ ◂ */, select: { id: true, settings: true } });
  return u ? { tenantId, unitId: u.id, tz: normalizeTimezone(isRec(u.settings) ? u.settings.timezone : null) } : null;
}
export const opsClient = (u: { tenantId: string; unitId: string }) => tenantDb({ tenantId: u.tenantId, unitId: u.unitId }) as unknown as Tx;

class OpsAbort extends Error {
  constructor(readonly fail: OpsFail) {
    super(fail.code);
  }
}
const pgCodeOf = (e: unknown): string => {
  if (e instanceof Prisma.PrismaClientKnownRequestError) {
    const meta = JSON.stringify(e.meta ?? {});
    if (/40P01/.test(meta)) return "40P01";
    if (/40001/.test(meta)) return "40001";
    return e.code;
  }
  return e instanceof Error && /deadlock|40P01/i.test(e.message) ? "40P01" : "";
};
/** ธุรกรรมของหน่วย · deadlock/serialization ลองใหม่ ≤ 3 · หมดเวลารอ ⇒ BUSY · OpsAbort ⇒ ผลพลาด (rollback ทั้งก้อน) */
export async function opsTx<T>(u: OpsUnit, locale: OpsLocale, fn: (tx: Tx) => Promise<T>): Promise<T | OpsFail> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await (tenantDb({ tenantId: u.tenantId, unitId: u.unitId }) as unknown as { $transaction: <R>(f: (t: Tx) => Promise<R>, o: typeof TX_OPTS) => Promise<R> }).$transaction((t) => fn(t), TX_OPTS);
    } catch (e) {
      if (e instanceof OpsAbort) return e.fail;
      const code = pgCodeOf(e);
      if ((code === "40P01" || code === "40001" || code === "P2034") && attempt < LOCK_RETRIES) continue;
      if (code === "40P01" || code === "40001" || code === "P2034" || code === "P2028") return opsFail("BUSY", undefined, locale);
      throw e;
    }
  }
}

// ═══════════════ รอบ ═══════════════
export type OpsDeparture = { id: string; productId: string; status: string; localDate: string; startsAt: Date; endsAt: Date };
export async function readOpsDeparture(db: Tx, u: { tenantId: string; unitId: string }, departureId: string): Promise<OpsDeparture | null> {
  const rows = await db.$queryRaw<{ id: string; productId: string; status: string; localDate: Date; startsAt: Date; endsAt: Date }[]>`
    SELECT "id", "productId", "status", "localDate", "startsAt", "endsAt" FROM "TripDeparture" WHERE "id" = ${departureId} AND "tenantId" = ${u.tenantId} AND "unitId" = ${u.unitId}`;
  const r = rows[0];
  return r ? { id: r.id, productId: r.productId, status: r.status, localDate: ymdOf(r.localDate) ?? "", startsAt: r.startsAt, endsAt: r.endsAt } : null;
}
async function closedAtOf(db: Tx, tenantId: string, departureId: string): Promise<Date | null> {
  const rows = await db.$queryRaw<{ closedAt: Date }[]>`SELECT "closedAt" FROM "TripDepartureClose" WHERE "tenantId" = ${tenantId} AND "departureId" = ${departureId} LIMIT 1`;
  return rows[0]?.closedAt ?? null;
}

// ═══════════════ แกนเช็กอิน (ใช้ร่วมพนักงาน/ลิงก์ทีมงาน) ═══════════════
export type CheckinActor = { kind: "STAFF"; userId: string } | { kind: "CREW_LINK"; crewLinkId: string };
export type CheckinItemResult = {
  eventKey: string;
  result: CheckinResult;
  reason?: CheckinReason;
  bookingId?: string;
  checkedInPax?: number;
  checkinEpoch?: number;
  /** ป้ายค้างชำระ (boolean เท่านั้น · เอเจนซี่เก็บเงิน ⇒ false) */
  unpaid?: boolean;
  /** เฉพาะพนักงาน + WRONG_DEPARTURE: วันเดินทางของการจองนั้น */
  travelDate?: string;
  /** เฉพาะ DUPLICATE: ผลของครั้งแรก */
  originalResult?: CheckinResult;
};
export type CheckinBatchValue = { results: CheckinItemResult[]; departureClosed: string | null };
/** ตัวตรวจ QR ของ platform (verifyBookVoucherQr ผูกร้าน) — คืนรหัสการจอง | null (ปลอม/ร้านอื่น) */
export type QrResolver = (qr: string) => string | null;
type LockedBooking = {
  id: string;
  status: string;
  departureId: string;
  checkedInPax: number;
  checkinEpoch: number;
  checkinAt: Date | null;
  collectMode: string;
  grossSatang: number;
  discountSatang: number;
  agentDiscountSatang: number;
  paidSatang: number;
};
const actorRefOf = (a: CheckinActor) => (a.kind === "STAFF" ? a.userId : a.crewLinkId);

/**
 * รับชุดเหตุการณ์ CHECKIN ของรอบเดียว (ผ่านรูปแล้ว) — ผลต่อเหตุการณ์ตามลำดับที่ส่ง · ทุกเหตุการณ์ถูกจด ยกเว้น DUPLICATE
 * audience "CREW" ⇒ การจองนอกรอบ = NOT_THIS_TRIP (ไม่บอกวันที่ · MINOR 9) · "STAFF" ⇒ WRONG_DEPARTURE + travelDate
 */
export async function recordCheckinCore(
  u: OpsUnit,
  dep: OpsDeparture,
  actor: CheckinActor,
  audience: "STAFF" | "CREW",
  events: readonly CheckinEventInput[],
  now: Date,
  locale: OpsLocale,
  resolveQr?: QrResolver,
): Promise<CheckinBatchValue | OpsFail> {
  const db = opsClient(u);
  const actorRef = actorRefOf(actor);
  // ── นอก tx: ระบุการจองของแต่ละเหตุการณ์ (QR → รหัส) · อ่านไม่ล็อกเพื่อจัดกลุ่มเท่านั้น (ตัดสินจริงใต้ล็อก) ──
  type Target = { kind: "BOOKING"; id: string } | { kind: "CODE"; code: string } | { kind: "REJECT"; reason: CheckinReason };
  const targets: Target[] = events.map((e) => {
    if (e.bookingId !== undefined) return { kind: "BOOKING", id: e.bookingId };
    if (!resolveQr) return { kind: "REJECT", reason: "QR_NOT_SUPPORTED" };
    const code = resolveQr(e.qr ?? "");
    return code ? { kind: "CODE", code } : { kind: "REJECT", reason: "INVALID_QR" };
  });
  const ids = [...new Set(targets.flatMap((t) => (t.kind === "BOOKING" ? [t.id] : [])))];
  const codes = [...new Set(targets.flatMap((t) => (t.kind === "CODE" ? [t.code] : [])))];
  type Found = { id: string; code: string; unitId: string; departureId: string; travelDate: Date };
  const found: Found[] =
    ids.length || codes.length
      ? await db.$queryRaw<Found[]>`
          SELECT "id", "code", "unitId", "departureId", "travelDate" FROM "TripBooking"
          WHERE "tenantId" = ${u.tenantId} AND ("id" = ANY(${ids}::text[]) OR "code" = ANY(${codes}::text[]))`
      : [];
  const byId = new Map(found.map((f) => [f.id, f]));
  const byCode = new Map(found.map((f) => [f.code, f]));
  const targetOf = (t: Target): Found | null => (t.kind === "BOOKING" ? (byId.get(t.id) ?? null) : t.kind === "CODE" ? (byCode.get(t.code) ?? null) : null);
  const candidates = [...new Set(targets.map(targetOf).filter((f): f is Found => f !== null && f.unitId === u.unitId && f.departureId === dep.id).map((f) => f.id))].sort();

  return opsTx(u, locale, async (tx) => {
    // 1a รอบ (FOR SHARE: ไม่กันเช็กอินด้วยกัน · รอปิดทริป/ยกเลิกรอบที่ถือ FOR UPDATE)
    const depRows = await tx.$queryRaw<{ status: string }[]>`
      SELECT "status" FROM "TripDeparture" WHERE "id" = ${dep.id} AND "tenantId" = ${u.tenantId} AND "unitId" = ${u.unitId} FOR SHARE`;
    const depStatus = depRows[0]?.status;
    if (!depStatus) throw new OpsAbort(opsFail("NOT_FOUND", undefined, locale));
    const closedAt = await closedAtOf(tx, u.tenantId, dep.id);
    // 2b การจองเรียง id
    const locked = candidates.length
      ? await tx.$queryRaw<LockedBooking[]>`
          SELECT "id", "status", "departureId", "checkedInPax", "checkinEpoch", "checkinAt", "collectMode", "grossSatang", "discountSatang", "agentDiscountSatang", "paidSatang"
          FROM "TripBooking" WHERE "id" = ANY(${candidates}::text[]) AND "tenantId" = ${u.tenantId} AND "unitId" = ${u.unitId} ORDER BY "id" FOR UPDATE`
      : [];
    const state = new Map(locked.map((b) => [b.id, { ...b }]));
    const seatRows = candidates.length
      ? await tx.$queryRaw<{ bookingId: string; seats: number }[]>`
          SELECT "bookingId", COALESCE(sum("qty"), 0)::int AS "seats" FROM "TripBookingItem"
          WHERE "tenantId" = ${u.tenantId} AND "bookingId" = ANY(${candidates}::text[]) AND "active" = true AND "kind" = ANY(${SEAT_KINDS}::text[]) GROUP BY "bookingId"`
      : [];
    const seats = new Map(seatRows.map((r) => [r.bookingId, Number(r.seats)]));
    const refundRows = candidates.length
      ? await tx.$queryRaw<{ bookingId: string }[]>`
          SELECT DISTINCT "bookingId" FROM "TripRefundRequest" WHERE "tenantId" = ${u.tenantId} AND "bookingId" = ANY(${candidates}::text[]) AND "status" = ANY(${OPEN_REFUND}::text[])`
      : [];
    const refundOpen = new Set(refundRows.map((r) => r.bookingId));
    const changed = new Set<string>();
    const results: CheckinItemResult[] = [];
    const firstAt = new Map<string, Date>();

    for (let i = 0; i < events.length; i++) {
      const e = events[i] as CheckinEventInput;
      const t = targets[i] as Target;
      const f = targetOf(t);
      const b = f && f.unitId === u.unitId ? state.get(f.id) : undefined;
      let item: CheckinItemResult;
      let rowBookingId: string | null = null;
      let decided: { result: Exclude<CheckinResult, "DUPLICATE">; reason: CheckinReason | null; next: number } | null = null;
      if (t.kind === "REJECT") item = { eventKey: e.eventKey, result: "REJECTED", reason: t.reason };
      else if (!f || f.unitId !== u.unitId) item = { eventKey: e.eventKey, result: "REJECTED", reason: "BOOKING_NOT_FOUND" };
      else if (!b || b.departureId !== dep.id) {
        item =
          audience === "STAFF"
            ? { eventKey: e.eventKey, result: "REJECTED", reason: "WRONG_DEPARTURE", travelDate: ymdOf(f.travelDate) ?? undefined }
            : { eventKey: e.eventKey, result: "REJECTED", reason: "NOT_THIS_TRIP" };
      } else {
        rowBookingId = b.id;
        decided = decideCheckin(
          { status: b.status, seats: seats.get(b.id) ?? 0, checkedInPax: b.checkedInPax, checkinEpoch: b.checkinEpoch, refundOpen: refundOpen.has(b.id), departureCancelled: depStatus === "CANCELLED", departureClosed: closedAt !== null },
          { paxCount: e.paxCount, epoch: e.epoch },
        );
        item = { eventKey: e.eventKey, result: decided.result, ...(decided.reason ? { reason: decided.reason } : {}), bookingId: b.id };
      }
      const rowId = newId("ce");
      const inserted = await tx.$queryRaw<{ id: string }[]>`
        INSERT INTO "TripCheckinEvent" ("id", "tenantId", "unitId", "departureId", "bookingId", "kind", "paxCount", "epoch", "deviceId", "deviceAt", "receivedAt", "actorKind", "actorRef", "eventKey", "result", "reason")
        VALUES (${rowId}, ${u.tenantId}, ${u.unitId}, ${dep.id}, ${rowBookingId}, 'CHECKIN', ${e.paxCount}, ${e.epoch}, ${e.deviceId}, ${e.deviceAt ? new Date(e.deviceAt) : null}, ${now},
                ${actor.kind}, ${actorRef}, ${e.eventKey}, ${item.result}, ${item.reason ?? null})
        ON CONFLICT ("tenantId", "departureId", "actorRef", "eventKey") DO NOTHING RETURNING "id"`;
      if (!inserted.length) {
        const orig = (
          await tx.$queryRaw<{ result: CheckinResult; bookingId: string | null }[]>`
            SELECT "result", "bookingId" FROM "TripCheckinEvent" WHERE "tenantId" = ${u.tenantId} AND "departureId" = ${dep.id} AND "actorRef" = ${actorRef} AND "eventKey" = ${e.eventKey} LIMIT 1`
        )[0];
        const ob = orig?.bookingId ? state.get(orig.bookingId) : undefined;
        results.push({
          eventKey: e.eventKey,
          result: "DUPLICATE",
          ...(orig ? { originalResult: orig.result } : {}),
          ...(orig?.bookingId ? { bookingId: orig.bookingId } : {}),
          ...(ob ? { checkedInPax: Math.min(ob.checkedInPax, seats.get(ob.id) ?? ob.checkedInPax), checkinEpoch: ob.checkinEpoch, unpaid: unpaidOf(ob) } : {}), // MN-2 ▸ ค่าที่ส่งออกไม่เกินที่นั่ง ◂
        });
        continue;
      }
      if (b && decided) {
        if (decided.result === "APPLIED") {
          b.checkedInPax = decided.next;
          if (!b.checkinAt && !firstAt.has(b.id)) firstAt.set(b.id, now);
          changed.add(b.id);
        }
        item.checkedInPax = Math.min(b.checkedInPax, seats.get(b.id) ?? b.checkedInPax); // MN-2 ▸ ค่าที่ส่งออกไม่เกินที่นั่ง (ฐานเก็บค่าเดิม) ◂
        item.checkinEpoch = b.checkinEpoch;
        item.unpaid = unpaidOf(b);
      }
      results.push(item);
    }
    for (const id of [...changed].sort()) {
      const b = state.get(id) as LockedBooking;
      const at = firstAt.get(id) ?? null;
      await tx.$executeRaw`
        UPDATE "TripBooking" SET "checkedInPax" = ${b.checkedInPax}, "checkinAt" = COALESCE("checkinAt", ${at}), "updatedAt" = ${now}
        WHERE "id" = ${id} AND "tenantId" = ${u.tenantId} AND "unitId" = ${u.unitId}`;
    }
    return { results, departureClosed: closedAt ? closedAt.toISOString() : null };
  });
}

// ═══════════════ ทางพนักงาน ═══════════════
/**
 * เช็กอินจากพนักงาน (SN-3 · SN-4): สิทธิ์ trips.ops.checkin · รูปผิด/> 200/มี UNDO ⇒ VALIDATION ทั้งคำขอ ไม่เขียนอะไร · รอบไม่ใช่ของหน่วย ⇒ NOT_FOUND
 * opts.resolveQr = ตัวตรวจ QR ของ platform (ไม่มี ⇒ เหตุการณ์ที่ใช้ qr ได้ REJECTED QR_NOT_SUPPORTED)
 */
export async function recordCheckinEvents(ctx: unknown, input: unknown, opts?: { resolveQr?: QrResolver }): Promise<{ ok: true; value: CheckinBatchValue } | OpsFail> {
  const g = await opsStaffGate(ctx, [P_CHECKIN]);
  if ("ok" in g) return g;
  const p = recordCheckinInput.safeParse(input);
  if (!p.success) return opsFail("VALIDATION", { fields: fieldsOf(p.error) }, g.locale);
  const dep = await readOpsDeparture(opsClient(g), g, p.data.departureId);
  if (!dep) return opsFail("NOT_FOUND", undefined, g.locale);
  const r = await recordCheckinCore(g, dep, { kind: "STAFF", userId: g.userId }, "STAFF", p.data.events, g.now, g.locale, opts?.resolveQr);
  return "ok" in r ? r : { ok: true, value: r };
}

export type UndoCheckinValue = { bookingId: string; checkedInPax: number; checkinEpoch: number; replayed: boolean };
/**
 * ยกเลิกเช็กอิน (ออนไลน์เท่านั้น · SN-5): CAS expectedCheckedInPax ไม่ตรง ⇒ STALE (+ ค่าปัจจุบัน) · paxCount ≥ ค่าปัจจุบัน ⇒ VALIDATION NOT_LOWER ·
 * สำเร็จ ⇒ แถว UNDO APPLIED + checkinEpoch +1 · คีย์เดิมของการจองเดิม ⇒ ผลเดิม (ไม่เพิ่ม epoch) · รอบปิดแล้ว ⇒ STATE_CONFLICT DEPARTURE_CLOSED
 */
export async function undoCheckin(ctx: unknown, input: unknown): Promise<{ ok: true; value: UndoCheckinValue } | OpsFail> {
  const g = await opsStaffGate(ctx, [P_CHECKIN]);
  if ("ok" in g) return g;
  const p = undoCheckinInput.safeParse(input);
  if (!p.success) return opsFail("VALIDATION", { fields: fieldsOf(p.error) }, g.locale);
  const v = p.data;
  const db = opsClient(g);
  const pre = (await db.$queryRaw<{ departureId: string }[]>`SELECT "departureId" FROM "TripBooking" WHERE "id" = ${v.bookingId} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId}`)[0];
  if (!pre) return opsFail("NOT_FOUND", undefined, g.locale);
  const L = g.locale;
  const r = await opsTx(g, L, async (tx) => {
    const depRows = await tx.$queryRaw<{ status: string }[]>`
      SELECT "status" FROM "TripDeparture" WHERE "id" = ${pre.departureId} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} FOR SHARE`;
    if (!depRows[0]) throw new OpsAbort(opsFail("NOT_FOUND", undefined, L));
    const b = (
      await tx.$queryRaw<{ id: string; status: string; departureId: string; checkedInPax: number; checkinEpoch: number }[]>`
        SELECT "id", "status", "departureId", "checkedInPax", "checkinEpoch" FROM "TripBooking"
        WHERE "id" = ${v.bookingId} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} FOR UPDATE`
    )[0];
    if (!b) throw new OpsAbort(opsFail("NOT_FOUND", undefined, L));
    if (b.departureId !== pre.departureId) throw new OpsAbort(opsFail("STATE_CONFLICT", { reason: "BOOKING_STATUS" }, L)); // ย้ายรอบระหว่างนี้
    const prior = (
      await tx.$queryRaw<{ kind: string; bookingId: string | null; result: string }[]>`
        SELECT "kind", "bookingId", "result" FROM "TripCheckinEvent" WHERE "tenantId" = ${g.tenantId} AND "departureId" = ${b.departureId} AND "actorRef" = ${g.userId} AND "eventKey" = ${v.eventKey} LIMIT 1`
    )[0];
    if (prior) {
      if (prior.kind === "UNDO" && prior.bookingId === b.id) return { bookingId: b.id, checkedInPax: b.checkedInPax, checkinEpoch: b.checkinEpoch, replayed: true };
      throw new OpsAbort(opsFail("VALIDATION", { fields: ["eventKey"], reason: "KEY_USED" }, L));
    }
    if (await closedAtOf(tx, g.tenantId, b.departureId)) throw new OpsAbort(opsFail("STATE_CONFLICT", { reason: "DEPARTURE_CLOSED" }, L));
    if (statusBlockOf(b.status) || depRows[0].status === "CANCELLED") throw new OpsAbort(opsFail("STATE_CONFLICT", { reason: "BOOKING_STATUS" }, L));
    if (b.checkedInPax !== v.expectedCheckedInPax) throw new OpsAbort(opsFail("STALE", { checkedInPax: b.checkedInPax, checkinEpoch: b.checkinEpoch }, L));
    if (v.paxCount >= b.checkedInPax) throw new OpsAbort(opsFail("VALIDATION", { fields: ["paxCount"], reason: "NOT_LOWER" }, L));
    const epoch = b.checkinEpoch + 1;
    await tx.$executeRaw`
      UPDATE "TripBooking" SET "checkedInPax" = ${v.paxCount}, "checkinEpoch" = ${epoch}, "updatedAt" = ${g.now}
      WHERE "id" = ${b.id} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "checkedInPax" = ${b.checkedInPax} AND "checkinEpoch" = ${b.checkinEpoch}`;
    await tx.$executeRaw`
      INSERT INTO "TripCheckinEvent" ("id", "tenantId", "unitId", "departureId", "bookingId", "kind", "paxCount", "epoch", "deviceId", "deviceAt", "receivedAt", "actorKind", "actorRef", "eventKey", "result", "reason")
      VALUES (${newId("ce")}, ${g.tenantId}, ${g.unitId}, ${b.departureId}, ${b.id}, 'UNDO', ${v.paxCount}, ${b.checkinEpoch}, ${v.deviceId ?? "staff"}, ${null}, ${g.now},
              'STAFF', ${g.userId}, ${v.eventKey}, 'APPLIED', ${null})`;
    return { bookingId: b.id, checkedInPax: v.paxCount, checkinEpoch: epoch, replayed: false };
  });
  return "ok" in r ? r : { ok: true, value: r };
}

// ═══════════════ รายชื่อของรอบ (มติรอบ 2 ข้อ ค ง · รอบ 3 D1 · 12b-guide §5) ═══════════════
export type CheckinRosterRow = {
  bookingId: string;
  code: string;
  /** ชื่อ + อักษรแรกของนามสกุล (ทำที่เซิร์ฟเวอร์) · ข้อมูลผู้จองถูกลบ ⇒ null */
  bookerShort: string | null;
  seats: number;
  paxTypes: { label: { th: string; en: string | null }; qty: number }[];
  checkedInPax: number;
  checkinEpoch: number;
  docsIncomplete: boolean;
  unpaid: boolean;
  /** D1: ชื่อสถานที่รับ + เวลารับ (ไม่มีหมายเหตุจุดรับ/เลขห้อง) */
  pickup: { place: string; time: string } | null;
};
export type CheckinRosterVM = {
  departure: { id: string; title: { th: string; en: string | null }; localDate: string; timeText: string; startsAt: string; endsAt: string; cancelled: boolean; closedAt: string | null };
  shopName: string;
  /** X18 (คุมได้เฉพาะจอ · มติรอบ 2 ข้อ ข) */
  offlineCheckin: boolean;
  /** D4: วันนี้ (เขตเวลาของหน่วย) ไม่ใช่วันเดินทางของรอบ ⇒ จอขึ้นแถบเตือน */
  otherDay: boolean;
  rows: CheckinRosterRow[];
  /** MN-4: รายชื่อถึงเพดาน ROSTER_CAP แล้วถูกตัด (มีการจองที่ไม่อยู่ในรายชื่อ) */
  truncated: boolean;
};
const titleOf = (v: unknown): { th: string; en: string | null } => {
  const r = isRec(v) ? v : {};
  const th = typeof r.th === "string" ? r.th : "";
  return { th, en: typeof r.en === "string" && r.en ? r.en : null };
};
/**
 * รายชื่อเช็กอินของรอบ (อ่านอย่างเดียว) — การจองที่เช็กอินได้เท่านั้น (CONFIRMED/PART_PAID/PAID ไม่มีคำขอคืนเงินเปิด)
 * onlyBookingIds = ตัดเหลือชุดนี้ (ลิงก์คนขับ: การจองบนรถของตัวเอง) · ไม่มีเบอร์/อีเมล/เลขเอกสาร/สุขภาพ/ยอดเงิน/ช่องทาง/เอเจนซี่
 */
export async function buildCheckinRoster(u: OpsUnit, dep: OpsDeparture, now: Date, o: { onlyBookingIds?: ReadonlySet<string> } = {}): Promise<CheckinRosterVM> {
  const db = opsClient(u);
  const [prodRows, tenant, closedAt, settings] = await Promise.all([
    db.$queryRaw<{ title: unknown }[]>`SELECT "title" FROM "TripProduct" WHERE "id" = ${dep.productId} AND "tenantId" = ${u.tenantId}`,
    tenantDb({ tenantId: u.tenantId }).tenant.findFirst({ where: { id: u.tenantId }, select: { name: true } }),
    closedAtOf(db, u.tenantId, dep.id),
    resolveSettings({ tenantId: u.tenantId }, ["trips.ops.offlineCheckin"], { unitId: u.unitId, productId: dep.productId, departureId: dep.id }, now),
  ]);
  type Row = { id: string; code: string; status: string; checkedInPax: number; checkinEpoch: number; bookerPartyId: string | null; piiPurgedAt: Date | null; typedBooker: unknown; collectMode: string; grossSatang: number; discountSatang: number; agentDiscountSatang: number; paidSatang: number };
  const all = await db.$queryRaw<Row[]>`
    SELECT b."id", b."code", b."status", b."checkedInPax", b."checkinEpoch", b."bookerPartyId", b."piiPurgedAt", b."policySnapshot"->'booker' AS "typedBooker",
           b."collectMode", b."grossSatang", b."discountSatang", b."agentDiscountSatang", b."paidSatang"
    FROM "TripBooking" b
    WHERE b."tenantId" = ${u.tenantId} AND b."unitId" = ${u.unitId} AND b."departureId" = ${dep.id} AND b."status" = ANY(${OK_STATUS}::text[])
      AND NOT EXISTS (SELECT 1 FROM "TripRefundRequest" r WHERE r."tenantId" = b."tenantId" AND r."bookingId" = b."id" AND r."status" = ANY(${OPEN_REFUND}::text[]))
      ${o.onlyBookingIds ? Prisma.sql`AND b."id" = ANY(${[...o.onlyBookingIds]}::text[])` : Prisma.empty}
    ORDER BY b."code", b."id" LIMIT ${ROSTER_CAP + 1}`; // MN-4 ▸ กรองคนขับก่อน LIMIT · อ่านเกิน 1 แถวเพื่อรู้ว่าถูกตัด ◂
  const truncated = all.length > ROSTER_CAP;
  const rows = truncated ? all.slice(0, ROSTER_CAP) : all;
  const ids = rows.map((r) => r.id);
  const [items, pax, pickups] = await Promise.all([
    ids.length
      ? db.$queryRaw<{ bookingId: string; paxTypeId: string | null; qty: number; label: unknown }[]>`
          SELECT i."bookingId", i."paxTypeId", sum(i."qty")::int AS "qty", t."label"
          FROM "TripBookingItem" i LEFT JOIN "TripPaxType" t ON t."id" = i."paxTypeId" AND t."tenantId" = i."tenantId"
          WHERE i."tenantId" = ${u.tenantId} AND i."bookingId" = ANY(${ids}::text[]) AND i."active" = true AND i."kind" = ANY(${SEAT_KINDS}::text[])
          GROUP BY i."bookingId", i."paxTypeId", t."label", t."sortOrder" ORDER BY i."bookingId", t."sortOrder" NULLS LAST, i."paxTypeId"`
      : Promise.resolve([]),
    ids.length
      ? db.$queryRaw<{ bookingId: string; named: number; pending: number }[]>`
          SELECT "bookingId", count(*) FILTER (WHERE btrim("fullName") <> '')::int AS "named", count(*) FILTER (WHERE "formStatus" IN ('PENDING', 'NEEDS_FIX'))::int AS "pending"
          FROM "TripPassenger" WHERE "tenantId" = ${u.tenantId} AND "bookingId" = ANY(${ids}::text[]) GROUP BY "bookingId"`
      : Promise.resolve([]),
    pickupFactsOf({ db: tenantDb({ tenantId: u.tenantId, unitId: u.unitId }), tenantId: u.tenantId, unitId: u.unitId }, dep.id),
  ]);
  const partyIds = [...new Set(rows.filter((r) => r.piiPurgedAt === null && !typedBookerOf(r.typedBooker)?.name && r.bookerPartyId).map((r) => r.bookerPartyId as string))];
  const names = new Map((partyIds.length ? await listBriefsByIds(u.tenantId, partyIds) : []).map((p) => [p.id, p.name]));
  const itemsOf = new Map<string, { label: { th: string; en: string | null }; qty: number }[]>();
  for (const it of items) {
    const list = itemsOf.get(it.bookingId) ?? [];
    list.push({ label: titleOf(it.label), qty: Number(it.qty) });
    itemsOf.set(it.bookingId, list);
  }
  const paxOf = new Map(pax.map((p) => [p.bookingId, p]));
  const local = utcToLocal(u.tz, dep.startsAt);
  const today = utcToLocal(u.tz, now).ymd;
  return {
    departure: {
      id: dep.id,
      title: titleOf(prodRows[0]?.title),
      localDate: dep.localDate,
      timeText: hhmm(local.minutes),
      startsAt: dep.startsAt.toISOString(),
      endsAt: dep.endsAt.toISOString(),
      cancelled: dep.status === "CANCELLED",
      closedAt: closedAt ? closedAt.toISOString() : null,
    },
    shopName: tenant?.name ?? "",
    offlineCheckin: settings["trips.ops.offlineCheckin"]?.value !== false,
    otherDay: today !== dep.localDate,
    truncated,
    rows: rows.map((r) => {
      const types = itemsOf.get(r.id) ?? [];
      const seats = types.reduce((s, x) => s + x.qty, 0);
      const p = paxOf.get(r.id);
      const purged = r.piiPurgedAt !== null;
      const pk = pickups.get(r.id);
      return {
        bookingId: r.id,
        code: r.code,
        bookerShort: purged ? null : shortNameOf(typedBookerOf(r.typedBooker)?.name ?? (r.bookerPartyId ? (names.get(r.bookerPartyId) ?? null) : null)),
        seats,
        paxTypes: types,
        checkedInPax: Math.min(Number(r.checkedInPax), seats), // MN-2 ◂
        checkinEpoch: Number(r.checkinEpoch),
        docsIncomplete: (p?.named ?? 0) < seats || (p?.pending ?? 0) > 0,
        unpaid: unpaidOf(r),
        pickup: pk ? { place: pk.place, time: pk.time } : null,
      };
    }),
  };
}

export type StaffRosterVM = CheckinRosterVM & { canUndo: boolean };
/** รายชื่อเช็กอินของพนักงาน (มติรอบ 2 ข้อ ค — รอบ b ใช้): สิทธิ์ trips.ops.checkin หรือ trips.departure.view · canUndo = มี trips.ops.checkin */
export async function loadCheckinRoster(ctx: unknown, input: unknown): Promise<{ ok: true; vm: StaffRosterVM } | OpsFail> {
  const g = await opsStaffGate(ctx, [P_CHECKIN, "trips.departure.view"]);
  if ("ok" in g) return g;
  const p = departureRefInput.safeParse(input);
  if (!p.success) return opsFail("VALIDATION", { fields: fieldsOf(p.error) }, g.locale);
  const dep = await readOpsDeparture(opsClient(g), g, p.data.departureId);
  if (!dep) return opsFail("NOT_FOUND", undefined, g.locale);
  const vm = await buildCheckinRoster(g, dep, g.now);
  return { ok: true, vm: { ...vm, canUndo: g.can(P_CHECKIN) } };
}

// ═══════════════ บันทึกไกด์ถึงร้าน (มติรอบ 3 D2) ═══════════════
export type CrewReportValue = { id: string; createdAt: string; bookingsCheckedIn: number; bookingsNotCheckedIn: number; paxCheckedIn: number; paxExpected: number };
export type CrewReportView = CrewReportValue & { actorKind: "STAFF" | "CREW_LINK"; incident: string | null; equipment: string | null };
/** ตรวจข้อความบันทึก: ยาวเกิน ⇒ NOTE_TOO_LONG · มีเบอร์/อีเมล ⇒ NOTE_HAS_CONTACT */
export function crewReportTexts(v: { incident?: string; equipment?: string }, locale: OpsLocale): { incident: string | null; equipment: string | null } | OpsFail {
  const incident = cleanReportText(v.incident);
  const equipment = cleanReportText(v.equipment);
  if (incident === undefined || equipment === undefined) return opsFail("VALIDATION", { fields: [incident === undefined ? "incident" : "equipment"], reason: "NOTE_TOO_LONG" }, locale);
  const pii = (t: string | null) => t !== null && consentNoteHasPii(thaiDigitsToArabic(t)); // MN-8 ▸ เลขไทยนับเป็นตัวเลข ◂
  if (pii(incident) || pii(equipment)) return opsFail("VALIDATION", { fields: [pii(incident) ? "incident" : "equipment"], reason: "NOTE_HAS_CONTACT" }, locale);
  return { incident, equipment };
}
/** เขียนบันทึก 1 แถว (ต่อท้าย · ส่งซ้ำ = แถวใหม่) · ตัวเลขมา/ไม่มาคิดจากการจองที่เช็กอินได้ ณ ตอนนี้ */
export async function insertCrewReport(u: OpsUnit, dep: OpsDeparture, actor: CheckinActor, texts: { incident: string | null; equipment: string | null }, now: Date): Promise<CrewReportValue> {
  const db = opsClient(u);
  const s = (
    await db.$queryRaw<{ inB: number; outB: number; inPax: number; expected: number }[]>`
      WITH b AS (
        SELECT b."id", b."checkedInPax",
               (SELECT COALESCE(sum(i."qty"), 0) FROM "TripBookingItem" i WHERE i."tenantId" = b."tenantId" AND i."bookingId" = b."id" AND i."active" = true AND i."kind" = ANY(${SEAT_KINDS}::text[]))::int AS "seats"
        FROM "TripBooking" b
        WHERE b."tenantId" = ${u.tenantId} AND b."unitId" = ${u.unitId} AND b."departureId" = ${dep.id} AND b."status" = ANY(${OK_STATUS}::text[])
          AND NOT EXISTS (SELECT 1 FROM "TripRefundRequest" r WHERE r."tenantId" = b."tenantId" AND r."bookingId" = b."id" AND r."status" = ANY(${OPEN_REFUND}::text[])))
      SELECT count(*) FILTER (WHERE least("checkedInPax", "seats") > 0)::int AS "inB", count(*) FILTER (WHERE least("checkedInPax", "seats") = 0)::int AS "outB",
             COALESCE(sum(least("checkedInPax", "seats")), 0)::int AS "inPax", COALESCE(sum("seats"), 0)::int AS "expected" FROM b` /* MN-2 ▸ ไม่เกินที่นั่ง ◂ */
  )[0] ?? { inB: 0, outB: 0, inPax: 0, expected: 0 };
  const id = newId("cr");
  await db.$executeRaw`
    INSERT INTO "TripCrewReport" ("id", "tenantId", "unitId", "departureId", "actorKind", "actorRef", "bookingsCheckedIn", "bookingsNotCheckedIn", "paxCheckedIn", "paxExpected", "incident", "equipment", "createdAt")
    VALUES (${id}, ${u.tenantId}, ${u.unitId}, ${dep.id}, ${actor.kind}, ${actorRefOf(actor)}, ${s.inB}, ${s.outB}, ${s.inPax}, ${s.expected}, ${texts.incident}, ${texts.equipment}, ${now})`;
  return { id, createdAt: now.toISOString(), bookingsCheckedIn: s.inB, bookingsNotCheckedIn: s.outB, paxCheckedIn: s.inPax, paxExpected: s.expected };
}
/** พนักงานส่งบันทึก (สิทธิ์ trips.ops.checkin) */
export async function submitCrewReportStaff(ctx: unknown, input: unknown): Promise<{ ok: true; value: CrewReportValue } | OpsFail> {
  const g = await opsStaffGate(ctx, [P_CHECKIN]);
  if ("ok" in g) return g;
  const p = staffCrewReportInput.safeParse(input);
  if (!p.success) return opsFail("VALIDATION", { fields: fieldsOf(p.error), ...(reportTooLong(p.error) ? { reason: "NOTE_TOO_LONG" } : {}) }, g.locale);
  const t = crewReportTexts(p.data, g.locale);
  if ("ok" in t) return t;
  const dep = await readOpsDeparture(opsClient(g), g, p.data.departureId);
  if (!dep) return opsFail("NOT_FOUND", undefined, g.locale);
  return { ok: true, value: await insertCrewReport(g, dep, { kind: "STAFF", userId: g.userId }, t, g.now) };
}
/** บันทึกล่าสุดของรอบ สำหรับร้าน (หน้าตัวอย่างก่อนปิดทริป · รอบ a2/b อ่าน) — สิทธิ์ดูรอบ/เช็กอิน/ปิดทริป */
export async function latestCrewReport(ctx: unknown, input: unknown): Promise<{ ok: true; value: CrewReportView | null } | OpsFail> {
  const g = await opsStaffGate(ctx, ["trips.departure.view", P_CHECKIN, "trips.trip.close"]);
  if ("ok" in g) return g;
  const p = departureRefInput.safeParse(input);
  if (!p.success) return opsFail("VALIDATION", { fields: fieldsOf(p.error) }, g.locale);
  const db = opsClient(g);
  const dep = await readOpsDeparture(db, g, p.data.departureId);
  if (!dep) return opsFail("NOT_FOUND", undefined, g.locale);
  const r = (
    await db.$queryRaw<{ id: string; actorKind: "STAFF" | "CREW_LINK"; bookingsCheckedIn: number; bookingsNotCheckedIn: number; paxCheckedIn: number; paxExpected: number; incident: string | null; equipment: string | null; createdAt: Date }[]>`
      SELECT "id", "actorKind", "bookingsCheckedIn", "bookingsNotCheckedIn", "paxCheckedIn", "paxExpected", "incident", "equipment", "createdAt"
      FROM "TripCrewReport" WHERE "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "departureId" = ${dep.id} ORDER BY "createdAt" DESC, "id" DESC LIMIT 1`
  )[0];
  return {
    ok: true,
    value: r
      ? { id: r.id, actorKind: r.actorKind, createdAt: r.createdAt.toISOString(), bookingsCheckedIn: r.bookingsCheckedIn, bookingsNotCheckedIn: r.bookingsNotCheckedIn, paxCheckedIn: r.paxCheckedIn, paxExpected: r.paxExpected, incident: r.incident, equipment: r.equipment }
      : null,
  };
}

/** MJ-3 มติรอบ 5: บันทึกทุกแถวของรอบ (ใหม่ → เก่า · ≤ 200) สำหรับร้าน — บันทึกที่ผู้ถือลิงก์ส่งไม่กลบของคนอื่น · สิทธิ์เดียวกับ latestCrewReport */
export async function listCrewReports(ctx: unknown, input: unknown): Promise<{ ok: true; value: { reports: (CrewReportView & { actorRef: string })[] } } | OpsFail> {
  const g = await opsStaffGate(ctx, ["trips.departure.view", P_CHECKIN, "trips.trip.close"]);
  if ("ok" in g) return g;
  const p = departureRefInput.safeParse(input);
  if (!p.success) return opsFail("VALIDATION", { fields: fieldsOf(p.error) }, g.locale);
  const db = opsClient(g);
  const dep = await readOpsDeparture(db, g, p.data.departureId);
  if (!dep) return opsFail("NOT_FOUND", undefined, g.locale);
  const rows = await db.$queryRaw<{ id: string; actorKind: "STAFF" | "CREW_LINK"; actorRef: string; bookingsCheckedIn: number; bookingsNotCheckedIn: number; paxCheckedIn: number; paxExpected: number; incident: string | null; equipment: string | null; createdAt: Date }[]>`
    SELECT "id", "actorKind", "actorRef", "bookingsCheckedIn", "bookingsNotCheckedIn", "paxCheckedIn", "paxExpected", "incident", "equipment", "createdAt"
    FROM "TripCrewReport" WHERE "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "departureId" = ${dep.id} ORDER BY "createdAt" DESC, "id" DESC LIMIT 200`;
  return {
    ok: true,
    value: {
      reports: rows.map((r) => ({ id: r.id, actorKind: r.actorKind, actorRef: r.actorRef, createdAt: r.createdAt.toISOString(), bookingsCheckedIn: r.bookingsCheckedIn, bookingsNotCheckedIn: r.bookingsNotCheckedIn, paxCheckedIn: r.paxCheckedIn, paxExpected: r.paxExpected, incident: r.incident, equipment: r.equipment })),
    },
  };
}
