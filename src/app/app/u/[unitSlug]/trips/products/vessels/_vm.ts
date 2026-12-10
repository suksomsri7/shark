// ─────────────────────────────────────────────────────────────
// trips/products/vessels/_vm.ts — ตัวประกอบข้อมูลของหน้าเรือ (RUN TRIPS L1.2 b1) — เรียกบริการผ่าน facade `@/lib/modules/trips` เท่านั้น (ไม่อ่านฐานเอง)
//   ด่านหน้า = tripsPageGate("products") · ร้าน/ผู้ใช้/หน่วยจาก session · "วันนี้" ตามเขตเวลาหน่วย · สิทธิ์แสดงปุ่ม = กฎเดียวกับด่านของบริการ (บริการตรวจซ้ำทุกคำขอ)
// ─────────────────────────────────────────────────────────────
import { notFound } from "next/navigation";
import { requireUnit } from "@/lib/core/context";
import { evaluate, type MembershipCtx } from "@/lib/core/rbac";
import { getVessel, listResources, listVessels, loadDeckPlanVM, tripsPageGate, VESSEL_PERM, type VesselVersionDTO } from "@/lib/modules/trips";

type Rec = Record<string, unknown>;
const isRec = (v: unknown): v is Rec => typeof v === "object" && v !== null && !Array.isArray(v);

export type VCtxPage = { ctx: { tenantId: string; actorUserId: string }; unitId: string; unitSlug: string; today: string; canEdit: boolean; canPublish: boolean; canResourceEdit: boolean };
/** null = ไม่มีสิทธิ์หน้า (แสดง TripsForbidden) */
export async function vesselPage(unitSlug: string): Promise<VCtxPage | null> {
  const { auth, unit } = await requireUnit(unitSlug);
  const ctx = { tenantId: auth.active.tenantId, actorUserId: auth.user.id };
  const g = await tripsPageGate(ctx, { unitId: unit.id, page: "products" });
  if (!g.ok) {
    if (g.code === "FORBIDDEN") return null;
    notFound();
  }
  const p = auth.active.permissions;
  const m: MembershipCtx = { role: auth.active.role, unitAccess: Array.isArray(auth.active.unitAccess) ? auth.active.unitAccess.filter((x): x is string => typeof x === "string") : [], permissions: isRec(p) ? p : {} };
  const can = (action: string) => evaluate(m, { module: "trips", action, unitId: unit.id });
  const tz = isRec(unit.settings) && typeof unit.settings.timezone === "string" ? unit.settings.timezone : "Asia/Bangkok";
  let today: string;
  try {
    today = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  } catch {
    today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  }
  return { ctx, unitId: unit.id, unitSlug, today, canEdit: can(VESSEL_PERM.edit), canPublish: can(VESSEL_PERM.publish), canResourceEdit: can("trips.resource.edit") };
}

// ═══════════════ ป้ายเวอร์ชัน (ภาพ 09b §3: ใช้อยู่วันนี้ · รอวันเริ่มใช้ · ร่าง · เลิกใช้แล้ว · ใช้ก่อนหน้า) ═══════════════
export type VerLabel = "inUse" | "pending" | "draft" | "retired" | "past";
export type VerVM = { id: string; version: number; status: string; eff: string | null; berths: number; sellable: number; publishedAt: string | null; revision: number; label: VerLabel };
/** E(วันนี้) = เวอร์ชัน PUBLISHED ที่วันเริ่มใช้ล่าสุด ≤ วันนี้ · หลังวันนี้ = รอวันเริ่มใช้ · PUBLISHED ก่อน E = ใช้ก่อนหน้า */
export function versionsVM(vs: readonly VesselVersionDTO[], today: string): VerVM[] {
  const pubs = vs.filter((v) => v.status === "PUBLISHED" && v.effectiveFrom);
  const cur = pubs.filter((v) => String(v.effectiveFrom) <= today).sort((a, b) => String(b.effectiveFrom).localeCompare(String(a.effectiveFrom)))[0] ?? null;
  return vs
    .map((v) => ({
      id: v.id,
      version: v.version,
      status: v.status,
      eff: v.effectiveFrom,
      berths: Number(v.berthCount ?? 0),
      sellable: Number(v.sellableBerthCount ?? 0),
      publishedAt: v.publishedAt,
      revision: v.revision,
      label: (v.status === "DRAFT" ? "draft" : v.status === "RETIRED" ? "retired" : cur && v.id === cur.id ? "inUse" : String(v.effectiveFrom) > today ? "pending" : "past") as VerLabel,
    }))
    .sort((a, b) => b.version - a.version);
}

export type VesselCardVM = {
  id: string;
  code: string;
  name: unknown;
  status: string;
  maxGuests: number;
  licenceCapacity: number | null;
  grossTonnage: number | null;
  lengthM: number | null;
  homePort: string | null;
  photos: number;
  updatedAt: string;
  resourceId: string | null;
  stale: number;
  versions: VerVM[];
};
/** เรือทั้งหน่วย (รวมเก็บแล้ว) + เวอร์ชัน/การผูก/ทริปค้างของแต่ละลำ (getVessel ต่อลำ) */
export async function loadVesselCards(p: VCtxPage): Promise<VesselCardVM[] | { code: string }> {
  const l = await listVessels(p.ctx, { unitId: p.unitId, includeArchived: true });
  if (!l.ok) return { code: l.code };
  const out: VesselCardVM[] = [];
  const all = await Promise.all(l.items.map((it) => getVessel(p.ctx, { unitId: p.unitId, vesselId: it.id })));
  for (const g of all) {
    if (!g.ok) continue;
    out.push({
      id: g.id,
      code: g.code,
      name: g.name,
      status: g.status,
      maxGuests: g.maxGuests,
      licenceCapacity: g.licenceCapacity,
      grossTonnage: g.grossTonnage,
      lengthM: g.lengthM,
      homePort: g.homePort,
      photos: g.photoFileIds.length,
      updatedAt: g.updatedAt,
      resourceId: g.resourceId,
      stale: Number(g.staleDepartureCount ?? 0),
      versions: versionsVM(g.versions, p.today),
    });
  }
  return out;
}

export type BoatOption = { id: string; name: string; active: boolean; takenBy: { id: string; code: string } | null };
/** เรือในรายการ เรือ/รถ/ไกด์ (BOAT ทุกสถานะ) + ลำที่ผูกอยู่แล้ว · ดูรายการไม่ได้ ⇒ null */
export async function loadBoatOptions(p: VCtxPage, cards: readonly VesselCardVM[]): Promise<BoatOption[] | null> {
  const r = await listResources(p.ctx, { unitId: p.unitId, kind: "BOAT", includeInactive: true });
  if (!r.ok) return null;
  const by = new Map(cards.filter((c) => c.resourceId).map((c) => [c.resourceId as string, { id: c.id, code: c.code }]));
  return r.items.map((x) => ({ id: x.id, name: x.name, active: x.active, takenBy: by.get(x.id) ?? null }));
}

export type TypeUse = { vesselId: string; code: string; name: unknown; archived: boolean; version: number; n: number; codes: string[] };
export type TypeUsage = Record<string, { plans: TypeUse[]; drafts: TypeUse[] }>;
/** ประเภท → เคบินในผังที่ใช้อยู่ (เก็บแล้ว = ผังล่าสุด) และในร่าง ของทุกลำ — loadDeckPlanVM ต่อเวอร์ชัน (คอลัมน์ "อยู่ในผัง" · กล่องเลิกใช้ · ล็อกย้ายเรือ) */
export async function loadTypeUsage(p: VCtxPage, cards: readonly VesselCardVM[]): Promise<TypeUsage> {
  const out: TypeUsage = {};
  const at = (id: string) => (out[id] ??= { plans: [], drafts: [] });
  const jobs: { card: VesselCardVM; ver: VerVM; kind: "plans" | "drafts" }[] = [];
  for (const c of cards) {
    const cur = c.versions.find((v) => v.label === "inUse") ?? c.versions.find((v) => v.label === "past") ?? c.versions.find((v) => v.label === "retired") ?? c.versions.find((v) => v.label === "pending");
    if (cur) jobs.push({ card: c, ver: cur, kind: "plans" });
    const d = c.versions.find((v) => v.label === "draft");
    if (d) jobs.push({ card: c, ver: d, kind: "drafts" });
  }
  const vms = await Promise.all(jobs.map((j) => loadDeckPlanVM(p.ctx, { unitId: p.unitId, vesselId: j.card.id, versionId: j.ver.id })));
  vms.forEach((vm, i) => {
    const j = jobs[i]!;
    if (!vm.ok) return;
    const by = new Map<string, string[]>();
    for (const c of vm.cabins) by.set(c.cabinTypeId, [...(by.get(c.cabinTypeId) ?? []), c.code]);
    for (const [typeId, codes] of by) at(typeId)[j.kind].push({ vesselId: j.card.id, code: j.card.code, name: j.card.name, archived: j.card.status !== "ACTIVE", version: j.ver.version, n: codes.length, codes });
  });
  return out;
}
