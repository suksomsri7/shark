// units.ts — สาขาที่คนนี้ลงรายการของระบบสมาชิกได้ (native M5a รอบ 2 · ตัวเลือกสาขาของจอแอป)
//
// = สาขาที่ผูกกับระบบสมาชิกนี้ ∩ สาขาที่คนนี้ดูแล · ไม่ขึ้นกับสวิตช์ "เห็นสมาชิกข้ามสาขา" (เห็นได้ ≠ ลงรายการแทนสาขาอื่นได้)

import { unitsForSystem } from "@/lib/modules/system";
import { coversUnit, isUnitScoped, type MemberActor } from "./access";
import { prisma } from "./db";
import { MemberInputError } from "./errors";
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

/**
 * ชื่อสาขาที่คนพิมพ์: ไม่สนตัวพิมพ์ใหญ่เล็ก ช่องว่างเกิน และวิธีพิมพ์สระอำ
 * NFKC แยก "ำ" เป็น "ํ" + "า" แต่ไม่สลับลำดับกับวรรณยุกต์ ("น้ำ" → น ้ ํ า · พิมพ์แยกเองมักได้ น ํ ้ า) จึงย้ายวรรณยุกต์มาไว้หน้า "ํ" เอง
 */
const nameKey = (s: string): string =>
  s.normalize("NFKC").replace(/\u0E4D([\u0E48-\u0E4B])/g, "$1\u0E4D").trim().replace(/\s+/g, " ").toLowerCase();

/**
 * ตัวแปลง "สาขาที่เขียนในไฟล์" → รหัสสาขา (นำเข้าไฟล์ · รอบ 16จ): รหัสภายในของร้านนี้ หรือชื่อสาขาที่ใช้กับระบบสมาชิกนี้
 * ไม่พบ/ชื่อซ้ำกันหลายสาขา = `MemberInputError` ที่บอกชื่อนั้น (ผู้เรียกนับเป็นแถวผิดพลาด) · ไม่ตรวจว่าคนสั่งดูแลสาขานั้น — ด่านอยู่ที่ผู้เรียก
 */
export async function unitResolver(ctx: MemberCtx): Promise<(text: string) => string> {
  const linked = await unitsForSystem(ctx.tenantId, ctx.systemId);
  const units = await prisma.businessUnit.findMany({ where: { tenantId: ctx.tenantId }, select: { id: true, name: true, status: true } });
  const ids = new Set(units.map((u) => u.id));
  const byName = new Map<string, string[]>();
  for (const u of units) {
    if (u.status === "ARCHIVED" || (linked.length && !linked.includes(u.id))) continue;
    byName.set(nameKey(u.name), [...(byName.get(nameKey(u.name)) ?? []), u.id]);
  }
  return (text) => {
    if (ids.has(text)) return text;
    const hits = byName.get(nameKey(text)) ?? [];
    if (hits.length === 1) return hits[0]!;
    throw new MemberInputError(
      hits.length ? `มีสาขาชื่อ "${text}" มากกว่าหนึ่งสาขา — ตั้งชื่อสาขาไม่ให้ซ้ำกันก่อน หรือเลือกสาขาที่ช่อง "สาขาหลัก" ตอนนำเข้าแทน` : `ไม่พบสาขาชื่อ "${text}" ในระบบสมาชิกนี้ — ตรวจตัวสะกดให้ตรงกับชื่อสาขาของร้าน`,
    );
  };
}
