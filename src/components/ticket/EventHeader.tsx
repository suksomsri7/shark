"use client";
// ─────────────────────────────────────────────────────────────
// components/ticket/EventHeader.tsx — หัวหน้าอีเวนต์ (B2 หัว · ภาพ 26-ticket-shop-sessions) + สรุป 4 ช่อง + แท็บ
//   เมนู "สถานะงาน" = setEventStatusAs (DRAFT/PUBLISHED/ENDED/CANCELLED) · เก็บเข้าคลัง = archiveEventAs · แก้ข้อมูลงาน = updateEventAs
//   ยอดเงิน (รายได้) แสดงเมื่อ showMoney (MINOR-9) · ตัวเลขมาจาก vm.summary ตรงตัว
// ─────────────────────────────────────────────────────────────
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { archiveEventAction, setEventStatusAction, updateEventAction } from "@/lib/modules/ticket/actions";
import { ErrorNotice } from "./ErrorNotice";
import { baht, dayLabel, isFail, n0, ymdOf, type EventVM, type Fail, useCal, callSafe } from "./fmt";
import { BTN_GHOST, BTN_PRIMARY, Chip, Field, INPUT, Icon, Modal, Note, eventTone } from "./ui";

export type HeaderPerms = { canSetStatus: boolean; canArchive: boolean; canEditEvent: boolean; showMoney: boolean };
const STATUSES = ["DRAFT", "PUBLISHED", "ENDED", "CANCELLED"] as const;

export function EventHeader({ unitSlug, vm, hp, tab }: { unitSlug: string; vm: EventVM; hp: HeaderPerms; tab: "sessions" | "types" | "sell" }) {
  const t = useTranslations("ticket");
  const locale = useLocale();
  const cal = useCal();
  const ev = vm.event;
  const base = `/app/u/${unitSlug}/ticket`;
  const eventHref = `${base}/event/${ev.id}`;
  const dates = [ev.startAt ? dayLabel(ymdOf(ev.startAt), cal, { weekday: false }) : null, ev.endAt ? dayLabel(ymdOf(ev.endAt), cal, { weekday: false }) : null].filter(Boolean);
  const od = ev.saleMode === "OPEN_DATED";
  // K1.2 b1b ▸ แบบไม่ระบุวัน: คำอธิบายตามภาพ B2 #4 (ช่วงวันอยู่ในแท็บช่วงใช้ได้) ◂
  const desc = od
    ? [t("mode.OPEN_DATED"), ev.venue, t("event.odDesc")].filter(Boolean).join(" · ")
    : [t("mode.SESSION"), ev.venue, dates.length === 2 && dates[0] !== dates[1] ? `${dates[0]} – ${dates[1]}` : dates[0]].filter(Boolean).join(" · ");
  const s = vm.summary;
  const tabs = [
    { key: "sessions", label: od ? t("tabs.event.periods") : t("tabs.event.sessions") },
    { key: "types", label: t("tabs.event.types") },
    { key: "sell", label: t("tabs.event.sell") },
  ] as const;
  return (
    <div className="flex min-w-0 flex-col gap-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 flex-col gap-1">
          <Link href={base} className="text-sm text-[color:var(--color-muted)]">
            ← {t("event.back")}
          </Link>
          <h1 data-testid="ticket-event-title" className="text-2xl font-semibold [overflow-wrap:anywhere]">{locale === "en" && ev.nameEn ? ev.nameEn : ev.name}</h1>
          <p className="text-sm text-[color:var(--color-muted)] [overflow-wrap:anywhere]">{desc}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Chip tone={eventTone(ev.status)} testId="ticket-event-status" code={ev.status}>
            {t(`evStatus.${ev.status}`)}
          </Chip>
          {vm.perms.canCheckin && (
            <Link href={`${base}/checkin?event=${ev.id}`} className={`${BTN_GHOST} px-3`}>
              <Icon.Qr />
              {t("event.checkin")}
            </Link>
          )}
          {(vm.perms.canSettings || vm.perms.canSettingsMoney) && (
            <Link href={`${base}/settings?scope=PRODUCT&id=${ev.id}`} data-testid="ticket-event-settings" className={`${BTN_GHOST} px-3`}>
              <Icon.Gear />
              {t("event.settings")}
            </Link>
          )}
          {(hp.canSetStatus || hp.canArchive || hp.canEditEvent) && <StatusMenu unitSlug={unitSlug} vm={vm} hp={hp} />}
        </div>
      </div>
      {ev.status === "CANCELLED" && (
        <Note tone="danger" icon={<Icon.X />} title={t("event.cancelledTitle")} testId="ticket-event-cancelled">
          {t("event.cancelledText")}
        </Note>
      )}
      <section className={`grid grid-cols-2 gap-3 ${hp.showMoney ? "lg:grid-cols-4" : "lg:grid-cols-3"}`} data-testid="ticket-stats">
        <Stat testId="ticket-stat-sold" label={t("stats.sold")} value={n0(s.sold, locale)} sub={s.held > 0 ? t("stats.heldLine", { n: s.held }) : undefined} />
        <Stat testId="ticket-stat-left" label={t("stats.stillForSale")} value={n0(s.stillForSale, locale)} sub={s.openSessions > 0 ? t("stats.inSessions", { n: s.openSessions }) : t("stats.noOpen")} />
        {hp.showMoney && s.paidRevenueSatang !== null && <Stat testId="ticket-stat-revenue" label={t("stats.revenue")} value={baht(s.paidRevenueSatang ?? 0)} />}
        <Stat testId="ticket-stat-checkin" label={t("stats.checkedIn")} value={`${n0(s.checkedIn, locale)}/${n0(s.admissionsTotal, locale)}`} />
      </section>
      <nav className="-mx-1 flex gap-1 overflow-x-auto border-b pb-px" data-testid="ticket-event-tabs">
        {tabs.map((x) => (
          <Link
            key={x.key}
            href={`${eventHref}?tab=${x.key}`}
            scroll={false}
            data-testid={`ticket-tab-${x.key}`}
            aria-current={tab === x.key ? "page" : undefined}
            className={`whitespace-nowrap px-4 py-2.5 text-sm ${tab === x.key ? "border-b-2 border-[color:var(--color-accent)] font-semibold text-[color:var(--color-ink)]" : "text-[color:var(--color-muted)] hover:text-[color:var(--color-ink)]"}`}
          >
            {x.label}
          </Link>
        ))}
      </nav>
    </div>
  );
}

function Stat({ label, value, sub, testId }: { label: string; value: string; sub?: string; testId: string }) {
  return (
    <div data-testid={testId} className="min-w-0 rounded-xl border bg-[color:var(--color-surface)] p-4">
      <div className="text-xs text-[color:var(--color-muted)]">{label}</div>
      <div data-testid={`${testId}-value`} className="mt-1 text-lg font-semibold tabular-nums [overflow-wrap:anywhere]">{value}</div>
      {sub && <div className="text-xs text-[color:var(--color-muted)]">{sub}</div>}
    </div>
  );
}

function StatusMenu({ unitSlug, vm, hp }: { unitSlug: string; vm: EventVM; hp: HeaderPerms }) {
  const t = useTranslations("ticket");
  const router = useRouter();
  const ev = vm.event;
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState<"CANCELLED" | "ARCHIVE" | null>(null);
  const [edit, setEdit] = useState(false);
  const [err, setErr] = useState<Fail | null>(null);
  const [pending, start] = useTransition();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const h = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);
  const run = (fn: () => Promise<unknown>, after?: () => void) =>
    start(async () => {
      setErr(null);
      const r = await callSafe(fn);
      if (isFail(r)) return setErr(r);
      setConfirm(null);
      setOpen(false);
      after?.();
      router.refresh();
    });
  const setStatus = (status: (typeof STATUSES)[number]) => run(() => setEventStatusAction(unitSlug, { eventId: ev.id, status }));
  return (
    <div ref={ref} className="relative">
      <button type="button" data-testid="ticket-status-menu" className={`${BTN_GHOST} px-3`} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        {t("event.statusMenu")}
        <Icon.Chevron />
      </button>
      {open && (
        <div className="absolute right-0 z-30 mt-1 flex w-60 max-w-[calc(100vw-2rem)] flex-col rounded-xl border bg-[color:var(--color-surface)] p-1 shadow-lg">
          {hp.canSetStatus &&
            STATUSES.filter((x) => x !== ev.status && ev.status !== "CANCELLED").map((x) => (
              <button
                key={x}
                type="button"
                data-testid={`ticket-status-${x}`}
                disabled={pending}
                className={`rounded-lg px-3 py-2.5 text-left text-sm hover:bg-[color:var(--color-surface-2)] ${x === "CANCELLED" ? "text-[color:var(--color-danger)]" : ""}`}
                onClick={() => (x === "CANCELLED" ? setConfirm("CANCELLED") : setStatus(x))}
              >
                {t(`event.setStatus.${x}`)}
              </button>
            ))}
          {hp.canEditEvent && (
            <button type="button" data-testid="ticket-event-edit" className="rounded-lg px-3 py-2.5 text-left text-sm hover:bg-[color:var(--color-surface-2)]" onClick={() => { setEdit(true); setOpen(false); }}>
              {t("event.edit")}
            </button>
          )}
          {hp.canArchive && (
            <button type="button" data-testid="ticket-event-archive" className="rounded-lg px-3 py-2.5 text-left text-sm hover:bg-[color:var(--color-surface-2)]" onClick={() => setConfirm("ARCHIVE")}>
              {t("event.archive")}
            </button>
          )}
          {err && !confirm && <div className="p-2"><ErrorNotice error={err} /></div>}
        </div>
      )}
      {confirm && (
        <Modal
          title={confirm === "CANCELLED" ? t("event.cancelConfirmTitle") : t("event.archiveConfirmTitle")}
          onClose={() => setConfirm(null)}
          testId="ticket-confirm"
          footer={
            <>
              <button type="button" className={BTN_GHOST} onClick={() => setConfirm(null)}>
                {t("common.cancel")}
              </button>
              <button
                type="button"
                data-testid="ticket-confirm-ok"
                disabled={pending}
                className={BTN_PRIMARY}
                style={confirm === "CANCELLED" ? { background: "var(--color-danger)" } : undefined}
                onClick={() => (confirm === "CANCELLED" ? setStatus("CANCELLED") : run(() => archiveEventAction(unitSlug, { eventId: ev.id }), () => router.push(`/app/u/${unitSlug}/ticket`)))}
              >
                {pending ? t("common.working") : t("common.confirm")}
              </button>
            </>
          }
        >
          <p className="text-sm text-[color:var(--color-muted)]">{confirm === "CANCELLED" ? t("event.cancelConfirmText") : t("event.archiveConfirmText")}</p>
          <div className="mt-3"><ErrorNotice error={err} /></div>
        </Modal>
      )}
      {edit && <EditEvent unitSlug={unitSlug} vm={vm} onClose={() => setEdit(false)} />}
    </div>
  );
}

function EditEvent({ unitSlug, vm, onClose }: { unitSlug: string; vm: EventVM; onClose: () => void }) {
  const t = useTranslations("ticket");
  const router = useRouter();
  const ev = vm.event;
  const [name, setName] = useState(ev.name);
  const [nameEn, setNameEn] = useState(ev.nameEn ?? "");
  const [venue, setVenue] = useState(ev.venue ?? "");
  const [description, setDescription] = useState(ev.description ?? "");
  const [err, setErr] = useState<Fail | null>(null);
  const [pending, start] = useTransition();
  const save = () =>
    start(async () => {
      setErr(null);
      const r = await callSafe(() => updateEventAction(unitSlug, { eventId: ev.id, name: name.trim(), nameEn: nameEn.trim() || null, venue: venue.trim() || null, description: description.trim() || null }));
      if (isFail(r)) return setErr(r);
      onClose();
      router.refresh();
    });
  return (
    <Modal
      title={t("event.editTitle")}
      onClose={onClose}
      testId="ticket-event-edit-dialog"
      footer={
        <>
          <button type="button" className={BTN_GHOST} onClick={onClose}>
            {t("common.cancel")}
          </button>
          <button type="button" data-testid="ticket-event-edit-save" className={BTN_PRIMARY} disabled={pending || !name.trim()} onClick={save}>
            {pending ? t("common.saving") : t("common.save")}
          </button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <Field label={t("create.name")}>
          <input className={INPUT} value={name} onChange={(e) => setName(e.target.value)} maxLength={200} />
        </Field>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label={t("create.venue")} hint={t("common.optional")}>
            <input className={INPUT} value={venue} onChange={(e) => setVenue(e.target.value)} maxLength={200} />
          </Field>
          <Field label={t("create.nameEn")} hint={t("common.optional")}>
            <input className={INPUT} value={nameEn} onChange={(e) => setNameEn(e.target.value)} maxLength={200} />
          </Field>
        </div>
        <Field label={t("types.description")} hint={t("common.optional")}>
          <textarea className={INPUT} rows={3} value={description} onChange={(e) => setDescription(e.target.value)} maxLength={5000} />
        </Field>
        <ErrorNotice error={err} />
      </div>
    </Modal>
  );
}
