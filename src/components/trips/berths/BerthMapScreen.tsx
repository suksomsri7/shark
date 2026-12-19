"use client";
// TRIPS L1.4 b1 ▸ จอผังเตียงของรอบ ฝั่งร้าน (ภาพ 08b · ฉาก B1 ผังที่ว่าง · B2 กล่องจองเหมาเคบิน · B3 แผง hold) — ใบ L1.4-current §6.1 §6.2
//   🔴 ตัวเลขทุกตัวมาจากบริการ (ผัง · ราคาตั้ง · ใบเสนอ) · ไม่คิดราคา/ความจุเอง · ทุกจุดเรียก action ผ่าน guarded() — ไม่ได้คำตอบ ⇒ "ไม่ทราบผล ให้ดูผังก่อนทำซ้ำ"
//   b2 ▸ B4 ขายแยกเตียง/แชร์ (ห้องที่มีผู้เข้าพักแล้วเลือกเตียงที่ว่าง · ห้องว่างสลับทั้งห้อง/แยกเตียงในกล่องจอง) · B4c · B6 · หนี้ b1: ไม่มีป้าย "แยกเตียง · เต็ม"
//   🔴 ไม่วาด: hold เอเจนซี่ (L1.12) · โควตา · ยอดเงินรายเคบิน/ลำ · ชื่อแขก · ย้าย/อัปเกรด
//   มือถือ (≤ 640): ดูผัง + ถือทีละห้อง / ต่ออายุ / ปล่อย เท่านั้น (ไม่มีแยกเตียง/ช่องเพศ/กล่องยืนยันแชร์ — บอกให้ใช้จอใหญ่)
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { loadBerthsAction } from "@/app/app/u/[unitSlug]/trips/departures/[departureId]/berths/actions";
import { useNarrow } from "../LiveaboardParts";
import { BTN } from "../ProductsScreenParts";
import type { BerthMapC, CabinC } from "./berth-types";
import { STRIPES, bedClass, guarded, money, nameOf, useAt } from "./berth-ui";
import BookBox, { bedsOf, type PickState } from "./BerthBook";
import HoldPanel from "./BerthHold";
import { byBedOk, freeMains } from "./BerthShare";

export type Notice = { tone: "ok" | "err" | "unknown"; text: string; link?: { href: string; label: string } } | null;
type Focus = { kind: "hold"; holdId: string; cabinId: string } | { kind: "info"; cabinId: string } | null;

const mainsOf = (c: CabinC) => c.berths.filter((b) => b.bedKind !== "EXTRA");
function cabinState(c: CabinC): "FREE" | "HELD" | "SOLD" | "MIXED" | "BLOCKED" {
  const ms = mainsOf(c);
  if (ms.length && ms.every((b) => b.status === "SOLD")) return "SOLD";
  if (ms.some((b) => b.status === "HELD")) return "HELD";
  if (c.sale.canWhole) return "FREE";
  if (ms.some((b) => b.status === "BLOCKED")) return "BLOCKED";
  return "MIXED";
}

export default function BerthMapScreen({ unitSlug, initial }: { unitSlug: string; initial: BerthMapC }) {
  const t = useTranslations("trips");
  const locale = useLocale();
  const at = useAt();
  const narrow = useNarrow();
  const [map, setMap] = useState<BerthMapC>(initial);
  const [focus, setFocus] = useState<Focus>(null);
  const [picks, setPicks] = useState<PickState>({});
  const [notice, setNotice] = useState<Notice>(null);
  const [planChanged, setPlanChanged] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const h = map.header;
  const canSell = map.can.hold && map.can.confirm;
  const cabins = useMemo(() => map.decks.flatMap((d) => d.cabins), [map]);
  const cabinById = useMemo(() => new Map(cabins.map((c) => [c.cabinId, c])), [cabins]);
  const heldRooms = useMemo(() => new Set(Object.keys(map.holds)).size, [map]);

  /** โหลดผังใหม่ (หลังทุกการเขียน · ปุ่มโหลดใหม่ · หลังไม่ทราบผล) — ผังเปลี่ยนรุ่น ⇒ ป้ายบอก (G10) */
  const reload = useCallback(async (): Promise<BerthMapC | null> => {
    setLoading(true);
    const g = await guarded(() => loadBerthsAction(unitSlug, { departureId: h.departureId }));
    setLoading(false);
    if (g.kind === "unknown" || !g.r.ok) {
      setNotice({ tone: "unknown", text: t("lvb.berth.unknown") });
      return null;
    }
    const next = g.r.map;
    if (next.header.versionId !== map.header.versionId) setPlanChanged(next.header.version);
    setMap(next);
    // เลือกไว้แต่ไม่ว่างแล้ว ⇒ เอาออก (แยกเตียง: ตัดเตียงที่ไม่ว่างแล้ว) · hold ที่โฟกัสหายไป ⇒ ปิดแผง
    const nc = new Map(next.decks.flatMap((d) => d.cabins).map((c) => [c.cabinId, c]));
    setPicks((p) =>
      Object.fromEntries(
        Object.entries(p).flatMap(([id, v]) => {
          const c = nc.get(id);
          if (!c) return [];
          if (v.mode === "BERTH") {
            if (!byBedOk(c)) return [];
            const free = new Set(freeMains(c).map((b) => b.unitId));
            const beds = (v.beds ?? []).filter((u) => free.has(u));
            return [[id, { ...v, beds, sex: Object.fromEntries(Object.entries(v.sex ?? {}).filter(([u]) => free.has(u))) }]];
          }
          return c.sale.canWhole ? [[id, v]] : [];
        }),
      ),
    );
    setFocus((f) => (f?.kind === "hold" && !next.holds[f.holdId] ? null : f));
    return next;
  }, [unitSlug, h.departureId, map.header.versionId, t]);

  // m4: ย่อเป็นจอเล็กขณะมีห้องแยกเตียงในรายการ ⇒ ตัดออก + แถบแจ้ง (มือถือขายแยกเตียงไม่ได้)
  const hasBerthPick = Object.values(picks).some((v) => v.mode === "BERTH");
  useEffect(() => {
    if (!narrow || !hasBerthPick) return;
    const z = setTimeout(() => {
      setPicks((p) => Object.fromEntries(Object.entries(p).filter(([, v]) => v.mode !== "BERTH")));
      setNotice({ tone: "err", text: t("lvb.berth.bybed.narrowDropped") });
    }, 0);
    return () => clearTimeout(z);
  }, [narrow, hasBerthPick, t]);

  // แผงข้างอยู่ใต้ผัง (< xl) ⇒ แตะห้องแล้วเลื่อนให้เห็นแผง (ภาพ 08b มือถือ "แตะห้อง ⇒ แผงด้านล่าง")
  const sideRef = useRef<HTMLElement>(null);
  const showSide = () =>
    setTimeout(() => {
      const el = sideRef.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      if (r.top > window.innerHeight - 80) el.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 60);
  const onCabin = (c: CabinC) => {
    showSide();
    const holdId = c.berths.find((b) => b.status === "HELD" && b.holdId && map.holds[b.holdId])?.holdId;
    // b2: กล่องจองเปิดอยู่ + ห้องนี้มีผู้เข้าพักแต่ขายเตียงที่เหลือได้ ⇒ เพิ่มเข้ากล่อง (แยกเตียง) แทนเปิดแผง hold
    if (holdId && Object.keys(picks).length && !picks[c.cabinId] && canSell && !narrow && byBedOk(c)) {
      pickBerths(c);
      return;
    }
    if (holdId) {
      setFocus({ kind: "hold", holdId, cabinId: c.cabinId });
      setPicks({});
      return;
    }
    // b2: ห้องที่ขายแยกเตียงได้แต่เหมาไม่ได้ (มีผู้เข้าพักแล้ว) ⇒ เลือกเตียงที่ว่าง (จอใหญ่) · มือถือ ⇒ แผงข้อมูล + "ทำที่จอใหญ่"
    if (!c.sale.canWhole && canSell && byBedOk(c) && !narrow) {
      pickBerths(c);
      return;
    }
    if (c.sale.canWhole && canSell) {
      setFocus(null);
      setPicks((p) => {
        if (p[c.cabinId]) {
          const { [c.cabinId]: _drop, ...rest } = p;
          return rest;
        }
        const first = map.paxTypes.find((x) => x.countsCapacity);
        const fresh = { pax: first ? { [first.id]: bedsOf(c) } : {}, extra: false, extraPax: "" };
        return narrow ? { [c.cabinId]: fresh } : { ...p, [c.cabinId]: fresh };
      });
      return;
    }
    setFocus({ kind: "info", cabinId: c.cabinId });
  };

  /** เลือกห้องแบบแยกเตียง (จากผังหรือปุ่ม "ขายเตียงที่ว่าง" ของแผง hold) */
  function pickBerths(c: CabinC) {
    setFocus(null);
    const first = map.paxTypes.find((x) => x.countsCapacity);
    setPicks((p) => ({ ...p, [c.cabinId]: { pax: first ? { [first.id]: 0 } : {}, extra: false, extraPax: "", mode: "BERTH", beds: [], sex: {} } }));
  }

  const priceFrom = (c: CabinC): number | null | undefined => {
    if (!map.prices) return undefined;
    const row = map.prices.byType[c.cabinTypeId];
    if (!row) return null;
    // ราคาของประเภทคนแรกที่นับที่ (ภาพ 08b: ราคานักดำน้ำ/ผู้ใหญ่) · ไม่มีราคา ⇒ ต่ำสุดของประเภทอื่น
    const counting = map.paxTypes.filter((p) => p.countsCapacity);
    const first = counting[0] ? row[counting[0].id] : undefined;
    if (typeof first === "number") return first;
    const xs = counting.map((p) => row[p.id]).filter((v): v is number => typeof v === "number");
    return xs.length ? Math.min(...xs) : null;
  };

  const s = map.summary;
  // ป้ายหัว "แยกเตียง: เพศเดียวกัน · เปิดเก็บเพศแล้ว" (ภาพ 08b share #1) — ค่าตั้งของรอบเดียวกันทุกห้อง ⇒ อ่านจากห้องแยกเตียงห้องแรก
  const shareHead = cabins.find((c) => c.sellPerBerth)?.share ?? null;
  const pickedIds = Object.keys(picks);
  return (
    <section data-testid="berth-screen" data-departure={h.departureId} data-version={h.version ?? ""} className="flex min-w-0 flex-col gap-4">
      <nav className="text-sm text-[color:var(--color-muted)]">
        <Link href={`/app/u/${unitSlug}/trips/departures?dep=${encodeURIComponent(h.departureId)}`} className="underline-offset-2 hover:underline">
          {t("lvb.berth.back")}
        </Link>
        {" › "}
        <span className="[overflow-wrap:anywhere]">{nameOf(h.title, locale)}</span>
      </nav>
      <header className="flex min-w-0 flex-col gap-1">
        <div className="flex min-w-0 flex-col gap-1">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <h1 className="min-w-0 text-xl font-bold text-[color:var(--color-ink)] [overflow-wrap:anywhere]">{t("lvb.berth.title", { title: nameOf(h.title, locale) })}</h1>
            <span data-testid="berth-chip" className="rounded-md border border-[color:var(--color-ink)] px-2 py-0.5 text-xs font-bold text-[color:var(--color-ink)]">
              {t("lvb.berth.chip")}
            </span>
            {shareHead ? (
              <span data-testid="berth-share-mode" className="rounded-md border border-[color:var(--color-line)] px-2 py-0.5 text-xs text-[color:var(--color-ink-soft)]">
                {[t("lvb.berth.share.modeChip", { mode: t(`lvb.berth.share.modeName.${shareHead.mode === "ANY" || shareHead.mode === "SHOP_CONFIRM" ? shareHead.mode : "SAME_GENDER"}`) }), ...(shareHead.mode === "SAME_GENDER" && shareHead.switchOn ? [t("lvb.berth.share.sexOn")] : [])].join(" · ")}
              </span>
            ) : null}
            <button type="button" data-testid="berth-reload" className={`${BTN} ml-auto`} disabled={loading} onClick={() => void reload()}>
              ↻ {t("lvb.berth.reload")}
            </button>
          </div>
          <p data-testid="berth-head" className="flex min-w-0 flex-wrap gap-x-4 gap-y-1 text-sm text-[color:var(--color-ink-soft)]">
            <span>{t("lvb.berth.when", { start: at.full(h.start), end: at.full(h.end) })}</span>
            <span className="[overflow-wrap:anywhere]">⛴ {t("lvb.berth.vessel", { name: nameOf(h.vesselName, locale), v: h.version ?? "—" })}</span>
            {h.homePort ? <span className="[overflow-wrap:anywhere]">{t("lvb.berth.port", { port: h.homePort })}</span> : null}
            <span className="text-[color:var(--color-muted)]">{t("lvb.berth.asOf", { tz: h.tz, time: at.full(map.now) })}</span>
          </p>
        </div>
      </header>

      {planChanged !== null ? (
        <p data-testid="berth-planchanged" role="status" className="rounded-lg border border-[color:var(--color-accent)] px-3 py-2 text-sm text-[color:var(--color-ink)]">
          {t("lvb.berth.planChanged", { v: planChanged })}
        </p>
      ) : null}
      {notice ? (
        <div data-testid={notice.tone === "unknown" ? "berth-unknown" : notice.tone === "err" ? "berth-error" : "berth-toast"} role={notice.tone === "ok" ? "status" : "alert"} className={`flex min-w-0 flex-wrap items-center gap-2 rounded-lg px-3 py-2 text-sm [overflow-wrap:anywhere] ${notice.tone === "ok" ? "bg-[color:var(--color-ink)] text-[color:var(--color-surface)]" : "border border-[color:var(--color-danger)] text-[color:var(--color-danger)]"}`}>
          <span className="min-w-0 flex-1">{notice.text}</span>
          {notice.link ? (
            <Link href={notice.link.href} className="font-bold underline">
              {notice.link.label}
            </Link>
          ) : null}
          <button type="button" aria-label={t("common.close")} className="px-2" onClick={() => setNotice(null)}>
            ×
          </button>
        </div>
      ) : null}
      {!canSell ? (
        <p data-testid="berth-viewonly" className="rounded-lg bg-[color:var(--color-surface-2)] px-3 py-2 text-sm text-[color:var(--color-ink-soft)]">
          {t("lvb.berth.viewOnly")}
        </p>
      ) : null}

      <div data-testid="berth-kpi" data-sold={s.sold} data-held={s.held} data-free={s.free} data-blocked={s.blocked} data-whole={s.freeCabins} className={`grid min-w-0 grid-cols-2 gap-px overflow-hidden rounded-xl border border-[color:var(--color-line)] bg-[color:var(--color-line)] sm:grid-cols-3 ${s.sharedOpen.length ? "lg:grid-cols-6" : "lg:grid-cols-5"}`}>
        <Kpi label={t("lvb.berth.kpi.sold")} value={t("lvb.berth.kpi.soldOf", { n: s.sold, total: s.total })} sub={t("lvb.berth.kpi.beds")} />
        <Kpi label={t("lvb.berth.kpi.held")} value={String(s.held)} sub={t("lvb.berth.kpi.heldRooms", { n: heldRooms })} />
        <Kpi label={t("lvb.berth.kpi.free")} value={String(s.free)} sub={t("lvb.berth.kpi.freeWhole", { n: s.freeCabins })} />
        <Kpi label={t("lvb.berth.kpi.blocked")} value={String(s.blocked)} />
        <Kpi label={t("lvb.berth.kpi.wholeNow")} value={String(s.freeCabins)} sub={cabins.filter((c) => c.sale.canWhole).map((c) => c.code).join(" ")} wide={!s.sharedOpen.length} />
        {s.sharedOpen.length ? <Kpi label={t("lvb.berth.kpi.shared")} value={String(s.sharedOpen.reduce((n, x) => n + x.freeBerths, 0))} sub={t("lvb.berth.kpi.sharedSub", { n: s.sharedOpen.length })} testid="berth-kpi-shared" /> : null}
      </div>

      <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="flex min-w-0 flex-col gap-3">
          {map.decks.map((d) => (
            <div key={d.deckId} data-testid="berth-deck" className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-start">
              <div className="shrink-0 sm:w-24">
                <b className="text-sm text-[color:var(--color-ink)] [overflow-wrap:anywhere]">{nameOf(d.name, locale)}</b>
                <span className="block text-xs text-[color:var(--color-muted)]">{t("lvb.berth.deck.cabins", { n: d.cabins.length })}</span>
              </div>
              <div className="relative min-w-0 flex-1 rounded-2xl border border-[color:var(--color-line)] p-2 md:rounded-r-[56px] md:pr-16">
                <span aria-hidden className="absolute right-4 top-1/2 hidden -translate-y-1/2 text-xs text-[color:var(--color-muted)] md:block">
                  {t("lvb.berth.deck.bow")}
                </span>
              <ul className="grid min-w-0 grid-cols-1 gap-2 min-[420px]:grid-cols-2 md:grid-cols-3 2xl:grid-cols-4">
                {d.cabins.map((c) => (
                  <li key={c.cabinId} className="min-w-0">
                    <CabinCard c={c} map={map} picked={!!picks[c.cabinId]} focused={focus?.cabinId === c.cabinId} price={priceFrom(c)} onClick={() => onCabin(c)} />
                  </li>
                ))}
              </ul>
              </div>
            </div>
          ))}
          <div data-testid="berth-legend" className="flex min-w-0 flex-wrap gap-x-4 gap-y-1 text-xs text-[color:var(--color-ink-soft)]">
            {(["FREE", "HELD", "SOLD", "BLOCKED"] as const).map((st) => (
              <span key={st} className="inline-flex items-center gap-1">
                <span className={bedClass(st, false)} style={st === "BLOCKED" ? STRIPES : undefined}>
                  1
                </span>
                {t(`lvb.berth.st.${st}`)}
              </span>
            ))}
            <span className="inline-flex items-center gap-1">
              <span className={bedClass("FREE", true)}>+</span>
              {t("lvb.berth.st.EXTRA")}
            </span>
          </div>
        </div>

        {narrow && canSell && cabins.some(byBedOk) ? (
          <p data-testid="berth-bybed-large-map" className="rounded-lg bg-[color:var(--color-surface-2)] px-3 py-2 text-xs text-[color:var(--color-ink-soft)] xl:hidden">
            {t("lvb.berth.bybed.largeNote")}
          </p>
        ) : null}
        <aside ref={sideRef} data-testid="berth-side" className="flex min-w-0 scroll-mt-4 flex-col gap-3">
          {focus?.kind === "hold" && map.holds[focus.holdId] ? (
            <HoldPanel
              unitSlug={unitSlug}
              map={map}
              hold={map.holds[focus.holdId]}
              narrow={narrow}
              onClose={() => setFocus(null)}
              onNotice={setNotice}
              reload={reload}
              onSellBeds={canSell && !narrow ? (c) => pickBerths(c) : undefined}
            />
          ) : pickedIds.length ? (
            <BookBox
              unitSlug={unitSlug}
              map={map}
              picks={picks}
              setPicks={setPicks}
              narrow={narrow}
              onNotice={setNotice}
              reload={reload}
              onHeld={(holdId, cabinId) => {
                setPicks({});
                setFocus(holdId && cabinId ? { kind: "hold", holdId, cabinId } : null);
              }}
              onOpenHold={(holdId, cabinId) => {
                setPicks({});
                setFocus({ kind: "hold", holdId, cabinId });
              }}
            />
          ) : focus?.kind === "info" && cabinById.get(focus.cabinId) ? (
            <CabinInfo c={cabinById.get(focus.cabinId) as CabinC} map={map} narrow={narrow} canSell={canSell} onClose={() => setFocus(null)} />
          ) : (
            <p data-testid="berth-hint" className="rounded-xl bg-[color:var(--color-surface-2)] px-3 py-3 text-sm text-[color:var(--color-ink-soft)]">
              {t("lvb.berth.panel.hint")}
            </p>
          )}
        </aside>
      </div>
    </section>
  );
}

function Kpi({ label, value, sub, testid, wide }: { label: string; value: string; sub?: string; testid?: string; wide?: boolean }) {
  return (
    <div data-testid={testid} className={`flex min-w-0 flex-col gap-0.5 bg-[color:var(--color-surface)] px-3 py-2 ${wide ? "col-span-2 sm:col-span-1" : ""}`}>
      <span className="text-xs text-[color:var(--color-muted)]">{label}</span>
      <b className="text-lg text-[color:var(--color-ink)]">{value}</b>
      {sub ? <span className="text-xs text-[color:var(--color-muted)] [overflow-wrap:anywhere]">{sub}</span> : null}
    </div>
  );
}

/** ป้ายขายแยกเตียง/แชร์ของเคบิน (a2 · อ่านอย่างเดียวในรอบ b1) */
export function ShareBadge({ c }: { c: CabinC }) {
  const t = useTranslations("trips");
  if (!c.sellPerBerth) return null;
  const st = c.sale.berths.state;
  const occ = c.berths.some((b) => b.bedKind !== "EXTRA" && (b.status === "HELD" || b.status === "SOLD"));
  let text: string;
  if (st === "NOT_READY") text = t("lvb.berth.share.notReady");
  else if (c.sale.berths.free === 0) return null; // หนี้ b1: ไม่มีเตียงว่าง ⇒ ไม่มีป้ายแยกเตียง (การ์ดบอกถือ/ขายอยู่แล้ว)
  else if (st === "NEEDS_SHOP") {
    const parts = [t("lvb.berth.share.needsShop")];
    // ไม่ซ้ำ: UNKNOWN_SEX ที่มีจำนวน ⇒ แสดง "มีผู้เข้าพักไม่ทราบเพศ n" ครั้งเดียว
    if (c.share.why && !(c.share.why === "UNKNOWN_SEX" && c.share.unknownSexOccupants)) parts.push(t(`lvb.berth.share.why.${c.share.why}`));
    if (c.share.unknownSexOccupants) parts.push(t("lvb.berth.share.unknownN", { n: c.share.unknownSexOccupants }));
    text = parts.join(" · ");
  } else if (occ) text = [t("lvb.berth.share.sharedFree", { n: c.sale.berths.free }), ...(c.share.allowedSex ? [t(`lvb.berth.share.onlySex.${c.share.allowedSex}`)] : [])].join(" · ");
  else text = t("lvb.berth.share.byBed");
  return (
    <span data-testid="berth-share" data-state={st} className="text-xs text-[color:var(--color-ink-soft)] [overflow-wrap:anywhere]">
      {text}
    </span>
  );
}

function CabinCard({ c, map, picked, focused, price, onClick }: { c: CabinC; map: BerthMapC; picked: boolean; focused: boolean; price: number | null | undefined; onClick: () => void }) {
  const t = useTranslations("trips");
  const locale = useLocale();
  const at = useAt();
  const st = cabinState(c);
  const ms = mainsOf(c);
  const sold = ms.filter((b) => b.status === "SOLD").length;
  const free = ms.filter((b) => b.status === "FREE").length;
  const hold = c.berths.map((b) => (b.holdId ? map.holds[b.holdId] : undefined)).find(Boolean);
  const code = ms.find((b) => b.booking)?.booking?.code;
  // ป้ายเตียงปิด: เหตุของเคบิน (sale.blockedBy) หรือเตียงหลักที่ปิดในผัง/ตรึง (blockedReason ต่อเตียง)
  const blockedBy = c.sale.blockedBy ?? ms.find((b) => b.status === "BLOCKED" && b.blockedReason)?.blockedReason;
  const ring = picked || focused ? "ring-2 ring-[color:var(--color-accent)]" : "";
  const border = st === "SOLD" ? "border-2 border-[color:var(--color-ink)]" : st === "HELD" ? "border border-dashed border-[color:var(--color-ink)]" : "border border-[color:var(--color-line)]";
  let line: ReactNode;
  if (st === "SOLD") line = code ? t("lvb.berth.cabin.soldCode", { code }) : t("lvb.berth.cabin.sold");
  else if (hold) line = `${t(hold.purpose === "PAYMENT" || hold.purpose === "SHOP_CONFIRM" ? `lvb.berth.hold.${hold.purpose}` : "lvb.berth.hold.other")}${hold.heldBy ? ` · ${hold.heldBy}` : ""} · ${t("lvb.berth.hold.until", { time: at.near(hold.expires, map.now.ymd) })}`;
  else if (c.sale.canWhole) line = price === null ? <span className="font-bold text-[color:var(--color-danger)]">{t("lvb.berth.cabin.noPrice")}</span> : price === undefined ? t("lvb.berth.cabin.free") : t("lvb.berth.cabin.freePrice", { price: money(price, map.prices?.currency ?? "THB") });
  else if (sold || ms.some((b) => b.status === "HELD")) line = t("lvb.berth.cabin.partly", { s: sold, f: free });
  else line = t("lvb.berth.cabin.free");
  return (
    <button
      type="button"
      data-testid="berth-cabin"
      data-cabin={c.code}
      data-cabin-id={c.cabinId}
      data-state={st}
      data-whole={c.sale.canWhole ? "1" : "0"}
      data-picked={picked ? "1" : "0"}
      data-hold={hold?.holdId ?? ""}
      aria-pressed={picked}
      onClick={onClick}
      className={`flex h-full w-full min-w-0 flex-col items-start gap-1 rounded-xl bg-[color:var(--color-surface)] px-2.5 py-2 text-left ${border} ${ring}`}
    >
      <span className="flex min-w-0 flex-wrap items-baseline gap-x-1.5">
        <b className="text-sm text-[color:var(--color-ink)]">{c.code}</b>
        <span className="text-xs text-[color:var(--color-muted)] [overflow-wrap:anywhere]">{nameOf(c.typeName, locale)}</span>
      </span>
      <span className="flex flex-wrap gap-1">
        {c.berths.map((b) => (
          <span key={b.unitId} data-testid="berth-bed" data-unit={b.unitId} data-status={b.status} data-kind={b.bedKind} title={`${b.code} · ${t(`lvb.berth.st.${b.status === "FREE" || b.status === "HELD" || b.status === "SOLD" || b.status === "BLOCKED" ? b.status : "FREE"}`)}`} className={bedClass(b.status, b.bedKind === "EXTRA")} style={b.status === "BLOCKED" ? STRIPES : undefined}>
            {b.bedKind === "EXTRA" ? "+" : b.code}
          </span>
        ))}
      </span>
      <span className="text-xs text-[color:var(--color-ink-soft)] [overflow-wrap:anywhere]">{line}</span>
      {blockedBy && st !== "SOLD" ? (
        <span data-testid="berth-blocked" data-by={blockedBy} className="text-xs font-bold text-[color:var(--color-danger)] [overflow-wrap:anywhere]">
          {t(`lvb.berth.cabin.blocked.${blockedBy}`)}
        </span>
      ) : null}
      {c.sale.canWhole ? <span className="text-xs font-bold text-[color:var(--color-accent)]">{t("lvb.berth.cabin.whole")}</span> : st !== "SOLD" && !hold ? <span className="text-xs text-[color:var(--color-muted)]">{t("lvb.berth.cabin.notWhole")}</span> : null}
      <ShareBadge c={c} />
    </button>
  );
}

/** แผงของเคบินที่ไม่ว่างและไม่มี hold (ขายแล้ว/ปิด/บางส่วน) · เพศรายเตียงเฉพาะผู้มีสิทธิ์ดูผู้เดินทาง (Q6) */
function CabinInfo({ c, map, narrow, canSell, onClose }: { c: CabinC; map: BerthMapC; narrow: boolean; canSell: boolean; onClose: () => void }) {
  const t = useTranslations("trips");
  const locale = useLocale();
  const st = cabinState(c);
  const title = st === "SOLD" ? t("lvb.berth.panel.soldTitle", { cabin: c.code }) : c.sale.blockedBy ? t("lvb.berth.panel.blockedTitle", { cabin: c.code }) : t("lvb.berth.panel.takenTitle", { cabin: c.code });
  const sexes = map.can.viewPassengers ? c.berths.filter((b) => b.shareSex) : [];
  return (
    <div data-testid="berth-info" data-cabin={c.code} className="flex min-w-0 flex-col gap-2 rounded-xl border border-[color:var(--color-line)] p-3">
      <div className="flex min-w-0 items-start justify-between gap-2">
        <div className="min-w-0">
          <span className="text-xs text-[color:var(--color-muted)] [overflow-wrap:anywhere]">{nameOf(c.typeName, locale)}</span>
          <h2 className="text-base font-bold text-[color:var(--color-ink)]">{title}</h2>
        </div>
        <button type="button" aria-label={t("lvb.berth.panel.close")} className="px-2 text-lg" onClick={onClose}>
          ×
        </button>
      </div>
      <ul className="flex flex-col gap-1 text-sm">
        {c.berths.map((b) => (
          <li key={b.unitId} className="flex min-w-0 flex-wrap justify-between gap-2">
            <span>
              {b.code} {b.bedKind === "EXTRA" ? `· ${t("lvb.berth.st.EXTRA")}` : ""}
            </span>
            <span className="text-[color:var(--color-ink-soft)]">
              {t(`lvb.berth.st.${b.status === "FREE" || b.status === "HELD" || b.status === "SOLD" || b.status === "BLOCKED" ? b.status : "FREE"}`)}
              {b.booking ? ` · ${b.booking.code}` : ""}
              {b.blockedReason ? ` · ${t(`lvb.berth.cabin.blocked.${b.blockedReason}`)}` : ""}
            </span>
          </li>
        ))}
      </ul>
      <ShareBadge c={c} />
      {narrow && canSell && byBedOk(c) ? (
        <p data-testid="berth-bybed-large" className="rounded-lg bg-[color:var(--color-surface-2)] px-3 py-2 text-xs text-[color:var(--color-ink-soft)]">
          {t("lvb.berth.bybed.largeNote")}
        </p>
      ) : null}
      {sexes.length ? (
        <div data-testid="berth-sex" className="rounded-lg bg-[color:var(--color-surface-2)] px-3 py-2 text-sm">
          <b className="block text-xs text-[color:var(--color-muted)]">{t("lvb.berth.panel.sexTitle")}</b>
          {sexes.map((b) => (
            <span key={b.unitId} className="mr-3">
              {b.code} {t(`lvb.berth.sex.${b.shareSex === "M" || b.shareSex === "F" || b.shareSex === "X" ? b.shareSex : "none"}`)}
            </span>
          ))}
        </div>
      ) : null}
    </div>
  );
}
