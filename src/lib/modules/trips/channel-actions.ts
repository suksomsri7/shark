"use server";
// ─────────────────────────────────────────────────────────────
// trips/channel-actions.ts — server action ของจอ "หน้าจองและช่องทาง" (RUN TRIPS W3.2a · จอ = รอบ b)
// ทุกตัว: requireUnit (หน่วยของร้านที่เข้าได้ ไม่งั้น 404) → หน่วย TRIPS → assertCan trips.settings.edit → บริการ (ตรวจซ้ำทุกด่านจากสมาชิกภาพสด)
// 🔴 "use server" ⇒ ส่งออกเฉพาะ async function · unitId มาจาก slug ของหน้าเสมอ · action ไม่ยิงเครือข่าย (ขอตรวจ = ตั้งเวลาให้งานเบื้องหลัง)
// ─────────────────────────────────────────────────────────────
import { refresh } from "next/cache";
import { requireUnit } from "@/lib/core/context";
import { ForbiddenError, assertCan, type MembershipCtx } from "@/lib/core/rbac";
import { addEmbedDomain, removeEmbedDomain, requestEmbedDomainCheck, type AddEmbedDomainValue, type EmbedDomainFail, type RemoveEmbedDomainValue, type RequestEmbedCheckValue } from "./embed-domains";

type Guarded = { ctx: { tenantId: string; actorUserId: string }; unitId: string };
const NO_RIGHT: EmbedDomainFail = { ok: false, code: "FORBIDDEN", message: "บัญชีนี้ยังไม่ได้รับสิทธิ์ทำรายการนี้ — ติดต่อเจ้าของร้านหรือผู้จัดการเพื่อขอสิทธิ์" };
const NOT_TRIPS: EmbedDomainFail = { ok: false, code: "UNIT_NOT_TRIPS", message: "หน่วยนี้ไม่ใช่หน่วยทัวร์" };

async function guard(unitSlug: string): Promise<Guarded | EmbedDomainFail> {
  const { auth, unit } = await requireUnit(String(unitSlug ?? ""));
  if (unit.type !== "TRIPS") return NOT_TRIPS;
  const p = auth.active.permissions;
  const m: MembershipCtx = {
    role: auth.active.role,
    unitAccess: Array.isArray(auth.active.unitAccess) ? auth.active.unitAccess.filter((x): x is string => typeof x === "string") : [],
    permissions: typeof p === "object" && p !== null && !Array.isArray(p) ? (p as Record<string, unknown>) : {},
  };
  try {
    assertCan(m, { module: "trips", action: "trips.settings.edit", unitId: unit.id });
  } catch (e) {
    if (e instanceof ForbiddenError) return NO_RIGHT;
    throw e;
  }
  return { ctx: { tenantId: auth.active.tenantId, actorUserId: auth.user.id }, unitId: unit.id };
}
const isFail = (x: unknown): x is EmbedDomainFail => typeof x === "object" && x !== null && (x as { ok?: unknown }).ok === false;
const hostOf = (input: unknown) => (typeof input === "object" && input !== null ? (input as Record<string, unknown>).host : undefined);

export async function addEmbedDomainAction(unitSlug: string, input: unknown): Promise<AddEmbedDomainValue | EmbedDomainFail> {
  const g = await guard(unitSlug);
  if (isFail(g)) return g;
  const r = await addEmbedDomain(g.ctx, { unitId: g.unitId, host: hostOf(input) });
  if (r.ok) refresh();
  return r;
}

export async function removeEmbedDomainAction(unitSlug: string, input: unknown): Promise<RemoveEmbedDomainValue | EmbedDomainFail> {
  const g = await guard(unitSlug);
  if (isFail(g)) return g;
  const r = await removeEmbedDomain(g.ctx, { unitId: g.unitId, host: hostOf(input) });
  if (r.ok) refresh();
  return r;
}

export async function requestEmbedDomainCheckAction(unitSlug: string, input: unknown): Promise<RequestEmbedCheckValue | EmbedDomainFail> {
  const g = await guard(unitSlug);
  if (isFail(g)) return g;
  const r = await requestEmbedDomainCheck(g.ctx, { unitId: g.unitId, host: hostOf(input) });
  if (r.ok) refresh();
  return r;
}
