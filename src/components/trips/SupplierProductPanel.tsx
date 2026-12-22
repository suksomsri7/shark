"use client";
// TRIPS S1.1 b2 ▸ แผง "ผู้ให้บริการและต้นทุน" ในตัวแก้สินค้า (ต้นแบบ CostEditor/CostParts ของ T1.7) — ใบ S1.1 §7 แถว b · §3 กติกาเงิน
//   ที่มาสินค้า (ของร้าน/ของผู้ให้บริการ) · ผูก/เปลี่ยน/ปลด (setProductSupplier · บริการตัดสิน DRAFT/เรือ/การจอง/ต้นทุนเดิม) · ป้ายยังเปิดขายไม่ได้
//   ตารางต้นทุน NET / "ร้านได้ x%" ต่อ ตัวเลือก × ประเภทคน × ช่วงวันเดินทาง · ตัวอย่าง "ขาย ฿X · ทุน ฿Y · ร้านได้ ฿Z" จาก examples ของ getSupplierCosts เท่านั้น
//   🔴 จอไม่คิดเลขเงิน: แถวที่ยังไม่บันทึกไม่มีตัวอย่าง ("บันทึกแล้วจะเห็นตัวอย่าง") · แปลงข้อความเป็นจำนวนเต็มด้วยสตริง (SupplierParts)
//   🔴 ไม่มีสิทธิ์ดูต้นทุน ⇒ action ไม่คืนคีย์ costs ⇒ ไม่มีส่วนต้นทุนเลย · ดูได้แก้ไม่ได้ ⇒ อ่านอย่างเดียว · บันทึกด้วย key ของชุด (ชนกัน ⇒ ให้โหลดใหม่)
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import type { SupplierCostsView } from "@/lib/modules/supplier";
import { listActiveSuppliersAction, loadProductSupplierAction, setProductSupplierAction, setSupplierCostsAction } from "@/lib/actions/trips-suppliers";
import { BTN, BTN_PRIMARY, CARD, INPUT } from "./ProductsScreenParts";
import { BTN_DANGER, Icon, isFail, useName, type VFail } from "./VesselParts";
import { SupplierErr, amountTextToMinor, bpToPctText, minorToAmountText, moneyText, pctTextToBp } from "./SupplierParts";

type Loaded = {
  ok: true;
  productId: string;
  status: string;
  productType: string;
  sourceKind: string;
  supplierId: string | null;
  supplierName: string | null;
  canChange: boolean;
  costAccess?: "none" | "view" | "edit" | "error";
  costError?: string | null;
  costs?: Omit<SupplierCostsView, never>;
};
export type SupplierPanelState = { supplier: boolean } | null;

export default function SupplierProductPanel({ unitSlug, productId, syncKey, onState }: { unitSlug: string; productId: string; /** r1 m4: เปลี่ยนเมื่อข้อมูลของหน้าเปลี่ยน ⇒ โหลดแผงใหม่ (แถวที่แก้ค้างยังอยู่) */ syncKey?: string; onState?: (s: SupplierPanelState) => void }) {
  const t = useTranslations("trips.suppliers");
  const [vm, setVm] = useState<Loaded | null>(null);
  const [loadErr, setLoadErr] = useState<VFail | null>(null);
  const turn = useRef(0);
  const load = useCallback(async (): Promise<Loaded | null> => {
    const mine = ++turn.current; // คำตอบที่มาช้ากว่าคำขอใหม่ ⇒ ทิ้ง
    let r: Loaded | VFail;
    try {
      r = (await loadProductSupplierAction(unitSlug, { productId })) as Loaded | VFail;
    } catch {
      r = { ok: false, code: "UNKNOWN" };
    }
    if (mine !== turn.current) return null;
    if (isFail(r)) {
      setLoadErr(r);
      if (r.code === "FORBIDDEN" || r.code === "NOT_FOUND") {
        setVm(null);
        onState?.(null);
      }
      return null;
    }
    setVm(r);
    setLoadErr(null);
    onState?.({ supplier: r.sourceKind === "SUPPLIER" });
    return r;
  }, [unitSlug, productId, onState]);
  useEffect(() => {
    void load();
  }, [load, syncKey]);
  if (loadErr && !vm) return loadErr.code === "FORBIDDEN" ? null : <SupplierErr fail={loadErr} testid="trips-supplier-panel-error" />;
  if (!vm) return null;
  const isSup = vm.sourceKind === "SUPPLIER";
  const draft = vm.status === "DRAFT";
  if (!isSup && !(vm.canChange && draft)) return null;
  return (
    <section id="supplier" data-testid="trips-supplier-panel" data-source={vm.sourceKind} className={`${CARD} min-w-0`}>
      <SupplierErr fail={loadErr} testid="trips-supplier-panel-load-error" />
      <SourceBlock unitSlug={unitSlug} vm={vm} reload={load} />
      {isSup && vm.costs ? <CostTable unitSlug={unitSlug} view={vm.costs} canEdit={vm.costAccess === "edit"} productArchived={vm.status === "ARCHIVED"} reload={load} /> : null}
      {isSup && vm.costAccess === "error" ? <SupplierErr fail={{ ok: false, code: costCode(vm.costError ?? "UNKNOWN") }} testid="trips-scost-load-error" /> : null}
      {isSup ? null : <p className="text-sm text-[color:var(--color-muted)]">{t("panel.ownHint")}</p>}
      <span className="sr-only">{t("panel.title")}</span>
    </section>
  );
}

// ═══════════════ ที่มาของสินค้า ═══════════════
function SourceBlock({ unitSlug, vm, reload }: { unitSlug: string; vm: Loaded; reload: () => Promise<Loaded | null> }) {
  const t = useTranslations("trips.suppliers");
  const [picking, setPicking] = useState(false);
  const [opts, setOpts] = useState<{ id: string; name: string; code: string | null }[] | null>(null);
  const [pick, setPick] = useState("");
  const [busy, setBusy] = useState(false);
  const [fail, setFail] = useState<VFail | null>(null);
  const isSup = vm.sourceKind === "SUPPLIER";
  const can = vm.canChange && vm.status === "DRAFT";
  const openPick = async () => {
    setPicking(true);
    setOpts(null);
    setFail(null);
    const r = await listActiveSuppliersAction(unitSlug).catch(() => ({ ok: false as const, code: "UNKNOWN" }));
    if (isFail(r)) {
      setFail(r); // r1 m7: โหลดรายชื่อล้ม ⇒ ปิดกล่องเลือก (กดปุ่มเดิมเพื่อลองใหม่) — ไม่บอกว่า "ไม่มีผู้ให้บริการ"
      setPicking(false);
      return;
    }
    const items = (r as { items: { id: string; name: string; code: string | null }[] }).items.filter((x) => x.id !== vm.supplierId);
    setOpts(items);
    setPick(items[0]?.id ?? "");
  };
  const apply = async (sourceKind: "OWN" | "SUPPLIER", supplierId: string | null) => {
    if (busy) return;
    setBusy(true);
    setFail(null);
    try {
      const r = await setProductSupplierAction(unitSlug, { productId: vm.productId, sourceKind, supplierId });
      if (isFail(r)) {
        setFail(r);
        return;
      }
      setPicking(false);
      await reload();
    } catch {
      setFail({ ok: false, code: "UNKNOWN" });
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="flex min-w-0 flex-col gap-3">
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
        <h3 className="text-base font-bold text-[color:var(--color-ink)]">{isSup ? t("panel.title") : t("panel.titleOwn")}</h3>
        {isSup ? (
          <span data-testid="trips-supplier-notonsale" className="inline-flex w-fit items-center gap-1.5 whitespace-nowrap rounded-lg border border-dashed border-[color:var(--color-ink)] px-2.5 py-0.5 text-[13px] text-[color:var(--color-ink)]">
            <Icon name="lock" className="h-3.5 w-3.5" /> {t("panel.notOnSale")}
          </span>
        ) : null}
      </div>
      <p data-testid="trips-supplier-panel-name" data-supplier={vm.supplierId ?? ""} className="min-w-0 text-sm text-[color:var(--color-ink)] [overflow-wrap:anywhere]">
        {isSup ? (
          <>
            {t("panel.fromSupplier")}{" "}
            <a href={`/app/u/${unitSlug}/trips/products/suppliers/${vm.supplierId ?? ""}`} className="font-bold underline">
              {vm.supplierName ?? t("common.dash")}
            </a>
          </>
        ) : (
          t("panel.own")
        )}
      </p>
      {isSup ? <p className="text-[13px] text-[color:var(--color-ink-soft)]">{t("panel.notOnSaleLong")}</p> : null}
      {can && !picking ? (
        <div className="flex flex-wrap gap-2">
          <button type="button" data-testid="trips-supplier-change" className={BTN} disabled={busy} onClick={() => void openPick()}>
            {isSup ? t("panel.change") : t("panel.toSupplier")}
          </button>
          {isSup ? (
            <button type="button" data-testid="trips-supplier-unlink" className={BTN} disabled={busy} onClick={() => void apply("OWN", null)}>
              {t("panel.toOwn")}
            </button>
          ) : null}
        </div>
      ) : null}
      {isSup && vm.canChange && vm.status !== "DRAFT" ? <p className="text-[13px] text-[color:var(--color-muted)]">{t("panel.draftOnly")}</p> : null}
      {picking ? (
        <div className="flex min-w-0 flex-col gap-2 rounded-xl border border-[color:var(--color-line)] p-3">
          {opts === null ? (
            <p role="status" className="text-sm text-[color:var(--color-muted)]">{t("common.loading")}</p>
          ) : opts.length === 0 ? (
            <p className="text-sm text-[color:var(--color-muted)]">
              {t("panel.noSuppliers")}{" "}
              <a className="underline" href={`/app/u/${unitSlug}/trips/products/suppliers`}>
                {t("panel.openRegistry")}
              </a>
            </p>
          ) : (
            <label className="flex min-w-0 flex-col gap-1 text-sm">
              <span className="font-bold text-[color:var(--color-ink)]">{t("panel.pick")}</span>
              <select data-testid="trips-supplier-pick" className={INPUT} value={pick} onChange={(e) => setPick(e.target.value)}>
                {opts.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.code ? `${o.name} (${o.code})` : o.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <div className="flex flex-wrap gap-2">
            <button type="button" data-testid="trips-supplier-pick-confirm" className={BTN_PRIMARY} disabled={busy || !pick} onClick={() => void apply("SUPPLIER", pick)}>
              {t("panel.pickConfirm")}
            </button>
            <button type="button" className={BTN} disabled={busy} onClick={() => setPicking(false)}>
              {t("common.cancel")}
            </button>
          </div>
        </div>
      ) : null}
      <SupplierErr fail={fail} testid="trips-supplier-panel-error" />
    </div>
  );
}

// ═══════════════ ตารางต้นทุน ═══════════════
type Row = SupplierCostsView["rows"][number];
type Draft = { key: string; id: string | null; optionId: string; paxTypeId: string; mode: "NET" | "PCT_OF_RETAIL"; value: string; from: string; to: string; /** r1 m1: แถวที่บันทึกไว้คนละสกุลกับสินค้า */ oldCurrency: string | null };
let seq = 0;
/** r1 m5: BAD_STATE ของส่วนต้นทุนมีข้อความของตัวเอง (ไม่ใช่เรื่องเปลี่ยนผู้ให้บริการ) */
const costCode = (code: string) => (code === "BAD_STATE" ? "COST_BAD_STATE" : code);
const valueText = (r: Row): string => (r.mode === "NET" ? (r.valueMinor === null ? "" : minorToAmountText(r.valueMinor)) : r.pctToShopBp === null ? "" : bpToPctText(r.pctToShopBp));
/** 🔴 r1 m1: สกุลของแถว ≠ สกุลสินค้า ⇒ ช่องค่าว่าง ต้องกรอกใหม่ (ห้ามบันทึกตัวเลขเดิมข้ามสกุล) */
const draftOf = (r: Row, currency: string): Draft => ({
  key: r.id,
  id: r.id,
  optionId: r.optionId ?? "",
  paxTypeId: r.paxTypeId ?? "",
  mode: r.mode,
  value: r.currency === currency ? valueText(r) : "",
  from: r.travelFrom ?? "",
  to: r.travelTo ?? "",
  oldCurrency: r.currency === currency ? null : r.currency,
});
const same = (a: Draft, b: Draft) => a.optionId === b.optionId && a.paxTypeId === b.paxTypeId && a.mode === b.mode && a.value === b.value && a.from === b.from && a.to === b.to;
const ROWS_MAX = 200;

function CostTable({ unitSlug, view, canEdit, productArchived, reload }: { unitSlug: string; view: SupplierCostsView; canEdit: boolean; productArchived: boolean; reload: () => Promise<Loaded | null> }) {
  const t = useTranslations("trips.suppliers");
  const nm = useName();
  // base = ชุดที่ร่างบนจออ้างอยู่ (กุญแจที่ส่งตอนบันทึก) · view = ชุดล่าสุดที่แผงโหลดมา
  const [base, setBase] = useState(view);
  const [rows, setRows] = useState<Draft[]>(() => view.rows.map((r) => draftOf(r, view.currency)));
  const [busy, setBusy] = useState(false);
  const [fail, setFail] = useState<(VFail & { row?: number }) | null>(null);
  const [saved, setSaved] = useState(false);
  const orig = new Map(base.rows.map((r) => [r.id, draftOf(r, base.currency)]));
  const dirty = rows.length !== base.rows.length || rows.some((x) => !x.id || !orig.has(x.id) || !same(orig.get(x.id)!, x));
  const adopt = (v: SupplierCostsView) => {
    setBase(v);
    setRows(v.rows.map((r) => draftOf(r, v.currency)));
    setFail(null);
  };
  // r1 m4: แผงโหลดใหม่เพราะหน้าเปลี่ยน — ไม่มีแถวแก้ค้าง ⇒ รับชุดใหม่เลย · มีแถวแก้ค้างแต่ชุด/สกุลเปลี่ยน ⇒ คงแถวไว้ ห้ามบันทึกทับ (กล่องให้โหลดใหม่)
  const moved = base.key !== view.key || base.currency !== view.currency;
  if (moved && !dirty && !busy) adopt(view);
  const outdated = moved && dirty && !busy;
  const archived = view.supplierStatus !== "ACTIVE";
  const editable = canEdit && !archived && !productArchived;
  const rowOf = new Map(base.rows.map((r) => [r.id, r]));
  const ex = new Map(view.examples.map((e) => [e.rowId, e]));
  const optName = (id: string) => (id ? nm(view.options.find((o) => o.id === id)?.name, "—") : t("cost.allOptions"));
  const paxName = (id: string) => {
    if (!id) return t("cost.allPax");
    const p = view.paxTypes.find((x) => x.id === id);
    return p ? nm(p.label, p.code) : "—";
  };
  const touch = () => {
    setSaved(false);
    setFail(null);
  };
  const patch = (key: string, p: Partial<Draft>) => {
    touch();
    setRows((xs) => xs.map((x) => (x.key === key ? { ...x, ...p } : x)));
  };
  const add = () => {
    if (rows.length >= ROWS_MAX) return;
    touch();
    setRows((xs) => [...xs, { key: `n${++seq}`, id: null, optionId: "", paxTypeId: "", mode: "NET", value: "", from: "", to: "", oldCurrency: null }]);
  };
  const remove = (key: string) => {
    touch();
    setRows((xs) => xs.filter((x) => x.key !== key));
  };
  const save = async (list: Draft[]) => {
    if (busy) return;
    setSaved(false);
    setFail(null);
    // แปลงข้อความ ⇒ จำนวนเต็มด้วยสตริง · ผิดรูป ⇒ ชี้แถว (ไม่ส่งคำขอ)
    const out: Record<string, unknown>[] = [];
    for (let i = 0; i < list.length; i++) {
      const x = list[i]!;
      const v = x.mode === "NET" ? amountTextToMinor(x.value) : pctTextToBp(x.value);
      if (v === null || (x.to && !x.from) || (x.from && x.to && x.to < x.from)) {
        setFail({ ok: false, code: "INVALID_INPUT", row: i });
        return;
      }
      // S1.1c m4: ปีเกินเพดานของบริการ (พิมพ์ พ.ศ.) ⇒ ชี้แถว ไม่ส่งคำขอ
      if ([x.from, x.to].some((d) => d && Number(d.split("-")[0]) > base.travelYearMax)) {
        setFail({ ok: false, code: "COST_YEAR_RANGE", row: i });
        return;
      }
      out.push({ optionId: x.optionId || null, paxTypeId: x.paxTypeId || null, mode: x.mode, currency: base.currency, ...(x.mode === "NET" ? { valueMinor: v } : { pctToShopBp: v }), travelFrom: x.from || null, travelTo: x.to || null });
    }
    setBusy(true);
    try {
      const r = await setSupplierCostsAction(unitSlug, { productId: view.productId, expectedKey: base.key, currency: base.currency, rows: out }); // S1.1c M1: สกุลที่จอเห็น (ทุกแถว + ระดับคำขอ ครอบชุดว่าง)
      if (isFail(r)) {
        setFail(r as VFail & { row?: number });
        return;
      }
      const next = await reload(); // ตัวอย่างใหม่มาจากบริการ — แสดง "บันทึกแล้ว" หลังโหลดชุดใหม่เสร็จ
      if (next?.costs) adopt(next.costs);
      setSaved(true);
    } catch {
      setFail({ ok: false, code: "UNKNOWN" });
    } finally {
      setBusy(false);
    }
  };
  /** ผู้ใช้สั่งโหลดใหม่เอง ⇒ ทิ้งแถวที่แก้ค้าง ใช้ชุดล่าสุด (โหลดล้ม ⇒ แถวยังอยู่) */
  const reloadNow = async () => {
    if (busy) return;
    setBusy(true);
    setSaved(false);
    try {
      const next = await reload();
      if (next?.costs) adopt(next.costs);
    } finally {
      setBusy(false);
    }
  };
  const currencyMoved = fail?.code === "CURRENCY_MISMATCH" || (outdated && base.currency !== view.currency); // S1.1c M1: สินค้าเปลี่ยนสกุลหลังเปิดจอ
  const conflict = outdated || currencyMoved || fail?.code === "STATE_CONFLICT";
  const valueLabel = (r: Row) => (r.mode === "NET" ? t("cost.netVal", { v: valueText(r), c: r.currency }) : t("cost.pctVal", { v: valueText(r) }));
  const badRow = typeof fail?.row === "number" && !currencyMoved ? fail.row : null;

  const example = (x: Draft, i: number) => {
    const src = x.id ? rowOf.get(x.id) : undefined;
    if (x.oldCurrency && src)
      return (
        <p data-testid={`trips-scost-currency-${i}`} data-currency={x.oldCurrency} data-state="currency" role="status" className="min-w-0 text-[13px] font-bold text-[color:var(--color-danger)] [overflow-wrap:anywhere]">
          {t(editable ? "cost.currencyChanged" : "cost.currencyChangedView", { old: valueLabel(src), from: x.oldCurrency, to: view.currency })}
        </p>
      );
    const o = x.id ? orig.get(x.id) : undefined;
    const e = x.id && o && same(o, x) ? ex.get(x.id) : undefined;
    if (!e)
      return (
        <p data-testid={`trips-scost-example-${i}`} data-state="pending" className="text-[13px] text-[color:var(--color-muted)]">
          {t("cost.examplePending")}
        </p>
      );
    const attrs = { "data-retail": e.retailUnitMinor ?? "", "data-cost": e.costUnitMinor ?? "", "data-shop": e.shopGetsUnitMinor ?? "" };
    if (e.retailUnitMinor !== null && e.costUnitMinor !== null && e.shopGetsUnitMinor !== null)
      return (
        <p data-testid={`trips-scost-example-${i}`} data-state={e.shopGetsUnitMinor < 0 ? "loss" : "ok"} {...attrs} className="text-[13px] text-[color:var(--color-ink)] [overflow-wrap:anywhere]">
          {t("cost.example", { sell: moneyText(e.retailUnitMinor, view.currency), cost: moneyText(e.costUnitMinor, view.currency), shop: moneyText(e.shopGetsUnitMinor, view.currency) })}
          {e.shopGetsUnitMinor < 0 ? <b className="ml-2 text-[color:var(--color-danger)]">{t("cost.loss")}</b> : null}
        </p>
      );
    return (
      <p data-testid={`trips-scost-example-${i}`} data-state="noretail" {...attrs} className="text-[13px] text-[color:var(--color-ink-soft)] [overflow-wrap:anywhere]">
        {e.costUnitMinor !== null ? t("cost.exampleNoRetail", { cost: moneyText(e.costUnitMinor, view.currency) }) : t("cost.exampleNone")}
      </p>
    );
  };

  return (
    <div data-testid="trips-scost" data-key={view.key} data-can-edit={editable ? "1" : "0"} data-currency={view.currency} className="flex min-w-0 flex-col gap-3 border-t border-[color:var(--color-line)] pt-4">
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
        <h3 className="text-base font-bold text-[color:var(--color-ink)]">{t("cost.title", { c: view.currency })}</h3>
        <span data-testid="trips-scost-estimate" className="inline-flex w-fit items-center whitespace-nowrap rounded-md border border-dashed border-[color:var(--color-ink)] px-2 py-0.5 text-sm text-[color:var(--color-ink)]">
          {t("cost.estimate")}
        </span>
      </div>
      <p className="text-[13px] text-[color:var(--color-ink-soft)]">{t("cost.howto")}</p>
      <p data-testid="trips-scost-basis" className="text-[13px] text-[color:var(--color-muted)]">{t("cost.basis")}</p>
      {!canEdit ? (
        <p data-testid="trips-scost-readonly" role="status" className="rounded-lg bg-[color:var(--color-surface-2)] px-3 py-2 text-sm text-[color:var(--color-muted)]">
          {t("cost.readOnly")}
        </p>
      ) : null}
      {canEdit && productArchived ? (
        <p data-testid="trips-scost-product-archived" role="status" className="rounded-lg border border-dashed border-[color:var(--color-line)] px-3 py-2 text-sm text-[color:var(--color-ink-soft)]">
          {t("cost.productArchived")}
        </p>
      ) : canEdit && archived ? (
        <p data-testid="trips-scost-archived" role="status" className="rounded-lg border border-dashed border-[color:var(--color-line)] px-3 py-2 text-sm text-[color:var(--color-ink-soft)]">
          {t("cost.archived")}
        </p>
      ) : null}
      {rows.length === 0 ? <p data-testid="trips-scost-empty" className="text-sm text-[color:var(--color-muted)]">{t("cost.empty")}</p> : null}
      <ol className="flex min-w-0 flex-col gap-2">
        {rows.map((x, i) => (
          <li
            key={x.key}
            data-testid={`trips-scost-row-${i}`}
            data-row-id={x.id ?? ""}
            data-invalid={badRow === i ? "1" : undefined}
            aria-label={t("cost.row", { n: i + 1 })}
            className={`flex min-w-0 flex-col gap-2 rounded-lg border p-3 ${badRow === i ? "border-[1.5px] border-[color:var(--color-danger)]" : "border-[color:var(--color-line)]"}`}
          >
            {editable ? (
              <div className="grid min-w-0 grid-cols-2 gap-2 2xl:grid-cols-3">
                <label className="flex min-w-0 flex-col gap-1 text-sm">
                  <span className="text-[color:var(--color-muted)]">{t("cost.option")}</span>
                  <select data-testid={`trips-scost-option-${i}`} className={INPUT} value={x.optionId} disabled={busy} onChange={(e) => patch(x.key, { optionId: e.target.value })}>
                    <option value="">{t("cost.allOptions")}</option>
                    {view.options.map((o) => (
                      <option key={o.id} value={o.id}>
                        {nm(o.name, "—")}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="flex min-w-0 flex-col gap-1 text-sm">
                  <span className="text-[color:var(--color-muted)]">{t("cost.pax")}</span>
                  <select data-testid={`trips-scost-pax-${i}`} className={INPUT} value={x.paxTypeId} disabled={busy} onChange={(e) => patch(x.key, { paxTypeId: e.target.value })}>
                    <option value="">{t("cost.allPax")}</option>
                    {view.paxTypes.map((p) => (
                      <option key={p.id} value={p.id}>
                        {nm(p.label, p.code)}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="flex min-w-0 flex-col gap-1 text-sm">
                  <span className="text-[color:var(--color-muted)]">{t("cost.mode")}</span>
                  <select data-testid={`trips-scost-mode-${i}`} className={INPUT} value={x.mode} disabled={busy} onChange={(e) => patch(x.key, { mode: e.target.value === "PCT_OF_RETAIL" ? "PCT_OF_RETAIL" : "NET", value: "" })}>
                    <option value="NET">{t("cost.modeNET")}</option>
                    <option value="PCT_OF_RETAIL">{t("cost.modePCT")}</option>
                  </select>
                </label>
                <label className="flex min-w-0 flex-col gap-1 text-sm">
                  <span className="text-[color:var(--color-muted)]">{x.mode === "NET" ? t("cost.valueNET", { c: view.currency }) : t("cost.valuePCT")}</span>
                  <input
                    data-testid={`trips-scost-value-${i}`}
                    className={`${INPUT} text-right tabular-nums`}
                    inputMode="decimal"
                    maxLength={14}
                    value={x.value}
                    disabled={busy}
                    aria-invalid={badRow === i || undefined}
                    onChange={(e) => patch(x.key, { value: e.target.value })}
                  />
                </label>
                <label className="flex min-w-0 flex-col gap-1 text-sm">
                  <span className="text-[color:var(--color-muted)]">{t("cost.from")}</span>
                  <input data-testid={`trips-scost-from-${i}`} type="date" className={INPUT} value={x.from} disabled={busy} onChange={(e) => patch(x.key, { from: e.target.value })} />
                </label>
                <label className="flex min-w-0 flex-col gap-1 text-sm">
                  <span className="text-[color:var(--color-muted)]">{t("cost.to")}</span>
                  <input data-testid={`trips-scost-to-${i}`} type="date" className={INPUT} value={x.to} disabled={busy} onChange={(e) => patch(x.key, { to: e.target.value })} />
                </label>
              </div>
            ) : (
              <div className="flex min-w-0 flex-wrap items-baseline justify-between gap-2 text-sm">
                <span className="min-w-0 text-[color:var(--color-ink)] [overflow-wrap:anywhere]">
                  <b>{optName(x.optionId)}</b> · {paxName(x.paxTypeId)}
                  {x.from ? ` · ${x.to ? t("cost.range", { from: x.from, to: x.to }) : t("cost.rangeOpen", { from: x.from })}` : ""}
                </span>
                <b data-testid={`trips-scost-value-${i}`} className="whitespace-nowrap tabular-nums text-[color:var(--color-ink)]">
                  {x.id && rowOf.has(x.id) ? valueLabel(rowOf.get(x.id)!) : ""}
                </b>
              </div>
            )}
            <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
              {example(x, i)}
              {editable ? (
                <button type="button" data-testid={`trips-scost-remove-${i}`} className={BTN_DANGER} disabled={busy} aria-label={t("cost.removeAria", { n: i + 1 })} onClick={() => remove(x.key)}>
                  {t("cost.remove")}
                </button>
              ) : null}
            </div>
            {badRow === i ? (
              <p data-testid={`trips-scost-row-error-${i}`} role="alert" className="text-[13px] font-bold text-[color:var(--color-danger)]">
                {t(`cost.rowErr.${fail?.code === "COST_OVERLAP" || fail?.code === "NOT_FOUND" || fail?.code === "COST_YEAR_RANGE" ? fail.code : "INVALID_INPUT"}`)}
              </p>
            ) : null}
          </li>
        ))}
      </ol>
      {editable ? (
        <div className="grid grid-cols-2 gap-2.5">
          <button type="button" data-testid="trips-scost-add" className={`${BTN} w-full`} disabled={busy || rows.length >= ROWS_MAX} onClick={add}>
            {t("cost.add")}
          </button>
          <button type="button" data-testid="trips-scost-save" className={`${BTN_PRIMARY} w-full`} disabled={busy || conflict} onClick={() => void save(rows)}>
            {busy ? t("common.working") : t("cost.save")}
          </button>
        </div>
      ) : null}
      {canEdit && archived && !productArchived && view.rows.length ? (
        <button type="button" data-testid="trips-scost-clear" className={`${BTN_DANGER} w-fit`} disabled={busy} onClick={() => void save([])}>
          {t("cost.clear")}
        </button>
      ) : null}
      {saved && !fail && !conflict ? (
        <p role="status" data-testid="trips-scost-saved" className="text-sm text-[color:var(--color-ink-soft)]">
          {t("cost.saved")}
        </p>
      ) : null}
      {conflict ? (
        <div data-testid="trips-scost-conflict" data-reason={currencyMoved ? "currency" : "conflict"} role="alert" className="flex min-w-0 flex-wrap items-center justify-between gap-2 rounded-lg border border-[color:var(--color-danger)] px-3 py-2 text-sm text-[color:var(--color-danger)]">
          <span className="min-w-0 [overflow-wrap:anywhere]">{t(currencyMoved ? "cost.currencyMoved" : "cost.conflict")}</span>
          <button type="button" data-testid="trips-scost-reload" className={BTN} disabled={busy} onClick={() => void reloadNow()}>
            {t("common.reload")}
          </button>
        </div>
      ) : fail ? (
        <div className="flex min-w-0 flex-col gap-2">
          <SupplierErr fail={{ ...fail, code: costCode(fail.code) }} testid="trips-scost-error" />
          {fail.code === "BAD_STATE" ? (
            <button type="button" data-testid="trips-scost-reload" className={`${BTN} w-fit`} disabled={busy} onClick={() => void reloadNow()}>
              {t("common.reload")}
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
