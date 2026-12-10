import { notFound } from "next/navigation";
import TripsForbidden from "@/components/trips/TripsForbidden";
import VesselForm from "@/components/trips/VesselForm";
import { loadBoatOptions, loadVesselCards, vesselPage } from "../_vm";

// TRIPS L1.2 b1 ▸ หน้า "ข้อมูลเรือ" (ภาพ 09b-vessels B1 #4 · updateVessel) — แขกสูงสุดต่ำสุด = เตียงขายได้สูงสุดของผังที่เผยแพร่ (กฎ m4 ของบริการ)
export default async function TripsVesselEditPage({ params }: { params: Promise<{ unitSlug: string; vesselId: string }> }) {
  const { unitSlug, vesselId } = await params;
  const p = await vesselPage(unitSlug);
  if (!p) return <TripsForbidden />;
  const cards = await loadVesselCards(p);
  if ("code" in cards) {
    if (cards.code === "FORBIDDEN") return <TripsForbidden />;
    notFound();
  }
  const v = cards.find((c) => c.id === vesselId);
  if (!v) notFound();
  const boats = await loadBoatOptions(p, cards);
  const pubs = v.versions.filter((x) => x.status === "PUBLISHED");
  const top = pubs.sort((a, b) => b.sellable - a.sellable)[0];
  return <VesselForm unitSlug={unitSlug} mode="edit" vessel={v} boats={boats} canEdit={p.canEdit} canResourceEdit={p.canResourceEdit} minGuests={top ? { version: top.version, sellable: top.sellable } : null} />;
}
