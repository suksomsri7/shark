// pii-view.ts — ปิดเบอร์/อีเมลในคำสรุปของข้อเสนอ สำหรับคนที่เห็นใบแต่ยืนยันงานนั้นไม่ได้ (ย้ายจาก secretary/inbox.ts `maskFull` · H2-R2 M4)
import { crmApi } from "@/lib/modules/crm";

/** ปิดทั้งข้อความ (ตัวปิดล้ม = ปิดแบบหยาบไว้ก่อน) — ฉบับเต็ม ไม่ตัด */
export function maskPiiLines(raw: unknown): string {
  // MOBILE-CARDS 22 ธ.ค. ▸ ปิดทีละบรรทัด: รูปแบบเบอร์โทรนับช่องว่าง (รวมขึ้นบรรทัดใหม่) เป็นตัวคั่น — ปิดทั้งก้อนกินข้ามบรรทัดของการ์ดหลายบรรทัดได้ ◂
  return String(raw ?? "")
    .split("\n")
    .map((line) => {
      try {
        const m = crmApi.maskPiiDeep(line);
        return typeof m === "string" ? m : line;
      } catch {
        return line.replace(/\S+@\S+/g, "***").replace(/\+?\d[\d\s.-]{7,}\d/g, "***");
      }
    })
    .join("\n");
}

/** ข้อเสนอของ CRM/สมาชิกมีค่าติดต่อของลูกค้าในบรรทัดรายละเอียด (H2-R2 M4) ⇒ คนที่ยืนยันงานนี้ไม่ได้ ได้ฉบับปิด (คำสรุป + ค่าใน payload) */
export function maskedForNonConfirmer<T extends { kind: string; summary: string; payload: unknown }>(row: T): T {
  if (!/^(crm|member)\./.test(row.kind)) return row;
  return { ...row, summary: maskPiiLines(row.summary), payload: crmApi.maskPiiDeep(row.payload) };
}
