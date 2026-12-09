import { notFound } from "next/navigation";
import { requireUnit } from "@/lib/core/context";
import { loadTripImportVM } from "@/lib/modules/trips";
import { undoTripImportAction } from "@/lib/modules/trips/import-actions";
import TripsForbidden from "@/components/trips/TripsForbidden";
import ImportHistory from "@/components/trips/import/ImportHistory";

// TRIPS T1.10d ▸ ประวัติการนำเข้าจาก Excel/CSV (ภาพ 07-import ฉาก A · 07-import-states ฉาก F L) — หน้าบาง: ตัวโหลด VM (ด่านสิทธิ์ในบริการ) → คอมโพเนนต์
//   ไม่มี trips.import ⇒ หน้าไม่พบ (ลิงก์ตรงไม่บอกว่ามีหน้า) · ไม่มีแท็บใหม่ — เข้าจากปุ่มบนหน้าสินค้า/รอบ/การจอง + รายการ "ทำต่อเมื่อพร้อม" (มติรอบ 7 ข้อ 1)
//   action ผูก unitSlug ของหน้า (ด่าน trips.import ใน action + บริการตรวจสิทธิ์ย้อนต่อชนิดซ้ำ)
export default async function TripsImportPage({ params }: { params: Promise<{ unitSlug: string }> }) {
  const { unitSlug } = await params;
  const { auth, unit } = await requireUnit(unitSlug);
  const r = await loadTripImportVM({ tenantId: auth.active.tenantId, actorUserId: auth.user.id }, { unitId: unit.id });
  if (!r.ok) {
    if (r.code === "FORBIDDEN") return <TripsForbidden />;
    notFound();
  }
  const anyUndo = Object.values(r.vm.caps.undo).some(Boolean);
  return <ImportHistory vm={r.vm} unitSlug={unitSlug} undo={anyUndo ? undoTripImportAction.bind(null, unitSlug) : null} />;
}
