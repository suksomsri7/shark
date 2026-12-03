"use client";

import { useActionState, useState } from "react";
import { HrMonthField } from "./date-fields"; // HR VIS-5e · B ◂ D11 · L7: texts from hr.payadj (th = old literal) via the `text` prop
import { requestAdjustmentAction, type AdjustState } from "./payroll-actions";

// ยื่นรายการเพิ่ม/หักเข้างวดเงินเดือน (OT · คอมมิชชั่น · โบนัส · เบี้ยเลี้ยง · หักเงิน · เบิกล่วงหน้า)
// OT: ใส่ชั่วโมงแล้วระบบคิดเงินให้จากอัตราของคนนั้น (เงินเดือน ÷30 ÷8 ×1.5 หรืออัตราที่ร้านตั้ง)
// ยื่นแล้วสถานะ = รออนุมัติเสมอ (คนยื่น ≠ คนอนุมัติ)
/** HR VIS-5e · B ◂ {x} filled here */
const fill = (s: string, v?: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (m, k: string) => (v && k in v ? String(v[k]) : m)); // HR VIS-5e · B ◂
const KINDS = ["OT", "COMMISSION", "BONUS", "ALLOWANCE", "DEDUCTION", "ADVANCE"] as const; // HR VIS-5e · B ◂ label = hr.payadj.f_<kind> · hint = hr.payadj.h_<kind>

export default function PayAdjustForm({
  text, // HR VIS-5e · B ◂
  systemId,
  employees,
  defaultPeriod,
}: {
  text: Record<string, string>; // HR VIS-5e · B ◂
  systemId: string;
  employees: { id: string; name: string }[];
  defaultPeriod: string;
}) {
  const [state, formAction, pending] = useActionState<AdjustState, FormData>(
    async (prev, formData) => requestAdjustmentAction(systemId, prev, formData),
    { status: "idle" },
  );
  const [kind, setKind] = useState("OT");
  const t = (k: string, v?: Record<string, string | number>) => fill(text[k] ?? k, v); // HR VIS-5e · B ◂
  const muted = "text-[color:var(--color-muted)]";
  const isOt = kind === "OT";

  if (employees.length === 0) {
    return <p className={`text-xs ${muted}`}>{t("needEmployees")}</p>; // HR VIS-5e · B ◂
  }

  return (
    <form action={formAction} className="flex flex-wrap items-end gap-2">
      <label className={`flex flex-col gap-1 text-xs ${muted}`}>
        {t("employee")}{/* HR VIS-5e · B ◂ */}
        <select name="employeeId" required className="input min-h-[44px]">
          {employees.map((e) => (
            <option key={e.id} value={e.id}>
              {e.name}
            </option>
          ))}
        </select>
      </label>
      <label className={`flex flex-col gap-1 text-xs ${muted}`}>
        {t("period")}{/* HR VIS-5e · B ◂ D11: HrMonthField, same name + ISO value */}
        <HrMonthField name="periodKey" required defaultValue={defaultPeriod} label={t("period")} />
      </label>
      <label className={`flex flex-col gap-1 text-xs ${muted}`}>
        {t("item")}{/* HR VIS-5e · B ◂ */}
        <select name="kind" value={kind} onChange={(e) => setKind(e.target.value)} className="input min-h-[44px]">
          {KINDS.map((k) => (
            <option key={k} value={k}>
              {t(`f_${k}`)} {/* HR VIS-5e · B ◂ */}
            </option>
          ))}
        </select>
      </label>
      {isOt ? (
        <label className={`flex flex-col gap-1 text-xs ${muted}`}>
          {t("otHours")}{/* HR VIS-5e · B ◂ */}
          {/* HF-HR-0 ▸ รอบ 5b (H4): step any — เบราว์เซอร์ไม่บล็อกค่าที่ server รับจากผู้ดูเงินเดือน (เช่น 1.3) · กติกาจริงอยู่ฝั่ง server ที่เดียว ◂ */}
          <input name="hours" type="number" step="any" min="0" max="744" inputMode="decimal" placeholder={t("hoursPh")} className="input min-h-[44px] w-24" />{/* HR VIS-5e · B ◂ */}
          <span className="text-[11px]">{t("hoursStep")}</span>
        </label>
      ) : (
        <label className={`flex flex-col gap-1 text-xs ${muted}`}>
          {t("amount")}{/* HR VIS-5e · B ◂ */}
          <input name="amountBaht" inputMode="decimal" placeholder={t("amountPh")} className="input min-h-[44px] w-28" />
        </label>
      )}
      <label className={`flex flex-1 flex-col gap-1 text-xs ${muted}`}>
        {t("note")}{/* HR VIS-5e · B ◂ */}
        <input name="note" placeholder={t("notePh")} className="input min-h-[44px] min-w-0" />
      </label>
      <button type="submit" disabled={pending} className="btn btn-ghost min-h-[44px] text-sm disabled:opacity-50">
        {pending ? t("submitting") : t("submit")}{/* HR VIS-5e · B ◂ */}
      </button>
      <p className={`w-full text-xs ${muted}`}>{(KINDS as readonly string[]).includes(kind) ? t(`h_${kind}`) : null}{/* HR VIS-5e · B ◂ */}</p>
      {state.status === "error" && (
        <p className="w-full text-sm text-[color:var(--color-danger)]">{state.message}</p>
      )}
      {state.status === "ok" && <p className={`w-full text-sm ${muted}`}>{state.message}</p>}
    </form>
  );
}
