// summary-head.ts — หัวสั้นของสรุปข้อเสนอ (บรรทัดแรก ≤ 200 ตัวอักษร)
//   สรุปของข้อเสนอมีเนื้อหาเต็มให้คนอนุมัติอ่าน — ที่อื่น (คำตอบถึงโมเดล · บันทึกการกระทำ · บทเรียน · จอทีมงาน) ใช้แค่หัวนี้
export const SUMMARY_HEAD_MAX = 200;

export function summaryHead(summary: string): string {
  const chars = [...(summary.trim().split("\n")[0] ?? "").trim()];
  return chars.length > SUMMARY_HEAD_MAX ? `${chars.slice(0, SUMMARY_HEAD_MAX - 1).join("")}…` : chars.join("");
}
