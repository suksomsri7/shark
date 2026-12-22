// read-scope.ts — ตัวช่วยร่วมของตัวอ่าน HRAPI-1: ผู้รับเห็นอะไรได้ · พนักงาน/สาขาที่ผู้ดูมองเห็น (ไม่พบ/นอกขอบเขต/ร้านอื่น = 404 ไบต์เดียวกัน)
import { tenantDb } from "@/lib/core/db";
import type { ApiActor } from "@/lib/api/actor";
import { unitOfDay } from "../roster";
import { employeeInScope, employeeUnitsOf, homeUnitTarget, hrScopeOf } from "../scope";
import type { HrViewer } from "./access";
import { hrCan, hrPersonOf, isEndedEmployee } from "./actor";
import { hrNotFound } from "./http-errors";
import type { See } from "./serialize-read";

export const ctxOf = (actor: ApiActor): { tenantId: string; systemId: string } => ({ tenantId: actor.tenantId, systemId: actor.systemId });
/** คีย์ = ไม่มีข้อความอิสระเลย · เงินเฉพาะผู้ถือ hr.payroll.read (คีย์) / ผู้ดูเงินเดือน (คน) — ขอบเขตค่าจ้างรายคนตัดที่บริการ */
export const seeOf = (actor: ApiActor): See => ({ freeText: hrPersonOf(actor) !== null, pay: hrCan(actor, "hr.payroll.read") });

/** พนักงานในสาขาของผู้ดู (สาขาประจำหรือยืมตัววันนี้ — ด่านเดียวกับหน้าโปรไฟล์) · `ended` = ยอมคนที่พ้นสภาพแล้ว (ค่าปริยาย 404 — มติรอบแก้ H4.8 ข้อ 5) */
export async function visibleEmployee(actor: ApiActor, viewer: HrViewer, id: string | undefined, o: { ended?: boolean } = {}): Promise<string> {
  const ctx = ctxOf(actor);
  const row = id ? await tenantDb(ctx).hrEmployee.findFirst({ where: { id }, select: { id: true, active: true, employmentStatus: true } }) : null;
  if (!row || (!o.ended && isEndedEmployee(row)) || !(await employeeInScope(ctx, hrScopeOf(viewer), row.id))) throw hrNotFound();
  return row.id;
}
/**
 * ตัวกรอง `employeeId` ของรายการ: ไม่มีจริง/ร้านอื่น/ไม่เคยอยู่สาขาที่ดูแลเลย = 404 (ไม่ตอบรายการว่างที่ชวนเข้าใจว่า "ไม่มีคำขอ")
 *   เคยยืมตัวเข้าสาขา = ผ่าน — ตัวอ่านตัดรายแถวตามสาขาของวันนั้นเอง
 */
export async function assertKnownEmployee(actor: ApiActor, viewer: HrViewer, id: string | undefined): Promise<void> {
  if (!id) return;
  const u = await employeeUnitsOf(ctxOf(actor), id);
  const scope = hrScopeOf(viewer).unitIds;
  if (!u || (scope !== "*" && ![u.unitId, ...u.borrowings.map((b) => b.unitId)].some((x) => !!x && scope.includes(x)))) throw hrNotFound();
}
/** วันไทยนี้พนักงานอยู่สาขาที่ผู้ดูดูแลไหม (ยืมตัวชนะสาขาประจำ — ปฏิทินเดือนใช้กติกาเดียวกัน) · ไม่พบพนักงาน = null */
export async function dayInScope(actor: ApiActor, viewer: HrViewer, id: string): Promise<((day: string) => boolean) | null> {
  const e = await tenantDb(ctxOf(actor)).hrEmployee.findFirst({ where: { id }, select: { unitId: true, active: true, employmentStatus: true, units: { select: { id: true, unitId: true, fromDate: true, toDate: true }, take: 200 } } });
  if (!e || isEndedEmployee(e)) return null;
  const scope = hrScopeOf(viewer).unitIds;
  return (day) => {
    if (scope === "*") return true;
    const u = unitOfDay(e, day);
    return !!u && scope.includes(u);
  };
}
/** สาขาที่ขอ (ไม่ส่ง = null) — สาขาของร้านอื่น/นอกขอบเขต/ไม่มีจริง = 404 (ไม่ตกไปเป็น "ทุกสาขา" เงียบ ๆ) */
export async function askedUnit(actor: ApiActor, viewer: HrViewer, unitId: string | undefined): Promise<string | null> {
  if (!unitId) return null;
  if (!(await homeUnitTarget(ctxOf(actor), hrScopeOf(viewer), unitId)).ok) throw hrNotFound();
  return unitId;
}
