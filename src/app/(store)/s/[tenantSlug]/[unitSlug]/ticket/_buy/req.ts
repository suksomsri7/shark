// ticket/_buy/req.ts — ตัวช่วยฝั่งเซิร์ฟเวอร์ของหน้าซื้อตั๋วสาธารณะ (RUN TRIPS K1.3 b1 · ใบ K1.3 §4 §4.1)
// 🔴 ทุกหน้า/ทุก action เข้าทาง platform/ticket-buy เท่านั้น — ไฟล์นี้แค่ประกอบอินพุต (slug · IP · คุกกี้ของคำขอ) และตั้งคุกกี้ตามผล
// IP = clientIpFromHeaders (ลำดับหัวเดียวกับทัวร์ · loopback เฉพาะนอก production · §4.1) — ใช้กับถังกันยิงที่ platform เท่านั้น
// คุกกี้: ตั้งตาม setCookies ทุกตัวทุกคำตอบ (รวมผลพลาด · maxAgeSec 0 = ลบ) — ทำได้เฉพาะใน server action (Next ไม่ให้หน้า GET ตั้งคุกกี้)
// Path ของคุกกี้ = path จาก platform (slug จริงจากฐาน) แต่ละช่วงเข้ารหัส % แบบเดียวกับ URL ที่เบราว์เซอร์ส่งจริง (§4.1)
import { cookies, headers } from "next/headers";
import { clientIpFromHeaders } from "@/lib/platform/client-ip";
import { TICKET_BUY_ERROR_CODES, TICKET_COOKIES, TICKET_ORDER_KEEP, TICKET_ORDER_MAX_AGE_SEC, TICKET_SLIP_ERROR_CODES, type TicketBuyErrorCode, type TicketCookie } from "@/lib/platform/ticket-buy-core";

/** รหัสผลที่ยอมรับจาก URL (`err` `serr`) = 19 ตัวเดิม + 3 ตัวของสลิป (K1.3 b2b) */
export const isTicketBuyErrorCode = (v: unknown): v is TicketBuyErrorCode => typeof v === "string" && ([...TICKET_BUY_ERROR_CODES, ...TICKET_SLIP_ERROR_CODES] as readonly string[]).includes(v);

/** รหัสกลุ่มสลิปอธิบายสถานะของส่วนสลิปเท่านั้น ⇒ นอกส่วนนั้น (จ่ายแล้ว · หน้ายืนยัน) ไม่ขึ้นเป็นกล่องข้อผิด แม้ URL มีมา (b2b r1 m3) */
export const isSlipErrorCode = (v: string): boolean => (TICKET_SLIP_ERROR_CODES as readonly string[]).includes(v);

/**
 * ลายเซ็นสถานะออเดอร์ — หน้าออเดอร์และตัวตรวจทุก 10 วิใช้ตัวเดียวกัน (K1.3 b2b B-2)
 * 🔴 รวมสถานะ + เวลาของสลิปล่าสุด: ร้านปฏิเสธสลิปไม่เปลี่ยนสถานะออเดอร์/เวลาถือ/จำนวนตั๋ว ⇒ ไม่รวม = ลูกค้าไม่มีทางเห็น
 */
export const orderSig = (o: { status: string; holdExpiresAt: string | null; tickets: readonly unknown[]; slip: { status: string; at: string } | null }): string =>
  [o.status, o.holdExpiresAt ?? "", o.tickets.length, o.slip?.status ?? "", o.slip?.at ?? ""].join("|");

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
  for (const c of jar.getAll()) if (c.name.startsWith("tk_") && c.name !== LAST_ORDER_COOKIE) ck[c.name] = c.value;
  return { tenantSlug, unitSlug, ip, cookies: ck };
}

/**
 * tk_last (ของจอ ไม่ใช่ของ platform) = `<ref รอบที่กำลังถือ>[.<รหัสออเดอร์>.<ref รอบ>]…` ใหม่สุดก่อน · ใช้ทำ "ทางไปออเดอร์" (HOLD_LIMIT · หมดเวลาถือ · หน้ารายการงาน)
 * เพราะ tk_hold หมดอายุตามเวลาถือเดิม (ก่อนออเดอร์หมดเวลาจ่าย) และ platform ไม่มีตัวอ่านรายการออเดอร์ของเครื่อง
 * ref รอบจดตอนถือสำเร็จ (คำตอบเดียวกับที่ตั้ง tk_hold) ⇒ ตอนยืนยันได้รอบของ hold ปัจจุบันเสมอ แม้เปิดหลายแท็บ
 * รหัสออเดอร์อย่างเดียวเปิดออเดอร์ไม่ได้ (ต้องมี token ใน tk_ord) ⇒ ไม่ใช่ความลับ · httpOnly · path เดียวกับหน้า
 */
export const LAST_ORDER_COOKIE = "tk_last";
const ORDER_CODE_RE = /^[A-Za-z0-9_-]{1,64}$/;
const SESSION_REF_RE = /^[A-Za-z0-9_-]{22}$/;
type LastOrders = { hold: string; orders: { code: string; session: string }[] };
async function readLast(): Promise<LastOrders> {
  const [hold = "", ...rest] = ((await cookies()).get(LAST_ORDER_COOKIE)?.value ?? "").split(".");
  const orders: LastOrders["orders"] = [];
  for (let i = 0; i + 1 < rest.length && orders.length < TICKET_ORDER_KEEP; i += 2) {
    const code = rest[i] ?? "", session = rest[i + 1] ?? "";
    if (ORDER_CODE_RE.test(code)) orders.push({ code, session: SESSION_REF_RE.test(session) ? session : "" });
  }
  return { hold: SESSION_REF_RE.test(hold) ? hold : "", orders };
}
async function writeLast(base: string, v: LastOrders): Promise<void> {
  const value = [v.hold, ...v.orders.flatMap((o) => [o.code, o.session])].join(".");
  (await cookies()).set({ name: LAST_ORDER_COOKIE, value, maxAge: TICKET_ORDER_MAX_AGE_SEC, path: base, httpOnly: true, sameSite: "lax", secure: true });
}
/** ออเดอร์ล่าสุดของเครื่อง · ส่ง ref รอบ ⇒ ออเดอร์ของรอบนั้นก่อน (`same` = รอบตรง) · ไม่มี ⇒ ออเดอร์ล่าสุด · ไม่มีเลย ⇒ null */
export async function lastOrder(sessionRef?: string): Promise<{ code: string; same: boolean } | null> {
  const { orders } = await readLast();
  const hit = sessionRef ? orders.find((o) => o.session === sessionRef) : undefined;
  if (hit) return { code: hit.code, same: true };
  return orders[0] ? { code: orders[0].code, same: false } : null;
}
/** จดรอบของ hold ที่เพิ่งถือได้ (server action เท่านั้น) */
export async function noteHoldSession(base: string, sessionRef: string): Promise<void> {
  const v = await readLast();
  await writeLast(base, { ...v, hold: SESSION_REF_RE.test(sessionRef) ? sessionRef : "" });
}
/** จดออเดอร์ของ hold ปัจจุบันไว้หน้าสุด (server action เท่านั้น) */
export async function noteOrder(base: string, code: string): Promise<void> {
  if (!ORDER_CODE_RE.test(code)) return;
  const v = await readLast();
  const session = v.hold || (v.orders.find((o) => o.code === code)?.session ?? "");
  await writeLast(base, { hold: v.hold, orders: [{ code, session }, ...v.orders.filter((o) => o.code !== code)].slice(0, TICKET_ORDER_KEEP) });
}
/**
 * ลบร่องรอยการซื้อทั้งหมดของเครื่อง (server action เท่านั้น) — ต้องลบ tk_hold + tk_dev ด้วย:
 * platform คำนวณ token ออเดอร์ซ้ำได้จากสองตัวนี้ (loadTicketCheckout ออก tk_ord คืน) ⇒ เหลือไว้ = คนถัดไปเปิดออเดอร์ได้
 */
export async function forgetDevice(base: string): Promise<void> {
  const jar = await cookies();
  for (const name of [TICKET_COOKIES.order, TICKET_COOKIES.hold, TICKET_COOKIES.device, LAST_ORDER_COOKIE]) {
    jar.set({ name, value: "", maxAge: 0, path: base, httpOnly: true, sameSite: "lax", secure: true });
  }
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
