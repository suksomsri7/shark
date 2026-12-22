import { notFound } from "next/navigation";
import TripsForbidden from "@/components/trips/TripsForbidden";
import SupplierList, { type SupplierFilter } from "@/components/trips/SupplierList";
import { listSuppliers } from "@/lib/modules/supplier";
import { supplierPage, viewRowOf } from "./_vm";

// TRIPS S1.1 b1 ▸ หน้า "ผู้ให้บริการ" ใต้แท็บสินค้า (ต้นแบบ VesselList + ภาพ 09b-vessels) — หน้าบาง: ด่าน → listSuppliers → คอมโพเนนต์ · ?f=active|archived (ไม่มี = ทั้งหมด) · ?q=
export default async function TripsSuppliersPage({ params, searchParams }: { params: Promise<{ unitSlug: string }>; searchParams: Promise<{ [k: string]: string | string[] | undefined }> }) {
  const { unitSlug } = await params;
  const sp = await searchParams;
  const p = await supplierPage(unitSlug);
  if (!p) return <TripsForbidden />;
  const q = typeof sp.q === "string" ? sp.q.trim().slice(0, 100) : "";
  const r = await listSuppliers(p.ctx, { unitId: p.unitId, ...(q ? { q } : {}) });
  if (!r.ok) {
    if (r.code === "FORBIDDEN") return <TripsForbidden />;
    notFound();
  }
  const f = sp.f === "active" || sp.f === "archived" ? (sp.f as SupplierFilter) : "all";
  return <SupplierList unitSlug={unitSlug} items={r.canEdit ? r.items : r.items.map(viewRowOf)} canEdit={r.canEdit} truncated={r.truncated} filter={f} q={q} />;
}
