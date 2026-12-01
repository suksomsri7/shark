"use client";
// TRIPS W1.4b2 ▸ กล่อง "รับเงินที่โอนหลังหมดเวลา" (ใบสั่ง W1.4b2 §4 · ภาพ 21) — ฟอร์มจริงส่ง FormData ครบทุกช่องไปที่ acceptLatePaymentAction ของ b1
//   🔴 กุญแจกันซ้ำสุ่มครั้งเดียวต่อการเปิดกล่อง (ไม่เปลี่ยนเมื่อแก้ช่อง) · กันกดซ้ำแบบ synchronous (ref) · ผลคาดคิดจาก quote ฝั่งเซิร์ฟเวอร์ + latePredictOf (ไม่คิดเงิน)
//   🔴 ทุกผลพลาดของ b1 มีข้อความเฉพาะ (lateFailKey) — ไม่ใช้ข้อความไทยของบริการ · แพ้การแข่ง ⇒ รีเฟรช + ล็อกปุ่มจนปิดกล่อง (§4.6)
import { useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { BookingDetailVM, LatePaymentValue } from "@/lib/modules/trips";
import { amountProblemOf, latePredictOf, parseAmountSatang, type LatePredict } from "@/lib/modules/trips/booking-view-core";
import { acceptLatePaymentAction } from "@/lib/modules/trips/late-payment-actions";
import { BTN, BTN_PRIMARY, Field, INPUT } from "./ProductsScreenParts";
import { BkDialog, FieldError, useBkText, useGuardedClose } from "./BookingParts";
import { formatBaht } from "./trips-shared";

type Out = { ok: boolean; code?: string; details?: Record<string, unknown>; value?: LatePaymentValue };
const TENDERS = ["TRANSFER", "PROMPTPAY"] as const;
const REFERENCE_RE = /^[A-Za-z0-9 ._/-]{1,64}$/;
const LATE_REASONS = ["LATE_HISTORY", "OVERPAID", "NOT_SELLABLE", "DEPARTURE_CLOSED", "STARTED", "CUTOFF", "SOLD_OUT", "SHORT", "PROMO_UNAVAILABLE"];
const ERR_REASONS = ["TENDER_NOT_ALLOWED", "AGENCY_NOT_ENABLED", "CURRENCY_NOT_THB", "NOT_EXPIRED", "NOT_LATE_PAYMENT_CASE", "BOOKER_PURGED", "REFERENCE_ALREADY_USED", "SLIP_ALREADY_USED", "SLIP_NOT_APPROVED", "SLIP_MISMATCH", "SIBLING_BOOKING", "SNAPSHOT_INVALID", "POLICIES_REQUIRED", "REFUND_REQUEST_CLOSED", "REFUND_IN_PROGRESS", "INTEGRITY", "PROMO_CHANGED"];
const ERR_CODES = ["FORBIDDEN", "NOT_FOUND", "VALIDATION", "STATE_CONFLICT", "IDEMPOTENCY_CONFLICT", "BUSY"];
/** ทำต่อ (§4.7): R = แก้แล้วส่งใหม่ · T = ลองอีกครั้ง (รีเฟรช) · ที่เหลือ = L รีเฟรช + ล็อก */
const NEXT: Record<string, "R" | "T"> = { VALIDATION: "R", TENDER_NOT_ALLOWED: "R", REFERENCE_ALREADY_USED: "R", SLIP_ALREADY_USED: "R", SLIP_NOT_APPROVED: "R", SLIP_MISMATCH: "R", SIBLING_BOOKING: "R", NOT_EXPIRED: "T", POLICIES_REQUIRED: "T", PROMO_CHANGED: "T", BUSY: "T" };
const SPECIAL: Record<string, string> = { NOT_EXPIRED: "bookings.late.notYet", BOOKER_PURGED: "bookings.late.purged", SIBLING_BOOKING: "bookings.late.sibling" };

/** ผลพลาดของ acceptLatePaymentAction → คีย์ข้อความ (ใต้ trips.) + ทำต่อ: details.reason ในชุด ⇒ คีย์เหตุ · ไม่งั้น code ในชุด ⇒ คีย์รหัส · ไม่งั้น err.other (L) */
export function lateFailKey(out: { code?: string; details?: Record<string, unknown> }): { key: string; id: string; next: "R" | "T" | "L" } {
  const reason = out.details?.reason;
  const id = typeof reason === "string" && ERR_REASONS.includes(reason) ? reason : out.code && ERR_CODES.includes(out.code) ? out.code : "other";
  return { key: SPECIAL[id] ?? `bookings.late.err.${id}`, id, next: NEXT[id] ?? "L" };
}
function newLateKey(): string {
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  return `late_${Array.from(bytes, (x) => x.toString(16).padStart(2, "0")).join("")}`;
}

export function LatePaymentDialog({ unitSlug, vm, onClose }: { unitSlug: string; vm: BookingDetailVM; onClose: () => void }) {
  const X = useBkText();
  const { t } = X;
  const router = useRouter();
  const [L] = useState(vm.late); // ค่าตอนเปิดกล่อง — ลิ้นชักข้างหลังรีเฟรชได้ แต่กล่องนี้ยังอ้าง expectedVersion/ผลคาดเดิม (§4.6)
  const [key] = useState(newLateKey);
  const [amountText, setAmountText] = useState("");
  const [tender, setTender] = useState<(typeof TENDERS)[number]>("TRANSFER");
  const [reference, setReference] = useState("");
  const [sibling, setSibling] = useState<string | null>(vm.late?.sibling?.code ?? null);
  const [sibOk, setSibOk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [locked, setLocked] = useState(false);
  const [error, setError] = useState<{ text: string; code: string; reason: string } | null>(null);
  const [refError, setRefError] = useState<string | null>(null);
  const [done, setDone] = useState<{ v: LatePaymentValue; amount: number; differs: boolean } | null>(null);
  const inflight = useRef(false);
  const dirty = !done && (amountText !== "" || reference !== "" || tender !== "TRANSFER" || sibOk);
  const close = useGuardedClose(onClose, busy, dirty);
  if (!L) return null;

  const amount = parseAmountSatang(amountText);
  const problem = amountText === "" ? null : amountProblemOf(amountText);
  const amountError = problem === "zero" ? t("bookings.pay.amountZero") : problem ? t("bookings.pay.invalidAmount") : null;
  const ref = reference.trim();
  const refBad = reference !== "" && !REFERENCE_RE.test(ref) ? t("bookings.pay.invalidReference") : null;
  const p: LatePredict | null = amount !== null ? latePredictOf(L, amount) : null;
  const reasonText = (r: string | null) => (r && LATE_REASONS.includes(r) ? t(`bookings.late.reason.${r}`) : t("bookings.late.err.other"));
  const outcomeText = (x: LatePredict) => (x.outcome === "REVIVED" ? t("bookings.late.predictRevive") : t("bookings.late.predictRefund", { reason: reasonText(x.reason) }));
  const ready = L.state === "READY";
  const canSubmit = ready && !busy && !locked && amount !== null && p !== null && ref !== "" && !refBad && (!sibling || sibOk);

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (inflight.current || !canSubmit || !p || amount === null) return;
    inflight.current = true;
    setBusy(true);
    setError(null);
    setRefError(null);
    try {
      const out = (await acceptLatePaymentAction(unitSlug, new FormData(e.currentTarget))) as Out;
      if (out.ok && out.value) {
        setDone({ v: out.value, amount, differs: out.value.outcome !== p.outcome || out.value.reason !== p.reason });
        router.refresh();
        return;
      }
      const f = lateFailKey(out);
      const sib = out.details?.siblingCode;
      if (f.id === "SIBLING_BOOKING" && typeof sib === "string") {
        setSibling(sib);
        setSibOk(false);
      } else if (f.id === "REFERENCE_ALREADY_USED") setRefError(t(f.key));
      else setError({ text: t(f.key, { code: typeof sib === "string" ? sib : "" }), code: out.code ?? "", reason: typeof out.details?.reason === "string" ? out.details.reason : "" });
      if (f.next === "L") setLocked(true);
      if (f.next !== "R") router.refresh();
    } catch {
      setError({ text: t("bookings.late.err.network"), code: "NETWORK", reason: "" });
    } finally {
      inflight.current = false;
      setBusy(false);
    }
  };

  const footer = done || !ready ? (
    <button type="button" className={BTN} onClick={onClose}>
      {t("common.close")}
    </button>
  ) : (
    <>
      <button type="submit" form="trips-late-form" data-testid="trips-late-confirm" className={BTN_PRIMARY} disabled={!canSubmit}>
        {p ? t(p.outcome === "REVIVED" ? "bookings.late.confirmRevive" : "bookings.late.confirmRefund") : t("bookings.late.confirm")}
      </button>
      <button type="button" className={BTN} onClick={close}>
        {t("common.cancel")}
      </button>
    </>
  );
  const PRED = "flex min-w-0 flex-col gap-1 rounded-lg bg-[color:var(--color-surface-2)] px-3 py-2 text-sm text-[color:var(--color-ink)]";
  return (
    <BkDialog data-testid="trips-late-dialog" title={t("bookings.late.title", { code: vm.row.code })} busy={busy} dirty={dirty} onClose={onClose} footer={footer}>
      {!ready ? (
        <div data-testid="trips-late-notyet" role="status" className="flex min-w-0 flex-col items-start gap-2 text-sm text-[color:var(--color-ink)]">
          <p>{t("bookings.late.notYet")}</p>
          <button type="button" data-testid="trips-late-reload" className={BTN} onClick={() => router.refresh()}>
            {t("bookings.late.reload")}
          </button>
        </div>
      ) : (
        <>
          <div data-testid="trips-late-summary" className="flex min-w-0 flex-col gap-0.5 text-sm text-[color:var(--color-ink)]">
            <p className="font-medium">{t("bookings.late.summary", { seats: L.seats, total: X.money(L.payableSatang) })}</p>
            <p className="text-[color:var(--color-ink-soft)]">{L.graceHours > 0 ? t("bookings.late.dueNow", { amount: formatBaht(L.dueNowSatang), hours: L.graceHours }) : t("bookings.late.dueNowNoGrace", { amount: formatBaht(L.dueNowSatang) })}</p>
          </div>
          {done ? (
            <div data-testid="trips-late-result" data-outcome={done.v.outcome} data-replayed={done.v.replayed ? "true" : "false"} role="status" className={`${PRED} border-2 ${done.v.outcome === "REVIVED" ? "border-[color:var(--color-ink)]" : "border-dashed border-[color:var(--color-ink-soft)]"}`}>
              <b>{done.v.outcome === "REVIVED" ? t("bookings.late.resultRevive", { status: X.status(done.v.status), outstanding: formatBaht(done.v.outstandingSatang) }) : t("bookings.late.resultRefund", { amount: formatBaht(done.amount), refund: formatBaht(done.v.refundSatang), reason: reasonText(done.v.reason) })}</b>
              {done.v.replayed ? <span>{t("bookings.late.replayed")}</span> : null}
              {done.differs ? <span>{t("bookings.late.resultDiffers")}</span> : null}
            </div>
          ) : (
            <form id="trips-late-form" className="flex min-w-0 flex-col gap-3" onSubmit={(e) => void submit(e)}>
              <input type="hidden" name="bookingId" value={vm.row.bookingId} />
              <input type="hidden" name="expectedVersion" value={L.version} />
              <input type="hidden" name="idempotencyKey" value={key} />
              <input type="hidden" name="amountSatang" value={amount ?? ""} />
              <input type="hidden" name="tender" value={tender} />
              <div className="flex min-w-0 flex-col gap-1">
                <Field label={t("bookings.late.amount")} hint={t("bookings.late.amountHint")}>
                  <input data-testid="trips-late-amount" name="amountText" className={`${INPUT} text-right tabular-nums`} inputMode="decimal" autoComplete="off" value={amountText} aria-invalid={amountError !== null} onChange={(e) => setAmountText(e.target.value)} />
                </Field>
                <FieldError id="trips-late-amount-error" text={amountError} />
              </div>
              <div className="flex min-w-0 flex-col gap-1">
                <span className="text-sm font-medium text-[color:var(--color-ink)]">{t("bookings.late.tender")}</span>
                <div role="group" aria-label={t("bookings.late.tender")} className="grid min-w-0 grid-cols-2 gap-2">
                  {TENDERS.map((code) => (
                    <button key={code} type="button" data-testid={`trips-late-tender-${code}`} aria-pressed={tender === code} disabled={busy} onClick={() => setTender(code)} className={`inline-flex min-h-11 items-center justify-center rounded-lg px-3 text-sm ${tender === code ? "border-2 border-[color:var(--color-ink)] font-bold text-[color:var(--color-ink)]" : "border border-[color:var(--color-line)] text-[color:var(--color-ink-soft)] hover:bg-[color:var(--color-surface-2)]"}`}>
                      {X.tender(code)}
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex min-w-0 flex-col gap-1">
                <Field label={t("bookings.late.reference")}>
                  <input data-testid="trips-late-reference" name="reference" required className={INPUT} maxLength={64} autoComplete="off" value={reference} aria-invalid={(refBad ?? refError) !== null} onChange={(e) => {
                      setReference(e.target.value);
                      setRefError(null);
                    }}
                  />
                </Field>
                <FieldError id="trips-late-reference-error" text={refBad ?? refError} />
              </div>
              {L.openRequest?.late && (L.openRequest.status === "QUOTED" || L.openRequest.status === "APPROVED") ? (
                <p data-testid="trips-late-replaces" role={L.openRequest.status === "APPROVED" ? "alert" : undefined} className={L.openRequest.status === "APPROVED" ? "rounded-lg border-2 border-[color:var(--color-danger)] px-3 py-2 text-sm font-medium text-[color:var(--color-danger)]" : "rounded-lg border border-dashed border-[color:var(--color-ink-soft)] px-3 py-2 text-sm"}>
                  {L.openRequest.status === "APPROVED" ? "⚠ " : ""}
                  {t(L.openRequest.status === "APPROVED" ? "bookings.late.replacesApproved" : "bookings.late.replacesQuoted", { amount: formatBaht(L.openRequest.amountSatang) })}
                </p>
              ) : null}
              {sibling ? (
                <div data-testid="trips-late-sibling" role="alert" className="flex min-w-0 flex-col gap-2 rounded-lg border-2 border-[color:var(--color-danger)] px-3 py-2 text-sm">
                  <b className="text-[color:var(--color-danger)]">⚠ {t("bookings.late.sibling", { code: sibling })}</b>
                  <label className="flex min-h-11 items-center gap-2 text-[color:var(--color-ink)]">
                    <input type="checkbox" data-testid="trips-late-sibling-confirm" name="confirmSibling" value="true" checked={sibOk} onChange={(e) => setSibOk(e.target.checked)} />
                    {t("bookings.late.siblingConfirm")}
                  </label>
                </div>
              ) : null}
              <div data-testid="trips-late-predict" data-outcome={p?.outcome ?? "WAIT"} data-reason={p?.reason ?? ""} className={`${PRED} ${!p ? "border border-[color:var(--color-line)] text-[color:var(--color-ink-soft)]" : p.outcome === "REVIVED" ? "border-2 border-[color:var(--color-ink)]" : "border-2 border-dashed border-[color:var(--color-ink-soft)]"}`}>
                {p ? <b>{p.outcome === "REVIVED" ? "✓ " : "↺ "}{outcomeText(p)}</b> : <span>{t("bookings.late.predictWait", { dueNow: formatBaht(L.dueNowSatang), payable: formatBaht(L.payableSatang), base: outcomeText(L.predicted) })}</span>}
                {p ? <span className="text-[color:var(--color-ink-soft)]">{t("bookings.late.seatsNow", { left: L.seatsLeftNow, seats: L.seats })}</span> : null}
              </div>
              <p className="text-sm text-[color:var(--color-muted)]">{t("bookings.late.predictNote")}</p>
            </form>
          )}
          {error ? (
            <div data-testid="trips-late-error" data-code={error.code} data-reason={error.reason} role="alert" className="rounded-lg border-2 border-[color:var(--color-danger)] px-3 py-2 text-sm text-[color:var(--color-danger)]">
              <p className="font-medium">⚠ {error.text}</p>
              {locked ? <p className="text-[color:var(--color-ink)]">{t("bookings.late.reopen")}</p> : null}
            </div>
          ) : null}
        </>
      )}
    </BkDialog>
  );
}
