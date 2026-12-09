"use client";
// TRIPS W3.2b ▸ การ์ด "ฝังหน้าจองบนเว็บของร้าน" (ภาพ 06b การ์ด 2 · ฉาก 1 4 5) — โค้ด 3 แบบจาก embedSnippetOf + ตัวอย่างจำลอง (ไม่ใช่ iframe · Q8)
//   🔴 โค้ดที่แสดงและที่คัดลอก = ผลของ embedSnippetOf ตัวเดียว (escape ทุกค่า) · scriptUrl ว่าง ⇒ ไม่สร้างโค้ด · ปฏิทินไม่มีทริป ⇒ ไม่สร้างโค้ด
import { useRef, useState } from "react";
import { useTranslations } from "next-intl";
import type { TripsChannelsVM } from "@/lib/modules/trips";
import { EMBED_LABEL_MAX, EMBED_MODES, embedLabelOf, embedSnippetOf, type EmbedLang, type EmbedMode } from "@/lib/modules/trips/channels-core";
import { BTN_SM, CH_CARD, CH_H2, CH_LBL, CH_SEG, CH_SEG_OFF, CH_SEG_ON, CH_SELECT, CH_SUB, ChError, ChNote, CopyButton, ManualCopyNote, useCopy } from "./TripsChannelsParts";

/** โค้ดที่ระบายสี (ชื่อ attribute / ค่า) — ข้อความล้วนผ่าน React (ไม่มี innerHTML) */
function CodeView({ code }: { code: string }) {
  const lines = code.split("\n");
  return (
    <>
      {lines.map((ln, i) => {
        const m = /^(\s*)(data-[a-z]+)="(.*)"(.*)$/.exec(ln);
        const s = /^<script src="(.*)"$/.exec(ln);
        return (
          <span key={i}>
            {m ? (
              <>
                {m[1]}
                <span className="text-[#9db4f5]">{m[2]}</span>="<span className="text-white">{m[3]}</span>"{m[4]}
              </>
            ) : s ? (
              <>
                {'<script src="'}
                <span className="text-white">{s[1]}</span>
                {'"'}
              </>
            ) : (
              ln
            )}
            {i < lines.length - 1 ? "\n" : null}
          </span>
        );
      })}
    </>
  );
}

export default function TripsChannelsEmbed({ vm }: { vm: TripsChannelsVM }) {
  const t = useTranslations("trips");
  const [mode, setMode] = useState<EmbedMode>("button");
  const [product, setProduct] = useState<string>("");
  const [lang, setLang] = useState<EmbedLang>("auto");
  const [label, setLabel] = useState("");
  const codeRef = useRef<HTMLPreElement>(null);
  const copier = useCopy();
  const scriptUrl = vm.embed.scriptUrl;
  const code = embedSnippetOf({ scriptUrl, shop: vm.shopSlug, product: product || null, mode, lang, label });
  const needTrip = mode === "calendar" && !product;
  const verified = vm.embed.domains.find((d) => d.status === "VERIFIED") ?? null;
  // ข้อ 10 (มติรอบ 5): openBookEmbed — ระบุทริป ⇒ ตรวจเฉพาะโดเมนของหน่วยของทริป · ทั้งร้าน ⇒ หน่วยทัวร์ใดของร้านก็ได้ ⇒ ป้ายเตือนคิดตามกติกาเดียวกัน
  const tripScoped = !!product || mode === "calendar";
  const unverified = tripScoped ? !verified : vm.embed.verifiedShop === 0;
  // MINOR-3: โค้ดว่างต้องบอกเหตุ — ไม่มีทริป (ปฏิทิน) · ยังไม่เลือกทริป · ชื่อร้าน/ทริปในลิงก์ไม่ผ่านรูป
  const why = code ? null : mode === "calendar" && vm.products.length === 0 ? t("channels.embed.noTrips") : needTrip ? t("channels.embed.calendarNeedsTrip") : t("channels.embed.whySlug");
  const shownLabel = embedLabelOf(label) || t("channels.embed.defaultLabel");
  const openUrl = product ? (vm.products.find((p) => p.slug === product)?.url ?? null) : vm.shopUrl;
  return (
    <section data-testid="trips-channels-embed" className={CH_CARD}>
      <h2 className={CH_H2}>{t("channels.embed.title")}</h2>
      <p className={CH_SUB}>{t("channels.embed.hint")}</p>
      {unverified ? (
        <ChNote tone="accent" testid="trips-channels-embed-unverified">
          <b className="font-bold">{tripScoped ? t("channels.embed.unverifiedTitleUnit") : t("channels.embed.unverifiedTitle")}</b>
          <span>
            {t("channels.embed.unverified")}{" "}
            <a href="#trips-channels-domains" className="text-[color:var(--color-accent)] underline underline-offset-2">
              {t("channels.embed.unverifiedLink")}
            </a>
          </span>
        </ChNote>
      ) : null}
      <div className="grid min-w-0 grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-3">
          <div data-testid="trips-channels-embed-mode" data-mode={mode} role="group" aria-label={t("channels.embed.title")} className={CH_SEG}>
            {EMBED_MODES.map((m) => (
              <button key={m} type="button" aria-pressed={mode === m} data-mode={m} className={mode === m ? CH_SEG_ON : CH_SEG_OFF} onClick={() => setMode(m)}>
                {t(`channels.embed.mode.${m}`)}
              </button>
            ))}
          </div>
          {scriptUrl ? (
            <>
              <div className={`grid min-w-0 grid-cols-1 gap-3 ${mode === "button" ? "md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1.2fr)]" : "md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]"}`}>
                <label className="flex min-w-0 flex-col">
                  <span className={CH_LBL}>{t("channels.embed.product")}</span>
                  <select
                    data-testid="trips-channels-embed-product"
                    aria-invalid={needTrip || undefined}
                    className={`${CH_SELECT} ${needTrip ? "border-[color:var(--color-danger)] shadow-[inset_0_0_0_1px_var(--color-danger)]" : ""}`}
                    value={product}
                    onChange={(e) => setProduct(e.target.value)}
                  >
                    <option value="">{mode === "calendar" ? t("channels.embed.pickTrip") : t("channels.embed.wholeShop")}</option>
                    {vm.products.map((p) => (
                      <option key={p.slug} value={p.slug}>
                        {p.name || p.slug}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="flex min-w-0 flex-col">
                  <span className={CH_LBL}>{t("channels.embed.lang")}</span>
                  <select data-testid="trips-channels-embed-lang" className={CH_SELECT} value={lang} onChange={(e) => setLang(e.target.value as EmbedLang)}>
                    {(["auto", "th", "en"] as const).map((l) => (
                      <option key={l} value={l}>
                        {t(`channels.embed.langOpt.${l}`)}
                      </option>
                    ))}
                  </select>
                </label>
                {mode === "button" ? (
                  <label className="flex min-w-0 flex-col">
                    <span className={CH_LBL}>{t("channels.embed.label")}</span>
                    <input data-testid="trips-channels-embed-label" className="input min-h-11 w-full min-w-0 text-sm" maxLength={EMBED_LABEL_MAX} value={label} placeholder={t("channels.embed.defaultLabel")} onChange={(e) => setLabel(e.target.value)} />
                  </label>
                ) : null}
              </div>
              <p className="text-[13px] text-[color:var(--color-muted)]">{t("channels.embed.optionsHint")}</p>
              <ChError text={why} testid="trips-channels-embed-why" />
              <pre
                ref={codeRef}
                data-testid="trips-channels-embed-code"
                data-ready={code ? "1" : "0"}
                className={`min-w-0 whitespace-pre-wrap rounded-xl px-4 py-3.5 font-mono text-[12.5px] leading-[1.75] [overflow-wrap:anywhere] ${code ? "bg-[color:var(--color-ink)] text-[color:var(--color-line)]" : "bg-[color:var(--color-muted)] text-[color:var(--color-surface)] opacity-60"}`}
              >
                {code ? <CodeView code={code} /> : `<script src="${scriptUrl}" …></script>`}
              </pre>
              <div className="flex flex-wrap gap-2">
                {code ? (
                  <CopyButton id="code" text={code} label={t("channels.embed.copy")} testid="trips-channels-embed-copy" copier={copier} target={() => codeRef.current} />
                ) : (
                  <button type="button" data-testid="trips-channels-embed-copy" disabled className={BTN_SM}>
                    {t("channels.embed.copy")}
                  </button>
                )}
                {openUrl ? (
                  <a href={openUrl} target="_blank" rel="noopener noreferrer" className={BTN_SM}>
                    {`${t("setup.link.open")} ↗`}
                  </a>
                ) : null}
              </div>
              <ManualCopyNote show={copier.copied("code") === "manual"} />
              {code ? (
                <p data-testid="trips-channels-embed-scope" className="text-[13px] text-[color:var(--color-ink-soft)]">
                  {tripScoped ? t("channels.embed.scopeTrip") : t("channels.embed.scopeShop")}
                </p>
              ) : null}
            </>
          ) : (
            <ChNote tone="danger" testid="trips-channels-embed-no-origin">
              <b className="font-bold">{t("channels.embed.noOriginTitle")}</b>
              <span>{t("channels.embed.noOrigin")}</span>
            </ChNote>
          )}
        </div>
        {scriptUrl ? (
          <div data-testid="trips-channels-embed-preview" data-mode={mode} className="flex min-w-0 flex-col gap-2.5 rounded-2xl border border-dashed border-[color:var(--color-line)] bg-[color:var(--color-surface-2)] p-3.5">
            <b className="text-[13px] font-bold">{t("channels.embed.preview")}</b>
            <div aria-hidden="true" className="overflow-hidden rounded-xl border border-[color:var(--color-line)] bg-[color:var(--color-surface)]">
              <div className="flex items-center gap-1.5 border-b border-[color:var(--color-line)] px-2.5 py-1.5 text-xs text-[color:var(--color-muted)]">
                <i className="h-2 w-2 rounded-full bg-[color:var(--color-line)]" />
                <i className="h-2 w-2 rounded-full bg-[color:var(--color-line)]" />
                <i className="h-2 w-2 rounded-full bg-[color:var(--color-line)]" />
                <span className="ml-1 truncate">{verified?.host ?? t("channels.embed.previewSite")}</span>
              </div>
              <div className="flex flex-col gap-2 p-4">
                <span className="h-2 w-[60%] rounded bg-[color:var(--color-line)]" />
                <span className="h-2 w-[85%] rounded bg-[color:var(--color-line)]" />
                <span className="h-2 w-[40%] rounded bg-[color:var(--color-line)]" />
                {mode === "button" ? (
                  <span className="max-w-full self-start rounded-[10px] bg-[#0b132b] px-5 py-3 text-sm font-semibold text-white [overflow-wrap:anywhere]">{shownLabel}</span>
                ) : (
                  <span className="grid h-[118px] place-items-center rounded-[10px] border-[1.5px] border-dashed border-[color:var(--color-muted)] p-2 text-center text-[13px] text-[color:var(--color-muted)]">
                    {mode === "calendar" ? t("channels.embed.previewCalendar") : t("channels.embed.previewFrame")}
                  </span>
                )}
                <span className="h-2 w-[75%] rounded bg-[color:var(--color-line)]" />
              </div>
            </div>
            <p className="text-[13px] text-[color:var(--color-muted)]">{t("channels.embed.previewNote")}</p>
          </div>
        ) : null}
      </div>
    </section>
  );
}
