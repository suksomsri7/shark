"use client";
// TRIPS T1.5 รอบ b ▸ จอปิดทริป ฝั่งร้าน (ภาพ 12b ฉาก 7 ดูตัวอย่าง → ยืนยัน · ฉาก 8 หลังปิด · สถานะ E1–E12)
//   ข้อมูลจาก loadCloseScreenVM (ตัวอย่าง = previewTripClose ของบริการ a2) · ปุ่มยืนยันส่ง planHash ของตัวอย่างที่เห็น — ข้อมูลเปลี่ยน ⇒ PLAN_CHANGED (B2)
//   🔴 ไม่คิดเงิน/สถานะ/ค่าคอมฯ ในจอ — แสดงค่าจากบริการ · ยอดเงินเฉพาะผู้มี trips.booking.view (ตัวโหลดให้ null) · ไม่แสดงยอดรายได้ที่รับรู้ (มติรอบ 3 D7)
import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { CloseBookingFacts, CloseScreenPreviewBooking as ClosePreviewBooking, CloseScreenVM } from "@/lib/modules/trips/close-screens";
import { closeTripAction, previewCloseAction } from "@/lib/modules/trips/close-actions";
import { useMfText } from "../ManifestParts";
import { Alert, Amt, BTN, BTN_PRI, CARD, CARD_HEAD, Check, H2, Kpi, Law, Note, Pill, Radio, Row, SUB, newIdemKey, useCloseFmt } from "./CloseParts";
import ClosedView from "./ClosedView";

type Err = { code: string; n?: number } | null;
const NOTE_MAX = 500;

export default function CloseScreen({ unitSlug, vm: vm0, channels }: { unitSlug: string; vm: CloseScreenVM; channels: readonly string[] }) {
  const { t, D, at, money } = useCloseFmt();
  const X = useMfText(channels);
  const router = useRouter();
  const [vm, setVm] = useState(vm0);
  const [busy, setBusy] = useState<"close" | "refresh" | null>(null);
  const [err, setErr] = useState<Err>(null);
  const [confirmNoShow, setConfirmNoShow] = useState(false);
  const [confirmEarly, setConfirmEarly] = useState(false);
  const [mode, setMode] = useState<"none" | "all" | "notYet">(vm0.preview?.allTravelled ? "all" : "none");
  const [incident, setIncident] = useState(vm0.preview?.crewReport?.incident ?? "");
  const [equipment, setEquipment] = useState(vm0.preview?.crewReport?.equipment ?? "");
  const [idem] = useState(() => newIdemKey("close"));
  // มติรอบ 7 ข้อ 4: ติ๊กยืนยันผูกกับตัวอย่างที่เห็น — planHash เปลี่ยน (ดูตัวอย่างใหม่/สลับทุกคนเดินทาง) ⇒ ล้างติ๊ก
  const [hashSeen, setHashSeen] = useState(vm0.preview?.planHash ?? null);
  const curHash = vm.preview?.planHash ?? null;
  if (curHash !== hashSeen) {
    setHashSeen(curHash);
    setConfirmNoShow(false);
    setConfirmEarly(false);
  }
  const h = vm.head;
  const base = `/app/u/${unitSlug}/trips`;
  const backHref = `${base}/departures?view=week&start=${h.localDate}&dep=${encodeURIComponent(h.id)}`;
  const bookingHref = (id: string) => `${base}/bookings?when=all&b=${encodeURIComponent(id)}`;
  const title = X.T(h.title.th, h.title.en);
  const facts = useMemo(() => new Map(vm.bookings.map((b) => [b.bookingId, b])), [vm.bookings]);
  const nameOf = (id: string, code: string) => facts.get(id)?.booker ?? code;

  const reload = async (allTravelled: boolean) => {
    setBusy("refresh");
    setErr(null);
    try {
      const r = await previewCloseAction(unitSlug, { departureId: h.id, allTravelled });
      if (r.ok) setVm(r.vm);
      else setErr({ code: r.code });
    } catch {
      setErr({ code: "generic" });
    } finally {
      setBusy(null);
    }
  };

  // ── ปิดแล้ว ⇒ ฉาก 8 ──
  if (vm.closed || vm.preview?.closed) return <ClosedView unitSlug={unitSlug} vm={vm} channels={channels} />;

  const pv = vm.preview;
  const head = (
    <div className="flex min-w-0 flex-col gap-2">
      <nav className="flex min-w-0 flex-wrap items-center gap-x-1.5 text-sm text-[color:var(--color-muted)]">
        <Link data-testid="trips-close-back-link" href={backHref} className="inline-flex min-h-11 items-center underline underline-offset-2">
          {t("close.crumb")}
        </Link>
        <span aria-hidden="true">›</span>
        <span className="whitespace-nowrap">{D.full(h.localDate)}</span>
      </nav>
      <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2">
        <div className="min-w-0 flex-[1_1_320px]">
          <h1 data-testid="trips-close-title" className="text-xl font-bold text-[color:var(--color-ink)] [overflow-wrap:anywhere]">
            {t("close.title", { product: title })}
          </h1>
          <p className="text-sm text-[color:var(--color-ink-soft)] [overflow-wrap:anywhere]">
            {t("close.sub", { date: D.full(h.localDate), start: h.timeText, end: h.endTimeText })}
            {vm.stamps.crewReportAt ? ` · ${t("close.guideSent", { time: at(vm.stamps.crewReportAt) })}` : ""}
          </p>
        </div>
        {pv ? (
          <div className="flex flex-wrap items-center gap-2">
            <Pill kind="muted" testid="trips-close-preview-at">
              {t("close.previewAt", { time: vm.stamps.previewAt?.time ?? "" })}
            </Pill>
            <button type="button" data-testid="trips-close-refresh" className={BTN} disabled={busy !== null} onClick={() => void reload(mode === "all")}>
              {busy === "refresh" ? t("close.working") : t("close.refresh")}
            </button>
          </div>
        ) : null}
        <Link data-testid="trips-close-ops-link" href={`${base}/departures/${encodeURIComponent(h.id)}/ops`} className={BTN}>
          {t("close.checkinPage")}
        </Link>
      </div>
    </div>
  );

  // ── ดูอย่างเดียว (E9) / ยกเลิก (E11) / ดูตัวอย่างไม่ได้ ──
  if (!pv) {
    const pe = vm.previewError;
    return (
      <div data-testid="trips-close" data-readonly="true" className="flex min-w-0 flex-col gap-4">
        {head}
        {pe?.code === "FORBIDDEN" ? (
          <Note testid="trips-close-readonly" title={t("close.err.readonly")}>
            {t("close.err.readonlyBody")}
          </Note>
        ) : (
          <Alert testid="trips-close-error" code={pe?.reason ?? pe?.code ?? "generic"} title={errTitle(t, pe?.reason ?? pe?.code ?? "generic")} />
        )}
        <PlanTable vm={vm} rows={[]} nameOf={nameOf} X={X} money={money} readonly />
      </div>
    );
  }

  const travelled = pv.bookings.filter((b) => b.outcome === "TRAVELLED");
  const noShows = pv.bookings.filter((b) => b.outcome === "NO_SHOW");
  const partly = travelled.filter((b) => b.checkedInPax > 0 && b.checkedInPax < b.seats).length;
  const dueRows = travelled.filter((b) => (b.outstandingSatang ?? 0) > 0);
  const canMoney = vm.caps.canViewMoney;
  const comms = pv.bookings.flatMap((b) => b.commissions.filter((c) => c.status === "EARN" && c.earnedSatang !== null).map((c) => ({ ...c, b })));
  const commSum = comms.reduce((s, c) => s + (c.earnedSatang ?? 0), 0);
  const ptRows = pv.bookings.filter((b) => (b.noShowPassThroughSatang ?? 0) > 0 && (b.outcome === "NO_SHOW" || b.checkedInPax < b.seats));
  const showAllChoice = !pv.hasCheckinEvents && (pv.counts.noShow > 0 || pv.allTravelled);
  const blockers = pv.beforeStart || pv.cancelled || pv.openRefunds.length > 0 || mode === "notYet" || (noShows.length > 0 && !confirmNoShow) || (pv.beforeEnd && !confirmEarly);
  const tooLong = [...incident].length > NOTE_MAX || [...equipment].length > NOTE_MAX;

  const onClose = async () => {
    if (busy || blockers || tooLong) return;
    setBusy("close");
    setErr(null);
    try {
      const notes = incident.trim() || equipment.trim() ? { ...(incident.trim() ? { incident } : {}), ...(equipment.trim() ? { equipment } : {}) } : undefined;
      const r = await closeTripAction(unitSlug, {
        departureId: h.id,
        planHash: pv.planHash,
        idempotencyKey: idem,
        ...(noShows.length ? { confirmNoShow: true } : {}),
        ...(pv.allTravelled ? { allTravelled: true } : {}),
        ...(pv.beforeEnd ? { confirmEarly: true } : {}),
        ...(notes ? { notes } : {}),
      });
      if (r.ok) {
        router.refresh();
        return;
      }
      const det = (r as { details?: Record<string, unknown> }).details;
      const reason = typeof det?.reason === "string" ? det.reason : r.code;
      const ids = Array.isArray(det?.bookingIds) ? det.bookingIds.length : undefined;
      setErr({ code: reason, n: ids });
      if (reason === "ALREADY_CLOSED") router.refresh();
    } catch {
      setErr({ code: "generic" });
    } finally {
      setBusy(null);
    }
  };

  return (
    <div data-testid="trips-close" data-plan-hash={pv.planHash} className="flex min-w-0 flex-col gap-4">
      {head}
      {pv.cancelled ? (
        <Note testid="trips-close-cancelled" title={t("close.err.CANCELLED")}>
          {t("close.err.CANCELLED_BODY")}
        </Note>
      ) : null}
      {pv.beforeStart ? (
        <Note testid="trips-close-before-start" title={t("close.err.BEFORE_START", { time: `${D.short(h.localDate)} ${h.timeText}` })}>
          {t("close.err.BEFORE_START_BODY")}
        </Note>
      ) : null}

      {/* ── 4 การ์ดตัวเลข ── */}
      <div data-testid="trips-close-kpis" role="group" aria-label={t("close.kpi.aria")} className="grid min-w-0 grid-cols-2 gap-3 md:grid-cols-4">
        <Kpi
          testid="trips-close-kpi-travelled"
          label={t("close.kpi.travelled")}
          value={t("close.kpi.bookings", { n: travelled.length })}
          note={partly ? t("close.kpi.travelledNote", { p: travelled.reduce((s, b) => s + (pv.allTravelled ? b.seats : b.checkedInPax), 0), n: partly }) : t("close.kpi.travelledNoteFull", { p: travelled.reduce((s, b) => s + (pv.allTravelled ? b.seats : b.checkedInPax), 0) })}
        />
        <Kpi testid="trips-close-kpi-noshow" label={t("close.kpi.noShow")} value={t("close.kpi.bookings", { n: noShows.length })} note={t("close.kpi.noShowNote", { p: noShows.reduce((s, b) => s + b.seats, 0), time: at(vm.stamps.fixIfNow) })} />
        <Kpi testid="trips-close-kpi-due" label={t("close.kpi.due")} danger={canMoney && dueRows.length > 0} value={canMoney ? money(dueRows.reduce((s, b) => s + (b.outstandingSatang ?? 0), 0)) : "—"} note={canMoney ? t("close.kpi.dueNote", { n: dueRows.length }) : t("close.kpi.hidden")} />
        <Kpi testid="trips-close-kpi-commission" label={t("close.kpi.commission")} value={canMoney ? money(commSum) : "—"} note={canMoney ? t("close.kpi.commissionNote", { n: new Set(comms.map((c) => c.agentAccountId)).size }) : t("close.kpi.hidden")} />
      </div>

      {pv.openRefunds.length ? (
        <div data-testid="trips-close-blocked" className={CARD}>
          <Alert testid="trips-close-error" code="OPEN_REFUND" title={t("close.err.OPEN_REFUND", { n: pv.openRefunds.length })}>
            {t("close.err.OPEN_REFUND_BODY")}
          </Alert>
          {pv.openRefunds.map((r) => (
            <Row key={r.requestId} testid="trips-close-refund-row" title={`${nameOf(r.bookingId, r.code)} · ${r.code}`}>
              <Link href={bookingHref(r.bookingId)} className={BTN}>
                {t("close.err.openRequest")}
              </Link>
            </Row>
          ))}
        </div>
      ) : null}

      <div className="grid min-w-0 grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-5">
          <PlanTable vm={vm} rows={pv.bookings} nameOf={nameOf} X={X} money={money} />
          {canMoney && dueRows.length ? (
            <section data-testid="trips-close-due" className={CARD}>
              <div className={CARD_HEAD}>
                <h2 className={H2}>{t("close.due.title")}</h2>
                <Law testid="trips-close-law-vat" />
              </div>
              <div>
                {dueRows.map((b) => (
                  <Row key={b.bookingId} title={`${nameOf(b.bookingId, b.code)} · ${b.code}`} sub={t("close.due.item")}>
                    <Amt danger>{money(b.outstandingSatang)}</Amt>
                    <Link data-testid="trips-close-receive" href={bookingHref(b.bookingId)} className={BTN}>
                      {t("close.due.receive")}
                    </Link>
                  </Row>
                ))}
              </div>
              <Note icon="!">
                {t("close.due.ptNote")}
                {vm.vatRegistered ? ` · ${t("close.due.vatNote")}` : ""}
              </Note>
            </section>
          ) : null}
        </div>
        <div className="flex min-w-0 flex-col gap-5">
          {canMoney && pv.bookings.some((b) => b.commissions.length) ? (
            <section data-testid="trips-close-commission" className={CARD}>
              <h2 className={H2}>{t("close.commission.title")}</h2>
              <div>
                {pv.bookings.flatMap((b) =>
                  b.commissions.map((c, i) => (
                    <Row key={`${b.bookingId}:${i}`} title={`${facts.get(b.bookingId)?.agentCode ?? ""} · ${nameOf(b.bookingId, b.code)}`} sub={c.status === "EARN" ? t(c.settleMode === "NETTED" ? "close.commission.netted" : "close.commission.payout") : c.status === "LATER" ? t("close.commission.later") : c.status === "VOID" ? t("close.commission.void") : t("close.commission.skip")}>
                      <Amt>{c.status === "EARN" ? money(c.earnedSatang) : "—"}</Amt>
                    </Row>
                  )),
                )}
              </div>
              <p className={SUB}>{t("close.commission.note")}</p>
            </section>
          ) : null}
          {canMoney && ptRows.length ? (
            <section data-testid="trips-close-passthrough" className={CARD}>
              <div className={CARD_HEAD}>
                <h2 className={H2}>{t("close.pt.title")}</h2>
                <Law />
              </div>
              <div>
                {ptRows.map((b) => (
                  <Row key={b.bookingId} title={t("close.pt.item", { name: nameOf(b.bookingId, b.code) })} sub={b.outcome === "NO_SHOW" ? t("close.pt.pending", { time: at(vm.stamps.fixIfNow) }) : t("close.pt.partial")}>
                    <Amt>{money(b.noShowPassThroughSatang)}</Amt>
                  </Row>
                ))}
              </div>
              <p className={SUB}>{t("close.pt.noRefund")}</p>
            </section>
          ) : null}
          <section data-testid="trips-close-notes" className={CARD}>
            <div className={CARD_HEAD}>
              <h2 className={H2}>{t("close.notes.title")}</h2>
              <span className={SUB}>{t("close.notes.hint")}</span>
            </div>
            {!pv.crewReport ? <p className={SUB}>{t("close.notes.none")}</p> : null}
            <label className="flex min-w-0 flex-col gap-1 text-sm text-[color:var(--color-ink)]">
              <span className="font-medium">{t("close.notes.incident")}</span>
              <textarea data-testid="trips-close-note-incident" className="input min-h-16 w-full min-w-0 text-sm" maxLength={NOTE_MAX} value={incident} onChange={(e) => setIncident(e.target.value)} />
            </label>
            <label className="flex min-w-0 flex-col gap-1 text-sm text-[color:var(--color-ink)]">
              <span className="font-medium">{t("close.notes.equipment")}</span>
              <textarea data-testid="trips-close-note-equipment" className="input min-h-11 w-full min-w-0 text-sm" maxLength={NOTE_MAX} value={equipment} onChange={(e) => setEquipment(e.target.value)} />
            </label>
          </section>
        </div>
      </div>

      {/* ── ยืนยัน ── */}
      <section data-testid="trips-close-confirm-box" className={CARD}>
        {showAllChoice ? (
          <div data-testid="trips-close-all-travelled" className="flex min-w-0 flex-col gap-2">
            <b className="text-sm text-[color:var(--color-ink)]">{t("close.allTravelled.title")}</b>
            <span className={SUB}>{t("close.allTravelled.hint")}</span>
            <Radio
              testid="trips-close-all-travelled-yes"
              name="trips-close-mode"
              checked={mode === "all"}
              onChange={() => {
                setMode("all");
                void reload(true);
              }}
              title={t("close.allTravelled.label")}
            >
              {t("close.allTravelled.body", { n: pv.bookings.length, p: pv.bookings.reduce((s, b) => s + b.seats, 0) })}
            </Radio>
            <Radio
              testid="trips-close-all-travelled-no"
              name="trips-close-mode"
              checked={mode === "notYet"}
              onChange={() => {
                setMode("notYet");
                if (pv.allTravelled) void reload(false);
              }}
              title={t("close.allTravelled.notYet")}
            >
              {t("close.allTravelled.notYetBody")}
            </Radio>
          </div>
        ) : null}
        {noShows.length && mode !== "notYet" ? (
          <Check
            testid="trips-close-confirm-noshow"
            checked={confirmNoShow}
            onChange={setConfirmNoShow}
            title={t("close.confirmNoShow", { n: noShows.length })}
          >
            {t("close.confirmNoShowBody", { list: noShows.slice(0, 6).map((b) => `${nameOf(b.bookingId, b.code)} (${b.code})`).join(", ") + (noShows.length > 6 ? " …" : ""), time: at(vm.stamps.fixIfNow) })}
          </Check>
        ) : null}
        {pv.noShowOwing.length && mode !== "notYet" ? (
          <Note testid="trips-close-noshow-owing" icon="!" title={t("close.noShowOwing.title")}>
            {pv.noShowOwing.map((b) => b.code).join(", ")} · {t("close.noShowOwing.body")}
          </Note>
        ) : null}
        {pv.beforeEnd && !pv.beforeStart ? (
          <>
            <Alert testid="trips-close-early" code="BEFORE_END" title={t("close.early.title")}>
              {t("close.early.body")}
            </Alert>
            <Check testid="trips-close-confirm-early" checked={confirmEarly} onChange={setConfirmEarly} title={t("close.confirmEarly")} />
          </>
        ) : null}
        <Note title={t("close.effects.title")}>{t("close.effects.body")}</Note>
        {tooLong ? <Alert testid="trips-close-error" code="VALIDATION" title={t("ops.errors.NOTE_TOO_LONG")} /> : null}
        {err ? (
          <Alert
            testid="trips-close-error"
            code={err.code}
            title={errTitle(t, err.code, err.n)}
            action={
              err.code === "PLAN_CHANGED" ? (
                <button type="button" className={BTN_PRI} onClick={() => void reload(mode === "all")}>
                  {t("close.refresh")}
                </button>
              ) : null
            }
          >
            {err.code === "PLAN_CHANGED" ? t("close.err.PLAN_CHANGED_BODY") : err.code === "ALREADY_CLOSED" ? t("close.err.ALREADY_CLOSED_BODY") : null}
          </Alert>
        ) : null}
        <div className="flex min-w-0 flex-wrap items-center gap-2.5 border-t border-[color:var(--color-line)] pt-3.5">
          <Link href={backHref} className={`${BTN} max-md:flex-[1_1_100%]`}>
            {t("close.back")}
          </Link>
          <span className="flex-1" />
          <button type="button" data-testid="trips-close-submit" className={`${BTN_PRI} max-md:flex-[1_1_100%]`} disabled={busy !== null || blockers || tooLong} onClick={() => void onClose()}>
            {busy === "close" ? t("close.working") : t("close.submit")}
          </button>
        </div>
      </section>
    </div>
  );
}

function errTitle(t: ReturnType<typeof useCloseFmt>["t"], code: string, n?: number): string {
  if (["PLAN_CHANGED", "ALREADY_CLOSED", "CANCELLED"].includes(code)) return t(`close.err.${code}`);
  if (code === "OPEN_REFUND") return t("close.err.OPEN_REFUND", { n: n ?? 1 });
  const known = ["BEFORE_START", "BEFORE_END", "CONFIRM_NO_SHOW_REQUIRED", "ALL_TRAVELLED_NOT_ALLOWED", "NOTES_HAVE_CONTACT", "SNAPSHOT_INVALID", "FIX_WINDOW_PASSED", "NOT_SOLD", "NOT_CLOSED"];
  if (known.includes(code)) return t(`close.reasons.${code}`);
  if (["VALIDATION", "NOT_FOUND", "FORBIDDEN", "STATE_CONFLICT", "IDEMPOTENCY_CONFLICT", "BUSY"].includes(code)) return t(`close.errors.${code}`);
  return t("close.err.generic");
}

/** ตารางผลต่อการจอง (จอกว้าง) + การ์ดรายแถว (จอแคบ) */
function PlanTable({ vm, rows, nameOf, X, money, readonly }: { vm: CloseScreenVM; rows: readonly ClosePreviewBooking[]; nameOf: (id: string, code: string) => string; X: ReturnType<typeof useMfText>; money: (n: number | null | undefined) => string; readonly?: boolean }) {
  const { t } = useCloseFmt();
  const facts = new Map(vm.bookings.map((b) => [b.bookingId, b]));
  const unfinished = vm.preview?.unfinished ?? [];
  const list: { id: string; code: string; outcome: string; f: CloseBookingFacts | undefined; p: ClosePreviewBooking | null }[] = readonly
    ? vm.bookings.filter((b) => ["CONFIRMED", "PART_PAID", "PAID", "HOLD", "PENDING"].includes(b.status)).map((b) => ({ id: b.bookingId, code: b.code, outcome: ["HOLD", "PENDING"].includes(b.status) ? "UNTOUCHED" : "", f: b, p: null }))
    : [
        ...[...rows].sort((a, b) => (a.outcome === b.outcome ? 0 : a.outcome === "NO_SHOW" ? -1 : 1)).map((p) => ({ id: p.bookingId, code: p.code, outcome: p.outcome, f: facts.get(p.bookingId), p })),
        ...unfinished.map((u) => ({ id: u.bookingId, code: u.code, outcome: "UNTOUCHED", f: facts.get(u.bookingId), p: null })),
      ];
  const payLabel = (s: string) => (s === "PAID" ? t("close.plan.paid") : s === "PART_PAID" ? t("close.plan.partPaid") : s === "CONFIRMED" ? t("close.plan.unpaid") : s === "HOLD" ? t("close.plan.hold") : s === "PENDING" ? t("close.plan.pending") : "");
  const chan = (f: CloseBookingFacts | undefined) => (f ? (f.agentCode ? `${X.channel(f.channel)} ${f.agentCode}` : X.channel(f.channel)) : "");
  const pill = (o: string) =>
    o === "NO_SHOW" ? <Pill kind="danger">{t("close.outcome.NO_SHOW")}</Pill> : o === "TRAVELLED" ? <Pill kind="fill">{t("close.outcome.TRAVELLED")}</Pill> : o === "UNTOUCHED" ? <Pill kind="muted" testid="trips-close-unfinished">{t("close.unfinished")}</Pill> : null;
  const why = (r: (typeof list)[number]) => {
    if (r.outcome === "UNTOUCHED") return t("close.plan.holdHint");
    if (!r.p) return "";
    if (r.p.reason === "SNAPSHOT_INVALID") return t("close.plan.snapshot");
    if (r.outcome === "NO_SHOW") return t("close.plan.noneIn");
    if (vm.preview?.allTravelled) return t("close.plan.allTravelled");
    return r.p.checkedInPax > 0 && r.p.checkedInPax < r.p.seats ? t("close.plan.partly") : "";
  };
  const ratio = (r: (typeof list)[number]) => (r.outcome === "UNTOUCHED" ? "—" : `${r.p?.checkedInPax ?? r.f?.checkedInPax ?? 0}/${r.p?.seats ?? r.f?.seats ?? 0}`);
  const due = (r: (typeof list)[number]) => {
    const v = r.p ? r.p.outstandingSatang : r.f?.outstandingSatang ?? null;
    return r.outcome === "TRAVELLED" && v && v > 0 ? money(v) : "—";
  };
  return (
    <section data-testid="trips-close-plan" className={CARD}>
      <h2 className={H2}>{t("close.plan.title")}</h2>
      {vm.truncated ? <p className={SUB}>{t("close.truncated")}</p> : null}
      <table className="hidden w-full table-fixed border-collapse text-sm md:table">
        <colgroup>
          <col className="w-[30%]" />
          <col className="w-[18%]" />
          <col className="w-[12%]" />
          <col className="w-[22%]" />
          <col className="w-[18%]" />
        </colgroup>
        <thead>
          <tr className="border-b border-[color:var(--color-line)] text-left text-sm font-semibold text-[color:var(--color-muted)]">
            <th className="px-2.5 py-2.5 font-semibold">{t("close.plan.col.booking")}</th>
            <th className="px-2.5 py-2.5 font-semibold">{t("close.plan.col.channel")}</th>
            <th className="px-2.5 py-2.5 text-right font-semibold">{t("close.plan.col.ratio")}</th>
            <th className="px-2.5 py-2.5 font-semibold">{t("close.plan.col.outcome")}</th>
            <th className="px-2.5 py-2.5 text-right font-semibold">{t("close.plan.col.due")}</th>
          </tr>
        </thead>
        <tbody>
          {list.map((r) => (
            <tr key={r.id} data-testid="trips-close-plan-row" data-booking={r.code} data-outcome={r.outcome || r.f?.status} className={`border-b border-[color:var(--color-line)] align-top ${r.outcome === "NO_SHOW" ? "bg-[color:var(--color-surface-2)]" : ""}`}>
              <td className="px-2.5 py-3 [overflow-wrap:anywhere]">
                <b className="block">{nameOf(r.id, r.code)}</b>
                <small className="block text-[color:var(--color-muted)]">
                  {r.code}
                  {r.f ? ` · ${payLabel(r.f.status)}` : ""}
                </small>
              </td>
              <td className="px-2.5 py-3 [overflow-wrap:anywhere]">{chan(r.f)}</td>
              <td className="px-2.5 py-3 text-right tabular-nums">{ratio(r)}</td>
              <td className="px-2.5 py-3">
                {pill(r.outcome)}
                <small className="block text-[color:var(--color-muted)]">{why(r)}</small>
              </td>
              <td className={`px-2.5 py-3 text-right tabular-nums ${due(r) !== "—" ? "font-bold text-[color:var(--color-danger)]" : ""}`}>{due(r)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="flex flex-col gap-2.5 md:hidden">
        {list.map((r) => (
          <div key={r.id} data-testid="trips-close-plan-card" data-outcome={r.outcome} className="flex min-w-0 flex-col gap-1.5 rounded-xl border border-[color:var(--color-line)] p-3 text-sm">
            <div className="flex min-w-0 items-start justify-between gap-2">
              <b className="min-w-0 [overflow-wrap:anywhere]">
                {nameOf(r.id, r.code)} · {r.code}
              </b>
              {pill(r.outcome)}
            </div>
            <div className="flex justify-between gap-2.5 text-[color:var(--color-ink-soft)]">
              <span className="min-w-0 [overflow-wrap:anywhere]">
                {chan(r.f)}
                {why(r) ? ` · ${why(r)}` : ""}
              </span>
              <b className="tabular-nums text-[color:var(--color-ink)]">{r.outcome === "UNTOUCHED" ? "—" : t("close.plan.came", { a: r.p?.checkedInPax ?? 0, b: r.p?.seats ?? 0 })}</b>
            </div>
            {due(r) !== "—" ? (
              <div className="flex justify-between gap-2.5 text-[color:var(--color-ink-soft)]">
                <span>{t("close.plan.col.due")}</span>
                <b className="tabular-nums text-[color:var(--color-danger)]">{due(r)}</b>
              </div>
            ) : null}
          </div>
        ))}
      </div>
    </section>
  );
}
