"use client";
// TRIPS T1.9b ▸ ขั้น 1 ประเภทกิจการ (ภาพ 14ข-1 ก–ก5): การ์ด 4 ใบ · กดการ์ด = applySetupTypeAction (เจ้าของเท่านั้น) · CONFIRM_REQUIRED ⇒ กล่องยืนยัน (P1)
//   ขั้น 2 ใช้แถวการ์ดเดียวกันแบบลิงก์ ?step=1&pick=<KEY> (X-14) — มติรอบ 8 V3: pick แค่เลื่อน/โฟกัสการ์ด ไม่เรียก action
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import type { SetupVM } from "@/lib/modules/trips/onboarding-core";
import type { SetupLabels } from "@/lib/modules/trips/onboarding-labels";
import { applySetupTypeAction } from "@/lib/modules/trips/onboarding-actions";
import { BTN, BTN_PRIMARY, ErrorLine } from "./ProductsScreenParts";
import { NAV_PRIMARY, Notice, SetupNav, useSetupErrText, withTimeout, type SetupOut } from "./SetupParts";

export const SETUP_TYPES = ["DIVE_SHOP", "DAY_TOUR", "LIVEABOARD", "ATTRACTION"] as const;
type Change = { key: string; before: unknown; after: unknown };
type Labels = Record<string, SetupLabels>;
type ValueTextFn = (k: string, v: unknown, l?: SetupLabels) => ReactNode;
type RowLabelFn = (k: string, l?: SetupLabels) => string;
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

/** P1: กล่องยืนยันเปลี่ยนแม่แบบ — ทุกคีย์ที่ details.changes คืน (trips + agency) · ป้ายสั้น + ค่าเดิม → ค่าใหม่
 *  X5: แผ่นล่างของตัวเอง — ปุ่มยกเลิก/เปลี่ยนติดล่างแผ่น (ไม่มีปุ่ม "ปิด" เพิ่ม) · Esc = ยกเลิก · Tab วนในกล่อง · ปิดแล้วจอคืนโฟกัสการ์ดที่กด */
function ConfirmDialog({ changes, labels, hasProducts, busy, onCancel, onConfirm, valueText, rowLabel }: { changes: Change[]; labels: Labels; hasProducts: boolean; busy: boolean; onCancel: () => void; onConfirm: () => void; valueText: ValueTextFn; rowLabel: RowLabelFn }) {
  const t = useTranslations("trips");
  const box = useRef<HTMLDivElement>(null);
  const cancel = useRef(onCancel);
  const busyRef = useRef(busy);
  useEffect(() => {
    cancel.current = onCancel;
    busyRef.current = busy;
  }, [onCancel, busy]);
  useEffect(() => {
    const btns = () => Array.from(box.current?.querySelectorAll<HTMLElement>("button:not([disabled])") ?? []);
    btns()[0]?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busyRef.current) cancel.current();
      if (e.key !== "Tab") return;
      const list = btns();
      const i = list.indexOf(document.activeElement as HTMLElement);
      if (i === -1 || (e.shiftKey ? i === 0 : i === list.length - 1)) {
        e.preventDefault();
        list[e.shiftKey ? list.length - 1 : 0]?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);
  return (
    <div role="dialog" aria-modal="true" aria-label={t("setup.type.confirmTitle")} className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center sm:p-4">
      <div ref={box} data-testid="trips-setup-type-confirm" className="flex max-h-[92dvh] w-full max-w-xl flex-col overflow-hidden rounded-t-2xl bg-[color:var(--color-surface)] text-sm sm:rounded-2xl">
        <h2 className="shrink-0 border-b border-[color:var(--color-line)] px-5 py-3 text-base font-bold">{t("setup.type.confirmTitle")}</h2>
        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto overscroll-contain px-5 py-3">
          <dl className="flex min-w-0 flex-col">
            {changes.map((c) => (
              <div key={c.key} data-testid={`trips-setup-type-change-${c.key}`} className="grid min-w-0 grid-cols-1 gap-1 border-t border-[color:var(--color-line)] py-2 sm:grid-cols-[minmax(0,10rem)_minmax(0,1fr)_auto_minmax(0,1fr)] sm:gap-3">
                <dt className="font-medium">{rowLabel(c.key, labels[c.key])}</dt>
                <dd className="text-[color:var(--color-ink-soft)]">{valueText(c.key, c.before, labels[c.key])}</dd>
                <dd aria-hidden className="hidden sm:block">→</dd>
                <dd className="font-bold">
                  <span className="sm:hidden">→ </span>
                  {valueText(c.key, c.after, labels[c.key])}
                </dd>
              </div>
            ))}
          </dl>
          <p>{t("setup.type.confirm")}</p>
          {hasProducts ? <p>{t("setup.type.keepProduct")}</p> : null}
        </div>
        <div className="flex shrink-0 gap-2 border-t border-[color:var(--color-line)] px-5 py-3 sm:justify-end">
          <button type="button" className={`${BTN} flex-1 sm:flex-none`} onClick={onCancel} disabled={busy}>
            {t("common.cancel")}
          </button>
          <button type="button" className={`${BTN_PRIMARY} flex-1 sm:flex-none`} onClick={onConfirm} disabled={busy}>
            {t("setup.type.change")}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function SetupStepType({ vm, base, unitSlug, pick, defaults, valueText, rowLabel }: { vm: SetupVM; base: string; unitSlug: string; pick: string | null; defaults: ReactNode; valueText: ValueTextFn; rowLabel: RowLabelFn }) {
  const t = useTranslations("trips");
  const router = useRouter();
  const errText = useSetupErrText();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [ask, setAsk] = useState<{ key: string; changes: Change[]; labels: Labels } | null>(null);
  const opener = useRef<string | null>(null); // X5: การ์ดที่เปิดกล่องยืนยัน
  useEffect(() => {
    if (ask || !opener.current) return;
    document.querySelector<HTMLElement>(`[data-testid="trips-setup-type-${opener.current}"]`)?.focus();
    opener.current = null;
  }, [ask]);
  const current = vm.template?.key ?? null;
  const owner = vm.actor.can.applyType;
  const choose = async (k: string, confirm = false) => {
    if (busy || (k === current && !confirm)) return;
    setBusy(true);
    setErr(null);
    try {
      const r = (await withTimeout(applySetupTypeAction(unitSlug, { businessType: k, ...(confirm ? { confirmChange: true } : {}) }))) as SetupOut & { agency?: string };
      const d = (r.details ?? {}) as { changes?: unknown; labels?: Labels };
      if (r.ok) {
        setAsk(null);
        if (r.agency === "FAILED") setErr(errText({ ok: false, code: "BUSY" }));
        router.refresh();
      } else if (r.code === "CONFIRM_REQUIRED") {
        opener.current = k;
        setAsk({ key: k, changes: Array.isArray(d.changes) ? (d.changes as Change[]) : [], labels: d.labels ?? {} });
      } else setErr(errText(r));
    } catch {
      setErr(errText({ ok: false, code: "NET" }));
    } finally {
      setBusy(false);
    }
  };
  // มติรอบ 8 V3 (แทน X-14 เดิม): ?pick= มาจากการ์ดของขั้น 2 ⇒ เลื่อนไปและโฟกัสการ์ดนั้นเท่านั้น — ไม่เขียนอะไรจากการเปิดลิงก์ (ตั้งแม่แบบเมื่อผู้ใช้กดเอง)
  useEffect(() => {
    if (!pick || !(SETUP_TYPES as readonly string[]).includes(pick)) return;
    const el = document.querySelector<HTMLElement>(`[data-testid="trips-setup-type-${pick}"]`);
    el?.scrollIntoView({ block: "center" });
    el?.focus();
  }, [pick]);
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
      {ask ? <ConfirmDialog changes={ask.changes} labels={ask.labels} hasProducts={vm.productCount > 0} busy={busy} onCancel={() => setAsk(null)} onConfirm={() => void choose(ask.key, true)} valueText={valueText} rowLabel={rowLabel} /> : null}
    </div>
  );
}
