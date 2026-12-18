// ─────────────────────────────────────────────────────────────
// components/ticket/fmt.ts — ตัวช่วยแสดงวันเวลา/ตัวเลขของจอตั๋วฝั่งร้าน (K1.2 b1a)
// 🔴 เวลาแสดงตามเวลาไทยเสมอ (Asia/Bangkok) · th = ปฏิทินพุทธ (Intl th-TH) · en = en-GB
// 🔴 ไม่คิดเลขเงิน — ยอดเงินรับเป็นสตางค์จาก VM/ผลบริการแล้วจัดรูปอย่างเดียว
// ─────────────────────────────────────────────────────────────
import type { loadTicketEventVM, loadTicketListVM, listSessionOrders } from "@/lib/modules/ticket/screens";

type OkOf<T> = T extends { ok: true } ? T : never;
export type ListVM = OkOf<Awaited<ReturnType<typeof loadTicketListVM>>>;
export type EventVM = OkOf<Awaited<ReturnType<typeof loadTicketEventVM>>>;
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
export type OrdersVM = OkOf<Awaited<ReturnType<typeof listSessionOrders>>>;
export type OrderRow = OrdersVM["rows"][number];
/** ผลล้มกลางของตัวห่อ/ตัวอ่าน */
export type Fail = { ok: false; code: string; reason?: string; details?: Record<string, unknown> };
export const isFail = (v: unknown): v is Fail => typeof v === "object" && v !== null && (v as { ok?: unknown }).ok === false;

export const GROUPS = ["WEB", "COUNTER", "AGENT_PORTAL", "OTA"] as const;
const TZ = "Asia/Bangkok";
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
/** วันที่แบบ "ศ. 11 ธ.ค. 2569" / "Fri 11 Dec 2026" จาก YYYY-MM-DD */
export function dayLabel(ymd: string, locale: string, o: { weekday?: boolean; year?: boolean } = {}) {
  const d = new Date(`${ymd}T05:00:00Z`);
  return new Intl.DateTimeFormat(tag(locale), { timeZone: TZ, day: "numeric", month: "short", ...(o.weekday === false ? {} : { weekday: "short" }), ...(o.year === false ? {} : { year: "numeric" }) }).format(d);
}
/** วันเวลาเต็มของ ISO */
export const dateTimeLabel = (iso: string, locale: string) => `${dayLabel(ymdOf(iso), locale)} ${hm(iso)}`;
/** ค่าของ <input type="datetime-local"> (เวลาไทย) จาก ISO */
export const toLocalInput = (iso: string | null | undefined) => (iso ? new Date(new Date(iso).getTime() + TH_MS).toISOString().slice(0, 16) : "");
/** ISO (UTC) จากค่า <input type="datetime-local"> ที่เป็นเวลาไทย · ว่าง/ผิด ⇒ null */
export function fromLocalInput(v: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v)) return null;
  const t = Date.parse(`${v}:00+07:00`);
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
