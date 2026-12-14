"use client";

// U5/G5 — ข้อความผิดพลาดบนหัวหน้าเอกสาร (`?err=`): เลื่อนให้เห็นเสมอ (มือถือ: เมนู/ปุ่มอยู่ล่าง ข้อความอยู่บนสุดแล้วคนไม่เห็น)
//   + เมื่อสาเหตุคือ "มีการรับชำระค้างอยู่" ให้ลิงก์ไปขั้นยกเลิกรายการชำระโดยตรง
import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";

/** UR6: ข้อความจาก service ที่แปลว่า "ยกเลิกเอกสารไม่ได้เพราะยังมีรายการชำระ" — ฝั่งรายรับ (service.ts) + ฝั่งรายจ่าย (expense.ts) */
export const PAYMENT_BLOCKS_VOID_RX = /มีการ(?:รับชำระ|จ่าย)ค้างอยู่/;

export function DocFlashErr({ err, payVoidAnchor }: { err: string; payVoidAnchor?: string | null }) {
  const ref = useRef<HTMLDivElement>(null);
  const pathname = usePathname() ?? "";
  useEffect(() => {
    ref.current?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [err]);
  const needsPaymentVoid = PAYMENT_BLOCKS_VOID_RX.test(err);
  return (
    <div ref={ref} role="alert" className="rounded-lg border px-3 py-2 text-sm text-[color:var(--color-danger)]" style={{ borderColor: "var(--color-danger)" }} data-testid="doc-err">
      <div>{err}</div>
      {/* UR6: ลิงก์แสดงเฉพาะเมื่อหน้านี้มีทางยกเลิกรายการชำระจริง (ผู้เรียกส่ง anchor ที่เรนเดอร์อยู่ — ชำระครบหรือบางส่วน) */}
      {needsPaymentVoid && payVoidAnchor && (
        <a
          // หลังยกเลิกไม่สำเร็จ หน้ากลับมาที่แท็บแรก (ไม่มีส่วนการชำระ) ⇒ พาไปแท็บ "การชำระ" + เลื่อนถึงปุ่มยกเลิกรายการชำระ
          href={`${pathname}?tab=payments#${payVoidAnchor}`}
          className="mt-1 inline-block underline"
          data-testid="doc-err-go-pay-void"
          onClick={(e) => {
            const el = document.getElementById(payVoidAnchor);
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
