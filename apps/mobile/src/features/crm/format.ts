// จัดรูปเงิน/วันเวลาของ CRM — จัดรูปอย่างเดียว ไม่คำนวณยอด · เวลาไทย (src/lib/cal-date)
import { addDays, dayOfIso, dayOfMs, dayStartMs, hhmm, shortDate, yearLabel, type CalLang } from "@/src/lib/cal-date";
import type { DealCard } from "./model";
import { crmTranslate } from "./strings";
import type { Palette } from "@/src/theme/index";
import type { MemberLink, TierColor } from "./wire";

/** สตางค์ → "฿96,000" · มีเศษสตางค์ = แสดงครบสองหลัก */
export function money(satang: number): string {
  const s = Math.abs(Math.round(satang));
  const cents = s % 100;
  const whole = String((s - cents) / 100).replace(/\B(?=(\d{3})+$)/g, ",");
  return `${satang < 0 ? "-" : ""}฿${whole}${cents ? `.${String(cents).padStart(2, "0")}` : ""}`;
}

/** แถวสมาชิกบนจอลูกค้า: `head` = ระดับ · `held` = ต่อท้ายชื่อระดับ ห้ามถูกตัด · `parts` = บรรทัดล่างทีละชิ้น (แต้ม รหัส) ไม่พอบรรทัด = ชิ้นถัดไปขึ้นบรรทัดใหม่ ส่วนที่ไม่รู้ไม่อยู่ในนี้ */
export function memberText(m: MemberLink, lang: CalLang): { head: string; held: string; parts: { key: "points" | "code" | "gone"; text: string }[] } {
  if (m.missing) return { head: crmTranslate(lang, "memberLinked"), held: "", parts: [{ key: "gone", text: crmTranslate(lang, "memberGone") }] };
  const pts = m.points === null ? null : Math.round(m.points);
  const num = pts === null ? "" : `${pts < 0 ? "-" : ""}${String(Math.abs(pts)).replace(/\B(?=(\d{3})+$)/g, ",")}`;
  return {
    head: m.tierName ?? crmTranslate(lang, "memberNoTier"),
    held: m.status === "SUSPENDED" ? crmTranslate(lang, "memberHeld") : "",
    parts: [...(pts === null ? [] : [{ key: "points" as const, text: crmTranslate(lang, pts === 1 ? "memberPoint" : "memberPoints", { n: num }) }]), ...(m.memberCode ? [{ key: "code" as const, text: m.memberCode }] : [])],
  };
}
/** สีจุดของระดับจากตัวแปรธีม (คีย์ชุดเดียวกับจุดป้ายของบอร์ดงาน kanban/colors.ts) */
export function tierDot(c: Palette, color: TierColor | null): string | null {
  if (!color) return null;
  return { SLATE: c.iconDim, BLUE: c.navSys.QUEUE.fg, GREEN: c.navSys.CHAT.fg, AMBER: c.navSys.INVENTORY.fg, RED: c.status.fail, PURPLE: c.navSys.HR.fg }[color];
}

const hex = (x: string) => /^#[0-9a-f]{6}$/i.exec(x) && [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16));
/** ผสมสองสีของธีม (`n` = ส่วนของ `to`) · ไม่ใช่รหัสสีหกหลัก = ใช้ `from` */
export function blend(from: string, to: string, n: number): string {
  const [a, b] = [hex(from), hex(to)];
  return a && b ? `#${a.map((x, i) => Math.round(x + (b[i]! - x) * n).toString(16).padStart(2, "0")).join("")}` : from;
}
/** กล่องเตือนแดงที่มีข้อความยาว (ระยะรอลบ): ธีมมีแดงระดับเดียวซึ่งจางเกินสำหรับตัวหนังสือบนพื้นแดงอ่อน ⇒ ผสมกับสีตัวอักษร/พื้นของธีม */
export function alarm(c: Palette, on: string = c.bg.base): { bg: string; line: string; ink: string; btn: string } {
  const red = c.status.fail;
  return { bg: blend(on, red, c.isDark ? 0.18 : 0.12), line: blend(on, red, 0.32), ink: blend(red, c.text, c.isDark ? 0.35 : 0.5), btn: c.isDark ? blend(on, red, 0.32) : c.surface };
}

/** แถวตัวเลขของจอบริษัท: ช่องไฟระหว่างสองกล่อง · ขอบในซ้าย/ขวาของกล่อง (จอใช้ค่าเดียวกัน) */
export const KPI_GAP = 12;
export const KPI_PAD = 16;
const KPI_MAX = 26, KPI_MIN = 12;
/** ขนาดตัวเลขใหญ่ของสองกล่อง (ใช้ขนาดเดียวกัน) ให้ตัวยาวสุดพอหนึ่งบรรทัด — `adjustsFontSizeToFit` ไม่ทำงานบนเว็บ จึงคิดขนาดเริ่มเอง
 *  `row` = ความกว้างจริงของแถว · `scale` = ขนาดตัวอักษรของเครื่อง · วางข้างกันแล้วตัวที่เห็นเล็กกว่า 12 = `stack` (กล่องละแถว) — ตัวเลขเงินห้ามถูกตัด */
export function kpiFit(texts: readonly string[], row: number, scale = 1): { size: number; stack: boolean } {
  const em = Math.max(...texts.map((s) => [...s].reduce((n, x) => n + (x === "," || x === "." ? 0.3 : 0.63), 0)));
  const seen = (box: number) => Math.floor((box - KPI_PAD * 2) / em);
  const half = seen((row - KPI_GAP) / 2), stack = half < KPI_MIN;
  return { size: Math.max(1, Math.min(KPI_MAX, (stack ? seen(row) : half) / scale)), stack };
}

/** สิ่งที่พิมพ์ในช่องเงิน → "12,500.5" (ตัดตัวอื่นทิ้ง · ทศนิยมไม่เกิน 2) */
export function typedBaht(raw: string): string {
  const x = raw.replace(/[๐-๙]/g, (d) => String("๐๑๒๓๔๕๖๗๘๙".indexOf(d))).replace(/[^\d.]/g, "");
  const dot = x.indexOf(".");
  const whole = (dot < 0 ? x : x.slice(0, dot)).replace(/^0+(?=\d)/, "").slice(0, 11);
  const cents = dot < 0 ? "" : `.${x.slice(dot + 1).replace(/\./g, "").slice(0, 2)}`;
  return `${(whole || (cents ? "0" : "")).replace(/\B(?=(\d{3})+$)/g, ",")}${cents}`;
}
/** เพดานมูลค่าต่อดีลของเซิร์ฟเวอร์ (crm/deals-shared.ts DEAL_VALUE_MAX_SATANG) */
export const DEAL_MAX_SATANG = 2_000_000_000;
/** บาทที่พิมพ์ → สตางค์ (เปลี่ยนหน่วยอย่างเดียว) · ว่าง = null */
export function satangOf(typed: string): number | null {
  const x = typed.replace(/,/g, "");
  if (!x || x === ".") return null;
  const [whole = "0", cents = ""] = x.split(".");
  return Number(whole || 0) * 100 + Number(cents.padEnd(2, "0"));
}

/** "30 ธ.ค." · ปีอื่น = มีปีต่อท้าย · `full` = มีปีเสมอ */
export function dayText(day: string, now: number, lang: CalLang, full = false): string {
  const d = shortDate(day, lang);
  const short = d.slice(d.indexOf(" ") + 1);
  return full || day.slice(0, 4) !== dayOfMs(now).slice(0, 4) ? `${short} ${yearLabel(day.slice(0, 7), lang)}` : short;
}

/** "วันนี้ 14:00" · "พรุ่งนี้" · "ศ. 27 ธ.ค." */
export function whenText(iso: string, now: number, lang: CalLang, withTime = false): string {
  const day = dayOfIso(iso);
  if (!day) return "";
  const today = dayOfMs(now);
  const h = hhmm(iso);
  const time = h === "23:59" || h === "00:00" ? "" : ` ${h}`; // ตั้งแค่วัน ไม่ได้ตั้งเวลา
  if (day === today) return `${crmTranslate(lang, "today")}${time}`;
  const d = day === addDays(today, 1) ? crmTranslate(lang, "tomorrow") : shortDate(day, lang);
  return withTime ? `${d}${time}` : d;
}

const DAY = 86_400_000;
/** เลยกำหนดแบบเดียวกับเซิร์ฟเวอร์: ก่อน 00:00 ของวันนี้ (เวลาไทย) · คืนจำนวนวัน · ไม่เลย = 0 */
export function lateDays(iso: string, now: number): number {
  const day = dayOfIso(iso);
  return day ? Math.max(0, Math.round((dayStartMs(dayOfMs(now)) - dayStartMs(day)) / DAY)) : 0;
}

/** ป้ายงานนัด: โทร/นัดพบ บอกชนิด · อย่างอื่น = "นัด …" */
const nextKey = (type: string | undefined) => (type === "CALL" ? "callOn" : type === "MEETING" ? "meetOn" : "nextOn") as "callOn" | "meetOn" | "nextOn";
export type DealChip = { text: string; tone: "plain" | "red" | "line" };
/** ชิปเดียวของการ์ด: นิ่ง > นัดที่เลย > นัดถัดไป > ยังไม่มีงานนัด · ดีลที่ปิดแล้ว = "ปิดเมื่อ …" (รู้วันปิด) */
export function dealChip(k: Pick<DealCard, "kind" | "stalledAt" | "nextAt" | "nextType" | "closedAt">, now: number, lang: CalLang, wide: boolean): DealChip | null {
  if (k.kind !== "OPEN") {
    const day = k.closedAt ? dayOfIso(k.closedAt) : null;
    return day ? { text: crmTranslate(lang, "closedOn", { when: dayText(day, now, lang) }), tone: "line" } : null;
  }
  if (k.stalledAt) {
    const n = Math.max(0, Math.floor((now - Date.parse(k.stalledAt)) / DAY)); // นับแบบเดียวกับเว็บ (crm/brief.ts)
    return { text: n > 0 ? crmTranslate(lang, "staleDays", { n }) : crmTranslate(lang, "stale"), tone: "red" };
  }
  if (!k.nextAt) return { text: crmTranslate(lang, "noNext"), tone: "line" };
  const late = lateDays(k.nextAt, now);
  if (late) return { text: crmTranslate(lang, "lateDays", { n: late }), tone: "red" };
  const when = whenText(k.nextAt, now, lang);
  return { text: wide ? when : crmTranslate(lang, nextKey(k.nextType), { when }), tone: "plain" };
}

/** "2 ชม. ที่แล้ว" · "เมื่อวาน" — เวลาที่ผ่านมา (จัดรูปอย่างเดียว) */
export function agoText(iso: string | null, now: number, lang: CalLang): string {
  const ms = iso ? now - Date.parse(iso) : NaN;
  if (!Number.isFinite(ms) || ms < 0) return "";
  const min = Math.floor(ms / 60_000);
  if (min < 1) return crmTranslate(lang, "agoNow");
  if (min < 60) return crmTranslate(lang, "agoMin", { n: min });
  const h = Math.floor(min / 60);
  if (h < 24) return crmTranslate(lang, "agoHour", { n: h });
  const d = Math.floor(h / 24);
  return d === 1 ? crmTranslate(lang, "yesterday") : crmTranslate(lang, "agoDay", { n: d });
}

/** ชิปเวลาของแถวงาน: เลยกำหนด = "เลย N วัน" (แดง) · มีเวลา = "14:00" · ตั้งแค่วัน = ไม่มีชิป */
export function taskChip(iso: string | null, now: number, lang: CalLang): { text: string; late: boolean } | null {
  if (!iso) return null;
  const late = lateDays(iso, now);
  if (late) return { text: crmTranslate(lang, "lateDays", { n: late }), late: true };
  const h = hhmm(iso);
  return h === "23:59" || h === "00:00" ? null : { text: h, late: false };
}
