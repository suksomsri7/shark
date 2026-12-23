"use client";
// TRIPS T1.9b ▸ ขั้น 4 ได้ลิงก์จอง + หน้าเสร็จ (ภาพ 14ข-4 จ1–จ5 · 14ข-5 ฉ): ลิงก์ /book/<ร้าน> + คัดลอก + QR · เปิดรับจองออนไลน์ (D-8 · E5) · ลองเป็นลูกค้า (จำลอง · P9) · รายการทำต่อ
//   ปุ่มเปิดรับจองปิดพร้อมเหตุเมื่อขาดสิทธิ์/ผู้รับเงิน/รอบ/ราคา (§3.2 · R7) · ไม่มีปุ่มปิดกลับ · ไม่มีเลขจอง/QR จ่ายเงินในตัวอย่าง
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import QRCode from "qrcode";
import type { SetupVM } from "@/lib/modules/trips/onboarding-core";
import type { SetupPreviewVM } from "@/lib/modules/trips/onboarding";
import { openSetupBookingAction, previewSetupBookingAction } from "@/lib/modules/trips/onboarding-actions";
import { BTN, CARD, ErrorLine, INPUT } from "./ProductsScreenParts";
import { NAV_BTN, NAV_PRIMARY, Notice, SetupNav, SetupPreviewCard, SetupTodoList, useSetupErrText, withTimeout, type SetupOut } from "./SetupParts";

/** การ์ดลิงก์หน้าจองของร้าน (OQ8 · รวมทุกหน่วยทัวร์) — QR วาดในเครื่องจากลิงก์เดียวกัน */
function LinkCard({ vm, base, done }: { vm: SetupVM; base: string; done: boolean }) {
  const t = useTranslations("trips");
  const url = vm.booking.bookUrl;
  const full = /^https?:\/\//.test(url); // V12: QR เป็น URL เต็มเสมอ — ที่อยู่เว็บไม่ได้ตั้ง (ลิงก์สัมพัทธ์) ⇒ ไม่วาด QR + บอกเหตุ
  const [qr, setQr] = useState<string | null>(null);
  const [copied, setCopied] = useState<"yes" | "manual" | null>(null);
  const urlRef = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    let alive = true;
    if (!full) return;
    QRCode.toDataURL(url, { margin: 1, width: 132, errorCorrectionLevel: "M" })
      .then((d: string) => alive && setQr(d))
      .catch(() => alive && setQr(null));
    return () => {
      alive = false;
    };
  }, [url, full]);
  // X7: http ธรรมดาไม่มี navigator.clipboard ⇒ ทางสำรอง execCommand (ลิงก์เต็ม) · ไม่ได้ ⇒ เลือกข้อความลิงก์บนจอให้ + บอกให้คัดลอกเอง
  const fallback = () => {
    const ta = document.createElement("textarea");
    ta.value = url;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try {
      ok = document.execCommand("copy");
    } catch {
      ok = false;
    }
    ta.remove();
    if (!ok && urlRef.current) window.getSelection()?.selectAllChildren(urlRef.current);
    setCopied(ok ? "yes" : "manual");
  };
  const copy = () => {
    if (!navigator.clipboard) return fallback();
    navigator.clipboard.writeText(url).then(() => setCopied("yes"), fallback);
  };
  return (
    <section data-testid="trips-setup-link" className={CARD}>
      {done ? (
        <h2 data-testid="trips-setup-done-title" className="text-lg font-bold">
          {t("setup.doneTitle")}
        </h2>
      ) : (
        <h2 className="text-base font-bold">{t("setup.link.title")}</h2>
      )}
      {/* X6: หน้าเสร็จ = QR เล็กมุมขวาบนข้างลิงก์ (ภาพ 14ข-5) · ขั้น 4 = QR ซ้าย */}
      <div className={`flex min-w-0 gap-4 ${done ? "flex-row items-start" : "flex-col sm:flex-row sm:items-start"}`}>
        <div data-testid="trips-setup-qr" className={`order-last shrink-0 rounded-xl border border-[color:var(--color-line)] bg-[color:var(--color-surface)] p-2 ${done ? "h-24 w-24" : "h-[148px] w-[148px] sm:order-first"}`}>
          {qr && full ? <img src={qr} alt={t("setup.link.title")} width={done ? 78 : 132} height={done ? 78 : 132} /> : null}
          {full ? null : <p className="text-sm text-[color:var(--color-muted)]">{t("setup.link.noQr")}</p>}
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <div className="flex min-w-0 items-center gap-2 rounded-lg border border-[color:var(--color-line)] bg-[color:var(--color-surface-2)] py-1 pl-3 pr-1">
            {/* X6: ไม่ตัดกลางคำที่ 390 — ตัดที่ / หรือ - ก่อน (break-words แทน break-all) */}
            <span ref={urlRef} className="min-w-0 flex-1 break-words text-sm font-bold">
              {url.replace(/^https?:\/\//, "")}
            </span>
            <button type="button" data-testid="trips-setup-copy" className={BTN} onClick={copy}>
              {copied === "yes" ? t("setup.link.copied") : t("setup.link.copy")}
            </button>
          </div>
          {copied === "manual" ? <p role="status" className="text-sm">{t("setup.link.manual")}</p> : null}
          <a href={url} target="_blank" rel="noopener noreferrer" className={`${BTN} w-fit`}>
            {`${t("setup.link.open")} ↗`}
          </a>
          <p className="text-sm text-[color:var(--color-ink-soft)]">{t("setup.link.allUnits")}</p>
          <p data-testid="trips-setup-lvb" className="text-sm text-[color:var(--color-ink-soft)]">
            {t("channels.link.lvb")}{" "}
            <a href={`${base}/products`} className="text-[color:var(--color-accent)] underline underline-offset-2">
              {t("channels.link.lvbLink")}
            </a>
          </p>
          <p className="text-sm text-[color:var(--color-muted)]">{t("setup.link.slugHint")}</p>
        </div>
      </div>
    </section>
  );
}

export default function SetupStepLink({ vm, base, unitSlug }: { vm: SetupVM; base: string; unitSlug: string }) {
  const t = useTranslations("trips");
  const router = useRouter();
  const errText = useSetupErrText();
  const done = vm.current === "done";
  const fp = vm.firstProduct;
  const [contact, setContact] = useState({ phone: "", line: "" });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [openedNow, setOpenedNow] = useState<{ confirm: boolean } | null>(null);
  const [preview, setPreview] = useState<SetupPreviewVM | null>(null);
  const [previewErr, setPreviewErr] = useState<string | null>(null);
  const opened = openedNow ?? (vm.steps[3]?.state === "DONE" ? { confirm: vm.booking.confirmMode === "SHOP_CONFIRMS" } : null);
  const can = vm.actor.can;
  // มติรอบ 8 V8: ผู้รับเงินตามเกณฑ์เดียวกับบริการ (receiverFor ⇒ สถานะขั้น 3) ไม่ใช่แค่มีแถวโปรไฟล์
  const blockedBy = !can.settings || (fp?.status === "DRAFT" && !can.publish) ? "NO_PERM" : vm.steps[2]?.state !== "DONE" ? "NO_RECEIVER" : !fp || fp.missing.includes("DEPARTURES") ? "NO_FUTURE_DEPARTURE" : fp.missing.includes("PRICE") ? "NO_PRICE" : null;
  const reason = blockedBy === "NO_PERM" ? t("setup.open.noPerm") : blockedBy === "NO_RECEIVER" ? t("setup.open.noReceiver") : blockedBy === "NO_FUTURE_DEPARTURE" ? t("setup.open.noDeparture") : blockedBy ? errText({ ok: false, code: blockedBy }) : null;
  const run = async (fn: () => Promise<SetupOut>, onOk: (r: SetupOut) => void, onFail: (r: SetupOut) => void) => {
    if (busy) return;
    setBusy(true);
    try {
      const r = await withTimeout(fn());
      if (r.ok) onOk(r);
      else onFail(r);
    } catch {
      onFail({ ok: false, code: "NET" });
    } finally {
      setBusy(false);
    }
  };
  const open = () => {
    if (!fp) return;
    const c = { phone: contact.phone.trim() || null, line: contact.line.trim() || null };
    setErr(null);
    void run(
      () => openSetupBookingAction(unitSlug, { productId: fp.id, ...(vm.booking.contactEmpty && (c.phone || c.line) ? { contact: c } : {}) }),
      (r) => {
        setOpenedNow({ confirm: (r as { confirmMode?: string }).confirmMode === "SHOP_CONFIRMS" });
        router.refresh();
      },
      (r) => setErr(errText(r)),
    );
  };
  const tryPreview = () => {
    if (!fp) return;
    setPreviewErr(null);
    void run(
      () => previewSetupBookingAction(unitSlug, { productId: fp.id }),
      (r) => setPreview((r as { preview?: SetupPreviewVM }).preview ?? null),
      (r) => setPreviewErr(r.code === "NO_SELLABLE_DEPARTURE" ? t("setup.preview.none") : errText(r)),
    );
  };
  return (
    <div className="grid min-w-0 grid-cols-1 items-start gap-4 lg:grid-cols-2">
      <div className="flex min-w-0 flex-col gap-4">
        {opened && !done ? <p role="status" className="rounded-xl border-2 border-[color:var(--color-ink)] px-3 py-2 text-sm font-bold">{`✓ ${opened.confirm ? t("setup.open.doneConfirm") : t("setup.open.done")}`}</p> : null}
        <LinkCard vm={vm} base={base} done={done} />
        {!opened && !done ? (
          <section className={CARD}>
            {vm.booking.contactEmpty && !blockedBy ? (
              <div data-testid="trips-setup-contact" className="flex min-w-0 flex-col gap-2">
                <h3 className="font-bold">{t("setup.contact.title")}</h3>
                <div className="grid min-w-0 grid-cols-2 gap-3">
                  <label className="flex min-w-0 flex-col gap-1 text-sm">
                    {t("setup.contact.phone")}
                    <input className={INPUT} inputMode="tel" maxLength={30} value={contact.phone} onChange={(e) => setContact({ ...contact, phone: e.target.value })} />
                  </label>
                  <label className="flex min-w-0 flex-col gap-1 text-sm">
                    {t("setup.contact.line")}
                    <input className={INPUT} maxLength={50} value={contact.line} onChange={(e) => setContact({ ...contact, line: e.target.value })} />
                  </label>
                </div>
                <p className="text-sm text-[color:var(--color-muted)]">{t("setup.contact.public")}</p>
              </div>
            ) : null}
            <button type="button" data-testid="trips-setup-open" data-blocked={blockedBy ?? ""} aria-describedby={reason ? "trips-setup-open-why" : undefined} className={`${NAV_PRIMARY} w-fit`} disabled={!!blockedBy || busy} onClick={open}>
              {t("setup.open.btn")}
            </button>
            {fp?.status === "DRAFT" ? <p data-testid="trips-setup-open-product" className="text-sm font-bold">{t("setup.open.willPublish", { name: fp.titleTh || fp.slug })}</p> : null}
            {reason ? (
              <Notice id="trips-setup-open-why" mark="!">
                {reason}
              </Notice>
            ) : null}
            {blockedBy === "NO_RECEIVER" ? <a href={`${base}/setup?step=3`} className="w-fit text-sm underline">{`${t("setup.todo.promptpay")} ›`}</a> : null}
            {vm.otherActiveProducts > 0 ? <p className="text-sm text-[color:var(--color-ink-soft)]">{t("setup.open.others", { n: vm.otherActiveProducts })}</p> : null}
            <ErrorLine text={err} />
          </section>
        ) : null}
      </div>
      <div className="flex min-w-0 flex-col gap-4">
        {!done ? (
          <section className={CARD}>
            <button type="button" data-testid="trips-setup-preview-btn" className={`${BTN} w-fit`} disabled={!fp || busy} onClick={tryPreview}>
              {t("setup.preview.btn")}
            </button>
            {!fp || previewErr ? <p className="text-sm text-[color:var(--color-ink-soft)]">{previewErr ?? t("setup.preview.none")}</p> : null}
            {preview ? <SetupPreviewCard preview={preview} /> : null}
          </section>
        ) : null}
        <SetupTodoList items={vm.todo} />
      </div>
      <SetupNav className="lg:col-span-2">
        {!done ? (
          <a data-testid="trips-setup-back" href={`${base}/setup?step=3`} className={`${NAV_BTN} lg:mr-auto`}>
            {t("setup.back")}
          </a>
        ) : null}
        <a data-testid="trips-setup-done" href={`${base}/products`} className={NAV_PRIMARY}>
          {t("setup.next.done")}
        </a>
      </SetupNav>
    </div>
  );
}
