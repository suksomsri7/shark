"use client";

// ขั้นของแผนบนการ์ดยืนยัน (หน้า "รออนุมัติจาก AI" · แผงแชทบนเว็บ) — ชื่องานและค่าทุกช่องมาจากเซิร์ฟเวอร์ (pending-view.ts `toPlanSteps`)
//   ข้อความที่ AI เขียนเองอยู่ท้ายสุดและบอกว่าเป็นของ AI (คนกดต้องไม่ตัดสินจากข้อความนั้น)
import type { PendingPlanStep } from "@/lib/ai/pending-view";

const muted = "text-[color:var(--color-muted)]";

export function PlanSteps({ steps, dangerLabel, sendLabel, importantLabel, aiSays }: { steps: PendingPlanStep[]; dangerLabel: string; /** ขั้นที่ส่งถึงลูกค้าจริง */ sendLabel: string; importantLabel: string; aiSays: (text: string) => string }) {
  return (
    <ol className="mt-3 flex flex-col gap-3 text-base">
      {steps.map((s, n) => (
        <li key={n} className="border-t pt-3" data-testid="ai-plan-step">
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 font-medium">
            <span className={`tabular-nums ${muted}`}>{n + 1}.</span>
            <span>{s.label}</span>
            {s.danger && (
              <span className="rounded-full border px-2 py-0.5 text-sm font-normal" style={{ borderColor: "var(--color-danger)", color: "var(--color-danger)" }} data-testid="ai-plan-step-danger">
                {s.confirmKind === "send" ? sendLabel : s.confirmKind === "important" ? importantLabel : dangerLabel}
              </span>
            )}
          </p>
          {s.details.length > 0 && (
            <dl className="mt-1 flex flex-col gap-1 pl-5">
              {s.details.map((d, i) => (
                <div key={i} className="flex flex-wrap gap-x-2">
                  <dt className={muted}>{d.label}</dt>
                  <dd className="min-w-0 whitespace-pre-wrap break-words">{d.value}</dd>
                </div>
              ))}
            </dl>
          )}
          {s.summary && <p className={`mt-1 whitespace-pre-wrap break-words pl-5 text-sm ${muted}`}>{aiSays(s.summary)}</p>}
        </li>
      ))}
    </ol>
  );
}
