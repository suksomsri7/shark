"use client";
// TRIPS L1.3 b ▸ แท็บ "เรือและเคบิน" ของตัวแก้สินค้า Liveaboard (ภาพ 09c B1 · B2 · ใบ L1.3 §1 + มติผู้คุมรอบ 4 Q1 Q3 Q6 Q7)
//   B1 ผูก/เปลี่ยน/ปลดเรือ (setProductVessel) · คำเตือนจากฐาน (D6) · ประเภทเคบินในผัง (D8)
//   B2 ตารางราคาเคบิน: แถว = ประเภทในผังใช้อยู่+รอเริ่ม · คอลัมน์ = ทุกคน + ประเภทผู้เดินทาง · สลับฤดู · ใช้ราคาประเภท · ช่องโหว่/อัตราจากตัวอ่าน
//   🔴 ข้อมูลทั้งหมดจาก loadLiveaboardProductVM (ตัวอ่าน) · เขียนผ่าน action เดิมของ a1/a2 (setProductVessel · setPrice · removePrice · applyCabinBasePrices)
//   🔴 มือถือ (≤ 640): ดู + แก้ราคาเคบิน + ใช้ราคาประเภท · ผูก/เปลี่ยน/ปลดเรือ ดูอย่างเดียว (Q1)
import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import type { LiveaboardProductVM, LvbPrice, LvbVessel } from "@/lib/modules/trips";
import { BOOK_HOLD_MIN_SEC } from "@/lib/platform/trips-book-core";
import { applyCabinBasePricesAction, loadLiveaboardProductAction, setProductVesselAction } from "@/lib/modules/trips/liveaboard/trips-actions";
import { removePriceAction, setPriceAction } from "@/lib/modules/trips/pricing-actions";
import { BTN, BTN_PRIMARY, CARD, TD, TH, useYmd } from "./ProductsScreenParts";
import { CopyButton, ManualCopyNote, useCopy } from "./TripsChannelsParts"; // TRIPS L1.5a1c ◂
import { DANGER_BOX, NOTE, SOFT_BOX, fmtMoney, inputToMinor, lvbErrorText, minorToInput, useNarrow, type LvbFail } from "./LiveaboardParts";

type T = ReturnType<typeof useTranslations>;
type Res = { ok: boolean } & Partial<LvbFail> & Record<string, unknown>;
/** online = หน้าจองเปิดให้ลูกค้าแล้ว (จองได้ หรือเต็มทุกรอบ) */
export type LvbState = { linked: boolean; online: boolean; failed?: boolean } | null;
const NAME = (n: { th: string; en: string }, locale: string) => (locale === "en" ? n.en || n.th : n.th || n.en);

export default function LiveaboardTab({ unitSlug, productId, syncKey, onState }: { unitSlug: string; productId: string; syncKey: string; onState: (s: LvbState) => void }) {
  const t = useTranslations("trips");
  const locale = useLocale();
  const [vm, setVm] = useState<LiveaboardProductVM | null>(null);
  const [loadErr, setLoadErr] = useState<LvbFail | null>(null);
  const load = useCallback(async () => {
    const r = (await loadLiveaboardProductAction(unitSlug, { productId })) as Res;
    if (r.ok) {
      const v = r as unknown as LiveaboardProductVM;
      setVm(v);
      setLoadErr(null);
      onState({ linked: v.product.vesselId !== null, online: v.online !== null && (v.online.reason === null || v.online.reason === "FULL") });
    } else {
      setLoadErr(r as LvbFail);
      onState({ linked: false, online: false, failed: true });
    }
  }, [unitSlug, productId, onState]);
  useEffect(() => {
    void load();
  }, [load, syncKey]); // syncKey: เผยแพร่/ถอน/เปลี่ยนสกุลจากหัวหน้า ⇒ โหลดสถานะและลิงก์ใหม่

  return (
    <section id="vessel" data-testid="trips-lvb" data-linked={vm ? (vm.product.vesselId ? "1" : "0") : undefined} className="flex min-w-0 flex-col gap-4">
      {!vm ? (
        <p role="status" className={SOFT_BOX}>
          {loadErr ? lvbErrorText(t, locale, loadErr) : t("lvb.loading")}
        </p>
      ) : (
        <>
          <VesselBlock unitSlug={unitSlug} vm={vm} reload={load} />
          {vm.vessel ? <PriceTable unitSlug={unitSlug} vm={vm} reload={load} /> : null}
        </>
      )}
    </section>
  );
}

/** ความกว้างจริงของกล่อง (คอลัมน์กลางของตัวแก้แคบกว่าจอ) ⇒ เลือกวางข้างกัน/ตาราง เมื่อกว้างพอ */
function useWideEl<E extends HTMLElement>(min: number): [RefObject<E | null>, boolean] {
  const ref = useRef<E | null>(null);
  const [wide, setWide] = useState(true);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => setWide(el.getBoundingClientRect().width >= min));
    ro.observe(el);
    setWide(el.getBoundingClientRect().width >= min);
    return () => ro.disconnect();
  }, [min]);
  return [ref, wide];
}

// ═══════════════ B1 เรือของทริปนี้ ═══════════════
function verLines(t: T, ymd: (d: string, w?: boolean) => string, v: LvbVessel) {
  return {
    cur: v.current ? t("lvb.vessel.planInUse", { v: v.current.version, cabins: v.current.cabinCount, n: v.current.sellableBerthCount }) : null,
    next: v.next ? t("lvb.vessel.planNext", { v: v.next.version, date: ymd(v.next.effectiveFrom, false), cabins: v.next.cabinCount, berths: v.next.berthCount }) : null,
  };
}

/** TRIPS L1.5a1c ▸ หน้าจองออนไลน์ของเรือ (มติ Q3): ลิงก์ให้ร้านส่งลูกค้า + เหตุที่ลูกค้ายังจองเองไม่ได้ · เปิดหน้าเรือด้วย <a> (ห้ามลิงก์ฝั่งลูกค้า) ◂ */
function OnlineBox({ vm }: { vm: LiveaboardProductVM }) {
  const t = useTranslations("trips");
  const copier = useCopy();
  const urlRef = useRef<HTMLElement | null>(null);
  const o = vm.online;
  if (!o) return null;
  return (
    <section data-testid="trips-lvb-online" data-reason={o.reason ?? ""} aria-label={t("lvb.online.title")} className={CARD}>
      <h3 className="text-base font-bold">{t(o.reason === "FULL" ? "lvb.online.full" : o.reason ? "lvb.online.closed" : "lvb.online.title")}</h3>
      <p className="text-sm text-[color:var(--color-ink-soft)] [overflow-wrap:anywhere]">{o.reason ? t(`lvb.online.why.${o.reason}`, { currency: vm.product.currency, min: BOOK_HOLD_MIN_SEC / 60 }) : t("lvb.online.send")}</p>
      {o.url ? (
        <>
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <code ref={urlRef} data-testid="trips-lvb-online-url" className="min-w-0 flex-1 basis-64 select-all rounded-lg bg-[color:var(--color-surface-2)] px-3 py-2.5 font-mono text-[12.5px] leading-snug text-[color:var(--color-ink)] [overflow-wrap:anywhere]">
              {o.url}
            </code>
            <CopyButton id="lvb-online" text={o.url} testid="trips-lvb-online-copy" target={() => urlRef.current} copier={copier} />
            <a data-testid="trips-lvb-online-open" href={o.url} target="_blank" rel="noreferrer" className={`${BTN} shrink-0`}>
              {t("lvb.online.open")}
            </a>
          </div>
          <ManualCopyNote show={copier.copied("lvb-online") === "manual"} />
        </>
      ) : null}
      {o.notes.map((n) => (
        <p key={n} data-testid="trips-lvb-online-note" data-code={n} role="note" className={DANGER_BOX}>
          ⚠ {t(`lvb.online.note.${n}`)}
        </p>
      ))}
      {vm.product.status === "ACTIVE" ? (
        <p data-testid="trips-lvb-online-hold" className="text-sm text-[color:var(--color-muted)] [overflow-wrap:anywhere]">
          {t("lvb.online.holdNote")}
        </p>
      ) : null}
    </section>
  );
}

function VesselBlock({ unitSlug, vm, reload }: { unitSlug: string; vm: LiveaboardProductVM; reload: () => Promise<void> }) {
  const t = useTranslations("trips");
  const locale = useLocale();
  const ymd = useYmd();
  const router = useRouter();
  const narrow = useNarrow();
  const p = vm.product;
  const v = vm.vessel;
  const canEdit = vm.flags.canEditProduct && !narrow;
  const [boxRef, wideBox] = useWideEl<HTMLDivElement>(860);
  const [choosing, setChoosing] = useState(false);
  const [pick, setPick] = useState<string>(vm.vesselChoices.find((c) => c.id !== p.vesselId)?.id ?? "");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<{ code: string; text: string } | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const linkable = p.status === "DRAFT" && p.sourceKind === "OWN";
  const showChooser = !v || choosing;
  const choices = vm.vesselChoices.filter((c) => c.id !== p.vesselId);
  const picked = choices.find((c) => c.id === pick) ?? null;

  const act = async (vesselId: string | null, name: string) => {
    if (busy) return;
    setBusy(true);
    setErr(null);
    setToast(null);
    try {
      const r = (await setProductVesselAction(unitSlug, { productId: p.id, vesselId })) as Res;
      if (!r.ok) {
        setErr({ code: String(r.code ?? ""), text: lvbErrorText(t, locale, r as LvbFail) });
        return;
      }
      setChoosing(false);
      setToast(vesselId ? t("lvb.vessel.linkedToast", { name }) : t("lvb.vessel.unlinkedToast"));
      await reload();
      router.refresh();
    } catch {
      setErr({ code: "FAILED", text: t("common.failed") });
    } finally {
      setBusy(false);
    }
  };

  const chooser = (
    <div className="flex min-w-0 flex-col gap-2">
      {choices.length === 0 ? <p className={SOFT_BOX}>{t("lvb.vessel.noChoices")}</p> : null}
      <div role="radiogroup" aria-label={t("lvb.vessel.title")} className="flex min-w-0 flex-col gap-2">
        {choices.map((c) => {
          const on = c.id === pick;
          const l = verLines(t, ymd, c);
          return (
            <label
              key={c.id}
              data-testid="trips-lvb-vessel-choice"
              data-vessel={c.id}
              className={`flex min-h-11 min-w-0 cursor-pointer items-start gap-3 rounded-xl px-3 py-2.5 ${on ? "border-2 border-[color:var(--color-ink)]" : "border border-[color:var(--color-line)]"}`}
            >
              <input type="radio" name={`lvb-vessel-${p.id}`} className="mt-1 h-4 w-4 shrink-0" checked={on} disabled={!canEdit || !linkable} onChange={() => setPick(c.id)} />
              <span className="flex min-w-0 flex-col gap-0.5 text-sm [overflow-wrap:anywhere]">
                <span className="flex flex-wrap items-center gap-2">
                  <b className="text-[color:var(--color-ink)]">{NAME(c.name, locale)}</b>
                  <span className="rounded border border-[color:var(--color-line)] px-1.5 text-xs text-[color:var(--color-muted)]">{c.code}</span>
                </span>
                {l.cur ? <span className="text-[color:var(--color-ink-soft)]">{l.cur}</span> : null}
                {l.next ? <span className="text-[color:var(--color-ink-soft)]">{l.next}</span> : null}
                {!c.current && !c.next ? <span className="text-[color:var(--color-ink-soft)]">{t("lvb.vessel.noPlan")}</span> : null}
              </span>
            </label>
          );
        })}
      </div>
      <p className="text-sm text-[color:var(--color-muted)]">
        {t("lvb.vessel.archivedHidden")} ·{" "}
        <Link href={`/app/u/${unitSlug}/trips/products/vessels`} className="text-[color:var(--color-accent)] underline">
          {t("lvb.vessel.manage")}
        </Link>
      </p>
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        {vm.flags.canEditProduct ? (
          <button type="button" data-testid="trips-lvb-vessel-link" className={`${BTN_PRIMARY} max-sm:hidden`} disabled={busy || !linkable || !picked || narrow} onClick={() => picked && void act(picked.id, NAME(picked.name, locale))}>
            {picked ? t("lvb.vessel.link", { name: NAME(picked.name, locale) }) : t("lvb.vessel.pick")}
          </button>
        ) : null}
        {v && choosing ? (
          <button type="button" className={`${BTN} max-sm:hidden`} disabled={busy} onClick={() => setChoosing(false)}>
            {t("lvb.vessel.cancel")}
          </button>
        ) : null}
        <span data-testid="trips-lvb-draftonly" className="text-sm text-[color:var(--color-muted)]">
          {p.sourceKind !== "OWN" ? t("lvb.vessel.ownOnly") : t("lvb.vessel.draftOnly")}
        </span>
      </div>
    </div>
  );

  const side = v ? (
    <section className={`${CARD} ${wideBox ? "w-80 shrink-0" : ""}`} aria-label={t("lvb.types.title")}>
      <h3 className="text-base font-bold">{t("lvb.types.title")}</h3>
      {vm.cabinTypes.length === 0 ? <p className="text-sm text-[color:var(--color-muted)]">{t("lvb.types.none")}</p> : null}
      <ul className="flex min-w-0 flex-col">
        {vm.cabinTypes.map((ct, i) => {
          const more = ct.inNext.cabins - ct.inCurrent.cabins;
          return (
            <li key={ct.cabinTypeId} className={`flex min-w-0 items-start justify-between gap-2 py-2 text-sm ${i ? "border-t border-[color:var(--color-line)]" : ""}`}>
              <span className="min-w-0 [overflow-wrap:anywhere]">
                <b className="text-[color:var(--color-ink)]">{NAME(ct.name, locale)}</b>
                <span className="text-[color:var(--color-muted)]"> · {ct.code}</span>
                {ct.inCurrent.cabins === 0 && v.next ? (
                  <span className="ml-1 inline-block rounded border border-[color:var(--color-accent)] px-1 text-xs text-[color:var(--color-accent)]">{t("lvb.types.nextOnly", { date: ymd(v.next.effectiveFrom, false) })}</span>
                ) : more > 0 && v.next ? (
                  <span className="ml-1 inline-block rounded border border-[color:var(--color-accent)] px-1 text-xs text-[color:var(--color-accent)]">{t("lvb.types.nextAdds", { n: more, date: ymd(v.next.effectiveFrom, false) })}</span>
                ) : null}
              </span>
              <span className="shrink-0 text-[color:var(--color-ink-soft)]">{t("lvb.types.berthsN", { n: ct.inCurrent.cabins ? ct.inCurrent.berths : ct.inNext.berths })}</span>
            </li>
          );
        })}
      </ul>
      <p className="text-sm text-[color:var(--color-muted)]">{t("lvb.types.pricesBelow")}</p>
    </section>
  ) : (
    <section className={`${CARD} ${wideBox ? "w-80 shrink-0" : ""}`} aria-label={t("lvb.what.title")}>
      <h3 className="text-base font-bold">{t("lvb.what.title")}</h3>
      <ul className="flex min-w-0 flex-col text-sm">
        {(["cap", "price", "clash", "online"] as const).map((k, i) => (
          <li key={k} className={`flex min-w-0 flex-col py-2 ${i ? "border-t border-[color:var(--color-line)]" : ""}`}>
            <b className="text-[color:var(--color-ink)]">{t(`lvb.what.${k}`)}</b>
            <span className="text-[color:var(--color-ink-soft)]">{t(`lvb.what.${k}Body`)}</span>
          </li>
        ))}
      </ul>
    </section>
  );

  return (
    <>
      {v ? (
        <OnlineBox vm={vm} />
      ) : null}
      {toast ? (
        <p role="status" className="rounded-xl bg-[color:var(--color-ink)] px-4 py-3 text-sm text-[color:var(--color-surface)]">
          ✓ {toast}
        </p>
      ) : null}
      <div ref={boxRef} className={`flex min-w-0 gap-4 ${wideBox ? "flex-row items-start" : "flex-col"}`}>
        <section className={`${CARD} min-w-0 flex-1`} aria-label={t("lvb.vessel.title")}>
          <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
            <h3 className="min-w-0 text-base font-bold [overflow-wrap:anywhere]">{v ? `${t("lvb.vessel.title")} · ${NAME(v.name, locale)}` : t("lvb.vessel.title")}</h3>
            <span className="rounded-md border border-[color:var(--color-line)] px-2 py-0.5 text-sm text-[color:var(--color-ink-soft)]">{v ? `✓ ${t("lvb.vessel.linked")}` : t("lvb.vessel.none")}</span>
          </div>
          {!v ? <p className="text-sm text-[color:var(--color-ink-soft)]">{t("lvb.vessel.seatMode")}</p> : null}
          {v ? (
            <div data-testid="trips-lvb-vessel-current" data-vessel={v.id} className="flex min-w-0 flex-col gap-1.5 text-sm">
              <span className="flex flex-wrap items-center gap-2">
                <b className="text-[color:var(--color-ink)]">{NAME(v.name, locale)}</b>
                <span className="rounded border border-[color:var(--color-line)] px-1.5 text-xs text-[color:var(--color-muted)]">{v.code}</span>
              </span>
              {v.status !== "ACTIVE" ? <p className={DANGER_BOX}>{t("lvb.vessel.archived")}</p> : null}
              {v.current ? (
                <span data-testid="trips-lvb-plan-current" data-version={v.current.version} className="text-[color:var(--color-ink-soft)] [overflow-wrap:anywhere]">
                  {t("lvb.vessel.planInUse", { v: v.current.version, cabins: v.current.cabinCount, n: v.current.sellableBerthCount })}
                </span>
              ) : null}
              {v.next ? (
                <span data-testid="trips-lvb-plan-next" data-version={v.next.version} className="text-[color:var(--color-ink-soft)] [overflow-wrap:anywhere]">
                  {t("lvb.vessel.planNext", { v: v.next.version, date: ymd(v.next.effectiveFrom, false), cabins: v.next.cabinCount, berths: v.next.berthCount })}
                </span>
              ) : null}
              {!v.current && !v.next ? <span className="text-[color:var(--color-ink-soft)]">{t("lvb.vessel.noPlan")}</span> : null}
              <div className="mt-1 flex min-w-0 flex-wrap items-center gap-2">
                <Link href={`/app/u/${unitSlug}/trips/products/vessels/${encodeURIComponent(v.id)}`} className={BTN}>
                  {t("lvb.vessel.openPlan")}
                </Link>
                {vm.flags.canEditProduct ? (
                  <>
                    <button type="button" data-testid="trips-lvb-vessel-change" className={`${BTN} max-sm:hidden`} disabled={busy || !canEdit} onClick={() => setChoosing(true)}>
                      {t("lvb.vessel.change")}
                    </button>
                    <button type="button" data-testid="trips-lvb-vessel-unlink" className={`${BTN} text-[color:var(--color-danger)] max-sm:hidden`} disabled={busy || !canEdit} onClick={() => void act(null, "")}>
                      {t("lvb.vessel.unlink")}
                    </button>
                  </>
                ) : null}
              </div>
              {narrow && vm.flags.canEditProduct ? <p className="text-sm text-[color:var(--color-muted)]">{t("lvb.vessel.mobileView")}</p> : null}
            </div>
          ) : null}
          {showChooser ? chooser : null}
          {err ? (
            <p data-testid="trips-lvb-error" data-code={err.code} role="alert" className={DANGER_BOX}>
              {err.text}
            </p>
          ) : null}
          {v && vm.warnings.length ? (
            <div className="flex min-w-0 flex-col gap-2">
              {vm.warnings.map((w) => (
                <p key={w.code} data-testid="trips-lvb-warning" data-code={w.code} role="note" className={w.code === "CABIN_PRICES_OTHER_VESSEL" ? "rounded-lg border border-[color:var(--color-ink)] px-3 py-2 text-sm text-[color:var(--color-ink)] [overflow-wrap:anywhere]" : DANGER_BOX}>
                  ⚠ {t(`lvb.warn.${w.code}`, { n: w.n ?? 0 })}
                </p>
              ))}
            </div>
          ) : null}
        </section>
        {side}
      </div>
    </>
  );
}

// ═══════════════ B2 ราคาเคบิน ═══════════════
type Cell = { state: "set" | "inherit" | "none"; own: LvbPrice | null; shown: number | null; hint: string | null };

function PriceTable({ unitSlug, vm, reload }: { unitSlug: string; vm: LiveaboardProductVM; reload: () => Promise<void> }) {
  const t = useTranslations("trips");
  const locale = useLocale();
  const ymd = useYmd();
  const [tableRef, wideTable] = useWideEl<HTMLElement>(560 + 120 * vm.paxTypes.filter((x) => x.active).length);
  const narrow = !wideTable;
  const cur = vm.product.currency;
  const canEdit = vm.flags.canEditPrice;
  const [season, setSeason] = useState<string | null>(null);
  const [dirty, setDirty] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [applied, setApplied] = useState<null | { created: { cabinTypeId: string }[]; skipped: { cabinTypeId: string; reason: string }[] }>(null);
  const pax = vm.paxTypes.filter((x) => x.active);
  const cols: { id: string | null; key: string; label: string }[] = [{ id: null, key: "ALL", label: t("lvb.price.everyone") }, ...pax.map((x) => ({ id: x.id, key: x.id, label: NAME(x.label, locale) || x.code }))];
  const typeName = useMemo(() => new Map(vm.cabinTypes.map((c) => [c.cabinTypeId, NAME(c.name, locale)])), [vm.cabinTypes, locale]);

  // MJ-2: ตารางนี้แสดง/แก้/ล้างเฉพาะแถวไม่มีเงื่อนไข (ตัวเลือก/วันในสัปดาห์/ช่วงจอง/ช่วงเดินทาง) — แถวมีเงื่อนไขบอกเป็นจำนวน ไม่ถูกทับหรือลบจากตาราง
  const rowOf = (lvl: string | null, type: string, p: string | null) =>
    vm.prices.find((r) => !r.conditional && r.cabinTypeId === type && r.seasonId === lvl && r.departureId === null && r.paxTypeId === p && r.currency === cur) ?? null;
  const condN = (type: string) => vm.prices.filter((r) => r.conditional && r.cabinTypeId === type && r.departureId === null).length;
  // MJ-1: ราคาที่ใช้จริงของช่อง = ผลแกนคิดราคาจากตัวอ่าน (vm.effective · รวมเด็ก %) — จอไม่คิดเอง
  const effOf = (type: string, p: string) => vm.effective.find((e) => e.level === (season ?? "base") && e.cabinTypeId === type && e.paxTypeId === p) ?? null;
  const cellOf = (type: string, p: string | null): Cell => {
    const own = rowOf(season, type, p);
    if (own) return { state: "set", own, shown: own.amountMinor, hint: null };
    if (p === null) {
      // ช่อง "ทุกคน" ของฤดู: ไม่มีแถวของฤดู ⇒ ใช้ช่อง "ทุกคน" ของราคาฐาน (ถ้ามี)
      const all = season !== null ? rowOf(null, type, null) : null;
      return all ? { state: "inherit", own: null, shown: all.amountMinor, hint: t("lvb.price.inheritBase", { amount: fmtMoney(all.amountMinor, cur) }) } : { state: "none", own: null, shown: null, hint: null };
    }
    const e = effOf(type, p);
    if (!e) return { state: "none", own: null, shown: null, hint: null };
    const ref = vm.prices.find((r) => r.id === e.refId) ?? null;
    const amount = fmtMoney(e.unitMinor, cur);
    const hint =
      e.note === "CHILD_PCT"
        ? t("lvb.price.inheritChild", { amount })
        : ref && ref.paxTypeId === null
          ? t(ref.seasonId ? "lvb.price.inheritSeasonAll" : "lvb.price.inheritAll", { amount })
          : t("lvb.price.inheritBase", { amount });
    return { state: "inherit", own: null, shown: e.unitMinor, hint };
  };
  const keyOf = (type: string, p: string | null) => `${season ?? "base"}|${type}|${p ?? "ALL"}`;
  // mn-9: ค่าที่พิมพ์กลับเป็นค่าเดิม (หรือว่างบนช่องที่ไม่มีราคา) ไม่นับว่าแก้
  const changed = (k: string) => {
    const [, type, pk] = k.split("|");
    const own = rowOf(season, type ?? "", pk === "ALL" ? null : (pk ?? null));
    const text = (dirty[k] ?? "").trim();
    return own ? text !== minorToInput(own.amountMinor) : text !== "";
  };
  const dirtyHere = Object.keys(dirty).filter((k) => k.startsWith(`${season ?? "base"}|`) && changed(k));
  const removeN = dirtyHere.filter((k) => (dirty[k] ?? "").trim() === "").length;

  const save = async () => {
    if (busy || dirtyHere.length === 0) return;
    setBusy(true);
    setErr(null);
    setSaved(false);
    const done: string[] = [];
    try {
      for (const k of dirtyHere) {
        const [, type, pk] = k.split("|");
        const p = pk === "ALL" ? null : (pk ?? null);
        const text = (dirty[k] ?? "").trim();
        const own = rowOf(season, type ?? "", p);
        let r: Res | null = null;
        if (text === "") {
          if (own) r = (await removePriceAction(unitSlug, { id: own.id, reason: t("lvb.price.removeReason") })) as Res;
        } else {
          const amount = inputToMinor(text);
          if (amount === null) {
            setErr(t("lvb.err.INVALID_INPUT"));
            break;
          }
          r = (await setPriceAction(unitSlug, { productId: vm.product.id, cabinTypeId: type, paxTypeId: p, seasonId: season, currency: cur, amountMinor: amount })) as Res;
        }
        if (r && !r.ok) {
          setErr(lvbErrorText(t, locale, r as LvbFail));
          break;
        }
        done.push(k);
      }
      if (done.length === dirtyHere.length) setSaved(true);
    } catch {
      setErr(t("common.failed"));
    } finally {
      // ล้างเฉพาะช่องที่สำเร็จ แล้วโหลดใหม่เสมอ (ทั้งสำเร็จและล้ม · mn-9)
      setDirty((d) => Object.fromEntries(Object.entries(d).filter(([k]) => !done.includes(k))));
      await reload().catch(() => undefined);
      setBusy(false);
    }
  };
  const apply = async () => {
    if (busy) return;
    setBusy(true);
    setErr(null);
    setApplied(null);
    try {
      const r = (await applyCabinBasePricesAction(unitSlug, { productId: vm.product.id, seasonId: season })) as Res;
      if (!r.ok) {
        setErr(lvbErrorText(t, locale, r as LvbFail));
        return;
      }
      setApplied({ created: (r.created as { cabinTypeId: string }[]) ?? [], skipped: (r.skipped as { cabinTypeId: string; reason: string }[]) ?? [] });
      await reload();
    } catch {
      setErr(t("common.failed"));
    } finally {
      setBusy(false);
    }
  };

  // Q7: ปุ่มใช้ราคาประเภทซ่อนเมื่อราคาประเภทเป็นคนละสกุลกับสินค้า
  const typeCurs = [...new Set(vm.cabinTypes.filter((c) => c.basePriceMinor !== null && c.currency).map((c) => String(c.currency)))];
  const applyHidden = typeCurs.length > 0 && !typeCurs.includes(cur);
  const gapTypes = [...new Set(vm.priceGaps.map((g) => g.cabinTypeId))];
  const seasonObj = vm.seasons.find((s) => s.id === season) ?? null;
  const seasonAllOnly = season !== null && vm.cabinTypes.some((c) => rowOf(season, c.cabinTypeId, null) && !pax.some((x) => rowOf(season, c.cabinTypeId, x.id)));

  const input = (type: string, p: string | null, c: Cell, label: string) => {
    const k = keyOf(type, p);
    const val = dirty[k] ?? (c.own ? minorToInput(c.own.amountMinor) : "");
    return (
      <input
        aria-label={t("lvb.price.inputAria", { type: typeName.get(type) ?? "", pax: label })}
        inputMode="decimal"
        className={`input min-h-11 w-28 min-w-0 text-sm ${c.state === "set" ? "font-bold" : ""} ${dirty[k] !== undefined ? "border-[color:var(--color-accent)]" : ""}`}
        value={val}
        disabled={busy}
        onChange={(e) => setDirty((d) => ({ ...d, [k]: e.target.value }))}
        onKeyDown={(e) => {
          if (e.key === "Enter") void save();
        }}
      />
    );
  };
  const cellBody = (type: string, col: (typeof cols)[number]) => {
    const c = cellOf(type, col.id);
    return (
      <div data-testid="trips-lvb-price-cell" data-type={type} data-pax={col.key} data-state={c.state} className="flex min-w-0 flex-col gap-1">
        {canEdit ? input(type, col.id, c, col.label) : c.state === "set" && c.shown !== null ? <b className="text-[color:var(--color-ink)]">{fmtMoney(c.shown, cur)}</b> : null}
        {c.state === "set" && canEdit && c.shown !== null ? <span className="sr-only">{fmtMoney(c.shown, cur)}</span> : null}
        {c.state === "inherit" ? <span className="text-xs text-[color:var(--color-muted)]">{c.hint}</span> : null}
        {c.state === "none" ? (col.id === null && gapTypes.includes(type) ? <span className="w-fit rounded-md border border-dashed border-[color:var(--color-danger)] px-1.5 text-xs font-bold text-[color:var(--color-danger)]">{t("lvb.price.none")}</span> : <span className="text-xs text-[color:var(--color-muted)]">— {t("lvb.price.none")}</span>) : null}
      </div>
    );
  };
  const planText = (c: LiveaboardProductVM["cabinTypes"][number]) =>
    c.inCurrent.cabins ? t("lvb.price.inPlan", { cabins: c.inCurrent.cabins, berths: c.inCurrent.berths }) : t("lvb.price.nextPlan", { cabins: c.inNext.cabins });

  return (
    <section ref={tableRef} data-testid="trips-lvb-prices" data-currency={cur} className={CARD} aria-label={t("lvb.price.title")}>
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
        <h3 className="text-base font-bold">
          {t("lvb.price.title")} <span className="text-sm font-normal text-[color:var(--color-muted)]">{t("lvb.price.perPerson", { currency: cur })}</span>
        </h3>
        {canEdit && !applyHidden ? (
          <button type="button" data-testid="trips-lvb-price-apply" className={BTN} disabled={busy} onClick={() => void apply()}>
            {t("lvb.price.apply")}
          </button>
        ) : null}
      </div>
      {canEdit && applyHidden ? (
        <p data-testid="trips-lvb-apply-hidden" className={SOFT_BOX}>
          {t("lvb.price.applyHidden", { typeCur: typeCurs.join(", "), cur })}
        </p>
      ) : null}
      <div role="tablist" aria-label={t("lvb.price.title")} className="flex min-w-0 flex-wrap gap-1 rounded-xl bg-[color:var(--color-surface-2)] p-1">
        {[{ id: null as string | null, label: t("lvb.price.base") }, ...vm.seasons.map((s) => ({ id: s.id as string | null, label: `${s.name} · ${ymd(s.dateStart, false)}–${ymd(s.dateEnd, false)}` }))].map((s) => (
          <button
            key={s.id ?? "base"}
            type="button"
            role="tab"
            aria-selected={season === s.id}
            data-testid="trips-lvb-season"
            data-season={s.id ?? "base"}
            className={`min-h-11 rounded-lg px-3 text-sm ${season === s.id ? "bg-[color:var(--color-surface)] font-bold text-[color:var(--color-ink)] shadow-sm" : "text-[color:var(--color-ink-soft)]"}`}
            onClick={() => setSeason(s.id)}
          >
            {s.label}
          </button>
        ))}
        <span className="inline-flex min-h-11 items-center px-3 text-sm text-[color:var(--color-muted)]">{t("lvb.price.depOnly")}</span>
      </div>
      {vm.fxMissing ? (
        <p data-testid="trips-lvb-fxmissing" role="note" className={DANGER_BOX}>
          ⚠ {t("lvb.price.fxMissing", { currency: cur })}
        </p>
      ) : null}
      {vm.gapError ? (
        <p data-testid="trips-lvb-gaperror" role="alert" className={DANGER_BOX}>
          ⚠ {t("lvb.price.gapError", { code: vm.gapError })}
        </p>
      ) : gapTypes.length ? (
        <div data-testid="trips-lvb-gaps" data-n={gapTypes.length} role="note" className={DANGER_BOX}>
          <b>⚠ {t("lvb.price.gaps", { n: gapTypes.length })}</b>
          <span className="block text-[color:var(--color-ink-soft)]">{t("lvb.price.gapsLong", { list: gapTypes.map((g) => typeName.get(g) ?? g).join(" · ") })}</span>
        </div>
      ) : vm.cabinTypes.length ? (
        <p className={SOFT_BOX}>✓ {t("lvb.price.allSet")}</p>
      ) : null}
      {seasonAllOnly ? <p className={NOTE}>{t("lvb.price.seasonAllHint")}</p> : null}
      {applied ? (
        <div data-testid="trips-lvb-apply-result" data-created={applied.created.length} data-skipped={applied.skipped.length} role="status" className="flex min-w-0 flex-col gap-2 rounded-xl border border-[color:var(--color-line)] px-3 py-2 text-sm">
          <b className="text-[color:var(--color-ink)]">
            {t("lvb.price.applyTitle", { season: seasonObj ? seasonObj.name : t("lvb.price.base") })} · {t("lvb.price.applyResult", { n: applied.created.length, m: applied.skipped.length })}
          </b>
          <ul className="flex min-w-0 flex-col gap-1">
            {applied.created.map((c) => (
              <li key={`c${c.cabinTypeId}`} className="[overflow-wrap:anywhere]">
                ✓ {typeName.get(c.cabinTypeId) ?? c.cabinTypeId} · {t("lvb.price.created")}
              </li>
            ))}
            {applied.skipped.map((s) => (
              <li key={`s${s.cabinTypeId}`} className="text-[color:var(--color-ink-soft)] [overflow-wrap:anywhere]">
                × {typeName.get(s.cabinTypeId) ?? s.cabinTypeId} · {t(`lvb.price.skip.${s.reason}`)}
              </li>
            ))}
          </ul>
          <span className="text-[color:var(--color-muted)]">{t("lvb.price.applyRepeat")}</span>
          <button type="button" className={`${BTN} w-fit`} onClick={() => setApplied(null)}>
            {t("lvb.price.done")}
          </button>
        </div>
      ) : null}
      {narrow ? (
        <ul className="flex min-w-0 flex-col gap-2">
          {vm.cabinTypes.map((c) => (
            <li key={c.cabinTypeId} data-testid="trips-lvb-price-row" data-type={c.cabinTypeId} className="flex min-w-0 flex-col gap-2 rounded-xl border border-[color:var(--color-line)] p-3">
              <div className="min-w-0 text-sm [overflow-wrap:anywhere]">
                <b className="text-[color:var(--color-ink)]">{NAME(c.name, locale)}</b> <span className="text-xs text-[color:var(--color-muted)]">{c.code}</span>
                <span className="block text-[color:var(--color-ink-soft)]">{planText(c)}</span>
                {condN(c.cabinTypeId) ? <span data-testid="trips-lvb-conditional" className="block text-xs text-[color:var(--color-note-ink)]">{t("lvb.price.conditionalN", { n: condN(c.cabinTypeId) })}</span> : null}
              </div>
              {cols.map((col) => (
                <div key={col.key} className="flex min-w-0 items-start justify-between gap-2 text-sm">
                  <span className="min-w-0 pt-2 text-[color:var(--color-ink-soft)] [overflow-wrap:anywhere]">{col.label}</span>
                  {cellBody(c.cabinTypeId, col)}
                </div>
              ))}
            </li>
          ))}
        </ul>
      ) : (
        <div className="relative min-w-0 overflow-x-auto">
          <table className="w-full min-w-0 border-collapse">
            <thead>
              <tr className="border-b border-[color:var(--color-line)]">
                <th className={TH}>{t("lvb.price.colType")}</th>
                <th className={TH}>{t("lvb.price.colPlan")}</th>
                {cols.map((col) => (
                  <th key={col.key} className={TH}>
                    {col.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {vm.cabinTypes.map((c) => (
                <tr key={c.cabinTypeId} data-testid="trips-lvb-price-row" data-type={c.cabinTypeId} className="border-b border-[color:var(--color-line)] last:border-b-0">
                  <td className={TD}>
                    <b>{NAME(c.name, locale)}</b> <span className="text-xs text-[color:var(--color-muted)]">{c.code}</span>
                    <span className="block text-xs text-[color:var(--color-muted)]">{c.vesselId ? t("lvb.price.vesselOnly") : t("lvb.price.shared")}</span>
                    {condN(c.cabinTypeId) ? <span data-testid="trips-lvb-conditional" className="block max-w-56 text-xs text-[color:var(--color-note-ink)]">{t("lvb.price.conditionalN", { n: condN(c.cabinTypeId) })}</span> : null}
                  </td>
                  <td className={`${TD} whitespace-nowrap text-[color:var(--color-ink-soft)]`}>{planText(c)}</td>
                  {cols.map((col) => (
                    <td key={col.key} className={TD}>
                      {cellBody(c.cabinTypeId, col)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {canEdit ? (
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <button type="button" data-testid="trips-lvb-price-save" className={BTN_PRIMARY} disabled={busy || dirtyHere.length === 0} onClick={() => void save()}>
            {removeN ? t("lvb.price.saveMixed", { n: dirtyHere.length - removeN, m: removeN }) : dirtyHere.length ? t("lvb.price.saveN", { n: dirtyHere.length }) : t("lvb.price.save")}
          </button>
          <span className="text-sm text-[color:var(--color-muted)]">{saved ? `✓ ${t("lvb.price.saved")}` : t("lvb.price.editHint")}</span>
        </div>
      ) : (
        <p className={SOFT_BOX}>{t("lvb.price.readOnly")}</p>
      )}
      {err ? (
        <p role="alert" className={DANGER_BOX}>
          {err}
        </p>
      ) : null}
      <p className="text-sm text-[color:var(--color-muted)]">{t("lvb.price.empty")}</p>
      <p className="text-sm text-[color:var(--color-muted)]">{t("lvb.price.order")}</p>
    </section>
  );
}
