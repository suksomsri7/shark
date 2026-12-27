// ข้อความของ CRM ชุด C5 ส่วน ข (ช่องใหม่ของคำสั่ง C2b) — th/en · ผสมเข้า strings.ts
export const th4 = {
  // ── สิทธิ์ ──
  restoreAsk: "เก็บเข้าคลังแล้ว ให้ผู้จัดการกู้คืนถ้าต้องการใช้อีก",
  cannotLines: "คุณยังไม่มีสิทธิ์แก้รายการสินค้า ให้ผู้จัดการเปิดสิทธิ์ก่อน",
};
export const en4: Record<keyof typeof th4, string> = {
  restoreAsk: "This is archived. Ask your manager to restore it if you need it again.",
  cannotLines: "You do not have permission to edit items. Ask your manager.",
};
