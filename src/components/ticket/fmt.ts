// ─────────────────────────────────────────────────────────────
// components/ticket/fmt.ts — ตัวช่วยแสดงวันเวลา/ตัวเลขของจอตั๋วฝั่งร้าน (K1.2 b1a)
// 🔴 เวลาแสดงตามเวลาไทยเสมอ (Asia/Bangkok) · th = ปฏิทินพุทธ (Intl th-TH) · en = en-GB
// 🔴 ไม่คิดเลขเงิน — ยอดเงินรับเป็นสตางค์จาก VM/ผลบริการแล้วจัดรูปอย่างเดียว
// ─────────────────────────────────────────────────────────────
import { useLocale, useTranslations } from "next-intl";
import type { loadTicketListVM } from "@/lib/modules/ticket/screens";
import type { EventVM, OrdersVM } from "./redact";
export type { EventVM, OrdersVM, OrderRow } from "./redact";

type OkOf<T> = T extends { ok: true } ? T : never;
export type ListVM = OkOf<Awaited<ReturnType<typeof loadTicketListVM>>>;
export type EventCard = ListVM["events"][number];
export type SessionRow = EventVM["sessions"][number];
export type DayRow = EventVM["days"][number];
export type TypeRow = EventVM["types"][number];
export type Perms = EventVM["perms"];
export type PanelVM = {
  typeRows: { ticketTypeId: string; quota: number; sold: number; held: number; left: number }[];
  groupRows: { group: string; quota: number | null; sold: number; held: number; left: number | null; hasRow: boolean; k11Suggest: number | null }[];
  leftForCounter: Record<string, number>;
  canEditTime: boolean;
  editTimeReason: string | null;
  canCancel: boolean;
  cancelReason: string | null;
  cancelledAt: string | null;
};
/** ผลล้มกลางของตัวห่อ/ตัวอ่าน */
export type Fail = { ok: false; code: string; reason?: string; details?: Record<string, unknown> };
export const isFail = (v: unknown): v is Fail => typeof v === "object" && v !== null && (v as { ok?: unknown }).ok === false;

export const GROUPS = ["WEB", "COUNTER", "AGENT_PORTAL", "OTA"] as const;
const TH_MS = 7 * 3_600_000;
const DAY_MS = 86_400_000;
const tag = (locale: string) => (locale === "th" ? "th-TH" : "en-GB");

/** "HH:mm" เวลาไทย */
export const hm = (iso: string | null | undefined) => (iso ? new Date(new Date(iso).getTime() + TH_MS).toISOString().slice(11, 16) : "");
/** "YYYY-MM-DD" วันไทยของเวลา */
export const ymdOf = (iso: string | Date) => new Date(new Date(iso).getTime() + TH_MS).toISOString().slice(0, 10);
export const todayYmd = (now = new Date()) => ymdOf(now);
export const addDays = (ymd: string, n: number) => new Date(Date.parse(`${ymd}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);
export const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / DAY_MS);
/** วันในสัปดาห์ของวันไทย (จันทร์ = 1 … อาทิตย์ = 7) */
export const isoWeekday = (ymd: string) => {
  const d = new Date(`${ymd}T00:00:00Z`).getUTCDay();
  return d === 0 ? 7 : d;
};
/** ชื่อวัน/เดือนของภาษาจอ (จาก ticket.json cal.*) — ไม่ใช้ Intl กับวันที่ เพราะ ICU ของ Node กับเบราว์เซอร์ให้ชื่อย่อต่างกัน (เสาร์ ≠ ส.) ⇒ hydration ไม่ตรง */
export type Cal = { th: boolean; wd: (n: number) => string; mon: (n: number) => string };
export function useCal(): Cal {
  const t = useTranslations("ticket.cal");
  const locale = useLocale();
  return { th: locale === "th", wd: (n) => t(`wd.${n}`), mon: (n) => t(`mon.${n}`) };
}
/** วันที่แบบ "ศ. 11 ธ.ค. 2569" / "Fri 11 Dec 2026" จาก YYYY-MM-DD */
export function dayLabel(ymd: string, cal: Cal, o: { weekday?: boolean; year?: boolean } = {}) {
  const [y, m, d] = ymd.split("-").map(Number);
  return [o.weekday === false ? null : cal.wd(isoWeekday(ymd)), String(d), cal.mon(m), o.year === false ? null : String(cal.th ? y + 543 : y)].filter(Boolean).join(" ");
}
/** วันเวลาเต็มของ ISO */
export const dateTimeLabel = (iso: string, cal: Cal) => `${dayLabel(ymdOf(iso), cal)} ${hm(iso)}`;
/** ค่าของ <input type="datetime-local"> (เวลาไทย) จาก ISO */
export const toLocalInput = (iso: string | null | undefined) => (iso ? new Date(new Date(iso).getTime() + TH_MS).toISOString().slice(0, 16) : "");
/** ISO (UTC) จากค่า <input type="datetime-local"> ที่เป็นเวลาไทย · ว่าง/ผิด ⇒ null */
export function fromLocalInput(v: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v)) return null;
  const t = Date.parse(`${v}:00+07:00`);
  return Number.isFinite(t) ? new Date(t).toISOString() : null;
}
/** K1.2 b1b ▸ วันสุดท้ายนับรวมของช่วงปลายเปิด (= วันไทยของ endsAt − 1 ms · แบบ validity.ts) */
export const lastDayOf = (endsIso: string) => ymdOf(new Date(Date.parse(endsIso) - 1));
/** K1.2 b1b ▸ ISO ของ 00:00 ไทยของวัน YYYY-MM-DD · ผิด ⇒ null */
export function thMidnightIso(ymd: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return null;
  const t = Date.parse(`${ymd}T00:00:00+07:00`);
  return Number.isFinite(t) ? new Date(t).toISOString() : null;
}
/** ตัวเลขจัดหลัก (1,210) */
export const n0 = (v: number, locale: string) => new Intl.NumberFormat(tag(locale)).format(v);
/** เงินบาทจากสตางค์ (฿771,450.00) — จัดรูปอย่างเดียว */
export const baht = (satang: number) => `฿${(satang / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
/** ราคาสตางค์ → ค่าในช่องกรอก "บาท" */
export const bahtInput = (satang: number) => String(satang / 100);
/** ค่าที่ผู้ใช้พิมพ์ (บาท) → สตางค์ (แปลงหน่วยของช่องกรอก ไม่ใช่การคิดยอด) · ผิด ⇒ null */
export function satangOfInput(v: string): number | null {
  const s = v.trim();
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  const [i, f = ""] = s.split(".");
  return Number(i) * 100 + Number((f + "00").slice(0, 2));
}
/** จำนวนเต็มไม่ติดลบจากช่องกรอก · ว่าง ⇒ null · ผิด ⇒ NaN */
export function intOrNull(v: string): number | null {
  const s = v.trim();
  if (s === "") return null;
  return /^\d+$/.test(s) ? Number(s) : Number.NaN;
}

/** ผลเมื่อเรียก action แล้วไม่ได้คำตอบ (เครือข่ายหลุด/หมดเวลา/เซิร์ฟเวอร์ throw) — ไม่รู้ว่าทำไปแล้วหรือยัง */
export const UNKNOWN_RESULT: Fail = { ok: false, code: "UNKNOWN_RESULT", reason: "UNKNOWN_RESULT" };
/** เรียก action แบบไม่ throw: ล้ม ⇒ UNKNOWN_RESULT (ห้ามให้หน้าพัง/เสีย requestId) */
export async function callSafe<T>(fn: () => Promise<T>): Promise<T | Fail> {
  try {
    return await fn();
  } catch {
    return UNKNOWN_RESULT;
  }
}

/** ชื่อผู้ซื้อที่บริการเติมเมื่อลูกค้าออนไลน์ไม่กรอกชื่อ (= PUBLIC_DEFAULT_NAME ใน sellable-impl · ค่าในฐานเป็นไทย ⇒ จอแปลตามภาษา · ชุดตรวจ k1.3b2c เทียบว่าตรงกัน) */
export const onlineBuyerDefault = "ผู้ซื้อออนไลน์";
