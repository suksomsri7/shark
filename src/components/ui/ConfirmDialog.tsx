"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal, useFormStatus } from "react-dom";

// กล่องยืนยันก่อนทำ action ที่ทำลาย/แตะเงิน (void, ปิดงวด, เช็คเอาท์, ลบ)
// ใช้แทนปุ่มเดิมใน server-action form — bottom-sheet บนมือถือ / dialog กลางจอ desktop
type Props = {
  triggerLabel?: React.ReactNode; // เนื้อหาปุ่มเดิม (ไม่ส่ง = ไม่มีปุ่ม · ใช้คู่กับ open/onOpenChange ที่ผู้เรียกคุมเอง)
  /** U6: โหมดควบคุมจากภายนอก — เมนู ⋯ ปิดตัวเองได้โดยกล่องยืนยันไม่หายตาม (กล่องไม่ได้ฝังในเมนู) */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  triggerClassName?: string; // สไตล์ปุ่มเดิม
  title: string; // "ยกเลิกเอกสารนี้?"
  detail?: string; // ผลที่ตามมา
  confirmLabel: string; // "ยืนยันยกเลิก"
  danger?: boolean;
  action: (formData: FormData) => void | Promise<void>;
  fields?: Record<string, string>; // hidden fields
  reasonField?: { name: string; label: string; required?: boolean };
  /** WO 9.1 — ให้ QC script หาปุ่มเปิด/แผ่นยืนยันเจอแน่นอน (ไม่ต้องเดาจากข้อความปุ่ม) */
  testId?: string;
  /** ข้อความปุ่มยกเลิก — ไม่ส่ง = «ยกเลิก» */ // HR VIS-5e · C ◂
  cancelLabel?: string; // HR VIS-5e · C ◂
};

function ConfirmButton({ label, danger }: { label: string; danger?: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="btn btn-primary text-sm disabled:opacity-50"
      style={danger ? { background: "var(--color-danger)" } : undefined}
    >
      {pending ? "กำลังทำรายการ…" : label}
    </button>
  );
}

export default function ConfirmDialog({
  triggerLabel,
  triggerClassName = "btn btn-ghost text-sm",
  title,
  detail,
  confirmLabel,
  danger,
  action,
  fields,
  reasonField,
  testId,
  cancelLabel = "ยกเลิก", // HR VIS-5e · C ◂
  ...props
}: Props) {
  const [innerOpen, setInnerOpen] = useState(false);
  const controlled = props.open !== undefined;
  const open = controlled ? !!props.open : innerOpen;
  const setOpen = (v: boolean) => {
    if (!controlled) setInnerOpen(v);
    props.onOpenChange?.(v);
    if (!v) setReasonErr(null);
  };
  // U5: ช่องเหตุผลบังคับ — ไม่พึ่งบับเบิลของเบราว์เซอร์ (ใน WebView แอปไม่ขึ้น = กดแล้วเงียบ) แสดงข้อความในกล่องเอง
  const [reasonErr, setReasonErr] = useState<string | null>(null);
  const reasonRef = useRef<HTMLInputElement>(null);
  // UR9: กล่องยืนยัน portal ไปที่ <body> (ไม่ติด stacking context ของแถบ sticky/เมนูที่มันถูกเรนเดอร์อยู่ข้างใน)
  //   + โฟกัสเริ่มต้น (ช่องเหตุผล หรือปุ่มยกเลิก) · Esc ปิด · Tab วนอยู่ในกล่อง · ปิดแล้วคืนโฟกัสให้ปุ่มที่เปิด
  const panelRef = useRef<HTMLDivElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const setOpenRef = useRef(setOpen);
  setOpenRef.current = setOpen;
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  useEffect(() => {
    if (!open || !mounted) return;
    const restoreTo = document.activeElement as HTMLElement | null;
    (reasonRef.current ?? cancelRef.current)?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        setOpenRef.current(false);
        return;
      }
      const el = panelRef.current;
      if (e.key !== "Tab" || !el) return;
      const f = [...el.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([type="hidden"]), textarea, select, a[href]')];
      if (f.length === 0) return;
      const first = f[0];
      const last = f[f.length - 1];
      if (!el.contains(document.activeElement)) {
        e.preventDefault();
        first.focus();
      } else if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("keydown", onKey, true);
      if (restoreTo && document.contains(restoreTo)) restoreTo.focus();
    };
  }, [open, mounted]);

  const dialog = (
    <div
      className="fixed inset-0 z-[80] flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-4"
      // คลิก/แตะในกล่อง (ที่ portal ออกไป) ห้ามไหลกลับไปถึงแถว/การ์ดที่เป็นเจ้าของใน React tree (เช่นแถวที่กดแล้วเปิดเอกสาร)
      onClick={(e) => {
        e.stopPropagation();
        if (e.target === e.currentTarget) setOpen(false);
      }}
      onKeyDown={(e) => e.stopPropagation()}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="w-full max-w-sm rounded-t-2xl bg-[color:var(--color-surface)] p-5 shadow-lg sm:rounded-2xl"
        // UR3: แผ่นล่างชิดขอบจอ — ในแอป ยกเนื้อหา/ปุ่มทั้งแผ่นขึ้นพ้นปุ่มลอย (data-fab-pad · globals.css) ไม่บีบปุ่ม/ช่องเหตุผล
        data-fab-pad=""
        data-testid={testId ? `${testId}-sheet` : undefined}
      >
        <h2 className="text-lg font-semibold">{title}</h2>
        {detail && <p className="mt-1 text-sm text-[color:var(--color-muted)]">{detail}</p>}
        <form
          action={action}
          noValidate
          className="mt-4 flex flex-col gap-3"
          onSubmit={(e) => {
            if (reasonField?.required && !String(new FormData(e.currentTarget).get(reasonField.name) ?? "").trim()) {
              e.preventDefault();
              setReasonErr(`กรุณากรอก${reasonField.label}`);
              reasonRef.current?.focus();
            }
          }}
        >
          {fields &&
            Object.entries(fields).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
          {reasonField && (
            <label className="flex flex-col gap-1 text-xs text-[color:var(--color-muted)]">
              {reasonField.label}
              <input
                ref={reasonRef}
                name={reasonField.name}
                required={reasonField.required}
                aria-invalid={reasonErr ? true : undefined}
                onChange={() => reasonErr && setReasonErr(null)}
                className="rounded-lg border px-3 py-2 text-sm outline-none focus:border-[color:var(--color-ink)]"
                data-testid={testId ? `${testId}-reason` : "confirm-reason"}
              />
              {reasonErr && (
                <span role="alert" className="text-xs" style={{ color: "var(--color-danger)" }} data-testid="confirm-reason-error">
                  {reasonErr}
                </span>
              )}
            </label>
          )}
          <div className="flex justify-end gap-2">
            <button ref={cancelRef} type="button" className="btn btn-ghost text-sm" onClick={() => setOpen(false)}>
              {cancelLabel /* HR VIS-5e · C ◂ */}
            </button>
            <ConfirmButton label={confirmLabel} danger={danger} />
          </div>
        </form>
      </div>
    </div>
  );

  return (
    <>
      {triggerLabel !== undefined && (
        <button type="button" className={triggerClassName} onClick={() => setOpen(true)} data-testid={testId ? `${testId}-trigger` : undefined}>
          {triggerLabel}
        </button>
      )}
      {open && mounted && createPortal(dialog, document.body)}
    </>
  );
}
