// errors.ts — ชนิดข้อผิดพลาดของโมดูลบัตรกำนัล (M2.6)
//
// 🔴 ไฟล์นี้ **บริสุทธิ์** (ไม่แตะ prisma/next) · ข้อความไทยทุกตัวและ **ไม่โทษผู้ใช้**
//    บอกสิ่งที่เกิดขึ้น + ทางออกถัดไปเสมอ (พนักงานหน้าร้านต้องอ่านแล้วรู้ว่าจะทำอะไรต่อ)

export class GiftCardNotFoundError extends Error {
  readonly status = 404;
  readonly code = "NOT_FOUND";
  constructor(message = "ไม่พบบัตรกำนัลหมายเลขนี้ — ตรวจหมายเลขบนบัตรอีกครั้ง") {
    super(message);
    this.name = "GiftCardNotFoundError";
  }
}

export class GiftCardForbiddenError extends Error {
  readonly status = 403;
  readonly code = "FORBIDDEN";
  constructor(message = "บัญชีของคุณยังไม่ได้รับสิทธิ์ทำรายการบัตรกำนัล — ขอสิทธิ์จากเจ้าของร้านก่อน") {
    super(message);
    this.name = "GiftCardForbiddenError";
  }
}

export class GiftCardInputError extends Error {
  readonly status = 400;
  readonly code = "BAD_INPUT";
  constructor(message: string) {
    super(message);
    this.name = "GiftCardInputError";
  }
}

/** สถานะบัตรไม่พร้อมใช้ (ระงับ/หมดอายุ/ยอดหมด/PIN ถูกล็อก) → 409 */
export class GiftCardStateError extends Error {
  readonly status = 409;
  readonly code = "CONFLICT";
  constructor(message: string) {
    super(message);
    this.name = "GiftCardStateError";
  }
}

/**
 * native M5b — ใช้บัตรไม่ได้เพราะบัญชีของบัตรยังไม่ครบ (การขายยังไม่อยู่ในสมุด · ใบสำคัญของการใช้ลงไม่ได้)
 * โยนในธุรกรรมตัดยอดเท่านั้น ⇒ ทุกอย่างย้อนกลับหมด: แก้เหตุแล้วส่งรหัสกันซ้ำเดิมทำใหม่ได้ (`member/api/http-errors.ts` `releaseUnbooked`)
 * 🔴 ห้ามใช้กับคำปฏิเสธที่เขียนอะไรไว้นอกธุรกรรม (เช่น ตัวนับ PIN ผิด) · `name` เท่าชนิดแม่โดยตั้งใจ (หน้าขายเทียบชื่อ)
 */
export class GiftCardUnbookedError extends GiftCardStateError {
  readonly reason = "UNBOOKED";
}

// POS P2.9 ▸ บัตร/เครดิตร้านเป็น "วิธีชำระ" — ข้อผิดพลาดที่มีรหัสคงที่ (หน้าขาย/ใบคืนแปลงเป็นรหัสปฏิเสธของตัวเอง) ◂
//   ใช้เฉพาะทางวิธีชำระ (prepare*/useTender/refundToCard/issueStoreCredit) — ทางเดิม (use/sell/reload/…) ยังโยนชนิดเดิมทุกตัว
export type GiftCardTenderCode = "GIFT_CARD_NOT_FOUND" | "GIFT_CARD_PIN" | "GIFT_CARD_LOCKED" | "GIFT_CARD_CHANGED" | "STORE_CREDIT_NOT_OWNER" | "GIFT_CARD_DECISION_REQUIRED" /* TAXOPT2 ◂ */;
export class GiftCardTenderError extends Error {
  readonly status = 409;
  readonly code: GiftCardTenderCode;
  constructor(code: GiftCardTenderCode, message: string) {
    super(message);
    this.name = "GiftCardTenderError";
    this.code = code;
  }
}
