import Link from "next/link";
import type { ChecklistResult } from "@/lib/modules/account/dashboard-home";

// เช็กลิสต์เริ่มต้น 5 ขั้น (BLUEPRINT §0.3 ข้อ 2) — โผล่เฉพาะยังไม่ครบ (หรือถูกบังคับด้วย ?checklist=1
// สำหรับถ่ายภาพ QC — ดู forceChecklist ใน dashboard-home.ts) · server component ล้วน
export function DashChecklist({ checklist, helpHref }: { checklist: ChecklistResult; helpHref?: string }) {
  return (
    <div className="card flex flex-col gap-3" data-testid="dash-checklist">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-medium">เริ่มต้นใช้งานบัญชี</h2>
        {/* WO 9.4 §0.3 ข้อ 9 — ลิงก์ไปคู่มือเริ่มต้นเต็มหน้า (F) */}
        {helpHref && (
          <Link href={helpHref} className="text-xs text-[color:var(--color-muted)] hover:underline" data-testid="dash-checklist-help-link">
            อ่านคู่มือเต็ม →
          </Link>
        )}
      </div>
      <ol className="flex flex-col gap-2">
        {checklist.steps.map((s, i) => (
          <li key={s.key}>
            {/* UR8: ขั้นที่ผู้ใช้เปิดหน้าปลายทางไม่ได้ (href ว่างจาก server) = แสดงสถานะอย่างเดียว ไม่เป็นลิงก์ */}
            {(() => {
              const props = {
                "data-testid": `checklist-step-${s.key}`,
                "data-done": s.done ? "1" : "0",
                className: "flex items-center gap-3 rounded-lg border px-3 py-2 text-sm hover:bg-[color:var(--color-surface-2)]",
              };
              const content = (
                <>
              <span
                aria-hidden
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs"
                style={
                  s.done
                    ? { background: "var(--color-ink)", color: "var(--color-surface)" }
                    : { border: "1px solid var(--color-line)", color: "var(--color-muted)" }
                }
              >
                {s.done ? "✓" : i + 1}
              </span>
              <span className={s.done ? "text-[color:var(--color-muted)] line-through" : undefined}>{s.label}</span>
                </>
              );
              return s.href ? (
                <Link href={s.href} {...props}>
                  {content}
                </Link>
              ) : (
                <div {...props}>{content}</div>
              );
            })()}
          </li>
        ))}
      </ol>
    </div>
  );
}

export default DashChecklist;
