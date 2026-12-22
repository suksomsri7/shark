// /s/[tenant]/[unit]/ticket/order/[code] — จอ ข หน้าออเดอร์: นาฬิกา · QR พร้อมเพย์ยอดล็อก · ผู้รับ · เงื่อนไข K4/K5 · ตรวจสถานะทุก 10 วิ (ภาพ 02 ข) · RUN TRIPS K1.3 b1
// ทางเข้า platform loadTicketOrder (token จาก tk_ord ของเครื่องนี้) + loadTicketPay (ค้างจ่ายเท่านั้น) · ไม่อยู่ใน tk_ord ⇒ 404 รูปเดียว · หลังขายไม่ตรวจสวิตช์
// PAID ⇒ ตั๋วรายใบ QR `code` แบบหน้าเดิม (คงจน b2) · CANCELLED ⇒ ข้อความตาม cancelReason · K8 (ใบกำกับ) ซ่อน (OQ279 Q11)
// 🔴 อ่าน tk_ord ⇒ dynamic (no-store) · ยอด/เวลาจากบริการ (จอไม่คิดเลขเงิน) · ยกเลิก/ลบออกจากเครื่อง = POST
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { QrCode } from "@/components/qr-code";
import { loadTicketOrder, loadTicketPay, loadTicketShop } from "@/lib/platform/ticket-buy";
import { TICKET_BUY_ERROR_CODES } from "@/lib/platform/ticket-buy-core";
import { TbPoll, TbTimer } from "@/components/ticket-buy/TbClient";
import { TbError, TbShell, TB_BTN, TB_CARD } from "@/components/ticket-buy/TbShell";
import { bahtFull, bahtShort, tbT, whenText, type TbT } from "@/components/ticket-buy/tb-i18n";
import { cancelOrderTicketAction, forgetOrdersAction, pollOrderAction } from "../../actions";
import { buyInput, buyLocale, ticketBase } from "../../_buy/req";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { robots: { index: false, follow: false } };

type Props = { params: Promise<{ tenantSlug: string; unitSlug: string; code: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };
const one = (v: string | string[] | undefined): string => (typeof v === "string" ? v : "");
/** สะดุดชั่วคราว (ถังอ่านเต็ม/ระบบไม่ว่าง) ⇒ หน้าต้องฟื้นเอง */
const transient = (c: string): boolean => c === "RATE_LIMITED" || c === "BUSY";
const isRec = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** K4 ข้อความเปลี่ยนรอบจาก snapshot (ค่าตั้ง ticket.change.session {maxTimes, beforeMinutes}) */
function changeText(v: unknown, t: TbT): string {
  const n = isRec(v) && typeof v.maxTimes === "number" ? v.maxTimes : 0;
  const m = isRec(v) && typeof v.beforeMinutes === "number" ? v.beforeMinutes : 0;
  if (!(n > 0)) return t("order.changeNo");
  const before = m > 0 && m % 60 === 0 ? t("order.hours", { n: m / 60 }) : t("order.minutes", { n: m });
  return t("order.change", { n, before });
}

function PostButton({ action, hidden, testId, label }: { action: (fd: FormData) => void | Promise<void>; hidden: Record<string, string>; testId: string; label: string }) {
  return (
    <form action={action}>
      {Object.entries(hidden).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      <button data-testid={testId} type="submit" className={TB_BTN}>
        {label}
      </button>
    </form>
  );
}

export default async function TicketOrderPage(props: Props) {
  const { tenantSlug, unitSlug, code } = await props.params;
  const sp = await props.searchParams;
  const locale = await buyLocale(sp.lang);
  const t = tbT(locale);
  const input = await buyInput(tenantSlug, unitSlug);
  const [r, shop] = await Promise.all([loadTicketOrder({ ...input, code }), loadTicketShop(input)]);
  if (!r.ok && r.code === "NOT_FOUND") notFound();
  const base = ticketBase(tenantSlug, unitSlug);
  const self = (l: string) => `${base}/order/${encodeURIComponent(code)}?lang=${l}`;
  const shell = { locale, shopName: shop.ok ? shop.shop.name : null, homeHref: `${base}?lang=${locale}`, langHrefs: { th: self("th"), en: self("en") } };
  const poll = pollOrderAction.bind(null, tenantSlug, unitSlug, code);
  if (!r.ok) {
    return (
      <TbShell {...shell}>
        {transient(r.code) ? <TbPoll sig={`retry|${r.code}`} poll={poll} /> : null}
        <div className="mx-auto w-full max-w-[560px]">
          <TbError code={r.code} t={t} />
        </div>
      </TbShell>
    );
  }
  const o = r.order;
  const pending = o.status === "PENDING";
  const pay = pending ? await loadTicketPay({ ...input, code }) : null;
  const qErr = (TICKET_BUY_ERROR_CODES as readonly string[]).includes(one(sp.err)) ? one(sp.err) : null;
  const carry = { lang: locale };
  // QR โหลดไม่ได้ชั่วคราว ⇒ ลายเซ็นไม่ตรงกับสถานะจริง ⇒ ตัวตรวจรอบถัดไปรีเฟรชหน้าให้ QR กลับมาเอง
  const sig = `${pay && !pay.ok && transient(pay.code) ? "retry|" : ""}${o.status}|${o.holdExpiresAt ?? ""}|${o.tickets.length}`;
  const tone = o.status === "PAID" ? "bg-green-100 text-green-800" : o.status === "CANCELLED" ? "bg-gray-200 text-gray-700" : "bg-amber-100 text-amber-800";
  const expiredBox = (
    <section data-testid="tb-pay-expired" role="alert" className={`flex flex-col gap-2 ${TB_CARD}`}>
      <h2 className="text-lg font-semibold">{t("order.expiredTitle")}</h2>
      <p className="text-base">{t("order.expiredBody")}</p>
    </section>
  );
  const payBox = pay && pay.ok ? (
    <section data-testid="tb-pay" className={`flex flex-col items-center gap-3 ${TB_CARD}`}>
      <p className="text-sm font-medium">{t("order.scan")}</p>
      <img data-testid="tb-pay-qr" src={pay.qrSvgDataUrl} alt="PromptPay QR" width={220} height={220} className="h-[220px] w-[220px] max-w-full" />
      <p data-testid="tb-amount" data-satang={pay.amountSatang} className="text-3xl font-semibold tabular-nums">
        {bahtFull(pay.amountSatang)}
      </p>
      <p data-testid="tb-receiver" className="break-words text-center text-sm text-[color:var(--color-ink-soft)]">
        {t("order.receiver", { name: pay.receiverName })}
      </p>
      <p data-testid="tb-paynote" className="text-center text-sm text-[color:var(--color-muted)]">
        {t("order.shopConfirms")}
      </p>
    </section>
  ) : null;
  return (
    <TbShell {...shell}>
      {pending ? <TbPoll sig={sig} poll={poll} /> : null}
      <div data-testid="tb-order" data-status={o.status} data-code={o.code} data-reason={o.cancelReason ?? ""} className="mx-auto grid w-full max-w-[1000px] grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-8">
        <div className="flex min-w-0 flex-col gap-4">
          <header className="flex flex-wrap items-center justify-between gap-2">
            <h1 className="break-all text-2xl font-semibold">{t("order.title", { code: o.code })}</h1>
            <span data-testid="tb-status" className={`rounded-full px-3 py-1 text-sm font-medium ${tone}`}>
              {t(`order.status.${o.status}`) || t("order.status.PENDING")}
            </span>
          </header>
          {qErr ? <TbError code={qErr} t={t} /> : null}

          {pending && pay && !pay.ok ? (
            pay.code === "TOO_LATE" ? (
              expiredBox
            ) : (
              <div data-testid="tb-pay-stop" data-code={pay.code}>
                <TbError code={pay.code} t={t} />
              </div>
            )
          ) : null}
          {pending && pay && pay.ok ? (
            <TbTimer serverNow={pay.serverNow} until={pay.payBy} label={t("order.payWithin")} live={payBox} expired={expiredBox} />
          ) : null}

          {o.status === "PAID" ? (
            <section data-testid="tb-tickets" className="flex flex-col gap-3">
              <p className="text-center text-sm font-medium text-green-700">{t("order.paid")}</p>
              {o.tickets.map((x, i) => (
                <div key={x.code} data-testid="tb-ticket" data-code={x.code} data-status={x.status} className={`flex items-center gap-4 ${TB_CARD}`}>
                  <QrCode value={x.code} size={120} />
                  <div className="min-w-0">
                    <div className="break-words text-base font-semibold">{t("order.ticketNo", { type: x.typeName, i: i + 1, n: o.tickets.length })}</div>
                    <div className="break-all text-sm text-[color:var(--color-muted)]">{x.code}</div>
                    <span className="mt-1 inline-block rounded-lg border px-2 py-0.5 text-sm font-medium">{t(`order.ticketStatus.${x.status}`)}</span>
                  </div>
                </div>
              ))}
            </section>
          ) : null}

          {o.status === "CANCELLED" ? (
            <section data-testid="tb-cancelled" data-reason={o.cancelReason ?? ""} role="status" className={`flex flex-col gap-3 ${TB_CARD}`}>
              <p className="text-base">{t(`order.cancelled.${o.cancelReason ?? "SHOP"}`) || t("order.cancelled.SHOP")}</p>
              <a href={`${base}?lang=${locale}`} className="text-sm font-semibold underline">
                {t("order.buyMore")}
              </a>
            </section>
          ) : null}

          {pending ? (
            <div className="flex flex-col gap-2">
              <PostButton action={cancelOrderTicketAction.bind(null, tenantSlug, unitSlug, code)} hidden={carry} testId="tb-cancel" label={t("order.cancel")} />
              <p className="text-xs text-[color:var(--color-muted)]">{t("order.cancelHint")}</p>
            </div>
          ) : null}
          <div className="flex flex-col gap-2">
            <PostButton action={forgetOrdersAction.bind(null, tenantSlug, unitSlug)} hidden={carry} testId="tb-forget" label={t("order.forget")} />
            <p className="text-xs text-[color:var(--color-muted)]">{t(o.status === "PAID" ? "order.forgetHintPaid" : "order.forgetHint")}</p>
          </div>
        </div>

        <aside className={`flex min-w-0 flex-col gap-3 lg:sticky lg:top-6 lg:self-start ${TB_CARD}`}>
          <h2 className="break-words text-lg font-semibold">{o.eventName}</h2>
          <p className="text-sm text-[color:var(--color-ink-soft)]">{whenText(o.session.startsAt, locale)}</p>
          {o.phoneMasked ? <p data-testid="tb-phone-masked" className="text-sm text-[color:var(--color-ink-soft)]">{t("order.phone", { phone: o.phoneMasked })}</p> : null}
          <ul className="flex flex-col gap-2 border-t pt-3">
            {o.lines.map((l, i) => (
              <li key={i} data-testid="tb-line" className="text-base text-[color:var(--color-ink-soft)]">
                {l.typeName} {l.qty} × {bahtShort(l.unitSatang)}
              </li>
            ))}
          </ul>
          <div className="flex items-baseline justify-between gap-3 border-t pt-3">
            <span className="text-base font-semibold">{t("order.total")}</span>
            <span data-testid="tb-total" data-satang={o.totalSatang} className="text-2xl font-semibold tabular-nums">
              {bahtFull(o.totalSatang)}
            </span>
          </div>
          <div data-testid="tb-policy" className="flex flex-col gap-1 rounded-xl bg-[color:var(--color-surface-2)] p-3 text-sm">
            <span className="font-semibold">{t("order.policyTitle")}</span>
            <span data-testid="tb-policy-change">{changeText(o.policy.changeSession, t)}</span>
            <span data-testid="tb-policy-refund">{t(`order.refund.${o.policy.refund}`) || t("order.refund.NO_REFUND")}</span>
          </div>
        </aside>
      </div>
    </TbShell>
  );
}
