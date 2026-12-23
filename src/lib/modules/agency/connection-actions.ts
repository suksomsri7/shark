"use server";
// ─────────────────────────────────────────────────────────────
// agency/connection-actions.ts — server action ของการ์ด "การเชื่อมต่อ" ของเอเจนซี่ฝั่งร้าน (RUN TRIPS A2.5c1 · ใบ §c1.1 §c1.2)
// 🔴 ส่งออกเฉพาะ async function · ร้าน/ผู้ใช้จาก session (requireUnit) — อินพุตส่งต่อให้บริการตรวจแบบ strict (ฟิลด์ตัวตนที่แถมมา ⇒ VALIDATION)
// 🔴 สิทธิ์สองชั้น: assertCan จาก session (ชั้นแรก) + บริการ (สมาชิกภาพสด · ไม่จำกัดหน่วย · การเป็นเจ้าของแถว) — ไม่มีสิทธิ์ ⇒ { ok:false, code:"FORBIDDEN" } ไม่ throw
// ─────────────────────────────────────────────────────────────
import { requireUnit } from "@/lib/core/context";
import { assertCan, ForbiddenError, type MembershipCtx } from "@/lib/core/rbac";
import type { AgencyFail } from "./accounts-core";
import { disableAgentWebhookByShop, revokeAgentApiKeyByShop, setAgentConnectionSwitch, type ShopConnectionsCtx } from "./shop-connections";

export type AgentConnectionActionFail = { ok: false; code: string; reason?: string };
const failOf = (r: AgencyFail): AgentConnectionActionFail => ({ ok: false, code: r.code, ...(r.reason ? { reason: r.reason } : {}) });

/** ctx จาก session เมื่อมีสิทธิ์ข้อใดข้อหนึ่ง · ไม่มี ⇒ null */
async function ctxOf(unitSlug: unknown, needs: readonly string[]): Promise<ShopConnectionsCtx | null> {
  const { auth } = await requireUnit(String(unitSlug ?? ""));
  const { role, unitAccess, permissions: p, tenantId } = auth.active;
  const m: MembershipCtx = {
    role,
    unitAccess: Array.isArray(unitAccess) ? unitAccess.filter((x): x is string => typeof x === "string") : [],
    permissions: typeof p === "object" && p !== null && !Array.isArray(p) ? (p as Record<string, unknown>) : {},
  };
  for (const action of needs) {
    try {
      assertCan(m, { module: "agency", action });
      return { tenantId, actorUserId: auth.user.id };
    } catch (err) {
      if (!(err instanceof ForbiddenError)) throw err;
    }
  }
  return null;
}
const REVOKE = ["agency.settings.edit", "agency.account.suspend"] as const;
const SWITCH = ["agency.settings.edit"] as const;
const FORBIDDEN: AgentConnectionActionFail = { ok: false, code: "FORBIDDEN" };

/** เพิกถอนคีย์ API — input: { agentAccountId, id } */
export async function revokeAgentApiKeyAction(unitSlug: string, input: unknown): Promise<{ ok: true; replayed: boolean } | AgentConnectionActionFail> {
  const ctx = await ctxOf(unitSlug, REVOKE);
  if (!ctx) return FORBIDDEN;
  const r = await revokeAgentApiKeyByShop(ctx, input);
  return r.ok ? r : failOf(r);
}

/** ปิด webhook — input: { agentAccountId, id } */
export async function disableAgentWebhookAction(unitSlug: string, input: unknown): Promise<{ ok: true; replayed: boolean } | AgentConnectionActionFail> {
  const ctx = await ctxOf(unitSlug, REVOKE);
  if (!ctx) return FORBIDDEN;
  const r = await disableAgentWebhookByShop(ctx, input);
  return r.ok ? r : failOf(r);
}

/** สวิตช์ — input: { agentAccountId, key: "agency.api.enabled" | "agency.webhook.enabled", on: boolean } */
export async function setAgentConnectionSwitchAction(unitSlug: string, input: unknown): Promise<{ ok: true; on: boolean } | AgentConnectionActionFail> {
  const ctx = await ctxOf(unitSlug, SWITCH);
  if (!ctx) return FORBIDDEN;
  const r = await setAgentConnectionSwitch(ctx, input);
  return r.ok ? r : failOf(r);
}
