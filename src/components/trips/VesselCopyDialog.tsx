"use client";
// TRIPS L1.2 b1 ▸ กล่อง "คัดลอกเป็นเรือลำใหม่" (ภาพ 09b-vessels B9 · copyVessel · มติรอบ 3 ข้อ 2)
//   เลือกได้เฉพาะเวอร์ชันที่เผยแพร่แล้ว/เลิกใช้แล้ว (ร่าง = ปิด + เหตุผล) · ไม่มีเวอร์ชันเผยแพร่ ⇒ ไม่ส่ง fromVersionId (บริการให้ร่างว่าง)
//   ชื่อเรือใหม่ต้องมีไทย + อังกฤษ (บริการรับ name {th,en}) · สำเร็จ ⇒ ไปหน้าผังของเรือใหม่
import { useState } from "react";
import { useTranslations } from "next-intl";
import type { VesselCardVM } from "@/app/app/u/[unitSlug]/trips/products/vessels/_vm";
import { copyVesselAction } from "@/lib/modules/trips/liveaboard/vessel-actions";
import { BTN, BTN_PRIMARY, ErrBox, FieldErr, FieldLabel, Icon, UnitInput, VDialog, isFail, isRec, useAct, useName } from "./VesselParts";

const CODE_RE = /^[A-Z0-9-]{1,12}$/;

export default function VesselCopyDialog({ unitSlug, card, onClose }: { unitSlug: string; card: VesselCardVM; onClose: () => void }) {
  const t = useTranslations("trips.vessels");
  const nm = useName();
  const a = useAct();
  const name = nm(card.name, card.code);
  const choosable = card.versions.filter((v) => v.status !== "DRAFT");
  const draft = card.versions.find((v) => v.status === "DRAFT") ?? null;
  const def = choosable.find((v) => v.label === "inUse") ?? choosable[0] ?? null;
  const [from, setFrom] = useState<string | null>(def?.id ?? null);
  const th0 = isRec(card.name) && typeof card.name.th === "string" ? card.name.th : name;
  const en0 = isRec(card.name) && typeof card.name.en === "string" ? card.name.en : name;
  const [code, setCode] = useState(`${card.code}2`.slice(0, 12));
  const [nameTh, setNameTh] = useState(`${th0} 2`);
  const [nameEn, setNameEn] = useState(`${en0} 2`);
  const [tried, setTried] = useState(false);
  const codeBad = !CODE_RE.test(code);
  const dup = a.fail?.code === "DUPLICATE_CODE";
  const label = (l: string) => t(`plan.${l === "inUse" ? "lInUse" : l === "pending" ? "lPending" : l === "retired" ? "lRetired" : l === "past" ? "lPast" : "lDraft"}`);
  const submit = async () => {
    setTried(true);
    if (codeBad || !nameTh.trim() || !nameEn.trim()) return;
    const r = await a.run("copy", () => copyVesselAction(unitSlug, { sourceVesselId: card.id, ...(from ? { fromVersionId: from } : {}), code, name: { th: nameTh.trim(), en: nameEn.trim() } }), { refresh: false });
    if (!isFail(r)) a.router.push(`/app/u/${unitSlug}/trips/products/vessels/${r.id}/plan`);
  };
  const busy = a.busy !== null;
  return (
    <VDialog
      testid="trips-vessel-copy-dialog"
      width="lg"
      busy={busy}
      title={t("copy.title", { name })}
      onClose={onClose}
      footer={
        <>
          <span className="text-[13px] text-[color:var(--color-muted)]">{t("copy.footer")}</span>
          <span className="flex flex-wrap justify-end gap-2">
            <button type="button" className={BTN} disabled={busy} onClick={onClose}>
              {t("common.cancel")}
            </button>
            <button type="button" data-testid="trips-vessel-copy-submit" className={BTN_PRIMARY} disabled={busy} onClick={() => void submit()}>
              <Icon name="copy" /> {busy ? t("common.working") : t("copy.submit")}
            </button>
          </span>
        </>
      }
    >
      <div className="grid min-w-0 gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-4">
          <div className="flex flex-col gap-2">
            <b className="text-sm font-bold text-[color:var(--color-ink)]">{t("copy.from")}</b>
            {choosable.length === 0 ? <p className="rounded-xl bg-[color:var(--color-surface-2)] px-4 py-3 text-[13px] text-[color:var(--color-ink-soft)]">{t("copy.noPublished")}</p> : null}
            {choosable.map((v) => (
              <label key={v.id} data-testid="trips-vessel-copy-ver" className={`flex cursor-pointer items-start gap-3 rounded-xl px-4 py-3 ${from === v.id ? "border-2 border-[color:var(--color-ink)]" : "border border-[color:var(--color-line)]"}`}>
                <input type="radio" name="copy-from" checked={from === v.id} onChange={() => setFrom(v.id)} className="mt-1 h-5 w-5 accent-[color:var(--color-ink)]" />
                <span className="flex flex-col gap-0.5">
                  <b className="text-sm font-bold text-[color:var(--color-ink)]">{t("copy.ver", { v: v.version, label: label(v.label) })}</b>
                  <span className="text-[13px] text-[color:var(--color-muted)]">{t("copy.berths", { n: v.berths })}</span>
                </span>
              </label>
            ))}
            {draft ? (
              <label data-testid="trips-vessel-copy-draft" className="flex cursor-not-allowed items-start gap-3 rounded-xl border border-[color:var(--color-line)] bg-[color:var(--color-surface-2)] px-4 py-3">
                <input type="radio" name="copy-from" disabled className="mt-1 h-5 w-5" />
                <span className="flex flex-col gap-0.5">
                  <b className="text-sm font-bold text-[color:var(--color-muted)]">{t("copy.ver", { v: draft.version, label: t("plan.lDraft") })}</b>
                  <span className="text-[13px] text-[color:var(--color-muted)]">{t("copy.draftNo")}</span>
                </span>
              </label>
            ) : null}
          </div>
          <div>
            <FieldLabel label={t("copy.code")} htmlFor="copy-code" />
            <span className="block max-w-[240px]">
              <UnitInput id="copy-code" data-testid="trips-vessel-copy-code" value={code} maxLength={12} invalid={(tried && codeBad) || dup} onChange={(e) => setCode(e.target.value.toUpperCase())} />
            </span>
            <FieldErr text={tried && codeBad ? t("form.codeFormat") : dup ? t("err.DUPLICATE_CODE.title") + " — " + t("err.DUPLICATE_CODE.next") : null} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <FieldLabel label={t("copy.nameTh")} htmlFor="copy-th" />
              <UnitInput id="copy-th" value={nameTh} maxLength={80} invalid={tried && !nameTh.trim()} onChange={(e) => setNameTh(e.target.value)} />
              <FieldErr text={tried && !nameTh.trim() ? t("form.required") : null} />
            </div>
            <div>
              <FieldLabel label={t("copy.nameEn")} htmlFor="copy-en" />
              <UnitInput id="copy-en" value={nameEn} maxLength={80} invalid={tried && !nameEn.trim()} onChange={(e) => setNameEn(e.target.value)} />
              <FieldErr text={tried && !nameEn.trim() ? t("form.required") : null} />
            </div>
          </div>
        </div>
        <div className="flex min-w-0 flex-col gap-1 self-start rounded-2xl border border-[color:var(--color-line)] px-5 py-4">
          <b className="pb-2 text-sm font-bold text-[color:var(--color-ink)]">{t("copy.follows")}</b>
          {(
            [
              ["f1", "f1b"],
              ["f2", null],
              ["f3", "f3b"],
              ["f4", "f4b"],
            ] as const
          ).map(([k, b]) => (
            <div key={k} className="flex items-start gap-3 border-t border-[color:var(--color-line)] py-3">
              <span className="mt-0.5 inline-flex h-5 w-5 items-center justify-center rounded-md bg-[color:var(--color-ink)] text-[color:var(--color-surface)]">
                <Icon name="check" className="h-3.5 w-3.5" />
              </span>
              <span className="flex flex-col gap-0.5">
                <span className="text-sm text-[color:var(--color-ink)]">{t(`copy.${k}`)}</span>
                {b ? <span className="text-[13px] text-[color:var(--color-muted)]">{t(`copy.${b}`)}</span> : null}
              </span>
            </div>
          ))}
          <b className="pt-3 text-sm font-bold text-[color:var(--color-ink)]">{t("copy.notFollow")}</b>
          <p className="text-[13px] text-[color:var(--color-muted)]">{t("copy.nf")}</p>
        </div>
      </div>
      {a.fail && !dup ? <ErrBox fail={a.fail} /> : null}
    </VDialog>
  );
}
