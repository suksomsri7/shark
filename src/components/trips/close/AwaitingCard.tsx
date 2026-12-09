"use client";
// TRIPS T1.5 รอบ b ▸ การ์ด "รอปิดทริป" ในหน้ารอบและที่ว่าง (ภาพ 12b ฉาก 6 · มติรอบ 3 D5 · M8):
//   รอบที่จบแล้วยังไม่ปิด (สแกนไม่ครบ · คำขอคืนเงินค้าง · ระบบจะปิดเอง · ค้างเกิน 72 ชม.) + รอบที่ปิดแล้วแต่มีเรื่องต้องดู (เช็กอินมาช้า · ขายหลังปิด · ต้องตรวจ)
//   🔴 ข้อมูลจาก loadAwaitingCardVM (listTripsAwaitingClose ของบริการ a2) · จอไม่ตัดสินเหตุเอง · ทุกปุ่มพาไปหน้า /close ของรอบ
import Link from "next/link";
import type { AwaitingCardVM, AwaitingRowVM } from "@/lib/modules/trips/close-screens";
import { useMfText } from "../ManifestParts";
import { BTN, BTN_PRI, CARD, Pill, SUB, useCloseFmt } from "./CloseParts";

type Kind = "overdue" | "refund" | "partial" | "auto" | "unscanned";
const kindOf = (r: AwaitingRowVM): Kind =>
  r.reasons.includes("OVERDUE") ? "overdue" : r.reasons.includes("OPEN_REFUND") ? "refund" : r.reasons.includes("PARTIAL_SCAN") ? "partial" : r.autoCloseAt ? "auto" : "unscanned";

export default function AwaitingCard({ unitSlug, vm }: { unitSlug: string; vm: AwaitingCardVM }) {
  const { t, D, at } = useCloseFmt();
  const X = useMfText([]);
  if (!vm.open.length && !vm.attention.length) return null;
  const href = (r: AwaitingRowVM) => `/app/u/${unitSlug}/trips/departures/${encodeURIComponent(r.departureId)}/close`;
  const ago = (r: AwaitingRowVM) => (r.hoursSinceEnd >= vm.overdueHours ? t("close.waiting.overdue") : r.hoursSinceEnd >= 48 ? t("close.waiting.daysAgo", { n: Math.floor(r.hoursSinceEnd / 24) }) : t("close.waiting.hoursAgo", { n: r.hoursSinceEnd }));
  const chips = (r: AwaitingRowVM) => {
    const k = kindOf(r);
    return (
      <div className="flex flex-wrap gap-1.5">
        {r.reasons.includes("OVERDUE") ? <Pill kind="danger" testid="trips-close-overdue">{t("close.chip.overdue")}</Pill> : null}
        {r.reasons.includes("OPEN_REFUND") ? <Pill kind="danger" testid="trips-close-blocked-refund">{t("close.chip.refund")}</Pill> : null}
        {r.reasons.includes("PARTIAL_SCAN") ? <Pill>{t("close.chip.partial", { n: r.zeroBookings })}</Pill> : null}
        {k === "auto" ? <Pill kind="muted" testid="trips-close-auto-at">{t("close.chip.auto", { time: at(r.autoCloseAt) })}</Pill> : null}
        {k === "unscanned" ? <Pill kind="muted">{t("close.chip.unscanned")}</Pill> : null}
        {r.guideSent ? <Pill kind="muted">{t("close.chip.guideSent")}</Pill> : null}
      </div>
    );
  };
  const cta = (r: AwaitingRowVM, wide?: boolean) => {
    const k = kindOf(r);
    const pri = k === "partial" || k === "overdue";
    return (
      <Link data-testid="trips-close-open" href={href(r)} className={`${pri ? BTN_PRI : BTN}${wide ? " w-full" : ""}`}>
        {k === "refund" ? t("close.waiting.refund") : vm.canClose ? t("close.waiting.open") : t("close.waiting.view")}
      </Link>
    );
  };
  const checkin = (r: AwaitingRowVM) => (r.scanned ? t("close.waiting.ratio", { a: r.checkedPax, b: r.seats }) : t("close.waiting.notScanned"));
  const name = (r: AwaitingRowVM) => X.T(r.title.th, r.title.en);
  return (
    <section data-testid="trips-close-waiting" className={CARD}>
      <div className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-1">
        <h2 className="text-base font-bold text-[color:var(--color-ink)]">{t("close.waiting.title", { n: vm.open.length })}</h2>
        <span className="flex-1" />
        <span className={SUB}>{t("close.waiting.hint")}</span>
      </div>
      {vm.open.length ? (
        <>
          <table className="hidden w-full table-fixed border-collapse text-sm md:table">
            <colgroup>
              <col className="w-[28%]" />
              <col className="w-[16%]" />
              <col className="w-[14%]" />
              <col className="w-[26%]" />
              <col className="w-[16%]" />
            </colgroup>
            <thead>
              <tr className="border-b border-[color:var(--color-line)] text-left text-sm text-[color:var(--color-muted)]">
                <th className="p-2.5 font-semibold">{t("close.waiting.col.trip")}</th>
                <th className="p-2.5 font-semibold">{t("close.waiting.col.ended")}</th>
                <th className="p-2.5 font-semibold">{t("close.waiting.col.checkin")}</th>
                <th className="p-2.5 font-semibold">{t("close.waiting.col.todo")}</th>
                <th className="p-2.5" />
              </tr>
            </thead>
            <tbody>
              {vm.open.map((r) => (
                <tr key={r.departureId} data-testid="trips-close-waiting-row" data-reason={kindOf(r)} data-departure={r.departureId} className={`border-b border-[color:var(--color-line)] align-top ${kindOf(r) === "overdue" ? "bg-[color:var(--color-surface-2)]" : ""}`}>
                  <td className="p-2.5 [overflow-wrap:anywhere]">
                    <b className="block">{name(r)}</b>
                    <small className="block text-[color:var(--color-muted)]">
                      {D.short(r.localDate)} · {r.timeText} · {t("close.waiting.bookings", { n: r.bookings })}
                    </small>
                  </td>
                  <td className="p-2.5">
                    {at(r.end)}
                    <small className="block text-[color:var(--color-muted)]">{ago(r)}</small>
                  </td>
                  <td className="p-2.5 tabular-nums">
                    {checkin(r)}
                    {r.scanned ? <small className="block text-[color:var(--color-muted)]">{t("close.waiting.arrived", { a: r.arrivedBookings, b: r.bookings })}</small> : null}
                  </td>
                  <td className="p-2.5">
                    {chips(r)}
                    {kindOf(r) === "auto" ? <small className="mt-1 block text-[color:var(--color-muted)]">{t("close.waiting.autoHint")}</small> : null}
                  </td>
                  <td className="p-2.5 text-right">{cta(r)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="flex flex-col gap-2.5 md:hidden">
            {vm.open.map((r) => (
              <div key={r.departureId} data-testid="trips-close-waiting-card" data-reason={kindOf(r)} className="flex min-w-0 flex-col gap-1.5 rounded-xl border border-[color:var(--color-line)] p-3 text-sm">
                <b className="[overflow-wrap:anywhere]">
                  {name(r)} · {D.short(r.localDate)} {r.timeText}
                </b>
                <div className="flex justify-between gap-2.5 text-[color:var(--color-ink-soft)]">
                  {t("close.waiting.endedAt")}
                  <b className="text-[color:var(--color-ink)]">{at(r.end)}</b>
                </div>
                <div className="flex justify-between gap-2.5 text-[color:var(--color-ink-soft)]">
                  {t("close.waiting.checkinLbl")}
                  <b className="text-[color:var(--color-ink)]">{checkin(r)}</b>
                </div>
                {chips(r)}
                {cta(r, true)}
              </div>
            ))}
          </div>
        </>
      ) : null}
      {vm.attention.length ? (
        <div data-testid="trips-close-attention" className="flex min-w-0 flex-col gap-2.5 border-t border-[color:var(--color-line)] pt-3">
          <h3 className="text-[15px] font-bold text-[color:var(--color-ink)]">{t("close.attention.title")}</h3>
          {vm.attention.map((r) => {
            const late = r.reasons.includes("LATE_CHECKIN");
            const sale = r.reasons.includes("LATE_SALE");
            return (
              <div key={r.departureId} data-testid="trips-close-attention-row" data-departure={r.departureId} className="flex min-w-0 flex-wrap items-center gap-3 border-b border-[color:var(--color-line)] py-2.5 last:border-b-0">
                <div className="min-w-0 flex-[1_1_220px]">
                  <b className="block text-sm [overflow-wrap:anywhere]">
                    {name(r)} · {D.short(r.localDate)}
                  </b>
                  <small className="block text-sm text-[color:var(--color-muted)] [overflow-wrap:anywhere]">
                    {late ? t("close.attention.lateCheckinBody", { time: at(r.fixUntil) }) : sale ? t("close.attention.lateSaleBody") : t("close.attention.otherBody", { time: at(r.closed) })}
                  </small>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {late ? <Pill testid="trips-close-late-checkin">{t("close.attention.lateCheckin", { n: r.counts.LATE_CHECKIN ?? 0 })}</Pill> : null}
                  {sale ? <Pill testid="trips-close-late-sale">{t("close.attention.lateSale", { n: r.counts.LATE_SALE ?? 0 })}</Pill> : null}
                  {r.reasons.includes("NEEDS_REVIEW") ? <Pill kind="danger">{t("close.attention.review", { n: r.counts.NEEDS_REVIEW ?? 0 })}</Pill> : null}
                  {r.reasons.includes("OWED_AFTER_TRAVEL") ? <Pill kind="muted">{t("close.attention.owed", { n: r.counts.OWED_AFTER_TRAVEL ?? 0 })}</Pill> : null}
                  {r.reasons.includes("PASS_THROUGH_TO_RETURN") ? <Pill kind="muted">{t("close.attention.passThrough", { n: r.counts.PASS_THROUGH_TO_RETURN ?? 0 })}</Pill> : null}
                </div>
                <Link href={href(r)} className={`${BTN} max-md:flex-1`}>
                  {late ? t("close.attention.check") : sale ? t("close.attention.closeItems") : t("close.attention.open")}
                </Link>
              </div>
            );
          })}
        </div>
      ) : null}
    </section>
  );
}
