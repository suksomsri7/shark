"use client";
// components/ticket-buy/TbPickForm.tsx — จอ ก ส่วนเลือกจำนวนตั๋วต่อประเภท + แถบล่าง (ภาพ 02 ก) · RUN TRIPS K1.3 b1
// 🔴 จอไม่คิดเลขเงิน: แถบล่างแสดง "จำนวนใบ" — ยอดรวมจากบริการแสดงหน้ายืนยัน (platform ไม่มีตัวคิดราคาของหน้าเลือก · หนี้ wo-notes)
// ฟอร์ม POST ไป server action (ถือที่) · ค่าที่ส่ง: e d s p nonce (+ from lang เพื่อพากลับ) · เพดานรวมตามค่าคงที่ของ platform (เซิร์ฟเวอร์ตรวจซ้ำ)
import { useMemo, useState, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { TB_CTA } from "./TbShell";
import { bahtShort, tbT, type TbLocale } from "./tb-i18n";

export type TbPickType = { ref: string; name: string; description: string | null; priceSatang: number; left: number };

function Submit({ label, disabled }: { label: string; disabled: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button data-testid="tb-submit" type="submit" disabled={disabled || pending} aria-busy={pending ? "true" : undefined} className={`${TB_CTA} lg:w-full`}>
      {label}
    </button>
  );
}

export function TbPickForm({ locale, types, hidden, when, maxQty, action, open, reach }: { locale: TbLocale; types: TbPickType[]; hidden: Record<string, string>; when: string; maxQty: number; action: (fd: FormData) => void | Promise<void>; open: boolean; reach?: ReactNode }) {
  const t = tbT(locale);
  const [qty, setQty] = useState<Record<string, number>>({});
  const total = useMemo(() => Object.values(qty).reduce((a, n) => a + n, 0), [qty]);
  const p = types.filter((x) => (qty[x.ref] ?? 0) > 0).map((x) => `${x.ref}:${qty[x.ref]}`).join(",");
  const bump = (ref: string, d: number, cap: number) => setQty((q) => ({ ...q, [ref]: Math.max(0, Math.min(cap, (q[ref] ?? 0) + d)) }));
  return (
    <form action={action} data-testid="tb-pick-form" className="flex flex-col gap-4">
      {Object.entries(hidden).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      <input type="hidden" name="p" value={p} />
      <section aria-label={t("pick.types")} className="flex flex-col divide-y rounded-2xl border bg-[color:var(--color-surface)]">
        {types.map((x) => {
          const n = qty[x.ref] ?? 0;
          const free = x.priceSatang <= 0;
          const cap = Math.min(x.left, n + (maxQty - total));
          const out = x.left <= 0;
          return (
            <div key={x.ref} data-testid="tb-type" data-ref={x.ref} data-left={x.left} data-free={free ? "true" : "false"} data-qty={n} className="flex items-center gap-3 px-4 py-3">
              <div className="min-w-0 flex-1">
                <div className="break-words text-base font-semibold">{x.name}</div>
                {x.description ? <div className="break-words text-sm text-[color:var(--color-muted)]">{x.description}</div> : null}
              </div>
              {free ? (
                <span data-testid="tb-type-contact" className="shrink-0 text-sm text-[color:var(--color-muted)]">
                  {t("pick.contact")}
                </span>
              ) : (
                <>
                  <span className="shrink-0 text-sm tabular-nums text-[color:var(--color-ink-soft)]">{bahtShort(x.priceSatang)}</span>
                  {out || !open ? (
                    <span data-testid="tb-type-out" className="w-[7.5rem] shrink-0 text-center text-sm font-medium text-[color:var(--color-muted)]">
                      {out ? t("pick.soldOutType") : "—"}
                    </span>
                  ) : (
                    <div className="flex shrink-0 items-center rounded-xl border">
                      <button data-testid="tb-type-minus" type="button" aria-label={t("pick.minus", { name: x.name })} disabled={n <= 0} onClick={() => bump(x.ref, -1, cap)} className="grid h-11 w-10 place-items-center text-lg disabled:opacity-30">
                        −
                      </button>
                      <span data-testid="tb-type-qty" aria-label={t("pick.qty", { name: x.name })} className="w-8 text-center text-base font-semibold tabular-nums">
                        {n}
                      </span>
                      <button data-testid="tb-type-plus" type="button" aria-label={t("pick.plus", { name: x.name })} disabled={n >= cap} onClick={() => bump(x.ref, 1, cap)} className="grid h-11 w-10 place-items-center text-lg disabled:opacity-30">
                        +
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          );
        })}
      </section>
      {types.some((x) => x.priceSatang <= 0) ? reach : null}
      <p className="text-sm text-[color:var(--color-muted)]">{t("pick.max", { n: maxQty })}</p>
      <div data-testid="tb-bar" data-count={total} data-book-bottombar className="fixed inset-x-0 bottom-0 z-10 border-t bg-[color:var(--color-surface)] px-4 py-3 shadow-[0_-4px_16px_rgba(0,0,0,0.06)] lg:static lg:rounded-2xl lg:border lg:shadow-none">
        <div className="mx-auto flex w-full max-w-[1120px] items-center gap-4 lg:flex-col lg:items-stretch">
          <div className="min-w-0 flex-1">
            <div data-testid="tb-bar-count" className="truncate text-base font-semibold">
              {total > 0 ? t("pick.barCount", { n: total, when }) : t("pick.barEmpty")}
            </div>
            <div className="text-xs text-[color:var(--color-muted)]">{t("pick.barNote")}</div>
          </div>
          <div className="w-36 shrink-0 lg:w-full">
            <Submit label={t("pick.submit")} disabled={total <= 0 || !open} />
          </div>
        </div>
      </div>
    </form>
  );
}
