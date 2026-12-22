// return-to.ts — "กลับไปหน้าอนุญาตเดิมหลังล็อกอิน" ของ OAuth ของ Leka MCP
//   คุกกี้ httpOnly อายุ 15 นาที เก็บ path+query ของคำขออนุญาต · ใช้ครั้งเดียว (อ่านแล้วลบ)
//   🔴 กัน open redirect: ยอมเฉพาะ "/oauth/authorize?…" และ "/oauth/connections" ตรงตัว (ไม่มี // · \ · ช่องว่าง/อักขระควบคุม · scheme) — ตรวจทั้งตอนตั้งและตอนใช้
import { cookies } from "next/headers";

export const LOGIN_RETURN_COOKIE = "leka_oauth_return";
export const LOGIN_RETURN_TTL_SEC = 15 * 60;
/** หน้าแอปที่เชื่อมไว้ (ตัดการเชื่อม) — เปิดได้จากเบราว์เซอร์ทั่วไปบน production (ไม่อยู่ใต้ /app) */
export const CONNECTIONS_PATH = "/oauth/connections";

export function safeReturnPath(raw: string | null | undefined): string | null {
  if (typeof raw !== "string" || raw.length > 4096) return null;
  // รอบแก้ 20 ธ.ค. (A15) ▸ + หน้า "แอปที่เชื่อมไว้" นอก /app (ตรงตัว ไม่มี query) ◂
  if (raw === CONNECTIONS_PATH) return CONNECTIONS_PATH;
  if (!raw.startsWith("/oauth/authorize?") && raw !== "/oauth/authorize") return null;
  if (/[\s\\\u0000-\u001f\u007f]/.test(raw)) return null;
  // ต้อง resolve แล้วยังอยู่ origin เดียวกัน + path เดิม
  try {
    const u = new URL(raw, "https://leka.invalid");
    if (u.origin !== "https://leka.invalid" || u.pathname !== "/oauth/authorize") return null;
    return `${u.pathname}${u.search}`;
  } catch {
    return null;
  }
}

/** อ่านแล้วลบ (server action / route handler เท่านั้น) — ไม่มี/ไม่ผ่าน = null */
export async function consumeLoginReturn(): Promise<string | null> {
  try {
    const jar = await cookies();
    const v = jar.get(LOGIN_RETURN_COOKIE)?.value;
    if (!v) return null;
    jar.delete(LOGIN_RETURN_COOKIE);
    return safeReturnPath(v);
  } catch {
    return null;
  }
}
