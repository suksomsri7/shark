// ─────────────────────────────────────────────────────────────
// trips/agent-statement.ts — ใบแจ้งยอดรายงวดของเอเจนซี่ (ระดับบัญชี · ยอดสะสม) · สร้าง/ออก/VOID + แคชสถานะ · RUN TRIPS A1.6a1
// ใบสั่ง ledger/trips-briefs/A1.6.md §2 §3.1 §3.4 + "มติผู้คุม รอบ 1" (R1–R11) + "รอบ 2" (OA-1…15) + "รอบ 3" (R1″ · OA-7 แก้ · OA-16) + "รอบ 4" (R1‴ · F1–F5) — มติชนะตัวใบ
//
// 🔴 เจ้าของคำสั่ง: INSERT/UPDATE "AgentStatement" — ไฟล์นี้เท่านั้น · ผูก/ปลด statementId ของสมุด = trips/agent-ledger.ts (bind/unbind) · ไม่เขียนสมุด/หัวสมุดเอง
// 🔴 ลำดับล็อก (§3.4 · R10): AgentAccount อ่าน (ไม่ล็อก) · ค่าตั้งนอก tx → 2f หัวสมุด FOR UPDATE → แถว AgentStatement / ตัวนับ ST:<code> (ลูกของ 2f) → audit
//    ไม่มีทางอื่นแตะแถวใบ/ตัวนับ ST ⇒ ไม่มีวง · ไม่ขอการเชื่อมต่อที่สองขณะถือ 2f
// 🔴 สถานะใบคำนวณตอนอ่าน (R6 · R1‴ มติรอบ 4: แถวยกเลิกหักกับชุด CHARGE ของการจองเดียวกันเสมอ): status PARTIAL/PAID + paidSatang = แคช — เขียนตอนออก/VOID/refresh (ใต้ 2f) · ค้างเกินกำหนด = agentOverdueOfTx (ไม่อ่านแคช)
// 🔴 ไม่ทำในรอบนี้: รับชำระตามใบ/settlesStatementId (R5) · settledAt/50 ทวิ (R3 · whtCertSatang = NULL) · event (R8) · aging/รายการใบ/งานรายวัน/บริการ agency (a2) · ไม่ลงบัญชี V2
// 🔴 ชั้น trips ใช้ SellErrorCode (OA-1): BAD_STATE ⇒ STATE_CONFLICT + details.reason · STALE ⇒ STATE_CONFLICT reason STALE
// 🔴 ไม่ใช้ prisma ดิบ (F5) · ไม่มี any
// ─────────────────────────────────────────────────────────────
import { randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { tenantDb } from "@/lib/core/db";
import { logOps } from "@/lib/core/ops";
import { resolveSettings } from "@/lib/core/settings";
import type { SellResult } from "@/lib/core/sellable";
import { bindStatementEntriesInTx, lockLedgerHeadInTx, statementAllocationOfTx, statementIntegrityTx, unbindVoidStatementInTx } from "./agent-ledger";
import {
  STATEMENT_CYCLES, addDaysYmd, agingOf, dueOf, lastClosedPeriod, localDateOf, parsePeriodKey, periodEndOf, receiveUnitOf, statementCodeOf, statementLinesOf, statementPeriodOf, type StatementCycle,
} from "./agent-statement-core";
import { CapacityAbort, asTx, parseCtx, sellFail, type Ctx, type Failure, type Tx } from "./capacity";
import { runTx } from "./capacity-service";
import { normalizeTimezone } from "./departures-core";
import { nextSeqInTx } from "./numbering";

type Rec = Record<string, unknown>;
type Code = Failure["code"];

/** ข้อความของเหตุ (details.reason) — ไม่มีค่าของผู้เรียก */
export const STATEMENT_REASON_TH: Record<string, string> = {
  PERIOD_KEY: "รหัสงวดไม่ถูกต้อง",
  PERIOD_OPEN: "งวดนี้ยังไม่ปิด สร้างใบแจ้งยอดไม่ได้",
  PERIOD_BEFORE_LAST: "งวดนี้จบก่อนใบแจ้งยอดล่าสุดของเอเจนซี่",
  NOT_CREDIT_METHOD: "เอเจนซี่นี้ไม่ได้จ่ายแบบเครดิต — ไม่มีใบแจ้งยอด",
  ACCOUNT_NOT_ACTIVE: "บัญชีเอเจนซี่ยังไม่เปิดใช้งาน",
  PREV_DRAFT: "ใบแจ้งยอดล่าสุดยังเป็นร่าง — ออกหรือยกเลิกใบร่างก่อน",
  NOT_DRAFT: "ใบแจ้งยอดนี้ไม่ใช่ร่าง",
  NOT_LATEST: "ยกเลิกได้เฉพาะใบแจ้งยอดล่าสุดของเอเจนซี่",
  HAS_PAYMENTS: "ใบแจ้งยอดนี้มีการรับชำระแล้ว — ยกเลิกไม่ได้ (ปรับยอดในงวดถัดไปแทน)",
  STALE: "ใบแจ้งยอดถูกแก้ไขไปแล้ว — โหลดใหม่แล้วลองอีกครั้ง",
  INTEGRITY: "ข้อมูลใบแจ้งยอดไม่ตรงกับสมุด — แจ้งผู้ดูแลระบบ",
};
const fail = (code: Code, reason?: string, extra: Rec = {}): Failure => sellFail(code, reason ? { reason, ...extra } : Object.keys(extra).length ? extra : undefined, reason ? STATEMENT_REASON_TH[reason] : undefined);
function abort(code: Code, reason?: string, extra: Rec = {}): never {
  throw new CapacityAbort(code, reason ? { reason, ...extra } : Object.keys(extra).length ? extra : undefined);
}
/** ผลของ runTx (เหตุ ⇒ ข้อความไทยของใบ) */
function withText<T>(r: SellResult<T>): SellResult<T> {
  if (r.ok) return r;
  const reason = typeof r.details?.reason === "string" ? r.details.reason : null;
  return reason && STATEMENT_REASON_TH[reason] ? { ...r, messageTh: STATEMENT_REASON_TH[reason] } : r;
}
const staffOrSystem = (c: Ctx) => c.actor.kind === "STAFF" || c.actor.kind === "SYSTEM";
const ID = z.string().trim().min(1).max(128);

// ═══════════════ บัญชี + หน่วยอ้างอิง + ค่าตั้ง (นอก tx) ═══════════════
type AccRow = { id: string; code: string; status: string; unitIds: string[] | null; tierId: string | null };
async function accountOf(db: Tx, tenantId: string, id: string): Promise<AccRow | null> {
  return (await db.$queryRaw<AccRow[]>`SELECT "id", "code", "status"::text AS "status", "unitIds", "tierId" FROM "AgentAccount" WHERE "id" = ${id} AND "tenantId" = ${tenantId}`)[0] ?? null;
}
/** หน่วยอ้างอิงของบัญชี (§2.1): unitIds เรียงแล้วตัวแรกที่เป็นของร้าน · ไม่มี ⇒ หน่วย TRIPS แรกของร้าน · เขตเวลาของหน่วยนั้น */
async function refUnitOf(db: Tx, tenantId: string, a: AccRow): Promise<{ unitId: string; tz: string } | null> {
  const ids = [...(a.unitIds ?? [])].sort();
  const rows = await db.$queryRaw<{ id: string; settings: unknown }[]>`
    SELECT "id", "settings" FROM "BusinessUnit" WHERE "tenantId" = ${tenantId} AND ("id" = ANY(${ids}::text[]) OR "type"::text = 'TRIPS') ORDER BY ("id" = ANY(${ids}::text[])) DESC, "id" ASC LIMIT 1`;
  const u = rows[0];
  if (!u) return null;
  const st = u.settings !== null && typeof u.settings === "object" && !Array.isArray(u.settings) ? (u.settings as Rec) : {};
  return { unitId: u.id, tz: normalizeTimezone(st.timezone) };
}
type Policy = { method: string; termDays: number; cycle: StatementCycle };
async function policyOf(c: Ctx, a: AccRow, unitId: string): Promise<Policy> {
  const r = await resolveSettings({ tenantId: c.tenantId }, ["agency.money.paymentMethod", "agency.money.creditTermDays", "agency.money.statementCycle"], { unitId, agentId: a.id, ...(a.tierId ? { agentTierId: a.tierId } : {}) }, c.clock.now);
  const term = Number(r["agency.money.creditTermDays"]?.value);
  const cyc = String(r["agency.money.statementCycle"]?.value ?? "");
  return { method: String(r["agency.money.paymentMethod"]?.value ?? ""), termDays: Number.isInteger(term) && term > 0 ? term : 15, cycle: (STATEMENT_CYCLES as readonly string[]).includes(cyc) ? (cyc as StatementCycle) : "SEMI_MONTHLY_1_16" };
}

// ═══════════════ แคชสถานะ (R6 · ใต้ 2f) ═══════════════
/** เขียน status/paidSatang ของใบ ISSUED/PARTIAL/PAID ที่ค่าคำนวณต่างจากแคช · version + 1 (ยกเว้น noBump = ใบที่ผู้เรียกเพิ่ง CAS แล้ว) · คืนจำนวนใบที่เปลี่ยน */
async function refreshCacheTx(t: Tx, c: Ctx, agentAccountId: string, noBump: string | null = null): Promise<{ changed: number; byId: Map<string, { status: string; paidSatang: number }> }> {
  const a = await statementAllocationOfTx(t, c.tenantId, agentAccountId);
  await statementIntegrityTx(c.tenantId, agentAccountId, a.leftoverSatang); // F5: ยอดเหลือหลังกระจาย ⇒ INTEGRITY (ไม่บวกเข้าใบเก่าสุดเงียบ ๆ)
  const byId = new Map<string, { status: string; paidSatang: number }>();
  let changed = 0;
  for (const s of a.rows) {
    byId.set(s.id, { status: s.calcStatus, paidSatang: s.calcPaidSatang });
    if (s.status === s.calcStatus && s.paidSatang === s.calcPaidSatang && s.id !== noBump) continue;
    const bump = s.id === noBump ? 0 : 1;
    const u = await t.$queryRaw<{ id: string }[]>`
      UPDATE "AgentStatement" SET "status" = ${s.calcStatus}, "paidSatang" = ${s.calcPaidSatang}::bigint, "version" = "version" + ${bump}, "updatedAt" = now()
      WHERE "id" = ${s.id} AND "tenantId" = ${c.tenantId} AND "version" = ${s.version} RETURNING "id"`;
    if (!u.length) abort("STATE_CONFLICT", "INTEGRITY"); // ใต้ 2f ไม่มีผู้อื่นแตะแถวใบ (R10)
    changed++;
  }
  return { changed, byId };
}
/** OA-2: เขียนแคชสถานะของใบทุกใบของเอเจนซี่ (ถือ 2f เอง) — ผู้เรียกส่ง tx · ผลพลาด ⇒ โยน CapacityAbort */
export async function refreshStatementStatusesInTx(tx: unknown, ctx: unknown, input: unknown): Promise<{ changed: number }> {
  const t = asTx(tx);
  const p = parseCtx(ctx);
  if (!p.ok) return abort(p.code, typeof p.details?.reason === "string" ? p.details.reason : undefined);
  if (!staffOrSystem(p.c)) abort("FORBIDDEN");
  const v = z.strictObject({ agentAccountId: ID }).safeParse(input);
  if (!v.success) abort("VALIDATION", undefined, { field: "agentAccountId" });
  const a = await accountOf(t, p.c.tenantId, v.data.agentAccountId);
  if (!a) abort("NOT_FOUND");
  if (!(await lockLedgerHeadInTx(t, p.c.tenantId, a.id))) return { changed: 0 };
  return { changed: (await refreshCacheTx(t, p.c, a.id)).changed };
}

async function auditTx(t: Tx, c: Ctx, action: string, statementId: string, after: Record<string, string | number | null>): Promise<void> {
  await t.auditLog.create({
    data: { tenantId: c.tenantId, unitId: c.unitId, actorType: c.actor.kind === "STAFF" ? "USER" : "SYSTEM", actorId: c.actor.kind === "STAFF" ? c.actor.userId : null, action, targetType: "AgentStatement", targetId: statementId, after },
  });
}

// ═══════════════ สร้างใบ (§2.1 §2.2 · R2 · OA-4 OA-9 OA-10) ═══════════════
const GEN = z.strictObject({ agentAccountId: ID, periodKey: z.string().max(40).optional() });
export type GenerateStatementValue = { statementId: string | null; code: string | null; created: boolean; empty: boolean };
/**
 * ลำดับตรวจ (OA-4): NOT_FOUND → VALIDATION (PERIOD_KEY → PERIOD_OPEN) → ACCOUNT_NOT_ACTIVE → NOT_CREDIT_METHOD →
 * (ใต้ 2f) ใบไม่ VOID งวดเดียวกัน ⇒ created:false → PREV_DRAFT → PERIOD_BEFORE_LAST → ไม่มีแถว ⇒ empty:true
 * ผูก = แถวไม่ผูกของเอเจนซี่ที่ seq ≤ lastSeq (ใต้ 2f) และ createdAt < periodEnd (รวมแถวตกค้างก่อน periodFrom) · opening = total ของใบก่อน (ยอดสะสม)
 */
export async function generateStatement(ctx: unknown, input: unknown): Promise<SellResult<GenerateStatementValue>> {
  const p = parseCtx(ctx);
  if (!p.ok) return p;
  const c = p.c;
  if (!staffOrSystem(c)) return fail("FORBIDDEN");
  const v = GEN.safeParse(input);
  if (!v.success) return fail("VALIDATION", undefined, { field: String(v.error.issues[0]?.path[0] ?? "(root)") });
  const g = await prepareGenerate(c, v.data);
  if ("ok" in g) return g;
  return withText(await runTx({ tenantId: c.tenantId, unitId: c.unitId, tz: g.tz }, (t) => generateBodyTx(t, c, g)));
}
type GenPrep = { a: AccRow; tz: string; refUnitId: string; per: { periodKey: string; periodFrom: string; periodTo: string }; periodEnd: Date; dueAt: Date };
/** ตรวจนอก tx (ลำดับ OA-4 ส่วนก่อน 2f): NOT_FOUND → PERIOD_KEY → PERIOD_OPEN → ACCOUNT_NOT_ACTIVE → NOT_CREDIT_METHOD */
async function prepareGenerate(c: Ctx, i: { agentAccountId: string; periodKey?: string }): Promise<GenPrep | Failure> {
  const db = tenantDb({ tenantId: c.tenantId, unitId: c.unitId }) as unknown as Tx;
  const a = await accountOf(db, c.tenantId, i.agentAccountId);
  if (!a) return fail("NOT_FOUND");
  const ref = await refUnitOf(db, c.tenantId, a);
  if (!ref) return fail("NOT_FOUND");
  const pol = await policyOf(c, a, ref.unitId);
  let per: { periodKey: string; periodFrom: string; periodTo: string };
  if (i.periodKey !== undefined) {
    const k = parsePeriodKey(i.periodKey);
    if (!k) return fail("VALIDATION", "PERIOD_KEY", { field: "periodKey" });
    per = { periodKey: i.periodKey, periodFrom: k.periodFrom, periodTo: k.periodTo };
  } else per = lastClosedPeriod(pol.cycle, c.clock.now, ref.tz);
  const periodEnd = periodEndOf(per.periodTo, ref.tz);
  if (periodEnd.getTime() > c.clock.now.getTime()) return fail("VALIDATION", "PERIOD_OPEN", { field: "periodKey" });
  if (a.status === "INVITED" || a.status === "PENDING") return fail("STATE_CONFLICT", "ACCOUNT_NOT_ACTIVE");
  if (pol.method !== "CREDIT") return fail("STATE_CONFLICT", "NOT_CREDIT_METHOD");
  return { a, tz: ref.tz, refUnitId: ref.unitId, per, periodEnd, dueAt: dueOf(per.periodTo, pol.termDays, ref.tz).dueAt };
}
/** ส่วนใต้ 2f ของการสร้างใบ (ลำดับล็อก §3.4 · R10) — โยน CapacityAbort PREV_DRAFT/PERIOD_BEFORE_LAST ก่อนการเขียนใด */
async function generateBodyTx(t: Tx, c: Ctx, g: GenPrep): Promise<GenerateStatementValue> {
  const { a, per, periodEnd } = g;
  const head = await lockLedgerHeadInTx(t, c.tenantId, a.id); // 2f
  const same = (await t.$queryRaw<{ id: string; code: string }[]>`
    SELECT "id", "code" FROM "AgentStatement" WHERE "tenantId" = ${c.tenantId} AND "agentAccountId" = ${a.id} AND "periodKey" = ${per.periodKey} AND "status" <> 'VOID' LIMIT 1`)[0];
  if (same) return { statementId: same.id, code: same.code, created: false, empty: false };
  const prev = (await t.$queryRaw<{ id: string; status: string; total: string; periodTo: string }[]>`
    SELECT s."id", s."status", s."totalSatang"::text AS "total", to_char(s."periodTo", 'YYYY-MM-DD') AS "periodTo" FROM "AgentStatement" s
    WHERE s."tenantId" = ${c.tenantId} AND s."agentAccountId" = ${a.id} AND s."status" <> 'VOID'
      AND NOT EXISTS (SELECT 1 FROM "AgentStatement" x WHERE x."prevStatementId" = s."id" AND x."tenantId" = s."tenantId" AND x."status" <> 'VOID')
    ORDER BY s."periodTo" DESC, s."createdAt" DESC, s."id" DESC LIMIT 1`)[0];
  if (prev?.status === "DRAFT") abort("STATE_CONFLICT", "PREV_DRAFT");
  if (prev && per.periodTo <= prev.periodTo) abort("VALIDATION", "PERIOD_BEFORE_LAST", { field: "periodKey" });
  if (!head) return { statementId: null, code: null, created: false, empty: true };
  const rows = await t.$queryRaw<{ kind: string; amountSatang: number; unitId: string | null }[]>`
    SELECT "kind", "amountSatang", "unitId" FROM "AgentLedgerEntry"
    WHERE "tenantId" = ${c.tenantId} AND "agentAccountId" = ${a.id} AND "statementId" IS NULL AND "seq" <= ${head.lastSeq} AND "createdAt" < ${periodEnd.toISOString()}::timestamp`;
  if (!rows.length) return { statementId: null, code: null, created: false, empty: true };
  const L = statementLinesOf(rows, prev ? Number(prev.total) : 0);
  const nextDay = prev ? addDaysYmd(prev.periodTo, 1) : per.periodFrom;
  const periodFrom = prev && nextDay > per.periodFrom ? nextDay : per.periodFrom; // OA-10 (เปลี่ยนรอบกลางทางไม่ซ้อน)
  const n = await nextSeqInTx(t, { tenantId: c.tenantId, series: `ST:${a.code}`, period: statementPeriodOf(per.periodTo) });
  const code = statementCodeOf(per.periodTo, a.code, n);
  const id = `ast_${randomUUID().replace(/-/g, "")}`;
  await t.$executeRaw`
    INSERT INTO "AgentStatement" ("id", "tenantId", "agentAccountId", "code", "periodKey", "periodFrom", "periodTo", "status", "version", "openingSatang", "salesSatang", "passThroughSatang",
      "commissionSatang", "commissionVatSatang", "whtSatang", "cancelledSatang", "adjustmentSatang", "otherSatang", "paidDuringPeriodSatang", "totalSatang", "paidSatang", "whtCertSatang",
      "receiveUnitId", "dueAt", "prevStatementId", "createdAt", "updatedAt")
    VALUES (${id}, ${c.tenantId}, ${a.id}, ${code}, ${per.periodKey}, ${periodFrom}::date, ${per.periodTo}::date, 'DRAFT', 0, ${L.openingSatang}::bigint, ${L.salesSatang}::bigint, ${L.passThroughSatang}::bigint,
      ${L.commissionSatang}::bigint, ${L.commissionVatSatang}::bigint, ${L.whtSatang}::bigint, ${L.cancelledSatang}::bigint, ${L.adjustmentSatang}::bigint, ${L.otherSatang}::bigint, ${L.paidDuringPeriodSatang}::bigint,
      ${L.totalSatang}::bigint, 0, NULL, ${receiveUnitOf(rows, g.refUnitId)}, ${g.dueAt.toISOString()}::timestamp, ${prev?.id ?? null}, now(), now())`;
  const bound = await bindStatementEntriesInTx(t, c, { agentAccountId: a.id, statementId: id, maxSeq: head.lastSeq, periodEnd });
  if (bound !== rows.length) abort("STATE_CONFLICT", "INTEGRITY");
  await auditTx(t, c, "agency.statement.generated", id, { code, periodKey: per.periodKey, totalSatang: L.totalSatang, entries: bound });
  return { statementId: id, code, created: true, empty: false };
}

// ═══════════════ ออกใบ / VOID (§2.3 · CAS version · OA-5 OA-7 OA-8) ═══════════════
type StRow = { id: string; agentAccountId: string; code: string; status: string; version: number; dueAt: Date };
async function statementTx(t: Tx, tenantId: string, id: string): Promise<StRow | null> {
  return (await t.$queryRaw<StRow[]>`
    SELECT "id", "agentAccountId", "code", "status", "version", "dueAt" FROM "AgentStatement" WHERE "id" = ${id} AND "tenantId" = ${tenantId}`)[0] ?? null;
}
/** ใบ + 2f ของเอเจนซี่ของใบ (อ่านใบก่อนเพื่อรู้เอเจนซี่ → 2f → อ่านใบซ้ำใต้ 2f) */
async function lockedStatementTx(t: Tx, c: Ctx, id: string): Promise<StRow> {
  const s0 = await statementTx(t, c.tenantId, id);
  if (!s0) return abort("NOT_FOUND");
  await lockLedgerHeadInTx(t, c.tenantId, s0.agentAccountId);
  const s = await statementTx(t, c.tenantId, id);
  if (!s || s.agentAccountId !== s0.agentAccountId) return abort("NOT_FOUND");
  return s;
}
const ISSUED_LIKE = ["ISSUED", "PARTIAL", "PAID"];
const ISSUE = z.strictObject({ statementId: ID, expectedVersion: z.number().int().min(0).max(2_147_483_647) });
export type IssueStatementValue = { code: string; status: string; dueAt: Date; whtCertSatang: null; version: number; replayed: boolean; warnings: string[] };
/** DRAFT → ISSUED (issuedAt = ctx.now) แล้วแคชตามการกระจาย (OA-5: status ที่คืน = แคชหลังกระจาย) · ออกซ้ำ ⇒ replayed · R3: ไม่ตั้ง settledAt · whtCertSatang NULL */
export async function issueStatement(ctx: unknown, input: unknown): Promise<SellResult<IssueStatementValue>> {
  const p = parseCtx(ctx);
  if (!p.ok) return p;
  const c = p.c;
  if (!staffOrSystem(c)) return fail("FORBIDDEN");
  const v = ISSUE.safeParse(input);
  if (!v.success) return fail("VALIDATION", undefined, { field: String(v.error.issues[0]?.path[0] ?? "(root)") });
  return withText(await runTx({ tenantId: c.tenantId, unitId: c.unitId, tz: "Asia/Bangkok" }, async (t): Promise<IssueStatementValue> => {
    const s = await lockedStatementTx(t, c, v.data.statementId);
    if (ISSUED_LIKE.includes(s.status)) return { code: s.code, status: s.status, dueAt: s.dueAt, whtCertSatang: null, version: s.version, replayed: true, warnings: [] };
    if (s.status !== "DRAFT") abort("STATE_CONFLICT", "NOT_DRAFT");
    if (s.version !== v.data.expectedVersion) abort("STATE_CONFLICT", "STALE");
    const u = (await t.$queryRaw<{ version: number }[]>`
      UPDATE "AgentStatement" SET "status" = 'ISSUED', "issuedAt" = ${c.clock.iso}::timestamp, "version" = "version" + 1, "updatedAt" = now()
      WHERE "id" = ${s.id} AND "tenantId" = ${c.tenantId} AND "status" = 'DRAFT' AND "version" = ${s.version} RETURNING "version"`)[0];
    if (!u) abort("STATE_CONFLICT", "STALE");
    const r = await refreshCacheTx(t, c, s.agentAccountId, s.id);
    const mine = r.byId.get(s.id);
    if (!mine) abort("STATE_CONFLICT", "INTEGRITY");
    await auditTx(t, c, "agency.statement.issued", s.id, { code: s.code, status: mine.status, paidSatang: mine.paidSatang });
    return { code: s.code, status: mine.status, dueAt: s.dueAt, whtCertSatang: null, version: u.version, replayed: false, warnings: c.clock.now.getTime() > s.dueAt.getTime() ? ["DUE_PASSED"] : [] };
  }));
}

const VOID_IN = z.strictObject({ statementId: ID, expectedVersion: z.number().int().min(0).max(2_147_483_647), reason: z.string().trim().min(1).max(120) });
export type VoidStatementValue = { status: "VOID"; unbound: number; replayed: boolean };
/**
 * VOID ได้เฉพาะใบล่าสุด (ไม่มีใบถัดไปที่ไม่ VOID) · ใบที่ออกแล้วต้องไม่มีเงินรับหลังปิดยอด (HAS_PAYMENTS · มติรอบ 3)
 * ตั้ง VOID ก่อน แล้วปลดแถว (ตัวกันในฐานอ่านสถานะใบเดิม) → refresh แคชใบอื่น · VOID ซ้ำ ⇒ replayed
 */
export async function voidStatement(ctx: unknown, input: unknown): Promise<SellResult<VoidStatementValue>> {
  const p = parseCtx(ctx);
  if (!p.ok) return p;
  const c = p.c;
  if (!staffOrSystem(c)) return fail("FORBIDDEN");
  const v = VOID_IN.safeParse(input);
  if (!v.success) return fail("VALIDATION", undefined, { field: String(v.error.issues[0]?.path[0] ?? "(root)") });
  return withText(await runTx({ tenantId: c.tenantId, unitId: c.unitId, tz: "Asia/Bangkok" }, async (t): Promise<VoidStatementValue> => {
    const s = await lockedStatementTx(t, c, v.data.statementId);
    if (s.status === "VOID") return { status: "VOID", unbound: 0, replayed: true };
    if (s.version !== v.data.expectedVersion) abort("STATE_CONFLICT", "STALE");
    const next = await t.$queryRaw<{ id: string }[]>`SELECT "id" FROM "AgentStatement" WHERE "tenantId" = ${c.tenantId} AND "prevStatementId" = ${s.id} AND "status" <> 'VOID' LIMIT 1`;
    if (next.length) abort("STATE_CONFLICT", "NOT_LATEST");
    if (ISSUED_LIKE.includes(s.status)) {
      // มติรอบ 3 (OA-7 แก้): เงินจริงที่เข้าหลังปิดยอดใบ (PAYMENT/WALLET_TOPUP seq > seq สูงสุดที่ผูกใบ) หรือแถว settlesStatementId — เครดิตจากการยกเลิก/เงินรับในงวดไม่บล็อก
      const paid = await t.$queryRaw<{ x: number }[]>`
        SELECT 1 AS "x" FROM "AgentLedgerEntry" e WHERE e."tenantId" = ${c.tenantId} AND e."agentAccountId" = ${s.agentAccountId}
          AND (e."settlesStatementId" = ${s.id} OR (e."kind" IN ('PAYMENT', 'WALLET_TOPUP')
            AND e."seq" > COALESCE((SELECT max(b."seq") FROM "AgentLedgerEntry" b WHERE b."agentAccountId" = ${s.agentAccountId} AND b."statementId" = ${s.id} AND b."tenantId" = ${c.tenantId}), 0))) LIMIT 1`;
      if (paid.length) abort("STATE_CONFLICT", "HAS_PAYMENTS");
    }
    const u = await t.$queryRaw<{ id: string }[]>`
      UPDATE "AgentStatement" SET "status" = 'VOID', "voidedAt" = ${c.clock.iso}::timestamp, "version" = "version" + 1, "updatedAt" = now()
      WHERE "id" = ${s.id} AND "tenantId" = ${c.tenantId} AND "version" = ${s.version} AND "status" <> 'VOID' RETURNING "id"`;
    if (!u.length) abort("STATE_CONFLICT", "STALE");
    const unbound = await unbindVoidStatementInTx(t, c, { agentAccountId: s.agentAccountId, statementId: s.id });
    await refreshCacheTx(t, c, s.agentAccountId);
    await auditTx(t, c, "agency.statement.voided", s.id, { code: s.code, fromStatus: s.status, unbound, reason: v.data.reason });
    return { status: "VOID", unbound, replayed: false };
  }));
}

// ═══════════════ TRIPS A1.6a2 ▸ งานรายวัน (ต่อเอเจนซี่) + ตัวอ่าน (มติรอบ 5–6 · OB-7 OB-8 OB-9 OB-10) ═══════════════
// 🔴 ตัวอ่านไม่มีด่านสิทธิ์ของร้าน — ผู้เรียกได้เฉพาะ agency/agent-money-statement.ts (ด่าน agency.ledger.view + seesAll) และ trips/jobs.ts (fitness F18.4)
// 🔴 สถานะ/ยอดคงเหลือ/ค้าง คิดตอนอ่าน (R1‴ · statementAllocationOfTx คิวรีเดียวต่อเอเจนซี่) — ไม่อ่านแคช
export type StatementJobOutcome = "generated" | "exists" | "empty" | "prevDraft" | "beforeLast" | "notCredit" | "notActive" | "notFound";
const JOB_NAME = "agency.statements";
/**
 * งานรายวันของเอเจนซี่หนึ่งราย (OB-10 · มติรอบ 6): ตรวจนอก tx → tx เดียว: `SET LOCAL lock_timeout` (หัวสมุดถูกถือค้าง ⇒ โยน 55P03 ⇒ ผู้เรียกนับ failed) →
 * 2f → ร่างใบงวดล่าสุดที่ปิด (ไม่ออกเอง) · PREV_DRAFT/PERIOD_BEFORE_LAST = ข้าม (โยนก่อนการเขียนใด จึงจับแล้วทำต่อใน tx เดียวกันได้) → refresh แคชสถานะ
 */
export async function runStatementJobForAgent(now: Date, tenantId: string, agentAccountId: string): Promise<{ outcome: StatementJobOutcome; refreshed: number }> {
  const db = tenantDb({ tenantId }) as unknown as Tx;
  const a = await accountOf(db, tenantId, agentAccountId);
  const ref = a ? await refUnitOf(db, tenantId, a) : null;
  if (!a || !ref) return { outcome: "notFound", refreshed: 0 };
  const p = parseCtx({ tenantId, unitId: ref.unitId, channel: "COUNTER", actor: { kind: "SYSTEM", job: JOB_NAME }, now });
  if (!p.ok) return { outcome: "notFound", refreshed: 0 };
  const c = p.c;
  const g = await prepareGenerate(c, { agentAccountId });
  if ("ok" in g) {
    const r = typeof g.details?.reason === "string" ? g.details.reason : g.code;
    return { outcome: r === "NOT_CREDIT_METHOD" ? "notCredit" : r === "ACCOUNT_NOT_ACTIVE" ? "notActive" : r === "NOT_FOUND" ? "notFound" : "empty", refreshed: 0 };
  }
  return tenantDb({ tenantId, unitId: ref.unitId }).$transaction(async (tt) => {
    const t = tt as unknown as Tx;
    await t.$executeRaw`SET LOCAL lock_timeout = '5s'`; // มติรอบ 6: เพดานรอล็อก ≈ 5 วิ
    let outcome: StatementJobOutcome;
    try {
      const v = await generateBodyTx(t, c, g);
      outcome = v.created ? "generated" : v.empty ? "empty" : "exists";
    } catch (e) {
      const reason = e instanceof CapacityAbort && typeof e.details?.reason === "string" ? e.details.reason : null;
      if (reason === "PREV_DRAFT") outcome = "prevDraft";
      else if (reason === "PERIOD_BEFORE_LAST") outcome = "beforeLast";
      else throw e;
    }
    const refreshed = (await refreshCacheTx(t, c, a.id)).changed;
    return { outcome, refreshed };
  }, { maxWait: 10_000, timeout: 60_000 });
}

export type StatementListRow = {
  id: string; agentAccountId: string; code: string; periodKey: string; periodFrom: string; periodTo: string; status: string;
  totalSatang: number; chargeSatang: number; outstandingSatang: number; paidSatang: number; dueAt: Date; issuedAt: Date | null;
};
type StDbRow = { id: string; agentAccountId: string; code: string; periodKey: string; periodFrom: string; periodTo: string; status: string; totalSatang: string; dueAt: Date; issuedAt: Date | null };
const ST_COLS = Prisma.sql`s."id", s."agentAccountId", s."code", s."periodKey", to_char(s."periodFrom", 'YYYY-MM-DD') AS "periodFrom", to_char(s."periodTo", 'YYYY-MM-DD') AS "periodTo",
  s."status", s."totalSatang"::text AS "totalSatang", s."dueAt", s."issuedAt"`;
type AllocMap = Map<string, { allocSatang: number; calcPaidSatang: number; calcStatus: string; chargeSatang: number; dueAt: Date }>;
/** การกระจายต่อเอเจนซี่ (แคชในคำขอเดียว) */
async function allocOf(db: Tx, tenantId: string, agentAccountId: string, cache: Map<string, AllocMap>): Promise<AllocMap> {
  const hit = cache.get(agentAccountId);
  if (hit) return hit;
  const a = await statementAllocationOfTx(db, tenantId, agentAccountId);
  const m: AllocMap = new Map(a.rows.map((r) => [r.id, { allocSatang: r.allocSatang, calcPaidSatang: r.calcPaidSatang, calcStatus: r.calcStatus, chargeSatang: r.chargeSatang, dueAt: r.dueAt }]));
  cache.set(agentAccountId, m);
  return m;
}
async function listRowOf(db: Tx, tenantId: string, r: StDbRow, cache: Map<string, AllocMap>): Promise<StatementListRow> {
  const base = { id: r.id, agentAccountId: r.agentAccountId, code: r.code, periodKey: r.periodKey, periodFrom: r.periodFrom, periodTo: r.periodTo, totalSatang: Number(r.totalSatang), dueAt: r.dueAt, issuedAt: r.issuedAt };
  if (!ISSUED_LIKE.includes(r.status)) return { ...base, status: r.status, chargeSatang: 0, outstandingSatang: 0, paidSatang: 0 };
  const x = (await allocOf(db, tenantId, r.agentAccountId, cache)).get(r.id);
  return { ...base, status: x?.calcStatus ?? r.status, chargeSatang: x?.chargeSatang ?? 0, outstandingSatang: x?.allocSatang ?? 0, paidSatang: x?.calcPaidSatang ?? 0 };
}
const PAGE_IN = z.strictObject({
  agentAccountIds: z.array(ID).max(5_000).nullable().optional(), status: z.enum(["DRAFT", "ISSUED", "PARTIAL", "PAID", "VOID"]).optional(),
  cursor: z.string().min(1).max(128).nullable().optional(), limit: z.number().int().min(1).max(200).default(50),
});
/** OB-7: รายการใบของร้าน เรียง periodTo ใหม่→เก่า (แล้ว id) · status/คงเหลือ/จ่ายแล้ว คิดตอนอ่าน · กรอง status ด้วยค่าที่คิด · cursor = id ใบสุดท้ายของหน้า */
export async function statementsPageOf(ctx: unknown, input: unknown): Promise<SellResult<{ rows: StatementListRow[]; nextCursor: string | null }>> {
  const p = parseCtx(ctx);
  if (!p.ok) return p;
  const c = p.c;
  if (!staffOrSystem(c)) return fail("FORBIDDEN");
  const v = PAGE_IN.safeParse(input ?? {});
  if (!v.success) return fail("VALIDATION", undefined, { field: String(v.error.issues[0]?.path[0] ?? "(root)") });
  const { agentAccountIds, status, cursor, limit } = v.data;
  if (agentAccountIds && !agentAccountIds.length) return { ok: true, value: { rows: [], nextCursor: null } };
  const db = tenantDb({ tenantId: c.tenantId, unitId: c.unitId }) as unknown as Tx;
  let after: { periodTo: string; id: string } | null = null;
  if (cursor) {
    // มติรอบ 7 H3: cursor ผูกกับบัญชีที่มองเห็น — ใบของบัญชีที่มองไม่เห็น/ร้านอื่น = เหมือน cursor ที่ไม่มี (VALIDATION ข้อความเดียว)
    after = (await db.$queryRaw<{ periodTo: string; id: string }[]>`SELECT to_char("periodTo", 'YYYY-MM-DD') AS "periodTo", "id" FROM "AgentStatement" WHERE "id" = ${cursor} AND "tenantId" = ${c.tenantId}
      ${agentAccountIds ? Prisma.sql`AND "agentAccountId" = ANY(${agentAccountIds}::text[])` : Prisma.empty}`)[0] ?? null;
    if (!after) return fail("VALIDATION", undefined, { field: "cursor" });
  }
  const dbStatus = status === "DRAFT" || status === "VOID" ? [status] : status ? ISSUED_LIKE : null;
  const cache = new Map<string, AllocMap>();
  const out: StatementListRow[] = [];
  let scanned = 0, capHit: string | null = null; // H3: เพดานสแกนต่อคำขอเมื่อกรอง status (สถานะคิดตอนอ่าน) ⇒ คืน cursor ของแถวสุดท้ายที่สแกน (หน้าอาจสั้นกว่า limit)
  for (;;) {
    const batch = await db.$queryRaw<StDbRow[]>`
      SELECT ${ST_COLS} FROM "AgentStatement" s WHERE s."tenantId" = ${c.tenantId}
        ${agentAccountIds ? Prisma.sql`AND s."agentAccountId" = ANY(${agentAccountIds}::text[])` : Prisma.empty}
        ${dbStatus ? Prisma.sql`AND s."status" = ANY(${dbStatus}::text[])` : Prisma.empty}
        ${after ? Prisma.sql`AND (s."periodTo", s."id") < (${after.periodTo}::date, ${after.id})` : Prisma.empty}
      ORDER BY s."periodTo" DESC, s."id" DESC LIMIT 200`;
    for (const r of batch) {
      scanned++;
      const row = await listRowOf(db, c.tenantId, r, cache);
      if (!status || row.status === status) out.push(row);
      if (out.length > limit) break;
      if (status && scanned >= STATUS_SCAN_CAP) { capHit = r.id; break; }
    }
    if (capHit || out.length > limit || batch.length < 200) break;
    const last = batch[batch.length - 1]!;
    after = { periodTo: last.periodTo, id: last.id };
  }
  const page = out.slice(0, limit);
  return { ok: true, value: { rows: page, nextCursor: out.length > limit ? (page.at(-1)?.id ?? null) : capHit } };
}
/** เพดานจำนวนใบที่สแกนต่อคำขอเมื่อกรอง status (มติรอบ 7 H3) */
export const STATUS_SCAN_CAP = 2_000;

export type StatementDetail = {
  statement: StatementListRow & { lines: Record<string, number>; overdue: boolean; receivedSatang: number };
  entries: { id: string; seq: number; kind: string; amountSatang: number; unitId: string | null; bookingId: string | null; createdAt: Date }[];
  receipts: { entryId: string; kind: string; amountSatang: number; receivedAt: Date | null }[];
};
const LINE_COLS = ["openingSatang", "salesSatang", "passThroughSatang", "commissionSatang", "commissionVatSatang", "whtSatang", "cancelledSatang", "adjustmentSatang", "otherSatang", "paidDuringPeriodSatang", "totalSatang"] as const;
/** OB-8: รายละเอียดใบ — บรรทัด (ยอดเอกสาร) · สถานะ/คงเหลือคิดตอนอ่าน · ค้างเกินกำหนดของใบ (alloc > 0 และ dueAt < now) · แถวที่ผูก (≤ 100 · seq น้อย→มาก) · เงินรับ = PAYMENT/WALLET_TOPUP ที่ผูกใบ */
export async function statementDetailOf(ctx: unknown, input: unknown): Promise<SellResult<StatementDetail>> {
  const p = parseCtx(ctx);
  if (!p.ok) return p;
  const c = p.c;
  if (!staffOrSystem(c)) return fail("FORBIDDEN");
  const v = z.strictObject({ statementId: ID }).safeParse(input);
  if (!v.success) return fail("VALIDATION", undefined, { field: "statementId" });
  const db = tenantDb({ tenantId: c.tenantId, unitId: c.unitId }) as unknown as Tx;
  const r = (await db.$queryRaw<(StDbRow & Record<string, unknown>)[]>`
    SELECT ${ST_COLS}, ${Prisma.join(LINE_COLS.map((k) => Prisma.sql`s.${Prisma.raw(`"${k}"`)}::text AS ${Prisma.raw(`"l_${k}"`)}`))} FROM "AgentStatement" s WHERE s."id" = ${v.data.statementId} AND s."tenantId" = ${c.tenantId}`)[0];
  if (!r) return fail("NOT_FOUND");
  const row = await listRowOf(db, c.tenantId, r, new Map());
  // มติรอบ 7 H3: แถวที่ผูก LIMIT 101 (หน้าแรก 100) · เงินรับคิวรีแยก (ดัชนี agentAccountId+statementId)
  const entries = await db.$queryRaw<{ id: string; seq: number; kind: string; amountSatang: number; unitId: string | null; bookingId: string | null; createdAt: Date }[]>`
    SELECT "id", "seq", "kind", "amountSatang", "unitId", "bookingId", "createdAt" FROM "AgentLedgerEntry"
    WHERE "tenantId" = ${c.tenantId} AND "agentAccountId" = ${r.agentAccountId} AND "statementId" = ${r.id} ORDER BY "seq" LIMIT 101`;
  const receipts = (await db.$queryRaw<{ id: string; kind: string; amountSatang: number; receivedAt: Date | null }[]>`
    SELECT "id", "kind", "amountSatang", "receivedAt" FROM "AgentLedgerEntry"
    WHERE "tenantId" = ${c.tenantId} AND "agentAccountId" = ${r.agentAccountId} AND "statementId" = ${r.id} AND "kind" IN ('PAYMENT', 'WALLET_TOPUP') ORDER BY "seq"`)
    .map((e) => ({ entryId: e.id, kind: e.kind, amountSatang: -Number(e.amountSatang), receivedAt: e.receivedAt }));
  const lines = Object.fromEntries(LINE_COLS.map((k) => [k, Number(r[`l_${k}`])]));
  return {
    ok: true,
    value: {
      statement: { ...row, lines, overdue: row.outstandingSatang > 0 && row.dueAt.getTime() < c.clock.now.getTime(), receivedSatang: receipts.reduce((a, x) => a + x.amountSatang, 0) },
      entries: entries.slice(0, 100).map((e) => ({ id: e.id, seq: e.seq, kind: e.kind, amountSatang: Number(e.amountSatang), unitId: e.unitId, bookingId: e.bookingId, createdAt: e.createdAt })),
      receipts,
    },
  };
}

export type AgentAgingRow = {
  agentAccountId: string; billedSatang: number; buckets: { notDue: number; d1_30: number; d31_60: number; d61_90: number; d90p: number }; overdueSatang: number;
  unbilledSatang: number; creditSatang: number; balanceSatang: number; oldestDueDate: string | null; openStatements: number;
};
/**
 * OB-9 (มติรอบ 6): แถวลูกหนี้ตามอายุของเอเจนซี่ที่ระบุ (ผู้เรียกกรองเครดิต/seesAll และแบ่งหน้าเอง) — ต่อเอเจนซี่คิวรีเดียว (snapshot เดียว)
 * billed = B · unbilled = เดบิตเปิดสุทธิ · credit = max(0, −(balance − unbilled)) ⇒ billed − credit + unbilled = balance · วัน = วันท้องถิ่นของ asOf − dueDate
 */
export async function agentAgingRowsOf(ctx: unknown, input: { agentAccountIds: string[]; asOf: Date }): Promise<SellResult<AgentAgingRow[]>> {
  const p = parseCtx(ctx);
  if (!p.ok) return p;
  const c = p.c;
  if (!staffOrSystem(c)) return fail("FORBIDDEN");
  if (!Array.isArray(input?.agentAccountIds) || !(input.asOf instanceof Date) || !Number.isFinite(input.asOf.getTime())) return fail("VALIDATION");
  const db = tenantDb({ tenantId: c.tenantId, unitId: c.unitId }) as unknown as Tx;
  const out: AgentAgingRow[] = [];
  for (const id of input.agentAccountIds) {
    const a = await accountOf(db, c.tenantId, id);
    if (!a) continue;
    const tz = (await refUnitOf(db, c.tenantId, a))?.tz ?? "Asia/Bangkok";
    const al = await statementAllocationOfTx(db, c.tenantId, id);
    if (al.leftoverSatang > 0) await statementLeftoverLog(c.tenantId, id, al.leftoverSatang);
    const open = al.rows.filter((r) => r.allocSatang > 0).map((r) => ({ allocSatang: r.allocSatang, dueDate: addDaysYmd(localDateOf(r.dueAt, tz), -1) }));
    const buckets = agingOf(open, localDateOf(input.asOf, tz));
    const net = al.balanceSatang - al.openDebitSatang;
    out.push({
      agentAccountId: id, billedSatang: al.billedSatang, buckets, overdueSatang: buckets.d1_30 + buckets.d31_60 + buckets.d61_90 + buckets.d90p, unbilledSatang: al.openDebitSatang,
      creditSatang: Math.max(0, -net), balanceSatang: al.balanceSatang, oldestDueDate: open.length ? open.map((o) => o.dueDate).sort()[0]! : null, openStatements: open.length,
    });
  }
  return { ok: true, value: out };
}
async function statementLeftoverLog(tenantId: string, agentAccountId: string, leftoverSatang: number): Promise<void> {
  await logOps("ERROR", "trips.agent-statement", `agent statement INTEGRITY STATEMENT_LEFTOVER ${agentAccountId}`, { tenantId, detail: JSON.stringify({ rule: "STATEMENT_LEFTOVER", agentAccountId, leftoverSatang }) }).catch(() => undefined);
}
// ◂ TRIPS A1.6a2
