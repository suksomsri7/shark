// ─────────────────────────────────────────────────────────────
// components/ticket/redact.ts — ตัวตัดช่องฝั่งเซิร์ฟเวอร์ก่อนส่ง VM เข้า client component (K1.2 b1a · ผลตรวจโค้ด MAJOR-3)
// 🔴 ฟังก์ชันบริสุทธิ์ · หน้า server เรียกก่อนส่ง props · ชุดตรวจ N-6 เรียกตรง
//    ไม่มีสิทธิ์เงิน (showMoney = ด่านเดียวกับที่จอซ่อนยอด · MINOR-9 / QA3-6) ⇒ summary.paidRevenueSatang = null · แถวออเดอร์ totalSatang = null
//    แถวออเดอร์ส่งเฉพาะช่องที่จอใช้ (ไม่ส่ง buyerPhone · code)
// ─────────────────────────────────────────────────────────────
import type { loadTicketEventVM, listSessionOrders } from "@/lib/modules/ticket/screens";

type OkOf<T> = T extends { ok: true } ? T : never;
export type RawEventVM = OkOf<Awaited<ReturnType<typeof loadTicketEventVM>>>;
export type RawOrdersVM = OkOf<Awaited<ReturnType<typeof listSessionOrders>>>;
type RawOrderRow = RawOrdersVM["rows"][number];

export type EventVM = Omit<RawEventVM, "summary"> & { summary: Omit<RawEventVM["summary"], "paidRevenueSatang"> & { paidRevenueSatang: number | null } };
export type OrderRow = Omit<RawOrderRow, "buyerPhone" | "code" | "totalSatang"> & { totalSatang: number | null };
/** receiver = ชื่อบัญชีที่ลูกค้าออนไลน์โอนเข้า (null = หน่วยยังไม่ตั้งผู้รับเงิน) — หน้า server เติมเมื่อมีออเดอร์ออนไลน์ที่ผู้ใช้กดรับเงินได้ (K1.3 b2c) */
/** slipWaiting/slipApplying = id ออเดอร์ในหน้านี้ที่มีสลิปรอตรวจ / อนุมัติแล้วรอคิวลงเงิน (หน้า server เติมจาก ticketSlipOrderFlags · K1.3 b2a) */
export type OrdersVM = Omit<RawOrdersVM, "rows"> & { rows: OrderRow[]; slipWaiting?: string[]; slipApplying?: string[]; receiver?: string | null };

/** ด่านเห็นยอดเงินบนจอ: รับเงินได้ หรือสิทธิ์ค่าตั้งเงิน หรือ OWNER/MANAGER */
export function showMoneyOf(perms: { canMarkPaid: boolean; canSettingsMoney: boolean }, role: string): boolean {
  return perms.canMarkPaid || perms.canSettingsMoney || role === "OWNER" || role === "MANAGER";
}

export function redactEventVM(vm: RawEventVM, showMoney: boolean): EventVM {
  return { ...vm, summary: { ...vm.summary, paidRevenueSatang: showMoney ? vm.summary.paidRevenueSatang : null } };
}

export function redactOrders(o: RawOrdersVM, showMoney: boolean): OrdersVM {
  return {
    ...o,
    rows: o.rows.map((r) => ({
      id: r.id, orderNo: r.orderNo, buyerName: r.buyerName, qty: r.qty, totalSatang: showMoney ? r.totalSatang : null,
      status: r.status, paidAt: r.paidAt, createdAt: r.createdAt, group: r.group, canMarkPaid: r.canMarkPaid, canCancel: r.canCancel,
      online: r.online, phoneMasked: showMoney ? r.phoneMasked : null,
    })),
  };
}
