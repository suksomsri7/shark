// TRIPS T1.10d ▸ ไฟล์ตัวอย่างต่อชนิด (.csv) — ด่านเดียวกับหน้า: requireUnit + บริการ (trips.import) ไม่ผ่าน ⇒ 404 · ไม่มีข้อมูลของร้าน
import { notFound } from "next/navigation";
import { requireUnit } from "@/lib/core/context";
import { tripImportTemplateCsv } from "@/lib/modules/trips";

export async function GET(_req: Request, { params }: { params: Promise<{ unitSlug: string; kind: string }> }) {
  const { unitSlug, kind } = await params;
  const { auth, unit } = await requireUnit(unitSlug);
  if (unit.type !== "TRIPS") notFound();
  const r = await tripImportTemplateCsv({ tenantId: auth.active.tenantId, actorUserId: auth.user.id }, { unitId: unit.id, kind: String(kind).slice(0, 20) });
  if (!r.ok) notFound();
  return new Response(r.csv, {
    status: 200,
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${r.fileName}"`, "Cache-Control": "private, no-store" },
  });
}
