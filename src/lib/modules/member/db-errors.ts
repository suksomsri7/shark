// db-errors.ts — "ฐานข้อมูลสะดุด" (deadlock · หมดเวลา · หลุดการเชื่อมต่อ) แยกจาก "บริการปฏิเสธ" (native M5b)
//
// บริการของโมดูลนี้โยน error ข้อความไทยเมื่อทำให้ไม่ได้ (แต้มไม่พอ · ใบไม่เข้าเกณฑ์) — ลองใหม่ก็ได้คำตอบเดิม
// ส่วน error ของฐาน = ยังไม่รู้คำตอบ ⇒ ห้ามแปลว่า "ถูกปฏิเสธ" และห้ามกลืนเงียบ

import { isTransientInfraError } from "@/lib/api/respond";

const DB_ERROR_NAMES = new Set([
  "PrismaClientKnownRequestError",
  "PrismaClientUnknownRequestError",
  "PrismaClientInitializationError",
  "PrismaClientRustPanicError",
  "DriverAdapterError",
]);

export function isDbError(e: unknown, depth = 0): boolean {
  if (typeof e !== "object" || e === null || depth > 4) return false;
  const { name, cause } = e as { name?: unknown; cause?: unknown };
  return (typeof name === "string" && DB_ERROR_NAMES.has(name)) || isTransientInfraError(e) || isDbError(cause, depth + 1);
}
