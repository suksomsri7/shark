// ticket/_buy/req.ts — ตัวช่วยฝั่งเซิร์ฟเวอร์ของหน้าซื้อตั๋วสาธารณะ (RUN TRIPS K1.3 b1 · ใบ K1.3 §4 §4.1)
// 🔴 ทุกหน้า/ทุก action เข้าทาง platform/ticket-buy เท่านั้น — ไฟล์นี้แค่ประกอบอินพุต (slug · IP · คุกกี้ของคำขอ) และตั้งคุกกี้ตามผล
// IP = clientIpFromHeaders (ลำดับหัวเดียวกับทัวร์ · loopback เฉพาะนอก production · §4.1) — ใช้กับถังกันยิงที่ platform เท่านั้น
// คุกกี้: ตั้งตาม setCookies ทุกตัวทุกคำตอบ (รวมผลพลาด · maxAgeSec 0 = ลบ) — ทำได้เฉพาะใน server action (Next ไม่ให้หน้า GET ตั้งคุกกี้)
// Path ของคุกกี้ = path จาก platform (slug จริงจากฐาน) แต่ละช่วงเข้ารหัส % แบบเดียวกับ URL ที่เบราว์เซอร์ส่งจริง (§4.1)
import { cookies, headers } from "next/headers";
import { clientIpFromHeaders } from "@/lib/platform/client-ip";
import type { TicketCookie } from "@/lib/platform/ticket-buy-core";

/** ช่วง path ที่เข้ารหัสแบบเดียวกับลิงก์ทุกตัวของหน้านี้ (encodeURIComponent ต่อช่วง) */
export const encodePath = (path: string): string =>
  path
    .split("/")
    .map((seg) => {
      try {
        return encodeURIComponent(decodeURIComponent(seg));
      } catch {
        return encodeURIComponent(seg);
      }
    })
    .join("/");

/** ฐาน URL ของหน้าซื้อตั๋ว (slug จาก params ที่ Next ถอดรหัสแล้ว ⇒ เข้ารหัสกลับ) */
export const ticketBase = (tenantSlug: string, unitSlug: string): string => `/s/${encodeURIComponent(tenantSlug)}/${encodeURIComponent(unitSlug)}/ticket`;

/** อินพุตร่วมของทุกฟังก์ชัน platform: slug · IP ของคำขอ · คุกกี้ของคำขอ (ชื่อ → ค่า) */
export async function buyInput(tenantSlug: unknown, unitSlug: unknown): Promise<{ tenantSlug: unknown; unitSlug: unknown; ip: string | null; cookies: Record<string, string> }> {
  const h = await headers();
  const ip = clientIpFromHeaders((n) => h.get(n), { allowLoopback: process.env.NODE_ENV !== "production" });
  const jar = await cookies();
  const ck: Record<string, string> = {};
  for (const c of jar.getAll()) if (c.name.startsWith("tk_")) ck[c.name] = c.value;
  return { tenantSlug, unitSlug, ip, cookies: ck };
}

/** ตั้งคุกกี้ตามผลของ platform (เรียกได้ใน server action เท่านั้น) */
export async function applyCookies(setCookies: readonly TicketCookie[] | undefined): Promise<void> {
  if (!setCookies?.length) return;
  const jar = await cookies();
  for (const c of setCookies) {
    jar.set({ name: c.name, value: c.value, maxAge: Math.max(0, c.maxAgeSec), path: encodePath(c.path), httpOnly: true, sameSite: "lax", secure: true });
  }
}

/** ภาษาของหน้า: ?lang (ลิงก์สลับภาษา) → คุกกี้ lang ของแอป → ไทย */
export type BuyLocale = "th" | "en";
export async function buyLocale(q: unknown): Promise<BuyLocale> {
  if (q === "en" || q === "th") return q;
  const v = (await cookies()).get("lang")?.value;
  return v === "en" ? "en" : "th";
}
