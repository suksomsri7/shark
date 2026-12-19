import { notFound } from "next/navigation";
import { requireUnit } from "@/lib/core/context";
import { tripsPageGate } from "@/lib/modules/trips";
import BerthNoAccess from "@/components/trips/berths/BerthNoAccess";
import BerthMapScreen from "@/components/trips/berths/BerthMapScreen";
import { loadBerthsAction } from "./actions";

const CTL_RE = /[\u0000-\u001f\u007f]/;

// TRIPS L1.4 b1 ▸ ผังเตียงของรอบ ฝั่งร้าน (ภาพ 08b ฉาก B1 B2 B3 · ใบ L1.4-current §6) — หน้าบาง: ด่านหน้า trips → ผังที่ตัดตามสิทธิ์แล้ว (server action ของหน้า) → คอมโพเนนต์
//   เส้นทางต่อจากหน้ารอบ (departures/[departureId]/{ops,manifest,costs,close}) · รอบของหน่วย/ร้านอื่น หรือรอบนับที่นั่ง ⇒ notFound() · ไม่มีสิทธิ์ ⇒ <BerthNoAccess> (บอกว่าต้องมีสิทธิ์ดูรอบ)
export default async function TripsDepartureBerthsPage({ params }: { params: Promise<{ unitSlug: string; departureId: string }> }) {
  const { unitSlug, departureId } = await params;
  const { auth, unit } = await requireUnit(unitSlug);
  const g = await tripsPageGate({ tenantId: auth.active.tenantId, actorUserId: auth.user.id }, { unitId: unit.id, page: "departures" });
  if (!g.ok) {
    if (g.code === "FORBIDDEN") return <BerthNoAccess />;
    notFound();
  }
  if (departureId.length < 1 || departureId.length > 128 || CTL_RE.test(departureId)) notFound();
  const r = await loadBerthsAction(unitSlug, { departureId });
  if (!r.ok) {
    if (r.code === "FORBIDDEN") return <BerthNoAccess />;
    notFound();
  }
  return <BerthMapScreen unitSlug={unitSlug} initial={r.map} />;
}
