// reminders.ts — cron เตือน "ใกล้ถึงกำหนดส่ง" (รายชั่วโมง) + "เลยกำหนดส่ง" (รายวัน)
// (K2.11 · พิมพ์เขียว 13-kanban-v2 §7.4/§7.6 · สัญญา ledger/KANBAN-RUN.md §K2.11)
//
// 🔴 `now` มาจากผู้เรียกเสมอ — ห้ามอ่านนาฬิกาเองในนี้ (ข้อสอบต้องยิงเวลาไหนก็ได้ · กติกาเดียวกับ K2.7/K2.9)
// 🔴 ทั้งสองตัวกวาด **ข้ามทุกร้าน** (ระดับแพลตฟอร์มเหมือน `sweepRecurringCards`) ⇒ where ต้องพูดครบเอง
// 🔴 กันยิงซ้ำคนละแบบตามธรรมชาติของเรื่อง:
//    - ใกล้ถึงกำหนด = ครั้งเดียว **ต่อคน** ต่อ "รอบกำหนดส่ง" (K3l) ⇒ แถวไม่ซ้ำ `soonKey` ต่อคน (cron ซ้อนกันก็ได้ใบเดียว)
//      ผู้รับผิดชอบได้ครบแล้ว = ปิดรอบที่ `reminderSentAt` (ไม่กวาดซ้ำ) · เลื่อนกำหนดส่ง → `cards.updateCardFields` ล้างทั้งคู่ = เตือนรอบใหม่ได้
//    - เลยกำหนด = วันละครั้งต่อการ์ด ⇒ กันซ้ำที่ `OutboxEvent.idempotencyKey` ของวันไทยนั้น
//      (ไม่มีคอลัมน์ให้ claim และไม่ควรเพิ่ม — สถานะ "เลยกำหนด" อยู่ได้หลายวันติดกัน)
// 🔴 K3l: เพดานเป็นของแต่ละร้าน และทุกร้านได้คิวรอบละก้อน (`sweepByTenant`) — ร้านเดียวกินโควตาของร้านอื่นไม่ได้

import type { Prisma } from "@prisma/client";
import { logOps } from "@/lib/core/ops";
import { emitOutbox } from "@/lib/core/outbox";
import { scheduleDrain } from "@/lib/outbox-consumers";
import { prisma } from "./db";
import { errKind, HR_CARD_NOTICE_TH, hrCardsOrAll } from "./hr-cards";
import { ASSIGN_NOTICE, cardLink, DUE_NOTICE, notifyCardAssigned, notifyKanbanUsers, slipId } from "./notify";
import { birthMorning, shopHours, shopMorning, type ShopHours, type ShopMorning } from "./shop-morning";
import { withSweepLine, type SweepTally } from "./sweep-log";
import { markedMorning } from "./activity-log";
import { assignKey, dueAudience, purgeSoonNotices, repeatAssigneeTargets, soonKey, type DueAudience, type DueCard, type DueSeat } from "./watch";

const BKK_OFFSET_MS = 7 * 60 * 60 * 1000;
const DAY_MS = 86_400_000;
/**
 * เพดานของหนึ่งรอบ (K3l · เป็น object ให้ข้อสอบลดค่าได้) — ของเหลือรอบหน้าเก็บต่อ
 * `perTenant` นับเฉพาะการ์ดที่ออกใบ/เหตุการณ์ (หรือล้ม) · การ์ดที่ไม่มีใครเปิดได้ไม่นับใน "ใกล้กำหนด" (ใน "เลยกำหนด" ยังนับ เพราะเหตุการณ์ยังออก)
 * `total` + `ms` (รวมการลองซ้ำ) = ไม่ให้กวาดนานจนงานอื่นใน cron เดียวกันไม่ได้ทำ (หมดกลางทาง = ทุกร้านได้ไปเท่า ๆ กันแล้ว และรอบหน้าเริ่มที่ร้านอื่น)
 * `scan` = การ์ดที่อ่านรหัสต่อร้าน · `purge` × `purgeRounds` = หลักฐานเก่าที่ล้างได้ต่อวัน (อยู่ใน `ms` เดียวกัน)
 */
export const SWEEP_LIMITS = { perTenant: 500, total: 3000, scan: 20_000, ms: 60_000, purge: 1000, purgeRounds: 20 };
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
/** ช่องที่ใช้ตัดสินว่าใบ "ใกล้ถึงกำหนด" ออกได้หรือยัง */
type SoonCard = { dueAt: Date | null; reminderMinutesBefore: number | null; recurrenceKey: string | null; createdAt: Date };

/** อ่านการ์ดของก้อนนี้สด ๆ (ผ่านเงื่อนไขเดิมซ้ำ — บางใบเสร็จ/ถูกเก็บไประหว่างรอคิว) เรียงตาม `ids` */
async function readCards(ids: string[], where: Where): Promise<(SweepCard & SoonCard)[]> {
  const rows = await prisma.kanbanCard.findMany({
    where: { AND: [where, { id: { in: ids } }] },
    select: { id: true, tenantId: true, systemId: true, boardId: true, title: true, dueAt: true, reminderMinutesBefore: true, recurrenceKey: true, createdAt: true, assigneeUserId: true, createdById: true },
  });
  const byId = new Map(rows.map((r) => [r.id, r]));
  return ids.flatMap((id) => byId.get(id) ?? []);
}

/**
 * ทำทีละการ์ดในกลุ่มร้านเดียวกัน โดยเตรียมผู้รับและชื่อเป็นก้อนก่อน (K3k-R1 M1 · L1)
 * 🔴 ผู้รับต้องรู้ก่อน `run` บันทึกกันซ้ำเสมอ — ล้มก่อนบันทึก = การ์ดนั้นยังไม่ถูกนับ รันซ้ำแล้วได้ใบ
 * 🔴 การ์ดใบหนึ่งล้ม = ข้ามใบนั้นไปลองใหม่ท้ายรอบ ใบอื่นไปต่อ (เตรียมทั้งก้อนล้ม = ถอยไปเตรียมทีละใบ)
 * `run` ตอบว่าใบนี้กินโควตาของร้านไหม · คืนจำนวนที่กินไป (ไม่เกิน `room`)
 * ชื่อการ์ดงานบุคคลใช้คำกลาง · ตัดสินไม่ได้ = คำกลางทุกใบของกลุ่ม
 */
async function eachCard<T extends SweepCard>(round: Round, cards: readonly T[], room: number, run: (card: T, who: DueAudience, title: string) => Promise<boolean>): Promise<number> {
  if (cards.length === 0) return 0;
  const tenantId = cards[0]!.tenantId;
  const hr = await hrCardsOrAll(tenantId, cards.map((c) => c.id));
  const all = await dueAudience(tenantId, cards, round.kind).catch(() => null);
  let used = 0;
  for (const [i, card] of cards.entries()) {
    if (used >= room || Date.now() >= round.until) {
      round.tally.left += cards.length - i;
      break; // ครบเพดานของร้าน/หมดเวลา — ใบที่เหลือรอบหน้า
    }
    const once = async (who: DueAudience) => run(card, who, hr.has(card.id) ? HR_CARD_NOTICE_TH : `"${card.title}"`);
    const fresh = async () => (await dueAudience(tenantId, [card], round.kind)).get(card.id)!;
    try {
      if (await once(all?.get(card.id) ?? (await fresh()))) used++;
      else round.tally.skipped++;
    } catch {
      used++;
      round.retry.push({ tenantId, cardId: card.id, run: async () => void (await once(await fresh())) });
    }
  }
  return used;
}

/** ของที่ล้มในรอบ — ลองอีกครั้งเดียวท้ายรอบ (K3l N2: "เลยกำหนด" วิ่งวันละครั้ง ไม่มีใครรันซ้ำให้) */
type Retry = { tenantId: string; cardId: string; run: () => Promise<void> };
/** `until` = เวลาหมดของทั้งรอบ รวมการลองซ้ำ (K3m L4) */
type Round<K extends "soon" | "overdue" | "assigned" = "soon" | "overdue"> = { kind: K; startedAt: Date; until: number; retry: Retry[]; tally: SweepTally };
type AnyRound = Round<"soon" | "overdue" | "assigned">;
const ROUND_NAME = { ...DUE_NOTICE, assigned: `${ASSIGN_NOTICE} (งานซ้ำ)` } as const;
const newRound = <K extends AnyRound["kind"]>(kind: K, tally: SweepTally): Round<K> => ({ kind, startedAt: new Date(), until: Date.now() + SWEEP_LIMITS.ms, retry: [], tally });

/** ลองซ้ำทีละเรื่อง (เรื่องหนึ่งล้มไม่ทิ้งเรื่องที่เหลือ) แล้วลงบันทึกเฉพาะที่ยังล้ม/หมดเวลา — log มีแต่รหัสการ์ดกับชนิด error */
async function runRetries(round: AnyRound): Promise<void> {
  const failed = new Map<string, string[]>();
  const attempt = async (r: Retry): Promise<void> => {
    try {
      if (Date.now() >= round.until) throw new RetryTimeUp("หมดเวลา");
      await r.run();
    } catch (e) {
      failed.set(r.tenantId, [...(failed.get(r.tenantId) ?? []), `${r.cardId} ${e instanceof RetryTimeUp ? e.message : errKind(e)}`]);
      round.tally.failed++;
    }
  };
  for (const r of round.retry.splice(0)) {
    await attempt(r);
    for (const send of round.retry.splice(0)) await attempt(send); // ลองซ้ำแล้วบันทึกผ่าน แต่ใบออกไม่ได้
  }
  for (const [tenantId, list] of failed) {
    await logOps("ERROR", "kanban.notice", `${ROUND_NAME[round.kind]}: ${list.length} การ์ดที่ทำไม่สำเร็จหลังลองซ้ำ`, { tenantId, detail: list.slice(0, 20).join(" · ") });
  }
}

class RetryTimeUp extends Error {}

type Where = Prisma.KanbanCardWhereInput;

/**
 * แบ่งรอบให้ทุกร้าน (K3l · N1/M4): อ่านรหัสการ์ดต่อร้าน แล้วทำร้านละก้อน (`GROUP`) วนไปจนหมดหรือถึงเพดานของร้านนั้น
 * `turn` = เลขรอบ (ชั่วโมง/วัน) — หมุนร้านที่เริ่มก่อน และหมุนการ์ดเลยกำหนดของร้านที่มีเกินเพดาน ⇒ ไม่มีร้าน/การ์ดไหนตกรอบถาวร
 * อ่านรายการร้านล้ม = โยนออกไป (รอบนี้ไม่ได้ทำ) · ร้านหนึ่งล้ม = ข้ามร้านนั้น
 */
async function sweepByTenant(round: AnyRound, turn: number, where: Where, list: (where: Where, tenantId: string) => Promise<string[]>, step: (tenantId: string, ids: string[], room: number) => Promise<number>): Promise<void> {
  const heads = await prisma.kanbanCard.groupBy({ by: ["tenantId"], where, orderBy: { tenantId: "asc" } });
  const spin = <T,>(rows: T[], at: number): T[] => [...rows.slice(at % (rows.length || 1)), ...rows.slice(0, at % (rows.length || 1))];
  const queue: { tenantId: string; ids?: string[]; used: number }[] = spin(heads, turn).map((h) => ({ tenantId: h.tenantId, used: 0 }));
  let total = 0;
  const leave = (q: { ids?: string[] }) => {
    round.tally.leftShops++;
    round.tally.left += q.ids?.length ?? 0;
  };
  for (let q = queue.shift(); q; q = queue.shift()) {
    if (total >= SWEEP_LIMITS.total || Date.now() >= round.until) {
      leave(q);
      continue;
    }
    try {
      if (!q.ids) {
        const ids = await list({ AND: [where, { tenantId: q.tenantId }] }, q.tenantId);
        // "ใกล้กำหนด" ไม่หมุนการ์ด: ใบที่ได้แล้วออกจากรายการเอง และใบที่ถึงก่อนควรได้ก่อน
        q.ids = round.kind === "overdue" && ids.length > SWEEP_LIMITS.perTenant ? spin(ids, turn * SWEEP_LIMITS.perTenant) : ids;
        if (ids.length > 0) round.tally.shops.add(q.tenantId);
      }
      const used = q.ids.length === 0 ? 0 : await step(q.tenantId, q.ids.splice(0, GROUP), Math.min(SWEEP_LIMITS.perTenant - q.used, SWEEP_LIMITS.total - total));
      q.used += used;
      total += used;
      if (q.ids.length === 0) continue;
      if (q.used < SWEEP_LIMITS.perTenant) queue.push(q);
      else leave(q);
    } catch (e) {
      leave(q);
      await logOps("ERROR", "kanban.notice", `${ROUND_NAME[round.kind]}: ข้ามร้านนี้ในรอบนี้`, { tenantId: q.tenantId, detail: errKind(e) });
    }
  }
  await runRetries(round);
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

/**
 * ส่งใบเตือน 1 เรื่อง — คนละใบต่อ "ใบที่เปิดได้" (ต้นฉบับ/ใบสะท้อน) เพราะลิงก์ต่างกัน · เรียกหลังบันทึกกันซ้ำแล้ว นอกธุรกรรม
 * กลุ่มหนึ่งล้ม = กลุ่มอื่นยังได้ (K3l N2) · ที่ล้มฝากไว้ลองท้ายรอบ โดยข้ามคนที่มีใบเนื้อความเดียวกันจากรอบนี้แล้ว
 */
async function sendDue(round: Round, card: SweepCard, seats: DueSeat[], text: string): Promise<void> {
  for (const seat of seats) {
    const title = DUE_NOTICE[round.kind];
    const body = `${text} · ${cardLink(card.systemId, seat.boardId, seat.cardId)}`;
    const send = (userIds: string[], push: boolean) =>
      notifyKanbanUsers({
        tenantId: card.tenantId,
        systemId: card.systemId,
        recipientUserIds: userIds,
        title,
        body,
        data: { cardId: seat.cardId, boardId: seat.boardId, systemId: card.systemId },
        byPreference: true,
        push: push && round.kind === "soon", // §7.4: เลยกำหนดไม่ปลุกจอล็อก
      });
    const later = (userIds: string[], push: boolean) =>
      round.retry.push({
        tenantId: card.tenantId,
        cardId: card.id,
        run: async () => {
          const has = await prisma.appNotification.findMany({ where: { tenantId: card.tenantId, recipientUserId: { in: userIds }, title, body, createdAt: { gte: round.startedAt } }, select: { recipientUserId: true } });
          const left = userIds.filter((u) => !has.some((h) => h.recipientUserId === u));
          if (left.length > 0 && (await send(left, push)).failed.length > 0) throw new Error("เขียนใบแจ้งไม่ได้");
        },
      });
    try {
      const { failed } = await send(seat.userIds, true);
      if (failed.length > 0) later(failed, false); // push ออกไปถึงทุกคนแล้ว เหลือใบในแอป
    } catch {
      later(seat.userIds, true);
    }
  }
}

// ───────────────────────── ใกล้ถึงกำหนดส่ง (รายชั่วโมง) ─────────────────────────

/** เวลาเตือนตามที่ตั้งไว้บนการ์ด (ms) · ไม่ได้ตั้ง = ไม่มีวันถึง */
const askedAt = (c: SoonCard): number => (c.dueAt && c.reminderMinutesBefore !== null ? c.dueAt.getTime() - c.reminderMinutesBefore * 60_000 : Infinity);

/**
 * ใบลูกของงานซ้ำที่เลยเวลาเตือนตั้งแต่ตอนเกิด (K3s) — เกิด 03:00 ของวันส่ง ⇒ เตือนล่วงหน้า 1–2 วันเลยไปแล้วเสมอ
 * คนย้ายกำหนดส่งไปวันอื่นเอง (วันส่งไม่ตรงวันของรอบใน `recurrenceKey`) = การ์ดธรรมดา ใช้เวลาเตือนตามที่ตั้ง · แก้เวลา/เตือนก่อนภายในวันเดิม = `resetByPerson`
 */
const bornLate = (c: SoonCard): boolean => !!c.dueAt && !!c.recurrenceKey?.endsWith(`.${bkkDateStr(c.dueAt.getTime())}`) && askedAt(c) <= c.createdAt.getTime();

/**
 * ใบซ้ำที่**คน**ตั้งกำหนดส่งหรือ "เตือนก่อน" ใหม่หลังเกิด และค่าไม่ตรงกับตอนเกิดแล้ว (K3t) ⇒ เตือนแบบการ์ดธรรมดา ไม่รอเช้า
 * ค่าตอนเกิดอยู่ในประวัติ "สร้างการ์ด" ที่ตัวกวาดงานประจำเขียน · ใบที่เกิดก่อน K3t ไม่มีค่านี้ = ถือว่าไม่ได้แก้
 * กฎอัตโนมัติ (ไม่มีผู้ลงมือ) เลื่อนเอง = ไม่นับ: กฎทำตั้งแต่ตอนใบเกิด 03:00 นับด้วย = ใบเตือนกลับไปออกตีสี่
 */
async function resetByPerson(tenantId: string, cards: readonly (SoonCard & { id: string })[]): Promise<Set<string>> {
  if (cards.length === 0) return new Set();
  const rows = await prisma.kanbanActivity.findMany({
    where: { tenantId, cardId: { in: cards.map((c) => c.id) }, OR: [{ type: "CARD_CREATED" }, { type: { in: ["CARD_DUE_SET", "CARD_UPDATED"] }, actorUserId: { not: null } }] },
    select: { cardId: true, type: true, data: true },
  });
  const born = new Map<string | null, string>();
  const touched = new Set<string | null>();
  for (const { cardId, type, data } of rows) {
    const d = data as { dueAt?: unknown; reminderMinutesBefore?: unknown; fields?: unknown } | null;
    if (type === "CARD_CREATED") {
      if (typeof d?.dueAt === "string") born.set(cardId, `${d.dueAt} ${d.reminderMinutesBefore}`);
    } else if (type === "CARD_DUE_SET" || (Array.isArray(d?.fields) && d.fields.includes("reminderMinutesBefore"))) touched.add(cardId);
  }
  return new Set(cards.filter((c) => touched.has(c.id) && born.has(c.id) && born.get(c.id) !== `${c.dueAt!.toISOString()} ${c.reminderMinutesBefore}`).map((c) => c.id));
}

/**
 * เตือน "ใกล้ถึงกำหนดส่ง" ตามที่ตั้งไว้ต่อการ์ด (`reminderMinutesBefore`)
 * เกาะ `/api/cron/hourly` แบบ best-effort · คืนจำนวนการ์ดที่เพิ่งเตือนในรอบนี้
 */
export async function sweepDueSoonReminders(now: Date = new Date(), opts: SweepOpts = {}): Promise<number> {
  const startedAt = new Date();
  // ส่งช่องจำกัดต่อแบบระบุชื่อ: ข้อสอบบนฐานร่วมอ่านตัวฟังก์ชันว่าจำกัดได้จริงก่อนเรียก (กันกวาดร้านอื่น)
  const sent = await withSweepLine("due-soon", (tally) => remindDueSoon(now, { cardIds: opts.cardIds }, tally));
  // หลังใบเตือนเสมอ: คนที่เพิ่งได้ใบเตือนของการ์ดนี้ไม่ต้องได้ใบมอบหมายซ้ำอีกใบ · ล้ม = ผลของใบเตือนไม่เสีย ชั่วโมงหน้าลองใหม่
  await withSweepLine("morning-assigned", (tally) => tellRepeatAssignees(now, opts, startedAt, tally)).catch((e) => logOps("ERROR", "kanban.notice", `${ROUND_NAME.assigned}: รอบนี้ไม่ได้ทำ`, { detail: errKind(e) }));
  return sent;
}

async function remindDueSoon(now: Date, opts: SweepOpts, tally: SweepTally): Promise<number> {
  const nowMs = now.getTime();
  const round = newRound("soon", tally);
  const where = {
    ...(opts.cardIds ? { id: { in: opts.cardIds } } : {}),
    status: "ACTIVE",
    completedAt: null,
    reminderMinutesBefore: { not: null },
    reminderSentAt: null,
    dueAt: { not: null, lte: new Date(nowMs + DUE_SOON_SCAN_MINUTES * 60_000) },
    board: { status: "ACTIVE" },
  } satisfies Where;
  // ถึงเวลาเตือนหรือยัง (เลยกำหนดไปแล้วก็ยังเตือน — ใบที่ค้างมาข้ามคืนต้องไม่หายเงียบ)
  // 🔴 มติเจ้าของ 28 ธ.ค. (K3s): ใบซ้ำที่เลยเวลาเตือนตั้งแต่เกิด ไม่ส่งตีสี่ รอเวลาเช้าของร้านในวันส่ง (`shop-morning.ts`)
  //    เวลาเช้า = ตัวแรกตามลำดับที่ไม่เลยกำหนดส่ง (K3t) · กำหนดส่งก่อนทุกตัว = ไม่ส่ง และไม่ปิดรอบ (ไม่ได้เตือนจริง) ทาง "เลยกำหนด" ทำต่อ · เลยกำหนดเกิน 1 วันก็ไม่ส่ง — ไม่งั้นร้านเลื่อนเวลาเปิดให้เร็วขึ้น ใบเก่าที่เคยข้ามจะเตือนพร้อมกันหมด
  const mornings = new Map<string, Promise<ShopMorning>>();
  const readyOf = async <T extends SoonCard & { id: string }>(tenantId: string, cards: T[]): Promise<T[]> => {
    const ready = new Set<string>();
    const waiting: T[] = [];
    for (const c of cards) {
      if (askedAt(c) > nowMs) continue;
      if (bornLate(c)) {
        if (nowMs > c.dueAt!.getTime() + DAY_MS) continue;
        if (!mornings.has(tenantId)) mornings.set(tenantId, shopMorning(tenantId));
        const at = (await mornings.get(tenantId)!)(c.dueAt!);
        if (at === null || at > nowMs) {
          waiting.push(c);
          continue;
        }
      }
      ready.add(c.id);
    }
    for (const id of await resetByPerson(tenantId, waiting)) ready.add(id);
    return cards.filter((c) => ready.has(c.id));
  };
  const list = async (mine: Where, tenantId: string) =>
    (await readyOf(tenantId, await prisma.kanbanCard.findMany({ where: mine, select: { id: true, dueAt: true, reminderMinutesBefore: true, recurrenceKey: true, createdAt: true }, orderBy: [{ dueAt: "asc" }, { id: "asc" }], take: SWEEP_LIMITS.scan }))).map((c) => c.id);

  let sent = 0;
  let emitted = false;
  await sweepByTenant(round, Math.floor(nowMs / 3_600_000), where, list, async (tenantId, ids, room) => {
    const cards = await readyOf(tenantId, await readCards(ids, where));
    const told = new Set((await prisma.kanbanDigestSent.findMany({ where: { tenantId, periodKey: { in: cards.map((c) => soonKey(c.id, c.dueAt!)) } }, select: { userId: true, periodKey: true } })).map((r) => `${r.periodKey} ${r.userId}`));
    return eachCard(round, cards, room, async (card, who, title) => {
      // ไม่มีผู้รับผิดชอบ ไม่รู้ผู้สร้าง และไม่มีใครติดตามการ์ด → ข้ามทั้งใบ (ไม่นับว่าเตือนแล้ว — วันหน้ามีคนรับแล้วจะได้เตือน)
      if (who.asked.length === 0) return false;
      const dueAt = card.dueAt!;
      const periodKey = soonKey(card.id, dueAt);
      const everyone = who.seats.flatMap((s) => s.userIds);
      const before = everyone.filter((u) => told.has(`${periodKey} ${u}`));
      // ปิดรอบเมื่อผู้รับผิดชอบได้ครบ (K3l R2-2: ผู้ติดตาม/ผู้สร้างได้ใบไปก่อนไม่ปิด — ผู้รับผิดชอบที่มาทีหลังยังได้) · มีคนได้แล้วและถึงกำหนดส่งแล้ว = ปิด
      // L3: มีชื่อคนแต่ไม่มีใครเปิดได้ตอนนี้ = ยังไม่ปิด เชิญกลับทันเวลาก็ได้ใบ (event ยังออกครั้งเดียวต่อกำหนดส่งเหมือนเดิม) จนเลยกำหนดเกิน 1 วัน (รอบ "เลยกำหนด" ดูแลต่อ)
      const settle = who.complete || nowMs > dueAt.getTime() + (everyone.length > 0 ? 0 : DAY_MS);
      if (!settle && everyone.length > 0 && before.length === everyone.length) return false; // ทุกคนที่เปิดได้ได้ไปแล้ว รอคนที่ยังไม่มา
      let fresh: string[] = [];
      const won = await firstToMark(async (tx) => {
        if (settle) {
          // 🔴 claim ต่อใบ: cron 2 ตัวชนกันจะมีตัวเดียวที่ได้ count = 1 · ธุรกรรมเดียวกับหลักฐานต่อคนและ event ⇒ ล้ม = คืนสิทธิ์ทั้งหมด
          // 🔴 K4b R2: เขียนด้วย SQL ตรงเพื่อไม่ขยับ `updatedAt` (Prisma ขยับให้เอง) — ใบเตือนไม่ใช่การแก้การ์ด และช่องนั้นออกในทุกแถวการ์ด จึงบอกคีย์ API ได้ว่าใครเปิดบอร์ดลับได้
          const claimed = await tx.$executeRaw`UPDATE "KanbanCard" SET "reminderSentAt" = ${now.toISOString()}::timestamp WHERE "id" = ${card.id} AND "tenantId" = ${card.tenantId} AND "reminderSentAt" IS NULL`;
          if (claimed !== 1) return false;
        }
        // แถวที่มีอยู่แล้วไม่ถูกสร้างซ้ำ ⇒ ที่คืนมา = คนที่เราเป็นคนแรกที่จองให้
        fresh = everyone.length === 0 ? [] : (await tx.kanbanDigestSent.createManyAndReturn({ data: everyone.map((userId) => ({ tenantId: card.tenantId, userId, periodKey })), skipDuplicates: true, select: { userId: true } })).map((r) => r.userId);
        await emitOutbox(tx, {
          tenantId: card.tenantId,
          systemId: card.systemId,
          type: "kanban.card.due_soon",
          idempotencyKey: `kanban.due_soon.${card.id}.${dueAt.toISOString()}`,
          payload: { cardId: card.id, boardId: card.boardId, dueAt: dueAt.toISOString(), assigneeUserIds: who.owners },
        });
        return true;
      });
      if (!won) return false;
      emitted = true;
      if (fresh.length === 0) return false;
      sent++;
      tally.done++;
      await sendDue(round, card, who.seats.map((s) => ({ ...s, userIds: s.userIds.filter((u) => fresh.includes(u)) })).filter((s) => s.userIds.length > 0), `${title} ใกล้ถึงกำหนดส่งแล้ว`);
      return true;
    });
  });
  if (emitted) scheduleDrain();
  return sent;
}

// ───────────────────────── ได้รับมอบหมาย ของใบลูกงานซ้ำ (รายชั่วโมง) ─────────────────────────

/** หลักฐานใบเตือนที่เพิ่งจองแต่ใบยังไม่ปรากฏ = cron อีกตัวกำลังส่ง — รอรอบหน้า ไม่เดา */
const SENDING_MS = 10 * 60_000;

/** `seats` = ใบที่ลิงก์ของใบเตือนชี้ได้: ต้นฉบับและใบสะท้อนของมัน */
type Waiting = { id: string; systemId: string; boardId: string; title: string; createdAt: Date; userIds: string[]; seats: string[]; /** ค่ำแล้ว เลิกส่ง */ late: boolean };

/**
 * ใบ "ได้รับมอบหมายงาน" ของการ์ดที่งานซ้ำสร้างตอนตีสาม ออกตอนเช้าของร้าน (K3v · มติเจ้าของ 31 ธ.ค.) — เวลาเดียวกับใบเตือน (`shop-morning.ts`)
 * และของการ์ดที่กฎในรอบกลางคืนสร้างให้คน (K4a · มติ 1–2 ม.ค.) — เวลาเดียวกับใบของกฎคืนนั้น (`noticesWaitUntil` ในประวัติ "สร้างการ์ด")
 * - รอส่ง = ผู้รับผิดชอบที่ติดมาตั้งแต่เกิด (`assignedAt` = `createdAt`) ของใบที่ประวัติ "สร้างการ์ด" จดว่ายังไม่แจ้ง และยังไม่มีหลักฐาน `assignKey`
 *   ถอดออกก่อนเช้า = ไม่มีแถวแล้ว ไม่แจ้ง · คนมอบ/มอบกลับเอง = แจ้งตอนนั้นตามเดิม และ `assignedAt` ใหม่ จึงไม่ได้ซ้ำตอนเช้า · เสร็จ/เก็บ/บอร์ดเข้าคลังก่อนเช้า = ไม่แจ้ง
 * - ทุกเวลาเช้าเลยกำหนดส่ง: ใบเตือนไม่ออก แต่ใบนี้ยังออก (เวลาเช้าที่เร็วที่สุดของวันที่ใบเกิด)
 * - ได้ใบ "ใกล้ถึงกำหนดส่ง" หรือ "ได้รับมอบหมายงาน" ของการ์ดนี้ (หรือของใบสะท้อน) หลังการ์ดเกิดแล้ว = ใบเดียวพอ ไม่ส่งตาม (ใบมอบหมาย: คนเพิ่มกลับเองแล้วกดเลิกทำ `assignedAt` จึงกลับเป็นเวลาเกิด · K3y R1)
 * - เขียนใบสำเร็จแต่คำตอบหาย = ลองใหม่แล้วใช้ใบเดิม (`slipKey`) · เวลาของรอบดูก่อนเริ่มแต่ละคน หมดแล้ว = คนที่เหลือยังไม่ถูกจอง ชั่วโมงหน้าส่งต่อ (K3y R1)
 * - ผู้รับ = กติกาเดิม (`repeatAssigneeTargets`) · การ์ดงานบุคคลใช้คำกลาง · ค่ำของร้านแล้วยังไม่ออก = เลิกส่ง ลงบันทึกระบบ (มติ 2 ม.ค. · K4a) · เกิน 24 ชม. หลังเกิดไม่ค้นแล้ว
 * 🔴 ใบยังหายได้: โพรเซสตายหลังจองหลักฐานก่อนเขียนใบ (ช่องเดียวกับใบเตือน) · ส่งไม่ได้จนค่ำ · กฎตอนการ์ดเกิดที่เอาคนออกทั้งหมดแล้วมอบคนเดิมกลับ (มอบแบบไม่แจ้ง `assignedAt` ใหม่)
 */
async function tellRepeatAssignees(now: Date, opts: SweepOpts, startedAt: Date, tally: SweepTally): Promise<void> {
  const nowMs = now.getTime();
  // เวลาของใบเตือนที่เหลือ แต่ไม่ต่ำกว่าครึ่งรอบ — ร้านที่ใบเตือนเต็มเวลาทุกชั่วโมงต้องไม่ทำให้ใบนี้ไม่ออกเลย
  const round = { ...newRound("assigned", tally), until: Math.max(startedAt.getTime() + SWEEP_LIMITS.ms, Date.now() + SWEEP_LIMITS.ms / 2) };
  const where = {
    ...(opts.cardIds ? { id: { in: opts.cardIds } } : {}),
    status: "ACTIVE",
    completedAt: null,
    // การ์ดที่กฎสร้างรู้เวลาเช้าของตัวเองจากประวัติ (เกิดวันนี้ตีสาม หรือหลังเที่ยงคืน) — สองวันเป็นแค่กรอบค้น
    OR: [{ recurrenceParentId: { not: null }, createdAt: { gt: new Date(nowMs - DAY_MS), lte: now } }, { recurrenceParentId: null, sourceType: "AUTOMATION", createdAt: { gt: new Date(nowMs - 2 * DAY_MS), lte: now } }],
    assignees: { some: { assignedById: null } },
    board: { status: "ACTIVE" },
  } satisfies Where;
  const hours = new Map<string, Promise<ShopHours>>();
  /** `late` = ค่ำแล้วยังไม่ออก (มติ 2 ม.ค. K4a · ทั้งใบของกฎและใบลูกงานซ้ำ) — นับจากเวลาที่ใบเกิดเมื่อเกิดหลังเช้า: รอบตีสามที่วิ่งช้าจนค่ำต้องไม่ทำให้ใบหาย */
  const timeOf = async (tenantId: string, c: { dueAt: Date | null; recurrenceKey: string | null; createdAt: Date }, marked: number | null): Promise<"early" | "now" | "late"> => {
    if (!hours.has(tenantId)) hours.set(tenantId, shopHours(tenantId));
    const shop = await hours.get(tenantId)!;
    const at = Math.max(marked ?? birthMorning(shop.morning, c), c.createdAt.getTime());
    return at > nowMs ? "early" : nowMs >= shop.evening(at) ? "late" : "now";
  };
  const gaveUp = new Map<string, string[]>();
  const waitingIn = async (tenantId: string, only: Where): Promise<Waiting[]> => {
    const rows = await prisma.kanbanCard.findMany({
      where: only,
      select: { id: true, systemId: true, boardId: true, title: true, dueAt: true, recurrenceKey: true, createdAt: true, assignees: { select: { userId: true, assignedAt: true }, orderBy: { userId: "asc" } } },
      orderBy: [{ dueAt: "asc" }, { id: "asc" }],
      take: SWEEP_LIMITS.scan,
    });
    if (rows.length === 0) return [];
    const ids = rows.map((r) => r.id);
    const [held, told, mirrors] = await Promise.all([
      prisma.kanbanActivity.findMany({ where: { tenantId, cardId: { in: ids }, type: "CARD_CREATED", data: { path: ["assignNotice"], equals: "morning" } }, select: { cardId: true, data: true } }),
      prisma.kanbanDigestSent.findMany({ where: { tenantId, periodKey: { in: ids.map(assignKey) } }, select: { userId: true, periodKey: true } }),
      prisma.kanbanCard.findMany({ where: { tenantId, mirrorOfId: { in: ids } }, select: { id: true, mirrorOfId: true } }),
    ]);
    /** ใบที่ยังไม่แจ้ง → เวลาเช้าที่กฎกลางคืนจดไว้ (`null` = ใบลูกงานซ้ำ คิดจากวันที่เกิด) */
    const waits = new Map(held.map((a) => [a.cardId, markedMorning(a)]));
    const isTold = new Set(told.map((r) => `${r.periodKey} ${r.userId}`));
    const out: Waiting[] = [];
    for (const { assignees, dueAt, recurrenceKey, createdAt, ...card } of rows) {
      const userIds = assignees.filter((a) => a.assignedAt.getTime() === createdAt.getTime() && !isTold.has(`${assignKey(card.id)} ${a.userId}`)).map((a) => a.userId);
      const marked = waits.get(card.id);
      if (marked === undefined || userIds.length === 0) continue;
      const time = await timeOf(tenantId, { dueAt, recurrenceKey, createdAt }, marked);
      if (time !== "early") out.push({ ...card, late: time === "late", createdAt, userIds, seats: [card.id, ...mirrors.filter((m) => m.mirrorOfId === card.id).map((m) => m.id)] });
    }
    return out;
  };
  /** `true` = มีคนที่จัดการไปในใบนี้ · จองทีละคนก่อนส่ง (cron ซ้อนได้ใบเดียว) · เขียนใบไม่ได้ = คืนสิทธิ์คนนั้น แล้วโยนให้ลองท้ายรอบ/ชั่วโมงหน้า · หมดเวลากลางใบ = นับเป็นค้าง */
  const tell = async (tenantId: string, card: Waiting, hr: boolean): Promise<boolean> => {
    const periodKey = assignKey(card.id);
    const claim = async (userIds: string[]) => (await prisma.kanbanDigestSent.createMany({ data: userIds.map((userId) => ({ tenantId, userId, periodKey })), skipDuplicates: true })).count;
    const targets = await repeatAssigneeTargets(tenantId, card.id, card.userIds);
    if (targets.length === 0) return false; // เปิดการ์ดไม่ได้ตอนนี้ — เชิญเข้าบอร์ดภายในวันนี้ก็ยังได้ใบ
    const [slips, reminding] = await Promise.all([
      prisma.appNotification.findMany({ where: { tenantId, recipientUserId: { in: targets }, title: { in: [DUE_NOTICE.soon, ASSIGN_NOTICE] }, id: { notIn: targets.map((u) => slipId(periodKey, u)) }, createdAt: { gte: card.createdAt }, OR: card.seats.map((id) => ({ body: { contains: `card=${id}` } })) }, select: { recipientUserId: true } }),
      prisma.kanbanDigestSent.findMany({ where: { tenantId, userId: { in: targets }, periodKey: { startsWith: soonKey(card.id) }, sentAt: { gt: new Date(Date.now() - SENDING_MS) } }, select: { userId: true } }),
    ]);
    const knows = new Set(slips.map((s) => s.recipientUserId));
    const mine = targets.filter((u) => knows.has(u) || !reminding.some((r) => r.userId === u));
    if (mine.length === 0) return false;
    let handled = await claim(mine.filter((u) => knows.has(u)));
    if (card.late) {
      // เฉพาะคนที่ควรได้แต่ยังไม่ได้ — คนที่รู้แล้วหรือเปิดการ์ดไม่ได้ ไม่ใช่ "ส่งไม่ทัน"
      if ((await claim(mine.filter((u) => !knows.has(u)))) > 0) gaveUp.set(tenantId, [...(gaveUp.get(tenantId) ?? []), card.id]);
      return false;
    }
    let failure: unknown = null;
    for (const userId of mine.filter((u) => !knows.has(u))) {
      if (Date.now() >= round.until) {
        tally.left++;
        break;
      }
      try {
        // ใน try: จองสำเร็จแต่คำตอบหาย = ต้องคืนเหมือนกัน ไม่งั้นคนนี้ถูกนับว่าได้แล้ว
        if ((await claim([userId])) === 0) continue; // cron อีกตัวกำลังส่งคนนี้
        handled++;
        await notifyCardAssigned(tenantId, card.systemId, { id: card.id, title: card.title, boardId: card.boardId, hr }, userId, undefined, { slipKey: periodKey });
      } catch (e) {
        failure = e;
        await prisma.kanbanDigestSent.deleteMany({ where: { tenantId, userId, periodKey } }).catch((x) => logOps("ERROR", "kanban.notice", `${ROUND_NAME.assigned}: ใบของหนึ่งคนไม่ออกและลองใหม่ไม่ได้`, { tenantId, detail: `${card.id} ${errKind(x)}` }));
      }
    }
    if (failure) throw failure;
    return handled > 0;
  };

  await sweepByTenant(round, Math.floor(nowMs / 3_600_000), where, async (mine, tenantId) => (await waitingIn(tenantId, mine)).map((c) => c.id), async (tenantId, ids, room) => {
    const again = (id: string) => waitingIn(tenantId, { AND: [where, { id: { in: [id] } }] }); // อ่านสด: ระหว่างรอคิว ใบอาจเสร็จหรือคนถูกถอดไปแล้ว
    const cards = await waitingIn(tenantId, { AND: [where, { id: { in: ids } }] });
    const hr = await hrCardsOrAll(tenantId, cards.map((c) => c.id));
    let used = 0;
    for (const [i, card] of cards.entries()) {
      if (used >= room || Date.now() >= round.until) {
        tally.left += cards.length - i;
        break;
      }
      try {
        if (await tell(tenantId, card, hr.has(card.id))) {
          used++;
          tally.done++;
        } else tally.skipped++;
      } catch {
        used++;
        round.retry.push({ tenantId, cardId: card.id, run: async () => { for (const c of await again(card.id)) if (await tell(tenantId, c, hr.has(c.id))) tally.done++; } });
      }
    }
    return used;
  });
  // ใบนี้ไม่มีแถวประวัติของกฎให้จดเหตุ จึงลงบันทึกระบบ — จองหลักฐานไว้แล้ว ชั่วโมงหน้าไม่ลงซ้ำ
  for (const [tenantId, ids] of gaveUp) {
    await logOps("WARN", "kanban.notice", `${ASSIGN_NOTICE} (การ์ดที่งานซ้ำหรือกฎสร้าง): ${ids.length} การ์ดที่ส่งใบแจ้งไม่ทันก่อนค่ำ จึงเลิกส่ง`, { tenantId, detail: ids.slice(0, 20).join(" · ") });
  }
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
  // ส่งช่องจำกัดต่อแบบระบุชื่อ: ข้อสอบบนฐานร่วมอ่านตัวฟังก์ชันว่าจำกัดได้จริงก่อนเรียก (กันกวาดร้านอื่น)
  return withSweepLine("overdue", (tally) => tellOverdue(now, { cardIds: opts.cardIds }, tally));
}

async function tellOverdue(now: Date, opts: SweepOpts, tally: SweepTally): Promise<number> {
  const todayStartMs = bkkDayStartMs(now.getTime());
  const todayKey = bkkDateStr(now.getTime());
  const round = newRound("overdue", tally);
  const where = {
    ...(opts.cardIds ? { id: { in: opts.cardIds } } : {}),
    status: "ACTIVE",
    completedAt: null,
    dueAt: { not: null, lt: new Date(todayStartMs) },
    board: { status: "ACTIVE" },
  } satisfies Where;
  const keyOf = (id: string) => `kanban.overdue.${id}.${todayKey}`;
  const list = async (mine: Where) => (await prisma.kanbanCard.findMany({ where: mine, select: { id: true }, orderBy: [{ dueAt: "asc" }, { id: "asc" }], take: SWEEP_LIMITS.scan })).map((c) => c.id);

  let fired = 0;
  await sweepByTenant(round, Math.floor((todayStartMs + BKK_OFFSET_MS) / DAY_MS), where, list, async (tenantId, ids, room) => {
    // ยิงไปแล้ววันนี้ = ข้ามทั้งใบก่อนหาผู้รับ และไม่กินโควตา (อ่านไม่ได้ = ปล่อยให้ธุรกรรมต่อใบตัดสิน)
    const done = new Set((await prisma.outboxEvent.findMany({ where: { tenantId, idempotencyKey: { in: ids.map(keyOf) } }, select: { idempotencyKey: true } }).catch(() => [])).map((e) => e.idempotencyKey));
    const todo = ids.filter((id) => !done.has(keyOf(id)));
    tally.skipped += ids.length - todo.length;
    return eachCard(round, todo.length > 0 ? await readCards(todo, where) : [], room, async (card, who, title) => {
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
      if (!won) return false;
      fired++;
      tally.done++;
      await sendDue(round, card, who.seats, `${title} เลยกำหนดส่งมา ${overdueDays} วัน`);
      return true;
    });
  });
  if (fired > 0) scheduleDrain();
  await purgeSoonNotices(now, { until: round.until, size: SWEEP_LIMITS.purge, rounds: SWEEP_LIMITS.purgeRounds }, opts.cardIds).catch((e) => logOps("WARN", "kanban.notice", "ล้างหลักฐานใบใกล้ถึงกำหนดที่เก่าแล้วไม่สำเร็จ", { detail: errKind(e) })); // K3m L7 · เกาะรอบรายวัน
  return fired;
}
