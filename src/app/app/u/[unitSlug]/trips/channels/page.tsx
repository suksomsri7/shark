import { notFound } from "next/navigation";
import { requireUnit } from "@/lib/core/context";
import { loadTripsChannelsVM, tripsPageGate } from "@/lib/modules/trips";
import { addEmbedDomainAction, removeEmbedDomainAction, requestEmbedDomainCheckAction } from "@/lib/modules/trips/channel-actions";
import { isChannelViewDays } from "@/lib/modules/trips/channels-core";
import TripsForbidden from "@/components/trips/TripsForbidden";
import TripsChannels from "@/components/trips/TripsChannels";

type SearchP = Promise<{ [k: string]: string | string[] | undefined }>;

// TRIPS W3.2b ▸ จอ "หน้าจองและช่องทาง" (ภาพ 06b · ใบ W3.2 §3.1 · มติรอบ 4) — หน้าบาง: ด่าน → ตัวโหลด VM → คอมโพเนนต์
//   ?days=7|30|90 = ช่วงของการ์ด "เปิดดู" (ค่าอื่น ⇒ 30 วัน) · action ผูก unitSlug ของหน้า (ด่านสิทธิ์ trips.settings.edit อยู่ใน action + บริการ)
//   🔴 VM ไม่มี token/หลักฐานยืนยันสำหรับผู้ไม่มี trips.settings.edit (proof มาเฉพาะ canEdit) ⇒ RSC payload ไม่มีด้วย
export default async function TripsChannelsPage({ params, searchParams }: { params: Promise<{ unitSlug: string }>; searchParams: SearchP }) {
  const { unitSlug } = await params;
  const sp = await searchParams;
  const { auth, unit } = await requireUnit(unitSlug);
  const ctx = { tenantId: auth.active.tenantId, actorUserId: auth.user.id };
  const g = await tripsPageGate(ctx, { unitId: unit.id, page: "channels" });
  if (!g.ok) {
    if (g.code === "FORBIDDEN") return <TripsForbidden />;
    notFound();
  }
  const raw = typeof sp.days === "string" ? Number(sp.days) : NaN;
  const days = isChannelViewDays(raw) ? raw : 30;
  const r = await loadTripsChannelsVM(ctx, { unitId: unit.id, days });
  if (!r.ok) {
    if (r.code === "FORBIDDEN") return <TripsForbidden />;
    notFound();
  }
  return (
    <TripsChannels
      vm={r.vm}
      unitSlug={unitSlug}
      actions={
        r.vm.canEdit
          ? { add: addEmbedDomainAction.bind(null, unitSlug), remove: removeEmbedDomainAction.bind(null, unitSlug), check: requestEmbedDomainCheckAction.bind(null, unitSlug) }
          : null
      }
    />
  );
}
