// ─────────────────────────────────────────────────────────────
// agency/agent-money-statement.ts — บริการใบแจ้งยอดรายงวดของเอเจนซี่ฝั่งร้าน (RUN TRIPS A1.6a2 · ใบสั่ง ledger/trips-briefs/A1.6.md §3.2 + มติผู้คุมรอบ 5–6 · OB-1…OB-11)
//   สร้าง/ออก/ยกเลิกใบ (agency.money.statement · R11) · รายการใบ · รายละเอียดใบ · ลูกหนี้ตามอายุ (agency.ledger.view)
//
// 🔴 ใบแจ้งยอดเป็นระดับบัญชี ⇒ ทุกบริการต้องเห็นทุกหน่วยที่เอเจนซี่ขาย (seesAll · OQ113 · OQ127) ไม่งั้น NOT_FOUND ข้อความเดียวกับไม่มี (OB-5) · ตัวอ่าน/อายุกรองออกเงียบ ๆ
// 🔴 ฟังก์ชันใบแจ้งยอดของ trips เรียกได้จากไฟล์นี้และ trips/jobs.ts เท่านั้น (fitness F18.4) · trips ผ่าน import แบบ lazy (แบบ agent-money.ts)
// 🔴 ไม่เขียน audit (ชั้น trips เขียนครั้งเดียวต่อคำสั่ง · ctx STAFF userId จริง · OB-4) · ไม่มี event/คิวเอกสาร/WHT (R3 R8) · ไม่ลงบัญชี V2
// 🔴 บริการไม่ throw · zod strict · รหัส trips → agency ตาม OB-3 · ตาราง tenant ผ่าน tenantDb เท่านั้น (F5 +0)
// ─────────────────────────────────────────────────────────────
import { z } from "zod";
import { tenantDb } from "@/lib/core/db";
import { logOps } from "@/lib/core/ops";
import { evaluate, type MembershipCtx } from "@/lib/core/rbac";
import { resolveSettingsMany } from "@/lib/core/settings";
import { AGENCY_ID_RE, agencyFail, isPgRetryable, pgErrorCode, type AgencyErrorCode, type AgencyFail } from "./accounts-core";
import type { AgentAgingRow, StatementDetail, StatementListRow } from "@/lib/modules/trips";

type Db = ReturnType<typeof tenantDb>;
type TripsMod = typeof import("@/lib/modules/trips");
export type StatementCtx = { tenantId: string; actorUserId: string };
/** จุดต่อของข้อสอบเท่านั้น (นาฬิกา) */
export type StatementOpts = { now?: Date };
export const AGENT_STATEMENT_PERMS = { manage: "agency.money.statement", view: "agency.ledger.view" } as const;
const POLICY_KEYS = ["agency.money.paymentMethod", "agency.money.creditTermDays", "agency.money.statementCycle"] as const;
/** ข้อความของเหตุ (ไม่มีค่าของผู้เรียก) — เหตุของชั้น trips + REASON_PII */
const STATEMENT_REASON_MESSAGES: Readonly<Record<string, string>> = {
  PERIOD_KEY: "รหัสงวดไม่ถูกต้อง",
  PERIOD_OPEN: "งวดนี้ยังไม่ปิด สร้างใบแจ้งยอดไม่ได้",
  PERIOD_BEFORE_LAST: "งวดนี้จบก่อนใบแจ้งยอดล่าสุดของเอเจนซี่",
  NOT_CREDIT_METHOD: "เอเจนซี่นี้ไม่ได้จ่ายแบบเครดิต — ไม่มีใบแจ้งยอด",
  ACCOUNT_NOT_ACTIVE: "บัญชีเอเจนซี่ยังไม่เปิดใช้งาน",
  PREV_DRAFT: "ใบแจ้งยอดล่าสุดยังเป็นร่าง — ออกหรือยกเลิกใบร่างก่อน",
  NOT_DRAFT: "ใบแจ้งยอดนี้ไม่ใช่ร่าง",
  NOT_LATEST: "ยกเลิกได้เฉพาะใบแจ้งยอดล่าสุดของเอเจนซี่",
  HAS_PAYMENTS: "ใบแจ้งยอดนี้มีการรับชำระแล้ว — ยกเลิกไม่ได้ (ปรับยอดในงวดถัดไปแทน)",
  INTEGRITY: "ข้อมูลใบแจ้งยอดไม่ตรงกับสมุด — แจ้งผู้ดูแลระบบ",
  REASON_PII: "เหตุผลต้องไม่มีเบอร์โทร อีเมล หรือเลขบัตรประชาชน (และห้ามใส่ชื่อคน)",
};
const trips = (): Promise<TripsMod> => import("@/lib/modules/trips");
const isRec = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const nowOf = (o?: StatementOpts): Date => (o?.now instanceof Date && Number.isFinite(o.now.getTime()) ? o.now : new Date());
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
/** OB-3: STATE_CONFLICT + reason X ⇒ BAD_STATE X · STALE ⇒ STALE · VALIDATION/FORBIDDEN/NOT_FOUND คงรหัส · BUSY ⇒ BUSY */
function tripsFail(code: string, details?: unknown): AgencyFail {
  const r = isRec(details) && typeof details.reason === "string" ? details.reason : undefined;
  if (code === "NOT_FOUND") return agencyFail("NOT_FOUND");
  if (code === "FORBIDDEN" || code === "VALIDATION") return agencyFail(code, r ? { reason: r } : {});
  if (code === "STATE_CONFLICT" && r === "STALE") return agencyFail("STALE", { reason: r });
  if (code === "BUSY" || code === "RATE_LIMITED") return agencyFail("BUSY", { reason: code });
  return agencyFail("BAD_STATE", { reason: r ?? code });
}
function unwrap<T>(r: { ok: true; value: T } | { ok: false; code: string; details?: Record<string, unknown> }): T {
  if (!r.ok) throw new Abort(tripsFail(r.code, r.details));
  return r.value;
}
const tenantOf = (ctx: unknown) => (isRec(ctx) && typeof ctx.tenantId === "string" && AGENCY_ID_RE.test(ctx.tenantId) ? ctx.tenantId : undefined);
function withText(f: AgencyFail): AgencyFail {
  const t = f.reason !== undefined ? STATEMENT_REASON_MESSAGES[f.reason] : undefined;
  return t ? { ...f, message: t } : f;
}
/** ห่อบริการ: ไม่ throw · CapacityAbort ⇒ แปลงรหัส · lock/deadlock ⇒ BUSY · อื่น ⇒ ops ERROR + BUSY */
async function safely<T>(where: string, ctx: unknown, fn: () => Promise<T>): Promise<T | AgencyFail> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof Abort) return withText(e.fail);
    const x = e as Error & { code?: unknown; details?: unknown };
    if (e instanceof Error && e.name === "CapacityAbort") return withText(tripsFail(String(x.code), x.details));
    const code = pgErrorCode(e);
    if (isPgRetryable(code) || code === "55P03" || code === "TX_TIMEOUT") return agencyFail("BUSY", { reason: "LOCK" });
    await logOps("ERROR", "agency.statement", `ข้อผิดพลาดที่ไม่คาดคิดใน ${where}`, { tenantId: tenantOf(ctx), detail: JSON.stringify({ where, name: e instanceof Error ? e.name : typeof e, code }) }).catch(() => undefined);
    return agencyFail("BUSY", { reason: "UNEXPECTED" });
  }
}

// ═══════════════ ด่านสิทธิ์ · บัญชี (seesAll) ═══════════════
type Gate = { tenantId: string; userId: string; member: MembershipCtx; unrestricted: boolean; db: Db };
type Acc = { id: string; status: string; unitIds: string[]; tierId: string | null };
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
/** ผู้ใช้เห็นทุกหน่วยที่เอเจนซี่ขาย (OQ113) */
const seesAll = (g: Gate, a: { unitIds: string[] }) => g.unrestricted || (a.unitIds.length > 0 && a.unitIds.every((u) => g.member.unitAccess.includes(u)));
/** บัญชีของร้านนี้ที่ผู้ใช้เห็นทุกหน่วย — ไม่ใช่ ⇒ NOT_FOUND ข้อความเดียว (OB-5) */
async function accountOf(g: Gate, id: string): Promise<Acc> {
  const a = await g.db.agentAccount.findFirst({ where: { id, tenantId: g.tenantId }, select: { id: true, status: true, unitIds: true, tierId: true } });
  if (!a || !seesAll(g, a)) return stop("NOT_FOUND");
  return { id: a.id, status: String(a.status), unitIds: a.unitIds, tierId: a.tierId };
}
/** บัญชีของใบ (ร้านนี้) — ใบไม่มี/ร้านอื่น/บัญชีไม่เห็นทุกหน่วย ⇒ NOT_FOUND ข้อความเดียว */
async function statementAccountOf(g: Gate, statementId: string): Promise<Acc> {
  const s = await g.db.agentStatement.findFirst({ where: { id: statementId, tenantId: g.tenantId }, select: { agentAccountId: true } });
  if (!s) return stop("NOT_FOUND");
  return accountOf(g, s.agentAccountId);
}
/** หน่วยอ้างอิงของบัญชี (unitIds เรียงแล้วตัวแรก · ไม่มี ⇒ หน่วย TRIPS แรกของร้าน) — ctx ชั้น trips */
async function refUnitOf(g: Gate, a: Acc | null): Promise<string | null> {
  const ids = a ? [...a.unitIds].sort() : [];
  for (const u of ids) if (await g.db.businessUnit.findFirst({ where: { id: u, tenantId: g.tenantId }, select: { id: true } })) return u;
  return (await g.db.businessUnit.findFirst({ where: { tenantId: g.tenantId, type: "TRIPS" }, select: { id: true }, orderBy: { id: "asc" } }))?.id ?? null;
}
const tctx = (g: Gate, unitId: string, now: Date) => ({ tenantId: g.tenantId, unitId, channel: "COUNTER", actor: { kind: "STAFF" as const, userId: g.userId }, now, locale: "th" });
const unitOrStop = async (g: Gate, a: Acc | null): Promise<string> => (await refUnitOf(g, a)) ?? stop("NOT_FOUND");
/** OB-11: A11/A12/A15 ต่างกันระหว่างหน่วยที่เอเจนซี่ขาย ⇒ POLICY_VARIES_BY_UNIT (ใบใช้หน่วยอ้างอิง) */
async function policyVaries(g: Gate, a: Acc, now: Date): Promise<boolean> {
  if (a.unitIds.length < 2) return false;
  const units = [...a.unitIds].sort().slice(0, 50);
  const per = await resolveSettingsMany({ tenantId: g.tenantId }, [...POLICY_KEYS], units.map((unitId) => ({ unitId, agentId: a.id, ...(a.tierId ? { agentTierId: a.tierId } : {}) })), now);
  const sig = (r: Record<string, { value?: unknown } | undefined>) => JSON.stringify(POLICY_KEYS.map((k) => r[k]?.value ?? null));
  return per.some((r) => sig(r) !== sig(per[0]!));
}

// ═══════════════ คำขอ ═══════════════
const ID = z.string().trim().min(1).max(128);
const VERSION = z.number().int().min(0).max(2_147_483_647);
const SCH = {
  generate: z.strictObject({ agentAccountId: ID, periodKey: z.string().min(1).max(40).optional() }),
  issue: z.strictObject({ statementId: ID, expectedVersion: VERSION }),
  void: z.strictObject({ statementId: ID, expectedVersion: VERSION, reason: z.string().max(1_000) }),
  list: z.strictObject({ agentAccountId: ID.optional(), status: z.enum(["DRAFT", "ISSUED", "PARTIAL", "PAID", "VOID"]).optional(), cursor: z.string().min(1).max(128).nullable().optional(), limit: z.number().int().min(1).max(200).optional() }),
  detail: z.strictObject({ statementId: ID }),
  aging: z.strictObject({ asOf: z.union([z.string().min(1).max(40), z.date()]).optional(), agentAccountIds: z.array(ID).max(500).optional(), cursor: z.string().min(1).max(128).nullable().optional(), limit: z.number().int().min(1).max(200).optional() }),
};

// ═══════════════ สร้าง / ออก / VOID (agency.money.statement) ═══════════════
export type GenerateAgentStatementDTO = { statementId: string | null; code: string | null; created: boolean; empty: boolean; warnings: string[] };
/** สร้างใบ (ร่าง) ของงวด (ไม่ส่ง periodKey = งวดล่าสุดที่ปิดตามรอบ A15) · คำเตือน POLICY_VARIES_BY_UNIT (OB-11) */
export async function generateAgentStatement(ctx: unknown, input: unknown, opts?: StatementOpts): Promise<({ ok: true } & GenerateAgentStatementDTO) | AgencyFail> {
  return safely("generateAgentStatement", ctx, async () => {
    const g = await gateOf(ctx, AGENT_STATEMENT_PERMS.manage);
    const i = parseIn(SCH.generate, input);
    const a = await accountOf(g, i.agentAccountId);
    const now = nowOf(opts);
    const v = unwrap(await (await trips()).generateStatement(tctx(g, await unitOrStop(g, a), now), { agentAccountId: a.id, ...(i.periodKey !== undefined ? { periodKey: i.periodKey } : {}) }));
    const warnings = (await policyVaries(g, a, now)) ? ["POLICY_VARIES_BY_UNIT"] : [];
    return { ok: true as const, statementId: v.statementId, code: v.code, created: v.created, empty: v.empty, warnings };
  });
}
export type IssueAgentStatementDTO = { code: string; status: string; dueAt: Date; version: number; replayed: boolean; warnings: string[] };
/** ออกใบร่าง (CAS version · ออกซ้ำ ⇒ replayed) */
export async function issueAgentStatement(ctx: unknown, input: unknown, opts?: StatementOpts): Promise<({ ok: true } & IssueAgentStatementDTO) | AgencyFail> {
  return safely("issueAgentStatement", ctx, async () => {
    const g = await gateOf(ctx, AGENT_STATEMENT_PERMS.manage);
    const i = parseIn(SCH.issue, input);
    const a = await statementAccountOf(g, i.statementId);
    const v = unwrap(await (await trips()).issueStatement(tctx(g, await unitOrStop(g, a), nowOf(opts)), { statementId: i.statementId, expectedVersion: i.expectedVersion }));
    return { ok: true as const, code: v.code, status: v.status, dueAt: v.dueAt, version: v.version, replayed: v.replayed, warnings: v.warnings };
  });
}
/**
 * ตัวจับ PII ในข้อความเหตุ (มติรอบ 7 H4): NFKC (เต็มความกว้าง → ASCII · ＠ → @) + เลขไทย ๐–๙ → 0–9 · ตัดตัวคั่น `_ , . - ( ) / ช่องว่าง` ระหว่างตัวเลข ·
 * แล้วตรวจ: '@' · มือถือ 0[689]+8 · เบอร์บ้าน 0[2-7]+7 · +66/66 + 8–9 หลัก · เลข 13 หลัก (ชื่อคนตรวจด้วยเครื่องไม่ได้ — จอเตือน · OB-6)
 */
const PII_RES = [/(?:^|\D)0[689]\d{8}(?!\d)/, /(?:^|\D)0[2-7]\d{7}(?!\d)/, /(?:^|\D)\+?66\d{8,9}(?!\d)/, /(?:^|\D)\d{13}(?!\d)/];
export function reasonPiiFree(raw: string): boolean {
  const s = raw.normalize("NFKC").replace(/[๐-๙]/g, (c) => String(c.charCodeAt(0) - 0x0e50));
  if (s.includes("@")) return false;
  const d = s.replace(/(?<=\d)[\s_,.\-()/]+(?=[\d+])/g, "");
  return !PII_RES.some((r) => r.test(d));
}
/** เหตุ VOID (OB-6): ตัดช่องว่างแล้ว 1–120 ตัว · มีเบอร์โทร/อีเมล/เลข 13 หลัก ⇒ VALIDATION REASON_PII (ชื่อคนตรวจด้วยเครื่องไม่ได้ — จอเตือน) */
function voidReasonOf(raw: string): string {
  const r = raw.trim();
  if (r.length < 1 || r.length > 120) stop("VALIDATION", "BAD_INPUT");
  if (!reasonPiiFree(r)) stop("VALIDATION", "REASON_PII");
  return r;
}
export type VoidAgentStatementDTO = { status: "VOID"; unbound: number; replayed: boolean };
/** ยกเลิกใบล่าสุดที่ยังไม่มีเงินรับหลังปิดยอด (ร่างได้เสมอ) — ปลดแถวกลับเป็นยังไม่ออกใบ */
export async function voidAgentStatement(ctx: unknown, input: unknown, opts?: StatementOpts): Promise<({ ok: true } & VoidAgentStatementDTO) | AgencyFail> {
  return safely("voidAgentStatement", ctx, async () => {
    const g = await gateOf(ctx, AGENT_STATEMENT_PERMS.manage);
    const i = parseIn(SCH.void, input);
    const reason = voidReasonOf(i.reason);
    const a = await statementAccountOf(g, i.statementId);
    const v = unwrap(await (await trips()).voidStatement(tctx(g, await unitOrStop(g, a), nowOf(opts)), { statementId: i.statementId, expectedVersion: i.expectedVersion, reason }));
    return { ok: true as const, status: v.status, unbound: v.unbound, replayed: v.replayed };
  });
}

// ═══════════════ ตัวอ่าน (agency.ledger.view) ═══════════════
/** เอเจนซี่ของร้านที่ผู้ใช้เห็นทุกหน่วย (เรียง id) — ผู้ไม่จำกัดหน่วย + ไม่กรอง ⇒ null (ทั้งร้าน) */
async function visibleAccounts(g: Gate, ids?: string[]): Promise<Acc[]> {
  const rows = await g.db.agentAccount.findMany({ where: { tenantId: g.tenantId, ...(ids ? { id: { in: ids } } : {}) }, select: { id: true, status: true, unitIds: true, tierId: true }, orderBy: { id: "asc" } });
  return rows.filter((a) => seesAll(g, a)).map((a) => ({ id: a.id, status: String(a.status), unitIds: a.unitIds, tierId: a.tierId }));
}
/** OB-7: รายการใบ (ใหม่→เก่า · สถานะ/คงเหลือคิดตอนอ่าน) — ระบุบัญชีที่ไม่เห็น ⇒ NOT_FOUND · ไม่ระบุ ⇒ เฉพาะบัญชีที่เห็นทุกหน่วย */
export async function listAgentStatements(ctx: unknown, input: unknown, opts?: StatementOpts): Promise<{ ok: true; rows: StatementListRow[]; nextCursor: string | null } | AgencyFail> {
  return safely("listAgentStatements", ctx, async () => {
    const g = await gateOf(ctx, AGENT_STATEMENT_PERMS.view);
    const i = parseIn(SCH.list, input ?? {});
    const acc = i.agentAccountId ? await accountOf(g, i.agentAccountId) : null;
    const ids = acc ? [acc.id] : g.unrestricted ? null : (await visibleAccounts(g)).map((a) => a.id);
    const unit = await refUnitOf(g, acc);
    if (!unit || (ids && !ids.length)) return { ok: true as const, rows: [], nextCursor: null };
    const v = unwrap(await (await trips()).statementsPageOf(tctx(g, unit, nowOf(opts)), { agentAccountIds: ids, ...(i.status ? { status: i.status } : {}), cursor: i.cursor ?? null, limit: i.limit ?? 50 }));
    return { ok: true as const, rows: v.rows, nextCursor: v.nextCursor };
  });
}
/** OB-8: รายละเอียดใบ — บรรทัด · คงเหลือ/สถานะคิดตอนอ่าน · ค้างเกินกำหนด · แถวที่ผูก · เงินรับที่ผูกใบ */
export async function agentStatementDetail(ctx: unknown, input: unknown, opts?: StatementOpts): Promise<({ ok: true } & StatementDetail) | AgencyFail> {
  return safely("agentStatementDetail", ctx, async () => {
    const g = await gateOf(ctx, AGENT_STATEMENT_PERMS.view);
    const i = parseIn(SCH.detail, input);
    const a = await statementAccountOf(g, i.statementId);
    const v = unwrap(await (await trips()).statementDetailOf(tctx(g, await unitOrStop(g, a), nowOf(opts)), { statementId: i.statementId }));
    return { ok: true as const, ...v };
  });
}
export type AgencyAgingTotals = Omit<AgentAgingRow, "agentAccountId" | "oldestDueDate" | "openStatements"> & { openStatements: number; agents: number };
/**
 * OB-9 + มติรอบ 6: ลูกหนี้ตามอายุ — เฉพาะเอเจนซี่เครดิต (A11 ที่หน่วยอ้างอิง) ที่ผู้ใช้เห็นทุกหน่วย · ต่อเอเจนซี่ snapshot เดียว ·
 * totals = ยอดรวมของทั้งชุดตามตัวกรอง (ไม่ใช่เฉพาะหน้า) · แบ่งหน้าตาม id เอเจนซี่ · asOf ไม่ส่ง = เวลาปัจจุบัน
 */
export async function agencyAging(ctx: unknown, input: unknown, opts?: StatementOpts): Promise<{ ok: true; rows: AgentAgingRow[]; totals: AgencyAgingTotals; nextCursor: string | null } | AgencyFail> {
  return safely("agencyAging", ctx, async () => {
    const g = await gateOf(ctx, AGENT_STATEMENT_PERMS.view);
    const i = parseIn(SCH.aging, input ?? {});
    const now = nowOf(opts);
    const asOf = i.asOf === undefined ? now : new Date(i.asOf);
    if (!Number.isFinite(asOf.getTime())) stop("VALIDATION", "BAD_INPUT");
    const cand = await visibleAccounts(g, i.agentAccountIds);
    // มติรอบ 7 H2: หน่วยอ้างอิงของทุกบัญชีจาก findMany ครั้งเดียว (unitIds เรียงแล้วตัวแรกที่มีในร้าน · ไม่มี ⇒ หน่วย TRIPS แรกของร้าน)
    const allUnits = [...new Set(cand.flatMap((a) => a.unitIds))];
    const units = await g.db.businessUnit.findMany({ where: { tenantId: g.tenantId, OR: [{ id: { in: allUnits } }, { type: "TRIPS" }] }, select: { id: true, type: true }, orderBy: { id: "asc" } });
    const have = new Set(units.map((u) => u.id));
    const firstTrips = units.find((u) => String(u.type) === "TRIPS")?.id ?? null;
    const withUnit = cand.map((a) => ({ a, unit: [...a.unitIds].sort().find((u) => have.has(u)) ?? firstTrips })).filter((x): x is { a: Acc; unit: string } => x.unit !== null);
    const pol = await resolveSettingsMany({ tenantId: g.tenantId }, ["agency.money.paymentMethod"], withUnit.map((x) => ({ unitId: x.unit, agentId: x.a.id, ...(x.a.tierId ? { agentTierId: x.a.tierId } : {}) })), now);
    const credit = withUnit.filter((_, k) => pol[k]?.["agency.money.paymentMethod"]?.value === "CREDIT");
    const zero: AgencyAgingTotals = { billedSatang: 0, buckets: { notDue: 0, d1_30: 0, d31_60: 0, d61_90: 0, d90p: 0 }, overdueSatang: 0, unbilledSatang: 0, creditSatang: 0, balanceSatang: 0, openStatements: 0, agents: 0 };
    if (!credit.length) return { ok: true as const, rows: [], totals: zero, nextCursor: null };
    const all = unwrap(await (await trips()).agentAgingRowsOf(tctx(g, credit[0]!.unit, now), { agentAccountIds: credit.map((x) => x.a.id), asOf }));
    const totals = all.reduce<AgencyAgingTotals>((t, r) => ({
      billedSatang: t.billedSatang + r.billedSatang, overdueSatang: t.overdueSatang + r.overdueSatang, unbilledSatang: t.unbilledSatang + r.unbilledSatang, creditSatang: t.creditSatang + r.creditSatang,
      balanceSatang: t.balanceSatang + r.balanceSatang, openStatements: t.openStatements + r.openStatements, agents: t.agents + 1,
      buckets: { notDue: t.buckets.notDue + r.buckets.notDue, d1_30: t.buckets.d1_30 + r.buckets.d1_30, d31_60: t.buckets.d31_60 + r.buckets.d31_60, d61_90: t.buckets.d61_90 + r.buckets.d61_90, d90p: t.buckets.d90p + r.buckets.d90p },
    }), zero);
    const limit = i.limit ?? 50;
    const after = i.cursor ?? "";
    const rest = all.filter((r) => r.agentAccountId > after).sort((x, y) => (x.agentAccountId < y.agentAccountId ? -1 : 1));
    const page = rest.slice(0, limit);
    return { ok: true as const, rows: page, totals, nextCursor: rest.length > limit ? (page.at(-1)?.agentAccountId ?? null) : null };
  });
}

// ═══════════════ TRIPS A2.1a ▸ ใบแจ้งยอดที่เปิดอยู่ของบัญชี (การ์ด "ยอดต้องส่งร้าน · ครบ d/m" ของพอร์ทัล · ใบ A2.1 §6 · OQ-A21-9) ═══════════════
// 🔴 ผู้เรียก = agency/agent-portal.ts หลังประตูพอร์ทัล (tenantId/agentAccountId จากขอบเขต · ไม่ใช่สมาชิกร้าน) — ctx SYSTEM ของชั้น trips · อ่านอย่างเดียว · ไม่มีด่านสิทธิ์ร้านในตัว
// 🔴 ไฟล์เดียวที่ F18.4 อนุญาตให้เรียก statementsPageOf (fitness.mts F18.4)
/** complete = false ⇒ ใบเปิดเกินเพดานที่อ่าน (ยอดค้าง/วันครบกำหนดอาจไม่ครบ · m4) */
export type OpenStatementDue = { ok: true; dueDate: string | null; outstandingSatang: number; openStatements: number; complete: boolean };
/** เพดานหน้าที่อ่านต่อสถานะ (หน้าละ 50 ⇒ ≤ 1,000 ใบ) — กันคำขอเดียวอ่านไม่จบ */
const OPEN_DUE_PAGES = 20;
/** ใบที่ออกแล้วและยังค้าง (ISSUED/PARTIAL · คงเหลือ > 0) ของบัญชี — วันครบกำหนดเร็วสุด + ยอดค้างรวม · ไม่มีใบ ⇒ dueDate null (จอใช้ยอดสมุดแทน) */
export async function myOpenStatementDue(q: { tenantId: string; agentAccountId: string }, opts?: StatementOpts): Promise<OpenStatementDue | AgencyFail> {
  return safely("myOpenStatementDue", q, async () => {
    if (!isRec(q) || typeof q.tenantId !== "string" || typeof q.agentAccountId !== "string" || !AGENCY_ID_RE.test(q.tenantId) || !AGENCY_ID_RE.test(q.agentAccountId)) return stop("NOT_FOUND");
    const db = tenantDb({ tenantId: q.tenantId });
    const a = await db.agentAccount.findFirst({ where: { id: q.agentAccountId, tenantId: q.tenantId }, select: { unitIds: true } });
    if (!a) return stop("NOT_FOUND");
    // หน่วยอ้างอิง = unitIds เรียงแล้วตัวแรกที่เป็นของร้าน · ไม่มี ⇒ หน่วย TRIPS แรกของร้าน (แบบ refUnitOf ของใบแจ้งยอด) · เขตเวลาของหน่วยนั้น (m3)
    let ref: { id: string; settings: unknown } | null = null;
    for (const u of [...a.unitIds].sort()) {
      ref = await db.businessUnit.findFirst({ where: { id: u, tenantId: q.tenantId }, select: { id: true, settings: true } });
      if (ref) break;
    }
    ref ??= await db.businessUnit.findFirst({ where: { tenantId: q.tenantId, type: "TRIPS" }, select: { id: true, settings: true }, orderBy: { id: "asc" } });
    if (!ref) return { ok: true as const, dueDate: null, outstandingSatang: 0, openStatements: 0, complete: true };
    const unit = ref.id;
    const tz = isRec(ref.settings) ? ref.settings.timezone : undefined;
    const ctx = { tenantId: q.tenantId, unitId: unit, channel: "COUNTER", actor: { kind: "SYSTEM" as const, job: "agency.portal" }, now: nowOf(opts), locale: "th" };
    const t = await trips();
    const open: StatementListRow[] = [];
    // m4: วนตาม cursor (หน้าละ 50) จนหมด · เพดาน OPEN_DUE_PAGES หน้าต่อสถานะ — เกิน ⇒ complete=false (ยอดไม่ครบ · จอแสดงธง)
    let complete = true;
    for (const status of ["ISSUED", "PARTIAL"] as const) {
      let cursor: string | null = null;
      for (let page = 0; ; page++) {
        if (page >= OPEN_DUE_PAGES) { complete = false; break; }
        const v: { rows: StatementListRow[]; nextCursor: string | null } = unwrap(await t.statementsPageOf(ctx, { agentAccountIds: [q.agentAccountId], status, limit: 50, ...(cursor ? { cursor } : {}) }));
        open.push(...v.rows.filter((r) => r.outstandingSatang > 0));
        if (!v.nextCursor) break;
        cursor = v.nextCursor;
      }
    }
    const due = open.map((r) => r.dueAt.getTime()).sort((x, y) => x - y)[0];
    // m3: dueAt = 00:00 ท้องถิ่นของวันถัดจากวันครบกำหนด (dueOf) ⇒ วันครบกำหนด = วันท้องถิ่นของ dueAt − 1 มิลลิวิ
    const dueDate = due === undefined ? null : t.utcToLocal(tz, new Date(due - 1)).ymd;
    return { ok: true as const, dueDate, outstandingSatang: open.reduce((s, r) => s + r.outstandingSatang, 0), openStatements: open.length, complete };
  });
}
