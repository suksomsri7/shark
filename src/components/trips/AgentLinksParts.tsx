"use client";
// TRIPS A1.8b ▸ ชิ้นส่วนร่วมของจอ "ลิงก์ขายของเอเจนซี่" (ภาพ 04b): ค่าคลาส · ตัวจัดวัน (เขตเวลาร้าน · ชื่อเดือน/ปีจาก trips.dates) · ปุ่มคัดลอก · กล่องแจ้ง · ป้ายสถานะ
//   🔴 แสดงผลเท่านั้น · สีจากโทเคนของแอป · ปุ่ม ≥ 44 px · ไม่คิดเงิน (ยอดทุกตัวจาก VM)
import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { useLocale, useTranslations } from "next-intl";
import type { AgentLinkStatus, AgentLinkScopeVM } from "@/lib/modules/agency/links-vm";
import { BTN, BTN_PRIMARY } from "./ProductsScreenParts";
import { formatBaht } from "./trips-shared";

export const AL_CARD = "flex min-w-0 flex-col gap-4 rounded-2xl border border-[color:var(--color-line)] bg-[color:var(--color-surface)] p-4 sm:p-5";
export const AL_H2 = "text-base font-bold text-[color:var(--color-ink)]";
export const AL_SUB = "text-sm text-[color:var(--color-muted)]";
export const AL_LBL = "mb-1 block text-[13px] font-semibold text-[color:var(--color-ink-soft)]";
export const AL_SELECT = "min-h-11 w-full min-w-0 rounded-lg border border-[color:var(--color-line)] bg-[color:var(--color-surface)] px-3 text-sm text-[color:var(--color-ink)]";
export const AL_SEG = "inline-flex max-w-full flex-wrap items-center gap-0.5 rounded-xl border border-[color:var(--color-line)] bg-[color:var(--color-surface-2)] p-1";
export const AL_SEG_ON = "inline-flex min-h-10 items-center whitespace-nowrap rounded-lg bg-[color:var(--color-surface)] px-3 text-sm font-bold text-[color:var(--color-ink)] shadow-[0_0_0_1px_var(--color-line)]";
export const AL_SEG_OFF = "inline-flex min-h-10 items-center whitespace-nowrap rounded-lg px-3 text-sm text-[color:var(--color-ink-soft)] hover:text-[color:var(--color-ink)]";
export const AL_MONO = "font-mono text-[12.5px] leading-snug [overflow-wrap:anywhere]";
export const AL_BTN = BTN;
export const AL_BTN_PRIMARY = BTN_PRIMARY;
export const AL_BTN_DANGER = BTN.replace("text-[color:var(--color-ink)]", "text-[color:var(--color-danger)]");
export const AL_TH = "whitespace-nowrap px-2 py-2.5 text-left text-[13px] font-medium text-[color:var(--color-muted)]";
export const AL_TD = "px-2 py-3 align-top text-sm text-[color:var(--color-ink)]";

/** วันตามเขตเวลาร้าน — ชื่อเดือน/วัน/ปีจาก messages trips.dates.* (เซิร์ฟเวอร์/เบราว์เซอร์ได้ข้อความเดียวกัน) */
export function useAlDates(tz: string) {
  const t = useTranslations("trips");
  const off = Number(t("dates.yearOffset")) || 0;
  const partsOf = (iso: string): string | null => {
    const d = new Date(iso);
    if (!Number.isFinite(d.getTime())) return null;
    try {
      return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
    } catch {
      return iso.slice(0, 10);
    }
  };
  const dm = (ymd: string) => `${Number(ymd.slice(8, 10))} ${t(`dates.mon${Number(ymd.slice(5, 7))}`)}`;
  const y = (ymd: string) => String(Number(ymd.slice(0, 4)) + off);
  const wd = (ymd: string) => t(`dates.wd${new Date(`${ymd}T00:00:00Z`).getUTCDay()}`);
  return {
    /** ISO ⇒ "2 ธ.ค. 2570" */
    date: (iso: string | null) => {
      const p = iso ? partsOf(iso) : null;
      return p ? `${dm(p)} ${y(p)}` : "";
    },
    /** YYYY-MM-DD ⇒ "พ. 3 ธ.ค." */
    travel: (ymd: string) => (/^\d{4}-\d{2}-\d{2}$/.test(ymd) ? `${wd(ymd)} ${dm(ymd)}` : ymd),
    /** ช่วง from–to ⇒ "1–31 ธ.ค. 2569" (เดือนเดียวกัน) */
    range: (from: string, to: string) => (from.slice(0, 7) === to.slice(0, 7) ? `${Number(from.slice(8, 10))}–${dm(to)} ${y(to)}` : `${dm(from)} ${y(from)}–${dm(to)} ${y(to)}`),
  };
}
export const baht = (satang: number) => `฿${formatBaht(satang)}`;

/** ข้อความของขอบเขตลิงก์ (ทั้งร้าน · หน่วย · ทริป) ตามภาษา */
export function useScopeText() {
  const t = useTranslations("trips");
  const en = useLocale() === "en";
  return (s: AgentLinkScopeVM) =>
    s.kind === "SHOP" ? t("agentLinks.scope.shop") : s.kind === "UNIT" ? t("agentLinks.scope.unit", { unit: s.unitName ?? "" }) : t("agentLinks.scope.product", { product: (en ? (s.productTitleEn ?? s.productTitleTh) : s.productTitleTh) ?? s.productSlug ?? "" });
}

/** ป้ายสถานะลิงก์: ใช้ได้ = พื้นทึบ · หมดอายุ = เส้นประเทา · ระงับ = พื้นแดง · เพิกถอน = ขอบแดง */
export function StatusPill({ status }: { status: AgentLinkStatus }) {
  const t = useTranslations("trips");
  const cls =
    status === "ACTIVE"
      ? "bg-[color:var(--color-ink)] text-[color:var(--color-surface)] border-transparent"
      : status === "EXPIRED"
        ? "border-dashed border-[color:var(--color-line)] text-[color:var(--color-muted)]"
        : status === "SUSPENDED"
          ? "bg-[color:var(--color-danger)] text-white border-transparent"
          : "border-[color:var(--color-danger)] text-[color:var(--color-danger)]";
  return <span className={`inline-flex w-fit shrink-0 items-center whitespace-nowrap rounded-full border-[1.5px] px-2.5 py-0.5 text-[13px] font-bold ${cls}`}>{t(`agentLinks.status.${status}`)}</span>;
}

/** คัดลอกข้อความ: navigator.clipboard → execCommand (http ธรรมดา) → เลือกข้อความบนจอให้คัดลอกเอง */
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

/** กล่องแจ้ง (เทา · accent · danger · เข้ม) */
export function AlNote({ children, tone, testid, role }: { children: ReactNode; tone?: "accent" | "danger" | "strong"; testid?: string; role?: string }) {
  const box =
    tone === "accent"
      ? "border-[color:var(--color-accent-soft)] bg-[color:var(--color-accent-soft)] text-[color:var(--color-ink)]"
      : tone === "danger"
        ? "border-[color:var(--color-danger)] bg-[color:var(--color-surface)] text-[color:var(--color-ink)]"
        : tone === "strong"
          ? "border-2 border-[color:var(--color-ink)] bg-[color:var(--color-surface)] text-[color:var(--color-ink)]"
          : "border-[color:var(--color-line)] bg-[color:var(--color-surface-2)] text-[color:var(--color-ink-soft)]";
  const ic = tone === "accent" ? "border-current text-[color:var(--color-accent)]" : tone === "strong" ? "bg-[color:var(--color-ink)] text-[color:var(--color-surface)] border-transparent" : "border-current";
  return (
    <div data-testid={testid} role={role} className={`flex min-w-0 items-start gap-2.5 rounded-xl border px-3 py-2.5 text-sm ${box}`}>
      <span aria-hidden="true" className={`mt-0.5 grid h-[18px] w-[18px] shrink-0 place-items-center rounded-full border-[1.5px] text-[11px] font-bold ${ic}`}>
        {tone === "strong" || tone === "danger" ? "!" : "i"}
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5 [overflow-wrap:anywhere]">{children}</div>
    </div>
  );
}

/** บรรทัดข้อผิดพลาด (role=alert) */
export function AlError({ text, testid, id }: { text: string | null; testid?: string; id?: string }) {
  if (!text) return null;
  return (
    <p role="alert" id={id} data-testid={testid} className="flex min-w-0 items-start gap-1.5 text-sm text-[color:var(--color-danger)]">
      <span aria-hidden="true" className="mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full bg-[color:var(--color-danger)] text-[11px] font-bold text-white">
        !
      </span>
      <span className="min-w-0 [overflow-wrap:anywhere]">{text}</span>
    </p>
  );
}

/** URL แสดงผล: ตัด https:// · ตัดบรรทัดได้หลัง / และหลัง ? (ไม่ตัดกลางคำ) */
export function UrlText({ url }: { url: string }) {
  const shown = url.replace(/^https?:\/\//, "");
  const parts = shown.split(/(?<=[/?])/);
  return (
    <>
      {parts.map((p, i) => (
        <span key={i} className="inline-block max-w-full [overflow-wrap:anywhere]">
          {p}
        </span>
      ))}
    </>
  );
}

/**
 * TRIPS A1.8b รอบแก้ ▸ มติรอบ 6 ข้อ 7 (m-5): กล่องโต้ตอบ — กักโฟกัสในกล่อง (Tab/Shift+Tab วน) · Esc ปิดเฉพาะเมื่อไม่ busy ·
 * ปิดแล้วคืนโฟกัสให้ปุ่มที่เปิด (ถ้ายังอยู่ในหน้า) ◂
 */
export function useDialogFocus(box: RefObject<HTMLElement | null>, o: { busy: boolean; onClose: () => void }) {
  const busy = useRef(o.busy);
  const close = useRef(o.onClose);
  useEffect(() => {
    busy.current = o.busy;
    close.current = o.onClose;
  });
  useEffect(() => {
    const opener = typeof document !== "undefined" && document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const SEL = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';
    const focusables = () => (box.current ? [...box.current.querySelectorAll<HTMLElement>(SEL)].filter((e) => e.offsetParent !== null || e === document.activeElement) : []);
    if (box.current && !box.current.contains(document.activeElement)) (box.current.querySelector<HTMLElement>("[data-autofocus]") ?? focusables()[0])?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        if (!busy.current) close.current();
        return;
      }
      if (e.key !== "Tab" || !box.current) return;
      const f = focusables();
      if (!f.length) return;
      const first = f[0]!, last = f[f.length - 1]!;
      const inside = box.current.contains(document.activeElement);
      if (e.shiftKey && (document.activeElement === first || !inside)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (document.activeElement === last || !inside)) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      if (opener && opener.isConnected) opener.focus();
    };
  }, [box]);
}
