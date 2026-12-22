// จอกว้าง (แท็บเล็ต) — รางไอคอนด้านซ้ายแทนแถบบน (22 ธ.ค. 2026 · เจ้าของอนุมัติภาพร่าง /root/mockups/lekaa-rail rail2/rail3)
//   AiryScreen (prop topBar) และหน้าระบบ (app/(app)/index) ครอบ SecTopBar ด้วย RailCtx = true ⇒ SecTopBar วาดเป็นรางแนวตั้ง
//   จอโทรศัพท์ไม่ครอบ ⇒ แถบบนแนวนอนเหมือนเดิม
import { createContext } from "react";

export const RailCtx = createContext(false);
/** ความกว้างของราง (ไอคอน 44 + ขอบ) */
export const RAIL_W = 68;
