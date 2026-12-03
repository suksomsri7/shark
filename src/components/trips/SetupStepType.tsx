"use client";
// TRIPS T1.9b ▸ ขั้น 1 ประเภทกิจการ (ภาพ 14ข-1 ก–ก5): การ์ด 4 ใบ · กดการ์ด = applySetupTypeAction (เจ้าของเท่านั้น) · CONFIRM_REQUIRED ⇒ กล่องยืนยัน (P1)
//   ขั้น 2 ใช้แถวการ์ดเดียวกันแบบลิงก์ ?step=1&pick=<KEY> (X-14) — ขั้น 2 ไม่เรียก action ของขั้นนี้เอง
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import type { SetupVM } from "@/lib/modules/trips/onboarding-core";
import { applySetupTypeAction } from "@/lib/modules/trips/onboarding-actions";
import { BTN, BTN_PRIMARY, Dialog, ErrorLine } from "./ProductsScreenParts";
import { NAV_PRIMARY, Notice, SetupNav, useSetupErrText, type SetupOut } from "./SetupParts";

export const SETUP_TYPES = ["DIVE_SHOP", "DAY_TOUR", "LIVEABOARD", "ATTRACTION"] as const;
type Change = { key: string; before: unknown; after: unknown };
const PILL = "inline-flex w-fit items-center rounded-md border px-2 py-0.5 text-sm";

/** แถวการ์ดประเภท — pick = ปุ่ม (เจ้าของ ขั้น 1) · read = อ่านอย่างเดียว (ก2) · link = ลิงก์ไปขั้น 1 (ขั้น 2 · X-14) */
export function TypeCards({ vm, base, mode, selected, busy, onPick, className = "" }: { vm: SetupVM; base: string; mode: "pick" | "read" | "link"; selected: string | null; busy?: boolean; onPick?: (k: string) => void; className?: string }) {
  const t = useTranslations("trips");
  return (
    <div className={`grid min-w-0 grid-cols-2 gap-3 lg:grid-cols-4 ${className}`}>
      {SETUP_TYPES.map((k) => {
        const on = selected === k;
        const conflict = k === "LIVEABOARD" && vm.hasTourSchedule && !on;
        const off = k === "ATTRACTION" || conflict;
        const attrs = { "data-testid": `trips-setup-type-${k}`, "data-selected": String(on), "data-disabled": String(off) };
        const cls = `flex min-w-0 flex-col items-start gap-1 rounded-2xl p-4 text-left ${on ? "border-2 border-[color:var(--color-ink)]" : "border border-[color:var(--color-line)]"} ${k === "ATTRACTION" ? "bg-[color:var(--color-surface-2)] text-[color:var(--color-muted)]" : "bg-[color:var(--color-surface)]"} ${mode === "read" ? "" : "enabled:hover:shadow-sm"}`;
        const body = (
          <>
            <span className="font-bold">{t(`setup.type.${k}.label`)}</span>
            <span className="text-sm text-[color:var(--color-ink-soft)]">{t(`setup.type.${k}.hint`)}</span>
            {conflict ? <span className="text-sm text-[color:var(--color-danger)]">{t("setup.type.conflict")}</span> : null}
            {on ? <span className={`${PILL} border-[color:var(--color-ink)] font-bold`}>{t("setup.type.selected")}</span> : null}
            {k === "ATTRACTION" ? <span className={`${PILL} border-[color:var(--color-line)]`}>{t("setup.type.soon")}</span> : null}
          </>
        );
        if (mode === "pick" && !off)
          return (
            <button key={k} type="button" {...attrs} aria-pressed={on} disabled={busy} onClick={() => onPick?.(k)} className={cls}>
              {body}
            </button>
          );
        if (mode === "link" && !off && !on)
          return (
            <a key={k} {...attrs} href={`${base}/setup?step=1&pick=${k}`} className={cls}>
              {body}
            </a>
          );
        return (
          <div key={k} {...attrs} className={cls}>
            {body}
          </div>
        );
      })}
    </div>
  );
}

/** P1: กล่องยืนยันเปลี่ยนแม่แบบ — ทุกคีย์ที่ details.changes คืน (trips + agency) · ป้ายสั้น + ค่าเดิม → ค่าใหม่ */
function ConfirmDialog({ changes, hasProducts, busy, onCancel, onConfirm, valueText, rowLabel }: { changes: Change[]; hasProducts: boolean; busy: boolean; onCancel: () => void; onConfirm: () => void; valueText: (k: string, v: unknown) => ReactNode; rowLabel: (k: string) => string }) {
  const t = useTranslations("trips");
  return (
    <Dialog title={t("setup.type.confirmTitle")} onClose={onCancel} closeLabel={t("common.close")} busy={busy}>
      <div data-testid="trips-setup-type-confirm" className="flex min-w-0 flex-col gap-3 text-sm">
        <dl className="flex min-w-0 flex-col">
          {changes.map((c) => (
            <div key={c.key} data-testid={`trips-setup-type-change-${c.key}`} className="grid min-w-0 grid-cols-1 gap-1 border-t border-[color:var(--color-line)] py-2 sm:grid-cols-[minmax(0,10rem)_minmax(0,1fr)_auto_minmax(0,1fr)] sm:gap-3">
              <dt className="font-medium">{rowLabel(c.key)}</dt>
              <dd className="text-[color:var(--color-ink-soft)]">{valueText(c.key, c.before)}</dd>
              <dd aria-hidden className="hidden sm:block">→</dd>
              <dd className="font-bold">
                <span className="sm:hidden">→ </span>
                {valueText(c.key, c.after)}
              </dd>
            </div>
          ))}
        </dl>
        <p>{t("setup.type.confirm")}</p>
        {hasProducts ? <p>{t("setup.type.keepProduct")}</p> : null}
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" className={BTN} onClick={onCancel} disabled={busy}>
            {t("common.cancel")}
          </button>
          <button type="button" className={BTN_PRIMARY} onClick={onConfirm} disabled={busy}>
            {t("setup.type.change")}
          </button>
        </div>
      </div>
    </Dialog>
  );
}

export default function SetupStepType({ vm, base, unitSlug, pick, defaults, valueText, rowLabel }: { vm: SetupVM; base: string; unitSlug: string; pick: string | null; defaults: ReactNode; valueText: (k: string, v: unknown) => ReactNode; rowLabel: (k: string) => string }) {
  const t = useTranslations("trips");
  const router = useRouter();
  const errText = useSetupErrText();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [ask, setAsk] = useState<{ key: string; changes: Change[] } | null>(null);
  const current = vm.template?.key ?? null;
  const owner = vm.actor.can.applyType;
  const choose = async (k: string, confirm = false) => {
    if (busy || (k === current && !confirm)) return;
    setBusy(true);
    setErr(null);
    try {
      const r = (await applySetupTypeAction(unitSlug, { businessType: k, ...(confirm ? { confirmChange: true } : {}) })) as SetupOut & { agency?: string };
      const d = (r.details ?? {}) as { changes?: unknown };
      if (r.ok) {
        setAsk(null);
        if (r.agency === "FAILED") setErr(errText({ ok: false, code: "BUSY" }));
        router.refresh();
      } else if (r.code === "CONFIRM_REQUIRED") setAsk({ key: k, changes: Array.isArray(d.changes) ? (d.changes as Change[]) : [] });
      else setErr(errText(r));
    } catch {
      setErr(errText({ ok: false, code: "BUSY" }));
    } finally {
      setBusy(false);
    }
  };
  // X-14: มาจากการ์ดของขั้น 2 (?pick=) ⇒ ทำงานเหมือนกดการ์ดครั้งเดียว (รวมกล่องยืนยัน) แล้วลบ pick ออกจาก URL
  const picked = useRef(false);
  useEffect(() => {
    if (picked.current || !pick || !owner || pick === current || !(SETUP_TYPES as readonly string[]).includes(pick)) return;
    picked.current = true;
    router.replace(`${base}/setup?step=1`, { scroll: false });
    void choose(pick);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <div className="flex min-w-0 flex-col gap-4">
      {!owner ? (
        <Notice testid="trips-setup-owner-only">
          <strong>{t("setup.type.ownerOnly")}</strong>
        </Notice>
      ) : null}
      <TypeCards vm={vm} base={base} mode={owner ? "pick" : "read"} selected={ask?.key ?? current} busy={busy} onPick={(k) => void choose(k)} />
      <ErrorLine text={err} />
      {defaults}
      <SetupNav>
        <a data-testid="trips-setup-next" href={`${base}/setup?step=2`} className={NAV_PRIMARY}>
          {t("setup.next.2")}
        </a>
      </SetupNav>
      {ask ? <ConfirmDialog changes={ask.changes} hasProducts={vm.productCount > 0} busy={busy} onCancel={() => setAsk(null)} onConfirm={() => void choose(ask.key, true)} valueText={valueText} rowLabel={rowLabel} /> : null}
    </div>
  );
}
