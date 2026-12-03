"use client";
// TRIPS T1.9b ▸ ขั้น 2 สินค้าแรก (ภาพ 14ข-2 ข0–ข5 · ค): ฟอร์ม 5 ช่อง → createSetupProductAction (token ของฟอร์ม · M-3) · ทริปค้าง ⇒ ทำต่อด้วย resumeProductId
//   ขาดสิทธิ์ (§3.2) ⇒ ฟอร์มจาง ปุ่มต่อไปปิด ไม่มีปุ่มข้าม (P7) · PART_FAILED ⇒ กล่องสร้างไม่ครบ (ค) · การ์ดประเภท = ลิงก์ไปขั้น 1 (X-14)
import { useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import type { SetupVM } from "@/lib/modules/trips/onboarding-core";
import { createSetupProductAction } from "@/lib/modules/trips/onboarding-actions";
import { permissionLabel } from "@/lib/core/permissions";
import { formatBahtShort } from "./trips-shared";
import { CARD, ErrorLine, INPUT, bahtToSatang, intOrNull, useYmd } from "./ProductsScreenParts";
import { NAV_BTN, NAV_PRIMARY, Notice, SetupNav, SetupPartial, hhmmOf, useSetupErrText, ymdIn, type SetupOut } from "./SetupParts";
import { SETUP_TYPES, TypeCards } from "./SetupStepType";
import { NextStepCards, PhotoImportRows } from "./SetupStepPay";
import type { SetupToken } from "./SetupWizard";

const LBL = "flex min-w-0 flex-col gap-1 text-sm";
const SEG = (on: boolean) => `inline-flex min-h-11 items-center rounded-lg px-3 text-sm ${on ? "border-2 border-[color:var(--color-ink)] font-bold" : "border border-[color:var(--color-line)]"}`;

export default function SetupStepProduct({ vm, base, unitSlug, defaults, token }: { vm: SetupVM; base: string; unitSlug: string; defaults: ReactNode; token: SetupToken }) {
  const t = useTranslations("trips");
  const ymd = useYmd();
  const errText = useSetupErrText();
  const [f, setF] = useState({ title: "", adult: "", child: "", capacity: "", start: "", end: "", rule: "DAILY", days: [] as number[], from: ymdIn(vm.today, 1) });
  const [childEdited, setChildEdited] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [part, setPart] = useState<{ out: SetupOut; resume: boolean } | null>(null);
  const [created, setCreated] = useState<{ n: number; id: string } | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const set = (k: keyof typeof f, v: string | number[]) => setF((x) => ({ ...x, [k]: v }));
  const editChild = (v: string) => {
    setChildEdited(true);
    set("child", v);
  };
  const missingPerms = [vm.actor.can.product ? "" : "trips.product.edit", vm.actor.can.price ? "" : "trips.price.edit", vm.actor.can.departure ? "" : "trips.departure.edit"].filter(Boolean);
  const blocked = missingPerms.length > 0;
  const liveaboard = vm.template?.key === "LIVEABOARD";
  const fp = vm.firstProduct;
  const pending = !created && fp && fp.status === "DRAFT" && fp.missing.length > 0 && vm.steps[1]?.state !== "DONE" ? fp : null;
  const hasProducts = !created && vm.steps[1]?.state === "DONE";
  const showForm = !!created || formOpen || (!pending && !hasProducts && !liveaboard);
  const adultS = bahtToSatang(f.adult);
  const derived = !childEdited && vm.childPct !== null && adultS !== null ? formatBahtShort(Math.round((adultS * vm.childPct) / 100)) : "";
  const tk = vm.template?.key ?? "DIVE_SHOP";
  // มติรอบ 8 V5: การ์ดทำต่อถามเฉพาะที่ขาด — มีตัวเลือก + กฎรอบแล้ว ⇒ ไม่มีช่องรอบ (บริการใช้ของเดิม) · V6: ไม่มีชื่อไทย ⇒ ช่องชื่อ
  const schedNeeded = !pending || pending.missing.includes("OPTION") || pending.missing.includes("SCHEDULE");

  const submit = async (resume: boolean) => {
    if (busy || blocked) return;
    const st = hhmmOf(f.start), en = hhmmOf(f.end), cap = intOrNull(f.capacity);
    const child = childEdited && !(resume && pending && !pending.missing.includes("PRICE")) ? bahtToSatang(f.child) : null; // W1: ทริปมีราคาแล้ว ⇒ ไม่ส่งราคาเด็ก
    const price = resume && pending && !pending.missing.includes("PRICE") ? undefined : adultS; // T3: ทำต่อ + มีราคาฐานแล้ว ⇒ ไม่ส่งราคา (บริการคงราคาเดิม)
    const sendSched = !(resume && pending) || schedNeeded;
    const title = resume && pending?.titleTh ? pending.titleTh : f.title.trim();
    const ok = title && (price === undefined ? resume : price) && (price === undefined || (childEdited ? child !== null : vm.childPct !== null)) && (!sendSched || (cap && cap <= 999 && st && en && (f.rule === "DAILY" || f.days.length)));
    if (!ok) return setErr(errText({ ok: false, code: "INVALID_INPUT" }));
    if (sendSched && vm.minPax !== null && cap !== null && cap < vm.minPax) return setErr(errText({ ok: false, code: "CAPACITY_BELOW_MIN", details: { minPax: vm.minPax } }));
    setBusy(true);
    setErr(null);
    try {
      const who = resume && pending ? { resumeProductId: pending.id, titleTh: title } : { clientToken: token.get(), titleTh: title };
      const rule = f.rule === "DAILY" ? { kind: "DAILY" } : { kind: "WEEKLY", weekdays: [...f.days].sort() };
      const sched = sendSched ? { capacity: cap, startHhmm: st, endHhmm: en, rule, dateFrom: f.from } : {};
      const r = (await createSetupProductAction(unitSlug, { ...who, adultPriceSatang: price, childPriceSatang: child, ...sched })) as SetupOut & { productId?: string; departuresCreated?: number; complete?: boolean };
      if (r.ok) {
        if (r.complete) token.clear();
        setPart(null);
        setCreated({ n: r.departuresCreated ?? 0, id: String(r.productId) });
      } else if (r.code === "PART_FAILED") setPart({ out: r, resume });
      else setErr(errText(r));
    } catch {
      setErr(errText({ ok: false, code: "BUSY" }));
    } finally {
      setBusy(false);
    }
  };

  const schedFields = (
    <>
      <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2">
        <label data-testid="trips-setup-f-capacity" className={LBL}>
          {t("setup.f.capacity")}
          <input className={INPUT} inputMode="numeric" value={f.capacity} onChange={(e) => set("capacity", e.target.value)} />
        </label>
        <fieldset className="flex min-w-0 flex-col gap-1 text-sm">
          <legend className="pb-1">{t("setup.f.time")}</legend>
          <div className="flex min-w-0 items-center gap-2">
            <label data-testid="trips-setup-f-start" className="min-w-0 flex-1">
              <input className={INPUT} aria-label={t("setup.f.start")} placeholder="08:00" value={f.start} onChange={(e) => set("start", e.target.value)} />
            </label>
            –
            <label data-testid="trips-setup-f-end" className="min-w-0 flex-1">
              <input className={INPUT} aria-label={t("setup.f.end")} placeholder="16:30" value={f.end} onChange={(e) => set("end", e.target.value)} />
            </label>
          </div>
        </fieldset>
      </div>
      <div data-testid="trips-setup-f-rule" role="group" aria-label={t("setup.f.days")} className="flex min-w-0 flex-col gap-2 text-sm">
        {t("setup.f.days")}
        <div className="flex flex-wrap gap-2">
          {(["DAILY", "WEEKLY"] as const).map((k) => (
            <button key={k} type="button" aria-pressed={f.rule === k} className={SEG(f.rule === k)} onClick={() => set("rule", k)}>
              {t(k === "DAILY" ? "setup.f.daily" : "setup.f.weekly")}
            </button>
          ))}
        </div>
        {f.rule === "WEEKLY" ? (
          <div className="flex flex-wrap gap-1">
            {[1, 2, 3, 4, 5, 6, 0].map((d) => (
              <button key={d} type="button" data-testid={`trips-setup-f-weekday-${d}`} aria-pressed={f.days.includes(d)} className={SEG(f.days.includes(d))} onClick={() => set("days", f.days.includes(d) ? f.days.filter((x) => x !== d) : [...f.days, d])}>
                {t(`dates.wd${d}`)}
              </button>
            ))}
          </div>
        ) : null}
      </div>
      <label data-testid="trips-setup-f-from" className={LBL}>
        {t("setup.f.from", { date: ymd(f.from, false) })}
        <input type="date" className={INPUT} value={f.from} min={ymdIn(vm.today, 1)} max={vm.horizonDays !== null ? ymdIn(vm.today, vm.horizonDays) : undefined} onChange={(e) => set("from", e.target.value)} />
        {vm.horizonDays !== null ? <span className="text-[color:var(--color-muted)]">{t("setup.f.horizon", { n: vm.horizonDays })}</span> : null}
      </label>
    </>
  );
  // U2 (มติรอบ 7) + W1 (มติรอบ 9): kept = ทำต่อทริปที่มีราคาฐานแล้ว ⇒ ✓ + ลิงก์หน้าสินค้า · ไม่มีช่องราคาใด ๆ (ผู้ใหญ่/เด็กแก้ในหน้าสินค้า)
  const titleField = (
    <label data-testid="trips-setup-f-title" className={LBL}>
      {t("setup.f.title")}
      <input className={INPUT} maxLength={160} value={f.title} onChange={(e) => set("title", e.target.value)} />
    </label>
  );
  const permNotice = (id?: string) => (
    <Notice testid="trips-setup-missing-perm" id={id} mark="!">
      <strong className="block">{t("setup.missingPerm")}</strong>
      {t("setup.missingPermList", { list: missingPerms.map((k) => permissionLabel(k)).join(" · ") })}
    </Notice>
  );
  const priceFields = (kept: boolean) => (
    <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2">
      <label data-testid="trips-setup-f-adult" data-vat={vm.vatLabel} data-readonly={String(kept)} className={LBL}>
        {t(vm.vatLabel === "INC" ? "setup.f.adultInc" : vm.vatLabel === "EXC" ? "setup.f.adultEx" : "setup.f.adult")}
        {kept ? <a href={`${base}/products?p=${encodeURIComponent(fp?.id ?? "")}`} className="w-fit underline">{`✓ ${t("setup.partial.fix")}`}</a> : null}
        {kept ? null : <input className={INPUT} inputMode="decimal" value={f.adult} onChange={(e) => set("adult", e.target.value)} />}
      </label>
      {kept ? null : (
        <label data-testid="trips-setup-f-child" data-derived={String(!childEdited && vm.childPct !== null)} className={LBL}>
          {t("setup.f.child")}
          <span className="relative flex min-w-0 items-center">
            <input className={INPUT} inputMode="decimal" value={childEdited ? f.child : derived} onChange={(e) => editChild(e.target.value)} />
            {!childEdited && vm.childPct !== null ? <span className="pointer-events-none absolute right-2 rounded-md border border-[color:var(--color-line)] px-1.5 text-sm text-[color:var(--color-muted)]">{t("setup.f.childPct", { pct: vm.childPct })}</span> : null}
          </span>
        </label>
      )}
    </div>
  );
  const nav = (
    <SetupNav className="lg:col-start-1 lg:row-start-3">
      <a data-testid="trips-setup-back" href={`${base}/setup?step=1`} className={NAV_BTN}>
        {t("setup.back")}
      </a>
      {(showForm || (pending && blocked)) && !created ? (
        <button type="button" data-testid="trips-setup-next" className={NAV_PRIMARY} disabled={busy || blocked} onClick={() => void submit(false)}>
          {t("setup.next.3")}
        </button>
      ) : created ? (
        <a data-testid="trips-setup-next" href={`${base}/setup?step=3`} className={NAV_PRIMARY}>
          {t("setup.next.3")}
        </a>
      ) : (
        <a data-testid="trips-setup-skip-step" href={`${base}/setup?step=3`} className={NAV_PRIMARY}>
          {t("setup.skipStep")}
        </a>
      )}
    </SetupNav>
  );
  return (
    <div className="grid min-w-0 grid-cols-1 items-start gap-4 lg:grid-cols-2">
      <TypeCards vm={vm} base={base} mode="link" selected={vm.template?.key ?? null} className="hidden lg:col-span-2 lg:grid" />
      <a href={`${base}/setup?step=1`} className="w-fit rounded-lg border border-[color:var(--color-line)] px-3 py-1 text-sm lg:hidden">
        {(SETUP_TYPES as readonly string[]).includes(tk) ? t(`setup.type.${tk}.label`) : tk} · <u>{t("setup.type.change")}</u>
      </a>
      <div className="flex min-w-0 flex-col gap-4 lg:col-start-1">
        {liveaboard && !showForm ? <Notice>{t("setup.liveaboard.later")}</Notice> : null}
        {pending ? (
          <section data-testid="trips-setup-pending-product" className={`${CARD} border-2 border-[color:var(--color-ink)]`}>
            <h2 className="font-bold">{t("setup.pending", { name: pending.titleTh || pending.slug, list: pending.missing.map((m) => t(`setup.part.${m === "PRICE" ? "PRICE_ADULT" : m === "DEPARTURES" ? "MATERIALIZE" : m}`)).join(" · ") })}</h2>
            {pending.titleTh ? null : titleField}
            {priceFields(!pending.missing.includes("PRICE"))}
            {schedNeeded ? schedFields : null}
            {blocked ? permNotice("trips-setup-resume-why") : null}
            <button type="button" data-testid="trips-setup-resume" aria-describedby={blocked ? "trips-setup-resume-why" : undefined} className={`${NAV_PRIMARY} w-fit`} disabled={busy || blocked || liveaboard} onClick={() => void submit(true)}>
              {t("setup.pendingCta")}
            </button>
          </section>
        ) : null}
        {hasProducts ? (
          <section data-testid="trips-setup-has-products" className={`${CARD} flex-row flex-wrap items-center justify-between`}>
            <h2 className="font-bold">{t("setup.hasProducts", { n: vm.productCount })}</h2>
            <a href={`${base}/products`} className="text-sm underline">{`${t("nav.products")} ›`}</a>
          </section>
        ) : null}
        {!showForm && !liveaboard ? (
          <button type="button" aria-expanded={false} onClick={() => setFormOpen(true)} className={`${CARD} flex-row items-center justify-between font-bold`}>
            {t("setup.addNew")} <span aria-hidden>▾</span>
          </button>
        ) : null}
        {showForm ? (
          <section data-testid="trips-setup-form" className={CARD}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold">{t("setup.product.title")}</h2>
              <span className="text-sm text-[color:var(--color-muted)]">{t("setup.product.fill5")}</span>
            </div>
            {blocked ? permNotice() : null}
            <fieldset disabled={blocked || !!created} className={`flex min-w-0 flex-col gap-3 ${blocked ? "opacity-60" : ""}`}>
              {titleField}
              {priceFields(false)}
              {schedFields}
            </fieldset>
            <PhotoImportRows base={base} createdId={created?.id ?? null} />
            {created ? <p role="status" className="rounded-xl border-2 border-[color:var(--color-ink)] px-3 py-2 text-sm font-bold">{`✓ ${t("setup.created", { n: created.n })}`}</p> : null}
          </section>
        ) : null}
        {part ? <SetupPartial out={part.out} withChild={childEdited} fixHref={typeof (part.out.details as { productId?: unknown })?.productId === "string" ? `${base}/products?p=${encodeURIComponent(String((part.out.details as { productId: string }).productId))}` : null} busy={busy} onResume={() => void submit(part.resume)} /> : null}
        <ErrorLine text={err} />
      </div>
      <div className="min-w-0 lg:col-start-2 lg:row-span-2 lg:row-start-2">{defaults}</div>
      <NextStepCards vm={vm} className="lg:col-span-2 lg:row-start-4" />
      {nav}
    </div>
  );
}
