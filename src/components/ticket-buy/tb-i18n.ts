// components/ticket-buy/tb-i18n.ts — ข้อความ + รูปวันเวลา/เงินของหน้าซื้อตั๋วสาธารณะ (RUN TRIPS K1.3 b1)
// pure: อ่าน src/messages/{th,en}/ticket.json (namespace buy.* + cal.*) ตรง ๆ — หน้านี้เลือกภาษาจาก ?lang / คุกกี้ lang (ไม่ผ่าน next-intl)
// 🔴 ไม่คิดเลขเงิน: แปลงสตางค์เป็นข้อความอย่างเดียว · วันที่ใช้ชื่อวัน/เดือนจาก ticket.json (ไม่ใช้ Intl กับวันที่ ⇒ hydration ตรง)
import th from "@/messages/th/ticket.json";
import en from "@/messages/en/ticket.json";

export type TbLocale = "th" | "en";
export type TbT = (key: string, vars?: Record<string, string | number>) => string;
type Node = { [k: string]: Node | string };
const TABLES: Record<TbLocale, Node> = { th: th as unknown as Node, en: en as unknown as Node };

function lookup(table: Node, key: string): string | null {
  let cur: Node | string | undefined = table;
  for (const part of key.split(".")) {
    if (typeof cur !== "object" || cur === null || !Object.prototype.hasOwnProperty.call(cur, part)) return null;
    cur = cur[part];
  }
  return typeof cur === "string" ? cur : null;
}

/** ตัวแปลของหน้า (คีย์ใต้ buy.*) · ไม่มีคีย์ในภาษา ⇒ ไทย ⇒ ข้อความว่าง (ไม่แสดงคีย์ดิบ) */
export function tbT(locale: TbLocale): TbT {
  return (key, vars) => {
    const raw = lookup(TABLES[locale], `buy.${key}`) ?? lookup(TABLES.th, `buy.${key}`) ?? "";
    return vars ? raw.replace(/\{(\w+)\}/g, (m, n: string) => (n in vars ? String(vars[n]) : m)) : raw;
  };
}

const TH_MS = 7 * 3_600_000;
/** "YYYY-MM-DD" วันไทยของเวลา ISO */
export const ymdTh = (iso: string | Date): string => new Date(new Date(iso).getTime() + TH_MS).toISOString().slice(0, 10);
/** "HH:mm" เวลาไทย */
export const hmTh = (iso: string): string => new Date(new Date(iso).getTime() + TH_MS).toISOString().slice(11, 16);
export const addDays = (ymd: string, n: number): string => new Date(Date.parse(`${ymd}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const weekday = (ymd: string): number => {
  const d = new Date(`${ymd}T00:00:00Z`).getUTCDay();
  return d === 0 ? 7 : d;
};
const cal = (locale: TbLocale, k: string): string => lookup(TABLES[locale], `cal.${k}`) ?? "";
/** ชื่อวันย่อ (จ. / Mon) */
export const wdName = (ymd: string, locale: TbLocale): string => cal(locale, `wd.${weekday(ymd)}`);
/** ชื่อเดือนย่อ */
export const monName = (ymd: string, locale: TbLocale): string => cal(locale, `mon.${Number(ymd.slice(5, 7))}`);
/** "ศ. 11 ธ.ค." / "Fri 11 Dec" */
export const dayText = (ymd: string, locale: TbLocale): string => `${wdName(ymd, locale)} ${Number(ymd.slice(8, 10))} ${monName(ymd, locale)}`;
/** "ศ. 11 ธ.ค. · 13:00" */
export const whenText = (iso: string, locale: TbLocale): string => `${dayText(ymdTh(iso), locale)} · ${hmTh(iso)}`;

/** เวลาสั้น: วันเดียวกับ now (วันไทย) ⇒ "14:05" · คนละวัน ⇒ "อ. 22 ธ.ค. · 14:05" */
export const timeText = (iso: string, now: string, locale: TbLocale): string => (ymdTh(iso) === ymdTh(now) ? hmTh(iso) : whenText(iso, locale));

type NamesResult = { ok: true; eventNameEn: string | null; types: { typeName: string; nameEn: string }[] } | { ok: false };
/** ชื่องาน/ประเภทตั๋วตามผล loadTicketNames (เรียกเฉพาะจออังกฤษ) · ไม่มีชื่ออังกฤษ/อ่านไม่ได้ ⇒ ชื่อไทยของร้าน */
export const nameIn = (n: NamesResult | null) => ({
  event: (name: string): string => (n?.ok && n.eventNameEn) || name,
  type: (name: string): string => (n?.ok && n.types.find((x) => x.typeName === name)?.nameEn) || name,
});

/** ฿350 (จำนวนเต็มบาท) / ฿350.50 — จัดรูปอย่างเดียว */
export const bahtShort = (satang: number): string => {
  const whole = satang % 100 === 0;
  return `฿${(satang / 100).toLocaleString("en-US", { minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: 2 })}`;
};
/** ฿900.00 — จัดรูปอย่างเดียว */
export const bahtFull = (satang: number): string => `฿${(satang / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
