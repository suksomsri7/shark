// reminders.ts — cron เตือน "ใกล้ถึงกำหนดส่ง" (รายชั่วโมง) + "เลยกำหนดส่ง" (รายวัน)
// (K2.11 · พิมพ์เขียว 13-kanban-v2 §7.4/§7.6 · สัญญา ledger/KANBAN-RUN.md §K2.11)
//
// 🔴 `now` มาจากผู้เรียกเสมอ — ห้ามอ่านนาฬิกาเองในนี้ (ข้อสอบต้องยิงเวลาไหนก็ได้ · กติกาเดียวกับ K2.7/K2.9)
// 🔴 ทั้งสองตัวกวาด **ข้ามทุกร้าน** (ระดับแพลตฟอร์มเหมือน `sweepRecurringCards`) ⇒ where ต้องพูดครบเอง
// 🔴 กันยิงซ้ำคนละแบบตามธรรมชาติของเรื่อง:
//    - ใกล้ถึงกำหนด = ครั้งเดียวต่อ "รอบกำหนดส่ง" ⇒ claim ที่คอลัมน์ `reminderSentAt` ของการ์ด
//      (`updateMany … where reminderSentAt: null` = แข่งกันได้ปลอดภัย · cron ซ้อนกันก็ยิงใบเดียว)
//      เลื่อนกำหนดส่ง → `cards.updateCardFields` ล้าง `reminderSentAt` ให้เอง = เตือนรอบใหม่ได้
//    - เลยกำหนด = วันละครั้งต่อการ์ด ⇒ กันซ้ำที่ `OutboxEvent.idempotencyKey` ของวันไทยนั้น
//      (ไม่มีคอลัมน์ให้ claim และไม่ควรเพิ่ม — สถานะ "เลยกำหนด" อยู่ได้หลายวันติดกัน)

import type { Prisma } from "@prisma/client";
import { logOps } from "@/lib/core/ops";
import { emitOutbox } from "@/lib/core/outbox";
import { scheduleDrain } from "@/lib/outbox-consumers";
import { prisma } from "./db";
import { errKind, HR_CARD_NOTICE_TH, hrCardsOrAll } from "./hr-cards";
import { cardLink, DUE_NOTICE, notifyKanbanUsers } from "./notify";
import { dueAudience, type DueAudience, type DueCard, type DueSeat } from "./watch";

const BKK_OFFSET_MS = 7 * 60 * 60 * 1000;
const DAY_MS = 86_400_000;
/** เพดานต่อรอบ (เหมือน sweep อื่นของโมดูล) — cron วิ่งทุกชั่วโมง/ทุกวัน ของเหลือรอบหน้าเก็บต่อ */
const BATCH = 500;
/**
 * ช่วงกวาดหยาบของ "ใกล้ถึงกำหนด" = 2 วัน (2880 นาที)
 * = ค่ามากที่สุดของตัวเลือก "เตือนล่วงหน้า" ในหลังการ์ด (`REMINDER_OPTIONS` ของ CardBack)
 * ดึงหยาบด้วย SQL แล้วค่อยกรองต่อใบใน JS (`dueAt - reminderMinutesBefore ≤ now`) — เทียบ 2 คอลัมน์
 * ต่อกันใน where ของ Prisma ไม่ได้ และไม่อยากเพิ่ม raw SQL ในโมดูล (F5 ratchet)
 */
const DUE_SOON_SCAN_MINUTES = 2880;

/** `cardIds` = จำกัดเฉพาะการ์ดเหล่านี้ (ข้อสอบบนฐานร่วม — cron ไม่ส่ง) */
type SweepOpts = { cardIds?: string[] };

/** วันไทย (yyyy-mm-dd) ของเวลา ms */
function bkkDateStr(ms: number): string {
  const d = new Date(ms + BKK_OFFSET_MS);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
}

/** เที่ยงคืน (เวลาไทย) ของวันที่ครอบ ms — คืนเป็น ms บนไทม์ไลน์จริง */
function bkkDayStartMs(ms: number): number {
  return Math.floor((ms + BKK_OFFSET_MS) / DAY_MS) * DAY_MS - BKK_OFFSET_MS;
}

/** จำนวนการ์ดที่เตรียมผู้รับพร้อมกัน — เล็กพอที่สิทธิ์ที่อ่านมายังสดตอนส่ง และคิวรีล้มครั้งหนึ่งกระทบไม่กี่ใบ */
const GROUP = 50;

type SweepCard = DueCard & { tenantId: string; title: string; dueAt: Date | null };

/** แบ่งเป็นกลุ่มของร้านเดียวกัน (ร้านหนึ่งล้มไม่ลากร้านอื่น) — ลำดับในร้านคงเดิม */
function groupsOf<T extends SweepCard>(cards: readonly T[]): T[][] {
  const byTenant = new Map<string, T[]>();
  for (const c of cards) byTenant.set(c.tenantId, [...(byTenant.get(c.tenantId) ?? []), c]);
  return [...byTenant.values()].flatMap((list) => Array.from({ length: Math.ceil(list.length / GROUP) }, (_, i) => list.slice(i * GROUP, (i + 1) * GROUP)));
}

/**
 * ทำทีละการ์ดในกลุ่มร้านเดียวกัน โดยเตรียมผู้รับและชื่อเป็นก้อนก่อน (K3k-R1 M1 · L1)
 * 🔴 ผู้รับต้องรู้ก่อน `run` บันทึกกันซ้ำเสมอ — ล้มก่อนบันทึก = การ์ดนั้นยังไม่ถูกนับ รันซ้ำแล้วได้ใบ
 * 🔴 การ์ดใบหนึ่งล้ม = ข้ามใบนั้น ใบอื่นไปต่อ (เตรียมทั้งก้อนล้ม = ถอยไปเตรียมทีละใบ) · log มีแต่รหัสการ์ดกับชนิด error
 * ชื่อการ์ดงานบุคคลใช้คำกลาง · ตัดสินไม่ได้ = คำกลางทุกใบของกลุ่ม
 */
async function eachCard<T extends SweepCard>(kind: "soon" | "overdue", cards: readonly T[], run: (card: T, who: DueAudience, title: string) => Promise<void>): Promise<void> {
  if (cards.length === 0) return;
  const tenantId = cards[0]!.tenantId;
  const hr = await hrCardsOrAll(tenantId, cards.map((c) => c.id));
  const all = await dueAudience(tenantId, cards, kind).catch(() => null);
  const failed: { id: string; why: string }[] = [];
  for (const card of cards) {
    try {
      const who = (all ?? (await dueAudience(tenantId, [card], kind))).get(card.id)!;
      await run(card, who, hr.has(card.id) ? HR_CARD_NOTICE_TH : `"${card.title}"`);
    } catch (e) {
      failed.push({ id: card.id, why: errKind(e) });
    }
  }
  if (failed.length > 0) {
    await logOps("ERROR", "kanban.notice", `${DUE_NOTICE[kind]}: ข้าม ${failed.length} การ์ดที่ทำไม่สำเร็จ`, { tenantId, detail: failed.slice(0, 20).map((f) => `${f.id} ${f.why}`).join(" · ") });
  }
}

/**
 * ธุรกรรม "บันทึกกันซ้ำ" ของการ์ดหนึ่งใบ — `true` = เราเป็นคนบันทึก จึงเป็นคนส่ง
 * ชนดัชนีไม่ซ้ำ (P2002) = cron อีกตัวบันทึกไประหว่างที่เราอ่านว่า "ยังไม่มี" ⇒ เขาทำแล้ว ไม่ใช่ความล้มเหลว ไม่ลง log ERROR (K3k-R2 N3)
 * ครอบเฉพาะธุรกรรมนี้ — error ของขั้นอื่นยังนับเป็นล้มตามเดิม
 */
async function firstToMark(run: (tx: Prisma.TransactionClient) => Promise<boolean>): Promise<boolean> {
  try {
    return await prisma.$transaction(run);
  } catch (e) {
    if ((e as { code?: unknown } | null)?.code === "P2002") return false;
    throw e;
  }
}

/** ส่งใบเตือน 1 เรื่อง — คนละใบต่อ "ใบที่เปิดได้" (ต้นฉบับ/ใบสะท้อน) เพราะลิงก์ต่างกัน · เรียกหลังบันทึกกันซ้ำแล้ว นอกธุรกรรม */
async function sendDue(kind: "soon" | "overdue", card: SweepCard, seats: DueSeat[], text: string): Promise<void> {
  for (const seat of seats) {
    await notifyKanbanUsers({
      tenantId: card.tenantId,
      systemId: card.systemId,
      recipientUserIds: seat.userIds,
      title: DUE_NOTICE[kind],
      body: `${text} · ${cardLink(card.systemId, seat.boardId, seat.cardId)}`,
      data: { cardId: seat.cardId, boardId: seat.boardId, systemId: card.systemId },
      byPreference: true,
      push: kind === "soon", // §7.4: เลยกำหนดไม่ปลุกจอล็อก
    });
  }
}

// ───────────────────────── ใกล้ถึงกำหนดส่ง (รายชั่วโมง) ─────────────────────────

/**
 * เตือน "ใกล้ถึงกำหนดส่ง" ตามที่ตั้งไว้ต่อการ์ด (`reminderMinutesBefore`)
 * เกาะ `/api/cron/hourly` แบบ best-effort · คืนจำนวนการ์ดที่เพิ่งเตือนในรอบนี้
 */
export async function sweepDueSoonReminders(now: Date = new Date(), opts: SweepOpts = {}): Promise<number> {
  const nowMs = now.getTime();
  const cards = await prisma.kanbanCard.findMany({
    where: {
      ...(opts.cardIds ? { id: { in: opts.cardIds } } : {}),
      status: "ACTIVE",
      completedAt: null,
      reminderMinutesBefore: { not: null },
      reminderSentAt: null,
      dueAt: { not: null, lte: new Date(nowMs + DUE_SOON_SCAN_MINUTES * 60_000) },
      board: { status: "ACTIVE" },
    },
    select: {
      id: true,
      tenantId: true,
      systemId: true,
      boardId: true,
      title: true,
      dueAt: true,
      reminderMinutesBefore: true,
      assigneeUserId: true,
      createdById: true,
    },
    orderBy: { dueAt: "asc" },
    take: BATCH,
  });

  // ถึงเวลาเตือนหรือยัง (เลยกำหนดไปแล้วก็ยังเตือน — ใบที่ค้างมาข้ามคืนต้องไม่หายเงียบ)
  const ready = cards.filter((c) => c.dueAt && c.reminderMinutesBefore !== null && c.dueAt.getTime() - c.reminderMinutesBefore * 60_000 <= nowMs);
  let sent = 0;
  let emitted = false;
  for (const group of groupsOf(ready)) {
    await eachCard("soon", group, async (card, who, title) => {
      // ไม่มีผู้รับผิดชอบ ไม่รู้ผู้สร้าง และไม่มีใครติดตามการ์ด → ข้ามทั้งใบ (ไม่นับว่าเตือนแล้ว — วันหน้ามีคนรับแล้วจะได้เตือน)
      if (who.asked.length === 0) return;
      const dueAt = card.dueAt!;
      const reachable = who.seats.length > 0;
      // L3: มีชื่อคนแต่ไม่มีใครเปิดได้ตอนนี้ = ยังไม่นับว่าเตือนแล้ว เชิญกลับทันเวลาก็ได้ใบ (event ยังออกครั้งเดียวต่อกำหนดส่งเหมือนเดิม)
      //     เลยกำหนดเกิน 1 วันแล้วยังไม่มีใครเปิดได้ = ปิดใบ (รอบ "เลยกำหนด" ดูแลต่อ) ไม่ให้กินเพดาน BATCH ของทุกร้านตลอดไป
      const settle = reachable || nowMs > dueAt.getTime() + DAY_MS;
      const won = await firstToMark(async (tx) => {
        if (settle) {
          // 🔴 claim ต่อใบ: นับเฉพาะรอบที่ "แย่งได้จริง" (count = 1) — cron 2 ตัวชนกันจะมีตัวเดียวที่ได้ 1 · ธุรกรรมเดียวกับ event ⇒ ล้ม = คืนสิทธิ์
          const claim = await tx.kanbanCard.updateMany({ where: { id: card.id, reminderSentAt: null }, data: { reminderSentAt: now } });
          if (claim.count !== 1) return false;
        }
        await emitOutbox(tx, {
          tenantId: card.tenantId,
          systemId: card.systemId,
          type: "kanban.card.due_soon",
          idempotencyKey: `kanban.due_soon.${card.id}.${dueAt.toISOString()}`,
          payload: { cardId: card.id, boardId: card.boardId, dueAt: dueAt.toISOString(), assigneeUserIds: who.owners },
        });
        return true;
      });
      if (!won) return;
      emitted = true;
      if (!reachable) return;
      sent++;
      await sendDue("soon", card, who.seats, `${title} ใกล้ถึงกำหนดส่งแล้ว`);
    });
  }
  if (emitted) scheduleDrain();
  return sent;
}

// ───────────────────────── เลยกำหนดส่ง (รายวัน) ─────────────────────────

/**
 * แจ้ง "เลยกำหนดส่ง" วันละครั้งต่อการ์ด (เกาะ `runDailyCron`) · คืนจำนวนการ์ดที่ยิงใหม่วันนี้
 *
 * ผู้รับ = ผู้รับผิดชอบ + คนที่ติดตามการ์ดใบนั้นโดยตรง ที่ยังเปิดการ์ดได้ตอนส่ง — `watch.dueAudience` (K3k · มติเจ้าของ 26 ธ.ค. แทน D20)
 * 🔴 ผู้ดูแลบอร์ด/เจ้าของร้านไม่ได้เพราะตำแหน่ง: ผู้สร้างบอร์ดมีชื่อเป็นผู้ดูแลเสมอ (K3d) เจ้าของร้านจึงเคยได้ใบของทุกงานทุกวัน
 *    ติดตามคอลัมน์/ทั้งบอร์ดก็ไม่ได้ (K3k-R2: "ไม่อย่างนั้นอีเมลจะท่วม") — อยากได้ใบไหน = ติดตามการ์ดใบนั้น · ไม่มีผู้รับ = ไม่มีใบ แต่ event ยังออก (กฎอัตโนมัติ/เว็บฮุคของร้าน)
 * 🔴 ไม่ push (§7.4): เลยกำหนดคือสถานะที่อยู่ต่อเนื่อง ไม่ใช่เหตุการณ์ที่ต้องปลุกคนตอนตี 3
 */
export async function sweepOverdue(now: Date = new Date(), opts: SweepOpts = {}): Promise<number> {
  const todayStartMs = bkkDayStartMs(now.getTime());
  const todayKey = bkkDateStr(now.getTime());
  const cards = await prisma.kanbanCard.findMany({
    where: {
      ...(opts.cardIds ? { id: { in: opts.cardIds } } : {}),
      status: "ACTIVE",
      completedAt: null,
      dueAt: { not: null, lt: new Date(todayStartMs) },
      board: { status: "ACTIVE" },
    },
    select: {
      id: true,
      tenantId: true,
      systemId: true,
      boardId: true,
      title: true,
      dueAt: true,
      assigneeUserId: true,
      createdById: true,
    },
    orderBy: { dueAt: "asc" },
    take: BATCH,
  });

  const keyOf = (id: string) => `kanban.overdue.${id}.${todayKey}`;
  let fired = 0;
  for (const group of groupsOf(cards)) {
    // ยิงไปแล้ววันนี้ = ข้ามทั้งใบก่อนหาผู้รับ (อ่านไม่ได้ = ปล่อยให้ธุรกรรมต่อใบตัดสิน)
    const done = new Set((await prisma.outboxEvent.findMany({ where: { tenantId: group[0]!.tenantId, idempotencyKey: { in: group.map((c) => keyOf(c.id)) } }, select: { idempotencyKey: true } }).catch(() => [])).map((e) => e.idempotencyKey));
    await eachCard("overdue", group.filter((c) => !done.has(keyOf(c.id))), async (card, who, title) => {
      const dueAt = card.dueAt!;
      const overdueDays = Math.max(1, Math.round((todayStartMs - bkkDayStartMs(dueAt.getTime())) / DAY_MS));
      const mark = { tenantId_idempotencyKey: { tenantId: card.tenantId, idempotencyKey: keyOf(card.id) } };
      const won = await firstToMark(async (tx) => {
        if (await tx.outboxEvent.findUnique({ where: mark, select: { id: true } })) return false; // cron อีกตัวเพิ่งทำใบนี้ไป
        await emitOutbox(tx, {
          tenantId: card.tenantId,
          systemId: card.systemId,
          type: "kanban.card.overdue",
          idempotencyKey: keyOf(card.id),
          payload: { cardId: card.id, boardId: card.boardId, dueAt: dueAt.toISOString(), overdueDays },
        });
        return true;
      });
      if (!won) return;
      fired++;
      await sendDue("overdue", card, who.seats, `${title} เลยกำหนดส่งมา ${overdueDays} วัน`);
    });
  }
  if (fired > 0) scheduleDrain();
  return fired;
}
