"use client";
// ─────────────────────────────────────────────────────────────
// components/ticket/CreateEventDialog.tsx — B1 #2 กล่องสร้างอีเวนต์ (แบบรอบเวลา · b1a) + #3 แบบไม่ระบุวัน (b1b)
//   ส่ง createEventAs ครั้งเดียว (อีเวนต์ + รอบแรก/ช่วงแรก + ประเภท · ทั้งหมดหรือไม่ทำ) ผ่าน createEventAction
//   โหมดไม่ระบุวัน: สวิตช์ปิด (loadTicketListVM.openDatedEnabled = false) ⇒ ตัวเลือกปิด "ยังปิดอยู่" + ลิงก์ค่าตั้ง (ไม่มีทางส่ง OPEN_DATED)
//   สวิตช์เปิด ⇒ เลือกได้ · ช่วงแรก = วันแรก 00:00 ไทย ถึง 00:00 ไทยของวันถัดจากวันสุดท้าย (ปลายเปิด · endAt บังคับ) · คำเตือน ⚖️ OQ261
// ─────────────────────────────────────────────────────────────
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { createEventAction } from "@/lib/modules/ticket/actions";
import { ErrorNotice } from "./ErrorNotice";
import { addDays, fromLocalInput, intOrNull, isFail, satangOfInput, thMidnightIso, type Fail, type ListVM, callSafe } from "./fmt";
import { BTN_GHOST, BTN_PRIMARY, Field, INPUT, Icon, LINK, LawNote, Modal } from "./ui";

type Row = { key: number; name: string; sub: string; price: string; quota: string; fixed?: boolean };

export default function CreateEventDialog({ unitSlug, defaults, odEnabled = false, testId = "ticket-create-open" }: { unitSlug: string; defaults: ListVM["defaultTypesFromK3"]; odEnabled?: boolean; testId?: string }) {
  const t = useTranslations("ticket");
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" data-testid={testId} className={BTN_PRIMARY} onClick={() => setOpen(true)}>
        <Icon.Plus />
        {t("list.create")}
      </button>
      {open && <Dialog unitSlug={unitSlug} defaults={defaults} odEnabled={odEnabled} onClose={() => setOpen(false)} />}
    </>
  );
}

function Dialog({ unitSlug, defaults, odEnabled, onClose }: { unitSlug: string; defaults: ListVM["defaultTypesFromK3"]; odEnabled: boolean; onClose: () => void }) {
  const t = useTranslations("ticket");
  const router = useRouter();
  const [pending, start] = useTransition();
  const ageOf = (a: number | null, b: number | null) =>
    a !== null && b !== null ? t("create.ageRange", { from: a, to: b }) : a !== null ? t("create.ageFrom", { from: a }) : b !== null ? t("create.ageTo", { to: b }) : "";
  const [rows, setRows] = useState<Row[]>(() => defaults.map((d, i) => ({ key: i, name: d.labelTh || d.code, sub: ageOf(d.ageFrom, d.ageTo), price: "", quota: "", fixed: true })));
  const [name, setName] = useState("");
  const [venue, setVenue] = useState("");
  const [nameEn, setNameEn] = useState("");
  const [startAt, setStartAt] = useState("");
  const [endAt, setEndAt] = useState("");
  const [mode, setMode] = useState<"SESSION" | "OPEN_DATED">("SESSION");
  const [odFrom, setOdFrom] = useState("");
  const [odTo, setOdTo] = useState("");
  const od = odEnabled && mode === "OPEN_DATED";
  const [err, setErr] = useState<Fail | null>(null);
  const [local, setLocal] = useState<string | null>(null);
  const [bad, setBad] = useState<Set<string>>(new Set());

  const setRow = (k: number, patch: Partial<Row>) => setRows((rs) => rs.map((r) => (r.key === k ? { ...r, ...patch } : r)));
  const submit = () => {
    setErr(null);
    setLocal(null);
    const badSet = new Set<string>();
    if (!name.trim()) badSet.add("name");
    // แบบไม่ระบุวัน: ช่วงแรก [วันแรก 00:00 ไทย, วันถัดจากวันสุดท้าย 00:00 ไทย) — วันสุดท้ายนับรวม
    const s = od ? thMidnightIso(odFrom) : fromLocalInput(startAt);
    if (!s) badSet.add("start");
    const e = od ? (odTo ? thMidnightIso(addDays(odTo, 1)) : null) : endAt ? fromLocalInput(endAt) : null;
    if (od ? !e : endAt && !e) badSet.add("end");
    const types = rows.map((r, i) => {
      const price = satangOfInput(r.price);
      const quota = intOrNull(r.quota);
      if (!r.name.trim()) badSet.add(`name:${r.key}`);
      if (price === null) badSet.add(`price:${r.key}`);
      if (quota === null || Number.isNaN(quota)) badSet.add(`quota:${r.key}`);
      return { name: r.name.trim(), priceSatang: price ?? 0, quota: quota ?? 0, sortOrder: i + 1 };
    });
    setBad(badSet);
    if (badSet.has("name")) return setLocal(t("create.needName"));
    if (od && (badSet.has("start") || badSet.has("end"))) return setLocal(t("create.needOdDates"));
    if (badSet.has("start")) return setLocal(t("create.needStart"));
    if (badSet.size) return setLocal(t("err.VALIDATION.title"));
    start(async () => {
      const r = await callSafe(() => createEventAction(unitSlug, {
        name: name.trim(),
        ...(nameEn.trim() ? { nameEn: nameEn.trim() } : {}),
        ...(venue.trim() ? { venue: venue.trim() } : {}),
        saleMode: od ? "OPEN_DATED" : "SESSION",
        startAt: s,
        ...(e ? { endAt: e } : {}),
        ...(types.length ? { types } : {}),
      }));
      if (isFail(r)) return setErr(r);
      onClose();
      router.push(`/app/u/${unitSlug}/ticket/event/${r.eventId}`);
    });
  };
  const cell = (k: string) => `${INPUT} w-20 px-2 text-center font-semibold ${bad.has(k) ? "border-[color:var(--color-danger)]" : ""}`;

  return (
    <Modal
      title={t("create.title")}
      onClose={onClose}
      testId="ticket-create-dialog"
      wide
      footer={
        <>
          <span className="mr-auto text-xs text-[color:var(--color-muted)]">{t("create.footer")}</span>
          <button type="button" className={BTN_GHOST} onClick={onClose}>
            {t("common.cancel")}
          </button>
          <button type="button" data-testid="ticket-create-submit" className={BTN_PRIMARY} disabled={pending} onClick={submit}>
            {pending ? t("common.saving") : t("create.submit")}
          </button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <Field label={t("create.name")}>
          <input data-testid="ticket-create-name" className={`${INPUT} ${bad.has("name") ? "border-[color:var(--color-danger)]" : ""}`} value={name} onChange={(e) => setName(e.target.value)} maxLength={200} />
        </Field>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label={t("create.venue")} hint={t("common.optional")}>
            <input data-testid="ticket-create-venue" className={INPUT} value={venue} onChange={(e) => setVenue(e.target.value)} maxLength={200} />
          </Field>
          <Field label={t("create.nameEn")} hint={t("common.optional")}>
            <input data-testid="ticket-create-nameEn" className={INPUT} value={nameEn} onChange={(e) => setNameEn(e.target.value)} maxLength={200} />
          </Field>
        </div>
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1.5 text-sm font-semibold">
            {t("create.mode")} <span className="ml-1 text-xs font-normal text-[color:var(--color-muted)]">{t("create.modeLocked")}</span>
          </legend>
          <label data-testid="ticket-create-mode-SESSION" className={`flex cursor-pointer gap-3 rounded-xl p-4 ${!od ? "border-2 border-[color:var(--color-ink)]" : "border"}`}>
            <input type="radio" name="mode" checked={!od} onChange={() => setMode("SESSION")} className="mt-0.5 h-5 w-5 shrink-0 accent-[color:var(--color-ink)]" />
            <span>
              <b className="block text-sm">{t("create.sessionTitle")}</b>
              <span className="text-xs text-[color:var(--color-muted)]">{t("create.sessionDesc")}</span>
            </span>
          </label>
          {odEnabled ? (
            <label data-testid="ticket-create-mode-OPEN_DATED" className={`flex cursor-pointer gap-3 rounded-xl p-4 ${od ? "border-2 border-[color:var(--color-ink)]" : "border"}`}>
              <input type="radio" name="mode" checked={od} onChange={() => setMode("OPEN_DATED")} className="mt-0.5 h-5 w-5 shrink-0 accent-[color:var(--color-ink)]" />
              <span>
                <b className="block text-sm">{t("create.odTitle")}</b>
                <span className="text-xs text-[color:var(--color-muted)]">{t("create.odDesc")}</span>
              </span>
            </label>
          ) : (
            <div data-testid="ticket-create-mode-OPEN_DATED" aria-disabled="true" className="flex cursor-not-allowed gap-3 rounded-xl border bg-[color:var(--color-surface-2)] p-4">
              <input type="radio" name="mode" disabled aria-label={t("create.odTitle")} className="mt-0.5 h-5 w-5 shrink-0" />
              <span>
                <b className="block text-sm text-[color:var(--color-muted)]">{t("create.odTitle")}</b>
                <span className="text-xs text-[color:var(--color-muted)]">
                  {t("create.openDatedOff")} ·{" "}
                  <Link href={`/app/u/${unitSlug}/ticket/settings#sec-sell`} data-testid="ticket-create-od-settings" className="cursor-pointer font-semibold text-[color:var(--color-accent)] hover:underline">
                    {t("create.goSettings")}
                  </Link>
                </span>
              </span>
            </div>
          )}
        </fieldset>
        {od ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label={t("create.odFirstStart")}>
              <input data-testid="ticket-create-od-from" type="date" className={`${INPUT} ${bad.has("start") ? "border-[color:var(--color-danger)]" : ""}`} value={odFrom} onChange={(e) => setOdFrom(e.target.value)} />
            </Field>
            <Field label={t("create.odFirstEnd")} hint={t("create.odEndHint")}>
              <input data-testid="ticket-create-od-to" type="date" className={`${INPUT} ${bad.has("end") ? "border-[color:var(--color-danger)]" : ""}`} value={odTo} onChange={(e) => setOdTo(e.target.value)} />
            </Field>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label={t("create.firstStart")}>
              <input data-testid="ticket-create-start" type="datetime-local" className={`${INPUT} ${bad.has("start") ? "border-[color:var(--color-danger)]" : ""}`} value={startAt} onChange={(e) => setStartAt(e.target.value)} />
            </Field>
            <Field label={t("create.firstEnd")} hint={t("common.optional")}>
              <input data-testid="ticket-create-end" type="datetime-local" className={INPUT} value={endAt} onChange={(e) => setEndAt(e.target.value)} />
            </Field>
          </div>
        )}
        <div className="rounded-xl border">
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 pt-4">
            <b className="text-sm">
              {t("create.types")} <span className="ml-1 rounded border px-1.5 py-0.5 text-[11px] font-normal text-[color:var(--color-muted)]">{t("create.typesBadge")}</span>
            </b>
            <button type="button" className={LINK} data-testid="ticket-create-addtype" onClick={() => setRows((rs) => [...rs, { key: Date.now(), name: "", sub: "", price: "", quota: "" }])}>
              {t("create.addType")}
            </button>
          </div>
          <p className="px-4 pb-3 pt-1 text-xs text-[color:var(--color-muted)]">{t("create.typesFromSettings")}</p>
          <div className="divide-y border-t">
            <div className="hidden grid-cols-[1fr_7rem_7rem_4rem] gap-3 bg-[color:var(--color-surface-2)] px-4 py-2 text-xs font-semibold text-[color:var(--color-muted)] sm:grid">
              <span>{t("create.typeCol")}</span>
              <span>{t("create.priceCol")}</span>
              <span>{od ? t("create.quotaColOd") : t("create.quotaCol")}</span>
              <span />
            </div>
            {rows.map((r) => (
              <div key={r.key} data-testid="ticket-create-type" className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-2 px-4 py-3 sm:grid-cols-[1fr_7rem_7rem_4rem]">
                <div className="col-span-2 min-w-0 sm:col-span-1">
                  {r.fixed ? (
                    <b data-testid="ticket-create-type-name" className="block text-sm [overflow-wrap:anywhere]">{r.name}</b>
                  ) : (
                    <input aria-label={t("create.newType")} data-testid="ticket-create-type-name" className={`${INPUT} font-semibold ${bad.has(`name:${r.key}`) ? "border-[color:var(--color-danger)]" : ""}`} value={r.name} placeholder={t("create.newType")} onChange={(e) => setRow(r.key, { name: e.target.value })} />
                  )}
                  {r.sub && <span className="mt-0.5 block text-xs text-[color:var(--color-muted)]">{r.sub}</span>}
                </div>
                <label className="flex items-center gap-2 text-xs text-[color:var(--color-muted)] sm:block">
                  <span className="sm:hidden">{t("create.priceCol")}</span>
                  <input data-testid="ticket-create-type-price" inputMode="decimal" aria-label={t("create.priceCol")} className={cell(`price:${r.key}`)} value={r.price} onChange={(e) => setRow(r.key, { price: e.target.value })} />
                </label>
                <label className="flex items-center gap-2 text-xs text-[color:var(--color-muted)] sm:block">
                  <span className="sm:hidden">{od ? t("create.quotaColOd") : t("create.quotaCol")}</span>
                  <input data-testid="ticket-create-type-quota" inputMode="numeric" aria-label={od ? t("create.quotaColOd") : t("create.quotaCol")} className={cell(`quota:${r.key}`)} value={r.quota} onChange={(e) => setRow(r.key, { quota: e.target.value })} />
                </label>
                <button type="button" className={`${LINK} justify-self-end`} onClick={() => setRows((rs) => rs.filter((x) => x.key !== r.key))}>
                  {t("create.remove")}
                </button>
              </div>
            ))}
          </div>
        </div>
        {od && <LawNote text={t("law.create")} title={t("law.title")} testId="ticket-create-law" />}
        {local && <p className="text-sm font-semibold text-[color:var(--color-danger)]">{local}</p>}
        <ErrorNotice error={err} />
      </div>
    </Modal>
  );
}
