// registry.ts — ทะเบียนกลางของทุก endpoint ของ "บอร์ดงาน" + ตัวจับคู่ path (K1.15 · D15)
//
// 🔴 "ทะเบียนเดียว หลายทางออก": op ที่ลงทะเบียนที่นี่คือแหล่งความจริงเดียวของ
//    (1) REST `/api/v1/kanban/*`  (2) OpenAPI + คู่มือ EN + สกิล Claude  (3) tool ของสกิล AI `tasks`
//    ⇒ เพิ่ม endpoint = เพิ่ม op ที่ไฟล์ `ops/*.ts` แล้วต่อเข้าทะเบียนนี้ที่เดียว
//    (บทเรียน outbox: เพิ่ม event แล้วลืมลงทะเบียน consumer = คิวตันเงียบ ๆ)
//
// 🔴 ทุก WO ของ P2/P3 ที่เพิ่มฟีเจอร์ให้บอร์ดงาน **ต้องเพิ่ม op ของตัวเองที่นี่** (ด่าน fitness F13)

import { allowedMethodsIn, matchOpIn } from "@/lib/api/dispatch";
import type { ApiOp } from "@/lib/api/op";
import { withRisk } from "@/lib/api/risk";
import { ATTACHMENTS_OPS } from "./ops/attachments";
import { AUTOMATION_OPS } from "./ops/automation";
import { BOARDS_OPS } from "./ops/boards";
import { BOARDS_EMAIL_OPS } from "./ops/boards-email";
import { CARDS_OPS } from "./ops/cards";
import { CHECKLISTS_OPS } from "./ops/checklists";
import { COLUMNS_OPS } from "./ops/columns";
import { COMMENTS_OPS } from "./ops/comments";
import { CORE_OPS } from "./ops/core";
import { FIELDS_OPS } from "./ops/fields";
import { INBOX_OPS } from "./ops/inbox";
import { LABELS_OPS } from "./ops/labels";
import { LINKS_OPS } from "./ops/links";
import { MISC_OPS } from "./ops/misc";
import { OVERVIEW_OPS } from "./ops/overview";
import { REPORTS_OPS } from "./ops/reports";
import { SETTINGS_OPS } from "./ops/settings";
import { TEMPLATES_CARDS_OPS } from "./ops/templates";
import { VIEWS_OPS } from "./ops/views";
import { WATCH_OPS } from "./ops/watch";
import { KANBAN_RISK } from "./risk-tiers";

export * from "./op";

/** ทุก op ของ API บอร์ดงาน — เรียงตามไฟล์ที่มา */
export const KANBAN_OPS: ApiOp[] = withRisk([
  ...CORE_OPS,
  ...BOARDS_OPS,
  ...COLUMNS_OPS,
  ...CARDS_OPS,
  ...LABELS_OPS,
  ...CHECKLISTS_OPS,
  ...COMMENTS_OPS,
  ...ATTACHMENTS_OPS,
  ...MISC_OPS,
  // K2.12 — หนี้ P2: มุมมองตาราง/ปฏิทินผ่าน API, มุมมองที่บันทึกไว้, ฟิลด์กำหนดเอง, เทมเพลตการ์ด,
  // กล่องงานเข้า, กฎอัตโนมัติ, รายงาน, ติดตามการ์ด
  ...VIEWS_OPS,
  ...FIELDS_OPS,
  ...TEMPLATES_CARDS_OPS,
  ...INBOX_OPS,
  ...AUTOMATION_OPS,
  ...REPORTS_OPS,
  ...WATCH_OPS,
  // K3.1 — เชื่อมข้อมูล SHARK (ผูกการ์ดกับวัตถุของโมดูลอื่น)
  ...LINKS_OPS,
  // K2b (โครงการ native) — ภาพรวม/ปฏิทินข้ามบอร์ด · อีเมลเข้าบอร์ด · ตั้งค่า (แจ้งเตือน · การเชื่อมต่อ · คีย์ API)
  ...OVERVIEW_OPS,
  ...BOARDS_EMAIL_OPS,
  ...SETTINGS_OPS,
], KANBAN_RISK);

/** หา op ที่ตรงทั้ง method และ path · เจอหลายตัว → เลือกตัวที่ "คงที่มากที่สุด" (param น้อยสุด) */
export function matchOp(method: string, segments: string[]): { op: ApiOp; params: Record<string, string> } | null {
  return matchOpIn(KANBAN_OPS, method, segments);
}

/** method ที่ path นี้รองรับ (ใช้ทำหัว `Allow` ของ 405) — [] = ไม่มี op ที่ path นี้เลย */
export function allowedMethods(segments: string[]): string[] {
  return allowedMethodsIn(KANBAN_OPS, segments);
}

/** op ที่เปิดเป็นเครื่องมือของผู้ช่วย AI (ทะเบียนเดียวกัน — ไม่มีรายชื่อชุดที่สอง) */
export function kanbanToolOps(): ApiOp[] {
  return KANBAN_OPS.filter((o) => o.tool);
}
