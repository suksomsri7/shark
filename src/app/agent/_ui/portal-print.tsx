"use client";
// ปุ่มพิมพ์ / บันทึก PDF ของวอเชอร์ (RUN TRIPS A2.2 รอบ b · G1 G3 G7) — ใช้กล่องพิมพ์ของเบราว์เซอร์ (@media print ซ่อนหัวจอ/แถบเครื่องมือ)
// ปิดด้วย attribute disabled เมื่อวอเชอร์ยังใช้ไม่ได้ (OC-U2)
export function PrintButton(p: { label: string; disabled: boolean }) {
  return (
    <button className="btn" type="button" disabled={p.disabled} aria-disabled={p.disabled ? "true" : undefined} onClick={() => window.print()}>
      {p.label}
    </button>
  );
}
