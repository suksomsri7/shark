// postings.ts — ตัวกวาด + ตัวอ่าน + คำสั่งของคน สำหรับ "รายการบัตรที่รับเงินแล้วแต่ยังไม่ลงบัญชี" (native M5b รอบแก้ที่หนึ่ง P1 · รอบแก้ที่สอง ม1 ม2 ก1)
//
// งานรายวันของบัตร (`expireDue` ที่ facade ส่งออก = ตัวในไฟล์นี้) ลงให้ซ้ำจนสำเร็จ · `listUnposted` ให้อ่านว่าอะไรค้าง เพราะอะไร
// 🔴 ตัวกวาดลงเฉพาะสถานะ `auto` (เกณฑ์ทั้งหมดอยู่ที่ `pending.ts`) — รายการเก่า/ไม่มีหลักฐาน = รอคนสั่ง `postNow` เพราะร้านอาจลงมือไว้แล้ว
// 🔴 ตัวกวาดวิ่งก่อนงานรายวันอื่นในคิวเดียวกัน (บัตรหมดอายุ · ตรา · รางวัล · voucher) ⇒ มีงบเวลา + เพดานจำนวนต่อรอบ และไม่โยนออกไม่ว่ากรณีใด

import { Prisma } from "@prisma/client";
import { logOps } from "@/lib/core/ops";
import { coversUnit, isUnitScoped, type MemberActor } from "@/lib/modules/member/access";
import * as account from "@/lib/modules/account";
import { prisma } from "./db";
import { GiftCardInputError, GiftCardNotFoundError, GiftCardStateError } from "./errors";
import { pendingReloads, pendingSales, receiptEntryId, type PendingLoader, type PendingRow } from "./pending";
import { NEEDS_ACTION, OLD_BOOK_MESSAGE, POST_MESSAGE, lockCard, noteFailure, noteOf, parseNote, saveNote, tellOwners, type PostHold, type PostNote, type PostReason } from "./posting-notes";
import * as service from "./service";
import type { GiftCardCtx } from "./service";

export type UnpostedRow = {
  /** รายการบัตร (`GiftCardTxn.id`) */
  id: string;
  type: "SELL" | "RELOAD";
  giftCardId: string;
  numberMasked: string;
  satang: number;
  soldAt: Date;
  unitId: string;
  attempts: number;
  reason: PostReason;
  message: string | null;
  lastTriedAt: string | null;
  /** true = ระบบไม่ลงให้เอง หรือลองกี่ครั้งก็ไม่ผ่าน จนกว่าจะมีคนทำอะไรสักอย่าง */
  needsAction: boolean;
};

const PAGE = 200;
const DAY = 86_400_000;

// ───────────────────────── ตัวกวาดรายวัน ─────────────────────────

/** ต่อรอบ: ลองไม่เกินเท่านี้ต่อชนิด (ขาย · เติม) และใช้เวลารวมไม่เกินเท่านี้ — ที่เหลือรอบหน้า */
export const SWEEP_MAX = 100;
export const SWEEP_BUDGET_MS = 10_000;
/** ลองไม่ผ่านแล้วเว้นกี่วัน (ครั้งที่ 1 · 2 · 3 · 4 เป็นต้นไป) · หักเผื่องานรายวันมาเร็วกว่าเดิมเล็กน้อย */
const BACKOFF_DAYS = [1, 2, 4, 7] as const;
const CRON_SLACK_MS = 3 * 3_600_000;

type SweepResult = { posted: number; left: number; timedOut: boolean };

/** ลงบัญชีหนึ่งรายการผ่านทางเดียวกับตอนขาย/เติม (ลงซ้ำไม่ได้) · false = ยังค้าง (จดเหตุผลไว้แล้ว) */
async function postRow(r: PendingRow): Promise<boolean> {
  if (r.type === "RELOAD") return service.postReload(r.tenantId, r.id);
  return !!(await service.ensureGiftCardSalePosted(r.tenantId, r.giftCardId, { accountingLink: true }));
}

/** ลองไม่ผ่าน: เลื่อนรอบหน้าออกไปตามจำนวนรอบที่ลอง */
async function defer(r: PendingRow, now: Date): Promise<PostReason | null> {
  return prisma.$transaction(async (tx) => {
    await lockCard(tx, r.giftCardId);
    const note = await noteOf(r.tenantId, r.id, tx);
    if (!note || note.hold === "DISMISSED") return null;
    const sweeps = (note.sweeps ?? 0) + 1;
    const days = BACKOFF_DAYS[Math.min(sweeps, BACKOFF_DAYS.length) - 1]!;
    await saveNote(tx, r, { ...note, sweeps, nextAt: new Date(now.getTime() + days * DAY - CRON_SLACK_MS).toISOString() });
    return note.reason;
  });
}

/**
 * ลงบัญชีรายการที่ค้างของทุกร้าน — ขายก่อนเติม (หนี้สินของบัตรต้องเกิดก่อน) · ไม่โยน · คืนภายใน `budgetMs` เสมอ แม้ฐานค้างกลางรายการ
 * (รายการที่ทำค้างอยู่ตอนหมดเวลาจบของมันเองเบื้องหลัง — ทำซ้ำได้ ไม่ลงซ้ำ) · ข้อผิดรวมเป็นบันทึกเดียวต่อรอบ
 */
export async function sweepUnposted({ now = new Date(), max = SWEEP_MAX, budgetMs = SWEEP_BUDGET_MS }: { now?: Date; max?: number; budgetMs?: number } = {}): Promise<SweepResult> {
  const out: SweepResult = { posted: 0, left: 0, timedOut: false };
  const why = new Map<string, number>();
  const sample: string[] = [];
  const started = Date.now();
  const due = Prisma.sql`q.state = 'auto' AND (q."nextAt" IS NULL OR q."nextAt" <= ${now.toISOString()}) ORDER BY coalesce(q."nextAt", ''), q.id LIMIT ${max}`;

  const run = async (load: PendingLoader, scope: Prisma.Sql, until: number): Promise<void> => {
    try {
      for (const r of await load(scope, due)) {
        if (out.timedOut || Date.now() >= until) return;
        let ok = false;
        let fail = "";
        try {
          ok = await postRow(r);
        } catch (e) {
          fail = e instanceof Error ? e.name : "unknown";
        }
        if (ok) {
          out.posted += 1;
          continue;
        }
        const reason = (await defer(r, now).catch(() => null)) ?? (fail || "skipped");
        out.left += 1;
        why.set(reason, (why.get(reason) ?? 0) + 1);
        if (sample.length < 10) sample.push(r.id);
      }
    } catch (e) {
      why.set(`หยุดกลางทาง ${e instanceof Error ? e.name : "unknown"}`, 1);
    }
  };
  // การเติมที่รอการขายไม่ถูกหยิบ (ลงไม่ได้อยู่แล้ว) — ไม่กินเพดานและไม่ถูกเว้นระยะ ⇒ ลงได้ในรอบเดียวกับที่การขายลงสำเร็จ
  const work = (async () => {
    await run(pendingSales, Prisma.sql`n.id IS NOT NULL`, started + budgetMs * 0.6);
    await run(pendingReloads, Prisma.sql`n.id IS NOT NULL AND c."accountingDocId" IS NOT NULL`, started + budgetMs);
  })();
  let timer: ReturnType<typeof setTimeout> | undefined;
  await Promise.race([work, new Promise<void>((r) => { timer = setTimeout(() => { out.timedOut = true; r(); }, budgetMs); })]);
  clearTimeout(timer);
  if (why.size > 0 || out.timedOut) {
    await logOps("WARN", "giftcard-post", "บัตรกำนัล: งานลงบัญชีรายการค้างรอบนี้ยังไม่หมด (รอบหน้าทำต่อ)", {
      detail: `posted=${out.posted} left=${out.left}${out.timedOut ? " หมดเวลา" : ""} ${[...why].map(([k, v]) => `${k}=${v}`).join(" ")} txnIds=${sample.join(",")}`,
    });
  }
  return { ...out };
}

/** งานรายวันของบัตร: ลงบัญชีที่ค้างก่อน แล้วค่อยกวาดบัตรหมดอายุ (การหมดอายุลงบัญชีได้เฉพาะบัตรที่การขายลงแล้ว) */
export async function expireDue(now: Date = new Date()): Promise<{ expired: number }> {
  await sweepUnposted({ now });
  return service.expireDue(now);
}

// ───────────────────────── รายการค้างให้คนอ่าน ─────────────────────────

const inSystem = (ctx: GiftCardCtx) => Prisma.sql`c."tenantId" = ${ctx.tenantId} AND c."systemId" = ${ctx.systemId}`;
const sees = (actor: MemberActor, unitId: string): boolean => !isUnitScoped(actor) || coversUnit(actor, unitId);

const IN_OLD_BOOK = "พบใบสำคัญและใบกำกับของการขายนี้ในสมุดเล่มก่อนที่จุดขายเคยผูกแล้ว — สั่งลงรายการนี้เพื่อผูกกับบัตร (ไม่ลงซ้ำ ไม่มีอะไรลงในเล่มใหม่)";

/** การขายบัตรแลกบริการที่ใบสำคัญอยู่คนละเล่มกับที่จุดขายผูกอยู่ตอนนี้: ทางที่ทำได้จริง · ไม่ใช่กรณีนี้ = null */
async function oldBookMessage(r: PendingRow, n: PostNote): Promise<string | null> {
  if (r.type !== "SELL" || r.state === "dismissed" || !(r.moved || n.reason === "book_unlinked")) return null;
  const card = await prisma.giftCard.findUnique({ where: { id: r.giftCardId }, select: { saleId: true } });
  const at = card?.saleId ? await service.saleStuckInOldBook(r.tenantId, card.saleId) : null;
  return at && (at === "stuck" ? OLD_BOOK_MESSAGE : IN_OLD_BOOK);
}

function whyOpen(r: PendingRow, n: PostNote): { reason: PostReason; message: string | null; needsAction: boolean } {
  const as = (reason: PostReason, message = POST_MESSAGE[reason]) => ({ reason, message, needsAction: NEEDS_ACTION.has(reason) });
  if (r.state === "dismissed") return as("dismissed", n.why ?? null);
  if (r.state === "decide") return as("needs_decision", r.moved ? "จุดขายนี้ถูกผูกเข้าสมุดบัญชีเล่มอื่นหลังรับเงิน ระบบจึงไม่ลงให้เอง — ให้ผู้ทำบัญชีดูว่ารายการนี้ต้องอยู่เล่มไหน: ลงในเล่มที่ผูกอยู่ตอนนี้ให้สั่งลง · ลงมือในเล่มเดิมแล้วให้ทำเครื่องหมายว่าไม่ต้องลง" : undefined);
  if (r.type === "RELOAD" && r.saleState !== "posted") {
    if (r.saleState === "auto") return as("waiting_sale");
    if (r.saleState === "decide") return { reason: "waiting_sale", message: "การขายของบัตรใบนี้รอคนตัดสิน — ตัดสินรายการขายก่อน แล้วรายการเติมนี้จึงจะลงได้", needsAction: true };
    return as("sale_excluded");
  }
  return as(n.reason, n.message ?? POST_MESSAGE[n.reason]);
}

/** รายการค้างของระบบสมาชิกนี้ เก่าก่อน (`dismissed` = ที่ทำเครื่องหมายว่าไม่ต้องลง) · คนที่ถูกจำกัดสาขาเห็นเฉพาะที่รับเงินในสาขาตน · ไม่มีเลขบัตรเต็ม */
export async function listUnposted(ctx: GiftCardCtx, actor: MemberActor, opts: { dismissed?: boolean } = {}): Promise<{ items: UnpostedRow[]; total: number }> {
  const all: PendingRow[] = [];
  const want = opts.dismissed ? Prisma.sql`q.state = 'dismissed'` : Prisma.sql`q.state <> 'dismissed'`;
  for (const load of [pendingSales, pendingReloads]) {
    for (let after = ""; ; ) {
      const rows = await load(inSystem(ctx), Prisma.sql`${want} AND q.id > ${after} ORDER BY q.id LIMIT ${PAGE}`);
      all.push(...rows.filter((r) => sees(actor, r.unitId)));
      if (rows.length < PAGE) break;
      after = rows.at(-1)!.id;
    }
  }
  all.sort((a, b) => a.soldAt.getTime() - b.soldAt.getTime() || a.id.localeCompare(b.id));
  const items: UnpostedRow[] = [];
  for (const r of all.slice(0, PAGE)) {
    const n = parseNote(r.note);
    const old = await oldBookMessage(r, n);
    items.push({ id: r.id, type: r.type, giftCardId: r.giftCardId, numberMasked: service.maskNumber(r.number), satang: r.satang, soldAt: r.soldAt, unitId: r.unitId, attempts: n.attempts, lastTriedAt: n.at, ...whyOpen(r, n), ...(old ? { message: old } : {}) });
  }
  return { total: all.length, items };
}

// ───────────────────────── คำสั่งของคนต่อรายการ ─────────────────────────

/** ข้อมูลประกอบ audit จากทางเข้า (คำสั่ง · เลขคำขอ · ช่องทาง · คีย์) */
export type PostingAudit = Record<string, unknown>;

const ROW_NOT_FOUND = "ไม่พบรายการนี้ในรายการที่ยังไม่ลงบัญชี — โหลดรายการใหม่แล้วลองอีกครั้ง";

/** รายการที่คนนี้สั่งได้ · `null` = ลงสมุดแล้ว · ร้านอื่น/ระบบอื่น/สาขาที่ไม่ได้ดูแล/ไม่ใช่รายการที่ต้องลง = ไม่พบ (คำตอบเดียวกัน) */
async function rowFor(ctx: GiftCardCtx, actor: MemberActor, id: string): Promise<PendingRow | null> {
  service.assertManage(actor);
  for (const load of [pendingSales, pendingReloads]) {
    const [r] = await load(Prisma.sql`${inSystem(ctx)} AND t.id = ${id}`, Prisma.sql`true LIMIT 1`);
    if (r && sees(actor, r.unitId)) return r;
  }
  const t = await prisma.giftCardTxn.findFirst({ where: { id, tenantId: ctx.tenantId, type: { in: ["SELL", "RELOAD"] }, giftCard: { systemId: ctx.systemId } }, select: { type: true, refId: true, giftCard: { select: { accountingDocId: true } } } });
  const sale = t?.refId ? await prisma.posSale.findFirst({ where: { id: t.refId, tenantId: ctx.tenantId }, select: { unitId: true } }) : null;
  const posted = t && (t.type === "SELL" ? !!t.giftCard.accountingDocId : !!(await receiptEntryId(ctx.tenantId, "GiftCardTxn", id)));
  if (!posted || !sale || !sees(actor, sale.unitId)) throw new GiftCardNotFoundError(ROW_NOT_FOUND);
  return null;
}

const ALREADY_POSTED = "รายการนี้ลงบัญชีแล้ว — ถ้าไม่ถูกต้อง ให้ผู้ทำบัญชีแก้ที่สมุดบัญชี";
const HAS_ENTRY = "พบใบสำคัญของรายการนี้ในสมุดบัญชีแล้ว จึงทำเครื่องหมายไม่ได้ — สั่งลงรายการนี้เพื่อให้ระบบผูกใบที่มีอยู่ (ไม่ลงซ้ำ)";
const VAT_CARD = "ทำเครื่องหมายไม่ได้: บัตรแลกบริการใบนี้ออกภาษีขายไปแล้วตอนขาย ถ้าระบบไม่ลงการขาย ภาษีจะถูกคิดซ้ำตอนใช้บัตร — ให้สั่งลงรายการนี้ ถ้าผู้ทำบัญชีลงใบสำคัญเองไว้แล้ว ให้กลับใบนั้นก่อน";

type Act = "post" | "dismiss" | "restore";
/** ชื่อการกระทำใน AuditLog ต่อคำสั่ง (แยกจากการออก PIN ใหม่ซึ่งใช้ `member.giftcard.manage`) */
const ACTION: Record<Act, string> = { post: "member.giftcard.posting.post", dismiss: "member.giftcard.posting.dismiss", restore: "member.giftcard.posting.restore" };

/** ใบสำคัญรับล่วงหน้าของรายการนี้ที่มีอยู่จริงในสมุดเล่มใดก็ได้ของร้าน (การขายบัตรแลกบริการใช้คีย์ของบิล) */
async function entryOf(r: PendingRow, saleId: string | null): Promise<string | null> {
  if (r.type === "RELOAD") return receiptEntryId(r.tenantId, "GiftCardTxn", r.id);
  return (await receiptEntryId(r.tenantId, "GiftCard", r.giftCardId)) ?? (saleId ? receiptEntryId(r.tenantId, "PosSale", saleId) : null);
}

/**
 * เปลี่ยนแถวช่วยจำของรายการ + เขียน AuditLog (ใคร เหตุผล ยอด ช่องทาง) ในธุรกรรมเดียวใต้ล็อกแถวบัตร
 * คืน `posted` = ลงสมุดไปแล้วระหว่างรอล็อก (สั่งลง = ถือว่าสำเร็จ · ทำเครื่องหมาย/ย้อน = ปฏิเสธ)
 */
async function decide(ctx: GiftCardCtx, actor: MemberActor, r: PendingRow, act: Act, input: { audit?: PostingAudit; reason?: string }, next: (n: PostNote) => PostNote | null): Promise<"ok" | "posted"> {
  return prisma.$transaction(async (tx) => {
    const card = await lockCard(tx, r.giftCardId);
    const linked = r.type === "SELL" && !!card?.accountingDocId;
    const entry = linked || (await entryOf(r, card?.saleId ?? null));
    // การขายที่มีใบแล้วแต่ยังไม่ผูกกับบัตร: สั่งลง/ย้อนต้องผ่านได้ (การลงจะผูกใบที่มีให้) — ห้ามเฉพาะทำเครื่องหมายว่าไม่ต้องลง
    if (linked || (entry && (act === "dismiss" || r.type === "RELOAD"))) {
      if (act === "post") return "posted";
      const stuck = !linked && r.type === "SELL" && !!card?.saleId && (await service.saleStuckInOldBook(r.tenantId, card.saleId)) === "stuck";
      throw new GiftCardStateError(linked || r.type === "RELOAD" ? ALREADY_POSTED : stuck ? `ทำเครื่องหมายไม่ได้: ${OLD_BOOK_MESSAGE}` : HAS_ENTRY);
    }
    // ภาษีขายของบัตรชนิดนี้ออกพร้อมบิลขาย และ "ใช้แล้วไม่คิด VAT ซ้ำ" เชื่อได้เฉพาะเมื่อการขายอยู่ในสมุด (`carriesSaleVat`)
    if (act === "dismiss" && r.type === "SELL" && card?.vatTiming === "SPECIFIED_SERVICE" && card.saleVatSatang > 0) throw new GiftCardStateError(VAT_CARD);
    const was = (await noteOf(r.tenantId, r.id, tx)) ?? parseNote(null);
    const note = next(was);
    if (!note) return "ok";
    await saveNote(tx, r, note);
    const keyId = typeof input.audit?.keyId === "string" ? input.audit.keyId : null;
    const userId = ctx.actorUserId ?? actor.userId ?? null;
    const row = { txnId: r.id, type: r.type, satang: r.satang };
    await tx.auditLog.create({
      data: {
        tenantId: ctx.tenantId,
        unitId: r.unitId,
        ...(keyId ? { actorType: "API_KEY" as const, actorId: keyId } : { actorType: "USER" as const, actorId: userId }),
        action: ACTION[act],
        targetType: "GiftCard",
        targetId: r.giftCardId,
        before: { state: r.state, reason: was.reason },
        after: { ...input.audit, ...row, ...(keyId && userId ? { keyOwnerId: userId } : {}), reason: input.reason ?? null } as Prisma.InputJsonValue,
      },
    });
    if (act === "dismiss") await tellDismissed(tx, r, input.reason ?? "", keyId ? null : userId);
    return "ok";
  });
}

/** แจ้งเจ้าของร้าน (กล่องแจ้งเตือนในแอป) ว่ามีคนสั่งไม่ให้ระบบลงบัญชี — ในธุรกรรมเดียวกัน · คนสั่งเป็นเจ้าของเอง = ไม่แจ้งตัวเอง */
async function tellDismissed(tx: Prisma.TransactionClient, r: PendingRow, reason: string, byUserId: string | null): Promise<void> {
  const what = `${r.type === "SELL" ? "การขาย" : "การเติมเงิน"}บัตร ${service.maskNumber(r.number)} ยอด ${(r.satang / 100).toLocaleString("th-TH")} บาท`;
  await tellOwners(tx, r.tenantId, { title: "มีคนสั่งไม่ให้ลงบัญชีรายการบัตรกำนัล", body: `${what} · เหตุผล: ${reason}` }, byUserId);
}

/** ก่อนถูกกันไว้ รายการนี้เป็นแบบไหน (ใช้ตอนย้อน): ที่รอคนตัดสิน ต้องกลับไปรอคนตัดสิน ห้ามกลายเป็นลงเอง */
const holdBefore = (r: PendingRow, n: PostNote): PostHold | undefined => (r.state === "decide" ? "ASK" : n.hold);

/**
 * "ลงเองแล้ว/ไม่ต้องลง": ระบบจะไม่ลงรายการนี้อีกไม่ว่าทางไหน จนกว่าจะย้อน · ทำซ้ำได้
 * 🔴 การขายที่ถูกกันไว้: การใช้บัตรเป็นวิธีชำระที่หน้าขายยังลง Dr 2110 ตามบิล (`pos/account-bridge.ts`) ⇒ คนที่ลงเองต้องลงหนี้สิน 2110 ของการขายไว้จริง
 */
export async function dismissPosting(ctx: GiftCardCtx, actor: MemberActor, input: { id: string; reason: string; audit?: PostingAudit }): Promise<{ id: string; dismissed: true }> {
  const why = String(input.reason ?? "").trim();
  if (why.length < 5) throw new GiftCardInputError("ใส่เหตุผลอย่างน้อย 5 ตัวอักษร เช่น เลขใบสำคัญที่ลงไว้แล้ว");
  const r = await rowFor(ctx, actor, input.id);
  if (!r) throw new GiftCardStateError(ALREADY_POSTED);
  await decide(ctx, actor, r, "dismiss", { ...input, reason: why }, (n) => {
    if (n.hold === "DISMISSED") return null;
    const was = holdBefore(r, n);
    return { ...n, hold: "DISMISSED", why: why.slice(0, 300), ...(was ? { was } : {}) };
  });
  return { id: r.id, dismissed: true };
}

/** ย้อน "ไม่ต้องลง": กลับไปสถานะก่อนทำเครื่องหมาย (ลงเอง หรือรอคนตัดสิน) · ทำซ้ำได้ */
export async function restorePosting(ctx: GiftCardCtx, actor: MemberActor, input: { id: string; audit?: PostingAudit }): Promise<{ id: string; dismissed: false }> {
  const r = await rowFor(ctx, actor, input.id);
  if (!r) throw new GiftCardStateError(ALREADY_POSTED);
  await decide(ctx, actor, r, "restore", { audit: input.audit, reason: parseNote(r.note).why }, (n) => {
    if (n.hold !== "DISMISSED") return null;
    const { hold: _h, was, why: _w, nextAt: _n, ...rest } = n;
    return { ...rest, ...(was ? { hold: was } : {}) };
  });
  return { id: r.id, dismissed: false };
}

export type PostNowResult = { id: string; posted: boolean; reason: PostReason | null; message: string | null };

/**
 * "ลงรายการนี้เลย": คนยืนยันแล้วว่ายังไม่มีในสมุด ⇒ ลงทันทีเข้าสมุดที่จุดขายผูกอยู่ตอนสั่ง · ยังลงไม่ได้ (งวดปิด ฯลฯ) = `posted: false` พร้อมเหตุ และงานรายวันรับช่วงต่อจนสำเร็จ
 * ทำซ้ำ/สั่งพร้อมกันสองคนได้: ลงแล้ว = `posted: true` โดยไม่ลงซ้ำ
 */
export async function postNow(ctx: GiftCardCtx, actor: MemberActor, input: { id: string; audit?: PostingAudit }): Promise<PostNowResult> {
  const done: PostNowResult = { id: input.id, posted: true, reason: null, message: null };
  const r = await rowFor(ctx, actor, input.id);
  if (!r) return done;
  if (r.state === "dismissed") throw new GiftCardStateError("รายการนี้ถูกทำเครื่องหมายว่าไม่ต้องลง — ย้อนเครื่องหมายก่อนจึงจะสั่งลงได้");
  if (r.type === "RELOAD" && r.saleState !== "posted") throw new GiftCardStateError(r.saleState === "auto" || r.saleState === "decide" ? "การขายของบัตรใบนี้ยังไม่ลงบัญชี — สั่งลงรายการขายก่อน แล้วค่อยลงรายการเติม" : (POST_MESSAGE.sale_excluded as string));
  const book = await account.posBookId(r.tenantId, r.posSystemId);
  const out = await decide(ctx, actor, r, "post", { audit: input.audit }, (n) => {
    if (n.hold === "DISMISSED") throw new GiftCardStateError("รายการนี้เพิ่งถูกทำเครื่องหมายว่าไม่ต้องลง — โหลดรายการใหม่อีกครั้ง");
    const { nextAt: _n, sweeps: _s, book: old, ...rest } = n;
    return { ...rest, hold: "APPROVED", ...(book ?? old ? { book: book ?? old } : {}) };
  });
  if (out === "posted") return done;
  const ok = await postRow(r).catch(() => false); // เหตุผลถูกจดไว้บนรายการแล้ว
  if (ok) return done;
  const note = await noteOf(r.tenantId, r.id);
  if (!note) return done; // อีกทางลงให้พร้อมกัน
  return { id: r.id, posted: false, reason: note.reason, message: note.message ?? POST_MESSAGE[note.reason] };
}
