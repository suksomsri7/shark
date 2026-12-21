import { notFound } from "next/navigation";
import TripsForbidden from "@/components/trips/TripsForbidden";
import SupplierForm from "@/components/trips/SupplierForm";
import { getSupplier } from "@/lib/modules/supplier";
import { supplierPage } from "../_vm";

// TRIPS S1.1 b1 ▸ หน้า "ข้อมูลผู้ให้บริการ" (แก้/เก็บ/คืน · updateSupplier) — ของร้านอื่น/ไม่มีจริง ⇒ not-found ในกรอบแอป · ผู้ดูอย่างเดียวเห็นชื่อ รหัส สถานะ (OQ281)
export default async function TripsSupplierEditPage({ params }: { params: Promise<{ unitSlug: string; supplierId: string }> }) {
  const { unitSlug, supplierId } = await params;
  const p = await supplierPage(unitSlug);
  if (!p) return <TripsForbidden />;
  const r = await getSupplier(p.ctx, { unitId: p.unitId, supplierId: supplierId.slice(0, 100) });
  if (!r.ok) {
    if (r.code === "FORBIDDEN") return <TripsForbidden />;
    notFound();
  }
  return <SupplierForm unitSlug={unitSlug} supplier={r.supplier} canEdit={r.canEdit} />;
}
