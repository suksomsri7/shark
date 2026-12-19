"use client";

// PrintLivePreview.tsx — ACC T6.6 (เลน 2): ตัวเลือกตัวอย่างใบพิมพ์สด — เลือกเอกสาร/แม่แบบ/ภาษา แล้วหน้าตั้งค่าเรนเดอร์ใบพิมพ์ใหม่ทันที
//   (เว็บตั้ง X-Frame-Options: DENY ⇒ ไม่ใช้ iframe · เปลี่ยนค่า = เปลี่ยน query ?pvDoc&pvTpl&pvLang แล้ว server เรนเดอร์ PrintDocument ตัวเดียวกับหน้าพิมพ์ — ไม่บันทึกอะไร)
import { useRouter, useSearchParams } from "next/navigation";
import { useTransition } from "react";

export function PrintLivePreview({ docs, templates, docId, template, language }: { docs: { id: string; label: string }[]; templates: { code: string; label: string }[]; docId: string; template: string; language: string }) {
  const router = useRouter();
  const sp = useSearchParams();
  const [pending, start] = useTransition();
  if (!docs.length) return <div className="text-xs text-neutral-600" data-testid="t6-live-preview-empty">ยังไม่มีเอกสารให้แสดงตัวอย่าง — สร้างเอกสารสักใบก่อน</div>;
  const set = (k: string, v: string) => {
    const q = new URLSearchParams(sp?.toString() ?? "");
    q.set("s", "templates");
    q.set(k, v);
    q.delete("msg");
    q.delete("err");
    start(() => router.replace(`?${q.toString()}#templates`, { scroll: false }));
  };
  return (
    <div className="flex flex-wrap items-center gap-2 text-xs" data-testid="t6-live-preview" data-pending={pending ? "1" : "0"}>
      <span className="font-medium">ตัวอย่างสด</span>
      <select value={docId} onChange={(e) => set("pvDoc", e.target.value)} className="rounded border px-2 py-1" data-testid="t6-live-doc">
        {docs.map((d) => (
          <option key={d.id} value={d.id}>
            {d.label}
          </option>
        ))}
      </select>
      <select value={template} onChange={(e) => set("pvTpl", e.target.value)} className="rounded border px-2 py-1" data-testid="t6-live-template">
        {templates.map((t) => (
          <option key={t.code} value={t.code}>
            {t.label}
          </option>
        ))}
      </select>
      <select value={language} onChange={(e) => set("pvLang", e.target.value)} className="rounded border px-2 py-1" data-testid="t6-live-language">
        <option value="TH">ไทย</option>
        <option value="EN">อังกฤษ</option>
      </select>
      {pending && <span className="text-neutral-500">กำลังโหลด…</span>}
    </div>
  );
}
