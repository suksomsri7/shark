// lekha-proposal.ts — สร้างข้อเสนอในห้อง Lekha AI: ได้เฉพาะระหว่างทำงานแถวนั้น และผูกกับแถวงานในธุรกรรมเดียว (ใบ W03a)
//
//   ผู้เรียกเดียว: `createProposal` (proposals.ts) เมื่อรหัสห้องเป็นห้อง Lekha — ห้องชนิดอื่นไม่ผ่านไฟล์นี้
//   ใบที่ไม่มีงานรองรับ = เจ้าของร้านมองไม่เห็นและไม่รู้ว่าใครสั่ง ⇒ ผูกไม่ได้ก็ไม่เกิดใบ
import { Prisma } from "@prisma/client";
import { tenantDb, type TenantDb } from "@/lib/core/db";
import type { LekhaRoom } from "./conversation-owner";
import { currentLekhaTask } from "./lekha/run-context";
import { lekhaAiEnabledFor } from "./lekha/shops";
import { linkProposalInTx, lockRunningTaskInTx } from "./lekha/tasks";

const NO_TASK = "เสนอรายการในห้องของ Lekha AI ได้เฉพาะตอนกำลังทำคำสั่งของห้องนั้น — สั่งใหม่อีกครั้ง";
const SHOP_OFF = "Lekha AI ของร้านนี้ปิดหรือพักอยู่ ยังเสนอรายการไม่ได้";

/** `insert` = ตัวสร้างใบเดิม รันบน client ของธุรกรรม (คืนใบเดิมได้เมื่อรันซ้ำ) */
export async function createInLekhaRoom(tenantId: string, conversationId: string, room: LekhaRoom, insert: (tx: TenantDb) => Promise<{ id: string }>): Promise<{ id: string }> {
  const task = currentLekhaTask();
  if (!task || task.tenantId !== tenantId || task.userId !== room.userId) throw new Error(NO_TASK);
  if (!(await lekhaAiEnabledFor(tenantId))) throw new Error(SHOP_OFF);
  const run = () =>
    tenantDb({ tenantId }).$transaction(async (tx) => {
      if (!(await lockRunningTaskInTx(tx, task, conversationId))) throw new Error(NO_TASK);
      const made = await insert(tx as unknown as TenantDb); // ตัวเดียวกันในธุรกรรม (ขาดแค่ $transaction/$connect ที่ตัวสร้างใบไม่ใช้)
      if (!(await linkProposalInTx(tx, task, conversationId, made.id))) throw new Error("ผูกรายการนี้กับคำสั่งไม่ได้ จึงยังไม่ได้เสนอ — แบ่งสั่งทีละส่วนแล้วลองใหม่");
      return made;
    });
  try {
    return await run();
  } catch (e) {
    // อีกงานในห้องเดียวกันเพิ่งสร้างใบรหัสนี้ — ธุรกรรมที่ล้มอ่านต่อไม่ได้ จึงเริ่มใหม่หนึ่งครั้งแล้วจะเจอใบนั้น
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") return run();
    throw e;
  }
}
