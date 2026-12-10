"use client";
// TRIPS L1.2 b1 ▸ ฟอร์ม "เพิ่มเรือ" / "ข้อมูลเรือ" (ภาพ 09b-vessels B1 #3 #4 · createVessel / updateVessel)
//   ผูกกับรายการ เรือ/รถ/ไกด์ 3 ทาง (ใช้ที่มี · เพิ่มใหม่ · ไม่ผูก) — ตัวเลือกที่เลือกไม่ได้บอกเหตุผล · รหัสล็อกหลังสร้าง (OQ11)
//   แขกสูงสุดต่ำกว่าเตียงขายได้ของผังที่เผยแพร่ ⇒ บอกค่าต่ำสุดก่อนกดบันทึก (มติภาพข้อ 10) · มีทริปอนาคต ⇒ เปลี่ยนการผูกไม่ได้ (VESSEL_IN_USE บอกที่กล่องผูก)
//   390 = รายละเอียดอ่านอย่างเดียว + แถบ "บนมือถือดูได้อย่างเดียว" · รูป: ยังไม่มีตัวเลือกไฟล์ของร้าน ⇒ แสดงจำนวน + เหตุผล (ไม่ส่ง photoFileIds = รูปเดิมคงอยู่)
import { useState } from "react";
import { useTranslations } from "next-intl";
import type { BoatOption, VesselCardVM } from "@/app/app/u/[unitSlug]/trips/products/vessels/_vm";
import { createVesselAction, updateVesselAction } from "@/lib/modules/trips/liveaboard/vessel-actions";
import { BTN, BTN_PRIMARY, ChoiceCard, Crumbs, ErrBox, FieldErr, FieldHint, FieldLabel, Icon, KV, MobileNote, Note, PhotoSlots, ProductsSubNav, Tag, UnitInput, V_CARD, V_EDIT, V_H1, V_H2, V_INPUT, V_MOBILE, isFail, isRec, useAct, useName } from "./VesselParts";

const CODE_RE = /^[A-Z0-9-]{1,12}$/;
type Mode = "LINK" | "NEW" | "NONE";
const intOrNull = (s: string): number | null | "bad" => {
  const x = s.trim();
  if (!x) return null;
  if (!/^\d+$/.test(x)) return "bad";
  const n = Number(x);
  return n >= 1 && n <= 100_000 ? n : "bad";
};
const lenOrNull = (s: string): number | null | "bad" => {
  const x = s.trim();
  if (!x) return null;
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(x)) return "bad";
  const n = Number(x);
  return n > 0 ? n : "bad";
};

export type VesselFormProps = {
  unitSlug: string;
  mode: "add" | "edit";
  vessel: VesselCardVM | null;
  boats: BoatOption[] | null;
  canEdit: boolean;
  canResourceEdit: boolean;
  /** เตียงขายได้สูงสุดของผังที่เผยแพร่ (ค่าต่ำสุดของแขกสูงสุด) */
  minGuests: { version: number; sellable: number } | null;
};

function ReadOnly({ unitSlug, vessel, boats }: { unitSlug: string; vessel: VesselCardVM; boats: BoatOption[] | null }) {
  const t = useTranslations("trips.vessels");
  const nm = useName();
  const boat = boats?.find((b) => b.id === vessel.resourceId) ?? null;
  const en = isRec(vessel.name) && typeof vessel.name.en === "string" ? vessel.name.en : "";
  const size = [vessel.grossTonnage ? `${vessel.grossTonnage} ${t("unit.ton")}` : null, vessel.lengthM ? `${vessel.lengthM.toFixed(2)} ${t("unit.m")}` : null].filter(Boolean).join(" · ");
  return (
    <section data-testid="trips-vessel-readonly" className={V_CARD}>
      <div className="flex flex-col gap-2.5">
        <KV k={t("form.roCode")} v={vessel.code} />
        <KV
          k={t("form.roName")}
          v={
            <span className="flex flex-col">
              <span>{nm(vessel.name, vessel.code)}</span>
              {en ? <span className="text-[13px] text-[color:var(--color-muted)]">{en}</span> : null}
            </span>
          }
        />
        <KV k={t("form.roGuests")} v={`${vessel.maxGuests} ${t("unit.person")}`} />
        <KV k={t("form.roLicence")} v={vessel.licenceCapacity ? `${vessel.licenceCapacity} ${t("unit.person")}` : t("common.dash")} />
        <KV k={t("form.roSize")} v={size || t("common.dash")} />
        <KV k={t("form.roPort")} v={vessel.homePort ?? t("common.dash")} />
        <KV k={t("form.roResource")} v={vessel.resourceId ? (boat ? t("form.roLinked", { name: boat.name }) : t("form.roLinkedId")) : t("list.notLinked")} />
      </div>
      <a href={`/app/u/${unitSlug}/trips/products/vessels/${vessel.id}/plan`} className={`${BTN_PRIMARY} min-h-12 w-full`}>
        {t("form.openRo")}
      </a>
    </section>
  );
}

export default function VesselForm({ unitSlug, mode, vessel, boats, canEdit, canResourceEdit, minGuests }: VesselFormProps) {
  const t = useTranslations("trips.vessels");
  const nm = useName();
  const a = useAct();
  const base = `/app/u/${unitSlug}/trips/products/vessels`;
  const v = vessel;
  const nameOf = (k: "th" | "en") => (v && isRec(v.name) && typeof v.name[k] === "string" ? (v.name[k] as string) : "");
  const [code, setCode] = useState(v?.code ?? "");
  const [maxGuests, setMaxGuests] = useState(v ? String(v.maxGuests) : "");
  const [nameTh, setNameTh] = useState(nameOf("th"));
  const [nameEn, setNameEn] = useState(nameOf("en"));
  const [licence, setLicence] = useState(v?.licenceCapacity ? String(v.licenceCapacity) : "");
  const [port, setPort] = useState(v?.homePort ?? "");
  const [ton, setTon] = useState(v?.grossTonnage ? String(v.grossTonnage) : "");
  const [len, setLen] = useState(v?.lengthM ? v.lengthM.toFixed(2) : "");
  const initMode: Mode = v ? (v.resourceId ? "LINK" : "NONE") : boats && boats.some((b) => b.active && !b.takenBy) ? "LINK" : "NONE";
  const [linkMode, setLinkMode] = useState<Mode>(initMode);
  const pickable = (boats ?? []).filter((b) => b.active && (!b.takenBy || b.takenBy.id === v?.id));
  const unavailable = (boats ?? []).filter((b) => !pickable.includes(b));
  const [boatId, setBoatId] = useState<string>(v?.resourceId ?? pickable[0]?.id ?? "");
  const [tried, setTried] = useState(false);
  const [saved, setSaved] = useState<{ w28: boolean } | null>(null);
  const [inUse, setInUse] = useState<number | null>(null);

  const mg = /^\d+$/.test(maxGuests.trim()) ? Number(maxGuests) : NaN;
  const errs = {
    code: mode === "add" && !CODE_RE.test(code) ? t("form.codeFormat") : null,
    maxGuests: !(mg >= 1 && mg <= 200) ? t("form.intRange", { min: 1, max: 200 }) : null,
    nameTh: !nameTh.trim() ? t("form.required") : null,
    nameEn: !nameEn.trim() ? t("form.required") : null,
    licence: intOrNull(licence) === "bad" ? t("form.intRange", { min: 1, max: 100000 }) : null,
    ton: intOrNull(ton) === "bad" ? t("form.intRange", { min: 1, max: 100000 }) : null,
    len: lenOrNull(len) === "bad" ? t("form.lengthFormat") : null,
    boat: linkMode === "LINK" && !boatId ? t("form.pickRequired") : null,
  };
  const belowMin = minGuests && mg >= 1 && mg < minGuests.sellable ? minGuests : null;
  const bad = Object.values(errs).some(Boolean) || !!belowMin;
  const f = a.fail;
  const show = (k: keyof typeof errs) => (tried ? errs[k] : null);

  const submit = async () => {
    setTried(true);
    setSaved(null);
    if (bad) return;
    const lic = intOrNull(licence), gt = intOrNull(ton), ln = lenOrNull(len);
    const resource = linkMode === "LINK" ? { mode: "LINK", resourceId: boatId } : linkMode === "NEW" ? { mode: "NEW" } : { mode: "NONE" };
    const common = { name: { th: nameTh.trim(), en: nameEn.trim() }, maxGuests: mg, licenceCapacity: lic, grossTonnage: gt, lengthM: ln, homePort: port.trim() || null };
    if (mode === "add") {
      const r = await a.run("save", () => createVesselAction(unitSlug, { code, ...common, resource }), { refresh: false });
      if (!isFail(r)) a.router.push(`${base}/${r.id}/plan`);
      return;
    }
    if (!v) return;
    const linkChanged = linkMode === "NEW" || (linkMode === "NONE" ? v.resourceId !== null : boatId !== v.resourceId);
    const r = await a.run("save", () => updateVesselAction(unitSlug, { vesselId: v.id, expectedUpdatedAt: v.updatedAt, ...common, ...(linkChanged ? { resource } : {}) }));
    if (isFail(r)) {
      if (r.code === "VESSEL_IN_USE") setInUse(Array.isArray(r.details?.departureIds) ? r.details.departureIds.length : 0);
      return;
    }
    setInUse(null);
    setSaved({ w28: r.warnings.some((w) => w.code === "W28") });
  };

  const title = mode === "add" ? t("form.titleAdd") : t("form.titleEdit");
  const name = v ? nm(v.name, v.code) : "";
  const busy = a.busy !== null;
  const fieldFail = f && ["DUPLICATE_CODE", "OVER_MAX_GUESTS", "RESOURCE_INVALID", "RESOURCE_TAKEN", "VESSEL_IN_USE"].includes(f.code);

  return (
    <div data-testid="trips-vessel-form" data-mode={mode} className="flex min-w-0 flex-col gap-6">
      <div className="flex flex-col gap-4">
        <Crumbs items={[{ label: t("crumb.products"), href: `/app/u/${unitSlug}/trips/products` }, { label: t("crumb.vessels"), href: base }, { label: mode === "add" ? t("crumb.add") : name }]} />
        <ProductsSubNav unitSlug={unitSlug} active="vessels" />
      </div>
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <h1 className={V_H1}>{title}</h1>
          {v ? <Tag tone={v.status === "ACTIVE" ? "ink" : "muted"}>{t(`status.${v.status === "ACTIVE" ? "ACTIVE" : "ARCHIVED"}`)}</Tag> : null}
        </div>
        {canEdit ? (
          <div className={`flex flex-wrap gap-2 ${V_EDIT}`}>
            <a href={base} className={`${BTN} min-h-12 px-5`}>
              {t("common.cancel")}
            </a>
            <button type="button" data-testid="trips-vessel-save" className={`${BTN_PRIMARY} min-h-12 px-5`} disabled={busy} onClick={() => void submit()}>
              {busy ? t("common.saving") : mode === "add" ? t("form.saveAdd") : t("common.save")}
            </button>
          </div>
        ) : null}
      </div>
      <MobileNote what={mode === "add" ? t("mobile.add") : t("mobile.edit")} />
      {canEdit && ((f && !fieldFail) || saved) ? (
        <div className={V_EDIT}>
          {f && !fieldFail ? <ErrBox fail={f} /> : null}
          {saved ? (
            <Note tone="ink" icon="check" title={t("form.saved")} testid="trips-vessel-saved">
              {saved.w28 ? t("form.w28") : null}
            </Note>
          ) : null}
        </div>
      ) : null}

      {!canEdit && v ? (
        <>
          <Note icon="lock" title={t("plan.roTitle")}>
            {t("form.readonly")}
          </Note>
          <ReadOnly unitSlug={unitSlug} vessel={v} boats={boats} />
        </>
      ) : null}
      {canEdit && v ? (
        <div className={V_MOBILE}>
          <ReadOnly unitSlug={unitSlug} vessel={v} boats={boats} />
        </div>
      ) : null}

      {canEdit ? (
        <div className={`grid min-w-0 grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_360px] ${V_EDIT}`}>
          <div className="flex min-w-0 flex-col gap-5">
            <section className={V_CARD}>
              <h2 className={V_H2}>{t("form.section")}</h2>
              <div className="grid min-w-0 gap-x-5 gap-y-4 md:grid-cols-2">
                <div>
                  <FieldLabel label={t("form.code")} hint={mode === "add" ? t("form.codeHint") : t("form.codeLocked")} htmlFor="v-code" />
                  {mode === "add" ? (
                    <UnitInput id="v-code" data-testid="trips-vessel-code" value={code} maxLength={12} placeholder="MV-AE" invalid={!!show("code") || f?.code === "DUPLICATE_CODE"} onChange={(e) => setCode(e.target.value.toUpperCase())} />
                  ) : (
                    <span className="flex min-h-12 items-center justify-between rounded-xl border border-[color:var(--color-line)] bg-[color:var(--color-surface-2)] px-4 text-sm text-[color:var(--color-muted)]">
                      {code} <Icon name="lock" />
                    </span>
                  )}
                  <FieldErr testid="trips-vessel-code-error" text={show("code") ?? (f?.code === "DUPLICATE_CODE" ? `${t("err.DUPLICATE_CODE.title")} — ${t("err.DUPLICATE_CODE.next")}` : null)} />
                </div>
                <div>
                  <FieldLabel label={t("form.maxGuests")} htmlFor="v-max" />
                  <UnitInput id="v-max" data-testid="trips-vessel-maxguests" inputMode="numeric" value={maxGuests} unit={t("unit.person")} invalid={!!show("maxGuests") || !!belowMin || f?.code === "OVER_MAX_GUESTS"} onChange={(e) => setMaxGuests(e.target.value)} />
                  <FieldErr text={show("maxGuests") ?? (belowMin ? t("form.minGuests", { n: mg }) : f?.code === "OVER_MAX_GUESTS" ? `${t("err.OVER_MAX_GUESTS.title")} — ${t("err.OVER_MAX_GUESTS.next")}` : null)} />
                  {!show("maxGuests") && !belowMin ? <FieldHint text={t("form.maxGuestsHint")} /> : null}
                </div>
                <div>
                  <FieldLabel label={t("form.nameTh")} htmlFor="v-th" />
                  <UnitInput id="v-th" data-testid="trips-vessel-name-th" value={nameTh} maxLength={80} invalid={!!show("nameTh")} onChange={(e) => setNameTh(e.target.value)} />
                  <FieldErr text={show("nameTh")} />
                </div>
                <div>
                  <FieldLabel label={t("form.nameEn")} htmlFor="v-en" />
                  <UnitInput id="v-en" data-testid="trips-vessel-name-en" value={nameEn} maxLength={80} invalid={!!show("nameEn")} onChange={(e) => setNameEn(e.target.value)} />
                  <FieldErr text={show("nameEn")} />
                </div>
                <div>
                  <FieldLabel label={t("form.licence")} hint={t("common.optional")} htmlFor="v-lic" />
                  <UnitInput id="v-lic" inputMode="numeric" value={licence} unit={t("unit.person")} invalid={!!show("licence")} onChange={(e) => setLicence(e.target.value)} />
                  <FieldErr text={show("licence")} />
                  {!show("licence") ? <FieldHint text={t("form.licenceHint")} /> : null}
                </div>
                <div>
                  <FieldLabel label={t("form.homePort")} hint={t("common.optional")} htmlFor="v-port" />
                  <input id="v-port" className={`${V_INPUT} rounded-xl px-4`} value={port} maxLength={80} onChange={(e) => setPort(e.target.value)} />
                </div>
                <div>
                  <FieldLabel label={t("form.tonnage")} hint={t("common.optional")} htmlFor="v-ton" />
                  <UnitInput id="v-ton" inputMode="numeric" value={ton} unit={t("unit.ton")} invalid={!!show("ton")} onChange={(e) => setTon(e.target.value)} />
                  <FieldErr text={show("ton")} />
                </div>
                <div>
                  <FieldLabel label={t("form.length")} hint={`${t("common.optional")} · ${t("form.lengthHint")}`} htmlFor="v-len" />
                  <UnitInput id="v-len" inputMode="decimal" value={len} unit={t("unit.metre")} invalid={!!show("len")} onChange={(e) => setLen(e.target.value)} />
                  <FieldErr text={show("len")} />
                </div>
              </div>
            </section>

            <section data-testid="trips-vessel-link" className={V_CARD}>
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className={V_H2}>{t("form.link")}</h2>
                <span className="text-[13px] text-[color:var(--color-muted)]">{t("form.linkHint")}</span>
              </div>
              <div className="flex flex-col gap-3">
                <ChoiceCard name="v-link" value="LINK" testid="trips-vessel-link-use" checked={linkMode === "LINK"} disabled={!boats} onChange={() => setLinkMode("LINK")} title={t("form.linkUse")} hint={boats ? t("form.linkUseHint") : t("form.noBoatsRead")}>
                  {linkMode === "LINK" && boats ? (
                    <span className="flex flex-col gap-1.5">
                      {pickable.length ? (
                        <select data-testid="trips-vessel-link-boat" aria-label={t("form.pick")} className={`${V_INPUT} rounded-xl px-4`} value={boatId} onChange={(e) => setBoatId(e.target.value)}>
                          {!boatId ? <option value="">{t("form.pick")}</option> : null}
                          {pickable.map((b) => (
                            <option key={b.id} value={b.id}>
                              {b.name}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <span className="text-[13px] text-[color:var(--color-ink-soft)]">{t("form.noBoats")}</span>
                      )}
                      {unavailable.length ? (
                        <span data-testid="trips-vessel-link-unavailable" className="text-[13px] text-[color:var(--color-muted)]">
                          {t("form.unavailable", { list: unavailable.map((b) => (b.takenBy ? t("form.takenBy", { name: b.name, code: b.takenBy.code }) : t("form.inactive", { name: b.name }))).join(" · ") })}
                        </span>
                      ) : null}
                      <FieldErr text={show("boat")} />
                    </span>
                  ) : null}
                </ChoiceCard>
                <ChoiceCard name="v-link" value="NEW" testid="trips-vessel-link-new" checked={linkMode === "NEW"} disabled={!canResourceEdit} onChange={() => setLinkMode("NEW")} title={t("form.linkNew")} hint={canResourceEdit ? t("form.linkNewHint") : t("form.linkNewNoPerm")} />
                <ChoiceCard name="v-link" value="NONE" testid="trips-vessel-link-none" checked={linkMode === "NONE"} onChange={() => setLinkMode("NONE")} title={t("form.linkNone")} hint={t("form.linkNoneHint")} />
                {inUse !== null ? (
                  <Note icon="lock" title={t("form.linkLockedTitle")} testid="trips-vessel-link-locked">
                    {t("form.linkLockedBody", { n: inUse })}
                  </Note>
                ) : null}
                {f && ["RESOURCE_INVALID", "RESOURCE_TAKEN"].includes(f.code) ? <ErrBox fail={f} /> : null}
              </div>
            </section>
          </div>
          <aside className="flex min-w-0 flex-col gap-4">
            <PhotoSlots title={t("form.photos")} count={v?.photos ?? 0} note={t("form.photoNote")} testid="trips-vessel-photos" />
            {belowMin ? (
              <Note tone="blue" icon="warn" title={t("form.minGuests", { n: mg })} testid="trips-vessel-min-guests">
                {t("form.minGuestsBody", { v: belowMin.version, s: belowMin.sellable })}
              </Note>
            ) : mode === "add" ? (
              <Note icon="ship">{t("form.afterAdd")}</Note>
            ) : null}
          </aside>
        </div>
      ) : null}
    </div>
  );
}
