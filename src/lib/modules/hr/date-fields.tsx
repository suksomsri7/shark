"use client";
// HR VIS-5e ▸ ช่องวัน/เวลา/เดือน/วันและเวลา/ปีภาษีกลางของ HR (lane C0 · D11) — ข้อความไทย พ.ศ. / อังกฤษ ค.ศ. + เวลา 24 ชม. ทับช่อง native · แตะตรงไหนก็เปิดตัวเลือกของเครื่อง · ชื่อฟิลด์และค่า ISO ที่ส่งไม่เปลี่ยน ◂
//   รูปที่ server วาด (และข้อสอบตรวจ) = กรอบ [data-hr-datefield] + ข้อความ [data-hr-datefield-text] + <input type=kind> ตัวเดียวที่มี name ซ้อนเต็มกรอบ (opacity-0)
//   ตัวสำรอง: หลังโหลดในเบราว์เซอร์ ถ้าเบราว์เซอร์ไม่รู้จักชนิดนั้น (input.type อ่านกลับได้ "text" — เช่น type="month" บน Firefox/Safari เดสก์ท็อป)
//   จะสลับเป็นตัวเลือกที่มองเห็นได้ (เลือกวัน/เดือน + พิมพ์ปีตามศักราชของหน้า + เลือกชั่วโมง/นาที 24 ชม.) ที่เขียนค่า ISO เดิมลง input ซ่อนตัวเดียวที่มี name เดิม
import { useState, useSyncExternalStore, type ChangeEvent } from "react";
import { useLocale, useTranslations } from "next-intl";
import { type DateFieldKind, type DateFieldLang, type DateFieldParts, dateFieldLang, dateFieldParts, dateFieldValueOf, daysInMonth, formatDateFieldValue, yearFieldText, yearFieldValue } from "./date-fields-rules";

export type HrDateFieldProps = {
  name?: string;
  defaultValue?: string;
  value?: string;
  onChange?: (v: string) => void;
  min?: string;
  max?: string;
  step?: number;
  required?: boolean;
  disabled?: boolean;
  form?: string;
  id?: string;
  /** aria-label ของช่อง native */
  label?: string;
  /** data-testid บนช่อง native (id เดิมของแต่ละหน้าย้ายมาที่นี่โดยไม่เปลี่ยน) */
  testId?: string;
  /** คลาสเพิ่มของกรอบ */
  className?: string;
};

export type HrYearFieldProps = {
  name?: string;
  /** ปี ค.ศ. เช่น "2025" — ค่าที่ส่งในฟอร์มยังเป็น ค.ศ. เสมอ */
  defaultValue?: string;
  label?: string;
  testId?: string;
  required?: boolean;
  disabled?: boolean;
  form?: string;
  className?: string;
};

const BOX = "relative flex min-h-11 min-w-0 items-center rounded-lg border border-[color:var(--color-line)] bg-[color:var(--color-surface)] px-3 text-base";
const OVERLAY = "absolute inset-0 h-full w-full cursor-pointer opacity-0 disabled:cursor-not-allowed";
const PART = "min-h-11 rounded-lg border border-[color:var(--color-line)] bg-[color:var(--color-surface)] px-2 text-base";
const PICK_KEY: Record<DateFieldKind, string> = { date: "date", time: "time", month: "month", "datetime-local": "datetime" };

// ── ตรวจว่าเบราว์เซอร์รู้จักชนิดช่องหรือไม่ (ฝั่ง server = รู้จักเสมอ → markup คงที่ตามสัญญา) ──
const SUPPORT = new Map<DateFieldKind, boolean>();
function browserSupports(kind: DateFieldKind): boolean {
  let ok = SUPPORT.get(kind);
  if (ok === undefined) {
    const el = document.createElement("input");
    el.setAttribute("type", kind);
    ok = el.type === kind; // ไม่รู้จัก = อ่านกลับเป็น "text"
    SUPPORT.set(kind, ok);
  }
  return ok;
}
const noSubscribe = () => () => undefined;
function useUnsupported(kind: DateFieldKind): boolean {
  return useSyncExternalStore(noSubscribe, () => !browserSupports(kind), () => false);
}

function useMonths(): string[] {
  const tm = useTranslations("hr.self.m");
  return Array.from({ length: 12 }, (_, i) => tm(`m${i + 1}`));
}

function DateLikeField({ kind, p }: { kind: DateFieldKind; p: HrDateFieldProps }) {
  const lang = dateFieldLang(useLocale());
  const t = useTranslations("hr.datefield");
  const months = useMonths();
  const controlled = p.value !== undefined;
  const [inner, setInner] = useState(p.defaultValue ?? "");
  const cur = controlled ? (p.value ?? "") : inner;
  const unsupported = useUnsupported(kind);
  const set = (v: string) => {
    if (!controlled) setInner(v);
    p.onChange?.(v);
  };

  if (unsupported) return <FallbackField kind={kind} p={p} cur={cur} set={set} lang={lang} months={months} />;

  const text = formatDateFieldValue(kind, cur, lang, months);
  return (
    <span data-hr-datefield={kind} className={`${BOX}${p.disabled ? " opacity-50" : ""}${p.className ? ` ${p.className}` : ""}`}>
      <span data-hr-datefield-text="" className="truncate">
        {text || t("empty")}
      </span>
      <input
        type={kind}
        name={p.name}
        value={cur}
        onChange={(e: ChangeEvent<HTMLInputElement>) => set(e.target.value)}
        min={p.min}
        max={p.max}
        step={p.step}
        required={p.required}
        disabled={p.disabled}
        form={p.form}
        id={p.id}
        aria-label={p.label}
        title={t(`pick.${PICK_KEY[kind]}`)}
        data-testid={p.testId}
        className={OVERLAY}
      />
    </span>
  );
}

/** ตัวสำรองฝั่งเบราว์เซอร์ที่ไม่มีตัวเลือกของชนิดนั้น — ส่วนที่มองเห็นไม่มี name · ค่า ISO ไปที่ input ซ่อนตัวเดียว */
function FallbackField({ kind, p, cur, set, lang, months }: { kind: DateFieldKind; p: HrDateFieldProps; cur: string; set: (v: string) => void; lang: DateFieldLang; months: string[] }) {
  const t = useTranslations("hr.datefield");
  const init: DateFieldParts = dateFieldParts(kind, cur) ?? {};
  const [parts, setParts] = useState<DateFieldParts>(init);
  const [yearText, setYearText] = useState(init.y !== undefined ? yearFieldText(init.y, lang) : "");
  const hasDate = kind !== "time", hasDay = kind === "date" || kind === "datetime-local", hasTime = kind === "time" || kind === "datetime-local";
  const update = (next: DateFieldParts) => {
    // วันเกินจำนวนวันของเดือน → ปัดลงเป็นวันสุดท้าย
    const fixed = next.y !== undefined && next.m !== undefined && next.d !== undefined ? { ...next, d: Math.min(next.d, daysInMonth(next.y, next.m)) } : next;
    setParts(fixed);
    set(dateFieldValueOf(kind, fixed));
  };
  const num = (s: string) => (s === "" ? undefined : Number(s));
  const two = (n: number) => String(n).padStart(2, "0");
  const stepMin = p.step && p.step >= 60 ? Math.max(1, Math.round(p.step / 60)) : 1;
  const minutes = Array.from({ length: Math.ceil(60 / stepMin) }, (_, i) => i * stepMin);
  if (parts.mm !== undefined && !minutes.includes(parts.mm)) minutes.push(parts.mm);
  const dim = parts.y !== undefined && parts.m !== undefined ? daysInMonth(parts.y, parts.m) : 31;
  const firstId = (k: string) => (p.id && k === (hasDay ? "d" : hasDate ? "m" : "hh") ? p.id : undefined);
  return (
    <span data-hr-datefield={kind} data-hr-datefield-fallback="" role="group" aria-label={p.label} className={`flex min-h-11 min-w-0 flex-wrap items-center gap-2${p.disabled ? " opacity-50" : ""}${p.className ? ` ${p.className}` : ""}`}>
      {hasDay && (
        <select id={firstId("d")} aria-label={t("day")} value={parts.d ?? ""} disabled={p.disabled} required={p.required} onChange={(e) => update({ ...parts, d: num(e.target.value) })} className={PART}>
          <option value="">{t("empty")}</option>
          {Array.from({ length: dim }, (_, i) => (
            <option key={i + 1} value={i + 1}>
              {i + 1}
            </option>
          ))}
        </select>
      )}
      {hasDate && (
        <select id={firstId("m")} aria-label={t("month")} value={parts.m ?? ""} disabled={p.disabled} required={p.required} onChange={(e) => update({ ...parts, m: num(e.target.value) })} className={PART}>
          <option value="">{t("empty")}</option>
          {months.map((m, i) => (
            <option key={i + 1} value={i + 1}>
              {m}
            </option>
          ))}
        </select>
      )}
      {hasDate && (
        <span className="inline-flex items-center gap-1">
          <input
            type="text"
            inputMode="numeric"
            pattern="[0-9]{4}"
            maxLength={4}
            aria-label={t("year")}
            value={yearText}
            disabled={p.disabled}
            required={p.required}
            onChange={(e) => {
              setYearText(e.target.value);
              const ce = yearFieldValue(e.target.value, lang);
              update({ ...parts, y: ce ? Number(ce) : undefined });
            }}
            className={`${PART} w-20`}
          />
          <span>{t("era")}</span>
        </span>
      )}
      {hasTime && (
        <span className="inline-flex items-center gap-1">
          <select id={firstId("hh")} aria-label={t("hour")} value={parts.hh ?? ""} disabled={p.disabled} required={p.required} onChange={(e) => update({ ...parts, hh: num(e.target.value) })} className={PART}>
            <option value="">{t("empty")}</option>
            {Array.from({ length: 24 }, (_, i) => (
              <option key={i} value={i}>
                {two(i)}
              </option>
            ))}
          </select>
          <span>:</span>
          <select aria-label={t("minute")} value={parts.mm ?? ""} disabled={p.disabled} required={p.required} onChange={(e) => update({ ...parts, mm: num(e.target.value) })} className={PART}>
            <option value="">{t("empty")}</option>
            {minutes.map((m) => (
              <option key={m} value={m}>
                {two(m)}
              </option>
            ))}
          </select>
        </span>
      )}
      <input type="hidden" name={p.name} value={cur} form={p.form} disabled={p.disabled} data-testid={p.testId} />
    </span>
  );
}

/** ช่องวันที่ (native type="date") */
export function HrDateField(p: HrDateFieldProps) {
  return <DateLikeField kind="date" p={p} />;
}
/** ช่องเวลา 24 ชม. (native type="time") */
export function HrTimeField(p: HrDateFieldProps) {
  return <DateLikeField kind="time" p={p} />;
}
/** ช่องเดือน (native type="month") */
export function HrMonthField(p: HrDateFieldProps) {
  return <DateLikeField kind="month" p={p} />;
}
/** ช่องวันและเวลา (native type="datetime-local") */
export function HrDateTimeField(p: HrDateFieldProps) {
  return <DateLikeField kind="datetime-local" p={p} />;
}

/** ช่องปีภาษี — ผู้ใช้พิมพ์ปีตามศักราชของหน้า (th พ.ศ. · en ค.ศ.) · ค่าที่ส่ง (input ซ่อนชื่อเดิม) = ค.ศ. เสมอ → action/ตัวอ่านหน้าไม่เปลี่ยน */
export function HrYearField(p: HrYearFieldProps) {
  const lang = dateFieldLang(useLocale());
  const t = useTranslations("hr.datefield");
  const [text, setText] = useState(() => yearFieldText(p.defaultValue, lang));
  return (
    <span data-hr-datefield="year" className={`inline-flex min-h-11 items-center gap-2${p.disabled ? " opacity-50" : ""}${p.className ? ` ${p.className}` : ""}`}>
      <input
        type="text"
        inputMode="numeric"
        pattern="[0-9]{4}"
        maxLength={4}
        value={text}
        onChange={(e) => setText(e.target.value)}
        required={p.required}
        disabled={p.disabled}
        aria-label={p.label}
        data-testid={p.testId}
        className={`${PART} w-24`}
      />
      <span>{t("era")}</span>
      <input type="hidden" name={p.name} value={yearFieldValue(text, lang)} form={p.form} disabled={p.disabled} />
    </span>
  );
}
