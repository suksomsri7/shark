// cost.ts — เพดานค่าโมเดลและการนับครั้งของ Lekha AI ต่อร้าน: ต่อวันไทยและต่อเดือนไทย (ใบ W08)
//
//   จองยอดแย่ที่สุดก่อนเรียก → เรียก → ปรับเป็นยอดจริง · ผู้เรียกมีที่เดียวคือ model-gate.ts (ข้อสอบ LAI-8.11) ไม่มีทางข้าม
//   • แน่ใจว่าไม่ถูกคิดเงิน = คืนยอดจอง · 🔴 ผลไม่แน่ชัด = ยอดจองกลายเป็นยอดใช้ (ตารางกรณี: `notBilled` ใน model-gate.ts) — เสียที่ว่างดีกว่าจ่ายเกินโดยไม่รู้
//   • "1 ครั้ง" = แถวงานที่ได้คำตอบจากโมเดลรอบแรก ⇒ ตอบคำถามกลับต้องทำต่อในแถวงานเดิม · อธิบาย ยืนยัน ย้อน แจ้งปัญหา ไม่เรียกโมเดล = 0
//   • ที่เก็บ = LekhaAiTask ทั้งหมด ไม่มีตารางใหม่: ยอดต่อคำสั่งอยู่ในแถวงาน และมีแถวของระบบ 2 ชนิด (`userId` ไม่ใช่ผู้ใช้จริง ไม่มีข้อความ)
//       HOLD_USER ยอดจองระหว่างเรียก ลบเมื่อจบ · DAY_USER สมุดยอดของร้าน 1 แถวต่อวันไทย — เพดานอ่านจากแถวนี้ ไม่ใช่จากแถวงาน
//     🔴 นับแถวของตารางนี้ "ทั้งร้าน" ต้องตัดสองชนิดนี้ออก · ทางอ่านของคน (myTasks ฯลฯ) กรองด้วย userId อยู่แล้ว
//   • ยอดลงวัน/เดือนของเวลาที่เรียก ไม่ใช่วันที่สั่ง ⇒ งานที่ติดเพดานเมื่อวานทำต่อวันนี้ได้
//   • กระบวนการตายระหว่างเรียก: เลย HOLD_TTL_MS แล้วการจองครั้งถัดไปเปลี่ยนเป็นยอดใช้ของวันนั้น
//   • ล็อกต่อร้าน (advisory) ตอนจองเท่านั้น ไม่ถือระหว่างเรียกโมเดล · ฐานล้ม = ไม่ให้เรียก
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/core/db";
import { bkkDayStart, bkkParts, bkkYmd } from "@/lib/core/quiet-hours";
import type { AiChatMessage, AiReply, AiToolDef } from "../provider";
import { costMicroUsd } from "../pricing";
import { nextResetBangkok } from "../secretary/pack";
import { isTenantId, noteOps } from "./state";

export type LekhaCaps = { /** ต่อเดือน */ costMicroUsd: number; dayMicroUsd: number; /** ต่อเดือน · null = ไม่จำกัด */ commands: number | null };
/** ค่าโมเดลต่อร้าน: เดือนละ 1,000 บาท (คำตอบเจ้าของ 30 ธ.ค. ข้อ 5) · วันละ 100 บาท (L2-DESIGN ข้อ 6) · 36 บาทต่อดอลลาร์ (ค่าเริ่มต้นเดียวกับ ai/topup.ts) */
const MONTHLY_BAHT = 1_000;
const DAILY_BAHT = 100;
const BAHT_PER_USD = 36;
const microOfBaht = (baht: number) => Math.floor((baht / BAHT_PER_USD) * 1_000_000);
export const DEFAULT_CAPS: LekhaCaps = { costMicroUsd: microOfBaht(MONTHLY_BAHT), dayMicroUsd: microOfBaht(DAILY_BAHT), commands: null };
/** ค่าเฉพาะร้าน (รหัสร้าน → ค่าที่ต่างจากค่าเริ่มต้น) — เปลี่ยน = แก้โค้ด · ร้านตั้งเองไม่ได้ */
const SHOP_CAPS: Readonly<Record<string, Partial<LekhaCaps>>> = {};
const capsOfShop = (tenantId: string): LekhaCaps => ({ ...DEFAULT_CAPS, ...(Object.hasOwn(SHOP_CAPS, tenantId) ? SHOP_CAPS[tenantId] : {}) });

const HOLD_USER = "__hold__";
const DAY_USER = "__day__";
/** ต้องยาวกว่าเวลาสูงสุดของการเรียกหนึ่งครั้ง (PROVIDER_FETCH_TIMEOUT_MS 90 วิ) มากพอ — สั้นไป = ลงยอดประมาณทั้งที่ยังเรียกอยู่ (ผลจริงมาทีหลังยังแทนได้) */
export const HOLD_TTL_MS = 5 * 60_000;
const LIVE = ["QUEUED", "RUNNING", "WAITING"];
const DB_WAIT = { timeout: 10_000, maxWait: 5_000 };

export type LekhaBudgetReason = "cap_month" | "cap_day" | "cap_commands" | "bad_task" | "unreadable";
const SAY: Record<LekhaBudgetReason, string> = {
  cap_month: "เดือนนี้ใช้ Lekha AI ครบเพดานแล้ว ใช้ต่อได้เมื่อเริ่มเดือนใหม่",
  cap_day: "วันนี้ใช้ Lekha AI ครบเพดานแล้ว พรุ่งนี้ใช้ได้อีก",
  cap_commands: "เดือนนี้สั่ง Lekha AI ครบจำนวนแล้ว ใช้ต่อได้เมื่อเริ่มเดือนใหม่",
  bad_task: "คำสั่งนี้จบหรือถูกหยุดไปแล้ว",
  unreadable: "ตอนนี้ Lekha AI ตอบไม่ได้ ลองใหม่อีกครั้งในอีกสักครู่",
};
/** ไม่ได้เรียกโมเดลเพราะจองยอดไม่ได้ — `cap_day` = พรุ่งนี้ใช้ได้อีก · `cap_month`/`cap_commands` = รอรอบใหม่ (ทั้งสามมี resetAt) · ข้อความแสดงผู้ใช้ได้ */
export class LekhaAiBudgetError extends Error {
  constructor(readonly reason: LekhaBudgetReason, readonly resetAt: Date | null = null) {
    super(SAY[reason]);
    this.name = "LekhaAiBudgetError";
  }
}

// ── ยอดแย่ที่สุดของการเรียกหนึ่งครั้ง ──
const ANSWER_DEFAULT = 1_024;
const ANSWER_MAX = 32_000;
/** ความยาวคำตอบที่จะส่งให้ผู้ให้บริการ — ค่าเพี้ยน = ค่าเริ่มต้น · ต้องใช้ค่าเดียวกันทั้งตอนจองและตอนเรียก */
export const answerTokens = (v: number | undefined): number => (Number.isFinite(v) && v! >= 1 ? Math.min(Math.floor(v!), ANSWER_MAX) : ANSWER_DEFAULT);
const IMAGE_TOKENS = 5_000;
const OVERHEAD_TOKENS = 1_000;
const WINDOW_TOKENS = 1_000_000;

/**
 * ยอดจองของครั้งนี้ = ประมาณด้านสูง: อักษรอังกฤษ/ตัวเลข/JSON 2 ตัวต่อ token · อักษรอื่น (ไทย) 2 token ต่อตัว · ทั้งหมดคิดราคาเขียนแคช + คำตอบเต็มความยาว
 *   ไม่ใช่ขอบบนที่พิสูจน์ได้ — ใช้จริงเกินที่จอง ก็ลงยอดจริงเต็มจำนวน เพดานจึงเกินได้ไม่มากกว่าส่วนต่างของครั้งที่กำลังเรียกอยู่
 */
export function worstCallMicroUsd(model: string, messages: readonly AiChatMessage[], tools: readonly AiToolDef[] | undefined, maxTokens: number): number {
  const images = messages.reduce((s, m) => s + (m.imageUrls?.length ?? 0), 0);
  const text = JSON.stringify([messages.map((m) => ({ ...m, imageUrls: undefined })), tools ?? []]);
  const ascii = text.replace(/[^ -~]/g, "").length;
  const input = Math.min(Math.ceil(ascii / 2) + (text.length - ascii) * 2 + images * IMAGE_TOKENS + OVERHEAD_TOKENS, WINDOW_TOKENS);
  return costMicroUsd(model, 0, maxTokens, { write: input });
}

// ── ยอดของวัน/เดือน ──
const monthStart = (d: Date): Date => {
  const p = bkkParts(d);
  return new Date(Date.UTC(p.y, p.mo, 1, -7));
};
const nextDay = (d: Date): Date => new Date(bkkDayStart(d).getTime() + 86_400_000);
type Sums = { cost: number; day: number; held: number; heldDay: number; commands: number; waiting: number };
/** คำสั่งเดียว = ภาพเดียวของข้อมูล (ยอดจองที่กำลังเปลี่ยนเป็นยอดจริงไม่หายและไม่นับซ้ำ) · waiting = งานที่กำลังเรียกครั้งแรก (ยังไม่นับเป็นครั้ง) */
async function sumsOf(db: Pick<typeof prisma, "$queryRaw">, tenantId: string, now: Date): Promise<Sums> {
  const day = bkkDayStart(now);
  const [r] = await db.$queryRaw<Sums[]>`
    WITH led AS (SELECT "costMicroUsd" c, "rounds" n, "createdAt" AS at FROM "LekhaAiTask" WHERE "tenantId" = ${tenantId} AND "userId" = ${DAY_USER} AND "createdAt" >= ${monthStart(now)} AND "createdAt" < ${nextResetBangkok(now)}),
    hold AS (SELECT "jobId", "costMicroUsd" c, "createdAt" AS at FROM "LekhaAiTask" WHERE "tenantId" = ${tenantId} AND "userId" = ${HOLD_USER} AND "createdAt" >= ${monthStart(now)} AND "createdAt" < ${nextResetBangkok(now)})
    SELECT (SELECT COALESCE(SUM(c), 0) FROM led)::float8 AS "cost",
           (SELECT COALESCE(SUM(c), 0) FROM led WHERE at >= ${day} AND at < ${nextDay(now)})::float8 AS "day",
           (SELECT COALESCE(SUM(c), 0) FROM hold)::float8 AS "held",
           (SELECT COALESCE(SUM(c), 0) FROM hold WHERE at >= ${day} AND at < ${nextDay(now)})::float8 AS "heldDay",
           (SELECT COALESCE(SUM(n), 0) FROM led)::int AS "commands",
           (SELECT COUNT(DISTINCT h."jobId") FROM hold h JOIN "LekhaAiTask" t ON t."id" = h."jobId" AND t."tenantId" = ${tenantId} AND t."rounds" = 0)::int AS "waiting"`;
  return r!;
}

export type LekhaHold = { id: string; tenantId: string; taskId: string; model: string; worstMicroUsd: number; /** เวลาที่จอง = วันที่ยอดลง */ at: Date };
export type TokenUse = Pick<AiReply, "tokensIn" | "tokensOut" | "cacheWrite" | "cacheRead">;
export interface LekhaBudget {
  /** กันที่ไว้ก่อนเรียก — ไม่ได้ = โยน LekhaAiBudgetError (ห้ามเรียกโมเดล) */
  reserve(r: { tenantId: string; taskId: string; model: string; worstMicroUsd: number }): Promise<LekhaHold>;
  /** ส่งคำขอไปแล้ว: ลงยอดจริงแทนยอดจอง · `use` = null หรือเป็นศูนย์หมด (ไม่รู้ยอด) = คิดเท่ายอดจอง · `answered` = ได้คำตอบ (นับครั้ง) — ไม่โยน */
  settle(h: LekhaHold, use: TokenUse | null, tier: string, answered: boolean): Promise<void>;
  /** แน่ใจว่าผู้ให้บริการไม่คิดเงิน: คืนยอดจอง ไม่นับ — ไม่โยน */
  release(h: LekhaHold): Promise<void>;
}

const count = (v: number | undefined) => (Number.isFinite(v) && v! > 0 ? Math.min(Math.round(v!), 100_000_000) : 0);
type Booking = { micro: number; use: TokenUse | null; tier: string | null; model: string; answered: boolean };
/** ลงยอดในแถวงานและสมุดรายวันพร้อมกัน — ไม่ดูสถานะงาน: ถูกหยุด/ล้างระหว่างเรียกก็จ่ายไปแล้ว · แถวงานหาย = ยอดของร้านยังลง */
async function bookSpend(tx: Prisma.TransactionClient, h: { tenantId: string; taskId: string; at: Date }, b: Booking): Promise<void> {
  const [u, more] = [b.use, b.answered ? 1 : 0];
  const [t] = await tx.$queryRaw<{ rounds: number }[]>`
    UPDATE "LekhaAiTask" SET "tier" = COALESCE(${b.tier}, "tier"), "model" = ${b.model}, "rounds" = "rounds" + ${more}, "costMicroUsd" = "costMicroUsd" + ${b.micro},
           "tokensIn" = "tokensIn" + ${count(u?.tokensIn)}, "tokensOut" = "tokensOut" + ${count(u?.tokensOut)}, "cacheWrite" = "cacheWrite" + ${count(u?.cacheWrite)}, "cacheRead" = "cacheRead" + ${count(u?.cacheRead)}, "updatedAt" = now()
     WHERE "id" = ${h.taskId} AND "tenantId" = ${h.tenantId} RETURNING "rounds"`;
  const first = b.answered && t?.rounds === 1 ? 1 : 0;
  const day = bkkYmd(h.at);
  await tx.$executeRaw`
    INSERT INTO "LekhaAiTask" AS d ("id", "tenantId", "userId", "clientMessageId", "source", "status", "wipedAt", "createdAt", "costMicroUsd", "rounds")
    VALUES (${`lekha-day:${h.tenantId}:${day}`}, ${h.tenantId}, ${DAY_USER}, ${day}, 'LEDGER', 'DONE', now(), ${bkkDayStart(h.at)}, ${b.micro}, ${first})
    ON CONFLICT ("tenantId", "userId", "clientMessageId") DO UPDATE SET "costMicroUsd" = d."costMicroUsd" + EXCLUDED."costMicroUsd", "rounds" = d."rounds" + EXCLUDED."rounds", "updatedAt" = now()`;
}

/**
 * ปิดยอดจอง: ลบแถวจองแล้วลงยอดแทน · แถวจองหายไปก่อน = ถูกกวาดตามอายุและลงยอดประมาณแล้ว ⇒ ลงเฉพาะส่วนต่าง
 *   `onlyIfHeld` = แถวจองหาย ⇒ ไม่ทำอะไร (คนอื่นปิดไปแล้ว)
 */
async function close(tx: Prisma.TransactionClient, h: LekhaHold, b: Omit<Booking, "model">, onlyIfHeld = false): Promise<void> {
  const held = (await tx.lekhaAiTask.deleteMany({ where: { id: h.id, tenantId: h.tenantId, userId: HOLD_USER } })).count > 0;
  if (!held && onlyIfHeld) return;
  const micro = held ? b.micro : b.micro - h.worstMicroUsd;
  if (micro || b.answered) await bookSpend(tx, h, { ...b, micro, model: h.model });
}

/** 🔴 เสียบเพดาน/นาฬิกาเองได้เฉพาะข้อสอบ — ใน src/ ใช้ `lekhaBudget` ตัวเดียว (LAI-8.11) */
export function makeLekhaBudget(deps: { capsOf?: (tenantId: string) => LekhaCaps; now?: () => Date } = {}): LekhaBudget {
  const capsOf = deps.capsOf ?? capsOfShop;
  const clock = deps.now ?? (() => new Date());

  const book = async ({ tenantId, taskId, model, worstMicroUsd }: Parameters<LekhaBudget["reserve"]>[0]) => {
    const now = clock();
    return prisma.$transaction(async (tx): Promise<{ id: string; at: Date } | { no: LekhaAiBudgetError }> => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`lekha-ai-cost:${tenantId}`}, 0))`;
      for (const d of await tx.lekhaAiTask.findMany({ where: { tenantId, userId: HOLD_USER, createdAt: { lte: new Date(now.getTime() - HOLD_TTL_MS) } } }))
        await close(tx, { id: d.id, tenantId, taskId: d.jobId ?? "", model: d.model ?? model, worstMicroUsd: d.costMicroUsd, at: d.createdAt }, { micro: d.costMicroUsd, use: null, tier: null, answered: false }, true);
      const t = await tx.lekhaAiTask.findFirst({ where: { id: taskId, tenantId, userId: { notIn: [HOLD_USER, DAY_USER] }, status: { in: LIVE }, wipedAt: null }, select: { rounds: true } });
      if (!t) return { no: new LekhaAiBudgetError("bad_task") };
      const [s, caps] = [await sumsOf(tx, tenantId, now), capsOf(tenantId)];
      // เขียนแบบ "ไม่ใช่ว่าพอ" — ค่าเพี้ยน (NaN) = ไม่พอ · เดือนก่อนวัน: เต็มทั้งคู่ห้ามบอกว่าพรุ่งนี้ใช้ได้
      if (!(s.cost + s.held + worstMicroUsd <= caps.costMicroUsd)) return { no: new LekhaAiBudgetError("cap_month", nextResetBangkok(now)) };
      if (caps.commands !== null && t.rounds === 0 && !(s.commands + s.waiting < caps.commands)) return { no: new LekhaAiBudgetError("cap_commands", nextResetBangkok(now)) };
      if (!(s.day + s.heldDay + worstMicroUsd <= caps.dayMicroUsd)) return { no: new LekhaAiBudgetError("cap_day", nextDay(now)) };
      const h = await tx.lekhaAiTask.create({
        data: { tenantId, userId: HOLD_USER, jobId: taskId, source: "HOLD", status: "RUNNING", model, costMicroUsd: worstMicroUsd, createdAt: now, wipedAt: now },
        select: { id: true },
      });
      return { id: h.id, at: now };
    }, DB_WAIT);
  };

  return {
    async reserve(r) {
      if (!isTenantId(r.tenantId) || !isTenantId(r.taskId)) throw new LekhaAiBudgetError("bad_task");
      const got = await book(r).catch(() => null);
      if (!got) {
        await noteOps("จองยอดค่าโมเดลไม่ได้ — ไม่เรียก", r.tenantId, `task=${r.taskId}`);
        throw new LekhaAiBudgetError("unreadable");
      }
      if ("no" in got) throw got.no;
      return { id: got.id, at: got.at, tenantId: r.tenantId, taskId: r.taskId, model: r.model, worstMicroUsd: r.worstMicroUsd };
    },

    async settle(h, use, tier, answered) {
      const known = !!use && count(use.tokensIn) + count(use.tokensOut) + count(use.cacheWrite) + count(use.cacheRead) > 0;
      // ราคาตามรุ่นที่สั่ง ไม่ใช่ชื่อที่ผู้ให้บริการตอบกลับมา
      const micro = known ? costMicroUsd(h.model, count(use.tokensIn), count(use.tokensOut), { write: count(use.cacheWrite), read: count(use.cacheRead) }) : h.worstMicroUsd;
      for (let round = 1; round <= 2; round++) {
        try {
          // รอบลองซ้ำ: แถวจองหายแล้ว = รอบก่อนเขียนสำเร็จแต่คำตอบของฐานหาย ⇒ ห้ามลงซ้ำ
          await prisma.$transaction((tx) => close(tx, h, { micro, use: known ? use : null, tier, answered }, round > 1), DB_WAIT);
          return;
        } catch {
          if (round === 2) await noteOps("ลงค่าโมเดลจริงไม่ได้ — ยอดจองจะกลายเป็นยอดใช้เมื่อหมดอายุ", h.tenantId, `task=${h.taskId} micro=${micro}`);
        }
      }
    },

    async release(h) {
      try {
        await prisma.$transaction((tx) => close(tx, h, { micro: 0, use: null, tier: null, answered: false }), DB_WAIT);
      } catch {
        await noteOps("คืนยอดจองค่าโมเดลไม่ได้ — จะกลายเป็นยอดใช้เมื่อหมดอายุ", h.tenantId, `task=${h.taskId}`);
      }
    },
  };
}
export const lekhaBudget = makeLekhaBudget();

type Spend = { commands: number; costMicroUsd: number; dayMicroUsd: number; heldMicroUsd: number; caps: LekhaCaps; resetAt: Date; dayResetAt: Date };
/** ยอดของร้านในเดือนและวันไทยที่ครอบ `now` — ฝั่งแพลตฟอร์ม/เครื่องยนต์เท่านั้น ห้ามส่งตัวเงินให้ร้าน · อ่านไม่ได้ = โยน */
export async function lekhaSpendOf(tenantId: string, now: Date = new Date()): Promise<Spend> {
  if (!isTenantId(tenantId)) throw new Error("ค่าร้านใช้ไม่ได้");
  const s = await sumsOf(prisma, tenantId, now);
  return { commands: s.commands, costMicroUsd: s.cost, dayMicroUsd: s.day, heldMicroUsd: s.held, caps: capsOfShop(tenantId), resetAt: nextResetBangkok(now), dayResetAt: nextDay(now) };
}

export type LekhaUsage = { percent: number; level: "ok" | "near" | "full"; resetAt: Date; dayFull: boolean; dayResetAt: Date };
/** สิ่งที่ร้านเห็น: % ของเพดานเดือนทั้งร้าน วันเริ่มรอบใหม่ และวันนี้เต็มหรือยัง (ไม่มีตัวเงิน ไม่มีรายคน) · อาจถูกปฏิเสธก่อนถึง 100% ถ้าที่เหลือไม่พอสำหรับครั้งที่ใหญ่ */
export async function lekhaUsageOf(tenantId: string, now: Date = new Date()): Promise<LekhaUsage> {
  const s = await lekhaSpendOf(tenantId, now);
  const pct = (used: number, cap: number) => (cap > 0 ? Math.floor((used * 100) / cap) : 100);
  const percent = Math.min(100, Math.max(pct(s.costMicroUsd, s.caps.costMicroUsd), s.caps.commands === null ? 0 : pct(s.commands, s.caps.commands)));
  return { percent, level: percent >= 100 ? "full" : percent >= 80 ? "near" : "ok", resetAt: s.resetAt, dayFull: s.dayMicroUsd >= s.caps.dayMicroUsd, dayResetAt: s.dayResetAt };
}
