// Dashboard builder v1 (WO-0056) — เลือก/เรียง widget จัดหน้า dashboard เอง
// ต่อยอดจาก dashboard/service.ts (WO-0030): reuse pattern findSystem + ช่วงเวลา BKK
//
// กติกา:
// - layout เก็บใน TenantDashboard (tenant-scoped, 1 แถว/ร้าน) — widgetsJson = ["salesToday", ...]
// - runWidgets คืน "สตางค์" สำหรับ widget เงิน (UI ค่อย format เป็นบาท)
// - ระบบไหนยังไม่ได้เปิด (ไม่มี AppSystem/หน่วยประเภทนั้น) → ค่า 0 (ไม่ query, ไม่ throw)
// - query ผ่าน tenantDb → inject tenantId/systemId/unitId อัตโนมัติ (defense-in-depth)
//   ยกเว้นจุดเดียว: นับ ShopOrder หลายสาขาในคิวรีเดียว (model unit-scoped — tenantDb รับได้ทีละ unit) ใช้ prisma ตรง
//   โดยใส่ tenantId เอง + unitId IN (id ที่ได้จากคิวรี tenantDb ของร้านนี้) — ดู shopOrdersPending

import { prisma, tenantDb } from "@/lib/core/db";
import type { SystemType } from "@prisma/client";
import { canReadInventory, evaluate, filterAccessibleUnitIds, type MembershipCtx } from "@/lib/core/rbac";
import { dayKeyBangkok } from "@/lib/ai/rules";
import { needsReorder } from "@/lib/modules/inventory/rules";
import { countPending } from "@/lib/modules/approval/service";
import { hrScopeOf, scopedLeaveWhere } from "@/lib/modules/hr/scope"; // HR HOME-V2 ▸ ข้อ 4 ◂
import { hasMemberPerm, isUnitScoped, toMemberActor } from "@/lib/modules/member/access";
import { posScopeUnitIds, type PosUnitScope } from "@/lib/modules/pos/access";
import { REPORT_PERMISSION } from "@/lib/modules/pos/reports";

export type DashboardCtx = { tenantId: string };

/** ผู้ดูหน้าแรก — membership ของร้านนี้ + userId (กฎคำขออนุมัติ/สมาชิกต้องใช้) */
export type DashboardViewer = { userId: string; membership: MembershipCtx };

export type WidgetDef = { label: string; unit?: string };

// คลัง widget ทั้งหมด — label ไทยล้วน · unit "baht" = ค่าเป็นสตางค์ (UI แปลงหาร 100)
export const WIDGETS: Record<string, WidgetDef> = {
  salesToday: { label: "ยอดขายวันนี้", unit: "baht" },
  sales7d: { label: "ยอดขาย 7 วัน", unit: "baht" },
  billsToday: { label: "บิลวันนี้" },
  newCustomers7d: { label: "สมาชิกใหม่ 7 วัน" },
  lowStockCount: { label: "สต็อกใกล้หมด" },
  pendingLeaves: { label: "ใบลารออนุมัติ" },
  pendingApprovals: { label: "คำขอรออนุมัติ" },
  shopOrdersPending: { label: "ออเดอร์ร้านค้ารอชำระ" },
};

// ── HOME-SALES (7 ธ.ค. 2026) ▸ การ์ดแต่ละใบแสดงตามกฎที่หน้าของระบบนั้นใช้อยู่แล้ว — ไม่มีคีย์สิทธิ์ใหม่ ──

/**
 * ผู้ดูเห็น "ทั้งร้าน" (ไม่กรองสาขา) ไหม — ความหมายเดิมของโมดูลสมาชิก (`isUnitScoped`: OWNER · `["*"]` · รายการว่าง)
 * มติ 2/3: รายการว่าง = ทั้งร้าน ใช้กับผู้จัดการเท่านั้น · STAFF ที่รายการว่าง = ไม่มีสาขา (กฎ POS/ปฏิทินเดิม)
 */
function seesWholeShop(v: DashboardViewer): boolean {
  const m = v.membership;
  if (m.role === "STAFF" && m.unitAccess.length === 0) return false;
  return !isUnitScoped(toMemberActor(v.userId, m));
}

/**
 * มติ 3 — สาขาของผู้ดูจากรายการ `unitIds` (ออเดอร์ร้านค้า · นัดหมายวันนี้) · null = ทั้งร้าน ไม่ต้องกรอง
 * กฎเดียวกับปฏิทินรวม (`filterAccessibleUnitIds`)
 */
export function viewerBranchIds(v: DashboardViewer, unitIds: string[]): string[] | null {
  return seesWholeShop(v) ? null : filterAccessibleUnitIds(v.membership, unitIds);
}

/**
 * มติ 1/2 — ขอบเขตยอดขายของผู้ดู: ต้องถือ `pos.report.view` (กฎหน้ารายงาน POS · ไม่ใช่ pos.sale.create ของการ์ดหน้า POS)
 * ตัดสินต่อสาขาด้วย `evaluate` · null = ไม่มีสิทธิ์ที่สาขาใดเลย ⇒ การ์ดยอดขายไม่แสดง
 */
function salesScope(v: DashboardViewer): PosUnitScope | null {
  const m = v.membership;
  const can = (unitId?: string) => evaluate(m, { module: "pos", action: REPORT_PERMISSION, unitId });
  if (!can()) return null;
  if (seesWholeShop(v)) return { allUnits: true };
  const unitIds = m.unitAccess.filter((u) => can(u));
  return unitIds.length > 0 ? { allUnits: false, unitIds } : null;
}

const canSeeSales = (v: DashboardViewer) => salesScope(v) !== null;

// คีย์การ์ด → กฎ "ใครเห็น" (คู่กับ WIDGETS · การ์ดที่ไม่มีกฎ = ไม่แสดง) — ขอบเขตสาขาของตัวเลขอยู่ใน runWidgets
export const WIDGET_RULES: Record<string, (v: DashboardViewer) => boolean> = {
  salesToday: canSeeSales, // มติ 1
  sales7d: canSeeSales,
  billsToday: canSeeSales,
  newCustomers7d: (v) => hasMemberPerm(toMemberActor(v.userId, v.membership), "member.report.view"), // มติ 4 (หน้ารายงานสมาชิก)
  lowStockCount: (v) => canReadInventory(v.membership),
  pendingLeaves: (v) => evaluate(v.membership, { module: "hr", action: "hr.leave.read" }),
  pendingApprovals: () => true, // มติ 5: ทุกคนเห็นจำนวนที่ "ตัวเองตัดสินได้" (listPending) — ตัดสินไม่ได้เลย = 0
  shopOrdersPending: () => true, // มติ 3: ไม่มีคีย์ — นับเฉพาะสาขาของผู้ดู
};

/** คีย์การ์ดที่ผู้ดูคนนี้เห็นได้ (ตามลำดับ WIDGETS) */
export function visibleWidgetKeys(v: DashboardViewer): string[] {
  return Object.keys(WIDGETS).filter((k) => WIDGET_RULES[k]?.(v) === true);
}

export type WidgetResult = { key: string; label: string; value: number };

// layout เริ่มต้นเมื่อร้านยังไม่เคยตั้ง = 4 การ์ดแรกของ WIDGETS
const DEFAULT_LAYOUT = Object.keys(WIDGETS).slice(0, 4);

// ── helper (คัดลอกแนวทางจาก dashboard/service.ts) ──

// หา system instance ของประเภทที่ต้องการ — null = ร้านนี้ยังไม่ได้เปิดระบบนั้น
async function findSystem(tenantId: string, type: SystemType): Promise<{ id: string } | null> {
  return tenantDb({ tenantId }).appSystem.findFirst({
    where: { type },
    orderBy: { createdAt: "asc" },
    select: { id: true },
  });
}

// ช่วงเวลา [start, end) ของ "วันนี้" ตามเวลาไทย (Asia/Bangkok = UTC+7 คงที่)
function bangkokTodayRange(now: Date): { start: Date; end: Date } {
  const dayKey = dayKeyBangkok(now);
  const start = new Date(`${dayKey}T00:00:00+07:00`);
  const end = new Date(start.getTime() + 24 * 3600 * 1000);
  return { start, end };
}

// ── layout ──

// อ่าน layout ปัจจุบันของร้าน — ยังไม่ตั้ง/ว่าง = default · กรอง key ที่ไม่รู้จักทิ้ง (กัน widget ถูกลบภายหลัง)
export async function getDashboardLayout(ctx: DashboardCtx): Promise<string[]> {
  const row = await tenantDb(ctx).tenantDashboard.findFirst({ where: {} });
  return layoutOf(row?.widgetsJson);
}

function layoutOf(raw: unknown): string[] {
  const stored = Array.isArray(raw)
    ? raw.filter((k): k is string => typeof k === "string" && k in WIDGETS)
    : [];
  return stored.length > 0 ? stored : [...DEFAULT_LAYOUT];
}

// บันทึก layout — validate key + ว่าง → throw ไทย · find→update/create (ห้าม upsert)
// HOME-SALES ▸ ส่ง `viewer` (ผู้บันทึกจากหน้าจอ) ⇒ keys = การจัดเรียงของ "การ์ดที่ผู้บันทึกเห็น" เท่านั้น:
//   · คีย์ที่ผู้บันทึกไม่เห็น ถูกปฏิเสธเหมือนคีย์ที่ไม่รู้จัก (เพิ่มการ์ดที่ตัวเองไม่มีสิทธิ์ไม่ได้)
//   · การ์ดใน layout ที่เก็บอยู่ซึ่งผู้บันทึกไม่เห็น คงอยู่ที่ตำแหน่งเดิม (ไม่หายเพราะคนที่มองไม่เห็นกดบันทึก)
//   · ผู้บันทึกที่เห็นทุกใบใน layout ที่เก็บ (เจ้าของ) ⇒ เก็บตามที่ส่งเป๊ะ
//   ไม่ส่ง viewer = ผู้เรียกระดับระบบ (สคริปต์) — เก็บตามที่ส่ง
export async function saveDashboardLayout(
  ctx: DashboardCtx,
  keys: string[],
  viewer?: DashboardViewer,
): Promise<{ ok: true }> {
  if (!Array.isArray(keys) || keys.length === 0) {
    throw new Error("กรุณาเลือกการ์ดอย่างน้อย 1 รายการ");
  }
  const visible = viewer ? new Set(visibleWidgetKeys(viewer)) : null;
  for (const k of keys) {
    if (!(k in WIDGETS) || (visible && !visible.has(k))) throw new Error(`ไม่รู้จักการ์ด: ${k}`);
  }
  const db = tenantDb(ctx);
  const existing = await db.tenantDashboard.findFirst({ where: {} });
  let next = keys;
  if (visible) {
    const stored = layoutOf(existing?.widgetsJson);
    if (stored.some((k) => !visible.has(k))) {
      // ช่องของการ์ดที่ผู้บันทึกเห็น ← เติมตามลำดับที่ส่งมา · ช่องของการ์ดที่มองไม่เห็น ← คงเดิม · ที่เหลือต่อท้าย
      const queue = [...new Set(keys)];
      next = [];
      for (const k of stored) {
        if (!visible.has(k)) next.push(k);
        else if (queue.length > 0) next.push(queue.shift() as string);
      }
      next.push(...queue);
    }
  }
  if (existing) {
    await db.tenantDashboard.update({ where: { id: existing.id }, data: { widgetsJson: next } });
  } else {
    await db.tenantDashboard.create({ data: { tenantId: ctx.tenantId, widgetsJson: next } });
  }
  return { ok: true };
}

// ── ค่าจริงของ widget ──

// คำนวณค่าของ widget ตามลำดับ keys — เงินเป็นสตางค์ · ระบบไม่เปิด = 0 (ไม่ throw)
// HOME-SALES ▸ ส่ง `viewer` (หน้าแรก) ⇒ คำนวณเฉพาะการ์ดที่ผู้ดูเห็นได้ (การ์ดที่ซ่อน = ไม่ยิงคิวรี ไม่อยู่ในผล) และ
//   ยอดขาย/ออเดอร์ร้านค้านับเฉพาะสาขาของผู้ดู · คำขออนุมัติ = ที่ผู้ดูตัดสินได้ (listPending)
//   ไม่ส่ง viewer = ผู้เรียกระดับระบบ (สคริปต์) — ตัวเลขทั้งร้านแบบเดิม · ห้ามใช้กับคำขอของผู้ใช้
export async function runWidgets(ctx: DashboardCtx, keysIn: string[], viewer?: DashboardViewer): Promise<WidgetResult[]> {
  const { tenantId } = ctx;
  const visible = viewer ? new Set(visibleWidgetKeys(viewer)) : null;
  const keys = visible ? keysIn.filter((k) => visible.has(k)) : keysIn;
  // สาขาที่นับยอดขาย: undefined = ไม่กรอง (ทั้งร้าน) · ผู้ดูที่ไม่มีขอบเขต ⇒ การ์ดยอดขายถูกกรองออกจาก keys ไปแล้ว
  const scope = viewer ? salesScope(viewer) : null;
  const saleUnitIds = scope ? posScopeUnitIds(scope) : undefined;
  const saleUnits = saleUnitIds ? { unitId: { in: saleUnitIds } } : {};
  const now = new Date();
  const { start: todayStart, end: todayEnd } = bangkokTodayRange(now);
  const since7d = new Date(now.getTime() - 7 * 86_400_000);

  const need = new Set(keys);
  const needPos = need.has("salesToday") || need.has("sales7d") || need.has("billsToday");

  // หา system instance เฉพาะที่ต้องใช้ (ไม่มี = หมวดนั้นได้ค่า 0)
  const [pos, member, inv, hr] = await Promise.all([
    needPos ? findSystem(tenantId, "POS") : Promise.resolve(null),
    need.has("newCustomers7d") ? findSystem(tenantId, "MEMBER") : Promise.resolve(null),
    need.has("lowStockCount") ? findSystem(tenantId, "INVENTORY") : Promise.resolve(null),
    need.has("pendingLeaves") ? findSystem(tenantId, "HR") : Promise.resolve(null),
  ]);

  const compute: Record<string, () => Promise<number>> = {
    // ยอดขายวันนี้ (สตางค์) — PosSale PAID วันนี้ (BKK)
    salesToday: async () => {
      if (!pos) return 0;
      // POS P1.8 ▸ R3: บิลขาย PAID + คืนครบ · สุทธิหลังคืนเงิน (grand − refundedSatang) ◂
      const r = await tenantDb({ tenantId, systemId: pos.id }).posSale.aggregate({
        where: { docType: "SALE", status: { in: ["PAID", "REFUNDED"] }, createdAt: { gte: todayStart, lt: todayEnd }, ...saleUnits },
        _sum: { grandTotalSatang: true, refundedSatang: true },
      });
      return (r._sum.grandTotalSatang ?? 0) - (r._sum.refundedSatang ?? 0);
    },
    // ยอดขาย 7 วัน (สตางค์)
    sales7d: async () => {
      if (!pos) return 0;
      const r = await tenantDb({ tenantId, systemId: pos.id }).posSale.aggregate({
        where: { docType: "SALE", status: { in: ["PAID", "REFUNDED"] }, createdAt: { gte: since7d }, ...saleUnits },
        _sum: { grandTotalSatang: true, refundedSatang: true },
      });
      return (r._sum.grandTotalSatang ?? 0) - (r._sum.refundedSatang ?? 0);
    },
    // จำนวนบิลวันนี้
    billsToday: async () => {
      if (!pos) return 0;
      return tenantDb({ tenantId, systemId: pos.id }).posSale.count({
        where: { docType: "SALE", status: { in: ["PAID", "REFUNDED"] }, createdAt: { gte: todayStart, lt: todayEnd }, ...saleUnits },
      });
    },
    // สมาชิกใหม่ 7 วัน
    newCustomers7d: async () => {
      if (!member) return 0;
      return tenantDb({ tenantId, systemId: member.id }).customer.count({
        where: { createdAt: { gte: since7d } },
      });
    },
    // สต็อกใกล้หมด — ดึง item ที่ยังไม่ archived (query เดียว) แล้วนับตาม needsReorder
    lowStockCount: async () => {
      if (!inv) return 0;
      const items = await tenantDb({ tenantId, systemId: inv.id }).invItem.findMany({
        where: { archivedAt: null },
        select: { onHand: true, reorderPoint: true },
      });
      return items.filter((i) => needsReorder(i.onHand, i.reorderPoint)).length;
    },
    // ใบลารออนุมัติ
    pendingLeaves: async () => {
      if (!hr) return 0;
      // HR HOME-V2 ▸ ข้อ 4 (F2): ผู้ดูที่จำกัดสาขา เห็นเฉพาะใบลาของพนักงานในสาขาที่ตนเข้าได้ — ตัวกรองเดียวกับรายการใบลารออนุมัติ
      //   (scopedLeaveWhere + hrScopeOf: OWNER / "*" / [] = ทุกสาขา) · null = ไม่มีสาขา ⇒ 0 · ไม่มีผู้ดู (เรียกภายใน) = ทั้งร้านเหมือนเดิม ◂
      const hrCtx = { tenantId, systemId: hr.id };
      const w = viewer ? await scopedLeaveWhere(hrCtx, hrScopeOf(viewer.membership)) : {};
      if (!w) return 0;
      return tenantDb(hrCtx).hrLeave.count({ where: { status: "PENDING", ...w } });
    },
    // คำขอรออนุมัติ (ApprovalRequest PENDING) — tenant-scoped ไม่ผูก system
    // มติ 5: ผู้ดู = จำนวนที่คนนี้ตัดสินได้ ตามกฎของหน้า /app/approvals — countPending = listPending(...).length (canDecideStep ตัวเดียวกัน · ไม่โหลดแถวคำขอ)
    pendingApprovals: async () =>
      viewer
        ? countPending({ tenantId }, { ...viewer.membership, userId: viewer.userId })
        : tenantDb({ tenantId }).approvalRequest.count({ where: { status: "PENDING" } }),
    // ออเดอร์ร้านค้ารอชำระ (ShopOrder PENDING_PAYMENT) — unit-scoped → รวมหน่วย SHOP ของผู้ดู (มติ 3) ในคิวรีเดียว
    shopOrdersPending: async () => {
      const units = await tenantDb({ tenantId }).businessUnit.findMany({
        where: { type: "SHOP" },
        select: { id: true },
      });
      const all = units.map((u) => u.id);
      const unitIds = viewer ? (viewerBranchIds(viewer, all) ?? all) : all;
      if (unitIds.length === 0) return 0;
      // ShopOrder เป็น unit-scoped (tenantDb รับทีละ unit) ⇒ นับหลายสาขาด้วย prisma ตรง + tenantId ชัดเจน (แบบ digest.ts pendingPart)
      return prisma.shopOrder.count({ where: { tenantId, unitId: { in: unitIds }, status: "PENDING_PAYMENT" } });
    },
  };

  // ตามลำดับ keys — ข้าม key ที่ไม่รู้จัก
  const out: WidgetResult[] = [];
  for (const key of keys) {
    const def = WIDGETS[key];
    if (!def) continue;
    const value = compute[key] ? await compute[key]() : 0;
    out.push({ key, label: def.label, value });
  }
  return out;
}
