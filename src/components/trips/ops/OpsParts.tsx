"use client";
// TRIPS T1.5 รอบ b ▸ ชิ้นส่วนของจอมือถือไกด์ (ภาพ 12b ก1–ก5 · G1–G10): กลางแดด มือเดียว — ตัวหนังสือ ≥ 15px · ดำบนขาว · ปุ่มหลัก 64px · ปุ่มรอง 48–56px
//   สีจากโทเคนของแอปเท่านั้น (ไม่เพิ่มสี) · เส้นรอง = --color-line
import type { ReactNode } from "react";

export const G = {
  page: "mx-auto flex min-h-[100dvh] w-full max-w-[480px] flex-col bg-[color:var(--color-surface)] text-[17px] leading-[1.45] text-[color:var(--color-ink)]",
  hd: "border-b-2 border-[color:var(--color-ink)] px-[18px] pb-3 pt-2",
  hdSmall: "block text-sm text-[color:var(--color-ink-soft)]",
  hdTitle: "text-[22px] font-bold leading-[1.3] [overflow-wrap:anywhere]",
  hdWhen: "text-[17px] font-bold",
  body: "flex flex-1 flex-col gap-3.5 px-[18px] py-4",
  foot: "flex flex-col gap-2.5 border-t-2 border-[color:var(--color-ink)] bg-[color:var(--color-surface)] px-[18px] pb-[18px] pt-3",
  /** รายชื่อยาว: ปุ่มสแกนติดล่างจอ (มือเดียว) */
  footSticky: "sticky bottom-0 z-10 flex flex-col gap-2.5 border-t-2 border-[color:var(--color-ink)] bg-[color:var(--color-surface)] px-[18px] pb-[18px] pt-3",
  btn: "flex min-h-14 items-center justify-center gap-2.5 rounded-[14px] border-2 border-[color:var(--color-ink)] bg-[color:var(--color-surface)] px-[18px] text-center text-lg font-bold leading-tight text-[color:var(--color-ink)] disabled:border-[color:var(--color-line)] disabled:bg-[color:var(--color-surface-2)] disabled:text-[color:var(--color-muted)]",
  btnPri: "flex min-h-16 items-center justify-center gap-2.5 rounded-[14px] border-2 border-[color:var(--color-ink)] bg-[color:var(--color-ink)] px-[18px] text-center text-xl font-bold leading-tight text-[color:var(--color-surface)] disabled:border-[color:var(--color-line)] disabled:bg-[color:var(--color-surface-2)] disabled:text-[color:var(--color-muted)]",
  btnSm: "flex min-h-12 items-center justify-center gap-2 rounded-[14px] border-2 border-[color:var(--color-ink)] bg-[color:var(--color-surface)] px-4 text-center text-base font-bold leading-tight text-[color:var(--color-ink)] disabled:opacity-50",
  btnDanger: "flex min-h-16 items-center justify-center rounded-[14px] border-2 border-[color:var(--color-danger)] bg-[color:var(--color-danger)] px-[18px] text-center text-xl font-bold text-[color:var(--color-surface)] disabled:opacity-50",
  btnCam: "!border-white !bg-transparent !text-white",
  note: "rounded-r-[10px] border-l-4 border-[color:var(--color-ink)] bg-[color:var(--color-surface-2)] px-3 py-2.5 text-[15px] text-[color:var(--color-ink)]",
  noteDanger: "rounded-r-[10px] border-l-4 border-[color:var(--color-danger)] bg-[color:var(--color-surface-2)] px-3 py-2.5 text-[15px] text-[color:var(--color-ink)]",
  noteMuted: "rounded-r-[10px] border-l-4 border-[color:var(--color-line)] bg-[color:var(--color-surface-2)] px-3 py-2.5 text-[15px] text-[color:var(--color-ink)]",
  count: "flex flex-col gap-2 rounded-[18px] border-2 border-[color:var(--color-ink)] px-4 py-3.5",
  tag: "inline-flex items-center gap-1 whitespace-nowrap rounded-lg border-2 px-2 text-sm font-bold leading-normal",
  tagInk: "border-[color:var(--color-ink)] text-[color:var(--color-ink)]",
  tagFill: "border-[color:var(--color-ink)] bg-[color:var(--color-ink)] text-[color:var(--color-surface)]",
  tagDanger: "border-[color:var(--color-danger)] text-[color:var(--color-danger)]",
  tagMuted: "border-[color:var(--color-line)] font-semibold text-[color:var(--color-ink-soft)]",
  fl: "mb-1.5 flex justify-between gap-2 text-[15px] font-bold",
  flSpan: "font-normal text-[color:var(--color-muted)]",
  ta: "min-h-[88px] w-full rounded-xl border-2 border-[color:var(--color-ink)] px-3 py-2.5 text-base text-[color:var(--color-ink)]",
  sheetDim: "fixed inset-0 z-[70] flex flex-col justify-end bg-black/55",
  sheet: "mx-auto flex w-full max-w-[480px] flex-col gap-3.5 rounded-t-[22px] border-t-2 border-[color:var(--color-ink)] bg-[color:var(--color-surface)] p-[18px] shadow-[0_-10px_30px_rgba(0,0,0,.18)]",
  h2: "text-[22px] font-bold leading-[1.3] [overflow-wrap:anywhere]",
  m: "text-base text-[color:var(--color-ink-soft)] [overflow-wrap:anywhere]",
  hint: "text-sm text-[color:var(--color-ink-soft)]",
};

export function Tag({ kind, testid, children }: { kind: "ink" | "fill" | "danger" | "muted"; testid?: string; children: ReactNode }) {
  const k = kind === "fill" ? G.tagFill : kind === "danger" ? G.tagDanger : kind === "muted" ? G.tagMuted : G.tagInk;
  return (
    <span data-testid={testid} className={`${G.tag} ${k}`}>
      {children}
    </span>
  );
}
/** วงกลมผลของแผ่น: ✓ ดำ · ✕/! แดง · เลข/? ขอบดำ */
export function ResIcon({ kind, children }: { kind: "ok" | "danger" | "outline"; children: ReactNode }) {
  const k = kind === "ok" ? "bg-[color:var(--color-ink)] text-[color:var(--color-surface)]" : kind === "danger" ? "bg-[color:var(--color-danger)] text-[color:var(--color-surface)]" : "border-[3px] border-[color:var(--color-ink)] bg-[color:var(--color-surface)] text-[color:var(--color-ink)]";
  return (
    <span aria-hidden className={`grid h-11 w-11 flex-none place-items-center rounded-full text-2xl font-bold ${k}`}>
      {children}
    </span>
  );
}
/** หน้ากลางจอ (G1–G8): ไอคอนวง · หัว · เนื้อ · ปุ่ม */
export function Center({ testid, code, icon, danger, title, body, children }: { testid: string; code?: string; icon: ReactNode; danger?: boolean; title: string; body?: string; children?: ReactNode }) {
  return (
    <div data-testid={testid} data-code={code} className="flex flex-1 flex-col items-center justify-center gap-3.5 px-[22px] py-7 text-center">
      <span aria-hidden className={`grid h-[72px] w-[72px] place-items-center rounded-full border-4 text-4xl font-bold ${danger ? "border-[color:var(--color-danger)] text-[color:var(--color-danger)]" : "border-[color:var(--color-ink)] text-[color:var(--color-ink)]"}`}>
        {icon}
      </span>
      <h2 className="text-2xl font-bold leading-[1.3]">{title}</h2>
      {body ? <p className="text-[17px] text-[color:var(--color-ink-soft)]">{body}</p> : null}
      {children ? <div className="flex w-full flex-col gap-2.5">{children}</div> : null}
    </div>
  );
}
