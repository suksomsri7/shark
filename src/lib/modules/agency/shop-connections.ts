// ─────────────────────────────────────────────────────────────
// agency/shop-connections.ts — ร้านดู/เพิกถอนคีย์ API · ปิด webhook · สวิตช์รายเอเจนซี่ · RUN TRIPS A2.5c1 (ใบ ledger/trips-briefs/A2.5-current.md §c1 · มติ C1–C3 Q14)
// 🔴 สิทธิ์: เพิกถอน/ปิดฮุค = ไม่จำกัดหน่วย ∧ (agency.account.suspend หรือ agency.settings.edit) · สวิตช์ = ไม่จำกัดหน่วย ∧ agency.settings.edit (setSettings ตรวจซ้ำ · ห้ามส่งผู้กระทำปลอม)
//    FORBIDDEN ตัดสินก่อนอ่านอินพุต/id · ร้านอื่น/บัญชีอื่น/ไม่มีจริง/มองไม่เห็น ⇒ NOT_FOUND รูปเดียว
// 🔴 SQL ดิบทุกตัวผูก tenantId + agentAccountId เอง (tenantDb ไม่กรอง SQL ดิบ) · ไม่อ่านแฮช/กล่องลับ · URL ของฮุคออกได้แค่โฮสต์ (path/query ของเอเจนซี่มีรหัสลับได้) · ผู้สร้างคีย์ไม่ออก
// 🔴 ปิดฮุค = active false เท่านั้น — เวลาที่ "ระบบปิดเพราะส่งล้ม" ห้ามแตะ (จอเอเจนซี่ใช้แยกเหตุ) · ไม่แจ้งเอเจนซี่ (Q14)
// 🔴 ปิดสวิตช์ไม่ใช่การเพิกถอน (เปิดกลับ = คีย์เดิมใช้ได้) · บริการไม่ throw
// ─────────────────────────────────────────────────────────────
import { z } from "zod";
import { evaluate } from "@/lib/core/rbac";
import { setSettings } from "@/lib/core/settings";
import { AGENCY_ID_RE, agencyFail, type AgencyFail } from "./accounts-core";
import { agentDevAccountOf, agentDevCreatorsOf, agentDevSwitchesOf } from "./entry";
import { agentLinkGateOf, type AgentLinkGate } from "./links";
import { agencyTx, guarded, halt, parseIn } from "./requests";

export type ShopConnectionsCtx = { tenantId: string; actorUserId: string };
export const AGENT_CONNECTION_SWITCHES = ["agency.api.enabled", "agency.webhook.enabled"] as const;
export type AgentConnectionSwitch = (typeof AGENT_CONNECTION_SWITCHES)[number];
export type ShopAgentKeyRow = { id: string; name: string; last4: string; createdAt: string; expiresAt: string | null; lastUsedAt: string | null; revoked: boolean; whyNot: "REVOKED" | "EXPIRED" | "CREATOR" | null };
/** host = ชื่อโฮสต์เท่านั้น · disabledAt มีค่า = ระบบปิดเพราะส่งล้ม (ร้าน/เอเจนซี่ปิดเอง = null) */
export type ShopAgentHookRow = { id: string; host: string; events: string[]; active: boolean; disabledAt: string | null; lastDeliveredAt: string | null; failCount: number; createdAt: string };
export type AgentConnections = {
  ok: true;
  switches: { api: boolean; webhook: boolean };
  can: { revoke: boolean; switch: boolean };
  keys: ShopAgentKeyRow[];
  hooks: ShopAgentHookRow[];
};

const ROWS_MAX = 50;
const ID = z.string().regex(AGENCY_ID_RE);
const LIST_IN = z.strictObject({ agentAccountId: ID });
const ONE_IN = z.strictObject({ agentAccountId: ID, id: ID });
const SWITCH_IN = z.strictObject({ agentAccountId: ID, key: z.enum(AGENT_CONNECTION_SWITCHES), on: z.boolean() });
const isoOf = (d: Date | null): string | null => d?.toISOString() ?? null;
const hostOf = (url: string): string => (URL.canParse(url) ? new URL(url).hostname : "");
const tenantOf = (ctx: unknown): string | undefined => {
  const t = typeof ctx === "object" && ctx !== null ? (ctx as Record<string, unknown>).tenantId : undefined;
  return typeof t === "string" ? t : undefined;
};

type Gate = AgentLinkGate & { can: AgentConnections["can"] };
/** สมาชิกภาพสดของผู้กระทำ (ด่านเดียวกับลิงก์ขาย) + สิทธิ์ของการ์ดนี้ */
async function gateOf(ctx: unknown, need: "view" | "revoke" | "switch"): Promise<Gate> {
  const g = await agentLinkGateOf(ctx);
  if ("ok" in g) return halt("FORBIDDEN");
  const has = (action: string) => evaluate(g.member, { module: "agency", action });
  const settings = has("agency.settings.edit");
  const stop = settings || has("agency.account.suspend");
  const can = { revoke: g.unrestricted && stop, switch: g.unrestricted && settings };
  if (!(need === "view" ? stop || has("agency.account.view") : can[need])) halt("FORBIDDEN");
  return { ...g, can };
}

/** สวิตช์ · คีย์ (≤ 50 · ยังไม่เพิกถอนมาก่อน แล้วใหม่ก่อน) · ฮุค ของบัญชี — ดูได้แม้บัญชีระงับ/สวิตช์ปิด · คิวรีคงที่ 7 */
export async function listAgentConnections(ctx: ShopConnectionsCtx, input: unknown): Promise<AgentConnections | AgencyFail> {
  return guarded("listAgentConnections", tenantOf(ctx), async () => {
    const g = await gateOf(ctx, "view");
    const { agentAccountId } = parseIn(LIST_IN, input);
    const { tenantId, db } = g;
    const acc = await agentDevAccountOf(tenantId, agentAccountId);
    if (!acc || !(g.unrestricted || acc.unitIds.length === 0 || acc.unitIds.some((u) => g.member.unitAccess.includes(u)))) return halt("NOT_FOUND");
    const now = new Date(); // อายุคีย์ตัดสินด้วยนาฬิกาจริงเหมือนประตู API
    const [sw, rows, hookRows] = await Promise.all([
      agentDevSwitchesOf(tenantId, agentAccountId, acc, AGENT_CONNECTION_SWITCHES, now),
      db.agentApiKey.findMany({
        where: { tenantId, agentAccountId },
        select: { id: true, name: true, last4: true, createdAt: true, expiresAt: true, lastUsedAt: true, revokedAt: true, createdByAgentUserId: true },
        orderBy: [{ revokedAt: { sort: "desc", nulls: "first" } }, { createdAt: "desc" }, { id: "asc" }],
        take: ROWS_MAX,
      }),
      db.agentWebhook.findMany({
        where: { tenantId, agentAccountId },
        select: { id: true, url: true, events: true, active: true, disabledAt: true, lastDeliveredAt: true, failCount: true, createdAt: true },
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        take: ROWS_MAX,
      }),
    ]);
    const creators = await agentDevCreatorsOf(tenantId, agentAccountId, rows.flatMap((r) => (r.revokedAt === null && r.createdByAgentUserId ? [r.createdByAgentUserId] : [])));
    /** ลำดับเหตุเดียวกับหน้านักพัฒนาของเอเจนซี่ (portalApiKeys) */
    const whyNotOf = (r: (typeof rows)[number]): ShopAgentKeyRow["whyNot"] => {
      if (r.revokedAt !== null) return "REVOKED";
      if (!r.expiresAt || r.expiresAt <= now) return "EXPIRED";
      return r.createdByAgentUserId && creators.has(r.createdByAgentUserId) ? null : "CREATOR";
    };
    return {
      ok: true as const,
      switches: { api: sw["agency.api.enabled"], webhook: sw["agency.webhook.enabled"] },
      can: g.can,
      keys: rows.map((r): ShopAgentKeyRow => ({
        id: r.id, name: r.name, last4: r.last4, createdAt: r.createdAt.toISOString(), expiresAt: isoOf(r.expiresAt), lastUsedAt: isoOf(r.lastUsedAt), revoked: r.revokedAt !== null, whyNot: whyNotOf(r),
      })),
      hooks: hookRows.map((h): ShopAgentHookRow => ({
        id: h.id, host: hostOf(h.url), events: h.events, active: h.active, disabledAt: isoOf(h.disabledAt), lastDeliveredAt: isoOf(h.lastDeliveredAt), failCount: h.failCount, createdAt: h.createdAt.toISOString(),
      })),
    };
  });
}

/** เพิกถอนคีย์ (ทางเดียว · ทำได้แม้สวิตช์ปิด/บัญชีระงับ) — คำขอถัดไปของคีย์ = 401 · เพิกถอนไปแล้ว (ใครก็ตาม) ⇒ replayed ไม่แตะเวลา ไม่มี audit เพิ่ม */
export async function revokeAgentApiKeyByShop(ctx: ShopConnectionsCtx, input: unknown): Promise<{ ok: true; replayed: boolean } | AgencyFail> {
  return guarded("revokeAgentApiKeyByShop", tenantOf(ctx), async () => {
    const { tenantId, userId } = await gateOf(ctx, "revoke");
    const { agentAccountId, id } = parseIn(ONE_IN, input);
    return agencyTx(tenantId, async (tx) => {
      const [k] = await tx.$queryRaw<{ last4: string; revokedAt: Date | null }[]>`
        SELECT "last4", "revokedAt" FROM "AgentApiKey" WHERE "id" = ${id} AND "tenantId" = ${tenantId} AND "agentAccountId" = ${agentAccountId} FOR UPDATE`;
      if (!k) return halt("NOT_FOUND");
      if (k.revokedAt !== null) return { ok: true as const, replayed: true };
      await tx.agentApiKey.updateMany({ where: { id, tenantId, agentAccountId, revokedAt: null }, data: { revokedAt: new Date() } });
      await tx.auditLog.create({
        data: { tenantId, actorType: "USER", actorId: userId, action: "agency.apikey.revoked", targetType: "AgentApiKey", targetId: id, after: { agentAccountId, last4: k.last4 } },
      });
      return { ok: true as const, replayed: false };
    });
  });
}

/** ปิดฮุค — ข่าวค้างถูกงานส่งทิ้งเอง · ปิดอยู่แล้ว (ใครก็ตาม) ⇒ replayed ค่าเดิมคงหมด · เอเจนซี่เปิดกลับเองได้ถ้าสวิตช์ยังเปิด (หยุดถาวร = ปิดสวิตช์) */
export async function disableAgentWebhookByShop(ctx: ShopConnectionsCtx, input: unknown): Promise<{ ok: true; replayed: boolean } | AgencyFail> {
  return guarded("disableAgentWebhookByShop", tenantOf(ctx), async () => {
    const { tenantId, userId } = await gateOf(ctx, "revoke");
    const { agentAccountId, id } = parseIn(ONE_IN, input);
    return agencyTx(tenantId, async (tx) => {
      const [h] = await tx.$queryRaw<{ url: string; active: boolean }[]>`
        SELECT "url", "active" FROM "AgentWebhook" WHERE "id" = ${id} AND "tenantId" = ${tenantId} AND "agentAccountId" = ${agentAccountId} FOR UPDATE`;
      if (!h) return halt("NOT_FOUND");
      if (!h.active) return { ok: true as const, replayed: true };
      await tx.agentWebhook.updateMany({ where: { id, tenantId, agentAccountId }, data: { active: false } });
      await tx.auditLog.create({
        data: { tenantId, actorType: "USER", actorId: userId, action: "agency.webhook.updated", targetType: "AgentWebhook", targetId: id, after: { agentAccountId, host: hostOf(h.url), active: false } },
      });
      return { ok: true as const, replayed: false };
    });
  });
}

/** สวิตช์ API/webhook ของบัญชีนี้ (ชั้น AGENT) — ประวัติ/audit เป็นของเครื่องยนต์ค่าตั้ง · ค่าที่ขอ = ค่าที่สืบมาและยังไม่มีแถว ⇒ เครื่องยนต์ไม่เก็บแถว (มติ C3) */
export async function setAgentConnectionSwitch(ctx: ShopConnectionsCtx, input: unknown): Promise<{ ok: true; on: boolean } | AgencyFail> {
  return guarded("setAgentConnectionSwitch", tenantOf(ctx), async () => {
    const { tenantId, userId, member } = await gateOf(ctx, "switch");
    const { agentAccountId, key, on } = parseIn(SWITCH_IN, input);
    const r = await setSettings({ ...member, userId }, { tenantId }, [{ key, scope: "AGENT", scopeId: agentAccountId, value: on }]);
    if (r.ok) return { ok: true as const, on };
    if (r.code === "NOT_FOUND") return halt("NOT_FOUND");
    if (r.code === "PERMISSION") return halt("FORBIDDEN");
    return agencyFail("BUSY", { reason: r.code }); // อินพุตผ่านด่านแล้วและสองคีย์นี้ไม่มีกฎหมาย/ตัวต่อ ⇒ เหลือแค่ชนกัน
  });
}
