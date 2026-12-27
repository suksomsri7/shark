// แผ่น "แก้ชื่อ มูลค่า วันปิด" ของดีล: ตรวจก่อนส่ง + ช่องในแผ่น → เนื้อของ deals.update — ล้วน ไม่แตะ React (ส่งช่องไหนเมื่อไร = editForm.ts)
import { bahtText, hasMasked } from "./dealMoney";
import { kindOf } from "./dealMenu";
import type { Deal } from "./dealStore";
import { DEAL_MAX_SATANG, satangOf } from "./format";
import type { CrmKey } from "./strings";

export type DealFields = { title: string; value: string; closeAt: string };
export const fieldsOf = (d: Pick<Deal, "title" | "valueSatang" | "closeAt">): DealFields => ({ title: d.title, value: bahtText(d.valueSatang), closeAt: d.closeAt ?? "" });
/** ช่องที่แก้ไม่ได้ + เหตุผล: ชื่อที่ถูกปิดเบอร์ (ส่งกลับ = ทับชื่อจริง) · มูลค่าที่คิดจากรายการ · ดีลที่ปิดแล้ว */
export const lockedFields = (d: Pick<Deal, "title" | "items" | "stageId" | "stages">): { title: CrmKey | null; value: CrmKey | null } => ({ title: hasMasked(d.title) ? "hiddenTitle" : null, value: kindOf(d) !== "OPEN" ? "valueClosed" : d.items.length ? "valueFromLines" : null });
/** มูลค่าว่าง = ไม่ส่งเงียบ ๆ ไม่ได้ (null แปลว่าไม่เปลี่ยน ผู้ใช้จะเข้าใจว่าล้างแล้ว) */
export function valueProblem(value: string): CrmKey | null {
  const s = satangOf(value);
  return s === null ? "needValue" : s > DEAL_MAX_SATANG ? "tooMuch" : null;
}
export function dealPatch(body: Record<string, unknown>): { title?: string; valueSatang?: number; expectedCloseAt?: string | null } {
  return {
    ...(typeof body.title === "string" ? { title: body.title } : {}),
    ...(typeof body.value === "string" ? { valueSatang: satangOf(body.value)! } : {}),
    ...("closeAt" in body ? { expectedCloseAt: body.closeAt as string | null } : {}),
  };
}
