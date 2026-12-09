"use client";
// TRIPS T1.10d ▸ ย้อนการนำเข้า (ภาพ 07-import-states ฉาก K · มติรอบ 7 ข้อ 5): เหตุผล ≥ 3 ตัวอักษร → ยืนยันขั้น 2 = พิมพ์จำนวนรายการ
//   ผล: ย้อนแล้ว ⇒ refresh · ย้อนไม่ได้ (UNDO_BLOCKED) ⇒ รายการเหตุ + "ย้อนเฉพาะที่ย้อนได้" (การจองเท่านั้น) · หยุดกลางทาง/หมดเวลา ⇒ ป้าย
//   ข้อความเหตุรายแถวมาจากบริการ (reason/reasonEn ตามภาษา) · บริการตรวจสิทธิ์ย้อนซ้ำทุกครั้ง
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import type { TripImportBlocker, TripImportFail, TripImportUndoResult } from "@/lib/modules/trips";
import { Dialog } from "../ProductsScreenParts";
import { BTN, BTN_DGP, LNK, MUT, Note, type ImpKind } from "./ImportParts";

export type UndoAction = (input: { batchId: string; reason: string; partial?: boolean }) => Promise<TripImportUndoResult | TripImportFail>;
export type UndoTarget = { batchId: string; kind: ImpKind; fileName: string; n: number; deadlineText: string | null };

export function blockerText(b: TripImportBlocker, en: boolean) {
  return en ? b.reasonEn || b.reason : b.reason;
}

export function BlockerList({ blockers, testid }: { blockers: TripImportBlocker[]; testid?: string }) {
  const en = useLocale() === "en";
  const t = useTranslations("trips.import");
  return (
    <ul data-testid={testid ?? "trips-import-blockers"} className="flex list-disc flex-col gap-1 pl-5 text-[13.5px]">
      {blockers.map((b, i) => (
        <li key={`${b.code}-${b.rowNo}-${i}`} data-code={b.code}>
          {b.rowNo !== null ? <b>{`${t("check.colRow")} ${b.rowNo}`} </b> : null}
          {blockerText(b, en)}
        </li>
      ))}
    </ul>
  );
}

export default function ImportUndo({ target, action, onClose, unitSlug }: { target: UndoTarget; action: UndoAction; onClose: () => void; unitSlug: string }) {
  const t = useTranslations("trips.import");
  const en = useLocale() === "en";
  const router = useRouter();
  const [reason, setReason] = useState("");
  const [stage, setStage] = useState<"form" | "confirm">("form");
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [fail, setFail] = useState<TripImportFail | null>(null);
  const [done, setDone] = useState<TripImportUndoResult | null>(null);
  const [partialAsk, setPartialAsk] = useState(false); // T1.10d r2 (มติรอบ 8 ข้อ 8) ▸ "ย้อนเฉพาะที่ย้อนได้" ต้องยืนยันขั้น 2 ◂
  const [partialTyped, setPartialTyped] = useState("");
  const kindN = t(`kindNoun.${target.kind}`);
  const reasonOk = [...reason.trim()].length >= 3;
  const blockers = fail && Array.isArray(fail.blockers) ? (fail.blockers as TripImportBlocker[]) : [];
  const run = async (partial: boolean) => {
    setBusy(true);
    try {
      const r = await action({ batchId: target.batchId, reason: reason.trim(), ...(partial ? { partial: true } : {}) });
      if (r.ok) {
        setDone(r);
        setFail(null);
        router.refresh();
      } else {
        setFail(r);
        if (r.halted === true) router.refresh();
      }
    } catch {
      setFail({ ok: false, code: "UNAVAILABLE", reason: t("err.generic"), reasonEn: t("err.generic") });
    } finally {
      setBusy(false);
    }
  };
  // ตัวเลขนับเลขแถวไม่ซ้ำ (การจองหนึ่งรายการอาจมีตัวกั้นหลายข้อ)
  const keptRows = new Set(blockers.map((b) => (b.rowNo === null ? `x${b.refId ?? b.code}` : String(b.rowNo)))).size;
  const partialN = target.n - keptRows;
  const canPartial = target.kind === "BOOKINGS" && fail?.code === "UNDO_BLOCKED" && fail.halted !== true && keptRows > 0 && partialN > 0;

  return (
    <Dialog title={t("undo.title", { file: target.fileName })} onClose={onClose} closeLabel={t("undo.close")} busy={busy}>
      <div data-testid="trips-import-undo-dialog" className="flex min-w-0 flex-col gap-3">
        {target.deadlineText ? <p className={`text-[13px] ${MUT}`}>{t("undo.until", { date: target.deadlineText })}</p> : null}
        {done ? (
          <Note tone="ok" title={t("undo.doneMsg", { n: done.undone })} testid="trips-import-undo-done" role="status">
            {done.kept.length ? <BlockerList blockers={done.kept} testid="trips-import-undo-kept" /> : null}
          </Note>
        ) : fail ? (
          fail.code === "UNDO_EXPIRED" ? (
            <Note tone="err" testid="trips-import-undo-expired" title={t("undo.expiredTitle", { date: target.deadlineText ?? "" })} role="alert">
              {en ? fail.reasonEn : fail.reason}
            </Note>
          ) : fail.halted === true ? (
            <Note tone="err" testid="trips-import-undo-halted" title={t("undo.haltedTitle")} role="alert">
              <p>{en ? fail.reasonEn : fail.reason}</p>
              <BlockerList blockers={blockers} />
              {blockers.some((b) => b.code === "REFUND_STATE") ? (
                <a className={`${LNK} mt-1 inline-block`} href={`/app/u/${unitSlug}/trips/bookings`}>
                  {t("undo.gotoRefunds")}
                </a>
              ) : null}
            </Note>
          ) : fail.code === "UNDO_BLOCKED" ? (
            <div data-testid="trips-import-undo-blocked" className="flex min-w-0 flex-col gap-3">
              <Note tone="err" title={t("undo.blockedTitle")} role="alert">
                <p className="mb-1">{en ? fail.reasonEn : fail.reason}</p>
                <BlockerList blockers={blockers} />
              </Note>
              {target.kind !== "BOOKINGS" ? <p className={`text-[13px] ${MUT}`}>{t("undo.depsHint")}</p> : null}
              {canPartial ? (
                <div className="flex min-w-0 flex-col gap-2 rounded-xl border border-[color:var(--color-line)] p-3">
                  <b className="text-sm">{t("undo.partialTitle", { n: partialN })}</b>
                  <p className="text-[13px]">{t("undo.partialBody", { k: keptRows })}</p>
                  {partialAsk ? (
                    <label className="flex min-w-0 flex-col gap-1 rounded-xl border-[1.5px] border-[color:var(--color-danger)] p-3">
                      <span className="text-sm font-bold text-[color:var(--color-danger)]">{t("undo.partialConfirm", { n: partialN })}</span>
                      <input
                        data-testid="trips-import-undo-partial-n"
                        inputMode="numeric"
                        value={partialTyped}
                        aria-label={t("undo.typeN")}
                        onChange={(e) => setPartialTyped(e.target.value)}
                        className="min-h-11 rounded-lg border border-[color:var(--color-line)] bg-[color:var(--color-surface)] px-3 text-sm"
                      />
                    </label>
                  ) : null}
                  <button
                    type="button"
                    data-testid="trips-import-undo-partial"
                    data-stage={partialAsk ? "confirm" : "ask"}
                    disabled={busy || !reasonOk || (partialAsk && partialTyped.trim() !== String(partialN))}
                    className={BTN_DGP}
                    onClick={() => (partialAsk ? run(true) : setPartialAsk(true))}
                  >
                    {busy ? t("undo.working") : t("undo.partialCta", { n: partialN })}
                  </button>
                </div>
              ) : null}
            </div>
          ) : (
            <Note tone="err" testid="trips-import-error" extra={{ "data-code": fail.code }} role="alert">
              {en ? fail.reasonEn : fail.reason}
            </Note>
          )
        ) : null}

        {!done && !(fail && (fail.code === "UNDO_BLOCKED" || fail.code === "UNDO_EXPIRED" || fail.halted === true)) ? (
          <>
            <div className="flex min-w-0 flex-col gap-1">
              <b className="text-sm">{t("undo.whatTitle")}</b>
              <ul className="flex list-disc flex-col gap-1 pl-5 text-[13.5px]">
                <li>{t(`undo.what${target.kind}`, { n: target.n })}</li>
              </ul>
            </div>
            {target.kind === "BOOKINGS" ? (
              <>
                <Note tone="money" title={t("undo.cannotTitle")}>
                  {t("undo.cannotBOOKINGS")}
                </Note>
                <Note>{t("undo.automationNote")}</Note>
              </>
            ) : null}
            <label className="flex min-w-0 flex-col gap-1">
              <span className="text-[13px] font-bold">{t("undo.reason")}</span>
              <input
                data-testid="trips-import-undo-reason"
                value={reason}
                maxLength={500}
                onChange={(e) => setReason(e.target.value)}
                disabled={stage === "confirm" || busy}
                className="min-h-11 rounded-lg border border-[color:var(--color-line)] bg-[color:var(--color-surface)] px-3 text-sm"
              />
              {reason && !reasonOk ? <span className="text-[12.5px] text-[color:var(--color-danger)]">{t("undo.reasonMin")}</span> : null}
            </label>
            {stage === "confirm" ? (
              <label className="flex min-w-0 flex-col gap-1 rounded-xl border-[1.5px] border-[color:var(--color-danger)] p-3">
                <span className="text-sm font-bold text-[color:var(--color-danger)]">{t("undo.confirm2", { n: target.n })}</span>
                <input
                  data-testid="trips-import-undo-confirm-n"
                  inputMode="numeric"
                  value={typed}
                  aria-label={t("undo.typeN")}
                  onChange={(e) => setTyped(e.target.value)}
                  className="min-h-11 rounded-lg border border-[color:var(--color-line)] bg-[color:var(--color-surface)] px-3 text-sm"
                />
              </label>
            ) : null}
            <div className="flex flex-wrap justify-end gap-2">
              <button type="button" className={BTN} onClick={onClose} disabled={busy}>
                {t("undo.cancel")}
              </button>
              {stage === "form" ? (
                <button type="button" data-testid="trips-import-undo-confirm" className={BTN_DGP} disabled={!reasonOk || busy} onClick={() => setStage("confirm")}>
                  {t("undo.confirm", { n: target.n, kind: kindN })}
                </button>
              ) : (
                <button type="button" data-testid="trips-import-undo-confirm" className={BTN_DGP} disabled={!reasonOk || busy || typed.trim() !== String(target.n)} onClick={() => run(false)}>
                  {busy ? t("undo.working") : t("undo.confirm", { n: target.n, kind: kindN })}
                </button>
              )}
            </div>
            {stage === "form" ? <p className={`text-xs ${MUT}`}>{t("undo.askAgain", { n: target.n })}</p> : null}
          </>
        ) : null}
      </div>
    </Dialog>
  );
}
