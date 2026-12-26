// units.ts — สาขาที่คนนี้ลงรายการของระบบสมาชิกได้ (native M5a รอบ 2 · ตัวเลือกสาขาของจอแอป)
//
// = สาขาที่ผูกกับระบบสมาชิกนี้ ∩ สาขาที่คนนี้ดูแล · ไม่ขึ้นกับสวิตช์ "เห็นสมาชิกข้ามสาขา" (เห็นได้ ≠ ลงรายการแทนสาขาอื่นได้)

import { unitsForSystem } from "@/lib/modules/system";
import { coversUnit, isUnitScoped, type MemberActor } from "./access";
import { prisma } from "./db";
import type { MemberCtx } from "./profile";

export async function actionUnits(ctx: MemberCtx, actor: MemberActor): Promise<{ items: { id: string; name: string }[]; scoped: boolean }> {
  const linked = await unitsForSystem(ctx.tenantId, ctx.systemId);
  const units = await prisma.businessUnit.findMany({
    // ระบบที่ยังไม่ผูกสาขาใด = ใช้ได้ทุกสาขาของร้าน (เหมือนตัวกรองสาขาของแท็บประวัติ)
    where: { tenantId: ctx.tenantId, status: { not: "ARCHIVED" }, ...(linked.length ? { id: { in: linked } } : {}) },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    select: { id: true, name: true },
  });
  return { items: units.filter((u) => coversUnit(actor, u.id)), scoped: isUnitScoped(actor) };
}
