// โครงจอ "แผ่นขาวมุมมนบนพื้นเทา" — ระยะและมุมที่เดียวของทั้งแอป (ภาพร่าง ledger/native-plan/app-shell-v2-mock · เจ้าของยืนยัน 1 ม.ค. 2570)
//   AiryScreen วาดแผ่น · แผงเลื่อนจากขวา (CardPanel / DealPanel / SidePanel) และหัวจอคิดระยะจากค่าชุดเดียวกัน · สี = ธีม (c.shell · c.bg.base = พื้นแผ่น · c.box = กล่องในแผ่น)
import { RAIL_W } from "./rail";

/** ขอบเทารอบแผ่น: แท็บเล็ต (บน/ขวา/ล่าง · ซ้ายชิดราง) · โทรศัพท์ (ซ้าย/ขวา/ล่าง) */
export const SHEET_GAP = 12;
export const SHEET_GAP_PHONE = 8;
/** มุมแผ่น · มุมซ้ายของแผงที่เลื่อนทับใช้ค่าแท็บเล็ต */
export const SHEET_RADIUS = 26;
export const SHEET_RADIUS_PHONE = 24;
/** ระยะในแผ่นเหนือหัวจอบนแท็บเล็ต (โทรศัพท์ = 0) — แผงคลุมส่วนนี้และเว้นเท่ากันเอง */
export const SHEET_PAD_TOP = 8;

/** โทรศัพท์: แถบเมนูล่างใต้แผ่น (ภาพร่าง shell-5: แผ่นจบเหนือขอบล่าง 74 = 64 + 10) · ระยะใต้แถบตามแถบท่าทาง/ปุ่มระบบของเครื่อง (ปุ่มในแถบเว้นขอบในตัวอีก 9) */
export const NAV_H = 64;
export const navPad = (insetBottom: number): number => Math.max(insetBottom - 6, 10);

/** ปุ่ม + ลอยมุมขวาล่างในแผ่น (ภาพร่าง shell-5: 54 ห่างขอบขวา/ล่างของแผ่น 16) — ทุกระบบอ้างค่าชุดนี้ (ui/Fab.tsx · บอร์ดงาน features/kanban/ui.tsx) */
export const FAB = 54;
export const FAB_GAP = 16;
export const FAB_ICON = 26;
export const FAB_ROUND = { width: FAB, height: FAB, borderRadius: FAB / 2, alignItems: "center", justifyContent: "center" } as const;
export const FAB_FLOAT = { ...FAB_ROUND, position: "absolute", right: FAB_GAP, bottom: FAB_GAP } as const;
/** แถบแจ้งผล/ย้อนกลับเหนือปุ่ม + */
export const FAB_TOAST = FAB_GAP + FAB + 14;
/** เว้นท้ายรายการให้แถวสุดท้ายเลื่อนพ้นปุ่ม + */
export const FAB_PAD = FAB_GAP + FAB + 20;

/** ความกว้างเนื้อหาในแผ่นบนแท็บเล็ตที่มีรางซ้าย = เต็มแผ่นเสมอ (ไม่ติดเพดาน PAGE_MAX_WIDTH ⇒ แผงขวาชิดขอบแผ่นบนจอใหญ่ด้วย · รายการมีเพดานของตัวเองใน listBox) */
export const sheetArea = (win: number): number => win - RAIL_W - SHEET_GAP;
