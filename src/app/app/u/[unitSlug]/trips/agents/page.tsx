import { notFound, redirect } from "next/navigation";
import { requireUnit } from "@/lib/core/context";
import { tripsPageGate } from "@/lib/modules/trips";
import TripsForbidden from "@/components/trips/TripsForbidden";

// TRIPS A1.8b ▸ แท็บ "เอเจนซี่" เปิดด้วยแถบย่อยแรก "ลิงก์ขาย" (ภาพ 04b) — "บัญชีและสัญญา" ยังไม่เปิด (A1.2 · เร็ว ๆ นี้) · ผ่านด่าน tripsPageGate ก่อนพาไป ◂
export default async function TripsAgentsPage({ params }: { params: Promise<{ unitSlug: string }> }) {
  const { unitSlug } = await params;
  const { auth, unit } = await requireUnit(unitSlug);
  const g = await tripsPageGate({ tenantId: auth.active.tenantId, actorUserId: auth.user.id }, { unitId: unit.id, page: "agents" });
  if (!g.ok) {
    if (g.code === "FORBIDDEN") return <TripsForbidden />;
    notFound();
  }
  redirect(`/app/u/${encodeURIComponent(unitSlug)}/trips/agents/links`);
}
