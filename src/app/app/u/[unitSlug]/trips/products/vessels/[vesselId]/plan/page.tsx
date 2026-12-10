import { notFound } from "next/navigation";
import TripsForbidden from "@/components/trips/TripsForbidden";
import DeckPlanScreen from "@/components/trips/DeckPlanScreen";
import type { DeckPlanPageVM } from "@/components/trips/DeckPlanParts";
import { getVessel, loadDeckPlanVM } from "@/lib/modules/trips";
import { vesselPage, versionsVM } from "../../_vm";

// TRIPS L1.2 b1 ▸ หน้า "ผังเรือ" (path ที่ b2 ใช้ต่อ: /trips/products/vessels/<vesselId>/plan[?v=<versionId>])
//   getVessel (เวอร์ชัน · ทริปค้าง) → loadDeckPlanVM ของเวอร์ชันที่เปิด (ไม่ระบุ = ร่าง ถ้าไม่มี = ใช้อยู่วันนี้) + VM ของเวอร์ชันที่เผยแพร่ (รหัสเตียงของรายการผลกระทบ)
export default async function TripsDeckPlanPage({ params, searchParams }: { params: Promise<{ unitSlug: string; vesselId: string }>; searchParams: Promise<{ [k: string]: string | string[] | undefined }> }) {
  const { unitSlug, vesselId } = await params;
  const sp = await searchParams;
  const p = await vesselPage(unitSlug);
  if (!p) return <TripsForbidden />;
  const g = await getVessel(p.ctx, { unitId: p.unitId, vesselId });
  if (!g.ok) {
    if (g.code === "FORBIDDEN") return <TripsForbidden />;
    notFound();
  }
  const versions = versionsVM(g.versions, p.today);
  const want = typeof sp.v === "string" && versions.some((x) => x.id === sp.v) ? sp.v : (versions.find((x) => x.label === "draft") ?? versions.find((x) => x.label === "inUse") ?? versions[0])?.id;
  const vm = await loadDeckPlanVM(p.ctx, { unitId: p.unitId, vesselId, ...(want ? { versionId: want } : {}) });
  if (!vm.ok) {
    if (vm.code === "FORBIDDEN") return <TripsForbidden />;
    notFound();
  }
  const berthCodes: DeckPlanPageVM["berthCodes"] = {};
  const pubs = versions.filter((x) => x.status !== "DRAFT");
  const pvms = await Promise.all(pubs.map((x) => (x.id === vm.version?.id ? Promise.resolve(vm) : loadDeckPlanVM(p.ctx, { unitId: p.unitId, vesselId, versionId: x.id }))));
  for (const r of pvms) {
    if (!r.ok) continue;
    const cab = new Map(r.cabins.map((c) => [c.id, c.code]));
    for (const b of r.berths) berthCodes[b.berthKey] ??= { cabin: cab.get(b.cabinId) ?? "", berth: b.code };
  }
  const { ok: _ok, ...plain } = vm;
  void _ok;
  const page: DeckPlanPageVM = {
    vm: plain,
    versions,
    vessel: { id: g.id, code: g.code, name: g.name, status: g.status, updatedAt: g.updatedAt, maxGuests: g.maxGuests, licenceCapacity: g.licenceCapacity, photos: g.photoFileIds.length, resourceId: g.resourceId, stale: Number(g.staleDepartureCount ?? 0) },
    berthCodes,
    pinned: g.pinnedDepartures,
    today: p.today,
    canEdit: vm.canEdit,
    canPublish: vm.canPublish,
  };
  return <DeckPlanScreen unitSlug={unitSlug} page={page} />;
}
