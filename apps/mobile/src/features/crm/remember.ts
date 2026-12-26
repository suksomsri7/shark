// สิ่งที่ผู้ใช้เลือกไว้ในรอบใช้งานนี้ (ของฉัน/ทั้งทีม · คน/บริษัท · ขั้นที่เปิดอยู่) — สลับแท็บ = จอถูกถอด แต่ตัวเลือกต้องอยู่
//   ในหน่วยความจำเท่านั้น · คีย์ = คน+ร้าน+ระบบ+เรื่อง · ล้วน ไม่แตะ React
const kept = new Map<string, unknown>();
export type Memo<V> = { get(): V | null; set(v: V): void };
export const memo = <V,>(who: string, systemId: string, what: string): Memo<V> => {
  const k = `${who}/${systemId}/${what}`;
  return { get: () => (kept.get(k) as V | undefined) ?? null, set: (v) => void kept.set(k, v) };
};
