import { notFound } from "next/navigation";
import { requireUnit } from "@/lib/core/context";
import { loadSetupVM } from "@/lib/modules/trips";
import TripsForbidden from "@/components/trips/TripsForbidden";
import SetupWizard from "@/components/trips/SetupWizard";

type SearchP = Promise<{ [k: string]: string | string[] | undefined }>;
const one = (v: string | string[] | undefined): string | undefined => (typeof v === "string" && v.length > 0 ? v : undefined);
const STEPS: Record<string, 1 | 2 | 3 | 4 | "done"> = { "1": 1, "2": 2, "3": 3, "4": 4, done: "done" };

// TRIPS T1.9b ▸ ตัวช่วยเปิดร้าน 4 ขั้น (ภาพ 14ข · ใบสั่ง T1.9 §1 §3 §7) — หน้าบาง: หน่วยจาก slug → loadSetupVM (ด่าน §3.2 · สถานะสด) → คอมโพเนนต์ client
//   ?step=1|2|3|4|done (ไม่ส่ง = ขั้นแรกที่ยังไม่เสร็จ) · ?pick=<ประเภท> มาจากการ์ดของขั้น 2 (X-14) · ไม่มีสิทธิ์ ⇒ TripsForbidden · หน่วยอื่น/ไม่ใช่ทัวร์ ⇒ notFound
export default async function TripsSetupPage({ params, searchParams }: { params: Promise<{ unitSlug: string }>; searchParams: SearchP }) {
  const { unitSlug } = await params;
  const sp = await searchParams;
  const { auth, unit } = await requireUnit(unitSlug);
  const ctx = { tenantId: auth.active.tenantId, actorUserId: auth.user.id };
  const raw = one(sp.step);
  const step = raw !== undefined && Object.hasOwn(STEPS, raw) ? STEPS[raw] : undefined;
  const r = await loadSetupVM(ctx, { unitId: unit.id, ...(step !== undefined ? { step } : {}) });
  if (!r.ok) {
    if (r.code === "FORBIDDEN") return <TripsForbidden />;
    if (r.code === "BUSY") throw new Error("trips setup: BUSY");
    notFound();
  }
  return <SetupWizard vm={r.vm} unitSlug={unitSlug} pick={one(sp.pick) ?? null} />;
}
