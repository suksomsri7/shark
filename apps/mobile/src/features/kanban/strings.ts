// ข้อความของบอร์ดงาน (native K4) — th/en · เก็บในเขตไฟล์ของระบบจนกว่าฐานจะย้ายเข้า src/i18n (คำขออยู่ใน K4-notes)
import { useCallback } from "react";
import { useLang, type Lang } from "@/src/i18n";

const th = {
  title: "บอร์ดงาน",
  back: "กลับ",
  search: "ค้นหา",
  filter: "กรอง",
  menu: "เมนูของบอร์ด",
  soon: "ยังไม่เปิดใช้",
  starred: "ติดดาว",
  boards: "บอร์ดทั้งหมด",
  cards: "{n} การ์ด",
  noBoards: "ยังไม่มีบอร์ดงาน",
  noBoardsSub: "สร้างบอร์ดแรกจากหน้าเว็บของร้าน แล้วกลับมาเปิดที่นี่",
  noSystem: "ร้านนี้ยังไม่ได้เปิดระบบบอร์ดงาน",
  noSystemSub: "ให้เจ้าของร้านเปิดระบบบอร์ดงานในตั้งค่ากิจการก่อน",
  noColumns: "บอร์ดนี้ยังไม่มีคอลัมน์",
  noColumnsSub: "เพิ่มคอลัมน์จากหน้าเว็บของร้าน แล้วดึงข้อมูลใหม่",
  emptyColumn: "ยังไม่มีการ์ดในคอลัมน์นี้",
  addCard: "เพิ่มการ์ด",
  addTo: "เพิ่มการ์ดใน “{col}”",
  addPlaceholder: "ต้องทำอะไร",
  adding: "กำลังเพิ่ม…",
  added: "เพิ่มการ์ดไว้ท้าย “{col}” แล้ว",
  dropHere: "ปล่อยเพื่อวางตรงนี้",
  dragHint: "กดค้างที่การ์ดเพื่อยก · ลากไปขอบจอเพื่อเปลี่ยนคอลัมน์",
  dragHintWide: "ลากข้ามคอลัมน์ได้เลย · ปล่อยเพื่อวาง",
  moveTitle: "ย้ายการ์ดไปที่",
  here: "อยู่ที่นี่",
  moveNote: "ใช้แทนการลากได้ทุกครั้ง · ย้ายแล้วมีปุ่ม ย้อนกลับ",
  moveAction: "ย้ายการ์ด",
  holdHint: "กดค้างเพื่อย้ายการ์ด",
  moved: "ย้ายไป “{col}” แล้ว",
  reordered: "จัดลำดับการ์ดแล้ว",
  undo: "ย้อนกลับ",
  undone: "ย้ายกลับที่เดิมแล้ว",
  close: "ปิด",
  retry: "ลองใหม่",
  loadFailed: "เปิดไม่สำเร็จ ลองใหม่อีกครั้ง",
  offline: "เชื่อมต่อไม่ได้ ตรวจอินเทอร์เน็ตแล้วลองใหม่",
  failed: "ทำรายการไม่สำเร็จ ลองใหม่อีกครั้ง",
  notFound: "ไม่พบบอร์ดนี้ หรือคุณไม่ได้อยู่ในบอร์ดนี้",
  signedOut: "หมดเวลาเข้าสู่ระบบ กรุณาเข้าสู่ระบบใหม่",
  // กำหนดส่ง
  lateDays: "เลย {n} วัน",
  lateHours: "เลย {n} ชม.",
  today: "วันนี้",
  tomorrow: "พรุ่งนี้",
  done: "เสร็จ {d}",
  assignee: "ผู้รับผิดชอบ {name}",
};
export type KbKey = keyof typeof th;

const en: Record<KbKey, string> = {
  title: "Boards",
  back: "Back",
  search: "Search",
  filter: "Filter",
  menu: "Board menu",
  soon: "Not available yet",
  starred: "Starred",
  boards: "All boards",
  cards: "{n} cards",
  noBoards: "No boards yet",
  noBoardsSub: "Create your first board on the shop website, then open it here.",
  noSystem: "This shop has not turned on task boards",
  noSystemSub: "Ask the owner to turn on task boards in business settings.",
  noColumns: "This board has no columns yet",
  noColumnsSub: "Add columns on the shop website, then reload.",
  emptyColumn: "No cards in this column",
  addCard: "Add card",
  addTo: "Add a card to “{col}”",
  addPlaceholder: "What needs to be done?",
  adding: "Adding…",
  added: "Added to the end of “{col}”",
  dropHere: "Release to drop here",
  dragHint: "Hold a card to lift it · drag to the screen edge to change column",
  dragHintWide: "Drag across columns · release to drop",
  moveTitle: "Move card to",
  here: "Current",
  moveNote: "Works any time instead of dragging · you can undo after moving",
  moveAction: "Move card",
  holdHint: "Hold to move this card",
  moved: "Moved to “{col}”",
  reordered: "Card order updated",
  undo: "Undo",
  undone: "Moved back",
  close: "Close",
  retry: "Try again",
  loadFailed: "Could not open this. Please try again.",
  offline: "Cannot connect. Check your internet and try again.",
  failed: "That did not work. Please try again.",
  notFound: "This board was not found, or you are not on it.",
  signedOut: "Your session has expired. Please sign in again.",
  lateDays: "{n}d late",
  lateHours: "{n}h late",
  today: "Today",
  tomorrow: "Tomorrow",
  done: "Done {d}",
  assignee: "Assigned to {name}",
};

const DICT: Record<Lang, Record<KbKey, string>> = { th, en };
export type KbT = (key: KbKey, vars?: Record<string, string | number>) => string;

export function kbTranslate(lang: Lang, key: KbKey, vars?: Record<string, string | number>): string {
  const raw = DICT[lang][key];
  return vars ? raw.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m)) : raw;
}

export function useKbT(): KbT {
  const lang = useLang();
  return useCallback((key, vars) => kbTranslate(lang, key, vars), [lang]);
}
