"use client";
// ─────────────────────────────────────────────────────────────
// components/ticket/BatchCreateDialog.tsx — B2 #2 #3 สร้างรอบเป็นชุด (ภาพ 26-ticket-shop-sessions · states #3)
//   ส่ง createSessions mode RULE (วันไทย from–to · จันทร์=1 · เวลา HH:mm · ยาวรอบ · ความจุ) ผ่าน createSessionsAction
//   จำนวนรอบก่อนกด = วันที่ตรงวันในสัปดาห์ × จำนวนเวลา (นับที่นั่ง/รอบ ไม่ใช่เงิน) · เกิน 500 ⇒ ปุ่มปิด + ทางไปต่อ
//   ผล 3 กอง: สร้างแล้ว · ข้ามมีอยู่ · ข้ามเคยยกเลิก (+ คำอธิบายเวลาที่เคยยกเลิก)
// ─────────────────────────────────────────────────────────────
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { createSessionsAction } from "@/lib/modules/ticket/actions";
import { ErrorNotice } from "./ErrorNotice";
import { GROUPS, addDays, dayLabel, daysBetween, hm, intOrNull, isFail, isoWeekday, ymdOf, type EventVM, type Fail, useCal, callSafe } from "./fmt";
import { BTN_GHOST, BTN_PRIMARY, Field, INPUT, Icon, LINK, Modal, Note } from "./ui";

type Slot = { sessionId: string; startsAt: string };
type Result = { created: Slot[]; skippedExisting: Slot[]; skippedCancelled: Slot[] };
const MAX = 500;
const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

export default function BatchCreateDialog({ unitSlug, vm, today }: { unitSlug: string; vm: EventVM; today: string }) {
  const t = useTranslations("ticket");
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" data-testid="ticket-batch-open" className={BTN_PRIMARY} onClick={() => setOpen(true)}>
        <Icon.Plus />
        {t("batch.open")}
      </button>
      {open && <Dialog unitSlug={unitSlug} vm={vm} today={today} onClose={() => setOpen(false)} />}
    </>
  );
}

function Dialog({ unitSlug, vm, today, onClose }: { unitSlug: string; vm: EventVM; today: string; onClose: () => void }) {
  const t = useTranslations("ticket");
  const locale = useLocale();
  const cal = useCal();
  const router = useRouter();
  const [pending, start] = useTransition();
  const first = vm.sessions.find((s) => s.status !== "CANCELLED") ?? null;
  const defTimes = useMemo(() => [...new Set(vm.sessions.filter((s) => s.status !== "CANCELLED").map((s) => hm(s.startsAt)))].sort(), [vm.sessions]);
  const tomorrow = addDays(today, 1);
  const [from, setFrom] = useState(tomorrow);
  const [to, setTo] = useState(addDays(tomorrow, 6));
  const [wd, setWd] = useState<number[]>([1, 2, 3, 4, 5, 6, 7]);
  const [times, setTimes] = useState<string[]>(defTimes.length ? defTimes : ["09:00"]);
  const [newTime, setNewTime] = useState("");
  const [dur, setDur] = useState(String(first?.endsAt ? Math.round((Date.parse(first.endsAt) - Date.parse(first.startsAt ?? first.endsAt)) / 60000) : 60));
  const [cap, setCap] = useState(first?.capacity != null ? String(first.capacity) : "");
  const [err, setErr] = useState<Fail | null>(null);
  const [res, setRes] = useState<Result | null>(null);

  const span = /^\d{4}-\d{2}-\d{2}$/.test(from) && /^\d{4}-\d{2}-\d{2}$/.test(to) ? daysBetween(from, to) + 1 : 0;
  const days = span > 0 && span <= 3700 ? Array.from({ length: span }, (_, i) => addDays(from, i)).filter((d) => wd.includes(isoWeekday(d))).length : 0;
  const n = days * times.length;
  const capN = intOrNull(cap);
  const durN = intOrNull(dur);
  const active = vm.types.filter((x) => x.active);
  const base = capN !== null && !Number.isNaN(capN) ? capN : active.reduce((a, x) => a + x.quota, 0);
  const caps = GROUPS.filter((g) => vm.k11[g] !== null && vm.k11[g] !== undefined).map((g) => {
    const pct = vm.k11[g] as number;
    return base > 0 ? t("batch.capItem", { group: t(`group.${g}`), pct, n: Math.floor((pct * base) / 100) }) : t("batch.capItemNoCap", { group: t(`group.${g}`), pct });
  });
  const tooMany = n > MAX;
  const capLow = capN !== null && !Number.isNaN(capN) && capN < 1; // K1.2h ▸ ความจุ 0 ไม่รับ ◂
  const valid = n > 0 && !tooMany && durN !== null && !Number.isNaN(durN) && durN >= 1 && !Number.isNaN(capN) && !capLow;

  const addTime = () => {
    if (HHMM.test(newTime) && !times.includes(newTime)) setTimes([...times, newTime].sort());
    setNewTime("");
  };
  const submit = () =>
    start(async () => {
      setErr(null);
      const r = await callSafe(() => createSessionsAction(unitSlug, { eventId: vm.event.id, mode: "RULE", from, to, weekdays: [...wd].sort(), times, durationMin: durN, capacity: capN }));
      if (isFail(r)) return setErr(r);
      setRes(r as unknown as Result);
      router.refresh();
    });

  if (res) return <ResultView vm={vm} unitSlug={unitSlug} res={res} onClose={onClose} />;
  return (
    <Modal
      title={t("batch.title")}
      onClose={onClose}
      testId="ticket-batch-dialog"
      footer={
        <>
          <span data-testid="ticket-batch-count" data-n={n} className="mr-auto text-xs text-[color:var(--color-muted)]">
            {t("batch.count", { days, times: times.length, n })}
          </span>
          <button type="button" className={BTN_GHOST} onClick={onClose}>
            {t("common.cancel")}
          </button>
          <button type="button" data-testid="ticket-batch-submit" className={BTN_PRIMARY} disabled={!valid || pending} onClick={submit}>
            {pending ? t("common.saving") : t("batch.submit", { n })}
          </button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label={t("batch.from")}>
            <input data-testid="ticket-batch-from" type="date" className={INPUT} value={from} onChange={(e) => setFrom(e.target.value)} />
          </Field>
          <Field label={t("batch.to")} hint={t("batch.toHint")}>
            <input data-testid="ticket-batch-to" type="date" className={`${INPUT} ${tooMany ? "border-2 border-[color:var(--color-danger)]" : ""}`} value={to} onChange={(e) => setTo(e.target.value)} />
          </Field>
        </div>
        <div className="flex flex-col gap-1.5">
          <span className="text-sm font-semibold">{t("batch.weekdays")}</span>
          <div className="flex flex-wrap gap-2">
            {[1, 2, 3, 4, 5, 6, 7].map((d) => {
              const on = wd.includes(d);
              return (
                <button key={d} type="button" data-testid="ticket-batch-wd" data-wd={d} aria-pressed={on} onClick={() => setWd(on ? wd.filter((x) => x !== d) : [...wd, d])} className={`h-10 min-w-10 rounded-lg border-2 px-2 text-sm font-semibold ${on ? "border-[color:var(--color-ink)]" : "border-[color:var(--color-line)] text-[color:var(--color-muted)]"}`}>
                  {t(`batch.wd.${d}`)}
                </button>
              );
            })}
          </div>
          {wd.length === 0 && <span className="text-xs text-[color:var(--color-danger)]">{t("batch.needDays")}</span>}
        </div>
        <div className="flex flex-col gap-1.5">
          <span className="text-sm font-semibold">
            {t("batch.times")} <span className="ml-1 text-xs font-normal text-[color:var(--color-muted)]">{t("batch.timesCount", { n: times.length })}</span>
          </span>
          <div className="flex flex-wrap gap-2">
            {times.map((x) => (
              <button key={x} type="button" data-testid="ticket-batch-time" aria-label={t("batch.removeTime", { time: x })} onClick={() => setTimes(times.filter((y) => y !== x))} className="rounded-lg border px-3 py-1.5 text-sm tabular-nums hover:bg-[color:var(--color-surface-2)]">
                {x}
              </button>
            ))}
            <span className="flex items-center gap-1">
              <input data-testid="ticket-batch-newtime" type="time" className="input w-28 py-1.5" value={newTime} onChange={(e) => setNewTime(e.target.value)} onKeyDown={(e) => e.key === "Enter" && addTime()} />
              <button type="button" data-testid="ticket-batch-addtime" className={`${LINK} rounded-lg border border-dashed px-2 py-1.5`} onClick={addTime}>
                {t("batch.addTime")}
              </button>
            </span>
          </div>
          {times.length === 0 && <span className="text-xs text-[color:var(--color-danger)]">{t("batch.needTimes")}</span>}
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label={t("batch.duration")}>
            <span className="relative">
              <input data-testid="ticket-batch-duration" inputMode="numeric" className={`${INPUT} pr-14`} value={dur} onChange={(e) => setDur(e.target.value)} />
              <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-[color:var(--color-muted)]">{t("common.minutes")}</span>
            </span>
          </Field>
          <Field label={t("batch.capacity")} hint={t("batch.capacityHint")} error={capLow ? t("batch.capacityMin") : undefined}>
            <span className="relative">
              <input data-testid="ticket-batch-capacity" inputMode="numeric" className={`${INPUT} pr-12`} value={cap} onChange={(e) => setCap(e.target.value)} />
              <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-[color:var(--color-muted)]">{t("common.people")}</span>
            </span>
          </Field>
        </div>
        <Note icon={<Icon.People />} title={<span className="font-normal">{t("batch.quotaInfo", { list: active.map((x) => `${locale === "en" && x.nameEn ? x.nameEn : x.name} ${x.quota}`).join(" · ") })}</span>}>
          {caps.length ? t("batch.capsInfo", { list: caps.join(" · ") }) : t("batch.noCaps")}
        </Note>
        {tooMany && (
          <Note tone="danger" icon={<Icon.Warn />} testId="ticket-batch-toomany" title={t("batch.tooMany", { days, times: times.length, n })}>
            {t("batch.tooManyHint")}
          </Note>
        )}
        <ErrorNotice error={err} />
      </div>
    </Modal>
  );
}

function ResultView({ vm, unitSlug, res, onClose }: { vm: EventVM; unitSlug: string; res: Result; onClose: () => void }) {
  const t = useTranslations("ticket");
  const locale = useLocale();
  const cal = useCal();
  const router = useRouter();
  const rangeOf = (xs: Slot[]) => {
    if (!xs.length) return "";
    const a = ymdOf(xs[0].startsAt), b = ymdOf(xs[xs.length - 1].startsAt);
    return a === b ? dayLabel(a, cal) : `${dayLabel(a, cal, { weekday: false })} – ${dayLabel(b, cal, { weekday: false })}`;
  };
  const byDay = (xs: Slot[]) => {
    const m = new Map<string, string[]>();
    for (const x of [...xs].sort((p, q) => p.startsAt.localeCompare(q.startsAt))) m.set(ymdOf(x.startsAt), [...(m.get(ymdOf(x.startsAt)) ?? []), hm(x.startsAt)]);
    return [...m.entries()].slice(0, 3).map(([d, ts]) => `${dayLabel(d, cal)} ${ts.join(" · ")}`).join(" / ");
  };
  const firstDay = res.created[0] ? ymdOf(res.created[0].startsAt) : null;
  const Pile = ({ k, xs, tone, sub }: { k: string; xs: Slot[]; tone: string; sub: string }) => (
    <div data-testid={`ticket-batch-${k}`} data-n={xs.length} className={`min-w-0 rounded-xl border p-4 ${tone}`}>
      <div className="text-xs text-[color:var(--color-muted)]">{t(`batch.${k}`)}</div>
      <div className="mt-1 text-lg font-semibold">{t("batch.nSessions", { n: xs.length })}</div>
      <div className="text-xs text-[color:var(--color-muted)] [overflow-wrap:anywhere]">{sub}</div>
    </div>
  );
  return (
    <Modal
      title={t("batch.resultTitle")}
      onClose={onClose}
      testId="ticket-batch-result"
      footer={
        <>
          <span className="mr-auto text-xs text-[color:var(--color-muted)]">{t("batch.repeatNote")}</span>
          <button type="button" className={BTN_GHOST} onClick={onClose}>
            {t("common.close")}
          </button>
          {firstDay && (
            <button
              type="button"
              className={BTN_PRIMARY}
              onClick={() => {
                onClose();
                router.push(`/app/u/${unitSlug}/ticket/event/${vm.event.id}?tab=sessions&from=${firstDay}&to=${addDays(firstDay, 13)}`);
              }}
            >
              {t("batch.viewCreated")}
            </button>
          )}
        </>
      }
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Pile k="created" xs={res.created} tone="border-[color:var(--color-accent)] bg-[color:var(--color-accent-soft)]" sub={rangeOf(res.created)} />
        <Pile k="skippedExisting" xs={res.skippedExisting} tone="bg-[color:var(--color-surface-2)]" sub={res.skippedExisting.length ? `${rangeOf(res.skippedExisting)} · ${t("batch.existingNote")}` : ""} />
        <Pile k="skippedCancelled" xs={res.skippedCancelled} tone="border-[color:var(--color-danger)]" sub={byDay(res.skippedCancelled)} />
      </div>
      {res.skippedCancelled.length > 0 && (
        <div className="mt-3">
          <Note icon={<Icon.Warn />} title={<span className="font-normal">{t("batch.cancelledNote")}</span>} />
        </div>
      )}
    </Modal>
  );
}
