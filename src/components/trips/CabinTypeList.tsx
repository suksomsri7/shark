"use client";
// TRIPS L1.2 b1 ▸ จอ "ประเภทเคบิน" (ภาพ 09b-cabin-types B2 #1 #4 · listCabinTypes · setCabinTypeStatus)
//   3 กลุ่ม ใช้ร่วมทุกเรือ / เฉพาะเรือ / เลิกใช้แล้ว · อยู่ในผังไหนกี่เคบิน (จากผังที่ใช้อยู่ของแต่ละลำ) · ไม่มีปุ่มลบ (ฐานห้ามลบ)
//   เลิกใช้: กล่องยืนยันบอกผลกับผังที่ใช้อยู่ (ไม่เปลี่ยน) + ร่างที่ใช้ประเภทนี้ (เผยแพร่ไม่ได้ · CABIN_TYPE_ARCHIVED) · 390 = การ์ดอ่านอย่างเดียว
import { useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import type { CabinTypeDTO } from "@/lib/modules/trips";
import type { TypeUsage, VesselCardVM } from "@/app/app/u/[unitSlug]/trips/products/vessels/_vm";
import { setCabinTypeStatusAction } from "@/lib/modules/trips/liveaboard/vessel-actions";
import { Toast } from "./VesselList";
import { BTN, BTN_DANGER, BTN_PRIMARY, Crumbs, ErrBox, Icon, MobileNote, ProductsSubNav, Tag, VDialog, V_EDIT, V_H1, V_H2, baht, isFail, useAct, useDate, useName } from "./VesselParts";

const TH = "whitespace-nowrap px-4 py-3 text-left text-[13px] font-bold text-[color:var(--color-muted)]";
const TD = "px-4 py-4 align-middle text-sm text-[color:var(--color-ink)]";

function RetireDialog({ unitSlug, type, usage, onClose, onDone }: { unitSlug: string; type: CabinTypeDTO; usage: TypeUsage[string] | undefined; onClose: () => void; onDone: (m: string) => void }) {
  const t = useTranslations("trips.vessels");
  const nm = useName();
  const a = useAct();
  const name = nm(type.name, type.code);
  const plans = (usage?.plans ?? []).filter((u) => !u.archived);
  const drafts = usage?.drafts ?? [];
  const go = async () => {
    const r = await a.run("retire", () => setCabinTypeStatusAction(unitSlug, { cabinTypeId: type.id, status: "ARCHIVED", expectedUpdatedAt: type.updatedAt }));
    if (!isFail(r)) onDone(t("types.retired", { name }));
  };
  const busy = a.busy !== null;
  const span = (codes: string[]) => (codes.length > 2 ? `${codes[0]}–${codes[codes.length - 1]}` : codes.join(" "));
  return (
    <VDialog
      testid="trips-cabintype-retire-dialog"
      busy={busy}
      title={t("retireType.title", { name })}
      onClose={onClose}
      footer={
        <>
          <span className="text-[13px] text-[color:var(--color-muted)]">{t("retireType.restoreAny")}</span>
          <span className="flex flex-wrap justify-end gap-2">
            <button type="button" className={BTN} disabled={busy} onClick={onClose}>
              {t("common.cancel")}
            </button>
            <button type="button" data-testid="trips-cabintype-retire-confirm" className={`${BTN_DANGER} font-bold`} disabled={busy} onClick={() => void go()}>
              {busy ? t("common.working") : t("retireType.confirm")}
            </button>
          </span>
        </>
      }
    >
      {[
        [t("retireType.kept"), plans.length ? t("retireType.keptBody", { list: plans.map((u) => `${nm(u.name, u.code)} ${t("history.ver", { v: u.version })} (${span(u.codes)})`).join(" · ") }) : t("retireType.keptNone")],
        [t("retireType.noNew"), null],
      ].map(([h, b], i) => (
        <div key={i} className="flex items-start gap-3 border-t border-[color:var(--color-line)] pt-3">
          <span className="mt-0.5 inline-flex h-5 w-5 items-center justify-center rounded-md bg-[color:var(--color-ink)] text-[color:var(--color-surface)]">
            <Icon name="check" className="h-3.5 w-3.5" />
          </span>
          <span className="flex flex-col gap-0.5">
            <span className="text-sm text-[color:var(--color-ink)]">{h}</span>
            {b ? <span className="text-[13px] text-[color:var(--color-muted)]">{b}</span> : null}
          </span>
        </div>
      ))}
      {drafts.map((u) => (
        <div key={u.vesselId} data-testid="trips-cabintype-retire-draft" className="rounded-xl border border-[color:var(--color-danger)] px-4 py-3">
          <b className="flex items-center gap-2 text-sm font-bold text-[color:var(--color-danger)]">
            <Icon name="warn" /> {t("retireType.draftWarn", { v: u.version, name: nm(u.name, u.code) })}
          </b>
          <p className="mt-1 pl-6 text-[13px] text-[color:var(--color-ink-soft)]">{t("retireType.draftWarnBody", { n: u.n, type: name, codes: span(u.codes) })}</p>
        </div>
      ))}
      <ErrBox fail={a.fail} />
    </VDialog>
  );
}

export default function CabinTypeList({ unitSlug, types, cards, usage, vesselFilter, canEdit }: { unitSlug: string; types: CabinTypeDTO[]; cards: VesselCardVM[]; usage: TypeUsage; vesselFilter: string | null; canEdit: boolean }) {
  const t = useTranslations("trips.vessels");
  const nm = useName();
  const d = useDate();
  const base = `/app/u/${unitSlug}/trips/products/vessels`;
  const [retiring, setRetiring] = useState<CabinTypeDTO | null>(null);
  const [toast, setToast] = useState<{ msg: string } | null>(null);
  const restoreAct = useAct();
  const byId = new Map(cards.map((c) => [c.id, c]));
  const vesselName = (id: string | null) => {
    if (!id) return t("types.allShips");
    const c = byId.get(id);
    if (!c) return t("common.dash");
    return c.status === "ACTIVE" ? nm(c.name, c.code) : t("types.archivedVessel", { name: nm(c.name, c.code) });
  };
  const inPlans = (id: string) => {
    const u = usage[id]?.plans ?? [];
    const dr = (usage[id]?.drafts ?? []).filter((x) => !u.some((y) => y.vesselId === x.vesselId));
    if (!u.length && !dr.length) return t("common.dash");
    return [...u.map((x) => (x.archived ? t("types.archivedVessel", { name: nm(x.name, x.code) }) : t("types.inPlan", { code: x.code, n: x.n }))), ...dr.map((x) => t("types.inDraft", { code: x.code, n: x.n }))].join(" · ");
  };
  const desc = (x: CabinTypeDTO) => nm(x.description, "");
  const shared = types.filter((x) => x.status === "ACTIVE" && !x.vesselId);
  const own = types.filter((x) => x.status === "ACTIVE" && x.vesselId);
  const retired = types.filter((x) => x.status !== "ACTIVE");
  const restore = async (x: CabinTypeDTO) => {
    const r = await restoreAct.run(x.id, () => setCabinTypeStatusAction(unitSlug, { cabinTypeId: x.id, status: "ACTIVE", expectedUpdatedAt: x.updatedAt }));
    if (!isFail(r)) setToast({ msg: t("types.restored", { name: nm(x.name, x.code) }) });
  };
  const actions = (x: CabinTypeDTO): ReactNode =>
    canEdit ? (
      <span className={`flex flex-col items-stretch justify-end gap-2 @min-[900px]:flex-row @min-[900px]:items-center ${V_EDIT}`}>
        <a href={`${base}/cabin-types/${x.id}`} data-testid="trips-cabintype-edit" className={BTN}>
          {t("types.edit")}
        </a>
        {x.status === "ACTIVE" ? (
          <button type="button" data-testid="trips-cabintype-retire" className={BTN} onClick={() => setRetiring(x)}>
            {t("types.retire")}
          </button>
        ) : (
          <button type="button" data-testid="trips-cabintype-restore" className={BTN} disabled={restoreAct.busy !== null} onClick={() => void restore(x)}>
            {t("types.restore")}
          </button>
        )}
      </span>
    ) : null;
  const groups: [string, CabinTypeDTO[]][] = [
    [t("types.gShared", { n: shared.length }), shared],
    [t("types.gOwn", { n: own.length }), own],
    [t("types.gRetired", { n: retired.length }), retired],
  ];
  const active = cards.filter((c) => c.status === "ACTIVE");
  const seg = (id: string | null, label: string) => (
    <a
      key={id ?? "all"}
      href={id ? `${base}/cabin-types?vessel=${encodeURIComponent(id)}` : `${base}/cabin-types`}
      aria-current={vesselFilter === id ? "true" : undefined}
      className={vesselFilter === id ? "inline-flex min-h-10 items-center whitespace-nowrap rounded-lg bg-[color:var(--color-surface)] px-4 text-sm font-bold text-[color:var(--color-ink)] shadow-[0_0_0_1px_var(--color-line)]" : "inline-flex min-h-10 items-center whitespace-nowrap rounded-lg px-4 text-sm text-[color:var(--color-ink-soft)] hover:text-[color:var(--color-ink)]"}
    >
      {label}
    </a>
  );
  return (
    <div data-testid="trips-cabintypes" data-can-edit={canEdit ? "1" : "0"} className="flex min-w-0 flex-col gap-6">
      <div className="flex flex-col gap-4">
        <Crumbs items={[{ label: t("crumb.products"), href: `/app/u/${unitSlug}/trips/products` }, { label: t("crumb.cabinTypes") }]} />
        <ProductsSubNav unitSlug={unitSlug} active="cabinTypes" />
      </div>
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-wrap items-center gap-4">
          <h1 className={V_H1}>{t("types.title")}</h1>
          {active.length ? (
            <nav aria-label={t("types.segAria")} className="inline-flex max-w-full flex-wrap items-center gap-0.5 rounded-xl border border-[color:var(--color-line)] bg-[color:var(--color-surface-2)] p-1">
              {seg(null, t("types.all"))}
              {active.map((c) => seg(c.id, nm(c.name, c.code)))}
            </nav>
          ) : null}
        </div>
        {canEdit ? (
          <a href={`${base}/cabin-types/new${vesselFilter ? `?vessel=${encodeURIComponent(vesselFilter)}` : ""}`} data-testid="trips-cabintype-add" className={`${BTN_PRIMARY} ${V_EDIT} min-h-12 px-5`}>
            <Icon name="plus" /> {t("types.add")}
          </a>
        ) : null}
      </div>
      <MobileNote what={t("mobile.types")} />
      <ErrBox fail={restoreAct.fail} />

      <section className="@container hidden min-w-0 overflow-hidden rounded-2xl border border-[color:var(--color-line)] bg-[color:var(--color-surface)] sm:block">
        <div className="flex flex-wrap items-baseline justify-between gap-2 px-6 py-5">
          <h2 className={V_H2}>{t("types.tableTitle")}</h2>
          <span className="text-[13px] text-[color:var(--color-muted)]">{t("types.tableHint")}</span>
        </div>
        {types.length === 0 ? (
          <p data-testid="trips-cabintypes-empty" className="px-6 pb-6 text-sm text-[color:var(--color-muted)]">
            {t("types.empty")}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table data-testid="trips-cabintypes-table" className="w-full border-collapse @min-[900px]:min-w-[880px]">
              <thead className="bg-[color:var(--color-surface-2)]">
                <tr>
                  <th className={TH}>{t("types.thCode")}</th>
                  <th className={TH}>{t("types.thType")}</th>
                  <th className={TH}>{t("types.thVessel")}</th>
                  <th className={`${TH} text-right`}>{t("types.thPrice")}</th>
                  <th className={`${TH} @max-[899px]:hidden`}>{t("types.thPhotos")}</th>
                  <th className={TH}>{t("types.thPlans")}</th>
                  <th className={`${TH} @max-[899px]:hidden`}>{t("types.thStatus")}</th>
                  <th className={TH} />
                </tr>
              </thead>
              {groups.map(([label, rows]) =>
                rows.length ? (
                  <tbody key={label}>
                    <tr className="border-t border-[color:var(--color-line)] bg-[color:var(--color-surface-2)]">
                      <td colSpan={8} className="px-4 py-2.5 text-[13px] font-bold text-[color:var(--color-ink)]">
                        {label}
                      </td>
                    </tr>
                    {rows.map((x) => {
                      const off = x.status !== "ACTIVE";
                      return (
                        <tr key={x.id} data-testid="trips-cabintype-row" data-type={x.id} data-status={x.status} className="border-t border-[color:var(--color-line)]">
                          <td className={`${TD} font-bold ${off ? "text-[color:var(--color-muted)]" : ""}`}>{x.code}</td>
                          <td className={TD}>
                            <b className={off ? "text-[color:var(--color-muted)]" : ""}>{nm(x.name, x.code)}</b>
                            <span className="block text-[13px] text-[color:var(--color-muted)]">{off ? `${t("types.ARCHIVED")} · ${d(x.updatedAt)}` : desc(x)}</span>
                            <span className="block text-[13px] text-[color:var(--color-muted)] @min-[900px]:hidden">{t("types.photosN", { n: x.photoFileIds.length })}</span>
                          </td>
                          <td className={`${TD} ${off ? "text-[color:var(--color-muted)]" : ""}`}>{vesselName(x.vesselId)}</td>
                          <td className={`${TD} whitespace-nowrap text-right ${off ? "text-[color:var(--color-muted)]" : ""}`}>{x.basePriceMinor === null ? t("common.dash") : baht(x.basePriceMinor)}</td>
                          <td className={`${TD} whitespace-nowrap @max-[899px]:hidden ${off ? "text-[color:var(--color-muted)]" : ""}`}>{t("types.photosN", { n: x.photoFileIds.length })}</td>
                          <td className={`${TD} ${off ? "text-[color:var(--color-muted)]" : ""}`}>{inPlans(x.id)}</td>
                          <td className={`${TD} @max-[899px]:hidden`}>
                            <Tag tone={off ? "muted" : "ink"}>{t(`types.${off ? "ARCHIVED" : "ACTIVE"}`)}</Tag>
                          </td>
                          <td className={`${TD} w-px whitespace-nowrap text-right`}>{actions(x)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                ) : null,
              )}
            </table>
          </div>
        )}
      </section>

      {/* 390: การ์ดเรียงลง อ่านอย่างเดียว */}
      <div className="flex flex-col gap-3 sm:hidden">
        {types.length === 0 ? <p className="text-sm text-[color:var(--color-muted)]">{t("types.empty")}</p> : null}
        {groups.map(([label, rows]) =>
          rows.length ? (
            <section key={label} className="flex flex-col gap-2">
              <b className="text-[13px] text-[color:var(--color-ink)]">{label}</b>
              {rows.map((x) => (
                <article key={x.id} data-testid="trips-cabintype-card" className="flex flex-col gap-1.5 rounded-2xl border border-[color:var(--color-line)] bg-[color:var(--color-surface)] p-4">
                  <div className="flex items-start justify-between gap-2">
                    <b className="text-sm text-[color:var(--color-ink)]">
                      {x.code} · {nm(x.name, x.code)}
                    </b>
                    <Tag tone={x.status === "ACTIVE" ? "ink" : "muted"}>{t(`types.${x.status === "ACTIVE" ? "ACTIVE" : "ARCHIVED"}`)}</Tag>
                  </div>
                  {desc(x) ? <span className="text-[13px] text-[color:var(--color-muted)]">{desc(x)}</span> : null}
                  <span className="text-[13px] text-[color:var(--color-ink-soft)]">
                    {vesselName(x.vesselId)} · {x.basePriceMinor === null ? t("common.dash") : baht(x.basePriceMinor)} · {inPlans(x.id)}
                  </span>
                </article>
              ))}
            </section>
          ) : null,
        )}
      </div>

      <p className="flex items-start gap-2 rounded-xl bg-[color:var(--color-surface-2)] px-4 py-3 text-sm text-[color:var(--color-ink-soft)]">
        <Icon name="tag" className="mt-0.5 h-4 w-4" /> {t("types.legend")}
      </p>
      {retiring ? (
        <RetireDialog
          unitSlug={unitSlug}
          type={retiring}
          usage={usage[retiring.id]}
          onClose={() => setRetiring(null)}
          onDone={(m) => {
            setRetiring(null);
            setToast({ msg: m });
          }}
        />
      ) : null}
      <Toast toast={toast} onClose={() => setToast(null)} />
    </div>
  );
}
