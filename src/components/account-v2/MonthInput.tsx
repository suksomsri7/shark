"use client";

// audit 1214 H-16 — ช่องเลือกเดือนแบบไทย (คู่กับ DateInput) — เดิม `<input type="month">` เปล่าแสดง "August 2026" ใน UI ไทย
//   แบบเดียวกับ DateInput: ไม่โฟกัส = ข้อความไทย "สิงหาคม 2026" · โฟกัส/คลิก = สลับเป็น type="month" แล้วเปิดตัวเลือกของเครื่อง
//   ค่าที่ส่งไปกับฟอร์มอยู่ใน hidden input (YYYY-MM) · data-testid อยู่ที่ช่องที่มองเห็น (ตั้งค่าแล้ว dispatch change ได้เหมือนเดิม)
import { useEffect, useRef, useState } from "react";
import { formatMonthTh } from "@/lib/ui/date";

export function MonthInput({
  name,
  value,
  defaultValue,
  onChange,
  required,
  disabled,
  id,
  testId,
  className = "input w-full min-w-0",
  style,
}: {
  name?: string;
  value?: string; // YYYY-MM (controlled)
  defaultValue?: string;
  onChange?: (ym: string) => void;
  required?: boolean;
  disabled?: boolean;
  id?: string;
  testId?: string;
  className?: string;
  style?: React.CSSProperties;
}) {
  const controlled = value !== undefined;
  const [internal, setInternal] = useState(defaultValue ?? "");
  const ym = controlled ? value! : internal;
  const [editing, setEditing] = useState(false);
  const ref = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!editing) return;
    const el = ref.current as (HTMLInputElement & { showPicker?: () => void }) | null;
    try {
      el?.showPicker?.();
    } catch {
      // ไม่มี user activation — ผู้ใช้กดไอคอนเองได้
    }
  }, [editing]);

  return (
    <span className="relative block w-full">
      {name && <input type="hidden" name={name} value={ym} data-testid={testId ? `${testId}-value` : undefined} />}
      <input
        key={editing ? "month" : "text"}
        autoFocus={editing}
        ref={ref}
        id={id}
        type={editing ? "month" : "text"}
        className={className}
        style={style}
        required={required}
        disabled={disabled}
        placeholder="เลือกเดือน"
        readOnly={!editing}
        value={editing ? ym : ym ? formatMonthTh(ym) : ""}
        onFocus={() => setEditing(true)}
        onBlur={() => setEditing(false)}
        onChange={(e) => {
          const v = e.target.value;
          if (!/^\d{4}-\d{2}$/.test(v) && v !== "") return;
          if (!controlled) setInternal(v);
          onChange?.(v);
        }}
        data-testid={testId}
      />
    </span>
  );
}

export default MonthInput;
