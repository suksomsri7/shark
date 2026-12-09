"use client";
// TRIPS T1.10d ▸ ขั้น 1 เลือกข้อมูลและไฟล์ (ภาพ 07-import ฉาก B · 07-import-states ฉาก G)
//   การ์ดชนิด 3 ใบ (เอเจนซี่ซ่อน — มติรอบ 7 ข้อ 7) · ไม่มีสิทธิ์ของชนิด ⇒ การ์ดปิดพร้อมเหตุ · ลากวาง/เลือกไฟล์ → uploadTripImportAction
//   ไฟล์ใช้ไม่ได้ ⇒ ข้อความของบริการตามภาษา (data-code) · ไฟล์เดิม ⇒ ป้าย + ปุ่มเปิดรายการเดิม · สำเร็จ ⇒ ไปขั้น 2
import { useRef, useState, type DragEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import type { TripImportFail, TripImportUploadResult } from "@/lib/modules/trips";
import { BTN, CARD, IMP_KINDS, INK2, LNK, MUT, Note, Steps, importBase, requestTooLarge, templateHref, useImpDates, type ImpKind } from "./ImportParts";

export type UploadAction = (form: FormData) => Promise<TripImportUploadResult | TripImportFail>;
type Props = {
  unitSlug: string;
  caps: Record<ImpKind, boolean>;
  settings: { maxRows: number; bookingsMaxRows: number; maxFileBytes: number };
  initialKind: ImpKind | null;
  upload: UploadAction;
  /** ไฟล์เดิม: เวลาที่อัปโหลด/สถานะของรายการเดิม (จาก VM ประวัติ) */
  existing: Record<string, { at: string; status: string }>;
  tz: string;
};

export default function ImportUpload({ unitSlug, caps, settings, initialKind, upload, existing, tz }: Props) {
  const t = useTranslations("trips.import");
  const en = useLocale() === "en";
  const router = useRouter();
  const D = useImpDates(tz);
  const base = importBase(unitSlug);
  const firstAllowed = IMP_KINDS.find((k) => caps[k]) ?? null;
  const [kind, setKind] = useState<ImpKind | null>(initialKind && caps[initialKind] ? initialKind : firstAllowed);
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);
  const [err, setErr] = useState<{ name: string; fail: TripImportFail } | null>(null);
  const [dup, setDup] = useState<TripImportUploadResult | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const mb = (settings.maxFileBytes / 1_000_000).toLocaleString("en-US", { maximumFractionDigits: 2 });

  const tooBig = (name: string, sent: boolean) =>
    setErr({ name, fail: { ok: false, code: "FILE_TOO_LARGE", reason: sent ? t("upload.tooBigSent") : t("upload.tooBig", { mb }), reasonEn: sent ? t("upload.tooBigSent") : t("upload.tooBig", { mb }) } });
  const send = async (file: File | null | undefined) => {
    if (!file || !kind || busy) return;
    setErr(null);
    setDup(null);
    // T1.10d r2 (มติรอบ 8 ข้อ 5) ▸ ตรวจขนาดตามค่าตั้งก่อนส่ง (ไม่ส่งไฟล์ใหญ่ขึ้นเซิร์ฟเวอร์) ◂
    if (file.size > settings.maxFileBytes) {
      tooBig(file.name, false);
      if (input.current) input.current.value = "";
      return;
    }
    setBusy(true);
    try {
      const fd = new FormData();
      fd.set("file", file);
      fd.set("kind", kind);
      const r = await upload(fd);
      if (!r.ok) setErr({ name: file.name, fail: r });
      else if (r.duplicate && r.status !== "DRAFT") setDup(r);
      else router.push(`${base}/${r.batchId}`);
    } catch (e) {
      // คำขอถูกตัด (เกินเพดานขนาดคำขอของเซิร์ฟเวอร์/ผู้ให้บริการ) ⇒ "ไฟล์ใหญ่เกิน" ไม่ใช่ "ลองอีกครั้ง"
      if (requestTooLarge(e, file.size)) tooBig(file.name, true);
      else setErr({ name: file.name, fail: { ok: false, code: "UNAVAILABLE", reason: t("err.generic"), reasonEn: t("err.generic") } });
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  };
  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setOver(false);
    void send(e.dataTransfer.files?.[0]);
  };
  const ex = dup ? existing[dup.batchId] : null;

  return (
    <section data-testid="trips-import-upload" className="flex min-w-0 flex-col gap-[18px]">
      <div>
        <Link href={base} className={`mb-1 inline-block text-[13px] ${LNK}`}>
          {t("back")}
        </Link>
        <h2 className="text-[19px] font-bold leading-snug sm:text-[22px]">{t("newTitle")}</h2>
      </div>
      <Steps step={1} />
      <div>
        <h3 className="mb-2 text-[15px] font-bold">{t("upload.what")}</h3>
        <div data-testid="trips-import-kind" role="group" aria-label={t("upload.what")} className="grid min-w-0 grid-cols-1 gap-2.5 sm:grid-cols-3">
          {IMP_KINDS.map((k, i) => {
            const on = kind === k;
            const allowed = caps[k];
            return (
              <button
                key={k}
                type="button"
                data-testid={`trips-import-kind-${k}`}
                aria-pressed={on}
                aria-disabled={!allowed || undefined}
                onClick={() => allowed && setKind(k)}
                className={`relative flex min-h-11 min-w-0 flex-col gap-0.5 rounded-xl border-[1.5px] px-3.5 py-3 text-left ${
                  !allowed ? `cursor-not-allowed border-dashed border-[color:var(--color-line)] ${MUT}` : on ? "border-[color:var(--color-ink)] shadow-[0_0_0_1px_var(--color-ink)]" : "border-[color:var(--color-line)] hover:bg-[color:var(--color-surface-2)]"
                }`}
              >
                <span className={`text-xs ${allowed ? INK2 : ""}`}>{t("kindStep", { n: i + 1 })}</span>
                <b className="text-sm">{t(`kind.${k}`)}</b>
                <span className={`text-[12.5px] ${MUT}`}>{allowed ? t(`kindHint.${k}`) : k === "BOOKINGS" ? t("kindNoPerm") : t("kindNoPermOther")}</span>
                {on ? <span className="absolute right-3 top-2.5 text-xs font-bold">{t("kindPicked")}</span> : null}
              </button>
            );
          })}
        </div>
      </div>
      {kind === "BOOKINGS" ? (
        <Note tone="money" title={t("moneyNote.title")} testid="trips-import-money-note">
          {t("moneyNote.short")}
        </Note>
      ) : null}
      <div
        data-testid="trips-import-drop"
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={onDrop}
        className={`flex min-w-0 flex-col items-center gap-1.5 rounded-[14px] border-2 border-dashed px-4 py-7 text-center ${over ? "border-[color:var(--color-ink)] bg-[color:var(--color-surface)]" : "border-[color:var(--color-line)] bg-[color:var(--color-surface-2)]"}`}
      >
        <span className="text-base font-bold">{busy ? t("upload.reading") : t("upload.drop")}</span>
        <span className={`text-[13px] ${INK2}`}>{t("upload.or")}</span>
        <label className={`${BTN} cursor-pointer ${busy || !kind ? "pointer-events-none opacity-60" : ""}`}>
          <input
            ref={input}
            data-testid="trips-import-pick"
            type="file"
            accept=".xlsx,.csv"
            className="sr-only"
            disabled={busy || !kind}
            onChange={(e) => void send(e.target.files?.[0])}
          />
          {t("upload.pick")}
        </label>
        <div data-testid="trips-import-limits" className={`mt-1 flex flex-wrap justify-center gap-x-[18px] gap-y-1.5 text-[12.5px] ${INK2}`}>
          {[t("upload.limitType"), t("upload.limitSize", { mb }), t("upload.limitRows", { kind: kind ?? "other", rows: kind === "BOOKINGS" ? settings.bookingsMaxRows : settings.maxRows }), t("upload.limitHead")].map((x) => (
            <span key={x}>
              <span className={MUT}>• </span>
              {x}
            </span>
          ))}
        </div>
      </div>
      {err ? (
        <Note tone="err" title={t("upload.errorTitle", { name: err.name })} testid="trips-import-error" extra={{ "data-code": err.fail.code }} role="alert">
          {en ? err.fail.reasonEn : err.fail.reason}
        </Note>
      ) : null}
      {dup && ex ? (
        <Note tone="warn" testid="trips-import-duplicate" role="status">
          <p>{t("upload.duplicate", { kind: t(`kindNoun.${dup.kind}`), when: D.dateTime(ex.at), status: t(`status.${ex.status}`) })}</p>
          <Link href={`${base}/${dup.batchId}`} className={`${BTN} mt-2`}>
            {t("upload.openExisting")}
          </Link>
        </Note>
      ) : null}
      <div className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2">
        <div className={CARD}>
          <h4 className="text-sm font-bold">{t("upload.gsheetTitle")}</h4>
          <p className={`text-[13px] ${INK2}`}>{t("upload.gsheetBody")}</p>
        </div>
        <div className={CARD}>
          <h4 className="text-sm font-bold">{t("upload.encTitle")}</h4>
          <p className={`text-[13px] ${INK2}`}>
            {t("upload.encBody")}
            {kind ? (
              <a data-testid="trips-import-template" href={templateHref(unitSlug, kind)} download className={LNK}>
                {t("upload.templateLink", { kind: t(`kind.${kind}`) })}
              </a>
            ) : null}
          </p>
        </div>
      </div>
      <p className={`text-xs ${MUT}`}>{t("upload.privacy")}</p>
    </section>
  );
}
