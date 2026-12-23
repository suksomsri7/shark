// components/ticket-buy/TbShell.tsx — เปลือกของหน้าซื้อตั๋วสาธารณะ (หัวร้าน + สลับภาษา) · RUN TRIPS K1.3 b1 · ภาพ 02 ก/ข
// แสดงผลเท่านั้น · ชื่อร้านมาจาก platform (loadTicketShop.shop.name) — ไม่มี ⇒ หัวไม่มีชื่อ
import type { ReactNode } from "react";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { tbT, type TbLocale, type TbT } from "./tb-i18n";

export function TbShell({ locale, shopName, homeHref, langHrefs, title, bottomPad, children }: { locale: TbLocale; shopName: string | null; homeHref: string; langHrefs: { th: string; en: string }; title?: string; bottomPad?: boolean; children: ReactNode }) {
  const t = tbT(locale);
  return (
    <div data-testid="tb-shell" lang={locale} className={`min-h-screen bg-[color:var(--color-surface-2)] text-[color:var(--color-ink)] ${bottomPad ? "pb-32 lg:pb-10" : "pb-10"}`}>
      <header className="border-b bg-[color:var(--color-surface)]">
        <div className="mx-auto flex w-full max-w-[1120px] items-center justify-between gap-3 px-4 py-3 lg:px-8">
          <a data-testid="tb-home" href={homeHref} className="flex min-h-11 min-w-0 items-center gap-2" title={t("shell.secure")}>
            <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="2">
              <rect x="5" y="11" width="14" height="9" rx="2" />
              <path d="M8 11V8a4 4 0 0 1 8 0v3" />
            </svg>
            <span data-testid="tb-shop-name" className="truncate text-base font-semibold">
              {shopName ?? ""}
            </span>
            {title ? <span className="hidden truncate text-sm text-[color:var(--color-muted)] sm:inline">· {title}</span> : null}
          </a>
          <nav aria-label={t("shell.lang")} className="shrink-0">
            <LanguageSwitcher locale={locale} hrefs={langHrefs} />
          </nav>
        </div>
      </header>
      <main className="mx-auto w-full max-w-[1120px] px-4 pt-5 lg:px-8 lg:pt-8">{children}</main>
    </div>
  );
}

/** ช่องทางติดต่อร้านจาก platform loadTicketContact (K1.3 b2c) · ร้านไม่ได้ตั้ง ⇒ null ทั้งคู่ */
export type TbContact = { phone: string | null; line: string | null } | null;
/** ข้อความที่บอกให้ลูกค้าติดต่อร้าน (สองภาษา) ⇒ ต้องมีช่องทางตามหลัง — ดูจากข้อความเองเพื่อไม่ให้รหัส/ข้อความใหม่ตกหล่น */
export const asksShop = (text: string): boolean => /ติดต่อร้าน|contact the shop/i.test(text);
/** บรรทัดเบอร์ + LINE ของร้าน (กดได้) · ไม่มีสักช่องทาง ⇒ ไม่แสดงอะไรเลย */
export function TbReach({ contact, t }: { contact: TbContact; t: TbT }) {
  if (!contact?.phone && !contact?.line) return null;
  const link = "inline-flex min-h-11 items-center font-semibold underline";
  return (
    <span data-testid="tb-contact" className="flex flex-wrap gap-x-4 text-sm">
      {contact.phone ? (
        <a data-testid="tb-contact-phone" href={`tel:${contact.phone.replace(/[^\d+]/g, "")}`} className={link}>
          {t("reach.phone", { phone: contact.phone })}
        </a>
      ) : null}
      {contact.line ? (
        <a data-testid="tb-contact-line" href={`https://line.me/R/ti/p/${contact.line}`} target="_blank" rel="noreferrer" className={link}>
          {t("reach.line", { line: contact.line })}
        </a>
      ) : null}
    </span>
  );
}

/** กล่องแจ้งผลพลาดจากรหัสลูกค้า (19 ตัว) — ข้อความจาก ticket.json buy.err.* */
export function TbError({ code, t, field, contact = null, children }: { code: string; t: TbT; field?: string | null; contact?: TbContact; children?: ReactNode }) {
  const text = field === "phone" ? t("err.phone") : t(`err.${code}`) || t("err.BUSY");
  return (
    <div data-testid="tb-error" data-code={code} role="alert" className="flex flex-col gap-2 rounded-2xl border border-[color:var(--color-danger)] bg-[color:var(--color-surface)] px-4 py-3 text-sm text-[color:var(--color-danger)]">
      <p>{text}</p>
      {asksShop(text) ? <TbReach contact={contact} t={t} /> : null}
      {children}
    </div>
  );
}

/** กล่องแจ้งผลแบบมีไอคอน (ภาพ 02b) · danger = ต้องทำอะไรต่อ · info = แจ้งให้ทราบ */
export function TbAlert({ testId, code, tone = "danger", reach, children }: { testId: string; code?: string; tone?: "danger" | "info"; /** ช่องทางติดต่อ — แสดงเมื่อข้อความบอกให้ติดต่อร้าน */ reach?: ReactNode; children: ReactNode }) {
  const bad = tone === "danger";
  return (
    <div data-testid={testId} data-code={code} role={bad ? "alert" : "status"} className={`flex gap-2.5 rounded-2xl border px-4 py-3 text-sm ${bad ? "border-[color:var(--color-danger)] bg-[color:var(--color-surface)] text-[color:var(--color-danger)]" : "border-transparent bg-[color:var(--color-accent-soft)] text-[color:var(--color-accent)]"}`}>
      <svg aria-hidden="true" viewBox="0 0 24 24" className="mt-0.5 h-[18px] w-[18px] shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        {bad ? <path d="M12 4 3 20h18zM12 10v4M12 17v.4" /> : <path d="M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M12 7v5l3 2" />}
      </svg>
      <div className="min-w-0 break-words">
        {children}
        {typeof children === "string" && asksShop(children) ? reach : null}
      </div>
    </div>
  );
}

export const TB_CTA = "inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-[color:var(--color-ink)] px-5 text-base font-semibold text-[color:var(--color-surface)] disabled:opacity-40";
export const TB_BTN = "inline-flex min-h-11 w-full items-center justify-center rounded-xl border bg-[color:var(--color-surface)] px-4 text-sm font-medium";
export const TB_CARD = "rounded-2xl border bg-[color:var(--color-surface)] p-4 lg:p-5";
