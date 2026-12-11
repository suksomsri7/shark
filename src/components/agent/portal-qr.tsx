// QR ของวอเชอร์ฉบับเอเจนซี่ (RUN TRIPS A2.2 รอบ b · ภาพ 04ช G1) — server component (ไม่ async · ไม่มี hook)
// วาดจากเมทริกซ์ของไลบรารี qrcode เดิมของแอปเป็น <path> เดียว (ไม่ใช้ dangerouslySetInnerHTML · ไม่โหลดอะไรจากภายนอก · F-AG9)
// ค่า = payload ที่บริการส่งมา (มีเฉพาะสถานะ VALID) · ผิดรูป/ยาวเกิน ⇒ ไม่วาด (null)
import QRCode from "qrcode";

export function PortalQr(p: { value: string; label: string }) {
  let size = 0;
  let d = "";
  try {
    const m = QRCode.create(p.value, { errorCorrectionLevel: "M" }).modules;
    size = m.size;
    const parts: string[] = [];
    for (let r = 0; r < size; r++)
      for (let c = 0; c < size; c++) if (m.get(r, c)) parts.push(`M${c + 2} ${r + 2}h1v1h-1z`);
    d = parts.join("");
  } catch {
    return null;
  }
  const box = size + 4; // ขอบเงียบ 2 โมดูลรอบด้าน
  return (
    <svg viewBox={`0 0 ${box} ${box}`} role="img" aria-label={p.label} shapeRendering="crispEdges">
      <rect width={box} height={box} fill="#fff" />
      <path d={d} fill="#000" />
    </svg>
  );
}
