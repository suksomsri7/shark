"use client";
// TRIPS W3.2b ▸ ชิ้นส่วนร่วมของจอ "หน้าจองและช่องทาง" (ภาพ 06b): ปุ่มคัดลอก (มีทางสำรองบน http) · ตัวจัดวันเวลาตามเขตเวลาร้าน · กล่องแจ้ง
//   🔴 แสดงผลเท่านั้น · สีจากโทเคนของแอป · ตัวอักษร ≥ 12.5 px เฉพาะข้อความรอง · ปุ่ม ≥ 44 px
import { useState, type ReactNode, type Ref } from "react";
import { useTranslations } from "next-intl";
import { localPartsOf } from "@/lib/modules/trips/channels-core";
import { BTN } from "./ProductsScreenParts";

export const CH_CARD = "flex min-w-0 flex-col gap-3 rounded-2xl border border-[color:var(--color-line)] bg-[color:var(--color-surface)] p-4 sm:p-5";
export const CH_H2 = "text-base font-bold text-[color:var(--color-ink)]";
export const CH_SUB = "text-sm text-[color:var(--color-muted)]";
export const CH_LBL = "mb-1 block text-[13px] font-semibold text-[color:var(--color-ink-soft)]";
export const CH_SELECT = "min-h-11 w-full min-w-0 rounded-lg border border-[color:var(--color-line)] bg-[color:var(--color-surface)] px-3 text-sm text-[color:var(--color-ink)]";
export const CH_SEG = "inline-flex max-w-full flex-wrap items-center gap-0.5 rounded-xl border border-[color:var(--color-line)] bg-[color:var(--color-surface-2)] p-1";
export const CH_SEG_ON = "inline-flex min-h-10 items-center whitespace-nowrap rounded-lg bg-[color:var(--color-surface)] px-3 text-sm font-bold text-[color:var(--color-ink)] shadow-[0_0_0_1px_var(--color-line)]";
export const CH_SEG_OFF = "inline-flex min-h-10 items-center whitespace-nowrap rounded-lg px-3 text-sm text-[color:var(--color-ink-soft)] hover:text-[color:var(--color-ink)]";
export const CH_MONO = "font-mono text-[12.5px] leading-snug [overflow-wrap:anywhere]";
export const BTN_SM = BTN;
export const BTN_DANGER = BTN.replace("text-[color:var(--color-ink)]", "text-[color:var(--color-danger)]");

/** คัดลอกข้อความ: navigator.clipboard → execCommand (http ธรรมดา) → เลือกข้อความบนจอให้คัดลอกเอง (แบบ SetupStepLink X7) */
export function useCopy() {
  const [state, setState] = useState<{ key: string; how: "yes" | "manual" } | null>(null);
  const copy = (key: string, text: string, selectEl?: HTMLElement | null) => {
    const fallback = () => {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      let ok = false;
      try {
        ok = document.execCommand("copy");
      } catch {
        ok = false;
      }
      ta.remove();
      if (!ok && selectEl) window.getSelection()?.selectAllChildren(selectEl);
      setState({ key, how: ok ? "yes" : "manual" });
    };
    if (!navigator.clipboard) return fallback();
    navigator.clipboard.writeText(text).then(() => setState({ key, how: "yes" }), fallback);
  };
  return { copied: (key: string) => (state?.key === key ? state.how : null), copy };
}

/** ปุ่มคัดลอก + ข้อความ "คัดลอกแล้ว" / ทางสำรอง */
export function CopyButton({ id, text, label, testid, target, copier, className }: { id: string; text: string; label?: string; testid?: string; target?: () => HTMLElement | null; copier: ReturnType<typeof useCopy>; className?: string }) {
  const t = useTranslations("trips");
  const st = copier.copied(id);
  return (
    <button type="button" data-testid={testid} className={`${BTN_SM} shrink-0 ${className ?? ""}`} onClick={() => copier.copy(id, text, target?.() ?? null)}>
      {st === "yes" ? t("setup.link.copied") : (label ?? t("setup.link.copy"))}
    </button>
  );
}
export function ManualCopyNote({ show }: { show: boolean }) {
  const t = useTranslations("trips");
  return show ? (
    <p role="status" className="text-sm text-[color:var(--color-ink-soft)]">
      {t("setup.link.manual")}
    </p>
  ) : null;
}

/** วัน/เวลาตามเขตเวลาของร้าน — ชื่อเดือน/ปีจาก messages trips.dates.* (เหมือนกันทั้งเซิร์ฟเวอร์และเบราว์เซอร์) */
export function useChDates(tz: string) {
  const t = useTranslations("trips");
  const mon = (m: number) => t(`dates.mon${m}`);
  const off = Number(t("dates.yearOffset")) || 0;
  const dm = (ymd: string) => `${Number(ymd.slice(8, 10))} ${mon(Number(ymd.slice(5, 7)))}`;
  const y = (ymd: string) => String(Number(ymd.slice(0, 4)) + off);
  return {
    /** "9 ธ.ค. 08:40" */
    at: (iso: string | null) => {
      const p = localPartsOf(iso, tz);
      return p ? `${dm(p.ymd)} ${p.hm}` : "";
    },
    /** "2 ธ.ค. 2569" */
    date: (iso: string | null) => {
      const p = localPartsOf(iso, tz);
      return p ? `${dm(p.ymd)} ${y(p.ymd)}` : "";
    },
    /** "2 ธ.ค. 2569 14:05" */
    dateTime: (iso: string | null) => {
      const p = localPartsOf(iso, tz);
      return p ? `${dm(p.ymd)} ${y(p.ymd)} ${p.hm}` : "";
    },
    /** YYYY-MM-DD ⇒ "10 พ.ย." / withYear "9 ธ.ค. 2569" */
    ymd: (ymd: string, withYear = true) => (/^\d{4}-\d{2}-\d{2}$/.test(ymd) ? `${dm(ymd)}${withYear ? ` ${y(ymd)}` : ""}` : ymd),
  };
}

/** กล่องแจ้ง (ภาพ 06b `.note`) — tone: เทา (ค่าเริ่ม) · accent · danger */
export function ChNote({ children, tone, testid, role, id }: { children: ReactNode; tone?: "accent" | "danger"; testid?: string; role?: string; id?: string }) {
  const box =
    tone === "accent"
      ? "border-[color:var(--color-accent-soft)] bg-[color:var(--color-accent-soft)] text-[color:var(--color-ink)]"
      : tone === "danger"
        ? "border-[color:var(--color-danger)] bg-[color:var(--color-surface)] text-[color:var(--color-ink)]"
        : "border-[color:var(--color-line)] bg-[color:var(--color-surface-2)] text-[color:var(--color-ink-soft)]";
  const ic = tone === "accent" ? "text-[color:var(--color-accent)]" : tone === "danger" ? "text-[color:var(--color-danger)]" : "";
  return (
    <div id={id} data-testid={testid} role={role} className={`flex min-w-0 items-start gap-2.5 rounded-xl border px-3 py-2.5 text-sm ${box}`}>
      <span aria-hidden="true" className={`mt-0.5 grid h-[18px] w-[18px] shrink-0 place-items-center rounded-full border-[1.5px] border-current text-[11px] font-bold ${ic}`}>
        {tone === "danger" ? "!" : "i"}
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5 [overflow-wrap:anywhere]">{children}</div>
    </div>
  );
}

/** บรรทัดข้อผิดพลาดใต้ช่อง (ภาพ 06b `.errl` · role=alert) */
export function ChError({ text, testid }: { text: string | null; testid?: string }) {
  if (!text) return null;
  return (
    <p role="alert" data-testid={testid} className="flex min-w-0 items-start gap-1.5 text-sm text-[color:var(--color-danger)]">
      <span aria-hidden="true" className="mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full bg-[color:var(--color-danger)] text-[11px] font-bold text-white">
        !
      </span>
      <span className="min-w-0 [overflow-wrap:anywhere]">{text}</span>
    </p>
  );
}

/** URL แสดงผล: ตัด https:// · แทรกจุดตัดบรรทัดหลัง / (ไม่ตัดกลางคำที่ 390) */
export function UrlText({ url, refEl, className }: { url: string; refEl?: Ref<HTMLSpanElement>; className?: string }) {
  const shown = url.replace(/^https?:\/\//, "");
  const parts = shown.split("/");
  return (
    <span ref={refEl} className={`min-w-0 ${className ?? ""}`}>
      {parts.map((p, i) => (
        // ส่วนระหว่าง / เป็นก้อนเดียว (inline-block) — ตัดบรรทัดได้หลัง / เท่านั้น · ก้อนที่ยาวเกินบรรทัดจึงตัดใน (กันล้น)
        <span key={i} className="inline-block max-w-full [overflow-wrap:anywhere]">
          {i < parts.length - 1 ? `${p}/` : p}
        </span>
      ))}
    </span>
  );
}
