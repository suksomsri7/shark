// grant-room-origins.ts — ที่มาของข้อเสนอจาก "ห้องของแอปที่คนเชื่อมด้วย OAuth" (Leka MCP phase 2 · รอบแก้ 20 ธ.ค. B5)
//
//   รูปกลางเดียวกับสาขามือถือ (wip/mcp-mobile-1220 · key-room-pending.ts `ProposalOrigin`): `{ kind, label, name }`
//     • external_key = ห้องของคีย์ API (สาขามือถือ · keyRoomOrigins)
//     • external_app = ห้องของแอปที่เชื่อม OAuth (ไฟล์นี้) — label "จากผู้ช่วยภายนอก · <ชื่อแอป>" · name = ชื่อแอป ณ ตอนเชื่อม
//   แยกไฟล์ (ไม่แก้บรรทัดเดียวกับสาขามือถือ) — ตอนรวม: origins = keyRoomOrigins ∪ grantRoomOrigins (ห้องไม่ทับกัน: k~ กับ u~)
//   ห้องของการเชื่อมเป็นห้องส่วนตัวของคนที่เชื่อม (u~<userId>~…) ⇒ หาเฉพาะการเชื่อมของ userId นั้น
import { prisma } from "@/lib/core/db";
import { grantRoomsOf } from "@/lib/oauth/grants";
import { lekhaRoomOf } from "./conversation-owner";
import { isKeyRoomConversation, isNonMemberConversation, originRevokedNotes, type ProposalOrigin } from "./key-room-pending";

export type ExternalOrigin = { kind: "external_key" | "external_app"; label: string; name: string; /** ที่มาถูกเพิกถอน/หมดอายุแล้ว ⇒ อนุมัติไม่ได้ (ตีกลับได้) */ inactive?: true };

/** ป้ายที่มาบนการ์ด (เว็บ: สตริงนี้ · แอป: ช่อง label) */
export const grantRoomOriginLabel = (clientName: string) => `จากผู้ช่วยภายนอก · ${clientName || "แอปภายนอก"}`;

/** ป้ายของห้อง Lekha AI (ใบ W03a) — ดูจากรหัสอย่างเดียว · ไม่ใช่ห้อง Lekha = undefined · ไม่ใช่ผู้ช่วยภายนอก: `isExternalRoom` ไม่นับ */
export function lekhaOriginOf(conversationId: string): ProposalOrigin | undefined {
  const r = lekhaRoomOf(conversationId);
  return r ? (r.kind === "job" ? { kind: "lekha_job", label: "งานอัตโนมัติ · Lekha AI", name: "" } : { kind: "lekha", label: "Lekha AI", name: "" }) : undefined;
}

/** ที่มาของห้องของการเชื่อม OAuth ของผู้ใช้นี้ในร้านนี้ (ส่ง conversationIds = จำกัดเฉพาะห้องเหล่านั้น) · อ่านล้ม = Map ว่าง */
export async function grantRoomOrigins(tenantId: string, userId: string, conversationIds?: readonly string[]): Promise<Map<string, ExternalOrigin>> {
  const out = new Map<string, ExternalOrigin>();
  if (!tenantId || !userId) return out;
  if (conversationIds && !conversationIds.some((c) => c.startsWith(`u~${userId}~`))) return out;
  const rooms = await grantRoomsOf(tenantId, userId).catch(() => new Map<string, string>());
  for (const [c, name] of rooms) {
    if (conversationIds && !conversationIds.includes(c)) continue;
    out.set(c, { kind: "external_app", label: grantRoomOriginLabel(name), name });
  }
  return out;
}

/**
 * รวมสองสาขา (21 ธ.ค.) ▸ ที่มาของบทสนทนาเดียว — ห้องของคีย์ API (`k~`) หรือห้องของแอปที่เชื่อม OAuth (`u~` ของผู้ดูเอง) · ไม่ใช่ทั้งคู่ = undefined
 *   ห้องสองแบบไม่ซ้อนกัน (คำนำหน้ารหัสต่างกัน) จึงดูทีละแบบได้
 */
export async function roomOriginOf(tenantId: string, userId: string, conversationId: string): Promise<ExternalOrigin | ProposalOrigin | undefined> {
  const lekha = lekhaOriginOf(conversationId);
  if (lekha) return lekha;
  const { keyRoomOrigins } = await import("./key-room-pending");
  const k = (await keyRoomOrigins(tenantId, [conversationId])).get(conversationId);
  if (k) return k;
  return (await grantRoomOrigins(tenantId, userId, [conversationId])).get(conversationId);
}

/** ห้องนี้เป็นห้องของแอปที่ "ผู้ใช้นี้" เชื่อมด้วย OAuth ไหม (รวมการเชื่อมที่ถูกตัดแล้ว) · ห้องของคนอื่น = false (ประตูเดิมตอบแบบไม่มีห้อง) */
export async function isGrantRoom(tenantId: string, userId: string, conversationId: string | null | undefined): Promise<boolean> {
  const id = typeof conversationId === "string" ? conversationId.trim() : "";
  if (!tenantId || !userId || !id.startsWith(`u~${userId}~`)) return false;
  return !!(await prisma.mcpOAuthGrant.findFirst({ where: { tenantId, userId, conversationId: id }, select: { id: true } }));
}

/**
 * รอบแก้ 22 ธ.ค. ▸ ห้องที่คนพิมพ์ต่อไม่ได้ (ดูอย่างเดียว): ห้องของคีย์ API `k~` · งานภายใน `s~` · ห้องของแอปที่เชื่อม OAuth —
 *   ประตูส่งแชทของคนทุกประตูใช้ตัวนี้ (แอป `chat/send` · เว็บ `sendAiMessageAction` · ผู้ช่วยหน้าสมาชิก)
 */
export async function isReadOnlyRoom(tenantId: string, userId: string, conversationId: string | null | undefined): Promise<boolean> {
  return isNonMemberConversation(conversationId) || (await isGrantRoom(tenantId, userId, conversationId));
}

/** ห้องของผู้ช่วยภายนอก (คีย์ API หรือแอปที่เชื่อม OAuth) — ข้อเสนอในห้องนี้ต้องผ่านด่าน "อ่านเต็มก่อน" ทุกประตูของแอป */
export async function isExternalRoom(tenantId: string, userId: string, conversationId: string | null | undefined): Promise<boolean> {
  return isKeyRoomConversation(conversationId) || (await isGrantRoom(tenantId, userId, conversationId));
}

/**
 * MOBILE-CARDS (22 ธ.ค.) ▸ ห้องไหนในรายการนี้ที่ "ที่มาตายแล้ว" (คีย์ถูกลบ/เพิกถอน/หมดอายุ/ปิด MCP · การเชื่อม OAuth ถูกตัด/เกินอายุ) —
 *   ใช้แสดงบนแอปว่าอนุมัติไม่ได้ก่อนคนกด · กติกาตัวจริงอยู่ที่ `originRevokedNote` (executeProposal/executePlan) ที่เดียว ·
 *   อ่านล้ม = ไม่ทำเครื่องหมาย (ประตูจริงยังปฏิเสธเอง) · ต้นทุน: ≤ 3 query รวมทุกห้อง (H1-R1)
 */
export async function deadOriginRooms(tenantId: string, conversationIds: readonly string[]): Promise<Set<string>> {
  return new Set((await originRevokedNotes(tenantId, conversationIds).catch(() => new Map<string, string>())).keys());
}

/** `roomOriginOf` + `inactive` เมื่อที่มาตายแล้ว (การ์ดของแอป: หน้าอ่านเต็ม · รายการข้อเสนอของห้อง) */
export async function liveOriginOf(tenantId: string, userId: string, conversationId: string): Promise<ExternalOrigin | ProposalOrigin | undefined> {
  const o = await roomOriginOf(tenantId, userId, conversationId);
  return o && (await deadOriginRooms(tenantId, [conversationId])).has(conversationId) ? { ...o, inactive: true } : o;
}
