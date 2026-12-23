// /s/[tenant]/[unit]/ticket/checkout — จอ ข ขั้นยืนยัน: สรุปที่ถือ + นาฬิกาถือ + เบอร์/ชื่อ + PDPA สั้น (ภาพ 02 ข) · RUN TRIPS K1.3 b1 (ใบ K1.3 §4 ข · §4.1)
// ทางเข้า platform loadTicketCheckout (อ่าน tk_hold ของเครื่องนี้) · ไม่มี/หมดเวลา ⇒ HOLD_EXPIRED · hold เป็นออเดอร์แล้ว ⇒ {orderCode} ⇒ ไปหน้าออเดอร์ (§4.1)
//   หน้า GET ตั้งคุกกี้ไม่ได้ ⇒ กรณี orderCode ส่งฟอร์มอัตโนมัติไป syncCheckoutAction (ตั้ง tk_ord + ลบ tk_hold ตามผล แล้ว redirect)
// 🔴 อ่าน tk_hold ⇒ dynamic (no-store) · ยอดทุกตัวจาก VM ของบริการ (จอไม่คิดเลขเงิน) · ปุ่มยกเลิก/เลือกใหม่ = POST (releaseTicketAction)
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { loadTicketCheckout, loadTicketContact, loadTicketNames } from "@/lib/platform/ticket-buy";
import { TbAutoSubmit, TbTimer } from "@/components/ticket-buy/TbClient";
import { TbError, TbShell, TB_BTN, TB_CARD, TB_CTA } from "@/components/ticket-buy/TbShell";
import { bahtFull, bahtShort, nameIn, tbT, whenText, type TbT } from "@/components/ticket-buy/tb-i18n";
import { confirmTicketAction, releaseTicketAction, syncCheckoutAction } from "../actions";
import { buyInput, buyLocale, isSlipErrorCode, isTicketBuyErrorCode, lastOrder, ticketBase } from "../_buy/req";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { robots: { index: false, follow: false } };

type Props = { params: Promise<{ tenantSlug: string; unitSlug: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };
const one = (v: string | string[] | undefined): string => (typeof v === "string" ? v : "");
const REF_RE = /^[A-Za-z0-9_-]{22}$/;
const INPUT = "min-h-12 w-full rounded-xl border bg-[color:var(--color-surface)] px-3 text-base aria-[invalid=true]:border-2 aria-[invalid=true]:border-[color:var(--color-danger)]";

function Again({ t, action, hidden, testId = "tb-rehold", label, primary }: { t: TbT; action: (fd: FormData) => void | Promise<void>; hidden: Record<string, string>; testId?: string; label?: string; primary?: boolean }) {
  return (
    <form action={action}>
      {Object.entries(hidden).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      <button data-testid={testId} type="submit" className={primary ? TB_CTA : TB_BTN}>
        {label ?? t("checkout.rehold")}
      </button>
    </form>
  );
}

export default async function TicketCheckoutPage(props: Props) {
  const { tenantSlug, unitSlug } = await props.params;
  const sp = await props.searchParams;
  const locale = await buyLocale(sp.lang);
  const t = tbT(locale);
  const input = await buyInput(tenantSlug, unitSlug);
  const [r, shop] = await Promise.all([loadTicketCheckout(input), loadTicketContact(input)]);
  if (!r.ok && r.code === "NOT_FOUND") notFound();
  const base = ticketBase(tenantSlug, unitSlug);
  const e = REF_RE.test(one(sp.e)) ? one(sp.e) : "";
  const self = (l: string) => `${base}/checkout?${e ? `e=${e}&` : ""}lang=${l}`;
  const shell = { locale, shopName: shop.ok ? shop.shop.name : null, homeHref: `${base}?lang=${locale}`, langHrefs: { th: self("th"), en: self("en") }, title: t("checkout.title") };
  const contact = shop.ok ? shop.shop : null; // K1.3 b2c ▸ ช่องทางติดต่อร้านใต้ข้อความที่บอกให้ติดต่อร้าน ◂
  const carry = { lang: locale, ...(e ? { e } : {}) };
  const release = releaseTicketAction.bind(null, tenantSlug, unitSlug);
  const qErr = isTicketBuyErrorCode(one(sp.err)) && !isSlipErrorCode(one(sp.err)) ? one(sp.err) : null;

  // ── hold นี้เป็นออเดอร์แล้ว ⇒ ตั้งคุกกี้ผ่าน action แล้วไปหน้าออเดอร์ ──
  if (r.ok && "orderCode" in r) {
    return (
      <TbShell {...shell}>
        <form data-testid="tb-sync" action={syncCheckoutAction.bind(null, tenantSlug, unitSlug)} className={`mx-auto flex w-full max-w-[560px] flex-col gap-3 ${TB_CARD}`}>
          {Object.entries(carry).map(([k, v]) => (
            <input key={k} type="hidden" name={k} value={v} />
          ))}
          <p className="text-base">{t("checkout.going")}</p>
          <button type="submit" className={TB_CTA}>
            {t("checkout.goOrder")}
          </button>
          <TbAutoSubmit />
        </form>
      </TbShell>
    );
  }

  // ── หมดเวลา / ใช้ต่อไม่ได้ ──
  const last = await lastOrder();
  const expiredBox = (
    <section data-testid="tb-expired" role="alert" className={`flex flex-col gap-3 ${TB_CARD}`}>
      <h1 className="text-lg font-semibold">{t("checkout.expiredTitle")}</h1>
      <p className="text-base">{t("checkout.expiredBody")}</p>
      {last ? (
        <p className="text-sm text-[color:var(--color-ink-soft)]">
          {t("checkout.maybeOrdered")}{" "}
          <a data-testid="tb-last-order" href={`${base}/order/${encodeURIComponent(last.code)}?lang=${locale}`} className="font-semibold underline">
            {t("order.viewLast")}
          </a>
        </p>
      ) : null}
      <Again t={t} action={release} hidden={carry} testId="tb-again" label={t("checkout.again")} primary />
    </section>
  );
  if (!r.ok || qErr === "HOLD_EXPIRED") {
    const code = r.ok ? "HOLD_EXPIRED" : r.code;
    return (
      <TbShell {...shell}>
        <div data-testid="tb-checkout-stop" data-code={code} className="mx-auto flex w-full max-w-[560px] flex-col gap-4">
          {code === "HOLD_EXPIRED" ? (
            expiredBox
          ) : (
            <>
              <TbError code={code} t={t} contact={contact} />
              {code === "PRICE_CHANGED" && typeof r.ok === "boolean" && !r.ok && typeof r.totalSatang === "number" ? <p className="text-base font-semibold tabular-nums">{t("order.total")} {bahtFull(r.totalSatang)}</p> : null}
              <Again t={t} action={release} hidden={carry} testId="tb-again" label={t("checkout.again")} primary />
            </>
          )}
        </div>
      </TbShell>
    );
  }

  const vm = r.vm;
  const names = nameIn(locale === "en" ? await loadTicketNames(input) : null);
  const phoneBad = qErr === "INVALID" && one(sp.f) === "phone";
  return (
    <TbShell {...shell}>
      <div data-testid="tb-checkout" className="mx-auto grid w-full max-w-[1000px] grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-8">
        <div className="flex min-w-0 flex-col gap-4">
          <header className="flex flex-wrap items-center justify-between gap-2">
            <h1 className="text-2xl font-semibold">{t("checkout.title")}</h1>
          </header>
          <TbTimer
            serverNow={r.serverNow}
            until={vm.expiresAt}
            label={t("checkout.holdFor")}
            expired={expiredBox}
            live={
              <div className="flex flex-col gap-4">
                {qErr ? <TbError code={qErr} t={t} field={phoneBad ? "phone" : null} contact={contact} /> : null}
                <form action={confirmTicketAction.bind(null, tenantSlug, unitSlug)} className={`flex flex-col gap-4 ${TB_CARD}`}>
                  <input type="hidden" name="nonce" value={r.nonce} />
                  <input type="hidden" name="seen" value={String(vm.totalSatang)} />
                  {Object.entries(carry).map(([k, v]) => (
                    <input key={k} type="hidden" name={k} value={v} />
                  ))}
                  <label className="flex flex-col gap-1.5">
                    <span className="text-sm font-medium">{t("checkout.phone")}</span>
                    <input data-testid="tb-phone" name="phone" type="tel" required minLength={9} maxLength={20} autoComplete="tel" inputMode="tel" aria-invalid={phoneBad ? "true" : undefined} className={INPUT} />
                    <span className="text-xs text-[color:var(--color-muted)]">{t("checkout.phoneHint")}</span>
                  </label>
                  <label className="flex flex-col gap-1.5">
                    <span className="text-sm font-medium">
                      {t("checkout.name")} <span className="font-normal text-[color:var(--color-muted)]">({t("checkout.optional")})</span>
                    </span>
                    <input data-testid="tb-name" name="name" type="text" maxLength={100} autoComplete="name" className={INPUT} />
                  </label>
                  <p data-testid="tb-pdpa" className="text-sm text-[color:var(--color-ink-soft)]">
                    {t("checkout.pdpa")}
                  </p>
                  <button data-testid="tb-confirm" type="submit" className={TB_CTA}>
                    {t("checkout.submit")}
                  </button>
                </form>
                <Again t={t} action={release} hidden={carry} />
              </div>
            }
          />
        </div>
        <aside className={`flex min-w-0 flex-col gap-3 lg:sticky lg:top-6 lg:self-start ${TB_CARD}`}>
          <h2 data-testid="tb-sum-event" className="break-words text-lg font-semibold">
            {names.event(vm.eventName)}
          </h2>
          <p className="text-sm text-[color:var(--color-ink-soft)]">{whenText(vm.session.startsAt, locale)}</p>
          <ul className="flex flex-col gap-2 border-t pt-3">
            {vm.lines.map((l, i) => (
              <li key={i} data-testid="tb-line" data-qty={l.qty} data-unit={l.unitSatang} className="flex items-baseline justify-between gap-3 text-base">
                <span className="min-w-0 break-words text-[color:var(--color-ink-soft)]">
                  {names.type(l.typeName)} {l.qty} × {bahtShort(l.unitSatang)}
                </span>
              </li>
            ))}
          </ul>
          <div className="flex items-baseline justify-between gap-3 border-t pt-3">
            <span className="text-base font-semibold">{t("checkout.total")}</span>
            <span data-testid="tb-total" data-satang={vm.totalSatang} className="text-2xl font-semibold tabular-nums">
              {bahtFull(vm.totalSatang)}
            </span>
          </div>
        </aside>
      </div>
    </TbShell>
  );
}
