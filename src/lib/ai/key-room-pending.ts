// key-room-pending.ts — ข้อเสนอที่รอยืนยันจาก "ห้องของคีย์ API" (ผู้ช่วยภายนอก: Leka MCP · ประตู REST /api/v1/ai/*) ที่ผู้ใช้นี้เห็น
//
// รอบแก้ MCP (19 ธ.ค. · A1) ▸ เดิมข้อเสนอจากคีย์ไปอยู่ในห้อง `k~<keyId>~…` ซึ่งแผงผู้ช่วยบนเว็บไม่โหลด (โหลดแค่ห้องของผู้ใช้เอง)
//   ⇒ บนเว็บไม่มีที่ยืนยัน · แอปมือถือเห็นผ่านกล่องงานเข้า (`secretary/inbox.ts`)
//   กติกาการมองเห็น = ตัวเดียวกับกล่องงานเข้าของแอป: `canConfirmerSeeConversation` (ด่านผู้อนุมัติ — ห้องที่ไม่ได้สร้างโดยคนในร้าน
//   เช่นห้องของคีย์ = เจ้าของร้าน (role OWNER) · หรือสมาชิกห้องเลขาถ้าห้องนั้นมีแถว AiRoom) — ไม่มีกติกาใหม่
//   การกดยืนยัน/ยกเลิกยังผ่าน `confirmProposalAction` → `executeProposal` (ด่านทั้งหมดเดิม) · `rejectProposalAction` เหมือนข้อเสนอในห้องตัวเอง
// ต้นทุน: 1 query (ข้อเสนอ PENDING ที่ยังไม่หมดอายุของห้องคีย์) · ไม่มี = จบ · มี = ตรวจการมองเห็นต่อห้อง + ชื่อคีย์ 1 query
import { prisma, tenantDb } from "@/lib/core/db";
import type { MembershipCtx } from "@/lib/core/rbac";
import { canConfirmerSeeConversation } from "./conversations";
import { conversationCreatorOf } from "./conversation-owner";

/** ห้องของคีย์ API ขึ้นต้นด้วยแท็กนี้เสมอ (conversation-owner.ts: `k~<apiKeyId>~<สุ่ม>`) */
const KEY_ROOM_PREFIX = "k~";
const SCAN = 100;

export type KeyRoomPending = {
  id: string;
  kind: string; // HRAPI-INT ◂
  summary: string;
  risk: string;
  payload: unknown;
  conversationId: string;
  createdAt: Date;
  expiresAt: Date;
  /** ชื่อคีย์ที่สร้างข้อเสนอ ("" = คีย์ถูกลบไปแล้ว) */
  keyName: string;
};

/** ข้อเสนอ PENDING (ยังไม่หมดอายุ) ในห้องของคีย์ API ที่ผู้ใช้นี้เห็นในฐานะผู้อนุมัติ — เรียงเก่า→ใหม่ */
export async function keyRoomPendingProposals(tenantId: string, userId: string, m: Pick<MembershipCtx, "role">, take = 30): Promise<KeyRoomPending[]> {
  if (!tenantId || !userId) return [];
  const db = tenantDb({ tenantId });
  const rows = await db.aiProposal.findMany({
    where: { status: "PENDING", expiresAt: { gt: new Date() }, conversationId: { startsWith: KEY_ROOM_PREFIX } },
    orderBy: { createdAt: "asc" },
    take: SCAN,
    select: { id: true, kind: true, summary: true, risk: true, payload: true, conversationId: true, createdAt: true, expiresAt: true, resultNote: true },
  });
  const live = rows.filter((r) => r.conversationId.startsWith(KEY_ROOM_PREFIX) && !(typeof r.resultNote === "string" && r.resultNote.startsWith("WORKING#")));
  if (live.length === 0) return [];
  const convIds = [...new Set(live.map((r) => r.conversationId))];
  const seen = new Map<string, boolean>();
  for (const c of convIds) seen.set(c, await canConfirmerSeeConversation(tenantId, m, userId, c));
  const visible = live.filter((r) => seen.get(r.conversationId) === true).slice(0, take);
  if (visible.length === 0) return [];
  const keyIds = [...new Set(visible.map((r) => conversationCreatorOf(r.conversationId)?.id).filter((x): x is string => !!x))];
  const keys = keyIds.length ? await db.apiKey.findMany({ where: { id: { in: keyIds } }, select: { id: true, name: true } }) : [];
  const nameOf = new Map(keys.map((k) => [k.id, k.name]));
  return visible.map((r) => ({
    id: r.id,
    kind: r.kind,
    summary: r.summary,
    risk: r.risk,
    payload: r.payload,
    conversationId: r.conversationId,
    createdAt: r.createdAt,
    expiresAt: r.expiresAt,
    keyName: nameOf.get(conversationCreatorOf(r.conversationId)?.id ?? "") ?? "",
  }));
}

/** ป้ายที่มาบนการ์ด */
export const keyRoomOriginLabel = (keyName: string) => `จากผู้ช่วยภายนอก · ${keyName || "คีย์ API"}`;

/**
 * ที่มาของข้อเสนอสำหรับ DTO ของแอป (กล่องรออนุมัติ · การ์ดข้อเสนอ) — รูปกลาง `{kind, label, name}` ·
 *   `external_key` = ห้องของคีย์ API (label = ป้ายเดียวกับการ์ดเว็บ · name = ชื่อคีย์ "" = คีย์ถูกลบ) ·
 *   ชนิดอื่น (เช่น `external_app` ของแอปที่เชื่อมผ่าน OAuth) เพิ่มทีหลังได้ — แอปแสดง `label` ของชนิดที่ไม่รู้จักตรง ๆ
 */
export type ProposalOrigin = { kind: "external_key" | (string & {}); label: string; name: string; /** ที่มาถูกเพิกถอน/หมดอายุแล้ว (ใส่ที่ grant-room-origins.ts `liveOriginOf`) */ inactive?: true };

/** บทสนทนานี้เป็นห้องของคีย์ API ไหม (ดูจากรหัสอย่างเดียว) */
export const isKeyRoomConversation = (conversationId: string | null | undefined): boolean =>
  typeof conversationId === "string" && conversationId.startsWith(KEY_ROOM_PREFIX) && conversationCreatorOf(conversationId)?.kind === "apiKey";

/** ที่มาของบทสนทนาหลายห้องในร้านเดียว — ไม่มีห้องของคีย์ = Map ว่าง (ไม่ query) · มี = อ่านชื่อคีย์ 1 query */
export async function keyRoomOrigins(tenantId: string, conversationIds: readonly string[]): Promise<Map<string, ProposalOrigin>> {
  const out = new Map<string, ProposalOrigin>();
  const keyConvs = [...new Set(conversationIds.filter(isKeyRoomConversation))];
  if (!tenantId || keyConvs.length === 0) return out;
  const keyIds = [...new Set(keyConvs.map((c) => conversationCreatorOf(c)?.id).filter((x): x is string => !!x))];
  const keys = await tenantDb({ tenantId }).apiKey.findMany({ where: { id: { in: keyIds } }, select: { id: true, name: true } });
  const nameOf = new Map(keys.map((k) => [k.id, k.name]));
  for (const c of keyConvs) {
    const name = nameOf.get(conversationCreatorOf(c)?.id ?? "") ?? "";
    out.set(c, { kind: "external_key", label: keyRoomOriginLabel(name), name });
  }
  return out;
}

/**
 * MCP มือถือ (20 ธ.ค. รอบ 2) ▸ บทสนทนาที่ไม่ได้สร้างโดยคนในร้าน (ห้องของคีย์ API `k~…` · งานภายใน `s~…`) — ดูจากรหัสอย่างเดียว ·
 *   คนในร้าน (เจ้าของร้านเห็นห้องเหล่านี้ได้) ห้ามส่งข้อความต่อในห้องนี้: ข้อเสนอที่เกิดในเทิร์นนั้นจะถูกนับเป็นของคีย์/งานภายใน
 *   ⇒ ประตูส่งแชทของคน (แอป `chat/send` · เว็บ `sendAiMessageAction` · ผู้ช่วยหน้าสมาชิก) ตอบ 409/ข้อความ `NON_MEMBER_ROOM_NOTE`
 */
export const isNonMemberConversation = (conversationId: string | null | undefined): boolean => {
  const c = conversationCreatorOf(typeof conversationId === "string" ? conversationId.trim() : "");
  return c?.kind === "apiKey" || c?.kind === "system";
};
/**
 * รอบแก้ 21 ธ.ค. (a) ▸ ที่มาของห้องนี้ "ตายแล้ว" ไหม — ข้อเสนอ/แผนที่ผู้ช่วยภายนอกเขียนไว้ก่อนคีย์/การเชื่อมถูกเพิกถอน ห้ามยืนยันแล้วทำจริง
 *   • ห้องของคีย์ API (`k~<keyId>~…`): คีย์ถูกลบ · ถูกเพิกถอน (รวมถูกหมุนไปเป็นคีย์ใหม่) · หมดอายุ ·
 *     ห้องของ MCP (ชื่อห้องขึ้นต้น `MCP_CONVERSATION_TITLE`) แต่คีย์ถูกปิด MCP แล้ว — ห้องของประตู REST `/api/v1/ai/tools` ไม่ต้องเปิด MCP จึงไม่ตรวจข้อนี้
 *   • ห้องของการเชื่อม OAuth (`u~…` ที่เป็น `McpOAuthGrant.conversationId` — 1 การเชื่อม = 1 ห้อง): การเชื่อมถูกตัด · เกินอายุสูงสุด
 *   คืนเหตุ (ไทย) = ปฏิเสธการยืนยัน (ใบ/แผน **คง PENDING** ให้กดปฏิเสธได้) · null = ไม่ใช่ห้องภายนอก หรือที่มายังใช้ได้
 *   ห้องปกติของคนในร้าน: 1 query (หาแถวการเชื่อมของห้องนั้น · ไม่มี = null) · ห้องงานภายใน `s~` / ห้องรุ่นเดิม = ไม่ query
 */
export async function originRevokedNote(tenantId: string, conversationId: string | null | undefined): Promise<string | null> {
  if (!tenantId || typeof conversationId !== "string" || !conversationId) return null;
  return (await originRevokedNotes(tenantId, [conversationId])).get(conversationId) ?? null;
}

/**
 * H1-R1 ▸ `originRevokedNote` หลายห้องพร้อมกัน (กติกาเดียว อยู่ที่นี่ที่เดียว) — ห้อง → เหตุที่ยืนยันไม่ได้แล้ว · ห้องที่ยังใช้ได้/ไม่ใช่ห้องภายนอก = ไม่อยู่ใน Map ·
 *   ≤ 3 query ไม่ว่ากี่ห้อง (คีย์ · ชื่อห้องเมื่อมีคีย์ที่ปิด MCP · การเชื่อม OAuth) — ประตู REST เปิดห้องใหม่ทุกคำขอ ⇒ ห้องของคีย์หนึ่งใบมีได้มาก ◂
 */
export async function originRevokedNotes(tenantId: string, conversationIds: readonly string[]): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  const ids = [...new Set(conversationIds.filter((x) => typeof x === "string" && x))];
  if (!tenantId || ids.length === 0) return out;
  const db = tenantDb({ tenantId });
  const keyRooms: { conv: string; keyId: string }[] = [];
  const memberRooms: string[] = [];
  for (const conv of ids) {
    const c = conversationCreatorOf(conv);
    if (c?.kind === "apiKey") keyRooms.push({ conv, keyId: c.id });
    else if (c?.kind === "member") memberRooms.push(conv);
  }
  if (keyRooms.length > 0) {
    const keys = await db.apiKey.findMany({ where: { id: { in: [...new Set(keyRooms.map((r) => r.keyId))] } }, select: { id: true, revokedAt: true, expiresAt: true, mcpEnabledAt: true } });
    const byId = new Map(keys.map((k) => [k.id, k]));
    const mcpOff: string[] = [];
    for (const { conv, keyId } of keyRooms) {
      const k = byId.get(keyId);
      if (!k) out.set(conv, ORIGIN_GONE_NOTE("คีย์ API ที่สร้างรายการนี้ถูกลบไปแล้ว"));
      else if (k.revokedAt) out.set(conv, ORIGIN_GONE_NOTE("คีย์ API ที่สร้างรายการนี้ถูกเพิกถอนแล้ว"));
      else if (k.expiresAt && k.expiresAt.getTime() <= Date.now()) out.set(conv, ORIGIN_GONE_NOTE("คีย์ API ที่สร้างรายการนี้หมดอายุแล้ว"));
      else if (!k.mcpEnabledAt) mcpOff.push(conv);
    }
    if (mcpOff.length > 0) {
      const { MCP_CONVERSATION_TITLE } = await import("@/lib/mcp/protocol");
      const convs = await db.aiConversation.findMany({ where: { id: { in: mcpOff } }, select: { id: true, title: true } });
      for (const c of convs) if (c.title?.startsWith(MCP_CONVERSATION_TITLE)) out.set(c.id, ORIGIN_GONE_NOTE("คีย์ API ที่สร้างรายการนี้ถูกปิดการใช้กับผู้ช่วยภายนอก (MCP) แล้ว"));
    }
  }
  if (memberRooms.length > 0) {
    const grants = await prisma.mcpOAuthGrant.findMany({ where: { tenantId, conversationId: { in: memberRooms } }, orderBy: { createdAt: "desc" }, select: { conversationId: true, revokedAt: true, createdAt: true } });
    const latest = new Map<string, (typeof grants)[number]>();
    for (const g of grants) if (g.conversationId && !latest.has(g.conversationId)) latest.set(g.conversationId, g);
    if (latest.size > 0) {
      const { grantTooOld } = await import("@/lib/oauth/grants");
      for (const [conv, g] of latest) {
        if (g.revokedAt) out.set(conv, ORIGIN_GONE_NOTE("แอปภายนอกที่สร้างรายการนี้ถูกตัดการเชื่อมแล้ว"));
        else if (grantTooOld(g.createdAt)) out.set(conv, ORIGIN_GONE_NOTE("การเชื่อมของแอปภายนอกที่สร้างรายการนี้หมดอายุแล้ว"));
      }
    }
  }
  return out;
}
/**
 * ห้องของผู้ช่วยภายนอกเลิกใช้แล้ว (คนลบห้อง · การเชื่อมย้ายไปห้องใหม่) ⇒ ข้อเสนอ/แผนที่ยัง PENDING ของห้องนั้น → REJECTED
 *   (สถานะเดียวกับการลบห้องเลขา `rooms.hideRoom`) — ไม่งั้นใบค้างไม่มีป้ายที่มา ไม่ผ่านด่านอ่านเต็ม และตรวจการเพิกถอนไม่ได้
 *   ผู้เรียกต้องแน่ใจว่าเป็นห้องของผู้ช่วยภายนอก
 */
export async function closeRoomPending(tenantId: string, conversationId: string): Promise<void> {
  const where = { tenantId, conversationId, status: "PENDING" as const };
  await prisma.$transaction([
    prisma.aiProposal.updateMany({ where, data: { status: "REJECTED" } }),
    prisma.aiPlan.updateMany({ where, data: { status: "REJECTED" } }),
  ]);
}

const ORIGIN_GONE_NOTE = (why: string) => `${why} — รายการนี้จึงยืนยันไม่ได้แล้ว กดยกเลิกหรือตีกลับเพื่อปิดรายการได้ ไม่มีอะไรเปลี่ยนในร้าน`;

export const NON_MEMBER_ROOM_NOTE ="ห้องนี้เป็นของผู้ช่วยภายนอกหรืองานอัตโนมัติ — ดูได้อย่างเดียว ส่งข้อความต่อในห้องนี้ไม่ได้ (เริ่มแชทใหม่แทน)";
