// H-06 (audit 1214 R2) — ค่า header Content-Disposition ที่ปลอดภัยกับชื่อไฟล์ไทย
// Header ของ fetch/undici ต้องเป็น ByteString (ทุกตัวอักษร ≤ 0xFF) ⇒ ใส่ชื่อไทยตรง ๆ ใน `filename="…"` = TypeError
//   "Cannot convert argument to a ByteString" → HTTP 500  แก้ตาม RFC 6266/5987: `filename` = ชื่อสำรอง ASCII
//   (เบราว์เซอร์เก่า) + `filename*=UTF-8''<percent-encoded>` = ชื่อจริง (เบราว์เซอร์ปัจจุบันใช้ตัวนี้)

/** ชื่อสำรอง ASCII: ตัวที่ไม่ใช่ A-Z a-z 0-9 . _ - เป็น "_" · คงนามสกุลไฟล์ · ไม่มีตัวอักษรเหลือ ⇒ `fallback` */
export function asciiFilename(name: string, fallback = "download"): string {
  const dot = name.lastIndexOf(".");
  const ext = dot > 0 ? name.slice(dot).replace(/[^A-Za-z0-9.]/g, "") : "";
  // แทนทีละตัว (ไม่ยุบ) — ชื่อ ASCII อยู่แล้วคงเดิมทุกตัว เช่น "QT-2026-0001.pdf"
  const stem = (dot > 0 ? name.slice(0, dot) : name).replace(/[^A-Za-z0-9._-]/g, "_").slice(0, 80);
  const fb = fallback.replace(/[^A-Za-z0-9._-]/g, "_") || "download";
  if (!/[A-Za-z0-9]/.test(stem)) return fb.includes(".") || !ext ? fb : `${fb}${ext}`;
  return `${stem}${ext}`;
}

/** RFC 5987 ext-value: encodeURIComponent + ตัวที่ encodeURIComponent ไม่แปลงแต่ attr-char ห้าม (' ( ) *) */
function rfc5987(v: string): string {
  return encodeURIComponent(v).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
}

/**
 * `attachment; filename="<ascii>"; filename*=UTF-8''<utf8>` — ทุกตัวอักษรเป็น ASCII เสมอ (ใช้เป็นค่า header ได้)
 * `fallback` = ชื่อ ASCII ที่ใช้เมื่อชื่อจริงไม่มีตัวอักษร ASCII เหลือเลย (เช่น "เทมเพลต-นำเข้าสินค้า.csv" → "import-template.csv")
 */
export function contentDisposition(
  filename: string,
  opts: { inline?: boolean; fallback?: string } = {},
): string {
  const name = String(filename ?? "").replace(/[\r\n"\\]/g, "").trim() || opts.fallback || "download";
  const ascii = asciiFilename(name, opts.fallback);
  return `${opts.inline ? "inline" : "attachment"}; filename="${ascii}"; filename*=UTF-8''${rfc5987(name)}`;
}
