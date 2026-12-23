"use client";
// TRIPS W3.2b ▸ การ์ด "ลิงก์หน้าจองและ QR" (ภาพ 06b การ์ด 1 · ฉาก 4–5) — ลิงก์ร้าน/ทริป + QR วาดในเครื่อง (lib qrcode เดิมของ repo) + ดาวน์โหลด QR (D3)
//   🔴 S11: ลิงก์ค่าเริ่ม = ต้นทางแพลตฟอร์มจาก appOrigin() (มาจาก VM) · ไม่มีต้นทาง ⇒ ไม่วาด QR และไม่แสดงลิงก์สัมพัทธ์ · โดเมนร้านเองเป็นตัวเลือกรองเมื่อ ACTIVE
//   🔴 QR เป็น URL เต็มเท่านั้น · ไม่เรียกบริการ QR ภายนอก
import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import QRCode from "qrcode";
import type { TripsChannelsVM } from "@/lib/modules/trips";
import { CH_CARD, CH_H2, CH_LBL, CH_SEG, CH_SEG_OFF, CH_SEG_ON, CH_SELECT, CH_SUB, BTN_SM, ChNote, CopyButton, ManualCopyNote, UrlText, useCopy } from "./TripsChannelsParts";

const FULL = /^https?:\/\//;

export default function TripsChannelsLink({ vm, unitSlug }: { vm: TripsChannelsVM; unitSlug: string }) {
  const t = useTranslations("trips");
  const [target, setTarget] = useState<string>("");
  const [host, setHost] = useState<"platform" | "custom">("platform");
  const [qr, setQr] = useState<string | null>(null);
  const urlRef = useRef<HTMLSpanElement>(null);
  const copier = useCopy();
  const custom = vm.customDomainUrl;
  const useCustom = host === "custom" && !!custom;
  const prod = vm.products.find((p) => p.slug === target) ?? null;
  const urlOf = (slug: string | null, onCustom: boolean): string | null => {
    if (onCustom && custom) return slug ? `${custom}/t/${encodeURIComponent(slug)}` : custom;
    if (!vm.shopUrl) return null;
    if (!slug) return vm.shopUrl;
    return vm.products.find((p) => p.slug === slug)?.url ?? null;
  };
  const url = urlOf(prod?.slug ?? null, useCustom);
  const full = !!url && FULL.test(url);
  useEffect(() => {
    let alive = true;
    setQr(null); // NIT: ไม่ให้ภาพ QR ของลิงก์เดิมค้างระหว่างวาดใหม่
    if (!url || !full) return;
    QRCode.toDataURL(url, { margin: 1, width: 264, errorCorrectionLevel: "M" })
      .then((d: string) => alive && setQr(d))
      .catch(() => alive && setQr(null));
    return () => {
      alive = false;
    };
  }, [url, full]);
  const download = () => {
    if (!url || !full) return;
    void QRCode.toDataURL(url, { margin: 2, width: 1024, errorCorrectionLevel: "M" }).then((d: string) => {
      const a = document.createElement("a");
      a.href = d;
      a.download = `qr-${vm.shopSlug}${prod ? `-${prod.slug}` : ""}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
    });
  };
  const noOrigin = !url;
  return (
    <section data-testid="trips-channels-link" className={CH_CARD}>
      <h2 className={CH_H2}>{t("channels.link.title")}</h2>
      <p className={CH_SUB}>{t("channels.link.hint")}</p>
      {vm.products.length > 0 && !noOrigin ? (
        <label className="flex min-w-0 flex-col">
          <span className={CH_LBL}>{t("channels.link.target")}</span>
          <select data-testid="trips-channels-link-target" className={CH_SELECT} value={target} onChange={(e) => setTarget(e.target.value)}>
            <option value="">{t("channels.link.wholeShop")}</option>
            {vm.products.map((p) => (
              <option key={p.slug} value={p.slug}>
                {p.name || p.slug}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      {custom && vm.shopUrl ? (
        <div data-testid="trips-channels-link-host" role="group" aria-label={t("channels.link.title")} className={`${CH_SEG} w-full`}>
          {(["platform", "custom"] as const).map((h) => (
            <button key={h} type="button" aria-pressed={host === h} data-host={h} className={host === h ? CH_SEG_ON : CH_SEG_OFF} onClick={() => setHost(h)}>
              {h === "platform" ? t("channels.link.hostPlatform") : t("channels.link.hostCustom")}
            </button>
          ))}
        </div>
      ) : null}
      <div className="flex min-w-0 flex-col-reverse gap-4 sm:flex-row sm:items-start">
        <div
          data-testid="trips-channels-qr"
          data-url={full ? url : ""}
          className={`grid h-[148px] w-[148px] shrink-0 place-items-center rounded-xl border p-2 ${full ? "border-[color:var(--color-line)] bg-[color:var(--color-surface)]" : "border-dashed border-[color:var(--color-line)] bg-[color:var(--color-surface-2)]"}`}
        >
          {full && qr ? <img src={qr} alt={t("channels.link.qrAlt")} width={132} height={132} /> : null}
          {!full ? <p className="p-1.5 text-center text-[13px] text-[color:var(--color-muted)]">{t("channels.link.noQr")}</p> : null}
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          {url ? (
            <>
              <div className="flex min-w-0 items-center gap-2 rounded-lg border border-[color:var(--color-line)] bg-[color:var(--color-surface-2)] py-1 pl-3 pr-1">
                <span data-testid="trips-channels-url" data-url={url} className="min-w-0 flex-1 text-sm font-bold">
                  <UrlText url={url} refEl={urlRef} />
                </span>
                <CopyButton id="url" text={url} testid="trips-channels-copy" copier={copier} target={() => urlRef.current} />
              </div>
              <ManualCopyNote show={copier.copied("url") === "manual"} />
              <div className="flex flex-wrap gap-2">
                <a href={url} target="_blank" rel="noopener noreferrer" className={BTN_SM}>
                  {`${t("setup.link.open")} ↗`}
                </a>
                {full ? (
                  <button type="button" data-testid="trips-channels-qr-download" className={BTN_SM} onClick={download}>
                    {t("channels.link.qrDownload")}
                  </button>
                ) : null}
              </div>
              {useCustom ? <p className="text-[13px] text-[color:var(--color-ink-soft)]">{t("channels.link.customQr")}</p> : !prod ? <p className="text-[13px] text-[color:var(--color-muted)]">{t("channels.link.allTrips")}</p> : null}
              {custom && !useCustom ? (
                <p data-testid="trips-channels-custom" className="text-[13px] text-[color:var(--color-ink-soft)] [overflow-wrap:anywhere]">
                  {t("channels.link.customHint", { url: custom.replace(FULL, "") })}
                </p>
              ) : null}
            </>
          ) : (
            <ChNote tone="danger" testid="trips-channels-no-origin">
              <b className="font-bold">{t("channels.link.noOriginTitle")}</b>
              <span>{t("channels.link.noOrigin")}</span>
            </ChNote>
          )}
          <p data-testid="trips-channels-lvb" className="text-[13px] text-[color:var(--color-ink-soft)]">
            {t("channels.link.lvb")}{" "}
            <a href={`/app/u/${unitSlug}/trips/products`} className="text-[color:var(--color-accent)] underline underline-offset-2">
              {t("channels.link.lvbLink")}
            </a>
          </p>
          {!custom ? (
            <p data-testid="trips-channels-custom-setup" className="text-[13px] text-[color:var(--color-ink-soft)]">
              {t("channels.link.customSetup")}{" "}
              <a href="/app/settings/domain" className="text-[color:var(--color-accent)] underline underline-offset-2">
                {t("channels.link.customSetupLink")}
              </a>
            </p>
          ) : null}
        </div>
      </div>
      {vm.products.length > 0 && url ? (
        <div className="flex min-w-0 flex-col">
          <span className={CH_LBL}>{t("channels.link.perTrip")}</span>
          <ul data-testid="trips-channels-products" className="flex min-w-0 flex-col border-t border-[color:var(--color-line)]">
            {vm.products.map((p) => {
              const u = urlOf(p.slug, useCustom);
              if (!u) return null;
              const path = u.replace(/^https?:\/\/[^/]+/, "…");
              return (
                <li key={p.slug} data-testid={`trips-channels-product-${p.slug}`} data-url={u} className="flex min-w-0 items-center gap-2.5 border-b border-[color:var(--color-line)] py-2">
                  <span className="flex min-w-0 flex-1 flex-col">
                    <b className="text-sm font-semibold [overflow-wrap:anywhere]">{p.name || p.slug}</b>
                    <small className="text-[13px] text-[color:var(--color-muted)]">
                      <UrlText url={path} />
                    </small>
                  </span>
                  <CopyButton id={`p-${p.slug}`} text={u} copier={copier} />
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}
    </section>
  );
}
