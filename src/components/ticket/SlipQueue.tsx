"use client";
// ─────────────────────────────────────────────────────────────
// components/ticket/SlipQueue.tsx — คิวตรวจสลิปค่าตั๋ว + รายการ "อนุมัติแล้ว แต่ยังไม่ออกตั๋ว" (K1.3 b2a · ภาพ 02c Q1 Q2 Q4–Q8)
//   ตัดสิน = decideSlipAction (ส่งสถานะออเดอร์ที่พนักงานเห็นกลับไปด้วย · J-6) · รูป = slipImageAction ตอนกด (≤ 300 วิ) · รับเงิน = markPaidAction · จัดการแล้ว = resolveUnappliedAction
// 🔴 (r1) งานถูกยกเลิกแต่ออเดอร์ยังค้างจ่าย (eventClosed) ⇒ เตือนและต้องรับทราบเหมือนออเดอร์ที่ไม่ได้ค้างจ่าย
// 🔴 ยอดเงินทุกตัวมาจากตัวอ่านตรงตัว · ออเดอร์ที่ไม่ได้ค้างจ่าย ⇒ คำเตือน + ต้องติ๊กรับทราบก่อนอนุมัติ · ไม่มีอนุมัติบางส่วน (มติ Q8)
//   ผลของทุกคำสั่งขึ้นที่แถบบนสุด (sticky) เพราะแถวที่ตัดสินแล้วหายไปจากรายการ
// ─────────────────────────────────────────────────────────────
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { decideSlipAction, markPaidAction, resolveUnappliedAction, slipImageAction } from "@/lib/modules/ticket/actions";
import type { TicketSlipQueueItem, TicketSlipUnappliedItem } from "@/lib/modules/ticket/slip-review";
import { ErrorNotice } from "./ErrorNotice";
import { baht, callSafe, dayLabel, hm, isFail, ymdOf, useCal, type Fail } from "./fmt";
import { BTN_GHOST, BTN_PRIMARY, Chip, Field, INPUT, Icon, LINK, Modal, Note } from "./ui";

type Page<T> = { items: T[]; total: number; hasMore: boolean };
type Decision = "APPROVE" | "REJECT" | "REJECT_CANCEL";
type Notice = { tone: "accent"; text: string } | { tone: "danger"; code: string; text: string } | { tone: "pay"; fail: Fail };
/** ผลผูกกับสลิป: คำสั่งใหม่ล้างเฉพาะผลสำเร็จเดิม + ผลของสลิปใบเดียวกัน — ข้อความผิดของใบอื่นอยู่จนปิดเอง (r1 m6) */
type SlipNotice = Notice & { slipId: string; orderCode: string };
type Dialog = { kind: "REJECT" | "REJECT_CANCEL"; item: TicketSlipQueueItem } | { kind: "PAY"; item: TicketSlipUnappliedItem };
const DANGER = `${BTN_GHOST} border-[color:var(--color-danger)] text-[color:var(--color-danger)]`;
/** ลิงก์รูปอายุ 300 วิ — ขอใหม่ก่อนหมดเล็กน้อย */
const IMG_SLACK_MS = 20_000;
const STATUS = ["PENDING", "PAID", "CANCELLED"] as const;
const statusOf = (s: string | null) => STATUS.find((x) => x === s) ?? "NONE";
const statusTone = (s: string) => (s === "PAID" ? "strong" : s === "CANCELLED" || s === "NONE" ? "danger" : "muted");

export default function SlipQueue({ unitSlug, queue, unapplied, eventClosed, slipLimit, canCancel, canMarkPaid }: { unitSlug: string; queue: Page<TicketSlipQueueItem>; unapplied: Page<TicketSlipUnappliedItem>; eventClosed: string[]; slipLimit: number; canCancel: boolean; canMarkPaid: boolean }) {
  const t = useTranslations("ticket");
  const cal = useCal();
  const router = useRouter();
  const [busy, setBusy] = useState<string[]>([]);
  const [notices, setNotices] = useState<SlipNotice[]>([]);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [reason, setReason] = useState("");
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  const closed = new Set(eventClosed);
  const when = (iso: string) => `${dayLabel(ymdOf(iso), cal, { year: false })} · ${hm(iso)}`;

  const errText = (r: Fail) => {
    const fields = Array.isArray(r.details?.fields) ? r.details.fields : [];
    if (r.code === "ORDER_CHANGED") return t("slips.err.ORDER_CHANGED", { status: t(`slips.status.${statusOf(typeof r.details?.status === "string" ? r.details.status : null)}`).toLowerCase() });
    if (r.code === "VALIDATION") return fields.includes("reason") ? t("slips.err.REASON") : fields.includes("amountSatang") ? t("slips.warn.SHORT") : fields.includes("transRef") ? t("slips.err.VALIDATION") : t("slips.err.UNKNOWN");
    return t.has(`slips.err.${r.code}`) ? t(`slips.err.${r.code}`) : t("slips.err.UNKNOWN");
  };
  type Ref = { slipId: string; orderCode: string | null };
  const clear = (slipId: string) => setNotices((l) => l.filter((x) => x.slipId !== slipId && x.tone !== "accent"));
  const notify = (it: Ref, x: Notice) => setNotices((l) => [{ ...x, slipId: it.slipId, orderCode: it.orderCode ?? "" }, ...l.filter((y) => y.slipId !== it.slipId && y.tone !== "accent")]);
  /** หนึ่งคำสั่งต่อสลิป (แถวอื่นยังกดได้) · ไม่ได้คำตอบ ⇒ โหลดสถานะล่าสุด (action อื่น revalidate ให้แล้ว) */
  const run = async (it: Ref, fn: () => Promise<unknown>, done: (r: Record<string, unknown>) => Notice, failed: (r: Fail) => Notice = (r) => ({ tone: "danger", code: r.code, text: errText(r) })) => {
    const { slipId } = it;
    if (busy.includes(slipId)) return;
    setBusy((b) => [...b, slipId]);
    clear(slipId);
    const r = await callSafe(fn);
    setBusy((b) => b.filter((x) => x !== slipId));
    notify(it, isFail(r) ? failed(r) : done(r as Record<string, unknown>));
    if (isFail(r) && r.code === "UNKNOWN_RESULT") router.refresh();
  };
  const decide = (item: TicketSlipQueueItem, decision: Decision, x: { transRef?: string; reason?: string }) => {
    const code = item.orderCode ?? "";
    const open = item.orderStatus === "PENDING" && !closed.has(item.orderId);
    void run(item, () => decideSlipAction(unitSlug, { slipId: item.slipId, decision, ...x, ...(decision === "APPROVE" ? { seenOrderStatus: item.orderStatus } : {}) }), (r) => {
      if (decision === "APPROVE") {
        // คิวลงเงินทำงานหลังตอบ ⇒ โหลดซ้ำให้รายการด้านล่างตรงกับผลจริง
        timers.current.push(...[4_000, 12_000].map((ms) => setTimeout(() => router.refresh(), ms)));
        return { tone: "accent", text: t(open ? "slips.done.APPROVED" : "slips.done.APPROVED_CLOSED", { code }) };
      }
      if (decision === "REJECT") {
        // สถานะจริงหลังตัดสินจากบริการ (r1 m5) — ไม่ใช่สถานะที่จอเคยเห็น
        const now = statusOf(typeof r.orderStatus === "string" ? r.orderStatus : null);
        if (now === "NONE" || (now === "PENDING" && !open)) return { tone: "accent", text: t("slips.done.REJECTED_CLOSED", { code }) };
        return { tone: "accent", text: now === "PENDING" ? t("slips.done.REJECTED") : t("slips.done.REJECTED_STATUS", { code, status: t(`slips.status.${now}`).toLowerCase() }) };
      }
      return r.orderCancelled === true ? { tone: "accent", text: t("slips.done.CANCELLED") } : { tone: "danger", code: "NOT_CANCELLED", text: t("slips.done.NOT_CANCELLED") };
    });
  };
  const pay = (item: TicketSlipUnappliedItem) =>
    void run(item, () => markPaidAction(unitSlug, { orderId: item.orderId }), () => ({ tone: "accent", text: t("slips.done.PAID", { code: item.orderCode ?? "" }) }), (fail) => ({ tone: "pay", fail: fail.code === "UNKNOWN_RESULT" ? { ...fail, reason: "ORDERS" } : fail }));
  const resolve = (item: TicketSlipUnappliedItem) => void run(item, () => resolveUnappliedAction(unitSlug, { slipId: item.slipId }), () => ({ tone: "accent", text: t("slips.done.RESOLVED", { code: item.orderCode ?? "" }) }));
  const ask = (d: Dialog) => {
    setReason("");
    setDialog(d);
  };
  /** ปิดกล่องก่อนส่ง — แถวแสดงสถานะกำลังทำเอง ทำใบถัดไปต่อได้เลย */
  const submitDialog = () => {
    if (!dialog || (dialog.kind !== "PAY" && !reason.trim())) return;
    setDialog(null);
    if (dialog.kind === "PAY") pay(dialog.item);
    else decide(dialog.item, dialog.kind, { reason });
  };

  return (
    <div data-testid="ticket-slips" data-waiting={queue.total} className="flex min-w-0 flex-col gap-5">
      <div aria-live="polite" className={notices.length ? "sticky top-16 z-20 flex max-h-[40vh] flex-col gap-2 overflow-y-auto rounded-xl bg-[color:var(--color-surface)] shadow-sm" : "-mb-5"}>
        {notices.map((x) => {
          const which = notices.length > 1 && x.orderCode ? x.orderCode : null;
          return (
            <div key={x.slipId} className={`relative shrink-0 ${x.tone === "accent" ? "" : "[&>div]:pr-12"}`}>
              {x.tone === "accent" && <Note tone="accent" icon={<Icon.Check />} testId="ticket-slip-done" title={x.text} />}
              {x.tone === "danger" && <Note tone="danger" icon={<Icon.Warn />} testId="ticket-slip-error" code={x.code} title={which ? `${which} · ${x.text}` : x.text} />}
              {x.tone === "pay" && <ErrorNotice error={x.fail} testId="ticket-slip-error" />}
              {x.tone !== "accent" && (
                <button type="button" data-testid="ticket-slip-notice-close" aria-label={t("slips.dismiss")} className="absolute right-1.5 top-1 flex size-9 items-center justify-center rounded-lg text-[color:var(--color-danger)] hover:bg-[color:var(--color-surface-2)]" onClick={() => setNotices((l) => l.filter((y) => y.slipId !== x.slipId))}>
                  <Icon.X />
                </button>
              )}
            </div>
          );
        })}
      </div>

      {queue.items.length === 0 ? (
        <div data-testid="ticket-slips-empty" className="flex flex-col items-center gap-2 rounded-xl border border-dashed px-5 py-9 text-center">
          <b>{t("slips.emptyTitle")}</b>
          <p className="text-sm text-[color:var(--color-muted)]">{t("slips.emptyText")}</p>
        </div>
      ) : (
        <>
          <p className="text-sm">{t("slips.intro", { n: queue.total })}</p>
          {queue.items.map((x) => (
            <SlipRow key={x.slipId} unitSlug={unitSlug} x={x} busy={busy.includes(x.slipId)} eventClosed={closed.has(x.orderId)} canCancel={canCancel} when={when} onApprove={(transRef) => decide(x, "APPROVE", { transRef })} onAsk={(kind) => ask({ kind, item: x })} onError={(code, text) => notify(x, { tone: "danger", code, text })} />
          ))}
          {queue.hasMore && <p className="rounded-xl bg-[color:var(--color-surface-2)] px-4 py-3 text-sm">{t("slips.more", { shown: queue.items.length, total: queue.total })}</p>}
        </>
      )}

      {unapplied.items.length > 0 && (
        <section data-testid="ticket-unapplied" className="@container min-w-0 overflow-hidden rounded-xl border bg-[color:var(--color-surface)]">
          <h2 className="flex flex-wrap items-center gap-2 px-5 pb-2 pt-4 font-semibold">
            {t("slips.unappliedTitle")} <Chip>{unapplied.total}</Chip>
          </h2>
          {unapplied.items.map((u) => {
            const st = statusOf(u.orderStatus);
            const variant = u.reason === "NOT_APPLIED" ? "NOT_APPLIED" : t.has(`slips.unapplied.${u.reason}_${st}`) ? `${u.reason}_${st}` : u.reason;
            const canPay = st === "PENDING" && (u.reason === "PAY_FAILED" || u.reason === "AMOUNT_SHORT");
            const canResolve = u.reason !== "NOT_APPLIED" && (st === "PAID" || st === "CANCELLED");
            const working = busy.includes(u.slipId);
            return (
              <div key={u.slipId} data-testid="ticket-unapplied-row" data-slip={u.slipId} data-reason={u.reason} data-order-status={u.orderStatus ?? ""} className="grid gap-2 border-t px-5 py-4 text-sm first-of-type:border-t-0 @3xl:grid-cols-[minmax(0,1.1fr)_minmax(0,2.4fr)_11rem] @3xl:items-center @3xl:gap-5">
                <div className="min-w-0">
                  <span className="flex flex-wrap items-center gap-2">
                    <b className="[overflow-wrap:anywhere]">{u.orderCode ?? t("slips.status.NONE")}</b>
                    <Chip tone={statusTone(st)}>{t(`slips.status.${st}`)}</Chip>
                  </span>
                  <span className="text-[color:var(--color-muted)]">{t("slips.unappliedSub", { amount: baht(u.approvedSatang), when: when(u.at) })}</span>
                </div>
                <p className="min-w-0 [overflow-wrap:anywhere]">{t.rich(`slips.unapplied.${variant}`, { b: (c) => <b>{c}</b>, slip: baht(u.approvedSatang), total: baht(u.totalSatang ?? 0) })}</p>
                <div className="flex flex-wrap gap-2 @3xl:justify-end">
                  {canPay && canMarkPaid && (
                    <button type="button" data-testid="ticket-unapplied-pay" disabled={working} className={`${BTN_GHOST} w-full @3xl:w-auto`} onClick={() => (u.reason === "AMOUNT_SHORT" ? ask({ kind: "PAY", item: u }) : pay(u))}>
                      {working ? t("common.working") : t("slips.pay")}
                    </button>
                  )}
                  {canResolve && (
                    <button type="button" data-testid="ticket-unapplied-resolve" disabled={working} className={`${BTN_GHOST} w-full @3xl:w-auto`} onClick={() => resolve(u)}>
                      {working ? t("common.working") : t("slips.resolve")}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
          {unapplied.hasMore && <p className="border-t px-5 py-3 text-xs text-[color:var(--color-muted)]">{t("slips.unappliedMore", { shown: unapplied.items.length, total: unapplied.total })}</p>}
        </section>
      )}

      {dialog && (
        <Modal
          testId="ticket-slip-confirm"
          title={t(dialog.kind === "PAY" ? "slips.confirm.payTitle" : dialog.kind === "REJECT" ? "slips.confirm.rejectTitle" : "slips.confirm.cancelTitle", { code: dialog.item.orderCode ?? "" })}
          onClose={() => setDialog(null)}
          footer={
            <>
              <button type="button" className={BTN_GHOST} onClick={() => setDialog(null)}>
                {t("slips.confirm.back")}
              </button>
              <button type="button" data-testid="ticket-slip-confirm-ok" disabled={dialog.kind !== "PAY" && !reason.trim()} className={dialog.kind === "REJECT_CANCEL" ? DANGER : BTN_PRIMARY} onClick={submitDialog}>
                {t(dialog.kind === "PAY" ? "slips.confirm.payOk" : dialog.kind === "REJECT" ? "slips.confirm.rejectOk" : "slips.confirm.cancelOk")}
              </button>
            </>
          }
        >
          {dialog.kind === "PAY" ? (
            <p className="text-sm">{t("slips.confirm.payText", { amount: baht(dialog.item.totalSatang ?? 0) })}</p>
          ) : (
            <div className="flex flex-col gap-3">
              <Field label={t("slips.confirm.reason")}>
                <input autoFocus data-testid="ticket-slip-reason" className={INPUT} maxLength={300} value={reason} placeholder={t("slips.confirm.reasonHint")} onChange={(e) => setReason(e.target.value)} onKeyDown={(e) => e.key === "Enter" && !e.nativeEvent.isComposing && submitDialog()} />
              </Field>
              <p className="text-sm">
                {dialog.kind === "REJECT_CANCEL"
                  ? t("slips.confirm.cancelText")
                  : dialog.item.orderStatus !== "PENDING"
                    ? t("slips.confirm.rejectClosed")
                    : closed.has(dialog.item.orderId)
                      ? t("slips.confirm.rejectEventClosed")
                    : `${t("slips.confirm.rejectText", { max: slipLimit })}${dialog.item.holdExpiresAt ? ` ${t("slips.confirm.rejectHold", { time: hm(dialog.item.holdExpiresAt) })}` : ""}`}
              </p>
            </div>
          )}
        </Modal>
      )}
    </div>
  );
}

function SlipRow({ unitSlug, x, busy, eventClosed, canCancel, when, onApprove, onAsk, onError }: { unitSlug: string; x: TicketSlipQueueItem; busy: boolean; eventClosed: boolean; canCancel: boolean; when: (iso: string) => string; onApprove: (transRef: string) => void; onAsk: (kind: "REJECT" | "REJECT_CANCEL") => void; onError: (code: string, text: string) => void }) {
  const t = useTranslations("ticket");
  const [ref, setRef] = useState("");
  const [ack, setAck] = useState<string | null>(null);
  const st = statusOf(x.orderStatus);
  /** อนุมัติแล้วไม่ออกตั๋ว ⇒ ต้องรับทราบก่อน · ค่าที่ติ๊กผูกกับสภาพที่เห็น */
  const caution = st !== "PENDING" ? st : eventClosed ? "EVENT_CLOSED" : null;
  const short = x.amountSatang !== null && x.amountSatang < x.expectedSatang;
  const last4 = x.phoneMasked?.slice(-4);
  const warn = caution === null ? null : caution === "EVENT_CLOSED" ? t("slips.warn.EVENT_CLOSED") : st === "CANCELLED" && last4 ? t("slips.warn.CANCELLED", { last4 }) : t(st === "CANCELLED" ? "slips.warn.CANCELLED_NOPHONE" : `slips.warn.${st}`);
  const rows: [string, React.ReactNode][] = [
    [t("slips.expected"), <b key="e">{baht(x.expectedSatang)}</b>],
    [t("slips.onSlip"), x.amountSatang === null ? t("slips.notRead") : baht(x.amountSatang)],
    [t("slips.sentAt"), when(x.at)],
    ...(x.holdExpiresAt ? [[t("slips.heldUntil"), ymdOf(x.holdExpiresAt) === ymdOf(x.at) ? hm(x.holdExpiresAt) : when(x.holdExpiresAt)] as [string, React.ReactNode]] : []),
    [t("slips.phone"), x.phoneMasked ?? t("common.dash")],
    [t("slips.why"), x.reasons.map((r) => t(`slips.reason.${r}`)).join(" · ") || t("common.dash")],
  ];
  return (
    <div className="@container">
      <article data-testid="ticket-slip-row" data-slip={x.slipId} data-order-status={x.orderStatus ?? ""} className="grid gap-4 rounded-2xl border bg-[color:var(--color-surface)] p-4 @3xl:grid-cols-[11rem_minmax(0,1fr)_minmax(16rem,20rem)] @3xl:gap-5 @3xl:p-5">
        <SlipImage unitSlug={unitSlug} slipId={x.slipId} code={x.orderCode ?? ""} onError={() => onError("IMAGE", t("slips.err.IMAGE"))} />
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-semibold [overflow-wrap:anywhere]">{x.orderCode ?? t("slips.status.NONE")}</h2>
            <Chip tone={statusTone(st)}>{t(`slips.status.${st}`)}</Chip>
          </div>
          {(warn || short) && (
            <div className="mt-2.5 flex flex-col gap-2">
              {warn && <Warning status={caution ?? st}>{warn}</Warning>}
              {short && <Warning status="SHORT">{t("slips.warn.SHORT")}</Warning>}
            </div>
          )}
          <dl className="mt-2 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5 text-sm">
            {rows.map(([k, v]) => (
              <div key={k} className="contents">
                <dt className="text-[color:var(--color-muted)]">{k}</dt>
                <dd className="tabular-nums [overflow-wrap:anywhere]">{v}</dd>
              </div>
            ))}
          </dl>
        </div>
        <div className="flex min-w-0 flex-col gap-2.5">
          {st !== "NONE" && !short && (
            <>
              <Field label={t("slips.ref")}>
                <input data-testid="ticket-slip-ref" className={INPUT} value={ref} maxLength={100} autoComplete="off" placeholder={t("slips.refHint")} disabled={busy} onChange={(e) => setRef(e.target.value)} />
              </Field>
              {caution && (
                <label className="flex items-start gap-2.5 text-sm">
                  {/* รับทราบผูกกับสถานะที่เห็น — สถานะเปลี่ยนอีก ⇒ ต้องติ๊กใหม่ */}
                  <input type="checkbox" data-testid="ticket-slip-ack" className="mt-1 size-4 shrink-0" checked={ack === caution} disabled={busy} onChange={(e) => setAck(e.target.checked ? caution : null)} />
                  <span>{t(`slips.ack.${st === "PAID" ? "PAID" : "CANCELLED"}`)}</span>
                </label>
              )}
              <button type="button" data-testid="ticket-slip-approve" disabled={busy || (caution !== null && ack !== caution)} className={`${BTN_PRIMARY} w-full`} onClick={() => (ref.trim() ? onApprove(ref) : onError("VALIDATION", t("slips.err.VALIDATION")))}>
                {busy ? t("common.working") : caution === null ? t("slips.approve", { amount: baht(x.expectedSatang) }) : t("slips.approveOnly")}
              </button>
            </>
          )}
          <button type="button" data-testid="ticket-slip-reject" disabled={busy} className={`${BTN_GHOST} w-full`} onClick={() => onAsk("REJECT")}>
            {t(caution === null ? "slips.reject" : "slips.rejectOnly")}
          </button>
          {st === "PENDING" && canCancel && (
            <button type="button" data-testid="ticket-slip-reject-cancel" disabled={busy} className={`${DANGER} w-full`} onClick={() => onAsk("REJECT_CANCEL")}>
              {t("slips.rejectCancel")}
            </button>
          )}
        </div>
      </article>
    </div>
  );
}

function Warning({ status, children }: { status: string; children: React.ReactNode }) {
  return (
    <div data-testid="ticket-slip-warn" data-status={status} className="flex gap-2.5 rounded-xl border border-[color:var(--color-danger)] px-4 py-3 text-sm text-[color:var(--color-danger)]">
      <span className="mt-0.5 shrink-0" aria-hidden>
        <Icon.Warn />
      </span>
      <span className="min-w-0 [overflow-wrap:anywhere]">{children}</span>
    </div>
  );
}

/** รูปสลิป: ขอลิงก์ตอนกด (≤ 300 วิ) → รูปย่อในการ์ด → ดูรูปเต็มในกล่อง (ไม่เปิดแท็บใหม่ — WEBP จะกลายเป็นดาวน์โหลด) */
function SlipImage({ unitSlug, slipId, code, onError }: { unitSlug: string; slipId: string; code: string; onError: () => void }) {
  const t = useTranslations("ticket");
  const [img, setImg] = useState<{ url: string; exp: number } | null>(null);
  const [loading, setLoading] = useState(false);
  const [full, setFull] = useState(false);
  const fetchUrl = async (): Promise<boolean> => {
    if (loading) return false;
    setLoading(true);
    const r = await callSafe(() => slipImageAction(unitSlug, { slipId }));
    setLoading(false);
    if (!r.ok) {
      onError();
      return false;
    }
    setImg({ url: r.url, exp: Date.parse(r.expiresAt) });
    return true;
  };
  const openFull = async () => {
    if (img && img.exp - Date.now() > IMG_SLACK_MS ? true : await fetchUrl()) setFull(true);
  };
  const broken = () => {
    setImg(null);
    setFull(false);
    onError();
  };
  const alt = t("slips.imageAlt", { code });
  if (!img)
    return (
      <button type="button" data-testid="ticket-slip-image-open" disabled={loading} className={`${BTN_GHOST} h-52 w-full`} onClick={() => void fetchUrl()}>
        <Icon.Image />
        {loading ? t("slips.loadingImage") : t("slips.openImage")}
      </button>
    );
  return (
    <div className="flex flex-col items-center gap-2">
      <button type="button" className="flex h-52 w-full items-center justify-center overflow-hidden rounded-xl border bg-[color:var(--color-surface-2)]" onClick={() => void openFull()}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img data-testid="ticket-slip-image" src={img.url} alt={alt} className="max-h-full max-w-full object-contain" onError={broken} />
      </button>
      <button type="button" className={LINK} disabled={loading} onClick={() => void openFull()}>
        {t("slips.fullImage")}
      </button>
      {full && (
        <Modal
          wide
          title={alt}
          onClose={() => setFull(false)}
          footer={
            <button type="button" data-testid="ticket-slip-image-close" className={BTN_GHOST} onClick={() => setFull(false)}>
              {t("common.close")}
            </button>
          }
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={img.url} alt={alt} className="mx-auto h-auto max-w-full" onError={broken} />
        </Modal>
      )}
    </div>
  );
}
