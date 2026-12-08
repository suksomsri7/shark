// components/book/book-i18n.ts — ข้อความของหน้าจองสาธารณะ (ไทย + อังกฤษ) · RUN TRIPS W1.1a
// pure: อ่าน src/messages/{th,en}/book.json ตรง ๆ — หน้านี้เลือกภาษาจาก ?lang / Accept-Language (ไม่ใช่คุกกี้ภาษาของแอป) จึงไม่ผ่าน next-intl
import th from "@/messages/th/book.json";
import en from "@/messages/en/book.json";
import type { DateNames } from "@/components/trips/trips-shared";

export type BookT = (key: string, vars?: Record<string, string | number>) => string;

type Node = { [k: string]: Node | string };
const TABLES: Record<"th" | "en", Node> = { th, en };

function lookup(table: Node, key: string): string | null {
  let cur: Node | string | undefined = table;
  for (const part of key.split(".")) {
    if (typeof cur !== "object" || cur === null || !Object.prototype.hasOwnProperty.call(cur, part)) return null;
    cur = cur[part];
  }
  return typeof cur === "string" ? cur : null;
}

// TRIPS W1.5b ▸ หนี้มติรอบ 7 ข้อ 1: พหูพจน์แบบ ICU `{n, plural, =1 {1 seat} other {{n} seats}}` — เลือกแขนง `=ค่า` ก่อน แล้วหมวดของ Intl.PluralRules แล้ว other · `#` = ตัวเลข ◂
const PLURAL_RE = /\{(\w+),\s*plural,((?:\s*(?:=\d+|zero|one|two|few|many|other)\s*\{(?:[^{}]|\{\w+\})*\})+)\s*\}/g;
const ARM_RE = /(=\d+|zero|one|two|few|many|other)\s*\{((?:[^{}]|\{\w+\})*)\}/g;
const RULES: Record<"th" | "en", Intl.PluralRules> = { th: new Intl.PluralRules("th"), en: new Intl.PluralRules("en") };
/** แทนพหูพจน์ด้วยค่าตัวแปร (ไม่มีตัวแปร/ไม่ใช่ตัวเลข ⇒ คงข้อความเดิม) */
function pluralOf(raw: string, vars: Record<string, string | number>, rules: Intl.PluralRules): string {
  return raw.replace(PLURAL_RE, (m, name: string, body: string) => {
    const n = Number(vars[name]);
    if (!Object.prototype.hasOwnProperty.call(vars, name) || !Number.isFinite(n)) return m;
    const arms = new Map([...body.matchAll(ARM_RE)].map((x) => [x[1] ?? "", x[2] ?? ""] as const));
    return (arms.get(`=${n}`) ?? arms.get(rules.select(n)) ?? arms.get("other") ?? m).replace(/#/g, String(n));
  });
}

/** ตัวแปลของภาษานั้น — ภาษาที่ไม่รู้จัก ⇒ ไทย · แทน `{ชื่อ}` (+ พหูพจน์ ICU) · ไม่มีคีย์ ⇒ คืนคีย์ */
export function bookT(locale: unknown): BookT {
  const table = locale === "en" ? TABLES.en : TABLES.th;
  const rules = locale === "en" ? RULES.en : RULES.th;
  return (key, vars) => {
    const raw = lookup(table, String(key));
    if (raw === null) return String(key);
    if (!vars) return raw;
    return pluralOf(raw, vars, rules).replace(/\{(\w+)\}/g, (m, name: string) => (Object.prototype.hasOwnProperty.call(vars, name) ? String(vars[name]) : m));
  };
}

const RANGE7 = [0, 1, 2, 3, 4, 5, 6] as const;
const RANGE12 = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] as const;
const THAI_YEAR_OFFSET = 543;

/** ชื่อวัน/เดือนแบบย่อของ formatYmd (ไทย = พ.ศ. · อังกฤษ = ค.ศ.) */
export function bookDateNames(locale: unknown): DateNames {
  const t = bookT(locale);
  return { weekdays: RANGE7.map((i) => t(`weekday.${i}`)), months: RANGE12.map((i) => t(`month.${i}`)), yearOffset: locale === "en" ? 0 : THAI_YEAR_OFFSET };
}

/** หัวปฏิทิน "พฤศจิกายน 2569" / "November 2026" จาก YYYY-MM */
export function bookMonthTitle(month: string, locale: unknown): string {
  const m = /^(\d{4})-(\d{2})$/.exec(month);
  if (!m) return month;
  return `${bookT(locale)(`monthLong.${Number(m[2])}`)} ${Number(m[1]) + (locale === "en" ? 0 : THAI_YEAR_OFFSET)}`;
}

/** "+7" / "+5:30" / "-3" จากนาทีที่นำหน้า UTC */
export function bookGmtOffset(offsetMin: number): string {
  const total = Number.isFinite(offsetMin) ? Math.trunc(offsetMin) : 0;
  const abs = Math.abs(total);
  const h = Math.floor(abs / 60);
  const mm = abs % 60;
  return `${total < 0 ? "-" : "+"}${h}${mm ? `:${String(mm).padStart(2, "0")}` : ""}`;
}

/** TRIPS W1.5b ▸ ข้อความของตัวเกาะที่ว่างสด (ส่งเป็น prop — BookLive.tsx ไม่ import ไฟล์นี้ เพื่อไม่ให้ book.json ทั้งสองภาษาไปอยู่ใน JS ของลูกค้า) ◂ */
export function bookLiveText(locale: unknown): { updated: string; changed: string; refresh: string; alternatives: string; gone: Record<"FULL" | "CLOSED" | "NOT_RUNNING" | "PAST", string>; switched: string; was: Record<"FULL" | "CLOSED" | "NOT_RUNNING" | "PAST" | "CHANGED", string> } {
  const t = bookT(locale);
  // คีย์เขียนตรงตัว (ตัวตรวจคีย์ที่ไม่มีที่ใช้ของ w1.1 LG-2 หาแบบข้อความ)
  const gone = { FULL: t("live.gone.FULL"), CLOSED: t("live.gone.CLOSED"), NOT_RUNNING: t("live.gone.NOT_RUNNING"), PAST: t("live.gone.PAST") };
  const was = { FULL: t("live.was.FULL"), CLOSED: t("live.was.CLOSED"), NOT_RUNNING: t("live.was.NOT_RUNNING"), PAST: t("live.was.PAST"), CHANGED: t("live.was.CHANGED") };
  return { updated: t("live.updated"), changed: t("live.changed"), refresh: t("live.refresh"), alternatives: t("live.alternatives"), gone, switched: t("live.switched"), was };
}
