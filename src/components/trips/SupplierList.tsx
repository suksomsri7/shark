"use client";
// TRIPS S1.1 b1 ▸ จอ "ผู้ให้บริการ" ใต้แท็บสินค้า (ต้นแบบ VesselList + ภาพ 09b-vessels · Q9) — การ์ดต่อราย · ตัวกรองสถานะ · ค้นหา · เก็บ/คืน
//   ข้อมูลจาก listSuppliers (หน้าเป็นผู้ประกอบ) · เขียนผ่าน server action ของ actions/trips-suppliers เท่านั้น
//   🔴 OQ281: ผู้มีแค่สิทธิ์ดูเห็น ชื่อ รหัส สถานะ จำนวนสินค้า — ช่องทางติดต่อ/ข้อมูลอื่นแสดงเฉพาะผู้มีสิทธิ์แก้ทะเบียน
import { useState } from "react";
import { useTranslations } from "next-intl";
import type { SupplierListItem } from "@/lib/modules/supplier";
import { setSupplierStatusAction } from "@/lib/actions/trips-suppliers";
import { Toast } from "./VesselList";
import { BTN, BTN_DANGER, BTN_PRIMARY, Crumbs, Icon, KV, ProductsSubNav, Tag, VDialog, V_H1, isFail, useAct } from "./VesselParts";
import { SupplierErr, type SupplierViewRow } from "./SupplierParts";

export type SupplierFilter = "active" | "archived" | "all";

/** r1 m2: ใช้ร่วมกับหน้าฟอร์ม · refresh=false ⇒ ผู้เรียกรีเฟรชหน้าเอง */
export function ArchiveDialog({ unitSlug, item, refresh = true, onClose, onDone }: { unitSlug: string; item: SupplierViewRow; refresh?: boolean; onClose: () => void; onDone: (msg: string) => void }) {
  const t = useTranslations("trips.suppliers");
  const a = useAct();
  const go = async () => {
    const r = await a.run("archive", () => setSupplierStatusAction(unitSlug, { supplierId: item.id, to: "ARCHIVED" }), { refresh });
    if (!isFail(r)) onDone(t("list.archived", { name: item.name }));
  };
  return (
    <VDialog
      testid="trips-supplier-archive-dialog"
      width="sm"
      busy={a.busy !== null}
      title={t("archive.title", { name: item.name })}
      onClose={onClose}
      footer={
        <>
          <span />
          <span className="flex flex-wrap justify-end gap-2">
            <button type="button" className={BTN} disabled={a.busy !== null} onClick={onClose}>
              {t("common.cancel")}
            </button>
            <button type="button" data-testid="trips-supplier-archive-confirm" className={BTN_DANGER} disabled={a.busy !== null} onClick={() => void go()}>
              <Icon name="archive" /> {a.busy ? t("common.working") : t("archive.confirm")}
            </button>
          </span>
        </>
      }
    >
      <ul className="flex list-disc flex-col gap-1.5 pl-5 text-sm text-[color:var(--color-ink)]">
        <li>{item.productCount ? t("archive.b1", { n: item.productCount }) : t("archive.b1None")}</li>
        <li>{t("archive.b2")}</li>
        <li>{t("archive.b3")}</li>
      </ul>
      <SupplierErr fail={a.fail} />
    </VDialog>
  );
}

function SupplierCard({ unitSlug, item, canEdit, onArchive, onRestored }: { unitSlug: string; item: SupplierListItem | SupplierViewRow; canEdit: boolean; onArchive: () => void; onRestored: (msg: string) => void }) {
  const t = useTranslations("trips.suppliers");
  const a = useAct();
  const archived = item.status !== "ACTIVE";
  const full = canEdit && "payeeType" in item ? item : null; // ผู้ดูอย่างเดียว: หน้าไม่ส่งคีย์เหล่านี้มา (r1 m6)
  const restore = async () => {
    const r = await a.run("restore", () => setSupplierStatusAction(unitSlug, { supplierId: item.id, to: "ACTIVE" }));
    if (!isFail(r)) onRestored(t("list.restored", { name: item.name }));
  };
  return (
    <article data-testid="trips-supplier-card" data-supplier={item.id} data-status={item.status} className="flex min-w-0 flex-col gap-3 rounded-2xl border border-[color:var(--color-line)] bg-[color:var(--color-surface)] p-5">
      <div className="flex min-w-0 items-start justify-between gap-2">
        <h2 className="min-w-0 text-base font-bold text-[color:var(--color-ink)] [overflow-wrap:anywhere]">{item.name}</h2>
        <Tag tone={archived ? "muted" : "ink"} testid="trips-supplier-status">
          {t(`status.${archived ? "ARCHIVED" : "ACTIVE"}`)}
        </Tag>
      </div>
      <div className="flex flex-col gap-2">
        <KV k={t("list.code")} v={item.code ?? t("common.dash")} />
        <KV k={t("list.products")} v={t("list.productsVal", { n: item.productCount })} testid="trips-supplier-products" />
        {full ? (
          <>
            <KV k={t("list.payee")} v={t(`payee.${full.payeeType}`)} />
            <KV k={t("list.role")} v={t(`role.${full.sellerRole}`)} testid="trips-supplier-role" />
            <KV k={t("list.channel")} v={full.defaultChannel ? t(`channel.${full.defaultChannel === "EMAIL" || full.defaultChannel === "LINE" || full.defaultChannel === "LINK" ? full.defaultChannel : "OTHER"}`) : t("common.dash")} />
            <KV k={t("list.contact")} v={full.hasContact ? t("list.hasContact") : t("list.noContact")} testid="trips-supplier-hascontact" />
          </>
        ) : null}
      </div>
      {full?.sellerRole === "SHOP_AGENT" ? <p className="rounded-lg border border-dashed border-[color:var(--color-line)] px-3 py-2 text-[13px] text-[color:var(--color-ink-soft)]">{t("role.agentNote")}</p> : null}
      <div className="mt-auto flex flex-wrap items-center gap-2 pt-1">
        <a href={`/app/u/${unitSlug}/trips/products/suppliers/${item.id}`} data-testid="trips-supplier-open" className={archived ? BTN : `${BTN_PRIMARY} max-sm:flex-1`}>
          {canEdit && !archived ? t("list.edit") : t("list.view")}
        </a>
        {canEdit && archived ? (
          <button type="button" data-testid="trips-supplier-restore" className={BTN} disabled={a.busy !== null} onClick={() => void restore()}>
            {t("list.restore")}
          </button>
        ) : null}
        {canEdit && !archived ? (
          <button type="button" data-testid="trips-supplier-archive" className={BTN} onClick={onArchive}>
            <Icon name="archive" /> {t("list.archive")}
          </button>
        ) : null}
      </div>
      <SupplierErr fail={a.fail} />
    </article>
  );
}

export default function SupplierList({ unitSlug, items, canEdit, truncated, filter, q }: { unitSlug: string; items: (SupplierListItem | SupplierViewRow)[]; canEdit: boolean; truncated: boolean; filter: SupplierFilter; q: string }) {
  const t = useTranslations("trips.suppliers");
  const base = `/app/u/${unitSlug}/trips/products/suppliers`;
  const [archiving, setArchiving] = useState<SupplierViewRow | null>(null);
  const [toast, setToast] = useState<{ msg: string } | null>(null);
  const active = items.filter((c) => c.status === "ACTIVE");
  const archived = items.filter((c) => c.status !== "ACTIVE");
  const shown = filter === "active" ? active : filter === "archived" ? archived : items;
  const hrefOf = (f: SupplierFilter) => {
    const sp = new URLSearchParams();
    if (f !== "all") sp.set("f", f);
    if (q) sp.set("q", q);
    const s = sp.toString();
    return s ? `${base}?${s}` : base;
  };
  const seg = (f: SupplierFilter, label: string) => (
    <a
      key={f}
      href={hrefOf(f)}
      data-testid={`trips-supplier-filter-${f}`}
      aria-current={filter === f ? "true" : undefined}
      className={filter === f ? "inline-flex min-h-10 items-center whitespace-nowrap rounded-lg bg-[color:var(--color-surface)] px-4 text-sm font-bold text-[color:var(--color-ink)] shadow-[0_0_0_1px_var(--color-line)]" : "inline-flex min-h-10 items-center whitespace-nowrap rounded-lg px-4 text-sm text-[color:var(--color-ink-soft)] hover:text-[color:var(--color-ink)]"}
    >
      {label}
    </a>
  );
  return (
    <div data-testid="trips-suppliers" data-can-edit={canEdit ? "1" : "0"} className="flex min-w-0 flex-col gap-6">
      <div className="flex flex-col gap-4">
        <Crumbs items={[{ label: t("crumb.products"), href: `/app/u/${unitSlug}/trips/products` }, { label: t("crumb.suppliers") }]} />
        <ProductsSubNav unitSlug={unitSlug} active="suppliers" />
      </div>
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-wrap items-center gap-4">
          <h1 className={V_H1}>{t("list.title")}</h1>
          {items.length ? (
            <nav aria-label={t("list.segAria")} className="inline-flex max-w-full flex-wrap items-center gap-0.5 rounded-xl border border-[color:var(--color-line)] bg-[color:var(--color-surface-2)] p-1">
              {seg("active", t("list.segActive", { n: active.length }))}
              {seg("archived", t("list.segArchived", { n: archived.length }))}
              {seg("all", t("list.segAll", { n: items.length }))}
            </nav>
          ) : null}
        </div>
        {canEdit ? (
          <a href={`${base}/new`} data-testid="trips-supplier-add" className={`${BTN_PRIMARY} min-h-12 px-5`}>
            <Icon name="plus" /> {t("list.add")}
          </a>
        ) : null}
      </div>
      <form method="get" action={base} role="search" className="flex min-w-0 max-w-md">
        {filter !== "all" ? <input type="hidden" name="f" value={filter} /> : null}
        <input data-testid="trips-supplier-search" type="search" name="q" defaultValue={q} placeholder={t("list.search")} aria-label={t("list.search")} className="input min-h-11 w-full min-w-0 text-sm" />
      </form>
      <p className="text-sm text-[color:var(--color-ink-soft)]">{t("list.intro")}</p>

      {items.length === 0 && !q ? (
        <section data-testid="trips-suppliers-empty" className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-[color:var(--color-line)] bg-[color:var(--color-surface-2)] px-5 py-12 text-center">
          <Icon name="tag" className="h-6 w-6 text-[color:var(--color-ink)]" />
          <b className="text-base font-bold text-[color:var(--color-ink)]">{t("list.emptyTitle")}</b>
          <p className="max-w-xl text-sm text-[color:var(--color-ink-soft)]">{t("list.emptyBody")}</p>
          {canEdit ? (
            <a href={`${base}/new`} className={`${BTN_PRIMARY} min-h-12 px-5`}>
              <Icon name="plus" /> {t("list.add")}
            </a>
          ) : null}
        </section>
      ) : shown.length === 0 ? (
        <p data-testid="trips-suppliers-empty-filter" className="rounded-2xl border border-dashed border-[color:var(--color-line)] px-5 py-8 text-center text-sm text-[color:var(--color-muted)]">
          {t("list.emptyFilter")}
        </p>
      ) : (
        <div className="grid min-w-0 grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
          {shown.map((c) => (
            <SupplierCard key={c.id} unitSlug={unitSlug} item={c} canEdit={canEdit} onArchive={() => setArchiving(c)} onRestored={(msg) => setToast({ msg })} />
          ))}
        </div>
      )}
      {truncated ? (
        <p role="status" data-testid="trips-suppliers-truncated" className="rounded-xl border border-dashed border-[color:var(--color-line)] px-4 py-3 text-sm text-[color:var(--color-ink-soft)]">
          {t("list.truncated")}
        </p>
      ) : null}
      {archiving ? (
        <ArchiveDialog
          unitSlug={unitSlug}
          item={archiving}
          onClose={() => setArchiving(null)}
          onDone={(msg) => {
            setArchiving(null);
            setToast({ msg });
          }}
        />
      ) : null}
      <Toast toast={toast} onClose={() => setToast(null)} />
    </div>
  );
}
