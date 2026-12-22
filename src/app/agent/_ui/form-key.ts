// คีย์ฟอร์มของพอร์ทัลเอเจนซี่ (กันกดซ้ำ · บริการใช้หาแถวเดิม) — ฝั่งลูกข่าย · RUN TRIPS A2.4
const KEY_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
/** คีย์ฟอร์ม 22 ตัว (กันกดซ้ำ) — สุ่มใหม่หลังสร้างสำเร็จ */
export function newFormKey(): string {
  const b = new Uint8Array(22);
  crypto.getRandomValues(b);
  return Array.from(b, (x) => KEY_CHARS[x & 63]).join("");
}
