import { notFound } from "next/navigation";
import TripsForbidden from "@/components/trips/TripsForbidden";
import VesselForm from "@/components/trips/VesselForm";
import { loadBoatOptions, loadVesselCards, vesselPage } from "../_vm";

// TRIPS L1.2 b1 ▸ หน้า "เพิ่มเรือ" (ภาพ 09b-vessels B1 #3 · createVessel) — ตัวเลือกผูกเรือจาก listResources(BOAT) + ลำที่ผูกแล้ว
export default async function TripsVesselNewPage({ params }: { params: Promise<{ unitSlug: string }> }) {
  const { unitSlug } = await params;
  const p = await vesselPage(unitSlug);
  if (!p) return <TripsForbidden />;
  const cards = await loadVesselCards(p);
  if ("code" in cards) {
    if (cards.code === "FORBIDDEN") return <TripsForbidden />;
    notFound();
  }
  const boats = await loadBoatOptions(p, cards);
  return <VesselForm unitSlug={unitSlug} mode="add" vessel={null} boats={boats} canEdit={p.canEdit} canResourceEdit={p.canResourceEdit} minGuests={null} />;
}
