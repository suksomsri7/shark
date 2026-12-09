import { notFound } from "next/navigation";
import { requireUnit } from "@/lib/core/context";
import { DEPARTURE_SELL_CHANNELS, tripsPageGate } from "@/lib/modules/trips";
import { loadCloseScreenVM } from "@/lib/modules/trips/close-screens";
import TripsForbidden from "@/components/trips/TripsForbidden";
import CloseScreen from "@/components/trips/close/CloseScreen";

const CTL_RE = /[\u0000-\u001f\u007f]/;

// TRIPS T1.5 รอบ b ▸ ปิดทริปของรอบ (ภาพ 12b ฉาก 7–8) — หน้าบาง: ด่านหน้า trips → ตัวโหลด (สิทธิ์ดูรอบหรือปิดทริป · ร้าน/หน่วยจาก membership) → คอมโพเนนต์
//   ไม่มีสิทธิ์ปิด ⇒ ดูอย่างเดียว (E9) · รอบของหน่วยอื่น/ร้านอื่น/ไม่มี ⇒ notFound() · ตัวโหลดใช้นาฬิกาจริง (หน้าไม่ส่งเวลา)
export default async function TripsDepartureClosePage({ params }: { params: Promise<{ unitSlug: string; departureId: string }> }) {
  const { unitSlug, departureId } = await params;
  const { auth, unit } = await requireUnit(unitSlug);
  const ctx = { tenantId: auth.active.tenantId, actorUserId: auth.user.id };
  const g = await tripsPageGate(ctx, { unitId: unit.id, page: "departures" });
  if (!g.ok) {
    if (g.code === "FORBIDDEN") return <TripsForbidden />;
    notFound();
  }
  if (departureId.length < 1 || departureId.length > 128 || CTL_RE.test(departureId)) notFound();
  const r = await loadCloseScreenVM(ctx, { unitId: unit.id, departureId });
  if (!r.ok) {
    if (r.code === "FORBIDDEN") return <TripsForbidden />;
    notFound();
  }
  const channels: readonly string[] = DEPARTURE_SELL_CHANNELS;
  return <CloseScreen key={`${r.vm.preview?.planHash ?? ""}:${r.vm.closed?.closedAt.time ?? ""}:${r.vm.bookings.map((b) => `${b.status}${b.accountingState}`).join("")}`} unitSlug={unitSlug} vm={r.vm} channels={channels} />;
}
