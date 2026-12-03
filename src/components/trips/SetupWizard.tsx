"use client";
// TRIPS T1.9b ▸ กรอบตัวช่วยเปิดร้าน 4 ขั้น (ภาพ 14ข): หัว (ชิปหน่วย · ข้ามไปก่อน) · แถบ 4 ขั้น · การ์ดค่าเริ่มต้นจากแม่แบบ · token ของคำขอ (M-3)
//   ข้อมูลทั้งหมดมาจาก loadSetupVM (T1.9a) · เขียนผ่าน onboarding-actions เท่านั้น · ?step=1|2|3|4|done = ลิงก์ธรรมดา
import { useRef, useState, type ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";
import type { SetupVM } from "@/lib/modules/trips/onboarding-core";
import type { SetupLabels } from "@/lib/modules/trips/onboarding-labels";
import { CARD } from "./ProductsScreenParts";
import { LadderBoxes, Notice } from "./SetupParts";
import SetupStepType, { SETUP_TYPES } from "./SetupStepType";
import SetupStepProduct from "./SetupStepProduct";
import SetupStepPay from "./SetupStepPay";
import SetupStepLink from "./SetupStepLink";

export type ValueText = (key: string, value: unknown, labels?: SetupLabels) => ReactNode;
const rec = (v: unknown): Record<string, unknown> => (typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const APPLIED_KEYS = new Set(["trips.sell.holdMinutes", "trips.sell.cutoff", "trips.sell.minToDepart", "trips.cancel.ladder", "trips.pay.depositPct"]);
const hhmm = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

/** ค่าที่มีผล → ข้อความตามภาษาจอ (P2 P3 · ข้อความของแอป) · ป้ายช่องผู้เดินทาง/enum มาจากป้ายที่บริการส่งมา (V11 · R6 R8) */
function useValueText(vmLabels: Record<string, SetupLabels>, msgKinds: readonly string[]): ValueText {
  const t = useTranslations("trips");
  const locale = useLocale();
  return (key, v, labels) => {
    const r = rec(v);
    const lb = labels ?? vmLabels[key];
    switch (key) {
      case "trips.pax.childAgeBand":
        return t("setup.v.ageBand", { from: String(r.childFrom ?? "—"), to: String(r.childTo ?? "—") });
      case "trips.sell.holdMinutes":
        return typeof v === "number" ? t("applied.view.minutes", { n: v }) : "—";
      case "trips.sell.cutoff":
        if (typeof r.atMin !== "number" || typeof r.daysBefore !== "number") return "—";
        return r.daysBefore === 0 ? t("applied.view.cutoffSameDay", { hm: hhmm(r.atMin) }) : t("setup.v.cutoff", { hm: hhmm(r.atMin), days: r.daysBefore }); // X7: "18:00 · 1 วันก่อน" · en ICU
      case "trips.sell.minToDepart":
        return typeof r.minPax === "number" ? t("applied.view.minPax", { n: r.minPax }) : t("applied.view.noMin");
      case "trips.pay.depositPct":
        return v === 100 ? t("applied.view.full") : typeof v === "number" ? t("setup.v.pct", { n: String(v) }) : "—";
      case "trips.cancel.ladder":
        return <LadderBoxes value={v} />;
      case "trips.cancel.shopCancelOptions":
        return Array.isArray(r.options) ? r.options.map((o) => t(`settings.view.cancelOption.${String(o)}`)).join(" · ") : "—";
      case "trips.pax.fields": {
        const req = Object.entries(r).filter(([, x]) => x === "REQUIRED").map(([k]) => lb?.fields[k] ?? k);
        return `${t("settings.view.pax.REQUIRED")}: ${req.join(", ")}`;
      }
      case "trips.waiver.requiredFor":
        return typeof v === "string" ? t(`setup.v.waiver.${v}`) : "—";
      case "trips.tax.invoiceOnEachPayment":
        return v === true ? t("setup.v.receipt") : t("setup.v.off"); // มติรอบ 6 T4: ร้านเป็นประธาน · ไม่ใช้ป้ายทะเบียน
      case "trips.msg.enabled": {
        const n = msgKinds.filter((k) => r[k] === true).length; // มติรอบ 9 W3: นับเฉพาะชุดเดียวกับรายการทำต่อ
        return n ? t("setup.v.msgOn", { n }) : t("setup.defaults.msgOff");
      }
      case "trips.general.customerLocales":
        return Array.isArray(v) ? v.map((l) => (t.has(`setup.v.locale.${String(l)}`) ? t(`setup.v.locale.${String(l)}`) : (lb?.options[String(l)] ?? String(l)))).join(" · ") : "—";
      default: {
        if (v === null || v === undefined) return "—";
        if (typeof v === "boolean") return v ? t("setup.v.on") : t("setup.v.off"); // X5: คำทั้งคู่ ไม่ปน ✓
        if (typeof v === "string") return lb?.enums[v] ?? v;
        if (typeof v === "number") return String(v);
        if (Array.isArray(v) && v.every((x) => typeof x !== "object")) return v.join(", ");
        const text = typeof r[locale] === "string" ? r[locale] : r.th; // X5: แม่แบบข้อความ ⇒ ต้นข้อความ (ไม่ใช่ "…")
        return typeof text === "string" ? `${text.slice(0, 60).trim()}${text.length > 60 ? "…" : ""}` : t("setup.v.see");
      }
    }
  };
}
/** ป้ายแถวค่าตั้ง: 5 คีย์ใช้ป้ายของจอสินค้า (applied.keys) · 7 คีย์ใหม่ (setup.rows) · อื่น = ป้ายไทยของทะเบียน (กล่องยืนยัน P1) */
export function useRowLabel(vmLabels: Record<string, SetupLabels>): (key: string, labels?: SetupLabels) => string {
  const t = useTranslations("trips");
  return (key, labels) => {
    const k = key.replace(/\./g, "_");
    if (APPLIED_KEYS.has(key)) return t(`applied.keys.${k}`);
    if (t.has(`setup.rows.${k}`)) return t(`setup.rows.${k}`);
    return (labels ?? vmLabels[key])?.label ?? key;
  };
}

/** การ์ด "ระบบตั้งให้ … จากแม่แบบ" 12 แถว (P3) — อ่านอย่างเดียว ทุกแถวลิงก์ /trips/settings?section= · 390 พับได้ */
function SetupDefaultsCard({ vm, base, title, done, valueText }: { vm: SetupVM; base: string; title: string; done: boolean; valueText: ValueText }) {
  const t = useTranslations("trips");
  const label = useRowLabel(vm.labels);
  const [open, setOpen] = useState(false);
  if (!vm.defaults) return null;
  return (
    <section data-testid="trips-setup-defaults" className={CARD}>
      {/* X6: 390 = แถบพับบรรทัดเดียว (หัวการ์ด/กล่องกฎหมายอยู่ในส่วนที่พับ) · 1440 ขั้น 1 = 2 คอลัมน์ */}
      <div className={`${open ? "flex" : "hidden"} flex-wrap items-center justify-between gap-2 lg:flex`}>
        <h2 className="text-base font-bold">{title}</h2>
        <span className="rounded-md border border-[color:var(--color-line)] px-2 text-sm text-[color:var(--color-ink-soft)]">{t("setup.defaults.editable")}</span>
      </div>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex min-h-11 items-center justify-between text-sm font-bold lg:hidden">
        {t(done ? "setup.defaults.foldDone" : "setup.defaults.fold", { n: vm.defaults.length })} <span aria-hidden>{open ? "▴" : "▾"}</span>
      </button>
      <ul className={`${open ? "flex" : "hidden"} min-w-0 flex-col ${vm.current === 1 ? "lg:grid lg:grid-cols-2 lg:gap-x-6" : "lg:flex"}`}>
        {vm.defaults.map((d) => (
          <li key={d.key} className="border-t border-[color:var(--color-line)]">
            <a data-testid={`trips-setup-default-${d.key}`} data-differs={String(d.differs)} href={`${base}/settings?section=${d.section}`} className="grid min-h-11 min-w-0 grid-cols-[minmax(0,8rem)_minmax(0,1fr)] items-start gap-x-3 gap-y-1 py-2 text-sm sm:grid-cols-[minmax(0,9rem)_minmax(0,1fr)_auto]">
              <span className="text-[color:var(--color-ink-soft)]">{label(d.key)}</span>
              <span className="min-w-0 font-bold">
                {d.masked ? t("setup.defaults.hidden") : valueText(d.key, d.value)}
                {d.key === "trips.cancel.ladder" ? <span className="block pt-1 text-sm font-normal text-[color:var(--color-muted)]">{t("setup.defaults.ladderNote")}</span> : null}
              </span>
              <span className="col-start-2 flex items-center gap-1 whitespace-nowrap text-sm text-[color:var(--color-muted)] sm:col-start-auto">
                <span className="rounded-md border border-[color:var(--color-line)] px-2">{d.differs ? t("setup.defaults.differs") : t("setup.defaults.default")}</span> ›
              </span>
            </a>
          </li>
        ))}
      </ul>
      {vm.licenseNotice ? (
        <div className={open ? "" : "hidden lg:block"}>
          <Notice testid="trips-setup-license">
            <strong className="block">{t("setup.license.title")}</strong>
            {t("setup.license.body")}
          </Notice>
        </div>
      ) : null}
    </section>
  );
}

/** M-3: token ของคำขอสร้างสินค้า — ครั้งเดียวต่อหน่วยต่อฟอร์ม เก็บ sessionStorage (อ่านไม่ได้ ⇒ token ของฟอร์มนี้) · ล้างเมื่อสร้างครบ */
function newToken(): string {
  const abc = "abcdefghijklmnopqrstuvwxyz0123456789";
  return Array.from(crypto.getRandomValues(new Uint8Array(24)), (b) => abc[b % 36]).join("");
}
export type SetupToken = { get: () => string; clear: () => void };
function useSetupToken(unitId: string): SetupToken {
  const key = `trips-setup-token:${unitId}`;
  const mem = useRef<string | null>(null);
  const get = (): string => {
    try {
      const old = window.sessionStorage.getItem(key);
      if (old && /^[a-z0-9]{16,40}$/.test(old)) return old;
      const v = mem.current ?? newToken();
      window.sessionStorage.setItem(key, v);
      mem.current = v;
      return v;
    } catch {
      mem.current = mem.current ?? newToken();
      return mem.current;
    }
  };
  const clear = () => {
    mem.current = null;
    try {
      window.sessionStorage.removeItem(key);
    } catch {
      /* อ่าน/เขียนไม่ได้ — token อยู่ในหน่วยความจำของฟอร์มเท่านั้น */
    }
  };
  return { get, clear };
}

/** แถบ 4 ขั้น (P5): ✓ ทึบ = เสร็จ · ✓ จาง = ค่าเริ่มต้น/ทำบางส่วน · เส้นประ = รอขั้นก่อน · ปัจจุบัน = พื้นเทา ตัวหนา */
function SetupSteps({ vm, base }: { vm: SetupVM; base: string }) {
  const t = useTranslations("trips");
  const cur = vm.current === "done" ? 4 : vm.current;
  return (
    <nav aria-label={t("setup.title")} className="flex min-w-0 flex-col gap-1">
      {/* X6: 390 = วงต่อเส้น (ไม่มีกรอบ) · 1440 = แถบกรอบ 4 ช่อง */}
      <ol data-testid="trips-setup-steps" className="grid min-w-0 grid-cols-4 lg:overflow-hidden lg:rounded-xl lg:border lg:border-[color:var(--color-line)] lg:bg-[color:var(--color-surface)]">
        {vm.steps.map((s) => {
          const on = vm.current === s.key;
          const tick = s.state === "DONE" || s.state === "DEFAULTED" || s.state === "PARTIAL";
          const dot = s.state === "DONE" ? "bg-[color:var(--color-ink)] text-[color:var(--color-surface)]" : tick ? "bg-[color:var(--color-surface-2)] text-[color:var(--color-muted)]" : s.state === "BLOCKED" ? "border-2 border-dashed border-[color:var(--color-ink-soft)]" : on ? "border-2 border-[color:var(--color-ink)]" : "border border-[color:var(--color-line)] text-[color:var(--color-muted)]";
          return (
            <li key={s.key} data-testid={`trips-setup-step-${s.key}`} data-state={s.state} className={`relative min-w-0 ${on ? "font-bold lg:bg-[color:var(--color-surface-2)]" : ""}`}>
              {s.key !== 4 ? <span aria-hidden className="absolute left-1/2 top-1/2 h-px w-full bg-[color:var(--color-line)] lg:hidden" /> : null}
              <a href={`${base}/setup?step=${s.key}`} aria-label={t(`setup.step.${s.key}`)} aria-current={on ? "step" : undefined} className="flex min-h-12 min-w-0 items-center justify-center gap-2 px-2 text-sm lg:justify-start lg:px-4">
                <span aria-hidden className={`relative inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-sm ${dot} ${tick ? "" : "bg-[color:var(--color-surface)]"}`}>{tick ? "✓" : s.key}</span>
                <span className="hidden min-w-0 flex-col lg:flex">
                  {t(`setup.step.${s.key}`)}
                  {s.state === "DEFAULTED" ? <span className="text-sm font-normal text-[color:var(--color-muted)]">{t("setup.type.default")}</span> : null}
                </span>
              </a>
            </li>
          );
        })}
      </ol>
      <p className="text-sm font-bold lg:hidden">{`${t("setup.step.of", { n: cur })} · ${t(`setup.step.${cur}`)}`}</p>
    </nav>
  );
}

export default function SetupWizard({ vm, unitSlug, pick }: { vm: SetupVM; unitSlug: string; pick: string | null }) {
  const t = useTranslations("trips");
  const base = `/app/u/${unitSlug}/trips`;
  const valueText = useValueText(vm.labels, vm.msgKinds);
  const rowLabel = useRowLabel(vm.labels);
  const token = useSetupToken(vm.unit.id);
  const tk = vm.template?.key ?? "";
  const name = (SETUP_TYPES as readonly string[]).includes(tk) ? t(`setup.type.${tk}.label`) : (vm.template?.labelTh ?? t("setup.type.DIVE_SHOP.label"));
  // X7: หัวการ์ดกับแถบพับใช้กาลเดียวกันตามสถานะ — ยังไม่เลือกประเภท = "จะตั้งให้" · เลือกแล้ว = "ตั้งให้แล้ว"
  const chosen = vm.steps[0]?.state === "DONE";
  const defaults = <SetupDefaultsCard vm={vm} base={base} valueText={valueText} done={chosen} title={t(chosen ? "setup.defaults.title" : "setup.defaults.willSet", { name })} />;
  const step = vm.current;
  return (
    <div data-testid="trips-setup" data-step={String(step)} data-template={tk} className="flex min-w-0 flex-col gap-4">
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
        <span className="rounded-lg border border-[color:var(--color-line)] bg-[color:var(--color-surface)] px-3 py-1 text-sm">{t("setup.chip", { unit: vm.unit.name })}</span>
        <a data-testid="trips-setup-skip" href={`${base}/products`} className="text-sm underline">
          {t("setup.skip")}
        </a>
      </div>
      <SetupSteps vm={vm} base={base} />
      {step === 1 ? <SetupStepType vm={vm} base={base} unitSlug={unitSlug} pick={pick} defaults={defaults} valueText={valueText} rowLabel={rowLabel} /> : null}
      {step === 2 ? <SetupStepProduct vm={vm} base={base} unitSlug={unitSlug} defaults={defaults} token={token} /> : null}
      {step === 3 ? <SetupStepPay vm={vm} base={base} unitSlug={unitSlug} /> : null}
      {step === 4 || step === "done" ? <SetupStepLink vm={vm} base={base} unitSlug={unitSlug} /> : null}
    </div>
  );
}
