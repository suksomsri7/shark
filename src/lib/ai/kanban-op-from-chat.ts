// kanban-op-from-chat.ts — เครื่องมือ `kanban_card_from_chat` ของผู้ช่วย AI (K3.5 · §8.2)
//
// 🔴 ทำไม op ตัวนี้อยู่ที่ **ชั้น AI** ไม่ใช่ในทะเบียน `KANBAN_OPS` ของโมดูลบอร์ดงาน
//    ด่านสถาปัตยกรรม F2 ห้ามโมดูลบอร์ดงานรู้จักโมดูลแชท (บอร์ดงานต้องไม่รู้ว่าโลกนี้มีแชท) และ
//    ฝั่งที่ "รู้เรื่องทั้งสองข้าง" ตามที่ K3.2 วางไว้คือ `chat/task-from-chat.ts`
//    ⇒ ตัวประกอบร่าง (composition root) ของผู้ช่วย AI คือที่เดียวที่หยิบทั้งสองฝั่งมาต่อกันได้
//    ผลที่ตามมาโดยตั้งใจ: **ไม่มี endpoint REST ของ op นี้** (ทะเบียน REST = `KANBAN_OPS` ล้วน)
//    มันเป็นเครื่องมือของผู้ช่วยอย่างเดียว — ผู้เชื่อมต่อภายนอกที่อยากทำแบบเดียวกันใช้ปุ่มในหน้าแชท
//
// ทางเดินของงาน (เหมือน tool เขียนตัวอื่นเป๊ะ ๆ):
//   เสนอ  — อ่านบทสนทนา ≤ 12 ข้อความผ่าน `draftTaskFromChat` (ตัวเดียวกับปุ่มในหน้าแชท) แล้วคืน
//           ข้อเสนอที่ "เห็นเนื้อการ์ดครบก่อนกด" (ชื่อ/รายละเอียด/บอร์ด/คอลัมน์/กำหนดส่ง/เช็คลิสต์)
//   ยืนยัน — `createTaskFromChat` ด้วยสิทธิ์ของ **คนกด** (ลิงก์ห้องแชท + บันทึกภายในเหมือนกดปุ่มเอง)
//
// 🔴 สวิตช์รายร้าน `openTaskFromChat` คือด่านจริงทั้งสองจังหวะ — ปิดอยู่ = ผู้ช่วยเสนอไม่ได้เลย
//    (ไม่ใช่ "เสนอได้แต่กดแล้วพัง") ⇒ AI ไม่มีทางข้ามสวิตช์ที่เจ้าของร้านปิดไว้

import { cardBody, cardText } from "@/lib/core/card-text"; // H2-R2 (M1) ◂
import { z } from "zod";
import { prisma, tenantDb } from "@/lib/core/db";
import { ApiError } from "@/lib/api/respond";
import { defineOp, type ApiOp } from "@/lib/api/op";
import { thaiDayTime } from "@/lib/modules/kanban/activity-text";
import { chatTaskButtonConfig } from "@/lib/modules/kanban/integrations";
// 🔴 import แบบขี้เกียจ: task-from-chat → chat/guard → core/context → lib/env (parse process.env ตอน import)
//    ถ้า import static ทะเบียน tool จะโหลดไม่ได้ในบริบทที่ไม่มี env (fitness F10.1 ใน pre-commit hook)
const chatTask = () => import("@/lib/modules/chat/task-from-chat");
import { boardsSeenBy, type KanbanToolAdapter, type KanbanToolViewer } from "./kanban-adapter";

/** B2-R1 (R1-10) ▸ ประโยคเดียวทุกเหตุ (ปิดสวิตช์ · บอร์ดปลายทางถูกลบ · ผู้ถามมองไม่เห็นบอร์ดนั้น) — ไม่บอกใบ้ว่าร้านมีบอร์ดที่เขาไม่เห็น ◂ */
const UNAVAILABLE_TH =
  'ยังสร้างงานจากแชทให้ไม่ได้ — ร้านยังไม่ได้เปิด "สร้างงานจากแชท" หรือบอร์ดปลายทางที่ตั้งไว้ใช้ไม่ได้ · ระบุชื่อบอร์ดที่คุณใช้ หรือให้ผู้ดูแลตั้งที่ บอร์ดงาน › ตั้งค่า › การเชื่อมต่อ แล้วสั่งอีกครั้ง';

// ───────────────────────── สคีมาที่ผู้ช่วยกรอก (ตอนเสนอ) ─────────────────────────

const fromChatArgs = z
  .object({
    conversationId: z
      .string()
      .min(1)
      .max(40)
      .describe("Id of the customer chat conversation to open a task for (from the chat tools or the inbox)."),
    boardName: z
      .string()
      .max(120)
      .optional()
      .describe("Board the card should land on. Omit to use the board the shop configured for chat tasks."),
    columnName: z.string().max(120).optional().describe("Column on that board. Omit to use the configured or first column."),
    title: z.string().trim().min(1).max(300).optional().describe("Card title you wrote after reading the conversation. Omit to use the customer's first line."),
    description: z.string().max(4000).optional().describe("What needs to be done, in your own words. Omit to copy the customer's messages."),
    dueAt: z.iso.datetime({ offset: true }).optional().describe("Due date and time with offset. Omit to use a day the customer mentioned, if any."),
    checklist: z.array(z.string().trim().min(1).max(200)).max(10).optional().describe("Steps to tick off. Omit to use a list the customer typed, if any."),
  })
  .strict();

// ───────────────────────── สคีมาที่ลงมือจริง (ตอนคนกดยืนยัน) ─────────────────────────
// 🔴 ตรวจซ้ำตอนยืนยันเสมอ: ข้อเสนออาจถูกกดหลังจากบอร์ด/คอลัมน์ถูกลบไปแล้ว

const fromChatInput = z
  .object({
    conversationId: z.string().min(1).max(40),
    title: z.string().trim().min(1).max(300),
    description: z.string().max(20000).nullable().optional(),
    boardId: z.string().min(1).max(40),
    columnId: z.string().max(40).nullable().optional(),
    dueAt: z.iso.datetime({ offset: true }).nullable().optional(),
    checklist: z.array(z.string().min(1).max(200)).max(10).optional(),
  })
  .strict();

/** บทสนทนาต้องอยู่ในร้านเดียวกัน — `systemId` ของแชทหาเอาจากแถว ไม่รับจากผู้เรียก (กันยิงข้ามระบบ) */
async function findConversation(
  tenantId: string,
  conversationId: string,
): Promise<{ id: string; systemId: string; contactName: string | null } | null> {
  const row = await prisma.chatConversation.findFirst({
    where: { id: conversationId, tenantId },
    select: { id: true, systemId: true, contact: { select: { displayName: true } } },
  });
  return row ? { id: row.id, systemId: row.systemId, contactName: row.contact?.displayName ?? null } : null;
}

async function resolveBoard(
  tenantId: string,
  systemId: string,
  boardName: string | undefined,
  fallbackBoardId: string,
  viewer: KanbanToolViewer | null,
): Promise<{ id: string; name: string }> {
  const db = tenantDb({ tenantId, systemId });
  const want = boardName?.trim().toLowerCase();
  if (want) {
    const boards = await db.kanbanBoard.findMany({ where: { AND: [{ status: "ACTIVE" }, boardsSeenBy(viewer)] }, select: { id: true, name: true } });
    const hit = boards.find((b) => b.name.toLowerCase().includes(want));
    if (!hit) throw new Error(`ไม่พบบอร์ดชื่อ "${boardName}" ในระบบบอร์ดงานนี้`);
    return hit;
  }
  const board = await db.kanbanBoard.findFirst({ where: { AND: [{ id: fallbackBoardId }, boardsSeenBy(viewer)] }, select: { id: true, name: true } });
  if (!board) throw new Error(UNAVAILABLE_TH);
  return board;
}

async function resolveColumn(
  tenantId: string,
  systemId: string,
  boardId: string,
  columnName: string | undefined,
  fallbackColumnId: string | null,
): Promise<string | null> {
  const db = tenantDb({ tenantId, systemId });
  const columns = await db.kanbanColumn.findMany({
    where: { boardId, status: "ACTIVE" },
    orderBy: [{ position: { sort: "asc", nulls: "first" } }, { sortOrder: "asc" }],
    select: { id: true, name: true },
  });
  const want = columnName?.trim().toLowerCase();
  if (want) {
    const hit = columns.find((c) => c.name.toLowerCase().includes(want));
    if (!hit) throw new Error(`ไม่พบคอลัมน์ชื่อ "${columnName}" ในบอร์ดนี้`);
    return hit.id;
  }
  if (fallbackColumnId && columns.some((c) => c.id === fallbackColumnId)) return fallbackColumnId;
  return columns[0]?.id ?? null;
}

// ───────────────────────── ตัวเตรียมข้อเสนอ ─────────────────────────

/** "จากแชทของ <ลูกค้า>" ของการ์ดยืนยันที่สร้างใหม่หลังแก้ใบ (คำเดียวกับตอนเสนอ) */
export async function chatCardSource(tenantId: string, conversationId: unknown): Promise<string> {
  const conv = typeof conversationId === "string" ? await findConversation(tenantId, conversationId) : null;
  return `จากแชทของ ${conv?.contactName ?? "ลูกค้า"}`;
}

/** ทุกช่องที่จะลงการ์ดนอกจากหัว — คนกดยืนยันต้องเห็นสิ่งที่ AI เขียนครบ (อยู่ใต้บรรทัดหัว ⇒ ไม่กลับไปถึง AI) */
export function chatCardLines(body: Record<string, unknown>): string[] {
  const steps = Array.isArray(body.checklist) ? body.checklist : [];
  return [
    ...(typeof body.description === "string" && body.description.trim() ? [`รายละเอียด: ${cardBody(body.description)}`] : []),
    ...(typeof body.dueAt === "string" ? [`กำหนดส่ง: ${thaiDayTime(body.dueAt)}`] : []),
    ...steps.map((x, i) => `เช็กลิสต์ ${i + 1}: ${cardText(x)}`),
  ];
}

export const CARD_FROM_CHAT_ADAPTER: KanbanToolAdapter = {
  args: fromChatArgs,
  description:
    "Turn a customer chat conversation into ONE task card linked to the thread. Read the conversation yourself and send the title, description, due date and checklist; anything you leave out is filled from the customer's own messages. The user confirms before the card is created.",
  toCall: async (raw, tenantId, systemId, viewer) => {
    const args = fromChatArgs.parse(raw);
    // ด่านที่ 1 — สวิตช์ของร้าน (ผู้ช่วยข้ามไม่ได้ ไม่ว่าใครสั่ง)
    const cfg = await chatTaskButtonConfig(tenantId);
    if (!cfg) throw new Error(UNAVAILABLE_TH);

    const conv = await findConversation(tenantId, args.conversationId);
    if (!conv) throw new Error("ไม่พบบทสนทนานี้ในร้านนี้");

    const board = await resolveBoard(tenantId, systemId, args.boardName, cfg.boardId, viewer);
    const columnId = await resolveColumn(
      tenantId,
      systemId,
      board.id,
      args.columnName,
      board.id === cfg.boardId ? cfg.columnId : null,
    );

    // B2-R2 (F3) ▸ ผู้ช่วยที่เรียกเครื่องมือนี้เป็นโมเดลอยู่แล้ว — ให้มันเขียนเอง ช่องที่ไม่ส่งใช้ตัวร่างที่คำนวณจากข้อความ
    //   🔴 ห้ามเรียกโมเดลของเรา/ตัดเครดิตร้านจากทางนี้ (`complete` ตอบว่าง = ตกไปตัวร่างสำรองเสมอ) ◂
    const base = await (await chatTask()).draftTaskFromChat({ tenantId, systemId: conv.systemId, actorUserId: "" }, conv.id, { deps: { complete: async () => "" } });
    const draft = {
      title: args.title ?? base.title,
      summary: args.description ?? base.summary,
      dueAt: args.dueAt ? new Date(args.dueAt) : base.dueAt,
      checklist: args.checklist ?? base.checklist,
      readCount: base.readCount,
    };

    return {
      input: {
        conversationId: conv.id,
        title: draft.title,
        description: draft.summary,
        boardId: board.id,
        columnId,
        dueAt: draft.dueAt ? draft.dueAt.toISOString() : null,
        checklist: draft.checklist,
      },
      summary: [
        `สร้างการ์ด "${draft.title}"`,
        `จากแชทของ ${conv.contactName ?? "ลูกค้า"}`,
        `ลงบอร์ด ${board.name}`,
        `(อ่าน ${draft.readCount} ข้อความล่าสุด)`,
      ].map(cardText).join(" · "),
    };
  },
};

// ───────────────────────── op (ทะเบียนเดียวกับ tool อื่น — kind/สิทธิ์/audit ชุดเดิม) ─────────────────────────

export const CARD_FROM_CHAT_OP: ApiOp = defineOp({
  id: "cards.fromChat",
  module: "kanban",
  method: "POST",
  path: "/cards/from-chat",
  kind: "write",
  action: "kanban.card.create",
  auditAction: "kanban.api.cards.fromChat",
  summary: "Create a task card from a customer chat conversation, linked back to the thread.",
  label: "สร้างการ์ดจากแชท",
  tool: {
    name: "kanban_card_from_chat",
    hint: "Use this when someone asks to open a task for what a customer wrote in chat.",
  },
  input: fromChatInput,
  test: "K3.5-S4.1",
  async handler({ actor, input }) {
    // 🔴 ต้องเป็น "คน" เท่านั้น: เส้นทางนี้เขียนบันทึกภายในเข้าห้องแชทและตรวจสิทธิ์อ่านแชทของคนกด
    //    คีย์ API / ผู้ช่วยล้วน ๆ ไม่มีตัวตนให้ตรวจ ⇒ ปฏิเสธไปเลยดีกว่าทำในนามของ "ไม่มีใคร"
    const userId = actor.userId;
    if (!userId) {
      throw new ApiError(
        403,
        "forbidden",
        "ต้องให้คนในร้านเป็นผู้กดยืนยันการสร้างงานจากแชท",
        "Creating a card from a chat thread requires a real user to confirm it.",
      );
    }
    const conv = await findConversation(actor.tenantId, input.conversationId);
    if (!conv) {
      throw new ApiError(404, "not_found", "ไม่พบบทสนทนานี้ในร้านนี้", "The chat conversation was not found.");
    }
    const m = actor.membership;
    const res = await (await chatTask()).createTaskFromChat(
      { tenantId: actor.tenantId, systemId: conv.systemId, actorUserId: userId },
      { userId, role: m.role, unitAccess: m.unitAccess, permissions: m.permissions },
      {
        conversationId: conv.id,
        title: input.title,
        description: input.description ?? null,
        boardId: input.boardId,
        columnId: input.columnId ?? null,
        dueAt: input.dueAt ? new Date(input.dueAt) : null,
        checklist: input.checklist ?? [],
        // ⚠️ ต่างจากปุ่มในหน้าแชทตรงนี้จุดเดียว: ไม่ก๊อปไฟล์แนบและไม่สร้างผู้ติดต่อใหม่ให้อัตโนมัติ
        //    (คนกดยืนยันข้อเสนอเห็นแค่ข้อความสรุป ไม่ได้เห็นช่องติ๊ก 3 ช่องเหมือนแผงในหน้าแชท ⇒
        //     ผลข้างเคียงที่เขาไม่ได้เลือกต้องเป็น "น้อยที่สุดที่ยังทำงานได้" = ลิงก์ห้องกลับไปหาต้นเรื่อง)
        link: { conversation: true, party: false, copyAttachments: false },
      },
    );
    return { cardId: res.cardId, cardNo: res.cardNo, created: res.created, cardHref: res.cardHref, title: input.title };
  },
});
