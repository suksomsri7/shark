import { notFound } from "next/navigation";
import TripsForbidden from "@/components/trips/TripsForbidden";
import CabinTypeForm from "@/components/trips/CabinTypeForm";
import { listCabinTypes } from "@/lib/modules/trips";
import { loadTypeUsage, loadVesselCards, vesselPage } from "../../_vm";

// TRIPS L1.2 b1 ▸ หน้า "แก้ประเภท" (ภาพ 09b-cabin-types B2 #2 · updateCabinType) — ไม่มีบริการอ่านประเภทเดียว ⇒ หาจาก listCabinTypes ของหน่วย
export default async function TripsCabinTypeEditPage({ params }: { params: Promise<{ unitSlug: string; typeId: string }> }) {
  const { unitSlug, typeId } = await params;
  const p = await vesselPage(unitSlug);
  if (!p) return <TripsForbidden />;
  const cards = await loadVesselCards(p);
  if ("code" in cards) {
    if (cards.code === "FORBIDDEN") return <TripsForbidden />;
    notFound();
  }
  const r = await listCabinTypes(p.ctx, { unitId: p.unitId });
  if (!r.ok) {
    if (r.code === "FORBIDDEN") return <TripsForbidden />;
    notFound();
  }
  const type = r.items.find((x) => x.id === typeId);
  if (!type) notFound();
  const usage = await loadTypeUsage(p, cards);
  return <CabinTypeForm unitSlug={unitSlug} mode="edit" type={type} types={r.items} cards={cards} usage={usage} presetVessel={null} canEdit={p.canEdit} />;
}
