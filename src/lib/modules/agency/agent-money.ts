// ─────────────────────────────────────────────────────────────
// agency/agent-money.ts — บริการเงินเอเจนซี่ฝั่งร้าน (RUN TRIPS A1.5a2 · ใบสั่ง ledger/trips-briefs/A1.5.md §1.3 §1.10 §5.4 §5.6 · มติ §13 §14)
//   สรุปเงิน · สมุด · รับเงิน/เติมกระเป๋า · ขออนุมัติคืน/ปรับ · คืนยอด · ปรับยอด · คิวเอกสารรอออก
//
// 🔴 สมุดเขียนผ่าน facade trips เท่านั้น (postAgentLedgerInTx · ตัวเขียนเดียว §5.1) · คำอนุมัติผ่าน trips (requestAgentLedgerApproval ·
//    verifyAgentLedgerApproval "ก่อนเปิด tx" · มติ §12 U-1) — ไม่มีเส้น agency→approval (Q-2) · trips ผ่าน import แบบ lazy (มติ R2)
// 🔴 ตาราง tenant ผ่าน tenantDb เท่านั้น (F5 +0) · audit USER ใน tx เดียวกับรายการ (ไม่มี reason/reference · มีแค่ id และยอด) · replay ไม่ลง audit
// 🔴 สิทธิ์ฝั่งเซิร์ฟเวอร์ทุกทางเข้า (§5.6) · ร้านอื่น/ไม่พบ/มองไม่เห็น = NOT_FOUND ข้อความเดียว · ผู้จำกัดหน่วยไม่เห็นยอดรวม (OQ113)
// 🔴 บริการไม่ throw · zod strict · รหัสใช้ AGENCY_ERROR_CODES เหตุอยู่ที่ reason (H5) · คีย์ในสมุด = st:<คีย์ผู้เรียก> (มติ §14 ข้อ 2)
// 🔴 ไม่ลงบัญชี V2 (§3) · ไม่ปล่อย event ใหม่ (§5.7)
// ─────────────────────────────────────────────────────────────
import type { z } from "zod";
import type { Prisma } from "@prisma/client";
import { tenantDb } from "@/lib/core/db";
import { logOps } from "@/lib/core/ops";
import { evaluate, type MembershipCtx } from "@/lib/core/rbac";
import { resolveSettings } from "@/lib/core/settings";
import { AGENCY_ID_RE, agencyFail, isPgRetryable, pgErrorCode, type AgencyErrorCode, type AgencyFail } from "./accounts-core";
import {
  AGENT_MONEY_PERMS,
  AGENT_MONEY_REASON_MESSAGES,
  AGENT_MONEY_SCHEMAS as SCH,
  MONEY_SETTING_KEYS,
  creditLeftOf,
  moneyInstantOf,
  moneyPolicyOf,
  moneyWarningsOf,
  shopLedgerKey,
  type AgentMoneyWarning,
  type MoneyPolicy,
} from "./agent-money-core";
import type { AgentLedgerRow, ApprovalProof, LedgerGuard, PendingLedgerDoc } from "@/lib/modules/trips";

type Tx = Prisma.TransactionClient;
type Db = ReturnType<typeof tenantDb>;
type TripsMod = typeof import("@/lib/modules/trips");
export type MoneyCtx = { tenantId: string; actorUserId: string };
/** จุดต่อของข้อสอบเท่านั้น (นาฬิกา) */
export type MoneyOpts = { now?: Date };
export type MoneyWriteResult = { entryId: string; seq: number; balanceSatang: number; replayed: boolean; warnings: string[] };
export type AgentMoneySummaryDTO = MoneyPolicy & {
  balanceSatang: number | null; creditLeftSatang: number | null; overdue: boolean | null; pendingDocs: number; warnings: (AgentMoneyWarning | "POLICY_VARIES_BY_UNIT")[]; source: Record<string, string>;
};

const TX_OPTS = { maxWait: 10_000, timeout: 30_000 } as const;
const RUN_TX_TRIES = 3;
const trips = (): Promise<TripsMod> => import("@/lib/modules/trips");
const isRec = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const nowOf = (o?: MoneyOpts): Date => (o?.now instanceof Date && Number.isFinite(o.now.getTime()) ? o.now : new Date());
class Abort extends Error {
  constructor(readonly fail: AgencyFail) {
    super(fail.code);
  }
}
function stop(code: AgencyErrorCode, reason?: string): never {
  throw new Abort(agencyFail(code, reason ? { reason } : {}));
}
function parseIn<T>(schema: z.ZodType<T>, raw: unknown): T {
  const p = schema.safeParse(isRec(raw) ? raw : undefined);
  if (!p.success) stop("VALIDATION", "BAD_INPUT");
  return p.data;
}
/** ผลพลาดของ trips → AgencyFail (H5) — OVER_BALANCE ใต้ล็อก ⇒ VALIDATION · คีย์ซ้ำ ⇒ IDEMPOTENCY_CONFLICT · อื่นที่ไม่อยู่ในรายการ ⇒ BAD_STATE reason */
function tripsFail(code: string, details?: unknown): AgencyFail {
  const r = isRec(details) && typeof details.reason === "string" ? details.reason : undefined;
  if (code === "NOT_FOUND") return agencyFail("NOT_FOUND");
  if (code === "IDEMPOTENCY_CONFLICT") return agencyFail("IDEMPOTENCY_CONFLICT");
  if (code === "FORBIDDEN" || code === "VALIDATION") return agencyFail(code, r ? { reason: r } : {});
  if (code === "STATE_CONFLICT" && r === "OVER_BALANCE") return agencyFail("VALIDATION", { reason: r });
  if (code === "BUSY" || code === "RATE_LIMITED") return agencyFail("BUSY", { reason: code });
  return agencyFail("BAD_STATE", { reason: r ?? code });
}
function unwrap<T>(r: { ok: true; value: T } | { ok: false; code: string; details?: Record<string, unknown> }): T {
  if (!r.ok) throw new Abort(tripsFail(r.code, r.details));
  return r.value;
}
const tenantOf = (ctx: unknown) => (isRec(ctx) && typeof ctx.tenantId === "string" && AGENCY_ID_RE.test(ctx.tenantId) ? ctx.tenantId : undefined);
/** มติ §15 W-5: เหตุที่มีข้อความ §5.8 ⇒ message = ข้อความของเหตุ (ไม่ใช่ข้อความต่อรหัส) */
function withText(f: AgencyFail): AgencyFail {
  const t = f.reason !== undefined ? (AGENT_MONEY_REASON_MESSAGES as Readonly<Record<string, string>>)[f.reason] : undefined;
  return t ? { ...f, message: t } : f;
}
async function safely<T>(where: string, ctx: unknown, fn: () => Promise<T>): Promise<T | AgencyFail> {
  const r = await safelyRaw(where, ctx, fn);
  return isRec(r) && r.ok === false ? withText(r as AgencyFail) : r;
}
/** ห่อบริการ: ไม่ throw · CapacityAbort ของ trips ⇒ แปลงรหัส · lock/deadlock ⇒ BUSY · อื่น ⇒ ops ERROR + BUSY */
async function safelyRaw<T>(where: string, ctx: unknown, fn: () => Promise<T>): Promise<T | AgencyFail> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof Abort) return e.fail;
    const x = e as Error & { code?: unknown; details?: unknown };
    if (e instanceof Error && e.name === "CapacityAbort") {
      if (isRec(x.details) && x.details.reason === "INTEGRITY") await logOps("ERROR", "agency.money", `สมุดเอเจนซี่ผิดปกติใน ${where}`, { tenantId: tenantOf(ctx) }).catch(() => undefined);
      return tripsFail(String(x.code), x.details);
    }
    const code = pgErrorCode(e);
    if (isPgRetryable(code) || code === "55P03" || code === "TX_TIMEOUT") return agencyFail("BUSY", { reason: "LOCK" });
    await logOps("ERROR", "agency.money", `ข้อผิดพลาดที่ไม่คาดคิดใน ${where}`, { tenantId: tenantOf(ctx), detail: JSON.stringify({ where, name: e instanceof Error ? e.name : typeof e, code }) }).catch(() => undefined);
    return agencyFail("BUSY", { reason: "UNEXPECTED" });
  }
}
async function runTx<T>(tenantId: string, fn: (tx: Tx) => Promise<T>): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await tenantDb({ tenantId }).$transaction((t) => fn(t as unknown as Tx), TX_OPTS);
    } catch (e) {
      if (!(e instanceof Abort) && !(e instanceof Error && e.name === "CapacityAbort") && isPgRetryable(pgErrorCode(e)) && attempt < RUN_TX_TRIES) continue;
      throw e;
    }
  }
}

// ═══════════════ ด่านสิทธิ์ · บัญชี · หน่วย ═══════════════
type Gate = { tenantId: string; userId: string; member: MembershipCtx; unrestricted: boolean; db: Db };
type Acc = { id: string; status: string; unitIds: string[]; tierId: string | null; payeeType: string | null };
/** สมาชิกร้าน (ยอมรับแล้ว) + สิทธิ์ตามคีย์ — ไม่ผ่าน ⇒ FORBIDDEN (ไม่มี reason) */
async function gateOf(ctx: unknown, perm: string): Promise<Gate> {
  if (!isRec(ctx) || typeof ctx.tenantId !== "string" || typeof ctx.actorUserId !== "string" || !AGENCY_ID_RE.test(ctx.tenantId) || !AGENCY_ID_RE.test(ctx.actorUserId)) stop("FORBIDDEN");
  const tenantId = ctx.tenantId as string, userId = ctx.actorUserId as string;
  const db = tenantDb({ tenantId });
  const mem = await db.membership.findFirst({ where: { tenantId, userId, acceptedAt: { not: null } }, select: { role: true, unitAccess: true, permissions: true } });
  if (!mem) stop("FORBIDDEN");
  const member: MembershipCtx = { role: mem.role, unitAccess: Array.isArray(mem.unitAccess) ? mem.unitAccess.filter((x): x is string => typeof x === "string") : [], permissions: isRec(mem.permissions) ? mem.permissions : {} };
  if (!evaluate(member, { module: "agency", action: perm })) stop("FORBIDDEN");
  return { tenantId, userId, member, unrestricted: member.role === "OWNER" || member.unitAccess.includes("*"), db };
}
const unitVisible = (g: Gate, unitId: string) => g.unrestricted || g.member.unitAccess.includes(unitId);
/** ผู้ใช้เห็นทุกหน่วยที่เอเจนซี่ขาย (OQ113) — เห็นยอดรวม/แถวไม่มีหน่วย */
const seesAll = (g: Gate, a: Acc) => g.unrestricted || (a.unitIds.length > 0 && a.unitIds.every((u) => g.member.unitAccess.includes(u)));
async function accountOf(g: Gate, id: string): Promise<Acc> {
  const a = await g.db.agentAccount.findFirst({ where: { id, tenantId: g.tenantId }, select: { id: true, status: true, unitIds: true, tierId: true, payeeType: true } });
  if (!a || !(g.unrestricted || a.unitIds.length === 0 || a.unitIds.some((u) => g.member.unitAccess.includes(u)))) return stop("NOT_FOUND");
  return { id: a.id, status: String(a.status), unitIds: a.unitIds, tierId: a.tierId, payeeType: a.payeeType === null ? null : String(a.payeeType) };
}
/** §1.3 รับ/คืน/ปรับ/ขออนุมัติ: ทุกสถานะยกเว้น INVITED/PENDING */
const activeGate = (a: Acc) => (a.status === "INVITED" || a.status === "PENDING" ? stop("BAD_STATE", "ACCOUNT_NOT_ACTIVE") : a);
/** หน่วยของรายการ: ร้านนี้ + มองเห็น (ไม่ ⇒ NOT_FOUND) · บัญชีขายหน่วยนี้ (ไม่ ⇒ VALIDATION UNIT_NOT_IN_ACCOUNT) */
async function unitOf(g: Gate, a: Acc, unitId: string): Promise<string> {
  const u = await g.db.businessUnit.findFirst({ where: { id: unitId, tenantId: g.tenantId }, select: { id: true } });
  if (!u || !unitVisible(g, unitId)) return stop("NOT_FOUND");
  if (!a.unitIds.includes(unitId)) stop("VALIDATION", "UNIT_NOT_IN_ACCOUNT");
  return unitId;
}
/** หน่วยของ ctx ชั้น trips (รายการไม่มีหน่วย) — หน่วยแรกของบัญชี หรือหน่วย TRIPS แรกของร้าน */
async function ctxUnitOf(g: Gate, a: Acc, unitId: string | null): Promise<string> {
  if (unitId) return unitId;
  if (a.unitIds[0]) return a.unitIds[0];
  const u = await g.db.businessUnit.findFirst({ where: { tenantId: g.tenantId, type: "TRIPS" }, select: { id: true }, orderBy: { id: "asc" } });
  return u?.id ?? stop("BAD_STATE", "NO_TRIPS_UNIT");
}
const tctx = (g: Gate, unitId: string, now: Date) => ({ tenantId: g.tenantId, unitId, channel: "COUNTER", actor: { kind: "STAFF" as const, userId: g.userId }, now, locale: "th" });
async function refOk(reference: string | undefined): Promise<void> {
  if (reference !== undefined && !(await trips()).agentLedgerReferenceOk(reference)) stop("VALIDATION", "REFERENCE_FORMAT");
}

// ═══════════════ เขียนสมุด (ตัวเขียนของ trips ใน tx ของบริการ + audit USER) ═══════════════
type EntryIn = Record<string, unknown> & { kind: string; amountSatang: number; unitId: string | null; idempotencyKey: string; approvalId?: string };
async function writeOne(g: Gate, a: Acc, ctxUnit: string, now: Date, action: string, entry: EntryIn, guard?: LedgerGuard, warnings: string[] = []): Promise<MoneyWriteResult> {
  const t = await trips();
  return runTx(g.tenantId, async (tx) => {
    const v = await t.postAgentLedgerInTx(tx, tctx(g, ctxUnit, now), { agentAccountId: a.id, entries: [entry] }, guard ? { guard } : undefined);
    const e = v.entries[0];
    if (!e.replayed) {
      const after: Record<string, string | number | null> = { entryId: e.id, kind: e.kind, amountSatang: e.amountSatang, seq: e.seq, unitId: entry.unitId };
      if (entry.approvalId) after.approvalId = entry.approvalId;
      await tx.auditLog.create({ data: { tenantId: g.tenantId, unitId: entry.unitId, actorType: "USER", actorId: g.userId, action, targetType: "AgentAccount", targetId: a.id, after } });
    }
    return { entryId: e.id, seq: e.seq, balanceSatang: v.balanceSatang, replayed: e.replayed, warnings };
  });
}
/** ใบพิสูจน์คำอนุมัติ — อ่านผ่าน trips "ก่อนเปิด tx" (มติ §12 U-1) */
async function proofOf(g: Gate, a: Acc, ctxUnit: string, now: Date, entry: { kind: string; amountSatang: number; unitId: string | null; approvalId: string; reasonCode: string; idempotencyKey: string }): Promise<ApprovalProof> {
  return unwrap(await (await trips()).verifyAgentLedgerApproval(tctx(g, ctxUnit, now), { agentAccountId: a.id, entry }));
}
/** นโยบายเงินตามหน่วย (มติ §15 W-3): ค่าที่มีผล ณ {หน่วย, ระดับ, เอเจนซี่} */
async function policyAt(g: Gate, a: Acc, now: Date, unitId: string): Promise<{ vals: Record<string, unknown>; source: Record<string, string> }> {
  const keys = Object.values(MONEY_SETTING_KEYS);
  const r = await resolveSettings({ tenantId: g.tenantId }, keys, { unitId, agentId: a.id, ...(a.tierId ? { agentTierId: a.tierId } : {}) }, now);
  const vals: Record<string, unknown> = {}, source: Record<string, string> = {};
  for (const k of keys) { vals[k] = r[k]?.value; source[k] = String(r[k]?.source ?? "FALLBACK"); }
  return { vals, source };
}
async function policyOf(g: Gate, a: Acc, now: Date, unitId: string): Promise<{ p: MoneyPolicy; source: Record<string, string> }> {
  const x = await policyAt(g, a, now, unitId);
  return { p: moneyPolicyOf(x.vals), source: x.source };
}
/**
 * สรุปไม่ระบุหน่วย (มติ §15 W-3): ค่าที่ทุกหน่วยของบัญชีเห็นตรงกัน ⇒ ค่านั้น · ค่าที่ต่างกันต่อหน่วย ⇒ ค่าชั้น AGENT แล้วชั้นร้าน (แถวค่าตั้งที่มีผล ณ now ·
 * ไม่มี ⇒ ค่าของหน่วยแรก) · วิธีจ่ายต่างกัน ⇒ varies (คำเตือน POLICY_VARIES_BY_UNIT)
 */
async function policyOfAccount(g: Gate, a: Acc, now: Date): Promise<{ p: MoneyPolicy; source: Record<string, string>; varies: boolean }> {
  const units = a.unitIds.length ? a.unitIds.slice(0, 50) : [await ctxUnitOf(g, a, null)];
  const per = await Promise.all(units.map((u) => policyAt(g, a, now, u)));
  const vals = { ...per[0].vals }, source = { ...per[0].source };
  const diff = Object.keys(vals).filter((k) => per.some((x) => JSON.stringify(x.vals[k]) !== JSON.stringify(vals[k])));
  if (diff.length) {
    const rows = await g.db.settingValue.findMany({ where: { tenantId: g.tenantId, key: { in: diff }, effectiveFrom: { lte: now }, OR: [{ scope: "AGENT", scopeId: a.id }, { scope: "TENANT", scopeId: g.tenantId }] }, orderBy: { effectiveFrom: "desc" }, select: { key: true, scope: true, value: true } });
    for (const k of diff) {
      const hit = rows.find((r) => r.key === k && r.scope === "AGENT") ?? rows.find((r) => r.key === k && r.scope === "TENANT");
      if (hit) { vals[k] = hit.value; source[k] = hit.scope; }
    }
  }
  return { p: moneyPolicyOf(vals), source, varies: diff.includes(MONEY_SETTING_KEYS.method) };
}

// ═══════════════ บริการ §5.4 ═══════════════
/** สรุปเงินของเอเจนซี่ (agency.ledger.view) — ผู้จำกัดหน่วยที่ไม่เห็นทุกหน่วยของบัญชี ⇒ balance/creditLeft null (OQ113 · มติ §14 ข้อ 7) */
export async function agentMoneySummary(ctx: unknown, input: unknown, opts?: MoneyOpts): Promise<({ ok: true } & AgentMoneySummaryDTO) | AgencyFail> {
  return safely("agentMoneySummary", ctx, async () => {
    const g = await gateOf(ctx, AGENT_MONEY_PERMS.view);
    const i = parseIn(SCH.summary, input);
    const a = await accountOf(g, i.agentAccountId);
    const now = nowOf(opts);
    const unit = i.unitId ? await unitOf(g, a, i.unitId) : null;
    const { p, source, varies } = unit ? { ...(await policyOf(g, a, now, unit)), varies: false } : await policyOfAccount(g, a, now);
    const all = seesAll(g, a);
    const visibleUnits = all ? undefined : a.unitIds.filter((u) => unitVisible(g, u));
    const f = unwrap(await (await trips()).agentLedgerFactsOf(tctx(g, await ctxUnitOf(g, a, unit), now), { agentAccountId: a.id, ...(visibleUnits ? { unitIds: visibleUnits } : {}) }));
    const balance = all ? f.balanceSatang : null;
    const warnings: AgentMoneySummaryDTO["warnings"] = [...moneyWarningsOf(p, balance, a.payeeType), ...(varies ? (["POLICY_VARIES_BY_UNIT"] as const) : [])];
    // มติ §15 W-4: ผู้จำกัดหน่วย ⇒ overdue null · pendingDocs เฉพาะหน่วยที่เห็น
    return { ok: true as const, ...p, balanceSatang: balance, creditLeftSatang: creditLeftOf(p, balance), overdue: all ? f.overdue : null, pendingDocs: f.pendingDocs, warnings, source };
  });
}
/** สมุดของเอเจนซี่ (agency.ledger.view) — ผู้จำกัดหน่วย ⇒ เฉพาะแถวหน่วยที่เห็น (แถวไม่มีหน่วย = เฉพาะผู้เห็นทุกหน่วย) · ไม่ส่ง reason (มติ §14 ข้อ 9) */
export async function listAgentLedger(ctx: unknown, input: unknown, opts?: MoneyOpts): Promise<{ ok: true; rows: AgentLedgerRow[]; nextBeforeSeq: number | null } | AgencyFail> {
  return safely("listAgentLedger", ctx, async () => {
    const g = await gateOf(ctx, AGENT_MONEY_PERMS.view);
    const i = parseIn(SCH.list, input);
    const a = await accountOf(g, i.agentAccountId);
    const unitIds = seesAll(g, a) ? undefined : a.unitIds.filter((u) => unitVisible(g, u));
    if (unitIds && unitIds.length === 0) return { ok: true as const, rows: [], nextBeforeSeq: null };
    const v = unwrap(await (await trips()).agentLedgerPageOf(tctx(g, await ctxUnitOf(g, a, null), nowOf(opts)), { agentAccountId: a.id, beforeSeq: i.beforeSeq, limit: i.limit ?? 50, unitIds }));
    return { ok: true as const, rows: v.rows, nextBeforeSeq: v.nextBeforeSeq };
  });
}
/** รับเงิน/เติมกระเป๋า (agency.money.receive) — PAYMENT/WALLET_TOPUP −ยอด · WALLET_TOPUP บนบัญชีที่ไม่ใช่ WALLET ⇒ ได้ + คำเตือน */
export async function recordAgentReceipt(ctx: unknown, input: unknown, opts?: MoneyOpts): Promise<({ ok: true } & MoneyWriteResult) | AgencyFail> {
  return safely("recordAgentReceipt", ctx, async () => {
    const g = await gateOf(ctx, AGENT_MONEY_PERMS.receive);
    const i = parseIn(SCH.receipt, input);
    const now = nowOf(opts);
    const at = moneyInstantOf(i.receivedAt, now) ?? stop("VALIDATION", "BAD_INPUT");
    const a = activeGate(await accountOf(g, i.agentAccountId));
    const unitId = await unitOf(g, a, i.unitId);
    await refOk(i.reference);
    const warnings = i.kind === "WALLET_TOPUP" && (await policyOf(g, a, now, unitId)).p.method !== "WALLET" ? ["WALLET_TOPUP_NOT_WALLET"] : [];
    const entry: EntryIn = { kind: i.kind, amountSatang: -i.amountSatang, unitId, tender: i.tender, receivedAt: at, idempotencyKey: shopLedgerKey(i.idempotencyKey), ...(i.reference !== undefined ? { reference: i.reference } : {}) };
    return { ok: true as const, ...(await writeOne(g, a, unitId, now, "agency.money.receipt", entry, undefined, warnings)) };
  });
}
async function requestApproval(kind: "REFUND_TO_AGENT" | "ADJUSTMENT", ctx: unknown, input: unknown, opts?: MoneyOpts): Promise<{ ok: true; requestId: string } | AgencyFail> {
  return safely(kind === "ADJUSTMENT" ? "requestAgentAdjustApproval" : "requestAgentRefundApproval", ctx, async () => {
    const g = await gateOf(ctx, kind === "ADJUSTMENT" ? AGENT_MONEY_PERMS.adjust : AGENT_MONEY_PERMS.refund);
    const i = kind === "ADJUSTMENT" ? parseIn(SCH.adjustRequest, input) : parseIn(SCH.refundRequest, input);
    const a = activeGate(await accountOf(g, i.agentAccountId));
    if (kind === "REFUND_TO_AGENT" && !seesAll(g, a)) stop("FORBIDDEN"); // มติ §15 W-2: คืนเงินเฉพาะผู้เห็นทุกหน่วยของบัญชี (OQ127)
    const unitId = i.unitId ? await unitOf(g, a, i.unitId) : seesAll(g, a) ? null : stop("FORBIDDEN");
    const now = nowOf(opts);
    const v = unwrap(await (await trips()).requestAgentLedgerApproval(tctx(g, await ctxUnitOf(g, a, unitId), now), { agentAccountId: a.id, kind, unitId, amountSatang: i.amountSatang, reasonCode: i.reasonCode, idempotencyKey: shopLedgerKey(i.idempotencyKey) }));
    return { ok: true as const, requestId: v.requestId };
  });
}
/** ขออนุมัติคืนยอด (agency.money.refund · ต้องมีหน่วย · คีย์ = คีย์ที่จะใช้ตอนบันทึก · ร้านไม่มีนโยบาย ⇒ FORBIDDEN APPROVAL_POLICY_REQUIRED) */
export const requestAgentRefundApproval = (ctx: unknown, input: unknown, opts?: MoneyOpts) => requestApproval("REFUND_TO_AGENT", ctx, input, opts);
/** ขออนุมัติปรับยอด (agency.money.adjust · ไม่มีหน่วย = ทั้งบัญชี ⇒ เฉพาะผู้เห็นทุกหน่วย) */
export const requestAgentAdjustApproval = (ctx: unknown, input: unknown, opts?: MoneyOpts) => requestApproval("ADJUSTMENT", ctx, input, opts);
/** คืนยอดให้เอเจนซี่ (agency.money.refund + คำอนุมัติ · OQ118 OQ122): REFUND_TO_AGENT +ยอด · ยอด ≤ เงินคงเหลือ ตรวจใต้ล็อกหัวสมุด (guard) ไม่งั้น VALIDATION OVER_BALANCE */
export async function refundToAgent(ctx: unknown, input: unknown, opts?: MoneyOpts): Promise<({ ok: true } & MoneyWriteResult) | AgencyFail> {
  return safely("refundToAgent", ctx, async () => {
    const g = await gateOf(ctx, AGENT_MONEY_PERMS.refund);
    const i = parseIn(SCH.refund, input);
    const now = nowOf(opts);
    const at = moneyInstantOf(i.paidAt, now) ?? stop("VALIDATION", "BAD_INPUT");
    const a = activeGate(await accountOf(g, i.agentAccountId));
    if (!seesAll(g, a)) stop("FORBIDDEN"); // มติ §15 W-2: ก่อนตรวจยอดใด ๆ (ไม่บอกใบ้ยอดรวมผ่าน OVER_BALANCE)
    const unitId = await unitOf(g, a, i.unitId);
    await refOk(i.reference);
    const key = shopLedgerKey(i.idempotencyKey);
    const approval = await proofOf(g, a, unitId, now, { kind: "REFUND_TO_AGENT", amountSatang: i.amountSatang, unitId, approvalId: i.approvalId, reasonCode: i.reasonCode, idempotencyKey: key });
    const entry: EntryIn = { kind: "REFUND_TO_AGENT", amountSatang: i.amountSatang, unitId, tender: i.tender, receivedAt: at, approvalId: i.approvalId, reasonCode: i.reasonCode, idempotencyKey: key, approval, ...(i.reference !== undefined ? { reference: i.reference } : {}) };
    const amount = BigInt(i.amountSatang);
    const guard: LedgerGuard = (before) => (amount > -before.balanceSatang ? "OVER_BALANCE" : null);
    return { ok: true as const, ...(await writeOne(g, a, unitId, now, "agency.money.refund", entry, guard)) };
  });
}
/** ปรับยอดสมุด (agency.money.adjust + คำอนุมัติ · OQ120): ADJUSTMENT ± · reason 5–120 (ไม่ลง audit) · ไม่มีหน่วย ⇒ เฉพาะผู้เห็นทุกหน่วย */
export async function adjustAgentLedger(ctx: unknown, input: unknown, opts?: MoneyOpts): Promise<({ ok: true } & MoneyWriteResult) | AgencyFail> {
  return safely("adjustAgentLedger", ctx, async () => {
    const g = await gateOf(ctx, AGENT_MONEY_PERMS.adjust);
    const i = parseIn(SCH.adjust, input);
    const now = nowOf(opts);
    const a = activeGate(await accountOf(g, i.agentAccountId));
    const unitId = i.unitId ? await unitOf(g, a, i.unitId) : seesAll(g, a) ? null : stop("FORBIDDEN");
    const ctxUnit = await ctxUnitOf(g, a, unitId);
    const key = shopLedgerKey(i.idempotencyKey);
    const approval = await proofOf(g, a, ctxUnit, now, { kind: "ADJUSTMENT", amountSatang: i.amountSatang, unitId, approvalId: i.approvalId, reasonCode: i.reasonCode, idempotencyKey: key });
    const entry: EntryIn = { kind: "ADJUSTMENT", amountSatang: i.amountSatang, unitId, approvalId: i.approvalId, reasonCode: i.reasonCode, reason: i.reason, idempotencyKey: key, approval };
    return { ok: true as const, ...(await writeOne(g, a, ctxUnit, now, "agency.money.adjust", entry)) };
  });
}
/** คิวเอกสารเงินเอเจนซี่รอออก (agency.money.receive · OQ111 ⚖️ ร้านออกเอง — ตรวจกับนักบัญชี) — ผู้จำกัดหน่วย ⇒ เฉพาะหน่วยที่เห็น */
export async function pendingAgencyMoneyDocs(ctx: unknown, input: unknown, opts?: MoneyOpts): Promise<{ ok: true; rows: (PendingLedgerDoc & { checkWithAccountant: true })[]; nextCursor: string | null } | AgencyFail> {
  return safely("pendingAgencyMoneyDocs", ctx, async () => {
    const g = await gateOf(ctx, AGENT_MONEY_PERMS.receive);
    const i = parseIn(SCH.docs, input ?? {});
    if (i.unitId && !unitVisible(g, i.unitId)) stop("NOT_FOUND");
    const unitIds = i.unitId ? [i.unitId] : g.unrestricted ? undefined : g.member.unitAccess;
    const unit = i.unitId ?? (await g.db.businessUnit.findFirst({ where: { tenantId: g.tenantId, type: "TRIPS" }, select: { id: true }, orderBy: { id: "asc" } }))?.id ?? stop("NOT_FOUND");
    const v = unwrap(await (await trips()).pendingLedgerDocsOf(tctx(g, unit, nowOf(opts)), { unitIds, cursor: i.cursor ?? null }));
    return { ok: true as const, rows: v.rows.map((r) => ({ ...r, checkWithAccountant: true as const })), nextCursor: v.nextCursor };
  });
}
