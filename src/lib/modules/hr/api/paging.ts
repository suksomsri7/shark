// paging.ts — แบ่งหน้าของรายการเงินเดือน (ใบ HRAPI-6): ไม่มีการตัดเงียบ · เดินด้วย nextCursor ได้ครบทุกแถวครั้งเดียวทั้ง REST และเครื่องมือ
//   REST: `limit` (ปริยาย 50 · สูงสุด 200) · เครื่องมือ: เพิ่มเพดานไบต์ — หน้าเล็กพอที่สะพาน (tools.ts hrToolBody 8 KB) ไม่ต้องตัดท้าย ⇒ nextCursor ชี้แถวสุดท้ายที่ส่งจริงเสมอ
//   `truncated` = ยังมีแถวหลังหน้านี้ (nextCursor ไม่ว่าง) · `capped` = ตัวอ่านของหน้าจอเองหยุดที่เพดานของมัน (มีแถวเก่ากว่าที่ขอต่อไม่ได้ — ต้องแคบตัวกรอง)
import { z } from "zod";
import type { ApiActor } from "@/lib/api/actor";
import { HR_AI_CAPS } from "../ai-rules";
import { hrActorVia } from "./actor";
import { hrValidation } from "./http-errors";

export const PAGE_DEFAULT = 50;
export const PAGE_MAX = 200;
export const CURSOR = z.string().min(1).max(64).regex(/^[\w-]+$/).optional().describe("nextCursor of the previous page, with the same filters.");
export const LIMIT = z.coerce.number().int().min(1).max(PAGE_MAX).optional().describe(`Rows per page, 1 to ${PAGE_MAX}. Default ${PAGE_DEFAULT}. Tools may return fewer to fit the answer size.`);
/** ท้าย summary ของทุกรายการ */
export const PAGED_EN = "truncated: true means more rows follow: call again with cursor = nextCursor.";
export const PAGED_HINT = "Never call a list complete while truncated is true; for sums use totals, never add up pages.";
/** ที่ว่างสำหรับหัวคำตอบของสะพาน (notice · hrSystemId …) */
const TOOL_ROOM = 1_100;

const bytes = (v: unknown): number => Buffer.byteLength(JSON.stringify(v) ?? "", "utf8");
export const badCursor = () => hrValidation("ตัวชี้หน้านี้ใช้ไม่ได้แล้ว (รายการเปลี่ยนหรือใช้ตัวกรองคนละชุด) — เริ่มใหม่จากหน้าแรก", "This cursor no longer matches the list. Start again without cursor.", "cursor");

/** ประกอบหน้า: `rows` = แถวตั้งแต่ตัวชี้ (ผ่าน serializer แล้ว) · `more` = ฐานยังมีต่อหลังแถวสุดท้ายของ `rows` */
export function pageOut<T extends object, H extends object>(actor: ApiActor, rows: readonly T[], keyOf: (row: T, i: number) => string, o: { limit?: number; more?: boolean; capped?: boolean; head: H }) {
  const max = Math.min(o.limit ?? PAGE_DEFAULT, PAGE_MAX);
  let items = rows.slice(0, max);
  if (hrActorVia(actor) === "tool") {
    let left = HR_AI_CAPS.bytes - TOOL_ROOM - bytes(o.head);
    let n = 0;
    while (n < items.length && (left -= bytes(items[n]) + 1) >= 0) n += 1;
    items = items.slice(0, Math.max(n, Math.min(1, items.length)));
  }
  const truncated = items.length < rows.length || o.more === true;
  return { ...o.head, items, returned: items.length, truncated, nextCursor: truncated && items.length ? keyOf(items[items.length - 1]!, items.length - 1) : null, ...(o.capped ? { capped: true } : {}) };
}
/** แถวหลังตัวชี้ของรายการที่โหลดมาทั้งชุดแล้ว · ตัวชี้ไม่อยู่ในรายการ = 422 (ไม่เริ่มใหม่เงียบ ๆ) */
export function afterCursor<T>(rows: readonly T[], cursor: string | undefined, idOf: (row: T) => string): readonly T[] {
  if (!cursor) return rows;
  const i = rows.findIndex((r) => idOf(r) === cursor);
  if (i < 0) throw badCursor();
  return rows.slice(i + 1);
}
/** จำนวนแถวที่ต้องอ่านจากฐานต่อหน้า (เครื่องมือไม่มีทางส่งเกิน PAGE_DEFAULT แถวใน 8 KB) */
export const takeOf = (limit: number | undefined): number => Math.min(limit ?? PAGE_DEFAULT, PAGE_MAX);
