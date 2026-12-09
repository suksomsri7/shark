"use client";
// TRIPS T1.5 รอบ b ▸ หลังปิดทริป (ภาพ 12b ฉาก 8 · E6 E8 E10): ผลที่ปิด · เช็กอินมาช้าหลังปิด (บนสุด · M7) · ไม่มา + แก้เป็นเดินทางแล้ว (X19 · trips.booking.fix)
//   · ขายหลังปิด + ปิดรายการ (M4 · closeLateBooking) · ต้องตรวจ (ข้อมูลราคาอ่านไม่ได้ · ทางซ่อม MN-1) · ค้างชำระหลังเดินทาง + รับเงิน (M6 · D6 ไปหน้าการจอง) · สรุป (ไม่มียอดรายได้ · D7)
//   🔴 ทุกปุ่มเรียกบริการ a2 ผ่าน server action (ตรวจสิทธิ์/ล็อก/ช่วงเวลาที่เซิร์ฟเวอร์) · จอไม่ตัดสินเงิน
import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { CloseBookingFacts, CloseScreenVM } from "@/lib/modules/trips/close-screens";
import { closeLateBookingAction, confirmNoShowFixAction } from "@/lib/modules/trips/close-actions";
import { useMfText } from "../ManifestParts";
import { useDialogFocus } from "../ops/use-dialog-focus";
import { Alert, Amt, BTN, BTN_PRI, CARD, CARD_HEAD, H2, Law, Note, Pill, Row, SUB, newIdemKey, useCloseFmt } from "./CloseParts";

export default function ClosedView({ unitSlug, vm, channels }: { unitSlug: string; vm: CloseScreenVM; channels: readonly string[] }) {
  const { t, D, at, money } = useCloseFmt();
  const X = useMfText(channels);
  const router = useRouter();
  const [fixFor, setFixFor] = useState<CloseBookingFacts | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<{ code: string; id?: string } | null>(null);
  const h = vm.head;
  const c = vm.closed;
  const base = `/app/u/${unitSlug}/trips`;
  const bookingHref = (id: string) => `${base}/bookings?when=all&b=${encodeURIComponent(id)}`;
  const nameOf = (b: CloseBookingFacts) => b.booker ?? b.code;
  const nowIso = vm.unit.nowIso;
  const open = (b: CloseBookingFacts) => b.status === "NO_SHOW" && b.accountingState !== "RECOGNISED" && b.fixUntilIso !== null && b.fixUntilIso > nowIso;
  const byId = new Map(vm.bookings.map((b) => [b.bookingId, b]));
  const late = vm.lateCheckins.map((e) => ({ e, b: byId.get(e.bookingId) })).filter((x): x is { e: (typeof vm.lateCheckins)[number]; b: CloseBookingFacts } => !!x.b && open(x.b));
  const noShows = vm.bookings.filter((b) => b.status === "NO_SHOW");
  const lateSales = vm.bookings.filter((b) => ["CONFIRMED", "PART_PAID", "PAID"].includes(b.status));
  const review = vm.bookings.filter((b) => b.status === "TRAVELLED" && b.accountingState !== "RECOGNISED");
  const due = vm.bookings.filter((b) => b.status === "TRAVELLED" && b.openDue && (b.outstandingSatang ?? 0) > 0);
  const notes = vm.preview?.crewReport;
  const fixRef = useRef<HTMLDivElement>(null);
  useDialogFocus(fixRef, fixFor !== null, () => setFixFor(null), busy !== null);

  const run = async (key: string, fn: () => Promise<{ ok: boolean; code?: string; details?: Record<string, unknown> }>, id?: string) => {
    if (busy) return;
    setBusy(key);
    setErr(null);
    try {
      const r = await fn();
      if (r.ok) {
        setFixFor(null);
        router.refresh();
      } else setErr({ code: typeof r.details?.reason === "string" ? r.details.reason : (r.code ?? "generic"), id });
    } catch {
      setErr({ code: "generic", id });
    } finally {
      setBusy(null);
    }
  };
  const fix = (b: CloseBookingFacts) => run(`fix:${b.bookingId}`, () => confirmNoShowFixAction(unitSlug, { bookingId: b.bookingId, idempotencyKey: newIdemKey("fix") }), b.bookingId);
  const closeLate = (b: CloseBookingFacts, outcome: "TRAVELLED" | "NO_SHOW") => run(`late:${b.bookingId}:${outcome}`, () => closeLateBookingAction(unitSlug, { bookingId: b.bookingId, outcome, idempotencyKey: newIdemKey("late") }), b.bookingId);
  const errFor = (id: string) =>
    err && err.id === id ? (
      <Alert testid="trips-closed-error" code={err.code} title={err.code === "FIX_WINDOW_PASSED" ? t("close.reasons.FIX_WINDOW_PASSED") : ["NOT_SOLD", "SNAPSHOT_INVALID", "NOT_CLOSED", "OPEN_REFUND", "NOT_NO_SHOW"].includes(err.code) ? t(`close.reasons.${err.code}`) : ["FORBIDDEN", "BUSY", "STATE_CONFLICT", "NOT_FOUND", "VALIDATION"].includes(err.code) ? t(`close.errors.${err.code}`) : t("close.err.generic")} />
    ) : null;
  const fixBtn = (b: CloseBookingFacts, primary: boolean) =>
    vm.caps.canFix ? (
      <button type="button" data-testid="trips-closed-fix" data-booking={b.code} className={primary ? BTN_PRI : BTN} disabled={busy !== null} onClick={() => setFixFor(b)}>
        {t("closed.fix")}
      </button>
    ) : (
      <span className={SUB}>{t("closed.noFixRight")}</span>
    );
  const who = c ? (c.closedByKind === "SYSTEM" ? t("closed.system") : c.closedBy ? `${c.closedBy} (${t("closed.staff")})` : t("closed.staff")) : "";

  return (
    <div data-testid="trips-closed" className="flex min-w-0 flex-col gap-4">
      <div className="flex min-w-0 flex-col gap-2">
        <nav className="flex min-w-0 flex-wrap items-center gap-x-1.5 text-sm text-[color:var(--color-muted)]">
          <Link href={`${base}/departures?view=week&start=${h.localDate}&dep=${encodeURIComponent(h.id)}`} className="inline-flex min-h-11 items-center underline underline-offset-2">
            {t("close.crumb")}
          </Link>
          <span aria-hidden="true">›</span>
          <span className="whitespace-nowrap">{D.full(h.localDate)}</span>
        </nav>
        <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2">
          <div className="min-w-0 flex-[1_1_320px]">
            <h1 data-testid="trips-closed-title" className="text-xl font-bold text-[color:var(--color-ink)] [overflow-wrap:anywhere]">
              {t("closed.title", { product: X.T(h.title.th, h.title.en) })}
            </h1>
            {c ? (
              <p data-testid="trips-closed-stats" data-pax={c.travelledPax} data-basis={c.paxBasis === "SCAN" ? "scan" : "seats"} className="text-sm text-[color:var(--color-ink-soft)] [overflow-wrap:anywhere]">
                {t("closed.by", { time: at(c.closedAt), who })} · {t("closed.stats", { a: c.travelledBookings, p: c.travelledPax, n: c.noShowBookings })}
                {c.paxBasis === "SCAN" ? ` (${t("closed.byScan")})` : ""}
              </p>
            ) : null}
          </div>
          <Pill kind="fill" testid="trips-closed-badge">
            {t("closed.badge")}
          </Pill>
        </div>
      </div>
      <Note testid="trips-closed-unposted" accent title={t("closed.unposted")}>
        {t("closed.unpostedBody")}
      </Note>

      {late.length ? (
        <section data-testid="trips-closed-late-checkin" className={CARD}>
          <div className={CARD_HEAD}>
            <h2 className={H2}>{t("closed.lateCheckin", { n: late.length })}</h2>
            <span className={SUB}>{t("closed.lateCheckinHint")}</span>
          </div>
          <div>
            {late.map(({ e, b }) => (
              <div key={b.bookingId}>
                <Row title={`${nameOf(b)} · ${b.code}`} sub={t("closed.lateCheckinItem", { n: e.paxCount, time: e.deviceAt?.time ?? e.receivedAt?.time ?? "—", until: at(b.fixUntil) })}>
                  <Pill kind="danger">{t("close.outcome.NO_SHOW")}</Pill>
                  {fixBtn(b, true)}
                </Row>
                {errFor(b.bookingId)}
              </div>
            ))}
          </div>
        </section>
      ) : null}

      <div className="grid min-w-0 grid-cols-1 items-start gap-5 xl:grid-cols-2">
        {noShows.length ? (
          <section data-testid="trips-closed-noshow" className={CARD}>
            <h2 className={H2}>{t("closed.noShow", { n: noShows.length })}</h2>
            <div>
              {noShows.map((b) => (
                <div key={b.bookingId}>
                  <Row title={`${nameOf(b)} · ${b.code}`} sub={b.accountingState === "RECOGNISED" ? t("closed.noShowSettled") : open(b) ? t("closed.noShowItem", { until: at(b.fixUntil) }) : t("closed.fixPassed", { time: at(b.fixUntil) })}>
                    {open(b) ? fixBtn(b, false) : null}
                  </Row>
                  {!open(b) && b.accountingState !== "RECOGNISED" ? (
                    <Alert testid="trips-closed-error" code="FIX_WINDOW_PASSED" title={t("closed.fixPassed", { time: at(b.fixUntil) })}>
                      {t("closed.fixPassedBody")}
                    </Alert>
                  ) : null}
                  {errFor(b.bookingId)}
                </div>
              ))}
            </div>
          </section>
        ) : null}

        {lateSales.length ? (
          <section data-testid="trips-closed-late-sale" className={CARD}>
            <h2 className={H2}>{t("closed.lateSale", { n: lateSales.length })}</h2>
            <p className={SUB}>{t("closed.lateSaleHint")}</p>
            {lateSales.map((b) => (
              <div key={b.bookingId} data-testid="trips-closed-late-sale-row" data-booking={b.code} className="flex min-w-0 flex-col gap-2">
                <Row title={`${nameOf(b)} · ${b.code}`} sub={b.paidAt ? t("closed.lateSaleItem", { time: at(b.paidAt), n: b.checkedInPax }) : t("closed.lateSaleItemNoPay", { n: b.checkedInPax })} />
                {vm.caps.canClose ? (
                  <div className="flex flex-wrap gap-2.5">
                    <button type="button" data-testid="trips-closed-late-sale-noshow" className={`${BTN} max-md:flex-1`} disabled={busy !== null} onClick={() => void closeLate(b, "NO_SHOW")}>
                      {t("closed.asNoShow")}
                    </button>
                    <button type="button" data-testid="trips-closed-late-sale-travelled" className={`${BTN_PRI} max-md:flex-1`} disabled={busy !== null} onClick={() => void closeLate(b, "TRAVELLED")}>
                      {t("closed.asTravelled")}
                    </button>
                  </div>
                ) : null}
                {errFor(b.bookingId)}
              </div>
            ))}
          </section>
        ) : null}

        {review.length ? (
          <section data-testid="trips-closed-review" className={CARD}>
            <h2 className={H2}>{t("closed.review", { n: review.length })}</h2>
            {review.map((b) => (
              <div key={b.bookingId}>
                <Row title={`${nameOf(b)} · ${b.code}`} sub={t("closed.reviewItem")}>
                  {vm.caps.canClose ? (
                    <button type="button" data-testid="trips-closed-repair" className={BTN} disabled={busy !== null} onClick={() => void closeLate(b, "TRAVELLED")}>
                      {t("closed.repair")}
                    </button>
                  ) : null}
                </Row>
                {errFor(b.bookingId)}
              </div>
            ))}
          </section>
        ) : null}

        {due.length ? (
          <section data-testid="trips-closed-due" className={CARD}>
            <div className={CARD_HEAD}>
              <h2 className={H2}>{t("closed.due")}</h2>
              <Law />
            </div>
            <div>
              {due.map((b) => (
                <Row key={b.bookingId} title={`${nameOf(b)} · ${b.code}`} sub={t("close.due.closedItem")}>
                  <Amt danger>{money(b.outstandingSatang)}</Amt>
                  <Link data-testid="trips-closed-receive" href={bookingHref(b.bookingId)} className={BTN}>
                    {t("close.due.receive")}
                  </Link>
                </Row>
              ))}
            </div>
          </section>
        ) : null}

        {c ? (
          <section data-testid="trips-closed-summary" className={CARD}>
            <h2 className={H2}>{t("closed.summary.title")}</h2>
            <div>
              <Row title={t("closed.summary.bookings")} sub={`${t("closed.summary.bookingsNote", { n: c.travelledBookings, p: c.travelledPax })}${c.paxBasis === "SCAN" ? ` · ${t("closed.byScan")}` : ""}`} />
              <Row title={t("closed.summary.commission")} sub={t("closed.summary.commissionNote", { n: c.commissionAgents })}>
                <Amt>{money(c.commissionEarnedSatang)}</Amt>
              </Row>
              <Row testid="trips-closed-passthrough" title={t("closed.summary.ptReturn")} sub={t("closed.summary.ptNote")}>
                <Amt>{c.passThroughToReturnSatang ? money(c.passThroughToReturnSatang) : "—"}</Amt>
              </Row>
              <Row title={t("closed.summary.notes")} sub={notes && (notes.incident || notes.equipment) ? [notes.incident, notes.equipment].filter(Boolean).join(" · ") : t("closed.summary.notesNone")} />
            </div>
          </section>
        ) : null}
      </div>

      {fixFor ? (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-4">
          <div ref={fixRef} role="dialog" aria-modal="true" aria-label={t("closed.fixTitle")} tabIndex={-1} data-testid="trips-closed-fix-dialog" className="flex w-full max-w-md flex-col gap-3 rounded-t-2xl bg-[color:var(--color-surface)] p-5 sm:rounded-2xl">
            <h3 className="text-base font-bold text-[color:var(--color-ink)]">{t("closed.fixTitle")}</h3>
            <p className={SUB}>{t("closed.fixBody", { name: nameOf(fixFor), code: fixFor.code })}</p>
            {errFor(fixFor.bookingId)}
            <div className="flex flex-wrap justify-end gap-2.5">
              <button type="button" className={`${BTN} max-sm:flex-1`} disabled={busy !== null} onClick={() => setFixFor(null)}>
                {t("closed.cancel")}
              </button>
              <button type="button" data-testid="trips-closed-fix-confirm" className={`${BTN_PRI} max-sm:flex-1`} disabled={busy !== null} onClick={() => void fix(fixFor)}>
                {busy ? t("close.working") : t("closed.fixConfirm")}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
