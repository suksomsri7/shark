// redirect.ts — กติกา redirect_uri ของ OAuth ของ Leka MCP
//
//   ลงทะเบียนได้: https://… (ไม่มี fragment/userinfo) · http://<loopback>/… (127.x.x.x · [::1] · localhost) — สเปก MCP "localhost หรือ https เท่านั้น"
//   จับคู่ตอนขอ: ตรงตัวทุกตัวอักษร · ยกเว้น loopback http ที่ "ไม่สนพอร์ต" (RFC 8252 §7.3 · Claude Code ใช้พอร์ตสุ่มทั้ง 127.0.0.1 และ localhost)
//     loopback ต้องตรงกันทุกส่วนอื่น: scheme · ชื่อโฮสต์ (127.0.0.1 ≠ localhost) · path · query
//   🔴 ไม่ตรง = ไม่มีวัน redirect ไปที่นั่น (หน้าอนุญาตแสดงข้อผิดพลาดเองแทน)
import { LIMITS, isLoopbackHost } from "./config";

export function redirectUriProblem(raw: unknown): string | null {
  if (typeof raw !== "string" || !raw || raw.length > LIMITS.uriMax) return "redirect_uri ว่างหรือยาวเกิน";
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return "redirect_uri ไม่ใช่ URL เต็ม";
  }
  if (u.hash || raw.includes("#")) return "redirect_uri ห้ามมี fragment (#)";
  if (u.username || u.password) return "redirect_uri ห้ามมีชื่อผู้ใช้/รหัสผ่าน";
  if (u.protocol === "https:") return u.hostname ? null : "redirect_uri ไม่มีโฮสต์";
  if (u.protocol === "http:" && isLoopbackHost(u.hostname)) return null;
  return "redirect_uri ต้องเป็น https หรือ http บนเครื่องของผู้ใช้ (127.0.0.1 / localhost) เท่านั้น";
}

/** loopback http ไหม (ตัวที่จับคู่แบบไม่สนพอร์ต) */
export function isLoopbackRedirect(raw: string): boolean {
  try {
    const u = new URL(raw);
    return u.protocol === "http:" && isLoopbackHost(u.hostname);
  } catch {
    return false;
  }
}

const sansPort = (u: URL) => `${u.protocol}//${u.hostname.toLowerCase()}${u.pathname}${u.search}`;

/** redirect_uri ที่ขอมา ตรงกับที่ลงทะเบียนไว้ตัวใดตัวหนึ่งไหม */
export function redirectMatches(requested: string, registered: readonly string[]): boolean {
  if (redirectUriProblem(requested)) return false;
  if (registered.includes(requested)) return true;
  if (!isLoopbackRedirect(requested)) return false;
  const r = new URL(requested);
  return registered.some((g) => {
    if (!isLoopbackRedirect(g)) return false;
    return sansPort(new URL(g)) === sansPort(r);
  });
}

/** โฮสต์ของ redirect (โชว์บนหน้าความยินยอม) */
export function redirectHostOf(raw: string): string {
  try {
    return new URL(raw).host.toLowerCase();
  } catch {
    return "";
  }
}
