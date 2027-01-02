// campaign-coupon.ts — โค้ดคูปองของแคมเปญต้องเป็นคูปองที่มีอยู่จริง
//   ทำไม: ตัวส่งแทน `{voucher}` ในข้อความด้วยโค้ดนี้ตรง ๆ เมื่อไม่ได้แนบแบบ voucher ⇒ ค่าอิสระ ("evil.co/login") + `https://{voucher}` = ลิงก์ของคนอื่นถึงลูกค้า
//   ตัวเดียวใช้ทุกจุด: ตอนเสนอ (tools.ts) · ตอนลงมือ (ops/campaigns.ts) · บริการแคมเปญ ตอนบันทึกและตอนส่ง (marketing/campaigns.ts — ผ่าน facade)
import { ApiError, nothingWritten } from "@/lib/api/respond";
import { tenantDb } from "@/lib/core/db";
import { listSystems, systemForUnit, unitsForSystem } from "@/lib/modules/system";

/** ระบบคูปองที่ใช้กับระบบสมาชิกนี้: ที่ผูกสาขาเดียวกัน · ไม่ได้ผูกเลย = ทุกระบบคูปองของร้าน (กติกาเดียวกับ `resolveCouponSystemId`) */
async function couponSystemIds(tenantId: string, systemId: string): Promise<string[]> {
  const units = await unitsForSystem(tenantId, systemId);
  const linked = (await Promise.all(units.map((u) => systemForUnit(tenantId, u, "COUPON")))).flatMap((id) => id ?? []);
  const ids = linked.length > 0 ? linked : (await listSystems(tenantId, "COUPON")).map((s) => s.id);
  return [...new Set([...ids, systemId])];
}

/** คูปองที่ใช้โค้ดนี้ (โค้ดในฐานเป็นตัวใหญ่เสมอ — พิมพ์เล็กก็คือใบเดียวกัน) */
export async function couponsByCode(tenantId: string, systemId: string, code: string): Promise<{ id: string; code: string; perMemberCode: boolean }[]> {
  const ids = await couponSystemIds(tenantId, systemId);
  return (await Promise.all(ids.map((id) => tenantDb({ tenantId, systemId: id }).coupon.findMany({ where: { code: { in: [code, code.toUpperCase()] } }, select: { id: true, code: true, perMemberCode: true } })))).flat();
}

/**
 * โค้ดตามที่บันทึกในคูปองจริง · null = ไม่มีคูปองนี้ (คูปองที่ปิด/หมดอายุยังนับว่ามี)
 * 🔴 โค้ดเฉพาะคน (`perMemberCode`) = ไม่มี: ส่งทั้งกลุ่มแล้วคนแรกใช้สิทธิ์ของเจ้าของโค้ดไป · ตอบเหมือนโค้ดที่ไม่มีจริง (ไม่บอกว่ามีคนถือ)
 */
export async function knownCouponCode(tenantId: string, memberSystemId: string, code: string): Promise<string | null> {
  return (await couponsByCode(tenantId, memberSystemId, code)).find((c) => !c.perMemberCode)?.code ?? null;
}

/** ในโค้ดเหล่านี้ ตัวไหนเป็นโค้ดทั่วไปของร้าน (ที่เหลือ = เฉพาะคนหรือไม่รู้จัก) */
export async function publicCouponCodes(tenantId: string, memberSystemId: string, codes: readonly string[]): Promise<Set<string>> {
  const ids = await couponSystemIds(tenantId, memberSystemId);
  const wanted = [...new Set(codes.flatMap((c) => [c.trim(), c.trim().toUpperCase()]))];
  const rows = (await Promise.all(ids.map((id) => tenantDb({ tenantId, systemId: id }).coupon.findMany({ where: { code: { in: wanted }, perMemberCode: false }, select: { code: true } })))).flat();
  const shared = new Set(rows.map((r) => r.code));
  return new Set(codes.filter((c) => shared.has(c.trim()) || shared.has(c.trim().toUpperCase())));
}

export const UNKNOWN_COUPON_TH = "ไม่พบโค้ดคูปองนี้ในระบบคูปองของร้าน — ใช้โค้ดของคูปองที่มีอยู่แล้ว สร้างคูปองก่อน หรือเว้นช่องคูปองว่างไว้";

/** ข้อความปฏิเสธเมื่อโค้ดที่ส่งมาไม่มีจริง (ไม่ทวนค่า) · null = ผ่าน/ไม่ได้ส่ง/ล้างค่า */
export async function unknownCouponCode(tenantId: string, systemId: string, input: unknown): Promise<string | null> {
  const raw = (input as { couponCode?: unknown } | null)?.couponCode;
  const code = typeof raw === "string" ? raw.trim() : "";
  return code && !(await knownCouponCode(tenantId, systemId, code)) ? UNKNOWN_COUPON_TH : null;
}

export async function requireKnownCoupon(tenantId: string, systemId: string, input: unknown): Promise<void> {
  const bad = await unknownCouponCode(tenantId, systemId, input);
  if (bad) throw nothingWritten(new ApiError(422, "unprocessable", bad, "couponCode must be an existing coupon code of this shop."));
}
