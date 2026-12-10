import { notFound } from "next/navigation";
import TripsForbidden from "@/components/trips/TripsForbidden";
import CabinTypeList from "@/components/trips/CabinTypeList";
import { listCabinTypes } from "@/lib/modules/trips";
import { loadTypeUsage, loadVesselCards, vesselPage } from "../_vm";

// TRIPS L1.2 b1 ▸ หน้า "ประเภทเคบิน" (ภาพ 09b-cabin-types B2 #1) — listCabinTypes (?vessel= = ประเภทของลำนั้น + ใช้ร่วม) + การใช้ในผังของแต่ละลำ
export default async function TripsCabinTypesPage({ params, searchParams }: { params: Promise<{ unitSlug: string }>; searchParams: Promise<{ [k: string]: string | string[] | undefined }> }) {
  const { unitSlug } = await params;
  const sp = await searchParams;
  const p = await vesselPage(unitSlug);
  if (!p) return <TripsForbidden />;
  const cards = await loadVesselCards(p);
  if ("code" in cards) {
    if (cards.code === "FORBIDDEN") return <TripsForbidden />;
    notFound();
  }
  const vf = typeof sp.vessel === "string" && cards.some((c) => c.id === sp.vessel && c.status === "ACTIVE") ? sp.vessel : null;
  const r = await listCabinTypes(p.ctx, { unitId: p.unitId, ...(vf ? { vesselId: vf } : {}) });
  if (!r.ok) {
    if (r.code === "FORBIDDEN") return <TripsForbidden />;
    notFound();
  }
  const usage = await loadTypeUsage(p, cards);
  return <CabinTypeList unitSlug={unitSlug} types={r.items} cards={cards} usage={usage} vesselFilter={vf} canEdit={p.canEdit} />;
}
