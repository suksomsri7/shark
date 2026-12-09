import { notFound } from "next/navigation";
import { requireUnit } from "@/lib/core/context";
import { getTripImport, loadTripImportVM } from "@/lib/modules/trips";
import { applyTripImportAction, previewTripImportAction, undoTripImportAction, uploadTripImportAction } from "@/lib/modules/trips/import-actions";
import ImportBatch from "@/components/trips/import/ImportBatch";
import { isTripImportKind as isImpKind } from "@/lib/modules/trips/import-fields";

// TRIPS T1.10d ▸ การนำเข้าหนึ่งไฟล์: ขั้น 2 จับคู่ · ขั้น 3 ตรวจ · ขั้น 4 นำเข้า/ผล · ค้างกลางทาง · ย้อน (ภาพ 07-import ฉาก C D E · 07-import-states ฉาก H I J K)
//   การนำเข้าของหน่วย/ร้านอื่น หรือไม่มี trips.import ⇒ หน้าไม่พบ (บริการคืน NOT_FOUND ข้อความเดียวกับ id ไม่มีจริง)
//   key ของคอมโพเนนต์ = การนำเข้า + ชีต (ไม่ผูกสถานะ · มติรอบ 8 ข้อ 8) ⇒ router.refresh หลังนำเข้า/ย้อน ไม่ล้างกล่องย้อน/ข้อความผลที่เปิดอยู่ · จออ่านสถานะจาก view ทุกครั้ง
export default async function TripsImportBatchPage({ params }: { params: Promise<{ unitSlug: string; batchId: string }> }) {
  const { unitSlug, batchId } = await params;
  const { auth, unit } = await requireUnit(unitSlug);
  const ctx = { tenantId: auth.active.tenantId, actorUserId: auth.user.id };
  const vmr = await loadTripImportVM(ctx, { unitId: unit.id });
  if (!vmr.ok) notFound(); // ไม่มีสิทธิ์/ไม่ใช่หน่วยของร้าน ⇒ หน้าไม่พบ (ตัวโหลดแปลง FORBIDDEN เป็น NOT_FOUND แล้ว · ภาพฉาก L)
  const v = await getTripImport(ctx, { unitId: unit.id, batchId: String(batchId).slice(0, 64) });
  if (!v.ok || !isImpKind(v.kind)) notFound();
  const { ok: _ok, ...view } = v;
  void _ok;
  const caps = vmr.vm.caps;
  return (
    <ImportBatch
      key={`${view.batchId}:${view.sheet ?? ""}:${view.rowCount}`}
      view={view}
      unitSlug={unitSlug}
      tz={vmr.vm.timezone}
      caps={caps}
      actions={{
        preview: caps.kinds[v.kind] ? previewTripImportAction.bind(null, unitSlug) : null,
        apply: caps.kinds[v.kind] ? applyTripImportAction.bind(null, unitSlug) : null,
        undo: caps.undo[v.kind] ? undoTripImportAction.bind(null, unitSlug) : null,
        upload: caps.kinds[v.kind] ? uploadTripImportAction.bind(null, unitSlug) : null,
      }}
    />
  );
}
