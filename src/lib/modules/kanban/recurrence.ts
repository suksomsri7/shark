// recurrence.ts — กำหนดส่งซ้ำ (K2.7 · พิมพ์เขียว 13-kanban-v2 §13 K2.7 · สัญญา ledger/KANBAN-RUN.md §K2.7)
//
// `parseRecurrenceRule` / `describeRecurrence` / `nextOccurrence` = **pure** (ไม่แตะ prisma/เวลาปัจจุบัน)
// เพื่อให้ข้อสอบยิงตรงได้ + ใช้ซ้ำได้ทั้งฝั่ง server (sweep) และฝั่ง client (แสดงตัวอย่างในฟอร์ม)
// 🔴 ห้าม toLocaleString/getDay() ตรง ๆ — คิดวันไทย (+07:00) ด้วยมือแบบเดียวกับ `Card.tsx`/`fields.ts`/
//    `ThaiDatePicker.tsx` (`reference_thai_date_getday_trap`): เลื่อน ms +7 ชม. แล้วอ่านด้วย getUTC*
//
// `setCardRecurrence`/`sweepRecurringCards` แตะ prisma — อยู่ไฟล์เดียวกันตามสัญญา (ไม่แยกไฟล์)

import type { Prisma } from "@prisma/client";
import { KanbanNotFoundError } from "./access";
import { logActivity } from "./activity-log";
import { prisma } from "./db";
import { assertCardRole } from "./members";
import { errKind } from "./hr-cards";
import { emitCardAssigned } from "./notify";
import { keyBetween, keysBetween } from "./ordering";
import { logOps } from "@/lib/core/ops";
import { emitOutbox } from "@/lib/core/outbox";
import { scheduleDrain } from "@/lib/outbox-consumers";
import { publishBoardSignal, boardSignal } from "./realtime";
import { withSweepLine, type SweepTally } from "./sweep-log";
import type { KanbanActor, KanbanCtx } from "./types";
import { repeatAssigneeTargets } from "./watch";

const BKK_OFFSET_MS = 7 * 60 * 60 * 1000;
const DAY_MS = 86_400_000;
/** ลำดับ ISO ของวันในสัปดาห์ — จันทร์ = 0 … อาทิตย์ = 6 (ตรงกับโค้ด BYDAY ของ RRULE) */
const WEEK_ORDER = ["MO", "TU", "WE", "TH", "FR", "SA", "SU"] as const;
const DAY_TH: Record<string, string> = { MO: "จันทร์", TU: "อังคาร", WE: "พุธ", TH: "พฤหัสบดี", FR: "ศุกร์", SA: "เสาร์", SU: "อาทิตย์" };

// ═══════════════════════════ pure: parse / describe / next ═══════════════════════════

export type RecurrenceFreq = "DAILY" | "WEEKLY" | "MONTHLY";

export type ParsedRecurrence = {
  freq: RecurrenceFreq;
  interval: number;
  /** เฉพาะ WEEKLY — โค้ดวัน ("MO".."SU") อย่างน้อย 1 ตัว */
  byDay?: string[];
  /** เฉพาะ MONTHLY — วันที่ 1-31 */
  byMonthDay?: number;
};

/**
 * รับ subset ของ RRULE เท่านั้น: `FREQ=DAILY[;INTERVAL=n]` · `FREQ=WEEKLY;BYDAY=MO,TH[;INTERVAL=n]` ·
 * `FREQ=MONTHLY;BYMONTHDAY=d[;INTERVAL=n]` — รูปแบบอื่น/ว่าง/ไม่มี BYDAY(WEEKLY)/INTERVAL<1/BYMONTHDAY นอกช่วง
 * → throw ข้อความไทย
 */
export function parseRecurrenceRule(rule: string): ParsedRecurrence {
  const s = (rule ?? "").trim();
  if (!s) throw new Error("รูปแบบการเกิดซ้ำไม่ถูกต้อง");
  const map: Record<string, string> = {};
  for (const part of s.split(";").map((p) => p.trim()).filter(Boolean)) {
    const eq = part.indexOf("=");
    if (eq < 0) throw new Error("รูปแบบการเกิดซ้ำไม่ถูกต้อง — ต้องเป็น FREQ=... คั่นด้วย ;");
    map[part.slice(0, eq).trim().toUpperCase()] = part.slice(eq + 1).trim();
  }
  const freq = map.FREQ;
  if (freq !== "DAILY" && freq !== "WEEKLY" && freq !== "MONTHLY") {
    throw new Error("รองรับเฉพาะกำหนดส่งซ้ำแบบรายวัน/รายสัปดาห์/รายเดือนเท่านั้น");
  }
  const interval = map.INTERVAL !== undefined ? Number(map.INTERVAL) : 1;
  if (!Number.isInteger(interval) || interval < 1) {
    throw new Error("ระบุจำนวนรอบ (ทุก n วัน/สัปดาห์/เดือน) ต้องเป็นจำนวนเต็มตั้งแต่ 1 ขึ้นไป");
  }
  if (freq === "WEEKLY") {
    if (!map.BYDAY) throw new Error("กำหนดส่งซ้ำรายสัปดาห์ต้องระบุวันของสัปดาห์");
    const byDay = map.BYDAY.split(",").map((d) => d.trim().toUpperCase()).filter(Boolean);
    if (byDay.length === 0 || byDay.some((d) => !WEEK_ORDER.includes(d as (typeof WEEK_ORDER)[number]))) {
      throw new Error("วันของสัปดาห์ไม่ถูกต้อง — ใช้ได้เฉพาะ MO/TU/WE/TH/FR/SA/SU");
    }
    return { freq: "WEEKLY", interval, byDay };
  }
  if (freq === "MONTHLY") {
    const byMonthDay = Number(map.BYMONTHDAY);
    if (!map.BYMONTHDAY || !Number.isInteger(byMonthDay) || byMonthDay < 1 || byMonthDay > 31) {
      throw new Error("วันที่ของเดือนต้องเป็นจำนวนเต็มระหว่าง 1-31");
    }
    return { freq: "MONTHLY", interval, byMonthDay };
  }
  return { freq: "DAILY", interval };
}

/** ประโยคไทยของกฎ — "ทุกวัน" · "ทุก 2 วัน" · "ทุกวันจันทร์" · "ทุกวันจันทร์และพฤหัสบดี" · "ทุก 2 สัปดาห์ วันจันทร์" · "ทุกวันที่ 15 ของเดือน" */
export function describeRecurrence(rule: string): string {
  const p = parseRecurrenceRule(rule);
  if (p.freq === "DAILY") return p.interval === 1 ? "ทุกวัน" : `ทุก ${p.interval} วัน`;
  if (p.freq === "WEEKLY") {
    const days = (p.byDay ?? []).map((d) => DAY_TH[d] ?? d);
    const daysText = days.length <= 1 ? (days[0] ?? "") : `${days.slice(0, -1).join("")}และ${days[days.length - 1]}`;
    return p.interval === 1 ? `ทุกวัน${daysText}` : `ทุก ${p.interval} สัปดาห์ วัน${daysText}`;
  }
  return `ทุกวันที่ ${p.byMonthDay} ของเดือน`;
}

type BkkParts = { year: number; month: number; day: number; hour: number; minute: number; second: number; weekday: number; dayIndex: number };

function bkk(ms: number): BkkParts {
  const d = new Date(ms + BKK_OFFSET_MS);
  return {
    year: d.getUTCFullYear(),
    month: d.getUTCMonth(),
    day: d.getUTCDate(),
    hour: d.getUTCHours(),
    minute: d.getUTCMinutes(),
    second: d.getUTCSeconds(),
    weekday: d.getUTCDay(),
    dayIndex: Math.floor((ms + BKK_OFFSET_MS) / DAY_MS),
  };
}

/**
 * วันไทย (yyyy-mm-dd) ของ dayIndex — ใช้ทำ recurrenceKey
 * `dayIndex * DAY_MS` คือจุดเริ่มวันนั้นพอดีในไทม์ไลน์ที่เลื่อน +7 ชม.แล้ว ⇒ อ่าน UTC getters ตรง ๆ ได้เลย
 * (เทียบเท่า `new Date(ms + BKK_OFFSET_MS).toISOString().slice(0,10)` ของ oracle แต่ไม่ต้องมี Date เดิม)
 */
function bkkDateStrOfIndex(dayIndex: number): string {
  const d = new Date(dayIndex * DAY_MS);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
}

/** สร้าง Date จาก dayIndex(ไทย) + เวลาไทยที่กำหนด (ใช้คงเวลาเดิมของการ์ดแม่) */
function fromBkkDayIndexAndTime(dayIndex: number, hour: number, minute: number, second: number): Date {
  const ms = dayIndex * DAY_MS + hour * 3_600_000 + minute * 60_000 + second * 1000 - BKK_OFFSET_MS;
  return new Date(ms);
}

/** วันสัปดาห์แบบ ISO ของ getUTCDay() — จันทร์=0 … อาทิตย์=6 */
function isoWeekday(getUTCDayValue: number): number {
  return (getUTCDayValue + 6) % 7;
}

/** จำนวนวันของเดือน (year/month แบบ 0-11) — ใช้ clamp BYMONTHDAY ที่เกินเดือนสั้น (เช่น 31 ในเดือน 30 วัน) */
function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
}

/**
 * candidate ตรงกับกฎไหม เทียบกับ "จุดอ้างอิง" (anchor = วันแรกของงานประจำ เช่น dueAt ของการ์ดแม่)
 * candidate ต้องอยู่ **หลัง** anchor เสมอ (strict — anchor เองคือรอบแรก ไม่นับซ้ำ)
 */
function matchesRule(p: ParsedRecurrence, anchor: BkkParts, candidate: BkkParts): boolean {
  if (candidate.dayIndex <= anchor.dayIndex) return false;
  if (p.freq === "DAILY") {
    return (candidate.dayIndex - anchor.dayIndex) % p.interval === 0;
  }
  if (p.freq === "WEEKLY") {
    const anchorWeekStart = anchor.dayIndex - isoWeekday(anchor.weekday);
    const candWeekStart = candidate.dayIndex - isoWeekday(candidate.weekday);
    const weeksDiff = (candWeekStart - anchorWeekStart) / 7;
    if (!Number.isInteger(weeksDiff) || weeksDiff < 0 || weeksDiff % p.interval !== 0) return false;
    const code = WEEK_ORDER[isoWeekday(candidate.weekday)];
    return (p.byDay ?? []).includes(code);
  }
  // MONTHLY
  const monthsDiff = (candidate.year - anchor.year) * 12 + (candidate.month - anchor.month);
  if (monthsDiff < 0 || monthsDiff % p.interval !== 0) return false;
  const targetDay = Math.min(p.byMonthDay ?? 1, daysInMonth(candidate.year, candidate.month));
  return candidate.day === targetDay;
}

/**
 * วันที่ครบกำหนดถัดไป **หลัง** `after` (strict) ตามกฎ — คงเวลา (ชั่วโมง:นาที ไทย) ของ `after`
 * ค้นหาทีละวันไทยไปข้างหน้าไม่เกิน 400 วัน (พอสำหรับ DAILY/WEEKLY/MONTHLY ทุก interval ที่รองรับ)
 */
export function nextOccurrence(rule: string, after: Date): Date {
  const p = parseRecurrenceRule(rule);
  const anchor = bkk(after.getTime());
  for (let i = 1; i <= 400; i++) {
    const candMs = fromBkkDayIndexAndTime(anchor.dayIndex + i, anchor.hour, anchor.minute, anchor.second).getTime();
    const cand = bkk(candMs);
    if (matchesRule(p, anchor, cand)) return new Date(candMs);
  }
  throw new Error("หาไม่พบวันครบกำหนดถัดไปของกำหนดส่งซ้ำนี้");
}

// ═══════════════════════════ ตั้ง/ล้าง กำหนดส่งซ้ำของการ์ด (EDITOR) ═══════════════════════════

function actorUserIdOf(ctx: KanbanCtx, actor?: KanbanActor): string | null {
  return ctx.actorUserId ?? actor?.userId ?? null;
}

/**
 * ตั้ง/ล้างกำหนดส่งซ้ำของการ์ด — EDITOR ของบอร์ดขึ้นไป
 * การ์ดไม่มีกำหนดส่ง → throw ไทย (ไม่รู้จะนับรอบจากวันไหน) · กฎผิดรูป → throw (จาก `parseRecurrenceRule`)
 */
export async function setCardRecurrence(
  ctx: KanbanCtx,
  actor: KanbanActor | undefined,
  cardId: string,
  rule: string | null,
): Promise<void> {
  const { boardId } = await assertCardRole(ctx, cardId, "EDITOR");
  const card = await prisma.kanbanCard.findFirst({
    where: { id: cardId, tenantId: ctx.tenantId, systemId: ctx.systemId },
    select: { id: true, dueAt: true },
  });
  if (!card) throw new KanbanNotFoundError("ไม่พบการ์ดนี้");
  if (rule !== null) {
    if (!card.dueAt) throw new Error("ตั้งกำหนดส่งก่อน แล้วจึงตั้งกำหนดส่งซ้ำได้");
    parseRecurrenceRule(rule); // throw ไทยถ้ากฎผิด — ไม่เขียนอะไรถ้ายังไม่ผ่าน
  }
  await prisma.$transaction(async (tx) => {
    await tx.kanbanCard.update({ where: { id: card.id }, data: { recurrenceRule: rule } });
    await logActivity(tx, {
      tenantId: ctx.tenantId,
      boardId,
      cardId: card.id,
      actorUserId: actorUserIdOf(ctx, actor),
      type: "CARD_UPDATED",
      data: { recurrence: rule },
    });
  });
  await publishBoardSignal(ctx, boardId, boardSignal({ type: "card.updated", boardId, cardId: card.id }));
}

/**
 * ใบที่ตั้งทำซ้ำแล้วไม่มีผล (K3s): ใบสะท้อน (กฎของจริงอยู่ที่ต้นฉบับ) · ใบที่งานซ้ำสร้าง (ตัวกวาดข้ามใบลูกเสมอ)
 * คืนเหตุให้คนอ่าน · `null` = ตั้งได้ · ล้างกฎบนใบลูกทำได้ (ใบนั้นไม่ซ้ำอยู่แล้ว คำตอบจึงจริง) แต่ล้างที่ใบสะท้อนไม่ได้ (ต้นฉบับยังซ้ำต่อ)
 * ตรวจสิทธิ์ก่อนเสมอ (404/403) · ปุ่มเว็บเรียก `setCardRecurrence` ตรง ไม่ผ่านที่นี่
 */
export async function whyCannotRepeat(ctx: KanbanCtx, cardId: string, rule: string | null): Promise<string | null> {
  await assertCardRole(ctx, cardId, "EDITOR");
  const card = await prisma.kanbanCard.findFirst({ where: { id: cardId, tenantId: ctx.tenantId, systemId: ctx.systemId }, select: { mirrorOfId: true, recurrenceParentId: true } });
  if (card?.mirrorOfId) return "การ์ดนี้เป็นการ์ดสะท้อน — ตั้งหรือเลิกทำซ้ำที่การ์ดต้นฉบับ";
  if (card?.recurrenceParentId && rule !== null) return "การ์ดนี้ถูกสร้างจากงานซ้ำ จึงทำซ้ำต่อเองไม่ได้ — ตั้งที่การ์ดต้นทางของงานซ้ำ";
  return null;
}

// ═══════════════════════════ cron: สร้างการ์ดลูกของงานประจำ ═══════════════════════════

type RecurringParent = {
  id: string;
  tenantId: string;
  systemId: string;
  boardId: string;
  columnId: string;
  title: string;
  description: string | null;
  dueAt: Date;
  reminderMinutesBefore: number | null;
  recurrenceRule: string;
  createdById: string | null;
  assigneeUserId: string | null;
};

/** คอลัมน์แรก (active) ของบอร์ด — เรียงแบบเดียวกับที่ใช้ทั้งโมดูล (position → sortOrder → createdAt) */
async function firstActiveColumnId(tenantId: string, systemId: string, boardId: string): Promise<string | null> {
  const col = await prisma.kanbanColumn.findFirst({
    where: { boardId, tenantId, systemId, status: "ACTIVE" },
    orderBy: [{ position: { sort: "asc", nulls: "first" } }, { sortOrder: "asc" }, { createdAt: "asc" }],
    select: { id: true },
  });
  return col?.id ?? null;
}

function isUniqueConstraintError(e: unknown): boolean {
  return !!e && typeof e === "object" && "code" in e && (e as { code?: string }).code === "P2002";
}

/**
 * สร้างการ์ดลูก 1 ใบของงานประจำ `parent` สำหรับวันไทยที่ตรงกับ `key` · `bornAt` = เวลาของรอบที่สร้าง (ใบเตือนใช้ตัดสินว่าเลยเวลาเตือนตั้งแต่เกิดไหม — `reminders.ts` `bornLate`)
 * `created` = สร้างสำเร็จ · `exists` = ชนกับที่มีอยู่แล้ว (unique — cron ซ้อน) · `no-column` = บอร์ดไม่มีคอลัมน์ที่ใช้งานได้
 */
async function createRecurringChild(parent: RecurringParent, key: string, dueAt: Date, bornAt: Date): Promise<"created" | "exists" | "no-column"> {
  const columnId = await firstActiveColumnId(parent.tenantId, parent.systemId, parent.boardId);
  if (!columnId) return "no-column"; // คอลัมน์สุดท้ายเพิ่งถูกเก็บระหว่างรอบ — ตัวกวาดคัดบอร์ดแบบนี้ออกก่อนแล้ว

  const [labelRows, people, checklists, fieldValueRows] = await Promise.all([
    prisma.kanbanCardLabel.findMany({ where: { cardId: parent.id }, select: { labelId: true } }),
    prisma.kanbanCardAssignee.findMany({ where: { cardId: parent.id }, orderBy: [{ assignedAt: "asc" }, { userId: "asc" }], select: { userId: true } }),
    prisma.kanbanChecklist.findMany({
      where: { cardId: parent.id },
      orderBy: { position: "asc" },
      include: { items: { orderBy: { position: "asc" }, select: { text: true } } },
    }),
    prisma.kanbanCustomFieldValue.findMany({ where: { cardId: parent.id } }),
  ]);
  // คนหลักของลูก = คนหลักของแม่ (K3y R1) — เดิมใช้แถวแรกที่ฐานคืนมาโดยไม่เรียง จึงเป็นคนอื่นได้
  const assigneeRows = [...people.filter((a) => a.userId === parent.assigneeUserId), ...people.filter((a) => a.userId !== parent.assigneeUserId)];

  let child: { id: string };
  try {
    child = await prisma.$transaction(async (tx) => {
      const last = await tx.kanbanCard.findFirst({
        where: { columnId, tenantId: parent.tenantId, systemId: parent.systemId, status: "ACTIVE", position: { not: null } },
        orderBy: { position: "desc" },
        select: { position: true },
      });
      const position = keyBetween(last?.position ?? null, null);
      const seq = await tx.$queryRaw<{ cardNoSeq: number }[]>`
        UPDATE "KanbanBoard" SET "cardNoSeq" = "cardNoSeq" + 1 WHERE id = ${parent.boardId} RETURNING "cardNoSeq"
      `;
      const row = await tx.kanbanCard.create({
        data: {
          tenantId: parent.tenantId,
          systemId: parent.systemId,
          boardId: parent.boardId,
          columnId,
          title: parent.title,
          description: parent.description,
          dueAt,
          reminderMinutesBefore: parent.reminderMinutesBefore,
          sortOrder: 0,
          position,
          cardNo: seq[0]?.cardNoSeq ?? null,
          sourceType: "AUTOMATION",
          sourceId: parent.id,
          recurrenceParentId: parent.id,
          recurrenceKey: key,
          createdAt: bornAt,
          createdById: parent.createdById,
        },
      });
      if (labelRows.length > 0) {
        await tx.kanbanCardLabel.createMany({
          data: labelRows.map((l) => ({ cardId: row.id, labelId: l.labelId, tenantId: parent.tenantId })),
          skipDuplicates: true,
        });
      }
      if (assigneeRows.length > 0) {
        // งานประจำก๊อปผู้รับผิดชอบเดิม (D19) — ต้องโผล่ใน "งานของฉัน" ของคนเดิมเองโดยไม่ต้องมอบใหม่
        await tx.kanbanCardAssignee.createMany({
          // `assignedAt` = เวลาเกิดพอดี: ตัวส่งใบ "ได้รับมอบหมาย" ตอนเช้าใช้แยกจากคนที่ถูกมอบทีหลัง ซึ่งได้ใบไปแล้วตอนนั้น (K3v · `reminders.ts`)
          data: assigneeRows.map((a) => ({ cardId: row.id, userId: a.userId, tenantId: parent.tenantId, assignedAt: bornAt })),
          skipDuplicates: true,
        });
        await tx.kanbanCard.update({ where: { id: row.id }, data: { assigneeUserId: assigneeRows[0]!.userId } });
      }
      const checklistPositions = keysBetween(null, null, checklists.length);
      for (const [ci, cl] of checklists.entries()) {
        const newChecklist = await tx.kanbanChecklist.create({
          data: { tenantId: parent.tenantId, cardId: row.id, title: cl.title, position: checklistPositions[ci]! },
        });
        if (cl.items.length > 0) {
          const itemPositions = keysBetween(null, null, cl.items.length);
          await tx.kanbanChecklistItem.createMany({
            data: cl.items.map((it, i) => ({
              tenantId: parent.tenantId,
              checklistId: newChecklist.id,
              text: it.text,
              position: itemPositions[i]!,
              done: false,
            })),
          });
        }
      }
      if (fieldValueRows.length > 0) {
        await tx.kanbanCustomFieldValue.createMany({
          data: fieldValueRows.map((v) => ({
            tenantId: parent.tenantId,
            cardId: row.id,
            fieldId: v.fieldId,
            valueText: v.valueText,
            valueNumber: v.valueNumber,
            valueDate: v.valueDate,
            valueBool: v.valueBool,
            valueOption: v.valueOption,
          })),
        });
      }
      await logActivity(tx, {
        tenantId: parent.tenantId,
        boardId: parent.boardId,
        cardId: row.id,
        actorUserId: null,
        type: "CARD_CREATED",
        data: { title: row.title, columnId, sourceType: "AUTOMATION", recurrenceParentId: parent.id, dueAt: dueAt.toISOString(), reminderMinutesBefore: parent.reminderMinutesBefore, assignNotice: "morning" }, // `reminders.ts` ใช้: `dueAt` `reminderMinutesBefore` ดูว่าคนแก้เวลาหลังเกิดไหม (K3t) · `assignNotice` = ใบมอบหมายยังไม่ส่ง (K3v — ลูกที่เกิดก่อนนั้นแจ้งไปแล้วตอนเกิด)
      });
      await emitOutbox(tx, {
        tenantId: parent.tenantId,
        systemId: parent.systemId,
        type: "kanban.card.created",
        idempotencyKey: `kanban.card.created#${row.id}`,
        payload: { cardId: row.id, boardId: parent.boardId, columnId, cardNo: row.cardNo, title: row.title, sourceType: row.sourceType },
      });
      return row;
    });
  } catch (e) {
    // ชนกัน (cron ซ้อน) — ลูกของวันนี้มีแล้วจริง = นับเป็น 0 ไม่ throw · ชนดัชนีอื่น (เช่น เลขการ์ด) = ลูกไม่เกิด ต้องนับว่าล้ม (K3r)
    if (isUniqueConstraintError(e) && (await prisma.kanbanCard.count({ where: { recurrenceParentId: parent.id, recurrenceKey: key } })) > 0) return "exists";
    throw e;
  }

  // ลูกเกิดแล้ว — งานต่อจากนี้ล้ม = ลงบันทึกแล้วไปต่อ ไม่ใช่เหตุให้นับว่าไม่เกิดหรือสร้างซ้ำ (K3r R1)
  const quiet = (run: () => Promise<unknown>) =>
    run().catch((e) => logOps("WARN", "kanban.recurrence", "งานประจำ: การ์ดเกิดแล้ว แต่ส่งเหตุการณ์มอบหมายไม่สำเร็จ", { tenantId: parent.tenantId, detail: `${child.id} ${errKind(e)}` }));
  // 🔴 มติเจ้าของ 31 ธ.ค. (K3v): ใบแจ้ง "ได้รับมอบหมาย" ไม่ออกตอนนี้ (ตีสาม) — `reminders.ts` ส่งตอนเช้าของร้าน · เหตุการณ์ของกฎ/เว็บฮุคออกตอนเกิดเหมือนเดิม
  await quiet(async () => {
    // K3f (r1): แม่ถูกย้ายไปบอร์ดที่ผู้รับมองไม่เห็น = ไม่ส่งชื่อบอร์ดนั้นพร้อมลิงก์ที่เปิดไม่ได้
    for (const userId of await repeatAssigneeTargets(parent.tenantId, child.id, assigneeRows.map((a) => a.userId))) {
      await quiet(() => emitCardAssigned(parent.tenantId, parent.systemId, { id: child.id, boardId: parent.boardId }, userId));
    }
    scheduleDrain();
  });
  await publishBoardSignal({ tenantId: parent.tenantId }, parent.boardId, boardSignal({ type: "card.created", boardId: parent.boardId, cardId: child.id, columnId })); // ไม่โยนอยู่แล้ว
  return "created";
}

/**
 * เวลาที่ตัวกวาดหนึ่งใช้ได้มากที่สุดไม่ว่ากรณีใด (K3t · งานประจำและกฎอัตโนมัติใช้ค่าเดียวกัน) — `ms` ข้างล่างมีผลเมื่อครบ `untimed` หรือมีใบล้มเท่านั้น งานที่ช้าแต่ไม่ล้มจึงเคยลากได้หลายสิบนาที
 * `/api/cron/tick` ถูกตัดที่ 300 วินาที: งานประจำ 90 + กฎวันครบกำหนด 90 + เลยกำหนด 60 (`SWEEP_LIMITS.ms`) = 240 ก่อนนับส่วนที่เกินข้างล่าง
 * เกินได้อีก (K3u): งานประจำ = การ์ดหนึ่งใบ · กฎ = หนึ่ง**ขั้น** (เว็บฮุค ≤ 8 วินาที = หาชื่อโดเมน 1.5 สองรอบ + ส่ง 5) ไม่ใช่ทั้งกฎ 20 ขั้น + ช่วงผ่อนของขั้นที่ไม่ใช่เว็บฮุค 8 กับขั้นสุดท้ายในนั้น (`RULE_LIMITS.grace` · K3u R1) + นับกฎที่เหลือ ≤ 10 · เลยกำหนด = การ์ดหนึ่งใบ — ตารางรวมอยู่ใน `K3u-notes.md`
 */
export const SWEEP_HARD_MS = 90_000;

/**
 * เพดานของหนึ่งรอบ (K3r · แบบเดียวกับใบเตือน `SWEEP_LIMITS` · เป็น object ให้ข้อสอบลดค่าได้)
 * `perTenant`/`total` นับลูกที่สร้างหรือล้ม · `group` = จำนวนที่ร้านหนึ่งได้ทำต่อหนึ่งคิว · `scan` = แม่ที่อ่านรหัสต่อร้าน · `ms` รวมการลองซ้ำ
 * `untimed` (K3r R1) = นาฬิกาเริ่มมีผลหลังสร้างได้เท่านี้: ก่อน K3r 500 ใบแรกไม่มีเพดานเวลา และ ~100 ms/ใบ × 60 วินาที ≈ 600 ใบเท่านั้น — การ์ดที่มีเช็กลิสต์ช้ากว่านั้นจะได้น้อยกว่าเดิม
 *   มีใบล้มแล้ว = นาฬิกามีผลทันที (ฐานที่ค้างใบละหลายวินาทีต้องไม่ลากงานอื่นของ cron · ก่อน K3r ใบแรกที่ล้มก็หยุดทั้งรอบ จึงไม่แย่กว่าเดิม)
 * `hard` = `SWEEP_HARD_MS`
 */
export const RECUR_LIMITS = { perTenant: 500, total: 3000, group: 20, scan: 20_000, ms: 60_000, untimed: 500, hard: SWEEP_HARD_MS };

/**
 * หมุนจุดเริ่มตามวัน — ก้าวด้วยอัตราส่วนทอง ⇒ งานรายสัปดาห์/รายเดือนที่เจอตัวกวาดทุก 7 หรือ ~30 วัน ก็ไม่ได้จุดเริ่มเดิมซ้ำ
 * (ก้าวคงที่แบบ วัน × เพดาน หารลงตัวกับจำนวนใบได้ แล้วใบท้ายแถวอดตลอดไป)
 */
export function fromTurn<T>(rows: T[], dayIndex: number): T[] {
  const at = Math.floor(((dayIndex * 0.6180339887498949) % 1) * rows.length);
  return [...rows.slice(at), ...rows.slice(0, at)];
}

/**
 * กวาดการ์ดแม่ทุกใบ (ทุกร้าน) ที่ถึงรอบวันนี้ → สร้างการ์ดลูก 1 ใบต่อใบ · idempotent ผ่าน
 * `recurrenceKey = kanban.recur.{parentId}.{yyyy-mm-dd ไทย}` (unique DB กันซ้ำเมื่อ cron ทำงานซ้อน)
 * เรียกจาก `runDailyCron` ใน try/catch ของตัวเอง · **`now` ต้องมาจากผู้เรียกเสมอ ห้ามใช้ `new Date()` ภายใน**
 *
 * 🔴 K3r: รอบของวันหนึ่งกวาดครั้งเดียว และพรุ่งนี้ใบรายสัปดาห์/รายเดือนไม่ตรงรอบแล้ว ⇒ ใบที่ไม่ถูกหยิบวันนี้ = ลูกของวันนี้**ไม่เกิด** (ไม่ใช่แค่ช้า) จึงต้อง
 *   · คัดใบที่ถึงรอบก่อนนับเพดาน (เดิมหยิบแม่ 500 ใบแรกของทั้งระบบโดยไม่ดูรอบ) · ร้านละก้อนวนกันไป ร้านเดียวกินโควตาของร้านอื่นไม่ได้
 *   · ใบหนึ่งล้ม = ใบอื่นไปต่อ (เดิมล้มใบเดียวหยุดทั้งระบบ) ลองอีกครั้งท้ายรอบ แล้วลงบันทึก — รหัสการ์ดกับชนิด error เท่านั้น
 *   · เรียงกำหนดส่งเก่าสุดก่อน แล้ว `id` · ร้านที่มีมากกว่าหนึ่งคิวหมุนจุดเริ่มทุกวัน ⇒ ใบที่ล้มซ้ำค้างหัวแถวไม่ได้
 *   · อ่านก้อนหนึ่งของร้านไม่ได้ = ร้านกลับเข้าคิวลองก้อนนั้นอีกครั้ง ยังไม่ได้ = ใบที่เหลือนับว่าทำไม่ครบ (K3t · เดิมหายทั้งวันโดยไม่ถูกนับ)
 *   · บอร์ดที่ไม่มีคอลัมน์ใช้งานสร้างใบไม่ได้: คัดออกก่อน (ไม่กินเพดานและเวลา ไม่นับว่าทำไม่ครบ) แล้วลง WARN พร้อมจำนวน (K3t)
 * กวาดซ้ำในวันเดียวกัน = เก็บใบที่ยังไม่ได้ทำต่อ ใบที่ทำแล้วไม่กินโควตา
 */
export async function sweepRecurringCards(now: Date, opts: { parentIds?: string[] } = {}): Promise<number> {
  // ส่งช่องจำกัดต่อแบบระบุชื่อ: ข้อสอบบนฐานร่วมอ่านตัวฟังก์ชันว่าจำกัดได้จริงก่อนเรียก (กันกวาดร้านอื่น)
  return withSweepLine("recurring", (tally) => makeDueChildren(now, { parentIds: opts.parentIds }, tally));
}

async function makeDueChildren(now: Date, opts: { parentIds?: string[] }, tally: SweepTally): Promise<number> {
  const nowBkk = bkk(now.getTime());
  const todayKey = bkkDateStrOfIndex(nowBkk.dayIndex);
  const until = Date.now() + RECUR_LIMITS.ms;
  const hardUntil = Date.now() + RECUR_LIMITS.hard;
  let created = 0;
  let trouble = false;
  const timeUp = () => Date.now() >= hardUntil || (Date.now() >= until && (trouble || created >= RECUR_LIMITS.untimed));
  const keyOf = (id: string) => `kanban.recur.${id}.${todayKey}`;
  const NO_COLUMN = { columns: { none: { status: "ACTIVE" } } } satisfies Prisma.KanbanBoardWhereInput;
  const recurring = {
    ...(opts.parentIds ? { id: { in: opts.parentIds } } : {}), // เฉพาะข้อสอบบนฐานร่วม — cron ไม่ส่ง
    status: "ACTIVE",
    recurrenceRule: { not: null },
    recurrenceParentId: null,
    dueAt: { lt: fromBkkDayIndexAndTime(nowBkk.dayIndex, 0, 0, 0) }, // วันของแม่เองคือรอบแรก (`matchesRule` นับเฉพาะวันหลังจากนั้น)
  } satisfies Prisma.KanbanCardWhereInput;
  const where = { ...recurring, board: { status: "ACTIVE", NOT: NO_COLUMN } } satisfies Prisma.KanbanCardWhereInput;
  const isDue = (p: { dueAt: Date | null; recurrenceRule: string | null }): p is { dueAt: Date; recurrenceRule: string } => {
    if (!p.dueAt || !p.recurrenceRule) return false;
    try {
      return matchesRule(parseRecurrenceRule(p.recurrenceRule), bkk(p.dueAt.getTime()), nowBkk);
    } catch {
      return false; // กฎเสีย (ไม่ควรเกิดเพราะ setCardRecurrence ตรวจก่อนเขียนแล้ว) — ข้ามอย่างปลอดภัย
    }
  };
  /** แม่ที่ยังต้องสร้างลูกของวันนี้ อ่านสด — ถูกเก็บ/บอร์ดเข้าคลัง/เลื่อนวัน/เอากฎออกแล้ว = ไม่อยู่ในผล */
  const readDue = async (ids: string[]): Promise<Map<string, RecurringParent>> => {
    const rows = await prisma.kanbanCard.findMany({
      where: { AND: [where, { id: { in: ids } }] },
      select: { id: true, tenantId: true, systemId: true, boardId: true, columnId: true, title: true, description: true, dueAt: true, reminderMinutesBefore: true, recurrenceRule: true, createdById: true, assigneeUserId: true },
    });
    return new Map(rows.flatMap((p) => (isDue(p) ? [[p.id, { ...p, dueAt: p.dueAt, recurrenceRule: p.recurrenceRule }] as const] : [])));
  };
  /** ใบที่ถึงรอบแต่บอร์ดไม่มีคอลัมน์ใช้งาน (รหัสแม่ → ร้าน) */
  const noColumn = new Map<string, string>();
  const make = async (p: RecurringParent): Promise<boolean> => {
    const at = bkk(p.dueAt.getTime());
    const result = await createRecurringChild(p, keyOf(p.id), fromBkkDayIndexAndTime(nowBkk.dayIndex, at.hour, at.minute, at.second), now);
    if (result === "no-column") noColumn.set(p.id, p.tenantId);
    return result === "created";
  };

  const shops = await prisma.kanbanCard.groupBy({ by: ["tenantId"], where, orderBy: { tenantId: "asc" } });
  const queue: { tenantId: string; ids?: string[]; used: number; stumbled?: boolean }[] = fromTurn(shops, nowBkk.dayIndex).map((s) => ({ tenantId: s.tenantId, used: 0 }));
  const retry: RecurringParent[] = [];
  const unfinished: { tenantId: string; ids?: string[] }[] = [];
  const unread: { tenantId: string; cards: number }[] = [];
  let total = 0;
  for (let q = queue.shift(); q; q = queue.shift()) {
    if (total >= RECUR_LIMITS.total || timeUp()) {
      unfinished.push(q);
      continue;
    }
    try {
      if (!q.ids) {
        const rows = await prisma.kanbanCard.findMany({ where: { AND: [where, { tenantId: q.tenantId }] }, select: { id: true, dueAt: true, recurrenceRule: true }, orderBy: [{ dueAt: "asc" }, { id: "asc" }], take: RECUR_LIMITS.scan });
        if (rows.length >= RECUR_LIMITS.scan) unread.push({ tenantId: q.tenantId, cards: (await prisma.kanbanCard.count({ where: { AND: [where, { tenantId: q.tenantId }] } })) - rows.length });
        const ids = rows.filter(isDue).map((r) => r.id);
        q.ids = ids.length > Math.min(RECUR_LIMITS.group, RECUR_LIMITS.perTenant) ? fromTurn(ids, nowBkk.dayIndex) : ids;
        if (ids.length > 0) tally.shops.add(q.tenantId);
      }
      const ids = q.ids.slice(0, RECUR_LIMITS.group);
      // อ่านสดทุกคิว — บางใบถูกเก็บ/เลื่อนวัน/สร้างลูกไปแล้วระหว่างรอ
      const [parents, kids] = await Promise.all([
        readDue(ids),
        prisma.kanbanCard.findMany({ where: { tenantId: q.tenantId, recurrenceParentId: { in: ids }, recurrenceKey: { in: ids.map(keyOf) } }, select: { recurrenceParentId: true } }),
      ]);
      const made = new Set(kids.map((k) => k.recurrenceParentId));
      for (const id of ids) {
        const parent = parents.get(id);
        if (parent && !made.has(id)) {
          if (q.used >= RECUR_LIMITS.perTenant || total >= RECUR_LIMITS.total || timeUp()) break;
          try {
            if (await make(parent)) {
              created++;
              tally.done++;
              q.used++;
              total++;
            } else tally.skipped++;
          } catch {
            trouble = true;
            q.used++;
            total++;
            retry.push(parent);
          }
        } else tally.skipped++; // มีลูกของวันนี้แล้ว หรือระหว่างรอถูกเก็บ/เลื่อน
        q.ids.shift();
      }
      q.stumbled = false;
      if (q.ids.length === 0) continue;
      if (q.used < RECUR_LIMITS.perTenant) queue.push(q);
      else unfinished.push(q);
    } catch (e) {
      trouble = true;
      if (!q.stumbled) {
        queue.push({ ...q, stumbled: true });
        continue;
      }
      unfinished.push(q);
      await logOps("ERROR", "kanban.recurrence", "งานประจำ: อ่านงานของร้านนี้ไม่ได้หลังลองซ้ำ — ใบที่เหลือยังไม่ได้สร้าง", { tenantId: q.tenantId, detail: errKind(e) });
    }
  }

  const failed = new Map<string, string[]>();
  for (const p of retry) {
    let why = "หมดเวลาก่อนลองซ้ำ";
    try {
      if (!timeUp()) {
        const fresh = (await readDue([p.id])).get(p.id); // ระหว่างรอ แม่อาจถูกเก็บหรือเลิกทำซ้ำแล้ว = ไม่ต้องสร้าง
        if (fresh && (await make(fresh))) {
          created++;
          tally.done++;
        } else tally.skipped++;
        continue;
      }
    } catch (e) {
      why = errKind(e);
    }
    failed.set(p.tenantId, [...(failed.get(p.tenantId) ?? []), `${p.id} ${why}`]);
    tally.failed++;
  }
  for (const [tenantId, list] of failed) {
    await logOps("ERROR", "kanban.recurrence", `งานประจำ: ${list.length} ใบที่สร้างการ์ดของวันนี้ไม่สำเร็จหลังลองซ้ำ`, { tenantId, detail: list.slice(0, 20).join(" · ") });
  }
  // ใบที่เหลือของวันนี้ไม่เกิดย้อนหลัง ⇒ ERROR (ส่งเมลถึงผู้ดูแลระบบ) · แหล่งแยก เพราะเมลหนึ่งแหล่งส่งได้ชั่วโมงละฉบับ ใบที่ล้มข้างบนจะบังเรื่องนี้
  const cut = async (message: string, shops: { tenantId: string; cards: number }[]) =>
    logOps("ERROR", "kanban.recurrence.cut", message, { detail: shops.slice(0, 20).map((x) => `${x.tenantId} ${x.cards}`).join(" · ") });
  tally.leftShops = unfinished.length;
  tally.left = unfinished.reduce((n, q) => n + (q.ids?.length ?? 0), 0);
  if (unfinished.length > 0) {
    try {
      const at = { tenantId: { in: unfinished.map((q) => q.tenantId) } };
      const unopened = unfinished.filter((q) => !q.ids).map((q) => q.tenantId);
      const [rows, kids] = await Promise.all([
        unopened.length === 0 ? [] : prisma.kanbanCard.findMany({ where: { AND: [where, { tenantId: { in: unopened } }] }, select: { id: true, tenantId: true, dueAt: true, recurrenceRule: true } }),
        prisma.kanbanCard.findMany({ where: { ...at, recurrenceKey: { endsWith: `.${todayKey}` } }, select: { recurrenceParentId: true } }),
      ]);
      const done = new Set(kids.map((k) => k.recurrenceParentId));
      const due = rows.filter(isDue);
      const left = unfinished
        .map((q) => ({ tenantId: q.tenantId, cards: (q.ids ?? due.filter((r) => r.tenantId === q.tenantId).map((r) => r.id)).filter((id) => !done.has(id)).length }))
        .filter((x) => x.cards > 0);
      if (left.length > 0) await cut(`งานประจำ: ทำไม่ครบรอบ เหลือ ${left.reduce((n, x) => n + x.cards, 0)} ใบใน ${left.length} ร้านที่ยังไม่ได้สร้าง — กวาดซ้ำภายในวันนี้ (พ้นวันแล้วไม่สร้างย้อนหลัง)`, left);
    } catch (e) {
      await logOps("ERROR", "kanban.recurrence.cut", `งานประจำ: ทำไม่ครบรอบ ค้าง ${unfinished.length} ร้าน (นับใบที่เหลือไม่ได้) — กวาดซ้ำภายในวันนี้`, { detail: errKind(e) });
    }
  }
  try {
    const rows = (await prisma.kanbanCard.findMany({ where: { ...recurring, board: { status: "ACTIVE", ...NO_COLUMN } }, select: { id: true, tenantId: true, dueAt: true, recurrenceRule: true }, orderBy: { id: "asc" }, take: RECUR_LIMITS.scan })).filter(isDue);
    const kids = rows.length === 0 ? [] : await prisma.kanbanCard.findMany({ where: { tenantId: { in: [...new Set(rows.map((r) => r.tenantId))] }, recurrenceKey: { in: rows.map((r) => keyOf(r.id)) } }, select: { recurrenceParentId: true } });
    const done = new Set(kids.map((k) => k.recurrenceParentId));
    for (const r of rows) {
      if (done.has(r.id)) continue;
      if (!noColumn.has(r.id)) tally.skipped++;
      tally.shops.add(r.tenantId);
      noColumn.set(r.id, r.tenantId);
    }
  } catch (e) {
    await logOps("WARN", "kanban.recurrence", "งานประจำ: นับใบของบอร์ดที่ไม่มีคอลัมน์ใช้งานไม่ได้", { detail: errKind(e) });
  }
  if (noColumn.size > 0) {
    const shopsOf = new Map<string, number>();
    for (const tenantId of noColumn.values()) shopsOf.set(tenantId, (shopsOf.get(tenantId) ?? 0) + 1);
    await logOps("WARN", "kanban.recurrence", `งานประจำ: ${noColumn.size} ใบใน ${shopsOf.size} ร้านถึงรอบวันนี้แต่สร้างไม่ได้ เพราะบอร์ดไม่มีคอลัมน์ใช้งาน`, { detail: [...shopsOf].slice(0, 20).map(([t, n]) => `${t} ${n}`).join(" · ") });
  }
  const missed = unread.filter((x) => x.cards > 0);
  if (missed.length > 0) await cut(`งานประจำ: อ่านไม่ครบ ${missed.reduce((n, x) => n + x.cards, 0)} ใบใน ${missed.length} ร้านที่มีงานประจำเกินเพดานการอ่าน — ยังไม่รู้ว่าถึงรอบวันนี้หรือไม่`, missed);
  return created;
}
