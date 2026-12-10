import { notFound } from "next/navigation";
import TripsForbidden from "@/components/trips/TripsForbidden";
import CabinTypeForm from "@/components/trips/CabinTypeForm";
import { listCabinTypes } from "@/lib/modules/trips";
import { loadVesselCards, vesselPage } from "../../_vm";

// TRIPS L1.2 b1 ▸ หน้า "เพิ่มประเภทเคบิน" (ภาพ 09b-cabin-types B2 #3 · createCabinType) — ?vessel= = ตั้งต้นเป็นเฉพาะเรือลำนั้น
export default async function TripsCabinTypeNewPage({ params, searchParams }: { params: Promise<{ unitSlug: string }>; searchParams: Promise<{ [k: string]: string | string[] | undefined }> }) {
  const { unitSlug } = await params;
  const sp = await searchParams;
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
  return <CabinTypeForm unitSlug={unitSlug} mode="add" type={null} types={r.items} cards={cards} usage={{}} presetVessel={typeof sp.vessel === "string" ? sp.vessel : null} canEdit={p.canEdit} />;
}
