// เปิด/ปิดระบบของกิจการจากแอป (12 ธ.ค. 2026 · เจ้าของอนุมัติภาพ biz-switch-v2 จอ 3–4)
//   รายการ = ทะเบียน 24 ระบบ (SYSTEM_DEFS) เรียงตามทะเบียน · กลุ่ม business (BusinessUnit) / feature (AppSystem)
//   on = มีอย่างน้อย 1 ชุดที่ยังใช้งาน (unit ไม่ ARCHIVED · AppSystem active) — กติกาเดียวกับเมนู (loadNav / layout เว็บ)
//   soon = ยังไม่เปิดให้บริการ (status coming_soon) แตะไม่ได้ · locked = หน้า fixed (KB) เปิดให้ทุกร้านเสมอ ปิดไม่ได้
// เปิด: มีชุดเดิมที่เคยปิด ⇒ เปิดชุดล่าสุดคืน (ข้อมูลเดิมกลับมาครบ) · ไม่มี ⇒ สร้างใหม่ชื่อตามทะเบียน (แบบ addSystemAction ของเว็บ)
// ปิด: ทุกชุดของประเภทนั้น — 🔴 ไม่ลบข้อมูล (feature active=false + ตัดการเชื่อมสาขา · business ARCHIVED) เหมือน removeSystemAction ของเว็บ
//   เจ้าของเท่านั้น (กติกาเดียวกับเว็บ) · เปิด = เจ้าของหรือผู้จัดการ
import type { SystemType, UnitType } from "@prisma/client";
import { prisma } from "@/lib/core/db";
import { slugify } from "@/lib/slug";
import { AVAILABLE_BUSINESS, AVAILABLE_FEATURE, SYSTEM_DEFS, isFixedPageSystem, systemDef } from "@/lib/systems";
import { createSystemAutoLink, linkUnit } from "@/lib/modules/system/service";

export type CatalogItem = { code: string; kind: "business" | "feature"; label: string; on: boolean; soon: boolean; locked: boolean };

export class CatalogError extends Error {
  constructor(
    public code: "unknown" | "soon" | "locked" | "owner_only" | "limit",
    message: string,
  ) {
    super(message);
  }
}

export async function systemCatalog(tenantId: string): Promise<CatalogItem[]> {
  const [units, systems] = await Promise.all([
    prisma.businessUnit.findMany({ where: { tenantId, status: { not: "ARCHIVED" } }, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }], select: { type: true, name: true } }),
    prisma.appSystem.findMany({ where: { tenantId, active: true }, orderBy: { createdAt: "asc" }, select: { type: true, name: true } }),
  ]);
  // ระบบที่เปิดอยู่ใช้ชื่อที่ร้านตั้งเอง (ชุดแรก · ตรงกับแถบบน) · ที่ปิด = ชื่อตามทะเบียน
  const live = new Map<string, string>();
  for (const x of [...units, ...systems]) if (!live.has(x.type)) live.set(x.type, x.name);
  return SYSTEM_DEFS.map((d) => {
    const soon = d.status !== "available";
    const locked = !soon && isFixedPageSystem(d.code);
    return { code: d.code, kind: d.kind, label: live.get(d.code) ?? d.label, soon, locked, on: !soon && (locked || live.has(d.code)) };
  });
}

export async function setSystemOn(tenantId: string, role: string, code: string, on: boolean, maxUnits: number): Promise<void> {
  const def = systemDef(code);
  if (!def) throw new CatalogError("unknown", "ไม่รู้จักระบบนี้");
  if (def.status !== "available") throw new CatalogError("soon", "ระบบนี้ยังไม่เปิดให้บริการ");
  if (isFixedPageSystem(code)) throw new CatalogError("locked", "ระบบนี้เปิดให้ทุกกิจการเสมอ");
  if (!on && role !== "OWNER") throw new CatalogError("owner_only", "เฉพาะเจ้าของกิจการเท่านั้นที่ปิดระบบได้");

  if (def.kind === "business") {
    const type = code as UnitType;
    if (!AVAILABLE_BUSINESS.has(type)) throw new CatalogError("soon", "ระบบนี้ยังไม่เปิดให้บริการ");
    if (!on) {
      await prisma.businessUnit.updateMany({ where: { tenantId, type, status: { not: "ARCHIVED" } }, data: { status: "ARCHIVED" } });
      return;
    }
    if (await prisma.businessUnit.count({ where: { tenantId, type, status: { not: "ARCHIVED" } } })) return;
    const count = await prisma.businessUnit.count({ where: { tenantId, status: { not: "ARCHIVED" } } });
    if (count >= maxUnits) throw new CatalogError("limit", "เปิดระบบหน้าร้านได้สูงสุดตามแพ็กเกจแล้ว");
    const old = await prisma.businessUnit.findFirst({ where: { tenantId, type, status: "ARCHIVED" }, orderBy: { updatedAt: "desc" }, select: { id: true } });
    if (old) {
      await prisma.businessUnit.update({ where: { id: old.id }, data: { status: "ACTIVE" } });
      return;
    }
    const base = slugify(def.label, "unit");
    let slug = base;
    for (let i = 0; i < 6; i++) {
      if (!(await prisma.businessUnit.findUnique({ where: { tenantId_slug: { tenantId, slug } }, select: { id: true } }))) break;
      slug = `${base}-${Math.random().toString(36).slice(2, 5)}`;
    }
    await prisma.businessUnit.create({ data: { tenantId, type, name: def.label, slug, sortOrder: count } });
    return;
  }

  const type = code as SystemType;
  if (!AVAILABLE_FEATURE.has(type)) throw new CatalogError("soon", "ระบบนี้ยังไม่เปิดให้บริการ");
  if (!on) {
    const ids = (await prisma.appSystem.findMany({ where: { tenantId, type, active: true }, select: { id: true } })).map((s) => s.id);
    if (!ids.length) return;
    // ตัดการเชื่อมสาขาก่อน (สาขาจะไม่ชี้ไปที่ระบบที่ปิดแล้ว) — เหมือน removeSystemAction
    await prisma.appSystemUnit.deleteMany({ where: { tenantId, systemId: { in: ids } } });
    await prisma.appSystem.updateMany({ where: { tenantId, id: { in: ids } }, data: { active: false } });
    return;
  }
  if (await prisma.appSystem.count({ where: { tenantId, type, active: true } })) return;
  const old = await prisma.appSystem.findFirst({ where: { tenantId, type, active: false }, orderBy: { updatedAt: "desc" }, select: { id: true } });
  if (!old) {
    await createSystemAutoLink(tenantId, type, def.label);
    return;
  }
  await prisma.appSystem.update({ where: { id: old.id }, data: { active: true } });
  // เชื่อมสาขาคืนเมื่อกิจการมีสาขาเดียว (กติกาเดียวกับ createSystemAutoLink)
  const units = await prisma.businessUnit.findMany({ where: { tenantId, status: { not: "ARCHIVED" } }, select: { id: true } });
  if (units.length === 1) await linkUnit(tenantId, old.id, units[0].id);
}
