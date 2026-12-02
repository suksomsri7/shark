"use client";
// TRIPS T1.6a2 ▸ ลิ้นชักการจองบนรอบที่ร้านยกเลิก: ย้ายไปรอบอื่นเมื่อลูกค้ายินยอม (ใบสั่ง T1.6 §9 · มติ A6 A8 A9 C5)
//   ชื่อช่องฟอร์ม: targetDepartureId · consentChannel · consentAt (datetime-local เวลาร้าน · ว่างเป็นค่าเริ่ม) · consentNote · consentEvidenceRef · balanceDueAt (ไม่บังคับ)
//   🔴 กุญแจเดียวต่อการเรนเดอร์ + กันกดซ้ำ (ref) · ผิดพลาด ⇒ รีเฟรชลิ้นชัก · ข้อความไม่มีรหัสดิบ · ไม่สัญญา "อัตโนมัติ"/ระยะเวลา
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import type { BookingCancelChoiceVM } from "@/lib/modules/trips/cancel-departure";
import { resolveCancelledBookingAction } from "@/lib/modules/trips/cancel-departure-actions";
import { resolveFailureOf } from "@/lib/modules/trips/cancel-departure-core";
import { BTN, INPUT } from "./ProductsScreenParts";
import { formatBaht } from "./trips-shared";

const CHANNELS = ["PHONE", "LINE", "EMAIL", "IN_PERSON", "AGENT"] as const;
const newKey = () => `mv${globalThis.crypto.randomUUID().replace(/-/g, "")}`;
const LABEL = "flex min-w-0 flex-col gap-1";
const ERR = "text-sm font-medium text-[color:var(--color-danger)]";
/** F4 ▸ ค่าของช่อง datetime-local ตามเวลาร้าน (ระดับนาที) */
const localInput = (d: Date, tz: string) => new Intl.DateTimeFormat("sv-SE", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).format(d).replace(" ", "T");

// ── F2 ▸ ฝั่งที่แพ้ (อีกหน้าจอบันทึกไปก่อน): ป้ายค้างต่อการจองจนปิดลิ้นชัก — อยู่รอดการรีเฟรชแม้ส่วนทางออกหายไปแล้ว (การจองถูกย้าย) ──
type Res = { ok: boolean; code?: string; message?: string; details?: unknown };
const lostBookings = new Set<string>();
const lostSubs = new Set<() => void>();
/** ผลของปุ่มทางออก (คืน/ปิด/ย้าย): แพ้การแข่ง ⇒ จำไว้ให้ CancelSideNotices แสดง */
export function noteLoser(bookingId: string, r: Res): void {
  if (!resolveFailureOf(r).lost) return;
  lostBookings.add(bookingId);
  lostSubs.forEach((f) => f());
}
const subscribeLost = (f: () => void) => {
  lostSubs.add(f);
  return () => void lostSubs.delete(f);
};
/** ป้ายในลิ้นชักที่ต้องอยู่แม้ไม่มีส่วนทางออก: F2 ฝั่งแพ้ · F5 การจองที่ร้านย้ายรอบให้และมีงวดเลยกำหนด (ระบบไม่ปล่อยที่เอง) */
export function CancelSideNotices({ bookingId, movedOverdue }: { bookingId: string; movedOverdue: boolean }) {
  const t = useTranslations("trips");
  const lost = useSyncExternalStore(subscribeLost, () => lostBookings.has(bookingId), () => false);
  useEffect(() => () => void lostBookings.delete(bookingId), [bookingId]);
  if (!lost && !movedOverdue) return null;
  return (
    <>
      {lost ? <p data-testid="trips-bk-depcancel-lost" role="alert" className={ERR}>{t("depCancel.move.lost")}</p> : null}
      {movedOverdue ? <p data-testid="trips-bk-moved-overdue" className="text-sm text-[color:var(--color-ink)]">{t("depCancel.move.movedOverdue")}</p> : null}
    </>
  );
}

export function BookingMoveForm({ unitSlug, bookingId, tz, cc, move, reason }: { unitSlug: string; bookingId: string; tz: string; cc: BookingCancelChoiceVM; move: NonNullable<BookingCancelChoiceVM["move"]>; reason: string }) {
  const t = useTranslations("trips");
  const locale = useLocale();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<{ text: string; field: string | null } | null>(null);
  const [key] = useState(newKey);
  const [nowLocal] = useState(() => localInput(new Date(), tz));
  const inflight = useRef(false);
  const when = new Intl.DateTimeFormat(locale === "en" ? "en-GB" : "th-TH", { dateStyle: "medium", timeStyle: "short", timeZone: tz });
  const channels = CHANNELS.filter((c) => c !== "AGENT" || move.agency);
  const submit = async (form: HTMLFormElement) => {
    if (inflight.current) return;
    inflight.current = true;
    try {
      const f = new FormData(form);
      if (reason.trim()) f.set("reason", reason.trim());
      setBusy(true);
      setErr(null);
      const r: Res = await resolveCancelledBookingAction(unitSlug, f).catch(() => ({ ok: false }));
      if (!r.ok) {
        noteLoser(bookingId, r);
        setErr(errOf(r));
      }
      router.refresh();
    } finally {
      inflight.current = false;
      setBusy(false);
    }
  };
  /** F3 ▸ ข้อความเฉพาะเหตุ (th/en) + ช่องที่ผิด */
  const errOf = (r: Res): { text: string; field: string | null } => {
    const { reason, field } = resolveFailureOf(r);
    if (reason === "CONSENT_NOTE_PII") return { text: t(field === "consentEvidenceRef" ? "depCancel.move.err.piiRef" : "depCancel.move.err.piiNote"), field };
    if (reason) return { text: t(`depCancel.move.err.${reason}`), field };
    if (field) return { text: t("depCancel.move.err.field", { field: t(`depCancel.move.label.${field}`) }), field };
    return { text: locale === "th" && r.message ? r.message : t("common.failed"), field: null };
  };
  const fieldErr = (name: string) => (err?.field === name ? <span className={ERR}>{err.text}</span> : null);
  if (move.noWindow) return <p data-testid="trips-bk-resolve-move-unavailable" className="text-[color:var(--color-muted)]">{t("depCancel.move.unavailable")}</p>; // D7
  if (!move.targets.length) return <p data-testid="trips-bk-resolve-move-none" className="text-[color:var(--color-muted)]">{t("depCancel.move.none")}</p>;
  return (
    <form
      data-testid="trips-bk-resolve-move"
      className="flex min-w-0 flex-col gap-2 border-t border-[color:var(--color-line)] pt-2"
      onSubmit={(e) => {
        e.preventDefault();
        void submit(e.currentTarget);
      }}
    >
      <p className="font-bold">{t("depCancel.move.title")}</p>
      <input type="hidden" name="bookingId" value={bookingId} />
      <input type="hidden" name="expectedVersion" value={cc.version} />
      <input type="hidden" name="choice" value="MOVE" />
      <input type="hidden" name="idempotencyKey" value={key} />
      <label className={LABEL}>
        {t("depCancel.move.target")}
        <select name="targetDepartureId" className={INPUT} required defaultValue="" aria-invalid={err?.field === "targetDepartureId" || undefined}>
          <option value="" disabled>
            {t("depCancel.move.pick")}
          </option>
          {move.targets.map((d) => (
            <option key={d.id} value={d.id}>
              {d.priceSatang === null
                ? t("depCancel.move.optionNoPrice", { date: when.format(new Date(d.startsAt)), free: d.free })
                : t("depCancel.move.option", { date: when.format(new Date(d.startsAt)), free: d.free, x: formatBaht(d.priceSatang) })}
            </option>
          ))}
        </select>
        {fieldErr("targetDepartureId")}
      </label>
      <p className="text-[color:var(--color-muted)]">{t("depCancel.move.priceNote", { x: formatBaht(move.payableSatang) })}</p>
      <p>{t("depCancel.move.ladderNote")}</p>
      <label className={LABEL}>
        {t("depCancel.move.channel")}
        <select name="consentChannel" className={INPUT} required defaultValue={channels[0]}>
          {channels.map((c) => (
            <option key={c} value={c}>
              {t(`depCancel.move.ch.${c}`)}
            </option>
          ))}
        </select>
      </label>
      <label className={LABEL}>
        {t("depCancel.move.at")}
        <input type="datetime-local" name="consentAt" className={INPUT} required defaultValue="" min={move.cancelledAt ? localInput(new Date(move.cancelledAt), tz) : undefined} max={nowLocal} aria-invalid={err?.field === "consentAt" || undefined} suppressHydrationWarning />
        {move.cancelledAt ? <span className="text-[color:var(--color-muted)]">{t("depCancel.move.cancelledAt", { date: when.format(new Date(move.cancelledAt)) })}</span> : null}
        {fieldErr("consentAt")}
      </label>
      <label className={LABEL}>
        {t("depCancel.move.note")}
        <textarea name="consentNote" className={`${INPUT} min-h-16`} required minLength={3} maxLength={300} defaultValue="" aria-invalid={err?.field === "consentNote" || undefined} />
        <span className="text-[color:var(--color-danger)]">{t("depCancel.move.noteWarn")}</span>
        {fieldErr("consentNote")}
      </label>
      <label className={LABEL}>
        {t("depCancel.move.evidence")}
        <input name="consentEvidenceRef" className={INPUT} maxLength={120} autoComplete="off" defaultValue="" aria-invalid={err?.field === "consentEvidenceRef" || undefined} />
        {fieldErr("consentEvidenceRef")}
      </label>
      <label className={LABEL}>
        {t("depCancel.move.due")}
        <input type="datetime-local" name="balanceDueAt" className={INPUT} defaultValue="" aria-invalid={err?.field === "balanceDueAt" || undefined} />
        {fieldErr("balanceDueAt")}
      </label>
      <button type="submit" className={BTN} disabled={busy || (cc.reasonRequired && reason.trim().length < 3)}>
        {t("depCancel.move.submit")}
      </button>
      {err ? <p data-testid="trips-bk-resolve-move-error" role="alert" className={ERR}>{err.text}</p> : null}
    </form>
  );
}
