"use client";
// TRIPS T1.6a2 ▸ ลิ้นชักการจองบนรอบที่ร้านยกเลิก: ย้ายไปรอบอื่นเมื่อลูกค้ายินยอม (ใบสั่ง T1.6 §9 · มติ A6 A8 A9 C5)
//   ชื่อช่องฟอร์ม: targetDepartureId · consentChannel · consentAt (datetime-local เวลาร้าน · ว่างเป็นค่าเริ่ม) · consentNote · consentEvidenceRef · balanceDueAt (ไม่บังคับ)
//   🔴 กุญแจเดียวต่อการเรนเดอร์ + กันกดซ้ำ (ref) · ผิดพลาด ⇒ รีเฟรชลิ้นชัก · ข้อความไม่มีรหัสดิบ · ไม่สัญญา "อัตโนมัติ"/ระยะเวลา
import { useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import type { BookingCancelChoiceVM } from "@/lib/modules/trips/cancel-departure";
import { resolveCancelledBookingAction } from "@/lib/modules/trips/cancel-departure-actions";
import { BTN, ErrorLine, INPUT, useRunner } from "./ProductsScreenParts";
import { formatBaht } from "./trips-shared";

const CHANNELS = ["PHONE", "LINE", "EMAIL", "IN_PERSON", "AGENT"] as const;
const newKey = () => `mv${globalThis.crypto.randomUUID().replace(/-/g, "")}`;
const LABEL = "flex min-w-0 flex-col gap-1";

export function BookingMoveForm({ unitSlug, bookingId, tz, cc, move, reason }: { unitSlug: string; bookingId: string; tz: string; cc: BookingCancelChoiceVM; move: NonNullable<BookingCancelChoiceVM["move"]>; reason: string }) {
  const t = useTranslations("trips");
  const locale = useLocale();
  const { busy, error, run, router } = useRunner(t("common.failed"));
  const [key] = useState(newKey);
  const inflight = useRef(false);
  const when = new Intl.DateTimeFormat(locale === "en" ? "en-GB" : "th-TH", { dateStyle: "medium", timeStyle: "short", timeZone: tz });
  const channels = CHANNELS.filter((c) => c !== "AGENT" || move.agency);
  const submit = async (form: HTMLFormElement) => {
    if (inflight.current) return;
    inflight.current = true;
    try {
      const f = new FormData(form);
      if (reason.trim()) f.set("reason", reason.trim());
      if (!(await run(() => resolveCancelledBookingAction(unitSlug, f)))) router.refresh();
    } finally {
      inflight.current = false;
    }
  };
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
        <select name="targetDepartureId" className={INPUT} required defaultValue="">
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
        <input type="datetime-local" name="consentAt" className={INPUT} required defaultValue="" />
      </label>
      <label className={LABEL}>
        {t("depCancel.move.note")}
        <textarea name="consentNote" className={`${INPUT} min-h-16`} required minLength={3} maxLength={300} defaultValue="" />
        <span className="text-[color:var(--color-danger)]">{t("depCancel.move.noteWarn")}</span>
      </label>
      <label className={LABEL}>
        {t("depCancel.move.evidence")}
        <input name="consentEvidenceRef" className={INPUT} maxLength={120} autoComplete="off" defaultValue="" />
      </label>
      <label className={LABEL}>
        {t("depCancel.move.due")}
        <input type="datetime-local" name="balanceDueAt" className={INPUT} defaultValue="" />
      </label>
      <button type="submit" className={BTN} disabled={busy || (cc.reasonRequired && reason.trim().length < 3)}>
        {t("depCancel.move.submit")}
      </button>
      <ErrorLine text={error} />
    </form>
  );
}
