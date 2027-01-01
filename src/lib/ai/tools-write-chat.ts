// tools-write-chat.ts — เครื่องมือ "เสนอ" ของแชทลูกค้าและแชทภายใน (MCP batch B · 16 ธ.ค.) · สกิล `chat` · `meeting`
//
// แชทลูกค้า (chat/actions.ts): มอบหมายห้อง (chat.conversation.assign) · สถานะห้อง (chat.conversation.setStatus) ·
//   ผูกผู้ติดต่อกับสมาชิกด้วยเบอร์ (chat.customer.link — แบบปุ่มเว็บ ไม่รับ customerId) · ป้ายห้อง (chat.conversation.tag)
//   ห้องต้องอยู่ในสาขาที่ผู้เสนอเห็น (canAccessConvUnit ตัวเดียวกับ chat_get_thread) · ไม่ส่งข้อความถึงลูกค้า (ตัวส่งมีอยู่แล้ว = send_customer_message)
// แชทภายใน (meeting/actions.ts): โพสต์/ตอบเธรด (meeting.message.post + สมาชิกห้อง) · สร้างห้อง · เข้าห้องสาธารณะ · เชิญสมาชิก
//   ลงมือ "ในนามคนกด" ⇒ ผู้เสนอและคนกดต้องเป็นคน (tool-access: kind ของ meeting = คีย์ API/งานภายในไม่ยื่น + ปฏิเสธ)

import { card, cardBody, cardText } from "@/lib/core/card-text"; // H2-R2 (M1) ◂
import { prisma } from "@/lib/core/db";
import { staffLabel } from "@/lib/core/staff-name";
import { aiActorUserId } from "./actor";
import { CARD_BODY_MAX, meetingChannelOf, systemOf, visibleConversation } from "./proposals-batch-b";
import { maskName } from "./mask-name"; // AIGAP2 ◂
import type { AiTool, ToolCtx } from "./tools";
import { json, str } from "./tools-read-kit";
import { PROPOSAL_NOTE, proposeB, proposerMembership, writeTool } from "./tools-write-kit";

const STATUS_TH: Record<string, string> = { OPEN: "เปิด", PENDING: "รอลูกค้า", RESOLVED: "ปิดแล้ว" };
const NO_CONV = json({ error: "ไม่พบห้องแชทนี้ในสาขาที่คุณดูได้" });

async function conv(ctx: ToolCtx, id: string) {
  return visibleConversation(proposerMembership(ctx), ctx.tenantId, id);
}
const whoOf = (c: { contact: { displayName: string | null } }) => maskName(c.contact.displayName?.trim() || "ลูกค้า"); // AIGAP2 ◂

/** พนักงานของร้าน (Membership ที่รับคำเชิญแล้ว) ด้วย userId หรือชื่อเต็ม — ตัวเดียวกับที่ service ตรวจผู้รับ */
async function staffOf(tenantId: string, want: string, svc: "chat" | "meeting") {
  const { listStaff } = svc === "chat" ? await import("@/lib/modules/chat/service") : await import("@/lib/modules/meeting/service");
  const all = (await listStaff(tenantId)) as { userId: string; name: string }[];
  const w = want.trim().toLowerCase();
  const hits = all.filter((p) => p.userId === want || p.name.trim().toLowerCase() === w);
  return hits.length === 1 ? { userId: hits[0]!.userId, name: staffLabel(hits[0]!.userId, hits[0]!.name) } : null; // จับคู่ด้วยค่าจริง คืนชื่อที่แสดงได้
}

const assign = writeTool(
  {
    name: "chat_assign_conversation",
    description: `Propose assigning a customer chat conversation to a staff member, to yourself ("me") or to nobody ("none") (มอบหมายห้องแชท). Only applied if the current assignee has not changed by then. ${PROPOSAL_NOTE}`,
    parameters: {
      type: "object",
      properties: { conversationId: { type: "string" }, assignee: { type: "string", description: '"me", "none", or the staff member\'s exact name or user id.' } },
      required: ["conversationId", "assignee"],
      additionalProperties: false,
    },
  },
  async (ctx, a) => {
    const c = await conv(ctx, str(a.conversationId, 60));
    if (!c) return NO_CONV;
    const raw = str(a.assignee, 80);
    let target: { userId: string; name: string } | null = null;
    if (raw === "me") {
      const me = aiActorUserId(ctx.actor);
      if (!me) return json({ error: 'assignee "me" ใช้ได้เฉพาะคนในร้านที่สั่งเอง' });
      target = await staffOf(ctx.tenantId, me, "chat");
      if (!target) return json({ error: "ไม่พบคุณในรายชื่อพนักงานของร้าน" });
    } else if (raw && raw !== "none") {
      target = await staffOf(ctx.tenantId, raw, "chat");
      if (!target) return json({ error: "ไม่พบพนักงานชื่อนี้ (ใช้ชื่อเต็มหรือ user id)" });
    }
    if ((c.assigneeUserId ?? null) === (target?.userId ?? null)) return json({ error: "ห้องนี้มีผู้ดูแลตามที่ขออยู่แล้ว" });
    const from = c.assigneeUserId ? ((await staffOf(ctx.tenantId, c.assigneeUserId, "chat"))?.name ?? "พนักงาน") : "ไม่มีผู้ดูแล";
    const summary = card`ห้องแชทของ ${whoOf(c)}: เปลี่ยนผู้ดูแลจาก ${from} เป็น ${target ? target.name : "ไม่มีผู้ดูแล"}`;
    return proposeB(ctx, "chat_assign", summary, { conversationId: c.id, systemId: c.systemId, assigneeUserId: target?.userId ?? null, expectAssignee: c.assigneeUserId ?? null });
  },
);

const setStatus = writeTool(
  {
    name: "chat_set_conversation_status",
    description: `Propose changing a customer chat conversation's status (เปลี่ยนสถานะห้องแชท): OPEN, PENDING (waiting for the customer) or RESOLVED (closed). Nothing is sent to the customer. ${PROPOSAL_NOTE}`,
    parameters: {
      type: "object",
      properties: { conversationId: { type: "string" }, status: { type: "string", enum: ["OPEN", "PENDING", "RESOLVED"] } },
      required: ["conversationId", "status"],
      additionalProperties: false,
    },
  },
  async (ctx, a) => {
    const status = (["OPEN", "PENDING", "RESOLVED"] as const).find((x) => x === a.status);
    if (!status) return json({ error: "สถานะต้องเป็น OPEN / PENDING / RESOLVED" });
    const c = await conv(ctx, str(a.conversationId, 60));
    if (!c) return NO_CONV;
    if (c.status === status) return json({ error: `ห้องนี้อยู่ในสถานะ "${STATUS_TH[status]}" อยู่แล้ว` });
    return proposeB(ctx, "chat_set_status", card`ห้องแชทของ ${whoOf(c)}: เปลี่ยนสถานะจาก "${STATUS_TH[c.status] ?? c.status}" เป็น "${STATUS_TH[status]}"`, {
      conversationId: c.id, systemId: c.systemId, status, expectStatus: c.status,
    });
  },
);

const link = writeTool(
  {
    name: "chat_link_customer",
    description: `Propose linking the customer of a chat conversation to a member record by phone number (ผูกลูกค้าแชทกับสมาชิก), the same as the inbox's link button: the member with that phone is used, or created if none exists. Only for contacts not linked yet. ${PROPOSAL_NOTE}`,
    parameters: {
      type: "object",
      properties: { conversationId: { type: "string" }, phone: { type: "string", description: "The customer's full phone number." } },
      required: ["conversationId", "phone"],
      additionalProperties: false,
    },
  },
  async (ctx, a) => {
    const phone = str(a.phone, 30);
    if (phone.replace(/\D/g, "").length < 9) return json({ error: "ต้องระบุเบอร์โทรเต็ม (อย่างน้อย 9 หลัก)" });
    const c = await conv(ctx, str(a.conversationId, 60));
    if (!c) return NO_CONV;
    if (c.contact.customerId) return json({ error: "ลูกค้ารายนี้ผูกกับสมาชิกแล้ว" });
    const setting = await prisma.chatSetting.findFirst({ where: { tenantId: ctx.tenantId, systemId: c.systemId }, select: { memberSystemId: true } });
    if (!setting?.memberSystemId) return json({ error: "ระบบแชทนี้ยังไม่ได้เชื่อมระบบสมาชิก — ตั้งที่หน้าตั้งค่าแชทก่อน" });
    const summary = card`ผูก ${whoOf(c)} (ห้องแชท) กับสมาชิกเบอร์ ${phone} — ถ้ายังไม่มีสมาชิกเบอร์นี้ ระบบจะสร้างสมาชิกใหม่`;
    return proposeB(ctx, "chat_link_customer", summary, { conversationId: c.id, systemId: c.systemId, contactId: c.contactId, phone });
  },
);

const tag = writeTool(
  {
    name: "chat_tag_conversation",
    description: `Propose adding or removing a label on a customer chat conversation (ติด/เอาป้ายห้องแชท). Labels are at most 24 characters, up to 8 per conversation. ${PROPOSAL_NOTE}`,
    parameters: {
      type: "object",
      properties: { conversationId: { type: "string" }, tag: { type: "string" }, remove: { type: "boolean", description: "true = remove the label. Default false (add)." } },
      required: ["conversationId", "tag"],
      additionalProperties: false,
    },
  },
  async (ctx, a) => {
    const t = str(a.tag, 40);
    if (!t) return json({ error: "ต้องระบุป้าย" });
    if ([...t].length > 24) return json({ error: "ป้ายยาวได้ไม่เกิน 24 ตัวอักษร" });
    const c = await conv(ctx, str(a.conversationId, 60));
    if (!c) return NO_CONV;
    const on = a.remove !== true;
    const tags = (Array.isArray(c.tags) ? (c.tags as unknown[]) : []).filter((x): x is string => typeof x === "string");
    const has = tags.some((x) => x.toLocaleLowerCase() === t.toLocaleLowerCase());
    if (has === on) return json({ error: on ? "ห้องนี้มีป้ายนี้อยู่แล้ว" : "ห้องนี้ไม่มีป้ายนี้" });
    if (on && tags.length >= 8) return json({ error: "ห้องนี้มีป้ายครบ 8 แล้ว — เอาป้ายเดิมออกก่อน" });
    return proposeB(ctx, "chat_tag", card`${on ? "ติด" : "เอา"}ป้าย "${t}" ${on ? "ให้" : "ออกจาก"}ห้องแชทของ ${whoOf(c)}`, {
      conversationId: c.id, systemId: c.systemId, tag: t, on,
    });
  },
);

// ─────────────────────────── แชทภายใน (Meeting) ───────────────────────────

const meSvc = () => import("@/lib/modules/meeting/service");
const NOT_MEMBER = json({ error: "ไม่พบห้องนี้ หรือคุณยังไม่ได้เป็นสมาชิกห้อง" });

const post = writeTool(
  {
    name: "meeting_post_message",
    description: `Propose posting a message, or a reply in a thread, in an internal team room you belong to (โพสต์ในห้องแชทภายใน). It is posted under the name of the person who confirms, who must also be a member of the room. threadParentId = a top-level message id from meeting_channel_messages. Max ${CARD_BODY_MAX.toLocaleString("en-US")} characters (the confirmation card shows the whole message); split longer text into several posts. ${PROPOSAL_NOTE}`,
    parameters: {
      type: "object",
      properties: { channelId: { type: "string" }, body: { type: "string" }, threadParentId: { type: "string" } },
      required: ["channelId", "body"],
      additionalProperties: false,
    },
  },
  async (ctx, a) => {
    const me = aiActorUserId(ctx.actor);
    const body = typeof a.body === "string" ? a.body.trim() : "";
    if (!body) return json({ error: "ข้อความว่าง" });
    // การ์ดยืนยันต้องแสดงข้อความทั้งหมดที่จะโพสต์ ⇒ เพดาน = ที่การ์ดแสดงเต็ม (ไม่ตัด)
    if ([...body].length > CARD_BODY_MAX) return json({ error: `ข้อความยาวเกิน ${CARD_BODY_MAX.toLocaleString("th-TH")} ตัวอักษร (การ์ดยืนยันต้องแสดงข้อความทั้งหมด) — ย่อให้สั้นลง หรือแบ่งเป็นหลายโพสต์` });
    const ch = await meetingChannelOf(ctx.tenantId, str(a.channelId, 60));
    if (!me || !ch || !(await (await meSvc()).isChannelMember(ch.id, me))) return NOT_MEMBER;
    const parentId = str(a.threadParentId, 60);
    if (parentId) {
      const parent = await prisma.meetingMessage.findFirst({ where: { id: parentId, tenantId: ctx.tenantId, channelId: ch.id, systemId: ch.systemId, threadParentId: null, deletedAt: null }, select: { id: true } });
      if (!parent) return json({ error: "ไม่พบข้อความต้นเธรดนี้ในห้อง" });
    }
    const summary = `${parentId ? "ตอบเธรด" : "โพสต์"}ในห้อง #${cardText(ch.name)} ในนามผู้กดยืนยัน:\n${cardBody(body)}`;
    return proposeB(ctx, "meeting_post", summary, { systemId: ch.systemId, channelId: ch.id, body, ...(parentId ? { threadParentId: parentId } : {}) });
  },
);

const createChannel = writeTool(
  {
    name: "meeting_create_channel",
    description: `Propose creating an internal team room (สร้างห้องแชทภายใน), public by default. The person who confirms becomes its admin. ${PROPOSAL_NOTE}`,
    parameters: {
      type: "object",
      properties: {
        name: { type: "string" },
        private: { type: "boolean", description: "true = private room (members only)." },
        topic: { type: "string" },
        systemId: { type: "string", description: "Meeting workspace id, only when the shop has more than one." },
      },
      required: ["name"],
      additionalProperties: false,
    },
  },
  async (ctx, a) => {
    const name = str(a.name, 80).replace(/^#/, "").trim();
    if (!name) return json({ error: "ต้องระบุชื่อห้อง" });
    const want = str(a.systemId, 60);
    const systems = want
      ? [await systemOf(ctx.tenantId, want, "MEETING")].filter((x): x is { id: string; name: string } => !!x)
      : await prisma.appSystem.findMany({ where: { tenantId: ctx.tenantId, type: "MEETING" }, select: { id: true, name: true }, take: 10 });
    if (systems.length === 0) return json({ error: "ร้านนี้ยังไม่ได้เปิดระบบแชทภายใน" });
    if (systems.length > 1) return json({ error: "ร้านนี้มีแชทภายในมากกว่าหนึ่งระบบ — ระบุ systemId", ตัวเลือก: systems.map((x) => ({ systemId: x.id, ชื่อ: x.name })) });
    const sys = systems[0]!;
    if (await prisma.meetingChannel.findFirst({ where: { tenantId: ctx.tenantId, systemId: sys.id, name }, select: { id: true } })) return json({ error: "มีห้องชื่อนี้แล้ว" });
    const kind = a.private === true ? "PRIVATE" : "PUBLIC";
    const topic = str(a.topic, 200);
    return proposeB(ctx, "meeting_create_channel", card`สร้างห้อง${kind === "PRIVATE" ? "ส่วนตัว" : "สาธารณะ"} #${name}${topic ? ` (หัวข้อ: ${topic})` : ""} — ผู้กดยืนยันเป็นแอดมินห้อง`, {
      systemId: sys.id, name, kind, ...(topic ? { topic } : {}),
    });
  },
);

const join = writeTool(
  {
    name: "meeting_join_channel",
    description: `Propose joining a public internal team room (เข้าร่วมห้อง). The person who confirms is the one who joins. Private rooms need an invitation (meeting_invite_member). ${PROPOSAL_NOTE}`,
    parameters: { type: "object", properties: { channelId: { type: "string" } }, required: ["channelId"], additionalProperties: false },
  },
  async (ctx, a) => {
    const me = aiActorUserId(ctx.actor);
    const ch = await meetingChannelOf(ctx.tenantId, str(a.channelId, 60));
    if (!me || !ch || ch.kind !== "PUBLIC") return json({ error: "ไม่พบห้องสาธารณะนี้" }); // ห้องส่วนตัว = ตอบเหมือนไม่มี
    if (await (await meSvc()).isChannelMember(ch.id, me)) return json({ error: `คุณอยู่ในห้อง #${ch.name} แล้ว` });
    return proposeB(ctx, "meeting_join_channel", card`เข้าร่วมห้อง #${ch.name} (ผู้กดยืนยันเป็นผู้เข้าร่วม)`, { systemId: ch.systemId, channelId: ch.id });
  },
);

const invite = writeTool(
  {
    name: "meeting_invite_member",
    description: `Propose adding a staff member to an internal team room you belong to (เชิญเข้าห้อง). Only room admins can invite, so the person who confirms must be an admin of the room. ${PROPOSAL_NOTE}`,
    parameters: {
      type: "object",
      properties: { channelId: { type: "string" }, member: { type: "string", description: "Staff member's exact name or user id." } },
      required: ["channelId", "member"],
      additionalProperties: false,
    },
  },
  async (ctx, a) => {
    const me = aiActorUserId(ctx.actor);
    const ch = await meetingChannelOf(ctx.tenantId, str(a.channelId, 60));
    const svc = await meSvc();
    if (!me || !ch || !(await svc.isChannelMember(ch.id, me))) return NOT_MEMBER;
    const target = await staffOf(ctx.tenantId, str(a.member, 80), "meeting");
    if (!target) return json({ error: "ไม่พบพนักงานชื่อนี้ในร้าน (ใช้ชื่อเต็มหรือ user id)" });
    if (await svc.isChannelMember(ch.id, target.userId)) return json({ error: `${target.name} อยู่ในห้องนี้แล้ว` });
    return proposeB(ctx, "meeting_invite", card`เชิญ ${target.name} เข้าห้อง${ch.kind === "PRIVATE" ? "ส่วนตัว" : ""} #${ch.name} (ผู้กดยืนยันต้องเป็นแอดมินห้อง)`, {
      systemId: ch.systemId, channelId: ch.id, targetUserId: target.userId, targetName: target.name,
    });
  },
);

/** เครื่องมือเสนอของแชทลูกค้า 4 ตัว — ลงทะเบียนใน tools.ts ด้วย `...chatWriteTools()` */
export function chatWriteTools(): AiTool[] {
  return [assign, setStatus, link, tag];
}
/** เครื่องมือเสนอของแชทภายใน 4 ตัว — ลงทะเบียนใน tools.ts ด้วย `...meetingWriteTools()` */
export function meetingWriteTools(): AiTool[] {
  return [post, createChannel, join, invite];
}
