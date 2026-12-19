"use client";
// ─────────────────────────────────────────────────────────────
// components/ticket/SessionsTable.tsx — B2 แท็บรอบ (ภาพ 26-ticket-shop-sessions #1) + โครงแผงรอบ B3
//   ช่วงวัน (วันนี้/7/14/เดือนนี้/เลือกเอง · ค่าเริ่ม 14 วัน) · ตารางเดียวหัววัน · 2 วันแรกกาง ที่เหลือพับ · แบ่งหน้าทีละช่วง
//   ตัวเลขทุกช่องมาจาก loadTicketEventVM (sessions[] · days[]) ตรงตัว · รอบไม่ OPEN ⇒ "ไม่ขายแล้ว" (MINOR-9)
// ─────────────────────────────────────────────────────────────
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import BatchCreateDialog from "./BatchCreateDialog";
import SessionPanel from "./SessionPanel";
import { addDays, dayLabel, daysBetween, hm, n0, type EventVM, type PanelVM, type SessionRow, useCal } from "./fmt";
import { Bar, Chip, Icon, LINK, Note, sessionTone } from "./ui";

type Preset = "today" | "d7" | "d14" | "month" | "custom";

export default function SessionsTable({ unitSlug, vm, selected, rangeError, today }: { unitSlug: string; vm: EventVM; selected: string | null; rangeError: boolean; today: string }) {
  const t = useTranslations("ticket");
  const locale = useLocale();
  const cal = useCal();
  const ev = vm.event;
  const href = (q: Record<string, string | null>) => {
    const p = new URLSearchParams({ tab: "sessions", from: vm.range.from, to: vm.range.to });
    for (const [k, v] of Object.entries(q)) (v === null ? p.delete(k) : p.set(k, v));
    return `/app/u/${unitSlug}/ticket/event/${ev.id}?${p.toString()}`;
  };
  const monthStart = `${today.slice(0, 8)}01`;
  const monthEnd = addDays(`${addDays(monthStart, 32).slice(0, 8)}01`, -1);
  const presets: Record<Exclude<Preset, "custom">, [string, string]> = { today: [today, today], d7: [today, addDays(today, 6)], d14: [today, addDays(today, 13)], month: [monthStart, monthEnd] };
  const active: Preset = (Object.entries(presets).find(([, [f, to]]) => f === vm.range.from && to === vm.range.to)?.[0] as Preset | undefined) ?? "custom";
  const span = daysBetween(vm.range.from, vm.range.to) + 1;
  // M2: แถวของรอบที่เลือก — หลังบันทึกเวลาที่ย้ายออกนอกช่วง หน้าถูกเรนเดอร์ใหม่ที่ช่วงเดิมก่อน URL ใหม่มาถึง ⇒ ใช้แถวล่าสุดที่จำไว้ (แผงไม่ถูกถอดกลางการบันทึก)
  const found = selected ? vm.sessions.find((s) => s.id === selected) ?? null : null;
  const [kept, setKept] = useState<SessionRow | null>(null);
  useEffect(() => {
    if (found) setKept(found);
  }, [found]);
  const panelSession = found ?? (selected && vm.panel && kept?.id === selected ? kept : null);
  const panel = panelSession ? (vm.panel as PanelVM | null) : null;
  // K1.2 b1b ▸ หนี้ b1a ข้อ 2: แผงย้ายตามรอบ (SessionPanel เปลี่ยน URL + moved=<id>) · รอบที่เลือกอยู่นอกช่วงวัน (ถูกย้ายจากที่อื่น) ⇒ แจ้ง + ลิงก์ปิดแผง แทนหายเงียบ
  const moved = useSearchParams()?.get("moved") ?? null;
  const outside = !!selected && !!vm.panel && !panelSession;
  const inRange = vm.sessions;
  const cancelledN = inRange.filter((s) => s.status === "CANCELLED").length;
  const evOpen = ev.status !== "CANCELLED" && ev.status !== "ENDED";
  const panelRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (panelSession && panelRef.current && window.innerWidth < 1280 && window.innerWidth >= 640) panelRef.current.scrollIntoView({ block: "start" });
  }, [panelSession]);

  return (
    <div className={`grid min-w-0 gap-5 ${panelSession ? "xl:grid-cols-[minmax(0,1fr)_440px]" : ""}`}>
      <div className={`flex min-w-0 flex-col gap-4 ${panelSession ? "hidden sm:flex" : ""}`}>
        <div className="flex min-w-0 flex-wrap items-center gap-3">
          <div className="flex min-w-0 flex-wrap gap-1 rounded-xl border bg-[color:var(--color-surface-2)] p-1" data-testid="ticket-range">
            {(Object.keys(presets) as Exclude<Preset, "custom">[]).map((k) => (
              <Link key={k} scroll={false} href={href({ from: presets[k][0], to: presets[k][1], session: null })} data-testid={`ticket-range-${k}`} className={`rounded-lg px-3 py-1.5 text-sm ${active === k ? "bg-[color:var(--color-surface)] font-semibold shadow-sm" : "text-[color:var(--color-muted)]"}`}>
                {t(`range.${k}`)}
              </Link>
            ))}
            <details className="relative">
              <summary data-testid="ticket-range-custom" className={`cursor-pointer list-none rounded-lg px-3 py-1.5 text-sm ${active === "custom" ? "bg-[color:var(--color-surface)] font-semibold shadow-sm" : "text-[color:var(--color-muted)]"}`}>
                {t("range.custom")}
              </summary>
              <form method="get" className="absolute right-0 z-20 mt-2 sm:left-0 sm:right-auto flex w-72 max-w-[calc(100vw-2rem)] flex-col gap-2 rounded-xl border bg-[color:var(--color-surface)] p-3 shadow-lg">
                <input type="hidden" name="tab" value="sessions" />
                <label className="flex flex-col gap-1 text-xs text-[color:var(--color-muted)]">
                  {t("range.from")}
                  <input type="date" name="from" defaultValue={vm.range.from} className="input" />
                </label>
                <label className="flex flex-col gap-1 text-xs text-[color:var(--color-muted)]">
                  {t("range.to")}
                  <input type="date" name="to" defaultValue={vm.range.to} className="input" />
                </label>
                <span className="text-xs text-[color:var(--color-muted)]">{t("range.tooLong")}</span>
                <button className="btn btn-primary text-sm">{t("range.apply")}</button>
              </form>
            </details>
          </div>
          <span data-testid="ticket-range-label" className="inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-sm">
            <Icon.Calendar />
            {dayLabel(vm.range.from, cal)} – {dayLabel(vm.range.to, cal)}
          </span>
          {vm.perms.canSessions && evOpen && (
            <span className="sm:ml-auto">
              <BatchCreateDialog unitSlug={unitSlug} vm={vm} today={today} />
            </span>
          )}
        </div>
        {rangeError && <p className="text-sm font-semibold text-[color:var(--color-danger)]">{t("range.tooLong")}</p>}

        <div className="@container min-w-0 overflow-hidden rounded-xl border bg-[color:var(--color-surface)]" data-testid="ticket-sessions">
          <div className={`hidden gap-3 border-b bg-[color:var(--color-surface-2)] px-4 py-2.5 text-xs font-semibold text-[color:var(--color-muted)] @xl:grid ${COLS}`}>
            <span>{t("table.time")}</span>
            <span>{t("table.status")}</span>
            <span>{t("table.bar")}</span>
            <span className="text-right">{t("table.left")}</span>
            <span className="text-right">{t("table.orders")}</span>
            <span />
          </div>
          {vm.days.length === 0 && <p className="px-4 py-8 text-center text-sm text-[color:var(--color-muted)]">{t("range.empty")}</p>}
          {vm.days.map((d, i) => {
            const rows = inRange.filter((s) => s.localDate === d.localDate);
            const hasSel = rows.some((s) => s.id === selected);
            return (
              <details key={d.localDate} open={i < 2 || hasSel} className="group border-b last:border-b-0" data-testid="ticket-day" data-day={d.localDate}>
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 bg-[color:var(--color-surface-2)] px-4 py-2.5 text-xs">
                  <span className="min-w-0 [overflow-wrap:anywhere]">
                    <b className="text-[color:var(--color-ink)]">
                      {d.localDate === today ? `${t("table.today")} · ` : ""}
                      {dayLabel(d.localDate, cal, { year: false })}
                    </b>{" "}
                    <span className="text-[color:var(--color-muted)]">
                      {t("day.summary", { n: d.n, sold: d.sold, held: d.held, cap: d.cap })}
                      {d.closedByShop > 0 && ` · ${t("day.closedByShop", { n: d.closedByShop })}`}
                      {d.cancelled > 0 && ` · ${t("day.cancelled", { n: d.cancelled })}`}
                      {d.pendingOrders > 0 && ` · ${t("table.pending", { n: d.pendingOrders })}`}
                    </span>
                  </span>
                  <span className="shrink-0 text-[color:var(--color-muted)] transition-transform group-open:rotate-180">
                    <Icon.Chevron />
                  </span>
                </summary>
                {rows.map((s) => (
                  <Row key={s.id} s={s} selected={s.id === selected} evOpen={evOpen} href={href({ session: s.id })} />
                ))}
              </details>
            );
          })}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t px-4 py-3 text-xs text-[color:var(--color-muted)]">
            <span data-testid="ticket-range-footer">{t("range.footer", { days: span, n: inRange.length - cancelledN, c: cancelledN, total: vm.summary.totalSessions })}</span>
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
        <div ref={panelRef} className="min-w-0">
          <Link scroll={false} href={href({ session: null })} className="mb-3 inline-block text-sm text-[color:var(--color-muted)] sm:hidden">
            {t("common.back")}
          </Link>
          {moved === panelSession.id && (
            <div className="mb-3">
              <Note tone="accent" icon={<Icon.Calendar />} testId="ticket-panel-moved" title={t("panel.moved", { date: dayLabel(panelSession.localDate, cal) })}>
                <Link scroll={false} className={LINK} href={href({ session: panelSession.id, moved: null })}>
                  {t("panel.movedLink")}
                </Link>
              </Note>
            </div>
          )}
          <SessionPanel key={panelSession.id} unitSlug={unitSlug} vm={vm} s={panelSession} panel={panel} />
        </div>
      )}
    </div>
  );
}

const COLS = "@xl:grid-cols-[6.25rem_minmax(6rem,8rem)_minmax(0,1fr)_4.25rem_3.75rem_3.25rem]";

function Row({ s, selected, evOpen, href }: { s: SessionRow; selected: boolean; evOpen: boolean; href: string }) {
  const t = useTranslations("ticket");
  const locale = useLocale();
  const cal = useCal();
  const cancelled = s.status === "CANCELLED";
  const selling = s.effectiveStatus === "OPEN" && evOpen;
  const cap = s.capacity ?? s.sold + s.held + s.left;
  const time = s.endsAt ? `${hm(s.startsAt)}–${hm(s.endsAt)}` : hm(s.startsAt);
  const leftText = cancelled ? t("common.dash") : selling ? n0(s.left, locale) : t("table.notSelling");
  const barText = `${s.held > 0 ? t("table.soldHeld", { sold: s.sold, held: s.held }) : n0(s.sold, locale)} / ${n0(cap, locale)}`;
  return (
    <div
      data-testid="ticket-session-row"
      data-session={s.id}
      data-status={s.effectiveStatus}
      data-sold={s.sold}
      data-held={s.held}
      data-left={s.left}
      data-orders={s.orderCount}
      data-pending={s.pendingOrders}
      className={`border-t px-4 py-3 text-sm @xl:grid @xl:items-center @xl:gap-3 ${COLS} ${selected ? "bg-[color:var(--color-accent-soft)] shadow-[inset_3px_0_0_var(--color-accent)]" : ""} ${cancelled ? "text-[color:var(--color-muted)]" : ""}`}
    >
      <div className="flex items-center gap-2 @xl:contents">
        <b className={`tabular-nums @xl:order-1 ${cancelled ? "font-normal" : ""}`}>{time}</b>
        <span className="flex flex-wrap items-center gap-1.5 @xl:order-2">
          <Chip tone={sessionTone(s.effectiveStatus)} testId="ticket-session-status" code={s.effectiveStatus}>
            {t(`status.${s.effectiveStatus}`)}
          </Chip>
          {s.pendingOrders > 0 && (
            <Chip tone="accent" testId="ticket-session-pending">
              {t("table.pending", { n: s.pendingOrders })}
            </Chip>
          )}
        </span>
        <Link scroll={false} href={href} data-testid="ticket-session-open" className={`${LINK} ml-auto @xl:order-6 @xl:text-right`}>
          {t("table.open")}
        </Link>
      </div>
      <div className="mt-2 flex min-w-0 items-center gap-2 text-xs text-[color:var(--color-muted)] @xl:order-3 @xl:mt-0 @xl:text-sm @xl:text-[color:var(--color-ink)]">
        <span className="@xl:hidden">{t("table.bar")} ·</span>
        <Bar used={s.sold + s.held} cap={cap} />
        <span data-testid="ticket-session-bar" className="whitespace-nowrap tabular-nums">{barText}</span>
      </div>
      <div className="mt-1 flex items-center justify-between text-xs text-[color:var(--color-muted)] @xl:contents @xl:text-sm">
        <span data-testid="ticket-session-left" className="tabular-nums @xl:order-4 @xl:text-right @xl:text-[color:var(--color-ink)]">
          <span className="@xl:hidden">{t("table.left")} · </span>
          {leftText}
        </span>
        <span data-testid="ticket-session-orders" className="tabular-nums @xl:order-5 @xl:text-right @xl:text-[color:var(--color-ink)]">
          <span className="@xl:hidden">{t("table.orders")} · </span>
          {n0(s.orderCount, locale)}
        </span>
      </div>
    </div>
  );
}
