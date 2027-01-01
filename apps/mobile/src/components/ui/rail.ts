// จอกว้าง (แท็บเล็ต) — รางไอคอนด้านซ้ายแทนแถบบน (22 ธ.ค. 2026 · เจ้าของอนุมัติภาพร่าง /root/mockups/lekaa-rail rail2/rail3)
//   AiryScreen (prop topBar) และหน้าระบบ (app/(app)/index) ครอบ SecTopBar ด้วย RailCtx = true ⇒ SecTopBar วาดเป็นรางแนวตั้ง
//   จอโทรศัพท์ไม่ครอบ ⇒ แถบบนแนวนอนเหมือนเดิม
import { createContext } from "react";

export const RailCtx = createContext(false);
/** โทรศัพท์: SecTopBar วาดเป็นแถบเมนูล่างบนพื้นเทา (secretary/PhoneNav) — AiryScreen (prop navBar) และหน้าระบบครอบให้ */
export const PhoneNavCtx = createContext(false);
/** แผ่นล่างในแผ่นขาวเปิดอยู่ = แถบล่างจางหายและแตะไม่ได้ (ที่ว่างคงเดิม แผ่นขาวไม่กระโดด) */
export const NavCoveredCtx = createContext(false);
/** airy/Sheet แจ้งจอที่มันอยู่ว่าเปิด (+1) / ปิด (-1) */
export const NavCoverCtx = createContext<((by: 1 | -1) => void) | null>(null);
/** ความกว้างของราง (ไอคอน 44 + ขอบ) */
export const RAIL_W = 68;
