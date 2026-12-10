"use client";
// TRIPS L1.2 b1 ▸ ฟอร์ม "เพิ่มประเภทเคบิน" / "แก้ประเภท" (ภาพ 09b-cabin-types B2 #2 #3 · createCabinType / updateCabinType)
//   ใช้ร่วมทุกเรือ vs เฉพาะเรือลำเดียว — มีเคบินอ้างอยู่ ⇒ ล็อกการย้ายพร้อมเหตุผล + ทางไปต่อ (CABIN_TYPE_IN_USE) · รหัสซ้ำ ⇒ บอกที่ช่อง + เสนอรหัสอื่น (DUPLICATE_CODE)
//   ชื่อ/คำบรรยายมีไทย + อังกฤษ (บริการรับ {th,en} ทั้งคู่) · ราคาฐานเป็นบาท (บริการเก็บสตางค์ · สกุล THB) · 390 = อ่านอย่างเดียว
import { useState } from "react";
import { useTranslations } from "next-intl";
import type { CabinTypeDTO } from "@/lib/modules/trips";
import type { TypeUsage, VesselCardVM } from "@/app/app/u/[unitSlug]/trips/products/vessels/_vm";
import { createCabinTypeAction, updateCabinTypeAction } from "@/lib/modules/trips/liveaboard/vessel-actions";
import { BTN, BTN_PRIMARY, ChoiceCard, Crumbs, ErrBox, FieldErr, FieldHint, FieldLabel, KV, MobileNote, Note, PhotoSlots, ProductsSubNav, Tag, UnitInput, V_CARD, V_EDIT, V_H1, V_H2, V_INPUT, V_MOBILE, baht, isFail, isRec, useAct, useName } from "./VesselParts";

const CODE_RE = /^[A-Z0-9-]{1,4}$/;
const str = (o: unknown, k: "th" | "en") => (isRec(o) && typeof o[k] === "string" ? (o[k] as string) : "");
/** รหัสอื่นที่ยังไม่ซ้ำ (≤ 4 ตัว ตามกติกาบริการ) */
function suggestCode(code: string, taken: Set<string>): string {
  const stem = code.replace(/[^A-Z0-9]/g, "").slice(0, 3) || "T";
  for (let i = 2; i < 10; i++) if (!taken.has(`${stem}${i}`)) return `${stem}${i}`;
  return `${stem.slice(0, 2)}10`;
}

export default function CabinTypeForm({ unitSlug, mode, type, types, cards, usage, presetVessel, canEdit }: { unitSlug: string; mode: "add" | "edit"; type: CabinTypeDTO | null; types: CabinTypeDTO[]; cards: VesselCardVM[]; usage: TypeUsage; presetVessel: string | null; canEdit: boolean }) {
  const t = useTranslations("trips.vessels");
  const nm = useName();
  const a = useAct();
  const base = `/app/u/${unitSlug}/trips/products/vessels/cabin-types`;
  const x = type;
  const active = cards.filter((c) => c.status === "ACTIVE");
  const [code, setCode] = useState(x?.code ?? "");
  const [sort, setSort] = useState(String(x?.sortOrder ?? types.filter((y) => y.status === "ACTIVE").length + 1));
  const [nameTh, setNameTh] = useState(str(x?.name, "th"));
  const [nameEn, setNameEn] = useState(str(x?.name, "en"));
  const [descTh, setDescTh] = useState(str(x?.description, "th"));
  const [descEn, setDescEn] = useState(str(x?.description, "en"));
  const [price, setPrice] = useState(x?.basePriceMinor != null ? (x.basePriceMinor / 100).toFixed(2).replace(/\.00$/, "") : "");
  const initVessel = x ? x.vesselId : presetVessel && active.some((c) => c.id === presetVessel) ? presetVessel : null;
  const [scope, setScope] = useState<"SHARED" | "OWN">(initVessel ? "OWN" : "SHARED");
  const [vesselId, setVesselId] = useState<string>(initVessel ?? active[0]?.id ?? "");
  const [tried, setTried] = useState(false);
  const [saved, setSaved] = useState(false);
  const u = x ? usage[x.id] : undefined;
  const users = [...(u?.drafts ?? []), ...(u?.plans ?? [])]; // ผังที่ใช้อยู่ทับร่างของลำเดียวกัน
  const userList = [...new Map(users.map((y) => [y.vesselId, y])).values()];
  const [inUseHit, setInUseHit] = useState(false);
  const locked = mode === "edit" && (userList.length > 0 || inUseHit);
  const priceNum = price.trim() === "" ? null : /^\d{1,9}(\.\d{1,2})?$/.test(price.replace(/,/g, "").trim()) ? Math.round(Number(price.replace(/,/g, "").trim()) * 100) : NaN;
  const errs = {
    code: !CODE_RE.test(code) ? t("typeForm.codeFormat") : null,
    sort: !/^\d{1,4}$/.test(sort.trim()) ? t("form.intRange", { min: 0, max: 9999 }) : null,
    nameTh: !nameTh.trim() ? t("form.required") : null,
    nameEn: !nameEn.trim() ? t("form.required") : null,
    price: Number.isNaN(priceNum) ? t("typeForm.priceFormat") : null,
    vessel: scope === "OWN" && !vesselId ? t("form.pickRequired") : null,
  };
  const show = (k: keyof typeof errs) => (tried ? errs[k] : null);
  const f = a.fail;
  const targetVessel = scope === "OWN" ? vesselId : null;
  const dupText = () => {
    const taken = new Set(types.map((y) => y.code));
    const suggest = suggestCode(code, taken);
    const sharedHit = types.some((y) => y.id !== x?.id && y.code === code && !y.vesselId);
    const ownHit = types.some((y) => y.id !== x?.id && y.code === code && y.vesselId === targetVessel);
    return sharedHit ? t("typeForm.dupShared", { code, suggest }) : ownHit ? t("typeForm.dupOwn", { code, suggest }) : t("typeForm.dup", { code, suggest });
  };
  const submit = async () => {
    setTried(true);
    setSaved(false);
    if (Object.values(errs).some(Boolean)) return;
    const body = {
      code,
      sortOrder: Number(sort),
      name: { th: nameTh.trim(), en: nameEn.trim() },
      description: descTh.trim() || descEn.trim() ? { th: descTh.trim(), en: descEn.trim() } : null,
      basePriceMinor: priceNum,
    };
    if (mode === "add") {
      const r = await a.run("save", () => createCabinTypeAction(unitSlug, { ...body, vesselId: targetVessel }), { refresh: false });
      if (!isFail(r)) a.router.push(`${base}${targetVessel ? `?vessel=${encodeURIComponent(targetVessel)}` : ""}`);
      return;
    }
    if (!x) return;
    const r = await a.run("save", () => updateCabinTypeAction(unitSlug, { cabinTypeId: x.id, expectedUpdatedAt: x.updatedAt, ...body, ...(targetVessel !== x.vesselId ? { vesselId: targetVessel } : {}) }));
    if (isFail(r)) {
      if (r.code === "CABIN_TYPE_IN_USE") setInUseHit(true);
      return;
    }
    setSaved(true);
  };
  const name = x ? nm(x.name, x.code) : "";
  const busy = a.busy !== null;
  const lockList = userList.map((y) => `${y.code} ${y.n}`).join(" · ");
  const effect = mode === "edit" ? t("typeForm.effectEdit") : targetVessel ? t("typeForm.effectAdd", { name: nm(active.find((c) => c.id === targetVessel)?.name, "") }) : t("typeForm.effectAddShared");
  const fieldFail = f && ["DUPLICATE_CODE", "CABIN_TYPE_IN_USE"].includes(f.code);

  const readOnly = x ? (
    <section data-testid="trips-cabintype-readonly" className={V_CARD}>
      <div className="flex flex-col gap-2.5">
        <KV k={t("typeForm.roCode")} v={x.code} />
        <KV k={t("typeForm.roName")} v={`${str(x.name, "th")} · ${str(x.name, "en")}`} />
        <KV k={t("typeForm.roVessel")} v={x.vesselId ? nm(cards.find((c) => c.id === x.vesselId)?.name, "") : t("types.allShips")} />
        <KV k={t("typeForm.roPrice")} v={x.basePriceMinor === null ? t("typeForm.noPrice") : t("typeForm.perPerson", { price: baht(x.basePriceMinor) })} />
        <KV k={t("typeForm.roPlans")} v={(u?.plans ?? []).map((y) => t("types.inPlan", { code: y.code, n: y.n })).join(" · ") || t("common.dash")} />
      </div>
    </section>
  ) : null;

  return (
    <div data-testid="trips-cabintype-form" data-mode={mode} className="flex min-w-0 flex-col gap-6">
      <div className="flex flex-col gap-4">
        <Crumbs items={[{ label: t("crumb.products"), href: `/app/u/${unitSlug}/trips/products` }, { label: t("crumb.cabinTypes"), href: base }, { label: mode === "add" ? t("crumb.addType") : name }]} />
        <ProductsSubNav unitSlug={unitSlug} active="cabinTypes" />
      </div>
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <h1 className={V_H1}>{mode === "add" ? t("typeForm.titleAdd") : t("typeForm.titleEdit", { name })}</h1>
          {x ? <Tag tone={x.status === "ACTIVE" ? "ink" : "muted"}>{t(`types.${x.status === "ACTIVE" ? "ACTIVE" : "ARCHIVED"}`)}</Tag> : null}
        </div>
        {canEdit ? (
          <div className={`flex gap-2 ${V_EDIT}`}>
            <a href={base} className={`${BTN} min-h-12 px-5`}>
              {t("common.cancel")}
            </a>
            <button type="button" data-testid="trips-cabintype-save" className={`${BTN_PRIMARY} min-h-12 px-5`} disabled={busy} onClick={() => void submit()}>
              {busy ? t("common.saving") : t("common.save")}
            </button>
          </div>
        ) : null}
      </div>
      <MobileNote what={mode === "add" ? t("mobile.typeAdd") : t("mobile.typeEdit")} />
      {canEdit && (f && !fieldFail) ? (
        <div className={V_EDIT}>
          <ErrBox fail={f} />
        </div>
      ) : null}
      {saved ? (
        <div className={V_EDIT}>
          <Note tone="ink" icon="check" title={t("typeForm.saved")} />
        </div>
      ) : null}
      {readOnly ? <div className={canEdit ? V_MOBILE : ""}>{readOnly}</div> : null}

      {canEdit ? (
        <div className={`grid min-w-0 grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_360px] ${V_EDIT}`}>
          <div className="flex min-w-0 flex-col gap-5">
            <section className={V_CARD}>
              <h2 className={V_H2}>{t("typeForm.section")}</h2>
              <div className="grid min-w-0 gap-x-5 gap-y-4 md:grid-cols-2">
                <div>
                  <FieldLabel label={t("typeForm.code")} hint={t("typeForm.codeHint")} htmlFor="ct-code" />
                  <UnitInput id="ct-code" data-testid="trips-cabintype-code" value={code} maxLength={4} invalid={!!show("code") || f?.code === "DUPLICATE_CODE"} onChange={(e) => setCode(e.target.value.toUpperCase())} />
                  <FieldErr testid="trips-cabintype-code-error" text={show("code") ?? (f?.code === "DUPLICATE_CODE" ? dupText() : null)} />
                </div>
                <div>
                  <FieldLabel label={t("typeForm.sort")} htmlFor="ct-sort" />
                  <UnitInput id="ct-sort" inputMode="numeric" value={sort} invalid={!!show("sort")} onChange={(e) => setSort(e.target.value)} />
                  <FieldErr text={show("sort")} />
                </div>
                <div>
                  <FieldLabel label={t("typeForm.nameTh")} htmlFor="ct-th" />
                  <UnitInput id="ct-th" data-testid="trips-cabintype-name-th" value={nameTh} maxLength={80} invalid={!!show("nameTh")} onChange={(e) => setNameTh(e.target.value)} />
                  <FieldErr text={show("nameTh")} />
                </div>
                <div>
                  <FieldLabel label={t("typeForm.nameEn")} htmlFor="ct-en" />
                  <UnitInput id="ct-en" data-testid="trips-cabintype-name-en" value={nameEn} maxLength={80} invalid={!!show("nameEn")} onChange={(e) => setNameEn(e.target.value)} />
                  <FieldErr text={show("nameEn")} />
                </div>
                <div>
                  <FieldLabel label={t("typeForm.descTh")} hint={t("typeForm.descHint")} htmlFor="ct-dth" />
                  <textarea id="ct-dth" rows={2} maxLength={2000} className={`${V_INPUT} rounded-xl px-4 py-3`} value={descTh} onChange={(e) => setDescTh(e.target.value)} />
                </div>
                <div>
                  <FieldLabel label={t("typeForm.descEn")} hint={t("typeForm.descHint")} htmlFor="ct-den" />
                  <textarea id="ct-den" rows={2} maxLength={2000} className={`${V_INPUT} rounded-xl px-4 py-3`} value={descEn} onChange={(e) => setDescEn(e.target.value)} />
                </div>
                <div>
                  <FieldLabel label={t("typeForm.price")} hint={t("common.optional")} htmlFor="ct-price" />
                  <UnitInput id="ct-price" data-testid="trips-cabintype-price" inputMode="decimal" value={price} unit={t("typeForm.priceUnit")} invalid={!!show("price")} onChange={(e) => setPrice(e.target.value)} />
                  <FieldErr text={show("price")} />
                  {!show("price") ? <FieldHint text={t("typeForm.priceHint")} /> : null}
                </div>
              </div>
            </section>
            <section data-testid="trips-cabintype-scope" className={V_CARD}>
              <h2 className={V_H2}>{t("typeForm.vesselSection")}</h2>
              <div className="flex flex-col gap-3">
                <ChoiceCard name="ct-scope" value="SHARED" testid="trips-cabintype-shared" checked={scope === "SHARED"} disabled={locked && scope !== "SHARED"} onChange={() => setScope("SHARED")} title={t("typeForm.shared")} hint={locked && scope !== "SHARED" ? t("typeForm.sharedLocked") : t("typeForm.sharedHint")} />
                <ChoiceCard name="ct-scope" value="OWN" testid="trips-cabintype-own" checked={scope === "OWN"} disabled={locked && scope !== "OWN"} onChange={() => setScope("OWN")} title={t("typeForm.own")} hint={locked && scope !== "OWN" ? t("typeForm.ownLocked") : undefined}>
                  {scope === "OWN" ? (
                    <span className="flex flex-col gap-1">
                      <select aria-label={t("typeForm.pickVessel")} data-testid="trips-cabintype-vessel" disabled={locked} className={`${V_INPUT} rounded-xl px-4`} value={vesselId} onChange={(e) => setVesselId(e.target.value)}>
                        {active.map((c) => (
                          <option key={c.id} value={c.id}>
                            {nm(c.name, c.code)}
                          </option>
                        ))}
                      </select>
                      <FieldErr text={show("vessel")} />
                    </span>
                  ) : null}
                </ChoiceCard>
                {locked ? (
                  <Note icon="lock" title={x?.vesselId ? t("typeForm.lockToShared") : t("typeForm.lockToOwn")} testid="trips-cabintype-locked">
                    {t("typeForm.lockBody", { list: lockList || t("common.dash") })}
                  </Note>
                ) : null}
                {f?.code === "CABIN_TYPE_IN_USE" ? <ErrBox fail={f} /> : null}
              </div>
            </section>
          </div>
          <aside className="flex min-w-0 flex-col gap-4">
            <PhotoSlots title={t("typeForm.photos")} count={x?.photoFileIds.length ?? 0} note={t("typeForm.photoNote")} />
            <Note tone="blue" icon="check">
              {effect}
            </Note>
          </aside>
        </div>
      ) : null}
    </div>
  );
}
