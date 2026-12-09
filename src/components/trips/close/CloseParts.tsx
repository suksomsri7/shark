"use client";
// TRIPS T1.5 รอบ b ▸ ชิ้นส่วนร่วมของจอปิดทริป/รอปิดทริป (ภาพ 12b ฉาก 6–9): ป้าย · การ์ดตัวเลข · แถวรายการ · ช่องติ๊ก · กล่องแจ้ง · ตัวจัดเวลา/เงิน
//   🔴 แสดงผลเท่านั้น — ตัวเลข/สถานะ/เวลาร้านมาจากตัวโหลด (close-screens.ts) · เงินผ่าน formatBaht · สีจากโทเคนของแอป (ไม่เพิ่มสี)
import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { formatBaht } from "../trips-shared";
import { useDepDates } from "../DepartureParts";

export const CARD = "flex min-w-0 flex-col gap-3 rounded-2xl border border-[color:var(--color-line)] bg-[color:var(--color-surface)] p-5";
export const CARD_HEAD = "flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1";
export const H2 = "text-base font-bold text-[color:var(--color-ink)]";
export const SUB = "text-sm text-[color:var(--color-muted)] [overflow-wrap:anywhere]";
export const BTN = "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg border border-[color:var(--color-line)] bg-[color:var(--color-surface)] px-3 py-2 text-sm text-[color:var(--color-ink)] hover:bg-[color:var(--color-surface-2)] disabled:cursor-not-allowed disabled:text-[color:var(--color-muted)]";
export const BTN_PRI = "inline-flex min-h-12 items-center justify-center gap-1.5 rounded-lg border border-transparent bg-[color:var(--color-ink)] px-4 py-2 text-sm font-bold text-[color:var(--color-surface)] disabled:cursor-not-allowed disabled:opacity-50";
export const BTN_DANGER = "inline-flex min-h-12 items-center justify-center gap-1.5 rounded-lg border border-transparent bg-[color:var(--color-danger)] px-4 py-2 text-sm font-bold text-[color:var(--color-surface)] disabled:opacity-50";
export const BTN_DANGER_GHOST = "inline-flex min-h-11 items-center justify-center rounded-lg border border-[color:var(--color-danger)] bg-[color:var(--color-surface)] px-3 py-2 text-sm font-bold text-[color:var(--color-danger)]";

type PillKind = "line" | "fill" | "danger" | "muted" | "accent";
const PILL: Record<PillKind, string> = {
  line: "border-[color:var(--color-ink)] text-[color:var(--color-ink)]",
  fill: "border-[color:var(--color-ink)] bg-[color:var(--color-ink)] text-[color:var(--color-surface)]",
  danger: "border-[color:var(--color-danger)] text-[color:var(--color-danger)]",
  muted: "border-[color:var(--color-line)] font-semibold text-[color:var(--color-ink-soft)]",
  accent: "border-[color:var(--color-accent)] bg-[color:var(--color-accent-soft)] text-[color:var(--color-accent)]",
};
export function Pill({ kind = "line", children, testid, ...rest }: { kind?: PillKind; children: ReactNode; testid?: string } & Record<`data-${string}`, string | undefined>) {
  return (
    <span data-testid={testid} {...rest} className={`inline-flex max-w-full items-center gap-1 rounded-full border-[1.5px] px-2.5 py-0.5 text-sm font-bold leading-snug [overflow-wrap:anywhere] ${PILL[kind]}`}>
      {children}
    </span>
  );
}
export function Law({ testid }: { testid?: string }) {
  const t = useTranslations("trips");
  return (
    <span data-testid={testid} className="inline-flex items-center whitespace-nowrap rounded-md border-[1.5px] border-dashed border-[color:var(--color-ink-soft)] px-1.5 text-sm font-bold text-[color:var(--color-ink-soft)]">
      {t("close.law")}
    </span>
  );
}
export function Kpi({ testid, label, value, note, danger }: { testid: string; label: string; value: string; note?: string; danger?: boolean }) {
  return (
    <div data-testid={testid} className={`flex min-w-0 flex-col gap-0.5 rounded-2xl border px-4 py-3.5 ${danger ? "border-[color:var(--color-danger)]" : "border-[color:var(--color-line)]"} bg-[color:var(--color-surface)]`}>
      <span className="text-sm text-[color:var(--color-muted)]">{label}</span>
      <b className={`whitespace-nowrap text-[22px] font-bold leading-tight tabular-nums ${danger ? "text-[color:var(--color-danger)]" : "text-[color:var(--color-ink)]"}`}>{value}</b>
      {note ? <small className="text-sm text-[color:var(--color-ink-soft)] [overflow-wrap:anywhere]">{note}</small> : null}
    </div>
  );
}
export function Row({ title, sub, children, testid, ...rest }: { title: ReactNode; sub?: ReactNode; children?: ReactNode; testid?: string } & Record<`data-${string}`, string | undefined>) {
  return (
    <div data-testid={testid} {...rest} className="flex min-w-0 flex-wrap items-center gap-3 border-b border-[color:var(--color-line)] py-2.5 last:border-b-0">
      <div className="min-w-0 flex-[1_1_220px]">
        <b className="block text-sm text-[color:var(--color-ink)] [overflow-wrap:anywhere]">{title}</b>
        {sub ? <small className="block text-sm text-[color:var(--color-muted)] [overflow-wrap:anywhere]">{sub}</small> : null}
      </div>
      {children}
    </div>
  );
}
export function Amt({ children, danger, testid }: { children: ReactNode; danger?: boolean; testid?: string }) {
  return (
    <span data-testid={testid} className={`whitespace-nowrap text-sm font-bold tabular-nums ${danger ? "text-[color:var(--color-danger)]" : "text-[color:var(--color-ink)]"}`}>
      {children}
    </span>
  );
}
export function Note({ icon = "i", title, children, testid, accent }: { icon?: string; title?: ReactNode; children?: ReactNode; testid?: string; accent?: boolean }) {
  return (
    <div data-testid={testid} className={`flex min-w-0 gap-2.5 rounded-xl border px-3 py-2.5 text-sm ${accent ? "border-[color:var(--color-accent)] bg-[color:var(--color-accent-soft)]" : "border-[color:var(--color-line)] bg-[color:var(--color-surface-2)]"} text-[color:var(--color-ink)]`}>
      <span aria-hidden className="grid h-5 w-5 flex-none place-items-center rounded-full border-[1.5px] border-current text-sm font-bold leading-none">
        {icon}
      </span>
      <span className="min-w-0 [overflow-wrap:anywhere]">
        {title ? <b className="block">{title}</b> : null}
        {children}
      </span>
    </div>
  );
}
export function Alert({ testid, code, title, children, action }: { testid: string; code?: string; title: ReactNode; children?: ReactNode; action?: ReactNode }) {
  return (
    <div data-testid={testid} data-code={code} role="alert" className="flex min-w-0 flex-col gap-2 rounded-xl border-[1.5px] border-[color:var(--color-danger)] bg-[color:var(--color-surface)] px-3 py-2.5 text-sm text-[color:var(--color-ink)]">
      <div className="flex min-w-0 gap-2.5">
        <span aria-hidden className="grid h-5 w-5 flex-none place-items-center rounded-full border-[1.5px] border-[color:var(--color-danger)] text-sm font-bold leading-none text-[color:var(--color-danger)]">
          !
        </span>
        <span className="min-w-0 [overflow-wrap:anywhere]">
          <b className="block">{title}</b>
          {children}
        </span>
      </div>
      {action ? <div className="flex flex-wrap justify-end gap-2">{action}</div> : null}
    </div>
  );
}
export function Check({ testid, checked, onChange, title, children, disabled }: { testid: string; checked: boolean; onChange: (v: boolean) => void; title: ReactNode; children?: ReactNode; disabled?: boolean }) {
  return (
    <label data-testid={testid} data-checked={checked ? "true" : "false"} className={`flex min-w-0 cursor-pointer items-start gap-2.5 rounded-xl border-[1.5px] p-3 text-sm ${checked ? "border-[color:var(--color-ink)]" : "border-[color:var(--color-line)]"} text-[color:var(--color-ink)]`}>
      <input type="checkbox" className="mt-0.5 h-5 w-5 flex-none accent-[color:var(--color-ink)]" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      <span className="min-w-0 [overflow-wrap:anywhere]">
        <b className="block">{title}</b>
        {children}
      </span>
    </label>
  );
}
export function Radio({ testid, checked, onChange, title, children, name }: { testid?: string; checked: boolean; onChange: () => void; title: ReactNode; children?: ReactNode; name: string }) {
  return (
    <label data-testid={testid} data-checked={checked ? "true" : "false"} className={`flex min-w-0 cursor-pointer items-start gap-2.5 rounded-xl border p-3 text-sm ${checked ? "border-[1.5px] border-[color:var(--color-ink)]" : "border-[color:var(--color-line)]"} text-[color:var(--color-ink)]`}>
      <input type="radio" name={name} className="mt-0.5 h-5 w-5 flex-none accent-[color:var(--color-ink)]" checked={checked} onChange={onChange} />
      <span className="min-w-0 [overflow-wrap:anywhere]">
        <b className="block">{title}</b>
        {children ? <small className="block text-sm text-[color:var(--color-muted)]">{children}</small> : null}
      </span>
    </label>
  );
}

export type Stamp = { ymd: string; time: string };
/** ตัวจัดข้อความของจอปิดทริป: เวลาร้าน "ส. 14 พ.ย. 17:30" · เงิน "฿9,150" (ข้อความเดียวกับจอการจอง) */
export function useCloseFmt() {
  const t = useTranslations("trips");
  const D = useDepDates();
  const at = (s: Stamp | null | undefined) => (s ? `${D.short(s.ymd)} ${s.time}` : "—");
  const money = (satang: number | null | undefined) => (satang === null || satang === undefined ? "—" : t("bookings.detail.baht", { amount: formatBaht(satang) }));
  return { t, D, at, money };
}
/** คีย์กันซ้ำของคำขอ (รูป ^[A-Za-z0-9_-]{8,90}$ ของบริการ) */
export function newIdemKey(prefix: string): string {
  const r = typeof crypto !== "undefined" && typeof crypto.randomUUID === "function" ? crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
  return `${prefix}-${r}`.replace(/[^A-Za-z0-9_-]/g, "").slice(0, 90);
}
