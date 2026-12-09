// ─────────────────────────────────────────────────────────────
// trips/agency-link-core.ts — แกนบริสุทธิ์ของการจองผ่านลิงก์ขายของเอเจนซี่ · RUN TRIPS A1.8a (ใบสั่ง ledger/trips-briefs/A1.8.md §3 + มติผู้คุม รอบ 1–2)
// "ใช้ได้" ของลิงก์ (ตัวเดียว — ตัวแก้หน้าเปิด · port ราคา · ตรวจใต้ล็อกตอนยืนยัน) · คอมฯ ที่มีผล (L4 ผ่าน cancellationOf ตัวเดิม) · แถว AgentCommission PAYOUT
//   · ยอดถึงกำหนด/รอเดินทาง (L5 · รอบ 2) · CSV ต่อการจอง (OE-8)
// 🔴 บริสุทธิ์ล้วน: ไม่มี db/settings/I/O · import ได้เฉพาะไฟล์บริสุทธิ์ของ trips (agent-ledger-core · money-math)
// 🔴 ใบนี้ไม่เขียน VOID/สมุด — คอมฯ ที่มีผลคิดตอนอ่านจากสถานะการจอง + เงินที่รับ/คืนจริง (A1.7 ใช้ตัวเดียวกัน)
// ─────────────────────────────────────────────────────────────
import { cancellationOf } from "./agent-ledger-core";
import { mulDivHalfUp } from "./money-math";

// ═══════════════ ลิงก์ "ใช้ได้" (§3.1) ═══════════════
export type AgentLinkFacts = { active: boolean; revokedAt: Date | string | null; expiresAt: Date | string | null; unitId: string | null; productKind: string | null; productId: string | null };
export type AgentLinkAccountFacts = { status: string; unitIds: readonly string[] };
const timeOf = (v: Date | string | null): number | null => (v === null ? null : v instanceof Date ? v.getTime() : Date.parse(v));
/**
 * ใช้ได้ ⇔ active ∧ ไม่เพิกถอน ∧ ไม่หมดอายุ (expiresAt > now) ∧ บัญชี ACTIVE และรับหน่วยนี้ (กติกาเดียวกับ agentAccountAdmits)
 *   ∧ หน่วยของลิงก์ (ถ้ามี) = หน่วยของสินค้า ∧ สินค้าของลิงก์ (ถ้ามี) = สินค้านี้ — productId null ของผู้ถาม (หน้าร้าน) ⇒ ผ่านเฉพาะลิงก์ทั้งร้าน
 */
export function agentLinkUsable(l: AgentLinkFacts, acc: AgentLinkAccountFacts | null, at: { unitId: string | null; productId: string | null; now: Date }): boolean {
  if (!l.active || l.revokedAt !== null) return false;
  const exp = timeOf(l.expiresAt);
  if (exp !== null && !(exp > at.now.getTime())) return false;
  if (!acc || acc.status !== "ACTIVE") return false;
  if (at.unitId !== null && acc.unitIds.length > 0 && !acc.unitIds.includes(at.unitId)) return false;
  if (l.unitId !== null && l.unitId !== at.unitId) return false;
  if (l.productId !== null && (l.productKind !== "TRIP" || l.productId !== at.productId)) return false;
  return true;
}

// ═══════════════ แถว AgentCommission ของการจองผ่านลิงก์ (OE-12 · ค่าจาก snapshot) ═══════════════
export type LinkCommissionIn = {
  agentAccountId: string;
  baseSatang: number;
  rateBp: number | null;
  commissionSatang: number;
  commissionVatSatang: number;
  collectMode: string;
  wht: { mode: string; rateBp: number | null; whtSatang: number | null };
};
export type LinkCommissionRow = { baseSatang: number; rateBp: number | null; commissionSatang: number; vatSatang: number; whtMode: "FLAT" | "M50_1" | "NONE"; whtRateBp: number; whtSatang: number | null };
/** snapshot.commission ⇒ ช่องของแถว AgentCommission (PAYOUT · PENDING) — รูปแปลงเดียวกับทางพอร์ทัล (RATE→FLAT · PROGRESSIVE_50_1→M50_1 · ค่าภาษีเป็นค่าประมาณ ณ วันจอง) */
export function linkCommissionRowOf(c: LinkCommissionIn): LinkCommissionRow {
  const W = c.wht.whtSatang ?? 0;
  const whtMode = c.wht.mode === "RATE" ? "FLAT" : c.wht.mode === "PROGRESSIVE_50_1" ? "M50_1" : "NONE";
  return { baseSatang: c.baseSatang, rateBp: c.rateBp, commissionSatang: c.commissionSatang, vatSatang: c.commissionVatSatang, whtMode, whtRateBp: c.wht.rateBp ?? 0, whtSatang: c.wht.mode === "PROGRESSIVE_50_1" ? c.wht.whtSatang : W };
}

// ═══════════════ คอมฯ ที่มีผล (L4 · M9 · m-3 · OE-6) ═══════════════
export const LINK_LIVE_STATUSES = ["CONFIRMED", "PART_PAID", "PAID", "TRAVELLED", "NO_SHOW"] as const;
export const LINK_DUE_STATUSES = ["TRAVELLED", "NO_SHOW"] as const;
export const LINK_AWAITING_STATUSES = ["CONFIRMED", "PART_PAID", "PAID"] as const;
export type LinkEffectiveIn = {
  status: string;
  commissionSatang: number;
  clawbackRule: string | null;
  payableSatang: number;
  passThroughSatang: number;
  /** Σ TripMoneyEvent RECEIVED (amount · ส่วนเก็บแทน) */
  receivedSatang: number;
  receivedPassThroughSatang: number;
  /** Σ TripMoneyEvent REFUNDED (amount · ส่วนเก็บแทน) */
  refundedSatang: number;
  refundedPassThroughSatang: number;
};
/**
 * คอมฯ ที่มีผลของการจองผ่านลิงก์ (ตัวอ่านเดียว · ไม่เขียน VOID): HOLD/PENDING/EXPIRED = 0 · CONFIRMED/PART_PAID/PAID/TRAVELLED = C ·
 * CANCELLED = cancellationOf เดิม (A23 จาก snapshot: CLAWBACK_PRO_RATA ⇒ 0 · NO_CLAWBACK ⇒ C − Cr) ·
 * NO_SHOW = C × min(รับสุทธิส่วนไม่ใช่เก็บแทน, payable − P) / (payable − P) ปัดครึ่งขึ้น (m-3: ไม่เกินที่ร้านเก็บได้จริง)
 */
export function effectiveLinkCommission(i: LinkEffectiveIn): number {
  const C = Math.max(0, i.commissionSatang);
  const base = i.payableSatang - i.passThroughSatang;
  const refundNonPt = Math.max(0, i.refundedSatang - i.refundedPassThroughSatang);
  switch (i.status) {
    case "CONFIRMED":
    case "PART_PAID":
    case "PAID":
    case "TRAVELLED":
      return C;
    case "NO_SHOW": {
      if (base <= 0) return 0;
      const kept = Math.max(0, Math.min(i.receivedSatang - i.receivedPassThroughSatang - refundNonPt, base));
      return mulDivHalfUp(C, kept, base);
    }
    case "CANCELLED": {
      // TRIPS A1.8a r2 ▸ G1 (MJ-1): "ยอดคืน" ที่ส่งเข้า cancellationOf = ส่วนที่ร้านไม่ได้เก็บไว้ (base − ที่เก็บได้สุทธิ) — ไม่เคยจ่าย ⇒ 0 · มัดจำ ⇒ ตามสัดส่วน · จ่ายครบ ⇒ ค่าเดิม ◂
      const keptNonPt = base <= 0 ? 0 : Math.max(0, Math.min(i.receivedSatang - i.receivedPassThroughSatang - refundNonPt, base));
      const r = cancellationOf({
        bookingId: "-",
        payableSatang: i.payableSatang,
        passThroughSatang: i.passThroughSatang,
        commissionSatang: C,
        commissionVatSatang: 0,
        whtSatang: 0,
        whtGrossUp: false,
        refundNonPtSatang: Math.max(0, base) - keptNonPt,
        refundPassThroughSatang: Math.max(0, i.refundedPassThroughSatang),
        clawbackOnCancel: i.clawbackRule !== "NO_CLAWBACK",
      });
      return r.commissionStatus === "VOID" ? 0 : Math.max(0, C - r.clawbackSatang);
    }
    default:
      return 0;
  }
}
/** ช่องของผลลิงก์ (มติรอบ 2): ถึงกำหนด = TRAVELLED/NO_SHOW + ยกเลิกแล้วที่คอมฯ มีผล > 0 · รอเดินทาง = CONFIRMED/PART_PAID/PAID · อื่น = ไม่นับ */
export function linkCommissionBucket(status: string, effectiveSatang: number): "DUE" | "AWAITING" | null {
  if ((LINK_DUE_STATUSES as readonly string[]).includes(status)) return "DUE";
  if (status === "CANCELLED" && effectiveSatang > 0) return "DUE";
  if ((LINK_AWAITING_STATUSES as readonly string[]).includes(status)) return "AWAITING";
  return null;
}
export const isLinkLiveStatus = (s: string): boolean => (LINK_LIVE_STATUSES as readonly string[]).includes(s);
/** TRIPS A1.8b รอบแก้ ▸ แถวที่ตาราง/CSV ผลของลิงก์แสดง = การจองที่มีผล + ยกเลิกแล้ว (ชุดเดียวกับไทล์ · มติรอบ 6 ข้อ 5) — ถือที่/หมดเวลาถือ/รอร้านยืนยัน ไม่แสดง ◂ */
export const linkResultRowShown = (s: string): boolean => isLinkLiveStatus(s) || s === "CANCELLED";

// ═══════════════ CSV ต่อการจอง (OE-8 · ไม่มีข้อมูลผู้จอง) ═══════════════
export type LinkResultCsvRow = { code: string; travelDate: string; saleSatang: number; discountSatang: number; effectiveCommissionSatang: number; status: string; linkCode: string };
const csvCell = (v: string | number): string => {
  let s = String(v);
  if (typeof v === "string" && /^[=+\-@\t\r]/.test(s)) s = `'${s}`; // กัน CSV injection (ช่องข้อความเท่านั้น · ตัวเลขเป็นจำนวนเต็มไม่ติดลบ)
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
/** หัว + แถว (สตางค์จำนวนเต็ม) — ลำดับคอลัมน์ตายตัว: เลขการจอง · วันเดินทาง · ยอดขาย · ส่วนลดจากคอมฯ · คอมฯ ที่มีผล · สถานะ · ลิงก์ */
export function linkResultsCsv(rows: readonly LinkResultCsvRow[]): string {
  const head = ["booking_code", "travel_date", "sale_satang", "agent_discount_satang", "effective_commission_satang", "status", "link_code"];
  const out = [head.join(",")];
  for (const r of rows) out.push([r.code, r.travelDate, r.saleSatang, r.discountSatang, r.effectiveCommissionSatang, r.status, r.linkCode].map(csvCell).join(","));
  return `${out.join("\r\n")}\r\n`;
}
