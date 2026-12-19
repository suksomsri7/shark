// เครื่องหมายของบรรทัดใบแจ้งยอด (RUN TRIPS A2.3 รอบ b2 · Q-7 · รอบแก้ผู้ตรวจ M1) — บริสุทธิ์ · ไม่คำนวณเงิน
// รับข้อความที่จัดรูปแล้ว (num2 ของค่าจากบริการ) + ค่าเดิม (เทียบกับ 0 เท่านั้น) แล้ว "เลือกสัญลักษณ์" นำหน้า:
//   บรรทัดหัก (ded: คอมฯ · VAT คอมฯ · รับชำระระหว่างงวด — บริการเก็บเป็นค่าบวกแล้วลบในสูตร): ค่า > 0 ⇒ "−" · ค่า < 0 (ยอดบวกเพิ่ม เช่นกลับรายการ) ⇒ "+" · 0 ⇒ ไม่มีเครื่องหมาย
//   บรรทัดอื่น/รายการผูกใบ: ตามเครื่องหมายของค่า (ลบ ⇒ "−" U+2212 · บวก/0 ⇒ ไม่มีเครื่องหมาย)
// ค่าสัมบูรณ์ = ตัดเครื่องหมายลบ ("−" ของ formatBaht หรือ "-") ของข้อความที่จัดรูปแล้ว (งานข้อความ ไม่ใช่เลขคณิต)
export const ST_MINUS = "−";
export function stSignText(formatted: string, v: number | null | undefined, ded: boolean): string {
  const neg = formatted.startsWith("-") || formatted.startsWith(ST_MINUS); // formatBaht ใช้ U+2212 นำหน้าค่าติดลบ
  const abs = neg ? formatted.slice(1) : formatted;
  if (typeof v !== "number" || v === 0) return abs;
  if (ded) return v > 0 ? `${ST_MINUS}${abs}` : `+${abs}`;
  return v < 0 ? `${ST_MINUS}${abs}` : abs;
}
