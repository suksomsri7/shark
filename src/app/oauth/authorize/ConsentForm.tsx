"use client";

// ฟอร์มความยินยอมของ /oauth/authorize — เลือกร้าน · ระบบที่ให้แอปเข้าถึง (B1) · อ่านอย่างเดียว · อนุญาต/ไม่อนุญาต
//   ส่งพารามิเตอร์คำขอเดิมทั้งชุดเป็น hidden — server action ตรวจซ้ำทั้งหมด (ค่าในฟอร์มไม่ถูกเชื่อ)
//   uid ซ่อน = บัญชีที่หน้านี้แสดง (A8 — server action เทียบกับ session ตอนกด)
//   เปลี่ยนร้าน ⇒ ขอรายการระบบของร้านนั้นจากเซิร์ฟเวอร์ (skillChoicesAction) · ยอดรวมเครื่องมือคำนวณสดจากตัวเลขของเซิร์ฟเวอร์
import { useActionState, useMemo, useState, useTransition } from "react";
import { decideAuthorizeAction, skillChoicesAction, type ConsentState } from "./actions";
import type { SkillChoices } from "@/lib/oauth/skill-choice";
import { HR_CONSENT_NOTICE } from "@/lib/modules/hr/api/consent"; // pure ไม่มี import ◂

export type ShopOption = { tenantId: string; name: string; disabledReason: string | null };

const SOFT_WARN_TOOLS = 150;
const muted = "text-xs text-[color:var(--color-muted)]";

export function ConsentForm({
  params,
  shops,
  defaultTenantId,
  readOnlyLocked,
  uid,
  clientName,
  initialChoices,
}: {
  params: Record<string, string>;
  shops: ShopOption[];
  defaultTenantId: string | null;
  readOnlyLocked: boolean;
  uid: string;
  clientName: string;
  initialChoices: SkillChoices | null;
}) {
  const [state, action, pending] = useActionState<ConsentState, FormData>(decideAuthorizeAction, { error: null });
  const usable = shops.filter((s) => !s.disabledReason);
  const [choices, setChoices] = useState<SkillChoices | null>(initialChoices);
  const [picked, setPicked] = useState<Set<string>>(new Set(initialChoices?.defaults ?? []));
  const [readOnly, setReadOnly] = useState(readOnlyLocked);
  const [loading, startLoading] = useTransition();

  const onShop = (tenantId: string) =>
    startLoading(async () => {
      const c = await skillChoicesAction(tenantId);
      setChoices(c);
      setPicked(new Set(c?.defaults ?? []));
    });

  const general = choices?.skills.filter((s) => !s.inAccountGroup && !s.inHrGroup) ?? [];
  const hr = choices?.skills.filter((s) => s.inHrGroup) ?? [];
  const accounting = choices?.skills.filter((s) => s.inAccountGroup) ?? [];
  // ยอดรวม: แกนกลาง + ระบบที่เลือก (รวมสกิลที่ติดมา เช่น account_* → account) — แต่ละเครื่องมืออยู่ในสกิลเดียว ⇒ บวกกันได้ตรง
  const totals = useMemo(() => {
    if (!choices) return { tools: 0 };
    const byId = new Map(choices.skills.map((s) => [s.id, s]));
    const eff = new Set<string>();
    for (const id of picked) {
      const s = byId.get(id);
      if (!s) continue;
      eff.add(id);
      for (const d of s.alsoLoads) if (byId.has(d)) eff.add(d);
    }
    let tools = readOnly ? choices.base.readTools : choices.base.tools;
    for (const id of eff) {
      const s = byId.get(id)!;
      tools += readOnly ? s.readTools : s.tools;
    }
    return { tools };
  }, [choices, picked, readOnly]);

  const toggle = (id: string, on: boolean) =>
    setPicked((prev) => {
      const n = new Set(prev);
      if (on) n.add(id);
      else n.delete(id);
      return n;
    });
  const accAll = accounting.length > 0 && accounting.every((s) => picked.has(s.id));
  const accSome = accounting.some((s) => picked.has(s.id));
  const toggleAcc = (on: boolean) =>
    setPicked((prev) => {
      const n = new Set(prev);
      for (const s of accounting) {
        if (on) n.add(s.id);
        else n.delete(s.id);
      }
      return n;
    });

  const row = (s: SkillChoices["skills"][number]) => (
    <label key={s.id} className="flex items-start gap-3 py-1 text-sm" data-testid="oauth-consent-skill">
      <input type="checkbox" name="skills" value={s.id} checked={picked.has(s.id)} onChange={(e) => toggle(s.id, e.target.checked)} className="mt-1" data-testid={`oauth-consent-skill-${s.id}`} />
      <span className="flex min-w-0 flex-col">
        <span className="font-medium">
          {s.label} <span className={muted}>· {readOnly ? s.readTools : s.tools} เครื่องมือ</span>
        </span>
        <span className={muted}>{s.desc}</span>
        {s.descEn && <span className={muted} lang="en">{s.descEn}</span>}
      </span>
    </label>
  );

  if (state.sessionChanged) {
    return (
      <div className="flex flex-col gap-3" data-testid="oauth-consent-session-changed">
        <p className="text-sm text-[color:var(--color-danger)]" role="alert">
          {state.error}
        </p>
        <button type="button" className="btn btn-primary min-h-[44px]" onClick={() => window.location.reload()}>
          โหลดหน้านี้ใหม่
        </button>
      </div>
    );
  }

  return (
    <form action={action} className="flex flex-col gap-5" data-testid="oauth-consent-form">
      {Object.entries(params).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      <input type="hidden" name="uid" value={uid} />
      <input type="hidden" name="skills_v" value="1" />
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-medium">เชื่อมกับร้านไหน</legend>
        {shops.map((s) => (
          <label key={s.tenantId} className={`flex items-start gap-3 rounded-lg border px-3 py-3 text-sm ${s.disabledReason ? "opacity-60" : ""}`} data-testid="oauth-consent-shop">
            <input
              type="radio"
              name="tenantId"
              value={s.tenantId}
              defaultChecked={s.tenantId === defaultTenantId && !s.disabledReason}
              disabled={!!s.disabledReason}
              required
              className="mt-1"
              onChange={(e) => e.target.checked && onShop(s.tenantId)}
            />
            <span className="flex flex-col">
              <span className="font-medium">{s.name}</span>
              {s.disabledReason && <span className={muted}>{s.disabledReason}</span>}
            </span>
          </label>
        ))}
      </fieldset>

      <fieldset className="flex flex-col gap-1" data-testid="oauth-consent-skills" aria-busy={loading}>
        <legend className="mb-1 text-sm font-medium">ให้แอปนี้เข้าถึงระบบไหนบ้าง</legend>
        <p className={muted}>เลือกเฉพาะระบบที่จะใช้กับแอปนี้ — ยิ่งน้อย ผู้ช่วยยิ่งเร็วและเลือกเครื่องมือถูก · รายการพื้นฐาน (ดูว่าร้านเปิดระบบอะไร · ค้นคลังความรู้ · แจ้งทีมเลขา) มีให้เสมอ</p>
        {loading && <p className={muted}>กำลังโหลดระบบของร้านนี้…</p>}
        {!loading && !choices && <p className={muted}>ยังเลือกระบบไม่ได้ — เลือกร้านที่คุณใช้ผู้ช่วยเลขาได้ก่อน</p>}
        {!loading && choices && (
          <>
            {general.map(row)}
            {accounting.length > 0 && (
              <div className="mt-1 rounded-lg border px-3 py-2" data-testid="oauth-consent-skill-group-account">
                <label className="flex items-start gap-3 text-sm">
                  <input
                    type="checkbox"
                    checked={accAll}
                    ref={(el) => {
                      if (el) el.indeterminate = accSome && !accAll;
                    }}
                    onChange={(e) => toggleAcc(e.target.checked)}
                    className="mt-1"
                    data-testid="oauth-consent-skill-account-all"
                  />
                  <span className="flex flex-col">
                    <span className="font-medium">
                      บัญชี (ทุกหมวด) <span className={muted}>· {accounting.reduce((n, s) => n + (readOnly ? s.readTools : s.tools), 0)} เครื่องมือ</span>
                    </span>
                    <span className={muted}>สมุดบัญชีมีเครื่องมือมาก — เลือกเฉพาะหมวดที่ใช้จะดีกว่า</span>
                  </span>
                </label>
                <details className="mt-1 pl-7" open={accSome}>
                  <summary className={`${muted} cursor-pointer`}>เลือกทีละหมวด</summary>
                  {accounting.map(row)}
                </details>
              </div>
            )}
            {hr.length > 0 && (
              // HRAPI-SYNC ▸ งานบุคคล: ไม่ติ๊กไว้ให้ · บอกว่าแอปอ่านอะไรได้ และข้อมูลออกไปที่ไหน ◂
              <div className="mt-1 rounded-lg border border-[color:var(--color-danger)] px-3 py-2" data-testid="oauth-consent-skill-group-hr">
                <p className="text-sm font-medium">งานบุคคล — เลือกเองทีละข้อ</p>
                <p className={muted}>{HR_CONSENT_NOTICE.th.replace("{app}", clientName)}</p>
                <p className={muted} lang="en">{HR_CONSENT_NOTICE.en.replace("{app}", clientName)}</p>
                <div className="mt-1">{hr.map(row)}</div>
              </div>
            )}
            <p className="mt-2 text-sm" data-testid="oauth-consent-total">
              รวม <span className="font-semibold" data-testid="oauth-consent-total-tools">{totals.tools}</span> เครื่องมือ
            </p>
            {totals.tools > SOFT_WARN_TOOLS && (
              <p className="text-sm text-[color:var(--color-danger)]" data-testid="oauth-consent-too-many">
                เลือกหลายระบบ ผู้ช่วยอาจทำงานช้าลงหรือเลือกเครื่องมือผิด
              </p>
            )}
          </>
        )}
      </fieldset>

      <label className="flex items-start gap-3 text-sm">
        <input type="checkbox" name="readOnly" value="1" checked={readOnly} disabled={readOnlyLocked} onChange={(e) => setReadOnly(e.target.checked)} className="mt-1" data-testid="oauth-consent-readonly" />
        <span className="flex flex-col">
          <span className="font-medium">อ่านอย่างเดียว</span>
          <span className={muted}>{readOnlyLocked ? "แอปนี้ขอสิทธิ์อ่านอย่างเดียว" : "ติ๊กถ้าไม่ต้องการให้แอปนี้เสนอการเปลี่ยนแปลงใด ๆ — ดูข้อมูลได้อย่างเดียว (ยังแจ้งปัญหากับทีมเลขาได้)"}</span>
        </span>
      </label>
      {readOnlyLocked && <input type="hidden" name="readOnly" value="1" />}
      {state.error && (
        <p className="text-sm text-[color:var(--color-danger)]" role="alert" data-testid="oauth-consent-error">
          {state.error}
        </p>
      )}
      <p className="rounded-lg border border-[color:var(--color-danger)] px-3 py-2 text-sm" data-testid="oauth-consent-only-if-you">
        กด อนุญาต เฉพาะเมื่อคุณเพิ่งกดเชื่อมจากแอป “{clientName}” ด้วยตัวเองเมื่อสักครู่ — ถ้ามีคนส่งลิงก์นี้มาให้ หรือคุณไม่ได้เริ่มเชื่อมเอง ให้กด ไม่อนุญาต
      </p>
      <div className="flex flex-col gap-2 sm:flex-row-reverse">
        <button type="submit" name="decision" value="allow" className="btn btn-primary min-h-[44px] flex-1" disabled={pending || loading || usable.length === 0 || !choices} data-testid="oauth-consent-allow">
          อนุญาต
        </button>
        <button type="submit" name="decision" value="deny" formNoValidate className="btn btn-ghost min-h-[44px] flex-1" disabled={pending} data-testid="oauth-consent-deny">
          ไม่อนุญาต
        </button>
      </div>
    </form>
  );
}
