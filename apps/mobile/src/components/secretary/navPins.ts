// เลือกไอคอนของแถบล่างโทรศัพท์ (โครงจอใหม่ ชิ้น 2B) — บริสุทธิ์ (ข้อสอบ apps/mobile/qc/zone-stack-logic.mjs)
import type { NavTile } from "./navSystems";

/** 🔧 ที่เดียวที่กำหนดว่าปักอะไร: รหัสช่อง (NavTile.code) ตามลำดับซ้าย→ขวา — รออนุมัติ · ปฏิทิน · แชทลูกค้า */
export const PHONE_PINS: readonly string[] = ["APPROVALS", "CALENDAR", "CHAT"];

/** `bar` = `pins` (ตัวที่ปัก) + `open` (ระบบที่เปิดอยู่ ถ้าไม่ได้ปัก = ตัวท้าย) · `rest` = ที่เหลือทั้งหมด อยู่ในแผ่น ⋯ (ลำดับเดิม) · `dot` = มีเลขค้างในตัวที่ไม่เห็นบนแถบ
 *  `gap` = ช่องที่เว้นไว้ระหว่างรายการระบบยังไม่มา (ยังไม่รู้ว่าร้านเปิดแชทไหม — ไม่เอาตัวอื่นมาใส่แล้วสลับทีหลัง) */
export function splitPhoneNav(tiles: readonly NavTile[], activeKey: string | null, loaded = true): { bar: NavTile[]; pins: NavTile[]; gap: number; open: NavTile | null; rest: NavTile[]; dot: boolean } {
  const pins = PHONE_PINS.map((code) => tiles.find((x) => x.code === code)).filter((x): x is NavTile => !!x);
  // ร้านไม่เปิดแชท (รู้แล้ว) = เติมช่องถัดไปตามลำดับเดิม ให้แถบมีครบจำนวนเสมอ
  if (loaded) for (const x of tiles) if (pins.length < PHONE_PINS.length && !pins.includes(x) && x.code !== "SETTINGS") pins.push(x);
  const rest = tiles.filter((x) => !pins.includes(x));
  const open = rest.find((x) => x.key === activeKey) ?? null;
  return { bar: open ? [...pins, open] : pins, pins, gap: PHONE_PINS.length - pins.length, open, rest, dot: rest.some((x) => x !== open && x.badge > 0) };
}
