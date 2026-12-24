// ชิปกำหนดส่ง — กติกาเดียวกับ dueBadgeFrom ของเว็บ (src/components/kanban/Card.tsx) · รูปวันที่ตามแบบ Board.png
import { addDays, dayOfIso, dayOfMs, hhmm, shortDate, type CalLang } from "@/src/lib/cal-date";
import { kbTranslate } from "./strings";

const plainTime = (iso: string) => {
  const h = hhmm(iso);
  return h === "23:59" ? "" : ` ${h}`; // 23:59 = ตั้งแค่วัน ไม่ได้ตั้งเวลา
};
/** กำหนดส่งแบบเต็มบนจอการ์ด: "วันนี้ 18:00" · "พฤ. 26 ธ.ค. 12:00" */
export function dueText(dueAt: string, now: number, lang: CalLang): string {
  const day = dayOfIso(dueAt);
  const today = dayOfMs(now);
  return `${day === today ? kbTranslate(lang, "today") : day === addDays(today, 1) ? kbTranslate(lang, "tomorrow") : shortDate(day, lang)}${plainTime(dueAt)}`;
}
/** เวลาของความเห็น: "วันนี้ 09:40" · "เมื่อวาน 15:20" · "21 ธ.ค. 15:20" */
export function whenText(iso: string, now: number, lang: CalLang, withTime = true): string {
  const day = dayOfIso(iso);
  if (!day) return "";
  const today = dayOfMs(now);
  const full = shortDate(day, lang);
  const d = day === today ? kbTranslate(lang, "today") : day === addDays(today, -1) ? kbTranslate(lang, "yesterday") : full.slice(full.indexOf(" ") + 1);
  return withTime ? `${d} ${hhmm(iso)}` : d;
}

export type DueChip = { text: string; tone: "plain" | "late" | "done" };

export function dueChip(dueAt: string | null, completedAt: string | null, now: number, lang: CalLang): DueChip | null {
  const t = (k: Parameters<typeof kbTranslate>[1], v?: Record<string, string | number>) => kbTranslate(lang, k, v);
  if (completedAt) {
    const d = shortDate(dayOfIso(completedAt), lang);
    return { text: t("done", { d: d.slice(d.indexOf(" ") + 1) }), tone: "done" }; // "ส. 22 ธ.ค." → "22 ธ.ค."
  }
  const at = dueAt ? Date.parse(dueAt) : NaN;
  if (!Number.isFinite(at)) return null;
  if (at < now) {
    const hours = Math.floor((now - at) / 3_600_000);
    return { text: hours < 24 ? t("lateHours", { n: Math.max(1, hours) }) : t("lateDays", { n: Math.floor(hours / 24) }), tone: "late" };
  }
  const day = dayOfMs(at);
  const today = dayOfMs(now);
  if (day === today) {
    const h = hhmm(dueAt);
    return { text: h === "23:59" ? t("today") : `${t("today")} ${h}`, tone: "plain" };
  }
  return { text: day === addDays(today, 1) ? t("tomorrow") : shortDate(day, lang), tone: "plain" };
}

const DEFAULT_MIN = 18 * 60;
/** 23:59 = ตั้งแค่วัน */
const DAY_ONLY = 23 * 60 + 59;
const minuteOf = (iso: string) => {
  const [h, m] = hhmm(iso).split(":").map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
};
/** แผ่นกำหนดส่ง = ค่าบนการ์ดตอนนี้ + ช่องที่ผู้ใช้แตะแล้ว (`pick`) · ค่าที่แอปเลือกให้เองต้องไม่เลยกำหนดทันทีที่บันทึก
 *  `changed` false = ไม่ได้แก้อะไร ไม่ต้องส่ง */
export function dueDraft(cur: string | null, pick: { day?: string; min?: number }, now: number): { day: string; min: number; changed: boolean } {
  const today = dayOfMs(now);
  const nowMin = minuteOf(new Date(now).toISOString());
  const day0 = cur ? dayOfIso(cur) : nowMin < DEFAULT_MIN ? today : addDays(today, 1);
  const min0 = cur ? minuteOf(cur) : DEFAULT_MIN;
  const day = pick.day ?? day0;
  const passed = day === today && min0 <= nowMin && (!cur || day !== day0);
  const min = pick.min ?? (passed ? DAY_ONLY : min0);
  return { day, min, changed: !cur || day !== day0 || min !== min0 };
}
