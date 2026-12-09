import { notFound } from "next/navigation";
import { requireUnit } from "@/lib/core/context";
import { loadManifestOpsCaps } from "@/lib/modules/trips/close-screens";
import { evaluate, type MembershipCtx } from "@/lib/core/rbac";
import { DEPARTURE_SELL_CHANNELS, MANIFEST_VIEWS, loadDriverSheetVM, loadManifestVM, loadVehiclePlanVM, tripsPageGate } from "@/lib/modules/trips";
import TripsForbidden from "@/components/trips/TripsForbidden";
import ManifestScreen from "@/components/trips/ManifestScreen";
import ManifestRunsEditor from "@/components/trips/ManifestRunsEditor";
import ManifestRunSheet from "@/components/trips/ManifestRunSheet";

type SearchP = Promise<{ [k: string]: string | string[] | undefined }>;
const one = (v: string | string[] | undefined): string | undefined => (typeof v === "string" && v.length > 0 ? v : undefined);
const CTL_RE = /[\u0000-\u001f\u007f]/;
const okId = (s: string) => s.length >= 1 && s.length <= 128 && !CTL_RE.test(s);

// TRIPS T1.4 ▸ ใบรายชื่อรายวันของรอบ ฝั่งร้าน (ภาพ 12 ส่วนจอใหญ่ · ใบสั่ง T1.4 ส่วน a §2) — หน้าบาง: ด่าน → ตัวโหลด → คอมโพเนนต์
//   query: ?view=pickup|booking (อ่านไม่ได้ ⇒ ทิ้ง ใช้ค่าปริยาย "pickup" · ไม่ 404)
//   departureId มีอักขระควบคุม/ยาวเกิน 128/ไม่มี/ของหน่วยอื่น ⇒ notFound() · ไม่มีสิทธิ์ ⇒ <TripsForbidden> · ตัวโหลดใช้นาฬิกาจริง (หน้าไม่ส่งเวลา)
// TRIPS T1.4b ▸ รอบ b (ภาพ 12c):
//   ?edit=runs = ตัวแก้แผนรถ — เฉพาะผู้มี flags.canEditRuns (ดูรอบ ∧ ดูผู้เดินทาง ∧ แก้รอบ · ตัดสินในตัวโหลด) และรอบไม่ยกเลิก · ไม่ผ่าน ⇒ กลับมุมอ่าน (ไม่ใช่ 404)
//   ?run=<runId> = ใบคนขับต่อคัน — loadDriverSheetVM ตรวจสิทธิ์ดูรอบ ∧ ดูผู้เดินทาง ซ้ำ · รถของรอบ/หน่วยอื่น ⇒ notFound()
//   ทุกเส้นผ่าน requireUnit (session + ร้าน + หน่วยจาก slug) + tripsPageGate ก่อน · บันทึกเรียก server action (ตรวจซ้ำที่เซิร์ฟเวอร์) ◂
export default async function TripsManifestPage({ params, searchParams }: { params: Promise<{ unitSlug: string; departureId: string }>; searchParams: SearchP }) {
  const { unitSlug, departureId } = await params;
  const sp = await searchParams;
  const { auth, unit } = await requireUnit(unitSlug);
  const ctx = { tenantId: auth.active.tenantId, actorUserId: auth.user.id };
  const g = await tripsPageGate(ctx, { unitId: unit.id, page: "departures" });
  if (!g.ok) {
    if (g.code === "FORBIDDEN") return <TripsForbidden />;
    notFound();
  }
  if (!okId(departureId)) notFound();
  const printedBy = auth.user.name?.trim() || auth.user.email;

  const runId = one(sp.run);
  if (runId !== undefined) {
    if (!okId(runId)) notFound();
    const s = await loadDriverSheetVM(ctx, { unitId: unit.id, departureId, runId });
    if (!s.ok) {
      if (s.code === "FORBIDDEN") return <TripsForbidden />;
      notFound();
    }
    return <ManifestRunSheet unitSlug={unitSlug} departureId={departureId} runId={runId} vm={s.vm} shopName={unit.name} printedBy={printedBy} />;
  }

  const view = MANIFEST_VIEWS.find((v) => v === one(sp.view));
  const r = await loadManifestVM(ctx, { unitId: unit.id, departureId, ...(view ? { view } : {}) });
  if (!r.ok) {
    if (r.code === "FORBIDDEN") return <TripsForbidden />;
    notFound();
  }
  const channels: readonly string[] = DEPARTURE_SELL_CHANNELS;
  // TRIPS T1.5 รอบ b ▸ ปุ่ม "ส่งให้ไกด์" (trips.ops.share) · "ปิดทริป" (trips.trip.close) — แสดงตามสิทธิ์ · action/บริการตรวจซ้ำ ◂
  const caps = await loadManifestOpsCaps(ctx, { unitId: unit.id });
  if (one(sp.edit) === "runs" && r.vm.flags.canEditRuns && r.vm.departure.status !== "CANCELLED") {
    const p = await loadVehiclePlanVM(ctx, { unitId: unit.id, departureId });
    if (p.ok) {
      const perms = auth.active.permissions;
      const m: MembershipCtx = {
        role: auth.active.role,
        unitAccess: Array.isArray(auth.active.unitAccess) ? auth.active.unitAccess.filter((x): x is string => typeof x === "string") : [],
        permissions: typeof perms === "object" && perms !== null && !Array.isArray(perms) ? (perms as Record<string, unknown>) : {},
      };
      const canCreateVehicle = evaluate(m, { module: "trips", action: "trips.resource.edit", unitId: unit.id });
      return <ManifestRunsEditor unitSlug={unitSlug} plan={p.vm} mf={r.vm} channels={channels} canCreateVehicle={canCreateVehicle} />;
    }
    if (p.code === "FORBIDDEN") return <TripsForbidden />;
  }
  return <ManifestScreen unitSlug={unitSlug} vm={r.vm} channels={channels} printedBy={printedBy} caps={caps} />;
}
