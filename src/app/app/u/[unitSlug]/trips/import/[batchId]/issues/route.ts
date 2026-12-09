// TRIPS T1.10d ▸ ดาวน์โหลดรายการแถวที่มีปัญหา (.csv) ของการนำเข้า — ด่านเดียวกับหน้า: requireUnit + บริการ (trips.import · การนำเข้าของหน่วยนี้) ไม่ผ่าน ⇒ 404
//   เนื้อหา = tripImportIssuesCsv (BOM + ทุกเซลล์ผ่านตัวกันสูตร — CSV injection) · ไม่แคช
import { notFound } from "next/navigation";
import { requireUnit } from "@/lib/core/context";
import { tripImportIssuesCsv } from "@/lib/modules/trips";

export async function GET(_req: Request, { params }: { params: Promise<{ unitSlug: string; batchId: string }> }) {
  const { unitSlug, batchId } = await params;
  const { auth, unit } = await requireUnit(unitSlug);
  if (unit.type !== "TRIPS") notFound();
  const r = await tripImportIssuesCsv({ tenantId: auth.active.tenantId, actorUserId: auth.user.id }, { unitId: unit.id, batchId: String(batchId).slice(0, 64) });
  if (!r.ok) notFound();
  return new Response(r.csv, {
    status: 200,
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${r.fileName.replace(/[^A-Za-z0-9._-]/g, "_")}"`, "Cache-Control": "private, no-store" },
  });
}
