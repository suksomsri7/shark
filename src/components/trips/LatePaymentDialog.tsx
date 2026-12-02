"use client";
// TRIPS W1.4b2 ▸ กล่อง "รับเงินที่โอนหลังหมดเวลา" (ใบสั่ง W1.4b2 §4 · ภาพ 21) — ฟอร์มจริงส่ง FormData ครบทุกช่องไปที่ acceptLatePaymentAction ของ b1
//   🔴 กุญแจกันซ้ำสุ่มครั้งเดียวต่อการเปิดกล่อง (ไม่เปลี่ยนเมื่อแก้ช่อง) · กันกดซ้ำแบบ synchronous (ref) · ผลคาดคิดจาก quote ฝั่งเซิร์ฟเวอร์ + latePredictOf (ไม่คิดเงิน)
//   🔴 ทุกผลพลาดของ b1 มีข้อความเฉพาะ (lateFailKeyOf ของ booking-view-core · K6) — ไม่ใช้ข้อความไทยของบริการ · แพ้การแข่ง ⇒ รีเฟรช + ล็อกปุ่มจนปิดกล่อง (§4.6)
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { BookingDetailVM, LatePaymentValue } from "@/lib/modules/trips";
import { LATE_REASON_CODES, lateAmountOf, lateFailKeyOf, latePredictOf, type LatePredict } from "@/lib/modules/trips/booking-view-core";
import { acceptLatePaymentAction } from "@/lib/modules/trips/late-payment-actions";
import { BTN, BTN_PRIMARY, Field, INPUT } from "./ProductsScreenParts";
import { BkDialog, FieldError, useBkText, useGuardedClose } from "./BookingParts";
import { formatBaht } from "./trips-shared";

type Out = { ok: boolean; code?: string; details?: Record<string, unknown>; value?: LatePaymentValue };
const TENDERS = ["TRANSFER", "PROMPTPAY"] as const;
const REFERENCE_RE = /^[A-Za-z0-9 ._/-]{1,64}$/;
const INT4 = 2_147_483_647;
function newLateKey(): string {
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  return `late_${Array.from(bytes, (x) => x.toString(16).padStart(2, "0")).join("")}`;
}

export function LatePaymentDialog({ unitSlug, vm, onClose }: { unitSlug: string; vm: BookingDetailVM; onClose: () => void }) {
  const X = useBkText();
  const { t } = X;
  const router = useRouter();
  const [L, setL] = useState(vm.late); // ค่าตอนเปิดกล่อง — ลิ้นชักข้างหลังรีเฟรชได้ แต่กล่องนี้ยังอ้าง expectedVersion/ผลคาดเดิม (§4.6)
  const [key] = useState(newLateKey);
  const [amountText, setAmountText] = useState("");
  const [tender, setTender] = useState<(typeof TENDERS)[number]>("TRANSFER");
  const [reference, setReference] = useState("");
  const [sibling, setSibling] = useState<string | null>(vm.late?.sibling?.code ?? null);
  const [sibOk, setSibOk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [locked, setLocked] = useState(false);
  const [error, setError] = useState<{ text: string; code: string; reason: string; reopen: boolean } | null>(null);
  const [refError, setRefError] = useState<string | null>(null);
  const [done, setDone] = useState<{ v: LatePaymentValue; amount: number; differs: boolean } | null>(null);
  const inflight = useRef(false);
  const amountRef = useRef<HTMLInputElement>(null);
  const referenceRef = useRef<HTMLInputElement>(null);
  const siblingRef = useRef<HTMLInputElement>(null);
  const resultRef = useRef<HTMLDivElement>(null);
  const errorRef = useRef<HTMLDivElement>(null);
  const [focusTo, setFocusTo] = useState<{ n: number; to: "out" | "reference" | "sibling" } | null>(null);
  const dirty = !done && (amountText !== "" || reference !== "" || tender !== "TRANSFER" || sibOk);
  const close = useGuardedClose(onClose, busy, dirty);
  // L3 ▸ "ยังไม่ถูกปิดเป็นหมดเวลา": หลังโหลดใหม่ ถ้าตัวกวาดปิดแล้ว ⇒ รับค่าสด (พร้อมรับเงิน) · ไม่ใช่กรณีนี้แล้ว (late = null) ⇒ ปิดกล่อง
  useEffect(() => {
    if (L?.state !== "NOT_EXPIRED_YET") return;
    if (vm.late?.state === "READY") {
      setL(vm.late);
      setSibling(vm.late.sibling?.code ?? null);
    }
    else if (vm.late === null) onClose();
  }, [vm.late, L, onClose]);
  // Q2 ▸ เปิดกล่อง (หรือโหลดใหม่จนพร้อมรับเงิน) ⇒ โฟกัสช่องยอด — Dialog โฟกัส input แรกซึ่งเป็นช่องซ่อน (โฟกัสไม่ได้ ⇒ หลุดไป body) ◂
  const openReady = L?.state === "READY";
  useEffect(() => {
    if (openReady) amountRef.current?.focus();
  }, [openReady]);
  // Q2 ▸ หลังเซิร์ฟเวอร์ตอบ ⇒ โฟกัสข้อความผล/ข้อผิดพลาด (ผิดที่ช่องเลขอ้างอิง/พี่น้อง ⇒ ช่องนั้น ซึ่งชี้ข้อความด้วย aria-describedby) ◂
  useEffect(() => {
    if (!focusTo) return;
    const target = focusTo.to === "reference" ? referenceRef.current : focusTo.to === "sibling" ? siblingRef.current : (resultRef.current ?? errorRef.current);
    target?.focus();
  }, [focusTo]);
  if (!L) return null;

  const parsed = lateAmountOf(amountText); // L2 ▸ ตัวแปลงของกล่องนี้ (จุลภาคเฉพาะหลักพัน) ◂
  const amount = parsed.satang;
  const problem = amountText === "" ? null : parsed.problem;
  const amountError = problem === "zero" ? t("bookings.pay.amountZero") : problem ? t("bookings.pay.invalidAmount") : null;
  const ref = reference.trim();
  const refBad = reference !== "" && !REFERENCE_RE.test(ref) ? t("bookings.pay.invalidReference") : null;
  const p: LatePredict | null = amount !== null ? latePredictOf(L, amount) : null;
  const reasonText = (r: string | null) => (r && LATE_REASON_CODES.includes(r) ? t(`bookings.late.reason.${r}`) : t("bookings.late.err.other"));
  const outcomeText = (x: LatePredict) => (x.outcome === "REVIVED" ? t("bookings.late.predictRevive") : t("bookings.late.predictRefund", { reason: reasonText(x.reason) }));
  const ready = L.state === "READY";
  const dueKnown = L.dueNowSatang < INT4; // L6 ▸ quote ไม่รู้ยอดที่ครบกำหนด (INT4) ⇒ ไม่แสดงบรรทัด dueNow ◂
  const canSubmit = ready && !busy && !locked && amount !== null && p !== null && ref !== "" && !refBad && (!sibling || sibOk);

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (inflight.current || !canSubmit || !p || amount === null) return;
    inflight.current = true;
    setBusy(true);
    setError(null);
    setRefError(null);
    let to: "out" | "reference" | "sibling" = "out";
    try {
      const out = (await acceptLatePaymentAction(unitSlug, new FormData(e.currentTarget))) as Out;
      if (out.ok && out.value) {
        setDone({ v: out.value, amount, differs: out.value.outcome !== p.outcome || out.value.reason !== p.reason });
        router.refresh();
        return;
      }
      const f = lateFailKeyOf(out, L.state); // Q1 ▸ กล่องเปิดมาพร้อมรับเงินแล้วได้ NOT_EXPIRED ⇒ แพ้การแข่ง (ล็อก) ◂
      const sib = out.details?.siblingCode;
      if (f.id === "SIBLING_BOOKING" && typeof sib === "string") {
        setSibling(sib);
        setSibOk(false);
        to = "sibling";
      } else if (f.id === "REFERENCE_ALREADY_USED") {
        setRefError(t(f.key));
        to = "reference";
      } else setError({ text: t(f.key, f.vars), code: out.code ?? "", reason: typeof out.details?.reason === "string" ? out.details.reason : "", reopen: f.id !== "NOT_EXPIRED" });
      if (f.next === "L") setLocked(true);
      if (f.next !== "R") router.refresh();
    } catch {
      setError({ text: t("bookings.late.err.network"), code: "NETWORK", reason: "", reopen: false });
    } finally {
      inflight.current = false;
      setBusy(false);
      setFocusTo((x) => ({ n: (x?.n ?? 0) + 1, to }));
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
    <BkDialog data-testid="trips-late-dialog" title={t("bookings.late.title", { code: vm.row.code })} busy={busy} dirty={dirty} settled={done !== null} onClose={onClose} footer={footer}>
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
            <p className="flex flex-wrap items-baseline justify-between gap-x-3 font-medium">
              <span>{t("bookings.late.summaryLead", { seats: L.seats })}</span>
              <b className="tabular-nums">{X.money(L.payableSatang)}</b>
            </p>
            {dueKnown ? <p className="text-[color:var(--color-ink-soft)]">{L.graceHours > 0 ? t("bookings.late.dueNow", { amount: formatBaht(L.dueNowSatang), hours: L.graceHours }) : t("bookings.late.dueNowNoGrace", { amount: formatBaht(L.dueNowSatang) })}</p> : null}
          </div>
          {done ? (
            <div ref={resultRef} tabIndex={-1} data-testid="trips-late-result" data-outcome={done.v.outcome} data-replayed={done.v.replayed ? "true" : "false"} role="status" className={`${PRED} border-2 ${done.v.outcome === "REVIVED" ? "border-[color:var(--color-ink)]" : "border-dashed border-[color:var(--color-ink-soft)]"}`}>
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
              <input type="hidden" name="reference" value={ref} />
              <div className="flex min-w-0 flex-col gap-1">
                <Field label={t("bookings.late.amount")} hint={t("bookings.late.amountHint")}>
                  <input ref={amountRef} data-testid="trips-late-amount" name="amountText" className={`${INPUT} text-right tabular-nums`} inputMode="decimal" autoComplete="off" value={amountText} aria-invalid={amountError !== null} aria-describedby={amountError !== null ? "trips-late-amount-error" : undefined} onChange={(e) => setAmountText(e.target.value)} />
                </Field>
                <FieldError id="trips-late-amount-error" text={amountError} />
                {amount !== null && amount > L.payableSatang ? (
                  <p data-testid="trips-late-over" role="alert" className="text-sm font-medium text-[color:var(--color-danger)] [overflow-wrap:anywhere]">
                    {t("bookings.late.overTotal", { amount: formatBaht(amount), total: formatBaht(L.payableSatang) })}
                  </p>
                ) : null}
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
                  <input ref={referenceRef} data-testid="trips-late-reference" name="referenceText" required className={INPUT} maxLength={64} autoComplete="off" value={reference} aria-invalid={(refBad ?? refError) !== null} aria-describedby={(refBad ?? refError) !== null ? "trips-late-reference-error" : undefined} onChange={(e) => {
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
                    <input ref={siblingRef} type="checkbox" data-testid="trips-late-sibling-confirm" name="confirmSibling" value="true" checked={sibOk} onChange={(e) => setSibOk(e.target.checked)} />
                    {t("bookings.late.siblingConfirm")}
                  </label>
                </div>
              ) : null}
              <div data-testid="trips-late-predict" data-outcome={p?.outcome ?? "wait"} data-reason={p?.reason ?? ""} aria-live="polite" className={`${PRED} ${!p ? "border border-[color:var(--color-line)] text-[color:var(--color-ink-soft)]" : p.outcome === "REVIVED" ? "border-2 border-[color:var(--color-ink)]" : "border-2 border-dashed border-[color:var(--color-ink-soft)]"}`}>
                {p ? <b>{p.outcome === "REVIVED" ? "✓ " : "↺ "}{outcomeText(p)}</b> : <span>{dueKnown ? t("bookings.late.predictWait", { dueNow: formatBaht(L.dueNowSatang), payable: formatBaht(L.payableSatang), base: outcomeText(L.predicted) }) : t("bookings.late.amountHint")}</span>}
                {p ? <span className="text-[color:var(--color-ink-soft)]">{t("bookings.late.seatsNow", { left: L.seatsLeftNow, seats: L.seats })}</span> : null}
              </div>
              <p className="text-sm text-[color:var(--color-muted)]">{t("bookings.late.predictNote")}</p>
            </form>
          )}
          {error ? (
            <div ref={errorRef} tabIndex={-1} data-testid="trips-late-error" data-code={error.code} data-reason={error.reason} role="alert" className="rounded-lg border-2 border-[color:var(--color-danger)] px-3 py-2 text-sm text-[color:var(--color-danger)]">
              <p className="font-medium">⚠ {error.text}</p>
              {locked && error.reopen ? <p className="text-[color:var(--color-ink)]">{t("bookings.late.reopen")}</p> : null}
            </div>
          ) : null}
        </>
      )}
    </BkDialog>
  );
}
