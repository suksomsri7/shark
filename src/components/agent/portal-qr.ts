// QR ของแผงจ่ายพอร์ทัลเอเจนซี่ (RUN TRIPS A2.3 รอบ b2 · Q-12 · อยู่ใต้ components/agent เพราะ F-AG1 ห้าม src/app/agent import qrcode ตรง) — วาดฝั่งเซิร์ฟเวอร์จาก pay.payload ของบริการ (portalPay) ด้วยแพ็กเกจ qrcode เดิม
// 🔴 ไม่คิดยอด ไม่ประกอบ payload เอง: payload มาจากบริการทั้งก้อน · ค่าตั้งเดียวกับ QR อื่นของแอป (margin 1 · ECC M · SVG) · ผิดพลาด ⇒ null (จอแสดงกล่องแทน ไม่ throw)
import QRCode from "qrcode";

export async function qrSvgDataUrl(payload: string): Promise<string | null> {
  if (typeof payload !== "string" || payload.length === 0 || payload.length > 512) return null;
  try {
    const svg = await QRCode.toString(payload, { type: "svg", margin: 1, errorCorrectionLevel: "M" });
    return `data:image/svg+xml;base64,${Buffer.from(svg, "utf8").toString("base64")}`;
  } catch {
    return null;
  }
}
