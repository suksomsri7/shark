// cost.ts — เพดานค่าโมเดลและการนับครั้งของ Lekha AI ต่อร้าน: ต่อวันไทยและต่อเดือนไทย (ใบ W08)
//
//   จองยอดแย่ที่สุดก่อนเรียก → เรียก → ปรับเป็นยอดจริง · ผู้เรียกมีที่เดียวคือ model-gate.ts (ข้อสอบ LAI-8.11) ไม่มีทางข้าม
//   • ผู้ให้บริการปัดหรือตอบ error เอง = คืนยอดจอง · 🔴 ผลไม่แน่ชัด (หมดเวลา สายหลุด) = ยอดจองกลายเป็นยอดใช้ (ตารางกรณี: `outcomeOf` ใน model-gate.ts)
//   • "1 ครั้ง" = แถวงานที่ได้คำตอบจากโมเดลรอบแรก ⇒ ตอบคำถามกลับต้องทำต่อในแถวงานเดิม · อธิบาย ยืนยัน ย้อน แจ้งปัญหา ไม่เรียกโมเดล = 0
//   • ที่เก็บ = LekhaAiTask ทั้งหมด ไม่มีตารางใหม่: ยอดต่อคำสั่งอยู่ในแถวงาน และมีแถวของระบบ 3 ชนิด (SYSTEM_USERS · `userId` ไม่ใช่ผู้ใช้จริง ไม่มีข้อความ)
//       HOLD_USER ยอดจองระหว่างเรียก · DAY_USER สมุดยอดของร้าน 1 แถวต่อวันไทย (เพดานอ่านจากแถวนี้ ไม่ใช่จากแถวงาน) · DOWN_USER ตัวตัดวงจร ร้านละไม่เกิน 1 แถว
//     🔴 นับแถวของตารางนี้ "ทั้งร้าน" ต้องตัด SYSTEM_USERS ออก · ทางอ่านของคน (myTasks ฯลฯ) กรองด้วย userId อยู่แล้ว
//   • ยอดลงวัน/เดือนของเวลาที่เรียก ไม่ใช่วันที่สั่ง ⇒ งานที่ติดเพดานเมื่อวานทำต่อวันนี้ได้
//   • กระบวนการตายระหว่างเรียก: เลย HOLD_TTL_MS แล้วการจองครั้งถัดไปเปลี่ยนเป็นยอดใช้ของวันนั้น (แถวจองเป็น SWEPT ไว้รอผลจริงที่อาจมาทีหลัง) และนับเป็นล้มของตัวตัดวงจร (ตายพร้อมกัน = หนึ่งเหตุ · มีครั้งที่ตอบได้หลังจองแล้ว = ไม่นับ)
//   • ทุกการแตะแถวของระบบถือล็อกต่อร้านตัวเดียวกัน (advisory) และไม่ถือระหว่างเรียกโมเดล · ฐานล้ม = ไม่ให้เรียก
import { randomUUID } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/core/db";
import { bkkDayStart, bkkParts, bkkYmd } from "@/lib/core/quiet-hours";
import type { AiChatMessage, AiReply, AiToolDef } from "../provider";
import { MICRO_PER_USD, priceOf } from "../pricing";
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
const DOWN_USER = "__down__";
export const SYSTEM_USERS: readonly string[] = [HOLD_USER, DAY_USER, DOWN_USER];
/** เวลาสูงสุดของการเรียกหนึ่งครั้ง = PROVIDER_FETCH_TIMEOUT_MS ของ ai/provider.ts (ไฟล์นี้ห้าม import ค่าจากผู้ให้บริการ ตาม LAI-8.11 · ข้อสอบ LAI-8.26 คุมให้ตรงกัน) */
export const CALL_MAX_MS = 90_000;
/** ต้องยาวกว่า CALL_MAX_MS มากพอ — สั้นไป = ลงยอดประมาณทั้งที่ยังเรียกอยู่ (ผลจริงมาทีหลังยังแทนได้) */
export const HOLD_TTL_MS = 5 * 60_000;
const SWEEP_MAX = 50;
/** ตัวตัดวงจรต่อร้าน: ผู้ให้บริการล่ม/ผลไม่แน่ชัดติดกันครบจำนวนในช่วงเวลานี้ = พักไม่ยิง (กันร้านเสียเพดานและผู้ใช้รอเปล่า) · พ้นพักแล้วลองทีละหนึ่ง จนมีครั้งที่ตอบได้ */
export const DOWN_LIMIT = 3;
export const DOWN_WINDOW_MS = 10 * 60_000;
export const DOWN_PAUSE_MS = 5 * 60_000;
/**
 * ยอดจองค้างที่จองห่างจากแถวแรกของเหตุไม่เกินนี้ = กระบวนการตายครั้งเดียว: คำขอที่วิ่งอยู่พร้อมกัน ณ เวลาที่ตาย จองห่างกันได้ไม่เกินอายุของคำขอหนึ่งรายการ
 *   (เวลาเรียกสูงสุด + เผื่อช่วงจองและปิดยอด 30 วิ) · จองห่างกว่านี้ = อธิบายด้วยการตายครั้งเดียวไม่ได้ จึงนับเป็นคนละเหตุ
 */
export const SAME_DEATH_MS = CALL_MAX_MS + 30_000;
const LIVE = ["QUEUED", "RUNNING", "WAITING"];
const DB_WAIT = { timeout: 10_000, maxWait: 5_000 };

export type LekhaBudgetReason = "cap_month" | "cap_day" | "cap_commands" | "busy" | "too_large" | "unsupported_input" | "provider_down" | "bad_task" | "unreadable";
const SAY: Record<LekhaBudgetReason, string> = {
  cap_month: "เดือนนี้ใช้ Lekha AI ครบเพดานแล้ว ใช้ต่อได้เมื่อเริ่มเดือนใหม่",
  cap_day: "วันนี้ใช้ Lekha AI ครบเพดานแล้ว พรุ่งนี้ใช้ได้อีก",
  cap_commands: "เดือนนี้สั่ง Lekha AI ครบจำนวนแล้ว ใช้ต่อได้เมื่อเริ่มเดือนใหม่",
  busy: "ตอนนี้มีคำสั่งอื่นของร้านกำลังทำอยู่ รอสักครู่แล้วลองใหม่",
  too_large: "คำสั่งนี้ใหญ่เกินไป ลองแบ่งเป็นส่วนที่เล็กลง",
  unsupported_input: "ตอนนี้ Lekha AI ยังอ่านไฟล์เอกสารไม่ได้",
  provider_down: "ตอนนี้ Lekha AI ตอบไม่ได้ ลองใหม่อีกครั้งในอีกไม่กี่นาที",
  bad_task: "คำสั่งนี้จบหรือถูกหยุดไปแล้ว",
  unreadable: "ตอนนี้ Lekha AI ตอบไม่ได้ ลองใหม่อีกครั้งในอีกสักครู่",
};
/**
 * ไม่ได้เรียกโมเดล — ข้อความแสดงผู้ใช้ได้
 *   `cap_day` พรุ่งนี้ใช้ได้อีก · `cap_month`/`cap_commands` รอรอบใหม่ · `provider_down` รอจนพ้นช่วงพักหรือจนตัวลองหลังพักจบ (สี่เหตุนี้มี resetAt)
 *   `busy` ที่เหลือถูกคำสั่งอื่นจองไว้ชั่วคราว · `too_large` ครั้งเดียวเกินเพดานของร้าน/รูปมากเกิน รอแล้วก็ไม่ผ่าน · `unsupported_input` มีไฟล์เอกสาร
 */
export class LekhaAiBudgetError extends Error {
  constructor(readonly reason: LekhaBudgetReason, readonly resetAt: Date | null = null) {
    super(SAY[reason]);
    this.name = "LekhaAiBudgetError";
  }
}

// ── ราคา ──
/**
 * รุ่นที่ประตูยอมเรียก = รุ่นที่ยืนยันแล้วว่ามีราคาของตัวเองในตารางกลาง (ai/pricing.ts) — เพิ่มรุ่น = ใส่ราคาในตารางกลางก่อน
 *   🔴 ตัวเลขราคายังไม่ได้เทียบกับหน้าราคาทางการของผู้ให้บริการ (2 ม.ค. 2570) — ต้องเทียบก่อนเปิดร้านแรก
 */
const PRICED_MODELS: readonly string[] = ["claude-haiku-4-5", "claude-sonnet-5"];
export const isPricedModel = (id: string): boolean => PRICED_MODELS.includes(id);
/** ค่าโมเดลจริง ไม่คูณกำไร (`costMicroUsd` ของตารางกลางคูณ SHARK_AI_PRICE_MARKUP = ราคาขาย ใช้เทียบเพดานต้นทุนไม่ได้) */
function modelCost(model: string, u: { in?: number; out?: number; write?: number; read?: number }): number {
  const p = priceOf(model);
  const usd = ((u.in ?? 0) * p.inPerM + (u.out ?? 0) * p.outPerM + (u.write ?? 0) * p.cacheWritePerM + (u.read ?? 0) * p.cacheReadPerM) / 1_000_000;
  return usd > 0 ? Math.max(1, Math.ceil(usd * MICRO_PER_USD)) : 0;
}

// ── ยอดแย่ที่สุดของการเรียกหนึ่งครั้ง ──
const ANSWER_DEFAULT = 1_024;
const ANSWER_MAX = 32_000;
/** ความยาวคำตอบที่จะส่งให้ผู้ให้บริการ — ค่าเพี้ยน = ค่าเริ่มต้น · ต้องใช้ค่าเดียวกันทั้งตอนจองและตอนเรียก */
export const answerTokens = (v: number | undefined): number => (Number.isFinite(v) && v! >= 1 ? Math.min(Math.floor(v!), ANSWER_MAX) : ANSWER_DEFAULT);
/** รูปต่อการเรียกหนึ่งครั้ง (เท่าจำนวนไฟล์แนบต่อข้อความของห้องแชทเดิม) */
export const IMAGES_MAX = 5;
const IMAGE_TOKENS = 5_000;
const OVERHEAD_TOKENS = 1_000;

/**
 * สิ่งที่ยังไม่รับ: เอกสาร/PDF (ค่าโมเดลขึ้นกับจำนวนหน้า ซึ่งดูจากขนาดไฟล์ไม่ได้ — ต้องมีตัวประมาณต่อหน้าก่อนเปิด) · รูปเกินจำนวน
 */
export function refuseInput(messages: readonly AiChatMessage[]): LekhaBudgetReason | null {
  const images = messages.flatMap((m) => m.imageUrls ?? []);
  if (messages.some((m) => m.documents && m.documents.length !== 0) || images.some((u) => /^\s*data:(?!image\/)/i.test(u))) return "unsupported_input";
  return images.length > IMAGES_MAX ? "too_large" : null;
}

/**
 * ยอดจองของครั้งนี้ = ประมาณด้านสูง: อักษรอังกฤษ/ตัวเลข/JSON 2 ตัวต่อ token · อักษรอื่น (ไทย) 2 token ต่อตัว · ทั้งหมดคิดราคาเขียนแคช + คำตอบเต็มความยาว
 *   ไม่ใช่ขอบบนที่พิสูจน์ได้ — ใช้จริงเกินที่จองก็ลงยอดจริงเต็ม เพดานจึงเกินได้เท่าผลรวมส่วนต่างของทุกครั้งที่กำลังเรียกพร้อมกัน
 */
export function worstCallMicroUsd(model: string, messages: readonly AiChatMessage[], tools: readonly AiToolDef[] | undefined, maxTokens: number): number {
  const images = messages.reduce((s, m) => s + (m.imageUrls?.length ?? 0), 0);
  const text = JSON.stringify([messages.map((m) => ({ ...m, imageUrls: undefined })), tools ?? []]);
  const ascii = text.replace(/[^ -~]/g, "").length;
  return modelCost(model, { write: Math.ceil(ascii / 2) + (text.length - ascii) * 2 + images * IMAGE_TOKENS + OVERHEAD_TOKENS, out: maxTokens });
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
    hold AS (SELECT "jobId", "costMicroUsd" c, "createdAt" AS at FROM "LekhaAiTask" WHERE "tenantId" = ${tenantId} AND "userId" = ${HOLD_USER} AND "status" = 'RUNNING' AND "createdAt" >= ${monthStart(now)} AND "createdAt" < ${nextResetBangkok(now)})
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
/** answered ได้คำตอบ (นับครั้ง) · alive ผู้ให้บริการตอบแต่ไม่มีคำตอบให้ใช้ · down ล่ม/ผลไม่แน่ชัด (นับเข้าตัวตัดวงจร) · neutral คำขอถูกปัด/ล้มในเครื่อง ไม่บอกว่าผู้ให้บริการดีหรือเสีย */
export type CallEnd = "answered" | "alive" | "down" | "neutral";
export interface LekhaBudget {
  /** กันที่ไว้ก่อนเรียก — ไม่ได้ = โยน LekhaAiBudgetError (ห้ามเรียกโมเดล) */
  reserve(r: { tenantId: string; taskId: string; model: string; worstMicroUsd: number }): Promise<LekhaHold>;
  /** อาจถูกคิดเงินแล้ว: ลงยอดจริงแทนยอดจอง · `use` = null หรือเป็นศูนย์หมด (ไม่รู้ยอด) = คิดเท่ายอดจอง — ไม่โยน */
  settle(h: LekhaHold, use: TokenUse | null, tier: string, end: CallEnd): Promise<void>;
  /** ไม่ถูกคิดเงิน: คืนยอดจอง ไม่นับ — ไม่โยน */
  release(h: LekhaHold, end: CallEnd): Promise<void>;
}

const count = (v: number | undefined) => (Number.isFinite(v) && v! > 0 ? Math.min(Math.round(v!), 100_000_000) : 0);
const lockShop = (tx: Prisma.TransactionClient, tenantId: string) => tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`lekha-ai-cost:${tenantId}`}, 0))`;
async function addToDay(tx: Prisma.TransactionClient, tenantId: string, at: Date, micro: number, commands: number): Promise<void> {
  await tx.$executeRaw`
    INSERT INTO "LekhaAiTask" AS d ("id", "tenantId", "userId", "clientMessageId", "source", "status", "wipedAt", "createdAt", "costMicroUsd", "rounds")
    VALUES (${randomUUID()}, ${tenantId}, ${DAY_USER}, ${bkkYmd(at)}, 'LEDGER', 'DONE', now(), ${bkkDayStart(at)}, ${micro}, ${commands})
    ON CONFLICT ("tenantId", "userId", "clientMessageId") DO UPDATE SET "costMicroUsd" = d."costMicroUsd" + EXCLUDED."costMicroUsd", "rounds" = d."rounds" + EXCLUDED."rounds", "updatedAt" = now()`;
}

/**
 * ยอดจองที่เลยอายุ → ยอดใช้ของงานและวันที่จอง ครั้งละไม่เกิน SWEEP_MAX (ที่เหลือยังกันที่อยู่ รอรอบถัดไป) · แถวเก็บไว้ 1 วันเป็น SWEPT รอผลจริงมาแทน
 *   ตัวตัดวงจรรู้ว่าล้ม ณ เวลาที่เลยอายุ (ไม่ใช่เวลาที่กวาด — ค้างจากเมื่อวานไม่ทำให้ร้านถูกพักวันนี้)
 */
async function sweep(tx: Prisma.TransactionClient, tenantId: string, now: Date): Promise<{ stale: number; paused: boolean }> {
  const old = await tx.lekhaAiTask.findMany({ where: { tenantId, userId: HOLD_USER, status: "RUNNING", createdAt: { lte: new Date(now.getTime() - HOLD_TTL_MS) } }, orderBy: { createdAt: "asc" }, take: SWEEP_MAX, select: { id: true, costMicroUsd: true, createdAt: true } });
  if (!old.length) return { stale: 0, paused: false };
  const ids = old.map((d) => d.id);
  await tx.lekhaAiTask.updateMany({ where: { id: { in: ids } }, data: { status: "SWEPT" } });
  await tx.$executeRaw`
    UPDATE "LekhaAiTask" t SET "costMicroUsd" = t."costMicroUsd" + g.c, "updatedAt" = now()
      FROM (SELECT "jobId", SUM("costMicroUsd")::int c FROM "LekhaAiTask" WHERE "id" = ANY(${ids}::text[]) GROUP BY "jobId") g WHERE t."id" = g."jobId" AND t."tenantId" = ${tenantId}`;
  const days: Record<string, { at: Date; micro: number }> = {};
  for (const d of old) (days[bkkYmd(d.createdAt)] ??= { at: d.createdAt, micro: 0 }).micro += d.costMicroUsd;
  for (const d of Object.values(days)) await addToDay(tx, tenantId, d.at, d.micro, 0);
  await tx.lekhaAiTask.deleteMany({ where: { tenantId, userId: HOLD_USER, status: "SWEPT", createdAt: { lte: new Date(now.getTime() - 86_400_000) } } });
  return { stale: old.length, paused: await noteDown(tx, tenantId, old.map((d) => ({ at: new Date(d.createdAt.getTime() + HOLD_TTL_MS), heldAt: d.createdAt, died: true })), now) };
}

/** ความล้มหนึ่งครั้ง: at รู้ว่าล้มเมื่อไร · heldAt จองเมื่อไร · died = ยอดจองค้างที่ถูกกวาด (ไม่มีผลกลับมา) */
type Down = { at: Date; heldAt: Date; died: boolean };
/**
 * จดความล้มตามลำดับเวลา — true = เริ่มพักหรือพักต่อ และยังไม่พ้นพัก ณ ตอนนี้
 *   แถว DOWN_USER: rounds ล้มติดกัน · startedAt ล้มครั้งแรกของช่วงนับ · finishedAt พักถึงเมื่อไร (มีค่าและผ่านไปแล้ว = รอผลตัวลอง)
 *     · decidedAt ผู้ให้บริการตอบได้ล่าสุดเมื่อไร · undoneAt เวลาจองแถวแรกของเหตุตายล่าสุดที่นับแล้ว (เหตุเดียวอาจถูกกวาดคนละรอบ)
 */
async function noteDown(tx: Prisma.TransactionClient, tenantId: string, downs: readonly Down[], now: Date): Promise<boolean> {
  const was = await tx.lekhaAiTask.findFirst({ where: { tenantId, userId: DOWN_USER }, select: { id: true, rounds: true, startedAt: true, finishedAt: true, decidedAt: true, undoneAt: true } });
  let [rounds, startedAt, finishedAt, diedAt, set] = [was?.rounds ?? 0, was?.startedAt ?? null, was?.finishedAt ?? null, was?.undoneAt ?? null, false];
  for (const { at, heldAt, died } of downs) {
    if (finishedAt && heldAt < finishedAt) continue; // จองก่อนพ้นพัก = ไม่ใช่ตัวลอง: ไม่ยืดเวลาพัก
    const probe = !!finishedAt; // เคยพักแล้วและยังไม่มีครั้งที่ตอบได้ = ตัวลองล้ม: พักต่อทันที ไม่ดูช่วงเวลานับ
    if (died) {
      if (was?.decidedAt && heldAt < was.decidedAt) continue; // หลังจองแล้วผู้ให้บริการยังตอบได้ = เครื่องเราตายเอง ไม่ใช่ล่ม
      if (!probe && diedAt && Math.abs(heldAt.getTime() - diedAt.getTime()) <= SAME_DEATH_MS) continue;
      diedAt = heldAt;
    }
    const gap = startedAt ? at.getTime() - startedAt.getTime() : null;
    if (!probe && gap !== null && gap <= -DOWN_WINDOW_MS) continue; // เก่ากว่าช่วงที่กำลังนับ
    const again = probe || (gap !== null && gap < DOWN_WINDOW_MS);
    rounds = again ? rounds + 1 : 1;
    if (!again) startedAt = at;
    if (!probe && rounds < DOWN_LIMIT) continue;
    finishedAt = new Date(at.getTime() + DOWN_PAUSE_MS);
    set = true;
  }
  const paused = set && finishedAt! > now;
  // พักที่เพิ่งรู้จากการกวาดแต่จบไปนานกว่าช่วงนับแล้ว (เช่นเมื่อวาน) = เริ่มนับใหม่ ไม่ต้องรอตัวลอง
  if (set && !was?.finishedAt && finishedAt!.getTime() <= now.getTime() - DOWN_WINDOW_MS) [rounds, startedAt, finishedAt] = [0, null, null];
  const data = { rounds, startedAt, finishedAt, undoneAt: diedAt };
  if (was) await tx.lekhaAiTask.updateMany({ where: { id: was.id }, data });
  else await tx.lekhaAiTask.create({ data: { ...data, tenantId, userId: DOWN_USER, clientMessageId: "down", source: "HEALTH", status: "DONE", wipedAt: new Date() }, select: { id: true } });
  return paused;
}
/** ผู้ให้บริการตอบได้: เริ่มนับใหม่ และจำเวลาไว้หักล้างยอดจองค้างที่จองก่อนหน้านี้ */
async function noteUp(tx: Prisma.TransactionClient, tenantId: string, now: Date): Promise<void> {
  await tx.$executeRaw`
    INSERT INTO "LekhaAiTask" AS d ("id", "tenantId", "userId", "clientMessageId", "source", "status", "wipedAt", "decidedAt")
    VALUES (${randomUUID()}, ${tenantId}, ${DOWN_USER}, 'down', 'HEALTH', 'DONE', now(), ${now})
    ON CONFLICT ("tenantId", "userId", "clientMessageId") DO UPDATE SET "rounds" = 0, "startedAt" = NULL, "finishedAt" = NULL, "undoneAt" = NULL, "decidedAt" = GREATEST(d."decidedAt", EXCLUDED."decidedAt"), "updatedAt" = now()`;
}

/** ตัวตัดวงจรให้เรียกได้ไหม — null = ได้ · เวลา = ควรลองใหม่เมื่อไร · ต้องถือล็อกร้านและกวาดยอดค้างแล้ว */
async function blockedUntil(tx: Prisma.TransactionClient, tenantId: string, now: Date): Promise<Date | null> {
  const until = (await tx.lekhaAiTask.findFirst({ where: { tenantId, userId: DOWN_USER, finishedAt: { not: null } }, select: { finishedAt: true } }))?.finishedAt;
  if (!until || until > now) return until ?? null;
  // พ้นพักแล้วแต่ยังไม่มีครั้งที่ตอบได้: ยอดจองที่เกิดหลังพ้นพัก = ตัวลองที่กำลังเรียก ให้มีทีละหนึ่ง · ตัวลองที่ตายหลุดเองเมื่อยอดจองเลยอายุ
  const probe = await tx.lekhaAiTask.findFirst({ where: { tenantId, userId: HOLD_USER, status: "RUNNING", createdAt: { gte: until } }, orderBy: { createdAt: "desc" }, select: { createdAt: true } });
  if (!probe) return null;
  // ปกติรู้ผลภายในเวลาเรียกสูงสุด · เลยแล้วยังไม่ปิดยอด = ตัวลองน่าจะตาย ต้องรอยอดจองเลยอายุ
  const end = new Date(probe.createdAt.getTime() + CALL_MAX_MS);
  return end > now ? end : new Date(probe.createdAt.getTime() + HOLD_TTL_MS);
}

type Close = { micro: number; use: TokenUse | null; tier: string | null; end: CallEnd };
/**
 * ปิดยอดจองหนึ่งรายการ (ถือล็อกร้านแล้ว) — ไม่ดูสถานะงาน: ถูกหยุด/ล้างระหว่างเรียกก็จ่ายไปแล้ว · แถวงานหาย = ยอดของร้านยังลง
 *   RUNNING = ลงยอดเต็ม · SWEPT = ลงยอดประมาณไปแล้ว ⇒ ลงเฉพาะส่วนต่าง · ไม่มีแถว = ปิดไปแล้ว (รอบลองซ้ำ) หรือร้านถูกลบ ⇒ ห้ามลง คืน null
 */
async function close(tx: Prisma.TransactionClient, h: LekhaHold, b: Close): Promise<"RUNNING" | "SWEPT" | null> {
  const row = await tx.lekhaAiTask.findFirst({ where: { id: h.id, tenantId: h.tenantId, userId: HOLD_USER }, select: { status: true } });
  if (!row) return null;
  const was = row.status === "SWEPT" ? "SWEPT" : "RUNNING";
  await tx.lekhaAiTask.deleteMany({ where: { id: h.id, tenantId: h.tenantId, userId: HOLD_USER } });
  const micro = was === "SWEPT" ? b.micro - h.worstMicroUsd : b.micro;
  const answered = b.end === "answered" ? 1 : 0;
  if (!micro && !answered && !b.use) return was;
  const [t] = await tx.$queryRaw<{ rounds: number }[]>`
    UPDATE "LekhaAiTask" SET "tier" = COALESCE(${b.tier}, "tier"), "model" = ${h.model}, "rounds" = "rounds" + ${answered}, "costMicroUsd" = "costMicroUsd" + ${micro},
           "tokensIn" = "tokensIn" + ${count(b.use?.tokensIn)}, "tokensOut" = "tokensOut" + ${count(b.use?.tokensOut)}, "cacheWrite" = "cacheWrite" + ${count(b.use?.cacheWrite)}, "cacheRead" = "cacheRead" + ${count(b.use?.cacheRead)}, "updatedAt" = now()
     WHERE "id" = ${h.taskId} AND "tenantId" = ${h.tenantId} RETURNING "rounds"`;
  await addToDay(tx, h.tenantId, h.at, micro, answered && t?.rounds === 1 ? 1 : 0);
  return was;
}

/** จดสุขภาพผู้ให้บริการจากผลของครั้งหนึ่ง — true = เริ่มพัก · ล้มของแถวที่ถูกกวาดไปแล้ว = นับไปแล้วตอนกวาด */
async function noteHealth(tx: Prisma.TransactionClient, h: LekhaHold, end: CallEnd, was: "RUNNING" | "SWEPT", now: Date): Promise<boolean> {
  if (end === "down") return was === "RUNNING" && noteDown(tx, h.tenantId, [{ at: now, heldAt: h.at, died: false }], now);
  if (end !== "neutral") await noteUp(tx, h.tenantId, now);
  return false;
}
const PAUSED = `ผู้ให้บริการโมเดลล้มติดกันครบ ${DOWN_LIMIT} ครั้งหรือตัวลองหลังพักล้ม — พักร้านนี้ชั่วคราว`;

/** 🔴 เสียบเพดาน/นาฬิกาเองได้เฉพาะข้อสอบ — ใน src/ ใช้ `lekhaBudget` ตัวเดียว (LAI-8.11) */
export function makeLekhaBudget(deps: { capsOf?: (tenantId: string) => LekhaCaps; now?: () => Date } = {}): LekhaBudget {
  const capsOf = deps.capsOf ?? capsOfShop;
  const clock = deps.now ?? (() => new Date());

  const book = async ({ tenantId, taskId, model, worstMicroUsd }: Parameters<LekhaBudget["reserve"]>[0]) => {
    const now = clock();
    return prisma.$transaction(async (tx): Promise<{ stale: number; paused: boolean } & ({ id: string; at: Date } | { no: LekhaAiBudgetError })> => {
      await lockShop(tx, tenantId);
      const swept = await sweep(tx, tenantId, now);
      const no = (reason: LekhaBudgetReason, resetAt: Date | null = null) => ({ no: new LekhaAiBudgetError(reason, resetAt), ...swept });
      const t = await tx.lekhaAiTask.findFirst({ where: { id: taskId, tenantId, userId: { notIn: [...SYSTEM_USERS] }, status: { in: LIVE }, wipedAt: null }, select: { rounds: true } });
      if (!t) return no("bad_task");
      const blocked = await blockedUntil(tx, tenantId, now);
      if (blocked) return no("provider_down", blocked);
      const [s, caps] = [await sumsOf(tx, tenantId, now), capsOf(tenantId)];
      const [month, day, one] = [caps.costMicroUsd, caps.dayMicroUsd, worstMicroUsd];
      // เขียนแบบ "ไม่ใช่ว่าพอ" — ค่าเพี้ยน (NaN) = ไม่พอ · เดือนก่อนวัน: เต็มทั้งคู่ห้ามบอกว่าพรุ่งนี้ใช้ได้
      if (!(one <= month && one <= day)) return no("too_large");
      if (!(s.cost + one <= month)) return no("cap_month", nextResetBangkok(now));
      if (caps.commands !== null && t.rounds === 0 && !(s.commands < caps.commands)) return no("cap_commands", nextResetBangkok(now));
      if (!(s.day + one <= day)) return no("cap_day", nextDay(now));
      // ใช้จริงยังพอ แต่ถูกคำสั่งที่กำลังเรียกจองไว้ — ส่วนใหญ่คืนเมื่อเรียกเสร็จ
      if (!(s.cost + s.held + one <= month && s.day + s.heldDay + one <= day) || (caps.commands !== null && t.rounds === 0 && !(s.commands + s.waiting < caps.commands))) return no("busy");
      const h = await tx.lekhaAiTask.create({
        data: { tenantId, userId: HOLD_USER, jobId: taskId, source: "HOLD", status: "RUNNING", model, costMicroUsd: worstMicroUsd, createdAt: now, wipedAt: now },
        select: { id: true },
      });
      return { id: h.id, at: now, ...swept };
    }, DB_WAIT);
  };

  /** ปิดยอดจองแบบลองซ้ำหนึ่งครั้ง — แถวจองหายในรอบลองซ้ำ = รอบก่อนเขียนสำเร็จแต่คำตอบของฐานหาย · หายตั้งแต่รอบแรก = ผิดปกติ ต้องมีคนเห็น */
  const finish = async (h: LekhaHold, b: Close) => {
    const memo = `task=${h.taskId} model=${h.model} micro=${b.micro}`;
    for (let round = 1; round <= 2; round++) {
      try {
        const done = await prisma.$transaction(async (tx) => {
          await lockShop(tx, h.tenantId);
          const was = await close(tx, h, b);
          return { closed: !!was, paused: !!was && (await noteHealth(tx, h, b.end, was, clock())) };
        }, DB_WAIT);
        if (!done.closed && round === 1) await noteOps("แถวจองหายก่อนปิดยอดค่าโมเดล — ยอดนี้ไม่ได้ลง", h.tenantId, memo);
        if (done.paused) await noteOps(PAUSED, h.tenantId, memo);
        return;
      } catch {
        if (round === 2) await noteOps("ปิดยอดจองค่าโมเดลไม่ได้ — จะกลายเป็นยอดใช้เมื่อหมดอายุ", h.tenantId, memo);
      }
    }
  };

  return {
    async reserve(r) {
      if (!isTenantId(r.tenantId) || !isTenantId(r.taskId)) throw new LekhaAiBudgetError("bad_task");
      const got = await book(r).catch(() => null);
      if (!got) {
        await noteOps("จองยอดค่าโมเดลไม่ได้ — ไม่เรียก", r.tenantId, `task=${r.taskId}`);
        throw new LekhaAiBudgetError("unreadable");
      }
      // ผู้ให้บริการอาจคิดเงินครั้งที่ตายกลางทางต่างจากที่ประมาณ — ให้คนเทียบกับใบแจ้งหนี้ได้
      if (got.stale) await noteOps("ยอดจองค่าโมเดลค้างเกินอายุ ลงเป็นยอดใช้โดยประมาณ", r.tenantId, `count=${got.stale}`);
      if (got.paused) await noteOps(PAUSED, r.tenantId, `swept=${got.stale}`);
      if ("no" in got) throw got.no;
      return { id: got.id, at: got.at, tenantId: r.tenantId, taskId: r.taskId, model: r.model, worstMicroUsd: r.worstMicroUsd };
    },

    async settle(h, use, tier, end) {
      const u = { in: count(use?.tokensIn), out: count(use?.tokensOut), write: count(use?.cacheWrite), read: count(use?.cacheRead) };
      const known = u.in + u.out + u.write + u.read > 0;
      // ราคาตามรุ่นที่สั่ง ไม่ใช่ชื่อที่ผู้ให้บริการตอบกลับมา
      await finish(h, { micro: known ? modelCost(h.model, u) : h.worstMicroUsd, use: known ? use : null, tier, end });
    },
    release: (h, end) => finish(h, { micro: 0, use: null, tier: null, end }),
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

/** ที่เหลือน้อยกว่านี้ = ถือว่าเต็ม: ยอดจองของคำสั่งทั่วไปหนึ่งครั้ง (ระดับกลาง + ชุดคำสั่งตามจอเต็มเพดาน 8,000 token ซึ่งจองเผื่อสองเท่า) */
export const MIN_ROOM_MICRO = modelCost(PRICED_MODELS[0]!, { write: 16_000, out: ANSWER_DEFAULT });

export type LekhaUsage = { percent: number; level: "ok" | "near" | "full"; resetAt: Date; dayFull: boolean; dayResetAt: Date };
/**
 * สิ่งที่ร้านเห็น: % ของเพดานเดือนทั้งร้าน วันเริ่มรอบใหม่ และวันนี้เต็มหรือยัง (ไม่มีตัวเงิน ไม่มีรายคน)
 *   ไม่รวมยอดจองที่กำลังเรียก (ชั่วคราว = เหตุ `busy`) · 🔴 ไม่ตรวจว่าร้านเปิดหรือผู้ถามเป็นใคร — เส้น API ต้องตรวจเอง
 */
export async function lekhaUsageOf(tenantId: string, now: Date = new Date()): Promise<LekhaUsage> {
  const s = await lekhaSpendOf(tenantId, now);
  const pct = (used: number, cap: number) => (cap > 0 ? Math.floor((used * 100) / cap) : 100);
  const full = s.costMicroUsd + MIN_ROOM_MICRO > s.caps.costMicroUsd || (s.caps.commands !== null && s.commands >= s.caps.commands);
  const percent = full ? 100 : Math.min(99, Math.max(0, pct(s.costMicroUsd, s.caps.costMicroUsd), s.caps.commands === null ? 0 : pct(s.commands, s.caps.commands)));
  return { percent, level: full ? "full" : percent >= 80 ? "near" : "ok", resetAt: s.resetAt, dayFull: s.dayMicroUsd + MIN_ROOM_MICRO > s.caps.dayMicroUsd, dayResetAt: s.dayResetAt };
}
