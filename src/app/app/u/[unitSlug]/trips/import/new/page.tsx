import { notFound } from "next/navigation";
import { requireUnit } from "@/lib/core/context";
import { loadTripImportVM } from "@/lib/modules/trips";
import { uploadTripImportAction } from "@/lib/modules/trips/import-actions";
import TripsForbidden from "@/components/trips/TripsForbidden";
import ImportUpload from "@/components/trips/import/ImportUpload";
import { isTripImportKind as isImpKind } from "@/lib/modules/trips/import-fields";

type SearchP = Promise<{ [k: string]: string | string[] | undefined }>;

// TRIPS T1.10d ▸ ขั้น 1 เลือกข้อมูลและไฟล์ (ภาพ 07-import ฉาก B · 07-import-states ฉาก G) — ?kind=PRODUCTS|DEPARTURES|BOOKINGS เลือกให้ล่วงหน้า (ปุ่มทางเข้า)
//   ไม่มี trips.import ⇒ หน้าไม่พบ · นำเข้าชนิดใดไม่ได้เลย ⇒ หน้าไม่พบ (ประวัติยังดูได้ที่ /import)
export default async function TripsImportNewPage({ params, searchParams }: { params: Promise<{ unitSlug: string }>; searchParams: SearchP }) {
  const { unitSlug } = await params;
  const sp = await searchParams;
  const { auth, unit } = await requireUnit(unitSlug);
  const r = await loadTripImportVM({ tenantId: auth.active.tenantId, actorUserId: auth.user.id }, { unitId: unit.id });
  if (!r.ok) {
    if (r.code === "FORBIDDEN") return <TripsForbidden />;
    notFound();
  }
  const caps = r.vm.caps.kinds;
  if (!Object.values(caps).some(Boolean)) notFound();
  const k = typeof sp.kind === "string" ? sp.kind : null;
  const existing = Object.fromEntries(r.vm.items.map((x) => [x.batchId, { at: x.createdAt, status: x.status }]));
  return (
    <ImportUpload
      unitSlug={unitSlug}
      caps={caps}
      settings={r.vm.settings}
      initialKind={isImpKind(k) ? k : null}
      upload={uploadTripImportAction.bind(null, unitSlug)}
      existing={existing}
      tz={r.vm.timezone}
    />
  );
}
