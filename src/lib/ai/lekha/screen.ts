// screen.ts — ที่อยู่จอที่เก็บได้โดยไม่มีรหัส เบอร์ หรือชื่อ (ใช้ในเรื่องแจ้งปัญหา W09 และแถวงาน W06)
//   🔴 เก็บเฉพาะคำที่รู้จัก — คำอื่นทุกคำ (รวมชื่อคนที่เป็นอักษรอังกฤษ) = [id] · จอใหม่ที่ยังไม่อยู่ในรายการแค่แสดงเป็น [id] ไม่เสียหาย
import { SystemType } from "@prisma/client";

/** ชื่อส่วนของที่อยู่จอในแอป (โฟลเดอร์/ไฟล์ใต้ apps/mobile/app/(app)) และหน้าเว็บของระบบ */
const SCREEN_WORDS = new Set(
  ("access account add all app archive archived-boards b business c calendar call-log chat co commissions coupon crm customers d dashboard deals device emails fulfil giftcard google help hotel hr inbox index info inventory kanban " +
    "knowledge labels lines list log marketing meeting member members n name new new-deal new-group onboarding overview payroll point pos quota reports reward room rule rules scan-card scheduled search secretary " +
    "sessions settings staff stamp summary sys tasks team theme theme-edit timeline").split(" "),
);
/** ระบบ/โซนที่รู้จัก: ชนิดระบบในฐาน + โซนของแอปที่ไม่ใช่ระบบ */
const SYSTEM_WORDS = new Set<string>([...Object.values(SystemType), "BUSINESS", "CALENDAR", "CUSTOMERS", "DASHBOARD", "PAYROLL", "SECRETARY", "SETTINGS", "STAFF", "TEAM"]);

/** ที่อยู่จอ → รูปแบบจอ: คำที่รู้จักคงไว้ · นอกนั้น [id] · ชื่อกลุ่มจอ "(app)" ตัดออก */
export function screenPattern(route: string | null | undefined): string | null {
  if (typeof route !== "string") return null;
  const out = route
    .slice(0, 200)
    .split(/[?#]/)[0]!
    .split("/")
    .filter((s) => s && !/^\(.*\)$/.test(s))
    .map((s) => (SCREEN_WORDS.has(s) ? s : "[id]"))
    .join("/");
  return out || null;
}

/**
 * ชนิดชิ้นที่ผู้ใช้ชี้ได้ — คัดชื่อจากข้อตกลงกลางของฐาน (สาขา 2ก `src/lib/api/lekha-contract.ts` LEKHA_ENTITY_TYPES + LEKHA_PLANNED_TYPES · 30 ธ.ค.)
 *   และตรงกับ PAGE_ENTITY_TYPES ของ secretary/page-context.ts · เมื่อไฟล์ของฐานเข้า main ให้เปลี่ยนเป็น import
 */
export const FOCUS_TYPES: ReadonlySet<string> = new Set([
  "ACCOUNT_DOC", "CRM_CONTACT", "CRM_DEAL", "KANBAN_CARD", "MEMBER", "BOOKING_APPT", "CHAT", "STAFF", "CAL_DAY",
  "KANBAN_BOARD", "KANBAN_COLUMN", "KANBAN_CHECKLIST", "KANBAN_CHECKLIST_ITEM", "CRM_COMPANY",
]);

/** ส่วนของที่อยู่จอ (ก่อนตัดรหัส) — ใช้ตรวจคำต้องห้าม */
export const routeWords = (route: string | null | undefined): string[] => (typeof route === "string" ? route.toLowerCase().split(/[?#]/)[0]!.split("/").filter(Boolean) : []);

/** รหัสชนิดระบบ (KANBAN · CRM …) — ไม่รู้จัก = null */
export function systemCode(v: unknown): string | null {
  const up = typeof v === "string" ? v.toUpperCase() : "";
  return SYSTEM_WORDS.has(up) ? up : null;
}
