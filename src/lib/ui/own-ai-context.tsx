"use client";

// ค่าสวิตช์ "AI ของเราเอง" สำหรับคอมโพเนนต์ฝั่งไคลเอนต์ใต้ /app — layout ฝั่งเซิร์ฟเวอร์อ่าน `ownAiEnabled()` แล้วส่งลงมาเป็น prop ของ provider นี้ที่เดียว
//   ใช้ `useOwnAi()` ห่อจุดที่เป็น AI ของเราเอง (ปิด = ไม่เรนเดอร์เลย) · นอก provider = ถือว่าปิด · server component เรียก `ownAiEnabled()` ตรง ๆ
//   อยู่ใน lib/ui เพราะโมดูลห้าม import app-shell
import { createContext, useContext, type ReactNode } from "react";

const OwnAiContext = createContext(false);
export const OwnAiProvider = ({ on, children }: { on: boolean; children: ReactNode }) => <OwnAiContext.Provider value={on}>{children}</OwnAiContext.Provider>;
export const useOwnAi = (): boolean => useContext(OwnAiContext);
