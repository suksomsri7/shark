// ชิปกำหนดส่ง — กติกาเดียวกับ dueBadgeFrom ของเว็บ (src/components/kanban/Card.tsx) · รูปวันที่ตามแบบ Board.png
import { addDays, dayOfIso, dayOfMs, hhmm, shortDate, type CalLang } from "@/src/lib/cal-date";
import { kbTranslate } from "./strings";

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
