// kanban-adapter.ts — ชนิดของ "ตัวปรับสคีมาต่อ tool" ของสกิลบอร์ดงาน (K1.15 · ขยายใน K3.5) + ขอบเขตการมองเห็นของผู้ถาม (B2b)
//
// แยกออกมาเพื่อให้ตัวปรับที่อยู่คนละไฟล์ (เช่น `kanban-op-from-chat.ts`)
// อ้างชนิดได้โดยไม่ import ย้อนกลับไปที่ `kanban-ops.ts` (จะเป็นวงกลมตอนรันจริง)

import type { ZodType } from "zod";
import type { Prisma } from "@prisma/client";
import type { MembershipCtx } from "@/lib/core/rbac";
import { visibleBoardsWhere } from "@/lib/modules/kanban/access";

/**
 * CRM C5.5-G1 ▸ "คนที่ถาม" ของเครื่องมือ — ส่งมา = อ่านด้วยสิทธิ์และ **บทบาทในบอร์ด** ของคนนั้น (บอร์ด PRIVATE ที่ไม่ได้เป็นสมาชิก
 *   มองไม่เห็น · เหมือนหน้าจอ) ผ่านทาง actor `user` ของ `kanbanCtxOf` · ชุดอ่านของผู้ช่วยยังเป็นเพดาน (เขียนไม่ได้เสมอ)
 *   ไม่ส่ง = คีย์ API (ผ่านด่าน scope ของ route + ด่านเครื่องมือมาแล้ว) ⇒ actor ระดับร้านแบบเดิม (D18) ◂
 */
export type KanbanToolViewer = { userId: string; membership: MembershipCtx };

/** คนที่ชื่อต้องมองเห็นได้: คนเดียว (ผู้ถาม) · หลายคน (ทุกคนที่จะอ่านการ์ดหลังแก้ใบ — ต้องเห็นครบทุกคน) · null = คีย์ API */
export type KanbanSight = KanbanToolViewer | readonly KanbanToolViewer[] | null | undefined;
const isMany = (v: KanbanSight): v is readonly KanbanToolViewer[] => Array.isArray(v);

/** native B2b ▸ บอร์ดที่ผู้ถามมองเห็น — ใช้กับ **ทุก** การค้นชื่อ/เลขการ์ดก่อนสร้างข้อเสนอ · คีย์ API (ไม่มีผู้ถาม) = ทุกบอร์ด (D18) · หลายคน = เฉพาะบอร์ดที่ทุกคนเห็น ◂ */
export function boardsSeenBy(viewer: KanbanSight): Prisma.KanbanBoardWhereInput {
  if (!viewer) return {};
  if (isMany(viewer)) return { AND: viewer.map((v) => boardsSeenBy(v)) };
  const { role, unitAccess, permissions } = viewer.membership;
  return visibleBoardsWhere({ userId: viewer.userId, role, unitAccess, permissions });
}

/** ผลของ `toCall` — input/params ของ op + สรุปภาษาไทยของข้อเสนอ (ถ้าตัวปรับอยากเขียนเอง) */
export type KanbanToolCall = {
  input: unknown;
  params?: Record<string, string>;
  /**
   * สรุปที่แสดงบนการ์ดยืนยัน — มีเมื่อ "ตัวปรับรู้เรื่องมากกว่าตัวสรุปกลาง" เช่นชื่อผู้ติดต่อของห้องแชท
   * ที่ไม่ได้อยู่ใน input ของ op · ไม่ระบุ = ใช้ตัวสรุปกลางของ `kanban-ops.ts`
   */
  summary?: string;
};

export type KanbanToolAdapter = {
  /** สคีมาที่ผู้ช่วยเห็นแทนสคีมาของ op (ไม่ระบุ = ใช้ของ op ตรง ๆ) */
  args?: ZodType;
  description?: string;
  /** args (ผ่าน zod แล้ว) → input/params ของ op · async ได้ (บางตัวต้องค้นคน/ห้องแชทก่อน) */
  toCall?: (args: Record<string, unknown>, tenantId: string, systemId: string, viewer: KanbanToolViewer | null) => Promise<KanbanToolCall>;
};
