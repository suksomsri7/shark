"use server";
// ─────────────────────────────────────────────────────────────
// trips/liveaboard/berths-actions.ts — server action ของผังเตียงของรอบ (RUN TRIPS L1.4 รอบ a1c · ใบ L1.4-current §3.11)
// 🔴 requireUnit + สิทธิ์ดูชุด VIEW (แบบ capacity-actions) ก่อนเรียกตัวอ่าน · เลขจองเฉพาะผู้มี trips.booking.view
// 🔴 ไม่รับเวลาจากผู้เรียก (ตัวอ่านใช้นาฬิกาจริง) · หน่วยมาจาก slug ที่ requireUnit ตรวจแล้ว · ผู้กระทำ = STAFF ช่องทาง COUNTER
// ─────────────────────────────────────────────────────────────
import { requireUnit } from "@/lib/core/context";
import { assertCan, evaluate, type MembershipCtx } from "@/lib/core/rbac";
import { loadBerthMapVM } from "./berth-map";

type UnitAuth = Awaited<ReturnType<typeof requireUnit>>["auth"];
const VIEW = ["trips.departure.view", "trips.departure.edit", "trips.departure.status", "trips.seat.sell", "trips.seat.manage"] as const;

function membershipOf(auth: UnitAuth): MembershipCtx {
  return { role: auth.active.role, unitAccess: auth.active.unitAccess as string[], permissions: auth.active.permissions as Record<string, unknown> };
}

/** ผังเตียงของรอบ (จอ B1/B3) — ดูได้เมื่อมีสิทธิ์ชุด VIEW ข้อใดข้อหนึ่ง · ธงปุ่ม can คิดจากสิทธิ์ของผู้ดู */
export async function loadBerthMapAction(unitSlug: string, input: { departureId: string }) {
  const { auth, unit } = await requireUnit(unitSlug);
  const m = membershipOf(auth);
  const has = (action: string) => evaluate(m, { module: "trips", action, unitId: unit.id });
  if (!VIEW.some(has)) assertCan(m, { module: "trips", action: VIEW[0], unitId: unit.id });
  const viewBookings = has("trips.booking.view");
  const viewPassengers = has("trips.passenger.view"); // TRIPS L1.4a2 ▸ เพศต่อเตียง (§4.7) ◂
  const sell = has("trips.seat.sell");
  const ctx = { tenantId: auth.active.tenantId, unitId: unit.id, channel: "COUNTER" as const, actor: { kind: "STAFF" as const, userId: auth.user.id } };
  return loadBerthMapVM(ctx, { unitId: unit.id, departureId: typeof input?.departureId === "string" ? input.departureId : "" }, {
    canViewBookings: viewBookings,
    canViewPassengers: viewPassengers,
    can: { hold: sell, release: sell, extend: sell, confirm: has("trips.booking.create"), viewBookings, viewPassengers },
  });
}
