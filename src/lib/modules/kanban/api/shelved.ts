// api/shelved.ts — คำสั่งที่แตะเนื้อหาของบอร์ด และใช้ไม่ได้ระหว่างบอร์ดอยู่ในคลัง (K3l · ความหมายของด่าน: `../open-board.ts`)
//
// ไม่อยู่ในตาราง = ใช้ได้ตามเดิม หรือตรวจเองแล้ว: `cards.create` `cards.moveToBoard` `cards.createFromTemplate` `inbox.move` `undo` ตรวจในตัว ·
//   `cards.unwatch` `columns.unwatch` เลิกติดตามได้เสมอ · `boards.*` ที่เหลือ/ป้าย/ช่องข้อมูล/มุมมอง/แม่แบบ/กฎ = ตั้งค่าบอร์ด
//   K3m (มติผู้คุม): `boards.saveAsTemplate` และ `automation.runs.list` อ่านชื่อการ์ดของบอร์ดในคลังได้ต่อ — ผู้ดูแลบอร์ดเท่านั้น: แม่แบบเป็นงานตั้งค่า · บันทึกของกฎใช้ไล่เหตุหลังเก็บ
// 🔴 op ใหม่ที่อ่านหรือเขียนการ์ด/คอลัมน์ต้องมาต่อที่นี่ — ข้อสอบ NK3L-2.0 ไล่ทะเบียนทั้งชุด (คำสั่งอ่านนอกตารางถูกเรียกจริงกับบอร์ดในคลัง)

import type { ApiActor } from "@/lib/api/actor";
import { ApiError } from "@/lib/api/respond";
import { KanbanNotFoundError } from "../access";
import { assertNotShelved, sameNotFound, type OpenBoardNeed, type OpenBoardTarget } from "../open-board";
import { kanbanCtxOf } from "./actor";
import { boardOpenOrRetry } from "./guards";

type Rule = { at: OpenBoardTarget; need: OpenBoardNeed };
const all = (at: OpenBoardTarget, need: OpenBoardNeed, ...ids: string[]): [string, Rule][] => ids.map((id) => [id, { at, need }]);

export const SHELVED_OPS: Readonly<Record<string, Rule>> = Object.fromEntries([
  // อ่านการ์ด
  ...all("card", "VIEWER", "cards.get", "cards.detail", "cards.activity", "comments.list", "attachments.list", "cards.links.list", "cards.watch"),
  ...all("board", "VIEWER", "cards.list", "boards.summary", "boards.table", "boards.calendar", "boards.timeline", "boards.activity", "boards.export.csv"),
  ...all("board", "ADMIN", "automation.rules.dryRun"), // คืนชื่อการ์ดของทั้งบอร์ด
  ...all("column", "VIEWER", "columns.watch"),
  // เขียนการ์ด
  ...all("card", "EDITOR", "cards.update", "cards.move", "cards.archive", "cards.restore", "cards.duplicate", "cards.mirror", "cards.complete", "cards.reopen", "cards.setDue"),
  ...all("card", "EDITOR", "cards.assignees.set", "cards.assignees.change", "cards.assignees.add", "cards.assignees.remove", "cards.labels.set", "cards.labels.change", "cards.labels.add", "cards.labels.remove"),
  ...all("card", "EDITOR", "cards.fields.set", "cards.recurrence.set", "cards.links.add", "cards.links.remove", "cards.cover", "checklists.create", "comments.create", "attachments.create"),
  ...all("card", "ADMIN", "templates.cards.create"),
  ...all("board", "EDITOR", "cards.bulk", "cards.bulkArchive"),
  ...all("checklist", "EDITOR", "checklists.update", "checklists.delete", "checklist-items.create"),
  ...all("checklistItem", "EDITOR", "checklist-items.update", "checklist-items.delete", "checklist-items.move"),
  ...all("comment", "EDITOR", "comments.update"),
  ...all("comment", "VIEWER", "comments.delete"), // ผู้เขียนที่เหลือแค่สิทธิ์ดูก็ลบของตัวเองได้
  ...all("attachment", "EDITOR", "attachments.delete"),
  ...all("rule", "EDITOR", "automation.buttons.run"),
  // เขียนคอลัมน์
  ...all("board", "EDITOR", "columns.create"),
  ...all("column", "EDITOR", "columns.update", "columns.move", "columns.move-all"),
  ...all("column", "ADMIN", "columns.archive", "columns.restore"),
]);

/** ยังไม่เขียนอะไร ⇒ กู้บอร์ดแล้วส่งซ้ำด้วย Idempotency-Key เดิมได้ */
const shelfGate = (actor: ApiActor, rule: Rule, id: string): Promise<void> => boardOpenOrRetry(() => assertNotShelved(kanbanCtxOf(actor), rule.at, id, rule.need));

/** ด่าน + ตัวคำสั่ง โดยคำตอบ "ไม่พบ" ของบอร์ดที่มองไม่เห็นเหมือนของที่ไม่มีจริงทุกตัวอักษร */
export async function runOpenOnly<T>(actor: ApiActor, rule: Rule, id: string, run: () => Promise<T>): Promise<T> {
  try {
    await shelfGate(actor, rule, id);
    return await run();
  } catch (e) {
    // 404 ของชั้นคำสั่งด้วย (`cards.move` ตอบเป็น `ApiError` ที่ข้อความอังกฤษต่างออกไป — K3n L-a)
    if (!(e instanceof KanbanNotFoundError) && !(e instanceof ApiError && e.status === 404)) throw e;
    throw await sameNotFound(kanbanCtxOf(actor), rule.at, id, e);
  }
}
