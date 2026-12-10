import { notFound } from "next/navigation";
import TripsForbidden from "@/components/trips/TripsForbidden";
import VesselList, { type VesselFilter } from "@/components/trips/VesselList";
import { loadVesselCards, vesselPage } from "./_vm";

// TRIPS L1.2 b1 ▸ หน้า "เรือของร้าน" (ภาพ 09b-vessels B1) — หน้าบาง: ด่าน → listVessels + getVessel ต่อลำ → คอมโพเนนต์ · ?f=active|archived (ไม่มี = ทั้งหมด)
export default async function TripsVesselsPage({ params, searchParams }: { params: Promise<{ unitSlug: string }>; searchParams: Promise<{ [k: string]: string | string[] | undefined }> }) {
  const { unitSlug } = await params;
  const sp = await searchParams;
  const p = await vesselPage(unitSlug);
  if (!p) return <TripsForbidden />;
  const cards = await loadVesselCards(p);
  if ("code" in cards) {
    if (cards.code === "FORBIDDEN") return <TripsForbidden />;
    notFound();
  }
  const f = sp.f === "active" || sp.f === "archived" ? (sp.f as VesselFilter) : "all";
  return <VesselList unitSlug={unitSlug} cards={cards} filter={f} canEdit={p.canEdit} />;
}
