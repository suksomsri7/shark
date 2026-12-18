import { getRequestConfig } from "next-intl/server";
import { cookies } from "next/headers";
import { defaultLocale, isLocale, LOCALE_COOKIE } from "./config";

// next-intl v4 — โหมดไม่ prefix URL (locale จาก cookie/user setting)
// messages แยกไฟล์ต่อโมดูลได้ (messages/<locale>/<module>.json) — Stage A ใช้ common.json
export default getRequestConfig(async () => {
  const store = await cookies();
  const cookieLocale = store.get(LOCALE_COOKIE)?.value;
  const locale = isLocale(cookieLocale) ? cookieLocale : defaultLocale;
  const messages = (await import(`../messages/${locale}/common.json`)).default;
  // POS P1.3 ▸ module messages: messages/<locale>/pos.json under the "pos" namespace ◂
  const pos = (await import(`../messages/${locale}/pos.json`)).default;
  // ── T1.1 screens ── TRIPS T1.1 ▸ messages/<locale>/trips.json under the "trips" namespace (ไทย + อังกฤษเท่านั้น) ◂
  const trips = (await import(`../messages/${locale}/trips.json`)).default;
  // TRIPS A1.2b ▸ พอร์ทัลเอเจนซี่ (/agent/**) — messages/<locale>/agent.json ใต้ namespace "agent" ◂
  const agent = (await import(`../messages/${locale}/agent.json`)).default;
  const ticket = (await import(`../messages/${locale}/ticket.json`)).default; // TRIPS K1.2 b1a ▸ จอตั๋วฝั่งร้าน (namespace "ticket") ◂
  return { locale, messages: { ...messages, pos, trips, agent, ticket } };
});
