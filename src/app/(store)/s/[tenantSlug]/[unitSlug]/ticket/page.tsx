// /s/[tenant]/[unit]/ticket — รายการงานที่ขายตั๋วออนไลน์ (สาธารณะ · ไม่ล็อกอิน) · RUN TRIPS K1.3 b1 (ใบ K1.3 §4 ก · แทนหน้าเดิม §3.5)
// ทางเข้าเดียวคือ platform loadTicketShop (ถัง → ร้าน → สวิตช์ ticket.sell.onlineEnabled → กุญแจ) · สวิตช์ปิด/ไม่พบ ⇒ 404 (ไม่มีหน้า)
// ปุ่มสลับภาษา (LanguageSwitcher) อยู่ใน TbShell · ภาษา = ?lang → คุกกี้ lang → ไทย
// หน้า GET ตั้งคุกกี้ไม่ได้ (Next) — คุกกี้เครื่องที่ platform ออกให้ที่นี่ถูกออกใหม่ตอนกดถือ (server action)
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { resolveLocale } from "@/lib/i18n";
import { loadTicketShop } from "@/lib/platform/ticket-buy";
import { TbError, TbShell, TB_CARD } from "@/components/ticket-buy/TbShell";
import { bahtShort, tbT, whenText, ymdTh } from "@/components/ticket-buy/tb-i18n";
import { buyInput, buyLocale, lastOrder, ticketBase } from "./_buy/req";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { robots: { index: false, follow: false } };

type Props = { params: Promise<{ tenantSlug: string; unitSlug: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function TicketShopPage(props: Props) {
  const { tenantSlug, unitSlug } = await props.params;
  const sp = await props.searchParams;
  const locale = resolveLocale(await buyLocale(sp.lang));
  const t = tbT(locale);
  const r = await loadTicketShop(await buyInput(tenantSlug, unitSlug));
  if (!r.ok && r.code === "NOT_FOUND") notFound();
  const base = ticketBase(tenantSlug, unitSlug);
  const lq = `lang=${locale}`;
  const shell = { locale, shopName: r.ok ? r.shop.name : null, homeHref: `${base}?${lq}`, langHrefs: { th: `${base}?lang=th`, en: `${base}?lang=en` } };
  if (!r.ok) {
    return (
      <TbShell {...shell}>
        <TbError code={r.code} t={t} />
      </TbShell>
    );
  }
  const last = await lastOrder();
  return (
    <TbShell {...shell}>
      <div data-testid="tb-shop" className="mx-auto flex w-full max-w-[760px] flex-col gap-4">
        <h1 className="text-2xl font-semibold">{t("shop.title")}</h1>
        {last ? (
          <a data-testid="tb-last-order" href={`${base}/order/${encodeURIComponent(last.code)}?${lq}`} className="text-sm font-semibold underline">
            {t("order.viewLast")}
          </a>
        ) : null}
        {r.events.length === 0 ? (
          <p data-testid="tb-shop-empty" className={`${TB_CARD} text-center text-sm text-[color:var(--color-muted)]`}>
            {t("shop.empty")}
          </p>
        ) : (
          <ul className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {r.events.map((e) => {
              const name = locale === "en" && e.nameEn ? e.nameEn : e.name;
              return (
                <li key={e.ref}>
                  <a data-testid="tb-event-card" data-ref={e.ref} href={`${base}/e/${e.ref}?from=${ymdTh(e.nextStartsAt)}&${lq}`} className={`${TB_CARD} flex h-full flex-col gap-2 hover:bg-[color:var(--color-surface-2)]`}>
                    {e.cover ? <img src={e.cover} alt="" className="aspect-[16/9] w-full rounded-xl object-cover" /> : null}
                    <span className="break-words text-lg font-semibold">{name}</span>
                    {e.venue ? <span className="break-words text-sm text-[color:var(--color-muted)]">{e.venue}</span> : null}
                    <span className="text-sm text-[color:var(--color-ink-soft)]">{t("shop.next", { when: whenText(e.nextStartsAt, locale) })}</span>
                    <span className="mt-auto flex items-center justify-between gap-2 pt-1">
                      {e.minPriceSatang > 0 ? (
                        <span data-testid="tb-event-price" className="text-base font-semibold tabular-nums">
                          {t("shop.from", { price: bahtShort(e.minPriceSatang) })}
                        </span>
                      ) : null}
                      <span className="ml-auto text-sm font-medium underline">{t("shop.choose")}</span>
                    </span>
                  </a>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </TbShell>
  );
}
