// audit 1214 H-10 — ผู้ใช้ที่ไม่มีสิทธิ์กดทำรายการ (server action โยน ForbiddenError) ต้องเห็นข้อความปฏิเสธไทยในหน้า
//   ไม่ใช่หน้า error 500 ภาษาอังกฤษเต็มจอ  · ไฟล์นี้ pure (ใช้ได้ทั้ง server และ client)
//
// กลไก: `assertAccountCan` ติด `digest` คงที่ให้ ForbiddenError ก่อนโยน → Next ส่ง digest ที่มีอยู่แล้วถึง client ตามเดิม
//   (create-error-handler: "If the error already has a digest, respect the original digest") ⇒ client แยกออกได้ว่าเป็น
//   "ไม่มีสิทธิ์" โดยไม่ต้องเห็นข้อความจริงของ error (production ซ่อน message)
//   ผู้อ่าน: `src/app/app/sys/[id]/account/error.tsx` (ทุก action ในโมดูล) · ฟอร์มที่จับเองเพื่อไม่ให้ข้อมูลที่กรอกหาย (DocEditorV2)

export const ACCOUNT_FORBIDDEN_DIGEST = "SHARK_ACCOUNT_FORBIDDEN";

export const ACCOUNT_FORBIDDEN_MESSAGE = "บัญชีของคุณไม่มีสิทธิ์ทำรายการนี้ — ติดต่อเจ้าของร้านหรือผู้ดูแลบัญชีเพื่อขอสิทธิ์";

/** error จาก server action (หรือ render) ที่เกิดจากการไม่มีสิทธิ์ของโมดูลบัญชี */
export function isAccountForbiddenError(e: unknown): boolean {
  if (!e || typeof e !== "object") return false;
  const d = (e as { digest?: unknown }).digest;
  if (typeof d === "string" && d.startsWith(ACCOUNT_FORBIDDEN_DIGEST)) return true;
  // dev: message จริงมาถึง client ด้วย
  return (e as { name?: unknown }).name === "ForbiddenError";
}
