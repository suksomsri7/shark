import { notFound } from "next/navigation";
import { requireUnit } from "@/lib/core/context";
import { tripsPageGate } from "@/lib/modules/trips";
import { loadStaffCheckinRoster } from "@/lib/platform/trips-crew";
import TripsForbidden from "@/components/trips/TripsForbidden";
import OpsStaff from "@/components/trips/ops/OpsStaff";
import type { OpsRoster } from "@/components/trips/ops/OpsScreen";

const CTL_RE = /[\u0000-\u001f\u007f]/;

// TRIPS T1.5 รอบ b ▸ เช็กอินขึ้นเรือของพนักงานที่มีบัญชี (ภาพ 12b ก · ใบ §5 แถวแรก) — หน้าบาง: ด่านหน้า trips → รายชื่อ (trips.ops.checkin หรือ trips.departure.view
//   · ร้าน/หน่วยจาก membership สด · voucherDigest ต่อแถว) → คอมโพเนนต์ · รอบของหน่วย/ร้านอื่น ⇒ notFound() · ไม่มีสิทธิ์ ⇒ <TripsForbidden>
export default async function TripsDepartureOpsPage({ params }: { params: Promise<{ unitSlug: string; departureId: string }> }) {
  const { unitSlug, departureId } = await params;
  const { auth, unit } = await requireUnit(unitSlug);
  const ctx = { tenantId: auth.active.tenantId, actorUserId: auth.user.id };
  const g = await tripsPageGate(ctx, { unitId: unit.id, page: "departures" });
  if (!g.ok) {
    if (g.code === "FORBIDDEN") return <TripsForbidden />;
    notFound();
  }
  if (departureId.length < 1 || departureId.length > 128 || CTL_RE.test(departureId)) notFound();
  const r = await loadStaffCheckinRoster({ tenantId: auth.active.tenantId, unitId: unit.id, channel: "COUNTER", actor: { kind: "STAFF", userId: auth.user.id } }, { departureId });
  if (!r.ok) {
    if (r.code === "FORBIDDEN") return <TripsForbidden />;
    notFound();
  }
  return <OpsStaff unitSlug={unitSlug} userId={auth.user.id} departureId={departureId} initial={r.vm as unknown as OpsRoster} />;
}
