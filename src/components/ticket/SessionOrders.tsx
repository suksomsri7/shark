"use client";
// ─────────────────────────────────────────────────────────────
// components/ticket/SessionOrders.tsx — B5 ออเดอร์ของรอบ (ภาพ 26-ticket-shop-sell · listSessionOrders · แบ่งหน้า 20)
//   รับเงิน = markPaidAs (ปุ่มแสดงตาม row.canMarkPaid = PENDING ∧ สิทธิ์ ∧ อีเวนต์ไม่ยกเลิก · Q12) · ยกเลิก = cancelOrderAs (กล่องยืนยัน)
//   ยอดเงินแสดงเมื่อ showMoney (MINOR-9) · ยอดมาจากแถว VM ตรงตัว
//   K1.3 b2a ▸ สลิปรอตรวจ (orders.slipWaiting · slipApplying = รอคิวลงเงิน) ⇒ ธง + ลิงก์ไปคิวสลิปแทนปุ่มรับเงิน (ภาพ 02c Q3)
// ─────────────────────────────────────────────────────────────
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { cancelOrderAction, markPaidAction } from "@/lib/modules/ticket/actions";
import { ErrorNotice } from "./ErrorNotice";
import { baht, isFail, type EventVM, type Fail, type OrderRow, type OrdersVM, callSafe } from "./fmt";
import { BTN_GHOST, BTN_PRIMARY, Chip, LINK, Modal, Note, Icon } from "./ui";

const PAGE = 20;

export default function SessionOrders({ unitSlug, vm, sessionLabel, orders, day, sessionId, showMoney, canCancel }: { unitSlug: string; vm: EventVM; sessionLabel: string; orders: OrdersVM; day: string; sessionId: string; showMoney: boolean; canCancel: boolean }) {
  const t = useTranslations("ticket");
  const router = useRouter();
  const [pending, start] = useTransition();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [err, setErr] = useState<Fail | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<OrderRow | null>(null);
  const href = (p: number) => `/app/u/${unitSlug}/ticket/event/${vm.event.id}?tab=sell&day=${day}&session=${sessionId}${p > 1 ? `&opage=${p}` : ""}`;
  const waiting = new Set(orders.slipWaiting ?? []);
  const applying = new Set((orders.slipApplying ?? []).filter((id) => !waiting.has(id)));
  const slipBusy = (id: string) => waiting.has(id) || applying.has(id);
  const from = orders.total === 0 ? 0 : (orders.page - 1) * PAGE + 1;
  const to = Math.min(orders.total, (orders.page - 1) * PAGE + orders.rows.length);
  const act = (o: OrderRow, kind: "pay" | "cancel") => {
    if (busyId) return;
    setBusyId(o.id);
    start(async () => {
      setErr(null);
      setDone(null);
      try {
        const r = await callSafe((): Promise<unknown> => (kind === "pay" ? markPaidAction(unitSlug, { orderId: o.id }) : cancelOrderAction(unitSlug, { orderId: o.id })));
        setConfirm(null);
        if (isFail(r)) setErr(r.code === "UNKNOWN_RESULT" ? { ...r, reason: "ORDERS" } : r); // K1.2h ▸ ข้อความคำตอบหายของตาราง (ไม่มี requestId) ◂
        else setDone(kind === "pay" ? t("orders.paid") : t("orders.cancelled"));
        router.refresh();
      } finally {
        setBusyId(null);
      }
    });
  };
  const tone = (s: string) => (s === "PAID" ? "strong" : s === "CANCELLED" ? "danger" : "muted");
  return (
    <section data-testid="ticket-orders" data-total={orders.total} className="@container min-w-0 overflow-hidden rounded-xl border bg-[color:var(--color-surface)]">
      <div className="flex flex-wrap items-baseline gap-x-2 px-5 py-4">
        <b>{t("orders.title")}</b>
        <span className="text-xs font-semibold text-[color:var(--color-muted)]">{t("orders.sub", { session: sessionLabel, n: orders.total })}</span>
      </div>
      {(err || done) && (
        <div className="px-5 pb-3">
          <ErrorNotice error={err} testId="ticket-order-error" />
          {done && <Note tone="accent" icon={<Icon.Check />} testId="ticket-order-done" title={done} />}
        </div>
      )}
      <div className={`hidden gap-3 bg-[color:var(--color-surface-2)] px-5 py-2.5 text-xs font-semibold text-[color:var(--color-muted)] @2xl:grid ${showMoney ? COLS : COLS_NM}`}>
        <span>{t("orders.order")}</span>
        <span>{t("orders.buyer")}</span>
        <span className="text-right">{t("orders.tickets")}</span>
        {showMoney && <span className="text-right">{t("orders.amount")}</span>}
        <span>{t("orders.status")}</span>
        <span />
      </div>
      {orders.rows.length === 0 && <p className="border-t px-5 py-8 text-center text-sm text-[color:var(--color-muted)]">{t("orders.empty")}</p>}
      {orders.rows.map((o) => (
        <div key={o.id} data-testid="ticket-order-row" data-order={o.id} data-status={o.status} className={`flex flex-col gap-1.5 border-t px-5 py-3 text-sm @2xl:grid @2xl:items-center @2xl:gap-3 ${showMoney ? COLS : COLS_NM}`}>
          <div className="min-w-0">
            <span className="text-xs text-[color:var(--color-muted)] @2xl:hidden">{t("orders.order")} · </span><b data-testid="ticket-order-no" className="[overflow-wrap:anywhere] @2xl:block">{o.orderNo}</b>
            <span className="block text-xs text-[color:var(--color-muted)]">{t(`group.${o.group}`)}</span>
          </div>
          <span className="min-w-0 [overflow-wrap:anywhere]"><span className="text-xs text-[color:var(--color-muted)] @2xl:hidden">{t("orders.buyer")} · </span>{o.buyerName}</span>
          <span className="tabular-nums @2xl:text-right"><span className="text-xs text-[color:var(--color-muted)] @2xl:hidden">{t("orders.tickets")} · </span>{t("common.tickets", { n: o.qty })}</span>
          {showMoney && o.totalSatang !== null && (
            <span data-testid="ticket-order-amount" className="tabular-nums @2xl:text-right">
              <span className="text-xs text-[color:var(--color-muted)] @2xl:hidden">{t("orders.amount")} · </span>{baht(o.totalSatang ?? 0)}
            </span>
          )}
          <span className="flex flex-wrap items-center gap-1">
            <span className="text-xs text-[color:var(--color-muted)] @2xl:hidden">{t("orders.status")} · </span><Chip tone={tone(o.status)} testId="ticket-order-status" code={o.status}>
              {t(`orderStatus.${o.status}`)}
            </Chip>
            {slipBusy(o.id) && <Chip tone="accent">{t(waiting.has(o.id) ? "orders.slipWaiting" : "orders.slipApplying")}</Chip>}
          </span>
          <span className="flex flex-wrap justify-start gap-3 @2xl:justify-end">
            {slipBusy(o.id) && (
              <Link data-testid="ticket-order-slip" className={LINK} href={`/app/u/${unitSlug}/ticket/slips`}>
                {t(waiting.has(o.id) ? "orders.goSlip" : "orders.seeSlip")}
              </Link>
            )}
            {o.canMarkPaid && !slipBusy(o.id) && (
              <button type="button" data-testid="ticket-order-pay" disabled={pending} className={LINK} onClick={() => act(o, "pay")}>
                {busyId === o.id ? t("common.working") : t("orders.markPaid")}
              </button>
            )}
            {o.canCancel && canCancel && (
              <button type="button" data-testid="ticket-order-cancel" disabled={pending} className="text-sm text-[color:var(--color-danger)] hover:underline" onClick={() => setConfirm(o)}>
                {t("orders.cancel")}
              </button>
            )}
          </span>
        </div>
      ))}
      <div className="flex items-center justify-between gap-2 border-t px-5 py-3 text-xs text-[color:var(--color-muted)]">
        <span>{t("orders.page", { from, to, total: orders.total })}</span>
        <span className="flex gap-4">
          {orders.page > 1 && (
            <Link scroll={false} className={LINK} href={href(orders.page - 1)}>
              {t("orders.prev")}
            </Link>
          )}
          {to < orders.total && (
            <Link scroll={false} className={LINK} data-testid="ticket-orders-next" href={href(orders.page + 1)}>
              {t("orders.next")}
            </Link>
          )}
        </span>
      </div>
      {confirm && (
        <Modal
          title={t("orders.cancelTitle", { orderNo: confirm.orderNo })}
          onClose={() => setConfirm(null)}
          testId="ticket-confirm"
          footer={
            <>
              <button type="button" className={BTN_GHOST} onClick={() => setConfirm(null)}>
                {t("common.cancel")}
              </button>
              <button type="button" data-testid="ticket-confirm-ok" disabled={pending} className={BTN_PRIMARY} style={{ background: "var(--color-danger)" }} onClick={() => act(confirm, "cancel")}>
                {pending ? t("common.working") : t("common.confirm")}
              </button>
            </>
          }
        >
          <p className="text-sm text-[color:var(--color-muted)]">{confirm.status === "PAID" ? t("orders.cancelPaid") : t("orders.cancelPending")}</p>
          <p className="mt-2 text-sm">
            {confirm.buyerName} · {t("common.tickets", { n: confirm.qty })}
            {showMoney && confirm.totalSatang !== null && ` · ${baht(confirm.totalSatang)}`}
          </p>
        </Modal>
      )}
    </section>
  );
}

const COLS = "@2xl:grid-cols-[minmax(0,1.1fr)_minmax(0,1.2fr)_4.5rem_7rem_6.5rem_8rem] @4xl:grid-cols-[minmax(0,1.1fr)_minmax(0,1.2fr)_4.5rem_7rem_11.5rem_9rem]";
const COLS_NM = "@2xl:grid-cols-[minmax(0,1.1fr)_minmax(0,1.2fr)_4.5rem_6.5rem_8rem] @4xl:grid-cols-[minmax(0,1.1fr)_minmax(0,1.2fr)_4.5rem_11.5rem_9rem]";
