// key-room-pending.ts — ข้อเสนอที่รอยืนยันจาก "ห้องของคีย์ API" (ผู้ช่วยภายนอก: Leka MCP · ประตู REST /api/v1/ai/*) ที่ผู้ใช้นี้เห็น
//
// รอบแก้ MCP (19 ธ.ค. · A1) ▸ เดิมข้อเสนอจากคีย์ไปอยู่ในห้อง `k~<keyId>~…` ซึ่งแผงผู้ช่วยบนเว็บไม่โหลด (โหลดแค่ห้องของผู้ใช้เอง)
//   ⇒ บนเว็บไม่มีที่ยืนยัน · แอปมือถือเห็นผ่านกล่องงานเข้า (`secretary/inbox.ts`)
//   กติกาการมองเห็น = ตัวเดียวกับกล่องงานเข้าของแอป: `canConfirmerSeeConversation` (ด่านผู้อนุมัติ — ห้องที่ไม่ได้สร้างโดยคนในร้าน
//   เช่นห้องของคีย์ = เจ้าของร้าน (role OWNER) · หรือสมาชิกห้องเลขาถ้าห้องนั้นมีแถว AiRoom) — ไม่มีกติกาใหม่
//   การกดยืนยัน/ยกเลิกยังผ่าน `confirmProposalAction` → `executeProposal` (ด่านทั้งหมดเดิม) · `rejectProposalAction` เหมือนข้อเสนอในห้องตัวเอง
// ต้นทุน: 1 query (ข้อเสนอ PENDING ที่ยังไม่หมดอายุของห้องคีย์) · ไม่มี = จบ · มี = ตรวจการมองเห็นต่อห้อง + ชื่อคีย์ 1 query
import { tenantDb } from "@/lib/core/db";
import type { MembershipCtx } from "@/lib/core/rbac";
import { canConfirmerSeeConversation } from "./conversations";
import { conversationCreatorOf } from "./conversation-owner";

/** ห้องของคีย์ API ขึ้นต้นด้วยแท็กนี้เสมอ (conversation-owner.ts: `k~<apiKeyId>~<สุ่ม>`) */
const KEY_ROOM_PREFIX = "k~";
const SCAN = 100;

export type KeyRoomPending = {
  id: string;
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
    select: { id: true, summary: true, risk: true, payload: true, conversationId: true, createdAt: true, expiresAt: true, resultNote: true },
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
export type ProposalOrigin = {
  kind: "external_key" | (string & {});
  label: string;
  name: string;
  /** MOBILE-CARDS 22 ธ.ค. ▸ การเชื่อมต่อนี้ใช้ไม่ได้แล้ว (คีย์ถูกเพิกถอน/หมดอายุ/ลบ) ⇒ อนุมัติไม่ได้ (ตีกลับได้) · ไม่มีช่องนี้ = ใช้ได้ ◂ */
  inactive?: true;
};

type KeyLife = { revokedAt: Date | null; expiresAt: Date | null };
/** คีย์ใช้ไม่ได้แล้ว: ไม่พบ (ลบ) · เพิกถอน · หมดอายุ */
const keyDead = (k: KeyLife | null | undefined, now = new Date()): boolean => !k || !!k.revokedAt || (!!k.expiresAt && k.expiresAt.getTime() <= now.getTime());

export const DEAD_KEY_NOTE =
  "ผู้ช่วยภายนอกที่เสนอรายการนี้ถูกยกเลิกการเชื่อมต่อหรือหมดอายุแล้ว จึงอนุมัติไม่ได้ — ถ้ายังต้องการทำ ให้สั่งใหม่จากการเชื่อมต่อที่ใช้งานอยู่";

/**
 * MOBILE-CARDS 22 ธ.ค. ▸ ด่านของ executeProposal/executePlan: ข้อเสนอ/แผนจากห้องของคีย์ API ที่ใช้ไม่ได้แล้ว = ปฏิเสธ (คง PENDING · ตีกลับได้) ·
 *   ห้องอื่น = null (ไม่ query) · อ่านคีย์ไม่ได้ = ปฏิเสธไว้ก่อน ◂
 */
export async function deadKeyNote(tenantId: string, conversationId: string): Promise<string | null> {
  if (!isKeyRoomConversation(conversationId)) return null;
  const id = conversationCreatorOf(conversationId)?.id ?? "";
  try {
    const k = await tenantDb({ tenantId }).apiKey.findFirst({ where: { id }, select: { revokedAt: true, expiresAt: true } });
    return keyDead(k) ? DEAD_KEY_NOTE : null;
  } catch {
    return "ตรวจสถานะการเชื่อมต่อของผู้ช่วยภายนอกไม่ได้ชั่วคราว ลองใหม่อีกครั้ง";
  }
}

/** บทสนทนานี้เป็นห้องของคีย์ API ไหม (ดูจากรหัสอย่างเดียว) */
export const isKeyRoomConversation = (conversationId: string | null | undefined): boolean =>
  typeof conversationId === "string" && conversationId.startsWith(KEY_ROOM_PREFIX) && conversationCreatorOf(conversationId)?.kind === "apiKey";

/** ที่มาของบทสนทนาหลายห้องในร้านเดียว — ไม่มีห้องของคีย์ = Map ว่าง (ไม่ query) · มี = อ่านชื่อคีย์ 1 query */
export async function keyRoomOrigins(tenantId: string, conversationIds: readonly string[]): Promise<Map<string, ProposalOrigin>> {
  const out = new Map<string, ProposalOrigin>();
  const keyConvs = [...new Set(conversationIds.filter(isKeyRoomConversation))];
  if (!tenantId || keyConvs.length === 0) return out;
  const keyIds = [...new Set(keyConvs.map((c) => conversationCreatorOf(c)?.id).filter((x): x is string => !!x))];
  const keys = await tenantDb({ tenantId }).apiKey.findMany({ where: { id: { in: keyIds } }, select: { id: true, name: true, revokedAt: true, expiresAt: true } });
  const byId = new Map(keys.map((k) => [k.id, k]));
  for (const c of keyConvs) {
    const k = byId.get(conversationCreatorOf(c)?.id ?? "");
    const name = k?.name ?? "";
    out.set(c, { kind: "external_key", label: keyRoomOriginLabel(name), name, ...(keyDead(k) ? { inactive: true as const } : {}) });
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
export const NON_MEMBER_ROOM_NOTE = "ห้องนี้เป็นของผู้ช่วยภายนอกหรืองานอัตโนมัติ — ดูได้อย่างเดียว ส่งข้อความต่อในห้องนี้ไม่ได้ (เริ่มแชทใหม่แทน)";
