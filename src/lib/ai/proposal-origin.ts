// proposal-origin.ts — "ข้อเสนอนี้มาจากไหน" ตัวอ่านเดียว (ใบ W03a) · ดูจากห้องที่ใบเกิด ไม่มีคอลัมน์เก็บที่มา
//
//   🔴 ใช้แสดง/กรองเท่านั้น ไม่ใช่ตัวให้สิทธิ์ · ไม่รู้จัก/รหัสผิดรูป/อ่านฐานไม่ได้/แชท AI เดิม = UNKNOWN (เดินกติกาเดิม ไม่ได้สิทธิ์เพิ่ม) ห้ามเดาเป็น LEKHA
import { tenantDb } from "@/lib/core/db";
import { conversationCreatorOf, lekhaRoomOf } from "./conversation-owner";
import { grantRoomOrigins, lekhaOriginOf, type ExternalOrigin } from "./grant-room-origins";
import { keyRoomOrigins, type ProposalOrigin } from "./key-room-pending";

export type OriginKind = "LEKHA" | "LEKHA_JOB" | "API_KEY" | "OAUTH" | "SYSTEM_JOB" | "SECRETARY" | "PAGE" | "UNKNOWN";
export type RoomOrigin = { origin: OriginKind; /** ป้ายบนการ์ด — เฉพาะที่มาที่มีป้าย */ label?: ProposalOrigin | ExternalOrigin };

/** ที่มาของหลายห้องในร้านเดียว — ทุกห้องที่ถามมีคำตอบ · ไม่โยน · มีแต่ห้อง Lekha = ไม่ถามฐาน */
export async function proposalOriginsOf(tenantId: string, conversationIds: readonly string[]): Promise<Map<string, RoomOrigin>> {
  const out = new Map<string, RoomOrigin>();
  const keyRooms: string[] = [], rest: string[] = [], byUser = new Map<string, string[]>();
  for (const c of new Set(conversationIds)) {
    const room = lekhaRoomOf(c), by = conversationCreatorOf(c);
    if (room) out.set(c, { origin: room.kind === "job" ? "LEKHA_JOB" : "LEKHA", label: lekhaOriginOf(c) });
    else if (by?.kind === "apiKey") { out.set(c, { origin: "API_KEY" }); keyRooms.push(c); }
    else if (by?.kind === "system") out.set(c, { origin: "SYSTEM_JOB" });
    else if (!by && c.startsWith("crm:") && !c.includes("~")) out.set(c, { origin: "PAGE" }); // ปุ่ม AI ในหน้า CRM (`crm:…`)
    else {
      out.set(c, { origin: "UNKNOWN" });
      rest.push(c);
      if (by) byUser.set(by.id, [...(byUser.get(by.id) ?? []), c]);
    }
  }
  const none = () => new Map<string, never>();
  const [keys, rooms, ...grants] = await Promise.all([
    keyRooms.length ? keyRoomOrigins(tenantId, keyRooms).catch(none) : none(),
    rest.length ? tenantDb({ tenantId }).aiRoom.findMany({ where: { conversationId: { in: rest } }, select: { conversationId: true } }).catch(() => []) : [],
    ...[...byUser].map(([userId, ids]) => grantRoomOrigins(tenantId, userId, ids).catch(none)),
  ]);
  for (const [c, label] of keys) out.set(c, { origin: "API_KEY", label });
  for (const r of rooms) out.set(r.conversationId, { origin: "SECRETARY" });
  for (const g of grants) for (const [c, label] of g) out.set(c, { origin: "OAUTH", label }); // แอปภายนอกมาก่อนห้องเลขา
  return out;
}
