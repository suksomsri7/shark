"use client";
// ─────────────────────────────────────────────────────────────
// components/ticket/EventList.tsx — B1 รายการอีเวนต์ (ภาพ 26-ticket-shop-events #1 #4 #5 #6)
//   ตัวเลขทุกตัวมาจาก loadTicketListVM ตรงตัว · ไม่มีสิทธิ์สร้าง ⇒ แถบ "ดูได้อย่างเดียว" + ไม่มีปุ่ม
// ─────────────────────────────────────────────────────────────
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import CreateEventDialog from "./CreateEventDialog";
import TicketTabs from "./TicketTabs";
import { addDays, baht, dayLabel, hm, ymdOf, type EventCard, type ListVM, useCal } from "./fmt";
import { Chip, ReadonlyBar, eventTone } from "./ui";

export function useWhen(today: string) {
  const tw = useTranslations("ticket.when");
  const locale = useLocale();
  const cal = useCal();
  return (iso: string) => {
    const d = ymdOf(iso);
    if (d === today) return tw("today", { time: hm(iso) });
    if (d === addDays(today, 1)) return tw("tomorrow", { time: hm(iso) });
    return tw("date", { date: dayLabel(d, cal), time: hm(iso) });
  };
}

export default function EventList({ unitSlug, unitName, vm, today, slips }: { unitSlug: string; unitName: string; vm: ListVM; today: string; slips?: number }) {
  const t = useTranslations("ticket");
  const base = `/app/u/${unitSlug}/ticket`;
  const canCreate = vm.perms.canCreate;
  return (
    <div data-testid="ticket-list" className="flex min-w-0 flex-col gap-6">
      <div className="flex flex-col items-start gap-3 sm:flex-row sm:justify-between">
        <div className="flex min-w-0 flex-col gap-1">
          <Link href={`/app/u/${unitSlug}`} className="text-sm text-[color:var(--color-muted)]">
            ← {unitName}
          </Link>
          <h1 className="text-2xl font-semibold">{t("list.title")}</h1>
        </div>
        {canCreate && <CreateEventDialog unitSlug={unitSlug} defaults={vm.defaultTypesFromK3} odEnabled={vm.openDatedEnabled} />}
      </div>
      <TicketTabs unitSlug={unitSlug} slips={slips} />
      {!canCreate && <ReadonlyBar>{t("list.readonly")}</ReadonlyBar>}
      {vm.events.length === 0 ? (
        <div data-testid="ticket-empty" className="flex flex-col items-center gap-3 rounded-xl border border-dashed px-5 py-12 text-center">
          <b className="text-base">{canCreate ? t("list.emptyTitle") : t("list.emptyReadonly")}</b>
          {canCreate && <p className="max-w-xl text-sm text-[color:var(--color-muted)]">{t("list.emptyText")}</p>}
          {canCreate && <CreateEventDialog unitSlug={unitSlug} defaults={vm.defaultTypesFromK3} odEnabled={vm.openDatedEnabled} testId="ticket-create-open-empty" />}
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {vm.events.map((e) => (
            <Card key={e.id} e={e} href={`${base}/event/${e.id}`} odEnabled={vm.openDatedEnabled} today={today} />
          ))}
          <p className="text-xs text-[color:var(--color-muted)]">{t("list.note")}</p>
          {vm.hasMore && (
            <p data-testid="ticket-list-hasmore" className="rounded-xl bg-[color:var(--color-surface-2)] px-4 py-3 text-sm">
              {t("list.hasMore")}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

function Card({ e, href, odEnabled, today }: { e: EventCard; href: string; odEnabled: boolean; today: string }) {
  const t = useTranslations("ticket");
  const when = useWhen(today);
  const locale = useLocale();
  const cal = useCal();
  const cancelled = e.status === "CANCELLED";
  const od = e.saleMode === "OPEN_DATED";
  const odOff = od && !odEnabled;
  const muted = cancelled || odOff;
  const b = (c: React.ReactNode) => <b className="font-semibold text-[color:var(--color-ink)]">{c}</b>;
  const head = [t(`mode.${e.saleMode === "OPEN_DATED" ? "OPEN_DATED" : "SESSION"}`), e.venue].filter(Boolean).join(" · ");
  return (
    <Link
      href={href}
      data-testid="ticket-event-card"
      data-event={e.id}
      data-mode={e.saleMode}
      data-status={e.status}
      data-open={e.openSessions}
      data-sold={e.sold}
      data-held={e.held}
      data-left={e.stillForSale}
      data-types={e.typeCount}
      className={`flex min-w-0 items-start justify-between gap-3 rounded-xl border p-4 transition-colors hover:bg-[color:var(--color-surface-2)] ${muted ? "bg-[color:var(--color-surface-2)]" : "bg-[color:var(--color-surface)]"}`}
    >
      <div className="flex min-w-0 flex-col gap-1">
        <div className={`font-semibold [overflow-wrap:anywhere] ${muted ? "text-[color:var(--color-muted)]" : ""}`}>{locale === "en" && e.nameEn ? e.nameEn : e.name}</div>
        <div className="text-xs text-[color:var(--color-muted)] [overflow-wrap:anywhere]">
          {head}
          {!cancelled && (
            <>
              {" · "}
              {e.nextSession
                ? od
                  ? t.rich("list.nextWindow", { when: dayLabel(ymdOf(e.nextSession.startsAt ?? ""), cal), b }) // K1.2 b1b ▸ ช่วงใช้ได้ถัดไป (VM มีแค่วันเริ่ม)
                  : t.rich("list.next", { when: when(e.nextSession.startsAt ?? ""), b })
                : t("list.noNext")}
            </>
          )}
        </div>
        <div data-testid="ticket-event-row" className="text-xs text-[color:var(--color-muted)] [overflow-wrap:anywhere]">
          {cancelled
            ? t("list.cancelledRow", { sold: e.sold })
            : odOff
              ? t("list.openDatedOff")
              : (
                  <>
                    {t.rich(od ? "list.rowOd" : "list.row", { n: e.openSessions, sold: e.sold, held: e.held, left: e.stillForSale, types: e.typeCount, b })}
                    {e.minPriceSatang !== null && <> · {t("list.from", { price: baht(e.minPriceSatang) })}</>}
                  </>
                )}
        </div>
      </div>
      <span className="shrink-0">
        {odOff ? (
          <Chip tone="muted" testId="ticket-event-chip">{t("list.openDatedOffChip")}</Chip>
        ) : (
          <Chip tone={eventTone(e.status)} testId="ticket-event-chip">{t(`evStatus.${e.status}`)}</Chip>
        )}
      </span>
    </Link>
  );
}
