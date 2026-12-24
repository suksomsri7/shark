// mask-url.ts — ที่อยู่ปลายทางที่มักมีรหัสลับฝังอยู่ (เว็บฮุค) → เหลือแค่โดเมน (native B2-R1)

/** `https://user:pass@host:443/path?key=…` → `https://host/…` · อ่านไม่ออก = ปิดทั้งก้อน */
export function urlHostOnly(url: unknown): string {
  try {
    const u = new URL(String(url));
    return u.hostname ? `${u.protocol}//${u.hostname}/…` : "(ปิดบัง)";
  } catch {
    return "(ปิดบัง)";
  }
}

/** ปิดบังทุกลิงก์ในข้อความ (ทั้งก้อนข้อมูล ซ้อนกี่ชั้นก็ได้) */
export function withoutLinks(value: unknown, label = "(ลิงก์ — เปิดดูในแอป)"): unknown {
  if (typeof value === "string") return value.replace(/https?:\/\/[^\s"'<>]+/gi, label);
  if (Array.isArray(value)) return value.map((v) => withoutLinks(v, label));
  if (typeof value !== "object" || value === null || value instanceof Date) return value;
  return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, withoutLinks(v, label)]));
}
