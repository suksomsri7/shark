"use client";
// ─────────────────────────────────────────────────────────────
// components/ticket/ui.tsx — ส่วนประกอบเล็กของจอตั๋วฝั่งร้าน (K1.2 b1a · ภาพ 26) — โทเคนสีของ globals.css เท่านั้น
//   Modal (กล่องกลางจอ / แผ่นล่างบนมือถือ) · Chip · Note (ฟ้า/แดง/เทา) · Field · Readonly bar · Bar (แถบขาย)
// ─────────────────────────────────────────────────────────────
import { useEffect } from "react";

export function Modal({ title, onClose, children, footer, testId, wide }: { title: React.ReactNode; onClose: () => void; children: React.ReactNode; footer?: React.ReactNode; testId?: string; wide?: boolean }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center sm:p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        data-testid={testId}
        className={`flex max-h-[92vh] w-full flex-col rounded-t-2xl bg-[color:var(--color-surface)] shadow-lg sm:rounded-2xl ${wide ? "sm:max-w-3xl" : "sm:max-w-xl"}`}
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="px-5 pt-5 text-lg font-semibold [overflow-wrap:anywhere]">{title}</h2>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {footer && <div className="flex flex-wrap items-center justify-end gap-2 border-t px-5 py-4">{footer}</div>}
      </div>
    </div>
  );
}

type Tone = "strong" | "muted" | "danger" | "dashed" | "accent";
const TONE: Record<Tone, string> = {
  strong: "border-[color:var(--color-ink)] font-semibold text-[color:var(--color-ink)]",
  muted: "border-[color:var(--color-line)] text-[color:var(--color-muted)]",
  danger: "border-[color:var(--color-danger)] font-semibold text-[color:var(--color-danger)]",
  dashed: "border-dashed border-[color:var(--color-line)] text-[color:var(--color-muted)]",
  accent: "border-[color:var(--color-accent)] text-[color:var(--color-accent)]",
};
export function Chip({ tone = "muted", children, testId, code }: { tone?: Tone; children: React.ReactNode; testId?: string; code?: string }) {
  return (
    <span data-testid={testId} data-code={code} className={`inline-flex items-center whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs ${TONE[tone]}`}>
      {children}
    </span>
  );
}
export const sessionTone = (s: string): Tone => (s === "OPEN" ? "strong" : s === "CANCELLED" ? "danger" : s === "CUTOFF" ? "dashed" : "muted");
export const eventTone = (s: string): Tone => (s === "PUBLISHED" ? "strong" : s === "CANCELLED" ? "danger" : s === "DRAFT" ? "dashed" : "muted");

export function Note({ tone = "muted", icon, title, children, testId, code }: { tone?: "muted" | "accent" | "danger"; icon?: React.ReactNode; title?: React.ReactNode; children?: React.ReactNode; testId?: string; code?: string }) {
  const cls =
    tone === "danger"
      ? "border border-[color:var(--color-danger)] bg-[color:var(--color-surface)]"
      : tone === "accent"
        ? "bg-[color:var(--color-accent-soft)]"
        : "bg-[color:var(--color-surface-2)]";
  const titleCls = tone === "danger" ? "text-[color:var(--color-danger)]" : tone === "accent" ? "text-[color:var(--color-accent)]" : "text-[color:var(--color-ink)]";
  return (
    <div data-testid={testId} data-code={code} role={tone === "danger" ? "alert" : undefined} className={`flex gap-2.5 rounded-xl px-4 py-3 text-sm ${cls}`}>
      {icon && <span className={`mt-0.5 shrink-0 ${titleCls}`} aria-hidden>{icon}</span>}
      <div className="min-w-0 [overflow-wrap:anywhere]">
        {title && <div className={`font-semibold ${titleCls}`}>{title}</div>}
        {children && <div className="mt-0.5 text-xs text-[color:var(--color-muted)]">{children}</div>}
      </div>
    </div>
  );
}

/** K1.2 b1b ▸ กล่องคำเตือนข้อกฎหมาย ⚖️ (กรอบประ · ภาพ 26 B1#3 B4#3 · OQ261) */
export function LawNote({ title, text, testId }: { title: string; text: string; testId?: string }) {
  return (
    <div data-testid={testId} className="flex gap-2.5 rounded-xl border border-dashed border-[color:var(--color-ink)] px-4 py-3 text-xs">
      <span aria-hidden className="shrink-0">⚖︎</span>
      <span className="min-w-0 [overflow-wrap:anywhere]">
        <b className="text-[color:var(--color-ink)]">{title}</b> · <span className="text-[color:var(--color-muted)]">{text}</span>
      </span>
    </div>
  );
}

export function Field({ label, hint, children, error }: { label: React.ReactNode; hint?: React.ReactNode; children: React.ReactNode; error?: React.ReactNode }) {
  return (
    <label className="flex min-w-0 flex-col gap-1.5">
      <span className="text-sm font-semibold">
        {label}
        {hint && <span className="ml-2 text-xs font-normal text-[color:var(--color-muted)]">{hint}</span>}
      </span>
      {children}
      {error && <span className="text-xs font-semibold text-[color:var(--color-danger)]">{error}</span>}
    </label>
  );
}

export function ReadonlyBar({ children, testId = "ticket-readonly" }: { children: React.ReactNode; testId?: string }) {
  return (
    <div data-testid={testId} className="flex items-start gap-2 rounded-xl bg-[color:var(--color-surface-2)] px-4 py-3 text-sm">
      <Icon.Lock />
      <span className="[overflow-wrap:anywhere]">{children}</span>
    </div>
  );
}

/** แถบขาย (ขาย+ถือ / ความจุ) — ความกว้างเป็นสัดส่วนที่นั่ง ไม่ใช่เงิน */
export function Bar({ used, cap }: { used: number; cap: number }) {
  const pct = cap > 0 ? Math.min(100, Math.round((used / cap) * 100)) : 0;
  return (
    <span className="inline-block h-1.5 w-14 shrink-0 overflow-hidden rounded-full bg-[color:var(--color-line)] @3xl:w-24" aria-hidden>
      <span className="block h-full rounded-full bg-[color:var(--color-ink)]" style={{ width: `${pct}%` }} />
    </span>
  );
}

export const Icon = {
  Lock: () => (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="mt-0.5 shrink-0" aria-hidden>
      <rect x="5" y="11" width="14" height="10" rx="2" />
      <path d="M8 11V7a4 4 0 0 1 8 0v4" />
    </svg>
  ),
  Warn: () => (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <path d="M12 3 2 21h20L12 3z" />
      <path d="M12 10v5M12 18v.5" />
    </svg>
  ),
  Check: () => (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden>
      <path d="m5 12 5 5 9-10" />
    </svg>
  ),
  X: () => (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden>
      <path d="M6 6l12 12M18 6 6 18" />
    </svg>
  ),
  Plus: () => (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <path d="M12 5v14M5 12h14" />
    </svg>
  ),
  Image: () => (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <rect x="3" y="4" width="18" height="16" rx="3" />
      <circle cx="9" cy="10" r="1.6" />
      <path d="M4 18l5-5 4 4 3-3 4 4" />
    </svg>
  ),
  Calendar: () => (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M3 10h18M8 3v4M16 3v4" />
    </svg>
  ),
  Qr: () => (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <rect x="3" y="3" width="7" height="7" />
      <rect x="14" y="3" width="7" height="7" />
      <rect x="3" y="14" width="7" height="7" />
      <path d="M14 14h3v3h-3zM20 14v.5M14 20h.5M20 20v.5M17 17h3v3" />
    </svg>
  ),
  Chevron: () => (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <path d="m6 9 6 6 6-6" />
    </svg>
  ),
  Gear: () => (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
    </svg>
  ),
  People: () => (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <circle cx="9" cy="8" r="3.5" />
      <path d="M2.5 20c.8-3.5 3.4-5.5 6.5-5.5s5.7 2 6.5 5.5M16 4.5a3.5 3.5 0 0 1 0 7M18.5 14.8c1.6.8 2.6 2.6 3 5.2" />
    </svg>
  ),
};

export const INPUT = "input bg-[color:var(--color-surface)] disabled:bg-[color:var(--color-surface-2)] disabled:text-[color:var(--color-muted)]";
export const BTN_PRIMARY = "btn btn-primary min-h-11 disabled:cursor-not-allowed disabled:opacity-40";
export const BTN_GHOST = "btn btn-ghost min-h-11 disabled:cursor-not-allowed disabled:opacity-40";
export const LINK = "text-sm font-semibold text-[color:var(--color-accent)] hover:underline";
