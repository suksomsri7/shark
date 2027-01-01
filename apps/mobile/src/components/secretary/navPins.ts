// เลือกไอคอนของแถบล่างโทรศัพท์ (โครงจอใหม่ ชิ้น 2B) — บริสุทธิ์ (ข้อสอบ apps/mobile/qc/zone-stack-logic.mjs)
import type { NavTile } from "./navSystems";

/** 🔧 ที่เดียวที่กำหนดว่าปักอะไร: รหัสช่อง (NavTile.code) ตามลำดับซ้าย→ขวา — รออนุมัติ · ปฏิทิน · แชทลูกค้า */
export const PHONE_PINS: readonly string[] = ["APPROVALS", "CALENDAR", "CHAT"];

/** `bar` = ตัวที่ปัก + ระบบที่เปิดอยู่ (ถ้าไม่ได้ปัก = ตัวท้าย) · `rest` = ที่เหลือทั้งหมด อยู่ในแผ่น ⋯ (ลำดับเดิม) · `dot` = มีเลขค้างในตัวที่ไม่เห็นบนแถบ */
export function splitPhoneNav(tiles: readonly NavTile[], activeKey: string | null): { bar: NavTile[]; rest: NavTile[]; dot: boolean } {
  const pins = PHONE_PINS.map((code) => tiles.find((x) => x.code === code)).filter((x): x is NavTile => !!x);
  // ร้านไม่เปิดแชท/ยังโหลดไม่เสร็จ = เติมช่องถัดไปตามลำดับเดิม ให้แถบมีครบจำนวนเสมอ
  for (const x of tiles) if (pins.length < PHONE_PINS.length && !pins.includes(x) && x.code !== "SETTINGS") pins.push(x);
  const rest = tiles.filter((x) => !pins.includes(x));
  const open = rest.find((x) => x.key === activeKey);
  return { bar: open ? [...pins, open] : pins, rest, dot: rest.some((x) => x !== open && x.badge > 0) };
}
