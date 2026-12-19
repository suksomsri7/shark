// ─────────────────────────────────────────────────────────────
// platform/client-ip.ts — ทางเข้าร่วมของตัวอ่าน IP ในรูปมาตรฐานของด่านอัตรา (RUN TRIPS K1.3 a2 r1 · M-2)
// ตัวทำงานจริงมีตัวเดียว = `canonicalClientIp` / `clientIpFromHeaders` ใน trips-public-core (ทัวร์ใช้อยู่ · ผลเดิมทุกบิต)
//   ส่งออกซ้ำที่นี่ให้ชั้นหน้าเว็บตั๋ว (ticket-buy ห้าม import ไฟล์ trips-* ตรง) และจอ b1 — ไม่ย้ายตัวจริง เพราะ trips-public-core ต้องเป็น pure ไม่มี import ค่า (W1.1 S-3)
//   IPv4 ⇒ รูปจุด · IPv4-mapped ⇒ IPv4 · IPv6 ⇒ ยุบเป็น /64 (`…::/64`) · รับรูป `…::/64` ที่ตัวเองคืนกลับได้ค่าเดิม · อื่น ⇒ null
// ─────────────────────────────────────────────────────────────
export { BOOK_IP_HEADERS as CLIENT_IP_HEADERS, canonicalClientIp, clientIpFromHeaders, isLoopbackClientIp } from "./trips-public-core";
