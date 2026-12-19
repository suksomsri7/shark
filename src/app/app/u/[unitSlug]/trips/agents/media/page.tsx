import { notFound } from "next/navigation";
import { requireUnit } from "@/lib/core/context";
import { tripsPageGate } from "@/lib/modules/trips";
import { loadAgentMediaVM } from "@/lib/modules/agency/media";
import { addAgentMediaAction, moveAgentMediaAction, removeAgentMediaAction, updateAgentMediaAction } from "@/lib/modules/agency/media-actions";
import TripsForbidden from "@/components/trips/TripsForbidden";
import AgentMedia from "@/components/trips/AgentMedia";

// TRIPS A2.4a ▸ จอ "สื่อการขายสำหรับเอเจนซี่" (ใบ A2.4 §2 · ต้นแบบ = agents/links) — หน้าบาง: ด่านแท็บ trips → ตัวโหลด VM (สิทธิ์ agency.media.manage | agency.account.view) → จอ
//   🔴 ผู้ไม่มี agency.media.manage ไม่ได้รับ action (ยิงตรงก็ได้ FORBIDDEN จากบริการ)
export default async function TripsAgentMediaPage({ params }: { params: Promise<{ unitSlug: string }> }) {
  const { unitSlug } = await params;
  const { auth, unit } = await requireUnit(unitSlug);
  const ctx = { tenantId: auth.active.tenantId, actorUserId: auth.user.id };
  const g = await tripsPageGate(ctx, { unitId: unit.id, page: "agents" });
  if (!g.ok) {
    if (g.code === "FORBIDDEN") return <TripsForbidden />;
    notFound();
  }
  const r = await loadAgentMediaVM(ctx, { unitId: unit.id });
  if (!r.ok) {
    if (r.code === "NOT_FOUND") notFound();
    return <TripsForbidden />;
  }
  return (
    <AgentMedia
      vm={r.vm}
      unitSlug={unitSlug}
      actions={
        r.vm.canManage
          ? { add: addAgentMediaAction.bind(null, unitSlug), update: updateAgentMediaAction.bind(null, unitSlug), move: moveAgentMediaAction.bind(null, unitSlug), remove: removeAgentMediaAction.bind(null, unitSlug) }
          : null
      }
    />
  );
}
