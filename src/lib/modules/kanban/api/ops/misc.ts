// ops/misc.ts — op ที่ไม่ผูกกับบอร์ดใบเดียว: ค้นหาข้ามบอร์ด · งานของคนหนึ่งคน · เทมเพลตบอร์ด
//
// กติกาเดียวกับ `ops/boards.ts` (อ่านหัวไฟล์นั้นก่อน)

import { z } from "zod";
import { ApiError } from "@/lib/api/respond";
import { withExtra } from "@/lib/api/respond";
import { boardRolesOf } from "../../members";
import { myTasksOverview } from "../../my-tasks";
import { searchCards } from "../../search";
import { listTemplates } from "../../templates";
import { boardRoleForScopes, kanbanActorOf, kanbanCtxOf } from "../actor";
import { defineKanbanOp, type ApiOp } from "../op";
import { taskViewerCan } from "./cards";

const searchInput = z
  .object({
    q: z.string().max(200).optional().describe("Free text on the card title."),
    assignee: z.string().max(40).optional().describe("User id, or the literal `me` for the user who created this key."),
    label: z.string().max(60).optional().describe("Label name."),
    due: z.enum(["overdue", "today", "week", "none"]).optional().describe("Due bucket."),
    status: z.enum(["open", "done"]).optional().describe("open = not completed, done = completed."),
    board: z.string().max(120).optional().describe("Only boards whose name contains this text."),
    take: z.coerce.number().int().min(1).max(100).optional().describe("How many cards to return. Default 20."),
    cursor: z.string().max(400).optional().describe("`nextCursor` of the previous page."),
  })
  .strict();

const search = defineKanbanOp({
  id: "search",
  method: "GET",
  path: "/search",
  kind: "read",
  action: "kanban.board.read",
  summary: "Search cards across every board this key can see, with the same filters as the app.",
  label: "ค้นหาการ์ดข้ามบอร์ด",
  tool: { name: "kanban_search_cards", hint: "Use this to find a task when the board is unknown, or to list overdue work." },
  input: searchInput,
  test: "K1.15-S2.14",
  async handler({ actor, input }) {
    const res = await searchCards(kanbanCtxOf(actor), kanbanActorOf(actor), {
      ...(input.q ? { q: input.q } : {}),
      ...(input.assignee ? { assignee: input.assignee } : {}),
      ...(input.label ? { label: input.label } : {}),
      ...(input.due ? { due: input.due } : {}),
      ...(input.status ? { status: input.status } : {}),
      ...(input.board ? { board: input.board } : {}),
      ...(input.take ? { take: input.take } : {}),
      cursor: input.cursor ?? null,
    });
    // `data` = รายการการ์ดล้วน ๆ · ยอดรวม/cursor อยู่ระดับบนสุดของซอง (ไม่ใช่ในรายการ)
    return withExtra(res.items, { total: res.total, nextCursor: res.nextCursor ?? null });
  },
});

const myTasksInput = z
  .object({
    userId: z
      .string()
      .max(40)
      .optional()
      .describe("Whose tasks to read. Only a key with `kanban.board.member.manage` may ask about someone else; other keys read the tasks of the user who created the key. An assistant acting for a person may ask about a colleague and gets only the cards on boards that person can see, without the colleague's watch list."),
  })
  .strict();

const myTasks = defineKanbanOp({
  id: "my-tasks",
  method: "GET",
  path: "/my-tasks",
  kind: "read",
  action: "kanban.board.read",
  summary:
    "The task inbox of one user: open cards grouped by due date, checklist items assigned to them, cards they watch and the weekly counters. At most 300 open cards, the soonest due first; `truncated` is true when there are more. Every card row has its `id` and `viewerCan` (whether the caller can complete it and edit it; null when the caller is not known).",
  label: "งานของฉัน",
  tool: { name: "kanban_my_tasks", hint: "Use this to answer 'what do I have to do' or to list someone's open tasks." },
  input: myTasksInput,
  test: "K1.15-S1.3",
  async handler({ actor, input }) {
    const ctx = kanbanCtxOf(actor);
    const self = kanbanActorOf(actor);
    // 🔴 คีย์ที่ไม่ใช่ระดับ ADMIN ถามงานของคนอื่นไม่ได้ (กล่องงานของคนอื่น = ข้อมูลส่วนบุคคล)
    //    คีย์ ADMIN (มี `kanban.board.member.manage`) = เครื่องมือของเจ้าของร้าน ⇒ ถามแทนพนักงานได้
    //    K3c: ด่านของคนอยู่ที่นี่ครบแล้ว (เดิมอยู่แค่ประตูแอป) — คนในแอป = งานของตัวเองเท่านั้น เท่าเว็บ ·
    //    ผ่านผู้ช่วย = ถามว่า "งานของช่างเอกมีอะไรบ้าง" ได้เหมือนก่อน K1.15 แต่เห็นเฉพาะบอร์ดที่ **ผู้ถาม** เห็น
    const other = input.userId !== undefined && input.userId !== self.userId;
    if (other && actor.via === "app") {
      throw new ApiError(403, "forbidden", "ดูงานของคนอื่นจากหน้านี้ไม่ได้ — ดูได้เฉพาะงานของคุณ", "Only your own tasks are available here.");
    }
    if (actor.kind === "apikey" && other && boardRoleForScopes(actor.scopes) !== "ADMIN") {
      throw new ApiError(
        403,
        "forbidden",
        "คีย์นี้ดูงานของผู้ใช้คนอื่นไม่ได้ — ต้องเป็นคีย์ที่มีสิทธิ์จัดการสมาชิกบอร์ด",
        "This key may only read its own tasks. A key with kanban.board.member.manage can read anyone's.",
        "ใช้คีย์ชุด kanban-admin หรือไม่ต้องส่ง userId",
      );
    }
    // ผู้เรียกที่ไม่ผูกกับคนใดเลย (คีย์รุ่นเก่า / ผู้ช่วย AI) ไม่มี "งานของฉัน" ให้ดู — ต้องระบุ userId มาเสมอ
    if (!input.userId && !actor.userId) {
      throw new ApiError(
        403,
        "forbidden",
        "คีย์นี้ไม่ได้ผูกกับผู้ใช้คนใด — ต้องระบุ userId ว่าจะดูงานของใคร",
        "This key has no owning user. Pass userId to say whose tasks to read.",
        "ส่ง ?userId=<User.id>",
      );
    }
    const data = await myTasksOverview(ctx, self, { now: new Date(), ...(input.userId ? { ofUserId: input.userId } : {}) });
    if (other && actor.kind === "user") data.watching = []; // สิ่งที่เขาเลือกติดตามเป็นของส่วนตัว
    // K3b: สิทธิ์ต่อแถวเป็นของ **ผู้เรียก** (ctx) ไม่ใช่ของพนักงานที่กำลังถูกดูงาน · คิวรีบทบาทครั้งเดียวทุกบอร์ด
    const roles = await boardRolesOf(ctx, [...Object.values(data.groups).flat(), ...data.watching].map((c) => c.boardId));
    const withCan = <T extends { boardId: string }>(rows: T[]) => rows.map((c) => ({ ...c, viewerCan: taskViewerCan(actor, roles.get(c.boardId) ?? null) }));
    const { overdue, today, week, later, none } = data.groups;
    return {
      ...data,
      groups: { overdue: withCan(overdue), today: withCan(today), week: withCan(week), later: withCan(later), none: withCan(none) },
      watching: withCan(data.watching),
    };
  },
});

const templatesList = defineKanbanOp({
  id: "templates.list",
  method: "GET",
  path: "/templates",
  kind: "read",
  action: "kanban.board.read",
  summary: "Board templates available to this shop (platform templates first, then the shop's own).",
  label: "รายการเทมเพลตบอร์ด",
  test: "K1.15-S1.3",
  async handler({ actor }) {
    return listTemplates(kanbanCtxOf(actor));
  },
});

export const MISC_OPS: ApiOp[] = [search, myTasks, templatesList];
