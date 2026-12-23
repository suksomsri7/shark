// ─────────────────────────────────────────────────────────────
// trips/supplier-sale.ts — ธงขายสินค้าของผู้ให้บริการต่อช่องทาง · RUN TRIPS S1.2 a2a · ระดับเต็ม (เงิน/ที่นั่ง)
// ใบ ledger/trips-briefs/S1.2-current.md §2.1 §2.4 · มติ Q1 (ธงเป็น object ที่ลงทะเบียน ไม่ใช่ boolean)
//
// 🔴 ธง = "ตัว object" ที่ supplierSaleGrant ของกระบวนการนี้ออกให้เท่านั้น (WeakMap แบบเดียวกับ SEALED ใน booking.ts) — ค่าที่มาจากคำขอ
//    (JSON · ฟอร์ม · spread · structuredClone · true) เป็นคนละตัว ⇒ ไม่ใช่ธง · ชื่อช่องไม่อยู่บนตัวธง (แก้/อ่านจากธงไม่ได้)
// 🔴 ผู้ออกธงต้องเป็นโค้ดเซิร์ฟเวอร์ของช่องทางนั้นหลังตรวจสิทธิ์แล้ว · รอบ a2a ยังไม่มีผู้เรียกใน src/ ⇒ ทุกช่องทางยังขายไม่ได้ (ข้อสอบ F-2)
// 🔴 ไม่ส่งออกทาง trips/index.ts · trips/public.ts
// ─────────────────────────────────────────────────────────────

export type SupplierSaleChannel = "WEB" | "COUNTER";
const ACTOR_OF: Readonly<Record<SupplierSaleChannel, string>> = { WEB: "PUBLIC", COUNTER: "STAFF" };
const GRANTS = new WeakMap<object, SupplierSaleChannel>();

/** ออกธงของช่องทาง (หน้าฝังใช้ WEB) — ช่องอื่น ⇒ throw */
export function supplierSaleGrant(channel: SupplierSaleChannel): object {
  if (channel !== "WEB" && channel !== "COUNTER") throw new Error("[trips/supplier-sale] ออกธงได้เฉพาะ WEB และ COUNTER");
  const grant = Object.freeze({});
  GRANTS.set(grant, channel);
  return grant;
}
/** ธงจริง + ช่องทางและผู้กระทำตรงคู่ (WEB = ลูกค้า · COUNTER = พนักงาน) — อื่นทั้งหมด false (ไม่ throw) */
export function supplierSaleAllows(grant: unknown, ctx: { channel: string; actor: { kind: string } }): boolean {
  if (typeof grant !== "object" || grant === null) return false;
  const channel = GRANTS.get(grant);
  return channel !== undefined && ctx.channel === channel && ctx.actor.kind === ACTOR_OF[channel];
}
