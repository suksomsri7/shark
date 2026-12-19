"use client";

// audit 1214 H-16 — ปุ่มเลือกไฟล์ภาษาไทย — `<input type="file">` เปล่าวาดปุ่มอังกฤษ "Choose File / No file chosen"
//   ตัว input จริงยังอยู่ (sr-only · name/accept/required เดิม) ⇒ ส่งกับฟอร์ม/ทดสอบด้วย setInputFiles ได้เหมือนเดิม
import { useState } from "react";

export function FileInputTh({
  name,
  accept,
  multiple,
  required,
  disabled,
  onChange,
  testId,
  label = "เลือกไฟล์",
  className,
}: {
  name?: string;
  accept?: string;
  multiple?: boolean;
  required?: boolean;
  disabled?: boolean;
  onChange?: (e: React.ChangeEvent<HTMLInputElement>) => void;
  testId?: string;
  label?: string;
  className?: string;
}) {
  const [picked, setPicked] = useState("");
  return (
    <label className={`flex min-w-0 cursor-pointer items-center gap-2 text-sm ${className ?? ""}`}>
      <span className="btn btn-ghost shrink-0 text-sm" aria-hidden>
        {label}
      </span>
      <span className="min-w-0 truncate text-[color:var(--color-muted)]" data-testid={testId ? `${testId}-name` : undefined}>
        {picked || "ยังไม่ได้เลือกไฟล์"}
      </span>
      <input
        type="file"
        name={name}
        accept={accept}
        multiple={multiple}
        required={required}
        disabled={disabled}
        className="sr-only"
        onChange={(e) => {
          const fs = e.target.files;
          setPicked(fs && fs.length > 0 ? (fs.length === 1 ? fs[0]!.name : `${fs.length} ไฟล์`) : "");
          onChange?.(e);
        }}
        data-testid={testId}
      />
    </label>
  );
}

export default FileInputTh;
