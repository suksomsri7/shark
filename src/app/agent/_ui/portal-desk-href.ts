// ตัวช่วยบริสุทธิ์ของหน้าสรุปจอใหญ่ (RUN TRIPS A2.3 รอบ b1) — ใช้ได้ทั้ง server/client (ไม่มี "use client" · ไม่มี hook)
export type DeskQuery = { s: string; q: string | null; from: string | null; to: string | null };

/** URL ของหน้าสรุปพร้อมตัวกรองตาราง (ไม่ใส่ค่าเริ่ม) · #tbl = เลื่อนไปที่ตาราง */
export function deskHref(shop: string, x: { period?: string; s?: string | null; q?: string | null; from?: string | null; to?: string | null; c?: string | null; rng?: boolean }): string {
  const u = new URLSearchParams();
  if (x.period === "YEAR") u.set("period", "YEAR");
  if (x.s && x.s !== "ALL") u.set("s", x.s);
  if (x.q) u.set("q", x.q);
  if (x.from) u.set("from", x.from);
  if (x.to) u.set("to", x.to);
  if (x.c) u.set("c", x.c);
  if (x.rng) u.set("rng", "1");
  const s = u.toString();
  return `/agent/${shop}${s ? `?${s}` : ""}#tbl`;
}
