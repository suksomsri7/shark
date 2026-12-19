"use client";
// TRIPS L1.4 b1 ▸ B3 แผง hold ของเคบิน (ภาพ 08b map #1 แผงขวา · book #4 #5): เวลาเหลือ (นับหลัง mount) · ผู้ถือ · คนตามประเภท + ยอดตอนถือ ·
//   ต่ออายุ (SHOP_CONFIRM ไม่มีการจอง) · ปล่อย (ถามก่อน) · ไปยืนยัน (จอใหญ่ · ทั้งตะกร้า · ราคาเปลี่ยน ⇒ ยอดเดิม/ใหม่)
//   🔴 ปุ่มตามธง can ของผู้ดู · ทุกการเรียกผ่าน guarded() · คีย์ยืนยันคงเดิมข้ามการลองซ้ำของคำขอเดิม
import { useEffect, useMemo, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { confirmBerthHoldsAction, extendBerthHoldAction, prepareConfirmAction, releaseBerthHoldAction } from "@/app/app/u/[unitSlug]/trips/departures/[departureId]/berths/actions";
import { BTN, BTN_PRIMARY, Dialog, Field, INPUT } from "../ProductsScreenParts";
import type { BerthMapC, CabinC, Fail, HoldC, PrepareResult } from "./berth-types";
import { bookedNotice, errText, guarded, leftText, money, nameOf, newKey, useAt, useNowMs } from "./berth-ui";
import { SplitPanel } from "./BerthBook";
import type { Notice } from "./BerthMapScreen";
import { byBedOk, freeMains } from "./BerthShare";

export default function HoldPanel({ unitSlug, map, hold, narrow, onClose, onNotice, reload, onSellBeds }: { unitSlug: string; map: BerthMapC; hold: HoldC; narrow: boolean; onClose: () => void; onNotice: (n: Notice) => void; reload: () => Promise<BerthMapC | null>; onSellBeds?: (c: CabinC) => void }) {
  const t = useTranslations("trips");
  const locale = useLocale();
  const at = useAt();
  const now = useNowMs(map.nowIso);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [askRelease, setAskRelease] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const cabins = useMemo(() => {
    const held = new Set(hold.unitIds);
    return map.decks.flatMap((d) => d.cabins).filter((c) => c.berths.some((b) => held.has(b.unitId)));
  }, [map, hold]);
  const codes = cabins.map((c) => c.code).join(" ");
  const first = cabins[0];
  const basket = hold.basketId ? Object.values(map.holds).filter((h) => h.basketId === hold.basketId && h.holdId !== hold.holdId && !h.hasBooking) : [];
  const basketCodes = basket.flatMap((h) => map.decks.flatMap((d) => d.cabins).filter((c) => c.berths.some((b) => h.unitIds.includes(b.unitId))).map((c) => c.code));
  const pax = hold.quoted?.pax ?? [];
  const left = leftText(t, hold.expiresAt, now);
  const purposeLabel = t(hold.purpose === "PAYMENT" || hold.purpose === "SHOP_CONFIRM" ? `lvb.berth.hold.${hold.purpose}` : "lvb.berth.hold.other");

  const fail = async (f: Fail) => {
    setErr(errText(t, locale, f));
    if (f.code === "HOLD_EXPIRED" || f.code === "HOLD_NOT_FOUND") await reload();
  };
  const extend = async () => {
    if (busy) return;
    setBusy(true);
    setErr(null);
    const g = await guarded(() => extendBerthHoldAction(unitSlug, { departureId: map.header.departureId, holdId: hold.holdId }));
    setBusy(false);
    if (g.kind === "unknown") {
      onNotice({ tone: "unknown", text: t("lvb.berth.unknown") });
      await reload();
      return;
    }
    if (!g.r.ok) return fail(g.r);
    onNotice({ tone: "ok", text: t("lvb.berth.hold.extended", { cabin: codes, time: at.near(g.r.expires, map.now.ymd) }) });
    await reload();
  };
  const release = async () => {
    if (busy) return;
    setBusy(true);
    setErr(null);
    const g = await guarded(() => releaseBerthHoldAction(unitSlug, { departureId: map.header.departureId, holdId: hold.holdId }));
    setBusy(false);
    setAskRelease(false);
    if (g.kind === "unknown") {
      onNotice({ tone: "unknown", text: t("lvb.berth.unknown") });
      await reload();
      return;
    }
    if (!g.r.ok) return fail(g.r);
    onNotice({ tone: "ok", text: t("lvb.berth.hold.released", { cabin: codes }) });
    await reload();
    onClose();
  };

  return (
    <div data-testid="berth-holdpanel" data-hold={hold.holdId} data-purpose={hold.purpose} className="flex min-w-0 flex-col gap-3 rounded-xl border border-[color:var(--color-line)] p-3">
      <div className="flex min-w-0 items-start justify-between gap-2">
        <div className="min-w-0">
          {first ? <span className="text-xs text-[color:var(--color-muted)] [overflow-wrap:anywhere]">{nameOf(first.typeName, locale)}</span> : null}
          <h2 className="text-base font-bold text-[color:var(--color-ink)] [overflow-wrap:anywhere]">
            {codes} · {purposeLabel}
          </h2>
          <div className="mt-1 flex flex-wrap gap-1.5 text-xs">
            <span className="rounded border border-dashed border-[color:var(--color-ink)] px-1.5">{t("lvb.berth.hold.nBeds", { n: hold.unitIds.length })}</span>
            <span data-testid="berth-hold-booking" className="rounded border border-[color:var(--color-line)] px-1.5">
              {hold.bookingCode ? t("lvb.berth.hold.booking", { code: hold.bookingCode }) : hold.hasBooking ? t("lvb.berth.hold.bookingHidden") : t("lvb.berth.hold.noBooking")}
            </span>
          </div>
        </div>
        <button type="button" aria-label={t("lvb.berth.panel.close")} className="px-2 text-lg" onClick={onClose}>
          ×
        </button>
      </div>
      <div className="flex min-w-0 flex-col">
        <span className="text-xs text-[color:var(--color-muted)]">{t("lvb.berth.hold.left")}</span>
        <b data-testid="berth-hold-left" className="text-xl text-[color:var(--color-ink)]">
          {left ?? "—"}
        </b>
        <span data-testid="berth-hold-ends" data-iso={hold.expiresAt} className="text-xs text-[color:var(--color-muted)]">
          {t("lvb.berth.hold.ends", { time: at.full(hold.expires) })}
        </span>
      </div>
      <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 text-sm">
        <dt className="text-[color:var(--color-muted)]">{t("lvb.berth.hold.heldBy")}</dt>
        <dd data-testid="berth-hold-by" className="[overflow-wrap:anywhere]">
          {hold.heldBy ? (
            <>
              <b>{hold.heldBy}</b> <span className="text-[color:var(--color-muted)]">{t("lvb.berth.hold.staff")}</span>
            </>
          ) : (
            "—"
          )}
        </dd>
        {hold.heldAt ? (
          <>
            <dt className="text-[color:var(--color-muted)]">{t("lvb.berth.hold.whenHeld")}</dt>
            <dd>
              {at.full(hold.heldAt)}
              {pax.length ? ` · ${pax.map((p) => `${nameOf(map.paxTypes.find((x) => x.id === p.paxTypeId)?.label ?? { th: p.paxTypeId, en: p.paxTypeId }, locale)} ${p.qty}`).join(" · ")}` : ""}
            </dd>
          </>
        ) : null}
        {hold.quoted ? (
          <>
            <dt className="text-[color:var(--color-muted)]">{t("lvb.berth.hold.totalWhenHeld")}</dt>
            <dd data-testid="berth-hold-quoted" data-minor={hold.quoted.payableMinor}>
              <b>{money(hold.quoted.payableMinor, map.prices?.currency ?? "THB")}</b>
            </dd>
          </>
        ) : null}
      </dl>
      {basketCodes.length ? <p className="text-xs text-[color:var(--color-muted)]">{t("lvb.berth.hold.sameBasket", { codes: basketCodes.join(" ") })}</p> : null}
      {/* b2: เพศรายเตียงของห้องแชร์ — เฉพาะผู้มีสิทธิ์ดูผู้เดินทาง (Q6 · ไม่อยู่บนผัง) */}
      {map.can.viewPassengers && first && first.berths.some((b) => b.shareSex) ? (
        <div data-testid="berth-sex-list" className="rounded-lg bg-[color:var(--color-surface-2)] px-3 py-2 text-sm">
          <b className="block text-xs text-[color:var(--color-muted)]">{t("lvb.berth.panel.sexTitle")}</b>
          {first.berths
            .filter((b) => b.shareSex)
            .map((b) => (
              <span key={b.unitId} className="mr-3">
                {first.code}-{b.code} {t(`lvb.berth.sex.${b.shareSex === "M" || b.shareSex === "F" || b.shareSex === "X" ? b.shareSex : "none"}`)}
              </span>
            ))}
        </div>
      ) : null}
      {onSellBeds && first && cabins.length === 1 && byBedOk(first) ? (
        <button type="button" data-testid="berth-sell-free" className={BTN} disabled={busy} onClick={() => onSellBeds(first)}>
          {t("lvb.berth.bybed.sellFree", { n: freeMains(first).length })}
        </button>
      ) : null}
      {err ? (
        <p data-testid="berth-hold-error" role="alert" className="rounded-lg border border-[color:var(--color-danger)] px-3 py-2 text-sm text-[color:var(--color-danger)] [overflow-wrap:anywhere]">
          {err}
        </p>
      ) : null}
      {map.can.extend ? (
        hold.extendable ? (
          <button type="button" data-testid="berth-extend" className={BTN} disabled={busy} onClick={() => void extend()}>
            ⏱ {t("lvb.berth.hold.extend", { h: map.holdDurations.shopConfirmHours ?? "—" })}
          </button>
        ) : (
          <p className="text-xs text-[color:var(--color-muted)]">{t("lvb.berth.hold.extendWhy")}</p>
        )
      ) : null}
      {map.can.release && !hold.hasBooking ? (
        <button type="button" data-testid="berth-release" className={`${BTN} text-[color:var(--color-danger)]`} disabled={busy} onClick={() => setAskRelease(true)}>
          × {t("lvb.berth.hold.release")}
        </button>
      ) : null}
      {map.can.confirm && !narrow && !hold.hasBooking && hold.basketId ? (
        <>
          <button type="button" data-testid="berth-confirm-open" className={BTN_PRIMARY} disabled={busy} onClick={() => setConfirmOpen(true)}>
            ✓ {t("lvb.berth.hold.confirm")}
          </button>
          <p className="text-xs text-[color:var(--color-muted)]">{t("lvb.berth.hold.confirmNote")}</p>
        </>
      ) : null}
      {askRelease ? (
        <Dialog title={t("lvb.berth.hold.releaseAsk", { cabin: codes })} onClose={() => setAskRelease(false)} closeLabel={t("common.close")} busy={busy}>
          <div data-testid="berth-release-dialog" className="flex min-w-0 flex-col gap-3">
            <p className="text-sm text-[color:var(--color-ink-soft)]">{t("lvb.berth.hold.releaseBody", { n: hold.unitIds.length })}</p>
            <div className="flex flex-wrap justify-end gap-2">
              <button type="button" className={BTN} onClick={() => setAskRelease(false)} disabled={busy}>
                {t("lvb.berth.hold.releaseNo")}
              </button>
              <button type="button" data-testid="berth-release-confirm" className={`${BTN} border-[color:var(--color-danger)] text-[color:var(--color-danger)]`} disabled={busy} onClick={() => void release()}>
                {t("lvb.berth.hold.release")}
              </button>
            </div>
          </div>
        </Dialog>
      ) : null}
      {confirmOpen ? <ConfirmDialog unitSlug={unitSlug} map={map} hold={hold} codes={[codes, ...basketCodes].join(" ")} onClose={() => setConfirmOpen(false)} onNotice={onNotice} reload={reload} /> : null}
    </div>
  );
}

type Prep = Extract<PrepareResult, { ok: true }>;
/** กล่องยืนยันจาก hold (B3 · book #4 #5): ราคาปัจจุบัน (เตรียมที่เซิร์ฟเวอร์) · เทียบยอดตอนถือ · ผู้จอง · รับเงินตอนนี้/ยืนยันไว้ก่อน */
function ConfirmDialog({ unitSlug, map, hold, codes, onClose, onNotice, reload }: { unitSlug: string; map: BerthMapC; hold: HoldC; codes: string; onClose: () => void; onNotice: (n: Notice) => void; reload: () => Promise<BerthMapC | null> }) {
  const t = useTranslations("trips");
  const locale = useLocale();
  const at = useAt();
  const [prep, setPrep] = useState<Prep | null>(null);
  const [extraPax, setExtraPax] = useState<Record<string, string>>({});
  const [pay, setPay] = useState<"PAY_NOW" | "PAY_LATER">("PAY_NOW");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [ack, setAck] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [cabinChanged, setCabinChanged] = useState(false);
  const keyRef = useRef<{ sig: string; key: string } | null>(null);
  const cur = map.prices?.currency ?? prep?.currency ?? "THB";

  const prepare = async (ep: Record<string, string>) => {
    setBusy(true);
    setErr(null);
    setCabinChanged(false);
    const g = await guarded(() => prepareConfirmAction(unitSlug, { departureId: map.header.departureId, holdId: hold.holdId, extraPax: ep }));
    setBusy(false);
    if (g.kind === "unknown") {
      setErr(t("lvb.berth.unknown"));
      return;
    }
    if (!g.r.ok) {
      setErr(errText(t, locale, g.r));
      if (g.r.reason === "CABIN_CHANGED") setCabinChanged(true);
      return;
    }
    setPrep(g.r);
  };
  useEffect(() => {
    const z = setTimeout(() => void prepare({}), 0);
    return () => clearTimeout(z);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const needsPax = prep?.needsExtraPax ?? [];
  const others = prep?.otherHolds ?? 0;
  const ready = !!prep && !needsPax.length && !others && !!prep.quoteId;
  const changed = ready && prep.previousMinor !== null && prep.previousMinor !== prep.payableMinor;
  const go = async () => {
    if (!prep || !ready || busy) return;
    if (!name.trim()) {
      setErr(t("lvb.berth.err.BOOKER_REQUIRED"));
      return;
    }
    if (prep.needsAck && !ack) {
      setErr(t("lvb.berth.err.MULTI_CABIN_SPLIT_REQUIRED"));
      return;
    }
    setBusy(true);
    setErr(null);
    const sig = `${prep.quoteId}|${pay}|${name}|${phone}|${JSON.stringify(extraPax)}|${ack ? 1 : 0}`;
    if (!keyRef.current || keyRef.current.sig !== sig) keyRef.current = { sig, key: newKey("bc") };
    const key = keyRef.current.key;
    const g = await guarded(() =>
      confirmBerthHoldsAction(unitSlug, { departureId: map.header.departureId, holdId: hold.holdId, quoteId: prep.quoteId, booker: { name, phone }, pay, extraPax, ...(prep.needsAck && ack ? { acceptSplit: true } : {}), idempotencyKey: key }),
    );
    setBusy(false);
    if (g.kind === "unknown") {
      // m1: ป้ายระดับหน้า (คงอยู่จนผู้ใช้ปิด) ก่อนโหลดผังใหม่ — กล่องนี้ถูกถอดเมื่อ hold กลายเป็นการจอง
      onNotice({ tone: "unknown", text: t("lvb.berth.unknown") });
      setErr(t("lvb.berth.unknown"));
      await reload();
      return;
    }
    const r = g.r;
    if (!r.ok) {
      if (r.code === "PRICE_CHANGED" && r.reason === "CABIN_CHANGED") {
        setCabinChanged(true);
        setErr(t("lvb.berth.price.nothingBooked"));
        return;
      }
      if (r.code === "PRICE_CHANGED") {
        // ใบใหม่ทั้งใบ (ยอด · แผงผลกระทบ · ต้องรับทราบไหม) จากการเตรียมยืนยันอีกครั้ง · ล้างติ๊กรับทราบของใบเก่า (m4) · ยอดเดิม = ยอดตอนถือ
        setAck(false);
        await prepare(extraPax);
        return;
      }
      setErr(errText(t, locale, r));
      if (r.code === "HOLD_EXPIRED" || r.code === "HOLD_NOT_FOUND") await reload();
      return;
    }
    const units = Object.values(map.holds).filter((h) => h.holdId === hold.holdId || (hold.basketId && h.basketId === hold.basketId)).flatMap((h) => h.unitIds);
    onClose();
    const next = await reload();
    onNotice(bookedNotice(t, at, unitSlug, map.can.viewBookings, next, r.bookings, codes, units));
  };

  return (
    <Dialog title={t("lvb.berth.confirm.title", { codes })} onClose={onClose} closeLabel={t("common.close")} busy={busy}>
      <div data-testid="berth-confirm-dialog" data-ready={ready ? "1" : "0"} className="flex min-w-0 flex-col gap-3">
        {!prep && busy ? <p className="text-sm text-[color:var(--color-muted)]">{t("lvb.berth.confirm.preparing")}</p> : null}
        {others ? (
          <p data-testid="berth-confirm-other" data-n={others} role="alert" className="rounded-lg border border-[color:var(--color-danger)] px-3 py-2 text-sm text-[color:var(--color-danger)] [overflow-wrap:anywhere]">
            {t("lvb.berth.confirm.otherDeps", { n: others })}
          </p>
        ) : null}
        {needsPax.length ? (
          <div className="flex min-w-0 flex-col gap-2">
            {needsPax.map((hid) => {
              const hp = map.holds[hid]?.quoted?.pax ?? [];
              return (
                <Field key={hid} label={t("lvb.berth.extra.who")} hint={t("lvb.berth.extra.whoHelp")}>
                  <select data-testid="berth-confirm-extra-who" className={INPUT} value={extraPax[hid] ?? ""} onChange={(e) => setExtraPax((x) => ({ ...x, [hid]: e.target.value }))}>
                    <option value="">{t("lvb.berth.extra.pickWho")}</option>
                    {hp.map((p) => {
                      const pt = map.paxTypes.find((x) => x.id === p.paxTypeId);
                      return (
                        <option key={p.paxTypeId} value={p.paxTypeId}>
                          {pt ? nameOf(pt.label, locale) || pt.code : p.paxTypeId}
                        </option>
                      );
                    })}
                  </select>
                </Field>
              );
            })}
            <button type="button" className={BTN} disabled={busy || needsPax.some((h) => !extraPax[h])} onClick={() => void prepare(extraPax)}>
              {t("lvb.berth.price.requote")}
            </button>
          </div>
        ) : null}
        {changed && prep ? (
          <div data-testid="berth-price-changed" className="flex min-w-0 flex-col gap-2 rounded-lg border border-[color:var(--color-ink)] px-3 py-2 text-sm">
            <b>{t("lvb.berth.price.changedTitle", { cabin: codes })}</b>
            <div className="grid grid-cols-2 gap-2">
              <span className="flex flex-col">
                <span className="text-xs text-[color:var(--color-muted)]">{t("lvb.berth.price.old")}</span>
                <b data-testid="berth-price-old" data-minor={prep.previousMinor ?? ""}>{money(prep.previousMinor ?? 0, cur)}</b>
              </span>
              <span className="flex flex-col">
                <span className="text-xs text-[color:var(--color-muted)]">{t("lvb.berth.price.new")}</span>
                <b data-testid="berth-price-new" data-minor={prep.payableMinor}>{money(prep.payableMinor, cur)}</b>
                <span className="text-xs">{t("lvb.berth.price.diff", { amount: money(prep.payableMinor - (prep.previousMinor ?? 0), cur) })}</span>
              </span>
            </div>
            <span className="text-xs text-[color:var(--color-muted)]">{t("lvb.berth.price.notLocked", { time: at.full(hold.expires) })}</span>
          </div>
        ) : null}
        {cabinChanged ? (
          <div data-testid="berth-cabin-changed" role="alert" className="flex min-w-0 flex-col gap-2 rounded-lg border border-[color:var(--color-danger)] px-3 py-2 text-sm text-[color:var(--color-danger)]">
            <b>{t("lvb.berth.price.cabinChanged")}</b>
            <span>{t("lvb.berth.price.nothingBooked")}</span>
            <button type="button" className={BTN} disabled={busy} onClick={() => void prepare(extraPax)}>
              {t("lvb.berth.price.requote")}
            </button>
          </div>
        ) : null}
        {ready && prep ? (
          <>
            {prep.split ? <SplitPanel q={{ split: prep.split, needsAck: prep.needsAck }} ack={ack} setAck={setAck} currency={cur} /> : null}
            <fieldset className="flex min-w-0 flex-col gap-2">
              {(
                [
                  ["PAY_NOW", t("lvb.berth.confirm.payNow"), t("lvb.berth.confirm.payNowSub")],
                  ["PAY_LATER", t("lvb.berth.confirm.payLater"), t("lvb.berth.confirm.payLaterSub", { m: map.holdDurations.holdMinutes ?? "—" })],
                ] as const
              ).map(([v, label, sub]) => (
                <label key={v} data-testid="berth-pay" data-v={v} className={`flex min-w-0 items-start gap-2 rounded-lg border px-3 py-2 text-sm ${pay === v ? "border-[color:var(--color-ink)]" : "border-[color:var(--color-line)]"}`}>
                  <input type="radio" name="berth-pay" checked={pay === v} onChange={() => setPay(v)} />
                  <span className="flex min-w-0 flex-col">
                    <span>{label}</span>
                    <span className="text-xs text-[color:var(--color-muted)]">{sub}</span>
                  </span>
                </label>
              ))}
            </fieldset>
            <Field label={t("lvb.berth.confirm.booker")}>
              <input data-testid="berth-confirm-name" className={INPUT} value={name} onChange={(e) => setName(e.target.value)} maxLength={200} />
            </Field>
            <Field label={t("lvb.berth.confirm.phone")}>
              <input data-testid="berth-confirm-phone" className={INPUT} value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={40} inputMode="tel" />
            </Field>
            <div className="flex justify-between border-t border-[color:var(--color-line)] pt-2 text-sm">
              <span>{t("lvb.berth.confirm.now")}</span>
              <b data-testid="berth-confirm-total" data-minor={prep.payableMinor}>{money(prep.payableMinor, cur)}</b>
            </div>
          </>
        ) : null}
        {err ? (
          <p data-testid="berth-confirm-error" role="alert" className="rounded-lg border border-[color:var(--color-danger)] px-3 py-2 text-sm text-[color:var(--color-danger)] [overflow-wrap:anywhere]">
            {err}
          </p>
        ) : null}
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" className={BTN} onClick={onClose} disabled={busy}>
            {changed ? t("lvb.berth.price.notNow") : t("lvb.berth.confirm.cancel")}
          </button>
          <button type="button" data-testid="berth-confirm-go" className={BTN_PRIMARY} disabled={busy || !ready} onClick={() => void go()}>
            {changed ? t("lvb.berth.price.confirmNew") : t("lvb.berth.confirm.go")}
          </button>
        </div>
      </div>
    </Dialog>
  );
}
