// automation.ts — ตัวสร้าง + เอนจินกฎอัตโนมัติของ "บอร์ดงาน" 5 ชนิด
// (K2.9 · พิมพ์เขียว 13-kanban-v2 §3.9/§4.5/§7.2/§7.3/§7.6 · สัญญา ledger/KANBAN-RUN.md §K2.9)
//
// ชนิดกฎ (`AutomationRule.kind`):
//   RULE         — ทริกเกอร์จาก outbox event ของบอร์ดงาน 8 ตัว (`KANBAN_AUTOMATION_EVENTS`)
//   CARD_BUTTON  — ปุ่มในหลังการ์ด (คนกดเป็นผู้ลงมือ)
//   BOARD_BUTTON — ปุ่มในหัวบอร์ด
//   SCHEDULED    — ตามเวลาไทย (cron subset · กวาดรายชั่วโมง)
//   DUE_DATE     — N วันก่อน/หลังวันครบกำหนดของการ์ด (กวาดรายวัน)
//
// 🔴 กติกาเหล็กของไฟล์นี้
//  1) **ไม่มี `any`** (ข้อสอบ K2.9-S11.2 อ่านไฟล์นี้ด้วย regex) · input จากภายนอกผ่าน zod ทุกเส้น
//  2) `sweepScheduledRules` / `sweepDueDateRules` รับ `now` จากผู้เรียกเสมอ — **ห้าม `new Date()` ข้างใน**
//     (ไม่งั้นข้อสอบ/cron ทดสอบวันอื่นไม่ได้ · บทเรียนเดียวกับ `recurrence.ts#sweepRecurringCards`)
//  3) วันไทยคำนวณเอง (+07:00) ห้าม `toLocale*` / `getDay()` — `reference_thai_date_getday_trap`
//  4) เอนจินนี้ **ห้าม throw** ตอนวิ่งจาก event (ปลายทางคือ consumer ของคิว) — ล้ม = `AutomationRun FAILED`
//  5) D21: การกระทำที่ k ล้ม → **หยุดกฎนั้นทันที** ไม่ทำที่เหลือ และ **ไม่ลองใหม่อัตโนมัติ**
//     (retry = ทำซ้ำการกระทำก่อนหน้าที่สำเร็จไปแล้ว เช่น ติดป้ายซ้ำ/สร้างการ์ดซ้ำ)
//  6) กฎของบอร์ดมี `boardId` เสมอ ⇒ เอนจินเดิม (`src/lib/automation/engine.ts`) ถูกจำกัดให้เห็นเฉพาะ
//     `boardId: null` และเรียกไฟล์นี้ต่อเมื่อ event ขึ้นต้น `kanban.` (lazy import กัน import วงกลม)
//
// 🔴 ทำไม `SYSTEM_ACTOR` ถึงมี `apiRole: "ADMIN"`: service เดิมของโมดูล (moveCard/checklists/archive)
//    ตรวจ "บทบาทในบอร์ด" ของผู้เรียกเสมอ แต่กฎอัตโนมัติไม่มีคน ⇒ ใช้ช่องทางเดียวกับคีย์ API (D18)
//    ที่มีอยู่แล้ว คือผู้เรียกที่ไม่ใช่คน · `actorUserId` ยังเป็น `null` ⇒ ประวัติกิจกรรมขึ้นว่า "ระบบทำ"
//    พร้อม `data.automation = { ruleId }` บอกว่าเพราะกฎใบไหน

import { createHash } from "node:crypto";
import { ownAiEnabled } from "@/lib/core/own-ai"; // H2-R1 ▸ ข้อความตามสวิตช์ AI ของเราเอง ◂
import { z } from "zod";
import type { AutomationRule, AutomationRun, Prisma } from "@prisma/client";
import { KANBAN_AUTOMATION_EVENTS } from "@/lib/automation/labels";
import { isSafeUserMessage } from "@/lib/core/errors";
import { logOps } from "@/lib/core/ops";
// 🔴 เส้น `kanban→approval` — Fable อนุมัติล่วงหน้าใน ledger/KANBAN-RUN.md (ท้าย §K3.2) สำหรับ K2.9
//    (การกระทำ `open_approval`) · อยู่ใน `ALLOWED_EDGES` ของ `scripts/fitness.mts` แล้ว
import { submitForApproval } from "@/lib/modules/approval/service";
import { OutboundBlockedError, outboundFetch, redirectWarning, webhookSaveProblem } from "@/lib/webhooks/service";
import { KanbanBoardArchivedError, KanbanForbiddenError, KanbanNotFoundError } from "./access";
import { decodeCursor, encodeCursor, olderThan } from "./activity";
import { logActivity, markedMorning } from "./activity-log";
import { archiveCard, changeCardAssignees, setCardAssignees, updateCardFields } from "./cards";
import { addItem as addChecklistItem, createChecklist } from "./checklists";
import { prisma } from "./db";
import { setCardLabels } from "./labels";
import { KANBAN_LIMITS } from "./limits";
import { assertBoardRole, visibleCardTitles } from "./members";
import { moveCard } from "./moves";
import { cardLink, notifyKanbanUser, notifyKanbanUsers, slipId } from "./notify";
import { fromTurn, SWEEP_HARD_MS } from "./recurrence";
import { bkkDay, birthMorning, dayMorning, shopHours, shopMorning, type ShopHours, type ShopMorning } from "./shop-morning";
import { withSweepLine, type SweepTally } from "./sweep-log";
import { ruleKey, whoSeesBoard } from "./watch";
import { createCard } from "./service";
import type { KanbanActor, KanbanCtx } from "./types";
import { errKind, HR_CARD_NOTICE_TH, hrCardsOrAll } from "./hr-cards";
import { commentText, commentTexts, personName } from "./people";
import { isMaskedWebhookUrl, maskRuleUrls } from "./webhook-mask";

export { KANBAN_AUTOMATION_EVENTS } from "@/lib/automation/labels";

// ═══════════════════════════ เวลาไทย (คำนวณเอง +07:00) ═══════════════════════════

const BKK_OFFSET_MS = 7 * 60 * 60 * 1000;
const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;
/** ชื่อวันไทย เรียงตาม `getUTCDay()` (0 = อาทิตย์) — ตรงกับเลขวันของ cron */
const DOW_TH = ["อาทิตย์", "จันทร์", "อังคาร", "พุธ", "พฤหัสบดี", "ศุกร์", "เสาร์"] as const;

type BkkParts = { hour: number; minute: number; weekday: number; dayIndex: number; hourIndex: number };

function bkk(d: Date): BkkParts {
  const ms = d.getTime() + BKK_OFFSET_MS;
  const u = new Date(ms);
  return {
    hour: u.getUTCHours(),
    minute: u.getUTCMinutes(),
    weekday: u.getUTCDay(),
    dayIndex: Math.floor(ms / DAY_MS),
    hourIndex: Math.floor(ms / HOUR_MS),
  };
}

/** "YYYY-MM-DD" ของวันไทยหมายเลข `dayIndex` */
function bkkDateStr(dayIndex: number): string {
  const d = new Date(dayIndex * DAY_MS);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
}

/** จุดเริ่มของวันไทยหมายเลข `dayIndex` ในเวลาจริง (UTC) */
function bkkDayStart(dayIndex: number): Date {
  return new Date(dayIndex * DAY_MS - BKK_OFFSET_MS);
}

/** จุดเริ่มของ "เดือนไทย" ที่ `now` อยู่ (ใช้นับโควตารายเดือน) */
function bkkMonthStart(now: Date): Date {
  const u = new Date(now.getTime() + BKK_OFFSET_MS);
  return new Date(Date.UTC(u.getUTCFullYear(), u.getUTCMonth(), 1) - BKK_OFFSET_MS);
}

// ═══════════════════════════ ชนิด + zod ═══════════════════════════

export const KANBAN_RULE_KINDS = ["RULE", "CARD_BUTTON", "BOARD_BUTTON", "SCHEDULED", "DUE_DATE"] as const;
export type KanbanRuleKind = (typeof KANBAN_RULE_KINDS)[number];

const CARD_SOURCE_TYPES = ["MANUAL", "TEMPLATE", "CHAT", "FORM", "EMAIL", "AUTOMATION", "AI"] as const;
const SOURCE_TH: Record<string, string> = {
  MANUAL: "คนสร้างเอง",
  TEMPLATE: "เทมเพลตการ์ด",
  CHAT: "แชท",
  FORM: "ฟอร์ม",
  EMAIL: "อีเมล",
  AUTOMATION: "กฎอัตโนมัติ",
  AI: "ผู้ช่วย AI",
};

const ConditionSchema = z.discriminatedUnion("field", [
  z.object({ field: z.literal("column"), op: z.enum(["is", "is_not"]), value: z.string().min(1).max(64) }),
  z.object({ field: z.literal("label"), op: z.enum(["has", "not_has"]), value: z.string().min(1).max(64) }),
  z.object({ field: z.literal("assignee"), op: z.enum(["is_empty", "is"]), value: z.string().min(1).max(64).optional() }),
  z.object({ field: z.literal("due"), op: z.enum(["within_days", "overdue", "none"]), value: z.number().int().min(0).max(365).optional() }),
  z.object({ field: z.literal("source"), op: z.literal("is"), value: z.enum(CARD_SOURCE_TYPES) }),
  z.object({
    field: z.literal("custom_field"),
    op: z.enum(["eq", "neq", "gt", "lt", "contains"]),
    value: z.object({ fieldId: z.string().min(1).max(64), value: z.union([z.string().max(500), z.number(), z.boolean()]) }),
  }),
]);

const NotifyTargetSchema = z.union([z.enum(["assignees", "admins", "creator"]), z.array(z.string().min(1).max(64)).min(1).max(20)]);

const ActionSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("move_column"), params: z.object({ columnId: z.string().min(1).max(64) }) }),
  z.object({ type: z.literal("add_label"), params: z.object({ labelId: z.string().min(1).max(64) }) }),
  z.object({ type: z.literal("remove_label"), params: z.object({ labelId: z.string().min(1).max(64) }) }),
  z.object({ type: z.literal("assign"), params: z.object({ userId: z.string().min(1).max(64) }) }),
  z.object({ type: z.literal("unassign_all"), params: z.object({}).optional() }),
  z.object({ type: z.literal("set_due"), params: z.object({ offsetDays: z.number().int().min(-365).max(365), keepTime: z.boolean().optional() }) }),
  z.object({
    type: z.literal("add_checklist"),
    params: z.object({
      title: z.string().min(1).max(120).optional(),
      items: z.array(z.string().min(1).max(200)).max(50).optional(),
      templateId: z.string().min(1).max(64).optional(),
    }),
  }),
  z.object({ type: z.literal("archive"), params: z.object({}).optional() }),
  z.object({ type: z.literal("comment"), params: z.object({ text: z.string().min(1).max(2000) }) }),
  z.object({ type: z.literal("notify"), params: z.object({ to: NotifyTargetSchema, message: z.string().min(1).max(500) }) }),
  z.object({ type: z.literal("open_approval"), params: z.object({ amountSatang: z.number().int().min(0).optional() }).optional() }),
  z.object({
    type: z.literal("create_card"),
    params: z.object({
      boardId: z.string().min(1).max(64),
      columnId: z.string().min(1).max(64).optional(),
      title: z.string().min(1).max(200),
      assigneeUserId: z.string().min(1).max(64).optional(),
    }),
  }),
  z.object({ type: z.literal("webhook"), params: z.object({ url: z.string().min(1).max(500) }) }),
]);

const RuleInputSchema = z.object({
  boardId: z.string().min(1).max(64),
  name: z.string().min(1).max(120),
  kind: z.enum(KANBAN_RULE_KINDS),
  event: z.string().max(80).optional(),
  scheduleCron: z.string().max(80).optional(),
  dueOffsetDays: z.number().int().min(-30).max(30).optional(),
  conditions: z.array(ConditionSchema).max(20).optional(),
  actions: z.array(ActionSchema),
});

export type KanbanRuleCondition = z.infer<typeof ConditionSchema>;
export type KanbanRuleAction = z.infer<typeof ActionSchema>;
export type KanbanRuleInput = z.infer<typeof RuleInputSchema>;

export type KanbanRuleDto = {
  id: string;
  name: string;
  kind: KanbanRuleKind;
  event: string | null;
  enabled: boolean;
  runsThisMonth: number;
  sentence: string;
  conditions: KanbanRuleCondition[];
  actions: KanbanRuleAction[];
  scheduleCron: string | null;
  dueOffsetDays: number | null;
};

export type KanbanRuleRunDto = {
  id: string;
  ruleId: string;
  ruleName: string;
  status: "OK" | "FAILED";
  detail: string | null;
  cardId: string | null;
  cardTitle: string | null;
  createdAt: Date;
  /** รอบนี้มีขั้นที่ถูกข้าม (K3l) — รอบที่สำเร็จ: เหตุอยู่ใน `detail` · รอบที่ล้ม: `detail` บอกเหตุที่ล้ม แล้วต่อท้ายด้วยเลขขั้นที่ข้าม */
  skippedSteps: boolean;
  /** ขั้นแจ้งเตือนที่รอเช้าเพราะกฎทำงานในรอบกลางคืน (K3y ใบลูกงานซ้ำเกิด · K4a เลยกำหนด/วันครบกำหนด และกฎที่ถูกปลุกต่อ): รอส่ง · ส่งแล้ว (อย่างน้อยหนึ่งคน — คนที่เหลือไม่ได้เพราะอะไรอยู่ใน `detail`) · ไม่มีใครได้ (เหตุอยู่ใน `detail`) · `null` = ไม่มีขั้นที่รอเช้า */
  morningNotice: "waiting" | "sent" | "notSent" | null;
};

/** `step` นับจาก 1 ตามลำดับในกฎ */
export type SkippedStep = { step: number; reason: string };

export type KanbanDryRunMatch = { cardId: string; cardNo: number | null; title: string; actions: string[] };
export type KanbanDryRunResult = { matched: KanbanDryRunMatch[]; total: number };

/** ชื่อที่ใช้แปลงกฎเป็นประโยคไทย (id → ชื่อที่คนอ่าน) */
export type KanbanRuleNames = {
  columns?: Record<string, string>;
  labels?: Record<string, string>;
  users?: Record<string, string>;
  fields?: Record<string, string>;
};

/** รูปกฎเท่าที่ `describeRule` ต้องใช้ — รับแถว `AutomationRule` ของ prisma ได้ตรง ๆ */
export type KanbanRuleLike = {
  name: string;
  kind: string;
  event?: string | null;
  conditions?: unknown;
  actions?: unknown;
  scheduleCron?: string | null;
  dueOffsetDays?: number | null;
};

function limitError(message: string): Error {
  const err = new Error(message);
  (err as Error & { code?: string }).code = "LIMIT_REACHED";
  return err;
}

// ═══════════════════════════ cron subset (เวลาไทย) ═══════════════════════════

export type KanbanCronSpec = { minute: number; hour: number; weekdays: number[] | null };

/**
 * รับ subset ของ cron เท่านั้น: `"นาที ชั่วโมง * * วัน"`
 * นาที 0–59 · ชั่วโมง 0–23 · วันของเดือน/เดือน ต้องเป็น `*` · วัน `*` หรือรายการ 0–6 คั่นด้วย `,`
 * 🔴 `*` ในช่องนาที/ชั่วโมง = "ทุกนาที/ทุกชั่วโมง" ซึ่งกฎของบอร์ดไม่รองรับ (cron ของเราเดินรายชั่วโมง
 *    และกฎที่วิ่งทุกชั่วโมงคือใบเรียกเก็บเงิน) → throw ไทยตรง ๆ ไม่ปล่อยให้บันทึกแล้วเงียบ
 */
export function parseKanbanCron(raw: string): KanbanCronSpec {
  const parts = (raw ?? "").trim().split(/\s+/).filter(Boolean);
  if (parts.length !== 5) {
    throw new Error('รูปแบบเวลาไม่ถูกต้อง — ต้องเป็น "นาที ชั่วโมง * * วัน" เช่น "0 8 * * 3" (ทุกวันพุธ 08:00)');
  }
  const [minuteRaw, hourRaw, domRaw, monthRaw, dowRaw] = parts as [string, string, string, string, string];
  const minute = Number(minuteRaw);
  const hour = Number(hourRaw);
  if (!/^\d+$/.test(minuteRaw) || !Number.isInteger(minute) || minute < 0 || minute > 59) {
    throw new Error("ระบุนาทีเป็นตัวเลข 0–59 (ตั้งเวลาแบบทุกนาทีไม่ได้)");
  }
  if (!/^\d+$/.test(hourRaw) || !Number.isInteger(hour) || hour < 0 || hour > 23) {
    throw new Error("ระบุชั่วโมงเป็นตัวเลข 0–23 ตามเวลาไทย (ตั้งเวลาแบบทุกชั่วโมงไม่ได้)");
  }
  if (domRaw !== "*" || monthRaw !== "*") {
    throw new Error('ช่องวันที่ของเดือนและเดือนต้องเป็น "*" — เลือกวันของสัปดาห์ในช่องสุดท้ายแทน');
  }
  if (dowRaw === "*") return { minute, hour, weekdays: null };
  const weekdays = dowRaw.split(",").map((s) => Number(s.trim()));
  if (weekdays.length === 0 || weekdays.some((n) => !Number.isInteger(n) || n < 0 || n > 6)) {
    throw new Error("ระบุวันของสัปดาห์เป็นตัวเลข 0–6 (0 = อาทิตย์) คั่นด้วยเครื่องหมายจุลภาค");
  }
  return { minute, hour, weekdays: [...new Set(weekdays)].sort((a, b) => a - b) };
}

/** cron ตรงกับ "ชั่วโมงไทย" ของ `now` ไหม (กวาดรายชั่วโมง ⇒ ดูชั่วโมง+วัน ไม่ดูนาที) */
function cronMatchesBkkHour(spec: KanbanCronSpec, now: Date): boolean {
  const p = bkk(now);
  if (p.hour !== spec.hour) return false;
  return spec.weekdays === null || spec.weekdays.includes(p.weekday);
}

// ═══════════════════════════ สิทธิ์ ═══════════════════════════

/** ชั้นที่ 1 ของหน้ากฎอัตโนมัติ: OWNER (โดยนัย) หรือคีย์ `kanban.automation.manage` */
export function canManageAutomation(actor: KanbanActor): boolean {
  if (actor.role === "OWNER") return true;
  return actor.permissions["kanban.automation.manage"] === true;
}

/**
 * ด่านของทุก mutation ในหน้านี้ = (คีย์ automation) **และ** ADMIN ของบอร์ดใบนั้น
 * 🔴 สองชั้นจริง ๆ: ผู้จัดการที่เจ้าของติ๊กคีย์ให้ ยังตั้งกฎบนบอร์ดที่ตัวเองเป็นแค่ผู้ดูไม่ได้
 *    (กฎอัตโนมัติเขียนของลงบอร์ดได้ทุกอย่าง — ให้สิทธิ์กว้างกว่าที่คนคนนั้นทำมือได้ไม่ได้)
 */
async function assertRuleAdmin(ctx: KanbanCtx, actor: KanbanActor, boardId: string): Promise<{ boardName: string }> {
  const { board } = await assertBoardRole({ ...ctx, actor }, boardId, "ADMIN");
  if (!canManageAutomation(actor)) {
    throw new KanbanForbiddenError("ต้องมีสิทธิ์ “ตั้งกฎอัตโนมัติของบอร์ด” ถึงจะจัดการกฎได้");
  }
  return { boardName: board.name };
}

// ═══════════════════════════ ตรวจ input ═══════════════════════════

function parseRuleInput(raw: unknown): KanbanRuleInput {
  // เพดานการกระทำตรวจ **ก่อน** zod เพื่อให้ได้ error ที่มี `code = LIMIT_REACHED` (ไม่ใช่ข้อความรวมของ zod)
  const actionsRaw = (raw as { actions?: unknown } | null)?.actions;
  if (Array.isArray(actionsRaw) && actionsRaw.length > KANBAN_LIMITS.actionsPerRule) {
    throw limitError(`กฎเดียวมีการกระทำได้สูงสุด ${KANBAN_LIMITS.actionsPerRule} อย่าง — ตอนนี้ใส่มา ${actionsRaw.length} อย่าง`);
  }
  const parsed = RuleInputSchema.safeParse(raw);
  if (!parsed.success) {
    throw new Error("รูปแบบกฎไม่ถูกต้อง — ตรวจเงื่อนไขและการกระทำที่เลือกอีกครั้ง");
  }
  const input = parsed.data;
  if (input.actions.length === 0) throw new Error("ต้องเลือกอย่างน้อย 1 การกระทำก่อนจึงบันทึกกฎได้");
  if (input.kind === "RULE") {
    if (!input.event || !KANBAN_AUTOMATION_EVENTS.some((e) => e.value === input.event)) {
      throw new Error("ต้องเลือกเหตุการณ์ของบอร์ดงานที่จะให้กฎนี้ทำงาน");
    }
  }
  if (input.kind === "SCHEDULED") {
    if (!input.scheduleCron) throw new Error("กฎแบบตั้งเวลาต้องระบุเวลาที่จะให้ทำงาน");
    parseKanbanCron(input.scheduleCron); // ผิดรูป → throw ไทยจากตัวมันเอง
  }
  if (input.kind === "DUE_DATE" && input.dueOffsetDays === undefined) {
    throw new Error("กฎแบบตามวันครบกำหนดต้องระบุจำนวนวันก่อน/หลังกำหนดส่ง");
  }
  return input;
}

/** id ทุกตัวที่กฎอ้างถึงต้องเป็นของบอร์ดใบนี้/ร้านนี้จริง — ตรวจให้ครบ **ก่อน** เขียนสักแถว */
async function assertRefsBelongToBoard(ctx: KanbanCtx, input: KanbanRuleInput): Promise<void> {
  const conditions = input.conditions ?? [];
  const columnIds = new Set<string>();
  const labelIds = new Set<string>();
  const fieldIds = new Set<string>();
  const userIds = new Set<string>();
  for (const c of conditions) {
    if (c.field === "column") columnIds.add(c.value);
    if (c.field === "label") labelIds.add(c.value);
    if (c.field === "assignee" && c.value) userIds.add(c.value);
    if (c.field === "custom_field") fieldIds.add(c.value.fieldId);
  }
  for (const a of input.actions) {
    if (a.type === "move_column") columnIds.add(a.params.columnId);
    if (a.type === "add_label" || a.type === "remove_label") labelIds.add(a.params.labelId);
    if (a.type === "assign") userIds.add(a.params.userId);
    if (a.type === "notify" && Array.isArray(a.params.to)) for (const u of a.params.to) userIds.add(u);
    if (a.type === "create_card" && a.params.assigneeUserId) userIds.add(a.params.assigneeUserId);
    if (a.type === "webhook" && !/^https:\/\//i.test(a.params.url.trim())) {
      throw new Error("ที่อยู่เว็บฮุคต้องขึ้นต้นด้วย https:// เท่านั้น");
    }
    // ค่าที่อ่านมาจาก `listRules` ฉบับปิดบัง — ไม่เติมค่าเดิมให้เอง ผู้เรียกต้องตัดสินใจ
    if (a.type === "webhook" && isMaskedWebhookUrl(a.params.url)) {
      throw new Error("ที่อยู่เว็บฮุคนี้เป็นฉบับปิดบัง ใส่ที่อยู่เต็ม หรือไม่ต้องส่งช่องการกระทำ");
    }
  }

  const scope = { tenantId: ctx.tenantId, systemId: ctx.systemId };
  if (columnIds.size > 0) {
    const rows = await prisma.kanbanColumn.findMany({ where: { id: { in: [...columnIds] }, boardId: input.boardId, ...scope }, select: { id: true } });
    if (rows.length !== columnIds.size) throw new Error("คอลัมน์ที่เลือกไม่ได้อยู่ในบอร์ดนี้");
  }
  if (labelIds.size > 0) {
    const rows = await prisma.kanbanLabel.findMany({ where: { id: { in: [...labelIds] }, boardId: input.boardId, ...scope }, select: { id: true } });
    if (rows.length !== labelIds.size) throw new Error("ป้ายกำกับที่เลือกไม่ได้อยู่ในบอร์ดนี้");
  }
  if (fieldIds.size > 0) {
    const rows = await prisma.kanbanCustomField.findMany({ where: { id: { in: [...fieldIds] }, boardId: input.boardId, tenantId: ctx.tenantId }, select: { id: true } });
    if (rows.length !== fieldIds.size) throw new Error("ฟิลด์กำหนดเองที่เลือกไม่ได้อยู่ในบอร์ดนี้");
  }
  if (userIds.size > 0) {
    const rows = await prisma.membership.findMany({ where: { tenantId: ctx.tenantId, userId: { in: [...userIds] }, acceptedAt: { not: null } }, select: { userId: true } });
    if (rows.length !== userIds.size) throw new Error("เลือกได้เฉพาะพนักงานในร้านนี้");
  }
  for (const a of input.actions) {
    if (a.type !== "create_card") continue;
    const target = await prisma.kanbanBoard.findFirst({ where: { id: a.params.boardId, ...scope, status: "ACTIVE" }, select: { id: true } });
    if (!target) throw new Error("บอร์ดปลายทางของการสร้างการ์ดไม่ถูกต้อง");
    if (a.params.columnId) {
      const col = await prisma.kanbanColumn.findFirst({ where: { id: a.params.columnId, boardId: a.params.boardId, ...scope, status: "ACTIVE" }, select: { id: true } });
      if (!col) throw new Error("คอลัมน์ปลายทางของการสร้างการ์ดไม่ถูกต้อง");
    }
  }
}

// ═══════════════════════════ ประโยคไทย (pure) ═══════════════════════════

const EVENT_PHRASE: Record<string, string> = {
  "kanban.card.created": "มีการ์ดใหม่",
  "kanban.card.moved": "การ์ดถูกย้ายคอลัมน์",
  "kanban.card.assigned": "มอบหมายงาน",
  "kanban.card.completed": "งานเสร็จ",
  "kanban.card.due_soon": "ใกล้ถึงกำหนดส่ง",
  "kanban.card.overdue": "เลยกำหนดส่ง",
  "kanban.checklist.completed": "เช็คลิสต์ครบทุกข้อ",
  "kanban.comment.added": "มีความเห็นใหม่ในการ์ด",
};

const CF_OP_TH: Record<string, string> = { eq: "เท่ากับ", neq: "ไม่เท่ากับ", gt: "มากกว่า", lt: "น้อยกว่า", contains: "มีคำว่า" };

const q = (s: string) => `“${s}”`;
const nameOf = (dict: Record<string, string> | undefined, id: string, fallback: string) => dict?.[id] ?? fallback;

/** อ่าน Json ที่เก็บไว้กลับมาเป็นเงื่อนไข/การกระทำ — เจอของเสียก็ข้ามใบนั้น ไม่ทำให้ทั้งหน้าล้ม */
export function readConditions(raw: unknown): KanbanRuleCondition[] {
  if (!Array.isArray(raw)) return [];
  const out: KanbanRuleCondition[] = [];
  for (const item of raw) {
    const p = ConditionSchema.safeParse(item);
    if (p.success) out.push(p.data);
  }
  return out;
}

export function readActions(raw: unknown): KanbanRuleAction[] {
  if (!Array.isArray(raw)) return [];
  const out: KanbanRuleAction[] = [];
  for (const item of raw) {
    const p = ActionSchema.safeParse(item);
    if (p.success) out.push(p.data);
  }
  return out;
}

/** เงื่อนไข 1 ข้อ → วลีไทย */
export function describeCondition(c: KanbanRuleCondition, names: KanbanRuleNames = {}): string {
  switch (c.field) {
    case "column":
      return `การ์ด${c.op === "is_not" ? "ไม่ได้" : ""}อยู่ในคอลัมน์ ${q(nameOf(names.columns, c.value, "ที่เลือก"))}`;
    case "label":
      return `การ์ด${c.op === "not_has" ? "ไม่" : ""}มีป้ายกำกับ ${q(nameOf(names.labels, c.value, "ที่เลือก"))}`;
    case "assignee":
      return c.op === "is_empty"
        ? "การ์ดยังไม่มีผู้รับผิดชอบ"
        : `ผู้รับผิดชอบคือ ${nameOf(names.users, c.value ?? "", "คนที่เลือก")}`;
    case "due":
      if (c.op === "overdue") return "การ์ดเลยกำหนดส่งแล้ว";
      if (c.op === "none") return "การ์ดยังไม่มีกำหนดส่ง";
      return `ครบกำหนดภายใน ${c.value ?? 0} วัน`;
    case "source":
      return `การ์ดมาจาก${c.value === "AI" && !ownAiEnabled() ? " AI" : (SOURCE_TH[c.value] ?? c.value)}`;
    case "custom_field":
      return `ฟิลด์ ${q(nameOf(names.fields, c.value.fieldId, "ที่เลือก"))} ${CF_OP_TH[c.op] ?? c.op} ${String(c.value.value)}`;
  }
}

/** การกระทำ 1 อย่าง → วลีไทย (ใช้ทั้งประโยคของกฎ และรายการผลทดลองรัน) */
export function describeAction(a: KanbanRuleAction, names: KanbanRuleNames = {}): string {
  switch (a.type) {
    case "move_column":
      return `ย้ายไปคอลัมน์ ${q(nameOf(names.columns, a.params.columnId, "ที่เลือก"))}`;
    case "add_label":
      return `ติดป้าย ${q(nameOf(names.labels, a.params.labelId, "ที่เลือก"))}`;
    case "remove_label":
      return `ปลดป้าย ${q(nameOf(names.labels, a.params.labelId, "ที่เลือก"))}`;
    case "assign":
      return `มอบหมายให้ ${nameOf(names.users, a.params.userId, "คนที่เลือก")}`;
    case "unassign_all":
      return "ปลดผู้รับผิดชอบทั้งหมด";
    case "set_due": {
      const n = a.params.offsetDays;
      if (n === 0) return "ตั้งกำหนดส่งเป็นวันนี้";
      return n > 0 ? `ตั้งกำหนดส่งเป็นอีก ${n} วัน` : `ตั้งกำหนดส่งย้อนไป ${Math.abs(n)} วัน`;
    }
    case "add_checklist":
      if (a.params.templateId) return "เพิ่มเช็คลิสต์จากเทมเพลตการ์ด";
      return `เพิ่มเช็คลิสต์ ${q(a.params.title ?? "ขั้นตอนงาน")} (${a.params.items?.length ?? 0} ข้อ)`;
    case "archive":
      return "เก็บการ์ดเข้าคลัง";
    case "comment":
      return `เขียนความเห็น ${q(a.params.text)}`;
    case "notify": {
      const to = a.params.to;
      const who = Array.isArray(to)
        ? to.map((u) => nameOf(names.users, u, "คนที่เลือก")).join(" และ ")
        : to === "assignees"
          ? "ผู้รับผิดชอบ"
          : to === "admins"
            ? "ผู้ดูแลบอร์ด"
            : "ผู้สร้างการ์ด";
      return `แจ้งเตือน${who} ${q(a.params.message)}`;
    }
    case "open_approval":
      return "เปิดคำขออนุมัติ แล้วผูกกลับมาที่การ์ด";
    case "create_card":
      return `สร้างการ์ด ${q(a.params.title)}`;
    case "webhook":
      return `ยิงเว็บฮุคไป ${a.params.url}`;
  }
}

/** ป้ายไทยของชนิดการกระทำ (ใช้ในข้อความ AutomationRun ที่ล้ม) */
function actionKindLabel(a: KanbanRuleAction): string {
  const s = describeAction(a);
  return s.split(" ")[0] ?? a.type;
}

/**
 * กฎ 1 ใบ → ประโยคไทยเต็ม (**pure** — ไม่แตะ DB · client เรียกได้)
 * "เมื่อ… และถ้า… ให้ทำ … และ …" · ไม่มี event code ในประโยค (ผู้ใช้ไม่ต้องรู้จัก `kanban.card.moved`)
 */
export function describeRule(rule: KanbanRuleLike, names: KanbanRuleNames = {}): string {
  const conditions = readConditions(rule.conditions);
  const actions = readActions(rule.actions);
  const kind = rule.kind;

  let when = "";
  let rest = conditions;
  if (kind === "RULE") {
    const phrase = EVENT_PHRASE[rule.event ?? ""] ?? "มีเหตุการณ์ในบอร์ดนี้";
    // คอลัมน์ของ event "ย้ายเข้า" อ่านรวมในประโยคเดียวเหมือนภาพ 08 (เมื่อ[ย้ายเข้าคอลัมน์][รอตรวจ][ในบอร์ดนี้])
    const hoist = rule.event === "kanban.card.moved" ? conditions.find((c) => c.field === "column" && c.op === "is") : undefined;
    if (hoist && hoist.field === "column") {
      when = `เมื่อการ์ดถูกย้ายเข้าคอลัมน์ ${q(nameOf(names.columns, hoist.value, "ที่เลือก"))} ในบอร์ดนี้`;
      rest = conditions.filter((c) => c !== hoist);
    } else {
      when = `เมื่อ${phrase} ในบอร์ดนี้`;
    }
  } else if (kind === "CARD_BUTTON") {
    when = `เมื่อกดปุ่ม ${q(rule.name)} บนการ์ด`;
  } else if (kind === "BOARD_BUTTON") {
    when = `เมื่อกดปุ่ม ${q(rule.name)} บนบอร์ด`;
  } else if (kind === "SCHEDULED") {
    when = describeCron(rule.scheduleCron ?? "");
  } else {
    const n = rule.dueOffsetDays ?? 0;
    when = n === 0 ? "วันครบกำหนดของการ์ด" : n < 0 ? `${Math.abs(n)} วันก่อนครบกำหนด` : `${n} วันหลังครบกำหนด`;
  }

  const ifs = rest.length > 0 ? ` และถ้า${rest.map((c) => describeCondition(c, names)).join(" และ ")}` : "";
  const then = actions.length > 0 ? actions.map((a) => describeAction(a, names)).join(" และ ") : "ยังไม่ได้เลือกการกระทำ";
  return `${when}${ifs} ให้ทำ ${then}`;
}

/** cron subset → ประโยคไทย ("ทุกวันพุธ 08:00") — cron เสียก็คืนข้อความกลาง ๆ ไม่ throw */
export function describeCron(raw: string): string {
  let spec: KanbanCronSpec;
  try {
    spec = parseKanbanCron(raw);
  } catch {
    return "ตามเวลาที่ตั้งไว้";
  }
  const time = `${String(spec.hour).padStart(2, "0")}:${String(spec.minute).padStart(2, "0")}`;
  if (spec.weekdays === null) return `ทุกวัน ${time}`;
  return `ทุกวัน${spec.weekdays.map((d) => DOW_TH[d] ?? "").join(" และ ")} ${time}`;
}

// ═══════════════════════════ โหลดชื่อของบอร์ด (สำหรับประโยค) ═══════════════════════════

/** คนที่ไม่ได้ตั้งชื่อไม่ถูกแทนด้วยอีเมล ไม่ว่าใครเรียก (`personName`) */
async function loadNames(ctx: KanbanCtx, boardId: string): Promise<KanbanRuleNames> {
  const [columns, labels, fields, members] = await Promise.all([
    prisma.kanbanColumn.findMany({ where: { boardId, tenantId: ctx.tenantId }, select: { id: true, name: true } }),
    prisma.kanbanLabel.findMany({ where: { boardId, tenantId: ctx.tenantId }, select: { id: true, name: true } }),
    prisma.kanbanCustomField.findMany({ where: { boardId, tenantId: ctx.tenantId }, select: { id: true, name: true } }),
    prisma.membership.findMany({ where: { tenantId: ctx.tenantId }, select: { userId: true, user: { select: { name: true } } } }),
  ]);
  const dict = (rows: { id: string; name: string }[]) => Object.fromEntries(rows.map((r) => [r.id, r.name]));
  return {
    columns: dict(columns),
    labels: dict(labels),
    fields: dict(fields),
    users: Object.fromEntries(members.map((m) => [m.userId, personName(m.userId, m.user.name)])),
  };
}

// ═══════════════════════════ CRUD ═══════════════════════════

async function requireRule(ctx: KanbanCtx, ruleId: string): Promise<AutomationRule & { boardId: string }> {
  const row = await prisma.automationRule.findFirst({ where: { id: ruleId, tenantId: ctx.tenantId } });
  if (!row || !row.boardId) throw new KanbanNotFoundError("ไม่พบกฎอัตโนมัตินี้");
  return row as AutomationRule & { boardId: string };
}

const asJson = (v: unknown): Prisma.InputJsonValue => v as Prisma.InputJsonValue;

export async function createRule(ctx: KanbanCtx, actor: KanbanActor, raw: unknown): Promise<AutomationRule> {
  const input = parseRuleInput(raw);
  await assertRuleAdmin(ctx, actor, input.boardId);
  await assertRefsBelongToBoard(ctx, input);
  return prisma.automationRule.create({
    data: {
      tenantId: ctx.tenantId,
      systemId: ctx.systemId,
      boardId: input.boardId,
      name: input.name.trim(),
      kind: input.kind,
      // กฎที่ไม่ได้ผูก event (ปุ่ม/ตั้งเวลา/วันครบกำหนด) เก็บ "" — ช่องนี้ NOT NULL มาแต่เดิม
      event: input.kind === "RULE" ? (input.event ?? "") : "",
      conditions: asJson(input.conditions ?? []),
      actions: asJson(input.actions),
      scheduleCron: input.scheduleCron ?? null,
      dueOffsetDays: input.dueOffsetDays ?? null,
      // placeholder ของเอนจินเดิม (§4.5) — เอนจินบอร์ดอ่าน `actions` เท่านั้น
      actionType: "NOTIFY",
      actionConfig: {},
      enabled: true,
    },
  });
}

export async function updateRule(ctx: KanbanCtx, actor: KanbanActor, ruleId: string, patch: unknown): Promise<AutomationRule> {
  const current = await requireRule(ctx, ruleId);
  await assertRuleAdmin(ctx, actor, current.boardId);
  const p = (patch ?? {}) as Record<string, unknown>;
  // แก้บางส่วนได้ แต่ต้องผ่านด่านตรวจ **ทั้งใบ** เหมือนตอนสร้าง (กฎครึ่งใบที่ไม่ถูกต้องห้ามมีอยู่จริง)
  const merged = {
    boardId: current.boardId,
    name: typeof p.name === "string" ? p.name : current.name,
    kind: typeof p.kind === "string" ? p.kind : current.kind,
    event: "event" in p ? p.event : current.event || undefined,
    scheduleCron: "scheduleCron" in p ? p.scheduleCron : (current.scheduleCron ?? undefined),
    dueOffsetDays: "dueOffsetDays" in p ? p.dueOffsetDays : (current.dueOffsetDays ?? undefined),
    conditions: "conditions" in p ? p.conditions : readConditions(current.conditions),
    actions: "actions" in p ? p.actions : readActions(current.actions),
  };
  const input = parseRuleInput(merged);
  await assertRefsBelongToBoard(ctx, input);
  return prisma.automationRule.update({
    where: { id: current.id },
    data: {
      name: input.name.trim(),
      kind: input.kind,
      event: input.kind === "RULE" ? (input.event ?? "") : "",
      conditions: asJson(input.conditions ?? []),
      actions: asJson(input.actions),
      scheduleCron: input.scheduleCron ?? null,
      dueOffsetDays: input.dueOffsetDays ?? null,
    },
  });
}

export async function toggleRule(ctx: KanbanCtx, actor: KanbanActor, ruleId: string, enabled: boolean): Promise<AutomationRule> {
  const current = await requireRule(ctx, ruleId);
  await assertRuleAdmin(ctx, actor, current.boardId);
  return prisma.automationRule.update({ where: { id: current.id }, data: { enabled } });
}

/** ลบกฎถาวร — `AutomationRun` เก่ายังอยู่ (ประวัติว่าเคยมีอะไรเกิดขึ้นบนบอร์ดห้ามหายไปกับกฎ) */
export async function deleteRule(ctx: KanbanCtx, actor: KanbanActor, ruleId: string): Promise<void> {
  const current = await requireRule(ctx, ruleId);
  await assertRuleAdmin(ctx, actor, current.boardId);
  await prisma.automationRule.delete({ where: { id: current.id } });
}

/**
 * รายการกฎของบอร์ด (VIEWER+ อ่านได้ — เห็นว่าอะไรทำงานอยู่เบื้องหลังการ์ดของตัวเอง)
 * 🔴 URL เต็มเห็นเฉพาะคนที่จัดการกฎได้ (ด่านเดียวกับ `assertRuleAdmin`) · `hideWebhooks` = ผู้เรียกเป็นผู้ช่วย AI (ปิดบังแม้คนที่ถามเป็นผู้ดูแล)
 *   K3a เคยปิดทั้งรายการเพราะที่อยู่เว็บฮุครั่ว — ตัวปิดของฐานปิดที่ต้นเหตุแล้ว จึงกลับมาให้อ่านได้ (รวม main 25 ธ.ค.)
 */
export async function listRules(ctx: KanbanCtx, actor: KanbanActor, boardId: string, opts: { hideWebhooks?: boolean } = {}): Promise<KanbanRuleDto[]> {
  const { role } = await assertBoardRole({ ...ctx, actor }, boardId, "VIEWER");
  const [stored, names] = await Promise.all([
    prisma.automationRule.findMany({ where: { tenantId: ctx.tenantId, boardId }, orderBy: { createdAt: "asc" } }),
    loadNames(ctx, boardId),
  ]);
  // K4b R1: ข้อความของกฎมี `@[อีเมล](รหัส)` ได้ — แทนก่อนประกอบประโยค
  const rows = stored.map((r) => ({ ...r, name: commentText(r.name), conditions: commentTexts(r.conditions), actions: commentTexts(r.actions) }));
  const since = bkkMonthStart(new Date());
  const counts = await prisma.automationRun.groupBy({
    by: ["ruleId"],
    where: { tenantId: ctx.tenantId, boardId, createdAt: { gte: since } },
    _count: { _all: true },
  });
  const byRule = new Map(counts.map((c) => [c.ruleId, c._count._all]));
  const dtos = rows.map((r) => ({
    id: r.id,
    name: r.name,
    kind: (KANBAN_RULE_KINDS as readonly string[]).includes(r.kind) ? (r.kind as KanbanRuleKind) : "RULE",
    event: r.event || null,
    enabled: r.enabled,
    runsThisMonth: byRule.get(r.id) ?? 0,
    sentence: describeRule(r, names),
    conditions: readConditions(r.conditions),
    actions: readActions(r.actions),
    scheduleCron: r.scheduleCron,
    dueOffsetDays: r.dueOffsetDays,
  }));
  if (role === "ADMIN" && canManageAutomation(actor) && !opts.hideWebhooks) return dtos;
  return dtos.map((d, i) => maskRuleUrls(d, rows[i]?.actions));
}

/** บันทึกการทำงานล่าสุดของบอร์ด (ใหม่ก่อน) — ผู้ดูแลบอร์ดเท่านั้น (detail มี URL ปลายทาง/ข้อความระบบ) */
export async function listRuns(
  ctx: KanbanCtx,
  actor: KanbanActor,
  boardId: string,
  opts?: { take?: number },
): Promise<KanbanRuleRunDto[]> {
  await assertRuleAdmin(ctx, actor, boardId);
  const take = Math.min(Math.max(opts?.take ?? 50, 1), 200);
  const runs = await prisma.automationRun.findMany({
    where: { tenantId: ctx.tenantId, boardId },
    orderBy: { createdAt: "desc" },
    take,
  });
  return runDtos(ctx, runs);
}

/**
 * บันทึกการทำงานแบบแบ่งหน้า (K2a · REST/แอป) — ด่านสิทธิ์และรูปแถวเดียวกับ `listRuns` ของหน้าเว็บ
 * cursor = (เวลา, id) แบบเดียวกับประวัติกิจกรรม ⇒ หลายแถวในมิลลิวินาทีเดียวกันไม่ซ้ำ/ไม่ตกหล่นข้ามหน้า
 */
export async function listRunsPage(
  ctx: KanbanCtx,
  actor: KanbanActor,
  boardId: string,
  opts: { take?: number; cursor?: string | null } = {},
): Promise<{ items: KanbanRuleRunDto[]; nextCursor: string | null }> {
  await assertRuleAdmin(ctx, actor, boardId);
  const take = Math.min(Math.max(opts.take ?? 50, 1), 200);
  const rows = await prisma.automationRun.findMany({
    where: { tenantId: ctx.tenantId, boardId, ...olderThan(decodeCursor(opts.cursor)) },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: take + 1,
  });
  const runs = rows.slice(0, take);
  const last = runs[runs.length - 1];
  return {
    items: await runDtos(ctx, runs),
    nextCursor: rows.length > take && last ? encodeCursor({ at: last.createdAt, id: last.id }) : null,
  };
}

async function runDtos(ctx: KanbanCtx, runs: AutomationRun[]): Promise<KanbanRuleRunDto[]> {
  const ruleIds = [...new Set(runs.map((r) => r.ruleId))];
  const cardIds = [...new Set(runs.map((r) => r.cardId).filter((v): v is string => !!v))];
  const [rules, cardTitle] = await Promise.all([
    ruleIds.length ? prisma.automationRule.findMany({ where: { id: { in: ruleIds } }, select: { id: true, name: true } }) : [],
    visibleCardTitles(ctx, cardIds),
  ]);
  const ruleName = new Map(rules.map((r) => [r.id, r.name]));
  return runs.map((r) => ({
    id: r.id,
    ruleId: r.ruleId,
    ruleName: commentText(ruleName.get(r.ruleId) ?? "กฎที่ถูกลบไปแล้ว"),
    // M3.3 — enum AutomationRunStatus ได้ค่าเพิ่ม (WAITING/HOLDOUT/SKIPPED/CANCELLED ของ journey สมาชิก)
    //   แถวของบอร์ดงานมีแค่ OK/FAILED เสมอ (journey ไม่มี boardId) — แคบชนิดกลับเป็นสัญญาเดิมของ DTO
    status: r.status === "FAILED" ? "FAILED" : "OK",
    detail: r.detail,
    cardId: r.cardId,
    cardTitle: r.cardId ? (cardTitle.get(r.cardId) ?? null) : null,
    createdAt: r.createdAt,
    skippedSteps: r.detail?.includes(SKIPPED_TH) ?? false,
    morningNotice: morningNoticeOf(r),
  }));
}

/** โควตาของบอร์ดในเดือนไทยนี้ */
export async function usageThisMonth(ctx: KanbanCtx, boardId: string, now: Date = new Date()): Promise<{ used: number; limit: number }> {
  const used = await prisma.automationRun.count({
    where: { tenantId: ctx.tenantId, boardId, createdAt: { gte: bkkMonthStart(now) } },
  });
  return { used, limit: KANBAN_LIMITS.automationRunsPerMonth };
}

// ═══════════════════════════ การ์ดสำหรับประเมินเงื่อนไข ═══════════════════════════

type FieldValue = { text: string | null; number: number | null; date: Date | null; bool: boolean | null; option: string | null };

type RuleCard = {
  id: string;
  cardNo: number | null;
  title: string;
  boardId: string;
  columnId: string;
  dueAt: Date | null;
  completedAt: Date | null;
  sourceType: string;
  createdById: string | null;
  labelIds: string[];
  assigneeIds: string[];
  fields: Map<string, FieldValue>;
  /** ต้นฉบับ (ใบสะท้อน) */
  mirrorOfId: string | null;
  recurrenceKey: string | null;
  createdAt: Date;
};

const CARD_SELECT = {
  mirrorOfId: true,
  recurrenceKey: true,
  createdAt: true,
  id: true,
  cardNo: true,
  title: true,
  boardId: true,
  columnId: true,
  dueAt: true,
  completedAt: true,
  sourceType: true,
  createdById: true,
} as const;

type CardRow = Pick<RuleCard, "mirrorOfId" | "recurrenceKey" | "createdAt"> & {
  id: string;
  cardNo: number | null;
  title: string;
  boardId: string;
  columnId: string;
  dueAt: Date | null;
  completedAt: Date | null;
  sourceType: string;
  createdById: string | null;
};

async function hydrateCards(tenantId: string, rows: CardRow[]): Promise<RuleCard[]> {
  if (rows.length === 0) return [];
  const ids = rows.map((r) => r.id);
  const [labels, assignees, values] = await Promise.all([
    prisma.kanbanCardLabel.findMany({ where: { cardId: { in: ids }, tenantId }, select: { cardId: true, labelId: true } }),
    prisma.kanbanCardAssignee.findMany({ where: { cardId: { in: ids }, tenantId }, select: { cardId: true, userId: true } }),
    prisma.kanbanCustomFieldValue.findMany({ where: { cardId: { in: ids }, tenantId } }),
  ]);
  const group = (list: { cardId: string; value: string }[]): Map<string, string[]> => {
    const m = new Map<string, string[]>();
    for (const row of list) m.set(row.cardId, [...(m.get(row.cardId) ?? []), row.value]);
    return m;
  };
  const labelMap = group(labels.map((r) => ({ cardId: r.cardId, value: r.labelId })));
  const assigneeMap = group(assignees.map((r) => ({ cardId: r.cardId, value: r.userId })));
  const fieldMap = new Map<string, Map<string, FieldValue>>();
  for (const v of values) {
    const m = fieldMap.get(v.cardId) ?? new Map<string, FieldValue>();
    m.set(v.fieldId, {
      text: v.valueText,
      number: v.valueNumber === null ? null : Number(v.valueNumber),
      date: v.valueDate,
      bool: v.valueBool,
      option: v.valueOption,
    });
    fieldMap.set(v.cardId, m);
  }
  return rows.map((r) => ({
    ...r,
    labelIds: labelMap.get(r.id) ?? [],
    assigneeIds: assigneeMap.get(r.id) ?? [],
    fields: fieldMap.get(r.id) ?? new Map<string, FieldValue>(),
  }));
}

async function loadRuleCard(tenantId: string, cardId: string): Promise<RuleCard | null> {
  const row = await prisma.kanbanCard.findFirst({ where: { id: cardId, tenantId, status: "ACTIVE" }, select: CARD_SELECT });
  if (!row) return null;
  const [card] = await hydrateCards(tenantId, [row]);
  return card ?? null;
}

function fieldMatches(fv: FieldValue | undefined, op: string, want: string | number | boolean): boolean {
  if (!fv) return false;
  const actual: string | number | boolean | null =
    fv.number !== null ? fv.number : fv.bool !== null ? fv.bool : (fv.option ?? fv.text ?? (fv.date ? fv.date.toISOString() : null));
  if (actual === null) return false;
  if (op === "contains") return String(actual).includes(String(want));
  if (op === "eq") return String(actual) === String(want);
  if (op === "neq") return String(actual) !== String(want);
  const a = Number(actual);
  const b = Number(want);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return false;
  return op === "gt" ? a > b : a < b;
}

/** เงื่อนไขทั้งชุดเป็น AND — ชุดว่าง = ตรงเสมอ */
export function matchesConditions(card: RuleCard, conditions: KanbanRuleCondition[], now: Date): boolean {
  for (const c of conditions) {
    switch (c.field) {
      case "column":
        if ((card.columnId === c.value) !== (c.op === "is")) return false;
        break;
      case "label":
        if (card.labelIds.includes(c.value) !== (c.op === "has")) return false;
        break;
      case "assignee":
        if (c.op === "is_empty") {
          if (card.assigneeIds.length > 0) return false;
        } else if (!c.value || !card.assigneeIds.includes(c.value)) return false;
        break;
      case "due":
        if (c.op === "none") {
          if (card.dueAt) return false;
        } else if (c.op === "overdue") {
          if (!card.dueAt || card.dueAt.getTime() >= now.getTime() || card.completedAt) return false;
        } else if (!card.dueAt || card.dueAt.getTime() > now.getTime() + (c.value ?? 0) * DAY_MS) return false;
        break;
      case "source":
        if (card.sourceType !== c.value) return false;
        break;
      case "custom_field":
        if (!fieldMatches(card.fields.get(c.value.fieldId), c.op, c.value.value)) return false;
        break;
    }
  }
  return true;
}

// ═══════════════════════════ ลงมือทำ (actions) ═══════════════════════════

/**
 * ผู้เรียกที่ "ไม่ใช่คน" ของกฎอัตโนมัติ — ดูหัวไฟล์ว่าทำไมถึงใช้ `apiRole`
 * `userId` ว่างโดยตั้งใจ: ไม่มีคนไหนเป็นเจ้าของการกระทำนี้ (ประวัติจึงขึ้นว่าระบบทำ)
 */
const SYSTEM_ACTOR: KanbanActor = { userId: "", role: "OWNER", unitAccess: ["*"], permissions: {}, apiRole: "ADMIN" };

export type AutomationDepsK = { post?: (url: string, body: unknown) => Promise<void> };

// C5.4 (L4-M2): ยิงผ่าน `outboundFetch` ตัวเดียวของแพลตฟอร์ม (ตรวจปลายทาง · ตรึง IP ตอนต่อ · ไม่ตาม 3xx)
async function postWebhook(url: string, body: unknown): Promise<void> {
  const res = await outboundFetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), timeoutMs: 5000, maxBytes: 65_536 });
  if (redirectWarning(res.status)) return; // C5.4 รอบ 2: 3xx = ส่งถึงแล้ว (ไม่ตาม · ไม่ลองซ้ำ)
  if (!res.ok) throw new Error(`ปลายทางตอบรหัส ${res.status}`);
}

type RunScope = {
  tenantId: string;
  systemId: string;
  boardId: string;
  boardName: string;
  ruleId: string;
  ruleName: string;
  /** null = กฎทำเอง (ประวัติขึ้นว่าระบบทำ) · มีค่า = คนกดปุ่ม */
  actorUserId: string | null;
  actor: KanbanActor;
  /** มีค่า = กฎทำงานในรอบกลางคืน ขั้นแจ้งเตือนรอถึงเวลานี้ (K3y · K4a) */
  morningAt?: Date;
  /** วันครบกำหนด (ไทย) ที่ทำให้กฎนี้ทำงาน — คนเลื่อนไปวันอื่นก่อนเช้า = ไม่แจ้ง (K4a · เฉพาะกฎเลยกำหนด/วันครบกำหนด) */
  dueDay?: string;
};

function scopeCtx(scope: RunScope): KanbanCtx {
  return {
    tenantId: scope.tenantId,
    systemId: scope.systemId,
    actorUserId: scope.actorUserId,
    actor: scope.actor,
    automation: { ruleId: scope.ruleId },
    ...(scope.morningAt ? { atBirth: scope.morningAt } : {}),
  };
}

const CARD_TITLE_VAR = "{ชื่อการ์ด}";
/** แทนค่าตัวแปรในข้อความแจ้งเตือน/ความเห็น */
async function fillTemplate(text: string, scope: RunScope, card: RuleCard | null): Promise<string> {
  if (!card) return text.replaceAll("{บอร์ด}", scope.boardName);
  const col = await prisma.kanbanColumn.findFirst({ where: { id: card.columnId }, select: { name: true } });
  return text
    .replaceAll(CARD_TITLE_VAR, card.title)
    .replaceAll("{บอร์ด}", scope.boardName)
    .replaceAll("{คอลัมน์}", col?.name ?? "")
    .replaceAll("{เลขการ์ด}", card.cardNo === null ? "" : `#${card.cardNo}`);
}

async function boardAdminUserIds(scope: RunScope): Promise<string[]> {
  const [members, owners] = await Promise.all([
    prisma.kanbanBoardMember.findMany({ where: { boardId: scope.boardId, tenantId: scope.tenantId, role: "ADMIN" }, select: { userId: true } }),
    prisma.membership.findMany({ where: { tenantId: scope.tenantId, role: "OWNER", acceptedAt: { not: null } }, select: { userId: true } }),
  ]);
  return [...new Set([...members.map((m) => m.userId), ...owners.map((m) => m.userId)])];
}

/** ผู้รับของขั้นแจ้งเตือนตามที่กฎตั้งไว้ (ยังไม่ดูว่าใครเปิดบอร์ดได้) */
async function noticeTargets(to: z.infer<typeof NotifyTargetSchema>, scope: RunScope, card: RuleCard | null): Promise<string[]> {
  if (Array.isArray(to)) return to;
  if (to === "admins") return boardAdminUserIds(scope);
  if (to === "creator") return card?.createdById ? [card.createdById] : [];
  return card?.assigneeIds ?? [];
}

/**
 * หัวข้อ เนื้อความ และลิงก์ของใบจากกฎ — รูปเดียวกันทั้งที่ส่งทันทีและที่รอเช้า
 * การ์ดงานบุคคล: `{ชื่อการ์ด}` เป็นคำกลางทุกเหตุ ทุกเวลา (K4a · มติ 1 ม.ค.) — ใบไปถึงจอล็อกและอีเมล · ความเห็นของกฎอยู่บนการ์ดเองจึงคงชื่อ · ข้อความที่ร้านพิมพ์เองไม่แตะ
 */
async function noticeSlip(text: string, scope: RunScope, card: RuleCard | null): Promise<{ title: string; body: string; data?: Record<string, string> }> {
  const hr = card && text.includes(CARD_TITLE_VAR) && (await hrCardsOrAll(scope.tenantId, [card.id])).has(card.id);
  const message = await fillTemplate(text, scope, hr ? { ...card, title: HR_CARD_NOTICE_TH } : card);
  if (!card) return { title: scope.ruleName, body: message };
  return { title: scope.ruleName, body: `${message} · ดูงาน ${cardLink(scope.systemId, scope.boardId, card.id)}`, data: { cardId: card.id, boardId: scope.boardId, systemId: scope.systemId } };
}

/** เจ้าของร้าน (ใช้เป็นผู้ยื่นคำขออนุมัติ/ผู้เขียนความเห็นเมื่อไม่รู้ว่าใครสร้างการ์ด) */
async function fallbackOwnerId(tenantId: string): Promise<string | null> {
  const m = await prisma.membership.findFirst({ where: { tenantId, role: "OWNER", acceptedAt: { not: null } }, select: { userId: true }, orderBy: { createdAt: "asc" } });
  return m?.userId ?? null;
}

/**
 * เขียนความเห็นในนามของกฎ
 * 🔴 ทำไมไม่เรียก `comments.addComment`: `KanbanComment.authorUserId` เป็น NOT NULL และตัวนั้นบังคับว่า
 *    ผู้เขียนต้องเป็นคนที่ล็อกอินอยู่ (EDITOR ของบอร์ด) — กฎอัตโนมัติไม่มีคน ⇒ เขียนแถวตรงที่นี่
 *    โดยลงชื่อผู้สร้างการ์ด (ตกไปที่เจ้าของร้าน) และบันทึกประวัติเป็น "ระบบทำ" + `data.automation`
 *    (ไม่ยิง outbox `kanban.comment.added` โดยตั้งใจ — ไม่งั้นกฎที่ฟัง "มีความเห็นใหม่" จะวนใส่ตัวเอง)
 */
async function writeAutomationComment(scope: RunScope, card: RuleCard, body: string): Promise<void> {
  const authorUserId = scope.actorUserId ?? card.createdById ?? (await fallbackOwnerId(scope.tenantId));
  if (!authorUserId) throw new Error("ร้านนี้ยังไม่มีเจ้าของที่จะลงชื่อความเห็นอัตโนมัติได้");
  await prisma.$transaction(async (tx) => {
    // K2.12: ลงชื่อว่ากฎเขียนความเห็นนี้ (ไม่ใช่คน) — `authorUserId` ยังเก็บไว้เป็นผู้รับผิดชอบ audit เดิม
    // (ผู้สร้างการ์ด/เจ้าของร้าน) แต่จอต้องแสดงชิป "โดยกฎอัตโนมัติ" แทนชื่อคนเมื่อฟิลด์นี้ไม่ null
    const row = await tx.kanbanComment.create({
      data: { tenantId: scope.tenantId, cardId: card.id, authorUserId, body, mentions: [], automationRuleId: scope.ruleId },
    });
    await logActivity(tx, {
      tenantId: scope.tenantId,
      boardId: scope.boardId,
      cardId: card.id,
      actorUserId: scope.actorUserId,
      type: "COMMENT_ADDED",
      data: { commentId: row.id },
      automation: { ruleId: scope.ruleId },
    });
  });
}

async function firstActiveColumnId(tenantId: string, systemId: string, boardId: string): Promise<string | null> {
  const col = await prisma.kanbanColumn.findFirst({
    where: { boardId, tenantId, systemId, status: "ACTIVE" },
    orderBy: [{ position: { sort: "asc", nulls: "first" } }, { sortOrder: "asc" }, { createdAt: "asc" }],
    select: { id: true },
  });
  return col?.id ?? null;
}

/**
 * ขั้นแจ้งเตือนที่ไม่มีใครรับใบได้ ไม่ใช่ความผิดพลาด (K3l) — ข้ามขั้นนี้ ทำขั้นถัดไป เหตุลงประวัติ
 * 🔴 ห้ามใช้กับขั้นที่ข้ามแล้วงานหาย: "สร้างการ์ด" ที่สร้างไม่ได้ = ล้มเสมอ (K3n G2 · `usableTarget`)
 */
class StepSkipped extends Error {}

/** คำที่บอกว่ารอบนั้นมีขั้นถูกข้าม (`AutomationRun.detail`) — ตารางไม่มีสถานะแยก จึงอ่านจากคำนี้ */
const SKIPPED_TH = "ข้ามการกระทำที่ ";
/** ส่วนของ `detail` ที่เล่าว่าขั้นแจ้งเตือนถูกส่ง/ข้าม/เลื่อนไปเช้า (`executeActions` `heldText` `sendMorningRun`) */
const NOTICE_PARTS_TH = [SKIPPED_TH, "ส่งการกระทำที่ ", "เลื่อนการกระทำที่ "];
/**
 * `detail` ที่ไม่บอกว่าใบแจ้งไปถึงใครไหม (K4b R1) — ข้าม/ไม่ส่ง = ผู้รับเปิดบอร์ดไม่ได้ จึงบอกได้ทีละคนว่าใครอยู่ในบอร์ด
 * ท่อนสุดท้ายอาจถูกตัดกลางคำที่ 500 ตัว ⇒ ท่อนที่เป็นแค่ต้นของคำเหล่านี้ก็ตัดด้วย
 */
export const withoutNotices = (detail: string): string =>
  detail
    .split(" · ")
    .filter((part) => !NOTICE_PARTS_TH.some((p) => part.startsWith(p) || p.startsWith(part)))
    .join(" · ")
    .replace(/ ·?$/, "");
const NOTHING_DONE_TH = " · ยังไม่ได้ทำขั้นใดของกฎนี้";

/** ลงมือทำ 1 การกระทำ — ล้มแล้ว throw ข้อความไทย (ผู้เรียกจับไปเขียน AutomationRun FAILED) */
async function runAction(action: KanbanRuleAction, scope: RunScope, card: RuleCard | null, deps?: AutomationDepsK): Promise<void> {
  const ctx = scopeCtx(scope);
  const needCard = (): RuleCard => {
    if (!card) throw new Error("การกระทำนี้ต้องทำกับการ์ด แต่กฎนี้ไม่ได้ผูกกับการ์ดใบไหน");
    return card;
  };

  switch (action.type) {
    case "move_column": {
      const c = needCard();
      const res = await moveCard(ctx, { cardId: c.id, toColumnId: action.params.columnId });
      if (!res.ok) throw new Error(res.message);
      return;
    }
    case "add_label": {
      const c = needCard();
      if (c.labelIds.includes(action.params.labelId)) return;
      await setCardLabels(ctx, c.id, [...c.labelIds, action.params.labelId]);
      c.labelIds = [...c.labelIds, action.params.labelId];
      return;
    }
    case "remove_label": {
      const c = needCard();
      if (!c.labelIds.includes(action.params.labelId)) return;
      const next = c.labelIds.filter((id) => id !== action.params.labelId);
      await setCardLabels(ctx, c.id, next);
      c.labelIds = next;
      return;
    }
    case "assign": {
      const c = needCard();
      if (c.assigneeIds.includes(action.params.userId)) return;
      const next = [...c.assigneeIds, action.params.userId];
      // notify:false — กฎมีการกระทำ `notify` ของตัวเองให้ผู้ตั้งกฎเลือกข้อความเอง (ดู cards.ts)
      // ใบสะท้อน: คนจริงอยู่ที่ต้นฉบับ และ `c.assigneeIds` ของแถวนี้ว่างเสมอ — ตั้งทั้งชุดจากค่านี้ = คนเดิมของต้นฉบับหาย (K3y R1)
      if (c.mirrorOfId) await changeCardAssignees(ctx, c.id, { add: [action.params.userId] }, { notify: false });
      else await setCardAssignees(ctx, c.id, next, { notify: false });
      c.assigneeIds = next;
      return;
    }
    case "unassign_all": {
      const c = needCard();
      // ใบสะท้อนอ่านคนได้ว่างเสมอ จึงไม่รู้ว่าต้นฉบับมีใครไหม — ต้องสั่งปลดจริง ไม่งั้น "ปลดทุกคน → มอบ B" เหลือคนเดิม + B (K3y R2)
      if (!c.mirrorOfId && c.assigneeIds.length === 0) return;
      await setCardAssignees(ctx, c.id, [], { notify: false });
      c.assigneeIds = [];
      return;
    }
    case "set_due": {
      const c = needCard();
      const base = action.params.keepTime && c.dueAt ? c.dueAt : new Date();
      const dueAt = new Date(base.getTime() + action.params.offsetDays * DAY_MS);
      await updateCardFields(ctx, c.id, { dueAt });
      c.dueAt = dueAt;
      return;
    }
    case "add_checklist": {
      const c = needCard();
      if (action.params.templateId) {
        const tpl = await prisma.kanbanCardTemplate.findFirst({
          where: { id: action.params.templateId, tenantId: scope.tenantId, boardId: scope.boardId },
          select: { checklists: true },
        });
        if (!tpl) throw new Error("ไม่พบเทมเพลตการ์ดที่กฎนี้อ้างถึงในบอร์ดนี้");
        const groups = Array.isArray(tpl.checklists) ? tpl.checklists : [];
        for (const g of groups) {
          const group = g as { title?: unknown; items?: unknown };
          const title = typeof group.title === "string" && group.title.trim() ? group.title : "ขั้นตอนงาน";
          const list = await createChecklist(ctx, c.id, title);
          const items = Array.isArray(group.items) ? group.items : [];
          for (const it of items) {
            const text = typeof it === "string" ? it : typeof (it as { text?: unknown })?.text === "string" ? String((it as { text: string }).text) : "";
            if (text.trim()) await addChecklistItem(ctx, list.id, text);
          }
        }
        return;
      }
      const list = await createChecklist(ctx, c.id, action.params.title ?? "ขั้นตอนงาน");
      for (const text of action.params.items ?? []) await addChecklistItem(ctx, list.id, text);
      return;
    }
    case "archive": {
      const c = needCard();
      await archiveCard(ctx, c.id);
      return;
    }
    case "comment": {
      const c = needCard();
      await writeAutomationComment(scope, c, await fillTemplate(action.params.text, scope, c));
      return;
    }
    case "notify": {
      if (action.params.to === "assignees" || action.params.to === "creator") needCard();
      let recipients = await noticeTargets(action.params.to, scope, card);
      if (recipients.length === 0) return;
      // K3l (L5): ใบมีชื่อการ์ด/บอร์ดและลิงก์ ⇒ ถึงเฉพาะคนที่เปิดบอร์ดของกฎได้ตอนนี้ (รวมคนที่ร้านเลือกชื่อไว้เอง)
      recipients = await whoSeesBoard(scope.tenantId, scope.boardId, recipients);
      if (recipients.length === 0) throw new StepSkipped("ไม่มีผู้รับที่เปิดบอร์ดนี้ได้");
      const slip = await noticeSlip(action.params.message, scope, card);
      // K3.9 — กฎเดียวแจ้งหลายคน (ผู้ดูแลบอร์ด/ผู้รับผิดชอบ) ⇒ push รอบเดียว ไม่ใช่ต่อคน
      await notifyKanbanUsers({
        tenantId: scope.tenantId,
        systemId: scope.systemId,
        recipientUserIds: recipients,
        ...slip,
        // คงพฤติกรรมเดิมของกฎ: เขียนใบแจ้งไม่ได้ = การรันกฎรอบนี้ถือว่าล้ม (ผู้ตั้งกฎต้องเห็นในบันทึกการรัน)
        strict: true,
      });
      return;
    }
    case "open_approval": {
      const c = needCard();
      const requestedById = c.createdById ?? (await fallbackOwnerId(scope.tenantId));
      if (!requestedById) throw new Error("ร้านนี้ยังไม่มีผู้ยื่นคำขออนุมัติที่ใช้ได้");
      const res = await submitForApproval(
        { tenantId: scope.tenantId },
        {
          entityType: "kanban.card",
          entityId: c.id,
          systemId: scope.systemId,
          amountSatang: action.params?.amountSatang ?? null,
          requestedById,
        },
      );
      if ("requestId" in res) {
        await writeAutomationComment(scope, c, `รออนุมัติ · ดูคำขอ /app/approvals?id=${res.requestId}`);
      }
      return;
    }
    case "create_card": {
      const columnId = usableTarget(await readTarget(scope, action.params));
      const created = await createCard({
        tenantId: scope.tenantId,
        systemId: scope.systemId,
        columnId,
        title: await fillTemplate(action.params.title, scope, card),
        assigneeUserId: action.params.assigneeUserId ?? null,
        sourceType: "AUTOMATION",
        sourceId: scope.ruleId,
        copiedFromCardId: card && action.params.title.includes(CARD_TITLE_VAR) ? card.id : null,
        createdById: scope.actorUserId,
        ...(scope.morningAt ? { noticesWaitUntil: scope.morningAt } : {}),
      });
      if (!created) throw new Error("สร้างการ์ดในบอร์ดปลายทางไม่สำเร็จ (คอลัมน์ถูกเก็บเข้าคลังแล้ว)");
      return;
    }
    case "webhook": {
      // 🔴 AUDIT M1 (ขยายจากรอบแก้ S4): ปลายทางของกฎอัตโนมัติก็มาจากผู้ใช้เหมือน webhook ของร้าน
      //    ⇒ ผ่านด่านเดียวกัน (`webhookTargetProblem` — บล็อก loopback/เครือข่ายภายใน/metadata ·
      //    ช่องทดสอบ `WEBHOOK_ALLOW_PRIVATE=1` + APP_ENV ≠ production) · โยนเป็นความล้มเหลวของ
      //    "การกระทำที่ k" ตามกติกา D21 ⇒ ขึ้น AutomationRun FAILED พร้อมเหตุผลไทยให้เจ้าของกฎเห็น
      //    C5.4 (L4-M2): ด่านตอนบันทึก/ก่อนยิง — ตัวส่งจริงผ่าน outboundFetch (ตรวจซ้ำตอนต่อ + ตรึง IP + ไม่ตาม 3xx)
      const unsafe = await webhookSaveProblem(action.params.url);
      if (unsafe) throw new Error(unsafe);
      const post = deps?.post ?? postWebhook;
      await post(action.params.url, {
        event: "kanban.automation",
        rule: { id: scope.ruleId, name: scope.ruleName },
        card: card ? { id: card.id, cardNo: card.cardNo, boardId: scope.boardId } : null,
      });
      return;
    }
  }
}

/**
 * คอลัมน์ปลายทางของ "สร้างการ์ด" — ใช้ไม่ได้ = โยนเหตุภาษาคน (K3n G2: ไม่มีการข้ามอีก — ใบใหม่ไม่เกิดต้องขึ้นว่าล้ม)
 * 🔴 ข้อความห้ามมีชื่อบอร์ดปลายทาง: ผู้ดูแลบอร์ดของกฎอาจมองไม่เห็นบอร์ดนั้น
 */
function usableTarget(t: CardTarget): string {
  if (t.board && t.board.status !== "ACTIVE") throw new Error("บอร์ดปลายทางอยู่ในคลัง — กู้บอร์ดหรือแก้กฎ แล้วครั้งต่อไปจะสร้างการ์ดให้");
  if (t.named) {
    if (!t.column) throw new Error("ไม่พบคอลัมน์ปลายทาง — แก้กฎให้ชี้คอลัมน์ที่ใช้งานอยู่");
    if (t.column.status !== "ACTIVE") throw new Error("คอลัมน์ปลายทางอยู่ในคลัง — กู้คอลัมน์หรือแก้กฎ แล้วครั้งต่อไปจะสร้างการ์ดให้");
  }
  if (!t.column) throw new Error("บอร์ดปลายทางไม่มีคอลัมน์ที่ใช้งานได้");
  return t.column.id;
}

type CardTarget = { board: { status: string } | null; /** กฎระบุคอลัมน์ไว้ (ไม่ใช่ = คอลัมน์แรกที่ใช้งาน) */ named: boolean; column: { id: string; status: string } | null };

/** อ่านปลายทางจากฐานอย่างเดียว ไม่ตัดสิน — error จากตัวนี้เป็นของดิบเสมอ ส่วน error จาก `usableTarget` เป็นข้อความของเราเสมอ (K3p L3) */
async function readTarget(scope: RunScope, to: { boardId: string; columnId?: string | null }): Promise<CardTarget> {
  const at = { tenantId: scope.tenantId, systemId: scope.systemId };
  const board = await prisma.kanbanBoard.findFirst({ where: { id: to.boardId, ...at }, select: { status: true } });
  if (to.columnId) {
    const column = await prisma.kanbanColumn.findFirst({ where: { id: to.columnId, boardId: to.boardId, ...at }, select: { id: true, status: true } });
    return { board, named: true, column };
  }
  const first = await firstActiveColumnId(scope.tenantId, scope.systemId, to.boardId);
  return { board, named: false, column: first ? { id: first, status: "ACTIVE" } : null };
}

const STEP_BROKE_TH = "ระบบขัดข้องระหว่างทำขั้นนี้ — ตรวจงานก่อนสั่งซ้ำ";
/** ตัวกวาดหมดเวลากลางกฎ (K3u) · แอปแสดงเหตุเฉพาะข้อความไทยล้วนไม่เกิน 140 ตัว */
const CUT_TH = "ระบบหมดเวลาของรอบนี้ก่อนถึงขั้นนี้ ขั้นนี้และขั้นถัดไปไม่ได้ทำ และจะไม่ทำย้อนหลัง";
/** แถวที่เขียนไว้ตอนพัก (K3u R1) — ระบบถูกตัดหลังจากนี้แถวจะค้าง จึงห้ามบอกว่าขั้นไหนทำหรือไม่ได้ทำ */
const PARKED_TH = "พักอยู่ก่อนขั้นนี้ ระบบจะทำต่อเอง ถ้าค้างอย่างนี้ ขั้นที่เหลืออาจทำไปแล้วบางส่วน ตรวจงานก่อนทำเอง";
const HOOK_BROKE_TH = "ติดต่อปลายทางไม่สำเร็จ หรือปลายทางไม่ตอบในเวลาที่กำหนด";

/**
 * เหตุที่ขั้นล้ม เฉพาะที่เป็นข้อความของเราเอง — `null` = error ของระบบ (ฐาน/เครือข่าย/โค้ดพัง) ซึ่งอาจมีชื่อตาราง ค่า หรือชื่อการ์ด (K3r)
 * ดูที่**ชนิด**ก่อน: ชนิดของโมดูล/ด่านปลายทาง หรือ `Error` เปล่าที่โมดูลของเราโยน · Prisma, TypeError, DOMException ฯลฯ มีชนิดของตัวเอง = ไม่ผ่านแม้มีคำไทยปน
 * แล้วจึงดูรูป: ขึ้นต้นด้วยอักษรไทย บรรทัดเดียว ไม่มี backtick (`Error` เปล่าจากไลบรารีขึ้นต้นด้วยอังกฤษ)
 */
function ownReason(e: unknown): string | null {
  if (!(e instanceof Error)) return null;
  const ours = Object.getPrototypeOf(e) === Error.prototype || e instanceof KanbanNotFoundError || e instanceof KanbanForbiddenError || e instanceof KanbanBoardArchivedError || e instanceof OutboundBlockedError;
  return ours && isSafeUserMessage(e.message) && /^[฀-๿]/.test(e.message) && !/[\r\n`]/.test(e.message) ? e.message : null;
}

/**
 * อ่านค่าของการ์ดใหม่ก่อนขั้นที่ใช้ค่านั้น (K3u R1 ตัวกวาด · K3y ปุ่มและเหตุการณ์สดด้วย): ป้าย · ผู้รับ · กำหนดส่งของ "เลื่อนวันแบบคงเวลา" · ชื่อในข้อความ
 * ขั้นพวกนี้เขียนทั้งชุดจากค่าที่อ่านไว้ก่อนเริ่ม แต่กฎอาจพักหรือรอเว็บฮุค ของที่คนแก้ระหว่างนั้นจะหาย · หนึ่งคิวรีต่อขั้น ขั้นที่ไม่ใช้ค่าพวกนี้ไม่อ่าน
 * 🔴 ใบสะท้อนไม่อ่าน: คน/ป้าย/กำหนดส่งเขียนที่ต้นฉบับ แถวของใบสะท้อนว่างเสมอ — อ่านแล้ว "มอบ A → มอบ B" จะเหลือ B คนเดียว
 * คอลัมน์ไม่อ่าน: `{คอลัมน์}` หลังขั้นย้ายยังเป็นคอลัมน์ตอนเริ่มเหมือนเดิม
 */
async function rereadCard(action: KanbanRuleAction, tenantId: string, card: RuleCard): Promise<void> {
  if (card.mirrorOfId) return;
  const where = { cardId: card.id, tenantId };
  if (action.type === "add_label" || action.type === "remove_label") {
    card.labelIds = (await prisma.kanbanCardLabel.findMany({ where, select: { labelId: true } })).map((r) => r.labelId);
  } else if (action.type === "assign" || action.type === "unassign_all" || (action.type === "notify" && action.params.to === "assignees")) {
    // คนหลักก่อนเสมอ: ขั้นมอบเขียนทั้งชุดและให้คนแรกเป็นคนหลัก (K3y R2 · ใบลูกงานซ้ำทุกคนถูกมอบเวลาเดียวกัน เรียงตามเวลาอย่างเดียวจึงได้คนอื่น)
    const rows = await prisma.kanbanCardAssignee.findMany({ where, orderBy: [{ assignedAt: "asc" }, { userId: "asc" }], select: { userId: true, card: { select: { assigneeUserId: true } } } });
    card.assigneeIds = [...rows.filter((r) => r.userId === r.card.assigneeUserId), ...rows.filter((r) => r.userId !== r.card.assigneeUserId)].map((r) => r.userId);
  }
  const text = action.type === "notify" ? action.params.message : action.type === "comment" ? action.params.text : action.type === "create_card" ? action.params.title : "";
  if (text.includes(CARD_TITLE_VAR) || (action.type === "set_due" && action.params.keepTime)) {
    const now = await prisma.kanbanCard.findFirst({ where: { id: card.id, tenantId }, select: { title: true, dueAt: true } });
    if (now) Object.assign(card, action.type === "set_due" ? { dueAt: now.dueAt } : { title: now.title });
  }
}

/**
 * หนึ่งการทำงานของกฎที่ **ตัวกวาด** ทำ (K3u) — ปุ่มและเหตุการณ์สดไม่ส่งตัวนี้ จึงทำรวดเดียวจนจบเหมือนเดิม
 * `check` ถูกถามก่อนทุกขั้นยกเว้นขั้นแรก: `wait` = หมดคิวของร้าน (ทำขั้นที่ `next` ต่อเมื่อถึงคิวอีก) · `stop` = หมดเวลาแข็งของรอบ (ขั้นที่เหลือไม่ทำ)
 * `hook` = ขั้นที่จะทำเป็นเว็บฮุค ซึ่งไม่มีสิทธิ์ใช้ช่วงผ่อน (`RULE_LIMITS.grace`)
 */
type Pace = {
  next: number;
  skipped: SkippedStep[];
  /** ขั้นแจ้งเตือนที่จองไว้ก่อนพัก (K4a) */
  held: HeldStep[];
  /** แถวประวัติที่เขียนไว้ตอนพัก — ระบบถูกตัดระหว่างพัก กวาดซ้ำต้องเห็นว่ากฎนี้ลงมือไปแล้ว */
  runId?: string;
  check: (hook: boolean) => "go" | "wait" | "stop";
};

/**
 * ลงมือทำทั้งชุดตามลำดับ + บันทึก `AutomationRun` 1 แถวต่อการทำงาน 1 ครั้ง · `skipped` = ขั้นแจ้งเตือนที่ไม่มีผู้รับ (`StepSkipped`) ไม่ทำให้รอบล้ม
 * 🔴 D21: การกระทำที่ k ล้ม = **หยุด** (ไม่ทำที่เหลือ · ไม่ลองใหม่อัตโนมัติ) แล้วบันทึก FAILED
 * 🔴 K3n G2: ปลายทางของ "สร้างการ์ด" ทุกขั้นถูกตรวจ **ก่อนขั้นแรก** — ใช้ไม่ได้แม้ขั้นเดียว = ไม่ทำขั้นใดเลย (ใบเดิมถูกเก็บ/ปิดไปก่อนทั้งที่ใบใหม่ไม่เกิด = งานหายจากทั้งสองบอร์ด)
 */
async function executeActions(
  scope: RunScope,
  actions: KanbanRuleAction[],
  card: RuleCard | null,
  deps?: AutomationDepsK,
  detailPrefix?: string,
  pace?: Pace,
): Promise<{ status: "OK" | "FAILED"; skipped: SkippedStep[]; detail: string | null; /** พักหรือถูกหยุดก่อนครบทุกขั้น (มีเฉพาะเมื่อส่ง `pace`) */ halt?: "wait" | "stop" }> {
  const prefix = detailPrefix ? `${detailPrefix} · ` : "";
  const skipped: SkippedStep[] = pace?.skipped ?? [];
  /** แถวประวัติของครั้งนี้ — ตัวกวาดเก็บข้ามการพักใน `pace` · กฎอื่นมีเมื่อจองขั้นที่รอเช้าไว้แล้ว */
  const book: { runId?: string } = pace ?? {};
  /** ขั้นแจ้งเตือนที่รอเช้า (K3y) */
  const held: HeldStep[] = pace?.held ?? [];
  /** ช่องของแถวประวัติที่ตัวส่งตอนเช้าอ่าน · `done` = กฎทำจบแล้ว (ยังไม่จบ = ตัวส่งรอก่อน) */
  const holding = (steps: HeldStep[], base: string, done: boolean) => ({
    detail: joinDetail(base, heldText(steps)),
    scheduledAt: scope.morningAt!,
    payload: { morningNotice: { at: scope.morningAt!.toISOString(), steps, base, done, rule: ruleShape(actions), ...(scope.dueDay ? { dueDay: scope.dueDay } : {}) } satisfies MorningPayload },
  });
  const record = async (status: "OK" | "FAILED", detail: string | null, parked = false): Promise<void> => {
    const data = { status, ...(held.length > 0 ? holding(held, detail ?? "", !parked) : { detail }) };
    const write = async (): Promise<void> => {
      if (book.runId) {
        await prisma.automationRun.updateMany({ where: { id: book.runId, tenantId: scope.tenantId }, data });
        return;
      }
      const row = await prisma.automationRun.create({ data: { tenantId: scope.tenantId, ruleId: scope.ruleId, ...data, boardId: scope.boardId, cardId: card?.id ?? null } });
      book.runId = row.id;
    };
    try {
      // แก้แถวเดิมลองซ้ำได้ครั้งเดียว (K3u R1) · การสร้างไม่ลองซ้ำ: ครั้งแรกอาจเขียนไปแล้วแต่คำตอบหาย = สองแถว
      await (book.runId ? write().catch(write) : write());
    } catch (e) {
      // เขียนประวัติไม่ได้ ไม่ทำให้กฎล้ม
      if (pace || held.length > 0) await logOps("WARN", "kanban.automation", "เขียนประวัติของกฎไม่ได้ — ประวัติอาจไม่ตรงกับที่ทำจริง", { tenantId: scope.tenantId, detail: `rule ${scope.ruleId} · card ${card?.id ?? "-"} · ${status} · ${errKind(e)}` });
    }
  };
  /** จองขั้นแจ้งเตือนไว้ให้ตัวส่งตอนเช้า — เขียนลงฐานก่อนทำขั้นถัดไป ระบบถูกตัดกลางทางใบก็ไม่หาย · เขียนไม่ได้ = ขั้นนี้ล้ม (เท่ากับเขียนใบไม่ได้) · `false` = ไม่มีผู้รับอยู่แล้ว ทำตามทางเดิม */
  const holdNotice = async (step: number, action: Extract<KanbanRuleAction, { type: "notify" }>, card: RuleCard): Promise<boolean> => {
    if ((await noticeTargets(action.params.to, scope, card)).length === 0) return false;
    const steps = [...held, { step, ...(action.params.to === "assignees" ? { userIds: card.assigneeIds } : {}) }];
    const data = { status: "FAILED" as const, ...holding(steps, joinDetail(detailPrefix ?? "", HOLDING_TH), false) }; // หัว `due:<วัน>` ต้องอยู่ตั้งแต่แถวแรก — ถูกตัดกลางกฎแล้วกวาดซ้ำ จะได้ไม่ทำกฎนี้อีก (K4a)
    if (book.runId) await prisma.automationRun.updateMany({ where: { id: book.runId, tenantId: scope.tenantId }, data });
    else book.runId = (await prisma.automationRun.create({ data: { tenantId: scope.tenantId, ruleId: scope.ruleId, boardId: scope.boardId, cardId: card.id, ...data } })).id;
    held.splice(0, held.length, ...steps);
    return true;
  };
  const skippedText = () => skipped.map((x) => `${SKIPPED_TH}${x.step} (${actionKindLabel(actions[x.step - 1]!)}): ${x.reason}`).join(" · ");
  const fail = async (i: number, e: unknown, after = "", parked = false): Promise<{ status: "FAILED"; skipped: SkippedStep[]; detail: string }> => {
    // 🔴 แอปกับ `buttonStepMessage` อ่านรูปนี้จากหัวข้อความ — ห้ามเปลี่ยน · ขั้นที่ข้ามต่อท้ายแค่เลขขั้น (แอปไม่แสดงเหตุที่ยาวเกิน 140 ตัว)
    const passed = skipped.length ? ` · ${SKIPPED_TH}${skipped.map((x) => x.step).join(", ")}` : "";
    const action = actions[i]!;
    // 🔴 K3r: ประวัติและคำตอบของปุ่มมีแต่ข้อความของเรา — error ดิบเหลือแค่ชนิด ในบันทึกของระบบ
    const own = ownReason(e);
    if (own === null) await logOps("WARN", "kanban.automation", "ขั้นของกฎล้มเพราะระบบขัดข้อง", { tenantId: scope.tenantId, detail: `rule ${scope.ruleId} · step ${i + 1} (${action.type}) · ${errKind(e)}` });
    const why = `${own ?? (action.type === "webhook" ? HOOK_BROKE_TH : STEP_BROKE_TH)}${after}`;
    const detail = `${prefix}การกระทำที่ ${i + 1} (${actionKindLabel(action)}): ${why}`.slice(0, (held.length > 0 ? DETAIL_WITH_HELD : 500) - passed.length);
    await record("FAILED", detail + passed, parked);
    return { status: "FAILED", skipped, detail: detail + passed };
  };
  for (const [i, action] of actions.entries()) {
    if (action.type !== "create_card" || pace?.next) continue; // ทำต่อจากที่พัก = ตรวจไปแล้วก่อนขั้นแรก
    let target: CardTarget;
    try {
      target = await readTarget(scope, action.params);
    } catch (e) {
      // 🔴 K3p L3: ตัวกรองของปุ่ม (`buttonStepMessage`) ถือว่ามีอักษรไทย = ข้อความของเรา ⇒ error ดิบห้ามต่อคำไทย ต้องแทนทั้งก้อน
      await logOps("WARN", "kanban.automation", "ตรวจปลายทางของขั้นสร้างการ์ดไม่ได้ — กฎไม่ได้ทำขั้นใด", { tenantId: scope.tenantId, detail: `rule ${scope.ruleId} · step ${i + 1} · ${errKind(e)}` });
      return fail(i, new Error("ตรวจปลายทางของการ์ดใหม่ไม่สำเร็จ ลองใหม่อีกครั้ง"), NOTHING_DONE_TH);
    }
    try {
      usableTarget(target);
    } catch (e) {
      return fail(i, e, NOTHING_DONE_TH);
    }
  }
  let went = false;
  for (const [i, action] of actions.entries()) {
    if (pace) {
      if (i < pace.next) continue;
      const verdict = i > 0 ? pace.check(action.type === "webhook") : "go";
      // ถึงคิวแล้วต้องได้อย่างน้อยหนึ่งขั้น ไม่งั้นพักวนโดยไม่คืบหน้า
      if (verdict === "stop" || (verdict === "wait" && went)) {
        pace.next = i;
        return { ...(await fail(i, new Error(verdict === "wait" ? PARKED_TH : CUT_TH), "", verdict === "wait")), halt: verdict };
      }
      went = true;
    }
    try {
      if (card) await rereadCard(action, scope.tenantId, card);
      if (scope.morningAt && card && action.type === "notify" && (await holdNotice(i + 1, action, card))) continue;
      await runAction(action, scope, card, deps);
    } catch (e) {
      if (!(e instanceof StepSkipped)) return fail(i, e);
      skipped.push({ step: i + 1, reason: e.message });
    }
  }
  const detail = joinDetail(detailPrefix ?? "", skippedText()).slice(0, held.length > 0 ? DETAIL_WITH_HELD : 500) || null;
  await record("OK", detail);
  return { status: "OK", skipped, detail };
}

// ═══════════════════════════ ใบของกฎที่รอเช้า (K3y · มติเจ้าของ 31 ธ.ค.) ═══════════════════════════
//
// กฎที่ทำงานเพราะใบลูกของงานซ้ำเกิดตอนกลางคืน · กฎ "เลยกำหนดส่ง" และกฎวันครบกำหนดของรอบตีสาม กับการ์ดทุกใบ · กฎที่ถูกกฎพวกนี้ปลุกต่อ (K4a · มติ 1–2 ม.ค.):
// ขั้น "แจ้งเตือน" ไม่ส่งตอนนั้น ขั้นอื่นทำทันทีตามลำดับเดิม
// - ที่เก็บ = แถวประวัติของกฎครั้งนั้นเอง (`scheduledAt` · `payload` · `finishedAt` — คอลัมน์เดิมของ journey ซึ่งดูเฉพาะแถว WAITING จึงไม่เห็นแถวพวกนี้)
// - ตัวส่งเกาะ `sweepScheduledRules` (รายชั่วโมง) เวลาเช้าเดียวกับใบเตือน/ใบมอบหมายของงานซ้ำ (`shop-morning.ts`)

type HeldStep = { step: number; /** ผู้รับผิดชอบตอนกฎทำขั้นนี้ (เฉพาะกฎที่แจ้งผู้รับผิดชอบ) */ userIds?: string[] };
/** รูปของกฎคืนนั้น (R1): ชนิดของทุกขั้น + ลายเซ็นของขั้นแจ้งเตือนทุกขั้น รวมที่ไม่ได้ทำ — มีแต่ค่าย่อย ไม่มีข้อความของกฎ */
type RuleShape = { kinds: string; notices: NoticeSig[] };
type NoticeSig = { step: number; to: string; text: string };
type MorningPayload = { at: string; steps: HeldStep[]; /** ข้อความประวัติส่วนที่ไม่ใช่เรื่องรอเช้า */ base: string; done: boolean; sent?: boolean; /** ไม่มี = แถวที่เขียนก่อน R1 */ rule?: RuleShape; dueDay?: string };
const MorningPayloadSchema = z.object({ morningNotice: z.object({ rule: z.object({ kinds: z.string(), notices: z.array(z.object({ step: z.number().int().min(1), to: z.string(), text: z.string() })) }).optional(), at: z.string(), steps: z.array(z.object({ step: z.number().int().min(1), userIds: z.array(z.string()).optional() })), base: z.string(), done: z.boolean(), sent: z.boolean().optional(), dueDay: z.string().optional() }) });

const HOLDING_TH = "กฎยังทำขั้นถัดไปไม่จบ ถ้าค้างอย่างนี้ ขั้นที่เหลืออาจทำไปแล้วบางส่วน ตรวจงานก่อนทำเอง";
const NOTICE_STEP_TH = "แจ้งเตือน";
/** ที่ว่างท้ายประวัติสำหรับเรื่องรอเช้า */
const DETAIL_WITH_HELD = 320;
const joinDetail = (...parts: string[]): string => parts.filter(Boolean).join(" · ").slice(0, 500);
const heldText = (steps: HeldStep[]): string => `เลื่อนการกระทำที่ ${steps.map((s) => s.step).join(", ")} (${NOTICE_STEP_TH}) ไปส่งตอนเช้าของร้าน`;

const sigOf = (v: unknown): string => createHash("sha256").update(JSON.stringify(v)).digest("hex").slice(0, 16);
const ruleShape = (actions: KanbanRuleAction[]): RuleShape => ({
  kinds: actions.map((a) => a.type).join(","),
  notices: actions.flatMap((a, i) => (a.type === "notify" ? [{ step: i + 1, to: sigOf(a.params.to), text: sigOf(a.params.message) }] : [])),
});

/**
 * ขั้นที่จองไว้คืนนั้นคือขั้นไหนของกฎตอนนี้ (R1) — เลขขั้นอย่างเดียวไม่พอ: แทรก/ลบ/สลับขั้นแล้วเลขเดิมเป็นเรื่องของคนอื่น
 * 1) ผู้รับและข้อความเหมือนเดิมทุกอย่าง อยู่ลำดับไหนก็ได้ (ขั้นหนึ่งถูกใช้ครั้งเดียว) 2) จำนวนและชนิดของทุกขั้นเท่าเดิม และขั้นลำดับเดิมแก้แค่ผู้รับหรือแค่ข้อความ = แก้ในที่เดิม ใช้ค่าปัจจุบัน
 * นอกนั้น = ไม่มีในผล (ไม่ส่ง ขึ้นเหตุ) · ขั้นของคืนนั้นที่ไม่ได้จองก็เทียบก่อน ไม่งั้นขั้นที่ไม่เคยทำถูกนับเป็นขั้นที่แก้
 */
function keptNotices(actions: KanbanRuleAction[], night: RuleShape | undefined): Map<number, KanbanRuleAction> {
  if (!night) return new Map(actions.map((a, i) => [i + 1, a]));
  const now = ruleShape(actions);
  const free = new Set(now.notices);
  const out = new Map<number, KanbanRuleAction>();
  const take = (n: NoticeSig, hit: NoticeSig | undefined) => {
    if (!hit) return;
    free.delete(hit);
    out.set(n.step, actions[hit.step - 1]!);
  };
  for (const n of night.notices) {
    const same = [...free].filter((x) => x.to === n.to && x.text === n.text);
    take(n, same.find((x) => x.step === n.step) ?? same[0]);
  }
  if (now.kinds === night.kinds) for (const n of night.notices) if (!out.has(n.step)) take(n, [...free].find((x) => x.step === n.step && (x.to === n.to || x.text === n.text)));
  return out;
}

function readMorning(payload: unknown): MorningPayload | null {
  const p = MorningPayloadSchema.safeParse(payload);
  return p.success ? p.data.morningNotice : null;
}

function morningNoticeOf(r: AutomationRun): KanbanRuleRunDto["morningNotice"] {
  const m = r.scheduledAt && readMorning(r.payload);
  return !m ? null : !r.finishedAt ? "waiting" : m.sent ? "sent" : "notSent";
}

/** แถวประวัติล่าสุดของการย้าย/ปิดงานที่เป็นต้นเหตุของเหตุการณ์นี้ */
const lastMove = (evt: NightEvent, cardId: string, type: "CARD_MOVED" | "CARD_COMPLETED") =>
  prisma.kanbanActivity.findFirst({ where: { tenantId: evt.tenantId, cardId, type, ...(type === "CARD_MOVED" ? { data: { path: ["toColumnId"], equals: payloadString(evt.payload, "toColumnId") ?? "" } } : {}) }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], select: { data: true } });

/** ไม่มีประวัติว่าใครมอบคนนี้ (ตัวกวาดคัดคนมาจากแม่โดยไม่เขียนประวัติมอบหมาย · `onCreate` = กฎที่สร้างการ์ดมอบไว้ตั้งแต่สร้าง) */
async function assignedAtBirth(evt: NightEvent, cardId: string): Promise<boolean> {
  const userId = payloadString(evt.payload, "assigneeUserId");
  const given = await prisma.kanbanActivity.findMany({ where: { tenantId: evt.tenantId, cardId, type: "CARD_ASSIGNED" }, select: { data: true } });
  return !given.some(({ data }) => { const d = data as { userIds?: unknown; automation?: unknown; onCreate?: unknown } | null; return !d?.automation && !d?.onCreate && Array.isArray(d?.userIds) && d.userIds.includes(userId); });
}

type NightEvent = { tenantId: string; type: string; payload: unknown };
const wasAtBirth = (row: { data: unknown } | null | undefined): boolean => (row?.data as { atBirth?: unknown } | null | undefined)?.atBirth === true;

/**
 * การ์ดที่กฎของรอบกลางคืนสร้าง (R1 · ลูกโซ่ผ่านขั้น "สร้างการ์ด"): เช้าเดียวกับใบอื่นของคืนนั้น · `null` = ไม่ใช่
 * ถามเฉพาะการ์ดที่กฎสร้าง · อ่านไม่ได้ = ไม่ใช่ (ไม่รู้ว่ารอถึงเมื่อไร และการ์ดของกฎทั่วไปต้องแจ้งทันทีเหมือนเดิม)
 */
async function nightCardMorning(tenantId: string, card: RuleCard): Promise<number | null> {
  if (card.sourceType !== "AUTOMATION") return null;
  return markedMorning(await prisma.kanbanActivity.findFirst({ where: { tenantId, cardId: card.id, type: "CARD_CREATED", data: { path: ["atBirth"], equals: true } }, select: { data: true } }).catch(() => null));
}

/**
 * เช้าของคืนที่เหตุการณ์นี้เป็นเรื่องของมัน · `null` = ไม่ใช่เรื่องของรอบกลางคืน (คน/คีย์/ปุ่ม/กฎตั้งเวลาทำ)
 * `overdue` = วันของรอบที่แจ้ง (มาจากรอบรายวันเท่านั้น) · `moved`/`completed` = กฎของคืนนั้นเป็นคนทำ (`birthMark`) การ์ดใบไหนก็ได้ · `created`/`assigned` = ติดมากับใบลูกงานซ้ำหรือการ์ดที่กฎกลางคืนสร้าง
 * ตัดสินไม่ได้กับใบของงานซ้ำ/กฎกลางคืน = รอเช้า: ยังได้ใบ แค่ช้า ดีกว่าปลุกคนตีสาม
 */
async function nightMorning(evt: NightEvent, card: RuleCard): Promise<number | null> {
  const moved = evt.type === "kanban.card.moved" ? "CARD_MOVED" : evt.type === "kanban.card.completed" ? "CARD_COMPLETED" : null;
  if (evt.type === "kanban.card.overdue") {
    const due = overdueDay(evt.payload);
    const days = (evt.payload as { overdueDays?: unknown } | null)?.overdueDays;
    if (!due || typeof days !== "number") return null;
    return dayMorning(await shopMorning(evt.tenantId), bkkDay(new Date(new Date(`${due}T12:00:00+07:00`).getTime() + days * DAY_MS)), null);
  }
  if (moved) {
    const row = await lastMove(evt, card.id, moved).catch(() => undefined); // undefined = อ่านไม่ได้
    if (row !== undefined) {
      if (!wasAtBirth(row)) return null;
      const at = markedMorning(row);
      if (at !== null) return at; // ไม่มี = แถวที่เขียนก่อน K4a ซึ่งมีเฉพาะใบของงานซ้ำ
    }
  } else if (evt.type !== "kanban.card.created" && evt.type !== "kanban.card.assigned") return null;
  const chained = card.recurrenceKey ? null : await nightCardMorning(evt.tenantId, card);
  if (!card.recurrenceKey && chained === null) return null;
  if (evt.type === "kanban.card.assigned" && !(await assignedAtBirth(evt, card.id).catch(() => true))) return null;
  return chained ?? birthMorning(await shopMorning(evt.tenantId), card);
}

/** วันครบกำหนด (ไทย) ในเหตุการณ์ "เลยกำหนดส่ง" */
function overdueDay(payload: unknown): string | null {
  const due = new Date(payloadString(payload, "dueAt") ?? "");
  return Number.isNaN(due.getTime()) ? null : bkkDay(due);
}

/** เวลาเช้าที่ขั้นแจ้งเตือนของเหตุการณ์นี้ต้องรอ · `null` = ส่งทันที (ไม่ใช่เรื่องของรอบกลางคืน · เกิดหลังเช้าของร้านแล้ว · ถึงเช้าแล้ว) */
async function waitUntil(evt: NightEvent, card: RuleCard): Promise<Date | null> {
  const at = await nightMorning(evt, card);
  return at !== null && at > Math.max(Date.now(), card.createdAt.getTime()) ? new Date(at) : null;
}

/** เพดานของรอบส่งตอนเช้า (object ให้ข้อสอบลดค่าได้) — ที่เหลือชั่วโมงหน้า · `ms` บวกเข้าเวลาของ cron รายชั่วโมง และดูก่อนเริ่มแต่ละคน (R1: push ที่ค้างกินคนละ 4 วินาที) จึงเกินได้หนึ่ง push
 * `shops` = ร้านที่ส่งพร้อมกัน (K4a · มติ 2 ม.ค.) — ได้ ~4 เท่าในเวลาเท่าเดิม ใช้การเชื่อมต่อฐานพร้อมกันเท่านี้ · ร้านเดียวที่มีมากไม่เร็วขึ้น */
export const MORNING_LIMITS = { perTenant: 200, total: 2000, scan: 5_000, ms: 30_000, shops: 4 };
/** รอบที่กำลังส่งถือแถวไว้เท่านี้ — cron ซ้อนไม่แตะ · ตายกลางทาง ชั่วโมงหน้าทำต่อ */
const MORNING_LEASE_MS = 10 * 60_000;
/** กฎที่ยังไม่จบนานกว่านี้ = ระบบถูกตัดกลางทาง (หนึ่งกฎ ≤ 20 ขั้น ขั้นละไม่เกินราว 8 วินาที) */
const HOLDING_MS = 10 * 60_000;

type MorningRun = AutomationRun & { morning: MorningPayload };

/**
 * ส่งใบของกฎที่ถึงเช้าแล้ว — ร้านละใบวนกันไป หลายร้านพร้อมกัน (`shops`) ร้านหนึ่งอยู่ในมือสายเดียวจึงยังเรียงตามลำดับ · `ruleIds` = ข้อสอบ
 * ข้อความ ผู้รับ และชื่อการ์ดใช้ค่าตอนส่ง (คนอ่านตอนเช้าเห็นงานตามจริง) · ถึงค่ำของร้าน (`shop-morning.ts`) = เลิกส่ง ขึ้นว่าล้มพร้อมเหตุ (K4a · มติ 2 ม.ค. — เดิมพ้น 24 ชม. ใบจึงไหลไปออกกลางคืนได้)
 */
async function sendMorningRules(now: Date, opts: RuleSweepOpts, tally: SweepTally): Promise<void> {
  const until = Date.now() + MORNING_LIMITS.ms;
  const where = { ...(opts.ruleIds ? { ruleId: { in: opts.ruleIds } } : {}), status: { in: ["OK", "FAILED"] }, scheduledAt: { lte: now }, finishedAt: null, boardId: { not: null }, journeyId: null, crmContactId: null } satisfies Prisma.AutomationRunWhereInput;
  const shops = await prisma.automationRun.groupBy({ by: ["tenantId"], where, orderBy: { tenantId: "asc" } });
  const queue: { tenantId: string; ids?: string[]; hours?: ShopHours; used: number }[] = fromTurn(shops, bkk(now).hourIndex).map((s) => ({ tenantId: s.tenantId, used: 0 }));
  const failed = new Map<string, string[]>();
  const leave = (q: { ids?: string[] }) => {
    tally.leftShops++;
    tally.left += q.ids?.length ?? 0;
  };
  let total = 0;
  /** คิวว่าง = ร้านที่เหลืออยู่ในมือสายอื่นครบแล้ว จบสายนี้ได้ */
  const lane = async (): Promise<void> => {
    for (let q = queue.shift(); q; q = queue.shift()) {
      if (total >= MORNING_LIMITS.total || q.used >= MORNING_LIMITS.perTenant || Date.now() >= until) {
        leave(q);
        continue;
      }
      total++; // จองที่ก่อนรอฐาน — สายอื่นต้องเห็น ไม่งั้นเกินเพดานรวม · ครั้งที่ไม่ได้ลงมือคืนที่ท้ายรอบ
      let took = false;
      let runId = "-";
      try {
        if (!q.ids) {
          q.ids = (await prisma.automationRun.findMany({ where: { ...where, tenantId: q.tenantId }, orderBy: [{ scheduledAt: "asc" }, { id: "asc" }], take: MORNING_LIMITS.scan, select: { id: true } })).map((r) => r.id);
          tally.shops.add(q.tenantId);
        }
        runId = q.ids.shift() ?? "-";
        const run = await prisma.automationRun.findFirst({ where: { ...where, id: runId, tenantId: q.tenantId } });
        const morning = run && readMorning(run.payload);
        if (run && morning && (morning.done || run.createdAt.getTime() < Date.now() - HOLDING_MS)) {
          const mine = await prisma.automationRun.updateMany({ where: { id: run.id, finishedAt: null, scheduledAt: run.scheduledAt }, data: { scheduledAt: new Date(now.getTime() + MORNING_LEASE_MS) } });
          if (mine.count === 1) {
            took = true;
            q.used++;
            q.hours ??= await shopHours(q.tenantId);
            const result = await sendMorningRun({ ...run, morning }, now, until, q.hours.evening(Date.parse(morning.at)));
            if (result.late) tally.failed++;
            else if (result.failure) {
              tally.failed++;
              failed.set(q.tenantId, [...(failed.get(q.tenantId) ?? []), `rule ${run.ruleId} · run ${run.id} · ${errKind(result.failure)}`]);
            } else if (result.cut) {
              tally.left++;
              if (q.ids.length === 0) tally.leftShops++; // มีครั้งอื่นเหลือ = `leave` นับร้านนี้ให้
            } else if (result.sent) tally.done++;
            else tally.skipped++;
          } // ไม่ใช่ 1 = cron อีกตัวถืออยู่
        } else if (run) tally.left++; // กฎยังทำไม่จบ
      } catch (e) {
        tally.failed++;
        failed.set(q.tenantId, [...(failed.get(q.tenantId) ?? []), `run ${runId} · ${errKind(e)}`]);
      }
      if (!took) total--; // แถวหายไป · กฎยังไม่จบ · cron อื่นถือ · อ่าน/จองไม่ได้ (ล้มหลังจองแล้ว = นับ: บางคนอาจได้ใบไปแล้ว)
      if (q.ids && q.ids.length > 0) queue.push(q);
    }
  };
  await Promise.all(Array.from({ length: MORNING_LIMITS.shops }, lane));
  for (const [tenantId, list] of failed) {
    await logOps("ERROR", "kanban.automation.morning", `ใบแจ้งของกฎที่รอเช้า: ${list.length} ครั้งที่ส่งไม่ครบ — ลองใหม่ชั่วโมงหน้า`, { tenantId, detail: list.slice(0, 20).join(" · ") });
  }
}

/** ส่งหนึ่งครั้งของกฎ แล้วปิดแถวประวัติ · `failure` = ยังมีคนที่ใบไม่ออก · `cut` = ถึง `until` ก่อนครบคน (ทั้งสองแบบแถวยังเปิดอยู่ ชั่วโมงหน้าส่งเฉพาะคนที่ขาด) */
async function sendMorningRun(run: MorningRun, now: Date, until: number, /** ค่ำของร้าน */ evening: number): Promise<{ sent: boolean; /** ค่ำแล้ว เลิกส่ง */ late?: true; cut?: true; failure?: unknown }> {
  const { morning } = run;
  /** ขั้นที่มีคนได้ใบจริงแล้ว (รอบก่อนหมดเวลาหรือเขียนใบของบางคนไม่ได้) — ดูใบ ไม่ใช่แค่หลักฐานที่จอง · ถามเมื่อมีขั้นที่ไม่ได้ส่งให้ครบเท่านั้น (R2) */
  const gotSome = async (): Promise<Set<number>> => {
    const at = `${ruleKey(run.cardId ?? "")}${run.id}:`;
    const marks = await prisma.kanbanDigestSent.findMany({ where: { tenantId: run.tenantId, periodKey: { startsWith: at } }, select: { userId: true, periodKey: true } });
    const stepOf = new Map(marks.map((m) => [slipId(m.periodKey, m.userId), Number(m.periodKey.slice(at.length))]));
    const slips = await prisma.appNotification.findMany({ where: { tenantId: run.tenantId, id: { in: [...stepOf.keys()] } }, select: { id: true } });
    return new Set(slips.map((s) => stepOf.get(s.id)!));
  };
  const SOME_TH = " (บางคนได้ใบไปแล้ว)";
  /** `sent` = มีคนได้ใบอย่างน้อยหนึ่งคน */
  const close = async (sent: boolean, status: "OK" | "FAILED", ...outcome: string[]) => {
    await prisma.automationRun.updateMany({ where: { id: run.id, finishedAt: null }, data: { status, finishedAt: now, detail: joinDetail(morning.base, ...outcome), payload: { morningNotice: { ...morning, sent } satisfies MorningPayload } } });
    return { sent };
  };
  const label = (step: number) => `${step} (${NOTICE_STEP_TH})`;
  const notSent = async (why: string) => {
    const some = await gotSome();
    return close(some.size > 0, run.status === "FAILED" ? "FAILED" : "OK", ...morning.steps.map((s) => `${SKIPPED_TH}${label(s.step)}: ${why}${some.has(s.step) ? SOME_TH : ""}`));
  };
  if (now.getTime() >= evening) return { ...(await close((await gotSome()).size > 0, "FAILED", `การกระทำที่ ${label(morning.steps[0]!.step)}: ส่งใบแจ้งตอนเช้าไม่ครบทุกคนก่อนค่ำ จึงเลิกส่ง`)), late: true };

  const rule = await prisma.automationRule.findFirst({ where: { id: run.ruleId, tenantId: run.tenantId } });
  if (!rule || !rule.boardId) return notSent("กฎถูกลบก่อนถึงเช้า");
  if (!rule.enabled) return notSent("กฎถูกปิดก่อนถึงเช้า");
  const scope = await scopeOfRule({ ...rule, boardId: rule.boardId }, null, SYSTEM_ACTOR);
  if (!scope) return notSent("บอร์ดถูกเก็บเข้าคลังก่อนถึงเช้า");
  const row = await prisma.kanbanCard.findFirst({ where: { id: run.cardId ?? "", tenantId: run.tenantId }, select: { ...CARD_SELECT, status: true } });
  const [card] = row ? await hydrateCards(run.tenantId, [row]) : [];
  if (!row || !card) return notSent("การ์ดไม่มีแล้ว");
  if (card.boardId !== rule.boardId) return notSent("การ์ดย้ายไปบอร์ดอื่นก่อนถึงเช้า");
  // กฎของคืนนั้นปิดงานหรือปลดคนเอง ไม่ใช่เหตุให้ใบหาย (เดิมใบออกไปก่อนแล้วตอนตีสาม) — คนทำทีหลังเท่านั้นที่นับ
  const undone = await prisma.kanbanActivity.findMany({ where: { tenantId: run.tenantId, cardId: card.id, type: { in: ["CARD_COMPLETED", "CARD_ARCHIVED", "CARD_UNASSIGNED", "CARD_DUE_SET"] } }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], select: { type: true, data: true } });
  if (card.completedAt && !wasAtBirth(undone.find((a) => a.type === "CARD_COMPLETED"))) return notSent("งานเสร็จก่อนถึงเช้า");
  if (row.status !== "ACTIVE" && !wasAtBirth(undone.find((a) => a.type === "CARD_ARCHIVED"))) return notSent("การ์ดถูกเก็บก่อนถึงเช้า");
  if (morning.dueDay && (card.dueAt ? bkkDay(card.dueAt) : null) !== morning.dueDay && !wasAtBirth(undone.find((a) => a.type === "CARD_DUE_SET"))) return notSent("กำหนดส่งเปลี่ยนก่อนถึงเช้า");
  const droppedByRule = (userId: string) => wasAtBirth(undone.find((a) => a.type === "CARD_UNASSIGNED" && ((a.data as { userIds?: unknown } | null)?.userIds as unknown[] | undefined)?.includes(userId)));

  const kept = keptNotices(readActions(rule.actions), morning.rule);
  const skips: { step: number; why: string }[] = [];
  const sent: number[] = [];
  let failure: unknown;
  for (const { step, userIds } of morning.steps) {
    const skip = (why: string) => skips.push({ step, why });
    const action = kept.get(step);
    if (action?.type !== "notify") {
      skip("กฎถูกแก้ก่อนถึงเช้า");
      continue;
    }
    const asked = action.params.to === "assignees" && userIds ? userIds.filter((u) => card.assigneeIds.includes(u) || droppedByRule(u)) : await noticeTargets(action.params.to, scope, card);
    const targets = asked.length === 0 ? [] : await whoSeesBoard(run.tenantId, scope.boardId, asked);
    if (targets.length === 0) {
      skip(asked.length === 0 ? "ไม่มีผู้รับแล้ว" : "ไม่มีผู้รับที่เปิดบอร์ดนี้ได้");
      continue;
    }
    const slip = await noticeSlip(action.params.message, scope, card);
    const key = ruleKey(card.id, run.id, step);
    const had = await alreadyTold(run.tenantId, key, targets);
    for (const userId of targets) {
      if (had.has(userId)) continue;
      if (Date.now() >= until) return failure ? { sent: false, failure } : { sent: false, cut: true };
      const tell = () => tellOnce(run.tenantId, key, userId, () => notifyKanbanUser({ tenantId: scope.tenantId, systemId: scope.systemId, recipientUserId: userId, ...slip, slipKey: key }));
      await tell().catch((e: unknown) => (Date.now() >= until ? Promise.reject(e) : tell())).catch((e) => {
        failure = e;
      });
    }
    sent.push(step);
  }
  if (failure) return { sent: false, failure };
  const told = sent.length > 0 ? [`ส่งการกระทำที่ ${sent.join(", ")} (${NOTICE_STEP_TH}) ตอนเช้าแล้ว`] : [];
  const some = skips.length > 0 ? await gotSome() : new Set<number>();
  return close(sent.length > 0 || some.size > 0, run.status === "FAILED" ? "FAILED" : "OK", ...told, ...skips.map((s) => `${SKIPPED_TH}${label(s.step)}: ${s.why}${some.has(s.step) ? SOME_TH : ""}`));
}

/**
 * คนที่จบเรื่องของขั้นนี้แล้ว = จองหลักฐานไว้ **และ** มีใบจริง (หาด้วยรหัสใบ ไม่ใช่ชื่อกฎหรือเนื้อความ จึงไม่ปนกับขั้นอื่นหรือกฎชื่อเดียวกัน)
 * จองแต่ไม่มีใบ = รอบก่อนถูกตัดระหว่างจองกับเขียน · มีใบแต่ไม่ได้จอง = เขียนสำเร็จแล้วคำตอบหาย push ยังไม่ออก — ทั้งคู่ส่งต่อได้โดยใบไม่ซ้ำ
 * (แถวของกฎถูกถืออยู่รอบเดียว จึงไม่ใช่รอบอื่นกำลังส่ง)
 */
async function alreadyTold(tenantId: string, periodKey: string, userIds: string[]): Promise<Set<string>> {
  const [marks, slips] = await Promise.all([
    prisma.kanbanDigestSent.findMany({ where: { tenantId, periodKey, userId: { in: userIds } }, select: { userId: true } }),
    prisma.appNotification.findMany({ where: { tenantId, id: { in: userIds.map((u) => slipId(periodKey, u)) } }, select: { recipientUserId: true } }),
  ]);
  const wrote = new Set(slips.map((s) => s.recipientUserId));
  return new Set(marks.map((m) => m.userId).filter((u) => wrote.has(u)));
}

/** จองหลักฐานของคนนี้แล้วส่ง · ส่งไม่ได้ = คืน (คืนไม่ได้ก็ไม่หาย: ไม่มีใบ = `alreadyTold` ตอบว่ายัง) · ใบซ้ำไม่ได้เพราะ `slipKey` */
async function tellOnce(tenantId: string, periodKey: string, userId: string, send: () => Promise<void>): Promise<void> {
  const mark = { tenantId, userId, periodKey };
  await prisma.kanbanDigestSent.createMany({ data: [mark], skipDuplicates: true });
  try {
    await send();
  } catch (e) {
    await prisma.kanbanDigestSent.deleteMany({ where: mark }).catch(() => {});
    throw e;
  }
}

async function scopeOfRule(rule: AutomationRule & { boardId: string }, actorUserId: string | null, actor: KanbanActor): Promise<RunScope | null> {
  const board = await prisma.kanbanBoard.findFirst({ where: { id: rule.boardId, tenantId: rule.tenantId }, select: { id: true, name: true, systemId: true, status: true } });
  if (!board || board.status !== "ACTIVE") return null;
  return {
    tenantId: rule.tenantId,
    systemId: rule.systemId ?? board.systemId,
    boardId: board.id,
    boardName: board.name,
    ruleId: rule.id,
    ruleName: rule.name,
    actorUserId,
    actor,
  };
}

// ═══════════════════════════ ทดลองรันย้อนหลัง (ไม่เขียน DB เลย) ═══════════════════════════

/**
 * "จะทำอะไรกับใบไหน" ถ้าเปิดกฎนี้ — **ห้ามเขียนอะไรลง DB แม้แต่ `AutomationRun`**
 * (เกณฑ์ตรวจรับ §13 K2.9: นับจำนวนแถวก่อน-หลังต้องเท่ากันเป๊ะทุกตาราง)
 */
export async function dryRun(
  ctx: KanbanCtx,
  actor: KanbanActor,
  raw: unknown,
  opts?: { days?: number; now?: Date },
): Promise<KanbanDryRunResult> {
  const input = parseRuleInput(raw);
  await assertRuleAdmin(ctx, actor, input.boardId);
  await assertRefsBelongToBoard(ctx, input);

  const now = opts?.now ?? new Date();
  const days = Math.min(Math.max(opts?.days ?? 30, 1), 365);
  const names = await loadNames(ctx, input.boardId);
  const actionText = input.actions.map((a) => describeAction(a, names));

  // ปุ่ม/ตั้งเวลา ไม่ได้ผูกกับการ์ดใบไหน — แสดงเฉพาะ "การกระทำที่จะทำ"
  if (input.kind !== "RULE" && input.kind !== "DUE_DATE") return { matched: [], total: 0 };

  const conditions = input.conditions ?? [];
  const base: Prisma.KanbanCardWhereInput = {
    tenantId: ctx.tenantId,
    systemId: ctx.systemId,
    boardId: input.boardId,
    status: "ACTIVE",
  };
  if (input.kind === "DUE_DATE") {
    base.dueAt = { gte: now, lte: new Date(now.getTime() + days * DAY_MS) };
  } else if (input.event === "kanban.card.created") {
    base.createdAt = { gte: new Date(now.getTime() - days * DAY_MS) };
  } else {
    base.updatedAt = { gte: new Date(now.getTime() - days * DAY_MS) };
  }
  // เงื่อนไขที่ผลักลง SQL ได้ (คอลัมน์/ป้าย) — ที่เหลือกรองด้วยตัวประเมินตัวเดียวกับตอนรันจริง
  for (const c of conditions) {
    if (c.field === "column") base.columnId = c.op === "is" ? c.value : { not: c.value };
    if (c.field === "label" && c.op === "has") base.cardLabels = { some: { labelId: c.value } };
  }

  const rows = await prisma.kanbanCard.findMany({ where: base, orderBy: { updatedAt: "desc" }, take: 200, select: CARD_SELECT });
  const cards = await hydrateCards(ctx.tenantId, rows);
  const matched = cards
    .filter((c) => matchesConditions(c, conditions, now))
    .map((c) => ({ cardId: c.id, cardNo: c.cardNo, title: c.title, actions: actionText }));
  return { matched, total: matched.length };
}

// ═══════════════════════════ รันจริงจาก event ═══════════════════════════

const LOOP_GUARD_MS = 60_000;

/** กฎใบเดิม + การ์ดใบเดิม เพิ่งวิ่งไปภายใน 60 วิ = ข้าม (กันกฎ 2 ใบผลักการ์ดกลับไปกลับมาไม่รู้จบ) */
async function ranRecently(ruleId: string, cardId: string, now: Date): Promise<boolean> {
  const recent = await prisma.automationRun.findFirst({
    where: { ruleId, cardId, createdAt: { gte: new Date(now.getTime() - LOOP_GUARD_MS) } },
    select: { id: true },
  });
  return !!recent;
}

/** เกินโควตาเดือนนี้ไหม — เกินแล้วเตือนใน OpsEvent วันละครั้ง (ไม่ใช่ทุกครั้งที่การ์ดขยับ) */
async function overQuota(tenantId: string, boardId: string, boardName: string, now: Date): Promise<boolean> {
  const used = await prisma.automationRun.count({ where: { tenantId, boardId, createdAt: { gte: bkkMonthStart(now) } } });
  if (used < KANBAN_LIMITS.automationRunsPerMonth) return false;
  const dayStart = bkkDayStart(bkk(now).dayIndex);
  const warned = await prisma.opsEvent.findFirst({
    where: { tenantId, source: "kanban.automation", message: { contains: boardId }, createdAt: { gte: dayStart } },
    select: { id: true },
  });
  if (!warned) {
    await logOps("WARN", "kanban.automation", `บอร์ด ${boardName} (${boardId}) ใช้โควตากฎอัตโนมัติครบ ${KANBAN_LIMITS.automationRunsPerMonth} ครั้งของเดือนนี้แล้ว — กฎที่เหลือถูกข้าม`, { tenantId });
  }
  return true;
}

function payloadString(payload: unknown, key: string): string | null {
  if (!payload || typeof payload !== "object") return null;
  const v = (payload as Record<string, unknown>)[key];
  return typeof v === "string" && v ? v : null;
}

/**
 * เอนจินของกฎชนิด RULE — เรียกจาก `src/lib/automation/engine.ts` หลัง consumer ของ event ทำงานเสร็จ
 * คืน = จำนวนกฎที่ "ตรงเงื่อนไขแล้วลงมือ" (สำเร็จหรือล้มก็นับ) · **ห้าม throw**
 */
export async function runForKanbanEvent(
  evt: { tenantId: string; type: string; payload: unknown },
  deps?: AutomationDepsK,
): Promise<number> {
  try {
    const boardId = payloadString(evt.payload, "boardId");
    const cardId = payloadString(evt.payload, "cardId");
    if (!boardId || !cardId) return 0;
    const rules = await prisma.automationRule.findMany({
      where: { tenantId: evt.tenantId, boardId, enabled: true, kind: "RULE", event: evt.type },
      orderBy: { createdAt: "asc" },
      take: 50,
    });
    if (rules.length === 0) return 0;
    const card = await loadRuleCard(evt.tenantId, cardId);
    if (!card || card.boardId !== boardId) return 0;

    const now = new Date();
    let fired = 0;
    const dueDay = evt.type === "kanban.card.overdue" ? overdueDay(evt.payload) : null;
    /** ถามเมื่อมีกฎจะทำงานเท่านั้น ครั้งเดียวต่อเหตุการณ์ · การ์ดที่ไม่ได้มาจากงานซ้ำหรือกฎ = ไม่มีคิวรี ยกเว้นย้าย/เสร็จ (หนึ่งคิวรี: กฎกลางคืนเป็นคนทำไหม) */
    let wait: Promise<Date | null> | undefined;
    for (const rule of rules) {
      if (!rule.boardId) continue;
      const conditions = readConditions(rule.conditions);
      // ไม่ตรงเงื่อนไข = ไม่รัน **และไม่บันทึก** (บันทึกทุกใบที่ไม่ตรง = บันทึกการทำงานอ่านไม่รู้เรื่อง)
      if (!matchesConditions(card, conditions, now)) continue;
      if (await ranRecently(rule.id, card.id, now)) continue;
      const scope = await scopeOfRule(rule as AutomationRule & { boardId: string }, null, SYSTEM_ACTOR);
      if (!scope) continue;
      if (await overQuota(scope.tenantId, scope.boardId, scope.boardName, now)) continue;
      fired++;
      // กฎที่ไม่มีขั้นแจ้งเตือนก็ต้องรู้: ขั้นย้าย/ปิดงานของมันปลุกกฎถัดไปที่อาจแจ้งคน (`birthMark`)
      const morningAt = await (wait ??= waitUntil(evt, card));
      await executeActions(morningAt ? { ...scope, morningAt, ...(dueDay ? { dueDay } : {}) } : scope, readActions(rule.actions), card, deps);
    }
    return fired;
  } catch (e) {
    await logOps("WARN", "kanban.automation", `กฎอัตโนมัติของบอร์ดล้มทั้งรอบ (${evt.type})`, {
      tenantId: evt.tenantId,
      detail: e instanceof Error ? (e.stack ?? e.message) : String(e),
    }).catch(() => {});
    return 0;
  }
}

// ═══════════════════════════ cron: ตั้งเวลา + ตามวันครบกำหนด ═══════════════════════════

/**
 * เพดานของหนึ่งรอบของกฎตั้งเวลา/กฎวันครบกำหนด (K3s · แบบเดียวกับ `RECUR_LIMITS` · เป็น object ให้ข้อสอบลดค่าได้) — "ครั้ง" = `AutomationRun` หนึ่งแถว
 * `perTenant`/`total` นับครั้งที่ลงมือ · `group` = กฎที่ร้านหนึ่งได้ทำต่อหนึ่งคิว · `turn` = ครั้งต่อหนึ่งคิว (กฎเดียวมีการ์ดได้หลายร้อยใบ) · `scan` = กฎต่อร้าน/การ์ดต่อกฎที่อ่านรหัส
 * `untimed` = นาฬิกา (`ms`) เริ่มมีผลหลังลงมือเท่านี้ — ก่อน K3s 500 กฎแรกไม่มีเพดานเวลา · มีกฎที่ล้มแล้ว = มีผลทันที
 * `hard` = เวลามากที่สุดไม่ว่ากรณีใด (`SWEEP_HARD_MS` · K3t: เว็บฮุคที่หมดเวลา 5 วินาทีไม่นับว่ากฎล้ม 500 ใบจึงลากได้ราว 40 นาที) · ดูก่อนทุกขั้นของกฎ จึงเกินได้หนึ่งขั้น (K3u) แล้วต่อด้วยช่วงผ่อน · `count` = เวลาที่ใช้นับกฎที่เหลือหลังหยุดแล้ว
 * `grace` = ช่วงผ่อนหลัง `hard` ใช้ร่วมกันทั้งรอบ (K3u R1): กฎที่เริ่มไปแล้วทำขั้นที่ไม่ใช่เว็บฮุคต่อได้ การ์ดจึงไม่ค้างครึ่งทาง (เช่นปลดผู้รับแล้วยังไม่ได้มอบคนใหม่) · เจอขั้นเว็บฮุคหรือหมดช่วง = หยุด · นับจากครั้งแรกที่กฎพบว่าพ้น `hard` ไม่งั้นเว็บฮุคที่ค้างข้ามเพดานกินช่วงนี้หมด
 * `slice` = เวลาต่อหนึ่งคิวของร้าน (K3u) ครบแล้วคืนคิวให้ร้านถัดไป แม้อยู่กลางกฎ · 5 วินาที ≈ เวลาของ 50 ครั้งปกติ ร้านทั่วไปจึงได้เท่าเดิม และร้านที่เว็บฮุคช้ากินได้ ≤ 13 วินาทีต่อคิว (5 + ขั้นที่ทำอยู่ 8)
 */
export const RULE_LIMITS = { perTenant: 1000, total: 3000, group: 20, turn: 50, scan: 20_000, ms: 60_000, untimed: 500, hard: SWEEP_HARD_MS, count: 10_000, slice: 5_000, grace: 8_000 };

type BoardRule = AutomationRule & { boardId: string };
/** `ruleIds` = จำกัดเฉพาะกฎเหล่านี้ (ข้อสอบบนฐานร่วม — cron ไม่ส่ง) */
type RuleSweepOpts = { ruleIds?: string[] };
type RuleRound = {
  /** ลงมือไปกี่ครั้งแล้วในรอบนี้ — ตัวทำกฎเพิ่มเอง ก่อนลงมือ */
  ran: number;
  timeUp: () => boolean;
  /** หมดคิวของร้านนี้แล้วหรือยัง — คิวหนึ่งต้องคืบหน้าอย่างน้อยหนึ่งชิ้น (`moved`) ก่อนจึงหมดได้ */
  turnOver: () => boolean;
  moved: boolean;
  /** ลงมือทำกฎหนึ่งครั้ง · หมดคิวกลางทาง = ขั้นที่เหลือไปอยู่ใน `held` ให้ตัวแบ่งรอบทำต่อเมื่อถึงคิวอีก */
  run: (scope: RunScope, actions: KanbanRuleAction[], card: RuleCard | null, detailPrefix?: string) => Promise<void>;
  held: Resume | null;
};
/** ทำขั้นที่เหลือของกฎที่พักไว้ — คืนตัวเองเมื่อต้องพักอีก · `null` = จบแล้ว */
type Resume = () => Promise<Resume | null>;

/**
 * แบ่งรอบของกฎที่ถึงเวลาให้ทุกร้าน (K3s): เดิมหยิบ 500 กฎเก่าสุดของทั้งระบบก่อนดูว่าถึงเวลาไหม ⇒ กฎที่ 501 ขึ้นไปไม่เคยทำงาน และกฎเดียวที่ล้มหยุดทุกร้าน
 * - `pick` คัดเฉพาะกฎที่ถึงเวลาของร้าน (ก่อนนับเพดาน) · ร้านละก้อนวนกันไป หมุนร้านที่เริ่มทุกรอบ (`turn`)
 * - ในร้าน: เรียงตามเวลาสร้าง และกฎหนึ่งทำจนจบก่อนกฎถัดไป (กฎหลังอาจดูผลของกฎก่อน) · มีเกินหนึ่งคิว = หมุนจุดเริ่ม**ทีละบอร์ด** ลำดับในบอร์ดเดียวกันจึงคงเดิม
 * - คิวหนึ่งมีเพดานเวลา (`slice` · K3u): ครบแล้วร้านอื่นได้ทำก่อน · กฎหลายขั้นพักได้ระหว่างขั้น แล้วทำต่อจากขั้นนั้นโดยไม่อ่านกฎ/การ์ดใหม่ (ขั้นก่อนหน้าอาจเก็บการ์ดหรือเลื่อนวันไปแล้ว) ยกเว้นป้าย/ผู้รับ (`rereadCard`)
 * - หมดเวลาแข็งกลางกฎ (K3u) = ทำต่อได้เฉพาะขั้นที่ไม่ใช่เว็บฮุคในช่วงผ่อน (`grace`) จากนั้นขั้นที่เหลือของครั้งนั้นไม่ทำ และไม่ทำย้อนหลัง (ทำขั้นเดิมซ้ำแย่กว่า) · ลงประวัติว่าหยุดที่ขั้นไหน และนับใน `.cut`
 * - `step` ทำกฎหนึ่ง ไม่เกิน `room` ครั้ง · `true` = จบแล้ว (นอกจากขั้นที่ค้างใน `held`) · โยน = ยังไม่ลงมือกับชิ้นที่โยน ⇒ ลองอีกครั้งเดียวท้ายรอบได้โดยไม่ซ้ำ
 * - อ่านก้อนหนึ่งของร้านไม่ได้ = ร้านกลับเข้าคิวลองอีกครั้ง ยังไม่ได้ = กฎที่เหลือนับว่าทำไม่ครบ (K3t)
 * - ทำไม่ครบ = ERROR `<แหล่ง>.cut` (ชั่วโมง/วันนั้นไม่มีรอบใหม่มาเก็บเอง ต้องเรียกซ้ำภายในช่วงเดียวกัน)
 */
async function sweepRules(
  what: { kind: "SCHEDULED" | "DUE_DATE"; label: string; within: string; turn: number },
  opts: RuleSweepOpts,
  tally: SweepTally,
  pick: (tenantId: string, rules: BoardRule[]) => Promise<BoardRule[]> | BoardRule[],
  step: (rule: BoardRule, room: number, round: RuleRound) => Promise<boolean>,
): Promise<void> {
  const where = { ...(opts.ruleIds ? { id: { in: opts.ruleIds } } : {}), enabled: true, kind: what.kind, boardId: { not: null } } satisfies Prisma.AutomationRuleWhereInput;
  const until = Date.now() + RULE_LIMITS.ms;
  const hardUntil = Date.now() + RULE_LIMITS.hard;
  let trouble = false;
  let turnUntil = 0;
  /** ปลายช่วงผ่อน — ตั้งครั้งเดียวต่อรอบ */
  let graceUntil = 0;
  /** ครั้งที่ถูกหยุดกลางคันเพราะหมดเวลาแข็ง ต่อร้าน */
  const halted = new Map<string, number>();
  const round: RuleRound = {
    ran: 0,
    timeUp: () => Date.now() >= hardUntil || (Date.now() >= until && (trouble || round.ran >= RULE_LIMITS.untimed)),
    moved: false,
    turnOver: () => round.timeUp() || (round.moved && Date.now() >= turnUntil),
    held: null,
    run: async (scope, actions, card, detailPrefix) => {
      // นาฬิกาอ่อน (`ms`) ไม่หยุดกลางกฎ — หยุดแล้วขั้นที่เหลือหายไปเลย จึงใช้เฉพาะเพดานแข็ง
      const pace: Pace = {
        next: 0,
        skipped: [],
        held: [],
        check: (hook) => {
          const at = Date.now();
          if (at < hardUntil) return at >= turnUntil ? "wait" : "go";
          graceUntil ||= at + RULE_LIMITS.grace;
          return hook || at >= graceUntil ? "stop" : "go";
        },
      };
      const go: Resume = async () => {
        const { halt, status } = await executeActions(scope, actions, card, undefined, detailPrefix, pace);
        round.moved = true;
        if (halt === "stop") halted.set(scope.tenantId, (halted.get(scope.tenantId) ?? 0) + 1);
        if (halt !== "wait") tally[status === "OK" ? "done" : "failed"]++;
        return halt === "wait" ? go : null;
      };
      round.held = await go();
    },
  };
  const startTurn = () => {
    turnUntil = Date.now() + RULE_LIMITS.slice;
    round.moved = false;
  };
  const takeHeld = (): Resume | null => {
    const held = round.held;
    round.held = null;
    return held;
  };
  const read = async (more: Prisma.AutomationRuleWhereInput): Promise<BoardRule[]> =>
    (await prisma.automationRule.findMany({ where: { AND: [where, more] }, orderBy: [{ createdAt: "asc" }, { id: "asc" }], take: RULE_LIMITS.scan })).flatMap((r) => (r.boardId ? [{ ...r, boardId: r.boardId }] : []));
  const dueOf = async (tenantId: string): Promise<string[]> => {
    const rules = await pick(tenantId, await read({ tenantId }));
    if (rules.length <= RULE_LIMITS.group) return rules.map((r) => r.id);
    const boards = new Map<string, string[]>();
    for (const r of rules) boards.set(r.boardId, [...(boards.get(r.boardId) ?? []), r.id]);
    return fromTurn([...boards.values()], what.turn).flat();
  };

  const shops = await prisma.automationRule.groupBy({ by: ["tenantId"], where, orderBy: { tenantId: "asc" } });
  const queue: { tenantId: string; ids?: string[]; used: number; stumbled?: boolean; held?: Resume | null }[] = fromTurn(shops, what.turn).map((s) => ({ tenantId: s.tenantId, used: 0 }));
  const retry: { rule: BoardRule; held?: Resume | null; /** ไม่เหลืออะไรนอกจาก `held` */ last?: boolean }[] = [];
  const unfinished: { tenantId: string; ids?: string[] }[] = [];
  for (let q = queue.shift(); q; q = queue.shift()) {
    // กฎที่พักไว้ต้องปิดให้จบเสมอ: ยังมีเวลา = ทำต่อ · หมดเวลาแข็ง = ใช้ช่วงผ่อน หรือจดว่าหยุดที่ขั้นไหน
    if (!q.held && (round.ran >= RULE_LIMITS.total || round.timeUp())) {
      unfinished.push(q);
      continue;
    }
    try {
      startTurn();
      if (q.held) {
        q.held = await q.held();
        if (q.held || round.turnOver()) {
          queue.push(q);
          continue;
        }
      }
      q.ids ??= await dueOf(q.tenantId);
      if (q.ids.length > 0) tally.shops.add(q.tenantId);
      const ids = q.ids.slice(0, RULE_LIMITS.group);
      // อ่านสดทุกคิว — บางกฎถูกปิด/แก้/ทำไปแล้วระหว่างรอ
      const fresh = new Map((ids.length === 0 ? [] : await pick(q.tenantId, await read({ id: { in: ids } }))).map((r) => [r.id, r]));
      const started = round.ran;
      for (const id of ids) {
        const rule = fresh.get(id);
        if (rule) {
          const before = round.ran;
          const room = Math.min(RULE_LIMITS.turn - (before - started), RULE_LIMITS.perTenant - q.used, RULE_LIMITS.total - before);
          if (room <= 0 || round.turnOver()) break;
          let done = true;
          try {
            done = await step(rule, room, round);
          } catch {
            trouble = true;
            retry.push({ rule });
          }
          round.moved = true;
          q.used += round.ran - before;
          q.held = takeHeld();
          if (!done) break; // กฎนี้ยังมีการ์ดเหลือ — ทำต่อคิวหน้า
        }
        q.ids.shift();
        if (q.held) break;
      }
      q.stumbled = false;
      if (q.ids.length === 0 && !q.held) continue;
      if (q.held || q.used < RULE_LIMITS.perTenant) queue.push(q);
      else unfinished.push(q);
    } catch (e) {
      trouble = true;
      if (!q.stumbled) {
        queue.push({ ...q, stumbled: true });
        continue;
      }
      unfinished.push(q);
      await logOps("ERROR", "kanban.automation.sweep", `${what.label}: อ่านกฎของร้านนี้ไม่ได้หลังลองซ้ำ — กฎที่เหลือยังไม่ได้ทำ`, { tenantId: q.tenantId, detail: errKind(e) });
    }
  }

  const failed = new Map<string, string[]>();
  // ลองซ้ำก็ทำทีละคิวสลับร้าน (K3u) — ที่ยังไม่จบต่อท้ายแถว
  for (const r of retry) {
    let why = "หมดเวลาก่อนลองซ้ำ";
    try {
      startTurn();
      if (r.held) {
        r.held = await r.held();
        if (r.held || !r.last) retry.push(r);
        continue;
      }
      if (!round.timeUp()) {
        const [rule] = await pick(r.rule.tenantId, await read({ id: r.rule.id })); // ระหว่างรออาจถูกปิดหรือแก้เวลาแล้ว
        if (!rule) continue;
        r.last = await step(rule, RULE_LIMITS.turn, round);
        r.held = takeHeld();
        if (r.held || !r.last) retry.push(r);
        continue;
      }
    } catch (e) {
      why = errKind(e);
    }
    failed.set(r.rule.tenantId, [...(failed.get(r.rule.tenantId) ?? []), `${r.rule.id} ${why}`]);
    tally.failed++;
  }
  for (const [tenantId, list] of failed) {
    await logOps("ERROR", "kanban.automation.sweep", `${what.label}: ${list.length} กฎที่ทำไม่สำเร็จหลังลองซ้ำ`, { tenantId, detail: list.slice(0, 20).join(" · ") });
  }
  if (unfinished.length > 0 || halted.size > 0) {
    // แหล่งแยก เพราะเมลหนึ่งแหล่งส่งได้ชั่วโมงละฉบับ กฎที่ล้มข้างบนจะบังเรื่องนี้
    const countUntil = Date.now() + RULE_LIMITS.count;
    const left: { tenantId: string; rules: number | null }[] = [];
    for (const q of unfinished) {
      // ร้านที่ยังไม่ได้เปิดดูต้องอ่านทีละร้าน — ฐานช้าจนหมดเวลาอยู่แล้ว การนับต้องไม่ลากต่อ (K3t) · `null` = ไม่รู้จำนวน
      const ids = q.ids ?? (Date.now() >= countUntil ? null : await dueOf(q.tenantId).catch(() => null));
      if (ids === null || ids.length > 0) left.push({ tenantId: q.tenantId, rules: ids?.length ?? null });
    }
    const known = left.flatMap((x) => (x.rules === null ? [] : [x.rules]));
    tally.leftShops = left.length;
    tally.left = known.reduce((a, b) => a + b, 0);
    const parts = [
      ...(known.length > 0 ? [`เหลือ ${known.reduce((a, b) => a + b, 0)} กฎใน ${known.length} ร้าน`] : []),
      ...(left.length > known.length ? [`${left.length - known.length} ร้านที่ยังไม่ได้นับ`] : []),
    ];
    const again = parts.length > 0 ? ` ${parts.join(" และ ")} — กวาดซ้ำภายใน${what.within} (พ้นแล้วไม่ทำย้อนหลัง)` : "";
    const cutRuns = halted.size > 0 ? ` · หยุดกลางคัน ${[...halted.values()].reduce((a, b) => a + b, 0)} ครั้งใน ${halted.size} ร้าน ขั้นที่เหลือไม่ทำต่อแม้กวาดซ้ำ (ดูประวัติของกฎ)` : "";
    if (again || cutRuns) {
      await logOps("ERROR", "kanban.automation.cut", `${what.label}: ทำไม่ครบรอบ${again}${cutRuns}`, { detail: [...left.slice(0, 20).map((x) => `${x.tenantId} ${x.rules ?? "?"}`), ...[...halted].slice(0, 20).map(([t, n]) => `${t} หยุดกลางคัน ${n}`)].join(" · ") });
    }
  }
}

/**
 * กฎ SCHEDULED ที่ถึงชั่วโมงไทยของ `now` → ลงมือทำ 1 ครั้ง (best-effort · เรียกจาก `/api/cron/hourly`)
 * คืน = **จำนวนกฎ** ที่ทำงานในรอบนี้ · กันรันซ้ำในชั่วโมงเดียวกันด้วย `lastRunAt`
 * 🔴 `now` มาจากผู้เรียกเสมอ (ห้าม `new Date()` ที่นี่ — ไม่งั้นทดสอบวันอื่นไม่ได้)
 */
export async function sweepScheduledRules(now: Date, opts: RuleSweepOpts = {}): Promise<number> {
  try {
    // ส่งช่องจำกัดต่อแบบระบุชื่อ: ข้อสอบบนฐานร่วมอ่านตัวฟังก์ชันว่าจำกัดได้จริงก่อนเรียก (กันกวาดร้านอื่น)
    return await withSweepLine("scheduled-rules", (tally) => runScheduledRules(now, { ruleIds: opts.ruleIds }, tally));
  } finally {
    // K3y: ใบของกฎที่รอเช้า เกาะรอบรายชั่วโมงเดียวกัน (ไฟล์ cron ไม่ต้องแก้) · ล้ม = ผลของกฎตั้งเวลาไม่เสีย ชั่วโมงหน้าทำต่อ
    await withSweepLine("morning-rules", (tally) => sendMorningRules(now, opts, tally)).catch((e) => logOps("ERROR", "kanban.automation.morning", "ใบแจ้งของกฎที่รอเช้า: รอบนี้ไม่ได้ทำ", { detail: errKind(e) }));
  }
}

async function runScheduledRules(now: Date, opts: RuleSweepOpts, tally: SweepTally): Promise<number> {
  const nowHour = bkk(now).hourIndex;
  const [from, to] = [nowHour, nowHour + 1].map((h) => new Date(h * HOUR_MS - BKK_OFFSET_MS)) as [Date, Date];
  const isDue = (rule: BoardRule): boolean => {
    if (!rule.scheduleCron || (rule.lastRunAt && bkk(rule.lastRunAt).hourIndex === nowHour)) return false;
    try {
      return cronMatchesBkkHour(parseKanbanCron(rule.scheduleCron), now);
    } catch {
      return false; // cron เสีย (ไม่ควรเกิด — ตรวจตอนบันทึกแล้ว) — ข้ามอย่างเงียบ ๆ ไม่ล้มทั้งรอบ
    }
  };
  let fired = 0;
  await sweepRules({ kind: "SCHEDULED", label: "กฎตั้งเวลา", within: "ชั่วโมงนี้", turn: nowHour }, opts, tally, (_, rules) => rules.filter(isDue), async (rule, _room, round) => {
    const scope = await scopeOfRule(rule, null, SYSTEM_ACTOR);
    if (!scope || (await overQuota(scope.tenantId, scope.boardId, scope.boardName, now))) {
      tally.skipped++;
      return true;
    }
    // ประทับ lastRunAt **ก่อน** ลงมือ: ลงมือแล้วล้มก็ต้องไม่วิ่งซ้ำในชั่วโมงเดียวกัน (D21 ไม่ retry) · มีเงื่อนไข ⇒ cron สองตัวชนกันมีตัวเดียวที่ได้ (K3s)
    const mine = await prisma.automationRule.updateMany({ where: { id: rule.id, OR: [{ lastRunAt: null }, { lastRunAt: { lt: from } }, { lastRunAt: { gte: to } }] }, data: { lastRunAt: now } });
    if (mine.count !== 1) {
      tally.skipped++;
      return true;
    }
    round.ran++;
    fired++;
    await round.run(scope, readActions(rule.actions), null);
    return true;
  });
  return fired;
}

/**
 * กฎ DUE_DATE — การ์ดที่ (วันไทยของ dueAt) = (วันไทยของ now) − dueOffsetDays
 * คืน = **จำนวนกฎ** ที่มีการ์ดอย่างน้อย 1 ใบทำงานในรอบนี้ (บอร์ดหนึ่งมีการ์ดถึงกำหนดพร้อมกันได้หลายใบ)
 * idempotent ต่อ (กฎ, การ์ด, วันไทย) ผ่าน `AutomationRun.detail` ที่ขึ้นต้น `due:YYYY-MM-DD`
 * 🔴 `now` มาจากผู้เรียกเสมอ
 */
export async function sweepDueDateRules(now: Date, opts: RuleSweepOpts = {}): Promise<number> {
  // ส่งช่องจำกัดต่อแบบระบุชื่อ: ข้อสอบบนฐานร่วมอ่านตัวฟังก์ชันว่าจำกัดได้จริงก่อนเรียก (กันกวาดร้านอื่น)
  return withSweepLine("due-date-rules", (tally) => runDueDateRules(now, { ruleIds: opts.ruleIds }, tally));
}

async function runDueDateRules(now: Date, opts: RuleSweepOpts, tally: SweepTally): Promise<number> {
  const today = bkk(now).dayIndex;
  const dayKey = `due:${bkkDateStr(today)}`;
  const cardsDue = (tenantId: string, offset: number | null) => {
    const day = today - (offset ?? 0);
    return { tenantId, status: "ACTIVE", completedAt: null, dueAt: { gte: bkkDayStart(day), lt: bkkDayStart(day + 1) } } satisfies Prisma.KanbanCardWhereInput;
  };
  /** กฎที่บอร์ดมีการ์ดของวันเป้าหมายอย่างน้อยหนึ่งใบ — หนึ่งคิวรีต่อระยะวันที่ต่างกัน */
  const pick = async (tenantId: string, rules: BoardRule[]): Promise<BoardRule[]> => {
    const has = new Map<number, Set<string>>();
    for (const offset of new Set(rules.map((r) => r.dueOffsetDays ?? 0))) {
      const boardIds = [...new Set(rules.filter((r) => (r.dueOffsetDays ?? 0) === offset).map((r) => r.boardId))];
      has.set(offset, new Set((await prisma.kanbanCard.groupBy({ by: ["boardId"], where: { ...cardsDue(tenantId, offset), boardId: { in: boardIds } }, orderBy: { boardId: "asc" } })).map((g) => g.boardId)));
    }
    return rules.filter((r) => has.get(r.dueOffsetDays ?? 0)!.has(r.boardId));
  };
  /** การ์ดที่กฎยังไม่ได้ดู (กฎที่มีการ์ดเกินหนึ่งคิว ทำต่อจากเดิม) */
  const rest = new Map<string, string[]>();
  const fired = new Set<string>();
  /** เวลาเช้าของแต่ละร้าน — อ่านครั้งเดียวต่อรอบ */
  const mornings = new Map<string, Promise<ShopMorning>>();
  const morningOf = (tenantId: string) => mornings.get(tenantId) ?? mornings.set(tenantId, shopMorning(tenantId)).get(tenantId)!;
  await sweepRules({ kind: "DUE_DATE", label: "กฎวันครบกำหนด", within: "วันนี้", turn: today }, opts, tally, pick, async (rule, room, round) => {
    const scope = await scopeOfRule(rule, null, SYSTEM_ACTOR);
    if (!scope) return true;
    const where = { ...cardsDue(rule.tenantId, rule.dueOffsetDays), boardId: rule.boardId };
    let ids = rest.get(rule.id);
    if (!ids) {
      ids = (await prisma.kanbanCard.findMany({ where, orderBy: [{ dueAt: "asc" }, { id: "asc" }], take: RULE_LIMITS.scan, select: { id: true } })).map((c) => c.id);
      rest.set(rule.id, ids);
    }
    const slice = ids.slice(0, RULE_LIMITS.turn);
    const cards = new Map((await hydrateCards(rule.tenantId, await prisma.kanbanCard.findMany({ where: { ...where, id: { in: slice } }, select: CARD_SELECT }))).map((c) => [c.id, c]));
    const conditions = readConditions(rule.conditions);
    const actions = readActions(rule.actions);
    const stop = round.ran + room;
    for (const id of slice) {
      if (round.turnOver()) return false; // K3u: ใบที่ข้าม (ทำไปแล้ว/ไม่ตรงเงื่อนไข) ก็กินเวลาอ่าน
      const card = cards.get(id);
      if (card && matchesConditions(card, conditions, now)) {
        const already = await prisma.automationRun.findFirst({ where: { ruleId: rule.id, cardId: card.id, detail: { startsWith: dayKey } }, select: { id: true } });
        if (!already) {
          if (round.ran >= stop || round.timeUp()) return false;
          if (await overQuota(scope.tenantId, scope.boardId, scope.boardName, now)) return true;
          // มติ 1 ม.ค. (K4a): ขั้นแจ้งคนรอเช้าของร้าน กับการ์ดทุกใบ · ขั้นอื่นทำเวลานี้ · กวาดหลังเช้าแล้ว = แจ้งทันทีเหมือนเดิม
          const at = dayMorning(await morningOf(rule.tenantId), bkkDateStr(today), card.dueAt);
          round.ran++;
          fired.add(rule.id);
          ids.shift(); // ก่อนลงมือ: ล้มกลางทางแล้วลองซ้ำ ต้องไม่ทำใบนี้อีก (D21)
          await round.run(at > now.getTime() ? { ...scope, morningAt: new Date(at), dueDay: bkkDay(card.dueAt!) } : scope, actions, card, dayKey);
          if (round.held) return ids.length === 0;
          continue;
        }
      }
      tally.skipped++; // ทำไปแล้ววันนี้ · ไม่ตรงเงื่อนไข · เสร็จ/ถูกเก็บระหว่างรอ
      ids.shift();
      round.moved = true;
    }
    return ids.length === 0;
  });
  return fired.size;
}

/**
 * การ์ดใบนี้อยู่บนบอร์ดของปุ่ม **และ** เป็นตัวสะท้อนไหม (K2b · N1) — เรียกหลัง `assertButtonRunnable` เสมอ (สิทธิ์บนบอร์ดของปุ่มผ่านแล้ว)
 * ไม่อยู่บนบอร์ดของปุ่ม = "ไม่พบ" ข้อความเดียวกับ `runButton` ⇒ ไม่บอกว่ามีการ์ดสะท้อนอยู่ในบอร์ดที่ผู้เรียกมองไม่เห็น
 */
export async function buttonCardIsMirror(ctx: KanbanCtx, ruleId: string, cardId: string): Promise<boolean> {
  const { boardId } = await requireRule(ctx, ruleId);
  const card = await prisma.kanbanCard.findFirst({ where: { id: cardId, boardId, tenantId: ctx.tenantId, systemId: ctx.systemId }, select: { mirrorOfId: true } });
  if (!card) throw new KanbanNotFoundError("ไม่พบการ์ดนี้ในบอร์ดของปุ่ม");
  return card.mirrorOfId !== null;
}

// ═══════════════════════════ ปุ่ม (CARD_BUTTON / BOARD_BUTTON) ═══════════════════════════

/**
 * กดปุ่มอัตโนมัติ — EDITOR ของบอร์ดขึ้นไป (คนกดเป็น "ผู้ลงมือ" ⇒ ประวัติขึ้นชื่อคนนั้น ไม่ใช่ระบบ)
 * ไม่มีตัวกันวน 60 วิ โดยตั้งใจ: คนกดเองคือเจตนาชัดเจน กดซ้ำต้องได้ผลซ้ำ
 */
export async function runButton(
  ctx: KanbanCtx,
  actor: KanbanActor,
  ruleId: string,
  input?: { cardId?: string },
): Promise<{ ok: true; skipped: SkippedStep[] }> {
  const rule = await requireRule(ctx, ruleId);
  if (rule.kind !== "CARD_BUTTON" && rule.kind !== "BOARD_BUTTON") throw new KanbanNotFoundError("กฎนี้ไม่ใช่ปุ่มอัตโนมัติ");
  if (!rule.enabled) throw new Error("ปุ่มนี้ถูกปิดใช้งานอยู่");
  await assertBoardRole({ ...ctx, actor }, rule.boardId, "EDITOR");

  let card: RuleCard | null = null;
  if (rule.kind === "CARD_BUTTON") {
    if (!input?.cardId) throw new Error("ปุ่มบนการ์ดต้องระบุการ์ดที่จะทำ");
    card = await loadRuleCard(ctx.tenantId, input.cardId);
    if (!card || card.boardId !== rule.boardId) throw new KanbanNotFoundError("ไม่พบการ์ดนี้ในบอร์ดของปุ่ม");
  }
  const scope = await scopeOfRule(rule, actor.userId, actor);
  if (!scope) throw new KanbanNotFoundError("ไม่พบบอร์ดของปุ่มนี้");
  if (await overQuota(scope.tenantId, scope.boardId, scope.boardName, new Date())) {
    throw limitError(`บอร์ดนี้ใช้โควตากฎอัตโนมัติครบ ${KANBAN_LIMITS.automationRunsPerMonth} ครั้งของเดือนนี้แล้ว`);
  }
  const { status, skipped, detail } = await executeActions(scope, readActions(rule.actions), card, undefined);
  // เหตุของการกดครั้งนี้เอง ไม่อ่านแถวล่าสุดของกฎ (K3r): เขียนประวัติไม่ได้หรือมีคนกดพร้อมกัน = ได้เหตุของรอบอื่น
  if (status === "FAILED") throw new Error(detail ?? "ทำรายการของปุ่มนี้ไม่สำเร็จ");
  return { ok: true, skipped };
}

/**
 * ด่านบทบาทของปุ่ม **ก่อน** ดูสถานะปุ่ม (K2a · REST/แอป) — `runButton` ตรวจ "ปิดอยู่/ไม่ใช่ปุ่ม" ก่อนบทบาทบอร์ด
 * ⇒ คนที่มองไม่เห็นบอร์ดจะได้คำตอบต่างกันตามสถานะปุ่ม (= ยืนยันว่ามีปุ่มนั้นอยู่จริง) · ตัวเดิมไม่แตะ
 */
export async function assertButtonRunnable(ctx: KanbanCtx, actor: KanbanActor, ruleId: string): Promise<{ boardId: string; enabled: boolean; onCard: boolean; actions: { type?: string }[] }> {
  const rule = await requireRule(ctx, ruleId);
  await assertBoardRole({ ...ctx, actor }, rule.boardId, "EDITOR");
  if (rule.kind !== "CARD_BUTTON" && rule.kind !== "BOARD_BUTTON") throw new KanbanNotFoundError("กฎนี้ไม่ใช่ปุ่มอัตโนมัติ");
  // ชนิดดิบตามที่เก็บ (ไม่ผ่าน `readActions` ที่ทิ้งของที่อ่านไม่ออก) — ผู้เรียกใช้ตัดสินสิทธิ์ ชนิดที่ไม่รู้จักต้องมองเห็น
  const actions = (Array.isArray(rule.actions) ? rule.actions : []).map((a) => {
    const type = a && typeof a === "object" && !Array.isArray(a) ? a.type : undefined;
    return typeof type === "string" ? { type } : {};
  });
  return { boardId: rule.boardId, enabled: rule.enabled, onCard: rule.kind === "CARD_BUTTON", actions };
}

/** ปุ่มของบอร์ด/การ์ดที่ควรแสดงบนจอ (VIEWER อ่านได้ แต่กดต้อง EDITOR — ปุ่มโชว์เฉพาะคนที่กดได้) */
export async function listButtons(
  ctx: KanbanCtx,
  actor: KanbanActor,
  boardId: string,
  kind: "CARD_BUTTON" | "BOARD_BUTTON",
): Promise<{ id: string; name: string }[]> {
  const { role } = await assertBoardRole({ ...ctx, actor }, boardId, "VIEWER");
  if (role === "VIEWER") return [];
  const rows = await prisma.automationRule.findMany({
    where: { tenantId: ctx.tenantId, boardId, kind, enabled: true },
    orderBy: { createdAt: "asc" },
    select: { id: true, name: true },
  });
  return rows;
}
