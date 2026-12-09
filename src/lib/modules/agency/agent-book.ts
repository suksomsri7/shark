// ─────────────────────────────────────────────────────────────
// agency/agent-book.ts — ทางเข้าฝั่งเอเจนซี่: ยืนยันการจองจาก hold ของตัวเอง + ดูวงเงิน · RUN TRIPS A1.5a3b (ใบ "A1.5a3b — ใบสรุปปัจจุบัน" ข้อ 7 · มติ a3/a3b)
// 🔴 ส่งออกทาง agency/agent-side.ts เท่านั้น (ผู้เรียก = platform/agent-auth.ts หลัง resolve session) · ไม่อยู่บน agency/index.ts หรือ facade trips
// 🔴 R-c: prepare + confirm ในคำขอเดียว (ก้อนเตรียมไม่ออกนอกฟังก์ชัน) · R-b: แถว audit agency.booking.confirm แถวเดียว (ไฟล์นี้ · actorId = AgentAccountMember.id)
// 🔴 ด่าน: ผู้ใช้เอเจนซี่ → บัญชีที่เป็นสมาชิก active ซึ่งพบ hold → หน่วยก่อนบทบาท (หน่วยนอก unitIds = ไม่มีจริง) → บทบาท OWNER ADMIN SALES (ACCOUNTING ดูเงินได้ ยืนยันไม่ได้)
// 🔴 บริการไม่ throw (AgencyFail) · ผลไม่มีข้อมูลผู้จอง/ช่องภายในร้าน · ไม่ใช้ prisma ดิบ (tenantDb)
// ─────────────────────────────────────────────────────────────
import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { tenantDb } from "@/lib/core/db";
import { checkRateLimitDb } from "@/lib/core/rate-limit-db";
import { AGENCY_FAIL_MESSAGES, agencyFail, isPgRetryable, pgErrorCode, type AgencyErrorCode, type AgencyFail } from "./accounts-core";
import { AGENT_CHANNELS } from "./allotment-core";
import { listAgentAccountsOfUser } from "./entry";
import { accountsInScope, type PortalScope } from "./portal-core";
import { installAgencyPricingPort } from "./rates";
import { SellAbort, guarded, halt, nowOf, parseIn, trips, type Db } from "./requests";

type Tx = Prisma.TransactionClient;
export type AgentBookOpts = { now?: Date };
const SELL_ROLES: ReadonlySet<string> = new Set(["OWNER", "ADMIN", "SALES"]);
const MONEY_ROLES: ReadonlySet<string> = new Set(["OWNER", "ADMIN", "SALES", "ACCOUNTING"]);
/** rate limit ของการยืนยัน (ค่าป้องกันระบบ · ใบ §4.1) */
const CONFIRM_PER_HOUR = 120;
const RATE_WINDOW_MS = 3_600_000;
const ACTOR = z.object({ agentUserId: z.string().min(1).max(64) }).strict();
const CONFIRM = z.strictObject({
  holdId: z.string().trim().min(1).max(128),
  pax: z.array(z.strictObject({ paxTypeId: z.string().trim().min(1).max(128), qty: z.number().int().min(1).max(500) })).min(1).max(20),
  booker: z.strictObject({ name: z.string().trim().min(1).max(120), phone: z.string().trim().min(1).max(40).optional(), email: z.string().trim().max(200).optional() }),
  agentRef: z.string().trim().min(1).max(64).optional(),
  actualSaleSatang: z.number().int().min(0).max(2_147_483_647).optional(),
  expectedRemitSatang: z.number().int().min(0).max(2_147_483_647),
  idempotencyKey: z.string().regex(/^[A-Za-z0-9_:.-]{8,100}$/),
  channel: z.enum(AGENT_CHANNELS).optional(),
});
type Seat = { tenantId: string; agentAccountId: string; agentUserId: string; memberId: string; unitIds: string[] };
const memberOf = async (db: Db, tenantId: string, acc: string, user: string) =>
  db.agentAccountMember.findFirst({ where: { tenantId, agentAccountId: acc, agentUserId: user, active: true }, select: { id: true } });
/** tx ของหน่วย (TripBooking/TripHold เป็น unit-scoped บน tenantDb) · ลองใหม่เมื่อ 40001/40P01 ≤ 3 ครั้ง (แบบเดียวกับ agencyTx) */
async function unitTx<T>(tenantId: string, unitId: string, fn: (tx: Tx) => Promise<T>): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await tenantDb({ tenantId, unitId }).$transaction((t) => fn(t as unknown as Tx), { maxWait: 10_000, timeout: 30_000 });
    } catch (e) {
      if (!(e instanceof SellAbort) && !(e instanceof Error && (e.name === "CapacityAbort" || e.name === "BookingAbort")) && isPgRetryable(pgErrorCode(e)) && attempt < 3) continue;
      throw e;
    }
  }
}
const agentCtx = (s: Seat, unitId: string, now: Date, channel: string) => ({ tenantId: s.tenantId, unitId, channel, actor: { kind: "AGENT", agentAccountId: s.agentAccountId, agentUserId: s.agentUserId }, now, locale: "th" });
/**
 * ผลพลาดของแกน trips → AgencyFail ที่คงรหัสของ trips (CREDIT_LIMIT · AGENT_SUSPENDED · PRICE_CHANGED · HOLD_EXPIRED … — มติ a3b ข้อ 2 · ข้อสอบ = สัญญา)
 * ข้อความ = ข้อความไทยของเหตุ/รหัสที่ trips ส่งมา (messageTh) · NOT_FOUND/HOLD_NOT_FOUND ⇒ NOT_FOUND ข้อความเดียว
 */
export function failOfTrips(code: string, details: unknown, messageTh: unknown): AgencyFail {
  if (code === "NOT_FOUND" || code === "HOLD_NOT_FOUND") return agencyFail("NOT_FOUND");
  const reason = typeof details === "object" && details !== null && typeof (details as Record<string, unknown>).reason === "string" ? String((details as Record<string, unknown>).reason) : undefined;
  const base = (AGENCY_FAIL_MESSAGES as Readonly<Record<string, string>>)[code];
  const message = typeof messageTh === "string" && messageTh ? messageTh : (base ?? AGENCY_FAIL_MESSAGES.BAD_STATE);
  return { ok: false, code: code as AgencyErrorCode, message, ...(reason ? { reason } : {}) };
}

// ═══════════════ ยืนยันการจองของเอเจนซี่ ═══════════════
export type AgentConfirmResult = { ok: true; bookingId: string; code: string; status: "CONFIRMED" | "HOLD"; payMethod: string; remitSatang: number; creditLeftSatang: number | null; warning: string | null; holdExpiresAt: string | null; duplicated: boolean };
/** ผู้ใช้เอเจนซี่ยืนยัน hold ของบัญชีตัวเอง (CREDIT/WALLET ⇒ CONFIRMED · PAY_NOW ⇒ HOLD รอร้านรับยอดส่ง) · คีย์เดิม ⇒ ผลเดิม duplicated */
export async function confirmAgentBooking(actor: unknown, input: unknown, opts?: AgentBookOpts): Promise<AgentConfirmResult | AgencyFail> {
  return confirmImpl(actor, input, opts);
}
async function confirmImpl(actor: unknown, input: unknown, opts?: AgentBookOpts, scope?: PortalScope): Promise<AgentConfirmResult | AgencyFail> {
  return guarded("confirmAgentBooking", undefined, async () => {
    const i = parseIn(CONFIRM, input);
    const now = nowOf(opts);
    const a = ACTOR.safeParse(actor);
    if (!a.success) return halt("NOT_FOUND");
    let seat: Seat | null = null, unitId = "", suspended = false;
    for (const x of accountsInScope(await listAgentAccountsOfUser(a.data.agentUserId), scope)) {
      const db = tenantDb({ tenantId: x.tenantId });
      const h = (await db.$queryRaw<{ unitId: string }[]>`SELECT "unitId" FROM "TripHold" WHERE "tenantId" = ${x.tenantId} AND "id" = ${i.holdId} AND "agentAccountId" = ${x.agentAccountId}`)[0];
      if (!h) continue;
      const acc = await db.agentAccount.findFirst({ where: { id: x.agentAccountId, tenantId: x.tenantId }, select: { unitIds: true } });
      if (!acc || !(await trips()).agentAccountAdmits({ status: "ACTIVE", unitIds: acc.unitIds }, h.unitId)) continue; // หน่วยก่อนบทบาท
      if (!SELL_ROLES.has(x.role)) return halt("FORBIDDEN");
      const m = await memberOf(db, x.tenantId, x.agentAccountId, a.data.agentUserId);
      if (!m) return halt("NOT_FOUND");
      seat = { tenantId: x.tenantId, agentAccountId: x.agentAccountId, agentUserId: a.data.agentUserId, memberId: m.id, unitIds: acc.unitIds };
      unitId = h.unitId;
      suspended = x.status !== "ACTIVE";
      break;
    }
    if (!seat) return halt("NOT_FOUND");
    const s = seat;
    const verdict = await checkRateLimitDb(`agency:confirm:${s.tenantId}:${s.agentAccountId}`, { limit: CONFIRM_PER_HOUR, windowMs: RATE_WINDOW_MS }, now.getTime());
    if (!verdict.ok) return agencyFail("RATE_LIMITED", verdict.retryAfterSec !== undefined ? { retryAfterSec: verdict.retryAfterSec } : {});
    const { channel, ...rest } = i;
    const t = await trips();
    await installAgencyPricingPort();
    const replay = await t.agencyConfirmReplayOf(agentCtx(s, unitId, now, channel ?? "AGENT_PORTAL"), rest); // คีย์เดิม ⇒ ผลเดิม (ไม่มี audit เพิ่ม)
    if (!replay.ok) return failOfTrips(replay.code, replay.details, replay.messageTh);
    if (replay.value) { const v = replay.value; return { ok: true as const, bookingId: v.bookingId, code: v.code, status: v.status, payMethod: v.payMethod, remitSatang: v.remitSatang, creditLeftSatang: v.creditLeftSatang, warning: v.warning, holdExpiresAt: v.holdExpiresAt, duplicated: true }; }
    // r2 m-2 ▸ ด่านสถานะบัญชีหลังกันซ้ำ: ลองซ้ำหลังยืนยันสำเร็จได้ผลเดิมแม้ร้านระงับบัญชีระหว่างนั้น · ยืนยันใหม่ ⇒ AGENT_SUSPENDED (AgencyFail · ไม่เขียน) ◂
    if (suspended) return failOfTrips("AGENT_SUSPENDED", undefined, t.tripsFailTextOf("AGENT_SUSPENDED"));
    const prep = await t.prepareAgencyConfirm(agentCtx(s, unitId, now, channel ?? "AGENT_PORTAL"), rest);
    if (!prep.ok) return failOfTrips(prep.code, prep.details, prep.messageTh);
    try {
      const v = await unitTx(s.tenantId, unitId, async (tx) => {
        const r = await t.confirmAgencyHoldInTx(tx, prep.value);
        if (!r.duplicated) await auditConfirm(tx, s, unitId, i.holdId, r);
        return r;
      });
      return { ok: true as const, bookingId: v.bookingId, code: v.code, status: v.status, payMethod: v.payMethod, remitSatang: v.remitSatang, creditLeftSatang: v.creditLeftSatang, warning: v.warning, holdExpiresAt: v.holdExpiresAt, duplicated: v.duplicated };
    } catch (e) {
      if (e instanceof SellAbort) throw e;
      if (e instanceof Error && e.name === "BookingAbort" || e instanceof Error && e.name === "CapacityAbort") {
        const x = e as Error & { code?: unknown; details?: unknown; messageTh?: unknown };
        const code = String(x.code);
        return failOfTrips(code, x.details, t.tripsFailTextOf(code, x.details) || x.messageTh); // r2 m-1 ▸ ข้อความไทยของเหตุ (ไม่ใช่ BAD_STATE ทั่วไป) ◂
      }
      throw e;
    }
  });
}
/** audit แถวเดียวของการยืนยัน (R-b) — SYSTEM · actorId = AgentAccountMember.id · ไม่มีข้อมูลผู้จอง */
const auditConfirm = (tx: Tx, s: Seat, unitId: string, holdId: string, r: { bookingId: string; status: string; remitSatang: number; warning: string | null }) =>
  tx.auditLog.create({
    data: { tenantId: s.tenantId, unitId, actorType: "SYSTEM", actorId: s.memberId, action: "agency.booking.confirm", targetType: "TripBooking", targetId: r.bookingId,
      after: { bookingId: r.bookingId, holdId, status: r.status, remitSatang: r.remitSatang, warning: r.warning, actorKind: "AGENT" } },
  });

// ═══════════════ วงเงินของเอเจนซี่ ═══════════════
const MONEY_IN = z.strictObject({ agentAccountId: z.string().min(1).max(128).optional() });
export type MyMoneyResult = { ok: true; method: string; balanceSatang: number; creditLimitSatang: number; creditLeftSatang: number | null; overdue: boolean };
/** ยอด/วงเงินของบัญชีตัวเอง (OWNER ADMIN SALES ACCOUNTING) · หลายบัญชี ⇒ ต้องระบุ agentAccountId ของบัญชีที่เป็นสมาชิก active */
export async function myMoney(actor: unknown, input?: unknown, opts?: AgentBookOpts): Promise<MyMoneyResult | AgencyFail> {
  return moneyImpl(actor, input, opts);
}
async function moneyImpl(actor: unknown, input?: unknown, opts?: AgentBookOpts, scope?: PortalScope, unitHint?: string): Promise<MyMoneyResult | AgencyFail> {
  return guarded("myMoney", undefined, async () => {
    const a = ACTOR.safeParse(actor);
    if (!a.success) return halt("NOT_FOUND");
    const i = parseIn(MONEY_IN, input ?? {});
    const all = accountsInScope(await listAgentAccountsOfUser(a.data.agentUserId), scope).filter((x) => MONEY_ROLES.has(x.role));
    const pick = i.agentAccountId ? all.filter((x) => x.agentAccountId === i.agentAccountId) : all;
    if (pick.length === 0) return halt("NOT_FOUND");
    if (pick.length > 1) return halt("VALIDATION", "ACCOUNT_REQUIRED");
    const x = pick[0];
    const db = tenantDb({ tenantId: x.tenantId });
    const m = await memberOf(db, x.tenantId, x.agentAccountId, a.data.agentUserId);
    const acc = await db.agentAccount.findFirst({ where: { id: x.agentAccountId, tenantId: x.tenantId }, select: { unitIds: true } });
    if (!m || !acc) return halt("NOT_FOUND");
    if (unitHint !== undefined && !(await trips()).agentAccountAdmits({ status: "ACTIVE", unitIds: acc.unitIds }, unitHint)) return halt("NOT_FOUND"); // A2.1a m11: หน่วยของรอบที่จอง
    const unit = unitHint ?? acc.unitIds[0] ?? (await db.businessUnit.findFirst({ where: { tenantId: x.tenantId, type: "TRIPS" }, select: { id: true }, orderBy: { id: "asc" } }))?.id;
    if (!unit) return halt("NOT_FOUND");
    const s: Seat = { tenantId: x.tenantId, agentAccountId: x.agentAccountId, agentUserId: a.data.agentUserId, memberId: m.id, unitIds: acc.unitIds };
    const r = await (await trips()).agentMoneyFactsOf(agentCtx(s, unit, nowOf(opts), "AGENT_PORTAL"));
    if (!r.ok) return failOfTrips(r.code, r.details, r.messageTh);
    return { ok: true as const, method: r.value.method, balanceSatang: r.value.balanceSatang, creditLimitSatang: r.value.creditLimitSatang, creditLeftSatang: r.value.creditLeftSatang, overdue: r.value.overdue };
  });
}

// ═══════════════ TRIPS A2.1a ▸ ชุด …InScope ของพอร์ทัล (ใบ A2.1 §3 · มติ D2 · m11) ═══════════════
// 🔴 scope บังคับในชนิด · วนเฉพาะแถวของ listAgentAccountsOfUser ที่ตรงขอบเขต (hold ของร้าน/บัญชีอื่น = NOT_FOUND) · ช่องทาง AGENT_PORTAL เสมอ · ทางเดิมไม่เปลี่ยน
const hasKey = (input: unknown, k: string): boolean => typeof input === "object" && input !== null && Object.prototype.hasOwnProperty.call(input, k);
export async function confirmAgentBookingInScope(scope: PortalScope, input: unknown, opts?: AgentBookOpts): Promise<AgentConfirmResult | AgencyFail> {
  return hasKey(input, "channel") ? agencyFail("VALIDATION", { reason: "BAD_INPUT" }) : confirmImpl({ agentUserId: scope.agentUserId }, input, opts, scope);
}
/**
 * มติรอบ 3 ข้อ 3 (m1) ▸ ผลเดิมของการยืนยันคีย์เดิม (อ่านอย่างเดียว · ไม่ถือ ไม่ยืนยัน ไม่ audit) — ตะกร้า ag:<บัญชีในขอบเขต>:<คีย์> + แฮชคำขอตรงทุกช่อง ⇒ ผล duplicated ·
 * ไม่มีตะกร้า/ยังไม่มีการจอง/แฮชต่าง/อินพุตเสีย ⇒ null (ผู้เรียกไปทางปกติ) · ผู้เรียก (agent-portal) ตรวจ hold ของบัญชี + รอบก่อน (ไม่ตรวจหน่วยปัจจุบัน · มติรอบ 4)
 */
export async function confirmReplayInScope(scope: PortalScope, unitId: string, input: unknown, opts?: AgentBookOpts): Promise<AgentConfirmResult | null> {
  if (hasKey(input, "channel")) return null;
  const ctx = { tenantId: scope.tenantId, unitId, channel: "AGENT_PORTAL", actor: { kind: "AGENT", agentAccountId: scope.agentAccountId, agentUserId: scope.agentUserId }, now: nowOf(opts), locale: "th" };
  const r = await (await trips()).agencyConfirmReplayOf(ctx, input);
  if (!r.ok || !r.value) return null;
  const v = r.value;
  return { ok: true as const, bookingId: v.bookingId, code: v.code, status: v.status, payMethod: v.payMethod, remitSatang: v.remitSatang, creditLeftSatang: v.creditLeftSatang, warning: v.warning, holdExpiresAt: v.holdExpiresAt, duplicated: true };
}
/** วงเงินของบัญชีในขอบเขต · unitId (ไม่บังคับ) = หน่วยของรอบที่กำลังจอง (m11 · ต้องอยู่ใน unitIds ของบัญชี) — ไม่ส่ง = หน่วยแรกของบัญชีแบบทางเดิม */
export async function myMoneyInScope(scope: PortalScope, input?: { unitId?: string }, opts?: AgentBookOpts): Promise<MyMoneyResult | AgencyFail> {
  const unitId = typeof input === "object" && input !== null && typeof input.unitId === "string" && input.unitId.length > 0 && input.unitId.length <= 128 ? input.unitId : undefined;
  if (typeof input === "object" && input !== null && Object.keys(input).some((k) => k !== "unitId")) return agencyFail("VALIDATION", { reason: "BAD_INPUT" });
  return moneyImpl({ agentUserId: scope.agentUserId }, {}, opts, scope, unitId);
}
