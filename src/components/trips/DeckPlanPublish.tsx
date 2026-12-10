"use client";
// TRIPS L1.2 b1 ▸ กล่อง "เผยแพร่ผัง" (ภาพ 09b-publish B6 #1 #2 · มติข้อ 2–3 · previewImpact → publishVersion {impactToken, pin[]})
//   วันเริ่มใช้ (ตรวจก่อนส่ง: ไม่ก่อนวันนี้ · หลังวันเริ่มของเวอร์ชันล่าสุด) · บันทึกสั้น (saveDraft ผังเดิมทุกแถว + note ก่อนเผยแพร่) · สรุปก่อน/หลัง · ตรวจ
//   มีการจองกระทบ ⇒ รายการต่อทริป + ติ๊ก "ตรึงทริปนี้ไว้ผังเดิม" ทีละทริป (INTEGRITY ต้องติ๊กเหมือนกัน) · ปุ่มเปิดเมื่อเลือกครบ
//   เกิน 300 ทริป (REPOINT_TOO_MANY {total,max}) ⇒ ข้อความ + ปุ่มปิด (มติข้อ 2 · ไม่มีรอย้าย) · IMPACT_CHANGED/UNRESOLVED ⇒ ดึงตัวอย่างใหม่ (token ใหม่)
import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { previewImpactAction, publishVersionAction, saveDraftAction } from "@/lib/modules/trips/liveaboard/deckplan-actions";
import { codeRange, planPayloadOf, type DeckPlanPageVM } from "./DeckPlanParts";
import { BTN, BTN_PRIMARY, ErrBox, FieldErr, FieldLabel, Icon, Tag, VDialog, isFail, isRec, newIdemKey, useAct, useDate, useName, type VFail } from "./VesselParts";

type Rec = Record<string, unknown>;
export type ImpactAff = { berthKey: string; cabinCode: string; status: string; kind: string; changed: string[]; bookingNo?: string; bookingId?: string };
export type ImpactEntry = { departureId: string; localDate: string; fromVersionId: string | null; action: string; reason: string | null; affected: ImpactAff[]; willBlock: { cabinCode: string; berthCode: string }[] };
/** เตียงที่จะปิดขายถ้าตรึง (willBlock ของ previewImpact) → "C3 เตียง 1–2 · C5 เตียง 1" */
export function blockText(wb: ImpactEntry["willBlock"], berthRow: (cabin: string, codes: string) => string): string {
  const by = new Map<string, string[]>();
  for (const x of wb) by.set(x.cabinCode, [...(by.get(x.cabinCode) ?? []), x.berthCode]);
  return [...by].map(([c, bs]) => berthRow(c, codeRange(bs))).join(" · ");
}
export type ImpactView = { before: { departures: number; bookings: number }; after: { departures: number; bookings: number }; entries: ImpactEntry[]; tooMany: number | null; warnings: Rec[]; token: string | null };
const num = (v: unknown) => (typeof v === "number" ? v : Number(v ?? 0) || 0);
const arr = (v: unknown): Rec[] => (Array.isArray(v) ? v.filter(isRec) : []);
export function impactOf(report: unknown, token: string | null): ImpactView {
  const r = isRec(report) ? report : {};
  const warnings = arr(r.warnings);
  const tm = warnings.find((w) => w.code === "REPOINT_TOO_MANY");
  return {
    before: { departures: num(isRec(r.before) ? r.before.departures : 0), bookings: num(isRec(r.before) ? r.before.bookings : 0) },
    after: { departures: num(isRec(r.after) ? r.after.departures : 0), bookings: num(isRec(r.after) ? r.after.bookings : 0) },
    entries: arr(r.departures).map((e) => ({
      departureId: String(e.departureId ?? ""),
      localDate: String(e.localDate ?? ""),
      fromVersionId: typeof e.fromVersionId === "string" ? e.fromVersionId : null,
      action: String(e.action ?? ""),
      reason: typeof e.reason === "string" ? e.reason : null,
      affected: arr(e.affected).map((x) => ({
        berthKey: String(x.berthKey ?? ""),
        cabinCode: String(x.cabinCode ?? ""),
        status: String(x.status ?? ""),
        kind: String(x.kind ?? ""),
        changed: Array.isArray(x.changed) ? x.changed.map(String) : [],
        ...(typeof x.bookingNo === "string" ? { bookingNo: x.bookingNo } : {}),
        ...(typeof x.bookingId === "string" ? { bookingId: x.bookingId } : {}),
      })),
      willBlock: arr(e.willBlock).map((w) => ({ cabinCode: String(w.cabinCode ?? ""), berthCode: String(w.berthCode ?? "") })),
    })),
    tooMany: tm ? num(tm.total) : null,
    warnings,
    token,
  };
}

/** แถวเตียงที่กระทบ (รวมตามเคบิน + สถานะ + การจอง) → "C8 เตียง 1–2 · ขายแล้ว · การจอง TR-… — เตียงหายในผังใหม่" */
export function useAffRows(berthCodes: DeckPlanPageVM["berthCodes"], ctx: "publish" | "retire" = "publish") {
  const t = useTranslations("trips.vessels.publish");
  const tr = useTranslations("trips.vessels.retire");
  return (aff: ImpactAff[]) => {
    const groups = new Map<string, ImpactAff[]>();
    for (const a of aff) {
      const k = `${a.cabinCode}|${a.status}|${a.bookingNo ?? ""}|${a.kind}|${a.changed.includes("cabinBerths") && a.kind === "UNCHANGED" ? "c" : ""}`;
      groups.set(k, [...(groups.get(k) ?? []), a]);
    }
    return [...groups.values()].map((g) => {
      const a = g[0]!;
      const where = t("berthRow", { cabin: a.cabinCode, codes: codeRange(g.map((x) => berthCodes[x.berthKey]?.berth ?? "?")) });
      const st = ["SOLD", "HELD", "ALLOTTED"].includes(a.status) ? t(`s${a.status}`) : a.status;
      const k = a.kind === "REMOVED" ? "kREMOVED" : a.kind === "STRUCT_CHANGED" ? "kSTRUCT_CHANGED" : "kCABIN";
      const why = ctx === "retire" ? tr(k) : t(k);
      return { where, what: `${st}${a.bookingNo ? ` · ${t("booking", { no: a.bookingNo })}` : ""} — ${why}`, bookingId: a.bookingId ?? null, bookingNo: a.bookingNo ?? null };
    });
  };
}

export type PublishedInfo = { version: number; eff: string; moved: number; pinned: ImpactEntry[]; newVersionId: string };

export default function DeckPlanPublish({ unitSlug, page, onClose, onPublished, onRevision }: { unitSlug: string; page: DeckPlanPageVM; onClose: () => void; onPublished: (x: PublishedInfo) => void; onRevision?: (r: number) => void }) {
  const t = useTranslations("trips.vessels");
  const nm = useName();
  const d = useDate();
  const a = useAct();
  const affRows = useAffRows(page.berthCodes);
  const vm = page.vm;
  const ver = vm.version!;
  const name = nm(page.vessel.name, page.vessel.code);
  const latest = page.versions.filter((v) => v.status === "PUBLISHED" && v.eff).sort((x, y) => String(y.eff).localeCompare(String(x.eff)))[0] ?? null;
  const verNo = new Map(page.versions.map((v) => [v.id, v.version]));
  const [eff, setEff] = useState(ver.effectiveFrom && ver.effectiveFrom >= page.today && (!latest || ver.effectiveFrom > String(latest.eff)) ? ver.effectiveFrom : "");
  const [note, setNote] = useState(ver.note ?? "");
  const [imp, setImp] = useState<ImpactView | null>(null);
  const [loading, setLoading] = useState(false);
  const [previewFail, setPreviewFail] = useState<VFail | null>(null);
  const [pins, setPins] = useState<Set<string>>(new Set());
  const [reloaded, setReloaded] = useState(false);
  const [revision, setRevision] = useState(ver.revision);
  const seq = useRef(0);

  const effErr = !eff ? null : eff < page.today ? t("publish.effPast", { today: d(page.today) }) : latest && eff <= String(latest.eff) ? t("publish.effNotAfter", { v: latest.version, date: d(latest.eff) }) : null;
  const load = async (date: string, keep?: Set<string>) => {
    const my = ++seq.current;
    setLoading(true);
    setPreviewFail(null);
    try {
      const r = await previewImpactAction(unitSlug, { versionId: ver.id, effectiveFrom: date });
      if (my !== seq.current) return;
      if (isFail(r)) {
        setImp(null);
        setPreviewFail(r);
        return;
      }
      const v = impactOf(r.report, r.impactToken);
      setImp(v);
      const need = new Set(v.entries.filter((e) => e.action === "PIN").map((e) => e.departureId));
      setPins(new Set([...(keep ?? [])].filter((id) => need.has(id))));
    } catch {
      if (my === seq.current) setPreviewFail({ ok: false, code: "UNKNOWN" });
    } finally {
      if (my === seq.current) setLoading(false);
    }
  };
  useEffect(() => {
    if (!eff || effErr || !/^\d{4}-\d{2}-\d{2}$/.test(eff)) {
      setImp(null);
      return;
    }
    const id = setTimeout(() => void load(eff), 250);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- โหลดใหม่เมื่อวันเปลี่ยนเท่านั้น
  }, [eff, effErr]);

  const need = imp ? imp.entries.filter((e) => e.action === "PIN") : [];
  const moveN = imp ? imp.entries.filter((e) => e.action !== "PIN").length : 0;
  const ticked = need.filter((e) => pins.has(e.departureId)).length;
  const ck = vm.checklist;
  const sellable = ver.sellableBerthCount;
  const planOk = ck.planErrors === 0 && sellable > 0;
  const lic = page.vessel.licenceCapacity;
  const canGo = !!eff && !effErr && !!imp && !loading && imp.tooMany === null && ticked === need.length && planOk && a.busy === null;
  const fromNo = (e: ImpactEntry) => (e.fromVersionId ? (verNo.get(e.fromVersionId) ?? null) : null);

  const publish = async () => {
    if (!canGo || !imp) return;
    let rev = revision;
    const curNote = note.trim();
    if (curNote !== (ver.note ?? "").trim() || eff !== (ver.effectiveFrom ?? "")) {
      const s = await a.run("note", () => saveDraftAction(unitSlug, { versionId: ver.id, expectedRevision: rev, idempotencyKey: newIdemKey("dpnote"), plan: planPayloadOf(vm), effectiveFrom: eff, note: curNote || null }), { refresh: false });
      if (isFail(s)) return;
      rev = s.revision;
      setRevision(rev);
      onRevision?.(rev); // b2: ตัวสร้างผังใช้ revision ใหม่ต่อ (ไม่ STALE ตัวเองเมื่อปิดกล่อง)
    }
    const pinList = need.filter((e) => pins.has(e.departureId)).map((e) => ({ departureId: e.departureId }));
    const r = await a.run(
      "publish",
      () => publishVersionAction(unitSlug, { versionId: ver.id, expectedRevision: rev, idempotencyKey: newIdemKey("dppub"), effectiveFrom: eff, ...(imp.token ? { impactToken: imp.token } : {}), ...(pinList.length ? { pin: pinList } : {}) }),
      { refresh: false },
    );
    if (isFail(r)) {
      if (r.code === "IMPACT_CHANGED" || r.code === "IMPACT_UNRESOLVED") {
        setReloaded(true);
        await load(eff, r.code === "IMPACT_CHANGED" ? new Set() : pins); // มีการจองใหม่ ⇒ ล้างติ๊กตรึงทั้งหมด (บังคับดูใหม่)
      } else if (r.code === "REPOINT_TOO_MANY" && imp) setImp({ ...imp, tooMany: num(r.details?.total) || imp.after.departures });
      return;
    }
    onPublished({ version: r.version, eff: r.effectiveFrom, moved: r.repointed.length, pinned: need.filter((e) => r.pinned.includes(e.departureId)), newVersionId: r.versionId });
  };
  const busy = a.busy !== null;
  const fail = a.fail ?? previewFail;
  const firstVer = !latest;

  return (
    <VDialog
      testid="trips-deckplan-publish-dialog"
      width={need.length ? "lg" : "md"}
      busy={busy}
      title={t("publish.title", { v: ver.version, name })}
      onClose={onClose}
      footer={
        <>
          <span data-testid="trips-deckplan-publish-ticked" className="text-[13px] text-[color:var(--color-muted)]">
            {need.length ? (
              <>
                <b className="text-[color:var(--color-ink)]">{t("publish.ticked", { n: ticked, m: need.length })}</b>
                {ticked < need.length ? t("publish.tickedHint") : ""}
              </>
            ) : (
              t("publish.footer")
            )}
          </span>
          <span className="flex flex-wrap justify-end gap-2">
            <button type="button" className={BTN} disabled={busy} onClick={onClose}>
              {t("common.cancel")}
            </button>
            <button type="button" data-testid="trips-deckplan-publish-submit" className={`${BTN_PRIMARY} min-h-12 px-5`} disabled={!canGo} onClick={() => void publish()}>
              {busy ? t("publish.submitting") : t("publish.submit", { v: ver.version })}
            </button>
          </span>
        </>
      }
    >
      <div className="grid min-w-0 gap-4 sm:grid-cols-2">
        <div>
          <FieldLabel label={t("publish.eff")} htmlFor="dp-eff" />
          {/* b2 เก็บตก: แสดงวันแบบไทยเต็มในช่อง (ไม่ใช่ 05/01/2027 ของเบราว์เซอร์) · ช่อง date จริงซ้อนโปร่งใสทั้งกล่อง (คลิก = เปิดปฏิทิน · พิมพ์ได้) */}
          <span className={`relative flex min-h-12 items-center gap-2.5 rounded-xl border px-4 focus-within:outline focus-within:outline-2 focus-within:outline-[color:var(--color-accent)] ${effErr ? "border-[1.5px] border-[color:var(--color-danger)]" : "border-[color:var(--color-line)]"}`}>
            <Icon name="cal" />
            <span data-testid="trips-deckplan-publish-eff-text" className={`min-w-0 flex-1 truncate text-sm ${eff ? "font-bold text-[color:var(--color-ink)]" : "text-[color:var(--color-muted)]"}`}>
              {eff && /^\d{4}-\d{2}-\d{2}$/.test(eff) ? d(eff, true) : t("publish.effPick")}
            </span>
            <span aria-hidden="true" className="shrink-0 text-[13px] text-[color:var(--color-accent)]">
              {t("publish.effChange")}
            </span>
            <input
              id="dp-eff"
              data-testid="trips-deckplan-publish-eff"
              type="date"
              min={page.today}
              value={eff}
              onChange={(e) => setEff(e.target.value)}
              onClick={(e) => {
                try {
                  e.currentTarget.showPicker?.();
                } catch {
                  /* บางเบราว์เซอร์ไม่ให้เปิดเอง */
                }
              }}
              className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
            />
          </span>
          <FieldErr testid="trips-deckplan-publish-eff-error" text={effErr} />
          <p className="mt-1 text-[13px] text-[color:var(--color-muted)]">{firstVer ? t("publish.effHintFirst", { today: d(page.today) }) : t("publish.effHint", { today: d(page.today), v: latest!.version, date: d(latest!.eff) })}</p>
        </div>
        <div>
          <FieldLabel label={t("publish.note")} hint={t("publish.noteHint")} htmlFor="dp-note" />
          <input id="dp-note" data-testid="trips-deckplan-publish-note" maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)} className="input min-h-12 w-full min-w-0 rounded-xl px-4 text-sm" />
        </div>
      </div>

      {!eff || effErr ? (
        <p className="rounded-xl bg-[color:var(--color-surface-2)] px-4 py-3 text-[13px] text-[color:var(--color-ink-soft)]">{t("publish.pickDate")}</p>
      ) : loading && !imp ? (
        <p role="status" className="rounded-xl bg-[color:var(--color-surface-2)] px-4 py-3 text-[13px] text-[color:var(--color-ink-soft)]">
          {t("publish.checking")}
        </p>
      ) : imp ? (
        <>
          <div data-testid="trips-deckplan-publish-summary" className={`grid min-w-0 items-center gap-3 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] ${loading ? "opacity-60" : ""}`}>
            <div className="flex flex-col gap-1 rounded-2xl border border-[color:var(--color-line)] bg-[color:var(--color-surface-2)] px-4 py-3.5">
              <span className="text-[13px] text-[color:var(--color-muted)]">{t("publish.before", { date: d(eff) })}</span>
              <b className="text-lg text-[color:var(--color-ink)]">{t("publish.trips", { n: imp.before.departures })}</b>
              <span className="text-[13px] text-[color:var(--color-ink-soft)]">{firstVer ? t("publish.beforeMetaFirst", { b: imp.before.bookings }) : t("publish.beforeMeta", { b: imp.before.bookings, v: latest!.version })}</span>
            </div>
            <span className="hidden text-[color:var(--color-muted)] sm:block">
              <Icon name="arrow" />
            </span>
            <div className={`flex flex-col gap-1 rounded-2xl border px-4 py-3.5 ${imp.tooMany !== null ? "border-[color:var(--color-danger)]" : "border-[color:var(--color-accent)] bg-[color:var(--color-accent-soft)]"}`}>
              <span className="text-[13px] text-[color:var(--color-muted)]">{need.length ? t("publish.afterHead", { date: d(eff), n: imp.entries.length }) : t("publish.after", { date: d(eff) })}</span>
              <b className="text-lg text-[color:var(--color-ink)]">{need.length ? t("publish.afterSplit", { m: moveN, k: need.length }) : t("publish.trips", { n: imp.tooMany ?? imp.after.departures })}</b>
              <span className="text-[13px] text-[color:var(--color-ink-soft)]">
                {imp.tooMany !== null ? t("publish.tooMany", { n: imp.tooMany }) : need.length ? t("publish.afterSplitMeta", { m: moveN, v: ver.version }) : imp.after.departures === 0 ? t("publish.afterZero") : imp.after.bookings ? t("publish.afterNoImpact", { b: imp.after.bookings, v: ver.version }) : t("publish.afterNone", { v: ver.version })}
              </span>
            </div>
          </div>
          {imp.tooMany !== null ? (
            <div data-testid="trips-deckplan-publish-toomany" role="alert" className="flex items-start gap-2.5 rounded-xl border border-[color:var(--color-danger)] px-4 py-3">
              <span className="mt-0.5 text-[color:var(--color-danger)]">
                <Icon name="warn" />
              </span>
              <span className="flex flex-col gap-0.5">
                <b className="text-sm text-[color:var(--color-danger)]">{t("publish.tooMany", { n: imp.tooMany })}</b>
                <span className="text-[13px] text-[color:var(--color-ink-soft)]">{t("publish.tooManyBody")}</span>
              </span>
            </div>
          ) : null}
          {reloaded && need.length ? (
            <p role="status" className="rounded-xl bg-[color:var(--color-accent-soft)] px-4 py-2.5 text-[13px] text-[color:var(--color-accent)]">
              {t("publish.reloaded")}
            </p>
          ) : null}
          {need.length ? (
            <>
              <div className="flex items-start gap-2.5 rounded-xl border border-[color:var(--color-danger)] px-4 py-3">
                <span className="mt-0.5 text-[color:var(--color-danger)]">
                  <Icon name="warn" />
                </span>
                <span className="flex flex-col gap-0.5">
                  <b className="text-sm text-[color:var(--color-danger)]">{t("publish.impactHead", { n: need.length })}</b>
                  <span className="text-[13px] text-[color:var(--color-ink-soft)]">{t("publish.impactBody")}</span>
                </span>
              </div>
              <div className="flex flex-col gap-3">
                {need.map((e) => {
                  const on = pins.has(e.departureId);
                  const integrity = e.reason === "INTEGRITY";
                  const fv = fromNo(e);
                  return (
                    <div key={e.departureId} data-testid="trips-deckplan-impact-trip" data-dep={e.departureId} className={`flex flex-col gap-3 rounded-2xl border-[1.5px] px-5 py-4 ${on ? "border-[color:var(--color-ink)] border-l-[5px]" : "border-[color:var(--color-danger)] border-l-[5px]"}`}>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="flex flex-wrap items-baseline gap-2">
                          <b className="text-sm text-[color:var(--color-ink)]">{d(e.localDate, true)}</b>
                          <span className="text-[13px] text-[color:var(--color-muted)]">{integrity ? t("publish.integrity") : t("publish.depMeta", { n: e.affected.length })}</span>
                        </span>
                        <Tag tone={on ? "ink" : "red"}>{on ? t("publish.pinned") : t("publish.undecided")}</Tag>
                      </div>
                      {e.affected.length ? (
                        <div className="flex flex-col gap-1.5">
                          {affRows(e.affected).map((r, i) => (
                            <div key={i} className="grid grid-cols-[110px_minmax(0,1fr)] gap-3 text-[13px]">
                              <b className="text-[color:var(--color-ink)]">{r.where}</b>
                              <span className="text-[color:var(--color-ink-soft)]">{r.what}</span>
                            </div>
                          ))}
                        </div>
                      ) : null}
                      <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-[color:var(--color-line)] px-4 py-3">
                        <input
                          type="checkbox"
                          data-testid="trips-deckplan-pin"
                          checked={on}
                          onChange={(ev) => setPins((s) => {
                            const n = new Set(s);
                            if (ev.target.checked) n.add(e.departureId);
                            else n.delete(e.departureId);
                            return n;
                          })}
                          className="mt-0.5 h-5 w-5 shrink-0 accent-[color:var(--color-ink)]"
                        />
                        <span className="flex flex-col gap-0.5">
                          <b className="text-sm text-[color:var(--color-ink)]">{t("publish.pinLabel", { v: fv ?? t("publish.oldVer") })}</b>
                          <span className="text-[13px] text-[color:var(--color-ink-soft)]">{integrity ? t("publish.integrityBody") : t("publish.pinBody", { v: fv ?? t("publish.oldVer") })}</span>
                          {e.willBlock.length ? (
                            <span data-testid="trips-deckplan-willblock" className="text-[13px] font-bold text-[color:var(--color-ink)]">
                              {t("publish.willBlock", { list: blockText(e.willBlock, (cabin, codes) => t("publish.berthRow", { cabin, codes })) })}
                            </span>
                          ) : !integrity ? (
                            <span data-testid="trips-deckplan-willblock" className="text-[13px] text-[color:var(--color-muted)]">
                              {t("publish.willBlockNone")}
                            </span>
                          ) : null}
                        </span>
                      </label>
                    </div>
                  );
                })}
              </div>
            </>
          ) : null}
        </>
      ) : null}

      <ul data-testid="trips-deckplan-publish-checks" className="flex flex-col">
        {[
          { ok: ck.planErrors === 0 && ck.codesUnique, text: ck.planErrors === 0 ? t("publish.chkPlan") : t("publish.chkPlanBad", { n: ck.planErrors }) },
          ...(imp && imp.tooMany === null ? [{ ok: need.length === 0, text: need.length ? t("publish.chkImpact", { n: need.length }) : t("publish.chkImpactNone") }] : []),
          {
            ok: ck.withinMaxGuests && sellable > 0,
            text: sellable === 0 ? t("publish.chkNoSell") : ck.withinMaxGuests ? t("publish.chkBerths", { s: sellable, g: page.vessel.maxGuests }) + (lic ? (sellable > lic ? t("publish.chkLicenceOver", { l: lic }) : t("publish.chkLicence", { l: lic })) : "") : t("publish.chkOver", { s: sellable, g: page.vessel.maxGuests }),
          },
        ].map((c, i) => (
          <li key={i} className="flex items-start gap-3 border-t border-[color:var(--color-line)] py-3 text-sm">
            <span className={`mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md ${c.ok ? "bg-[color:var(--color-ink)] text-[color:var(--color-surface)]" : "border-[1.5px] border-[color:var(--color-danger)] text-[color:var(--color-danger)]"}`}>
              <Icon name={c.ok ? "check" : "x"} className="h-3.5 w-3.5" />
            </span>
            <span className={c.ok ? "text-[color:var(--color-ink-soft)]" : "font-bold text-[color:var(--color-danger)]"}>{c.text}</span>
          </li>
        ))}
        {imp
          ? imp.warnings
              .filter((w) => w.code === "CABIN_CODE_CHANGED" || w.code === "DEPARTURE_INTEGRITY")
              .map((w, i) => (
                <li key={`w${i}`} className="flex items-start gap-3 border-t border-[color:var(--color-line)] py-3 text-[13px] text-[color:var(--color-ink-soft)]">
                  <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md border border-[color:var(--color-line)]" />
                  {w.code === "CABIN_CODE_CHANGED" ? t("publish.warnCode", { from: String(w.from ?? ""), to: String(w.to ?? ""), date: d(String(w.localDate ?? "")) }) : t("publish.warnIntegrity", { date: d(String(w.localDate ?? "")) })}
                </li>
              ))
          : null}
      </ul>
      <ErrBox fail={fail} vars={{ date: d(latest?.eff) }} testid="trips-deckplan-publish-error" />
    </VDialog>
  );
}
