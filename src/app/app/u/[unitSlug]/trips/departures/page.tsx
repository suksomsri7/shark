import { notFound } from "next/navigation";
import { requireUnit } from "@/lib/core/context";
import { calendarMonthDays, calendarWeekDays, canImportTripKind, loadDepartureCalendarVM, loadDeparturePanelVM, loadDepartureSchedulesVM, tripsPageGate } from "@/lib/modules/trips";
import { loadAwaitingCardVM } from "@/lib/modules/trips/close-screens";
import ImportEntry from "@/components/trips/import/ImportEntry"; // T1.10d ◂
import TripsForbidden from "@/components/trips/TripsForbidden";
import DeparturesScreen from "@/components/trips/DeparturesScreen";

type SearchP = Promise<{ [k: string]: string | string[] | undefined }>;
const one = (v: string | string[] | undefined): string | undefined => (typeof v === "string" && v.length > 0 ? v : undefined);

// TRIPS T1.2 ▸ ปฏิทินรอบและที่ว่าง ฝั่งร้าน (ภาพ 11 · ใบสั่ง T1.2 §2) — หน้าบาง: ด่าน → ตัวโหลด → คอมโพเนนต์
//   query: ?view=week|month|trips &start=YYYY-MM-DD &month=YYYY-MM &f=all|tour|dive &dep=<รอบ> &decide=1
//   ค่าที่อ่านไม่ได้ ⇒ ทิ้งใช้ค่าปริยาย (ไม่ 404) · dep ของหน่วยอื่น/ไม่มี ⇒ notFound() · ตัวโหลดใช้นาฬิกาจริง (หน้าไม่ส่งเวลา)
export default async function TripsDeparturesPage({ params, searchParams }: { params: Promise<{ unitSlug: string }>; searchParams: SearchP }) {
  const { unitSlug } = await params;
  const sp = await searchParams;
  const { auth, unit } = await requireUnit(unitSlug);
  const ctx = { tenantId: auth.active.tenantId, actorUserId: auth.user.id };
  const g = await tripsPageGate(ctx, { unitId: unit.id, page: "departures" });
  if (!g.ok) {
    if (g.code === "FORBIDDEN") return <TripsForbidden />;
    notFound();
  }
  const viewRaw = one(sp.view);
  const view = viewRaw === "month" || viewRaw === "trips" ? viewRaw : "week";
  const startRaw = one(sp.start);
  const start = startRaw && calendarWeekDays(startRaw).length ? startRaw : undefined;
  const monthRaw = one(sp.month);
  const month = monthRaw && calendarMonthDays(monthRaw).length ? monthRaw : undefined;
  const fRaw = one(sp.f);
  const filter = fRaw === "tour" || fRaw === "dive" ? fRaw : "all";

  let cal = await loadDepartureCalendarVM(ctx, { unitId: unit.id, view, ...(view === "week" && start ? { start } : {}), ...(view === "month" && month ? { month } : {}), filter });
  if (!cal.ok && cal.code === "INVALID_INPUT") cal = await loadDepartureCalendarVM(ctx, { unitId: unit.id });
  if (!cal.ok) {
    if (cal.code === "FORBIDDEN") return <TripsForbidden />;
    notFound();
  }

  const dep = one(sp.dep);
  let panel = null;
  if (dep) {
    const r = await loadDeparturePanelVM(ctx, { unitId: unit.id, departureId: dep.slice(0, 128) });
    if (!r.ok) {
      if (r.code === "FORBIDDEN") return <TripsForbidden />;
      notFound();
    }
    panel = r.vm;
  }
  let sched = null;
  if (cal.vm.flags.canEdit) {
    const s = await loadDepartureSchedulesVM(ctx, { unitId: unit.id });
    if (s.ok) sched = s.vm;
  }
  // TRIPS T1.5 รอบ b ▸ การ์ด "รอปิดทริป" (ภาพ 12b ฉาก 6 · D5) — ตัวโหลดตรวจสิทธิ์เอง · ไม่ผ่าน/ว่าง ⇒ ไม่แสดง ◂
  const aw = await loadAwaitingCardVM(ctx, { unitId: unit.id });
  const canImport = await canImportTripKind(ctx, { unitId: unit.id, kind: "DEPARTURES" }); // T1.10d r2 ▸ ปุ่มทางเข้าเฉพาะผู้นำเข้าชนิดนี้ได้ (มติรอบ 8 ข้อ 6) ◂
  return <DeparturesScreen unitSlug={unitSlug} cal={cal.vm} panel={panel} sched={sched} openDecide={one(sp.decide) === "1"} awaiting={aw.ok ? aw.vm : null} importEntry={canImport ? <ImportEntry unitSlug={unitSlug} kind="DEPARTURES" /> : null} />;
}
