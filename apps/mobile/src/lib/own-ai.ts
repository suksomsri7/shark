// ตัวอ่านสวิตช์ "AI ของเราเอง" สำหรับคอมโพเนนต์ (ใบ H3) — ตัวแปร/พาธอยู่ใน ./own-ai-core (ไม่พึ่ง React · ใช้ใน push-register ได้)
import { useSyncExternalStore } from "react";
import { getOwnAi, subscribeOwnAi } from "./own-ai-core";

export { getOwnAi, setOwnAi, isHiddenWhenOff, secretaryHome, secretaryHomeNow } from "./own-ai-core";

/** true = เปิด AI ของเรา (แอปเหมือนก่อนแก้ทุกจอ) · false = ซ่อน · ทุกจุดซ่อนเรียกตัวนี้ตัวเดียว */
export function useOwnAi(): boolean {
  return useSyncExternalStore(subscribeOwnAi, getOwnAi, getOwnAi);
}
