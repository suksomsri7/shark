"use client";

// ฟอร์มความยินยอมของ /oauth/authorize — เลือกร้าน · อ่านอย่างเดียว · อนุญาต/ไม่อนุญาต (ส่งพารามิเตอร์คำขอเดิมทั้งชุดเป็น hidden — server action ตรวจซ้ำ)
import { useActionState } from "react";
import { decideAuthorizeAction, type ConsentState } from "./actions";

export type ShopOption = { tenantId: string; name: string; disabledReason: string | null };

export function ConsentForm({
  params,
  shops,
  defaultTenantId,
  readOnlyLocked,
}: {
  params: Record<string, string>;
  shops: ShopOption[];
  defaultTenantId: string | null;
  readOnlyLocked: boolean;
}) {
  const [state, action, pending] = useActionState<ConsentState, FormData>(decideAuthorizeAction, { error: null });
  const usable = shops.filter((s) => !s.disabledReason);
  return (
    <form action={action} className="flex flex-col gap-5" data-testid="oauth-consent-form">
      {Object.entries(params).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-medium">เชื่อมกับร้านไหน</legend>
        {shops.map((s) => (
          <label key={s.tenantId} className={`flex items-start gap-3 rounded-lg border px-3 py-3 text-sm ${s.disabledReason ? "opacity-60" : ""}`} data-testid="oauth-consent-shop">
            <input type="radio" name="tenantId" value={s.tenantId} defaultChecked={s.tenantId === defaultTenantId && !s.disabledReason} disabled={!!s.disabledReason} required className="mt-1" />
            <span className="flex flex-col">
              <span className="font-medium">{s.name}</span>
              {s.disabledReason && <span className="text-xs text-[color:var(--color-muted)]">{s.disabledReason}</span>}
            </span>
          </label>
        ))}
      </fieldset>
      <label className="flex items-start gap-3 text-sm">
        <input type="checkbox" name="readOnly" value="1" defaultChecked={readOnlyLocked} disabled={readOnlyLocked} className="mt-1" data-testid="oauth-consent-readonly" />
        <span className="flex flex-col">
          <span className="font-medium">อ่านอย่างเดียว</span>
          <span className="text-xs text-[color:var(--color-muted)]">
            {readOnlyLocked ? "แอปนี้ขอสิทธิ์อ่านอย่างเดียว" : "ติ๊กถ้าไม่ต้องการให้แอปนี้เสนอการเปลี่ยนแปลงใด ๆ — ดูข้อมูลได้อย่างเดียว"}
          </span>
        </span>
      </label>
      {readOnlyLocked && <input type="hidden" name="readOnly" value="1" />}
      {state.error && (
        <p className="text-sm text-[color:var(--color-danger)]" role="alert" data-testid="oauth-consent-error">
          {state.error}
        </p>
      )}
      <div className="flex flex-col gap-2 sm:flex-row-reverse">
        <button type="submit" name="decision" value="allow" className="btn btn-primary min-h-[44px] flex-1" disabled={pending || usable.length === 0} data-testid="oauth-consent-allow">
          อนุญาต
        </button>
        <button type="submit" name="decision" value="deny" formNoValidate className="btn btn-ghost min-h-[44px] flex-1" disabled={pending} data-testid="oauth-consent-deny">
          ไม่อนุญาต
        </button>
      </div>
    </form>
  );
}
