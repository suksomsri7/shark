"use client";

// U5/G5 — ข้อความผิดพลาดบนหัวหน้าเอกสาร (`?err=`): เลื่อนให้เห็นเสมอ (มือถือ: เมนู/ปุ่มอยู่ล่าง ข้อความอยู่บนสุดแล้วคนไม่เห็น)
//   + เมื่อสาเหตุคือ "มีการรับชำระค้างอยู่" ให้ลิงก์ไปขั้นยกเลิกรายการชำระโดยตรง
import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";

export function DocFlashErr({ err, payVoidAnchors }: { err: string; payVoidAnchors?: string[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const pathname = usePathname() ?? "";
  useEffect(() => {
    ref.current?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [err]);
  const needsPaymentVoid = err.includes("รับชำระค้างอยู่");
  return (
    <div ref={ref} role="alert" className="rounded-lg border px-3 py-2 text-sm text-[color:var(--color-danger)]" style={{ borderColor: "var(--color-danger)" }} data-testid="doc-err">
      <div>{err}</div>
      {needsPaymentVoid && payVoidAnchors && (
        <a
          // หลังยกเลิกไม่สำเร็จ หน้ากลับมาที่แท็บแรก (ไม่มีส่วนการชำระ) ⇒ พาไปแท็บ "การชำระ" + เลื่อนถึงปุ่มยกเลิกรายการชำระ
          href={`${pathname}?tab=payments#${payVoidAnchors[0]}`}
          className="mt-1 inline-block underline"
          data-testid="doc-err-go-pay-void"
          onClick={(e) => {
            const el = payVoidAnchors.map((a) => document.getElementById(a)).find(Boolean);
            if (el) {
              e.preventDefault();
              el.scrollIntoView({ block: "center", behavior: "smooth" });
            }
          }}
        >
          ไปยกเลิกรายการชำระ ›
        </a>
      )}
    </div>
  );
}
