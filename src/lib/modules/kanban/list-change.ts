// list-change.ts — "เพิ่ม/เอาออก" บนชุดผู้รับผิดชอบและชุดป้ายของการ์ด (K3b) · บริสุทธิ์

/** ส่วนต่างที่ผู้เรียกขอ (K3b) — ใช้กับ "ชุดล่าสุดหลังได้ล็อก" ไม่ใช่ชุดที่ผู้เรียกเคยเห็น · ไม่มีอะไรเปลี่ยน = คืนชุดเดิม (อ้างอิงเดียวกัน) */
export type ListChange = { add?: readonly string[]; remove?: readonly string[] };
export function applyListChange(now: string[], c: ListChange): string[] {
  const remove = new Set(c.remove ?? []);
  const kept = now.filter((x) => !remove.has(x));
  const fresh = [...new Set(c.add ?? [])].filter((x) => !kept.includes(x));
  return kept.length === now.length && fresh.length === 0 ? now : [...kept, ...fresh];
}
