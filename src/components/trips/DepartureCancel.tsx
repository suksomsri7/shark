"use client";
// TRIPS T1.6a1 ▸ ร้านยกเลิกรอบที่มีคนจอง (ใบสั่ง T1.6 §9): กล่องยืนยัน (พิมพ์จำนวนการจอง) · การ์ดสถานะของรอบที่ร้านยกเลิก · ส่วนทางออกในลิ้นชักการจอง
//   🔴 เขียนผ่าน cancel-departure-actions เท่านั้น · ชื่อช่องฟอร์มตาม §9 · ข้อความไม่มีรหัสดิบ · ไม่สัญญา "คืนอัตโนมัติ"/ระยะเวลา · a1 ไม่มีปุ่มย้าย
import { createContext, useContext, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import type { DeparturePanelVM } from "@/lib/modules/trips";
import type { BookingCancelChoiceVM } from "@/lib/modules/trips/cancel-departure";
import { cancelDepartureWithBookingsAction, resolveCancelledBookingAction } from "@/lib/modules/trips/cancel-departure-actions";
import { decideTripRefundAction, executeTripRefundAction, withdrawTripRefundAction } from "@/lib/modules/trips/money-actions";
import { BTN, Dialog, ErrorLine, INPUT, useRunner as useBaseRunner } from "./ProductsScreenParts";
import { BTN_DANGER, useDepDates, useTitle } from "./DepartureParts";
import { formatBaht } from "./trips-shared";
import { DEFAULT_COOLDOWN_MS } from "@/lib/modules/trips/cancel-departure-core"; // r4 Q4 ▸ ช่วงพักจากค่าคงที่เดียวกับงาน ◂
import { BookingMoveForm, noteLoser } from "./DepartureCancelMove"; // TRIPS T1.6a2 ◂

const KINDS = ["EXTERNAL", "MIN_NOT_MET", "SHOP_FAULT"] as const;
const TRANSFER_DUE_DAYS = 3;
const BOX = "rounded-lg border border-[color:var(--color-line)] bg-[color:var(--color-surface-2)] px-3 py-2 text-sm text-[color:var(--color-ink)]";
const newKey = (p: string) => `${p}${globalThis.crypto.randomUUID().replace(/-/g, "")}`;
/** ลิงก์รายการการจองที่กรอง "รอทางเลือก" (ช่อง dep ของ URL เดิม · ตัวโหลดแปลงค่า cancel:*) */
/** T1.6b1 §4 ▸ เหตุของการถอนเพื่อย้าย (ค่าคงที่ของฟอร์ม · ไม่ใช่ข้อความที่ผู้ใช้พิมพ์) ◂ */
const WITHDRAW_FOR_MOVE_REASON = "ถอนเพื่อย้ายรอบตามที่ลูกค้าแจ้ง";
const NOT_FILED = ["AGENCY_HELD", "CURRENCY", "OPEN_REFUND", "CAP", "ANOMALY"] as const;
export const cancelListHref = (unitSlug: string, mode: "pending" | "overdue") => `/app/u/${unitSlug}/trips/bookings?when=all&dep=${encodeURIComponent(`cancel:${mode}`)}`;

/** TRIPS T1.6b2 J3 K2 ▸ ผู้แพ้การแข่ง (อีกแท็บ/อีกคนบันทึกไปก่อน): ข้อความเหตุเฉพาะ depCancel.lost.<เหตุ> (เหตุใน details ก่อนรหัส) + router.refresh() ให้ปุ่มหาย/การ์ดขึ้นสถานะจริง (L7)
 *  r4 V3 ▸ เหตุที่ผู้ใช้เจอได้จริง (DEPARTURE_STARTED ⇒ รีเฟรชด้วย · REFUND_IN_PROGRESS) มีข้อความสองภาษาของตัวเอง · V2 ▸ ในลิ้นชัก ข้อความอยู่ที่ส่วนรอบยกเลิก (ปุ่มที่แพ้หายหลังรีเฟรช) ◂ */
const LOST = ["CHOICE_ALREADY_MADE", "NOT_CANCELLED_BY_SHOP", "FORBIDDEN_TRANSITION", "STATE_CONFLICT"] as const;
const REASON_KEY: Record<string, string> = { DEPARTURE_STARTED: "depCancel.reason.DEPARTURE_STARTED", REFUND_IN_PROGRESS: "depCancel.reason.REFUND_IN_PROGRESS" };
type Res = { ok: boolean; code?: string; details?: { reason?: unknown } | null };
const lostOf = (r: Res, why = r.details?.reason) => // r2 N1 ▸ เหตุจากบริการก่อน · รหัสใช้เฉพาะเมื่อไม่มีเหตุ (เหตุอื่น ⇒ ข้อความเดิมของบริการ) ◂
  r.ok ? null : (LOST.find((k) => k === why) ?? (why === undefined ? LOST.find((k) => k === r.code) : undefined) ?? null);
const noteOf = (r: Res, why = r.details?.reason): string | null => {
  const lost = lostOf(r);
  return lost ? `depCancel.lost.${lost}` : !r.ok && typeof why === "string" ? (REASON_KEY[why] ?? null) : null;
};
/** V2 ▸ ส่วนรอบยกเลิกของลิ้นชักถือข้อความไว้ (อยู่รอดการรีเฟรชที่ทำให้ปุ่มหาย) · นอกลิ้นชัก (กล่องยกเลิกรอบ) ⇒ ข้อความในตัวปุ่ม/กล่องเอง */
const NoteSink = createContext<((key: string | null) => void) | null>(null);
function useRunner(failText: string) {
  const t = useTranslations("trips");
  const R = useBaseRunner(failText);
  const sink = useContext(NoteSink);
  const [note, setNote] = useState<string | null>(null);
  const run: typeof R.run = async (steps, onOk) => {
    const seen: { key: string | null } = { key: null };
    const ok = await R.run(async () => { const out = await steps(); seen.key = (Array.isArray(out) ? out : [out]).map((x) => noteOf(x)).find((x) => x !== null) ?? null; return out; }, onOk);
    const key = ok ? null : seen.key;
    setNote(key);
    sink?.(key);
    if (key && key !== REASON_KEY.REFUND_IN_PROGRESS) R.router.refresh();
    return ok;
  };
  return { ...R, run, error: note ? (sink ? null : t(note)) : R.error };
}

/** กล่องยืนยันยกเลิกรอบที่มีคน (trips-depcancel-dialog) */
export function DepartureCancelDialog({ unitSlug, vm, onClose }: { unitSlug: string; vm: DeparturePanelVM; onClose: () => void }) {
  const t = useTranslations("trips");
  const T = useTitle();
  const D = useDepDates();
  const { busy, error, run } = useRunner(t("common.failed"));
  const d = vm.departure;
  const c = vm.cancel?.confirm ?? { bookings: 0, heldSatang: 0, agency: 0, noMoney: 0 };
  const [kind, setKind] = useState<(typeof KINDS)[number]>("EXTERNAL");
  const [reason, setReason] = useState("");
  const [typed, setTyped] = useState("");
  const [key] = useState(() => newKey("dc"));
  const valid = reason.trim().length >= 3 && reason.trim().length <= 500 && typed.trim() === String(c.bookings);
  const submit = (form: FormData) => run(() => cancelDepartureWithBookingsAction(unitSlug, form), onClose);
  return (
    <Dialog title={t("depCancel.title", { date: D.short(d.localDate), title: T(d.productTitle, d.productTitleEn) })} onClose={onClose} closeLabel={t("common.close")} busy={busy} dirty={reason !== "" || typed !== ""}>
      <form
        data-testid="trips-depcancel-dialog"
        className="flex min-w-0 flex-col gap-3 pb-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (valid && !busy) void submit(new FormData(e.currentTarget));
        }}
      >
        <input type="hidden" name="departureId" value={d.departureId} />
        <input type="hidden" name="expectedVersion" value={d.version} />
        <input type="hidden" name="idempotencyKey" value={key} />
        <fieldset className="flex min-w-0 flex-col gap-2">
          <legend className="text-sm font-bold text-[color:var(--color-ink)]">{t("depCancel.kindLegend")}</legend>
          {KINDS.map((k) => (
            <label key={k} className="flex min-h-11 items-center gap-2 text-sm text-[color:var(--color-ink)]">
              <input type="radio" name="kind" value={k} data-testid={`trips-depcancel-kind-${k}`} checked={kind === k} onChange={() => setKind(k)} />
              {t(`depCancel.kind.${k}`)}
            </label>
          ))}
        </fieldset>
        <label className="flex min-w-0 flex-col gap-1 text-sm text-[color:var(--color-ink)]">
          {t("depCancel.reasonLabel")}
          <textarea name="reason" className={`${INPUT} min-h-20`} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} />
        </label>
        <p role="status" className={BOX}>
          {t("depCancel.summary", { n: c.bookings, x: formatBaht(c.heldSatang), m: c.agency, k: c.noMoney })}
        </p>
        <p className="text-sm text-[color:var(--color-muted)]">{t("depCancel.note")}</p>
        <label className="flex min-w-0 flex-col gap-1 text-sm text-[color:var(--color-ink)]">
          {t("depCancel.confirmLabel", { n: c.bookings })}
          <input name="confirmBookings" inputMode="numeric" autoComplete="off" className={INPUT} value={typed} onChange={(e) => setTyped(e.target.value.replace(/\D/g, ""))} />
        </label>
        {typed !== "" && typed !== String(c.bookings) ? (
          <p data-testid="trips-depcancel-mismatch" role="status" className="text-sm text-[color:var(--color-danger)]">
            {t("depCancel.mismatch", { typed, n: c.bookings })}
          </p>
        ) : null}
        {error ? (
          <p data-testid="trips-depcancel-error" role="alert" className="rounded-lg border border-[color:var(--color-danger)] px-3 py-2 text-sm text-[color:var(--color-danger)]">
            {error}
          </p>
        ) : null}
        <div className="flex flex-wrap gap-2">
          <button type="submit" data-testid="trips-depcancel-submit" className={BTN_DANGER} disabled={busy || !valid}>
            {t("depCancel.submit")}
          </button>
          <button type="button" className={BTN} onClick={onClose} disabled={busy}>
            {t("common.cancel")}
          </button>
        </div>
      </form>
    </Dialog>
  );
}

/** การ์ดสถานะของรอบที่ร้านยกเลิก (trips-depcancel-status) + ลิงก์รายการการจองที่ยังรอ · a1 ไม่แสดงจำนวนย้าย (H6) · รออนุมัติแยกจากต้องโอน (H1) */
export function DepartureCancelStatus({ unitSlug, vm }: { unitSlug: string; vm: DeparturePanelVM }) {
  const t = useTranslations("trips");
  const s = vm.cancel?.status;
  if (!s) return null;
  const notFiled = NOT_FILED.reduce((n, k) => n + s.notFiled[k], 0);
  return (
    <section data-testid="trips-depcancel-status" className={`${BOX} flex min-w-0 flex-col gap-1`}>
      <p className="font-bold">{t("depCancel.statusTitle")}</p>
      <p className="break-words">
        {t("depCancel.status", { a: s.pending, o: s.overdue, qa: s.awaitingApproval, q: formatBaht(s.recon.awaitingApprovalSatang), c: s.approved, y: formatBaht(s.recon.toTransferSatang), d: s.refunded, e: s.noMoney })}
      </p>
      {s.moved > 0 ? <p>{t("depCancel.statusMoved", { b: s.moved })}</p> : null}
      {/* T1.6b1 §6.2 ▸ งานเลยเส้นตาย: ยื่น/ปิดให้ · เลยกำหนดแต่ไม่ยื่น (ต่อเหตุ) · พักหลังถอน · กระทบยอด ◂ */}
      {s.systemRefund + s.systemClosed > 0 ? <p data-testid="trips-depcancel-system">{t("depCancel.system", { a: s.systemRefund, b: s.systemClosed })}</p> : null}
      {notFiled > 0 ? (
        <p data-testid="trips-depcancel-notfiled" className="break-words">
          {t("depCancel.notFiled", { n: notFiled })}
          {NOT_FILED.filter((k) => s.notFiled[k] > 0).map((k) => ` · ${t(`depCancel.notFiledWhy.${k}`, { n: s.notFiled[k] })}`).join("")}
        </p>
      ) : null}
      {s.cooling > 0 ? <p data-testid="trips-depcancel-cooling">{t("depCancel.cooling", { n: s.cooling })}</p> : null}
      <p data-testid="trips-depcancel-recon" className="break-words">
        {t("depCancel.recon", {
          held: formatBaht(s.recon.heldSatang),
          refunded: formatBaht(s.recon.refundedSatang),
          refunding: formatBaht(s.recon.refundingSatang),
          x: formatBaht(s.recon.awaitingApprovalSatang),
          y: formatBaht(s.recon.toTransferSatang),
          moved: formatBaht(s.recon.movedSatang),
          waiting: formatBaht(s.recon.waitingSatang),
        })}
        {/* r4 Q2 ▸ ยอดยังรอแยกกลุ่ม (เล่าเรื่องเดียวกับจำนวน "รอทางเลือก") · Q1 ▸ ถังต้องตรวจ (ANOMALY) แสดงเมื่อมีการจองในถัง ◂ */}
        {s.recon.agencyCount + s.recon.reviewCount > 0 ? t("depCancel.reconWaitingSplit", { a: s.recon.pendingCount, p: formatBaht(s.recon.pendingSatang), m: s.recon.agencyCount, q: formatBaht(s.recon.agencySatang) }) : null}
        {s.recon.reviewCount > 0 ? t("depCancel.reconReview", { n: s.recon.reviewCount, x: formatBaht(s.recon.reviewSatang) }) : null}
      </p>
      {s.pending > 0 ? (
      <Link data-testid="trips-depcancel-list" href={cancelListHref(unitSlug, "pending")} className="inline-flex min-h-11 items-center font-medium underline underline-offset-2">
        {t("depCancel.list")}
      </Link>
      ) : null}
    </section>
  );
}

/** ปุ่มกดครั้งเดียว (H2): กันกดซ้ำแบบ synchronous (ref) · กุญแจเดียวต่อปุ่มหนึ่งตัวที่เรนเดอร์ (กดหลายครั้ง = คำขอเดียว) · ผิดพลาด ⇒ รีเฟรชลิ้นชักให้เห็นสถานะจริง */
function OnceButton({ testid, prefix, className, disabled, label, act, name, value }: { testid: string; prefix: string; className: string; disabled?: boolean; label: string; act: (key: string) => Promise<{ ok: boolean; message?: string; messageTh?: string; code?: string }>; name?: string; value?: string }) {
  const t = useTranslations("trips");
  const { busy, error, run, router } = useRunner(t("common.failed"));
  const [key] = useState(() => newKey(prefix));
  const inflight = useRef(false);
  const click = async () => {
    if (inflight.current) return;
    inflight.current = true;
    try {
      if (!(await run(() => act(key)))) router.refresh();
    } finally {
      inflight.current = false;
    }
  };
  return (
    <>
      <button type="button" data-testid={testid} name={name} value={value} className={className} disabled={busy || disabled} onClick={() => void click()}>
        {label}
      </button>
      <ErrorLine text={error} />
    </>
  );
}

/** ฟอร์มอนุมัติ/บันทึกโอนคืนของคำขอติดป้าย (H1): ช่องตรงกับ input ของ action เดิม (ไม่มีช่องปรับยอด) · กุญแจซ่อนหนึ่งตัวต่อการเรนเดอร์ · กันกดซ้ำ (ref) · ผิดพลาด ⇒ รีเฟรช */
export function RefundForm({ testid, prefix, label, act, children }: { testid: string; prefix: string; label: string; act: (input: Record<string, string>) => Promise<{ ok: boolean; message?: string; messageTh?: string; code?: string; details?: unknown }>; children: ReactNode }) { // TRIPS W1.4b2 ◂
  const t = useTranslations("trips");
  const { busy, error, run, router } = useRunner(t("common.failed"));
  const [key] = useState(() => newKey(prefix));
  const [changed, setChanged] = useState<number | null>(null); // TRIPS W1.4b2 L1 ▸ ยอดใหม่เมื่อใบเสนอถูกคิดใหม่ (QUOTE_CHANGED) ◂
  const inflight = useRef(false);
  const submit = async (form: HTMLFormElement) => {
    if (inflight.current) return;
    inflight.current = true;
    try {
      const input = Object.fromEntries([...new FormData(form).entries()].map(([k, v]) => [k, String(v)]));
      const ok = await run(async () => {
        const r = await act(input); // TRIPS W1.4b2 L1 ▸ QUOTE_CHANGED ⇒ ไม่ขึ้นข้อความทั่วไป: รีเฟรช (ทางสำเร็จของ run) + ข้อความเฉพาะพร้อมยอดใหม่ ◂
        const d = typeof r.details === "object" && r.details !== null ? (r.details as Record<string, unknown>) : null;
        setChanged(!r.ok && d?.reason === "QUOTE_CHANGED" ? Number(d.amountSatang) : null);
        return !r.ok && d?.reason === "QUOTE_CHANGED" ? { ok: true } : r;
      });
      if (!ok) router.refresh();
    } finally {
      inflight.current = false;
    }
  };
  return (
    <form
      data-testid={testid}
      className="flex min-w-0 flex-col gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        void submit(e.currentTarget);
      }}
    >
      {children}
      <input type="hidden" name="idempotencyKey" value={key} />
      <button type="submit" className={BTN} disabled={busy}>
        {label}
      </button>
      <ErrorLine text={error} />
      {changed !== null ? <p data-testid={`${testid}-quote-changed`} role="alert" className="text-sm font-medium text-[color:var(--color-danger)]">{t("bookings.late.quoteChanged", { amount: formatBaht(changed) })}</p> : null}
    </form>
  );
}

/** ส่วนทางออกในลิ้นชักการจอง: คืนเงินเต็ม (มีเงิน) · ปิดการจอง (ไม่มีเงิน) · อนุมัติ/บันทึกโอนคืนของคำขอติดป้าย (H1 · action เดิม) · คำเตือนโอนค้าง (ภายในร้าน · N5) */
export function BookingCancelChoice({ unitSlug, bookingId, tz, cc, cashReceipts = false }: { unitSlug: string; bookingId: string; tz: string; cc: BookingCancelChoiceVM; cashReceipts?: boolean }) {
  const t = useTranslations("trips");
  const locale = useLocale();
  const [reason, setReason] = useState("");
  const [note, setNote] = useState<string | null>(null); // r4 V2 ▸ ข้อความของปุ่มที่แพ้/ถูกปฏิเสธ (อยู่รอดการรีเฟรช) ◂
  const when = new Intl.DateTimeFormat(locale === "en" ? "en-GB" : "th-TH", { dateStyle: "medium", timeStyle: "short", timeZone: tz }).format(new Date(cc.decideBy));
  const pending = cc.choice === "PENDING";
  const rq = cc.refund;
  const resolve = (choice: "REFUND" | "NO_MONEY") => async (key: string) => {
    const f = new FormData();
    f.set("bookingId", bookingId);
    f.set("expectedVersion", String(cc.version));
    f.set("choice", choice);
    f.set("idempotencyKey", key);
    if (reason.trim()) f.set("reason", reason.trim());
    const r = await resolveCancelledBookingAction(unitSlug, f);
    noteLoser(bookingId, r); // TRIPS T1.6a2 F2 ▸ แพ้การแข่ง ⇒ ป้ายค้างหลังรีเฟรช ◂
    return r;
  };
  const reasonOk = !cc.reasonRequired || reason.trim().length >= 3;
  const coolingWhen = cc.coolingUntil ? new Intl.DateTimeFormat(locale === "en" ? "en-GB" : "th-TH", { dateStyle: "medium", timeStyle: "short", timeZone: tz }).format(new Date(cc.coolingUntil)) : null;
  const statusText = rq ? (rq.status === "QUOTED" ? "depCancel.reqQuoted" : rq.status === "APPROVED" ? "depCancel.reqApproved" : rq.status === "DONE" ? "depCancel.reqDone" : "depCancel.choiceRefund") : null;
  // r4 Q1 ▸ การจองที่งานจัดเป็น ANOMALY: คำเตือนเดียวกับการ์ด · ไม่เสนอฟอร์มย้าย/ทางออก/ข้อความ "ยังคืนเงินเต็มได้" ◂
  if (cc.anomaly) {
    return (
      <section data-testid="trips-bk-depcancel" className={`${BOX} flex min-w-0 flex-col gap-2`}>
        <p className="font-bold">{t("depCancel.drawerTitle")}</p>
        <p data-testid="trips-bk-depcancel-anomaly" role="alert" className="font-medium text-[color:var(--color-danger)]">
          {t("depCancel.anomaly")}
        </p>
      </section>
    );
  }
  return (
    <NoteSink.Provider value={setNote}>
    <section data-testid="trips-bk-depcancel" className={`${BOX} flex min-w-0 flex-col gap-2`}>
      <p className="font-bold">{t("depCancel.drawerTitle")}</p>
      {note ? <p data-testid="trips-bk-depcancel-note" role="alert" className="font-medium text-[color:var(--color-danger)]">{t(note)}</p> : null}
      {pending ? <p>{cc.overdue ? t("depCancel.drawerOverdue") : t("depCancel.drawerPending", { date: when })}</p> : null}
      {cc.choice === "REFUND" && rq && statusText ? <p data-testid="trips-bk-depcancel-state">{t(statusText, { x: formatBaht(rq.amountSatang) })}</p> : null}
      {cc.choice === "NO_MONEY" ? <p>{t("depCancel.choiceNoMoney")}</p> : null}
      {cc.by === "SYSTEM_DEFAULT" && (cc.choice === "REFUND" || cc.choice === "NO_MONEY") ? (
        <p data-testid="trips-bk-depcancel-by" className="font-medium">
          {t(cc.choice === "REFUND" ? "depCancel.bySystemRefund" : "depCancel.bySystemClosed")}
        </p>
      ) : null}
      {cc.quotedWhy.map((k) => (
        <p key={k} data-testid="trips-bk-depcancel-quoted-why">
          {t(`depCancel.quotedWhy.${k}`)}
        </p>
      ))}
      {coolingWhen ? <p data-testid="trips-bk-depcancel-cooling">{t("depCancel.coolingUntil", { date: coolingWhen })}</p> : null}
      {cc.choice === "MOVED" ? <p>{t("depCancel.choiceMoved")}</p> : null}
      {cc.choice === "AGENCY_MONEY_HELD" ? <p>{t("depCancel.choiceAgency")}</p> : null}
      {rq?.transferDue ? (
        <p data-testid="trips-bk-refund-transfer-due" role="alert" className="text-[color:var(--color-danger)]">
          {t("depCancel.transferDue", { days: TRANSFER_DUE_DAYS })}
        </p>
      ) : null}
      {pending && cc.reasonRequired && (cc.canRefund || cc.canClose || cc.move) ? (
        <label className="flex min-w-0 flex-col gap-1">
          {t("depCancel.reasonAgency")}
          <input name="reason" className={INPUT} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} />
        </label>
      ) : null}
      {cc.canRefund ? <OnceButton testid="trips-bk-resolve-refund" prefix="rf" className={BTN} disabled={!reasonOk} label={t("depCancel.refund", { x: formatBaht(cc.moneySatang) })} act={resolve("REFUND")} /> : null}
      {cc.canClose ? <OnceButton testid="trips-bk-resolve-close" prefix="nm" name="choice" value="NO_MONEY" className={BTN_DANGER} disabled={!reasonOk} label={t("depCancel.close")} act={resolve("NO_MONEY")} /> : null}
      {cc.move ? <BookingMoveForm unitSlug={unitSlug} bookingId={bookingId} tz={tz} cc={cc} move={cc.move} reason={reason} /> : null}
      {cc.canApprove && rq ? (
        <RefundForm testid="trips-bk-depcancel-approve" prefix="ap" label={t("depCancel.approve", { x: formatBaht(rq.amountSatang) })} act={(input) => decideTripRefundAction(unitSlug, input)}>
          <input type="hidden" name="requestId" value={rq.requestId} />
          <input type="hidden" name="decision" value="APPROVE" />
          <input type="hidden" name="expectedAmountSatang" value={rq.amountSatang} />
        </RefundForm>
      ) : null}
      {cc.canWithdrawForMove && rq ? (
        /* r4 Q4 ▸ ขั้นยืนยัน (details · ฟอร์มอยู่ใน HTML ตั้งแต่แรก ไม่ต้องใช้ JS) บอกผลช่วงพัก 24 ชม. · หน้าตาเส้นประสีเตือน ต่างจากปุ่มบันทึกโอน ◂ */
        <details data-testid="trips-bk-depcancel-withdraw-step" className="rounded-lg border border-dashed border-[color:var(--color-danger)] px-3">
          <summary className="flex min-h-11 cursor-pointer items-center text-sm font-medium text-[color:var(--color-danger)]">{t("depCancel.withdraw", { x: formatBaht(rq.amountSatang) })}</summary>
          <div className="flex min-w-0 flex-col gap-2 pb-2">
            <p>{t("depCancel.withdrawEffect", { x: formatBaht(rq.amountSatang), h: DEFAULT_COOLDOWN_MS / 3_600_000 })}</p>
            <RefundForm testid="trips-bk-depcancel-withdraw" prefix="wd" label={t("depCancel.withdrawConfirm", { x: formatBaht(rq.amountSatang) })} act={(input) => withdrawTripRefundAction(unitSlug, input)}>
              <input type="hidden" name="requestId" value={rq.requestId} />
              <input type="hidden" name="reason" value={WITHDRAW_FOR_MOVE_REASON} />
            </RefundForm>
          </div>
        </details>
      ) : null}
      {/* TRIPS T1.6b2 J5 ▸ ใบรับเงินสด ⇒ บริการคืนเป็นเงินสดตามใบรับเดิม (ช่องธนาคารใช้กับใบรับโอนเท่านั้น) ◂ */}
      {rq && cashReceipts ? <p data-testid="trips-bk-depcancel-cash" className="font-medium">{t("depCancel.cashRefund")}</p> : null}
      {cc.canExecute && rq ? (
        <RefundForm testid="trips-bk-depcancel-transfer" prefix="ex" label={t("depCancel.execute", { x: formatBaht(rq.amountSatang) })} act={(input) => executeTripRefundAction(unitSlug, input)}>
          <input type="hidden" name="requestId" value={rq.requestId} />
          <label className="flex min-w-0 flex-col gap-1">
            {t("depCancel.executeTender")}
            <select name="bankTender" className={INPUT} defaultValue="TRANSFER">
              <option value="TRANSFER">{t("depCancel.tenderTransfer")}</option>
              <option value="PROMPTPAY">{t("depCancel.tenderPromptpay")}</option>
            </select>
          </label>
        </RefundForm>
      ) : null}
    </section>
    </NoteSink.Provider>
  );
}
