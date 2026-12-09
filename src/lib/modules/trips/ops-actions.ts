"use server";
// ─────────────────────────────────────────────────────────────
// trips/ops-actions.ts — server actions ของจอเช็กอินพนักงาน (/departures/[id]/ops) + กล่อง "ส่งให้ไกด์" ในใบรายชื่อ (RUN TRIPS T1.5 รอบ b · ภาพ 12b ก · ฉาก 9)
// 🔴 ส่งออกเฉพาะ export async function · ทุกตัว requireUnit + assertCan ก่อนเรียกบริการ (F6) · บริการ a1 ตรวจสิทธิ์ซ้ำจาก membership สด
// 🔴 unitId มาจาก slug ที่ requireUnit ตรวจแล้ว · ผู้กระทำ = ผู้ใช้ของ session (ไม่รับจาก input) · ไม่รับเวลาจากผู้เรียก · ภาษาข้อความจากผู้ใช้ที่เซิร์ฟเวอร์อ่านเอง
// 🔴 ไม่มีผล FORBIDDEN แบบ throw (จอแสดงข้อความไม่มีสิทธิ์) · โทเค็นของลิงก์ทีมงานคืนเฉพาะ action ออกลิงก์ครั้งเดียว และไม่เข้า log
// ─────────────────────────────────────────────────────────────
import { getLocale } from "next-intl/server";
import { requireUnit } from "@/lib/core/context";
import { assertCan, ForbiddenError, evaluate, type MembershipCtx } from "@/lib/core/rbac";
import { loadStaffCheckinRoster, submitStaffCheckins } from "@/lib/platform/trips-crew";
import { issueCrewLink, revokeCrewLink, submitCrewReport, undoCheckin } from "./index";
import { loadCrewLinksVM } from "./close-screens";

type Denied = { ok: false; code: "FORBIDDEN"; message: string };
const FORBIDDEN: Denied = { ok: false, code: "FORBIDDEN", message: "บัญชีนี้ยังไม่ได้รับสิทธิ์ทำรายการนี้ — ติดต่อเจ้าของร้านหรือผู้จัดการเพื่อขอสิทธิ์" };
type Entered = { tenantId: string; userId: string; unitId: string; body: Record<string, unknown>; locale: "th" | "en" };
const isDenied = (x: Entered | Denied): x is Denied => "ok" in x && x.ok === false;
const P_CHECKIN = "trips.ops.checkin";
const P_VIEW = "trips.departure.view";
const P_SHARE = "trips.ops.share";

/** slug → หน่วย · ด่านสิทธิ์ (ข้อใดข้อหนึ่งใน anyOf) · body ที่ไม่ใช่ object ⇒ {} */
async function enter(unitSlug: string, input: unknown, anyOf: readonly string[]): Promise<Entered | Denied> {
  const { auth, unit } = await requireUnit(String(unitSlug ?? ""));
  const p = auth.active.permissions;
  const m: MembershipCtx = {
    role: auth.active.role,
    unitAccess: Array.isArray(auth.active.unitAccess) ? auth.active.unitAccess.filter((x): x is string => typeof x === "string") : [],
    permissions: typeof p === "object" && p !== null && !Array.isArray(p) ? (p as Record<string, unknown>) : {},
  };
  try {
    if (!anyOf.some((action) => evaluate(m, { module: "trips", action, unitId: unit.id }))) assertCan(m, { module: "trips", action: anyOf[0] as string, unitId: unit.id });
  } catch (err) {
    if (err instanceof ForbiddenError) return FORBIDDEN;
    throw err;
  }
  const body = typeof input === "object" && input !== null && !Array.isArray(input) ? (input as Record<string, unknown>) : {};
  const locale = (await getLocale()) === "en" ? "en" : "th";
  return { tenantId: auth.active.tenantId, userId: auth.user.id, unitId: unit.id, body, locale };
}
const staffCtx = (e: Entered) => ({ tenantId: e.tenantId, unitId: e.unitId, channel: "COUNTER", actor: { kind: "STAFF", userId: e.userId }, locale: e.locale });

/** รายชื่อเช็กอินของรอบ (โหลดใหม่หลังส่ง/ยกเลิก) — input: { departureId } */
export async function loadOpsRosterAction(unitSlug: string, input: unknown) {
  const e = await enter(unitSlug, input, [P_CHECKIN, P_VIEW]);
  if (isDenied(e)) return e;
  return loadStaffCheckinRoster(staffCtx(e), { departureId: e.body.departureId });
}

/** ส่งเหตุการณ์เช็กอิน (แตะชื่อ/สแกน QR · คิวในเครื่อง) — input: { departureId, events[] } */
export async function submitOpsCheckinsAction(unitSlug: string, input: unknown) {
  const e = await enter(unitSlug, input, [P_CHECKIN]);
  if (isDenied(e)) return e;
  return submitStaffCheckins(staffCtx(e), { departureId: e.body.departureId, events: e.body.events });
}

/** ยกเลิกเช็กอิน (ออนไลน์เท่านั้น · CAS) — input: { bookingId, paxCount, expectedCheckedInPax, eventKey, deviceId? } */
export async function undoOpsCheckinAction(unitSlug: string, input: unknown) {
  const e = await enter(unitSlug, input, [P_CHECKIN]);
  if (isDenied(e)) return e;
  const b = e.body;
  return undoCheckin(staffCtx(e), { bookingId: b.bookingId, paxCount: b.paxCount, expectedCheckedInPax: b.expectedCheckedInPax, eventKey: b.eventKey, ...(b.deviceId !== undefined ? { deviceId: b.deviceId } : {}) });
}

/** สรุปจบงานของพนักงาน (มติรอบ 3 D2) — input: { departureId, incident?, equipment? } */
export async function submitOpsReportAction(unitSlug: string, input: unknown) {
  const e = await enter(unitSlug, input, [P_CHECKIN]);
  if (isDenied(e)) return e;
  const b = e.body;
  return submitCrewReport(staffCtx(e), { departureId: b.departureId, ...(b.incident !== undefined ? { incident: b.incident } : {}), ...(b.equipment !== undefined ? { equipment: b.equipment } : {}) });
}

/** รายการลิงก์ทีมงานของรอบ + ชื่อผู้ออก — input: { departureId } */
export async function listCrewLinksAction(unitSlug: string, input: unknown) {
  const e = await enter(unitSlug, input, [P_SHARE]);
  if (isDenied(e)) return e;
  return loadCrewLinksVM({ tenantId: e.tenantId, actorUserId: e.userId }, { unitId: e.unitId, departureId: e.body.departureId });
}

/** ออกลิงก์ไกด์ (บทบาทคนขับรอบ c) — input: { departureId } · คืน path ที่มีโทเค็นหลัง # ครั้งเดียว (ไม่มีชื่อโดเมน — จอเติม origin เอง) */
export async function issueCrewLinkAction(unitSlug: string, input: unknown) {
  const e = await enter(unitSlug, input, [P_SHARE]);
  if (isDenied(e)) return e;
  const r = await issueCrewLink(staffCtx(e), { departureId: e.body.departureId, role: "GUIDE" });
  if (!r.ok) return r;
  return { ok: true as const, value: { id: r.value.link.id, expiresAt: r.value.link.expiresAt, url: r.value.url } };
}

/** เพิกถอนลิงก์ — input: { crewLinkId } */
export async function revokeCrewLinkAction(unitSlug: string, input: unknown) {
  const e = await enter(unitSlug, input, [P_SHARE]);
  if (isDenied(e)) return e;
  return revokeCrewLink(staffCtx(e), { crewLinkId: e.body.crewLinkId });
}
