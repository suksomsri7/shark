// "เตือนก่อน" และ "ทำซ้ำ" ของแผ่นกำหนดส่ง (K7g) — ล้วน ไม่แตะ React/เครือข่าย (ข้อสอบ: apps/mobile/qc/kanban-k7g-logic.mjs)
//   🔴 คำบอก "ครั้งถัดไป" ต้องตรงกับที่เซิร์ฟเวอร์ทำจริง ไม่ใช่ความหมายทั่วไปของงานซ้ำ:
//     ทำซ้ำ = ทุกวันราวตีสาม (cron 20:00 UTC · vercel.json) `recurrence.ts` sweepRecurringCards ดูว่า "วันนี้" ตรงกฎไหม นับจากกำหนดส่งของใบนี้ ⇒ สร้างการ์ดใบใหม่ส่งวันนั้นเวลาเดิม · ไม่ดูว่าใบเดิมเสร็จหรือยัง
//     เตือน = ทุกต้นชั่วโมง (cron "0 * * * *") `reminders.ts` sweepDueSoonReminders · กวาดเฉพาะการ์ดที่จะถึงกำหนดใน 2 วัน ⇒ ตั้งไว้นานกว่านั้นก็เตือนได้เร็วสุด 2 วันก่อน
import { dateNum, dayStartMs, minuteText, shortDate, wdShortOf, weekdayOf, type CalLang } from "@/src/lib/cal-date";
import { kbTranslate, type KbKey } from "./strings";

const HOUR = 3_600_000;
const DAY = 86_400_000;
const BKK = 7 * HOUR;

// ───────── เตือนก่อน ─────────
/** นาทีก่อนกำหนด · null = ไม่เตือน — ชุดเดียวกับหน้าเว็บ ยกเว้น 1 สัปดาห์ (เซิร์ฟเวอร์รับแต่ส่งช้ากว่าที่ตั้ง 5 วัน) */
export const REMIND: readonly (number | null)[] = [null, 0, 60, 1440, 2880];
/** ช่วงที่เซิร์ฟเวอร์กวาด (reminders.ts DUE_SOON_SCAN_MINUTES) */
export const REMIND_REACH = 2880;
/** ตัวเลือกที่แสดง: ค่าของการ์ดที่ไม่อยู่ในชุด = อยู่ในรายการด้วย ไม่ปัดทิ้ง */
export const remindOptions = (cur: number | null): (number | null)[] => (REMIND.includes(cur) ? [...REMIND] : [...REMIND, cur]);

type T = (k: KbKey, v?: Record<string, string | number>) => string;
const tOf = (lang: CalLang): T => (k, v) => kbTranslate(lang, k, v);
/** "1 ชั่วโมง" · "2 วัน" · "1 วัน 12 ชั่วโมง" · 0 = "ตรงเวลา" · null = "ไม่เตือน" */
export function remindText(min: number | null, lang: CalLang): string {
  const t = tOf(lang);
  if (min === null) return t("remindNone");
  if (min <= 0) return t("remindOnTime");
  if (min % 10_080 === 0) return t(min === 10_080 ? "span1Week" : "spanWeeks", { n: min / 10_080 });
  const parts: [number, KbKey, KbKey][] = [[Math.floor(min / 1440), "span1Day", "spanDays"], [Math.floor((min % 1440) / 60), "span1Hour", "spanHours"], [min % 60, "span1Min", "spanMins"]];
  return parts.flatMap(([n, one, many]) => (n ? [t(n === 1 ? one : many, { n })] : [])).join(" ");
}
/** บนจอการ์ด: "เตือน 1 ชั่วโมงก่อน" */
export const remindSay = (min: number, lang: CalLang): string => (min <= 0 ? tOf(lang)("remindSayOnTime") : tOf(lang)("remindSay", { x: remindText(min, lang) }));

/** รอบแรกที่เซิร์ฟเวอร์จะส่ง · `now` เลยเวลานั้นแล้ว = `past` (ยังไม่เคยเตือน = ออกรอบต้นชั่วโมงถัดไป) */
export function remindAt(dueMs: number, min: number, now: number): { at: number; past: boolean } {
  const at = Math.ceil((dueMs - Math.min(min, REMIND_REACH) * 60_000) / HOUR) * HOUR;
  return { at, past: at <= now };
}

// ───────── ทำซ้ำ ─────────
/** ลำดับสัปดาห์ของเซิร์ฟเวอร์ (จันทร์ก่อน) */
const WEEK = ["MO", "TU", "WE", "TH", "FR", "SA", "SU"] as const;
/** รหัสวันตาม 0 = อาทิตย์ */
export const DAY_CODE = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"] as const;
export type Rule = { freq: "DAILY" | "WEEKLY" | "MONTHLY"; every: number; days: string[]; date: number };
/** กติกาเดียวกับ parseRecurrenceRule ของเซิร์ฟเวอร์ · รูปที่ไม่รู้จัก = null */
export function readRule(rule: string): Rule | null {
  const map: Record<string, string> = {};
  for (const p of rule.split(";").map((x) => x.trim()).filter(Boolean)) {
    const eq = p.indexOf("=");
    if (eq < 0) return null;
    map[p.slice(0, eq).trim().toUpperCase()] = p.slice(eq + 1).trim();
  }
  const every = map.INTERVAL === undefined ? 1 : Number(map.INTERVAL);
  if (!Number.isInteger(every) || every < 1) return null;
  if (map.FREQ === "DAILY") return { freq: "DAILY", every, days: [], date: 0 };
  if (map.FREQ === "WEEKLY") {
    const days = (map.BYDAY ?? "").split(",").map((d) => d.trim().toUpperCase()).filter(Boolean);
    return days.length && days.every((d) => (WEEK as readonly string[]).includes(d)) ? { freq: "WEEKLY", every, days: WEEK.filter((d) => days.includes(d)), date: 0 } : null;
  }
  const date = Number(map.BYMONTHDAY);
  return map.FREQ === "MONTHLY" && map.BYMONTHDAY && Number.isInteger(date) && date >= 1 && date <= 31 ? { freq: "MONTHLY", every, days: [], date } : null;
}
/** ลำดับช่องเดียวกับที่หน้าเว็บเขียน (INTERVAL ก่อน BYDAY) — เว็บจับรูปตามลำดับนี้ */
const writeRule = (r: Rule): string => [`FREQ=${r.freq}`, r.every > 1 ? `INTERVAL=${r.every}` : "", r.freq === "WEEKLY" ? `BYDAY=${WEEK.filter((d) => r.days.includes(d)).join(",")}` : r.freq === "MONTHLY" ? `BYMONTHDAY=${r.date}` : ""].filter(Boolean).join(";");

export const KINDS = ["none", "daily", "weekly", "biweekly", "monthly"] as const;
export type RepeatKind = (typeof KINDS)[number];
/** ที่ผู้ใช้แตะในแผ่น · `days` ไม่มี = วันของกำหนดส่ง */
export type RepeatPick = { kind: RepeatKind; days?: string[] };
/** แผ่นกำหนดส่ง = กฎบนการ์ด + ที่ผู้ใช้แตะ + วันส่งที่เลือกอยู่ (`day`) · `kept` = กฎเดิมที่ไม่ตรงตัวเลือกใด (ยังใช้ต่อจนกว่าจะเลือกอันอื่น) */
export function repeatDraft(cur: string | null, pick: RepeatPick | null, day: string): { kind: RepeatKind | "kept"; days: string[]; rule: string | null; changed: boolean } {
  const was = cur === null ? null : readRule(cur);
  const own = DAY_CODE[weekdayOf(day)];
  if (!pick) {
    const kind = cur === null ? "none" : !was ? "kept" : was.freq === "WEEKLY" && was.every <= 2 ? (was.every === 1 ? "weekly" : "biweekly") : was.every > 1 ? "kept" : was.freq === "DAILY" ? "daily" : was.date === dateNum(day) ? "monthly" : "kept";
    return { kind, days: was?.days ?? [], rule: cur, changed: false };
  }
  const { kind } = pick;
  if (kind === "none") return { kind, days: [], rule: null, changed: cur !== null };
  const days = pick.days?.length ? pick.days : was?.freq === "WEEKLY" ? was.days : [own];
  const rule = writeRule(kind === "daily" ? { freq: "DAILY", every: 1, days: [], date: 0 } : kind === "monthly" ? { freq: "MONTHLY", every: 1, days: [], date: dateNum(day) } : { freq: "WEEKLY", every: kind === "weekly" ? 1 : 2, days, date: 0 });
  return { kind, days, rule, changed: !was || writeRule(was) !== rule };
}
/** แตะวันในสัปดาห์: เลือก/เอาออก · วันสุดท้ายเอาออกไม่ได้ (เซิร์ฟเวอร์ต้องการอย่างน้อยหนึ่งวัน) */
export const flipDay = (days: readonly string[], d: string): string[] => (days.includes(d) ? (days.length > 1 ? days.filter((x) => x !== d) : [...days]) : WEEK.filter((x) => x === d || days.includes(x)));

/** "ทุกวัน" · "ทุกวันจันทร์" · "ทุกวัน จ. พ. ศ." · "ทุก 2 สัปดาห์ วันจันทร์" · "ทุกเดือน วันที่ 15" */
export function repeatText(rule: string | null, lang: CalLang): string {
  const t = tOf(lang);
  if (rule === null) return t("repeatNone");
  const r = readRule(rule);
  if (!r) return t("repeatOther");
  if (r.freq === "DAILY") return r.every === 1 ? t("repeatDaily") : t("repeatDays", { n: r.every });
  if (r.freq === "MONTHLY") return r.every === 1 ? t("repeatMonthly", { d: r.date }) : t("repeatMonths", { n: r.every, d: r.date });
  if (r.every === 1 && r.days.length === 7) return t("repeatDaily");
  const at = (d: string) => DAY_CODE.indexOf(d as (typeof DAY_CODE)[number]);
  const one = r.days.length === 1;
  const x = one ? t(`rbDay${at(r.days[0]!)}` as KbKey) : r.days.map((d) => `${wdShortOf(at(d), lang)}${lang === "th" ? "." : ""}`).join(" ");
  return r.every === 1 ? t(one ? "repeatWeekly" : "repeatWeeklyMany", { x }) : t(one ? "repeatWeeks" : "repeatWeeksMany", { n: r.every, x });
}

/** เวลาที่ cron รายวันของเซิร์ฟเวอร์ทำงาน (20:00 UTC = 03:00 ไทย) */
const RUN_AT = 3 * HOUR;
/** ค้นไกลสุด (ทุก 12 เดือนขึ้นไปก็ยังเจอ) */
const LOOK = 3700;
/** วันไทยที่เซิร์ฟเวอร์จะสร้างใบถัดไป (= วันส่งของใบนั้น) · กติกาเดียวกับ matchesRule: นับจากกำหนดส่งของใบนี้ และต้องหลังวันนั้น · วันนี้ยังได้ถ้ายังไม่ถึงรอบตีสาม · null = กฎที่อ่านไม่ออก */
export function nextRepeat(rule: string, dueMs: number, now: number): string | null {
  const r = readRule(rule);
  if (!r) return null;
  const at = (i: number) => { const d = new Date(i * DAY); return { y: d.getUTCFullYear(), m: d.getUTCMonth(), d: d.getUTCDate(), w: (d.getUTCDay() + 6) % 7 }; };
  const due = Math.floor((dueMs + BKK) / DAY);
  const a = at(due);
  const today = Math.floor((now + BKK) / DAY);
  const from = Math.max(due + 1, now + BKK - today * DAY < RUN_AT ? today : today + 1);
  for (let i = from; i < from + LOOK; i++) {
    const c = at(i);
    const hit =
      r.freq === "DAILY" ? (i - due) % r.every === 0
      : r.freq === "WEEKLY" ? ((i - c.w - (due - a.w)) / 7) % r.every === 0 && r.days.includes(WEEK[c.w]!)
      : ((c.y - a.y) * 12 + c.m - a.m) % r.every === 0 && c.d === Math.min(r.date, new Date(Date.UTC(c.y, c.m + 1, 0)).getUTCDate());
    if (hit) return `${c.y}-${String(c.m + 1).padStart(2, "0")}-${String(c.d).padStart(2, "0")}`;
  }
  return null;
}

// ───────── คำอธิบายใต้แถว ─────────
const dayNo = (ms: number): number => Math.floor((ms + BKK) / DAY);
const dayTime = (ms: number, lang: CalLang): string => {
  const d = new Date(ms + BKK);
  return `${shortDate(d.toISOString().slice(0, 10), lang)} ${minuteText(d.getUTCHours() * 60 + d.getUTCMinutes())}`;
};
/** ที่เซิร์ฟเวอร์บอกเรื่องการเตือนของการ์ดใบนี้ */
export type Told = { /** `reminderSentAt`: เตือนกำหนดส่งนี้ไปเมื่อไร · null = ยัง · undefined = เซิร์ฟเวอร์รุ่นก่อน K3s ไม่บอก */ reminded?: string | null; /** "เตือนก่อน" ที่เซิร์ฟเวอร์เก็บอยู่ */ min?: number | null; /** ใบที่เกิดจากงานซ้ำ */ born?: boolean };
/** 🔴 เซิร์ฟเวอร์เตือนครั้งเดียวต่อกำหนดส่ง (`reminders.ts` กรอง reminderSentAt null · `cards.ts` ล้างเฉพาะเมื่อวันเปลี่ยน)
 *  รุ่นที่บอก `reminded`: เตือนแล้ว = บอกว่าเตือนไปแล้วเมื่อไร · ยัง = บอกเวลาตรง ๆ เว้นแต่เวลาเตือนที่เก็บอยู่เพิ่งผ่านไป (จออ่านไว้ก่อนรอบนั้น อาจเพิ่งส่ง) = มีเงื่อนไข
 *  รุ่นที่ไม่บอก: บอกเวลาแบบไม่มีเงื่อนไขได้เฉพาะเมื่อแน่ใจว่ายังไม่เคยเตือน: วันส่งถูกเลื่อนในแผ่นนี้ (เริ่มรอบใหม่) หรือเหลือเกินช่วงที่ตัวกวาดมองเห็น (2 วัน)
 *  `savedDue` = กำหนดส่งที่เซิร์ฟเวอร์เก็บอยู่ · เทียบเป็นนาที (แผ่นปัดวินาทีทิ้ง) */
export function remindNote(dueMs: number, min: number | null, now: number, done: boolean, lang: CalLang, savedDue: number | null = null, told: Told = {}): string | null {
  const t = tOf(lang);
  if (min === null) return null;
  if (done) return t("remindDone");
  const moved = savedDue === null || Math.floor(savedDue / 60_000) !== Math.floor(dueMs / 60_000);
  if (!moved && told.reminded) return t("remindWent", { d: dayTime(Date.parse(told.reminded), lang) });
  const { at, past } = remindAt(dueMs, min, now);
  const reach = min > REMIND_REACH ? t("remindReach") : "";
  // ใบที่เกิดจากงานซ้ำและเลยเวลาเตือนตั้งแต่เกิด รอเวลาของร้าน ไม่ใช่รอบถัดไป — แอปไม่รู้เวลาเปิดร้าน
  //   คนแก้เวลา/การเตือนในวันเดิม = รอบถัดไป เว้นแต่แก้กลับเป็นค่าตอนเกิด (ตัวกวาดกลับไปรอเวลาร้าน) ซึ่งแอปไม่รู้ว่าค่าตอนเกิดคืออะไร ⇒ คำเดียวกัน ไม่สัญญาเวลา
  //   วันเดิม = กำหนดส่งที่เก็บอยู่เป็นวันนั้น หรือวันนี้ (เลื่อนไปวันอื่น/เอาออกแล้วตั้งกลับ — แอปไม่รู้ว่าใบนี้เกิดวันไหน ตัวกวาดกลับไปรอเวลาร้านเมื่อตรงกับวันเกิด)
  //   เลยกำหนดส่งแล้ว: ใบเตือนออกไปแล้วหรือไม่ออกเลย (ส่งก่อนร้านเปิด) ⇒ ไม่พูดถึงใบเตือน · เลื่อนไปวันอื่น = การ์ดธรรมดา
  if (told.reminded !== undefined && told.born && past && (dayNo(dueMs) === dayNo(now) || (savedDue !== null && dayNo(savedDue) === dayNo(dueMs))) && bornLate(dueMs, min)) return dueMs <= now ? null : [t("remindBorn"), reach].filter(Boolean).join(" · ");
  const justPast = savedDue !== null && told.min != null && remindAt(savedDue, told.min, now).past;
  const sure = moved || dueMs - now > REMIND_REACH * 60_000 || (told.reminded === null && !justPast);
  const x = past ? t("remindNext", { d: dayTime(Math.floor(now / HOUR) * HOUR + HOUR, lang) }) : t("remindWhen", { d: dayTime(at, lang) });
  return [sure ? x : `${x} ${t("remindIf")}`, past && !sure ? t("remindAgain") : "", reach].filter(Boolean).join(" · ");
}
/** ใบที่ระบบสร้างเกิดตีสามของวันส่ง (`createRecurringChild` คัดลอกค่าเตือนมาด้วย) ⇒ เวลาเตือนที่อยู่ก่อนนั้นผ่านไปแล้วตั้งแต่เกิด */
export function bornLate(dueMs: number, min: number): boolean {
  return remindAt(dueMs, min, Math.floor((dueMs + BKK) / DAY) * DAY - BKK + RUN_AT).past;
}
/** ใบใหม่ของงานซ้ำจะเตือนเมื่อไร เมื่อเลยเวลาเตือนตั้งแต่เกิด · null = เตือนตามที่ตั้งได้
 *  รุ่นก่อน K3s = รอบต้นชั่วโมงถัดจากตอนเกิด (เช้ามืด) · K3s/K3t = เวลาของร้านในวันส่ง (เวลาเปิด → สิ้นสุดช่วงงดส่ง → 08:00) ส่งก่อนนั้นทั้งหมด = ไม่มีใบ
 *  🔴 ไม่บอกเป็นเวลาที่คำนวณเอง: แอปไม่รู้เวลาเปิดร้าน ช่วงงดส่ง และเขตเวลาของร้าน · แยกรุ่นด้วย `reminded` ที่เซิร์ฟเวอร์ส่งมากับการ์ด */
export const repeatLate = (dueMs: number, min: number, reminded: string | null | undefined, lang: CalLang): string | null => (bornLate(dueMs, min) ? tOf(lang)(reminded === undefined ? "repeatRemindDim" : "repeatRemindShop") : null);
export function repeatNote(rule: string | null, dueMs: number, now: number, lang: CalLang): string | null {
  const t = tOf(lang);
  const day = rule === null ? null : nextRepeat(rule, dueMs, now);
  if (!day) return null;
  const r = readRule(rule!)!;
  const time = minuteText(((dueMs + BKK) % DAY) / 60_000);
  const x = t("repeatNext", { d: shortDate(day, lang), time });
  return r.freq === "MONTHLY" && r.date > 28 ? `${x} · ${t("repeatShort", { d: r.date })}` : x;
}
/** กำหนดส่งที่เลือกอยู่ในแผ่น → ms */
export const dueMsOf = (day: string, min: number): number => dayStartMs(day) + min * 60_000;
