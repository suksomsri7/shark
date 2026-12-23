// /s/[tenant]/[unit]/ticket/order/[code] — จอ ข หน้าออเดอร์: นาฬิกา · QR พร้อมเพย์ยอดล็อก · ผู้รับ · เงื่อนไข K4/K5 · ตรวจสถานะทุก 10 วิ (ภาพ 02 ข) · RUN TRIPS K1.3 b1
// ทางเข้า platform loadTicketOrder (token จาก tk_ord ของเครื่องนี้) + loadTicketPay (ค้างจ่ายเท่านั้น) · ไม่อยู่ใน tk_ord ⇒ 404 รูปเดียว · หลังขายไม่ตรวจสวิตช์
// PAID ⇒ ตั๋วรายใบ QR `code` แบบหน้าเดิม (คงจน b2) · CANCELLED ⇒ ข้อความตาม cancelReason · K8 (ใบกำกับ) ซ่อน (OQ279 Q11)
// K1.3 b2b ▸ แนบสลิป (ภาพ 02b S1–S16): ฉากตัดสินจากออเดอร์ + loadTicketSlip เสมอ (tb-slip.ts) · มีสลิปที่ร้านรับไว้ ⇒ ไม่ออก QR ไม่มีปุ่มยกเลิก (กันโอนซ้ำ) · จ่ายแล้ว = o.status PAID เท่านั้น ◂
// K1.3 b2c ▸ ข้อความที่บอกให้ติดต่อร้านมีเบอร์/LINE ของร้านตามหลัง (loadTicketContact · ร้านไม่ได้ตั้ง ⇒ ไม่มีบรรทัด) ◂
// 🔴 อ่าน tk_ord ⇒ dynamic (no-store) · ยอด/เวลาจากบริการ (จอไม่คิดเลขเงิน) · ยกเลิก/ลบออกจากเครื่อง = POST
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { QrCode } from "@/components/qr-code";
import { loadTicketContact, loadTicketNames, loadTicketOrder, loadTicketPay, loadTicketSlip } from "@/lib/platform/ticket-buy";
import { SLIP_ACCEPT_TYPES, SLIP_MAX_BYTES } from "@/lib/payment/slip-shared";
import { TbPoll, TbTimer } from "@/components/ticket-buy/TbClient";
import { TbAlert, TbError, TbReach, TbShell, TB_BTN, TB_CARD } from "@/components/ticket-buy/TbShell";
import { TbSlipForm } from "@/components/ticket-buy/TbSlipForm";
import { slipLive, slipMark, slipNote, slipState } from "@/components/ticket-buy/tb-slip";
import { bahtFull, bahtShort, nameIn, tbT, timeText, whenText, type TbT } from "@/components/ticket-buy/tb-i18n";
import { cancelOrderTicketAction, forgetOrdersAction, pollOrderAction, sendSlipAction } from "../../actions";
import { buyInput, buyLocale, isSlipErrorCode, isTicketBuyErrorCode, orderSig, ticketBase } from "../../_buy/req";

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
  const [r, shop] = await Promise.all([loadTicketOrder({ ...input, code }), loadTicketContact(input)]);
  if (!r.ok && r.code === "NOT_FOUND") notFound();
  const base = ticketBase(tenantSlug, unitSlug);
  const self = (l: string) => `${base}/order/${encodeURIComponent(code)}?lang=${l}`;
  const shell = { locale, shopName: shop.ok ? shop.shop.name : null, homeHref: `${base}?lang=${locale}`, langHrefs: { th: self("th"), en: self("en") } };
  const contact = shop.ok ? shop.shop : null;
  const reach = <TbReach contact={contact} t={t} />;
  const poll = pollOrderAction.bind(null, tenantSlug, unitSlug, code);
  if (!r.ok) {
    return (
      <TbShell {...shell}>
        {transient(r.code) ? <TbPoll sig={`retry|${r.code}`} poll={poll} /> : null}
        <div className="mx-auto w-full max-w-[560px]">
          <TbError code={r.code} t={t} contact={contact} />
        </div>
      </TbShell>
    );
  }
  const o = r.order;
  const pending = o.status === "PENDING";
  // ร้านรับสลิปไว้แล้ว ⇒ ไม่ถาม QR/สิทธิ์ส่ง (กันโอนซ้ำ + ประหยัดถังอ่าน) · อื่น ๆ อ่านพร้อมกัน
  const ask = pending && !slipLive(o.slip);
  const [payRead, slipRead, nameRead] = await Promise.all([ask ? loadTicketPay({ ...input, code }) : null, ask ? loadTicketSlip({ ...input, code }) : null, locale === "en" ? loadTicketNames({ ...input, code }) : null]);
  const names = nameIn(nameRead);
  const slip = pending && slipRead?.ok && slipRead.slip ? slipRead.slip : o.slip; // ตัวที่อ่านทีหลังใหม่กว่า
  const live = pending && slipLive(slip);
  const pay = live ? null : payRead; // สลิปเข้าระหว่างอ่านสองครั้ง ⇒ ทิ้ง QR
  const canSubmit = !live && !!slipRead?.ok && slipRead.canSubmit;
  const state = pending ? slipState(slip, slipRead, pay && !pay.ok ? pay.code : null) : null;
  const serr = one(sp.serr);
  const note = pending ? slipNote(serr, one(sp.sat), state, slip, slipRead) : null;
  const qErr = isTicketBuyErrorCode(one(sp.err)) && !isSlipErrorCode(one(sp.err)) ? one(sp.err) : null; // SLIP_PENDING แสดงในส่วนสลิป เฉพาะตอนยังมีสลิปรอ
  const at = slip ? timeText(slip.at, o.serverNow, locale) : "";
  const carry = { lang: locale };
  // QR โหลดไม่ได้ชั่วคราว ⇒ ลายเซ็นไม่ตรงกับสถานะจริง ⇒ ตัวตรวจรอบถัดไปรีเฟรชหน้าให้ QR กลับมาเอง
  const retry = [pay, live ? null : slipRead].some((x) => x && !x.ok && transient(x.code));
  const sig = `${retry ? "retry|" : ""}${orderSig(o)}`;
  const tone = o.status === "PAID" ? "bg-green-100 text-green-800" : o.status === "CANCELLED" ? "bg-gray-200 text-gray-700" : "bg-amber-100 text-amber-800";
  const expiredBox = (
    <section data-testid="tb-pay-expired" role="alert" className={`flex flex-col gap-2 ${TB_CARD}`}>
      <h2 className="text-lg font-semibold">{t(canSubmit ? "slip.lateTitle" : "order.expiredTitle")}</h2>
      <p className="text-base">{t(canSubmit ? "slip.lateBody" : "order.expiredBody")}</p>
      {canSubmit ? null : reach}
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
      {canSubmit ? null : (
        <p data-testid="tb-paynote" className="text-center text-sm text-[color:var(--color-muted)]">
          {t("order.shopConfirms")}
        </p>
      )}
    </section>
  ) : null;
  // ── ส่วนสลิป (K1.3 b2b) ──
  const noteBox = note ? (
    <TbAlert testId="tb-slip-note" code={note} tone={note === "EXISTING" ? "info" : "danger"} reach={reach}>
      {note === "EXISTING" ? t("slip.existing") : t(`slip.err.${note}`) || t(`err.${note}`)}
    </TbAlert>
  ) : null;
  const rejected = state === "REJECTED" || state === "CLOSED" ? slip : null;
  const form = canSubmit ? (
    <TbSlipForm
      locale={locale}
      action={sendSlipAction.bind(null, tenantSlug, unitSlug, code)}
      accept={SLIP_ACCEPT_TYPES.join(",")}
      maxBytes={SLIP_MAX_BYTES}
      seen={slipMark(slip)}
      left={slip && slipRead?.ok ? slipRead.remaining : null}
      showUse={state !== "CLOSED"}
    />
  ) : null;
  // ผลของสลิปใบก่อน/การส่งครั้งล่าสุด อยู่ใต้นาฬิกาเหนือ QR (ภาพ S4 S5 S6 S10) — ไฟล์ใช้ไม่ได้อยู่ติดฟอร์ม (S11)
  const alerts = (
    <>
      {state === "LIMIT" ? (
        <TbAlert testId="tb-slip-limit" code="SLIP_LIMIT" reach={reach}>
          {t("slip.state.LIMIT", { code: o.code })}
        </TbAlert>
      ) : null}
      {rejected && note !== "SLIP_CONTACT_SHOP" ? <TbAlert testId="tb-slip-rejected" reach={reach}>{t(slipRead?.ok && !canSubmit ? "slip.rejectedOff" : "slip.state.REJECTED", { time: at })}</TbAlert> : null}
      {note !== "INVALID" ? noteBox : null}
    </>
  );
  const payPart = pay ? (
    <>
      {pay.ok ? null : alerts}
      {!pay.ok ? (
        pay.code === "TOO_LATE" ? (
          expiredBox
        ) : (
          <div data-testid="tb-pay-stop" data-code={pay.code}>
            {state === "CLOSED" ? (
              <TbAlert testId="tb-error" code={pay.code}>
                {t("slip.state.CLOSED")}
              </TbAlert>
            ) : (
              <TbError code={pay.code} t={t} contact={contact} />
            )}
          </div>
        )
      ) : (
        <TbTimer key={pay.payBy} serverNow={pay.serverNow} until={pay.payBy} label={t("order.payWithin")} live={<>{alerts}{payBox}</>} expired={<>{alerts}{expiredBox}</>} />
      )}
    </>
  ) : null;
  const slipPart = live ? (
    <>
      {o.holdExpiresAt ? (
        <p data-testid="tb-slip-until" data-until={o.holdExpiresAt} className="flex items-center gap-1.5 text-sm font-semibold text-[color:var(--color-accent)]">
          <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="12" cy="12" r="9" />
            <path d="M12 7v5l3 2" />
          </svg>
          {t("slip.seatUntil", { time: timeText(o.holdExpiresAt, o.serverNow, locale) })}
        </p>
      ) : null}
      {one(sp.err) === "SLIP_PENDING" ? (
        <TbAlert testId="tb-error" code="SLIP_PENDING">
          {t("err.SLIP_PENDING")}
        </TbAlert>
      ) : null}
      {noteBox}
      <section role="status" className={`flex flex-col gap-2 ${TB_CARD}`}>
        <h2 className="text-lg font-semibold">{t(`slip.state.${state}`)}</h2>
        <p className="text-base text-[color:var(--color-ink-soft)]">{state === "APPROVED" ? t("slip.approvedHint") : t("slip.waitingSent", { time: whenText(slip?.at ?? o.serverNow, locale) })}</p>
        {state === "WAITING" ? <p className="text-sm text-[color:var(--color-muted)]">{t("slip.waitingHint")}</p> : reach}
      </section>
      <div className="text-sm text-[color:var(--color-muted)]">
        <p>{t("slip.noCancel")}</p>
        {reach}
      </div>
    </>
  ) : (
    <>
      {payPart}
      {note === "INVALID" ? noteBox : null}
      {form && state === "CLOSED" ? (
        <details open={note !== null} className={TB_CARD}>
          <summary className="min-h-11 cursor-pointer content-center text-sm font-medium">{t("slip.closedOpen")}</summary>
          <div className="mt-3 flex flex-col gap-2.5">
            <p className="text-sm text-[color:var(--color-ink-soft)]">{t("slip.closedBody")}</p>
            {reach}
            {form}
          </div>
        </details>
      ) : form ? (
        <section className={`flex flex-col gap-2.5 ${TB_CARD}`}>
          <h2 className="text-lg font-semibold">{t("slip.state.NONE")}</h2>
          {form}
        </section>
      ) : null}
    </>
  );
  // ร้านได้สลิปไว้แต่ออเดอร์ถูกยกเลิก (S14) · งานถูกยกเลิก ⇒ คงเหตุนั้นไว้ด้วย
  const received = o.status === "CANCELLED" && slipLive(o.slip);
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
          {qErr ? <TbError code={qErr} t={t} contact={contact} /> : null}

          {pending ? (
            state ? (
              <div data-testid="tb-slip" data-state={state} data-left={slipRead?.ok ? slipRead.remaining : undefined} className="flex flex-col gap-4">
                {slipPart}
              </div>
            ) : (
              slipPart
            )
          ) : null}

          {o.status === "PAID" ? (
            <section data-testid="tb-tickets" className="flex flex-col gap-3">
              <p className="text-center text-sm font-medium text-green-700">{t("order.paid")}</p>
              {o.tickets.map((x, i) => (
                <div key={x.code} data-testid="tb-ticket" data-code={x.code} data-status={x.status} className={`flex items-center gap-4 ${TB_CARD}`}>
                  <QrCode value={x.code} size={120} />
                  <div className="min-w-0">
                    <div className="break-words text-base font-semibold">{t("order.ticketNo", { type: names.type(x.typeName), i: i + 1, n: o.tickets.length })}</div>
                    <div className="break-all text-sm text-[color:var(--color-muted)]">{x.code}</div>
                    <span className="mt-1 inline-block rounded-lg border px-2 py-0.5 text-sm font-medium">{t(`order.ticketStatus.${x.status}`)}</span>
                  </div>
                </div>
              ))}
            </section>
          ) : null}

          {o.status === "CANCELLED" ? (
            <section data-testid="tb-cancelled" data-reason={o.cancelReason ?? ""} data-slip={received ? "received" : undefined} role="status" className={`flex flex-col gap-3 ${TB_CARD}`}>
              <p className="text-base">{received && o.cancelReason !== "EVENT_CANCELLED" ? t("slip.cancelled") : t(`order.cancelled.${o.cancelReason ?? "SHOP"}`) || t("order.cancelled.SHOP")}</p>
              {received ? <p className="text-base font-semibold">{t("slip.received", { time: at })}</p> : null}
              {o.slip && !received ? <p className="text-base">{t("slip.failed", { time: at })}</p> : null}
              {serr === "STATE_CHANGED" && !received ? <p data-testid="tb-slip-notreceived" className="text-base font-semibold">{t("slip.notReceived")}</p> : null}
              {reach}
              <a href={`${base}?lang=${locale}`} className="text-sm font-semibold underline">
                {t("order.buyMore")}
              </a>
            </section>
          ) : null}

          {pending && !live ? (
            <div className="flex flex-col gap-2">
              <PostButton action={cancelOrderTicketAction.bind(null, tenantSlug, unitSlug, code)} hidden={carry} testId="tb-cancel" label={t("order.cancel")} />
              <p className="text-xs text-[color:var(--color-muted)]">{t("order.cancelHint")}</p>
              {reach}
            </div>
          ) : null}
          <div className="flex flex-col gap-2">
            <PostButton action={forgetOrdersAction.bind(null, tenantSlug, unitSlug)} hidden={carry} testId="tb-forget" label={t("order.forget")} />
            <p className="text-xs text-[color:var(--color-muted)]">{t(o.status === "PAID" ? "order.forgetHintPaid" : "order.forgetHint")}</p>
          </div>
        </div>

        <aside className={`flex min-w-0 flex-col gap-3 lg:sticky lg:top-6 lg:self-start ${TB_CARD}`}>
          <h2 className="break-words text-lg font-semibold">{names.event(o.eventName)}</h2>
          <p className="text-sm text-[color:var(--color-ink-soft)]">{whenText(o.session.startsAt, locale)}</p>
          {o.phoneMasked ? <p data-testid="tb-phone-masked" className="text-sm text-[color:var(--color-ink-soft)]">{t("order.phone", { phone: o.phoneMasked })}</p> : null}
          <ul className="flex flex-col gap-2 border-t pt-3">
            {o.lines.map((l, i) => (
              <li key={i} data-testid="tb-line" className="text-base text-[color:var(--color-ink-soft)]">
                {names.type(l.typeName)} {l.qty} × {bahtShort(l.unitSatang)}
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
