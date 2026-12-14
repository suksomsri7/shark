"use client";

import { useRef, useState } from "react";
import { useFormStatus } from "react-dom";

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
  return (
    <>
      {triggerLabel !== undefined && (
        <button type="button" className={triggerClassName} onClick={() => setOpen(true)} data-testid={testId ? `${testId}-trigger` : undefined}>
          {triggerLabel}
        </button>
      )}
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-4"
          onClick={() => setOpen(false)}
        >
          <div
            className="w-full max-w-sm rounded-t-2xl bg-[color:var(--color-surface)] p-5 shadow-lg sm:rounded-2xl"
            onClick={(e) => e.stopPropagation()}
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
                <button type="button" className="btn btn-ghost text-sm" onClick={() => setOpen(false)}>
                  {cancelLabel /* HR VIS-5e · C ◂ */}
                </button>
                <ConfirmButton label={confirmLabel} danger={danger} />
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
