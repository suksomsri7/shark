"use client";
// TRIPS L1.2 b1 ▸ จอ "เรือของร้าน" (ภาพ 09b-vessels B1 #1 #2 #5 #6 + B9 ทางเข้า) — รายการการ์ด · ตัวกรองสถานะ · เก็บ/นำกลับ · เมนู ⋯ (คัดลอก · เก็บเรือ)
//   ข้อมูลจาก listVessels + getVessel ต่อลำ (หน้าเป็นผู้ประกอบ) · เขียนผ่าน server action ของ vessel-actions เท่านั้น · 390 = ดูอย่างเดียว (ปุ่มแก้ซ่อน)
import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import type { VesselCardVM, VerVM } from "@/app/app/u/[unitSlug]/trips/products/vessels/_vm";
import { setVesselStatusAction } from "@/lib/modules/trips/liveaboard/vessel-actions";
import VesselCopyDialog from "./VesselCopyDialog";
import { BTN, BTN_DANGER, BTN_PRIMARY, ErrBox, Icon, KV, MobileNote, ProductsSubNav, Crumbs, Tag, VDialog, V_EDIT, V_H1, isFail, useAct, useDate, useName } from "./VesselParts";

export type VesselFilter = "active" | "archived" | "all";

export function inUseOf(c: { versions: VerVM[] }): VerVM | null {
  return c.versions.find((v) => v.label === "inUse") ?? null;
}
export function lastPublishedOf(c: { versions: VerVM[] }): VerVM | null {
  return c.versions.find((v) => v.label === "inUse") ?? c.versions.find((v) => v.label === "past") ?? c.versions.find((v) => v.label === "retired") ?? null;
}

function MoreMenu({ name, onCopy, onArchive }: { name: string; onCopy: () => void; onArchive: () => void }) {
  const t = useTranslations("trips.vessels.list");
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!open) return;
    const off = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", off);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", off);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);
  return (
    <div ref={ref} className="relative">
      <button type="button" data-testid="trips-vessel-more" aria-haspopup="menu" aria-expanded={open} aria-label={t("more", { name })} className={`${BTN} w-11 px-0`} onClick={() => setOpen((o) => !o)}>
        <Icon name="more" />
      </button>
      {open ? (
        <div role="menu" className="absolute bottom-full right-0 z-20 mb-2 flex w-60 flex-col rounded-xl border border-[color:var(--color-line)] bg-[color:var(--color-surface)] p-1.5 shadow-lg">
          <button type="button" role="menuitem" data-testid="trips-vessel-copy" className="flex min-h-11 items-center gap-2 rounded-lg px-3 text-left text-sm text-[color:var(--color-ink)] hover:bg-[color:var(--color-surface-2)]" onClick={() => (setOpen(false), onCopy())}>
            <Icon name="copy" /> {t("copy")}
          </button>
          <button type="button" role="menuitem" data-testid="trips-vessel-archive" className="flex min-h-11 items-center gap-2 rounded-lg px-3 text-left text-sm text-[color:var(--color-danger)] hover:bg-[color:var(--color-surface-2)]" onClick={() => (setOpen(false), onArchive())}>
            <Icon name="archive" /> {t("archive")}
          </button>
        </div>
      ) : null}
    </div>
  );
}

function ArchiveDialog({ unitSlug, card, onClose, onDone }: { unitSlug: string; card: VesselCardVM; onClose: () => void; onDone: (msg: string, extra?: string) => void }) {
  const t = useTranslations("trips.vessels");
  const nm = useName();
  const name = nm(card.name, card.code);
  const a = useAct();
  const [inUse, setInUse] = useState<number | null>(null);
  const go = async () => {
    const r = await a.run("archive", () => setVesselStatusAction(unitSlug, { vesselId: card.id, status: "ARCHIVED", expectedUpdatedAt: card.updatedAt }));
    if (isFail(r)) {
      if (r.code === "VESSEL_IN_USE") {
        a.setFail(null);
        setInUse(Array.isArray(r.details?.departureIds) ? r.details.departureIds.length : 0);
      }
      return;
    }
    const linked = r.warnings.find((w) => w.code === "PRODUCT_LINKED");
    onDone(t("list.archived", { name }), linked ? t("archive.productLinked", { n: linked.productIds?.length ?? 1 }) : undefined);
  };
  if (inUse !== null)
    return (
      <VDialog
        testid="trips-vessel-archive-inuse"
        title={t("archive.inUseTitle", { name })}
        onClose={onClose}
        footer={
          <>
            <span className="text-[13px] text-[color:var(--color-muted)]">{t("archive.inUseNext")}</span>
            <span className="flex flex-wrap justify-end gap-2">
              <button type="button" className={BTN} onClick={onClose}>
                {t("common.close")}
              </button>
              <a href={`/app/u/${unitSlug}/trips/departures`} className={BTN_PRIMARY}>
                {t("archive.openDeps")}
              </a>
            </span>
          </>
        }
      >
        <div className="rounded-xl border border-[color:var(--color-danger)] px-4 py-3">
          <b className="flex items-center gap-2 text-sm font-bold text-[color:var(--color-danger)]">
            <Icon name="warn" /> {t("archive.inUseHead", { n: inUse })}
          </b>
          <p className="mt-1 pl-6 text-[13px] text-[color:var(--color-ink-soft)]">{t("archive.inUseBody")}</p>
        </div>
      </VDialog>
    );
  return (
    <VDialog
      testid="trips-vessel-archive-dialog"
      width="sm"
      busy={a.busy !== null}
      title={t("archive.title", { name })}
      onClose={onClose}
      footer={
        <>
          <span />
          <span className="flex flex-wrap justify-end gap-2">
            <button type="button" className={BTN} disabled={a.busy !== null} onClick={onClose}>
              {t("common.cancel")}
            </button>
            <button type="button" data-testid="trips-vessel-archive-confirm" className={BTN_DANGER} disabled={a.busy !== null} onClick={() => void go()}>
              <Icon name="archive" /> {a.busy ? t("common.working") : t("archive.confirm")}
            </button>
          </span>
        </>
      }
    >
      <ul className="flex list-disc flex-col gap-1.5 pl-5 text-sm text-[color:var(--color-ink)]">
        <li>{t("archive.b1Unknown")}</li>
        <li>{t("archive.b2")}</li>
        <li>{t("archive.b3")}</li>
        <li>{t("archive.b4")}</li>
      </ul>
      <ErrBox fail={a.fail} />
    </VDialog>
  );
}

function VesselCard({ unitSlug, card, canEdit, onCopy, onArchive, onRestored }: { unitSlug: string; card: VesselCardVM; canEdit: boolean; onCopy: () => void; onArchive: () => void; onRestored: (msg: string) => void }) {
  const t = useTranslations("trips.vessels");
  const nm = useName();
  const d = useDate();
  const a = useAct();
  const name = nm(card.name, card.code);
  const archived = card.status !== "ACTIVE";
  const cur = archived ? lastPublishedOf(card) : inUseOf(card);
  const pending = card.versions.find((v) => v.label === "pending") ?? null;
  const draft = card.versions.find((v) => v.label === "draft") ?? null;
  const base = `/app/u/${unitSlug}/trips/products/vessels/${card.id}`;
  const restore = async () => {
    const r = await a.run("restore", () => setVesselStatusAction(unitSlug, { vesselId: card.id, status: "ACTIVE", expectedUpdatedAt: card.updatedAt }));
    if (!isFail(r)) onRestored(t("list.restored", { name }));
  };
  return (
    <article data-testid="trips-vessel-card" data-vessel={card.id} data-status={card.status} className="flex min-w-0 flex-col overflow-hidden rounded-2xl border border-[color:var(--color-line)] bg-[color:var(--color-surface)]">
      <div
        className={`flex h-[118px] flex-col items-center justify-center gap-2 border-b border-[color:var(--color-line)] text-[13px] text-[color:var(--color-muted)] ${archived ? "bg-[repeating-linear-gradient(135deg,var(--color-surface-2)_0_10px,var(--color-surface)_10px_20px)]" : "bg-[color:var(--color-surface-2)]"}`}
      >
        <Icon name="image" className="h-5 w-5" />
        {card.photos ? t("list.photos", { n: card.photos }) : t("list.noPhotos")}
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-3 p-5">
        <div className="flex min-w-0 items-start justify-between gap-2">
          <h2 className="min-w-0 text-base font-bold text-[color:var(--color-ink)] [overflow-wrap:anywhere]">{name}</h2>
          <Tag tone={archived ? "muted" : "ink"} testid="trips-vessel-status">
            {t(`status.${archived ? "ARCHIVED" : "ACTIVE"}`)}
          </Tag>
        </div>
        <div className="flex flex-col gap-2">
          <KV k={t("list.codeGuestsLabel")} v={t("list.codeGuests", { code: card.code, n: card.maxGuests })} />
          <KV k={t("list.inUse")} v={cur ? t("list.inUseVal", { v: cur.version, n: cur.berths }) : pending ? t("list.startsVal", { v: pending.version, date: d(pending.eff) }) : t("list.noPlan")} testid="trips-vessel-inuse" />
          {pending && cur ? <KV k={t("list.pending")} v={t("list.pendingVal", { v: pending.version, date: d(pending.eff) })} /> : null}
          <KV k={t("list.draft")} v={draft ? (draft.eff ? t("list.draftVal", { v: draft.version, date: d(draft.eff) }) : t("list.draftValNoDate", { v: draft.version })) : t("common.dash")} testid="trips-vessel-draft" />
          {card.stale > 0 ? <KV k={t("list.stale")} v={t("list.staleVal", { n: card.stale })} /> : null}
          <KV k={t("list.resource")} v={card.resourceId ? t("list.linked") : t("list.notLinked")} />
        </div>
        <div className="mt-auto flex flex-wrap items-center gap-2 pt-1">
          {archived ? (
            <>
              {canEdit ? (
                <button type="button" data-testid="trips-vessel-restore" className={`${BTN} ${V_EDIT}`} disabled={a.busy !== null} onClick={() => void restore()}>
                  {t("list.restore")}
                </button>
              ) : null}
              <a href={`${base}/plan`} data-testid="trips-vessel-open" className={BTN}>
                {t("list.viewLast")}
              </a>
            </>
          ) : (
            <>
              <a href={`${base}/plan`} data-testid="trips-vessel-open" className={`${BTN_PRIMARY} max-sm:flex-1`}>
                {t("list.open")}
              </a>
              <a href={base} data-testid="trips-vessel-edit" className={`${BTN} ${V_EDIT}`}>
                {t("list.edit")}
              </a>
              {canEdit ? (
                <span className={V_EDIT}>
                  <MoreMenu name={name} onCopy={onCopy} onArchive={onArchive} />
                </span>
              ) : null}
            </>
          )}
        </div>
        <ErrBox fail={a.fail} />
      </div>
    </article>
  );
}

export default function VesselList({ unitSlug, cards, filter, canEdit }: { unitSlug: string; cards: VesselCardVM[]; filter: VesselFilter; canEdit: boolean }) {
  const t = useTranslations("trips.vessels");
  const base = `/app/u/${unitSlug}/trips/products/vessels`;
  const [copying, setCopying] = useState<VesselCardVM | null>(null);
  const [archiving, setArchiving] = useState<VesselCardVM | null>(null);
  const [toast, setToast] = useState<{ msg: string; extra?: string } | null>(null);
  const active = cards.filter((c) => c.status === "ACTIVE");
  const archived = cards.filter((c) => c.status !== "ACTIVE");
  const shown = filter === "active" ? active : filter === "archived" ? archived : cards;
  const seg = (f: VesselFilter, label: string) => (
    <a
      key={f}
      href={f === "all" ? base : `${base}?f=${f}`}
      data-testid={`trips-vessel-filter-${f}`}
      aria-current={filter === f ? "true" : undefined}
      className={filter === f ? "inline-flex min-h-10 items-center whitespace-nowrap rounded-lg bg-[color:var(--color-surface)] px-4 text-sm font-bold text-[color:var(--color-ink)] shadow-[0_0_0_1px_var(--color-line)]" : "inline-flex min-h-10 items-center whitespace-nowrap rounded-lg px-4 text-sm text-[color:var(--color-ink-soft)] hover:text-[color:var(--color-ink)]"}
    >
      {label}
    </a>
  );
  return (
    <div data-testid="trips-vessels" data-can-edit={canEdit ? "1" : "0"} className="flex min-w-0 flex-col gap-6">
      <div className="flex flex-col gap-4">
        <Crumbs items={[{ label: t("crumb.products"), href: `/app/u/${unitSlug}/trips/products` }, { label: t("crumb.vessels") }]} />
        <ProductsSubNav unitSlug={unitSlug} active="vessels" />
      </div>
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-wrap items-center gap-4">
          <h1 className={V_H1}>{t("list.title")}</h1>
          {cards.length ? (
            <nav aria-label={t("list.segAria")} className="inline-flex max-w-full flex-wrap items-center gap-0.5 rounded-xl border border-[color:var(--color-line)] bg-[color:var(--color-surface-2)] p-1">
              {seg("active", t("list.segActive", { n: active.length }))}
              {seg("archived", t("list.segArchived", { n: archived.length }))}
              {seg("all", t("list.segAll", { n: cards.length }))}
            </nav>
          ) : null}
        </div>
        {canEdit ? (
          <a href={`${base}/new`} data-testid="trips-vessel-add" className={`${BTN_PRIMARY} ${V_EDIT} min-h-12 px-5`}>
            <Icon name="plus" /> {t("list.add")}
          </a>
        ) : null}
      </div>
      <MobileNote what={cards.length ? t("mobile.list") : t("mobile.add")} />

      {cards.length === 0 ? (
        <section data-testid="trips-vessels-empty" className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-[color:var(--color-line)] bg-[color:var(--color-surface-2)] px-5 py-12 text-center">
          <Icon name="ship" className="h-6 w-6 text-[color:var(--color-ink)]" />
          <b className="text-base font-bold text-[color:var(--color-ink)]">{t("list.emptyTitle")}</b>
          <p className="max-w-xl text-sm text-[color:var(--color-ink-soft)]">{t("list.emptyBody")}</p>
          {canEdit ? (
            <a href={`${base}/new`} className={`${BTN_PRIMARY} ${V_EDIT} min-h-12 px-5`}>
              <Icon name="plus" /> {t("list.add")}
            </a>
          ) : null}
          <div className={`mt-2 grid w-full max-w-[820px] gap-3 sm:grid-cols-3 ${V_EDIT}`}>
            {([1, 2, 3] as const).map((i) => (
              <div key={i} className="flex flex-col gap-1 rounded-xl border border-[color:var(--color-line)] bg-[color:var(--color-surface)] px-4 py-3.5 text-left">
                <b className="text-sm font-bold text-[color:var(--color-ink)]">{t(`list.step${i}`)}</b>
                <span className="text-sm text-[color:var(--color-ink-soft)]">{t(`list.step${i}Body`)}</span>
              </div>
            ))}
          </div>
        </section>
      ) : shown.length === 0 ? (
        <p data-testid="trips-vessels-empty-filter" className="rounded-2xl border border-dashed border-[color:var(--color-line)] px-5 py-8 text-center text-sm text-[color:var(--color-muted)]">
          {t("list.emptyFilter")}
        </p>
      ) : (
        <div className="grid min-w-0 grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
          {shown.map((c) => (
            <VesselCard key={c.id} unitSlug={unitSlug} card={c} canEdit={canEdit} onCopy={() => setCopying(c)} onArchive={() => setArchiving(c)} onRestored={(msg) => setToast({ msg })} />
          ))}
        </div>
      )}
      {cards.length && canEdit ? (
        <p className={`flex items-center gap-2 rounded-xl bg-[color:var(--color-surface-2)] px-4 py-3 text-sm text-[color:var(--color-ink-soft)] ${V_EDIT}`}>
          <Icon name="more" /> {t("list.footnote")}
        </p>
      ) : null}

      {archiving ? (
        <ArchiveDialog
          unitSlug={unitSlug}
          card={archiving}
          onClose={() => setArchiving(null)}
          onDone={(msg, extra) => {
            setArchiving(null);
            setToast({ msg, extra });
          }}
        />
      ) : null}
      {copying ? <VesselCopyDialog unitSlug={unitSlug} card={copying} onClose={() => setCopying(null)} /> : null}
      <Toast toast={toast} onClose={() => setToast(null)} />
    </div>
  );
}

/** แถบผลแบบ toast (มุมล่างซ้าย · ภาพ B8 เผยแพร่สำเร็จ) — ประกาศผ่าน role=status */
export function Toast({ toast, onClose }: { toast: { msg: string; extra?: string } | null; onClose: () => void }) {
  const t = useTranslations("trips.vessels.common");
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });
  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => close.current(), toast.extra ? 12_000 : 6_000);
    return () => clearTimeout(id);
  }, [toast]);
  return (
    <div role="status" aria-live="polite" className="pointer-events-none fixed bottom-4 left-4 right-4 z-40 flex sm:right-auto">
      {toast ? (
        <div data-testid="trips-vessel-toast" className="pointer-events-auto flex w-full max-w-[560px] items-start gap-3 rounded-2xl bg-[color:var(--color-ink)] px-5 py-4 text-[color:var(--color-surface)] shadow-xl">
          <Icon name="check" className="mt-0.5 h-4 w-4" />
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <b className="text-sm font-bold">{toast.msg}</b>
            {toast.extra ? <span className="text-[13px] opacity-80">{toast.extra}</span> : null}
          </span>
          <button type="button" aria-label={t("close")} className="-m-2 inline-flex h-10 w-10 items-center justify-center rounded-lg hover:bg-white/10" onClick={onClose}>
            <Icon name="x" />
          </button>
        </div>
      ) : null}
    </div>
  );
}
