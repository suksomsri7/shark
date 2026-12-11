"use client";
// TRIPS L1.3 b ▸ ชิ้นจอรอบของทริป Liveaboard ที่ผูกเรือ (ภาพ 09c B4 B5 B6 B7 B8 · มติผู้คุมรอบ 4 Q1 Q4 Q5)
//   แผงรอบ: ผังเวอร์ชัน/เตียงขายได้/ปิด (loadDepartureBerthVM · D1) · ราคา "จาก" + ตารางราคาเคบินของรอบ (previewCabinPrices · แกนคิดราคาจริง · D3)
//   กล่องราคาเฉพาะรอบแบบเลือกเคบิน (Q5) · ส่วนเสริมกล่องเพิ่มรอบ (ผังตามวัน · เรือมาจากสินค้า · สถานะเรือ) · ผลสร้างรอบจากกฎซ้ำ (ผังที่ใช้ · เหตุข้าม)
//   🔴 ไม่คิดราคา/ความจุเอง — ตัวเลขจากตัวอ่าน · เขียนผ่าน action เดิม (setPrice · createDeparture)
import { useCallback, useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import type { CabinPricePreview, DepartureBerthItem, LiveaboardProductVM } from "@/lib/modules/trips";
import { loadDepartureBerthAction, loadLiveaboardProductAction, previewCabinPricesAction } from "@/lib/modules/trips/liveaboard/trips-actions";
import { setPriceAction } from "@/lib/modules/trips/pricing-actions";
import { BTN, BTN_PRIMARY, Dialog, Field, INPUT } from "./ProductsScreenParts";
import { DANGER_BOX, SOFT_BOX, effectiveOf, fmtMoney, inputToMinor, lvbErrorText, type LvbFail } from "./LiveaboardParts";

type Res = { ok: boolean } & Partial<LvbFail> & Record<string, unknown>;
const NAME = (n: { th: string; en: string }, locale: string) => (locale === "en" ? n.en || n.th : n.th || n.en);

// ═══════════════ แผงรอบ ═══════════════
export type LvbDep = { loading: boolean; failed: boolean; berth: DepartureBerthItem | null; preview: CabinPricePreview | null; reload: () => Promise<void> };
/** โหลดผัง/เตียง + ราคาเคบินของรอบ (เฉพาะสินค้า Liveaboard) — รอบนับที่นั่ง ⇒ berth null */
export function useLvbDeparture(unitSlug: string, departureId: string, enabled: boolean): LvbDep {
  const [state, setState] = useState<{ loading: boolean; failed: boolean; berth: DepartureBerthItem | null; preview: CabinPricePreview | null }>({ loading: enabled, failed: false, berth: null, preview: null });
  const reload = useCallback(async () => {
    if (!enabled) return;
    try {
      const [b, p] = (await Promise.all([loadDepartureBerthAction(unitSlug, { departureIds: [departureId] }), previewCabinPricesAction(unitSlug, { departureId })])) as [Res, Res];
      // mn-8: อ่านผังรอบล้ม = ยังไม่รู้โหมด (ไม่ถอยไปโหมดนับที่นั่ง) · แผงแสดงข้อผิดพลาดและปิดปุ่มความจุ/ราคา
      if (!b.ok) {
        setState({ loading: false, failed: true, berth: null, preview: null });
        return;
      }
      const berth = ((b.items as DepartureBerthItem[]) ?? []).find((x) => x.departureId === departureId) ?? null;
      setState({ loading: false, failed: false, berth, preview: berth && p.ok ? (p as unknown as CabinPricePreview) : null });
    } catch {
      setState({ loading: false, failed: true, berth: null, preview: null });
    }
  }, [unitSlug, departureId, enabled]);
  useEffect(() => {
    setState({ loading: enabled, failed: false, berth: null, preview: null });
    void reload();
  }, [reload, enabled]);
  return { ...state, reload };
}

export function LvbPanelBlock({ lv }: { lv: LvbDep }) {
  const t = useTranslations("trips");
  const locale = useLocale();
  const b = lv.berth;
  const p = lv.preview;
  if (!b) return null;
  const cabins = b.byType.reduce((s, x) => s + x.cabins, 0);
  const pax = p?.paxTypes ?? [];
  const rows = p?.rows ?? [];
  const from = (cells: (typeof rows)[number]["cells"]) => {
    const xs = cells.flatMap((c) => ("unitMinor" in c ? [c.unitMinor] : []));
    return xs.length ? Math.min(...xs) : null;
  };
  return (
    <div className="flex min-w-0 flex-col gap-3">
      <p data-testid="trips-dep-plan" data-version={b.version} data-sellable={b.berths.sellable} data-blocked={b.berths.blocked} className="rounded-lg border border-[color:var(--color-line)] px-3 py-2 text-sm text-[color:var(--color-ink)] [overflow-wrap:anywhere]">
        ⛴ {t("lvb.dep.plan", { v: b.version, cabins, n: b.berths.sellable, m: b.berths.blocked })}
      </p>
      {p ? (
        <section data-testid="trips-dep-cabinprices" data-currency={p.currency} aria-label={t("lvb.dep.cabinPrices")} className="flex min-w-0 flex-col gap-2 border-t border-[color:var(--color-line)] pt-2">
          <b className="text-sm text-[color:var(--color-ink)]">{t("lvb.dep.priceTitle")}</b>
          <ul className="flex min-w-0 flex-col text-sm">
            {rows.map((r, i) => {
              const f = from(r.cells);
              const bt = b.byType.find((x) => x.cabinTypeId === r.cabinTypeId);
              return (
                <li key={r.cabinTypeId} data-testid="trips-dep-pricefrom" data-type={r.cabinTypeId} className={`flex min-w-0 items-center justify-between gap-2 py-1.5 ${i ? "border-t border-[color:var(--color-line)]" : ""}`}>
                  <span className="min-w-0 text-[color:var(--color-ink-soft)] [overflow-wrap:anywhere]">
                    {NAME(r.name, locale)}
                    {bt ? ` · ${bt.cabins}/${bt.berths}${bt.blocked ? ` (−${bt.blocked})` : ""}` : ""}
                  </span>
                  <b className={f === null ? "text-[color:var(--color-danger)]" : "text-[color:var(--color-ink)]"}>{f === null ? t("lvb.price.none") : t("lvb.dep.priceFrom", { amount: fmtMoney(f, p.currency) })}</b>
                </li>
              );
            })}
          </ul>
          {p.fxMissing ? (
            <p data-testid="trips-dep-cabinprice-fx" role="note" className={DANGER_BOX}>
              ⚠ {t("lvb.dep.fx", { currency: p.currency })}
            </p>
          ) : null}
          <div className="relative min-w-0 overflow-x-auto">
            <table className="w-full min-w-0 border-collapse text-sm">
              <caption className="pb-1 text-left text-[color:var(--color-muted)]">{t("lvb.dep.cabinNote")}</caption>
              <thead>
                <tr className="border-b border-[color:var(--color-line)]">
                  <th className="px-1 py-1.5 text-left font-medium text-[color:var(--color-muted)]">{t("lvb.dep.cabin")}</th>
                  {pax.map((x) => (
                    <th key={x.id} className="px-1 py-1.5 text-left font-medium text-[color:var(--color-muted)]">
                      {NAME(x.label, locale) || x.code}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.cabinTypeId} data-testid="trips-dep-cabinprice-row" data-type={r.cabinTypeId} className="border-b border-[color:var(--color-line)] last:border-b-0">
                    <td className="px-1 py-1.5 align-top font-bold text-[color:var(--color-ink)] [overflow-wrap:anywhere]">{NAME(r.name, locale)}</td>
                    {r.cells.map((c) => (
                      <td key={c.paxTypeId} data-testid="trips-dep-cabinprice-cell" data-type={r.cabinTypeId} data-pax={c.paxTypeId} data-source={"unitMinor" in c ? c.priceSource : "MISSING"} data-minor={"unitMinor" in c ? c.unitMinor : undefined} className="px-1 py-1.5 align-top">
                        {"unitMinor" in c ? (
                          <span className="flex flex-col">
                            <b className="text-[color:var(--color-ink)]">{fmtMoney(c.unitMinor, p.currency)}</b>
                            <span className="text-xs text-[color:var(--color-muted)]">{t.has(`lvb.dep.src.${c.priceSource}`) ? t(`lvb.dep.src.${c.priceSource}`) : c.priceSource}</span>
                          </span>
                        ) : (
                          <span className="whitespace-nowrap text-xs font-bold text-[color:var(--color-danger)]">{t("lvb.dep.missing")}</span>
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}
    </div>
  );
}

/** Q5: ราคาเฉพาะรอบบนรอบที่ผูกเรือ — ต้องเลือกประเภทเคบินก่อนส่ง · ผู้เดินทาง = ทุกคน หรือประเภทของสินค้า */
export function CabinPriceDialog({ unitSlug, productId, preview, onClose, onSaved }: { unitSlug: string; productId: string; preview: CabinPricePreview; onClose: () => void; onSaved: () => void }) {
  const t = useTranslations("trips");
  const locale = useLocale();
  const [cabin, setCabin] = useState("");
  const [pax, setPax] = useState("");
  const [amount, setAmount] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const minor = inputToMinor(amount);
  const ok = !!cabin && minor !== null;
  const save = async () => {
    if (!ok || busy) return;
    setBusy(true);
    setErr(null);
    try {
      const r = (await setPriceAction(unitSlug, { productId, departureId: preview.departureId, cabinTypeId: cabin, paxTypeId: pax || null, currency: preview.currency, amountMinor: minor ?? 0 })) as Res;
      if (!r.ok) {
        setErr(lvbErrorText(t, locale, r as LvbFail));
        return;
      }
      onSaved();
      onClose();
    } catch {
      setErr(t("common.failed"));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog title={t("lvb.dep.setTitle")} onClose={onClose} closeLabel={t("common.close")} busy={busy}>
      <div data-testid="trips-dep-cabinprice-dialog" className="flex min-w-0 flex-col gap-3">
        <p className={SOFT_BOX}>{t("lvb.dep.setHint")}</p>
        <Field label={t("lvb.dep.cabin")}>
          <select data-testid="trips-dep-cabinprice-cabin" className={INPUT} value={cabin} onChange={(e) => setCabin(e.target.value)}>
            <option value="">{t("lvb.dep.pickCabin")}</option>
            {preview.rows.map((r) => (
              <option key={r.cabinTypeId} value={r.cabinTypeId}>
                {NAME(r.name, locale)}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t("lvb.dep.pax")}>
          <select data-testid="trips-dep-cabinprice-pax" className={INPUT} value={pax} onChange={(e) => setPax(e.target.value)}>
            <option value="">{t("lvb.dep.everyone")}</option>
            {preview.paxTypes.map((x) => (
              <option key={x.id} value={x.id}>
                {NAME(x.label, locale) || x.code}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t("lvb.dep.amount", { currency: preview.currency })}>
          <input data-testid="trips-dep-cabinprice-amount" className={INPUT} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </Field>
        {err ? (
          <p role="alert" className={DANGER_BOX}>
            {err}
          </p>
        ) : null}
        <div className="flex flex-wrap gap-2">
          <button type="button" data-testid="trips-dep-cabinprice-save" className={BTN_PRIMARY} disabled={busy || !ok} onClick={() => void save()}>
            {t("common.save")}
          </button>
          <button type="button" className={BTN} onClick={onClose}>
            {t("common.cancel")}
          </button>
        </div>
      </div>
    </Dialog>
  );
}

// ═══════════════ กล่องเพิ่มรอบ (B4) ═══════════════
/** VM ของสินค้า Liveaboard ที่เลือกในกล่องเพิ่มรอบ — null = ไม่ใช่ Liveaboard · loading = กำลังตรวจ */
export function useLvbProduct(unitSlug: string, productId: string, isLvb: boolean): { loading: boolean; vm: LiveaboardProductVM | null } {
  const [s, setS] = useState<{ key: string; vm: LiveaboardProductVM | null }>({ key: "", vm: null });
  useEffect(() => {
    if (!isLvb || !productId) return;
    let live = true;
    void (async () => {
      const r = (await loadLiveaboardProductAction(unitSlug, { productId })) as Res;
      if (live) setS({ key: productId, vm: r.ok ? (r as unknown as LiveaboardProductVM) : null });
    })();
    return () => {
      live = false;
    };
  }, [unitSlug, productId, isLvb]);
  if (!isLvb) return { loading: false, vm: null };
  return { loading: s.key !== productId, vm: s.key === productId ? s.vm : null };
}

/** สถานะของสินค้าผูกเรือในกล่องเพิ่มรอบ: ผังตามวัน · เรือมาจากสินค้า · เรือถูกเก็บ/ไม่ผูกรายการ เรือ/รถ/ไกด์ ⇒ blocked */
export function lvbCreateState(vm: LiveaboardProductVM | null, date: string): { bound: boolean; blocked: boolean } {
  const v = vm?.vessel ?? null;
  if (!vm || !vm.product.vesselId || !v) return { bound: false, blocked: false };
  const ok = /^\d{4}-\d{2}-\d{2}$/.test(date);
  const e = ok ? effectiveOf(v.published, date) : null;
  return { bound: true, blocked: v.status !== "ACTIVE" || !v.hasResource || !e };
}

export function LvbCreateInfo({ vm, date, locale }: { vm: LiveaboardProductVM; date: string; locale: string }) {
  const t = useTranslations("trips");
  const v = vm.vessel;
  if (!v) return null;
  const ok = /^\d{4}-\d{2}-\d{2}$/.test(date);
  const e = ok ? effectiveOf(v.published, date) : null;
  const isNew = !!e && !!v.current && e.versionId !== v.current.versionId && e.effectiveFrom > v.current.effectiveFrom;
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <p data-testid="trips-dep-create-boat" className={SOFT_BOX}>
        ⛴ {t("lvb.create.boatFromProduct", { name: NAME(v.name, locale) })}
      </p>
      {v.status !== "ACTIVE" ? (
        <p role="alert" data-code="VESSEL_ARCHIVED" className={DANGER_BOX}>
          {t("lvb.err.VESSEL_ARCHIVED")}
        </p>
      ) : null}
      {!v.hasResource ? (
        <p role="alert" data-code="VESSEL_NO_RESOURCE" className={DANGER_BOX}>
          {t("lvb.err.VESSEL_NO_RESOURCE")}
        </p>
      ) : null}
      {e ? (
        <div data-testid="trips-dep-create-plan" data-version={e.version} data-sellable={e.sellableBerthCount} className="flex min-w-0 flex-col gap-0.5 rounded-lg border border-[color:var(--color-line)] px-3 py-2 text-sm">
          <b className="text-[color:var(--color-ink)]">{t("lvb.create.planOnDay", { v: e.version, n: e.sellableBerthCount })}</b>
          {e.berthCount > e.sellableBerthCount ? <span className="text-[color:var(--color-ink-soft)]">{t("lvb.create.planClosed", { m: e.berthCount - e.sellableBerthCount })}</span> : null}
          {isNew ? <span className="text-[color:var(--color-accent)]">{t("lvb.create.newPlanNote", { v: e.version })}</span> : null}
          <span className="text-[color:var(--color-muted)]">{t("lvb.create.afterCreate")}</span>
        </div>
      ) : ok ? (
        <p data-testid="trips-dep-create-noplan" role="alert" data-code="NO_DECKPLAN" className={DANGER_BOX}>
          {t("lvb.err.NO_DECKPLAN")}
        </p>
      ) : null}
    </div>
  );
}

// ═══════════════ ผลสร้างรอบจากกฎซ้ำ (B5 #6) ═══════════════
export type MatResult = { created: number; skipped: number; plans: { version: number; n: number }[]; skips: { reason: string; n: number }[] };
/** สรุปผล materialize: ผังที่ใช้ = เวอร์ชันของรอบที่สร้าง (D1 · ตัวอ่านเดียวกับแผง) · เหตุข้ามจัดกลุ่ม */
export async function matResultOf(unitSlug: string, created: string[], conflicts: { reason: string }[]): Promise<MatResult> {
  const plans = new Map<number, number>();
  if (created.length) {
    for (let i = 0; i < created.length; i += 200) {
      const r = (await loadDepartureBerthAction(unitSlug, { departureIds: created.slice(i, i + 200) })) as Res;
      if (r.ok) for (const it of (r.items as DepartureBerthItem[]) ?? []) plans.set(it.version, (plans.get(it.version) ?? 0) + 1);
    }
  }
  const skips = new Map<string, number>();
  for (const c of conflicts) skips.set(c.reason, (skips.get(c.reason) ?? 0) + 1);
  return {
    created: created.length,
    skipped: conflicts.length,
    plans: [...plans].sort((a, b) => a[0] - b[0]).map(([version, n]) => ({ version, n })),
    skips: [...skips].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([reason, n]) => ({ reason, n })),
  };
}
export function MaterializeResultBox({ r }: { r: MatResult }) {
  const t = useTranslations("trips");
  return (
    <div data-testid="trips-materialize-result" data-created={r.created} data-skipped={r.skipped} role="status" className="flex min-w-0 flex-col gap-1.5 rounded-lg border border-[color:var(--color-line)] px-3 py-2 text-sm">
      <b className="text-[color:var(--color-ink)]">
        {t("lvb.mat.created", { n: r.created })} · {t("lvb.mat.skipped", { m: r.skipped })}
      </b>
      {r.plans.length ? (
        <span className="flex min-w-0 flex-wrap items-center gap-1.5">
          <span className="text-[color:var(--color-muted)]">{t("lvb.mat.plans")}:</span>
          {r.plans.map((p) => (
            <span key={p.version} data-testid="trips-materialize-plan" data-version={p.version} data-n={p.n} className="rounded-md border border-[color:var(--color-line)] px-1.5">
              {t("lvb.mat.plan", { v: p.version, n: p.n })}
            </span>
          ))}
        </span>
      ) : null}
      {r.skips.map((s) => (
        <span key={s.reason} data-testid="trips-materialize-skip" data-reason={s.reason} data-n={s.n} className="text-[color:var(--color-ink-soft)] [overflow-wrap:anywhere]">
          × {t.has(`lvb.mat.skip.${s.reason}`) ? t(`lvb.mat.skip.${s.reason}`) : s.reason} · {s.n}
        </span>
      ))}
    </div>
  );
}

/** กฎซ้ำ: สินค้า Liveaboard ไหนผูกเรือ (+ เตียงขายได้ของผังที่ใช้อยู่ · Q4) — อ่านเฉพาะสินค้า Liveaboard ที่ส่งมา (ทัวร์ไม่มีคำขอ) */
export function useBoundProducts(unitSlug: string, productIds: string[]): { map: ReadonlyMap<string, { sellable: number | null }>; loaded: boolean } {
  const [st, setSt] = useState<{ key: string; map: ReadonlyMap<string, { sellable: number | null }> }>({ key: "", map: new Map() });
  const key = [...new Set(productIds)].sort().join(",");
  useEffect(() => {
    if (!key) return;
    let live = true;
    void (async () => {
      const out = new Map<string, { sellable: number | null }>();
      for (const id of key.split(",")) {
        try {
          const r = (await loadLiveaboardProductAction(unitSlug, { productId: id })) as Res;
          const vm = r.ok ? (r as unknown as LiveaboardProductVM) : null;
          if (vm?.product.vesselId) out.set(id, { sellable: boundSellable(vm) });
        } catch {
          /* ไม่รู้ ⇒ แสดงแบบเดิม */
        }
      }
      if (live) setSt({ key, map: out });
    })();
    return () => {
      live = false;
    };
  }, [unitSlug, key]);
  return { map: st.key === key ? st.map : new Map(), loaded: !key || st.key === key };
}
/** เตียงขายได้ของผังที่ใช้อยู่ (ไม่มี ⇒ ผังถัดไป) — ค่าที่จอส่งเป็น capacity ของกฎซ้ำ (Q4 · บริการชี้ขาดจากผังจริง) */
export function boundSellable(vm: LiveaboardProductVM | null): number | null {
  const v = vm?.vessel;
  return v ? (v.current?.sellableBerthCount ?? v.next?.sellableBerthCount ?? null) : null;
}
