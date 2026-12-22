// read-scope.ts — ตัวช่วยร่วมของตัวอ่าน HRAPI-1: ผู้รับเห็นอะไรได้ · พนักงาน/สาขาที่ผู้ดูมองเห็น (ไม่พบ/นอกขอบเขต/ร้านอื่น = 404 ไบต์เดียวกัน)
import { tenantDb } from "@/lib/core/db";
import type { ApiActor } from "@/lib/api/actor";
import { employeeInScope, homeUnitTarget, hrScopeOf } from "../scope";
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
/** สาขาที่ขอ (ไม่ส่ง = null) — สาขาของร้านอื่น/นอกขอบเขต/ไม่มีจริง = 404 (ไม่ตกไปเป็น "ทุกสาขา" เงียบ ๆ) */
export async function askedUnit(actor: ApiActor, viewer: HrViewer, unitId: string | undefined): Promise<string | null> {
  if (!unitId) return null;
  if (!(await homeUnitTarget(ctxOf(actor), hrScopeOf(viewer), unitId)).ok) throw hrNotFound();
  return unitId;
}
