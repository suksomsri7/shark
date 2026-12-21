import TripsForbidden from "@/components/trips/TripsForbidden";
import SupplierForm from "@/components/trips/SupplierForm";
import { supplierPage } from "../_vm";

// TRIPS S1.1 b1 ▸ หน้า "เพิ่มผู้ให้บริการ" (ต้นแบบ AgentsAccounts + ภาพ 04c-shop-agents · createSupplier) — ไม่มีสิทธิ์แก้ทะเบียน ⇒ TripsForbidden
export default async function TripsSupplierNewPage({ params }: { params: Promise<{ unitSlug: string }> }) {
  const { unitSlug } = await params;
  const p = await supplierPage(unitSlug);
  if (!p) return <TripsForbidden />;
  if (!p.canEdit) return <TripsForbidden />;
  return <SupplierForm unitSlug={unitSlug} supplier={null} canEdit />;
}
