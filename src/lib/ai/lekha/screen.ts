// screen.ts — ที่อยู่จอที่เก็บได้โดยไม่มีรหัส เบอร์ หรือชื่อ (ใช้ในเรื่องแจ้งปัญหา W09 และแถวงาน W06)

/** ที่อยู่จอ → รูปแบบจอ: ส่วนที่มีตัวเลข/ยาว/ไม่ใช่อักษรอังกฤษ = [id] · ชื่อพารามิเตอร์คงไว้ · ชื่อกลุ่มจอ "(app)" ตัดออก */
export function screenPattern(route: string | null | undefined): string | null {
  if (typeof route !== "string") return null;
  const out = route
    .slice(0, 200)
    .split("?")[0]!
    .split("/")
    .filter((s) => s && !/^\(.*\)$/.test(s))
    .map((s) => (/^\[[A-Za-z_.]+\]$/.test(s) ? s : /^[A-Za-z_-]{1,24}$/.test(s) ? s : "[id]"))
    .join("/");
  return out || null;
}

/** รหัสชนิดระบบ (KANBAN · CRM …) — รูปอื่น (อาจเป็นชื่อที่คนตั้ง) = null */
export function systemCode(v: unknown): string | null {
  return typeof v === "string" && /^[A-Za-z_]{2,30}$/.test(v) ? v.toUpperCase() : null;
}
