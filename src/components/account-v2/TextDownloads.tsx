"use client";

// ACC T6.13 · T6.10 ▸ ปุ่มดาวน์โหลดไฟล์ข้อความที่สร้างฝั่งเซิร์ฟเวอร์แล้ว (CSV ต่อแผ่น · ไฟล์รายการโอน) — ไม่มีการส่งออกไปที่ใด
//   CSV ประกอบด้วย csvRow กลาง (กัน CSV injection) + BOM ให้ Excel ไทยอ่านได้
import { csvRow } from "@/lib/core/csv";

export type CsvSheet = { id: string; title: string; filename: string; preamble: string[]; headers: string[]; rows: (string | number)[][] };

function save(content: string, filename: string, type: string) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function CsvSheetButtons({ sheets, testId }: { sheets: CsvSheet[]; testId: string }) {
  return (
    <div className="flex flex-wrap gap-2 print:hidden" data-testid={testId}>
      {sheets.map((s) => (
        <button
          key={s.id}
          type="button"
          className="btn btn-ghost text-sm"
          data-testid={`${testId}-${s.id}`}
          onClick={() => {
            const lines = [...s.preamble.map((p) => csvRow([p])), csvRow(s.headers), ...s.rows.map((r) => csvRow(r))];
            save(`﻿${lines.join("\r\n")}\r\n`, s.filename, "text/csv;charset=utf-8");
          }}
        >
          ดาวน์โหลด {s.title} (CSV)
        </button>
      ))}
    </div>
  );
}

/** เนื้อไฟล์มาครบแล้ว (รวม BOM ถ้าแม่แบบกำหนด) — ไม่แปลงอะไรเพิ่ม */
export function TextFileButton({ content, filename, label, testId }: { content: string; filename: string; label: string; testId: string }) {
  return (
    <button type="button" className="btn btn-primary text-sm" data-testid={testId} onClick={() => save(content, filename, filename.endsWith(".csv") ? "text/csv;charset=utf-8" : "text/plain;charset=utf-8")}>
      {label}
    </button>
  );
}
