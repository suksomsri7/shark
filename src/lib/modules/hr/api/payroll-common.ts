// payroll-common.ts — ของร่วมของ op เงินเดือน (ใบ HRAPI-6): ด่านของคน · คำปฏิเสธของตัวห่อ → HTTP · ชื่อพนักงาน · พนักงานในขอบเขตค่าจ้าง
import type { ApiActor } from "@/lib/api/actor";
import { tenantDb } from "@/lib/core/db";
import { bankGateOf } from "../bank-files/service";
import { GATE_CODE, type GatedFail } from "../gated-common";
import { BAD_CURSOR } from "../payroll-pages";
import { hrScopeOf, payScopeWhere } from "../scope";
import { canReadWorkEntries } from "../work-entries";
import { payView, type HrOpMeta, type HrViewer } from "./access";
import { hrCan, hrPersonOf } from "./actor";
import { hrForbidden, hrNotFound, hrResultRefusal } from "./http-errors";
import { HR_ID } from "./op";
import { badCursor } from "./paging";
import type { NameOf } from "./serialize-payroll";

export const PAY_TEST = "qc-hr-api-6";
/** scope ของคีย์สำหรับการอ่านทุกตัวในใบนี้ (ชุด hr-payroll-manage — ยินยอม + มีวันหมดอายุ) */
export const PAY_SCOPE = "hr.payrun.read";
export const ID = HR_ID;

/** ด่านของหน้า /hr/payroll ต่อส่วน — `money: true` ทุกตัว: คนใช้ได้เฉพาะแชทส่วนตัว */
export const PAY_VIEWER = { personKeys: ["hr.payroll.read"], personGate: payView, money: true } as const satisfies Partial<HrOpMeta>;
/** ชั่วโมงทำงาน/สรุปหักสาย (canReadWorkEntries): ผู้ดูเงินเดือน + ผู้จัดการ (เห็นนาที ไม่เห็นเงิน) */
export const HOURS_VIEWER = { personKeys: ["hr.payroll.read", "hr.employee.create"], personGate: (v: HrViewer): boolean => canReadWorkEntries(v), money: true } as const satisfies Partial<HrOpMeta>;
/** ไฟล์โอน · แบบยื่น · หนังสือรับรอง · ยอดยกมา (bankGateOf): เจ้าของร้าน หรือ อ่าน+จ่ายเงินเดือนที่ให้ชัด และดูแลทุกสาขา */
export const STATUTORY_VIEWER = { personKeys: ["hr.payroll.pay"], personGate: (v: HrViewer): boolean => bankGateOf(v), money: true } as const satisfies Partial<HrOpMeta>;

/** คำปฏิเสธของตัวห่อ/ตัวอ่าน → HTTP (นอกขอบเขต = 404 เดียวกับไม่มี) */
export function assertRead<T extends object>(r: T | GatedFail | { ok: false; code?: string; reason?: string }): asserts r is Exclude<T, { ok: false }> {
  if ((r as { ok?: unknown }).ok !== false) return;
  const f = r as { code?: string; reason?: string };
  if (f.code === BAD_CURSOR) throw badCursor();
  if (f.code === undefined || f.code === "NO" || f.code === GATE_CODE.notFound || f.code === GATE_CODE.payScope || f.code === GATE_CODE.otherBranch || f.code === GATE_CODE.unassigned) throw hrNotFound();
  if (f.code === GATE_CODE.forbidden || f.code === GATE_CODE.actor || f.code === GATE_CODE.allBranches) throw hrForbidden(f.reason ?? "บัญชีนี้ยังไม่มีสิทธิ์ดูข้อมูลนี้ในระบบงานบุคคล — ขอสิทธิ์จากเจ้าของร้าน", "The payroll screen does not show this to the acting person.");
  throw hrResultRefusal(f as Record<string, unknown>);
}

/** ตัวกรองที่ใช้จริงของการอ่าน → ช่องในประวัติ (ไม่ใช้ = ไม่มีช่อง) */
export const filtersOf = (f: Readonly<Record<string, string | null | undefined>>): Record<string, string> => Object.fromEntries(Object.entries(f).filter((e): e is [string, string] => typeof e[1] === "string" && e[1] !== ""));
/** ชื่อของพนักงานชุดนี้ — คีย์ที่ไม่มี hr.employee.read ได้ null ทุกคน */
export const seesNames = (actor: ApiActor): boolean => hrPersonOf(actor) !== null || hrCan(actor, "hr.employee.read");
export async function namesFor(actor: ApiActor, ids: readonly string[]): Promise<NameOf> {
  if (!seesNames(actor) || !ids.length) return () => null;
  const db = tenantDb({ tenantId: actor.tenantId, systemId: actor.systemId });
  const map = new Map<string, string>();
  const uniq = [...new Set(ids)];
  for (let i = 0; i < uniq.length; i += 1_000) for (const e of await db.hrEmployee.findMany({ where: { id: { in: uniq.slice(i, i + 1_000) } }, select: { id: true, name: true } })) map.set(e.id, e.name);
  return (id) => map.get(id) ?? null;
}
export const nameFrom = (actor: ApiActor, rows: readonly { employeeId: string; name: string }[]): NameOf => {
  const map = new Map(seesNames(actor) ? rows.map((r) => [r.employeeId, r.name]) : []);
  return (id) => map.get(id) || null;
};

/** พนักงานในขอบเขตค่าจ้างของผู้ดู (สาขาประจำ — ยืมตัวไม่นับ · รวมคนที่พ้นสภาพ: ยังมีเงินเดือนย้อนหลัง) — ไม่ใช่ = 404 */
export async function assertPayEmployee(actor: ApiActor, viewer: HrViewer, id: string | undefined): Promise<void> {
  if (!id) return;
  if (!(await tenantDb({ tenantId: actor.tenantId, systemId: actor.systemId }).hrEmployee.findFirst({ where: { AND: [{ id }, payScopeWhere(hrScopeOf(viewer))] }, select: { id: true } }))) throw hrNotFound();
}
