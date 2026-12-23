// employee-target.ts — พนักงานที่ op เขียนทะเบียน/วงจรจะแตะ (ใบ HRAPI-4): แถวเดิม + ด่าน "สาขาประจำ" ก่อนเสนอ/ก่อนกด + ภาพรวมผลของการสิ้นสุดการจ้าง
//   อ่านอย่างเดียว ใช้ทำการ์ดและลายนิ้วมือ (basis) — ตอนลงมือ ตัวห่อ `*-gated.ts` ตรวจเองทั้งหมดอีกครั้ง
//   อ่านเฉพาะช่องไม่อ่อนไหวตามชื่อ (ไม่มีเลขบัตร · บัญชี · ที่อยู่ · เบอร์ · อีเมล · วันเกิด · เนื้อหมายเหตุ) · PIN อ่านแค่ "ตั้งไว้ไหม/เมื่อไร" ผ่าน hr/pin.ts
import type { ApiError } from "@/lib/api/respond";
import { nothingWritten } from "@/lib/api/respond";
import { tenantDb } from "@/lib/core/db";
import { evaluate } from "@/lib/core/rbac";
import { thaiDateKey } from "@/lib/ui/date";
import { punchStateOf } from "../decision-view";
import { getLifecyclePolicy, LIFE_TEXT } from "../lifecycle";
import { getPayrollEngine } from "../payroll";
import { hasPin, PIN_SELECT } from "../pin";
import { hrScopeOf, unitTargetOf } from "../scope";
import type { HrTargetCtx } from "./access";
import { hrOpViewer } from "./actor";
import { personTh } from "./card";
import { hrForbidden, hrResultRefusal } from "./http-errors";
import type { HrTarget } from "./op";

const KEY = "hr.employee.create"; // คีย์เดียวของปุ่มทั้งหมดในหน้าทะเบียน/โปรไฟล์ (actions.ts · lifecycle.ts)
type At = Pick<HrTargetCtx, "actor" | "ctx" | "params">;

const ROW = {
  id: true, name: true, nickname: true, code: true, position: true, department: true, unitId: true, employmentType: true, employmentStatus: true,
  startDate: true, endDate: true, probationEndAt: true, contractEndAt: true, active: true, linkedUserId: true,
} as const;
const rowOf = async (c: At) => (c.params.employeeId ? tenantDb(c.ctx).hrEmployee.findFirst({ where: { id: c.params.employeeId }, select: ROW }) : null);
export type MasterRow = NonNullable<Awaited<ReturnType<typeof rowOf>>>;
export const dayKey = (d: Date | null | undefined): string | null => (d ? d.toISOString().slice(0, 10) : null);

/**
 * พนักงานในสายตาของผู้กระทำ (กติกา homeGate ของ employees-gated.ts / gate ของ lifecycle-gated.ts): สาขาประจำอยู่ในขอบเขต (ยืมตัวไม่นับ) + คีย์ ณ สาขานั้น
 *   null = ไม่มี/มองไม่เห็น — ผู้เรียกตอบแบบเดียวกันทั้งสองกรณี
 */
export async function homeRow(c: At): Promise<MasterRow | null> {
  const [row, v] = [await rowOf(c), await hrOpViewer(c.actor)];
  if (!row) return null;
  const t = unitTargetOf(hrScopeOf(v), { unitId: row.unitId, borrowings: [] });
  return t.ok && evaluate({ role: v.role, unitAccess: v.unitAccess, permissions: v.permissions }, { module: "hr", action: KEY, ...(t.unitId ? { unitId: t.unitId } : {}) }) ? row : null;
}
/** ผู้กระทำคือพนักงานคนนี้เอง */
export const isOwnRow = async (c: At, row: MasterRow): Promise<boolean> => !!row.linkedUserId && row.linkedUserId === (await hrOpViewer(c.actor)).userId;
export const selfRefusal = (): ApiError => hrForbidden(LIFE_TEXT.self, "Nobody can do this to their own employee record. Another manager must do it.");

/** `hr.target` ของพนักงานรายคน · `notSelf` = งานที่บริการห้ามทำกับตัวเอง ("notOwner" = เว้นเจ้าของร้านที่กดเอง — คีย์ไม่ใช่เจ้าตัว) · `rights` = กติกาสิทธิ์เพิ่ม (โยน = คนนี้ทำไม่ได้ ข้อเสนอคงอยู่ให้ผู้มีสิทธิ์กด) */
export const employeeTarget = (o: { notSelf?: boolean | "notOwner"; rights?: (c: HrTargetCtx, row: MasterRow) => Promise<void> } = {}) => async (c: HrTargetCtx): Promise<HrTarget> => {
  const row = await homeRow(c);
  if (!row) return { ok: false };
  if (o.notSelf && !(o.notSelf === "notOwner" && c.actor.kind !== "apikey" && (await hrOpViewer(c.actor)).role === "OWNER") && (await isOwnRow(c, row))) throw selfRefusal();
  await o.rights?.(c, row);
  return { ok: true, label: personTh(row) };
};
/**
 * `hr.basis` ของพนักงานรายคน: ค่าที่คนเห็นบนการ์ด + ตรวจสถานะที่ทำไม่ได้แล้ว (โยน = เสนอไม่ได้พร้อมเหตุผล · ตอนกดยืนยัน = ข้อเสนอล้มพร้อมเหตุผลจริง)
 *   มองไม่เห็น = ค่าคงที่ ไม่ตรวจอะไรต่อ (target ตอบ 404 แบบเดียวกับไม่มี)
 */
export const employeeBasis = (seen: (c: HrTargetCtx, row: MasterRow) => Promise<unknown> | unknown) => async (c: HrTargetCtx): Promise<string> => {
  const row = await homeRow(c);
  return row ? JSON.stringify(await seen(c, row)) : "hidden";
};

/** ตัวห่อ `xxxAs` ปฏิเสธก่อนเขียนเสมอ (ด่าน/ธุรกรรมเดียว) ⇒ ปล่อย Idempotency-Key · ของตัวเอง = 403 */
export function assertDone<T extends { ok: true }>(r: T | { ok: false; code: string; reason?: string }): asserts r is T {
  if (r.ok) return;
  throw r.code === "SELF" ? selfRefusal() : nothingWritten(hrResultRefusal(r));
}

/** มี PIN ไหม + ตั้งเมื่อไร (ไม่มีค่า PIN/แฮช) */
export async function pinStateOf(c: At): Promise<{ set: boolean; at: string | null }> {
  const r = await tenantDb(c.ctx).hrEmployee.findFirst({ where: { id: c.params.employeeId ?? "" }, select: { ...PIN_SELECT, pinSetAt: true } });
  return { set: !!r && hasPin(r), at: r?.pinSetAt?.toISOString() ?? null };
}

/** วันที่ตั้งตารางประจำครั้งแรก (แถวเก่าสุดที่ยังอยู่) — ตัวตัดสินเวลาใช้ตารางกับทุกวันตั้งแต่วันนั้น (judge.ts) · null = ยังไม่เคยตั้ง */
export async function scheduleSince(c: At): Promise<string | null> {
  const r = await tenantDb(c.ctx).hrWorkSchedule.findFirst({ where: { employeeId: c.params.employeeId ?? "" }, orderBy: { createdAt: "asc" }, select: { createdAt: true } });
  return r ? thaiDateKey(r.createdAt) : null;
}
/** รุ่นเครื่องคิดเงินเดือนของร้าน (1 = จ่ายเต็มเดือนแค่ติดธง · 2 = คิดตามสัดส่วน) */
export const engineVersionOf = async (c: Pick<At, "ctx">): Promise<1 | 2> => (await getPayrollEngine(c.ctx)).engineVersion;

/** ผลของการสิ้นสุดการจ้าง ณ ตอนนี้ — เงื่อนไขชุดเดียวกับ lifecycle.ts offboardEmployee (นับอย่างเดียว) */
export async function offboardPlan(c: HrTargetCtx, row: MasterRow) {
  const db = tenantDb(c.ctx);
  const pol = await getLifecyclePolicy(c.ctx);
  const today = thaiDateKey(new Date());
  const end = typeof c.input.endDate === "string" ? c.input.endDate : today;
  const endAt = new Date(`${end}T00:00:00Z`);
  const [member, user, leaves, spanning, swaps, roster, line, push, ot, corrections, money, charges, punches, engine] = await Promise.all([
    row.linkedUserId ? tenantDb({ tenantId: c.ctx.tenantId }).membership.findFirst({ where: { tenantId: c.ctx.tenantId, userId: row.linkedUserId }, select: { role: true, acceptedAt: true } }) : null,
    row.linkedUserId ? tenantDb({ tenantId: c.ctx.tenantId }).user.findFirst({ where: { id: row.linkedUserId }, select: { name: true } }) : null,
    db.hrLeave.count({ where: { employeeId: row.id, status: { in: ["PENDING", "APPROVED"] }, fromDate: { gt: endAt } } }),
    db.hrLeave.count({ where: { employeeId: row.id, status: { in: ["PENDING", "APPROVED"] }, fromDate: { lte: endAt }, toDate: { gt: endAt } } }),
    db.hrShiftSwapRequest.count({ where: { status: { in: ["AWAITING_PEER", "PENDING"] }, OR: [{ requesterEmployeeId: row.id }, { targetEmployeeId: row.id }] } }),
    db.hrRosterEntry.count({ where: { employeeId: row.id, date: { gt: endAt } } }),
    db.hrLineLink.count({ where: { employeeId: row.id, status: "ACTIVE" } }),
    row.linkedUserId ? tenantDb({ tenantId: c.ctx.tenantId }).pushDevice.count({ where: { userId: row.linkedUserId, tenantId: c.ctx.tenantId } }) : 0,
    db.hrOtRequest.count({ where: { employeeId: row.id, status: "PENDING" } }),
    db.hrTimeCorrection.count({ where: { employeeId: row.id, status: "PENDING" } }),
    db.hrPayAdjustment.findMany({ where: { employeeId: row.id, OR: [{ status: "PENDING" }, { status: "APPROVED", runId: null }] }, select: { id: true }, take: 500 }),
    db.hrStockCharge.findMany({ where: { employeeId: row.id, withdrawnAt: null }, select: { adjustmentId: true }, take: 500 }),
    punchStateOf(c.ctx, row.id, end),
    engineVersionOf(c),
  ]);
  const stock = charges.filter((s) => money.some((m) => m.id === s.adjustmentId)).length;
  const revoke = typeof c.input.revokeAccess === "boolean" ? c.input.revokeAccess : pol.revokeAppAccess;
  return {
    today, end, startsAt: dayKey(row.startDate), revoke, shopRevokes: pol.revokeAppAccess, clearsPin: pol.autoRevokePin,
    account: row.linkedUserId ? { id: row.linkedUserId, name: user?.name ?? null, role: member ? String(member.role) : null, open: !!member?.acceptedAt } : null,
    leaves, spanning, swaps, roster,
    engine, checklist: pol.offboardingTemplate.length,
    /** คำขอ/รายการที่บริการจงใจไม่แตะ — ค้างอยู่ให้คนจัดการเอง */
    untouched: { ot, corrections, money: money.length - stock, stock },
    daysAfter: punches.daysAfter,
    /** เปลี่ยนได้ทุกวันตามการทำงานปกติ — ขึ้นการ์ดให้รู้ แต่ไม่ใช่เหตุให้การ์ดค้าง (ไม่อยู่ใน basis) */
    now: { openSince: punches.openSince, line: line > 0, push },
  };
}
export type OffboardPlan = Awaited<ReturnType<typeof offboardPlan>>;
