"use client";
// ─────────────────────────────────────────────────────────────
// components/ticket/SessionPanel.tsx — B3 แผงรอบ (ภาพ 26-ticket-shop-sessions #5–#9 · states #6)
//   อ่าน: vm.sessions[รอบนี้] + vm.panel (typeRows · groupRows · canEditTime · canCancel · cancelledAt) · ไม่คิดเลขเอง นอกจากรวมยอดที่นั่งในข้อความ
//   เขียน (ปุ่มบันทึกทำตามลำดับ · หยุดที่ตัวแรกที่ล้ม): updateSession → setSessionCapacity → setTypeQuota (ต่อประเภทที่แก้) → setChannelQuotaAs (ต่อช่องทางที่แก้)
//   ปิด/เปิดขาย/ยกเลิก = setSessionStatus · ปิดขายขณะมีผู้ถือ ⇒ กล่องยืนยัน (MINOR-6) · ไม่มีสิทธิ์ ⇒ แถบ "ดูได้อย่างเดียว"
// ─────────────────────────────────────────────────────────────
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { setChannelQuotaAction, setSessionCapacityAction, setSessionStatusAction, setTypeQuotaAction, updateSessionAction } from "@/lib/modules/ticket/actions";
import { ErrorNotice, useErrorText } from "./ErrorNotice";
import { GROUPS, dateTimeLabel, dayLabel, fromLocalInput, hm, intOrNull, isFail, n0, toLocalInput, ymdOf, type EventVM, type Fail, type PanelVM, type SessionRow } from "./fmt";
import { BTN_GHOST, BTN_PRIMARY, Chip, Field, INPUT, Icon, Modal, Note, ReadonlyBar, sessionTone } from "./ui";

type Where = "time" | "capacity" | "types" | "caps" | "status";

export default function SessionPanel({ unitSlug, vm, s, panel }: { unitSlug: string; vm: EventVM; s: SessionRow; panel: PanelVM }) {
  const t = useTranslations("ticket");
  const locale = useLocale();
  const router = useRouter();
  const errText = useErrorText();
  const [pending, start] = useTransition();
  const typeNames = Object.fromEntries(vm.types.map((x) => [x.id, locale === "en" && x.nameEn ? x.nameEn : x.name]));
  const evClosed = vm.event.status === "CANCELLED" || vm.event.status === "ENDED";
  const cancelled = s.status === "CANCELLED";
  const canS = vm.perms.canSessions && !evClosed && !cancelled;
  const canQ = vm.perms.canQuota && !evClosed && !cancelled;
  const readonly = !canS && !canQ;
  const used = s.sold + s.held + s.reserved;
  const selling = s.effectiveStatus === "OPEN" && !evClosed;

  // ── ค่าในฟอร์ม ──
  const init = {
    start: toLocalInput(s.startsAt),
    end: toLocalInput(s.endsAt),
    cutoff: s.cutoffFromSetting ? "" : toLocalInput(s.cutoffAt),
    capacity: s.capacity === null ? "" : String(s.capacity),
    types: Object.fromEntries(panel.typeRows.map((r) => [r.ticketTypeId, String(r.quota)])) as Record<string, string>,
    caps: Object.fromEntries(panel.groupRows.map((r) => [r.group, r.hasRow && r.quota !== null ? String(r.quota) : ""])) as Record<string, string>,
  };
  const [f, setF] = useState(init);
  const [err, setErr] = useState<{ where: Where; fail: Fail } | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<"CLOSE" | "CANCEL" | null>(null);

  const changedTypes = panel.typeRows.filter((r) => f.types[r.ticketTypeId] !== init.types[r.ticketTypeId]);
  const changedCaps = GROUPS.filter((g) => f.caps[g] !== init.caps[g]);
  const timeChanged = f.start !== init.start || f.end !== init.end;
  const cutoffChanged = f.cutoff !== init.cutoff;
  const capChanged = f.capacity !== init.capacity;
  const dirty = timeChanged || cutoffChanged || capChanged || changedTypes.length > 0 || changedCaps.length > 0;
  const local = (where: Where): Fail => ({ ok: false, code: "VALIDATION", reason: "INVALID", details: { where } });

  const save = () =>
    start(async () => {
      setErr(null);
      setSaved(null);
      if (!dirty) return setSaved(t("panel.nothing"));
      const steps: { where: Where; run: () => Promise<unknown> }[] = [];
      if (canS && (timeChanged || cutoffChanged)) {
        const input: Record<string, unknown> = { sessionId: s.id };
        if (timeChanged) {
          const a = fromLocalInput(f.start);
          const b = f.end ? fromLocalInput(f.end) : null;
          if (!a || (f.end && !b)) return setErr({ where: "time", fail: local("time") });
          input.startsAt = a;
          input.endsAt = b;
        }
        if (cutoffChanged) {
          const c = f.cutoff ? fromLocalInput(f.cutoff) : null;
          if (f.cutoff && !c) return setErr({ where: "time", fail: local("time") });
          input.cutoffAt = c;
        }
        steps.push({ where: "time", run: () => updateSessionAction(unitSlug, input) });
      }
      if (canQ && capChanged) {
        const c = intOrNull(f.capacity);
        if (Number.isNaN(c)) return setErr({ where: "capacity", fail: local("capacity") });
        steps.push({ where: "capacity", run: () => setSessionCapacityAction(unitSlug, { sessionId: s.id, capacity: c }) });
      }
      if (canQ)
        for (const r of changedTypes) {
          const q = intOrNull(f.types[r.ticketTypeId] ?? "");
          if (q === null || Number.isNaN(q)) return setErr({ where: "types", fail: local("types") });
          steps.push({ where: "types", run: () => setTypeQuotaAction(unitSlug, { ticketTypeId: r.ticketTypeId, sessionIds: [s.id], quota: q }) });
        }
      if (canQ)
        for (const g of changedCaps) {
          const q = intOrNull(f.caps[g] ?? "");
          if (Number.isNaN(q)) return setErr({ where: "caps", fail: local("caps") });
          steps.push({ where: "caps", run: () => setChannelQuotaAction(unitSlug, { sessionId: s.id, ticketTypeId: null, channel: g, quota: q }) });
        }
      for (const st of steps) {
        const r = await st.run();
        if (isFail(r)) {
          router.refresh();
          return setErr({ where: st.where, fail: r });
        }
      }
      setSaved(t("panel.saved"));
      router.refresh();
    });

  const setStatus = (status: "OPEN" | "CLOSED" | "CANCELLED") =>
    start(async () => {
      setErr(null);
      const r = await setSessionStatusAction(unitSlug, { sessionId: s.id, status });
      setConfirm(null);
      if (isFail(r)) return setErr({ where: "status", fail: r });
      router.refresh();
    });

  const errAt = (w: Where) => (err?.where === w ? err.fail : null);
  const inlineText = (w: Where) => {
    const e = errAt(w);
    if (!e) return null;
    if (e.code === "CAPACITY_BELOW_SOLD") {
      const d = (e.details ?? {}) as Record<string, number>;
      const sold = Number(d.sold ?? 0), held = Number(d.held ?? 0), sum = sold + held + Number(d.reserved ?? 0);
      return t("panel.capBelow", { sold, held, sum });
    }
    return errText(e, { time: hm(fromLocalInput(f.start)) }).title;
  };
  const headCap = s.capacity ?? null;
  const date = dayLabel(s.localDate, locale);
  const time = s.endsAt ? `${hm(s.startsAt)}–${hm(s.endsAt)}` : hm(s.startsAt);

  return (
    <section data-testid="ticket-panel" data-session={s.id} className="flex min-w-0 flex-col rounded-xl border bg-[color:var(--color-surface)]">
      <header className="flex flex-col gap-1 border-b p-5">
        <div className="flex items-start justify-between gap-2">
          <b data-testid="ticket-panel-title" className="[overflow-wrap:anywhere]">{t("panel.title", { date, time })}</b>
          <Chip tone={sessionTone(s.effectiveStatus)} testId="ticket-panel-status" code={s.effectiveStatus}>
            {t(`status.${s.effectiveStatus}`)}
          </Chip>
        </div>
        {cancelled ? (
          <p data-testid="ticket-panel-cancelled" className="text-xs text-[color:var(--color-muted)]">
            {t("panel.cancelledAt", { date: panel.cancelledAt ? dayLabel(ymdOf(panel.cancelledAt), locale) : "" })}
          </p>
        ) : (
          <>
            <div data-testid="ticket-panel-head" className="text-2xl font-semibold tabular-nums">
              {headCap !== null ? t("panel.head", { sold: s.sold, held: s.held, cap: headCap }) : t("panel.headNoCap", { sold: s.sold, held: s.held })}
            </div>
            <p className="text-xs text-[color:var(--color-muted)]">
              {!selling ? t("panel.subNotSelling", { orders: s.orderCount }) : s.orderCount > 0 ? t("panel.sub", { left: s.left, orders: s.orderCount }) : t("panel.subNoOrders", { left: s.left })}
            </p>
          </>
        )}
      </header>
      {cancelled ? (
        <div className="p-5">
          <ReadonlyBar testId="ticket-panel-readonly">{t("panel.cancelledRead")}</ReadonlyBar>
        </div>
      ) : (
        <div className="flex flex-col gap-4 p-5">
          {readonly && <ReadonlyBar testId="ticket-panel-readonly">{t("panel.readonly")}</ReadonlyBar>}
          {/* เวลารอบ */}
          <Field label={t("panel.time")} error={inlineText("time")}>
            {canS && panel.canEditTime ? (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <input data-testid="ticket-panel-start" aria-label={t("panel.start")} type="datetime-local" className={`${INPUT} ${errAt("time") ? "border-[color:var(--color-danger)]" : ""}`} value={f.start} onChange={(e) => setF({ ...f, start: e.target.value })} />
                <input data-testid="ticket-panel-end" aria-label={t("panel.end")} type="datetime-local" className={INPUT} value={f.end} onChange={(e) => setF({ ...f, end: e.target.value })} />
              </div>
            ) : (
              <span data-testid="ticket-panel-time-locked" className="flex items-center gap-2 rounded-lg border bg-[color:var(--color-surface-2)] px-3 py-2.5 text-sm text-[color:var(--color-muted)]">
                <Icon.Lock />
                {date} {time}
              </span>
            )}
          </Field>
          <p className="-mt-2 text-xs text-[color:var(--color-muted)]">
            {!vm.perms.canSessions ? t("panel.noPermSession") : used > 0 ? t("panel.timeLocked", { n: s.sold + s.held }) : t("panel.timeOpen")}
          </p>
          <Field label={t("panel.cutoff")} hint={t("panel.cutoffHint")}>
            <input data-testid="ticket-panel-cutoff" type="datetime-local" disabled={!canS} className={INPUT} value={f.cutoff} onChange={(e) => setF({ ...f, cutoff: e.target.value })} />
          </Field>
          {!f.cutoff && s.effectiveCutoff && (
            <p data-testid="ticket-panel-cutoff-default" className="-mt-2 text-xs text-[color:var(--color-muted)]">
              {t("panel.cutoffDefault", { time: dateTimeLabel(s.effectiveCutoff, locale) })}
            </p>
          )}
          <Field label={t("panel.capacity")} hint={t("panel.capHelp")} error={inlineText("capacity")}>
            <span className="relative">
              <input data-testid="ticket-panel-capacity" inputMode="numeric" disabled={!canQ} className={`${INPUT} pr-12 ${errAt("capacity") ? "border-2 border-[color:var(--color-danger)]" : ""}`} value={f.capacity} onChange={(e) => setF({ ...f, capacity: e.target.value })} />
              <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-[color:var(--color-muted)]">{t("common.people")}</span>
            </span>
          </Field>

          {/* โควตาแต่ละประเภท */}
          <div className="border-t pt-4">
            <b className="text-sm">{t("panel.typeQuotas")}</b>
            <table className="mt-2 w-full table-fixed text-sm" data-testid="ticket-panel-types">
              <thead className="bg-[color:var(--color-surface-2)] text-xs text-[color:var(--color-muted)]">
                <tr>
                  <th className="px-2 py-2 text-left font-semibold">{t("panel.type")}</th>
                  <th className="w-20 px-2 py-2 text-left font-semibold">{t("panel.quota")}</th>
                  <th className="w-12 px-1 py-2 text-right font-semibold">{t("panel.sold")}</th>
                  <th className="w-12 px-1 py-2 text-right font-semibold">{t("panel.held")}</th>
                  <th className="w-12 px-2 py-2 text-right font-semibold">{t("panel.left")}</th>
                </tr>
              </thead>
              <tbody>
                {panel.typeRows.map((r) => {
                  const bad = errAt("types") && (err?.fail.details as { rows?: { ticketTypeId?: string }[] } | undefined)?.rows?.[0]?.ticketTypeId === r.ticketTypeId;
                  return (
                    <tr key={r.ticketTypeId} data-testid="ticket-panel-type" data-type={r.ticketTypeId} data-quota={r.quota} data-sold={r.sold} data-held={r.held} data-left={r.left} className={`border-t ${bad ? "shadow-[inset_3px_0_0_var(--color-danger)]" : ""}`}>
                      <td className="px-2 py-2.5 font-semibold [overflow-wrap:anywhere]">{typeNames[r.ticketTypeId] ?? r.ticketTypeId}</td>
                      <td className="px-2 py-1.5">
                        <input aria-label={t("panel.quota")} data-testid="ticket-panel-type-quota" inputMode="numeric" disabled={!canQ} className={`${INPUT} w-16 px-2 text-center font-semibold ${bad ? "border-[color:var(--color-danger)] text-[color:var(--color-danger)]" : ""}`} value={f.types[r.ticketTypeId] ?? ""} onChange={(e) => setF({ ...f, types: { ...f.types, [r.ticketTypeId]: e.target.value } })} />
                      </td>
                      <td className="px-1 text-right tabular-nums">{n0(r.sold, locale)}</td>
                      <td className="px-1 text-right tabular-nums">{n0(r.held, locale)}</td>
                      <td className="px-2 text-right tabular-nums">{n0(r.left, locale)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {errAt("types") && (
              <div className="mt-3">
                <ErrorNotice error={errAt("types")} ctx={{ typeNames }} />
              </div>
            )}
          </div>

          {/* เพดานต่อช่องทาง */}
          <div>
            <b className="text-sm">{t("panel.caps")}</b>
            <p className="mt-1 text-xs text-[color:var(--color-muted)]">{t("panel.capsHelp")}</p>
            <table className="mt-2 w-full table-fixed text-sm" data-testid="ticket-panel-caps">
              <thead className="bg-[color:var(--color-surface-2)] text-xs text-[color:var(--color-muted)]">
                <tr>
                  <th className="px-2 py-2 text-left font-semibold">{t("panel.channel")}</th>
                  <th className="w-20 px-2 py-2 text-left font-semibold">{t("panel.cap")}</th>
                  <th className="w-11 px-1 py-2 text-right font-semibold">{t("panel.sold")}</th>
                  <th className="w-11 px-1 py-2 text-right font-semibold">{t("panel.held")}</th>
                  <th className="w-12 px-2 py-2 text-right font-semibold">{t("panel.left")}</th>
                </tr>
              </thead>
              <tbody>
                {panel.groupRows.map((r) => {
                  const pct = vm.k11[r.group];
                  return (
                    <tr key={r.group} data-testid="ticket-panel-cap" data-group={r.group} data-hasrow={r.hasRow ? "1" : "0"} data-quota={r.quota ?? ""} data-sold={r.sold} data-held={r.held} data-left={r.left ?? s.leftByGroup[r.group as keyof typeof s.leftByGroup] ?? ""} className="border-t">
                      <td className="px-2 py-2.5">
                        <b className="block [overflow-wrap:anywhere]">{t(`group.${r.group}`)}</b>
                        {pct !== null && pct !== undefined && r.k11Suggest !== null && <span className="text-xs text-[color:var(--color-muted)]">{t("panel.k11", { pct, n: r.k11Suggest })}</span>}
                      </td>
                      <td className="px-2 py-1.5">
                        <input aria-label={t("panel.cap")} data-testid="ticket-panel-cap-quota" inputMode="numeric" disabled={!canQ} placeholder={t("panel.pool")} className={`${INPUT} w-16 px-2 text-center font-semibold placeholder:text-xs placeholder:font-normal`} value={f.caps[r.group] ?? ""} onChange={(e) => setF({ ...f, caps: { ...f.caps, [r.group]: e.target.value } })} />
                      </td>
                      <td className="px-1 text-right tabular-nums">{r.hasRow ? n0(r.sold, locale) : t("common.dash")}</td>
                      <td className="px-1 text-right tabular-nums">{r.hasRow ? n0(r.held, locale) : t("common.dash")}</td>
                      <td className="px-2 text-right tabular-nums">{n0(r.hasRow && r.left !== null ? r.left : (s.leftByGroup as Record<string, number>)[r.group] ?? 0, locale)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {errAt("caps") && (
              <div className="mt-3">
                <ErrorNotice error={errAt("caps")} ctx={{ typeNames }} />
              </div>
            )}
          </div>

          {/* ปิดขาย · ยกเลิก · บันทึก */}
          {canS && (
            <div className="flex flex-col gap-1.5 border-t pt-4">
              {s.status === "CLOSED" ? (
                <button type="button" data-testid="ticket-panel-reopen" disabled={pending} className={`${BTN_GHOST} w-full`} onClick={() => setStatus("OPEN")}>
                  {t("panel.reopen")}
                </button>
              ) : (
                <button type="button" data-testid="ticket-panel-close" disabled={pending} className={`${BTN_GHOST} w-full`} onClick={() => (s.held > 0 ? setConfirm("CLOSE") : setStatus("CLOSED"))}>
                  {t("panel.close")}
                </button>
              )}
              <p className="px-1 text-xs text-[color:var(--color-muted)]">{t("panel.closeHelp")}</p>
              <button type="button" data-testid="ticket-panel-cancel" disabled={pending || !panel.canCancel} className={`${BTN_GHOST} mt-2 w-full text-[color:var(--color-danger)] disabled:text-[color:var(--color-muted)]`} onClick={() => setConfirm("CANCEL")}>
                {t("panel.cancelSession")}
              </button>
              <p className="px-1 text-xs text-[color:var(--color-muted)]">{panel.canCancel ? t("panel.cancelOpen") : t("panel.cancelLocked", { n: s.sold + s.held })}</p>
              {errAt("status") && <ErrorNotice error={errAt("status")} ctx={{ variant: "cancel" }} />}
            </div>
          )}
          {err && err.where === "time" && !inlineText("time") && <ErrorNotice error={err.fail} />}
          {!readonly && (
            <>
              <button type="button" data-testid="ticket-panel-save" disabled={pending} className={`${BTN_PRIMARY} w-full`} onClick={save}>
                {pending ? t("common.saving") : t("common.save")}
              </button>
              {saved && (
                <p data-testid="ticket-panel-saved" className="text-center text-xs text-[color:var(--color-muted)]">
                  {saved}
                </p>
              )}
            </>
          )}
        </div>
      )}
      {confirm && (
        <Modal
          title={confirm === "CLOSE" ? t("panel.closeHeldTitle") : t("panel.cancelConfirmTitle")}
          onClose={() => setConfirm(null)}
          testId="ticket-confirm"
          footer={
            <>
              <button type="button" className={BTN_GHOST} onClick={() => setConfirm(null)}>
                {t("common.cancel")}
              </button>
              <button type="button" data-testid="ticket-confirm-ok" disabled={pending} className={BTN_PRIMARY} style={confirm === "CANCEL" ? { background: "var(--color-danger)" } : undefined} onClick={() => setStatus(confirm === "CLOSE" ? "CLOSED" : "CANCELLED")}>
                {pending ? t("common.working") : t("common.confirm")}
              </button>
            </>
          }
        >
          <Note tone={confirm === "CANCEL" ? "danger" : "muted"} icon={<Icon.Warn />} title={confirm === "CLOSE" ? t("panel.closeHeld", { n: s.held }) : t("panel.cancelFinal")} />
        </Modal>
      )}
    </section>
  );
}
