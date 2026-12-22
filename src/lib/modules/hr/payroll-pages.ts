// payroll-pages.ts — ตัวอ่านแบบแบ่งหน้าของรอบจ่ายและรายการเพิ่ม/หัก (ใบ HRAPI-6) — ด่านเดียวกับตัวอ่านของ payroll-gated.ts / หน้า /hr/payroll
//   เหตุที่มี: ตัวอ่านของหน้าจอตัดเงียบที่ 50 รอบ / 200 รายการ (ร้าน 300 คนมีรายการเพิ่ม/หักเกิน 200 ต่องวดได้) และ listRuns โหลด snapshot ของทุกคนทุกรอบ
//   ด่าน: คนจริง → ผู้ดูเงินเดือน (canViewPayroll) → ระบบของร้าน → ขอบเขตค่าจ้าง (สาขาประจำ — ยืมตัวไม่นับ) · อ่านอย่างเดียว · เลือกช่องตามชื่อ (ไม่มีหมายเหตุ/ชื่อผู้ทำ)
import type { Prisma } from "@prisma/client";
import { tenantDb } from "@/lib/core/db";
import { canViewPayroll } from "@/lib/core/rbac";
import { actorRefusal, deny, GATE_CODE, memberOfViewer, type Gated, type GatedFail } from "./gated-common";
import { hrTargetOwned } from "./hr-target";
import type { HrViewer } from "./privacy";
import { hrScopeOf, payScopeEmployeeIds } from "./scope";

type Ctx = { tenantId: string; systemId: string };
/** ตัวชี้หน้าไม่ใช่แถวที่ผู้ดูเห็นในรายการนี้ (ถูกลบ · คนละตัวกรอง · นอกขอบเขต) */
export const BAD_CURSOR = "BAD_CURSOR";
const RUN_STATUSES = ["DRAFT", "APPROVED", "PAID", "REVERSED"] as const;
export type PayrollRunStatusKey = (typeof RUN_STATUSES)[number];
export const PAYROLL_RUN_STATUSES = RUN_STATUSES;
const SUMS = ["grossSatang", "netSatang", "ssoEmployeeSatang", "ssoEmployerSatang", "whtSatang", "addSatang", "deductSatang"] as const;
export type RunTotals = Record<(typeof SUMS)[number], number>;

/** ผู้ดูเงินเดือนของระบบนี้ + รหัสพนักงานในขอบเขตค่าจ้าง (null = ทุกคน) */
export async function payReadScope(ctx: Ctx, v: HrViewer): Promise<GatedFail | { ids: string[] | null }> {
  const no = actorRefusal(v);
  if (no) return no;
  if (!canViewPayroll(memberOfViewer(v))) return deny(GATE_CODE.forbidden);
  if (!(await hrTargetOwned(ctx))) return deny(GATE_CODE.notFound);
  return { ids: await payScopeEmployeeIds(ctx, hrScopeOf(v)) };
}
const refused = (x: object): x is GatedFail => (x as { ok?: unknown }).ok === false;

export type RunHead = { id: string; periodKey: string; payDate: Date; status: string; engineVersion: number; headcount: number; excludedHeadcount: number; totals: RunTotals };
/** รอบจ่าย งวดล่าสุดก่อน (ลำดับเดียวกับแถบเลือกรอบ) · ผู้จำกัดสาขา: ยอดและจำนวนคนจากแถวที่เห็นเท่านั้น + จำนวนคนที่ไม่รวม */
export async function payrollRunsPageAs(ctx: Ctx, viewer: HrViewer, q: { periodKey?: string; status?: PayrollRunStatusKey; cursor?: string; take: number }): Promise<Gated<{ runs: RunHead[]; more: boolean }>> {
  const g = await payReadScope(ctx, viewer);
  if (refused(g)) return g;
  const db = tenantDb(ctx);
  const where: Prisma.HrPayrollRunWhereInput = { systemId: ctx.systemId, ...(q.periodKey ? { periodKey: q.periodKey } : {}), ...(q.status ? { status: q.status } : {}) };
  if (q.cursor && !(await db.hrPayrollRun.findFirst({ where: { ...where, id: q.cursor }, select: { id: true } }))) return deny(BAD_CURSOR);
  const rows = await db.hrPayrollRun.findMany({
    where,
    orderBy: [{ periodKey: "desc" }, { createdAt: "desc" }, { id: "desc" }],
    take: q.take + 1,
    ...(q.cursor ? { cursor: { id: q.cursor }, skip: 1 } : {}),
    select: { id: true, periodKey: true, payDate: true, status: true, engineVersion: true, totalGrossSatang: true, totalNetSatang: true, totalSsoEmployeeSatang: true, totalSsoEmployerSatang: true, totalWhtSatang: true, totalAddSatang: true, totalDeductSatang: true },
  });
  const page = rows.slice(0, q.take);
  const inRuns = { systemId: ctx.systemId, runId: { in: page.map((r) => r.id) } };
  const sum = Object.fromEntries(SUMS.map((k) => [k, true])) as Record<(typeof SUMS)[number], true>;
  const [all, mine] = await Promise.all([
    db.hrPayrollItem.groupBy({ by: ["runId"], where: inRuns, _count: { _all: true } }),
    g.ids ? db.hrPayrollItem.groupBy({ by: ["runId"], where: { ...inRuns, employeeId: { in: g.ids } }, _count: { _all: true }, _sum: sum }) : null,
  ]);
  const countOf = new Map(all.map((x) => [x.runId, x._count._all]));
  const mineOf = mine && new Map(mine.map((x) => [x.runId, x]));
  return {
    ok: true,
    more: rows.length > q.take,
    runs: page.map((r) => {
      const people = countOf.get(r.id) ?? 0;
      const own = mineOf?.get(r.id);
      const totals: RunTotals = mineOf
        ? (Object.fromEntries(SUMS.map((k) => [k, own?._sum[k] ?? 0])) as RunTotals)
        : { grossSatang: r.totalGrossSatang, netSatang: r.totalNetSatang, ssoEmployeeSatang: r.totalSsoEmployeeSatang, ssoEmployerSatang: r.totalSsoEmployerSatang, whtSatang: r.totalWhtSatang, addSatang: r.totalAddSatang, deductSatang: r.totalDeductSatang };
      const headcount = mineOf ? (own?._count._all ?? 0) : people;
      return { id: r.id, periodKey: r.periodKey, payDate: r.payDate, status: String(r.status), engineVersion: r.engineVersion, headcount, excludedHeadcount: people - headcount, totals };
    }),
  };
}

export type AdjustmentFilter = { periodKey?: string; employeeId?: string; status?: "PENDING" | "APPROVED" | "REJECTED"; kind?: string };
export type AdjustmentRow = { id: string; employeeId: string; periodKey: string; kind: string; status: string; amountSatang: number; hours: number | null; runId: string | null; sourceType: string | null; hasConsent: boolean; hasNote: boolean; createdAt: Date };
export type AdjustmentTotal = { kind: string; status: string; count: number; amountSatang: number };
/** รายการเพิ่ม/หัก ล่าสุดก่อน (ตัวกรองเดียวกับ listAdjustments) + ยอดรวมต่อชนิด·สถานะของทั้งตัวกรอง */
export async function payAdjustmentsPageAs(ctx: Ctx, viewer: HrViewer, q: AdjustmentFilter & { cursor?: string; take: number }): Promise<Gated<{ rows: AdjustmentRow[]; more: boolean; totals: AdjustmentTotal[] }>> {
  const g = await payReadScope(ctx, viewer);
  if (refused(g)) return g;
  if (q.employeeId && g.ids && !g.ids.includes(q.employeeId)) return deny(GATE_CODE.notFound);
  const db = tenantDb(ctx);
  const where = {
    systemId: ctx.systemId,
    ...(q.periodKey ? { periodKey: q.periodKey } : {}),
    ...(q.status ? { status: q.status } : {}),
    ...(q.kind ? { kind: q.kind } : {}),
    ...(q.employeeId ? { employeeId: q.employeeId } : g.ids ? { employeeId: { in: g.ids } } : {}),
  } as Prisma.HrPayAdjustmentWhereInput;
  if (q.cursor && !(await db.hrPayAdjustment.findFirst({ where: { AND: [where, { id: q.cursor }] }, select: { id: true } }))) return deny(BAD_CURSOR);
  const [rows, sums] = await Promise.all([
    db.hrPayAdjustment.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: q.take + 1,
      ...(q.cursor ? { cursor: { id: q.cursor }, skip: 1 } : {}),
      select: { id: true, employeeId: true, periodKey: true, kind: true, status: true, amountSatang: true, hours: true, runId: true, sourceType: true, crmCommissionId: true, consentAt: true, note: true, createdAt: true },
    }),
    db.hrPayAdjustment.groupBy({ by: ["kind", "status"], where, _count: { _all: true }, _sum: { amountSatang: true } }),
  ]);
  return {
    ok: true,
    more: rows.length > q.take,
    rows: rows.slice(0, q.take).map((a) => ({
      id: a.id, employeeId: a.employeeId, periodKey: a.periodKey, kind: String(a.kind), status: String(a.status), amountSatang: a.amountSatang, hours: a.hours === null ? null : Number(a.hours), runId: a.runId,
      sourceType: a.sourceType ? String(a.sourceType) : a.crmCommissionId ? "CRM_COMMISSION" : null, hasConsent: !!a.consentAt, hasNote: !!a.note?.trim(), createdAt: a.createdAt,
    })),
    totals: sums.map((s) => ({ kind: String(s.kind), status: String(s.status), count: s._count._all, amountSatang: s._sum.amountSatang ?? 0 })).sort((a, b) => (`${a.kind}|${a.status}` < `${b.kind}|${b.status}` ? -1 : 1)),
  };
}
