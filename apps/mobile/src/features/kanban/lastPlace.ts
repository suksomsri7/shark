// ที่เก็บล่าสุดของ "จดงาน" — แยกตามผู้ใช้+ร้าน (ระบบอยู่ใน Place และเทียบกับบอร์ดล่าสุดใน home.ts usablePlace) · วิธีเก็บเดียวกับ src/lib/theme-store.ts · ไม่ใช่ความลับ
//   🔴 เครื่องร้านใช้ร่วมกันได้: เก็บของผู้ใช้คนเดียว คนอื่นเข้ามา = ล้างของคนก่อนทันที (ชื่อบอร์ดส่วนตัวห้ามโผล่ให้อีกคนเห็น)
import { Platform } from "react-native";
import * as SecureStore from "expo-secure-store";
import type { Place } from "./home";

const KEY = "shark_kb_place";
/** SecureStore เก็บได้ราว 2 KB ต่อคีย์ */
const SHOPS = 5;
type Saved = { userId: string; places: Record<string, Place> };

async function load(userId: string): Promise<Saved> {
  const raw = Platform.OS === "web" ? localStorage.getItem(KEY) : await SecureStore.getItemAsync(KEY);
  const v = raw ? (JSON.parse(raw) as Partial<Saved>) : null;
  if (v && v.userId !== userId) await clearPlaces();
  return { userId, places: (v?.userId === userId && v.places) || {} };
}

export async function readPlace(userId: string, tenantId: string): Promise<Place | null> {
  if (!userId) return null;
  try {
    const p = (await load(userId)).places[tenantId];
    return p?.boardId && p.columnId && p.systemId ? p : null;
  } catch {
    return null;
  }
}
/** null = ครั้งล่าสุดเก็บในงานเข้า */
export async function savePlace(userId: string, tenantId: string, place: Place | null): Promise<void> {
  if (!userId) return;
  try {
    const old = Object.entries((await load(userId).catch(() => null))?.places ?? {}).filter(([id]) => id !== tenantId);
    const places = Object.fromEntries([...old, ...(place ? [[tenantId, place] as const] : [])].slice(-SHOPS));
    const raw = JSON.stringify({ userId, places } satisfies Saved);
    if (Platform.OS === "web") localStorage.setItem(KEY, raw);
    else await SecureStore.setItemAsync(KEY, raw);
  } catch {
    // จำไม่ได้ = ครั้งหน้าเริ่มที่งานเข้า
  }
}
/** ออกจากระบบ/เปลี่ยนคน */
export async function clearPlaces(): Promise<void> {
  try {
    if (Platform.OS === "web") localStorage.removeItem(KEY);
    else await SecureStore.deleteItemAsync(KEY);
  } catch {
    // ลบไม่ได้ = คนถัดไปยังอ่านไม่ได้อยู่ดี (เทียบ userId)
  }
}
