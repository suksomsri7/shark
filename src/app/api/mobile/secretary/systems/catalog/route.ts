// GET/POST /api/mobile/secretary/systems/catalog — เปิด/ปิดระบบของกิจการ (12 ธ.ค. 2026 · ภาพ biz-switch-v2 จอ 3–4)
//   กิจการ = x-tenant-id ของคำขอ (แอปส่ง id ของกิจการที่กด ▦ ได้โดยไม่ต้องสลับ) · OWNER/MANAGER เท่านั้น (อื่น ๆ 403)
//   GET  → { items: [{ code, kind, label, on, soon, locked }] (24 ตามทะเบียน), role }
//   POST { code, on } → items ใหม่ · ปิด = เจ้าของเท่านั้น · ไม่ลบข้อมูล (src/lib/mobile/system-catalog.ts)
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/core/db";
import { BIZ_DENY, BIZ_ROLES } from "@/lib/mobile/business-profile";
import { CatalogError, setSystemOn, systemCatalog } from "@/lib/mobile/system-catalog";
import { fail, forbidden, gate, ok, readBody, thrown, withRateLimit, withErrors } from "../../_shared";

const Body = z.object({ code: z.string().min(1).max(40), on: z.boolean() }).strict();

async function GET_(req: Request) {
  const a = await gate(req, null);
  if (!a.ok) return a.res;
  if (!BIZ_ROLES.has(a.c.m.role)) return forbidden(BIZ_DENY);
  return ok({ items: await systemCatalog(a.c.tenantId), role: a.c.m.role });
}

async function POST_(req: Request) {
  const a = await gate(req, null);
  if (!a.ok) return a.res;
  if (!BIZ_ROLES.has(a.c.m.role)) return forbidden(BIZ_DENY);
  const rl = await withRateLimit(`${a.c.tenantId}:${a.c.userId}`, "systems.catalog");
  if (rl) return rl;
  const b = await readBody(req, Body);
  if (!b.ok) return b.res;
  try {
    const t = await prisma.tenant.findUnique({ where: { id: a.c.tenantId }, select: { limits: true } });
    const maxUnits = (t?.limits as { maxUnits?: number } | null)?.maxUnits ?? 10;
    await setSystemOn(a.c.tenantId, a.c.m.role, b.v.code, b.v.on, maxUnits);
    // เมนูเว็บสร้างใน layout ของ /app ที่ถูกแคช — ล้างแบบเดียวกับ addSystemAction/removeSystemAction
    revalidatePath("/app", "layout");
    return ok({ items: await systemCatalog(a.c.tenantId), role: a.c.m.role });
  } catch (e) {
    if (e instanceof CatalogError) return e.code === "owner_only" ? forbidden(e.message) : fail(400, e.code, e.message);
    return thrown(e, "systems.catalog");
  }
}

export const GET = withErrors("secretary/systems/catalog GET", GET_);
export const POST = withErrors("secretary/systems/catalog POST", POST_);
