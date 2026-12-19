"use client";
// ─────────────────────────────────────────────────────────────
// components/ticket/SessionPanel.tsx — B3 แผงรอบ (ภาพ 26-ticket-shop-sessions #5–#9 · states #6)
//   อ่าน: vm.sessions[รอบนี้] + vm.panel (typeRows · groupRows · canEditTime · canCancel · cancelledAt) · ไม่คิดเลขเอง นอกจากรวมยอดที่นั่งในข้อความ
//   เขียน (ปุ่มบันทึกทำตามลำดับ · หยุดที่ตัวแรกที่ล้ม): updateSession → setSessionCapacity → setTypeQuota (ต่อประเภทที่แก้) → setChannelQuotaAs (ต่อช่องทางที่แก้)
//   ปิด/เปิดขาย/ยกเลิก = setSessionStatus · ปิดขายขณะมีผู้ถือ ⇒ กล่องยืนยัน (MINOR-6) · ไม่มีสิทธิ์ ⇒ แถบ "ดูได้อย่างเดียว"
//   K1.2 b1b ▸ แบบไม่ระบุวัน (B2 #4): รอบ = ช่วงใช้ได้ — แก้เป็นวันแรก/วันสุดท้าย (นับรวม · ปลายเปิด 00:00 ไทยของวันถัดไป) · ปิดขายว่าง = ถึงวันสุดท้าย
//   K1.2 b1b ▸ หนี้ b1a: แก้เวลารอบออกนอกช่วงวันที่ดู ⇒ เปลี่ยน URL ไปช่วงวันของรอบใหม่ (&moved=<id>) ให้แผงไม่หาย + แถบแจ้งวันที่ย้ายไป
// ─────────────────────────────────────────────────────────────
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { setChannelQuotaAction, setSessionCapacityAction, setSessionStatusAction, setTypeQuotaAction, updateSessionAction } from "@/lib/modules/ticket/actions";
import { ErrorNotice, useErrorText } from "./ErrorNotice";
import { GROUPS, addDays, dateTimeLabel, dayLabel, daysBetween, fromLocalInput, hm, intOrNull, isFail, lastDayOf, n0, thMidnightIso, toLocalInput, ymdOf, type EventVM, type Fail, type PanelVM, type SessionRow, useCal, callSafe } from "./fmt";
import { BTN_GHOST, BTN_PRIMARY, Chip, Field, INPUT, Icon, Modal, Note, ReadonlyBar, sessionTone } from "./ui";

type Where = "time" | "capacity" | "types" | "caps" | "status";

export default function SessionPanel({ unitSlug, vm, s, panel }: { unitSlug: string; vm: EventVM; s: SessionRow; panel: PanelVM }) {
  const t = useTranslations("ticket");
  const locale = useLocale();
  const cal = useCal();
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
  const od = vm.event.saleMode === "OPEN_DATED";

  // ── ค่าในฟอร์ม ──
  const init = {
    start: od ? s.localDate : toLocalInput(s.startsAt),
    end: od ? (s.endsAt ? lastDayOf(s.endsAt) : "") : toLocalInput(s.endsAt),
    cutoff: s.cutoffFromSetting ? "" : toLocalInput(s.cutoffAt),
    capacity: s.capacity === null ? "" : String(s.capacity),
    types: Object.fromEntries(panel.typeRows.map((r) => [r.ticketTypeId, String(r.quota)])) as Record<string, string>,
    caps: Object.fromEntries(panel.groupRows.map((r) => [r.group, r.hasRow && r.quota !== null ? String(r.quota) : ""])) as Record<string, string>,
  };
  const [f, setF] = useState(init);
  const [err, setErr] = useState<{ where: Where; fail: Fail } | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<"CLOSE" | "CANCEL" | null>(null);
  const [partial, setPartial] = useState<{ saved: string[]; unsaved: string[] } | null>(null);
  const [cutoffEdit, setCutoffEdit] = useState(false);
  const [capEdit, setCapEdit] = useState<string[]>([]);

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
      setPartial(null);
      let movedTo: string | null = null;
      let timeSaved = false; // M2: ย้ายช่วงวันหลังทุกขั้นจบแล้วเท่านั้น
      const steps: { where: Where; label: string; run: () => Promise<unknown> }[] = [];
      if (canS && (timeChanged || cutoffChanged)) {
        const input: Record<string, unknown> = { sessionId: s.id };
        if (timeChanged) {
          // แบบไม่ระบุวัน: วันแรก 00:00 ไทย · ปลาย = 00:00 ไทยของวันถัดจากวันสุดท้าย (บังคับ)
          const a = od ? thMidnightIso(f.start) : fromLocalInput(f.start);
          const b = od ? (f.end ? thMidnightIso(addDays(f.end, 1)) : null) : f.end ? fromLocalInput(f.end) : null;
          if (!a || ((od || f.end) && !b)) return setErr({ where: "time", fail: local("time") });
          input.startsAt = a;
          input.endsAt = b;
          movedTo = a;
        }
        if (cutoffChanged) {
          const c = f.cutoff ? fromLocalInput(f.cutoff) : null;
          if (f.cutoff && !c) return setErr({ where: "time", fail: local("time") });
          input.cutoffAt = c;
        }
        steps.push({ where: "time", label: t("panel.part.time"), run: () => updateSessionAction(unitSlug, input) });
      }
      if (canQ && capChanged) {
        const c = intOrNull(f.capacity);
        if (Number.isNaN(c)) return setErr({ where: "capacity", fail: local("capacity") });
        if (c !== null && c < 1) return setErr({ where: "capacity", fail: { ...local("capacity"), reason: "CAP_MIN" } }); // K1.2h ▸ ต่ำสุด 1 ◂
        steps.push({ where: "capacity", label: t("panel.part.capacity"), run: () => setSessionCapacityAction(unitSlug, { sessionId: s.id, capacity: c }) });
      }
      if (canQ)
        for (const r of changedTypes) {
          const q = intOrNull(f.types[r.ticketTypeId] ?? "");
          if (q === null || Number.isNaN(q)) return setErr({ where: "types", fail: local("types") });
          steps.push({ where: "types", label: t("panel.part.type", { name: typeNames[r.ticketTypeId] ?? "" }), run: () => setTypeQuotaAction(unitSlug, { ticketTypeId: r.ticketTypeId, sessionIds: [s.id], quota: q }) });
        }
      if (canQ)
        for (const g of changedCaps) {
          const q = intOrNull(f.caps[g] ?? "");
          if (Number.isNaN(q)) return setErr({ where: "caps", fail: local("caps") });
          steps.push({ where: "caps", label: t("panel.part.cap", { group: t(`group.${g}`) }), run: () => setChannelQuotaAction(unitSlug, { sessionId: s.id, ticketTypeId: null, channel: g, quota: q }) });
        }
      let failed: { i: number; where: Where; fail: Fail } | null = null;
      for (const [i, st] of steps.entries()) {
        const r = await callSafe(st.run);
        if (isFail(r)) {
          failed = { i, where: st.where, fail: r };
          break;
        }
        if (st.where === "time") timeSaved = true;
      }
      // M2: เปลี่ยน URL (เลื่อนช่วงวันไปที่รอบ) หลังลูปจบเท่านั้น · ระหว่างนั้นตารางยังแสดงแผงด้วยแถวล่าสุดที่จำไว้ (แผงไม่ถูกถอด ⇒ แถบบางส่วน/ค่าในช่องอยู่ครบ)
      const navigated = timeSaved && movedTo ? followMove(movedTo) : false;
      if (failed) {
        // ทำทีละคำสั่ง หยุดที่ตัวแรกที่ล้ม ⇒ บอกชัดว่าส่วนไหนบันทึกแล้ว ส่วนไหนยังไม่ได้บันทึก (ค่าที่ยังไม่บันทึกยังอยู่ในช่อง)
        setPartial({ saved: steps.slice(0, failed.i).map((x) => x.label), unsaved: steps.slice(failed.i).map((x) => x.label) });
        if (!navigated) router.refresh();
        return setErr({ where: failed.where, fail: failed.fail });
      }
      setSaved(t("panel.saved"));
      if (!navigated) router.refresh();
    });

  /** หนี้ b1a ข้อ 2: เวลาใหม่อยู่นอกช่วงวันที่ดู ⇒ เลื่อนช่วงวันไปที่รอบ (ความยาวเท่าเดิม) + moved=<id> ให้ตารางแจ้งวันที่ย้ายไป */
  const followMove = (startIso: string): boolean => {
    const day = ymdOf(startIso);
    const last = od && f.end ? f.end : day;
    if (last >= vm.range.from && day <= vm.range.to) return false; // ยังทับช่วงที่ดู
    const span = daysBetween(vm.range.from, vm.range.to);
    const q = new URLSearchParams({ tab: "sessions", from: day, to: addDays(day, span), session: s.id, moved: s.id });
    router.replace(`/app/u/${unitSlug}/ticket/event/${vm.event.id}?${q.toString()}`, { scroll: false });
    return true;
  };

  const setStatus = (status: "OPEN" | "CLOSED" | "CANCELLED") =>
    start(async () => {
      setErr(null);
      const r = await callSafe(() => setSessionStatusAction(unitSlug, { sessionId: s.id, status }));
      setConfirm(null);
      if (isFail(r)) return setErr({ where: "status", fail: r });
      router.refresh();
    });

  const errAt = (w: Where) => (err?.where === w ? err.fail : null);
  const inlineText = (w: Where) => {
    const e = errAt(w);
    if (!e) return null;
    if (e.reason === "CAP_MIN") return t("batch.capacityMin"); // K1.2h ◂
    if (e.code === "CAPACITY_BELOW_SOLD") {
      const d = (e.details ?? {}) as Record<string, number>;
      const sold = Number(d.sold ?? 0), held = Number(d.held ?? 0), sum = sold + held + Number(d.reserved ?? 0);
      return t("panel.capBelow", { sold, held, sum });
    }
    return errText(e, { time: hm(fromLocalInput(f.start)) }).title;
  };
  const headCap = s.capacity ?? null;
  const date = dayLabel(s.localDate, cal);
  const time = s.endsAt ? `${hm(s.startsAt)}–${hm(s.endsAt)}` : hm(s.startsAt);
  const odSpan = `${dayLabel(s.localDate, cal)} – ${dayLabel(s.lastDay, cal)}`;

  return (
    <section data-testid="ticket-panel" data-session={s.id} className="@container flex min-w-0 flex-col rounded-xl border bg-[color:var(--color-surface)]">
      <header className="flex flex-col gap-1 border-b p-5">
        <div className="flex items-start justify-between gap-2">
          <b data-testid="ticket-panel-title" className="[overflow-wrap:anywhere]">{od ? odSpan : t("panel.title", { date, time })}</b>
          <Chip tone={sessionTone(s.effectiveStatus)} testId="ticket-panel-status" code={s.effectiveStatus}>
            {t(`status.${s.effectiveStatus}`)}
          </Chip>
        </div>
        {cancelled ? (
          <p data-testid="ticket-panel-cancelled" className="text-xs text-[color:var(--color-muted)]">
            {t("panel.cancelledAt", { date: panel.cancelledAt ? dayLabel(ymdOf(panel.cancelledAt), cal) : "" })}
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
          <Field label={od ? t("panel.odTime") : t("panel.time")} error={inlineText("time")}>
            {canS && panel.canEditTime ? (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <input data-testid="ticket-panel-start" aria-label={od ? t("panel.odFirst") : t("panel.start")} type={od ? "date" : "datetime-local"} className={`${INPUT} ${errAt("time") ? "border-[color:var(--color-danger)]" : ""}`} value={f.start} onChange={(e) => setF({ ...f, start: e.target.value })} />
                <input data-testid="ticket-panel-end" aria-label={od ? t("panel.odLast") : t("panel.end")} type={od ? "date" : "datetime-local"} className={INPUT} value={f.end} onChange={(e) => setF({ ...f, end: e.target.value })} />
              </div>
            ) : (
              <span data-testid="ticket-panel-time-locked" className="flex items-center gap-2 rounded-lg border bg-[color:var(--color-surface-2)] px-3 py-2.5 text-sm text-[color:var(--color-muted)]">
                <Icon.Lock />
                {od ? odSpan : `${date} ${time}`}
              </span>
            )}
          </Field>
          <p className="-mt-2 text-xs text-[color:var(--color-muted)]">
            {!vm.perms.canSessions ? t("panel.noPermSession") : used > 0 ? t(od ? "panel.odTimeLocked" : "panel.timeLocked", { n: s.sold + s.held }) : t(od ? "panel.odTimeOpen" : "panel.timeOpen")}
          </p>
          <Field label={t("panel.cutoff")} hint={od ? t("panel.odCutoffHint") : t("panel.cutoffHint")}>
            {f.cutoff || cutoffEdit ? (
              <input data-testid="ticket-panel-cutoff" type="datetime-local" autoFocus={cutoffEdit} disabled={!canS} className={INPUT} value={f.cutoff} onChange={(e) => setF({ ...f, cutoff: e.target.value })} />
            ) : (
              <button type="button" data-testid="ticket-panel-cutoff-default" disabled={!canS} onClick={() => setCutoffEdit(true)} className={`${INPUT} min-h-10 text-left text-[color:var(--color-muted)] disabled:cursor-default`}>
                {s.effectiveCutoff ? t(od ? "panel.odCutoffDefault" : "panel.cutoffDefault", { time: dateTimeLabel(s.effectiveCutoff, cal) }) : t(od ? "panel.odCutoffHint" : "panel.cutoffHint")}
              </button>
            )}
          </Field>
          <Field label={t("panel.capacity")} hint={t("panel.capHelp")} error={inlineText("capacity")}>
            <span className="relative">
              <input data-testid="ticket-panel-capacity" inputMode="numeric" disabled={!canQ} className={`${INPUT} pr-12 ${errAt("capacity") ? "border-2 border-[color:var(--color-danger)]" : ""}`} value={f.capacity} onChange={(e) => setF({ ...f, capacity: e.target.value })} />
              <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-[color:var(--color-muted)]">{t("common.people")}</span>
            </span>
          </Field>

          {/* โควตาแต่ละประเภท (แผงแคบ = แถวพับสองบรรทัด · ภาพ 26 มือถือ) */}
          <div className="border-t pt-4" data-testid="ticket-panel-types">
            <b className="text-sm">{t("panel.typeQuotas")}</b>
            <div className={`mt-2 hidden bg-[color:var(--color-surface-2)] px-2 py-2 text-xs font-semibold text-[color:var(--color-muted)] @sm:grid ${PCOLS}`}>
              <span>{t("panel.type")}</span>
              <span>{t("panel.quota")}</span>
              <span className="text-right">{t("panel.sold")}</span>
              <span className="text-right">{t("panel.held")}</span>
              <span className="text-right">{t("panel.left")}</span>
            </div>
            {panel.typeRows.map((r) => {
              const bad = errAt("types") && (err?.fail.details as { rows?: { ticketTypeId?: string }[] } | undefined)?.rows?.[0]?.ticketTypeId === r.ticketTypeId;
              return (
                <div key={r.ticketTypeId} data-testid="ticket-panel-type" data-type={r.ticketTypeId} data-quota={r.quota} data-sold={r.sold} data-held={r.held} data-left={r.left} className={`flex flex-wrap items-center gap-x-3 gap-y-1.5 border-t px-2 py-2.5 text-sm @sm:grid ${PCOLS} ${bad ? "shadow-[inset_3px_0_0_var(--color-danger)]" : ""}`}>
                  <b className="basis-full [overflow-wrap:anywhere] @sm:basis-auto">{typeNames[r.ticketTypeId] ?? r.ticketTypeId}</b>
                  <span className="flex items-center gap-1.5 text-xs text-[color:var(--color-muted)]">
                    <span className="@sm:hidden">{t("panel.quota")} ·</span>
                    {!canQ ? <b className="w-16 text-sm tabular-nums text-[color:var(--color-muted)]">{n0(r.quota, locale)}</b> : <input aria-label={t("panel.quota")} data-testid="ticket-panel-type-quota" inputMode="numeric" disabled={!canQ} className={`${INPUT} w-16 px-2 text-center text-sm font-semibold text-[color:var(--color-ink)] ${bad ? "border-[color:var(--color-danger)] text-[color:var(--color-danger)]" : ""}`} value={f.types[r.ticketTypeId] ?? ""} onChange={(e) => setF({ ...f, types: { ...f.types, [r.ticketTypeId]: e.target.value } })} />}
                  </span>
                  <Num label={t("panel.sold")} v={n0(r.sold, locale)} />
                  <Num label={t("panel.held")} v={n0(r.held, locale)} />
                  <Num label={t("panel.left")} v={n0(r.left, locale)} />
                </div>
              );
            })}
            {errAt("types") && (
              <div className="mt-3">
                <ErrorNotice error={errAt("types")} ctx={{ typeNames }} />
              </div>
            )}
          </div>

          {/* เพดานต่อช่องทาง · ไม่มีแถว = "ใช้ที่ว่างรวม" (กดเพื่อตั้งเพดาน) */}
          <div data-testid="ticket-panel-caps">
            <b className="text-sm">{t("panel.caps")}</b>
            <p className="mt-1 text-xs text-[color:var(--color-muted)]">{t("panel.capsHelp")}</p>
            <div className={`mt-2 hidden bg-[color:var(--color-surface-2)] px-2 py-2 text-xs font-semibold text-[color:var(--color-muted)] @sm:grid ${PCOLS}`}>
              <span>{t("panel.channel")}</span>
              <span>{t("panel.cap")}</span>
              <span className="text-right">{t("panel.sold")}</span>
              <span className="text-right">{t("panel.held")}</span>
              <span className="text-right">{t("panel.left")}</span>
            </div>
            {panel.groupRows.map((r) => {
              const pct = vm.k11[r.group];
              const left = r.hasRow && r.left !== null ? r.left : ((s.leftByGroup as Record<string, number>)[r.group] ?? 0);
              const v = f.caps[r.group] ?? "";
              const editing = v !== "" || capEdit.includes(r.group);
              return (
                <div key={r.group} data-testid="ticket-panel-cap" data-group={r.group} data-hasrow={r.hasRow ? "1" : "0"} data-quota={r.quota ?? ""} data-sold={r.sold} data-held={r.held} data-left={left} className={`flex flex-wrap items-center gap-x-3 gap-y-1.5 border-t px-2 py-2.5 text-sm @sm:grid ${PCOLS}`}>
                  <span className="basis-full @sm:basis-auto">
                    <b className="block [overflow-wrap:anywhere]">{t(`group.${r.group}`)}</b>
                    {pct !== null && pct !== undefined && r.k11Suggest !== null && <span className="text-xs text-[color:var(--color-muted)]">{t("panel.k11", { pct, n: r.k11Suggest })}</span>}
                  </span>
                  <span className="flex items-center gap-1.5 text-xs text-[color:var(--color-muted)]">
                    <span className="@sm:hidden">{t("panel.cap")} ·</span>
                    {!canQ ? (
                      <span className="w-16 text-[11px] leading-tight">{r.hasRow && r.quota !== null ? <b className="text-sm tabular-nums">{n0(r.quota, locale)}</b> : t("panel.pool")}</span>
                    ) : editing ? (
                      <input aria-label={t("panel.cap")} data-testid="ticket-panel-cap-quota" inputMode="numeric" autoFocus={v === ""} disabled={!canQ} className={`${INPUT} w-16 px-2 text-center text-sm font-semibold text-[color:var(--color-ink)]`} value={v} onChange={(e) => setF({ ...f, caps: { ...f.caps, [r.group]: e.target.value } })} />
                    ) : (
                      <button type="button" data-testid="ticket-panel-cap-pool" disabled={!canQ} onClick={() => setCapEdit([...capEdit, r.group])} className="w-16 rounded-lg border border-dashed px-1 py-1 text-[11px] leading-tight text-[color:var(--color-muted)] disabled:cursor-default disabled:border-transparent">
                        {t("panel.pool")}
                      </button>
                    )}
                  </span>
                  <Num label={t("panel.sold")} v={r.hasRow ? n0(r.sold, locale) : t("common.dash")} />
                  <Num label={t("panel.held")} v={r.hasRow ? n0(r.held, locale) : t("common.dash")} />
                  <Num label={t("panel.left")} v={n0(left, locale)} />
                </div>
              );
            })}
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
          {partial && (
            <Note tone="danger" icon={<Icon.Warn />} testId="ticket-panel-partial" title={partial.saved.length ? t("panel.partial.title") : t("panel.partial.none")}>
              <span className="block" data-saved={partial.saved.join("|")}>
                {partial.saved.length > 0 && (
                  <>
                    <b className="text-[color:var(--color-ink)]">{t("panel.partial.saved")}</b> {partial.saved.join(" · ")}
                    <br />
                  </>
                )}
                <b className="text-[color:var(--color-danger)]">{t("panel.partial.unsaved")}</b> <span data-testid="ticket-panel-unsaved">{partial.unsaved.join(" · ")}</span>
                <br />
                {t("panel.partial.hint")}
              </span>
            </Note>
          )}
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

const PCOLS = "@sm:grid-cols-[minmax(0,1fr)_4.75rem_2.75rem_2.75rem_2.75rem]";

/** ตัวเลขในแถวแผง (แผงแคบ = มีป้ายนำ · กว้าง = คอลัมน์ชิดขวา) */
function Num({ label, v }: { label: string; v: string }) {
  return (
    <span className="text-xs text-[color:var(--color-muted)] @sm:text-right @sm:text-sm @sm:text-[color:var(--color-ink)]">
      <span className="@sm:hidden">{label} · </span>
      <span className="tabular-nums text-[color:var(--color-ink)]">{v}</span>
    </span>
  );
}
