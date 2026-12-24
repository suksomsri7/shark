// posting-notes.ts — "เงินเข้าบัตรแล้วแต่ยังไม่ได้ลงบัญชี" (native M5b รอบแก้ที่หนึ่ง · P1)
//
// ขาย/เติมบัตร = รับเงินจริงและบันทึกบัตรก่อน แล้วค่อยลงบัญชีรับล่วงหน้า (2110) นอกธุรกรรมขาย ⇒ ลงบัญชีล้มได้โดยเงินเข้าแล้ว
// แถวช่วยจำหนึ่งแถวต่อรายการ: `GiftCardTxn` ชนิด ADJUST ยอด 0 (แบบเดียวกับแถว SUSPEND/PIN_REISSUE) `refType: POST_PENDING`
//   · คีย์ `giftcard-post-<id ของรายการขาย/เติม>` ⇒ หนึ่งแถวต่อรายการ · `refId` = JSON ของครั้งที่ลอง + เหตุผลล่าสุด
//   · ลงบัญชีสำเร็จ = ลบแถวทิ้ง (ไม่ใช่รายการเงิน — ไม่เหลือร่องรอยบนบัตรที่ปกติ)
// 🔴 การขาย: มีแถวเมื่อเคยลงแล้วล้ม · การเติม: เปิดแถวในธุรกรรมเดียวกับเงิน (ไม่มีที่อื่นจำว่า "ตอนเติมร้านเปิดลงบัญชี") — ตัวกวาดอยู่ที่ `postings.ts`

import type { Prisma } from "@prisma/client";
import { logOps } from "@/lib/core/ops";
import { isLegalAckRequiredError } from "@/lib/core/settings/legal/warnings";
import { isDbError } from "@/lib/modules/member/db-errors";
import { prisma } from "./db";

type Tx = Prisma.TransactionClient;

export const POST_NOTE_REF = "POST_PENDING";
const KEY = "giftcard-post-";
export const noteKeyOf = (txnId: string): string => `${KEY}${txnId}`;

/**
 * ทำไมยังไม่ลง: `not_tried` ยังไม่ได้ลอง · `temporary` ระบบสะดุด (รอบหน้าลองเอง) · `waiting_sale` รอการขายของบัตรใบนั้นลงก่อน ·
 * `period_closed` งวดบัญชีปิด · `legal_ack` ต้องยืนยันคำเตือน (เดือนที่ยื่นภาษีแล้ว) · `book_unlinked` จุดขายไม่ได้เชื่อมสมุดบัญชี · `rejected` บัญชีไม่รับด้วยเหตุอื่น
 */
export type PostReason = "not_tried" | "temporary" | "waiting_sale" | "period_closed" | "legal_ack" | "book_unlinked" | "rejected";
export type PostNote = { attempts: number; reason: PostReason; message: string | null; at: string | null };
/** เหตุที่ลองซ้ำเองไม่ช่วย — ต้องมีคนแก้ก่อน */
export const NEEDS_ACTION: ReadonlySet<PostReason> = new Set(["period_closed", "legal_ack", "book_unlinked", "rejected"]);

const UNTRIED: PostNote = { attempts: 0, reason: "not_tried", message: null, at: null };

export function parseNote(raw: string | null | undefined): PostNote {
  try {
    const v = JSON.parse(raw ?? "") as Partial<PostNote>;
    return { attempts: Number(v.attempts) || 0, reason: v.reason ?? "rejected", message: v.message ?? null, at: v.at ?? null };
  } catch {
    return UNTRIED;
  }
}

export const POST_MESSAGE: Record<PostReason, string | null> = {
  not_tried: null,
  temporary: "ระบบไม่ว่างตอนลงบัญชี — ระบบจะลองใหม่เองในรอบรายวัน",
  waiting_sale: "รอการขายบัตรใบนี้ลงบัญชีก่อน แล้วระบบจะลงรายการนี้ให้เอง",
  period_closed: "งวดบัญชีของวันที่รับเงินปิดแล้ว — เปิดงวดแล้วระบบจะลงให้ในรอบรายวัน หรือให้ผู้ทำบัญชีลงเอง",
  legal_ack: "เดือนนี้ยื่นภาษีแล้ว ต้องให้ผู้ทำบัญชียืนยันก่อนลงรายการ",
  book_unlinked: "จุดขายที่รับเงินไม่ได้เชื่อมกับสมุดบัญชี — เชื่อมแล้วระบบจะลงให้ในรอบรายวัน",
  rejected: "บัญชีไม่รับรายการนี้ — ให้ผู้ทำบัญชีตรวจ",
};

function classify(e: unknown): { reason: PostReason; message: string | null } {
  const text = e instanceof Error ? e.message : "";
  const reason: PostReason = isDbError(e) ? "temporary" : isLegalAckRequiredError(e) ? "legal_ack" : /งวด.*(ปิด|ล็อก)/.test(text) ? "period_closed" : "rejected";
  // ข้อความของบัญชี (ไทย) บอกเหตุตรงกว่าข้อความกลาง · ข้อความเทคนิคของฐานห้ามหลุด
  return { reason, message: reason === "rejected" && /[ก-๙]/.test(text) ? text.slice(0, 200) : POST_MESSAGE[reason] };
}

/** เปิดแถวช่วยจำในธุรกรรมเดียวกับเงิน (เติมเงินตอนร้านเปิดลงบัญชี) */
export async function openNote(tx: Tx, t: { id: string; tenantId: string; giftCardId: string; balanceAfter: number }): Promise<void> {
  await tx.giftCardTxn.create({
    data: { tenantId: t.tenantId, giftCardId: t.giftCardId, type: "ADJUST", satang: 0, balanceAfter: t.balanceAfter, refType: POST_NOTE_REF, refId: JSON.stringify(UNTRIED), idempotencyKey: noteKeyOf(t.id) },
  });
}

const whereNote = (tenantId: string, txnId: string) => ({ tenantId_idempotencyKey: { tenantId, idempotencyKey: noteKeyOf(txnId) } });

export async function noteOf(tenantId: string, txnId: string): Promise<PostNote | null> {
  const n = await prisma.giftCardTxn.findUnique({ where: whereNote(tenantId, txnId), select: { refId: true } });
  return n ? parseNote(n.refId) : null;
}

/** ลงบัญชีไม่ได้: นับครั้ง + เหตุผลล่าสุด · ไม่โยนต่อ (ผู้เรียกกำลังรายงานข้อผิดเดิมอยู่) */
export async function noteFailure(txn: { id: string; tenantId: string; giftCardId: string; balanceAfter: number }, why: unknown): Promise<void> {
  try {
    const { reason, message } = typeof why === "string" ? { reason: why as PostReason, message: POST_MESSAGE[why as PostReason] } : classify(why);
    const attempts = ((await noteOf(txn.tenantId, txn.id))?.attempts ?? 0) + 1;
    const refId = JSON.stringify({ attempts, reason, message, at: new Date().toISOString() } satisfies PostNote);
    await prisma.giftCardTxn.upsert({
      where: whereNote(txn.tenantId, txn.id),
      create: { tenantId: txn.tenantId, giftCardId: txn.giftCardId, type: "ADJUST", satang: 0, balanceAfter: txn.balanceAfter, refType: POST_NOTE_REF, refId, idempotencyKey: noteKeyOf(txn.id) },
      update: { refId },
    });
  } catch (e) {
    await logOps("ERROR", "giftcard-post", "บัตรกำนัล: จดรายการที่ยังไม่ลงบัญชีไม่สำเร็จ", { tenantId: txn.tenantId, detail: `txnId=${txn.id} error=${e instanceof Error ? e.name : "unknown"}` });
  }
}

export async function clearNote(tenantId: string, txnId: string): Promise<void> {
  await prisma.giftCardTxn.deleteMany({ where: { tenantId, idempotencyKey: noteKeyOf(txnId), refType: POST_NOTE_REF } });
}
