// ตัวช่วยแสดงผลของจอพอร์ทัลมือถือ (RUN TRIPS A2.1 รอบ b) — บริสุทธิ์ · ใช้ได้ทั้งเซิร์ฟเวอร์และลูกข่าย
// 🔴 จอไม่คำนวณเงิน: ที่นี่ "จัดรูปแบบ" ตัวเลขที่บริการส่งมาเท่านั้น (ตัวช่วยเงินเดิมของแอป formatBaht) — ไม่บวก/ลบ/คูณ/หารยอดเงินใด ๆ
// วันที่ของรอบ (localDate "YYYY-MM-DD") เป็นวันตามเขตเวลาร้านอยู่แล้ว ⇒ จัดรูปแบบด้วย UTC (ไม่เลื่อนวัน) · เวลาหมดอายุ (ISO) แสดงตามเวลาไทย
import { formatBaht } from "@/lib/ui/money";

/** ยอดเงิน (สตางค์จำนวนเต็มจากบริการ) ⇒ "฿3,500" · ไม่ใช่จำนวนเต็ม/ไม่มี ⇒ "—" (ไม่แสดง 0 แทน) */
export function baht(v: number | null | undefined, decimals = false): string {
  // มีเศษสตางค์ ⇒ ทศนิยมสองตำแหน่งเสมอ (฿5,617.50 ไม่ใช่ ฿5,617.5)
  return typeof v === "number" && Number.isSafeInteger(v) ? formatBaht(v, { decimals: decimals || v % 100 !== 0 }) : "—";
}
/** มีตัวเลขเงินจริงจากบริการไหม */
export const hasMoney = (v: number | null | undefined): v is number => typeof v === "number" && Number.isSafeInteger(v);

/** อัตราคอมฯ จาก basis point (1,500 ⇒ "15%") — เปอร์เซ็นต์ ไม่ใช่ยอดเงิน */
export function pctOfBp(bp: number | null | undefined, locale: string): string {
  if (typeof bp !== "number" || !Number.isFinite(bp)) return "";
  return new Intl.NumberFormat(locale === "en" ? "en-GB" : "th-TH", { style: "percent", maximumFractionDigits: 2 }).format(bp / 10_000);
}

const YMD_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
export const isYmd = (v: unknown): v is string => typeof v === "string" && YMD_RE.test(v) && ymdDate(v).toISOString().slice(0, 10) === v;
const ymdDate = (v: string): Date => {
  const m = YMD_RE.exec(v);
  return m ? new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))) : new Date(Number.NaN);
};
/** วันที่ + n วัน (ปฏิทิน) */
export function addDays(ymd: string, n: number): string {
  const d = ymdDate(ymd);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
/** เขตเวลาเริ่มต้นเมื่อบริการยังไม่ส่ง tz (หน้าแรก/ลิงก์) — หน้าที่ได้ tz ของร้าน (portalAvailability) ส่ง tz มาเสมอ */
export const DEFAULT_TZ = "Asia/Bangkok";
const tzOk = (tz: string | undefined): string => {
  if (!tz) return DEFAULT_TZ;
  try {
    new Intl.DateTimeFormat("en-CA", { timeZone: tz });
    return tz;
  } catch {
    return DEFAULT_TZ;
  }
};
/** วันนี้ตามเขตเวลาของร้าน (tz จากบริการ) */
export function todayYmd(now: Date = new Date(), tz?: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: tzOk(tz), year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}
const loc = (locale: string) => (locale === "en" ? "en-GB" : "th-TH");
/** ชื่อวันย่อภาษาไทยแบบปฏิทิน (Intl th-TH "short" ให้ชื่อเต็มในบางรุ่นของ ICU) */
const TH_WD = ["อา.", "จ.", "อ.", "พ.", "พฤ.", "ศ.", "ส."];
/** ส่วนของวันสำหรับแถบเลือกวัน: { wd: "ส.", d: "14", mon: "พ.ย." } */
export function dayParts(ymd: string, locale: string): { wd: string; d: string; mon: string } {
  const d = ymdDate(ymd);
  return {
    wd: locale === "en" ? new Intl.DateTimeFormat("en-GB", { weekday: "short", timeZone: "UTC" }).format(d) : TH_WD[d.getUTCDay()],
    d: String(d.getUTCDate()),
    mon: new Intl.DateTimeFormat(loc(locale), { month: "short", timeZone: "UTC" }).format(d),
  };
}
/** "ส. 14 พ.ย." / "Sat 14 Nov" */
export function dateShort(ymd: string, locale: string): string {
  if (!isYmd(ymd)) return ymd;
  const p = dayParts(ymd, locale);
  return `${p.wd} ${p.d} ${p.mon}`;
}
/** "14 พ.ย." / "14 Nov" */
export function dayMonth(ymd: string, locale: string): string {
  if (!isYmd(ymd)) return ymd;
  const p = dayParts(ymd, locale);
  return `${p.d} ${p.mon}`;
}
/** เวลา "18:00" ของเวลา ISO ตามเขตเวลาของร้าน */
export function timeOf(iso: string, tz?: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat("en-GB", { timeZone: tzOk(tz), hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(d);
}
/** วันของเวลา ISO ตามเขตเวลาของร้าน */
export function ymdOfIso(iso: string, tz?: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : todayYmd(d, tz);
}
/** ชุดตัวเลขในการ์ดเดียวกันใช้รูปเดียว: มีตัวใดมีเศษสตางค์ ⇒ ทุกตัวแสดงทศนิยมสองตำแหน่ง (จัดรูปแบบเท่านั้น) */
export function needsDecimals(vals: readonly (number | null | undefined)[]): boolean {
  return vals.some((v) => typeof v === "number" && Number.isSafeInteger(v) && v % 100 !== 0);
}

/** ชื่อทริปสองภาษาจากบริการ */
export type TripText = { th: string; en: string };
/** "ชื่อทริป · ส. 14 พ.ย. 08:00" (ข้อมูลของรอบจากบริการ · เวลาเป็นเวลาร้าน) — ใช้ได้ทั้ง server/client */
export function tripLine(x: { title: TripText | null; localDate: string | null; startTime: string | null }, locale: string): string {
  const name = x.title ? (locale === "en" && x.title.en ? x.title.en : x.title.th || x.title.en) : "";
  const when = x.localDate ? `${dateShort(x.localDate, locale)}${x.startTime ? ` ${x.startTime}` : ""}` : "";
  return [name, when].filter(Boolean).join(" · ");
}
