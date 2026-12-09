"use client";
// TRIPS A1.8b ▸ ฟอร์มสร้างลิงก์ขาย (ภาพ 04b ฉาก 2–7) — แผงขวา (lg) / เต็มจอ (มือถือ) · ผลหลังสร้าง (URL + คัดลอก) ในแผงเดียวกัน
//   ส่วนลด % ⇒ บริการแปลงเป็น bp · เพดาน/อายุ/โหมดราคาเน็ตจาก VM (A24 · A38 ที่ resolve ต่อบัญชี) — D5: วันหมดอายุอ่านอย่างเดียว
//   🔴 ไม่ส่ง tenant/หน่วย/ผู้ใช้ — action ผูก slug ของหน้า · บริการตรวจสิทธิ์ เพดาน การมองเห็น ซ้ำทุกครั้ง · กันกดซ้ำด้วย idempotencyKey ต่อการเปิดฟอร์ม
import { useId, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import type { AgentLinksVM } from "@/lib/modules/agency/links-vm";
import type { AgentLinkActionResult } from "@/lib/modules/agency/link-actions";
import { AL_BTN, AL_BTN_PRIMARY, AL_H2, AL_LBL, AL_MONO, AL_SELECT, AL_SUB, AlError, AlNote, StatusPill, UrlText, useAlDates, useCopy, useDialogFocus } from "./AgentLinksParts";

const keyOf = () => `alink:${typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`}`;
const RADIO = "flex min-h-11 cursor-pointer items-start gap-3 rounded-xl border border-[color:var(--color-line)] px-3 py-2.5 has-[:checked]:border-2 has-[:checked]:border-[color:var(--color-ink)] has-[:disabled]:cursor-not-allowed has-[:disabled]:bg-[color:var(--color-surface-2)] has-[:disabled]:text-[color:var(--color-muted)]";

export default function AgentLinksForm({ vm, create, onClose, onCreated }: { vm: AgentLinksVM; create: (input: unknown) => Promise<AgentLinkActionResult>; onClose: () => void; onCreated: () => void }) {
  const t = useTranslations("trips");
  const en = useLocale() === "en";
  const D = useAlDates(vm.unit.tz);
  const copier = useCopy();
  const ids = useId();
  const agents = vm.agents.filter((a) => a.linkable);
  const [agentId, setAgentId] = useState(agents[0]?.id ?? "");
  const [scope, setScope] = useState<"SHOP" | "UNIT" | "PRODUCT">(vm.unrestricted ? "SHOP" : "UNIT");
  const [productId, setProductId] = useState("");
  const [discount, setDiscount] = useState("");
  const [sales, setSales] = useState("");
  const [brand, setBrand] = useState(true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<{ field: "discount" | "scope" | "agent" | "form"; text: string } | null>(null);
  const [created, setCreated] = useState<{ id: string; code: string; url: string | null; discounted: boolean } | null>(null);
  const keyRef = useRef(keyOf());
  const box = useRef<HTMLDivElement | null>(null);
  const urlEl = useRef<HTMLSpanElement | null>(null);
  const agent = agents.find((a) => a.id === agentId) ?? null;
  // TRIPS A1.8b รอบแก้ ▸ มติรอบ 6 ข้อ 7: เพดาน/อายุของลิงก์ทั้งร้าน = หน่วยอ้างอิงของบริการ (agent.shop) · ขอบเขตหน่วย/ทริป = หน่วยนี้ (A24 ไม่มีชั้นทริป) ◂
  const setOf = agent ? (scope === "SHOP" ? agent.shop : { cap: agent.cap, expiryDays: agent.expiryDays }) : null;
  const capOn = !!agent && !!setOf && setOf.cap.enabled && !agent.net;
  const cap = setOf?.cap.capPct ?? 0;
  const expiryDays = setOf?.expiryDays ?? 0;
  useDialogFocus(box, { busy, onClose }); // กักโฟกัส · Esc ไม่ปิดระหว่างส่ง · ปิดแล้วโฟกัสกลับปุ่มที่เปิด
  const expiryYmd = (days: number) => {
    const d = new Date(`${vm.today}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + days);
    return d.toISOString();
  };
  const prodTitle = (p: AgentLinksVM["products"][number]) => (en ? (p.titleEn ?? p.titleTh) : p.titleTh);
  const scopeLabel = (s: typeof scope, pid: string) =>
    s === "SHOP" ? t("agentLinks.scope.shop") : s === "UNIT" ? t("agentLinks.scope.unit", { unit: vm.unit.name }) : t("agentLinks.scope.product", { product: prodTitle(vm.products.find((p) => p.id === pid) ?? { id: "", slug: "", titleTh: "", titleEn: null }) });
  const errText = (r: Extract<AgentLinkActionResult, { ok: false }>): { field: "discount" | "scope" | "agent" | "form"; text: string } => {
    const reason = r.reason ?? "";
    if (reason === "LINK_DISCOUNT_OVER_CAP") return { field: "discount", text: t("agentLinks.err.LINK_DISCOUNT_OVER_CAP", { cap: typeof r.capPct === "number" ? r.capPct : cap }) };
    if (reason === "DISCOUNT_FORMAT" || reason === "DISCOUNT_DECIMALS") return { field: "discount", text: t(`agentLinks.err.${reason}`) };
    if (reason === "SALES_NOT_MEMBER") return { field: "form", text: t("agentLinks.err.SALES_NOT_MEMBER") };
    if (reason === "UNIT_REQUIRED" || reason === "PRODUCT_REQUIRED") return { field: "scope", text: t(`agentLinks.err.${reason}`) };
    if (reason === "ACCOUNT_NOT_IN_UNIT" || reason === "ACCOUNT_NOT_ACTIVE") return { field: "agent", text: t(`agentLinks.err.${reason}`) };
    const code = ["STATE_CONFLICT", "BUSY", "FORBIDDEN", "NOT_FOUND", "IDEMPOTENCY_CONFLICT", "VALIDATION"].includes(r.code) ? r.code : "BUSY";
    return { field: "form", text: t(`agentLinks.err.${code}`) };
  };
  const submit = async () => {
    if (busy) return;
    setErr(null);
    if (!agent) return setErr({ field: "agent", text: t("agentLinks.err.AGENT_REQUIRED") });
    if (scope === "PRODUCT" && !productId) return setErr({ field: "scope", text: t("agentLinks.err.PRODUCT_REQUIRED") });
    setBusy(true);
    try {
      const r = await create({ agentAccountId: agent.id, scope, ...(scope === "PRODUCT" ? { productId } : {}), discountPct: capOn ? discount : "", ...(sales ? { salesUserId: sales } : {}), showBrand: brand, idempotencyKey: keyRef.current });
      if (r.ok) {
        // TRIPS A1.8b รอบแก้ ▸ URL มากับผลของ action (ไม่รอ router.refresh) · ส่วนลด 0 = ไม่มีส่วนลด ◂
        setCreated({ id: r.link.id, code: r.link.code, url: r.url ?? null, discounted: capOn && /^\d/.test(discount.trim()) && Number(discount.trim()) > 0 });
        onCreated();
      } else setErr(errText(r));
    } catch {
      setErr({ field: "form", text: t("agentLinks.err.BUSY") });
    } finally {
      setBusy(false);
    }
  };
  const again = () => {
    keyRef.current = keyOf();
    setCreated(null);
    setDiscount("");
    setErr(null);
  };
  const createdUrl = created ? (created.url ?? vm.links.find((l) => l.id === created.id)?.url ?? null) : null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/40" role="presentation" onClick={() => !busy && onClose()}>
      <div ref={box} role="dialog" aria-modal="true" aria-labelledby={`${ids}-t`} className="flex h-full w-full flex-col overflow-y-auto bg-[color:var(--color-surface)] p-5 shadow-xl sm:max-w-[560px]" onClick={(e) => e.stopPropagation()}>
        {created ? (
          <section data-testid="trips-agent-link-created" className="flex flex-col gap-3">
            <div className="flex items-center gap-2">
              <h2 id={`${ids}-t`} className={AL_H2}>
                {t("agentLinks.createdBox.title")}
              </h2>
              <StatusPill status="ACTIVE" />
            </div>
            <p className={AL_SUB}>
              {created.discounted
                ? t("agentLinks.createdBox.summary", { agent: agent?.name ?? "", scope: scopeLabel(scope, productId), discount: `${Number(discount.trim())}%`, expires: expiryDays > 0 ? D.date(expiryYmd(expiryDays)) : t("agentLinks.noExpiry") })
                : t("agentLinks.createdBox.summaryNoDiscount", { agent: agent?.name ?? "", scope: scopeLabel(scope, productId), expires: expiryDays > 0 ? D.date(expiryYmd(expiryDays)) : t("agentLinks.noExpiry") })}
            </p>
            <div className="flex min-w-0 items-center gap-2 rounded-lg border border-[color:var(--color-line)] bg-[color:var(--color-surface-2)] px-3 py-2">
              <span ref={urlEl} data-testid="trips-agent-link-url" className={`min-w-0 flex-1 ${AL_MONO}`}>
                {createdUrl ? <UrlText url={createdUrl} /> : t("agentLinks.noOrigin", { code: created.code })}
              </span>
              {createdUrl ? (
                <button type="button" data-testid="trips-agent-link-copy" className={`${AL_BTN} shrink-0`} onClick={() => copier.copy("new", createdUrl, urlEl.current)}>
                  {copier.copied("new") === "yes" ? t("agentLinks.copied") : t("agentLinks.copy")}
                </button>
              ) : null}
            </div>
            <p className={AL_SUB}>{t("agentLinks.createdBox.help", { scope: scopeLabel(scope, productId) })}</p>
            <div className="flex flex-wrap justify-end gap-2">
              <button type="button" className={AL_BTN} onClick={again}>
                {t("agentLinks.createdBox.another")}
              </button>
              <button type="button" className={AL_BTN_PRIMARY} onClick={onClose}>
                {t("agentLinks.createdBox.done")}
              </button>
            </div>
          </section>
        ) : (
          <form
            data-testid="trips-agent-link-form"
            className="flex flex-col gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              void submit();
            }}
          >
            <div className="flex items-start justify-between gap-2">
              <h2 id={`${ids}-t`} className={AL_H2}>
                {t("agentLinks.form.title")}
              </h2>
              <button type="button" className={AL_BTN} onClick={onClose} aria-label={t("agentLinks.form.close")}>
                ✕
              </button>
            </div>
            <label className="flex flex-col">
              <span className={AL_LBL}>{t("agentLinks.form.agent")}</span>
              <select
                data-autofocus
                data-testid="trips-agent-link-form-agent"
                value={agentId}
                onChange={(e) => {
                  setAgentId(e.target.value);
                  setSales("");
                  setErr(null);
                }}
                aria-invalid={err?.field === "agent" ? "true" : undefined}
                className={AL_SELECT}
              >
                {agents.map((a) => (
                  <option key={a.id} value={a.id}>
                    {[a.name, a.net ? t("agentLinks.agentLineNet", { code: a.code }) : a.ratePct ? t("agentLinks.agentLine", { code: a.code, pct: a.ratePct }) : a.code].join(" · ")}
                  </option>
                ))}
              </select>
            </label>
            {err?.field === "agent" ? <AlError text={err.text} testid="trips-agent-link-form-error" /> : null}
            {agent?.net ? (
              <AlNote tone="accent" testid="trips-agent-link-form-net-warning">
                <b>{t("agentLinks.form.netWarning")}</b>
                <span>{t("agentLinks.form.netWarningBody")}</span>
              </AlNote>
            ) : null}

            <fieldset data-testid="trips-agent-link-form-scope" className="flex flex-col gap-2">
              <legend className={AL_LBL}>{t("agentLinks.form.scope")}</legend>
              <label className={RADIO}>
                <input type="radio" name="al-scope" value="SHOP" checked={scope === "SHOP"} disabled={!vm.unrestricted} onChange={() => setScope("SHOP")} className="mt-1 h-4 w-4" />
                <span className="flex flex-col">
                  <span className="text-sm">{t("agentLinks.form.scopeShop")}</span>
                  <small className="text-[13px] text-[color:var(--color-muted)]">{vm.unrestricted ? t("agentLinks.form.scopeShopHelp") : t("agentLinks.form.shopScopeLocked")}</small>
                </span>
              </label>
              {!vm.unrestricted ? <span data-testid="trips-agent-link-form-unit-required" className="sr-only">{t("agentLinks.form.shopScopeLocked")}</span> : null}
              <label className={RADIO}>
                <input type="radio" name="al-scope" value="UNIT" checked={scope === "UNIT"} onChange={() => setScope("UNIT")} className="mt-1 h-4 w-4" />
                <span className="flex flex-col">
                  <span className="text-sm">{t("agentLinks.form.scopeUnit", { unit: vm.unit.name })}</span>
                  <small className="text-[13px] text-[color:var(--color-muted)]">{t("agentLinks.form.scopeUnitHelp")}</small>
                </span>
              </label>
              <label className={RADIO}>
                <input type="radio" name="al-scope" value="PRODUCT" checked={scope === "PRODUCT"} onChange={() => setScope("PRODUCT")} className="mt-1 h-4 w-4" />
                <span className="flex flex-col">
                  <span className="text-sm">{t("agentLinks.form.scopeProduct")}</span>
                  <small className="text-[13px] text-[color:var(--color-muted)]">{t("agentLinks.form.scopeProductHelp")}</small>
                </span>
              </label>
              {scope === "PRODUCT" ? (
                <select data-testid="trips-agent-link-form-product" aria-label={t("agentLinks.form.product")} value={productId} onChange={(e) => setProductId(e.target.value)} className={AL_SELECT}>
                  <option value="">{t("agentLinks.form.productPick")}</option>
                  {vm.products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {prodTitle(p)}
                    </option>
                  ))}
                </select>
              ) : null}
            </fieldset>
            {err?.field === "scope" ? <AlError text={err.text} testid="trips-agent-link-form-error" /> : null}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="flex min-w-0 flex-col">
                <label htmlFor={`${ids}-d`} className={AL_LBL}>
                  {t("agentLinks.form.discount")}
                </label>
                <span className="flex items-center gap-2">
                  <input
                    id={`${ids}-d`}
                    data-testid={capOn ? "trips-agent-link-form-discount" : "trips-agent-link-form-discount-off"}
                    inputMode="decimal"
                    value={capOn ? discount : ""}
                    placeholder={capOn ? "" : "—"}
                    disabled={!capOn}
                    onChange={(e) => setDiscount(e.target.value)}
                    aria-invalid={err?.field === "discount" ? "true" : undefined}
                    aria-describedby={`${ids}-dh`}
                    className={`min-h-11 w-24 rounded-lg border bg-[color:var(--color-surface)] px-3 text-sm disabled:bg-[color:var(--color-surface-2)] ${err?.field === "discount" ? "border-2 border-[color:var(--color-danger)]" : "border-[color:var(--color-line)]"}`}
                  />
                  <span className="text-sm text-[color:var(--color-ink-soft)]">{t("agentLinks.form.discountUnit")}</span>
                </span>
                {err?.field === "discount" ? <AlError text={err.text} testid="trips-agent-link-form-error" /> : null}
                <small id={`${ids}-dh`} className="mt-1 text-[13px] text-[color:var(--color-muted)]">
                  {agent?.net ? t("agentLinks.form.discountOffNet") : capOn ? t("agentLinks.form.discountHelp", { cap }) : t("agentLinks.form.discountOff")}
                </small>
                {err?.field === "discount" && capOn ? <small className="mt-1 text-[13px] text-[color:var(--color-muted)]">{t("agentLinks.err.capHelp")}</small> : null}
              </div>
              <label className="flex min-w-0 flex-col">
                <span className={AL_LBL}>{t("agentLinks.form.sales")}</span>
                <select data-testid="trips-agent-link-form-sales" value={sales} onChange={(e) => setSales(e.target.value)} disabled={!agent?.sales.length} className={AL_SELECT}>
                  <option value="">{t("agentLinks.form.salesNone")}</option>
                  {(agent?.sales ?? []).map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
                <small className="mt-1 text-[13px] text-[color:var(--color-muted)]">{t("agentLinks.form.salesHelp")}</small>
              </label>
            </div>

            <label className="flex min-h-11 cursor-pointer items-start gap-3">
              <input data-testid="trips-agent-link-form-brand" type="checkbox" checked={brand} onChange={(e) => setBrand(e.target.checked)} className="mt-1 h-5 w-5 shrink-0" />
              <span className="flex flex-col">
                <span className="text-sm">{t("agentLinks.form.brand")}</span>
                <small className="text-[13px] text-[color:var(--color-muted)]">{t("agentLinks.form.brandHelp", { agent: agent?.name ?? "" })}</small>
              </span>
            </label>

            <div className="flex flex-col">
              <span className={AL_LBL}>{t("agentLinks.form.expiry")}</span>
              <p data-testid="trips-agent-link-form-expiry" className="min-h-11 rounded-lg border border-[color:var(--color-line)] bg-[color:var(--color-surface-2)] px-3 py-2.5 text-sm">
                {agent && expiryDays > 0 ? (
                  <>
                    <b>{D.date(expiryYmd(expiryDays))}</b> <span className="text-[color:var(--color-muted)]">{t("agentLinks.form.expiryDays", { days: expiryDays })}</span>
                  </>
                ) : (
                  t("agentLinks.form.noExpiry")
                )}
              </p>
              <small className="mt-1 text-[13px] text-[color:var(--color-muted)]">{t("agentLinks.form.expiryHelp")}</small>
            </div>
            <AlNote>
              <span>{t("agentLinks.form.payNote")}</span>
            </AlNote>
            {err?.field === "form" ? <AlError text={err.text} testid="trips-agent-link-form-error" /> : null}
            <div className="flex flex-wrap justify-end gap-2">
              <button type="button" className={AL_BTN} onClick={onClose}>
                {t("agentLinks.form.cancel")}
              </button>
              <button type="submit" data-testid="trips-agent-link-form-submit" disabled={busy || !agent} className={AL_BTN_PRIMARY}>
                {busy ? t("agentLinks.form.submitting") : t("agentLinks.form.submit")}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
