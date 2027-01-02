// ช่องข้อมูลเพิ่มเติมของการ์ด (K7g) — ชนิด ค่าที่แสดง และการตรวจก่อนส่ง · ล้วน ไม่แตะ React/เครือข่าย (ข้อสอบ: apps/mobile/qc/kanban-k7g-logic.mjs)
//   กติกาตาม src/lib/modules/kanban/fields.ts: 5 ชนิด · null = ล้างค่า · ค่าผิดชนิด = เซิร์ฟเวอร์ไม่รับ
import { dayOfIso, isoAt, shortDate, yearLabel, type CalLang } from "@/src/lib/cal-date";
import { kbTranslate, type KbKey } from "./strings";

export const FIELD_KINDS = ["TEXT", "NUMBER", "DATE", "SELECT", "CHECKBOX"] as const;
export type FieldKind = (typeof FIELD_KINDS)[number];
export type FieldOptions = { choices?: string[]; unit?: string; decimals?: number };
export type FieldValue = string | number | boolean | null;
/** `kind` null = ชนิดที่แอปรุ่นนี้ไม่รู้จัก ⇒ แสดง `display` ของเซิร์ฟเวอร์ แก้ไม่ได้ */
export type CardField = { id: string; name: string; kind: FieldKind | null; options: FieldOptions; value: FieldValue; display?: string; /** รุ่นของค่านี้ ส่งกลับเป็น `ifContentVersion` — สตริงทึบ · ไม่มี = เซิร์ฟเวอร์รุ่นก่อน (ห้ามส่ง) */ version?: string };
export const kindOf = (x: string): FieldKind | null => FIELD_KINDS.find((k) => k === x) ?? null;
/** รูปที่เซิร์ฟเวอร์เก็บใน options (Json) — ไม่ใช่ตามคาด = ไม่มี */
export function optionsOf(x: unknown): FieldOptions {
  const o = (x && typeof x === "object" ? x : {}) as Record<string, unknown>;
  return {
    ...(Array.isArray(o.choices) ? { choices: o.choices.filter((c): c is string => typeof c === "string") } : {}),
    ...(typeof o.unit === "string" && o.unit ? { unit: o.unit } : {}),
    ...(typeof o.decimals === "number" ? { decimals: o.decimals } : {}),
  };
}
export const KIND_KEY: Record<FieldKind, KbKey> = { TEXT: "kindTEXT", NUMBER: "kindNUMBER", DATE: "kindDATE", CHECKBOX: "kindCHECKBOX", SELECT: "kindSELECT" };

// ───────── เพดานของเซิร์ฟเวอร์ (fields.ts · limits.ts · api/ops/fields.ts) ─────────
export const FIELDS_MAX = 20;
export const FIELD_NAME_MAX = 60;
export const TEXT_MAX = 500;
export const UNIT_MAX = 20;
export const CHOICE_MAX = 60;
export const CHOICES_MAX = 50;
/** คอลัมน์ตัวเลข Decimal(18,4) = หน้าจุด 14 หลัก · เกิน 15 หลักรวม เลขในเครื่องเพี้ยน */
const DECIMALS_MAX = 4;
const DIGITS_MAX = 15;
const WHOLE_MAX = 14;

/** เหมือน formatNumber ของเซิร์ฟเวอร์ ⇒ แอปกับเว็บเห็นเลขเดียวกัน */
export function numberText(n: number, { unit, decimals }: FieldOptions): string {
  const fixed = Number(n.toFixed(decimals ?? (Number.isInteger(n) ? 0 : 2)));
  const [whole, part] = Math.abs(fixed).toFixed(4).replace(/0+$/, "").replace(/\.$/, "").split(".");
  const x = `${fixed < 0 ? "-" : ""}${whole!.replace(/\B(?=(\d{3})+(?!\d))/g, ",")}${part ? `.${part.padEnd(2, "0")}` : ""}`;
  return !unit ? x : unit === "บาท" ? `฿${x}` : `${x} ${unit}`;
}
/** "16 พ.ย. 2569" — มีปีเสมอ (ใช้กับวันหมดอายุ ใบอนุญาต ที่ข้ามปี) */
export function dateText(day: string, lang: CalLang): string {
  const s = shortDate(day, lang);
  return `${s.slice(s.indexOf(" ") + 1)} ${yearLabel(day.slice(0, 7), lang)}`;
}
export function fieldText(f: Pick<CardField, "kind" | "options" | "value" | "display">, lang: CalLang): string {
  const v = f.value;
  if (f.kind === null) return f.display || "—";
  if (v === null || v === "") return "—";
  if (f.kind === "NUMBER" && typeof v === "number") return numberText(v, f.options);
  if (f.kind === "DATE") return dayOfIso(String(v)) ? dateText(dayOfIso(String(v)), lang) : "—";
  if (f.kind === "CHECKBOX") return kbTranslate(lang, v === true ? "ticked" : "unticked");
  return String(v);
}

// ───────── ที่พิมพ์ → ค่าที่ส่ง ─────────
export type Typed = { ok: true; value: FieldValue } | { ok: false; why: KbKey };
/** ว่าง = ล้างค่า */
export function typedText(x: string): Typed {
  const v = x.trim();
  return v.length > TEXT_MAX ? { ok: false, why: "fieldLong" } : { ok: true, value: v || null };
}
/** รับเลขไทยและจุลภาคคั่นหลักพันที่วางถูกที่ · "1,5" ไม่เดาว่าเป็นจุดทศนิยม */
export function typedNumber(x: string): Typed {
  const s = x.trim().replace(/[๐-๙]/g, (d) => String(d.charCodeAt(0) - 0x0e50));
  if (!s) return { ok: true, value: null };
  const m = /^([-+−]?)(\d+|\d{1,3}(?:,\d{3})+)?(?:\.(\d*))?$/.exec(s);
  if (!m || !(m[2] || m[3])) return { ok: false, why: "fieldNotNumber" };
  const whole = (m[2] ?? "0").replace(/,/g, "").replace(/^0+(?=\d)/, "");
  const part = (m[3] ?? "").replace(/0+$/, "");
  if (part.length > DECIMALS_MAX) return { ok: false, why: "fieldDecimals" };
  if (whole.length > WHOLE_MAX || whole.length + part.length > DIGITS_MAX) return { ok: false, why: "fieldBig" };
  const n = Number(`${whole}.${part || 0}`);
  return { ok: true, value: n && (m[1] === "-" || m[1] === "−") ? -n : n };
}
/** ค่าวันที่ของช่อง = เที่ยงคืนไทยของวันนั้น (แบบเดียวกับหน้าเว็บ) */
export const dateValue = (day: string): string => isoAt(day, 0, 0);
/** ค่าในช่องพิมพ์ตอนเปิดแผ่น — ไม่ใส่หน่วยหรือจุลภาค */
export const editText = (v: FieldValue): string => (v === null ? "" : String(v));

// ───────── ตัวเลือก (หนึ่งบรรทัดต่อหนึ่งข้อ) ─────────
export type Choices = { ok: true; choices: string[] } | { ok: false; why: KbKey };
export function typedChoices(x: string): Choices {
  const choices = [...new Set(x.split("\n").map((c) => c.trim()).filter(Boolean))];
  if (!choices.length) return { ok: false, why: "choicesNone" };
  if (choices.length > CHOICES_MAX) return { ok: false, why: "choicesMany" };
  return choices.some((c) => c.length > CHOICE_MAX) ? { ok: false, why: "choiceLong" } : { ok: true, choices };
}
