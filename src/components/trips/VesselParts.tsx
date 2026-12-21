"use client";
// TRIPS L1.2 b1 ▸ ชิ้นส่วนร่วมของจอเรือ · ประเภทเคบิน · ผังเรือ (ภาพ 09b-vessels/cabin-types/publish/states · ใบ L1.2b-current)
//   แถบย่อยใต้แท็บ "สินค้า" · เส้นทาง · ป้ายสถานะ · กล่องแจ้ง (เทา/น้ำเงิน/แดง) · ข้อความผิดตามรหัสบริการ (หัวข้อ + ทางไปต่อ) · กล่องโต้ตอบ · แถบ "บนมือถือดูได้อย่างเดียว"
//   🔴 แสดงผลเท่านั้น · สีจากโทเคนของแอป (จานสีภาพ 09: แดง = ทำต่อไม่ได้ · เส้นดำ = ข้อมูล/สำเร็จ · น้ำเงิน = ร่าง/เวอร์ชันใหม่) · ปุ่ม ≥ 44 px · มือถือ ≤ 640 = ดูอย่างเดียว (ปุ่มแก้ใช้ VM_EDIT ซ่อน)
import { useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useDialogFocus } from "./AgentLinksParts";
import { BTN, BTN_PRIMARY, useYmd } from "./ProductsScreenParts";
import { formatBaht } from "./trips-shared";

export { BTN, BTN_PRIMARY, useYmd };
export const BTN_DANGER = BTN.replace("text-[color:var(--color-ink)]", "text-[color:var(--color-danger)]").replace("border-[color:var(--color-line)]", "border-[color:var(--color-danger)]");
export const BTN_SM = "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg border border-[color:var(--color-line)] bg-[color:var(--color-surface)] px-3 text-sm text-[color:var(--color-ink)] hover:bg-[color:var(--color-surface-2)] disabled:cursor-not-allowed disabled:text-[color:var(--color-muted)]";
export const V_CARD = "flex min-w-0 flex-col gap-4 rounded-2xl border border-[color:var(--color-line)] bg-[color:var(--color-surface)] p-5 sm:p-6";
export const V_H1 = "text-xl font-bold text-[color:var(--color-ink)]";
export const V_H2 = "text-base font-bold text-[color:var(--color-ink)]";
export const V_SUB = "text-sm text-[color:var(--color-muted)]";
export const V_LBL = "text-sm font-bold text-[color:var(--color-ink)]";
export const V_INPUT = "input min-h-12 w-full min-w-0 text-sm";
/** ซ่อนบนมือถือ (≤ 640 = ดูอย่างเดียวทั้งหมวดเรือ · มติข้อ 4) */
export const V_EDIT = "max-sm:hidden";
export const V_MOBILE = "sm:hidden";

type Rec = Record<string, unknown>;
export const isRec = (v: unknown): v is Rec => typeof v === "object" && v !== null && !Array.isArray(v);
/** คีย์กันซ้ำใหม่ทุกคำขอ (มติข้อ 6) */
export const newIdemKey = (tag: string) => `${tag}-${typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`}`;
export const baht = (minor: number) => `฿${formatBaht(minor).replace(/\.00$/, "")}`;

/** ชื่อสองภาษา {th,en} ⇒ ตามภาษาจอ (ภาษาที่ว่าง ⇒ อีกภาษา) */
export function useName() {
  const en = useLocale() === "en";
  return (n: unknown, fallback = ""): string => {
    if (typeof n === "string") return n;
    if (!isRec(n)) return fallback;
    const th = typeof n.th === "string" ? n.th : "";
    const e = typeof n.en === "string" ? n.en : "";
    return (en ? e || th : th || e) || fallback;
  };
}

// ═══════════════ ไอคอน (เส้น 1.6 · ตามภาพ 09) ═══════════════
const IC: Record<string, ReactNode> = {
  ship: <path d="M3 17h18l-2 4H5l-2-4Zm2-1 1-6h12l1 6M9 10V6h6v4M12 3v3" />,
  image: <path d="M4 5h16v14H4zM4 15l4-4 4 4 3-3 5 5M15 9h.01" />,
  lock: <path d="M6 11h12v9H6zM8 11V8a4 4 0 0 1 8 0v3" />,
  eye: <path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12Zm10 3a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z" />,
  warn: <path d="M12 4 2 20h20L12 4Zm0 6v4m0 3h.01" />,
  check: <path d="m5 12 4 4 10-10" />,
  copy: <path d="M8 8h11v11H8zM5 16V5h11" />,
  archive: <path d="M4 5h16v4H4zM5 9v10h14V9M10 13h4" />,
  upload: <path d="M12 15V4m-4 4 4-4 4 4M5 15v4h14v-4" />,
  clock: <path d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Zm0-13v5l3 2" />,
  pin: <path d="M9 3h6l-1 6 3 3H7l3-3-1-6Zm3 9v9" />,
  tag: <path d="M3 12V4h8l10 10-8 8L3 12Zm5-4h.01" />,
  plus: <path d="M12 5v14M5 12h14" />,
  cal: <path d="M4 6h16v14H4zM4 10h16M8 3v4m8-4v4" />,
  arrow: <path d="M5 12h14m-5-5 5 5-5 5" />,
  reload: <path d="M20 11a8 8 0 1 0-2 6m2-6V5m0 6h-6" />,
  more: <path d="M5 12h.01M12 12h.01M19 12h.01" />,
  x: <path d="M6 6l12 12M18 6 6 18" />,
};
export function Icon({ name, className = "h-4 w-4" }: { name: keyof typeof IC | string; className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className={`${className} shrink-0`} fill="none" stroke="currentColor" strokeWidth={name === "more" ? 3 : 1.6} strokeLinecap="round" strokeLinejoin="round">
      {IC[name] ?? null}
    </svg>
  );
}

// ═══════════════ แถบย่อย "สินค้า" (มติภาพ 09b ข้อ 5.1 · ไม่เพิ่มแท็บใน TripsNav) ═══════════════
export type ProductsSubKey = "products" | "vessels" | "cabinTypes" | "suppliers"; // TRIPS S1.1 b1 ▸ + ผู้ให้บริการ (Q9 ใต้แท็บสินค้า) ◂
export function ProductsSubNav({ unitSlug, active }: { unitSlug: string; active: ProductsSubKey }) {
  const t = useTranslations("trips.vessels");
  const base = `/app/u/${unitSlug}/trips/products`;
  const items: { key: ProductsSubKey; href: string }[] = [
    { key: "products", href: base },
    { key: "vessels", href: `${base}/vessels` },
    { key: "cabinTypes", href: `${base}/vessels/cabin-types` },
    { key: "suppliers", href: `${base}/suppliers` }, // TRIPS S1.1 b1 ◂
  ];
  return (
    <nav data-testid="trips-products-subnav" aria-label={t("sub.aria")} className="flex min-w-0 items-end gap-1 overflow-x-auto border-b border-[color:var(--color-line)]">
      {items.map((it) => {
        const on = it.key === active;
        return (
          <a
            key={it.key}
            href={it.href}
            data-testid={`trips-products-sub-${it.key}`}
            aria-current={on ? "page" : undefined}
            className={`-mb-px inline-flex min-h-11 items-center whitespace-nowrap border-b-2 px-4 text-sm ${on ? "border-[color:var(--color-accent)] font-bold text-[color:var(--color-ink)]" : "border-transparent text-[color:var(--color-ink-soft)] hover:text-[color:var(--color-ink)]"}`}
          >
            {t(`sub.${it.key}`)}
          </a>
        );
      })}
    </nav>
  );
}

export function Crumbs({ items }: { items: { label: string; href?: string }[] }) {
  return (
    <p data-testid="trips-vessel-crumbs" className="flex min-w-0 flex-wrap items-center gap-1 text-[13px] text-[color:var(--color-muted)]">
      {items.map((it, i) => (
        <span key={i} className="inline-flex items-center gap-1">
          {i > 0 ? <span aria-hidden="true">›</span> : null}
          {it.href ? (
            <a href={it.href} className="hover:text-[color:var(--color-ink)] hover:underline">
              {it.label}
            </a>
          ) : (
            <span>{it.label}</span>
          )}
        </span>
      ))}
    </p>
  );
}

// ═══════════════ ป้าย ═══════════════
/** ป้ายสถานะ: tone ink = เส้นดำหนา (ใช้งาน/ใช้อยู่) · blue = ร่าง/รอเริ่ม · muted = เก็บแล้ว/เลิกใช้ · red = ยังไม่ได้เลือก */
export function Tag({ tone, children, testid }: { tone: "ink" | "blue" | "muted" | "red"; children: ReactNode; testid?: string }) {
  const cls =
    tone === "ink"
      ? "border-[1.5px] border-[color:var(--color-ink)] font-bold text-[color:var(--color-ink)]"
      : tone === "blue"
        ? "border-[1.5px] border-[color:var(--color-accent)] bg-[color:var(--color-accent-soft)] font-bold text-[color:var(--color-accent)]"
        : tone === "red"
          ? "border-[1.5px] border-[color:var(--color-danger)] font-bold text-[color:var(--color-danger)]"
          : "border border-[color:var(--color-line)] text-[color:var(--color-muted)]";
  return (
    <span data-testid={testid} data-tone={tone} className={`inline-flex w-fit shrink-0 items-center whitespace-nowrap rounded-lg px-2.5 py-0.5 text-[13px] ${cls}`}>
      {children}
    </span>
  );
}

// ═══════════════ กล่องแจ้ง ═══════════════
export function Note({ icon = "lock", title, children, tone = "grey", testid, action }: { icon?: string; title?: ReactNode; children?: ReactNode; tone?: "grey" | "blue" | "red" | "ink"; testid?: string; action?: ReactNode }) {
  const box =
    tone === "blue"
      ? "bg-[color:var(--color-accent-soft)] text-[color:var(--color-accent)]"
      : tone === "red"
        ? "border border-[color:var(--color-danger)] bg-[color:var(--color-surface)]"
        : tone === "ink"
          ? "border-[1.5px] border-[color:var(--color-ink)] bg-[color:var(--color-surface)]"
          : "bg-[color:var(--color-surface-2)]";
  const head = tone === "red" ? "text-[color:var(--color-danger)]" : tone === "blue" ? "text-[color:var(--color-accent)]" : "text-[color:var(--color-ink)]";
  const body = tone === "blue" ? "text-[color:var(--color-accent)]" : "text-[color:var(--color-ink-soft)]";
  return (
    <div data-testid={testid} role={tone === "red" ? "alert" : undefined} className={`flex min-w-0 flex-col gap-3 rounded-xl px-4 py-3 sm:flex-row sm:items-start ${box}`}>
      <div className="flex min-w-0 flex-1 items-start gap-2.5">
        <span className={`mt-0.5 ${head}`}>
          <Icon name={icon} />
        </span>
        <div className="flex min-w-0 flex-col gap-0.5">
          {title ? <b className={`text-sm font-bold ${head}`}>{title}</b> : null}
          {children ? <div className={`text-[13px] leading-relaxed ${body}`}>{children}</div> : null}
        </div>
      </div>
      {action ? <div className="flex shrink-0 flex-col gap-2 sm:items-end">{action}</div> : null}
    </div>
  );
}

/** แถบ "บนมือถือดูได้อย่างเดียว" (เห็นเฉพาะ ≤ 640) */
export function MobileNote({ what }: { what: string }) {
  const t = useTranslations("trips.vessels.mobile");
  return (
    <div className={V_MOBILE} data-testid="trips-vessel-mobile-note">
      <Note icon="eye" title={t("title")}>
        {what} {t("w")}
      </Note>
    </div>
  );
}

// ═══════════════ ข้อความผิดตามรหัส (09b-deckplan §4 · ทุกรหัสมีไทย+อังกฤษ) ═══════════════
export const VESSEL_CODES = [
  "INVALID_INPUT", "NOT_FOUND", "UNIT_NOT_TRIPS", "FORBIDDEN", "STALE", "IDEMPOTENCY_MISMATCH", "BUSY", "DUPLICATE_CODE", "PLAN_INVALID", "PLAN_LOCKED", "NOT_DRAFT", "DRAFT_NOT_EMPTY",
  "EFFECTIVE_IN_PAST", "EFFECTIVE_NOT_AFTER", "REPOINT_NOT_READY", "VESSEL_IN_USE", "VESSEL_ARCHIVED", "OVER_MAX_GUESTS", "RESOURCE_INVALID", "RESOURCE_TAKEN", "FILE_INVALID", "CABIN_TYPE_IN_USE",
  "CABIN_TYPE_OTHER_VESSEL", "IN_USE", "IMPACT_UNRESOLVED", "IMPACT_CHANGED", "REPOINT_TOO_MANY", "VERSION_STILL_CURRENT", "RETIRE_BLOCKED",
] as const;
export type VFail = { ok: false; code: string; message?: string; details?: Rec };
export const isFail = (x: unknown): x is VFail => isRec(x) && x.ok === false && typeof x.code === "string";

export function useErrText() {
  const t = useTranslations("trips.vessels.err");
  return (code: string, vars: Record<string, string> = {}) => {
    const k = (VESSEL_CODES as readonly string[]).includes(code) ? code : "UNKNOWN";
    return { code: k, title: t(`${k}.title`), next: t(`${k}.next`, { date: vars.date ?? "—" }) };
  };
}
/** ข้อความผิดใกล้ปุ่มที่กด: หัวข้อ (สิ่งที่เกิด) + บรรทัดสอง (ทางไปต่อ) · ข้อความเจาะจงของบริการ (ไทย) แสดงเพิ่มบนจอไทยเมื่อไม่ซ้ำ */
export function ErrBox({ fail, vars, testid = "trips-vessel-error", extra }: { fail: VFail | null; vars?: Record<string, string>; testid?: string; extra?: ReactNode }) {
  const tx = useErrText();
  const th = useLocale() === "th";
  if (!fail) return null;
  const e = tx(fail.code, vars);
  const own = th && fail.message && fail.message !== e.title ? fail.message : null;
  return (
    <div data-testid={testid} data-code={e.code} role="alert" className="flex min-w-0 items-start gap-2.5 rounded-xl border border-[color:var(--color-danger)] bg-[color:var(--color-surface)] px-4 py-3">
      <span className="mt-0.5 text-[color:var(--color-danger)]">
        <Icon name="warn" />
      </span>
      <div className="flex min-w-0 flex-col gap-0.5">
        <b className="text-sm font-bold text-[color:var(--color-danger)]">{e.title}</b>
        <span className="text-[13px] text-[color:var(--color-ink-soft)]">{e.next}</span>
        {own ? <span className="text-[13px] text-[color:var(--color-muted)]">{own}</span> : null}
        {extra}
      </div>
    </div>
  );
}

// ═══════════════ เรียก action ═══════════════
/** เรียก action ทีละครั้ง · คืนผลเต็ม (ให้จอดู code/details เอง) · throw ⇒ ผลพลาด BUSY แบบรู้จัก */
export function useAct() {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [fail, setFail] = useState<VFail | null>(null);
  async function run<T>(tag: string, fn: () => Promise<T>, o: { refresh?: boolean } = {}): Promise<T | VFail> {
    if (busy) return { ok: false, code: "BUSY" };
    setBusy(tag);
    setFail(null);
    try {
      const r = await fn();
      if (isFail(r)) setFail(r);
      else if (o.refresh !== false) router.refresh();
      return r;
    } catch {
      const f: VFail = { ok: false, code: "UNKNOWN" };
      setFail(f);
      return f;
    } finally {
      setBusy(null);
    }
  }
  return { busy, fail, setFail, run, router };
}

// ═══════════════ กล่องโต้ตอบ (ภาพ: หัวข้อ + ปุ่ม × · กักโฟกัส · Esc ปิดเมื่อไม่ busy) ═══════════════
export function VDialog({ title, onClose, busy = false, children, footer, width = "md", testid }: { title: ReactNode; onClose: () => void; busy?: boolean; children: ReactNode; footer?: ReactNode; width?: "sm" | "md" | "lg"; testid?: string }) {
  const t = useTranslations("trips.vessels.common");
  const box = useRef<HTMLDivElement | null>(null);
  useDialogFocus(box, { busy, onClose });
  const w = width === "sm" ? "max-w-[620px]" : width === "lg" ? "max-w-[980px]" : "max-w-[760px]";
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/30 p-0 sm:items-center sm:p-4" role="presentation" onClick={() => !busy && onClose()}>
      <div
        ref={box}
        data-testid={testid}
        role="dialog"
        aria-modal="true"
        aria-label={typeof title === "string" ? title : undefined}
        className={`flex max-h-[92dvh] w-full ${w} flex-col overflow-hidden rounded-t-3xl bg-[color:var(--color-surface)] shadow-2xl sm:rounded-3xl`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex shrink-0 items-start justify-between gap-3 px-6 pb-2 pt-6 sm:px-7">
          <h2 className="text-lg font-bold text-[color:var(--color-ink)]">{title}</h2>
          <button type="button" aria-label={t("close")} disabled={busy} onClick={onClose} className="-mr-2 -mt-1 inline-flex h-11 w-11 items-center justify-center rounded-lg text-[color:var(--color-ink)] hover:bg-[color:var(--color-surface-2)]">
            <Icon name="x" className="h-5 w-5" />
          </button>
        </div>
        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto overscroll-contain px-6 pb-5 pt-2 sm:px-7">{children}</div>
        {footer ? <div className="flex shrink-0 flex-col gap-3 border-t border-[color:var(--color-line)] px-6 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-7">{footer}</div> : null}
      </div>
    </div>
  );
}

/** แถวคู่ "ป้าย — ค่า" ของการ์ดเรือ/รายละเอียดอ่านอย่างเดียว */
export function KV({ k, v, testid }: { k: ReactNode; v: ReactNode; testid?: string }) {
  return (
    <div data-testid={testid} className="flex min-w-0 items-baseline justify-between gap-3 text-sm">
      <span className="shrink-0 text-[color:var(--color-muted)]">{k}</span>
      <span className="min-w-0 text-right text-[color:var(--color-ink)] [overflow-wrap:anywhere]">{v}</span>
    </div>
  );
}

/** ช่องตัวเลข/ข้อความพร้อมหน่วยท้ายช่อง (แบบภาพ "24 คน") */
export function UnitInput({ unit, invalid, ...rest }: React.InputHTMLAttributes<HTMLInputElement> & { unit?: string; invalid?: boolean }) {
  return (
    <span className={`flex min-h-12 w-full min-w-0 items-center rounded-xl border bg-[color:var(--color-surface)] px-4 ${invalid ? "border-[1.5px] border-[color:var(--color-danger)]" : "border-[color:var(--color-line)]"} focus-within:outline focus-within:outline-2 focus-within:outline-[color:var(--color-accent)]`}>
      <input {...rest} aria-invalid={invalid || undefined} className="min-w-0 flex-1 bg-transparent py-2.5 text-sm text-[color:var(--color-ink)] outline-none read-only:text-[color:var(--color-muted)]" />
      {unit ? <span className="shrink-0 pl-2 text-[13px] text-[color:var(--color-muted)]">{unit}</span> : null}
    </span>
  );
}

export function FieldLabel({ label, hint, htmlFor }: { label: string; hint?: string; htmlFor?: string }) {
  return (
    <label htmlFor={htmlFor} className="mb-1.5 flex flex-wrap items-baseline gap-x-2 text-sm">
      <b className="font-bold text-[color:var(--color-ink)]">{label}</b>
      {hint ? <span className="text-[13px] text-[color:var(--color-muted)]">{hint}</span> : null}
    </label>
  );
}
export function FieldErr({ text, testid }: { text: string | null | undefined; testid?: string }) {
  if (!text) return null;
  return (
    <p data-testid={testid} role="alert" className="mt-1 text-[13px] font-bold text-[color:var(--color-danger)]">
      {text}
    </p>
  );
}
export function FieldHint({ text }: { text: string }) {
  return <p className="mt-1 text-[13px] text-[color:var(--color-muted)]">{text}</p>;
}

/** ตัวเลือกแบบการ์ด (radio) — เลือกอยู่ = กรอบดำหนา · ปิด = พื้นเทา + เหตุผล */
export function ChoiceCard({ name, value, checked, disabled, onChange, title, hint, children, testid }: { name: string; value: string; checked: boolean; disabled?: boolean; onChange: (v: string) => void; title: string; hint?: ReactNode; children?: ReactNode; testid?: string }) {
  return (
    <label
      data-testid={testid}
      data-checked={checked ? "1" : "0"}
      className={`flex min-w-0 cursor-pointer flex-col gap-3 rounded-xl px-4 py-3.5 ${checked ? "border-2 border-[color:var(--color-ink)]" : "border border-[color:var(--color-line)]"} ${disabled ? "cursor-not-allowed bg-[color:var(--color-surface-2)]" : ""}`}
    >
      <span className="flex min-w-0 items-start gap-3">
        <input type="radio" name={name} value={value} checked={checked} disabled={disabled} onChange={() => onChange(value)} className="mt-1 h-5 w-5 shrink-0 accent-[color:var(--color-ink)]" />
        <span className="flex min-w-0 flex-col gap-0.5">
          <b className={`text-sm font-bold ${disabled ? "text-[color:var(--color-muted)]" : "text-[color:var(--color-ink)]"}`}>{title}</b>
          {hint ? <span className="text-[13px] text-[color:var(--color-muted)]">{hint}</span> : null}
        </span>
      </span>
      {children ? <span className="block min-w-0 pl-8">{children}</span> : null}
    </label>
  );
}

/** ช่องรูป (อ่านอย่างเดียว · ยังไม่มีตัวเลือกไฟล์ของร้านในหน้านี้ — บอกเหตุผล) */
export function PhotoSlots({ title, count, note, testid }: { title: string; count: number; note: string; testid?: string }) {
  const t = useTranslations("trips.vessels.form");
  const shown = Math.min(count, 2);
  return (
    <section data-testid={testid} className={V_CARD}>
      <div className="flex items-baseline justify-between gap-2">
        <h2 className={V_H2}>{title}</h2>
        <span className="text-[13px] text-[color:var(--color-muted)]">{t("photosN", { n: count })}</span>
      </div>
      {shown ? (
        <div className="grid grid-cols-2 gap-2.5">
          {Array.from({ length: shown }, (_, i) => (
            <span key={i} className="flex aspect-[7/4] items-center justify-center rounded-xl border border-[color:var(--color-line)] bg-[color:var(--color-surface-2)] text-sm text-[color:var(--color-muted)]">
              {i === 0 ? t("photoCover") : count > 2 ? t("photoMore", { n: count - 1 }) : t("photoN", { n: i + 1 })}
            </span>
          ))}
        </div>
      ) : null}
      <div className="flex flex-col items-center gap-1 rounded-xl border-[1.5px] border-dashed border-[color:var(--color-line)] px-4 py-5 text-center">
        <Icon name="image" className="h-5 w-5 text-[color:var(--color-muted)]" />
        <span className="text-[13px] text-[color:var(--color-muted)]">{note}</span>
      </div>
    </section>
  );
}

/** วันนี้/วัน YMD ⇒ ข้อความตามภาษา (ไม่มีวัน ⇒ "—") */
export function useDate() {
  const ymd = useYmd();
  return (d: string | null | undefined, wd = false) => (d && /^\d{4}-\d{2}-\d{2}/.test(d) ? ymd(d.slice(0, 10), wd) : "—");
}
