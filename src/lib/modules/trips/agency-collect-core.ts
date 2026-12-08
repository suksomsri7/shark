// ─────────────────────────────────────────────────────────────
// trips/agency-collect-core.ts — สองความหมายของ "การจองเอเจนซี่" · RUN TRIPS A1.5a3b r2 (m-4)
// 🔴 บริสุทธิ์: ไม่มี import · ไม่มี I/O
//  1) agentHoldsCustomerMoney — "เงินของลูกค้าอยู่ที่เอเจนซี่" = collectMode 'AGENT' เท่านั้น
//     ใช้กับตัวอ่านเงินของลูกค้า (ค้าง/งวด/ลิงก์ลูกค้า/NO_SHOW/ยอดสมุดเอเจนซี่บนการ์ดยกเลิกรอบ) — การจองที่มีบัญชีเอเจนซี่แต่ร้านเก็บเงินลูกค้าเอง
//     ยังมียอดค้าง งวด ลิงก์ และกติกา NO_SHOW ปกติ
//  2) isAgencyBooking — "เป็นการจองของเอเจนซี่เลย" = collectMode 'AGENT' หรือมี agentAccountId — ใช้กับด่าน a3 (ห้ามร้านรับเงิน/คืนเงิน · AGENCY_MONEY_HELD · ผู้รับข้อความ)
// ─────────────────────────────────────────────────────────────
export type AgencyFacts = { collectMode: string; agentAccountId: string | null };

/** เงินของลูกค้าอยู่ที่เอเจนซี่ (เอเจนซี่เก็บ) — collectMode = 'AGENT' เท่านั้น */
export const agentHoldsCustomerMoney = (b: { collectMode: string }): boolean => b.collectMode === "AGENT";
/** SQL ของ agentHoldsCustomerMoney (alias ของตาราง TripBooking · ไม่มีค่าจากผู้ใช้) */
export const agentHoldsCustomerMoneySql = (alias?: string): string => `${alias ? `${alias}.` : ""}"collectMode" = 'AGENT'`;

/** เป็นการจองของเอเจนซี่ (ไม่ว่าใครเก็บเงิน) — ด่านของ a3 */
export const isAgencyBooking = (b: AgencyFacts): boolean => b.collectMode === "AGENT" || b.agentAccountId !== null;
