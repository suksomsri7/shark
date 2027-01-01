// ที่เก็บเลขค้างของเมนู (บริสุทธิ์ · ข้อสอบ apps/mobile/qc/zone-stack-logic.mjs) — เลขผูกกับ "ผู้ใช้|ร้าน" (owner)
//   เปลี่ยน owner = ล้างทันที (เลขของร้านเก่าห้ามค้างข้ามร้าน) และคำตอบของ owner เก่าที่มาช้าถูกทิ้ง · โซนใหม่ของ owner เดิม = คงเลขไว้จนผลใหม่มา (ไม่กระพริบ/ไม่หายเมื่อโหลดพลาด)
export function badgeStore<T>(zero: T) {
  let value = zero;
  let owner = "";
  let seq = 0;
  const subs = new Set<() => void>();
  const set = (v: T) => {
    if (v === value) return;
    value = v;
    subs.forEach((f) => f());
  };
  return {
    get: () => value,
    subscribe(f: () => void) {
      subs.add(f);
      return () => void subs.delete(f);
    },
    enter(next: string) {
      seq++;
      const same = next === owner;
      owner = next;
      if (!same) set(zero);
    },
    /** เริ่มโหลด → ตัวรับผล (รอบใหม่กว่าเริ่มแล้ว หรือเปลี่ยน owner แล้ว = ไม่รับ) */
    begin() {
      const my = ++seq;
      return (v: T) => {
        if (my === seq) set(v);
      };
    },
  };
}
