// components/book/BookShell.tsx — เปลือกของหน้าจองสาธารณะ (หัวร้าน + ตราสินค้า + สลับภาษา) · RUN TRIPS W1.1a
// แสดงผลเท่านั้น · สีตราสินค้าผ่าน publicThemeStyle (ห้ามประกอบตัวแปรสีเอง) · lang ของหน้าอยู่ที่กล่องนอกสุด (html lang มาจากคุกกี้ของแอป)
import type { ReactNode } from "react";
import { contrastRatio, hexToRgb, isHex } from "@/lib/branding/color";
import { publicThemeStyle } from "@/lib/branding/public";
import type { BookBrandVM, BookLocale } from "@/lib/platform/trips-public-core";
import { bookT } from "./book-i18n";

type Props = {
  brand: BookBrandVM;
  locale: BookLocale;
  /** ลิงก์หน้ารายการของร้าน (สร้างด้วย bookHref ที่ผู้เรียก) */
  homeHref: string;
  /** ลิงก์ของหน้าเดียวกันในแต่ละภาษา (คงพารามิเตอร์อื่น) */
  langHrefs: { th: string; en: string };
  /** เว้นท้ายหน้าเผื่อแถบล่างติดจอของมือถือ */
  bottomBar?: boolean;
  /** TRIPS A1.8b ▸ แถบ "จองผ่าน …" (ลิงก์ขายของเอเจนซี่ที่ใช้ได้ ∧ แสดงชื่อ · ตัวโหลดตัดสิน) — ไม่มี ⇒ ไม่มีแถบ ◂ */
  agent?: { name: string } | null;
  children: ReactNode;
};

const LANG_BASE = "inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg px-3 text-sm font-medium";
const LANG_ON = "bg-[color:var(--color-accent)] text-[color:var(--color-accent-fg)]";
const LANG_OFF = "border bg-[color:var(--color-surface)] text-[color:var(--color-ink)]";
/** ปุ่ม/ลิงก์ที่โฟกัสไม่ถูกแถบล่างติดจอ (จอเล็กกว่า xl) บัง — ข้อความลูกของ <style> (ไม่ใช่ dangerouslySetInnerHTML) */
const SCROLL_PAD = "html:has([data-book-bottombar]){scroll-padding-bottom:7rem}@media(min-width:1280px){html:has([data-book-bottombar]){scroll-padding-bottom:0}}";
const INK = "var(--color-ink)";
const hexOf = (c: number[]): string => `#${c.map((v) => v.toString(16).padStart(2, "0")).join("")}`;

/**
 * TRIPS W1.5a ▸ สีแบรนด์ที่ใช้เป็น "ตัวอักษร" (`ink` ≥ 4.5 กับ #fafafa และพื้นทินท์ 8%) และ "ขอบบอกสภาพ" (`line` ≥ 3 กับ #ffffff และ #fafafa)
 * ผ่านอยู่แล้ว ⇒ สีเดิม · ไม่งั้นคูณ R G B ด้วย k = 0.95 … 0.20 (คงเฉด) ตัวแรกที่ผ่าน · ไม่มี/hex ผิดรูป ⇒ var(--color-ink) · ไม่มีสี ⇒ null (ไม่ตั้งตัวแปร ⇒ ใช้ --color-accent)
 * ปุ่มพื้นสีแบรนด์ไม่ผ่านตัวนี้ (G7 · หนี้ branding) ◂
 */
export function bookAccentOf(hex: string | null): { ink: string | null; line: string | null } {
  if (!hex) return { ink: null, line: null };
  if (!isHex(hex)) return { ink: INK, line: INK };
  const rgb = hexToRgb(hex);
  const soft = hexOf(rgb.map((v) => Math.round(255 + 0.08 * (v - 255))));
  const pick = (need: number, bgs: string[]): string => {
    for (let i = 0; i <= 16; i++) {
      const k = (100 - 5 * i) / 100;
      const c = hexOf(rgb.map((v) => Math.round(v * k)));
      if (bgs.every((bg) => contrastRatio(c, bg) >= need)) return c;
    }
    return INK;
  };
  return { ink: pick(4.5, ["#fafafa", soft]), line: pick(3, ["#ffffff", "#fafafa"]) };
}

export function BookShell({ brand, locale, homeHref, langHrefs, bottomBar, agent, children }: Props) {
  const t = bookT(locale);
  const theme = publicThemeStyle({ displayName: brand.name, logoUrl: brand.logoUrl, brandColor: brand.brandColor, brandFg: brand.brandFg });
  const accent = bookAccentOf(brand.brandColor);
  const style = { ...theme, ...(accent.ink ? { "--book-accent-ink": accent.ink } : {}), ...(accent.line ? { "--book-accent-line": accent.line } : {}) } as typeof theme;
  return (
    <div data-testid="book-shell" data-book-shell lang={locale} style={style} className={`min-h-screen bg-[color:var(--color-surface-2)] text-[color:var(--color-ink)] ${bottomBar ? "pb-28 xl:pb-10" : "pb-10"}`}>
      <style>{SCROLL_PAD}</style>
      <header className="border-b bg-[color:var(--color-surface)]">
        <div className="mx-auto flex w-full max-w-[1360px] items-center justify-between gap-3 px-4 py-3 lg:px-10">
          <a data-testid="book-brand" href={homeHref} title={t("shell.brandHome")} className="flex min-h-11 min-w-0 items-center gap-3">
            {brand.logoUrl ? <img src={brand.logoUrl} alt="" width={40} height={40} decoding="async" className="h-10 w-10 shrink-0 rounded-lg object-contain" /> : null}
            <span className="truncate text-base font-semibold">{brand.name}</span>
          </a>
          <nav aria-label={t("shell.langLabel")} className="flex shrink-0 items-center gap-2">
            <a data-testid="book-lang-th" href={langHrefs.th} lang="th" aria-current={locale === "th" ? "true" : undefined} className={`${LANG_BASE} ${locale === "th" ? LANG_ON : LANG_OFF}`}>
              {t("shell.langTh")}
            </a>
            <a data-testid="book-lang-en" href={langHrefs.en} lang="en" aria-current={locale === "en" ? "true" : undefined} className={`${LANG_BASE} ${locale === "en" ? LANG_ON : LANG_OFF}`}>
              {t("shell.langEn")}
            </a>
          </nav>
        </div>
      </header>
      {agent?.name ? <BookAgentBar name={agent.name} shop={brand.name} locale={locale} /> : null}
      <main className="mx-auto w-full max-w-[1360px] px-4 pt-5 lg:px-10 lg:pt-8">{children}</main>
    </div>
  );
}

/** TRIPS A1.8b ▸ แถบ "จองผ่าน <เอเจนซี่>" ใต้หัวร้าน (ภาพ 04b ก.1 · D11 วงกลมอักษรแรก · ไม่มีโลโก้/อัตราคอมฯ) — ร้านยังเป็นผู้ขายและรับเงิน ◂ */
function BookAgentBar({ name, shop, locale }: { name: string; shop: string; locale: BookLocale }) {
  const t = bookT(locale);
  const initial = Array.from(name.trim())[0] ?? "";
  const [pre, post] = t("agent.bar", { agent: "\u0000" }).split("\u0000");
  return (
    <div data-testid="book-agent-bar" className="border-b bg-[color:var(--color-surface)]">
      <div className="mx-auto flex w-full max-w-[1360px] flex-wrap items-center gap-x-2 gap-y-0.5 px-4 py-2.5 text-sm lg:px-10">
        <span aria-hidden="true" className="grid h-7 w-7 shrink-0 place-items-center rounded-full border text-[13px] font-semibold text-[color:var(--color-ink-soft)]">
          {initial}
        </span>
        <span className="min-w-0 break-words">
          {pre}
          <b data-testid="book-agent-name" className="font-semibold">
            {name}
          </b>
          {post}
        </span>
        <span className="min-w-0 break-words text-[color:var(--color-muted)]">· {t("agent.seller", { shop })}</span>
      </div>
    </div>
  );
}

/** กล่องข้อความเต็มหน้า (ไม่พบ / ถี่เกิน) — ไม่มีข้อมูลร้าน · สองภาษาในหน้าเดียว */
export function BookNoticeFrame({ testId, children }: { testId: string; children: ReactNode }) {
  return (
    <div data-testid={testId} className="flex min-h-screen items-center justify-center bg-[color:var(--color-surface-2)] px-4 py-10 text-[color:var(--color-ink)]">
      <div className="w-full max-w-md rounded-2xl border bg-[color:var(--color-surface)] p-6">{children}</div>
    </div>
  );
}
