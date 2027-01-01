// db-errors.ts — "ฐานข้อมูลสะดุด" (deadlock · หมดเวลา · หลุดการเชื่อมต่อ) แยกจาก "บริการปฏิเสธ" และจาก "ข้อมูลผิดถาวร" (native M5b)
//
// บริการของโมดูลนี้โยน error ข้อความไทยเมื่อทำให้ไม่ได้ (แต้มไม่พอ · ใบไม่เข้าเกณฑ์) — ลองใหม่ก็ได้คำตอบเดิม
// ฐานสะดุด = ยังไม่รู้คำตอบ ⇒ ลองใหม่ได้ · ห้ามแปลว่า "ถูกปฏิเสธ" และห้ามกลืนเงียบ
// ฐานปฏิเสธถาวร (ซ้ำคีย์ · ผิดเงื่อนไขของตาราง · คำสั่งผิด) = ลองใหม่กี่ครั้งก็เท่าเดิม ⇒ ห้ามบอกผู้ใช้ให้ส่งซ้ำ แต่ก็ห้ามเงียบ

import { isTransientInfraError } from "@/lib/api/respond";

const DB_ERROR_NAMES = new Set([
  "PrismaClientKnownRequestError",
  "PrismaClientUnknownRequestError",
  "PrismaClientInitializationError",
  "PrismaClientRustPanicError",
  "PrismaClientValidationError",
  "DriverAdapterError",
]);

/** P20xx ที่ยัง "ลองใหม่แล้วอาจผ่าน" — นอกนั้นของกลุ่ม P2 = ข้อมูล/คำสั่งผิด (P2002 ซ้ำคีย์ · P2003 อ้างแถวที่ไม่มี · P2025 …) */
const RETRYABLE_P2 = new Set(["P2010", "P2024", "P2028", "P2034", "P2037"]);
/** SQLSTATE class ที่เป็นข้อผิดของข้อมูล/คำสั่ง: 22 ค่าผิดรูป · 23 ผิดเงื่อนไข/ซ้ำคีย์ · 42 คำสั่งผิด */
const PERMANENT_SQLSTATE = /^(22|23|42)[0-9A-Z]{3}$/;

type ErrShape = { name?: unknown; code?: unknown; cause?: unknown; originalCode?: unknown; kind?: unknown; meta?: { code?: unknown; driverAdapterError?: unknown } | null };
const shapeOf = (e: unknown): ErrShape | null => (typeof e === "object" && e !== null ? (e as ErrShape) : null);

/** error นี้มาจากฐานข้อมูลไหม (ทั้งสะดุดชั่วคราวและผิดถาวร) */
export function isDatabaseError(e: unknown, depth = 0): boolean {
  const o = shapeOf(e);
  if (!o || depth > 4) return false;
  return (typeof o.name === "string" && DB_ERROR_NAMES.has(o.name)) || isTransientInfraError(e) || isDatabaseError(o.cause, depth + 1);
}

function isPermanent(e: unknown, depth = 0): boolean {
  const o = shapeOf(e);
  if (!o || depth > 4) return false;
  if (o.name === "PrismaClientValidationError" || o.kind === "UniqueConstraintViolation") return true;
  if (typeof o.code === "string" && /^P2\d{3}$/.test(o.code) && !RETRYABLE_P2.has(o.code)) return true;
  if ([o.code, o.originalCode, o.meta?.code].some((c) => typeof c === "string" && PERMANENT_SQLSTATE.test(c))) return true;
  return isPermanent(o.cause, depth + 1) || isPermanent(o.meta?.driverAdapterError, depth + 1);
}

/** ฐานข้อมูลสะดุดชั่วคราว — ลองใหม่แล้วอาจผ่าน (ไม่รวมซ้ำคีย์/ผิดเงื่อนไข) */
export function isDbError(e: unknown): boolean {
  return isDatabaseError(e) && !isPermanent(e);
}
