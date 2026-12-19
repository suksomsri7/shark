"use client";
// TRIPS L1.4 b1 ▸ B2 กล่องจองเหมาเคบิน (ภาพ 08b book #1–#3): ห้องที่เลือก · คนตามประเภท (= จำนวนเตียง) · เตียงเสริม + คนที่นอน · ชนิดการถือ · ราคารวมจาก quoteTrips ·
//   หลายประเภทเคบิน ⇒ แผงผลกระทบ + ติ๊กรับทราบ (ปุ่มถือปิดจนติ๊ก) · ถือห้อง / จองและรับเงินเลย (จอใหญ่)
//   🔴 ราคา/ยอดทุกตัวจาก server action (quoteTrips) · ทุกการเรียกผ่าน guarded() · คีย์กันซ้ำคงเดิมเมื่อลองซ้ำคำขอเดิม
import { useEffect, useMemo, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { bookCabinsNowAction, holdCabinsAction, quoteCabinsAction } from "@/app/app/u/[unitSlug]/trips/departures/[departureId]/berths/actions";
import { BTN, BTN_PRIMARY, Dialog, Field, INPUT } from "../ProductsScreenParts";
import type { BerthMapC, CabinC, CabinPick, Fail, QuoteC } from "./berth-types";
import { bookedNotice, errText, guarded, money, nameOf, newKey, useAt } from "./berth-ui";
import type { Notice } from "./BerthMapScreen";

export type PickState = Record<string, { pax: Record<string, number>; extra: boolean; extraPax: string }>;
/** เตียงหลักที่ว่าง (= จำนวนคนที่ต้องใส่ของห้องที่เหมา) */
export const bedsOf = (c: CabinC) => c.berths.filter((b) => b.bedKind !== "EXTRA" && b.status === "FREE").length;
const extraOf = (c: CabinC) => c.berths.find((b) => b.bedKind === "EXTRA");

type QState = { s: "idle" } | { s: "loading" } | { s: "ok"; q: QC } | { s: "err"; f: Fail } | { s: "unknown" };
type QC = QuoteC;

export default function BookBox({
  unitSlug,
  map,
  picks,
  setPicks,
  narrow,
  onNotice,
  reload,
  onHeld,
}: {
  unitSlug: string;
  map: BerthMapC;
  picks: PickState;
  setPicks: (f: (p: PickState) => PickState) => void;
  narrow: boolean;
  onNotice: (n: Notice) => void;
  reload: () => Promise<BerthMapC | null>;
  onHeld: (holdId: string | null, cabinId: string | null) => void;
}) {
  const t = useTranslations("trips");
  const locale = useLocale();
  const at = useAt();
  const cabins = useMemo(() => new Map(map.decks.flatMap((d) => d.cabins).map((c) => [c.cabinId, c])), [map]);
  const ids = Object.keys(picks).filter((id) => cabins.has(id));
  const [purpose, setPurpose] = useState<"PAYMENT" | "SHOP_CONFIRM">("PAYMENT");
  const [ack, setAck] = useState(false);
  const [qs, setQs] = useState<QState>({ s: "idle" });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [bookOpen, setBookOpen] = useState(false);
  // M1: ราคาเปลี่ยนตอนถือ/จองเลย ⇒ ขอราคาใหม่ (ตัวนับเข้า deps) + จำยอดเดิมไว้แสดง เดิม → ใหม่
  const [requoteN, setRequoteN] = useState(0);
  const [changedFrom, setChangedFrom] = useState<number | null>(null);
  const [booker, setBooker] = useState({ name: "", phone: "" });
  const keyRef = useRef<{ sig: string; key: string } | null>(null);
  const counting = map.paxTypes.filter((p) => p.countsCapacity);

  const body: CabinPick[] = ids.map((id) => {
    const p = picks[id];
    const c = cabins.get(id) as CabinC;
    const ex = extraOf(c);
    const extra = !narrow && p.extra && ex && ex.status === "FREE" ? [ex.unitId] : [];
    return { cabinId: id, pax: Object.entries(p.pax).map(([paxTypeId, qty]) => ({ paxTypeId, qty })), extraUnitIds: extra, ...(extra.length && p.extraPax ? { extraPaxTypeId: p.extraPax } : {}) };
  });
  const validOf = (id: string) => {
    const c = cabins.get(id) as CabinC;
    const p = picks[id];
    const n = counting.reduce((s, x) => s + (p.pax[x.id] ?? 0), 0);
    const extra = !narrow && p.extra && extraOf(c)?.status === "FREE";
    return n === bedsOf(c) + (extra ? 1 : 0) && (!extra || !!p.extraPax);
  };
  const allValid = ids.length > 0 && ids.every(validOf);
  const sig = JSON.stringify(body);

  // ราคา: คิดใหม่เมื่อห้อง/คน/เตียงเสริมเปลี่ยน (หน่วง 350 ms · ผลเก่าถูกทิ้ง)
  const seq = useRef(0);
  useEffect(() => {
    const my = ++seq.current;
    if (!allValid) {
      const z = setTimeout(() => setQs({ s: "idle" }), 0);
      return () => clearTimeout(z);
    }
    const id = setTimeout(async () => {
      setQs({ s: "loading" });
      const g = await guarded(() => quoteCabinsAction(unitSlug, { departureId: map.header.departureId, picks: JSON.parse(sig) as CabinPick[] }));
      if (my !== seq.current) return;
      if (g.kind === "unknown") setQs({ s: "unknown" });
      else if (g.r.ok) setQs({ s: "ok", q: g.r });
      else setQs({ s: "err", f: g.r });
    }, 350);
    return () => clearTimeout(id);
  }, [sig, allValid, unitSlug, map.header.departureId, requoteN]);
  useEffect(() => {
    const z = setTimeout(() => setAck(false), 0);
    return () => clearTimeout(z);
  }, [sig, requoteN]);
  useEffect(() => {
    const z = setTimeout(() => setChangedFrom(null), 0);
    return () => clearTimeout(z);
  }, [sig]);
  /** ผลผิดที่ต้องขอราคาใหม่ (ราคาเปลี่ยน/ประเภทห้องเปลี่ยน/ใบหมดอายุ) — คืน true เมื่อจัดการแล้ว */
  const onPriceFail = async (f: Fail, oldTotal: number | null): Promise<boolean> => {
    if (f.code !== "PRICE_CHANGED") return false;
    if (f.reason === "CABIN_CHANGED") {
      setErr(t("lvb.berth.book.cabinChanged"));
      await reload();
    } else {
      setErr(null);
      setChangedFrom(oldTotal);
    }
    setRequoteN((n) => n + 1);
    return true;
  };

  const q = qs.s === "ok" ? qs.q : null;
  const canHold = !!q && !busy && (!q.needsAck || ack);
  /** คีย์ของคำขอถือ: คงเดิมเมื่อคำขอเดิม (ลองซ้ำหลังไม่ทราบผล) · คำขอใหม่ ⇒ คีย์ใหม่ */
  const keyFor = (s: string) => {
    if (!keyRef.current || keyRef.current.sig !== s) keyRef.current = { sig: s, key: newKey("bh") };
    return keyRef.current.key;
  };

  const hold = async () => {
    if (!q || !canHold) return;
    setBusy(true);
    setErr(null);
    const reqSig = `${sig}|${purpose}|${q.quoteId}|${ack ? 1 : 0}`;
    const g = await guarded(() =>
      holdCabinsAction(unitSlug, { departureId: map.header.departureId, picks: body, quoteId: q.quoteId, quoteExpiresAt: q.expiresAt, purpose, ...(q.needsAck && ack ? { acceptSplit: true } : {}), idempotencyKey: keyFor(reqSig) }),
    );
    setBusy(false);
    if (g.kind === "unknown") {
      onNotice({ tone: "unknown", text: t("lvb.berth.unknown") });
      await reload();
      return;
    }
    const r = g.r;
    if (!r.ok) {
      keyRef.current = null;
      if (await onPriceFail(r, q.payableMinor)) return;
      setErr(errText(t, locale, r));
      if (r.code === "BERTH_TAKEN" || r.code === "HOLD_NOT_FOUND" || r.code === "SOLD_OUT") await reload();
      return;
    }
    keyRef.current = null;
    const codes = ids.map((id) => cabins.get(id)?.code ?? "").join(" ");
    onNotice({ tone: "ok", text: t("lvb.berth.book.held", { codes, time: at.near(r.expires, map.now.ymd) }) });
    await reload();
    onHeld(r.holdIds[0] ?? null, ids[0] ?? null);
  };

  const holdM = map.holdDurations.holdMinutes;
  const shopH = map.holdDurations.shopConfirmHours;
  return (
    <div data-testid="berth-book" data-n={ids.length} className="flex min-w-0 flex-col gap-3 rounded-xl border border-[color:var(--color-line)] p-3">
      <div className="flex min-w-0 items-start justify-between gap-2">
        <div className="flex min-w-0 flex-col gap-1.5">
          <h2 className="text-base font-bold text-[color:var(--color-ink)]">{t("lvb.berth.book.title")}</h2>
          <div className="flex min-w-0 flex-wrap gap-1.5">
            {ids.map((id) => {
              const c = cabins.get(id) as CabinC;
              return (
                <span key={id} data-testid="berth-book-cabin" data-cabin={c.code} className="inline-flex items-center gap-1 rounded-md border border-[color:var(--color-accent)] px-2 py-0.5 text-xs font-bold text-[color:var(--color-ink)]">
                  {c.code} · {nameOf(c.typeName, locale)} · {t("lvb.berth.cabin.berths", { n: bedsOf(c) })}
                  <button type="button" aria-label={t("lvb.berth.book.remove")} className="px-1" onClick={() => setPicks((p) => Object.fromEntries(Object.entries(p).filter(([k]) => k !== id)))}>
                    ×
                  </button>
                </span>
              );
            })}
          </div>
        </div>
        <button type="button" aria-label={t("lvb.berth.panel.close")} className="px-2 text-lg" onClick={() => setPicks(() => ({}))}>
          ×
        </button>
      </div>
      <p className="text-xs text-[color:var(--color-muted)]">{t("lvb.berth.book.paxRule")}</p>
      {narrow ? (
        <p data-testid="berth-mobile-note" className="rounded-lg bg-[color:var(--color-surface-2)] px-3 py-2 text-xs text-[color:var(--color-ink-soft)]">
          {t("lvb.berth.book.mobileOne")}
        </p>
      ) : null}

      {ids.map((id) => {
        const c = cabins.get(id) as CabinC;
        const p = picks[id];
        const ex = extraOf(c);
        const n = counting.reduce((s, x) => s + (p.pax[x.id] ?? 0), 0);
        const want = bedsOf(c) + (!narrow && p.extra && ex?.status === "FREE" ? 1 : 0);
        const row = map.prices?.byType[c.cabinTypeId];
        const set = (patch: Partial<PickState[string]>) => setPicks((all) => ({ ...all, [id]: { ...all[id], ...patch } }));
        const inCabin = map.paxTypes.filter((x) => (p.pax[x.id] ?? 0) > 0);
        return (
          <fieldset key={id} data-testid="berth-book-pax" data-cabin={c.code} data-ok={validOf(id) ? "1" : "0"} className="flex min-w-0 flex-col gap-2 border-t border-[color:var(--color-line)] pt-2">
            <legend className="flex w-full min-w-0 justify-between gap-2 text-sm font-bold text-[color:var(--color-ink)]">
              <span>{c.code}</span>
              <span className={n === want ? "text-[color:var(--color-muted)]" : "text-[color:var(--color-danger)]"}>{t("lvb.berth.book.paxCount", { n, beds: want })}</span>
            </legend>
            {map.paxTypes.map((x) => {
              const v = p.pax[x.id] ?? 0;
              const price = row ? row[x.id] : undefined;
              return (
                <div key={x.id} className="flex min-w-0 items-center justify-between gap-2">
                  <span className="flex min-w-0 flex-col text-sm">
                    <span className="text-[color:var(--color-ink)] [overflow-wrap:anywhere]">{nameOf(x.label, locale) || x.code}</span>
                    {typeof price === "number" ? <span className="text-xs text-[color:var(--color-muted)]">{t("lvb.berth.book.perPerson", { price: money(price, map.prices?.currency ?? "THB") })}</span> : price === null ? <span className="text-xs text-[color:var(--color-danger)]">{t("lvb.berth.cabin.noPrice")}</span> : null}
                  </span>
                  <span className="flex shrink-0 items-center gap-1">
                    <button type="button" data-testid="berth-pax-dec" data-cabin={c.code} data-pax={x.code} aria-label={t("lvb.berth.book.dec")} className={BTN} disabled={v <= 0} onClick={() => set({ pax: { ...p.pax, [x.id]: Math.max(0, v - 1) } })}>
                      −
                    </button>
                    <b data-testid="berth-pax-qty" data-cabin={c.code} data-pax={x.code} className="w-6 text-center">
                      {v}
                    </b>
                    <button type="button" data-testid="berth-pax-inc" data-cabin={c.code} data-pax={x.code} aria-label={t("lvb.berth.book.inc")} className={BTN} disabled={v >= 20} onClick={() => set({ pax: { ...p.pax, [x.id]: v + 1 } })}>
                      +
                    </button>
                  </span>
                </div>
              );
            })}
            {ex && !narrow ? (
              <div data-testid="berth-extra" data-cabin={c.code} data-status={ex.status} className="flex min-w-0 flex-col gap-1.5 rounded-lg border border-[color:var(--color-line)] px-3 py-2">
                <label className="flex min-w-0 items-start gap-2 text-sm">
                  <input type="checkbox" data-testid="berth-extra-check" checked={p.extra && ex.status === "FREE"} disabled={ex.status !== "FREE"} onChange={(e) => set({ extra: e.target.checked, extraPax: "" })} />
                  <span className="flex min-w-0 flex-col">
                    <span className="text-[color:var(--color-ink)]">{t("lvb.berth.extra.add", { code: ex.code })}</span>
                    {ex.status === "BLOCKED" ? <span className="text-xs text-[color:var(--color-muted)]">{t("lvb.berth.extra.closed")}</span> : ex.status !== "FREE" ? <span className="text-xs text-[color:var(--color-muted)]">{t("lvb.berth.extra.taken")}</span> : null}
                  </span>
                </label>
                {p.extra && ex.status === "FREE" ? (
                  <Field label={t("lvb.berth.extra.who")} hint={t("lvb.berth.extra.whoHelp")}>
                    <select data-testid="berth-extra-who" className={INPUT} value={p.extraPax} onChange={(e) => set({ extraPax: e.target.value })}>
                      <option value="">{t("lvb.berth.extra.pickWho")}</option>
                      {inCabin.map((x) => (
                        <option key={x.id} value={x.id}>
                          {nameOf(x.label, locale) || x.code}
                        </option>
                      ))}
                    </select>
                  </Field>
                ) : null}
              </div>
            ) : null}
          </fieldset>
        );
      })}

      <fieldset className="flex min-w-0 flex-col gap-2 border-t border-[color:var(--color-line)] pt-2">
        <legend className="text-sm font-bold text-[color:var(--color-ink)]">{t("lvb.berth.book.holdType")}</legend>
        {(
          [
            ["PAYMENT", t("lvb.berth.book.holdPay", { m: holdM ?? "—" }), t("lvb.berth.book.holdPaySub")],
            ["SHOP_CONFIRM", t("lvb.berth.book.holdShop", { h: shopH ?? "—" }), t("lvb.berth.book.holdShopSub")],
          ] as const
        ).map(([v, label, sub]) => (
          <label key={v} data-testid="berth-holdtype" data-v={v} className={`flex min-w-0 items-start gap-2 rounded-lg border px-3 py-2 text-sm ${purpose === v ? "border-[color:var(--color-ink)]" : "border-[color:var(--color-line)]"}`}>
            <input type="radio" name="berth-holdtype" checked={purpose === v} onChange={() => setPurpose(v)} />
            <span className="flex min-w-0 flex-col">
              <span className="text-[color:var(--color-ink)]">{label}</span>
              <span className="text-xs text-[color:var(--color-muted)]">{sub}</span>
            </span>
          </label>
        ))}
      </fieldset>

      {q?.split ? <SplitPanel q={q} ack={ack} setAck={setAck} currency={q.currency} /> : null}

      <div data-testid="berth-quote" data-state={qs.s} className="flex min-w-0 flex-col gap-1 border-t border-[color:var(--color-line)] pt-2">
        {qs.s === "loading" ? <span className="text-sm text-[color:var(--color-muted)]">{t("lvb.berth.book.quoting")}</span> : null}
        {qs.s === "err" ? (
          <p data-testid="berth-quote-error" data-code={qs.f.code} data-reason={qs.f.reason ?? ""} role="alert" className="rounded-lg border border-[color:var(--color-danger)] px-3 py-2 text-sm text-[color:var(--color-danger)]">
            {errText(t, locale, qs.f)}
          </p>
        ) : null}
        {qs.s === "unknown" ? (
          <p role="alert" className="text-sm text-[color:var(--color-danger)]">
            {t("lvb.berth.unknown")}
          </p>
        ) : null}
        {q && changedFrom !== null && changedFrom !== q.payableMinor ? (
          <p data-testid="berth-book-price-changed" data-old={changedFrom} data-new={q.payableMinor} role="status" className="rounded-lg border border-[color:var(--color-ink)] px-3 py-2 text-sm text-[color:var(--color-ink)] [overflow-wrap:anywhere]">
            {t("lvb.berth.book.priceChanged", { old: money(changedFrom, q.currency), new: money(q.payableMinor, q.currency) })}
          </p>
        ) : null}
        {q ? (
          <>
            <div className="flex min-w-0 items-baseline justify-between gap-2">
              <span className="text-sm text-[color:var(--color-ink-soft)]">{q.lines.length > 1 ? t("lvb.berth.book.totalN", { n: q.lines.length }) : t("lvb.berth.book.total")}</span>
              <b data-testid="berth-quote-total" data-minor={q.payableMinor} className="text-lg text-[color:var(--color-ink)]">
                {money(q.payableMinor, q.currency)}
              </b>
            </div>
            {q.lines.map((l, i) => (
              <details key={i} className="text-xs text-[color:var(--color-muted)]">
                <summary data-testid="berth-quote-line" data-minor={l.amountMinor}>{t("lvb.berth.book.lineOf", { codes: l.cabinCodes.join(" "), amount: money(l.amountMinor, q.currency) })}</summary>
                <ul className="pl-3">
                  {l.items.map((it, k) => (
                    <li key={k} className="[overflow-wrap:anywhere]">
                      {it.label} × {it.qty} = {money(it.amountMinor, q.currency)}
                    </li>
                  ))}
                </ul>
              </details>
            ))}
          </>
        ) : null}
      </div>
      {err ? (
        <p data-testid="berth-book-error" role="alert" className="rounded-lg border border-[color:var(--color-danger)] px-3 py-2 text-sm text-[color:var(--color-danger)] [overflow-wrap:anywhere]">
          {err}
        </p>
      ) : null}
      <button type="button" data-testid="berth-hold-btn" className={BTN_PRIMARY} disabled={!canHold} onClick={() => void hold()}>
        {ids.length > 1 ? t("lvb.berth.book.holdN", { n: ids.length }) : t("lvb.berth.book.hold")}
      </button>
      {!narrow ? (
        <button type="button" data-testid="berth-booknow-btn" className={BTN} disabled={!canHold} onClick={() => setBookOpen(true)}>
          {t("lvb.berth.book.bookNow")}
        </button>
      ) : null}
      {bookOpen && q ? (
        <BookNowDialog
          unitSlug={unitSlug}
          map={map}
          body={body}
          q={q}
          ack={ack}
          booker={booker}
          setBooker={setBooker}
          unitIds={ids.flatMap((id) => (cabins.get(id)?.berths ?? []).filter((b) => b.bedKind !== "EXTRA" || body.some((x) => x.extraUnitIds.includes(b.unitId))).map((b) => b.unitId))}
          codes={ids.map((id) => cabins.get(id)?.code ?? "").join(" ")}
          onClose={() => setBookOpen(false)}
          onPriceFail={async (f) => {
            setBookOpen(false);
            return onPriceFail(f, q.payableMinor);
          }}
          onNotice={onNotice}
          reload={reload}
          onDone={() => {
            setBookOpen(false);
            onHeld(null, null);
          }}
        />
      ) : null}
    </div>
  );
}

export function SplitPanel({ q, ack, setAck, currency }: { q: { split: QuoteC["split"]; needsAck: boolean }; ack: boolean; setAck: (v: boolean) => void; currency: string }) {
  const t = useTranslations("trips");
  const s = q.split;
  if (!s) return null;
  return (
    <div data-testid="berth-split" data-bookings={s.bookings} data-needs-ack={q.needsAck ? "1" : "0"} className="flex min-w-0 flex-col gap-2 rounded-lg border border-[color:var(--color-ink)] px-3 py-2 text-sm">
      <b className="text-[color:var(--color-ink)]">{t("lvb.berth.split.title", { n: s.bookings })}</b>
      {s.repeatedFees.map((f, i) => (
        <div key={`f${i}`} className="flex min-w-0 justify-between gap-2">
          <span className="flex min-w-0 flex-col">
            <span className="[overflow-wrap:anywhere]">{t("lvb.berth.split.repeated", { name: f.name })}</span>
            <span className="text-xs text-[color:var(--color-muted)]">{t("lvb.berth.split.repeatedSub", { amount: money(f.perBookingMinor, currency), x: f.extraBookings })}</span>
          </span>
          <b>+{money(f.repeatedMinor, currency)}</b>
        </div>
      ))}
      {s.groupRulesLost.map((g, i) => (
        <div key={`g${i}`} className="flex min-w-0 justify-between gap-2">
          <span className="[overflow-wrap:anywhere]">{t(g.kind === "GROUP_TIER" || g.kind === "FREE_LEADER" ? `lvb.berth.split.groupLost.${g.kind}` : "lvb.berth.split.groupLost.other")}</span>
          <b>
            {money(g.estimatedLostMinor, currency)} <span className="rounded border border-[color:var(--color-line)] px-1 text-xs font-normal">{t("lvb.berth.split.approx")}</span>
          </b>
        </div>
      ))}
      {s.promoSingleBooking ? <span>{t("lvb.berth.split.promo")}</span> : null}
      {q.needsAck ? (
        <label className="flex min-w-0 items-start gap-2 rounded-lg border border-[color:var(--color-line)] px-2 py-2">
          <input type="checkbox" data-testid="berth-split-ack" checked={ack} onChange={(e) => setAck(e.target.checked)} />
          <span className="flex min-w-0 flex-col">
            <span>{t("lvb.berth.split.ack", { n: s.bookings })}</span>
            <span className="text-xs text-[color:var(--color-muted)]">{t("lvb.berth.split.ackSub")}</span>
          </span>
        </label>
      ) : null}
    </div>
  );
}

function BookNowDialog({
  unitSlug,
  map,
  body,
  q,
  ack,
  booker,
  setBooker,
  unitIds,
  codes,
  onClose,
  onPriceFail,
  onNotice,
  reload,
  onDone,
}: {
  unitSlug: string;
  map: BerthMapC;
  body: CabinPick[];
  q: QuoteC;
  ack: boolean;
  booker: { name: string; phone: string };
  setBooker: (b: { name: string; phone: string }) => void;
  unitIds: string[];
  codes: string;
  onClose: () => void;
  onPriceFail: (f: Fail) => Promise<boolean>;
  onNotice: (n: Notice) => void;
  reload: () => Promise<BerthMapC | null>;
  onDone: () => void;
}) {
  const t = useTranslations("trips");
  const locale = useLocale();
  const at = useAt();
  const { name, phone } = booker;
  const setName = (v: string) => setBooker({ name: v, phone });
  const setPhone = (v: string) => setBooker({ name, phone: v });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const keyRef = useRef<{ sig: string; key: string } | null>(null);
  const go = async () => {
    if (busy) return;
    if (!name.trim()) {
      setErr(t("lvb.berth.err.BOOKER_REQUIRED"));
      return;
    }
    setBusy(true);
    setErr(null);
    const sig = `${JSON.stringify(body)}|${q.quoteId}|${name}|${phone}`;
    if (!keyRef.current || keyRef.current.sig !== sig) keyRef.current = { sig, key: newKey("bn") };
    const key = keyRef.current.key;
    const g = await guarded(() => bookCabinsNowAction(unitSlug, { departureId: map.header.departureId, picks: body, quoteId: q.quoteId, quoteExpiresAt: q.expiresAt, booker: { name, phone }, ...(q.needsAck && ack ? { acceptSplit: true } : {}), idempotencyKey: key }));
    setBusy(false);
    if (g.kind === "unknown") {
      // m1: ป้ายระดับหน้า (คงอยู่จนผู้ใช้ปิด) ก่อนโหลดผังใหม่ — กล่องนี้อาจถูกปิดเมื่อผังเปลี่ยน
      onNotice({ tone: "unknown", text: t("lvb.berth.unknown") });
      setErr(t("lvb.berth.unknown"));
      await reload();
      return;
    }
    if (!g.r.ok) {
      if (await onPriceFail(g.r)) return;
      setErr(errText(t, locale, g.r));
      if (g.r.code === "BERTH_TAKEN") await reload();
      return;
    }
    const b = g.r.bookings;
    const next = await reload();
    onNotice(bookedNotice(t, at, unitSlug, map.can.viewBookings, next, b, codes, unitIds));
    onDone();
  };
  return (
    <Dialog title={t("lvb.berth.confirm.bookNowTitle", { codes })} onClose={onClose} closeLabel={t("common.close")} busy={busy}>
      <div data-testid="berth-booknow-dialog" className="flex min-w-0 flex-col gap-3">
        <div className="flex justify-between text-sm">
          <span>{t("lvb.berth.confirm.now")}</span>
          <b data-testid="berth-booknow-total" data-minor={q.payableMinor}>{money(q.payableMinor, q.currency)}</b>
        </div>
        <p data-testid="berth-booknow-note" className="rounded-lg bg-[color:var(--color-surface-2)] px-3 py-2 text-xs text-[color:var(--color-ink-soft)]">
          {t("lvb.berth.book.bookNowNote", { m: map.holdDurations.holdMinutes ?? "—" })}
        </p>
        <Field label={t("lvb.berth.confirm.booker")}>
          <input data-testid="berth-booker-name" className={INPUT} value={name} onChange={(e) => setName(e.target.value)} maxLength={200} />
        </Field>
        <Field label={t("lvb.berth.confirm.phone")}>
          <input data-testid="berth-booker-phone" className={INPUT} value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={40} inputMode="tel" />
        </Field>
        {err ? (
          <p role="alert" className="rounded-lg border border-[color:var(--color-danger)] px-3 py-2 text-sm text-[color:var(--color-danger)]">
            {err}
          </p>
        ) : null}
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" className={BTN} onClick={onClose} disabled={busy}>
            {t("lvb.berth.confirm.cancel")}
          </button>
          <button type="button" data-testid="berth-booknow-go" className={BTN_PRIMARY} disabled={busy} onClick={() => void go()}>
            {t("lvb.berth.confirm.go")}
          </button>
        </div>
      </div>
    </Dialog>
  );
}
