// integration-overview.ts — ACC T6.8 (เลน 2 · T6b) ▸ ภาพรวมการเชื่อมบัญชีกับระบบอื่นของร้าน (อ่านอย่างเดียว)
// design note: ledger/wo-notes/T6.8.md
//
// - แหล่งข้อมูล = ตัวอ่านที่มีอยู่แล้ว: การเชื่อม (accountSystemLink) · บิล POS ที่ยังไม่ลง (pos-link T4.7) · เงินประกันหอ/แต้มคงค้าง (T4.8)
//   · ใบสำคัญที่ลงจากแต่ละระบบ (refType ของ JournalEntry — ล่าสุด/จำนวน 30 วัน)
// - ไม่มีสวิตช์ในหน้านี้ (สวิตช์ที่ไม่มีตัวอ่านถูกเอาออกแล้วตั้งแต่ A-wave) · ปุ่มเดียว = ลิงก์ไปที่แก้
import type { Prisma } from "@prisma/client";
import { tenantDb } from "@/lib/core/db";
import { posUnpostedBills, linkedPosSystems } from "./pos-link";

const dbOf = (c: { tenantId: string; systemId?: string }) => tenantDb(c) as unknown as Prisma.TransactionClient; // fitness F5.1 ▸ ไม่ใช้ prisma ดิบในโมดูล ◂
type Ctx = { tenantId: string; systemId: string };

export type IntegrationKey = "POS" | "DORM_HOTEL" | "MEMBER" | "HR" | "INVENTORY";
/** refType ของใบสำคัญ → ระบบต้นทาง (ชื่อที่โมดูลต่าง ๆ ใช้จริงในโค้ด) */
export const REF_TYPE_SOURCE: Record<string, IntegrationKey> = {
  PosSale: "POS", PosShift: "POS", PosRefund: "POS",
  DormLease: "DORM_HOTEL", DormMoveOutReopen: "DORM_HOTEL", DormInvoice: "DORM_HOTEL", HotelBookingNight: "DORM_HOTEL", HotelReservation: "DORM_HOTEL",
  GiftCardTxn: "MEMBER", GiftCard: "MEMBER", RewardRedemption: "MEMBER",
  Payroll: "HR", PayrollRun: "HR", HrPayroll: "HR",
  InvLocation: "INVENTORY", InvMovement: "INVENTORY", AccountStockDocument: "INVENTORY",
};
const LABEL: Record<IntegrationKey, string> = { POS: "หน้าร้าน (POS)", DORM_HOTEL: "หอพัก / โรงแรม", MEMBER: "สมาชิก (บัตรของขวัญ · แต้ม)", HR: "พนักงานและเงินเดือน", INVENTORY: "คลังสินค้า" };
const LINK_KIND: Record<IntegrationKey, string[]> = { POS: ["POS"], DORM_HOTEL: ["BUSINESS"], MEMBER: ["MEMBER"], HR: ["HR"], INVENTORY: ["INVENTORY"] };

export type IntegrationRow = {
  key: IntegrationKey;
  label: string;
  connected: boolean;
  connectedNote: string;
  lastPostedAt: Date | null;
  postedLast30: number;
  /** ค้างลงบัญชี (null = ระบบนี้ไม่มีตัวอ่านของรายการค้าง — ไม่เดา) */
  pending: { count: number; amountSatang: number | null; textTh: string } | null;
  fix: { labelTh: string; href: string }[];
};

export async function integrationOverview(ctx: Ctx, base: string, now: Date = new Date()): Promise<IntegrationRow[]> {
  const db = dbOf(ctx);
  const since = new Date(now.getTime() - 30 * 86_400_000);
  const [links, groups, recent] = await Promise.all([
    db.accountSystemLink.findMany({ where: { systemId: ctx.systemId, archivedAt: null }, select: { linkedKind: true, enabled: true } }),
    db.accountJournalEntry.groupBy({ by: ["refType"], where: { systemId: ctx.systemId, refType: { in: Object.keys(REF_TYPE_SOURCE) } }, _max: { date: true } }),
    db.accountJournalEntry.groupBy({ by: ["refType"], where: { systemId: ctx.systemId, refType: { in: Object.keys(REF_TYPE_SOURCE) }, date: { gte: since } }, _count: { _all: true } }),
  ]);
  const keys: IntegrationKey[] = ["POS", "DORM_HOTEL", "MEMBER", "HR", "INVENTORY"];
  const out: IntegrationRow[] = [];
  for (const key of keys) {
    const rts = Object.entries(REF_TYPE_SOURCE).filter(([, k]) => k === key).map(([rt]) => rt);
    const last = groups.filter((g) => g.refType && rts.includes(g.refType)).map((g) => g._max.date).filter((d): d is Date => !!d).sort((a, b) => b.getTime() - a.getTime())[0] ?? null;
    const n30 = recent.filter((g) => g.refType && rts.includes(g.refType)).reduce((s, g) => s + g._count._all, 0);
    const link = links.filter((l) => LINK_KIND[key].includes(l.linkedKind));
    const connected = link.some((l) => l.enabled);
    let pending: IntegrationRow["pending"] = null;
    const fix: IntegrationRow["fix"] = [{ labelTh: "ตั้งค่าการเชื่อม", href: `${base}/settings/connections` }];
    let note = connected ? "เชื่อมอยู่" : link.length ? "เชื่อมไว้แต่ปิดการลงบัญชี" : "ยังไม่เชื่อม";
    if (key === "POS") {
      const pos = await linkedPosSystems(ctx);
      if (pos.length) {
        note = `เชื่อม ${pos.length} จุดขาย: ${pos.map((p) => p.name).join(", ")}`;
        const u = await posUnpostedBills(ctx, { from: since, to: now }, now);
        pending = { count: u.count, amountSatang: u.totalSatang, textTh: u.count ? `บิลยังไม่ลงบัญชี ${u.count} ใบ (30 วัน)` : "ไม่มีบิลค้างลงบัญชี (30 วัน)" };
      }
      fix.unshift({ labelTh: "กระทบยอด POS · บิลค้าง · เงินขาด/เกิน", href: `${base}/reports/pos-link` });
    } else if (key === "DORM_HOTEL") {
      fix.unshift({ labelTh: "เงินประกันหอพัก", href: `${base}/reports/dorm-deposits` });
    } else if (key === "MEMBER") {
      fix.unshift({ labelTh: "แต้มคงค้าง", href: `${base}/reports/points-outstanding` });
    } else if (key === "INVENTORY") {
      fix.unshift({ labelTh: "รายงานสินค้า", href: `${base}/reports/goods` });
    }
    out.push({ key, label: LABEL[key], connected: connected || (key === "POS" && note.startsWith("เชื่อม ")), connectedNote: note, lastPostedAt: last, postedLast30: n30, pending, fix });
  }
  return out;
}
