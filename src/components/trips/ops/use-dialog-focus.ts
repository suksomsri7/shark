"use client";
// TRIPS T1.5 รอบ b ▸ โฟกัสของกล่องโต้ตอบ/แผ่นล่าง (role=dialog) — มติผู้คุม รอบ 7 ข้อ 10 (ยังไม่มีตัวกลางในกิ่งนี้ ⇒ ตัวเล็กของจอใบนี้)
//   open = true/ชื่อชนิดของแผ่น (เปลี่ยนชนิด ⇒ ย้ายโฟกัสเข้าเนื้อหาใหม่) · เปิด ⇒ โฟกัสย้ายเข้า (ช่องแรกที่กดได้ · ไม่มี ⇒ ตัวกล่อง) · Tab วนในกล่อง · Esc ปิด (เว้นระหว่างส่ง) · ปิด ⇒ โฟกัสคืนตัวที่เปิด (ถ้ายังอยู่ในหน้า)
import { useEffect, useRef, type RefObject } from "react";

const FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function useDialogFocus(ref: RefObject<HTMLElement | null>, open: boolean | string | null, onClose: () => void, busy = false): void {
  const closeRef = useRef(onClose);
  const busyRef = useRef(busy);
  useEffect(() => {
    closeRef.current = onClose;
    busyRef.current = busy;
  });
  useEffect(() => {
    if (!open) return;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const box = ref.current;
    if (box && !box.contains(document.activeElement)) {
      const first = box.querySelector<HTMLElement>(FOCUSABLE);
      (first ?? box).focus({ preventScroll: true });
    }
    const onKey = (e: KeyboardEvent) => {
      const el = ref.current;
      if (!el) return;
      if (e.key === "Escape") {
        if (busyRef.current) return;
        e.preventDefault();
        e.stopPropagation();
        closeRef.current();
        return;
      }
      if (e.key !== "Tab") return;
      const items = [...el.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((x) => x.offsetParent !== null || x === document.activeElement);
      if (!items.length) {
        e.preventDefault();
        el.focus({ preventScroll: true });
        return;
      }
      const a = items[0] as HTMLElement;
      const z = items[items.length - 1] as HTMLElement;
      if (!el.contains(document.activeElement)) {
        e.preventDefault();
        a.focus();
      } else if (e.shiftKey && document.activeElement === a) {
        e.preventDefault();
        z.focus();
      } else if (!e.shiftKey && document.activeElement === z) {
        e.preventDefault();
        a.focus();
      }
    };
    document.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("keydown", onKey, true);
      if (opener && opener.isConnected) opener.focus({ preventScroll: true });
    };
  }, [open, ref]);
}
