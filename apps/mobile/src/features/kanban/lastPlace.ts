// ที่เก็บล่าสุดของ "จดงาน" ต่อร้าน — ครั้งหน้าเปิดแผ่นแล้วพิมพ์+บันทึกได้เลย (วิธีเก็บเดียวกับ src/lib/theme-store.ts · ไม่ใช่ความลับ)
import { Platform } from "react-native";
import * as SecureStore from "expo-secure-store";
import type { Place } from "./home";

const KEY = "shark_kb_place";
type Saved = { tenantId: string; place: Place };

export async function readPlace(tenantId: string): Promise<Place | null> {
  try {
    const raw = Platform.OS === "web" ? localStorage.getItem(KEY) : await SecureStore.getItemAsync(KEY);
    const v = raw ? (JSON.parse(raw) as Saved) : null;
    return v?.tenantId === tenantId && v.place?.boardId && v.place.columnId ? v.place : null;
  } catch {
    return null;
  }
}
/** null = ครั้งล่าสุดเก็บในงานเข้า */
export async function savePlace(tenantId: string, place: Place | null): Promise<void> {
  try {
    const raw = place ? JSON.stringify({ tenantId, place } satisfies Saved) : "";
    if (Platform.OS === "web") localStorage.setItem(KEY, raw);
    else await SecureStore.setItemAsync(KEY, raw);
  } catch {
    // จำไม่ได้ = ครั้งหน้าเริ่มที่งานเข้า
  }
}
