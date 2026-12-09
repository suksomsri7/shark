import { notFound } from "next/navigation";
import { requireUnit } from "@/lib/core/context";
import { tripsPageGate } from "@/lib/modules/trips";
import { loadAgentLinksVM } from "@/lib/modules/agency/links-vm";
import { createAgentLinkAction, exportAgentLinkResultsCsvAction, revokeAgentLinkAction } from "@/lib/modules/agency/link-actions";
import TripsForbidden from "@/components/trips/TripsForbidden";
import AgentLinks from "@/components/trips/AgentLinks";

type SearchP = Promise<{ [k: string]: string | string[] | undefined }>;
const one = (v: string | string[] | undefined): string | undefined => (typeof v === "string" && v.length <= 100 ? v : undefined);

// TRIPS A1.8b ▸ จอ "ลิงก์ขายของเอเจนซี่" (ภาพ 04b · ใบ A1.8 §2 รอบ b · มติรอบ 5) — หน้าบาง: ด่านแท็บ → ตัวโหลด VM (ด่านสิทธิ์ agency ในตัว) → คอมโพเนนต์
//   ?ra=<เอเจนซี่> · ?rl=<ลิงก์> · ?rr=prev|this|next = ตัวเลือกของการ์ด "ผลของลิงก์" (ค่าอื่น ⇒ ค่าเริ่ม) · action ผูก unitSlug ของหน้า (สิทธิ์ตรวจที่บริการ)
//   🔴 ผู้ไม่มี agency.link.manage ไม่ได้รับ action สร้าง/เพิกถอน (ยิงตรงก็ได้ FORBIDDEN จากบริการ)
export default async function TripsAgentLinksPage({ params, searchParams }: { params: Promise<{ unitSlug: string }>; searchParams: SearchP }) {
  const { unitSlug } = await params;
  const sp = await searchParams;
  const { auth, unit } = await requireUnit(unitSlug);
  const ctx = { tenantId: auth.active.tenantId, actorUserId: auth.user.id };
  const g = await tripsPageGate(ctx, { unitId: unit.id, page: "agents" });
  if (!g.ok) {
    if (g.code === "FORBIDDEN") return <TripsForbidden />;
    notFound();
  }
  const rr = one(sp.rr);
  const r = await loadAgentLinksVM(ctx, { unitId: unit.id, ...(one(sp.ra) ? { agentId: one(sp.ra) } : {}), ...(one(sp.rl) ? { linkId: one(sp.rl) } : {}), ...(rr === "prev" || rr === "this" || rr === "next" ? { range: rr } : {}) });
  if (!r.ok) {
    if (r.code === "NOT_FOUND") notFound();
    if (r.code === "VALIDATION") {
      const base = await loadAgentLinksVM(ctx, { unitId: unit.id });
      if (base.ok) return <AgentLinks vm={base.vm} unitSlug={unitSlug} actions={base.vm.canManage ? { create: createAgentLinkAction.bind(null, unitSlug), revoke: revokeAgentLinkAction.bind(null, unitSlug) } : null} csv={exportAgentLinkResultsCsvAction.bind(null, unitSlug)} />;
    }
    return <TripsForbidden />;
  }
  return (
    <AgentLinks
      vm={r.vm}
      unitSlug={unitSlug}
      actions={r.vm.canManage ? { create: createAgentLinkAction.bind(null, unitSlug), revoke: revokeAgentLinkAction.bind(null, unitSlug) } : null}
      csv={exportAgentLinkResultsCsvAction.bind(null, unitSlug)}
    />
  );
}
