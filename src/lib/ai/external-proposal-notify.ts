// external-proposal-notify.ts — แจ้งคนที่ "กดอนุมัติได้จริง" เมื่อ AI ภายนอก (MCP) สร้างข้อเสนอ (มติเจ้าของ 23 ธ.ค. 2026 ข้อ 4 · ใบงาน H1 ข้อ 6)
//
// เรียกจากปลายทาง MCP ทั้งสอง (`mcp/server.ts` · `modules/account/api/mcp.ts`) หลังสร้างข้อเสนอ — ไม่ขึ้นกับสวิตช์ AI ของเราเอง
// ผู้รับ: ผู้เข้าข่าย → ตรวจซ้ำทีละคนด้วย `inboxForUser` ของร้านนั้น ต้องเห็นข้อเสนอใบใหม่นี้และ `canApprove = true` (กติกาเดียวกับปุ่มอนุมัติ/ประตูอนุมัติ)
//   • ห้องของคีย์ API (`k~…`) = OWNER/MANAGER ของร้าน ∪ สมาชิกห้อง (ถ้ามีแถวห้อง) — วันนี้ด่านมองเห็นของห้องคีย์ให้เฉพาะ OWNER ⇒ MANAGER ไม่ผ่านการตรวจซ้ำ
//   • ห้องของการเชื่อม OAuth (`u~<userId>~…` ที่มีแถวการเชื่อม) = คนที่เชื่อมคนเดียว · ห้องอื่น = ไม่แจ้ง
// รวบ: ไม่เกิน 1 push ต่อห้องต่อ 5 นาที (ถังในฐาน — ข้าม instance) · ในหน้าต่างเดียวกันแก้ยอดบนแจ้งเตือนในแอปใบเดิม ไม่เพิ่มใบ
// ข้อความมีแค่ชื่อการเชื่อมต่อ (ปิดเบอร์/อีเมล/เลขยาว) + จำนวน — ไม่มีเนื้อข้อเสนอ/ชื่อคน/ยอดเงิน · ค่าตั้งแจ้งเตือนชนิด "approval" = OFF ⇒ ไม่แจ้งเลย
// 🔴 ไม่ throw เด็ดขาด (ข้อเสนอเกิดแล้ว — แจ้งไม่ได้ต้องไม่ทำให้คำตอบของ MCP ล้ม)
import { after } from "next/server";
import { prisma, tenantDb } from "@/lib/core/db";
import { errDetail, logOps } from "@/lib/core/ops";
import { checkRateLimitDb } from "@/lib/core/rate-limit-db";
import { conversationCreatorOf } from "./conversation-owner";
import { isGrantRoom, roomOriginOf } from "./grant-room-origins";
import { isKeyRoomConversation } from "./key-room-pending";
import { inboxForUser } from "./secretary/inbox";
import { getNotifyPrefs, notifyUser, type NotifyDeps } from "./secretary/notify";

export const EXTERNAL_PROPOSAL_WINDOW_MS = 5 * 60_000;
export const EXTERNAL_PROPOSAL_TITLE = "มีรายการรออนุมัติ";
/** ลิงก์กล่องรออนุมัติของแอป (push-register.ts รู้จัก) */
export const EXTERNAL_PROPOSAL_LINK = "/secretary/inbox";
const NAME_MAX = 40;
const INBOX_TAKE = 100; // เพดานของกล่องรวม

export type ExternalProposalNotice = { tenantId: string; conversationId: string; proposalIds: readonly string[]; post?: NotifyDeps["post"] };

/** ชื่อการเชื่อมต่อที่แสดงบนจอล็อกได้ — คนตั้งเอง/แอปภายนอกส่งมา ⇒ ปิดเบอร์/อีเมล/เลขยาว · บรรทัดเดียว · สั้น */
export function safeConnectionName(raw: string | null | undefined): string {
  // ปิดทั้งก้อน (ตัวปิดของ CRM เหลือเลขท้ายกับโดเมนอีเมลไว้ — ไม่พอสำหรับจอล็อก)
  const s = String(raw ?? "").replace(/\S+@\S+/g, "•••").replace(/\p{Nd}(?:[\s().-]{0,2}\p{Nd}){5,}/gu, "•••").replace(/[\p{C}\s]+/gu, " ").trim();
  return Array.from(s).slice(0, NAME_MAX).join("").trim();
}

const bodyHead = (name: string) => `AI ภายนอก ${name ? `${name} ` : ""}ส่งรายการรออนุมัติ `;

/** ผู้เข้าข่ายก่อนตรวจซ้ำ (กว้างกว่าผลจริงได้ แต่ไม่ข้ามร้าน) · ไม่ใช่ห้องของ AI ภายนอก = ว่าง */
async function candidatesOf(tenantId: string, conversationId: string): Promise<string[]> {
  const creator = conversationCreatorOf(conversationId);
  if (creator?.kind === "member") return (await isGrantRoom(tenantId, creator.id, conversationId)) ? [creator.id] : [];
  if (!isKeyRoomConversation(conversationId)) return [];
  const [staff, room] = await Promise.all([
    prisma.membership.findMany({ where: { tenantId, role: { in: ["OWNER", "MANAGER"] }, acceptedAt: { not: null } }, select: { userId: true } }),
    tenantDb({ tenantId }).aiRoomMember.findMany({ where: { room: { conversationId } }, select: { userId: true } }),
  ]);
  return [...new Set([...staff, ...room].map((x) => x.userId))];
}

/** แจ้งผู้อนุมัติของข้อเสนอชุดนี้ — คืนรายชื่อคนที่แจ้ง (push หรือแก้ยอดใบเดิม) · ไม่ throw */
export async function notifyExternalProposals(input: ExternalProposalNotice): Promise<{ notified: string[]; pushed: boolean }> {
  const none = { notified: [] as string[], pushed: false };
  const { tenantId, conversationId } = input;
  try {
    const ids = [...new Set(input.proposalIds)].filter((x) => typeof x === "string" && x);
    if (!tenantId || !conversationId || ids.length === 0) return none;
    // ข้อเสนอต้องเป็นของร้านและห้องนี้จริง และยังรออยู่ (ผู้เรียกส่งรหัสผิดร้าน = ไม่แจ้ง)
    const fresh = await tenantDb({ tenantId }).aiProposal.findMany({ where: { id: { in: ids }, conversationId, status: "PENDING" }, select: { id: true } });
    if (fresh.length === 0) return none;
    const freshIds = new Set(fresh.map((r) => r.id));

    const recipients: { userId: string; pending: number }[] = [];
    for (const userId of await candidatesOf(tenantId, conversationId)) {
      const mine = (await inboxForUser(userId, { tenantId, kind: "proposal", take: INBOX_TAKE })).filter((i) => i.tenantId === tenantId && i.conversationId === conversationId && i.canApprove);
      if (!mine.some((i) => freshIds.has(i.id))) continue;
      if ((await getNotifyPrefs(userId, tenantId)).approval === "OFF") continue;
      recipients.push({ userId, pending: mine.length });
    }
    if (recipients.length === 0) return none; // ไม่มีผู้รับ = ไม่กินหน้าต่างของห้อง

    const slot = await checkRateLimitDb(`approval-notify:${conversationId}`, { limit: 1, windowMs: EXTERNAL_PROPOSAL_WINDOW_MS });
    const origin = await roomOriginOf(tenantId, conversationCreatorOf(conversationId)?.id ?? "", conversationId);
    const head = bodyHead(safeConnectionName(origin?.name));
    const notified: string[] = [];
    for (const r of recipients) {
      try {
        const body = `${head}${r.pending} รายการ`;
        if (!slot.ok) {
          // ในหน้าต่างเดียวกัน: แก้ยอดบนใบเดิม + กลับเป็นยังไม่อ่าน (ไม่เพิ่มใบ · ไม่ push)
          const prev = await prisma.appNotification.findFirst({
            where: { tenantId, recipientUserId: r.userId, title: EXTERNAL_PROPOSAL_TITLE, body: { startsWith: head }, createdAt: { gte: new Date(Date.now() - EXTERNAL_PROPOSAL_WINDOW_MS) } },
            orderBy: { createdAt: "desc" },
            select: { id: true },
          });
          if (!prev) continue;
          await prisma.appNotification.updateMany({ where: { id: prev.id, tenantId, recipientUserId: r.userId }, data: { body, readAt: null } });
        } else {
          await prisma.appNotification.create({ data: { tenantId, recipientUserId: r.userId, title: EXTERNAL_PROPOSAL_TITLE, body } });
          await notifyUser(
            r.userId,
            tenantId,
            "approval",
            { title: EXTERNAL_PROPOSAL_TITLE, body, data: { link: EXTERNAL_PROPOSAL_LINK, kind: "approval" } },
            // กุญแจกันสแปมต่อห้องต่อหน้าต่าง — ถังในฐานล่ม (fail-open · ไม่มี windowStart) = กุญแจคงที่ ⇒ ยังกันซ้ำ 60 วิ ในโปรเซส
            { dedupeKey: `mcp:${conversationId}:${slot.windowStart?.getTime() ?? "-"}`, ...(input.post ? { post: input.post } : {}) },
          );
        }
        notified.push(r.userId);
      } catch (e) {
        await logOps("WARN", "ai", "external-proposal: แจ้งผู้อนุมัติคนหนึ่งไม่สำเร็จ", { tenantId, detail: errDetail(e) }).catch(() => {});
      }
    }
    return { notified, pushed: slot.ok };
  } catch (e) {
    await logOps("WARN", "ai", "external-proposal: แจ้งผู้อนุมัติไม่สำเร็จ", { tenantId, detail: errDetail(e) }).catch(() => {});
    return none;
  }
}

/** แจ้งหลังตอบ MCP (`after()` — ไม่หน่วงคำตอบ) · นอกคำขอ (สคริปต์/ข้อสอบ) `after()` โยน ⇒ รอจนจบ */
export async function scheduleExternalProposalNotice(input: ExternalProposalNotice): Promise<void> {
  try {
    after(() => notifyExternalProposals(input));
  } catch {
    await notifyExternalProposals(input);
  }
}
