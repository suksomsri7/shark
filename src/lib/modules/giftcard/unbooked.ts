// unbooked.ts — ข้อความปฏิเสธ 409 "ใช้บัตรไม่ได้เพราะบัญชีของบัตรยังไม่ครบ" ทุกแบบ (native M5b รอบแก้ที่เจ็ด)
//
// 🔴 ทุกข้อความต้อง ≤ 240 ตัวอักษร: `isSafeUserMessage` ตัดข้อความที่ยาวเกิน 300 ทิ้ง (ผู้ใช้ได้ 422 ข้อความกว้าง ๆ แทนเหตุจริง)
//    และต้องบอกครบสามอย่าง: เหตุ · ยังไม่ได้ตัดยอดบัตร · ทางทำต่อ — ข้อสอบ M5B-7.88 วัดทุกแบบของไฟล์นี้ ⇒ เพิ่มข้อความชุดนี้ที่นี่ที่เดียว

import { OLD_BOOK_MESSAGE, POST_MESSAGE, classify, type PostNote } from "./posting-notes";

/** ที่ว่างสำหรับข้อความของบัญชี (ยาวได้ 200) เมื่อรวมหัวและท้ายแล้วไม่เกินเพดาน */
const ACCOUNT_TEXT_MAX = 110;
const fromAccount = (message: string | null): string => {
  if (!message || message === POST_MESSAGE.rejected) return "บัญชีไม่รับรายการนี้ ให้ผู้ทำบัญชีตรวจ";
  return `บัญชีแจ้งว่า "${message.length > ACCOUNT_TEXT_MAX ? `${message.slice(0, ACCOUNT_TEXT_MAX - 1).trimEnd()}…` : message}" · ให้ผู้ทำบัญชีตรวจ`;
};

const sale = (why: string, next: string): string => `การขายบัตรแลกบริการใบนี้${why} จึงยังใช้บัตรไม่ได้ (ยังไม่ได้ตัดยอดบัตร) — ${next}`;
const OLD_BOOK = sale("ยังไม่มีใบกำกับภาษีอย่างย่อ เพราะจุดขายไม่ได้ผูกสมุดเล่มเดิม", "ให้ผู้ดูแลบัตรผูกจุดขายกลับเล่มเดิมชั่วคราว สั่งลงรายการนี้ แล้วค่อยผูกเล่มใหม่");
const DECIDE = sale("ยังไม่อยู่ในสมุดบัญชีและต้องมีคนยืนยันก่อน", "ให้ผู้ดูแลบัตรเปิดรายการบัตรที่ยังไม่ลงบัญชี ตรวจสมุดแล้วสั่งลงการขายของบัตรใบนี้ จากนั้นใช้บัตรได้เลย");

/** สถานะของการขาย: `auto` ระบบลงให้เองแต่ยังไม่ผ่าน (เหตุอยู่ในแถวช่วยจำ) · ที่เหลือต้องมีคนทำอะไรก่อน */
export type UnbookedSale = "auto" | "old_book" | "decide" | "dismissed" | "voided" | "never";

/** การขายของบัตรยังไม่อยู่ในสมุด */
export function saleUnbookedMessage(hold: UnbookedSale, note: Pick<PostNote, "reason" | "message"> | null = null): string {
  switch (hold) {
    case "old_book": return OLD_BOOK;
    case "decide": return DECIDE;
    case "dismissed": return sale("ถูกทำเครื่องหมายว่าไม่ต้องลงบัญชี", "ให้ผู้ดูแลบัตรย้อนเครื่องหมายแล้วสั่งลงรายการนี้ จากนั้นใช้บัตรได้เลย");
    case "voided": return sale("ถูกยกเลิกบิลแล้ว", "ให้ผู้ดูแลบัตรตรวจบิลขายของบัตรใบนี้");
    case "never": return sale("ไม่ได้ลงบัญชีไว้ตอนขาย", "ให้คิดเงินด้วยบัตรใบนี้ที่หน้าขายแทน (บิลที่หน้าขายลงภาษีให้เอง) หรือให้ผู้ทำบัญชีตรวจ");
  }
  const why = "ยังลงบัญชีไม่ได้";
  switch (note?.reason) {
    case undefined:
    case "not_tried":
    case "temporary":
      return sale(why, "ระบบไม่ว่างตอนลงบัญชี ลองใช้บัตรใหม่อีกครั้ง ถ้ายังไม่ผ่านให้ผู้ดูแลบัตรดูเหตุในรายการบัตรที่ยังไม่ลงบัญชี");
    case "needs_decision": return DECIDE;
    case "book_unlinked": if (note!.message === OLD_BOOK_MESSAGE) return OLD_BOOK; break;
    case "rejected": return sale(why, fromAccount(note!.message));
  }
  return sale(why, POST_MESSAGE[note!.reason] ?? "ให้ผู้ทำบัญชีตรวจ");
}

/** ใบสำคัญของการใช้บัตรลงไม่ได้ (การตัดยอดย้อนทั้งธุรกรรม) */
export function useUnpostedMessage(e: unknown): string {
  const { reason, message } = classify(e);
  const next =
    reason === "temporary" ? "ระบบไม่ว่าง ลองใหม่อีกครั้ง"
    : reason === "period_closed" ? "งวดบัญชีของวันนี้ปิดแล้ว เปิดงวดก่อนแล้วใช้บัตรใหม่"
    : reason === "rejected" ? fromAccount(message)
    : (message ?? "ให้ผู้ทำบัญชีตรวจ");
  return `ลงบัญชีการใช้บัตรใบนี้ไม่ได้ (ยังไม่ได้ตัดยอดบัตร) — ${next}`;
}
