"use client";
// ─────────────────────────────────────────────────────────────
// components/ticket/PeriodsTab.tsx — B2 #4 แท็บ "ช่วงใช้ได้" ของอีเวนต์แบบไม่ระบุวัน (K1.2 b1b · ภาพ 26-ticket-shop-sessions "แบบไม่ระบุวัน")
//   รอบ = ช่วงใช้ได้ (startsAt – endsAt ปลายเปิด) · วันสุดท้าย = vm.sessions[].lastDay (วันไทยของ endsAt − 1 ms · ตัวอ่าน a3-1)
//   ปิดขาย = cutoffAt ?? endsAt ⇒ ว่าง = "ถึงวันสุดท้ายของช่วง" · ตัวเลขทุกช่องจาก loadTicketEventVM ตรงตัว
//   เพิ่มช่วง = createSessions {mode:"SLOTS", slots:[{startsAt, endsAt}]} (บริการตรวจทับ/อดีต/สวิตช์) · แผงช่วง = SessionPanel (โหมดไม่ระบุวัน)
//   สวิตช์ปิด (vm.openDatedEnabled = false) ⇒ ไม่มีปุ่มเพิ่ม + แถบบอกเหตุ (บริการปฏิเสธ OPEN_DATED_NOT_ENABLED อยู่แล้ว)
// ─────────────────────────────────────────────────────────────
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { createSessionsAction } from "@/lib/modules/ticket/actions";
import { ErrorNotice } from "./ErrorNotice";
import SessionPanel from "./SessionPanel";
import { addDays, callSafe, dateTimeLabel, dayLabel, daysBetween, intOrNull, isFail, n0, thMidnightIso, type EventVM, type Fail, type PanelVM, type SessionRow, useCal } from "./fmt";
import { BTN_GHOST, BTN_PRIMARY, Chip, Field, INPUT, Icon, LINK, Modal, Note, sessionTone } from "./ui";

export default function PeriodsTab({ unitSlug, vm, selected, rangeError }: { unitSlug: string; vm: EventVM; selected: string | null; rangeError: boolean }) {
  const t = useTranslations("ticket");
  const cal = useCal();
  const ev = vm.event;
  const href = (q: Record<string, string | null>) => {
    const p = new URLSearchParams({ tab: "sessions", from: vm.range.from, to: vm.range.to });
    for (const [k, v] of Object.entries(q)) (v === null ? p.delete(k) : p.set(k, v));
    return `/app/u/${unitSlug}/ticket/event/${ev.id}?${p.toString()}`;
  };
  const span = daysBetween(vm.range.from, vm.range.to) + 1;
  const rows = [...vm.sessions].sort((a, b) => (a.startsAt ?? "").localeCompare(b.startsAt ?? ""));
  // M2: แถวล่าสุดที่จำไว้ (ดู SessionsTable) — แผงไม่ถูกถอดกลางการบันทึกที่ย้ายช่วงออกนอกช่วงวันที่ดู
  const found = selected ? rows.find((s) => s.id === selected) ?? null : null;
  const [kept, setKept] = useState<SessionRow | null>(null);
  useEffect(() => {
    if (found) setKept(found);
  }, [found]);
  const panelSession = found ?? (selected && vm.panel && kept?.id === selected ? kept : null);
  const panel = panelSession ? (vm.panel as PanelVM | null) : null;
  const moved = useSearchParams()?.get("moved") ?? null;
  const outside = !!selected && !!vm.panel && !panelSession;
  const evOpen = ev.status !== "CANCELLED" && ev.status !== "ENDED";
  const canAdd = vm.perms.canSessions && evOpen && vm.openDatedEnabled;
  const live = rows.filter((s) => s.status !== "CANCELLED").length;
  const lastKnown = rows.filter((s) => s.status !== "CANCELLED").map((s) => s.lastDay).sort().pop() ?? null;

  return (
    <div className={`grid min-w-0 gap-5 ${panelSession ? "xl:grid-cols-[minmax(0,1fr)_440px]" : ""}`}>
      <div className={`flex min-w-0 flex-col gap-4 ${panelSession ? "hidden sm:flex" : ""}`}>
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-3">
          <span className="text-xs text-[color:var(--color-muted)]">{t("period.intro")}</span>
          {canAdd && <AddPeriod unitSlug={unitSlug} vm={vm} suggestFrom={lastKnown ? addDays(lastKnown, 1) : vm.range.from} />}
        </div>
        {!vm.openDatedEnabled && (
          <Note tone="muted" icon={<Icon.Lock />} testId="ticket-period-off" title={t("period.off")}>
            <Link className={LINK} href={`/app/u/${unitSlug}/ticket/settings#sec-sell`}>
              {t("create.goSettings")}
            </Link>
          </Note>
        )}
        {rangeError && <p className="text-sm font-semibold text-[color:var(--color-danger)]">{t("range.tooLong")}</p>}
        <span data-testid="ticket-range-label" className="inline-flex w-fit items-center gap-2 rounded-xl border px-3 py-2 text-sm">
          <Icon.Calendar />
          {t("period.showing", { from: dayLabel(vm.range.from, cal), to: dayLabel(vm.range.to, cal) })}
        </span>

        <div className="@container min-w-0 overflow-hidden rounded-xl border bg-[color:var(--color-surface)]" data-testid="ticket-periods">
          <div className={`hidden gap-3 border-b bg-[color:var(--color-surface-2)] px-4 py-2.5 text-xs font-semibold text-[color:var(--color-muted)] @2xl:grid ${COLS}`}>
            <span>{t("period.window")}</span>
            <span>{t("period.cutoff")}</span>
            <span>{t("period.bar")}</span>
            <span className="text-right">{t("table.left")}</span>
            <span className="text-right">{t("table.orders")}</span>
            <span />
          </div>
          {rows.length === 0 && <p className="px-4 py-8 text-center text-sm text-[color:var(--color-muted)]">{t("period.empty")}</p>}
          {rows.map((s) => (
            <Row key={s.id} s={s} selected={s.id === selected} evOpen={evOpen} href={href({ session: s.id })} />
          ))}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t px-4 py-3 text-xs text-[color:var(--color-muted)]">
            <span data-testid="ticket-range-footer">{t("period.footer", { n: live, total: vm.summary.totalSessions })}</span>
            <span className="flex gap-4">
              <Link scroll={false} className={LINK} data-testid="ticket-range-prev" href={href({ from: vm.range.prevFrom, to: addDays(vm.range.prevFrom, span - 1), session: null })}>
                {t("range.prev", { n: span })}
              </Link>
              <Link scroll={false} className={LINK} data-testid="ticket-range-next" href={href({ from: vm.range.nextFrom, to: addDays(vm.range.nextFrom, span - 1), session: null })}>
                {t("range.next", { n: span })}
              </Link>
            </span>
          </div>
        </div>
      </div>
      {outside && (
        <Note tone="danger" icon={<Icon.Warn />} testId="ticket-panel-outside" title={t("panel.outside")}>
          <Link scroll={false} className={LINK} href={href({ session: null, moved: null })}>
            {t("panel.outsideLink")}
          </Link>
        </Note>
      )}
      {panelSession && panel && (
        <div className="min-w-0">
          <Link scroll={false} href={href({ session: null })} className="mb-3 inline-block text-sm text-[color:var(--color-muted)] sm:hidden">
            {t("common.back")}
          </Link>
          {moved === panelSession.id && (
            <div className="mb-3">
              <Note tone="accent" icon={<Icon.Calendar />} testId="ticket-panel-moved" title={t("panel.moved", { date: dayLabel(panelSession.localDate, cal) })} />
            </div>
          )}
          <SessionPanel key={panelSession.id} unitSlug={unitSlug} vm={vm} s={panelSession} panel={panel} />
        </div>
      )}
    </div>
  );
}

const COLS = "@2xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_7rem_4.5rem_4.5rem_3.25rem]";

function Row({ s, selected, evOpen, href }: { s: SessionRow; selected: boolean; evOpen: boolean; href: string }) {
  const t = useTranslations("ticket");
  const locale = useLocale();
  const cal = useCal();
  const cancelled = s.status === "CANCELLED";
  const selling = s.effectiveStatus === "OPEN" && evOpen;
  const capText = s.capacity === null ? t("period.noLimit") : n0(s.capacity, locale);
  const soldText = s.held > 0 ? t("table.soldHeld", { sold: s.sold, held: s.held }) : n0(s.sold, locale);
  const leftText = cancelled ? t("common.dash") : selling ? n0(s.left, locale) : t("table.notSelling");
  const cutoffText = s.cutoffFromSetting ? t("period.cutoffEnd") : s.cutoffAt ? dateTimeLabel(s.cutoffAt, cal) : t("period.cutoffEnd");
  return (
    <div
      data-testid="ticket-period-row"
      data-session={s.id}
      data-status={s.effectiveStatus}
      data-first={s.localDate}
      data-last={s.lastDay}
      data-sold={s.sold}
      data-held={s.held}
      data-left={s.left}
      data-cap={s.capacity ?? ""}
      data-orders={s.orderCount}
      className={`border-t px-4 py-3 text-sm @2xl:grid @2xl:items-center @2xl:gap-3 ${COLS} ${selected ? "bg-[color:var(--color-accent-soft)] shadow-[inset_3px_0_0_var(--color-accent)]" : ""} ${cancelled ? "text-[color:var(--color-muted)]" : ""}`}
    >
      <div className="flex min-w-0 items-start justify-between gap-2 @2xl:contents">
        <span className="flex min-w-0 flex-wrap items-center gap-1.5 @2xl:order-1">
          <b data-testid="ticket-period-span" className={`[overflow-wrap:anywhere] ${cancelled ? "font-normal" : ""}`}>
            {t("period.span", { from: dayLabel(s.localDate, cal), to: dayLabel(s.lastDay, cal) })}
          </b>
          {s.effectiveStatus !== "OPEN" && (
            <Chip tone={sessionTone(s.effectiveStatus)} testId="ticket-period-status" code={s.effectiveStatus}>
              {t(`status.${s.effectiveStatus}`)}
            </Chip>
          )}
        </span>
        <Link scroll={false} href={href} data-testid="ticket-session-open" className={`${LINK} shrink-0 @2xl:order-6 @2xl:text-right`}>
          {t("table.open")}
        </Link>
      </div>
      <div className="mt-1 text-xs text-[color:var(--color-muted)] @2xl:order-2 @2xl:mt-0 @2xl:text-sm @2xl:text-[color:var(--color-ink)]">
        <span className="@2xl:hidden">{t("period.cutoff")} · </span>
        <span data-testid="ticket-period-cutoff">{cutoffText}</span>
      </div>
      <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[color:var(--color-muted)] @2xl:contents @2xl:text-sm">
        <span data-testid="ticket-period-bar" className="whitespace-nowrap tabular-nums @2xl:order-3 @2xl:text-[color:var(--color-ink)]">
          <span className="@2xl:hidden">{t("period.bar")} · </span>
          {soldText} / {capText}
        </span>
        <span data-testid="ticket-session-left" className="tabular-nums @2xl:order-4 @2xl:text-right @2xl:text-[color:var(--color-ink)]">
          <span className="@2xl:hidden">{t("table.left")} · </span>
          {leftText}
        </span>
        <span data-testid="ticket-session-orders" className="tabular-nums @2xl:order-5 @2xl:text-right @2xl:text-[color:var(--color-ink)]">
          <span className="@2xl:hidden">{t("table.orders")} · </span>
          {n0(s.orderCount, locale)}
        </span>
      </div>
    </div>
  );
}

/** เพิ่มช่วงใช้ได้ = createSessions SLOTS ช่องเดียว [วันแรก 00:00 ไทย, วันถัดจากวันสุดท้าย 00:00 ไทย) */
function AddPeriod({ unitSlug, vm, suggestFrom }: { unitSlug: string; vm: EventVM; suggestFrom: string }) {
  const t = useTranslations("ticket");
  const cal = useCal();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [from, setFrom] = useState(suggestFrom);
  const [to, setTo] = useState("");
  const [cap, setCap] = useState("");
  const [err, setErr] = useState<Fail | null>(null);
  const [local, setLocal] = useState<string | null>(null);
  const [skipped, setSkipped] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const submit = () => {
    setErr(null);
    setLocal(null);
    setSkipped(null);
    const a = thMidnightIso(from);
    const b = to ? thMidnightIso(addDays(to, 1)) : null;
    const c = intOrNull(cap);
    if (!a || !b) return setLocal(t("period.needDates"));
    if (Number.isNaN(c)) return setLocal(t("err.VALIDATION.title"));
    if (c !== null && c < 1) return setLocal(t("batch.capacityMin")); // K1.2h ◂
    start(async () => {
      const r = await callSafe(() => createSessionsAction(unitSlug, { eventId: vm.event.id, mode: "SLOTS", slots: [{ startsAt: a, endsAt: b }], capacity: c }));
      if (isFail(r)) return setErr(r);
      const res = r as { created?: { sessionId: string }[]; skippedCancelled?: { startsAt: string }[] };
      if (!res.created?.length) {
        // เวลาเริ่มเดียวกับช่วงที่เคยยกเลิก (unique (eventId, startsAt)) ⇒ บอกแบบเดียวกับสร้างรอบเป็นชุด
        setSkipped(res.skippedCancelled?.length ? `${t("batch.skippedCancelled")} · ${dayLabel(from, cal)} · ${t("batch.cancelledNote")}` : t("batch.skippedExisting"));
        return;
      }
      setOpen(false);
      router.push(`/app/u/${unitSlug}/ticket/event/${vm.event.id}?tab=sessions&from=${from}&to=${addDays(from, 61)}&session=${res.created[0]!.sessionId}`, { scroll: false });
    });
  };
  return (
    <>
      <button type="button" data-testid="ticket-period-add" className={BTN_PRIMARY} onClick={() => setOpen(true)}>
        <Icon.Plus />
        {t("period.add")}
      </button>
      {open && (
        <Modal
          title={t("period.addTitle")}
          onClose={() => setOpen(false)}
          testId="ticket-period-dialog"
          footer={
            <>
              <button type="button" className={BTN_GHOST} onClick={() => setOpen(false)}>
                {t("common.cancel")}
              </button>
              <button type="button" data-testid="ticket-period-submit" disabled={pending} className={BTN_PRIMARY} onClick={submit}>
                {pending ? t("common.saving") : t("period.add")}
              </button>
            </>
          }
        >
          <div className="flex flex-col gap-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label={t("period.first")}>
                <input data-testid="ticket-period-from" type="date" className={INPUT} value={from} onChange={(e) => setFrom(e.target.value)} />
              </Field>
              <Field label={t("period.last")} hint={t("period.lastHint")}>
                <input data-testid="ticket-period-to" type="date" className={INPUT} value={to} onChange={(e) => setTo(e.target.value)} />
              </Field>
            </div>
            <Field label={t("batch.capacity")} hint={t("batch.capacityHint")}>
              <input data-testid="ticket-period-capacity" inputMode="numeric" className={`${INPUT} w-32`} value={cap} onChange={(e) => setCap(e.target.value)} />
            </Field>
            <p className="text-xs text-[color:var(--color-muted)]">{t("period.intro")}</p>
            {local && <p className="text-sm font-semibold text-[color:var(--color-danger)]">{local}</p>}
            {skipped && <Note tone="danger" icon={<Icon.Warn />} testId="ticket-period-skipped" title={skipped} />}
            <ErrorNotice error={err} />
          </div>
        </Modal>
      )}
    </>
  );
}
