// posting-notes.ts — "เงินเข้าบัตรแล้วแต่ยังไม่ได้ลงบัญชี" (native M5b รอบแก้ที่หนึ่ง · P1 · รอบแก้ที่สอง ม1 ม2 ก1)
//
// ขาย/เติมบัตร = รับเงินจริงและบันทึกบัตรก่อน แล้วค่อยลงบัญชีรับล่วงหน้า (2110) นอกธุรกรรมขาย ⇒ ลงบัญชีล้มได้โดยเงินเข้าแล้ว
// แถวช่วยจำหนึ่งแถวต่อรายการ: `GiftCardTxn` ชนิด ADJUST ยอด 0 (แบบเดียวกับแถว SUSPEND/PIN_REISSUE) `refType: POST_PENDING`
//   · คีย์ `giftcard-post-<id ของรายการขาย/เติม>` ⇒ หนึ่งแถวต่อรายการ · `refId` = JSON ของ `PostNote`
//   · เปิดในธุรกรรมเดียวกับเงิน เมื่อร้านเปิดลงบัญชีและจุดขายเชื่อมสมุดอยู่ตอนนั้น = หลักฐานว่า "โค้ดรุ่นนี้ต้องลงรายการนี้" · ลงสำเร็จ = ลบแถวทิ้ง
//   · `book` = สมุดที่จุดขายผูกอยู่ตอนรับเงิน (หรือตอนคนสั่งลง) — ผูกเข้าสมุดอื่นทีหลัง = คนตัดสิน ไม่ลงผิดเล่มเงียบ ๆ
//   · เติมตอนร้านปิดลงบัญชี = แถว `hold: OFF` (หลักฐานว่าตั้งใจไม่ลง ไม่งั้นแยกไม่ออกจากรายการที่หาย)
//   · คนสั่ง "ลงเองแล้ว/ไม่ต้องลง" (`hold: DISMISSED`) = แถวอยู่ต่อ และทุกทางที่ลงบัญชีต้องข้ามรายการนั้น
// 🔴 ทุกการเปลี่ยนแถวทำใต้ล็อกแถวบัตร (ตัวลงบัญชีถือล็อกเดียวกันตอนตัดสิน) ⇒ "ลง" กับ "ไม่ต้องลง" ชนกันไม่ได้

import type { Prisma } from "@prisma/client";
import { logOps } from "@/lib/core/ops";
import { isLegalAckRequiredError } from "@/lib/core/settings/legal/warnings";
import { isDbError } from "@/lib/modules/member/db-errors";
import { prisma } from "./db";

type Tx = Prisma.TransactionClient;
type Db = Tx | typeof prisma;
export type NotedTxn = { id: string; tenantId: string; giftCardId: string; balanceAfter: number };

export const POST_NOTE_REF = "POST_PENDING";
export const NOTE_KEY = "giftcard-post-";
export const noteKeyOf = (txnId: string): string => `${NOTE_KEY}${txnId}`;

/**
 * ทำไมยังไม่ลง: `not_tried` ยังไม่ได้ลอง · `temporary` ระบบสะดุด (รอบหน้าลองเอง) · `waiting_sale` รอการขายของบัตรใบนั้นลงก่อน ·
 * `period_closed` งวดบัญชีปิด · `legal_ack` ต้องยืนยันคำเตือน (เดือนที่ยื่นภาษีแล้ว) · `book_unlinked` จุดขายไม่ได้เชื่อมสมุดบัญชี · `rejected` บัญชีไม่รับด้วยเหตุอื่น ·
 * `needs_decision` ระบบไม่ลงเองจนกว่าจะมีคนสั่ง (รับเงินก่อนจุดตัด · ไม่มีหลักฐาน · จุดขายย้ายไปสมุดอื่น) · `sale_excluded` การขายของบัตรใบนั้นถูกกันไว้ไม่ให้ลง · `dismissed` คนทำเครื่องหมายว่าไม่ต้องลง
 */
export type PostReason = "not_tried" | "temporary" | "waiting_sale" | "period_closed" | "legal_ack" | "book_unlinked" | "rejected" | "needs_decision" | "sale_excluded" | "dismissed";
/**
 * คำสั่งของคนต่อรายการ: `DISMISSED` ไม่ต้องลง · `APPROVED` สั่งลงแล้ว (ระบบลองให้จนสำเร็จ แม้เป็นรายการเก่า) · `ASK` ต้องมีคนตัดสินก่อน (แม้ใหม่) · `OFF` (ระบบจดเอง) เติมตอนร้านปิดลงบัญชี = ไม่ลง ไม่ค้าง
 * 🔴 ชื่อช่อง `hold` `nextAt` `book` ถูกอ่านจากข้อความ JSON ใน SQL ของ `pending.ts` — ห้ามเปลี่ยน
 */
export type PostHold = "DISMISSED" | "APPROVED" | "ASK" | "OFF";
export type PostNote = {
  attempts: number;
  reason: PostReason;
  message: string | null;
  at: string | null;
  hold?: PostHold;
  /** สมุดบัญชี (AppSystem.id) ที่รายการนี้ต้องลง */
  book?: string;
  /** ค่า `hold` ก่อนถูกทำเครื่องหมายไม่ต้องลง (ใช้ตอนย้อน) · เหตุผลของคนทำเครื่องหมาย */
  was?: PostHold;
  why?: string;
  /** งานรายวันลองไปกี่รอบ และเริ่มลองรอบหน้าได้เมื่อไร */
  sweeps?: number;
  nextAt?: string;
};
/** เหตุที่ลองซ้ำเองไม่ช่วย — ต้องมีคนแก้ก่อน */
export const NEEDS_ACTION: ReadonlySet<PostReason> = new Set(["period_closed", "legal_ack", "book_unlinked", "rejected", "needs_decision", "sale_excluded"]);

const UNTRIED: PostNote = { attempts: 0, reason: "not_tried", message: null, at: null };

export function parseNote(raw: string | null | undefined): PostNote {
  try {
    const v = JSON.parse(raw ?? "") as Partial<PostNote>;
    return { ...v, attempts: Number(v.attempts) || 0, reason: v.reason ?? "rejected", message: v.message ?? null, at: v.at ?? null };
  } catch {
    return UNTRIED;
  }
}

export const POST_MESSAGE: Record<PostReason, string | null> = {
  not_tried: null,
  temporary: "ระบบไม่ว่างตอนลงบัญชี — ระบบจะลองใหม่เองในงานรายวัน",
  waiting_sale: "รอการขายบัตรใบนี้ลงบัญชีก่อน แล้วระบบจะลงรายการนี้ให้เอง",
  period_closed: "งวดบัญชีของวันที่รับเงินปิดแล้ว — เปิดงวดแล้วสั่งลงรายการนี้ได้เลย หรือรอให้ระบบลองใหม่เองภายใน 7 วัน",
  legal_ack: "เดือนนี้ยื่นภาษีแล้ว ต้องให้ผู้ทำบัญชียืนยันก่อนลงรายการ",
  book_unlinked: "จุดขายที่รับเงินไม่ได้เชื่อมกับสมุดบัญชี — เชื่อมแล้วสั่งลงรายการนี้ได้เลย หรือรอให้ระบบลองใหม่เองภายใน 7 วัน",
  rejected: "บัญชีไม่รับรายการนี้ — ให้ผู้ทำบัญชีตรวจ",
  needs_decision: "ยังไม่พบรายการนี้ในสมุดบัญชี และระบบไม่แน่ใจว่าร้านลงเองไว้หรือยัง จึงไม่ลงให้จนกว่าจะมีคนสั่ง — ตรวจสมุดก่อน: ยังไม่มีให้สั่งลง · มีอยู่แล้วให้ทำเครื่องหมายว่าไม่ต้องลง",
  sale_excluded: "การขายของบัตรใบนี้ถูกทำเครื่องหมายว่าไม่ต้องลง ระบบจึงไม่ลงรายการเติมนี้ — ให้ผู้ทำบัญชีดูแลรายการนี้ แล้วทำเครื่องหมายไว้เหมือนกัน",
  dismissed: null,
};

/** ใบสำคัญของการขายบัตรแลกบริการอยู่เล่มหนึ่ง แต่จุดขายไม่ได้ผูกเล่มนั้นแล้ว และใบกำกับยังไม่ออก — ออกได้เฉพาะในเล่มของใบสำคัญ */
export const OLD_BOOK_MESSAGE = "ใบสำคัญของการขายนี้อยู่ในสมุดเล่มเดิมแล้ว แต่ใบกำกับภาษีอย่างย่อยังไม่ออก และจุดขายไม่ได้ผูกเล่มนั้นอยู่ — ผูกจุดขายกลับเล่มเดิมชั่วคราว สั่งลงรายการนี้ แล้วค่อยผูกเล่มใหม่";

/** ใบสำคัญลงแล้วแต่ออกใบกำกับไม่สำเร็จ (บัญชีไม่บอกเหตุกลับมา) — ระหว่างนี้บัตรใช้ไม่ได้ จึงห้ามบอกแค่ว่า "ระบบไม่ว่าง" */
export const NO_INVOICE_MESSAGE = "ลงใบสำคัญการขายแล้ว แต่ยังออกใบกำกับภาษีอย่างย่อไม่สำเร็จ บัตรใบนี้จึงยังใช้ไม่ได้ — สั่งลงรายการนี้อีกครั้ง ถ้ายังไม่ผ่านให้ผู้ทำบัญชีตรวจสมุดบัญชี";

/** ชนค่าไม่ซ้ำ (P2002) — สองรายการเขียนพร้อมกันพอดี เช่นเลขที่ใบสำคัญ */
export const isUniqueViolation = (e: unknown): boolean => (e as { code?: unknown } | null)?.code === "P2002";

/**
 * ข้อผิดของบัญชี → เหตุ + ข้อความไทยที่ให้คนอ่านได้
 * ชนค่าไม่ซ้ำ = ชั่วคราว: ธุรกรรมย้อนแล้ว ลองใหม่ได้เลขใหม่ (ต่างจาก `isDbError` กลางที่ถือว่าถาวร) · ไม่ทำให้งานรายวันวน: ทุกเหตุถูกเว้นระยะ 1·2·4·7 วันเท่ากันใน `postings.ts` `defer`
 */
export function classify(e: unknown): { reason: PostReason; message: string | null } {
  const text = e instanceof Error ? e.message : "";
  const reason: PostReason = isDbError(e) || isUniqueViolation(e) ? "temporary" : isLegalAckRequiredError(e) ? "legal_ack" : /งวด.*(ปิด|ล็อก)/.test(text) ? "period_closed" : "rejected";
  // ข้อความของบัญชี (ไทย) บอกเหตุตรงกว่าข้อความกลาง · ข้อความเทคนิคของฐานห้ามหลุด
  return { reason, message: reason === "rejected" && /[ก-๙]/.test(text) ? text.slice(0, 200) : POST_MESSAGE[reason] };
}

const whereNote = (tenantId: string, txnId: string) => ({ tenantId_idempotencyKey: { tenantId, idempotencyKey: noteKeyOf(txnId) } });
const createNote = (tx: Tx, t: NotedTxn, note: PostNote) =>
  tx.giftCardTxn.create({
    data: { tenantId: t.tenantId, giftCardId: t.giftCardId, type: "ADJUST", satang: 0, balanceAfter: t.balanceAfter, refType: POST_NOTE_REF, refId: JSON.stringify(note), idempotencyKey: noteKeyOf(t.id) },
  });

/** เปิดแถวช่วยจำในธุรกรรมเดียวกับเงิน: ต้องลงบัญชีเข้าสมุด `book` · หรือ `hold: "OFF"` = ร้านปิดลงบัญชีอยู่ */
export async function openNote(tx: Tx, t: NotedTxn, how: { book: string } | { hold: "OFF" }): Promise<void> {
  await createNote(tx, t, { ...UNTRIED, ...how });
}

export async function noteOf(tenantId: string, txnId: string, db: Db = prisma): Promise<PostNote | null> {
  const n = await db.giftCardTxn.findUnique({ where: whereNote(tenantId, txnId), select: { refId: true } });
  return n ? parseNote(n.refId) : null;
}

/** ล็อกแถวบัตร (แถวเดียวกับที่การใช้/ลงบัญชีล็อก) แล้วคืนว่าการขายลงสมุดแล้วหรือยัง */
export async function lockCard(tx: Tx, giftCardId: string): Promise<{ accountingDocId: string | null; saleId: string | null; vatTiming: string; saleVatSatang: number } | null> {
  const rows = await tx.$queryRaw<{ accountingDocId: string | null; saleId: string | null; vatTiming: string; saleVatSatang: number }[]>`SELECT "accountingDocId", "saleId", "vatTiming"::text AS "vatTiming", "saleVatSatang" FROM "GiftCard" WHERE id = ${giftCardId} FOR UPDATE`;
  return rows[0] ?? null;
}

/** เขียนแถวช่วยจำ (ผู้เรียกถือล็อกแถวบัตรแล้ว) */
export async function saveNote(tx: Tx, t: NotedTxn, note: PostNote): Promise<void> {
  const refId = JSON.stringify(note);
  const { count } = await tx.giftCardTxn.updateMany({ where: { tenantId: t.tenantId, idempotencyKey: noteKeyOf(t.id), refType: POST_NOTE_REF }, data: { refId } });
  if (count === 0) await createNote(tx, t, note);
}

/** ลงบัญชีไม่ได้: นับครั้ง + เหตุผลล่าสุด · ไม่โยนต่อ (ผู้เรียกกำลังรายงานข้อผิดเดิมอยู่) */
export async function noteFailure(txn: NotedTxn, why: unknown, say?: string): Promise<void> {
  try {
    const { reason, message } = typeof why === "string" ? { reason: why as PostReason, message: say ?? POST_MESSAGE[why as PostReason] } : classify(why);
    await prisma.$transaction(async (tx) => {
      const card = await lockCard(tx, txn.giftCardId);
      let note = await noteOf(txn.tenantId, txn.id, tx);
      if (note?.hold === "DISMISSED") return;
      if (!note) {
        // ไม่มีแถว = อีกทางลงสำเร็จไปแล้ว หรือเป็นการขายก่อนรุ่นนี้ (ไม่รู้ว่าร้านลงเองไว้หรือยัง ⇒ ต้องมีคนตัดสิน)
        const t = await tx.giftCardTxn.findUnique({ where: { id: txn.id }, select: { type: true } });
        if (t?.type !== "SELL" || !card || card.accountingDocId) return;
        note = { ...UNTRIED, hold: "ASK" };
      }
      await saveNote(tx, txn, { ...note, attempts: note.attempts + 1, reason, message, at: new Date().toISOString() });
    });
  } catch (e) {
    await logOps("ERROR", "giftcard-post", "บัตรกำนัล: จดรายการที่ยังไม่ลงบัญชีไม่สำเร็จ", { tenantId: txn.tenantId, detail: `txnId=${txn.id} error=${e instanceof Error ? e.name : "unknown"}` });
  }
}

/** แจ้งเจ้าของร้านทุกคนในกล่องแจ้งเตือนของแอป (ในธุรกรรมของผู้เรียก) · `except` = คนที่ทำเอง ไม่แจ้งตัวเอง */
export async function tellOwners(tx: Tx, tenantId: string, text: { title: string; body: string }, except: string | null = null): Promise<void> {
  const owners = await tx.membership.findMany({ where: { tenantId, role: "OWNER", acceptedAt: { not: null } }, select: { userId: true } });
  const to = [...new Set(owners.map((o) => o.userId))].filter((id) => id !== except);
  if (to.length) await tx.appNotification.createMany({ data: to.map((recipientUserId) => ({ tenantId, recipientUserId, ...text })) });
}

export async function clearNote(tenantId: string, txnId: string, db: Db = prisma): Promise<void> {
  await db.giftCardTxn.deleteMany({ where: { tenantId, idempotencyKey: noteKeyOf(txnId), refType: POST_NOTE_REF } });
}
