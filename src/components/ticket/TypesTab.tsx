"use client";
// ─────────────────────────────────────────────────────────────
// components/ticket/TypesTab.tsx — B4 แท็บประเภทตั๋ว (ภาพ 26-ticket-shop-types #1 #2 · แบบรอบเวลา)
//   อ่าน vm.types (ขายรวมทุกรอบ = soldAllSessions) · previewTypeDefaultQuota (D8 · ไม่เขียน)
//   เขียน: addTicketTypeAs · updateTicketTypeAs (ไม่ส่ง quota · ปิดขาย ⇒ ticket.type.delete) · setTypeDefaultQuota (NONE | FUTURE_OPEN)
// ─────────────────────────────────────────────────────────────
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { addTypeAction, previewTypeDefaultQuotaAction, removeTypeAction, setTypeDefaultQuotaAction, updateTypeAction } from "@/lib/modules/ticket/actions";
import { ErrorNotice } from "./ErrorNotice";
import { addDays, baht, bahtInput, dayLabel, hm, intOrNull, isFail, n0, satangOfInput, ymdOf, type EventVM, type Fail, type TypeRow, useCal, callSafe } from "./fmt";
import { BTN_GHOST, BTN_PRIMARY, Field, INPUT, Icon, LINK, Modal, Note, ReadonlyBar } from "./ui";

export type TypePerms = { canTypeDelete: boolean };

export default function TypesTab({ unitSlug, vm, tp }: { unitSlug: string; vm: EventVM; tp: TypePerms }) {
  const t = useTranslations("ticket");
  const locale = useLocale();
  const cal = useCal();
  const router = useRouter();
  const [dlg, setDlg] = useState<{ kind: "add" } | { kind: "edit"; type: TypeRow } | { kind: "quota"; type: TypeRow } | { kind: "off"; type: TypeRow } | null>(null);
  const [err, setErr] = useState<Fail | null>(null);
  const [pending, start] = useTransition();
  const evClosed = vm.event.status === "CANCELLED" || vm.event.status === "ENDED";
  const canTypes = vm.perms.canTypes && !evClosed;
  const canQuota = vm.perms.canQuota && !evClosed;
  const nameOf = (x: TypeRow) => (locale === "en" && x.nameEn ? x.nameEn : x.name);
  const toggleOn = (x: TypeRow) =>
    start(async () => {
      setErr(null);
      const r = await callSafe(() => updateTypeAction(unitSlug, { ticketTypeId: x.id, active: true }));
      if (isFail(r)) return setErr(r);
      router.refresh();
    });
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <p className="text-xs text-[color:var(--color-muted)]">{t("types.intro")}</p>
      {!canTypes && !canQuota && <ReadonlyBar>{t("panel.readonly")}</ReadonlyBar>}
      <ErrorNotice error={err} />
      <section className="@container min-w-0 overflow-hidden rounded-xl border bg-[color:var(--color-surface)]" data-testid="ticket-types">
        <div className="flex items-center justify-between gap-2 px-5 py-4">
          <b>{t("types.title")}</b>
          {canTypes && (
            <button type="button" data-testid="ticket-type-add" className={`${BTN_GHOST} px-3`} onClick={() => setDlg({ kind: "add" })}>
              <Icon.Plus />
              {t("types.add")}
            </button>
          )}
        </div>
        <div className={`hidden gap-3 bg-[color:var(--color-surface-2)] px-5 py-2.5 text-xs font-semibold text-[color:var(--color-muted)] @3xl:grid ${COLS}`}>
          <span>{t("types.order")}</span>
          <span>{t("types.nameCol")}</span>
          <span className="text-right">{t("types.price")}</span>
          <span>{t("types.defaultQuota")}</span>
          <span className="text-right">{t("types.soldAll")}</span>
          <span>{t("types.sale")}</span>
          <span />
        </div>
        {vm.types.length === 0 && <p className="px-5 py-8 text-center text-sm text-[color:var(--color-muted)]">{t("types.empty")}</p>}
        {vm.types.map((x, i) => (
          <div key={x.id} data-testid="ticket-type-row" data-type={x.id} data-active={x.active ? "1" : "0"} data-quota={x.quota} data-sold={x.soldAllSessions} className={`grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 border-t px-5 py-3.5 text-sm  ${COLS}`}>
            <span className="hidden text-[color:var(--color-muted)] @3xl:block">{i + 1}</span>
            <div className="min-w-0">
              <b className={`block [overflow-wrap:anywhere] ${x.active ? "" : "text-[color:var(--color-muted)]"}`}>{x.name}</b>
              <span className="block text-xs text-[color:var(--color-muted)] [overflow-wrap:anywhere]">{[x.nameEn, x.description].filter(Boolean).join(" · ")}</span>
            </div>
            <span className="text-right tabular-nums">{baht(x.priceSatang)}</span>
            <span className="flex items-center gap-2">
              <span className="text-xs text-[color:var(--color-muted)] @3xl:hidden">{t("types.defaultQuota")}</span>
              <button type="button" data-testid="ticket-type-quota" disabled={!canQuota} onClick={() => setDlg({ kind: "quota", type: x })} className="min-w-10 rounded-lg border px-2.5 py-1 text-center text-sm font-semibold tabular-nums disabled:cursor-default disabled:font-normal disabled:text-[color:var(--color-muted)]">
                {n0(x.quota, locale)}
              </button>
            </span>
            <span className="text-right tabular-nums">
              <span className="mr-2 text-xs text-[color:var(--color-muted)] @3xl:hidden">{t("types.soldAll")}</span>
              {n0(x.soldAllSessions, locale)}
            </span>
            <span className="flex items-center gap-2">
              <button
                type="button"
                role="switch"
                aria-checked={x.active}
                data-testid="ticket-type-toggle"
                disabled={pending || !canTypes || (x.active && !tp.canTypeDelete)}
                onClick={() => (x.active ? setDlg({ kind: "off", type: x }) : toggleOn(x))}
                className={`relative h-6 w-10 shrink-0 rounded-full transition-colors disabled:opacity-50 ${x.active ? "bg-[color:var(--color-ink)]" : "bg-[color:var(--color-line)]"}`}
              >
                <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-[color:var(--color-surface)] shadow transition-all ${x.active ? "left-[1.125rem]" : "left-0.5"}`} />
              </button>
              <span className="text-xs">{x.active ? t("types.on") : t("types.off")}</span>
            </span>
            <span className="text-right">
              {canTypes && (
                <button type="button" data-testid="ticket-type-edit" className={LINK} onClick={() => setDlg({ kind: "edit", type: x })}>
                  {t("types.edit")}
                </button>
              )}
            </span>
          </div>
        ))}
      </section>
      {dlg?.kind === "add" && <TypeDialog unitSlug={unitSlug} vm={vm} onClose={() => setDlg(null)} />}
      {dlg?.kind === "edit" && <TypeDialog unitSlug={unitSlug} vm={vm} type={dlg.type} onClose={() => setDlg(null)} />}
      {dlg?.kind === "quota" && <QuotaDialog unitSlug={unitSlug} vm={vm} type={dlg.type} name={nameOf(dlg.type)} onClose={() => setDlg(null)} />}
      {dlg?.kind === "off" && (
        <Modal
          title={t("types.deactivateTitle", { name: nameOf(dlg.type) })}
          onClose={() => setDlg(null)}
          testId="ticket-confirm"
          footer={
            <>
              <button type="button" className={BTN_GHOST} onClick={() => setDlg(null)}>
                {t("common.cancel")}
              </button>
              <button
                type="button"
                data-testid="ticket-confirm-ok"
                disabled={pending}
                className={BTN_PRIMARY}
                onClick={() =>
                  start(async () => {
                    setErr(null);
                    const r = await callSafe(() => removeTypeAction(unitSlug, { ticketTypeId: dlg.type.id }));
                    setDlg(null);
                    if (isFail(r)) return setErr(r);
                    router.refresh();
                  })
                }
              >
                {pending ? t("common.working") : t("common.confirm")}
              </button>
            </>
          }
        >
          <p className="text-sm text-[color:var(--color-muted)]">{t("types.deactivateText")}</p>
        </Modal>
      )}
    </div>
  );
}

const COLS = "@3xl:grid-cols-[3rem_minmax(0,1fr)_6.5rem_10rem_7rem_6rem_3rem]";

function TypeDialog({ unitSlug, vm, type, onClose }: { unitSlug: string; vm: EventVM; type?: TypeRow; onClose: () => void }) {
  const t = useTranslations("ticket");
  const router = useRouter();
  const [pending, start] = useTransition();
  const [name, setName] = useState(type?.name ?? "");
  const [nameEn, setNameEn] = useState(type?.nameEn ?? "");
  const [description, setDescription] = useState(type?.description ?? "");
  const [price, setPrice] = useState(type ? bahtInput(type.priceSatang) : "");
  const [quota, setQuota] = useState("");
  const [sortOrder, setSortOrder] = useState(type ? String(type.sortOrder) : String(vm.types.length + 1));
  const [err, setErr] = useState<Fail | null>(null);
  const priceS = satangOfInput(price);
  const quotaN = intOrNull(quota);
  const sortN = Number.parseInt(sortOrder, 10);
  const valid = !!name.trim() && priceS !== null && Number.isFinite(sortN) && (type ? true : quotaN !== null && !Number.isNaN(quotaN));
  const save = () =>
    start(async () => {
      setErr(null);
      const common = { name: name.trim(), nameEn: nameEn.trim() || undefined, description: description.trim() || undefined, priceSatang: priceS ?? 0, sortOrder: sortN };
      const r = await callSafe(() => (type ? updateTypeAction(unitSlug, { ticketTypeId: type.id, ...common, nameEn: nameEn.trim() || null, description: description.trim() || null }) : addTypeAction(unitSlug, { eventId: vm.event.id, ...common, quota: quotaN ?? 0 })));
      if (isFail(r)) return setErr(r);
      onClose();
      router.refresh();
    });
  return (
    <Modal
      title={type ? t("types.editTitle", { name: type.name }) : t("types.addTitle")}
      onClose={onClose}
      testId="ticket-type-dialog"
      footer={
        <>
          <button type="button" className={BTN_GHOST} onClick={onClose}>
            {t("common.cancel")}
          </button>
          <button type="button" data-testid="ticket-type-save" disabled={!valid || pending} className={BTN_PRIMARY} onClick={save}>
            {pending ? t("common.saving") : t("common.save")}
          </button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label={t("types.name")}>
            <input data-testid="ticket-type-name" className={INPUT} value={name} onChange={(e) => setName(e.target.value)} maxLength={120} />
          </Field>
          <Field label={t("types.nameEn")} hint={t("common.optional")}>
            <input data-testid="ticket-type-nameEn" className={INPUT} value={nameEn} onChange={(e) => setNameEn(e.target.value)} maxLength={120} />
          </Field>
        </div>
        <Field label={t("types.description")} hint={t("common.optional")}>
          <input className={INPUT} value={description} onChange={(e) => setDescription(e.target.value)} maxLength={2000} />
        </Field>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Field label={t("types.priceBaht")}>
            <input data-testid="ticket-type-price" inputMode="decimal" className={INPUT} value={price} onChange={(e) => setPrice(e.target.value)} />
          </Field>
          {!type && (
            <Field label={t("types.quota")}>
              <input data-testid="ticket-type-quota-input" inputMode="numeric" className={INPUT} value={quota} onChange={(e) => setQuota(e.target.value)} />
            </Field>
          )}
          <Field label={t("types.sortOrder")}>
            <input inputMode="numeric" className={INPUT} value={sortOrder} onChange={(e) => setSortOrder(e.target.value)} />
          </Field>
        </div>
        <ErrorNotice error={err} />
      </div>
    </Modal>
  );
}

type Preview = { futureOpen: number; fail: { sessionId: string; startsAt: string; sold: number; held: number }[]; failTotal: number; tooMany: boolean };

function QuotaDialog({ unitSlug, vm, type, name, onClose }: { unitSlug: string; vm: EventVM; type: TypeRow; name: string; onClose: () => void }) {
  const t = useTranslations("ticket");
  const locale = useLocale();
  const cal = useCal();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [quota, setQuota] = useState(String(type.quota));
  const [apply, setApply] = useState<"NONE" | "FUTURE_OPEN">("NONE");
  const [pv, setPv] = useState<Preview | null>(null);
  const [pvLoading, setPvLoading] = useState(false);
  const [err, setErr] = useState<Fail | null>(null);
  const q = intOrNull(quota);
  const qOk = q !== null && !Number.isNaN(q);
  useEffect(() => {
    if (apply !== "FUTURE_OPEN" || !qOk) return setPv(null);
    let live = true;
    setPvLoading(true);
    const h = setTimeout(async () => {
      const r = await callSafe(() => previewTypeDefaultQuotaAction(unitSlug, { ticketTypeId: type.id, quota: q }));
      if (!live) return;
      setPvLoading(false);
      if (isFail(r)) return setErr(r);
      setPv(r as unknown as Preview);
    }, 300);
    return () => {
      live = false;
      clearTimeout(h);
    };
  }, [apply, q, qOk, type.id, unitSlug]);
  const blocked = apply === "FUTURE_OPEN" && (!pv || pv.tooMany || pv.failTotal > 0);
  const save = () =>
    start(async () => {
      setErr(null);
      const r = await callSafe(() => setTypeDefaultQuotaAction(unitSlug, { ticketTypeId: type.id, quota: q, applyTo: apply }));
      if (isFail(r)) return setErr(r);
      onClose();
      router.refresh();
    });
  const typeLabel = name;
  return (
    <Modal
      title={t("types.quotaTitle", { name, from: type.quota, to: qOk ? (q as number) : type.quota })}
      onClose={onClose}
      testId="ticket-quota-dialog"
      footer={
        <>
          <button type="button" className={BTN_GHOST} onClick={onClose}>
            {t("common.cancel")}
          </button>
          <button type="button" data-testid="ticket-quota-save" disabled={!qOk || blocked || pending || (apply === "FUTURE_OPEN" && pvLoading)} className={BTN_PRIMARY} onClick={save}>
            {pending ? t("common.saving") : t("common.save")}
          </button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <Field label={t("types.newQuota")}>
          <input data-testid="ticket-quota-input" inputMode="numeric" className={`${INPUT} w-32`} value={quota} onChange={(e) => setQuota(e.target.value)} />
        </Field>
        {(["NONE", "FUTURE_OPEN"] as const).map((k) => (
          <label key={k} data-testid={`ticket-quota-apply-${k}`} className={`flex cursor-pointer gap-3 rounded-xl p-4 ${apply === k ? "border-2 border-[color:var(--color-ink)]" : "border"}`}>
            <input type="radio" name="apply" checked={apply === k} onChange={() => setApply(k)} className="mt-1 accent-[color:var(--color-ink)]" />
            <span className="min-w-0">
              <b className="block text-sm">{k === "NONE" ? t("types.applyNone") : t("types.applyFuture")}</b>
              <span className="text-xs text-[color:var(--color-muted)]" data-testid={k === "FUTURE_OPEN" ? "ticket-quota-preview" : undefined} data-n={k === "FUTURE_OPEN" && pv ? pv.futureOpen : undefined} data-fail={k === "FUTURE_OPEN" && pv ? pv.failTotal : undefined}>
                {k === "NONE" ? (
                  t("types.applyNoneHint")
                ) : apply !== "FUTURE_OPEN" ? null : pvLoading || !pv ? (
                  t("types.previewLoading")
                ) : (
                  <>
                    {t("types.previewLine", { n: pv.futureOpen, ok: Math.max(0, pv.futureOpen - pv.failTotal) })}
                    {pv.failTotal > 0 && (
                      <>
                        {" · "}
                        <b className="text-[color:var(--color-danger)]">{t("types.previewFail", { m: pv.failTotal })}</b> {t("types.previewFailHint")}
                      </>
                    )}
                  </>
                )}
              </span>
            </span>
          </label>
        ))}
        {apply === "FUTURE_OPEN" && pv && pv.fail.length > 0 && (
          <div className="rounded-xl border p-4" data-testid="ticket-quota-fails">
            <b className="text-sm">{t("types.failTitle", { n: pv.failTotal })}</b>
            <ul className="mt-2 divide-y">
              {pv.fail.map((x) => (
                <li key={x.sessionId} className="flex items-start justify-between gap-3 py-2.5 text-sm">
                  <span className="flex min-w-0 gap-2">
                    <Icon.X />
                    <span className="min-w-0">
                      <b className="block">{`${dayLabel(ymdOf(x.startsAt), cal)} ${hm(x.startsAt)}`}</b>
                      <span className="text-xs text-[color:var(--color-muted)]">{t("types.failRow", { name: typeLabel, sold: x.sold, held: x.held, quota: q ?? 0 })}</span>
                    </span>
                  </span>
                  <Link className={`${LINK} shrink-0 text-xs`} href={`/app/u/${unitSlug}/ticket/event/${vm.event.id}?tab=sessions&from=${ymdOf(x.startsAt)}&to=${addDays(ymdOf(x.startsAt), 13)}&session=${x.sessionId}`}>
                    {t("types.openSession")}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}
        {apply === "FUTURE_OPEN" && pv && pv.tooMany && <Note tone="danger" icon={<Icon.Warn />} testId="ticket-quota-block" title={t("types.blockTitle")}>{t("types.tooMany", { n: pv.futureOpen })}</Note>}
        {apply === "FUTURE_OPEN" && pv && !pv.tooMany && pv.failTotal > 0 && (
          <Note tone="danger" icon={<Icon.Warn />} testId="ticket-quota-block" title={t("types.blockTitle")}>
            {t("types.blockText", { n: pv.futureOpen, m: pv.failTotal })}
          </Note>
        )}
        <ErrorNotice error={err} />
      </div>
    </Modal>
  );
}
