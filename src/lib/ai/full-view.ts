// full-view.ts — กติกา "ข้อเสนอนี้ต้องเปิดอ่านทั้งใบก่อนอนุมัติ" (MOBILE-CARDS 22 ธ.ค. 2026 · pure ไม่มี import)
//
// ตัดสินจาก **รูปของข้อความ** เท่านั้น (ไม่ผูกกับชนิดงาน/โมดูล — kind ใหม่ได้กติกาเดียวกันทันที):
//   มากกว่า FULL_VIEW_MAX_LINES บรรทัด หรือยาวกว่า FULL_VIEW_MAX_CHARS ตัวอักษร = แถวในกล่องงานเข้าของแอปแสดงไม่ครบแน่ ๆ
//   (แถวแสดง 2–3 บรรทัด · จอ 390 pt ได้ราว 45 ตัวอักษรไทยต่อบรรทัด)
// แอปมีกระจกของค่าเดียวกันที่ `apps/mobile/src/api/secretary.ts` (needsFullCard) — ต่างกันได้โดยไม่พัง: เซิร์ฟเวอร์ปฏิเสธด้วย
//   `needsFullView` แล้วแอปเปิดใบเต็มให้เอง
// 🔴 `seenFull` เป็นคำรับรองจากไคลเอนต์ พิสูจน์ไม่ได้ว่าคนอ่านจริง — สิ่งที่เซิร์ฟเวอร์กันได้คือ "ไม่ให้ไคลเอนต์ที่ไม่รู้จักกติกานี้อนุมัติ"
export const FULL_VIEW_MAX_LINES = 2;
export const FULL_VIEW_MAX_CHARS = 120;

export function summaryNeedsFullView(summary: unknown): boolean {
  const s = String(summary ?? "").trim();
  return s.length > FULL_VIEW_MAX_CHARS || s.split(/\r\n|\r|\n/).length > FULL_VIEW_MAX_LINES;
}
