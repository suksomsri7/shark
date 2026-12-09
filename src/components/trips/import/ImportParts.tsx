"use client";
// TRIPS T1.10d ▸ ชิ้นส่วนร่วมของจอนำเข้าจาก Excel/CSV (ภาพ 07-import · 07-import-states)
//   🔴 แสดงผลเท่านั้น · สีจากโทเคนของแอป (globals.css) · ปุ่ม ≥ 44 px · สถานะแยกด้วยรูปทรง+คำ ไม่ใช้สีอย่างเดียว
import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { localPartsOf } from "@/lib/modules/trips/channels-core";
import { formatBahtShort } from "../trips-shared";

export const IMP_KINDS = ["PRODUCTS", "DEPARTURES", "BOOKINGS"] as const;
export type ImpKind = (typeof IMP_KINDS)[number];
export const isImpKind = (v: unknown): v is ImpKind => typeof v === "string" && (IMP_KINDS as readonly string[]).includes(v);

export const BTN =
  "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-[10px] border border-[color:var(--color-line)] bg-[color:var(--color-surface)] px-4 text-sm text-[color:var(--color-ink)] hover:bg-[color:var(--color-surface-2)] disabled:cursor-not-allowed disabled:bg-[color:var(--color-surface-2)] disabled:text-[color:var(--color-muted)] aria-disabled:cursor-not-allowed aria-disabled:bg-[color:var(--color-surface-2)] aria-disabled:text-[color:var(--color-muted)]";
export const BTN_SM = BTN.replace("min-h-11", "min-h-11 sm:min-h-9").replace("px-4", "px-3 text-[13px]");
export const BTN_PRI =
  "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-[10px] border border-[color:var(--color-ink)] bg-[color:var(--color-ink)] px-4 text-sm font-bold text-[color:var(--color-surface)] disabled:cursor-not-allowed disabled:border-[color:var(--color-line)] disabled:bg-[color:var(--color-surface-2)] disabled:font-normal disabled:text-[color:var(--color-muted)]";
export const BTN_DG = BTN_SM.replace("text-[color:var(--color-ink)]", "text-[color:var(--color-danger)]").replace("border-[color:var(--color-line)]", "border-[color:var(--color-danger)]");
export const BTN_DGP =
  "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-[10px] border border-[color:var(--color-danger)] bg-[color:var(--color-danger)] px-4 text-sm font-bold text-white disabled:cursor-not-allowed disabled:opacity-60";
export const LNK = "text-[color:var(--color-accent)] underline-offset-2 hover:underline";
export const CARD = "flex min-w-0 flex-col gap-1 rounded-xl border border-[color:var(--color-line)] bg-[color:var(--color-surface)] p-4";
export const SELECT =
  "min-h-11 w-full min-w-0 rounded-lg border border-[color:var(--color-line)] bg-[color:var(--color-surface)] px-2.5 text-[13.5px] text-[color:var(--color-ink)] sm:min-h-10";
export const MUT = "text-[color:var(--color-muted)]";
export const INK2 = "text-[color:var(--color-ink-soft)]";
// สีอำพัน/เขียวของภาพ = โทเคนป้ายของแอป (--color-tag-*) + พื้นอ่อน (--color-due-*)

type Tone = "info" | "money" | "warn" | "err" | "ok" | "plain";
const NOTE: Record<Tone, string> = {
  plain: "border-[color:var(--color-line)] border-l-[color:var(--color-ink-soft)] bg-[color:var(--color-surface-2)]",
  info: "border-[color:color-mix(in_srgb,var(--color-accent)_22%,white)] border-l-[color:var(--color-accent)] bg-[color:var(--color-out)]",
  money: "border-[color:var(--color-note-line)] border-l-[color:var(--color-note-ink)] bg-[color:var(--color-note)]",
  warn: "border-[color:color-mix(in_srgb,var(--color-tag-amber)_30%,white)] border-l-[color:var(--color-tag-amber)] bg-[color:var(--color-due-soon-bg)]",
  err: "border-[color:color-mix(in_srgb,var(--color-danger)_25%,white)] border-l-[color:var(--color-danger)] bg-[color:var(--color-due-late-bg)]",
  ok: "border-[color:color-mix(in_srgb,var(--color-tag-green)_28%,white)] border-l-[color:var(--color-tag-green)] bg-[color:var(--color-due-done-bg)]",
};
const NOTE_TITLE: Record<Tone, string> = {
  plain: "",
  info: "",
  money: "text-[color:var(--color-note-ink)]",
  warn: "text-[color:var(--color-tag-amber)]",
  err: "text-[color:var(--color-danger)]",
  ok: "text-[color:var(--color-tag-green)]",
};
/** ป้ายแจ้ง (ภาพ `.note`) — หัวตัวหนา + เนื้อความ */
export function Note({ tone = "plain", title, children, testid, role, extra }: { tone?: Tone; title?: ReactNode; children?: ReactNode; testid?: string; role?: string; extra?: Record<string, string> }) {
  return (
    <div data-testid={testid} role={role} {...extra} className={`min-w-0 rounded-[10px] border border-l-4 px-3.5 py-3 text-[13.5px] text-[color:var(--color-ink)] [overflow-wrap:anywhere] ${NOTE[tone]}`}>
      {title ? <b className={`mb-0.5 block text-sm ${NOTE_TITLE[tone]}`}>{title}</b> : null}
      {children}
    </div>
  );
}

export type PillTone = "ok" | "warn" | "fix" | "run" | "draft" | "undone" | "solid";
const PILL: Record<PillTone, string> = {
  ok: "border-[color:color-mix(in_srgb,var(--color-tag-green)_28%,white)] bg-[color:var(--color-due-done-bg)] text-[color:var(--color-tag-green)]",
  warn: "border-[color:color-mix(in_srgb,var(--color-tag-amber)_30%,white)] bg-[color:var(--color-due-soon-bg)] text-[color:var(--color-tag-amber)]",
  fix: "border-[color:color-mix(in_srgb,var(--color-danger)_25%,white)] bg-[color:var(--color-due-late-bg)] font-bold text-[color:var(--color-danger)]",
  run: "border-dashed border-[color:var(--color-accent)] text-[color:var(--color-accent)]",
  draft: "border-dashed border-[color:var(--color-line)] text-[color:var(--color-muted)]",
  undone: "border-[color:var(--color-line)] bg-[color:var(--color-surface-2)] text-[color:var(--color-ink-soft)] line-through",
  solid: "border-[color:var(--color-ink)] bg-[color:var(--color-ink)] text-[color:var(--color-surface)]",
};
export function Pill({ tone, children }: { tone: PillTone; children: ReactNode }) {
  return <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2.5 text-[12.5px] leading-[22px] ${PILL[tone]}`}>{children}</span>;
}

/** แถบ 4 ขั้น (ภาพ `.steps`) — บนจอเล็กแสดงคำของขั้นปัจจุบันเท่านั้น */
export function Steps({ step, done }: { step: 1 | 2 | 3 | 4; done?: boolean }) {
  const t = useTranslations("trips.import");
  return (
    <ol data-testid="trips-import-steps" data-step={step} aria-label={t("step.aria")} className="flex list-none flex-wrap gap-1.5">
      {([1, 2, 3, 4] as const).map((n) => {
        const isDone = n < step || (done && n === step);
        const on = n === step && !done;
        return (
          <li
            key={n}
            aria-current={on ? "step" : undefined}
            className={`flex min-w-0 items-center gap-2 rounded-[10px] border px-1.5 py-2 text-[13px] sm:flex-1 sm:px-3 sm:py-2.5 ${
              on ? "flex-[3_1_0] justify-start border-[color:var(--color-ink)] font-bold text-[color:var(--color-ink)]" : "flex-1 justify-center border-[color:var(--color-line)] sm:justify-start"
            } ${isDone ? INK2 : on ? "" : MUT}`}
          >
            <span
              aria-hidden="true"
              className={`inline-flex h-6 w-6 flex-none items-center justify-center rounded-full border text-xs ${
                on ? "border-[color:var(--color-ink)] bg-[color:var(--color-ink)] text-[color:var(--color-surface)]" : isDone ? "border-[color:var(--color-line)] bg-[color:var(--color-surface-2)]" : "border-[color:var(--color-line)]"
              }`}
            >
              {isDone ? "✓" : n}
            </span>
            <span className={`min-w-0 truncate ${on ? "" : "sr-only sm:not-sr-only"}`}>{t(`step.${n}`)}</span>
          </li>
        );
      })}
    </ol>
  );
}

/** วัน/เวลาตามเขตเวลาของร้าน (ชื่อเดือน/ปีจาก messages trips.dates.* — ตรงกันทั้งเซิร์ฟเวอร์และเบราว์เซอร์) */
export function useImpDates(tz: string) {
  const t = useTranslations("trips");
  const off = Number(t("dates.yearOffset")) || 0;
  const dm = (ymd: string) => `${Number(ymd.slice(8, 10))} ${t(`dates.mon${Number(ymd.slice(5, 7))}`)}`;
  const y = (ymd: string) => String(Number(ymd.slice(0, 4)) + off);
  const ymdOf = (iso: string | null) => localPartsOf(iso, tz)?.ymd ?? null;
  const dayOf = (ymd: string) => {
    const w = new Date(`${ymd}T00:00:00Z`).getUTCDay();
    return Number.isNaN(w) ? ymd : `${t(`dates.wd${w}`)} ${dm(ymd)} ${y(ymd)}`;
  };
  return {
    ymdOf,
    /** "16 ธ.ค. 2569" */
    date: (iso: string | null) => {
      const p = localPartsOf(iso, tz);
      return p ? `${dm(p.ymd)} ${y(p.ymd)}` : "";
    },
    /** "16 ธ.ค." */
    short: (iso: string | null) => {
      const p = localPartsOf(iso, tz);
      return p ? dm(p.ymd) : "";
    },
    /** "9 ธ.ค. 2569 10:42" */
    dateTime: (iso: string | null) => {
      const p = localPartsOf(iso, tz);
      return p ? `${dm(p.ymd)} ${y(p.ymd)} ${p.hm}` : "";
    },
    /** T1.10d r2 (มติรอบ 8 ข้อ 12) ▸ "2027-01-16" ⇒ "ส. 16 ม.ค. 2570" (ตามภาษา) */
    day: dayOf,
    /** ข้อความรายการของบริการ (สินค้า · ตัวเลือก · YYYY-MM-DD เวลา · จำนวน) ⇒ วันที่ตามภาษา */
    label: (s: string) => s.replace(/\b\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])\b/g, dayOf),
    /** จำนวนวันจากวันนี้ (เวลาร้าน) ถึงวันของ iso */
    daysUntil: (iso: string | null, now: Date = new Date()) => {
      const a = localPartsOf(now.toISOString(), tz)?.ymd;
      const b = localPartsOf(iso, tz)?.ymd;
      if (!a || !b) return null;
      return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
    },
  };
}
export const baht = (satang: number) => `฿${formatBahtShort(satang)}`;

/** T1.10d r2 (มติรอบ 8 ข้อ 5) ▸ คำขออัปโหลดล้มเพราะเกินเพดานขนาดคำขอ (ข้อความ body/size/413 หรือไฟล์ ≥ 4 MB ที่ผู้ให้บริการบางรายตัด) */
export const REQUEST_CAP_HINT_BYTES = 4_000_000;
export const requestTooLarge = (e: unknown, size: number) =>
  size >= REQUEST_CAP_HINT_BYTES || /body.*(exceed|limit|large)|too large|payload|413/i.test(e instanceof Error ? e.message : String(e ?? ""));

/** ไฟล์ตัวอย่างต่อชนิด (เส้นทาง GET ของหน้า · ด่านเดียวกับหน้า) */
export const templateHref = (unitSlug: string, kind: ImpKind) => `/app/u/${unitSlug}/trips/import/template/${kind}`;
export const importBase = (unitSlug: string) => `/app/u/${unitSlug}/trips/import`;
