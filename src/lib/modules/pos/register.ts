// POS หน้าขาย (register/cashier) — reads + resolve เท่านั้น · ห้ามแตะ createSale engine
// รวม logic ปลอดภัยของหน้าขาย: หา unit ที่ผูก POS · resolve ระบบแต้ม/คูปอง/คลัง/สมาชิก ที่ผูก unit เดียวกัน
//   + catalog สินค้าจากคลัง (ราคาขายจาก AccountProduct ถ้าเชื่อม ไม่งั้น fallback ต้นทุน)
// ทุกอย่าง tenant-scoped ผ่าน filter tenantId ตรง ๆ (กันข้ามร้าน)

import { prisma } from "@/lib/core/db";
import { systemForUnit } from "@/lib/modules/system/service";
import * as inventory from "@/lib/modules/inventory/service";
import * as account from "@/lib/modules/account";
// POS P1.1b ▸ setItemSalePrice (สินค้าที่ผูกบัญชีแล้ว) เขียนราคาผ่าน catalog-legacy — AccountProduct + แคตตาล็อกในธุรกรรมเดียว (มติ 1) ◂
import { writeAccountProductSalePrice } from "./catalog-legacy";
// CRM C2.7 ▸ เส้น pos→crm (chokepoint ที่ลงทะเบียนใน scripts/fitness.mts) — หน้าขายอ่าน "ดีลที่ยังเปิดอยู่ของลูกค้าคนนี้"
//   และผูกบิลเข้าดีล ผ่าน **facade `@/lib/modules/crm` เท่านั้น** (ห้าม import ไฟล์ภายในของ CRM · ด่าน F2.3) ◂
import * as crm from "@/lib/modules/crm";
import type { MemberActor } from "@/lib/modules/member";

// type = ชนิดหน้างาน (BOOKING/SHOP/RESTAURANT…) — หน้า POS ใช้ตั้งค่าเริ่มต้นว่าบริการใหม่ควรจองล่วงหน้าได้ไหม
export type PosUnit = { id: string; name: string; type: string };
export type PosCatalogItem = {
  id: string;
  name: string;
  unitLabel: string;
  priceSatang: number;
  sku: string;
  barcode: string | null;
};
export type PosMember = { id: string; name: string | null; memberCode: string; phone: string | null };

// ── M2.8 · แผงสิทธิ์ที่หน้าขาย (ภาพ 06) ────────────────────────────────────────
// 🔴 ชนิดข้อมูลของแผงอยู่ที่นี่ (ไม่ใช่ใน `actions/pos.ts`) เพราะไฟล์ `"use server"`
//    **ห้าม export ชนิดข้อมูลปนกับ server action** (บทเรียน M2.2: Next นับทุก export
//    ในไฟล์ use-server เป็น action แล้วหน้าจอพังตอนรัน ทั้งที่ tsc เขียว)
// ตัวเลขทุกตัวเป็น "สตางค์" · ข้อความไทยล้วน (พนักงานอ่านหน้างาน) · ไม่มี PIN/เลขบัตรเต็มในนี้

/** สิทธิ์ที่พนักงานติ๊กเลือกให้บิลนี้ — ส่วนลดระดับไม่ต้องเลือก (ใช้อัตโนมัติทุกบิล) */
export type PosMemberChoicesInput = {
  voucherIds?: string[];
  points?: number;
  giftCard?: { number: string; pin: string; satang: number };
};

export type PosMemberVoucher = {
  id: string;
  name: string;
  code: string;
  valueLabel: string;
  expiresLabel: string;
  /** ใช้กับตะกร้าตอนนี้ได้ไหม (false = แสดงจาง + เหตุผล) */
  applicable: boolean;
  reason: string | null;
};

export type PosMemberStamp = { cardId: string; name: string; stamps: number; slots: number };

/** บัตรกำนัลของสมาชิก — เลขปิดบังเท่านั้น (ใช้จริงต้องกรอกเลขเต็ม + PIN ที่หน้าจอ) */
export type PosMemberGiftCard = { numberMasked: string; balanceSatang: number };

/** กระเป๋าสิทธิ์ของสมาชิกที่เลือก — โหลดครั้งเดียวตอนเลือกคน (ไม่ใช่ทุกครั้งที่ตะกร้าเปลี่ยน) */
export type PosMemberRights = {
  memberId: string;
  name: string;
  memberCode: string;
  tierName: string | null;
  tierDiscountPct: number;
  tierDiscountFixedSatang: number;
  /** "สมาชิกมา 2 ปี 3 เดือน" */
  memberSinceLabel: string;
  pointBalance: number;
  burnRateSatang: number;
  burnMinPoints: number;
  burnMaxPct: number;
  vouchers: PosMemberVoucher[];
  giftCards: PosMemberGiftCard[];
  stamps: PosMemberStamp[];
};

export type PosMemberQuoteLine = {
  kind: string;
  ref: string | null;
  label: string;
  discountSatang: number;
  note: string | null;
};

/** ผลของ "ถ้าใช้สิทธิ์ชุดนี้กับตะกร้านี้" — มาจาก `member.quoteApply` ตรง ๆ (ลำดับ/กันซ้อนคิดที่นั่น) */
export type PosMemberQuote = {
  order: string[];
  lines: PosMemberQuoteLine[];
  conflicts: { kind: string; ref: string | null; message: string }[];
  totalDiscountSatang: number;
  netSatang: number;
  pointsToEarn: number;
  stampsToAdd: { cardId: string; name: string; count: number }[];
};
export type PosLinks = {
  pointSystemId: string | null;
  couponSystemId: string | null;
  inventorySystemId: string | null;
  memberSystemId: string | null;
};

// unit ทั้งหมดที่ผูกกับระบบ POS นี้ (type=POS) — เรียงเก่าสุดก่อน
export async function posUnits(tenantId: string, posSystemId: string): Promise<PosUnit[]> {
  const links = await prisma.appSystemUnit.findMany({
    where: { tenantId, systemId: posSystemId, type: "POS" },
    select: { unitId: true },
  });
  if (links.length === 0) return [];
  const units = await prisma.businessUnit.findMany({
    where: { tenantId, id: { in: links.map((l) => l.unitId) }, status: { not: "ARCHIVED" } },
    orderBy: { createdAt: "asc" },
    select: { id: true, name: true, type: true },
  });
  return units;
}

// HF-POS-PAGES: สาขาที่ "ราคาขาย" ของ POS นี้ไปถึง — ราคาอยู่ที่ AccountProduct ผูก InvItem ของคลัง
//   ⇒ ทุกหน้าขายที่สาขาใช้คลังเดียวกันเห็นราคาเดียวกัน (posCatalog) · คืน = สาขาของ POS นี้ + สาขาที่ผูกคลัง
//   ที่สาขาของ POS นี้ใช้ (ไม่นับ archived) — ใช้ตัดสินว่าใครตั้งราคาได้ (posCanSetTenantPrice)
export async function posPriceUnitIds(tenantId: string, posSystemId: string): Promise<string[]> {
  const units = await posUnits(tenantId, posSystemId);
  if (units.length === 0) return [];
  const invLinks = await prisma.appSystemUnit.findMany({
    where: { tenantId, type: "INVENTORY", unitId: { in: units.map((u) => u.id) } },
    select: { systemId: true },
  });
  const invIds = [...new Set(invLinks.map((l) => l.systemId))];
  const shared = invIds.length
    ? await prisma.appSystemUnit.findMany({ where: { tenantId, type: "INVENTORY", systemId: { in: invIds } }, select: { unitId: true } })
    : [];
  const extra = shared.map((l) => l.unitId).filter((id) => !units.some((u) => u.id === id));
  const live = extra.length
    ? await prisma.businessUnit.findMany({ where: { tenantId, id: { in: extra }, status: { not: "ARCHIVED" } }, select: { id: true } })
    : [];
  return [...units.map((u) => u.id), ...live.map((u) => u.id)];
}

// ตรวจว่า unit นี้ผูกกับ POS นี้จริง (กันยิง unitId ข้ามร้าน/ข้ามระบบ) → true/false
export async function posUnitIsLinked(tenantId: string, posSystemId: string, unitId: string): Promise<boolean> {
  const link = await prisma.appSystemUnit.findUnique({
    where: { tenantId_unitId_type: { tenantId, unitId, type: "POS" } },
    select: { systemId: true },
  });
  return !!link && link.systemId === posSystemId;
}

// resolve ระบบที่ผูก unit เดียวกัน (แต้ม/คูปอง/คลัง/สมาชิก) — null = ไม่มี
export async function resolvePosLinks(tenantId: string, unitId: string): Promise<PosLinks> {
  const [pointSystemId, couponSystemId, inventorySystemId, memberSystemId] = await Promise.all([
    systemForUnit(tenantId, unitId, "POINT"),
    systemForUnit(tenantId, unitId, "COUPON"),
    systemForUnit(tenantId, unitId, "INVENTORY"),
    systemForUnit(tenantId, unitId, "MEMBER"),
  ]);
  return { pointSystemId, couponSystemId, inventorySystemId, memberSystemId };
}

// catalog สินค้าจากคลังที่ผูก unit — ราคาขายจาก AccountProduct.salePrice (ถ้าเชื่อม) ไม่งั้น fallback ต้นทุนถัวเฉลี่ย
// (InvItem ไม่มีช่องราคาขายของตัวเอง — พนักงานแก้ราคาในตะกร้าได้เสมอ)
export async function posCatalog(tenantId: string, inventorySystemId: string): Promise<PosCatalogItem[]> {
  const items = await inventory.listItems({ tenantId, systemId: inventorySystemId });
  const acctIds = items.map((i) => i.accountProductId).filter((x): x is string => !!x);
  const products = acctIds.length
    ? await prisma.accountProduct.findMany({
        where: { tenantId, id: { in: acctIds } },
        select: { id: true, salePrice: true },
      })
    : [];
  const priceById = new Map(products.map((p) => [p.id, p.salePrice]));
  return items.map((i) => {
    const sale = i.accountProductId ? priceById.get(i.accountProductId) : null;
    const priceSatang = sale && sale > 0 ? sale : Math.max(0, i.costSatang);
    return { id: i.id, name: i.name, unitLabel: i.unitLabel, priceSatang, sku: i.sku, barcode: i.barcode };
  });
}

/** บริการที่ขายหน้าร้านได้ — มาจาก **แคตตาล็อกกลาง** (InvItem kind=SERVICE) */
export type PosServiceItem = { id: string; name: string; priceSatang: number; durationMin: number; bookable: boolean };

/**
 * บริการที่ขายหน้าร้านได้ — ร้านบริการ (ตัดผม/นวด/คลินิก) รายได้หลักคือบริการ ไม่ใช่สินค้า
 * 🔴 13 ส.ค. 2026 (เจ้าของสั่งข้อ 14-15): ดึงจาก **แคตตาล็อกกลาง** ไม่ใช่ BookingService อีกแล้ว
 *    ต้นฉบับเดียว → ตั้งราคาที่ระบบสินค้า/บริการ แล้วทั้งหน้าขายและหน้าจองเห็นตรงกัน
 * บริการไม่ตัดสต็อก: บรรทัดบิลใส่ serviceId (ไม่ใส่ itemId) — ตรงกับสัญญาเดิมของ PosSaleLine
 */
export async function posServices(
  tenantId: string,
  inventorySystemId: string | null,
  unitId?: string | null,
): Promise<PosServiceItem[]> {
  if (inventorySystemId) {
    const rows = await inventory.listServices({ tenantId, systemId: inventorySystemId });
    if (rows.length > 0) {
      return rows.map((r) => ({
        id: r.id,
        name: r.name,
        priceSatang: r.priceSatang,
        durationMin: r.durationMin ?? 0,
        bookable: r.bookable,
      }));
    }
  }
  // ── ทางสำรอง (M2.8): ร้านที่ยังไม่ได้เปิดระบบคลัง/ยังไม่ได้ย้ายบริการเข้าแคตตาล็อกกลาง ──
  // 🔴 `registerSaleAction` ตรวจ `serviceId` ที่ client ส่งมากับตาราง **BookingService ของสาขานี้** อยู่แล้ว
  //    ⇒ ถ้าหน้าขายไม่เคยเสนอบริการจากตารางนั้นเลย ร้านบริการที่ยังไม่มีคลังจะ "ขายอะไรไม่ได้เลย"
  //    (ต้องพิมพ์รายการเองทุกบิล · ยอดไม่เข้ารายงานฝั่งบริการ) — ปิดช่องนี้ตอนที่แตะหน้าขายอยู่แล้ว
  //    ไม่ระบุสาขา = ไม่ถาม (ผู้เรียกเดิมที่ส่ง 2 พารามิเตอร์ยังได้พฤติกรรมเดิมเป๊ะ)
  if (!unitId) return [];
  const rows = await prisma.bookingService.findMany({
    where: { tenantId, unitId, active: true },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    select: { id: true, name: true, priceSatang: true, durationMin: true, bookable: true },
  });
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    priceSatang: r.priceSatang,
    durationMin: r.durationMin,
    bookable: r.bookable,
  }));
}

// ═══════════ หน้า "สินค้า/ราคา" ของ POS (WO ส่วน B) ═══════════
// ตั้งราคาขายต่อสินค้าในคลังที่ผูก POS · ราคาขายเก็บที่ AccountProduct.salePrice (master data)
//   - resolve inventorySystemId จาก unit แรกที่ผูกคลัง (POS หน้าเดียวต่อระบบ)
//   - resolve accountSystemId ผ่าน facade (AccountSystemLink POS↔บัญชี) — ไม่มี = ตั้งราคาสินค้า "ใหม่" ไม่ได้
//     (แก้ราคาสินค้าที่ผูก AccountProduct ไว้แล้วยังทำได้ เพราะรู้ productId ตรง)

export type PosProductRow = {
  id: string; // InvItem.id
  name: string;
  unitLabel: string;
  sku: string;
  costSatang: number;
  salePriceSatang: number | null; // null = ยังไม่ตั้งราคาขาย (POS จะ fallback ต้นทุน)
  linked: boolean; // ผูก AccountProduct แล้วหรือยัง
};
export type PosProductsResult = {
  inventorySystemId: string | null; // null = POS ยังไม่ผูกคลัง (ไม่มีสินค้าให้ตั้งราคา)
  accountSystemId: string | null; // null = ยังไม่เชื่อมระบบบัญชี (ตั้งราคาสินค้าใหม่ไม่ได้)
  items: PosProductRow[];
};

// resolve ระบบคลังที่ผูก POS นี้ (ผ่าน unit แรกที่มีคลัง) — null = ไม่มี
async function inventorySystemForPos(tenantId: string, posSystemId: string): Promise<string | null> {
  const units = await posUnits(tenantId, posSystemId);
  for (const u of units) {
    const links = await resolvePosLinks(tenantId, u.id);
    if (links.inventorySystemId) return links.inventorySystemId;
  }
  return null;
}

// รายการสินค้าที่ POS ขาย (จากคลัง) + ราคาขายปัจจุบัน (จาก AccountProduct.salePrice ถ้ามี)
export async function listPosProducts(tenantId: string, posSystemId: string): Promise<PosProductsResult> {
  const [inventorySystemId, accountSystemId] = await Promise.all([
    inventorySystemForPos(tenantId, posSystemId),
    account.posAccountSystemId(tenantId, posSystemId),
  ]);
  if (!inventorySystemId) return { inventorySystemId: null, accountSystemId, items: [] };

  const items = await inventory.listItems({ tenantId, systemId: inventorySystemId });
  const acctIds = items.map((i) => i.accountProductId).filter((x): x is string => !!x);
  const products = acctIds.length
    ? await prisma.accountProduct.findMany({
        where: { tenantId, id: { in: acctIds } },
        select: { id: true, salePrice: true },
      })
    : [];
  const priceById = new Map(products.map((p) => [p.id, p.salePrice]));
  const rows: PosProductRow[] = items.map((i) => ({
    id: i.id,
    name: i.name,
    unitLabel: i.unitLabel,
    sku: i.sku,
    costSatang: Math.max(0, i.costSatang),
    salePriceSatang: i.accountProductId ? priceById.get(i.accountProductId) ?? null : null,
    linked: !!i.accountProductId,
  }));
  return { inventorySystemId, accountSystemId, items: rows };
}

export type SetSalePriceResult = { ok: true; productId: string } | { ok: false; reason: string };

// ตั้งราคาขายของสินค้า item หนึ่ง:
//   - item ผูก AccountProduct แล้ว → update salePrice (ผ่าน facade บัญชี)
//   - ยังไม่ผูก → ต้องมีระบบบัญชี → สร้าง AccountProduct (ชื่อ=item.name) + set ราคา + ผูก InvItem.accountProductId
// find→update/create เท่านั้น (ไม่ upsert) · ราคาขายไม่กระทบ ledger (master data)
export async function setItemSalePrice(
  tenantId: string,
  posSystemId: string,
  itemId: string,
  salePriceSatang: number,
  actorUserId?: string, // POS P1.1b R2 F9: ผู้กระทำจริง → audit ของแคตตาล็อก (ไม่บังคับ)
): Promise<SetSalePriceResult> {
  if (!Number.isFinite(salePriceSatang) || salePriceSatang < 0) {
    return { ok: false, reason: "ราคาขายต้องเป็นตัวเลขไม่ติดลบ" };
  }
  const price = Math.round(salePriceSatang);

  const inventorySystemId = await inventorySystemForPos(tenantId, posSystemId);
  if (!inventorySystemId) return { ok: false, reason: "ยังไม่ได้เชื่อมระบบสินค้า/บริการกับระบบขายนี้" };

  const invCtx = { tenantId, systemId: inventorySystemId };
  const item = await inventory.getItem(invCtx, itemId); // scope tenant+system → กัน itemId ข้ามร้าน/ข้ามระบบ
  if (!item) return { ok: false, reason: "ไม่พบสินค้าในคลัง" };

  // มี AccountProduct อยู่แล้ว → แค่แก้ราคา (รู้ productId ตรง ไม่ต้องมีระบบบัญชีผูก POS)
  if (item.accountProductId) {
    const productId = item.accountProductId;
    const ok = await prisma.$transaction((tx) => writeAccountProductSalePrice(tx, tenantId, productId, price, actorUserId));
    if (!ok) return { ok: false, reason: "อัปเดตราคาไม่สำเร็จ" };
    return { ok: true, productId: item.accountProductId };
  }

  // ยังไม่ผูก → ต้องมีระบบบัญชีเพื่อเก็บราคา (AccountProduct.systemId บังคับ)
  const accountSystemId = await account.posAccountSystemId(tenantId, posSystemId);
  if (!accountSystemId) {
    return { ok: false, reason: "ตั้งราคาขายต้องเปิด/เชื่อมระบบบัญชีกับระบบขายนี้ก่อน" };
  }
  const productId = await account.createAccountProductWithSalePrice(tenantId, accountSystemId, {
    name: item.name,
    salePriceSatang: price,
  });
  await inventory.linkAccountProduct({ ...invCtx, actorUserId }, itemId, productId);
  return { ok: true, productId };
}

// สมาชิกในระบบสมาชิกที่ผูก unit (สำหรับ dropdown แนบบิลเพื่อสะสมแต้ม) — เว้น null = ไม่มีระบบสมาชิก
export async function posMembers(tenantId: string, memberSystemId: string): Promise<PosMember[]> {
  const rows = await prisma.customer.findMany({
    where: { tenantId, memberSystemId },
    orderBy: { createdAt: "desc" },
    take: 200,
    select: { id: true, name: true, memberCode: true, phone: true },
  });
  return rows.map((c) => ({ ...c, memberCode: c.memberCode ?? "" }));
}

// ═══════════ CRM C2.7 · ช่อง "ดีล" ที่หน้าขาย (พิมพ์เขียว §7.2 · ภาพ 06) ═══════════
//
// 🔴 อ่าน/เขียนฝั่ง CRM ผ่าน facade เท่านั้น · ขอบเขตการมองเห็น/คีย์สิทธิ์ตัดสินในโมดูล CRM (แคชเชียร์เห็นเฉพาะดีลของตัวเอง)
// 🔴 ไม่มีคีย์ `crm.deal.read` / ร้านยังใช้ CRM รุ่นเดิม (uiVersion 1) = รายการว่าง **ไม่ใช่ error** — หน้าขายต้องขายต่อได้เสมอ

/** ดีลที่เลือกได้ที่หน้าขาย (1 แถวต่อดีล · ยอดเป็นสตางค์) */
export type PosDealOption = { id: string; systemId: string; title: string; valueSatang: number; stageName: string };

/** ระบบ CRM ทุกใบของร้าน (เก่าสุดก่อน) — ประตู uiVersion/คีย์ ตัดสินในโมดูล CRM เอง */
async function crmSystemIds(tenantId: string): Promise<string[]> {
  const rows = await prisma.appSystem.findMany({ where: { tenantId, type: "CRM" }, orderBy: [{ createdAt: "asc" }, { id: "asc" }], select: { id: true } });
  return rows.map((r) => r.id);
}

/**
 * ดีลที่ยังเปิดอยู่ของสมาชิกที่แคชเชียร์เลือก (ผ่าน Party ของสมาชิก) — ว่างได้เสมอ ไม่ throw
 * 🔴 มติผู้คุมงาน C2.7 รอบ 2 (N1): ไม่มีคีย์ `crm.deal.update` = **ซ่อนช่อง "ดีล" ไปเลย** (รายการว่าง)
 *    คนที่ผูกบิลไม่ได้ ต้องไม่เห็นช่องให้เลือก ไม่ใช่เลือกแล้วไปเจอ "ไม่มีสิทธิ์" ตอนเก็บเงินเสร็จ (เงินจ่ายแล้ว แก้อะไรไม่ได้)
 *    ตัวตัดสินคีย์คือ `crm.crmCan` ของโมดูล CRM (ผ่าน facade) — ไม่มีทะเบียนสิทธิ์ซ้อนในโมดูล POS
 */
export async function posOpenDeals(tenantId: string, actor: MemberActor, memberId: string): Promise<PosDealOption[]> {
  const id = String(memberId ?? "").trim();
  if (!id) return [];
  if (!crm.crmCan(actor, "crm.deal.update")) return [];
  const cust = await prisma.customer.findFirst({ where: { id, tenantId }, select: { partyId: true } });
  if (!cust?.partyId) return [];
  const out: PosDealOption[] = [];
  for (const systemId of await crmSystemIds(tenantId)) {
    const rows = await crm.payments.openDealsForParty({ tenantId, systemId }, actor, cust.partyId).catch(() => []);
    for (const d of rows) out.push({ id: d.id, systemId, title: d.title, valueSatang: d.valueSatang, stageName: d.stageName });
    if (out.length >= crm.POS_LINK_LIMIT) break;
  }
  return out.slice(0, crm.POS_LINK_LIMIT);
}

/**
 * ผูกบิลที่ขายสำเร็จแล้วเข้ากับดีล — คืน true เมื่อผูกได้
 * ร้านมีระบบ CRM ได้หลายใบ: ลองทีละใบ ใบที่ไม่ได้เป็นเจ้าของดีลจะตอบ "ไม่พบ" (ขอบเขต X1 ของโมดูล CRM) ⇒ ข้ามไป
 * 🔴 ผู้เรียก (`registerSaleAction`) ต้องห่อไว้เสมอ: บิลจ่ายเงินแล้ว ความล้มของ CRM ห้ามทำให้การขายล้ม
 */
export async function posLinkSaleToDeal(tenantId: string, actor: MemberActor, input: { dealId: string; saleId: string }): Promise<boolean> {
  const dealId = String(input?.dealId ?? "").trim();
  const saleId = String(input?.saleId ?? "").trim();
  if (!dealId || !saleId) return false;
  let lastError: unknown = null;
  for (const systemId of await crmSystemIds(tenantId)) {
    try {
      await crm.payments.linkSaleToDeal({ tenantId, systemId }, actor, { dealId, saleId });
      return true;
    } catch (e) {
      const code = (e as { code?: unknown } | null)?.code;
      if (code === "NOT_FOUND" || code === "FORBIDDEN") continue; // ดีลไม่ได้อยู่ในระบบใบนี้ / ระบบนี้ยังไม่เปิด CRM ใหม่
      lastError = e;
    }
  }
  if (lastError) throw lastError;
  return false;
}

// ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════
// POS P1.3 ▸ หน้าขายใหม่ — ฝั่งเซิร์ฟเวอร์ (B1) · registerCatalog · registerScan · quoteRegisterCart · submitRegisterSale ·
//   registerStatus · registerVatConfig · สัญญา = scripts/qc-pos-p1.3.mts (S1–S4) + ledger/pos-briefs/pos-brief-P1.3.md (Addendum 2)
//   โน้ต: ledger/wo-notes/pos-P1.3.md
// 🔴 บล็อกนี้แยกจากโค้ดเดิมทั้งไฟล์ (P1.1b แก้ setItemSalePrice ในไฟล์เดียวกันขนาน) — import ของบล็อกอยู่ตรงนี้ (ES hoist) ไม่แตะหัวไฟล์
// 🔴 ทุกฟังก์ชัน "คืน" คำปฏิเสธ {ok:false, code, message} ไม่ throw (server action ของ Next ปิดข้อความ error ใน production) ·
//    ขัดข้องที่ไม่คาดคิด = code INTERNAL (ต้นฉบับ console.error ฝั่งเซิร์ฟเวอร์ครั้งเดียว)
// 🔴 ผู้ขาย (actor) มาจากผู้เรียก: server action สร้างจาก membership ของ SESSION (register-actions.ts) — ที่นี่ตัดสินสิทธิ์จาก actor นั้น
//    ⇒ อ่านแคตตาล็อกตรงแบบอ่านอย่างเดียว ด้วยกติกามองเห็นเดียวกับ catalog.listForUnit (สาขา · ไม่เก็บถาวร · C3 คลังของสาขา)
//    ไม่เรียก listForUnit เพราะมันโหลด membership จาก DB ใหม่ตาม actorUserId (ไม่ใช่ actor ที่ส่งมา) และหน้าขายห้ามใช้
//    ตัวบ่งชี้ผู้เรียกระดับระบบ (F15.5) · การ "เขียน" แคตตาล็อกไม่มีในบล็อกนี้ (F15.1)
// 🔴 เงิน: ราคาอ่านจาก DB ใหม่ทุกครั้งทั้ง quote และ submit (ราคาที่ client ส่งมากับสินค้าแคตตาล็อกถูกเมิน) · สตางค์ Int ล้วน ·
//    ส่วนลดเกินเพดาน/เกินยอด = ปฏิเสธ · บิลจริงเดินผ่าน createSale เดิม (ตัดสต็อก · บัญชี · แต้ม · outbox เหมือนวันนี้ทุกประการ)
import { Prisma, type PosProduct, type PrismaClient } from "@prisma/client";
import { canAccessUnit, evaluate, permissionValue } from "@/lib/core/rbac";
import { createSale, MAX_GIFT_CARD_ROWS, PosSaleError, saleWalletCart, type CreateSaleInput, type SaleWalletCart } from "./service";
// POS P1.12 ▸ คูปองที่หน้าขาย (R6 · ตรวจบนฐานเดียวกับ createSale) · VAT ของยอดหลังสิทธิ์สมาชิก (สูตรเดียวกับ createSale) ◂
import * as couponSvc from "@/lib/modules/coupon/service";
import { splitIncludedVat } from "@/lib/money/vat";
import { isVatTreatment, productVatTreatment, splitBillVat, type VatTreatment } from "@/lib/money/vat-lines"; // ACC T1.8 ◂
import type { RegisterMemberGate, RegisterMemberQuote } from "./register-member";
// POS P1.7 ▸ ใบขอรับเงิน (pi_…) ใช้ในธุรกรรมขายของหน้าขาย · งานหลัง commit ชุดเดียวกับ createSale (ตัดสต็อก + ระบายคิว · มติ I) ◂
import { afterSaleCommitted, pendingStockParts, posDayStart, preverifySaleGiftPins } from "./service"; // POS P2.5 ▸ fix2 มติ 4: + preverifySaleGiftPins ◂
import { MAX_DEPOSIT_ROWS } from "./service"; // POS P2.9b ▸ มติ 4: มัดจำ ≤ 3 ใบต่อบิล ◂
import { callerTx } from "@/lib/core/caller-tx"; // HF-TX ▸ มุมมองธุรกรรมของผู้เรียก (ซ่อน $transaction) ◂
// POS P2.3 ▸ สูตร/BOM: สูตรที่ใช้จริงของแถว (อ่านอย่างเดียว) · กระจายสูตร/จำนวนหน่วยที่ทำได้ (บริสุทธิ์) ◂
import { loadRowRecipes } from "./recipe";
import { expandRecipe } from "./recipe-shared";
import { consumeSaleIntents, lockSaleIntents, type SaleIntentRef } from "./payment-intent";
import { isPaymentIntentId, parsePosIntentSettings } from "./payment-intent-shared"; // POS HF-PP ▸ + ตัวอ่านค่าตั้งเดียวกับ createPaymentIntent (scopeOf) ◂
import { posPaymentSettings, type PosPaymentSettings } from "./payment-settings";
// POS P1.9 ▸ กะของเครื่อง (S5/S6/S15) ◂
import { isShiftDeviceId, registerShiftStatus, resolveRegisterShift } from "./shift";
import { posDeviceRevoked, touchPosDevice } from "./device"; // POS P1.10 ▸ การ์ดเครื่องที่ถูกเพิกถอน + heartbeat ◂
import { ensureUnitChannels, resolveSaleChannel } from "./channel"; // POS P2.1 ▸ R10 ช่องทางของตะกร้า ◂ · POS P2.4 ▸ ช่องทางของบิลโต๊ะ (Q4) ◂
import { tableItemsHash } from "./table-shared"; // POS P2.4 ▸ แฮชชุดรายการของบิลโต๊ะ (CONTROLLER-DECISION 3) ◂
import { tableSplitSaleAmounts, tableSplitShareName } from "./table-split-shared"; // POS P2.5 ▸ บรรทัดส่วนแบ่ง + ยอดของใบตอนลงบิล ◂
import { CHANNEL_REF_MAX } from "./channel-shared"; // POS P2.1 ◂
// POS P2.2 ▸ ราคาตามช่องทาง/สาขา/ช่วงเวลา (R5 R6) — ชุดราคาโหลดครั้งเดียวต่อคำขอ · ตัวแก้บริสุทธิ์ price-shared.ts ◂
import { channelNotSold, loadPriceBook, priceBookValidUntil, priceOf, type PriceBook } from "./price";
import { priceRuleActiveUntil, type PriceSource } from "./price-shared";
// POS P1.15 ▸ โทเคนผู้ขาย (R3) · PIN ผู้จัดการ (R4) · สายอนุมัติส่วนลดเกินสิทธิ์ (R5/R6) ◂
import { createHash } from "node:crypto";
import { writeAudit } from "@/lib/core/audit";
import { staffActorFromToken, verifyManagerPin } from "./staff-pin";
import { TAX_INVOICE_MESSAGES, buyerTaxIdUnacked, parseAckCodes, parseTaxInvoiceBuyer, type TaxInvoiceBuyer } from "./tax-invoice-shared"; // POS P1.13 ▸ ผู้ซื้อของใบกำกับเต็มรูป ◂ · ACC T2.11 ▸ ไม่มีเลขผู้ซื้อ ◂
import { rememberBuyerForMember, taxInvoiceEligibleAtPay, taxInvoiceEligibleForSystem } from "./tax-invoice"; // POS P1.13 ▸ R6 · follow-up 3 · P1.13U มติ 2 ◂
import {
  POS_APPROVAL_MESSAGE,
  approvedDiscountOf,
  auditPinOverride,
  cancelOpenPosRequest,
  claimApprovedDiscount,
  discountRequestBySubmitKey,
  posApprovalPolicyExists,
  releasePosApprovalClaim,
  submitPosApproval,
} from "./pos-approval";
import { effectiveTrackStock, loadRowPortions, menuSoldOutIds, rowAvailable } from "./catalog";
import { priceCart, roundHalfUp, PRICE_MAX_SATANG, type PriceDiscount } from "./pricing-shared";
// POS P1.2 ▸ R10 ป้ายเครื่องชั่ง (ตัวถอดบริสุทธิ์ชุดเดียวกับจอ) ◂
import { parseWeighedBarcode, weighedBarcodeSettings, weighedGramsFromPrice, weighedPriceSatang, type WeighedBarcodeSettings } from "./scan-shared";
import {
  REGISTER_MAX_LINES,
  REGISTER_MAX_OPTIONS_PER_LINE,
  REGISTER_MAX_WEIGHT_GRAMS,
  REGISTER_MAX_PAY_METHODS,
  REGISTER_MAX_QTY,
  REGISTER_NOTE_MAX,
  REGISTER_REFERENCE_MAX,
  REGISTER_PAGE_MAX,
  REGISTER_PAGE_SIZE,
  REGISTER_PAY_TYPES,
  REGISTER_BARCODE_INDEX_MAX, // POS P5.3 fix1 ▸ CD-P53-O14 ◂
  type RegisterBarcodeIndexItem, // POS P5.3 fix1 ▸ CD-P53-O14 ◂
  type RegisterBarcodeIndexResult, // POS P5.3 fix1 ▸ CD-P53-O14 ◂
  REGISTER_MANUAL_MANAGER_MESSAGE, // POS HF-PP ▸ fix 1 ◂
  REGISTER_MANUAL_METHODS, // POS HF-PP2 ▸ ◂
  POS_DISCOUNT_CAPS_DEFAULT,
  posDiscountCaps,
  type PosDiscountCaps,
  type PosApprovalRefusal,
  type RegisterActor,
  type RegisterCatalogInput,
  type RegisterCatalogResult,
  type RegisterCategory,
  type RegisterCtx,
  type RegisterPayType,
  type RegisterProduct,
  type RegisterProductOptionsResult,
  type RegisterQuoteInput,
  type RegisterQuoteOverrideInput,
  type RegisterQuoteLine,
  type RegisterQuoteLineInput,
  type RegisterQuoteLineOption,
  type RegisterQuoteResult,
  type RegisterQuoteTotals,
  type RegisterQuoteChannel,
  type RegisterMemberConflict,
  type RegisterRefusal,
  type RegisterRefusalCode,
  type RegisterRole,
  type RegisterScanResult,
  type RegisterStatusResult,
  type RegisterSubmitInput,
  type RegisterSubmitResult,
  type RegisterVatConfigResult,
  type RegisterWeighedScan,
} from "./register-shared";
import { regResolveOptions } from "./register-shared"; // POS P2.7 ▸ CD4 มติ 9: ตัวตรวจตัวเลือกย้ายไป register-shared (ประตู QR สาธารณะใช้ตัวเดียวกัน) ◂
import type { RegOptChoice, RegOptGroup, RegPickedOption } from "./register-shared"; // POS P2.7 ▸ CD4 ◂
import { saleCreditTermsView } from "./credit-shared"; // POS P4.3 ▸ F-P3-16: วันครบกำหนดบนผลส่งบิลวางบิล ◂

/** ผู้เรียกส่ง PrismaClient ของตัวเองได้ (ข้อสอบยิงพร้อมกันบน connection แยกต่อคำขอ) — ไม่ส่ง = prisma ของแอป */
type RegDb = PrismaClient;

const REG_MESSAGE: Record<RegisterRefusalCode, string> = {
  NOT_FOUND: "ไม่พบสาขานี้ หรือบัญชีนี้ยังขายที่สาขานี้ไม่ได้",
  PERMISSION_DENIED: "บัญชีนี้ยังไม่มีสิทธิ์ทำรายการนี้ — ขอสิทธิ์จากเจ้าของร้าน",
  VALIDATION: "ข้อมูลที่ส่งมาไม่ถูกต้อง — ยังไม่ได้บันทึกอะไร",
  INVALID_LINE: "จำนวนหรือราคาไม่ถูกต้อง — ตรวจรายการอีกครั้ง",
  PRODUCT_NOT_FOUND: "มีสินค้าที่ไม่ได้ขายที่สาขานี้แล้ว — นำออกจากตะกร้าแล้วลองใหม่",
  PRODUCT_UNAVAILABLE: "สินค้านี้ปิดขายที่สาขานี้อยู่",
  OPTIONS_REQUIRED: "สินค้านี้ต้องเลือกตัวเลือกให้ครบก่อน",
  // POS P1.2 ▸ ตัวเลือก · ตัวแปร · สินค้าชั่ง ◂
  OPTIONS_INVALID: "ตัวเลือกไม่ถูกต้อง — เลือกตัวเลือกใหม่อีกครั้ง",
  OPTION_UNAVAILABLE: "ตัวเลือกนี้หมดชั่วคราว — เลือกตัวเลือกอื่น",
  VARIANT_REQUIRED: "เลือกขนาด/แบบของสินค้านี้ก่อน",
  WEIGHT_REQUIRED: "สินค้านี้ขายตามน้ำหนัก — สแกนป้ายชั่งหรือใส่น้ำหนักก่อน",
  MEMBER_NOT_FOUND: "ไม่พบสมาชิกนี้ในร้าน",
  MEMBER_RIGHTS_UNSUPPORTED: "สมาชิกคนนี้มีส่วนลดอัตโนมัติ — หน้าขายนี้ยังคิดสิทธิ์สมาชิกไม่ได้ ขายแบบไม่แนบสมาชิก หรือใช้หน้าขายเดิม",
  PRICE_NOT_SET: "สินค้านี้ยังไม่ตั้งราคา — ตั้งราคาที่หน้าสินค้าก่อน",
  PRICE_CHANGED: "ราคาบางรายการเปลี่ยน — ตรวจยอดใหม่แล้วชำระอีกครั้ง",
  PAYMENT_MISMATCH: "ยอดเงินไม่ตรงกับยอดบิลล่าสุด — ตรวจยอดใหม่แล้วชำระอีกครั้ง",
  IDEMPOTENCY_CONFLICT: "มีบิลของรายการนี้อยู่แล้ว — ตรวจบิลเดิมก่อน ห้ามขายซ้ำ",
  LINE_DISCOUNT_EXCEEDS_LINE: "ส่วนลดมากกว่าราคาของรายการ",
  BILL_DISCOUNT_EXCEEDS_TOTAL: "ส่วนลดท้ายบิลมากกว่ายอดบิล",
  DISCOUNT_EXCEEDS_LIMIT: "ส่วนลดเกินสิทธิ์ของบัญชีนี้ — ให้ผู้จัดการทำรายการนี้",
  TOO_MANY_LINES: `บิลหนึ่งใส่ได้ไม่เกิน ${REGISTER_MAX_LINES} รายการ — แยกเป็นบิลใหม่`,
  STOCK_INSUFFICIENT: "สินค้าในสต็อกไม่พอ",
  CONFLICT: "มีรายการนี้อยู่แล้ว",
  BUSY: "ระบบกำลังบันทึกบิลอื่นของสาขานี้อยู่ — ลองอีกครั้งด้วยบิลเดิม ระบบจะไม่เก็บเงินซ้ำ",
  INTERNAL: "ระบบขายขัดข้องชั่วคราว — ลองอีกครั้งด้วยบิลเดิม ระบบจะไม่เก็บเงินซ้ำ",
  UNKNOWN: "เกิดข้อผิดพลาด — ลองอีกครั้ง",
  ALREADY_RECALLED: "บิลที่พักนี้ถูกเรียกคืนไปแล้ว (อาจจากอีกเครื่อง)",
  UNIT_SYSTEM_MISMATCH: "เลือกจุดขายก่อน — สาขานี้ไม่ได้ผูกกับจุดขายนี้",
  SPLIT_INVALID: `แบ่งจ่ายได้ไม่เกิน ${REGISTER_MAX_PAY_METHODS} รายการ`,
  TIP_ACCOUNT_REQUIRED: "เปิดรับทิปไม่ได้ — เลือกบัญชีพักทิปในสมุดบัญชีที่เชื่อมกับจุดขายนี้ก่อน",
  // POS P1.9 ▸ กะ ◂
  SHIFT_REQUIRED: "เปิดกะก่อนเริ่มขาย",
  SHIFT_ALREADY_OPEN: "เครื่องนี้มีกะที่เปิดอยู่แล้ว",
  SHIFT_CLOSED: "กะนี้ปิดแล้ว",
  REASON_REQUIRED: "เงินขาด/เกินเกินเกณฑ์ — ใส่เหตุผลก่อนปิดกะ",
  DRAWER_INSUFFICIENT: "เงินในลิ้นชักไม่พอ",
  // POS P1.10 ▸ ทะเบียนเครื่อง ◂
  DEVICE_REVOKED: "เครื่องนี้ถูกเพิกถอนแล้ว — ใช้ขายไม่ได้ ติดต่อผู้จัดการ",
  DEVICE_LIMIT: "ลงทะเบียนเครื่องครบจำนวนที่แพ็กเกจให้แล้ว",
  DEVICE_NOT_FOUND: "ไม่พบเครื่องนี้ในสาขานี้",
  // POS P1.7 ▸ ใบขอรับเงิน (pi_…) ◂
  INTENT_NOT_FOUND: "ไม่พบรายการรับเงินนี้ที่สาขานี้ — สร้าง QR ใหม่",
  INTENT_NOT_PAID: "ยังไม่ได้รับเงินของรายการนี้ — รอเงินเข้า หรือยืนยันเองเมื่อเห็นเงินเข้า",
  INTENT_CONSUMED: "รายการรับเงินนี้ถูกใช้กับบิลอื่นไปแล้ว",
  INTENT_EXPIRED: "เงินเข้าเกิน 24 ชั่วโมงแล้ว — ใช้กับบิลไม่ได้ ให้ผู้จัดการจัดการเอง",
  AMOUNT_MISMATCH: "ยอดชำระไม่ตรงกับรายการรับเงิน — ตรวจยอดอีกครั้ง",
  // POS P1.15 ▸ PIN · โทเคนผู้ขาย · สายอนุมัติ (R9) ◂
  PIN_INVALID: "PIN ไม่ถูกต้อง",
  PIN_LOCKED: "PIN นี้ถูกล็อกชั่วคราวเพราะใส่ผิดหลายครั้ง — ให้ผู้จัดการปลดล็อก หรือรอ 15 นาที",
  PIN_THROTTLED: "ลองผิดหลายครั้ง — รอ 15 นาทีแล้วลองใหม่", // POS P1.18 ▸ K1 ◂
  PIN_TAKEN: "PIN นี้มีคนในสาขาใช้อยู่แล้ว — เลือก PIN อื่น",
  WEAK_PIN: "PIN นี้เดาง่ายเกินไป — เลือก PIN อื่น",
  STAFF_TOKEN_INVALID: "การเข้าใช้งานของพนักงานบนเครื่องนี้หมดอายุหรือไม่ถูกต้อง — ใส่ PIN อีกครั้ง",
  APPROVAL_REQUIRED: POS_APPROVAL_MESSAGE.APPROVAL_REQUIRED,
  PENDING_APPROVAL: POS_APPROVAL_MESSAGE.PENDING_APPROVAL,
  APPROVAL_MISMATCH: POS_APPROVAL_MESSAGE.APPROVAL_MISMATCH,
  ALREADY_SET: "ตั้ง PIN ไว้แล้ว — เปลี่ยน PIN ได้ที่ ตั้งค่า → พนักงาน", // POS P1.15U F1 (staff-pin.ts)
  // POS P1.13 ▸ ผู้ซื้อของใบกำกับเต็มรูป ◂
  TAX_ID_INVALID: TAX_INVOICE_MESSAGES.TAX_ID_INVALID,
  LEGAL_ACK_REQUIRED: TAX_INVOICE_MESSAGES.LEGAL_ACK_REQUIRED, // ACC T2.11 ◂
  NOT_ELIGIBLE: "ร้านนี้ยังออกใบกำกับภาษีไม่ได้ · ตรวจการเชื่อมบัญชี/เลขผู้เสียภาษี",
  // POS P1.12 ▸ สมาชิกที่ตะกร้า + สิทธิ์ที่จอชำระ (R16) ◂
  MEMBER_SYSTEM_MISSING: "สาขานี้ยังไม่ได้เปิดใช้ระบบสมาชิก — ขายแบบไม่แนบสมาชิก",
  MEMBER_SUSPENDED: "สมาชิกคนนี้ถูกระงับอยู่ — ใช้สิทธิ์สมาชิกกับบิลนี้ไม่ได้ ขายแบบไม่แนบสมาชิก",
  PHONE_INVALID: "เบอร์โทรไม่ถูกต้อง — กรอกเบอร์ 9–10 หลัก เช่น 0812345678",
  VOUCHER_INVALID: "ว่อชเชอร์ใบนี้ใช้กับบิลนี้ไม่ได้",
  VOUCHER_COUPON_CONFLICT: "ว่อชเชอร์ใบนี้ใช้ร่วมกับคูปองไม่ได้ — เลือกอย่างใดอย่างหนึ่ง",
  COUPON_INVALID: "คูปองนี้ใช้กับบิลนี้ไม่ได้",
  POINTS_DISABLED: "สาขานี้ยังไม่ได้เปิดใช้ระบบแต้ม — ใช้แต้มแลกส่วนลดไม่ได้",
  POINTS_BELOW_MIN: "แต้มที่ใช้ยังไม่ถึงขั้นต่ำของร้าน",
  POINTS_INSUFFICIENT: "แต้มคงเหลือของสมาชิกไม่พอ",
  POINTS_CAPPED: "ใช้แต้มเกินเพดานต่อบิลของร้าน — ปรับจำนวนแต้มตามที่ระบบแนะนำ",
  BENEFITS_EXCEED_TOTAL: "ส่วนลดรวมมากกว่ายอดบิล — ลดส่วนลดหรือสิทธิ์ที่เลือกก่อน",
  MEMBER_RIGHTS_CHANGED: "สิทธิ์ของสมาชิกเพิ่งเปลี่ยน (อาจถูกใช้กับบิลอื่น) — ตรวจยอดใหม่แล้วชำระอีกครั้ง ยังไม่ได้เก็บเงิน",
  // POS P2.1 ▸ ช่องทางขาย (R13) ◂
  CHANNEL_INVALID: "ช่องทางขายนี้ใช้ไม่ได้ (ไม่พบ ปิดอยู่ เก็บแล้ว หรือเป็นของสาขาอื่น) — ยังไม่ได้บันทึกบิล",
  CHANNEL_PAY_MISMATCH: "วิธีชำระไม่ตรงกับช่องทางขาย — ออเดอร์แพลตฟอร์มต้องชำระด้วย \"แพลตฟอร์ม\" เต็มยอด ช่องทางอื่นใช้ \"แพลตฟอร์ม\" ไม่ได้",
  CHANNEL_NOT_FOUND: "ไม่พบช่องทางขายนี้ในสาขานี้",
  CHANNEL_CODE_TAKEN: "รหัสช่องทางนี้มีอยู่แล้วในสาขานี้",
  CHANNEL_BUILTIN_LOCKED: "ช่องทางพื้นฐานแก้ส่วนนี้ไม่ได้",
  CHANNEL_LIMIT: "สาขานี้มีช่องทางขายครบ 30 ช่องทางแล้ว",
  // POS P2.2 ▸ R12 ◂
  CHANNEL_NOT_SOLD: "สินค้านี้ไม่ขายในช่องทางนี้ — เอาออกจากบิล หรือเปลี่ยนช่องทาง",
  PRICE_RULE_NOT_FOUND: "ไม่พบโปรราคานี้",
  PRICE_RULE_LIMIT: "ระบบนี้มีโปรราคาครบ 100 รายการแล้ว — เก็บถาวรโปรที่ไม่ใช้ก่อน",
  // POS P2.5 ▸ แยกบิล/ย้าย/รวมโต๊ะ (R11) ◂
  TABLE_SPLIT_OPEN: "โต๊ะนี้แยกบิลอยู่ — ชำระทีละใบ หรือยกเลิกการแยกบิลก่อน",
  TABLE_SPLIT_EXISTS: "โต๊ะนี้มีแผนแยกบิลอยู่แล้ว (อาจเพิ่งสร้างจากอีกเครื่อง) — โหลดแผนล่าสุดแล้วแก้ไขแทน",
  TABLE_SPLIT_LOCKED: "แผนแยกบิลนี้มีใบที่ชำระแล้ว — แก้หรือยกเลิกไม่ได้ (ยกเลิกบิลของใบนั้นก่อน)",
  TABLE_SPLIT_PART_PAID: "ใบนี้ชำระไปแล้ว (อาจจากอีกเครื่อง) — ยังไม่ได้เก็บเงินซ้ำ",
  TABLE_SPLIT_NOT_FOUND: "ไม่พบแผนแยกบิล/ใบนี้ในสาขานี้ (อาจถูกยกเลิกหรือแก้ไปแล้ว)",
  TABLE_BUSY: "โต๊ะปลายทางมีลูกค้าอยู่ — ใช้ 'รวมโต๊ะ' แทน",
  TABLE_HAS_DRAFT: "มีรอบร่างที่ยังไม่ส่งครัวมากกว่าหนึ่งโต๊ะ — ส่งครัวหรือทิ้งรอบร่างก่อนรวมโต๊ะ",
  // POS P2.4 ▸ โหมดโต๊ะ (R12) ◂
  TABLE_NOT_FOUND: "ไม่พบโต๊ะนี้ในสาขานี้",
  TABLE_INACTIVE: "โต๊ะนี้ปิดใช้งานอยู่ — เปิดใช้งานก่อน หรือเลือกโต๊ะอื่น",
  TABLE_SESSION_CLOSED: "โต๊ะนี้ปิดไปแล้ว — เปิดโต๊ะใหม่ก่อน",
  TABLE_EMPTY: "โต๊ะนี้ยังไม่มีรายการที่ส่งครัวและยังไม่จ่าย — ไม่มีอะไรให้เช็คบิล",
  TABLE_ITEMS_CHANGED: "รายการของโต๊ะเปลี่ยนระหว่างเช็คบิล (มีรอบใหม่ หรืออีกเครื่องจ่ายไปแล้ว) — ตรวจยอดใหม่ ยังไม่ได้เก็บเงิน",
  TABLE_HAS_UNPAID: "โต๊ะนี้ยังมีรายการค้างจ่าย — เช็คบิลก่อนปิดโต๊ะ",
  VERSION_CHANGED: "รอบร่างของโต๊ะนี้เพิ่งถูกแก้ ส่งครัว หรือทิ้งจากอีกเครื่อง — โหลดรอบร่างล่าสุดแล้วลองใหม่", // POS P2.4 ▸ fix 2 F1 ◂
  // POS P2.9 ▸ R11 ◂
  GIFT_CARD_NOT_FOUND: "ไม่พบบัตรของขวัญหมายเลขนี้ — ตรวจหมายเลขบนบัตรอีกครั้ง",
  GIFT_CARD_PIN: "PIN ของบัตรไม่ถูกต้อง — ยังไม่ได้เก็บเงิน",
  GIFT_CARD_LOCKED: "บัตรใบนี้ถูกระงับชั่วคราวเพราะใส่ PIN ผิดหลายครั้ง — รับเงินด้วยวิธีอื่น",
  GIFT_CARD_CHANGED: "ยอดหรือสถานะของบัตรเปลี่ยน — ค้นบัตรใหม่แล้วชำระอีกครั้ง ยังไม่ได้เก็บเงิน",
  TAX_INVOICE_NO_VAT_CARD: "บิลนี้ออกใบกำกับภาษีเต็มรูปไม่ได้ — ยอดทั้งบิลจ่ายด้วยบัตรแลกบริการที่เจ้าของเลือก \"ไม่คิด VAT ตอนใช้\" จึงไม่มี VAT ในบิล · เอาคำขอใบกำกับภาษีออกแล้วชำระใหม่ · ยังไม่ได้เก็บเงิน", // TAXOPT2 REVIEW-FIX N6 ◂
  GIFT_CARD_DECISION_REQUIRED: "บัตรแลกบริการใบนี้ขายตอนร้านยังไม่จด VAT — ให้เจ้าของร้านเลือกการคิด VAT ของบัตรใบนี้ที่หน้า Gift Card ก่อน · ยังไม่ได้เก็บเงิน", // TAXOPT2 ◂
  STORE_CREDIT_NOT_OWNER: "เครดิตร้านใช้ได้เฉพาะสมาชิกเจ้าของเครดิต — เลือกสมาชิกของบิลก่อน",
  // POS P2.9b ▸ R10 ◂
  DEPOSIT_NOT_FOUND: "ไม่พบมัดจำใบนี้ในสาขานี้ — ตรวจเลขใบรับมัดจำอีกครั้ง",
  DEPOSIT_NOT_OWNER: "มัดจำใบนี้เป็นของสมาชิกคนอื่น — ใช้ได้เฉพาะบิลของสมาชิกเจ้าของมัดจำ",
  DEPOSIT_EXCEEDS: "ยอดที่ใช้เกินมัดจำคงเหลือ (อาจเพิ่งถูกใช้จากอีกเครื่อง) — ค้นมัดจำใหม่แล้วชำระอีกครั้ง ยังไม่ได้เก็บเงิน",
  DEPOSIT_CLOSED: "มัดจำใบนี้ใช้หมดหรือคืนเงินไปแล้ว",
  DEPOSIT_LOCKED: "ใส่ 4 หลักท้ายของเบอร์ผิดหลายครั้ง — มัดจำใบนี้ถูกระงับชั่วคราว 15 นาที", // POS P2.9b ▸ fix2 มติ 3 ◂
  OFF_SCHEDULE: "ยังไม่อยู่ในเวลางานตามตาราง — ให้ผู้จัดการใส่ PIN เพื่ออนุญาต", // POS P3.5 ▸ CD-B2 REG_MESSAGE ◂
  ALREADY_CLOCKED: "ลงเวลานี้ไปแล้ววันนี้",
  NO_EMPLOYEE: "ผู้ใช้นี้ยังไม่ได้ผูกกับพนักงานในระบบพนักงาน (HR)",
  // POS P3.6 ▸ R15: วางบิล (เครดิตเทอม) · ลูกค้าองค์กร · ดีล
  CREDIT_DISABLED: "จุดขายนี้ยังไม่เปิดการวางบิล (เครดิตเทอม)",
  CREDIT_NOT_ALLOWED: "บริษัทนี้ยังไม่ได้เปิดวงเงินวางบิล — เลือกวิธีชำระอื่น หรือให้ผู้จัดการตั้งวงเงินก่อน",
  CREDIT_TERM_ZERO: "บริษัทนี้ตั้งเทอมเครดิตไว้ 0 วัน — วางบิลไม่ได้ ให้ชำระทันที",
  CREDIT_LIMIT_EXCEEDED: "ยอดนี้เกินวงเงินวางบิลของบริษัท — ให้ผู้จัดการใส่ PIN เพื่ออนุญาต หรือเลือกวิธีชำระอื่น",
  CREDIT_INVOICE_PAID: "ใบแจ้งหนี้ของบิลนี้รับชำระแล้ว — ยกเลิกบิลไม่ได้ ใช้การคืนเงินแทน",
  CUSTOMER_INVALID: "บริษัทของบิลไม่ถูกต้อง — เลือกบริษัทใหม่อีกครั้ง",
  DEAL_INVALID: "ดีลนี้ผูกกับบิลนี้ไม่ได้ (ไม่ใช่ดีลที่เปิดอยู่ของลูกค้าในบิล หรือคุณไม่มีสิทธิ์) — เลือกดีลใหม่ หรือขายโดยไม่ผูกดีล",
  // ◂ POS P3.6
};
const REG_ROLE_LABEL: Record<RegisterRole, string> = { OWNER: "เจ้าของร้าน", MANAGER: "ผู้จัดการ", STAFF: "แคชเชียร์" };

function regRefuse(code: RegisterRefusalCode, message?: string, lineIndex?: number): RegisterRefusal {
  return lineIndex === undefined ? { ok: false, code, message: message ?? REG_MESSAGE[code] } : { ok: false, code, message: message ?? REG_MESSAGE[code], lineIndex };
}
// POS P2.14 ▸ UI-9: คำปฏิเสธ PIN บัตรของขวัญบอกแถว (giftCardRow) + ครั้งที่เหลือ (attemptsLeft) — รหัสอื่นคืนตามเดิม ◂
function regPinRow(e: PosSaleError, r: RegisterRefusal): RegisterRefusal {
  // POS P3.6 ▸ R6 CD-4: CREDIT_LIMIT_EXCEEDED พกวงเงิน + ภาพหนี้จาก createSale — submit ตัดออกเมื่อผู้ขายไม่ถือ pos.credit.manage ◂
  if (e.code === "CREDIT_LIMIT_EXCEEDED") return { ...r, ...(e.limitSatang !== undefined ? { limitSatang: e.limitSatang } : {}), ...(e.exposureSatang !== undefined ? { exposureSatang: e.exposureSatang } : {}) };
  if (e.code !== "GIFT_CARD_PIN") return r;
  return { ...r, ...(e.giftCardRow !== undefined ? { giftCardRow: e.giftCardRow } : {}), ...(e.attemptsLeft !== undefined ? { attemptsLeft: e.attemptsLeft } : {}) };
}
const isRegRefusal = (v: unknown): v is RegisterRefusal => !!v && typeof v === "object" && (v as { ok?: unknown }).ok === false;
/** POS P1.12: คำปฏิเสธชุดข้อความเดียวกับหน้าขาย (register-member.ts ใช้ — MEMBER_NOT_FOUND ข้อความเดียวทุกทาง · 404-not-403) */
export function registerRefuse(code: RegisterRefusalCode, message?: string): RegisterRefusal {
  return regRefuse(code, message);
}
const regIsRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const regIsMoney = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= PRICE_MAX_SATANG;

/** ไม่มี NUL และเป็น UTF-16 ถูกรูป (กติกาเดียวกับ catalog R5 F2) */
function regCleanText(s: string): boolean {
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c === 0) return false;
    if (c >= 0xd800 && c <= 0xdbff) {
      const d = s.charCodeAt(i + 1);
      if (!(d >= 0xdc00 && d <= 0xdfff)) return false;
      i++;
    } else if (c >= 0xdc00 && c <= 0xdfff) return false;
  }
  return true;
}
/** id/คีย์: สตริงไม่ว่าง สะอาด ยาว ≤ 200 */
const regIsId = (v: unknown): v is string => typeof v === "string" && v.length > 0 && v.length <= 200 && regCleanText(v);
/**
 * R4 K1 (มติ R4.1): คีย์ของ client = [A-Za-z0-9_-] ยาว 8–100 เท่านั้น (UI ส่ง UUID) — ":" ไม่อยู่ในชุดอักษร ⇒ "reg2:…" จาก client = VALIDATION
 * เซิร์ฟเวอร์เก็บ/ค้นด้วย REG_KEY_PREFIX + คีย์ เสมอ ⇒ หน้าขายใหม่ไม่มีวันเจอหรือยึดคีย์ของโมดูลอื่น (hotel-sale-… · rental-… · booking-deposit-…)
 * 🔴 actions/pos.ts (หน้าขายเดิม) ยังมีรูเดิม — ไม่แตะใน P1.3 (O23 แยก hotfix)
 */
const regIsIdemKey = (v: unknown): v is string => typeof v === "string" && /^[A-Za-z0-9_-]{8,100}$/.test(v);
/** namespace ของคีย์หน้าขายใหม่ใน PosSale.idempotencyKey (ตายตัว — มติ R4.1 ข้อ 2) */
export const REG_KEY_PREFIX = "reg2:"; // POS P2.14 ▸ fix1 F7: export (REST ใช้ค่าเดียวกัน) ◂
/** คีย์ของออบเจกต์อยู่ในรายการที่รู้จักทั้งหมดไหม (คีย์แปลกปลอม = VALIDATION ไม่เงียบทิ้ง) */
const regOnlyKeys = (o: Record<string, unknown>, allowed: ReadonlySet<string>) => Object.keys(o).every((k) => allowed.has(k));

/** ขอบของทุกฟังก์ชันในบล็อกนี้ — error ที่ไม่คาดคิด = INTERNAL (คืน ไม่ throw) */
async function regGuard<T>(name: string, body: () => Promise<T>): Promise<T | RegisterRefusal> {
  try {
    return await body();
  } catch (e) {
    console.error(`[pos/register] ${name} INTERNAL`, e);
    return regRefuse("INTERNAL");
  }
}

// ── ขอบเขตของคำขอ: ร้าน + ระบบ POS + สาขา + ผู้ขาย (404 ไม่ใช่ 403 · มติ R8) ──
type RegScope = { tenantId: string; systemId: string; unitId: string; unitName: string; unitInv: string | null; actor: RegisterActor; /** POS P2.13 ▸ ผู้ขายผ่าน REST (keyId) ◂ */ apiKeyId?: string | null };

// POS P2.13 ▸ มติ 3 6 (CD5): ผู้ขายผ่าน REST /api/v1/pos — `apiKeyId` อยู่ใน ctx ที่เซิร์ฟเวอร์ประกอบเอง (pos/api/ops · ไม่มาจาก body ของคำขอ:
//   ตัวแกะคำขอรับเฉพาะคีย์ใน REG_SUBMIT_KEYS) ⇒ บิล sourceModule "API" + sourceId = keyId · คำขอซ้ำเทียบที่มา API ·
//   กะ = กติกา "ทางอื่น" ของ createSale (bindSaleShift · requiredOtherSources) แทนกะของเครื่อง · `apiShiftId` = กะที่ผู้เรียกระบุ (ต้อง OPEN ในสาขาเดียวกัน) ◂
export type RegisterApiCtx = RegisterCtx & { apiKeyId?: string; apiShiftId?: string };
const regApiKeyOf = (ctx: unknown): string | null => (regIsRecord(ctx) && regIsId(ctx.apiKeyId) ? ctx.apiKeyId : null);
const regApiShiftOf = (ctx: unknown): string | undefined => (regIsRecord(ctx) && regIsId(ctx.apiShiftId) ? ctx.apiShiftId : undefined);
const regSaleSource = (s: RegScope): string => (s.apiKeyId ? "API" : "POS");
// ◂ POS P2.13
// POS P3.4 ▸ R5–R9 (มติ 3 10 12 · CD-4 CD-12): บิลออฟไลน์ที่ซิงก์ — ผู้ส่งเดียว = pos/offline-sync.ts ผ่าน registerOfflineCtx (คีย์ Symbol ของโมดูลนี้ ⇒
//   มาจาก body ของคำขอ / server action / JSON ไม่ได้) · facade ตัดสินนาฬิกา · กะที่บันทึก · เครื่องถูกเพิกถอน ณ soldAt · โทเคน ณ soldAt · ผู้ขาย · snapshot มาแล้ว ·
//   ที่นี่: คิดราคา ณ soldAt (กติกาโปร ณ เวลาขาย) → ไม่ตรงยอดที่เครื่องอ้างแต่ตรงราคา snapshot ของเครื่อง = ขายที่ราคานั้น + drift → ไม่ตรงทั้งคู่ =
//   PRICE_CHANGED (facade แปลเป็น PRICE_MISMATCH) · กะ = ที่เครื่องบันทึก (null = นอกกะ · createSale ล็อก + ตรวจ OPEN ซ้ำ) · ไม่ใช้ด่านเครื่องถูกเพิกถอน "ตอนนี้" ·
//   ปฏิเสธใด ๆ ของการคิดราคา = คืนทันที (ไม่พักบิล/ไม่มี PIN ผู้จัดการตอนซิงก์) · ไม่ออกตั๋วครัว (ครัวทำไปแล้วตอนขาย) · createSale ได้ offline {ref, soldAt}
export type RegisterOfflineDrift = { totalAtSoldAtSatang: number | null; snapshotTotalSatang: number; lines: { productId: string; priceAtSoldAtSatang: number | null; snapshotPriceSatang: number }[] };
export type RegisterOfflineSubmit = {
  ref: string;
  soldAt: Date;
  shiftId: string | null;
  /** ราคาจาก PosOfflineSnapshot ของเครื่อง (productId | choiceId → สตางค์) · null = ไม่มีหลักฐาน (ไม่มีทางที่สอง) */
  snapshotPrices: ReadonlyMap<string, number> | null;
  /** ผลขาออก: บรรทัดที่ราคา ณ soldAt ≠ ราคา snapshot เมื่อบิลถูกขายด้วยราคา snapshot · null = ไม่มี drift */
  drift?: RegisterOfflineDrift | null;
  // POS P3.4 ▸ fix1 N3 (CD-P34g): เวลาราคา — nowMs = เวลาซิงก์ · priceAtSyncSatang (ขาออก · audit) = ยอดของตะกร้าเดียวกัน ณ เวลาซิงก์ ·
  //   windowReview (ขาออก) = ราคา ณ soldAt (มีโปรตามเวลา) ถูกกว่าราคาตอนซิงก์ และซิงก์ช้ากว่า 30 นาที ⇒ ไม่ขาย ส่งคิวผู้จัดการ · skipWindowReview = ผู้จัดการรับ
  nowMs?: number;
  priceAtSyncSatang?: number | null;
  windowReview?: boolean;
  skipWindowReview?: boolean;
  /** POS P3.4 ▸ fix2 N6: soldAt อยู่หลัง priceValidUntil ของ snapshot (ช่วงผ่อน 15 นาที) — ทางราคา snapshot ก็ต้องผ่านการตรวจช่วงเวลาราคา */
  snapshotPastPvu?: boolean;
  /** POS P3.4 ▸ fix2 N7: ผู้ขายที่เครื่องอ้าง (ไม่มีโทเคน) ≠ ผู้ซิงก์ — เพดานส่วนลด/ราคาเปิด = ต่ำกว่าของสองคน */
  capActor?: RegisterActor | null;
};
const REG_OFFLINE_WINDOW_REVIEW_MS = 30 * 60_000; // POS P3.4 ▸ fix1 N3 (ในบล็อก R5–R9)
const REG_OFFLINE: unique symbol = Symbol("pos.register.offline");
/** ctx ของบิลออฟไลน์ (สำเนา ctx + ข้อมูลออฟไลน์ใต้คีย์ Symbol) — offline-sync.ts เท่านั้น */
export function registerOfflineCtx<C extends RegisterCtx>(ctx: C, off: RegisterOfflineSubmit): C {
  return Object.assign({ ...ctx }, { [REG_OFFLINE]: off });
}
const regOfflineOf = (ctx: unknown): RegisterOfflineSubmit | null => {
  const v = regIsRecord(ctx) ? (ctx as unknown as Record<symbol, unknown>)[REG_OFFLINE] : undefined;
  return regIsRecord(v) ? (v as unknown as RegisterOfflineSubmit) : null;
}; // ◂

function regActorOf(a: unknown): RegisterActor | null {
  if (!regIsRecord(a) || !regIsId(a.userId)) return null;
  if (a.role !== "OWNER" && a.role !== "MANAGER" && a.role !== "STAFF") return null;
  if (!Array.isArray(a.unitAccess) || !a.unitAccess.every((x) => typeof x === "string")) return null;
  if (!regIsRecord(a.permissions)) return null;
  return { userId: a.userId, role: a.role, unitAccess: [...(a.unitAccess as string[])], permissions: a.permissions };
}

/**
 * ctx ผิดรูป / ระบบไม่ใช่ POS ที่เปิดใช้งานของร้านนี้ / สาขาไม่ผูกระบบนี้ / สาขาเก็บถาวร / ผู้ขายเข้าสาขาไม่ได้ = NOT_FOUND
 * · actor ผิดรูป หรือไม่มี pos.sale.create ที่สาขานี้ = PERMISSION_DENIED (ด่านเดียวกับหน้า posRegisterView)
 */
async function regScope(db: RegDb, ctx: unknown, actorRaw: unknown, perms: readonly string[] = REG_SELL_PERMS): Promise<RegScope | RegisterRefusal> {
  if (!regIsRecord(ctx) || !regIsId(ctx.tenantId) || !regIsId(ctx.systemId) || !regIsId(ctx.unitId)) return regRefuse("NOT_FOUND");
  const { tenantId, systemId, unitId } = ctx as RegisterCtx;
  const actor = regActorOf(actorRaw);
  if (!actor) return regRefuse("PERMISSION_DENIED");
  const [sys, link, unit, inv] = await Promise.all([
    db.appSystem.findFirst({ where: { id: systemId, tenantId, type: "POS", active: true }, select: { id: true } }),
    db.appSystemUnit.findUnique({ where: { tenantId_unitId_type: { tenantId, unitId, type: "POS" } }, select: { systemId: true } }),
    db.businessUnit.findFirst({ where: { id: unitId, tenantId, status: { not: "ARCHIVED" } }, select: { id: true, name: true } }),
    db.appSystemUnit.findUnique({ where: { tenantId_unitId_type: { tenantId, unitId, type: "INVENTORY" } }, select: { systemId: true } }),
  ]);
  if (!sys || !link || link.systemId !== systemId || !unit) return regRefuse("NOT_FOUND");
  if (!canAccessUnit(actor, unitId)) return regRefuse("NOT_FOUND");
  // POS P2.4 ▸ perms = สิทธิ์ใดสิทธิ์หนึ่งที่ต้องมี (ปริยาย pos.sale.create เหมือนเดิม · ผังโต๊ะ = pos.sale.create หรือ pos.sale.read · CONTROLLER-DECISION 7) ◂
  if (!perms.some((action) => evaluate(actor, { module: "pos", action, unitId }))) return regRefuse("PERMISSION_DENIED");
  return { tenantId, systemId, unitId, unitName: unit.name, unitInv: inv?.systemId ?? null, actor, apiKeyId: regApiKeyOf(ctx) /* POS P2.13 ◂ */ };
}
const REG_SELL_PERMS: readonly string[] = ["pos.sale.create"];
// POS HF-PP ▸ (มติ 3) วิธีจ่ายที่ "รับเงินแล้ว" ได้โดยไม่มีใบขอรับเงิน = ต้องผ่านด่าน manualConfirmRequiresManager ที่ submit ·
//   เจ้าของร้านค้านเรื่องบัตร = ถอด "CARD" ออกจากชุดนี้ที่เดียว (POS-OWNER-PENDING · P1.7) · ข้อความ = payment-intent.ts confirmPaymentIntentManual ◂
const REG_MANUAL_METHODS = REGISTER_MANUAL_METHODS; // POS HF-PP2 ▸ ชุดเดียวกับ payOrder (register-shared · มติ §9 ข้อ 2) ◂
const REG_MANUAL_MANAGER_MESSAGE = REGISTER_MANUAL_MANAGER_MESSAGE; // POS HF-PP ▸ fix 1: ข้อความชุดเดียวกับที่จอใช้แปลงเป็นคีย์ (register-shared) ◂

// ── กติกามองเห็นสินค้า (ชุดเดียวกับ catalog.listForUnit) ──
function regVisibleWhere(s: RegScope): Prisma.Sql {
  const wh = s.unitInv
    ? Prisma.sql`(p."invItemId" IS NULL OR EXISTS (SELECT 1 FROM "InvItem" w WHERE w.id = p."invItemId" AND w."tenantId" = ${s.tenantId} AND w."systemId" = ${s.unitInv}))`
    : Prisma.sql`p."invItemId" IS NULL`;
  // P1.2 R2 F1: ชุด (BUNDLE) ขายได้เฉพาะสาขาที่ส่วนประกอบทุกชิ้นอยู่ในคลังของสาขานั้น — สาขาไม่มีคลัง = ขายได้เฉพาะชุดที่ไม่มีส่วนประกอบ
  //   (ไม่ผ่าน = มองไม่เห็น: กริด/ค้นหา/สแกนไม่ขึ้น · quote/submit = PRODUCT_NOT_FOUND)
  const bundleOk = s.unitInv
    ? Prisma.sql`NOT EXISTS (SELECT 1 FROM "RecipeLine" r WHERE r."productId" = p.id AND r."tenantId" = ${s.tenantId}
        AND NOT EXISTS (SELECT 1 FROM "InvItem" ci WHERE ci.id = r."invItemId" AND ci."tenantId" = ${s.tenantId} AND ci."systemId" = ${s.unitInv}))`
    : Prisma.sql`NOT EXISTS (SELECT 1 FROM "RecipeLine" r WHERE r."productId" = p.id AND r."tenantId" = ${s.tenantId})`;
  // POS P2.3 ▸ R4 มติ Q4: เมนูที่ตัดตามสูตร (เจ้าของสูตร bomEnabled · ตัวแปรไม่มีสูตรเอง = สูตรแม่ · มติ 3) กติกาเดียวกับชุด — วัตถุดิบฐานนอกคลังของสาขา
  //   (หรือสาขาไม่มีคลัง) = มองไม่เห็น · ไม่มีการขายแล้วตัดไม่ครบเงียบ ๆ · เมนูที่ bomEnabled ปิด (สูตร backfill เดิม) = เหมือนเดิมทุกประการ ◂
  const menuRecipeLines = Prisma.sql`SELECT 1 FROM "RecipeLine" r JOIN "PosProduct" o ON o.id = r."productId"
        WHERE r."tenantId" = ${s.tenantId} AND o."tenantId" = ${s.tenantId} AND o."bomEnabled"
          AND (r."productId" = p.id OR (p."parentId" IS NOT NULL AND r."productId" = p."parentId"
            AND NOT EXISTS (SELECT 1 FROM "RecipeLine" r2 WHERE r2."productId" = p.id AND r2."tenantId" = ${s.tenantId})))`;
  const menuOk = s.unitInv
    ? Prisma.sql`NOT EXISTS (${menuRecipeLines}
        AND NOT EXISTS (SELECT 1 FROM "InvItem" ci WHERE ci.id = r."invItemId" AND ci."tenantId" = ${s.tenantId} AND ci."systemId" = ${s.unitInv}))`
    : Prisma.sql`NOT EXISTS (${menuRecipeLines})`;
  // P1.2 R6: แม่เก็บถาวร = ตัวแปรขายไม่ได้ (PRODUCT_NOT_FOUND · สแกน none)
  return Prisma.sql`p."tenantId" = ${s.tenantId} AND p."systemId" = ${s.systemId} AND p."archivedAt" IS NULL
    AND (p."unitId" IS NULL OR p."unitId" = ${s.unitId}) AND ${wh}
    AND (p."kind" <> 'BUNDLE' OR ${bundleOk})
    AND (p."kind" <> 'MENU' OR ${menuOk})
    AND (p."parentId" IS NULL OR EXISTS (SELECT 1 FROM "PosProduct" pp WHERE pp.id = p."parentId" AND pp."tenantId" = ${s.tenantId} AND pp."archivedAt" IS NULL))`;
}
// POS P2.14 ▸ ORD-1 (O5): กติกามองเห็นสินค้าของหน้าขาย (regVisibleWhere · คลังของสาขา C3 · สินค้าของสาขา · ชุด/สูตร · แม่เก็บถาวร) สำหรับประตูที่ไม่ผ่านหน้าขาย
//   (ประตูเว็บร้าน ingestInTx) — คืน id ที่มองเห็นได้ที่สาขานี้ · อ่านอย่างเดียว · ใช้ client/tx ของผู้เรียก ◂
export async function registerVisibleProductIds(db: Pick<Prisma.TransactionClient, "appSystemUnit" | "$queryRaw">, s: { tenantId: string; systemId: string; unitId: string }, ids: string[]): Promise<Set<string>> {
  const want = [...new Set(ids.filter((x) => regIsId(x)))];
  if (!want.length) return new Set();
  const inv = await db.appSystemUnit.findUnique({ where: { tenantId_unitId_type: { tenantId: s.tenantId, unitId: s.unitId, type: "INVENTORY" } }, select: { systemId: true } });
  const scope = { tenantId: s.tenantId, systemId: s.systemId, unitId: s.unitId, unitName: "", unitInv: inv?.systemId ?? null } as RegScope;
  const rows = await db.$queryRaw<{ id: string }[]>`SELECT p.id FROM "PosProduct" p WHERE ${regVisibleWhere(scope)} AND p.id = ANY(${want}::text[])`;
  return new Set(rows.map((r) => r.id));
}
const regLike = (q: string) => `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

type RegCursor = { n: string; i: string };
const regEncodeCursor = (p: { name: string; id: string }) => Buffer.from(JSON.stringify({ n: p.name, i: p.id })).toString("base64url");
function regDecodeCursor(v: string): RegCursor | null {
  try {
    const o: unknown = JSON.parse(Buffer.from(v, "base64url").toString("utf8"));
    if (regIsRecord(o) && typeof o.n === "string" && typeof o.i === "string" && regCleanText(o.n) && regIsId(o.i)) return { n: o.n, i: o.i };
  } catch {
    /* ผิดรูป */
  }
  return null;
}

async function regRowsInOrder(db: RegDb, tenantId: string, ids: string[]): Promise<PosProduct[]> {
  if (!ids.length) return [];
  const rows = await db.posProduct.findMany({ where: { tenantId, id: { in: ids } } });
  const byId = new Map(rows.map((r) => [r.id, r]));
  return ids.flatMap((id) => (byId.has(id) ? [byId.get(id)!] : []));
}

/** POS P2.2 ▸ ชุดราคาของแถวสินค้า ณ `at` (แถวราคา + กติกาที่อาจเกี่ยว · 1 ครั้งต่อคำขอ) ◂ */
function regPriceBook(db: RegDb, s: RegScope, rows: PosProduct[], at: Date = new Date()): Promise<PriceBook> {
  return loadPriceBook(db, { tenantId: s.tenantId, systemId: s.systemId, unitId: s.unitId }, rows, at);
}

/** แถว → สินค้าบนกริด (สเปก §3.2 + Q6 Q9 · trackStock แบบ C2 ผ่าน effectiveTrackStock ของ catalog) · POS P2.2 R6: ราคาไทล์ = ราคาจริงของหน้าร้าน ณ `book.at` */
async function regViews(db: RegDb, s: RegScope, rows: PosProduct[], book?: PriceBook): Promise<RegisterProduct[]> {
  if (!rows.length) return [];
  const pb = book ?? (await regPriceBook(db, s, rows));
  const ids = rows.map((r) => r.id);
  const invIds = [...new Set(rows.map((r) => r.invItemId).filter((x): x is string => !!x))];
  // P1.2 R6: ตัวแปรใช้กลุ่มตัวเลือกของแม่ (P6) และราคาแม่เมื่อไม่ตั้งราคาเอง (P5)
  const parentIds = [...new Set(rows.map((r) => r.parentId).filter((x): x is string => !!x))];
  const ownerIds = [...new Set(rows.map((r) => r.parentId ?? r.id))];
  const [items, links, menuSoldOut, parents, kids] = await Promise.all([
    invIds.length ? db.invItem.findMany({ where: { tenantId: s.tenantId, id: { in: invIds } }, select: { id: true, onHand: true, barcode: true, sku: true } }) : Promise.resolve([]),
    db.posProductOptionGroup.findMany({ where: { tenantId: s.tenantId, productId: { in: ownerIds } }, select: { productId: true, groupId: true } }),
    // P1.1b มติ 3 (merge): แถว MENU ใช้ความพร้อมขายสดจาก MenuItem — กติกาเดียวกับ catalog.listForUnit (S1.27)
    menuSoldOutIds(s.tenantId, rows, db),
    parentIds.length ? db.posProduct.findMany({ where: { tenantId: s.tenantId, id: { in: parentIds } }, select: { id: true, basePriceSatang: true, soldByWeight: true } }) : Promise.resolve([]),
    // P1.2 R6: ตัวแปรที่ขายได้ที่สาขานี้ (กติกามองเห็นเดียวกัน) ต่อแม่
    db.$queryRaw<{ id: string; n: number }[]>`SELECT p."parentId" AS id, count(*)::int AS n FROM "PosProduct" p
      WHERE ${regVisibleWhere(s)} AND p."parentId" = ANY(${ids}::text[]) GROUP BY p."parentId"`,
  ]);
  const parentPrice = new Map(parents.map((p) => [p.id, p.basePriceSatang]));
  const parentWeighed = new Set(parents.filter((p) => p.soldByWeight).map((p) => p.id));
  const ruleById = new Map(pb.rules.map((r) => [r.id, r]));
  const kidCount = new Map(kids.map((k) => [k.id, Number(k.n)]));
  const groupIds = [...new Set(links.map((l) => l.groupId))];
  const groups = groupIds.length
    ? await db.menuOptionGroup.findMany({ where: { tenantId: s.tenantId, id: { in: groupIds }, archivedAt: null }, select: { id: true, minSelect: true } })
    : [];
  const itemById = new Map(items.map((i) => [i.id, i]));
  const groupById = new Map(groups.map((g) => [g.id, g]));
  // AUTO ต้องรู้ว่า "เคยเคลื่อนไหว" ไหม — ถามเฉพาะแถว AUTO ที่ onHand = 0 ในคลังของสาขานี้ (แบบเดียวกับ catalog.toViews)
  const needMove = rows
    .filter((r) => r.trackStock === null && r.kind === "PRODUCT" && !!r.invItemId && itemById.get(r.invItemId)?.onHand === 0)
    .map((r) => r.invItemId as string);
  const moved =
    needMove.length && s.unitInv
      ? await db.$queryRaw<{ id: string }[]>`SELECT i.id FROM "InvItem" i WHERE i.id = ANY(${needMove}::text[]) AND i."tenantId" = ${s.tenantId}
          AND EXISTS (SELECT 1 FROM "InvMovement" m WHERE m."itemId" = i.id AND m."tenantId" = ${s.tenantId} AND m."systemId" = ${s.unitInv} LIMIT 1)`
      : [];
  const movedSet = new Set(moved.map((m) => m.id));
  // POS P2.3 ▸ R9: แถวที่ตัดตามสูตร (ชุด · เมนู bomEnabled) → "เหลือ N" = จำนวนหน่วยที่ทำได้ min ⌊onHand/qty⌋ ของสูตรฐานในคลังของสาขา (แสดงผลอย่างเดียว · CD6) ◂
  const rowRecipes = await loadRowRecipes(db, s.tenantId, rows);
  // fix round 1 (รีวิว F3): ตัวคำนวณเดียวกับ catalog.listForUnit — ส่วนประกอบชุดที่ไม่ติดตามสต็อก (C2) = ไม่รู้ ⇒ null ◂
  const portionsOf = await loadRowPortions(db, s.tenantId, s.systemId, s.unitInv, rows, rowRecipes);
  // POS P2.6 ▸ CD 8: เวลา/แหล่งของ 86 ที่ครัว/ผู้จัดการแจ้ง (PosAvailabilityMark) — ไทล์ "หมด · ครัวแจ้ง HH:MM" (ใส่คีย์เฉพาะแถวที่มี mark) ◂
  const marks = new Map(
    (await db.posAvailabilityMark.findMany({ where: { tenantId: s.tenantId, unitId: s.unitId, productId: { in: ids } }, select: { productId: true, source: true, markedAt: true } })).map((m) => [m.productId, { source: m.source, at: m.markedAt.toISOString() }]),
  );
  return rows.map((p) => {
    const inv = p.invItemId ? itemById.get(p.invItemId) : undefined;
    const ts = effectiveTrackStock(p, inv ? { hasMovement: movedSet.has(inv.id), onHand: inv.onHand } : null);
    const grp = links.filter((l) => l.productId === (p.parentId ?? p.id)).map((l) => groupById.get(l.groupId)).filter((g): g is { id: string; minSelect: number } => !!g);
    const portions = portionsOf(p.id);
    const stockLeft = portions !== null ? portions : ts.trackStock && inv ? inv.onHand : null;
    const unavailable = !rowAvailable(p, s.unitId, menuSoldOut);
    // มติ 3.1 ข้อ 12: ปิดขายมือชนะหมดสต็อก
    const soldOutReason = unavailable ? ("UNAVAILABLE" as const) : stockLeft !== null && stockLeft <= 0 ? ("NO_STOCK" as const) : null;
    const images = Array.isArray(p.images) ? p.images.filter((x): x is string => typeof x === "string") : [];
    // POS P2.2 ▸ R6: ราคาไทล์ของหน้าร้าน (STORE) — สินค้าชั่ง = ราคาต่อกก. เดิม (CD7) · ไม่ตั้งราคา = null · ไม่ขายหน้าร้าน = null (listPriceSatang ยังบอกราคาปกติ) ◂
    const own = p.basePriceSatang ?? (p.parentId ? (parentPrice.get(p.parentId) ?? null) : null);
    const weighed = p.soldByWeight || (p.basePriceSatang === null && !!p.parentId && parentWeighed.has(p.parentId));
    const rp = weighed ? null : priceOf(pb, p, "STORE");
    const tileRule = rp?.ok && rp.ruleId ? ruleById.get(rp.ruleId) : undefined;
    const tilePrice: { priceSatang: number | null; listPriceSatang: number | null; priceSource: PriceSource | null; priceRule: { id: string; name: string; endsAt: string | null } | null } = weighed
      ? { priceSatang: own, listPriceSatang: null, priceSource: own === null ? null : "WEIGHED", priceRule: null }
      : rp?.ok
        ? {
            priceSatang: rp.priceSatang,
            listPriceSatang: rp.listPriceSatang,
            priceSource: rp.source,
            priceRule: rp.ruleId ? { id: rp.ruleId, name: rp.ruleName ?? "", endsAt: tileRule ? (priceRuleActiveUntil(tileRule, pb.at)?.toISOString() ?? null) : null } : null,
          }
        : { priceSatang: null, listPriceSatang: rp?.code === "CHANNEL_NOT_SOLD" ? own : null, priceSource: null, priceRule: null };
    // รีวิว F6: ไม่ขายหน้าร้าน (แถว STORE ที่ชนะเป็นไม่ขาย) — รวมสินค้าไม่ตั้งราคาฐาน (listPriceSatang null) · จอแสดง "ไม่ขายหน้าร้าน" ไม่เปิดราคาเปิด
    const tileNotSold = !weighed && !!rp && !rp.ok && (rp.code === "CHANNEL_NOT_SOLD" || (rp.code === "PRICE_NOT_SET" && channelNotSold(pb, p, "STORE")));
    return {
      id: p.id,
      invItemId: p.invItemId,
      name: p.name,
      nameEn: p.nameEn,
      kind: p.kind,
      categoryId: p.categoryId,
      // P1.2 P5: ตัวแปรที่ไม่ตั้งราคา = ราคาแม่ (สินค้าชั่ง = ราคาต่อกิโลกรัม) · POS P2.2 R6: = ราคาหน้าร้านหลังชั้นราคา (สาขา/ช่องทาง STORE/โปร) ◂
      priceSatang: tilePrice.priceSatang,
      sku: inv?.sku ?? null,
      barcode: p.barcode ?? inv?.barcode ?? null,
      imageUrl: images[0] ?? null,
      optionGroupCount: grp.length,
      requiredOptionGroupCount: grp.filter((g) => g.minSelect >= 1).length,
      parentId: p.parentId,
      variantCount: kidCount.get(p.id) ?? 0,
      soldByWeight: p.soldByWeight,
      ...(productVatTreatment(p) !== "STANDARD" ? { vatTreatment: productVatTreatment(p) } : {}), // ACC T1.8 ▸ จอขายรู้ว่าต้องรอยอดจากเซิร์ฟเวอร์ ◂
      soldOut: soldOutReason !== null,
      soldOutReason,
      ...(soldOutReason === "UNAVAILABLE" && marks.has(p.id) ? { soldOutMark: marks.get(p.id) } : {}), // POS P2.6 ▸ CD 8 ◂
      stockLeft,
      trackStock: ts.trackStock,
      trackStockMode: ts.mode,
      // POS P2.2 ▸ R6 ◂
      listPriceSatang: tilePrice.listPriceSatang,
      priceSource: tilePrice.priceSource,
      priceRule: tilePrice.priceRule,
      notSold: tileNotSold,
    };
  });
}

// ── POS P1.2 ▸ ตัวช่วยอ่านตัวเลือก/ตัวแปร/ค่าตั้งป้ายชั่ง (อ่านอย่างเดียว · ใช้ร่วม quote/submit/สแกน/ป๊อปโอเวอร์) ◂ ──

/**
 * กลุ่มตัวเลือกที่ผูกกับสินค้า (owner = แม่ของตัวแปร หรือตัวเอง) อ่านสดจาก MenuOptionGroup/Choice (brief §3 · ไม่มีสำเนา):
 * ตามลำดับผูก · เฉพาะกลุ่มของร้านนี้ที่ไม่เก็บถาวร · ตัวเลือกที่ไม่เก็บถาวร (86 ยังอยู่ — ผู้เรียกตัดสิน)
 */
async function regOptionCatalog(db: RegDb, tenantId: string, ownerIds: string[]): Promise<Map<string, RegOptGroup[]>> {
  const out = new Map<string, RegOptGroup[]>();
  if (!ownerIds.length) return out;
  const links = await db.posProductOptionGroup.findMany({
    where: { tenantId, productId: { in: ownerIds } },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }, { id: "asc" }],
    select: { productId: true, groupId: true },
  });
  const gids = [...new Set(links.map((l) => l.groupId))];
  const groups = gids.length
    ? await db.menuOptionGroup.findMany({
        where: { tenantId, id: { in: gids }, archivedAt: null },
        select: {
          id: true, name: true, nameEn: true, minSelect: true, maxSelect: true,
          choices: { where: { archivedAt: null }, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }, { id: "asc" }], select: { id: true, name: true, nameEn: true, priceDelta: true, isDefault: true, isOutOfStock: true } },
        },
      })
    : [];
  const byId = new Map(groups.map((g) => [g.id, g]));
  for (const l of links) {
    const g = byId.get(l.groupId);
    if (g) out.set(l.productId, [...(out.get(l.productId) ?? []), g]);
  }
  return out;
}



/** ตัวแปรของแม่ที่ขายได้ที่สาขานี้ (กติกามองเห็นเดียวกับกริด) เรียงชื่อ+id */
async function regChildViews(db: RegDb, s: RegScope, parentId: string): Promise<RegisterProduct[]> {
  const ids = await db.$queryRaw<{ id: string }[]>`SELECT p.id FROM "PosProduct" p WHERE ${regVisibleWhere(s)} AND p."parentId" = ${parentId} ORDER BY p.name, p.id LIMIT ${REGISTER_PAGE_MAX}`;
  return regViews(db, s, await regRowsInOrder(db, s.tenantId, ids.map((r) => r.id)));
}

/** R10: ค่าตั้งป้ายเครื่องชั่งของระบบ POS นี้ (ตัวอ่านเดียวใน scan-shared · ไม่ตั้ง = ปิด) */
async function regWeighedSettings(db: RegDb, s: { tenantId: string; systemId: string }): Promise<WeighedBarcodeSettings> {
  const sys = await db.appSystem.findFirst({ where: { id: s.systemId, tenantId: s.tenantId }, select: { settings: true } });
  return weighedBarcodeSettings(sys?.settings);
}

const REG_CATALOG_KEYS: ReadonlySet<string> = new Set(["q", "categoryId", "cursor", "limit"]);

/**
 * กริด/หมวด/ค้นหาของหน้าขาย (สาขาเดียว) — แบ่งหน้าเสมอ: ปริยาย 100 · เกิน 500 ตัดเหลือ 500 · ลำดับ ชื่อ+id คงที่ (keyset)
 * ปฏิเสธ: NOT_FOUND / PERMISSION_DENIED (ขอบเขต) · VALIDATION (limit ไม่ใช่จำนวนเต็ม ≥ 1 · cursor ผิดรูป · q/หมวดผิดรูป · คีย์แปลก)
 * cursor ของสาขาอื่น = ตำแหน่ง (ชื่อ+id) ล้วน ⇒ ได้เฉพาะแถวที่สาขานี้มองเห็น (มติ 3.1 ข้อ 9)
 */
export async function registerCatalog(ctx: RegisterCtx, actor: RegisterActor, input: RegisterCatalogInput = {}, client?: RegDb): Promise<RegisterCatalogResult> {
  return regGuard("registerCatalog", async (): Promise<RegisterCatalogResult> => {
    const db: RegDb = client ?? prisma;
    const s = await regScope(db, ctx, actor);
    if (isRegRefusal(s)) return s;
    const o: unknown = input ?? {};
    if (!regIsRecord(o) || !regOnlyKeys(o, REG_CATALOG_KEYS)) return regRefuse("VALIDATION");
    let q = "";
    if (o.q !== undefined && o.q !== null) {
      if (typeof o.q !== "string" || !regCleanText(o.q)) return regRefuse("VALIDATION", "คำค้นมีอักขระที่ระบบรับไม่ได้");
      q = o.q.trim().slice(0, 100);
      if (q && !regCleanText(q)) q = q.slice(0, -1); // ตัดกลางคู่ surrogate
    }
    let categoryId: string | null = null;
    if (o.categoryId !== undefined && o.categoryId !== null) {
      if (!regIsId(o.categoryId)) return regRefuse("VALIDATION", "หมวดไม่ถูกต้อง");
      categoryId = o.categoryId;
    }
    let limit = REGISTER_PAGE_SIZE;
    if (o.limit !== undefined && o.limit !== null) {
      if (typeof o.limit !== "number" || !Number.isInteger(o.limit) || o.limit < 1) return regRefuse("VALIDATION", "จำนวนต่อหน้าต้องเป็นจำนวนเต็มตั้งแต่ 1");
      limit = Math.min(o.limit, REGISTER_PAGE_MAX);
    }
    let cur: RegCursor | null = null;
    if (o.cursor !== undefined && o.cursor !== null) {
      cur = typeof o.cursor === "string" && o.cursor.length <= 2000 ? regDecodeCursor(o.cursor) : null;
      if (!cur) return regRefuse("VALIDATION", "ตำแหน่งหน้าถัดไปไม่ถูกต้อง — โหลดรายการใหม่อีกครั้ง");
    }
    const where = regVisibleWhere(s);
    const pat = q ? regLike(q) : null;
    // P1.2 R6: กริด/ค้นหาแสดงเฉพาะแม่ (ตัวแปรเลือกผ่านป๊อปโอเวอร์ · สแกนบาร์โค้ดลูกยังได้ลูก)
    const ids = await db.$queryRaw<{ id: string }[]>`
      SELECT p.id FROM "PosProduct" p
      WHERE ${where} AND p."parentId" IS NULL
        ${categoryId ? Prisma.sql`AND p."categoryId" = ${categoryId}` : Prisma.empty}
        ${pat ? Prisma.sql`AND (p.name ILIKE ${pat} OR p."nameEn" ILIKE ${pat} OR p.barcode ILIKE ${pat}
          OR EXISTS (SELECT 1 FROM "InvItem" s WHERE s.id = p."invItemId" AND s."tenantId" = ${s.tenantId} AND (s.sku ILIKE ${pat} OR s.barcode ILIKE ${pat})))` : Prisma.empty}
        ${cur ? Prisma.sql`AND (p.name > ${cur.n} OR (p.name = ${cur.n} AND p.id > ${cur.i}))` : Prisma.empty}
      ORDER BY p.name, p.id
      LIMIT ${limit + 1}`;
    const page = await regRowsInOrder(db, s.tenantId, ids.slice(0, limit).map((r) => r.id));
    const nextCursor = ids.length > limit && page.length ? regEncodeCursor(page[page.length - 1]!) : null;
    // หมวด: เฉพาะหมวดที่มีสินค้าขายได้ที่สาขานี้ (นับตามกติกามองเห็นเดียวกัน · ไม่ขึ้นกับคำค้น/หน้า)
    const counts = await db.$queryRaw<{ id: string; n: number }[]>`
      SELECT p."categoryId" AS id, count(*)::int AS n FROM "PosProduct" p
      WHERE ${where} AND p."parentId" IS NULL AND p."categoryId" IS NOT NULL GROUP BY p."categoryId"`;
    const countById = new Map(counts.map((c) => [c.id, Number(c.n)]));
    const cats = countById.size
      ? await db.posCategory.findMany({
          where: { tenantId: s.tenantId, systemId: s.systemId, id: { in: [...countById.keys()] }, archivedAt: null, isVisible: true, OR: [{ unitId: null }, { unitId: s.unitId }] },
          orderBy: [{ sortOrder: "asc" }, { name: "asc" }, { id: "asc" }],
          select: { id: true, name: true, nameEn: true },
        })
      : [];
    const categories: RegisterCategory[] = cats.map((c) => ({ id: c.id, name: c.name, nameEn: c.nameEn, productCount: countById.get(c.id) ?? 0 }));
    // POS P2.2 ▸ R6: ชุดราคาเดียวของหน้านี้ → ไทล์ + ขอบหน้าต่างโปรถัดไป (จอ refetch ตอนนั้น) ◂
    const book = await regPriceBook(db, s, page);
    return { ok: true, categories, products: await regViews(db, s, page, book), nextCursor, priceValidUntil: priceBookValidUntil(book) };
  });
}

/**
 * สแกนบาร์โค้ด (C5) — บาร์โค้ดของแถวเอง หรือของ InvItem ที่ผูก · เฉพาะที่ขายได้ที่สาขานี้ · ลำดับ ชื่อ+id คงที่
 * → one (ตัวเดียว) · choose (ซ้ำหลายตัว ให้แคชเชียร์เลือก — ไม่เดาตัวเก่าสุด) · none · รหัสผิดรูป = none (เครื่องสแกนสะดุดไม่ทำให้หน้าล้ม)
 */
export async function registerScan(ctx: RegisterCtx, actor: RegisterActor, input: { barcode: string }, client?: RegDb): Promise<RegisterScanResult> {
  return regGuard("registerScan", async (): Promise<RegisterScanResult> => {
    const db: RegDb = client ?? prisma;
    const s = await regScope(db, ctx, actor);
    if (isRegRefusal(s)) return s;
    const raw: unknown = regIsRecord(input) ? input.barcode : undefined;
    const code = typeof raw === "string" ? raw.trim() : "";
    if (!code || code.length > 200 || !regCleanText(code)) return { ok: true, match: "none" };
    const where = regVisibleWhere(s);
    const ids = await db.$queryRaw<{ id: string }[]>`
      SELECT p.id FROM "PosProduct" p
      WHERE ${where} AND (p.barcode = ${code}
        OR EXISTS (SELECT 1 FROM "InvItem" b WHERE b.id = p."invItemId" AND b."tenantId" = ${s.tenantId} AND b.barcode = ${code}))
      ORDER BY p.name, p.id
      LIMIT ${REGISTER_PAGE_MAX}`;
    const products = await regViews(db, s, await regRowsInOrder(db, s.tenantId, ids.map((r) => r.id)));
    if (products.length === 1) {
      // P1.2 R6: บาร์โค้ดของแม่ที่มีตัวแปร = ให้เลือกตัวแปร (เฉพาะลูกที่ขายได้ที่สาขานี้) · บาร์โค้ดของลูก = ลูกตัวเดียว
      const one = products[0]!;
      if (one.variantCount > 0) {
        const kids = await regChildViews(db, s, one.id);
        if (kids.length) return { ok: true, match: "choose", products: kids };
      }
      return { ok: true, match: "one", product: one };
    }
    if (products.length > 1) {
      // P1.2 R2 F6: รายการให้เลือกไม่รวมแม่ที่มีตัวแปร (แม่ขายตรงไม่ได้ = VARIANT_REQUIRED) · เหลือตัวเดียว = one ·
      //   ไม่เหลือเลย (ทุกตัวเป็นแม่) = ให้เลือกจากตัวแปรของแม่เหล่านั้น (แบบเดียวกับสแกนแม่ตัวเดียว)
      const sellable = products.filter((x) => x.variantCount === 0);
      if (sellable.length === 1) return { ok: true, match: "one", product: sellable[0]! };
      if (sellable.length > 1) return { ok: true, match: "choose", products: sellable };
      const kids = (await Promise.all(products.map((x) => regChildViews(db, s, x.id)))).flat().slice(0, REGISTER_PAGE_MAX);
      return kids.length ? { ok: true, match: "choose", products: kids } : { ok: true, match: "none" };
    }
    // P1.2 R11 ②: ไม่มีบาร์โค้ดที่ลงทะเบียน → ป้ายเครื่องชั่ง (เปิดค่าตั้ง + กฎตรง + check digit ถูก) → PLU ของสินค้าชั่งที่ขายได้ที่สาขานี้
    //   ③ อย่างอื่น = none (check digit ผิด = none ไม่เดา)
    const wb = parseWeighedBarcode(code, await regWeighedSettings(db, s));
    if (!wb) return { ok: true, match: "none" };
    const wIds = await db.$queryRaw<{ id: string }[]>`
      SELECT p.id FROM "PosProduct" p
      WHERE ${where} AND p."soldByWeight" = true AND p."scalePlu" = ${wb.itemCode}
      ORDER BY p.name, p.id
      LIMIT 2`;
    if (wIds.length !== 1) return { ok: true, match: "none" };
    const [w] = await regViews(db, s, await regRowsInOrder(db, s.tenantId, [wIds[0]!.id]));
    if (!w) return { ok: true, match: "none" };
    return { ok: true, match: "one", product: w, weighed: regWeighedOf(wb, code, w.priceSatang) };
  });
}

// POS P5.3 fix1 ▸ CD-P53-O14: ดัชนีบาร์โค้ดของหน้าขาย (ทั้งสาขา · อ่านอย่างเดียว) — จอใช้ตอบสแกนเองเมื่อรหัสตรงสินค้าเดียวที่ขายได้ ·
//   กติกาเดียวกับ registerScan: กติกามองเห็น regVisibleWhere · บาร์โค้ดของแถวเอง หรือของ InvItem ที่ผูก (b.tenantId เดียวกัน) · เทียบตรงตัว (รหัสที่ registerScan
//   รับได้ = ตัดช่องว่างหัวท้ายแล้ว ⇒ ค่าที่มีช่องว่างหัวท้าย/ว่าง/ยาวเกิน 200/อักขระที่ระบบรับไม่ได้ สแกนไม่เจออยู่แล้ว = ไม่อยู่ในดัชนี) ·
//   ชี้ > 1 สินค้าที่มองเห็น = ไม่อยู่ (เซิร์ฟเวอร์ให้ choose/คัดแม่ออก) · แม่ที่มีตัวแปร = ไม่อยู่ (เซิร์ฟเวอร์ให้เลือกตัวแปร) · ป้ายชั่งไม่ใช่บาร์โค้ดที่ลงทะเบียน = ไม่อยู่โดยปริยาย ·
//   product = regViews ชุดละ REGISTER_PAGE_MAX (ตัวเดียวกับกริด/สแกน) · version = แฮชของสิ่งที่ product ขึ้นกับ (นับ + updatedAt ล่าสุด) — ไม่ตรงกับ
//   knownVersion = ส่งชุดเต็ม · บาร์โค้ดเกิน REGISTER_BARCODE_INDEX_MAX = truncated (items ว่าง · จอไม่ใช้ดัชนี) ◂
// POS P5.3 fix1c ▸ CD-P53-O15: excluded = รหัสที่ตั้งใจไม่ใส่ (ซ้ำ · แม่มีตัวแปร — F2) · serverNow = เวลาเซิร์ฟเวอร์ (F3) · version ไม่ขึ้นกับการตัดสต็อก
//   (InvItem = เฉพาะบาร์โค้ด/sku · MenuItem = เฉพาะความพร้อมขาย — F1 churn) · H1: version ก่อน (ถูก) → แคชในโปรเซส (ร้าน/ระบบ/สาขา/version · 120 วิ · 64 ชุด · LRU) →
//   สร้างใหม่: ผู้ขอชุดเดียวกันรอ promise เดียว · ร้านละไม่เกิน 2 การสร้างพร้อมกัน · opts.allowBuild (route: ผู้ใช้ละ 1 การสร้าง/10 วิ) = false ⇒ BUSY ◂
const REG_BARCODE_INDEX_KEYS: ReadonlySet<string> = new Set(["knownVersion"]);
const REG_BARCODE_INDEX_FORMAT = "bi2";
const REG_BARCODE_INDEX_PAR = 2;
type RegBarcodeIndexFull = { ok: true; version: string; items: RegisterBarcodeIndexItem[]; excluded: string[]; truncated: boolean; priceValidUntil: string | null };
const REG_BI_CACHE_TTL_MS = 120_000;
const REG_BI_CACHE_MAX = 64;
const REG_BI_TENANT_BUILDS = 2;
const regBiCache = new Map<string, { at: number; bytes: number; full: RegBarcodeIndexFull }>();
// POS P5.3 fix1d ▸ D3 (CD-P53-O16): งบหน่วยความจำ — ชุดที่ JSON > 4 MiB ไม่เข้าแคช · รวมทุกชุด ≤ 64 MiB (ไล่ LRU) · กวาดชุดหมดอายุทุกครั้งที่ใส่ ◂
const REG_BI_CACHE_ENTRY_MAX_BYTES = 4 * 1024 * 1024;
const REG_BI_CACHE_TOTAL_MAX_BYTES = 64 * 1024 * 1024;
let regBiCacheBytes = 0;
function regBiCacheDrop(key: string): void {
  const e = regBiCache.get(key);
  if (!e) return;
  regBiCacheBytes -= e.bytes;
  regBiCache.delete(key);
}
const regBiBuilding = new Map<string, Promise<RegBarcodeIndexFull>>();
const regBiTenantActive = new Map<string, number>();
const regBiTenantWait = new Map<string, (() => void)[]>();
function regBiCacheGet(key: string, nowMs: number): RegBarcodeIndexFull | null {
  const hit = regBiCache.get(key);
  if (!hit) return null;
  const edge = hit.full.priceValidUntil ? Date.parse(hit.full.priceValidUntil) : NaN;
  if (nowMs - hit.at > REG_BI_CACHE_TTL_MS || (Number.isFinite(edge) && nowMs >= edge)) {
    regBiCacheDrop(key);
    return null;
  }
  regBiCache.delete(key); // LRU: ย้ายไปท้าย
  regBiCache.set(key, hit);
  return hit.full;
}
function regBiCachePut(key: string, full: RegBarcodeIndexFull, nowMs: number): void {
  regBiCacheDrop(key);
  for (const [k, e] of [...regBiCache]) {
    const edge = e.full.priceValidUntil ? Date.parse(e.full.priceValidUntil) : NaN;
    if (nowMs - e.at > REG_BI_CACHE_TTL_MS || (Number.isFinite(edge) && nowMs >= edge)) regBiCacheDrop(k); // D3: กวาดชุดหมดอายุ
  }
  const bytes = Buffer.byteLength(JSON.stringify(full), "utf8");
  if (bytes > REG_BI_CACHE_ENTRY_MAX_BYTES) return; // D3: ชุดใหญ่เกิน = ไม่แคช (ยังได้ promise เดียวร่วมกันระหว่างสร้าง)
  while (regBiCache.size && (regBiCache.size >= REG_BI_CACHE_MAX || regBiCacheBytes + bytes > REG_BI_CACHE_TOTAL_MAX_BYTES)) regBiCacheDrop(regBiCache.keys().next().value as string);
  regBiCache.set(key, { at: nowMs, bytes, full });
  regBiCacheBytes += bytes;
}
async function regBiTenantSlot<T>(tenantId: string, body: () => Promise<T>): Promise<T> {
  while ((regBiTenantActive.get(tenantId) ?? 0) >= REG_BI_TENANT_BUILDS) {
    await new Promise<void>((res) => regBiTenantWait.set(tenantId, [...(regBiTenantWait.get(tenantId) ?? []), res]));
  }
  regBiTenantActive.set(tenantId, (regBiTenantActive.get(tenantId) ?? 0) + 1);
  try {
    return await body();
  } finally {
    const n = (regBiTenantActive.get(tenantId) ?? 1) - 1;
    if (n > 0) regBiTenantActive.set(tenantId, n);
    else regBiTenantActive.delete(tenantId);
    const q = regBiTenantWait.get(tenantId);
    const next = q?.shift();
    if (q && !q.length) regBiTenantWait.delete(tenantId);
    next?.();
  }
}
export async function registerBarcodeIndex(
  ctx: RegisterCtx,
  actor: RegisterActor,
  input: { knownVersion?: string | null } = {},
  client?: RegDb,
  opts: { allowBuild?: () => boolean } = {},
): Promise<RegisterBarcodeIndexResult> {
  return regGuard("registerBarcodeIndex", async (): Promise<RegisterBarcodeIndexResult> => {
    const db: RegDb = client ?? prisma;
    const s = await regScope(db, ctx, actor);
    if (isRegRefusal(s)) return s;
    const o: unknown = input ?? {};
    if (!regIsRecord(o) || !regOnlyKeys(o, REG_BARCODE_INDEX_KEYS)) return regRefuse("VALIDATION");
    if (o.knownVersion !== undefined && o.knownVersion !== null && (typeof o.knownVersion !== "string" || o.knownVersion.length > 100)) return regRefuse("VALIDATION");
    const where = regVisibleWhere(s);
    // version: สินค้าที่มองเห็น (นับ · มีบาร์โค้ด · updatedAt ล่าสุด) + InvItem ที่ผูก (เฉพาะ id/บาร์โค้ด/sku — การตัดสต็อกไม่เปลี่ยน version) + ชั้นที่ regViews อ่าน —
    //   ราคาช่องทาง/กติกาโปร (ทั้งระบบ รวมที่เก็บถาวร) · 86 ของสาขา (PosAvailabilityMark) · MenuItem ที่ผูกสินค้า (นับ + ชุดที่หมด/ปิดขาย ไม่ใช่ตัวนับคงเหลือ) ·
    //   กลุ่มตัวเลือก (ผูก/กลุ่ม) · สูตร (ชุด/เมนูตัดตามสูตร) — คำสั่งเดียว · stockLeft ในชุดอาจเก่ากว่าจริงได้ (จอไม่ใช้ตัดสินสแกน — F2)
    const [v] = await db.$queryRaw<{ n: number; nb: number; pu: Date | null; inv: string | null; side: string }[]>`
      SELECT count(*)::int AS n,
        count(*) FILTER (WHERE p.barcode IS NOT NULL OR b.barcode IS NOT NULL)::int AS nb,
        max(p."updatedAt") AS pu,
        md5(string_agg(p.id || ':' || coalesce(b.barcode, '') || ':' || coalesce(b.sku, ''), ',' ORDER BY p.id) FILTER (WHERE b.id IS NOT NULL)) AS inv,
        concat_ws('|',
          (SELECT count(*) || ':' || coalesce(max(c."updatedAt")::text, '') FROM "PosProductChannelPrice" c
            WHERE c."tenantId" = ${s.tenantId} AND c."systemId" = ${s.systemId} AND (c."unitId" IS NULL OR c."unitId" = ${s.unitId})),
          (SELECT count(*) || ':' || coalesce(max(r."updatedAt")::text, '') FROM "PosPriceRule" r WHERE r."tenantId" = ${s.tenantId} AND r."systemId" = ${s.systemId}),
          (SELECT count(*) || ':' || coalesce(max(m."markedAt")::text, '') FROM "PosAvailabilityMark" m WHERE m."tenantId" = ${s.tenantId} AND m."unitId" = ${s.unitId}),
          (SELECT count(*) || ':' || coalesce(md5(string_agg(mi.id || ':' || mi."posProductId", ',' ORDER BY mi.id) FILTER (WHERE mi."isOutOfStock" OR (mi."stockQty" IS NOT NULL AND mi."stockQty" <= 0))), '') -- POS P5.3 fix1d ▸ D2: + posProductId ◂
            FROM "MenuItem" mi WHERE mi."tenantId" = ${s.tenantId} AND mi."posProductId" IS NOT NULL),
          (SELECT count(*) || ':' || coalesce(max(og."createdAt")::text, '') FROM "PosProductOptionGroup" og WHERE og."tenantId" = ${s.tenantId}),
          (SELECT count(*) || ':' || coalesce(max(g."updatedAt")::text, '') FROM "MenuOptionGroup" g WHERE g."tenantId" = ${s.tenantId}),
          (SELECT count(*) || ':' || coalesce(max(rl."updatedAt")::text, '') FROM "RecipeLine" rl WHERE rl."tenantId" = ${s.tenantId})
        ) AS side
      FROM "PosProduct" p LEFT JOIN "InvItem" b ON b.id = p."invItemId" AND b."tenantId" = ${s.tenantId}
      WHERE ${where}`;
    const version = createHash("sha256")
      .update(JSON.stringify([REG_BARCODE_INDEX_FORMAT, s.tenantId, s.systemId, s.unitId, s.unitInv, v?.n ?? 0, v?.nb ?? 0, v?.pu?.toISOString() ?? null, v?.inv ?? null, v?.side ?? ""]))
      .digest("base64url")
      .slice(0, 32);
    const serverNow = new Date().toISOString();
    if (o.knownVersion === version) return { ok: true, unchanged: true, version, serverNow };
    const key = `${s.tenantId}|${s.systemId}|${s.unitId}|${version}`;
    const cached = regBiCacheGet(key, Date.now());
    if (cached) return { ...cached, serverNow };
    let building = regBiBuilding.get(key);
    if (!building) {
      if (opts.allowBuild && !opts.allowBuild()) return regRefuse("BUSY", "ขอดัชนีบาร์โค้ดชุดใหม่ถี่เกินไป — ลองใหม่ใน 10 วินาที");
      building = regBiTenantSlot(s.tenantId, () => regBuildBarcodeIndex(db, s, where, version));
      regBiBuilding.set(key, building);
      void building.then(
        (full) => regBiCachePut(key, full, Date.now()),
        () => undefined,
      ).finally(() => regBiBuilding.delete(key));
    }
    return { ...(await building), serverNow };
  });
}

/** POS P5.3 fix1c ▸ ตัวสร้างชุดเต็ม (เดิมอยู่ในตัว registerBarcodeIndex · fix1) + excluded ◂ */
async function regBuildBarcodeIndex(db: RegDb, s: RegScope, where: Prisma.Sql, version: string): Promise<RegBarcodeIndexFull> {
  // แถวที่มีบาร์โค้ด (ลำดับ ชื่อ+id เดียวกับ registerScan) · เกิน 2×เพดานแถว = truncated ทันที (ไม่อ่านทั้งร้านเข้าหน่วยความจำ)
  const cap = REGISTER_BARCODE_INDEX_MAX * 2;
  const rows = await db.$queryRaw<{ id: string; pb: string | null; ib: string | null }[]>`
    SELECT p.id, p.barcode AS pb, b.barcode AS ib FROM "PosProduct" p
    LEFT JOIN "InvItem" b ON b.id = p."invItemId" AND b."tenantId" = ${s.tenantId}
    WHERE ${where} AND (p.barcode IS NOT NULL OR b.barcode IS NOT NULL)
    ORDER BY p.name, p.id
    LIMIT ${cap + 1}`;
  if (rows.length > cap) return { ok: true, version, items: [], excluded: [], truncated: true, priceValidUntil: null };
  const scannable = (k: string | null): k is string => typeof k === "string" && k.length > 0 && k.length <= 200 && k === k.trim() && regCleanText(k);
  const keysOf = new Map<string, string[]>();
  const owners = new Map<string, Set<string>>();
  for (const r of rows) {
    const ks = [...new Set([r.pb, r.ib].filter(scannable))];
    keysOf.set(r.id, ks);
    for (const k of ks) owners.set(k, (owners.get(k) ?? new Set<string>()).add(r.id));
  }
  const single = (k: string) => owners.get(k)?.size === 1;
  let singles = 0;
  for (const k of owners.keys()) if (single(k)) singles++;
  if (singles > REGISTER_BARCODE_INDEX_MAX) return { ok: true, version, items: [], excluded: [], truncated: true, priceValidUntil: null };
  const excluded: string[] = [...owners.keys()].filter((k) => !single(k)); // ซ้ำ > 1 สินค้า
  const ids = rows.filter((r) => keysOf.get(r.id)!.some(single)).map((r) => r.id);
  // ชุดละ REGISTER_PAGE_MAX · ทำพร้อมกันไม่เกิน REG_BARCODE_INDEX_PAR ชุด (regViews ยิงคำสั่งขนานในตัวอยู่แล้ว — ไม่กิน pool ของคำขออื่นจนหมด) · ประกอบผลตามลำดับเดิม
  const chunks: string[][] = [];
  for (let i = 0; i < ids.length; i += REGISTER_PAGE_MAX) chunks.push(ids.slice(i, i + REGISTER_PAGE_MAX));
  const done: { views: RegisterProduct[]; until: string | null }[] = new Array(chunks.length);
  let nextChunk = 0;
  const worker = async () => {
    for (let c = nextChunk++; c < chunks.length; c = nextChunk++) {
      const page = await regRowsInOrder(db, s.tenantId, chunks[c]!);
      const book = await regPriceBook(db, s, page);
      done[c] = { views: await regViews(db, s, page, book), until: priceBookValidUntil(book) };
    }
  };
  await Promise.all(Array.from({ length: Math.min(REG_BARCODE_INDEX_PAR, chunks.length) }, worker));
  const items: RegisterBarcodeIndexItem[] = [];
  let edge: string | null = null;
  for (const { views, until } of done) {
    if (until && (!edge || until < edge)) edge = until;
    for (const product of views) {
      const ks = (keysOf.get(product.id) ?? []).filter(single);
      if (product.variantCount > 0) {
        excluded.push(...ks); // แม่ที่มีตัวแปร
        continue;
      }
      for (const k of ks) items.push({ barcode: k, product });
    }
  }
  return { ok: true, version, items, excluded: excluded.slice(0, REGISTER_BARCODE_INDEX_MAX), truncated: false, priceValidUntil: edge };
}

/** R11: น้ำหนัก/ราคาของป้ายชั่ง ด้วยราคาต่อกก.ของสินค้า (ไม่มีราคา = ค่าที่คิดไม่ได้เป็น null) */
function regWeighedOf(wb: NonNullable<ReturnType<typeof parseWeighedBarcode>>, code: string, perKg: number | null): RegisterWeighedScan {
  if (wb.kind === "WEIGHT") return { code, grams: wb.grams, priceSatang: perKg === null ? null : weighedPriceSatang(wb.grams ?? 0, perKg) };
  return { code, grams: perKg !== null && perKg > 0 ? weighedGramsFromPrice(wb.priceSatang ?? 0, perKg) : null, priceSatang: wb.priceSatang };
}

/**
 * POS P1.2 R7 — ตัวเลือก/ตัวแปรของสินค้า 1 ตัว (ป๊อปโอเวอร์ภาพ 01) · ด่านขอบเขตเดียวกับกริด · สินค้าที่ขายไม่ได้ที่สาขานี้/ไม่มีจริง = PRODUCT_NOT_FOUND
 *   groups = กลุ่มที่ผูก (ตัวแปร = ของแม่) ตามลำดับผูก · ตัวเลือกที่เก็บถาวรไม่อยู่ · 86 = unavailable:true · variants = ลูกที่ขายได้ที่สาขานี้ (ลูก = [])
 */
export async function registerProductOptions(ctx: RegisterCtx, actor: RegisterActor, input: { productId: string }, client?: RegDb): Promise<RegisterProductOptionsResult> {
  return regGuard("registerProductOptions", async (): Promise<RegisterProductOptionsResult> => {
    const db: RegDb = client ?? prisma;
    const s = await regScope(db, ctx, actor);
    if (isRegRefusal(s)) return s;
    const o: unknown = input;
    if (!regIsRecord(o) || !regOnlyKeys(o, new Set(["productId"]))) return regRefuse("VALIDATION");
    const pid = o.productId;
    if (!regIsId(pid)) return regRefuse("PRODUCT_NOT_FOUND");
    const vis = await db.$queryRaw<{ id: string }[]>`SELECT p.id FROM "PosProduct" p WHERE ${regVisibleWhere(s)} AND p.id = ${pid}`;
    const [row] = await regRowsInOrder(db, s.tenantId, vis.map((r) => r.id));
    if (!row) return regRefuse("PRODUCT_NOT_FOUND");
    const owner = row.parentId ?? row.id;
    const [cat, kids] = await Promise.all([regOptionCatalog(db, s.tenantId, [owner]), row.parentId ? Promise.resolve([]) : regChildViews(db, s, row.id)]);
    return {
      ok: true,
      productId: row.id,
      groups: (cat.get(owner) ?? []).map((g) => ({
        groupId: g.id,
        name: g.name,
        nameEn: g.nameEn,
        minSelect: g.minSelect,
        maxSelect: g.maxSelect,
        choices: g.choices.map((c) => ({ choiceId: c.id, name: c.name, nameEn: c.nameEn, priceDeltaSatang: c.priceDelta, isDefault: c.isDefault, unavailable: c.isOutOfStock })),
      })),
      variants: kids.map((k) => ({ id: k.id, name: k.name, nameEn: k.nameEn, priceSatang: k.priceSatang, barcode: k.barcode, soldOut: k.soldOut })),
    };
  });
}

// ── ตะกร้าของคำขอ (quote/submit) ──
// note = หมายเหตุบรรทัด (P1.6 R5 · เก็บลงบิลตอน submit · quote ไม่ใช้)
// P1.2: options = choiceId ที่เลือก (ว่าง = ไม่มี) · บรรทัดชั่ง = weighedBarcode (ป้าย) หรือ weightGrams (กรอกเอง) อย่างใดอย่างหนึ่ง (qty 1)
type RegParsedLine =
  | {
      kind: "product";
      productId: string;
      qty: number;
      discount: PriceDiscount | null;
      openPrice: number | null;
      note?: string | null;
      options: string[];
      weighedBarcode: string | null;
      weightGrams: number | null;
    }
  | { kind: "custom"; name: string; qty: number; unitPriceSatang: number; discount: PriceDiscount | null; note?: string | null; vatTreatment?: VatTreatment /* ACC T1.8 ◂ */ }
  // POS P2.4 ▸ R6: บรรทัดของบิลโต๊ะ = รายการที่ส่งครัวแล้ว (เซิร์ฟเวอร์สร้างจาก session · ราคาสำเนาตอนส่งรอบ ไม่คิดใหม่ · CD3) ◂
  | { kind: "table"; tableItemId: string; productId: string | null; name: string; qty: number; unitPriceSatang: number; options: RegPickedOption[]; choiceIds: string[]; discount: null; note?: null; share?: RegShare | null };
/** POS P2.5 ▸ R3 มติ 3: บรรทัดส่วนแบ่งของใบแยกบิล — units = หน่วยของรายการที่หารกัน · owner = ใบนี้ตัดสต็อกของหน่วยเหล่านั้น (ใบเลขต่ำสุด) ◂ */
type RegShare = { units: number; owner: boolean };
/** POS P2.5 ▸ R4: ใบของแผนที่กำลังคิด/จ่าย — ค่าบริการของใบ = ของแผน (ไม่คิดจาก bp ใหม่) · ส่วนลดอยู่บนแผน (เพดานตรวจตอนบันทึกแผน) ◂ */
type RegSplitBill = { splitId: string; partId: string; partNo: number; partCount: number; version: number; sessionId: string; serviceChargeSatang: number; status: string; memberId: string | null; serviceChargeBp: number };
/** POS P1.12: couponCode = โค้ดที่ลูกค้ายื่น (ตัดช่องว่าง · null = ไม่มี) · memberChoices = สิทธิ์ที่เลือกบนจอชำระ (null = ไม่เลือก · ไม่ถูกเก็บในบิลพัก) */
type RegMemberChoices = { voucherId: string | null; points: number };
type RegParsedCart = {
  lines: RegParsedLine[];
  billDiscount: PriceDiscount | null;
  memberId: string | null;
  couponCode?: string | null;
  memberChoices?: RegMemberChoices | null;
  channelId?: string | null; // POS P2.1 ▸ R10 ◂
  /** POS P2.4 ▸ R6: บิลของโต๊ะ (TableSession.id) — lines ต้องเป็น [] · table = ชุดรายการที่เซิร์ฟเวอร์สร้าง (หลัง regTableLines) ◂ */
  tableSessionId?: string | null;
  table?: RegTableBill | null;
  /** POS P2.5 ▸ R4: ใบของแผนแยกบิล (PosTableSplitPart.id) — lines ต้องเป็น [] · split = ใบที่เซิร์ฟเวอร์โหลดแล้ว (หลัง regSplitCart) ◂ */
  tableSplitPartId?: string | null;
  split?: RegSplitBill | null;
};
/** POS P2.4 ▸ บิลโต๊ะที่สร้างแล้ว: session · ชื่อโต๊ะ · id รายการที่ยังไม่จ่าย (ลำดับ createdAt, id) · แฮชชุดรายการ ◂ */
type RegTableBill = { sessionId: string; tableName: string; itemIds: string[]; itemsHash: string };

// POS P1.12 ▸ R3 R6: couponCode + memberChoices (ยก Q12) — บิลพักเก็บ couponCode แต่ทิ้ง memberChoices (registerCanonicalCart · มติ 12) ◂
const REG_QUOTE_KEYS: ReadonlySet<string> = new Set(["lines", "billDiscount", "memberId", "couponCode", "memberChoices", "channelId", "tableSessionId", "tableSplitPartId"]); // POS P2.1 ▸ + channelId ◂ · POS P2.4 ▸ + tableSessionId (R6) ◂ · POS P2.5 ▸ + tableSplitPartId (R4) ◂
/** POS P1.12: คีย์ของ memberChoices (ตรงตัว · giftCard/voucherIds/อื่น = VALIDATION · มติ Q1 CD3) */
const REG_CHOICE_KEYS: ReadonlySet<string> = new Set(["voucherId", "points"]);
/** POS P1.12: เพดานแต้มที่รับในคำขอ (กันเลขล้น — เกินยอดคงเหลือจริง = POINTS_INSUFFICIENT) */
const REG_POINTS_MAX = 100_000_000;
const REG_SUBMIT_KEYS: ReadonlySet<string> = new Set([
  ...REG_QUOTE_KEYS, "idempotencyKey", "payMethods", "cashReceivedSatang", "expectedGrandTotalSatang", "tipSatang", "note", "expectedSplitVersion", // POS P2.5 ▸ R4 ◂
  "staffToken", "managerPin", "managerUserId", "heldCartId", // POS P1.15 ▸ R3 R4 R6 ◂
  "taxInvoice", "rememberBuyer", // POS P1.13 ▸ R2 R6 ◂
  "taxInvoiceAck", // ACC T2.11 ▸ รหัสคำเตือนที่ติ๊กรับทราบ (ผู้ซื้อไม่มีเลข) ◂
  "channelRef", // POS P2.1 ▸ R10 ◂
  "expectedTableItemsHash", // POS P2.4 ▸ R7 แฮชชุดรายการจาก quote ของโต๊ะ ◂
  "customerPartyId", "crmDealId", "creditOverride", // POS P3.6 ▸ R5 R10 CD-1: บริษัทของบิล · ดีล · PIN ผู้จัดการอนุญาตเกินวงเงิน (ตรวจใน submitRegisterSale) ◂
]);
const REG_GIFT_KEYS: ReadonlySet<string> = new Set(["number", "pin"]); // POS P2.9 ◂
const REG_PAY_KEYS: ReadonlySet<string> = new Set(["type", "amountSatang", "reference", "giftCard", "depositId", "phoneLast4"]); // POS P2.9b fix1 มติ 6 ▸ + phoneLast4 ◂ · POS P2.9 ▸ giftCard {number, pin} เฉพาะ GIFT_CARD ◂ · POS P2.9b ▸ depositId เฉพาะ DEPOSIT ◂
// ACC T2d ▸ + vatTreatment (รายการกำหนดเอง · T1.8b ส่งจากจอแล้วแต่ตัวกรองคีย์ไม่รับ ⇒ ตะกร้าที่มีรายการกำหนดเองชนิดไม่ใช่มาตรฐานได้ VALIDATION ทุกครั้ง — พบจากภาพจอจริง) ◂
const REG_LINE_KEYS: ReadonlySet<string> = new Set(["productId", "name", "qty", "unitPriceSatang", "openPrice", "discount", "note", "options", "weighedBarcode", "weightGrams", "vatTreatment"]);
/** P1.2 R1: คีย์ของรายการตัวเลือก — priceDeltaSatang/name รับได้แต่ "ไม่ใช้" (ราคาจาก client ไม่ถูกเชื่อ · มติ R2) · คีย์อื่น = VALIDATION */
const REG_OPTION_KEYS: ReadonlySet<string> = new Set(["choiceId", "priceDeltaSatang", "name"]);

/** P1.2 R1: options ถูกรูป → choiceId ตามลำดับ · ไม่ใช่ array / เกินเพดาน / รายการผิดรูป / choiceId ซ้ำ = null (VALIDATION) */
function regOptionIds(v: unknown): string[] | null {
  if (!Array.isArray(v) || v.length > REGISTER_MAX_OPTIONS_PER_LINE) return null;
  const out: string[] = [];
  for (const e of v as unknown[]) {
    if (!regIsRecord(e) || !regOnlyKeys(e, REG_OPTION_KEYS) || !regIsId(e.choiceId)) return null;
    out.push(e.choiceId);
  }
  return new Set(out).size === out.length ? out : null;
}

/** ส่วนลดถูกรูป: undefined/null = ไม่มี · ผิดรูป = undefined */
function regDiscount(v: unknown): PriceDiscount | null | undefined {
  if (v === undefined || v === null) return null;
  if (!regIsRecord(v) || !regOnlyKeys(v, new Set(["type", "value"]))) return undefined;
  if (v.type === "AMOUNT" && regIsMoney(v.value)) return { type: "AMOUNT", value: v.value };
  if (v.type === "PERCENT" && regIsMoney(v.value)) return { type: "PERCENT", value: v.value };
  return undefined;
}
/** ส่วนลดเป็นสตางค์ (สูตรเดียวกับ priceCart) — PERCENT เกิน 100% = −1 (ไม่มีวันตรงกับค่าที่เก็บ) */
function regDiscountSatang(d: PriceDiscount | null, base: number): number {
  if (!d) return 0;
  if (d.type === "AMOUNT") return d.value;
  return d.value > 10_000 ? -1 : roundHalfUp(base * d.value, 10_000);
}

/**
 * ตรวจโครงตะกร้า (ไม่แตะ DB) — ส่วนลดคูปองเป็นสตางค์จาก client = VALIDATION เสมอ (ไม่เมิน ไม่เชื่อ · มติ Q12) ·
 * POS P1.12: couponCode (สตริง ≤ 64) · memberChoices {voucherId?: string, points?: จำนวนเต็ม ≥ 0} ตรงตัว · เลือกสิทธิ์โดยไม่มีสมาชิก = VALIDATION
 */
function regParseCart(raw: unknown, allowed: ReadonlySet<string>): RegParsedCart | RegisterRefusal {
  if (!regIsRecord(raw)) return regRefuse("VALIDATION");
  if (raw.couponDiscountSatang !== undefined) return regRefuse("VALIDATION", "ส่วนลดคูปองคิดที่เซิร์ฟเวอร์เท่านั้น — ส่งโค้ดคูปองแทน");
  if (!regOnlyKeys(raw, allowed)) return regRefuse("VALIDATION");
  // POS P1.12 ▸ คูปอง + สิทธิ์ที่เลือก ◂
  let couponCode: string | null = null;
  if (raw.couponCode !== undefined && raw.couponCode !== null) {
    if (typeof raw.couponCode !== "string" || raw.couponCode.length > 64 || !regCleanText(raw.couponCode)) return regRefuse("VALIDATION", "โค้ดคูปองไม่ถูกต้อง");
    couponCode = raw.couponCode.trim() || null;
  }
  let memberChoices: RegMemberChoices | null = null;
  if (raw.memberChoices !== undefined && raw.memberChoices !== null) {
    const mc: unknown = raw.memberChoices;
    if (!regIsRecord(mc) || !regOnlyKeys(mc, REG_CHOICE_KEYS)) return regRefuse("VALIDATION", "สิทธิ์ที่เลือกไม่ถูกต้อง");
    let voucherId: string | null = null;
    if (mc.voucherId !== undefined && mc.voucherId !== null) {
      if (!regIsId(mc.voucherId)) return regRefuse("VALIDATION", "ว่อชเชอร์ที่เลือกไม่ถูกต้อง");
      voucherId = mc.voucherId;
    }
    let points = 0;
    if (mc.points !== undefined && mc.points !== null) {
      if (typeof mc.points !== "number" || !Number.isInteger(mc.points) || mc.points < 0 || mc.points > REG_POINTS_MAX) return regRefuse("VALIDATION", "จำนวนแต้มต้องเป็นจำนวนเต็มที่ไม่ติดลบ");
      points = mc.points;
    }
    memberChoices = voucherId !== null || points > 0 ? { voucherId, points } : null;
  }
  if (!Array.isArray(raw.lines)) return regRefuse("VALIDATION", "ข้อมูลรายการในตะกร้าไม่ถูกต้อง");
  if (raw.lines.length > REGISTER_MAX_LINES) return regRefuse("TOO_MANY_LINES");
  const billDiscount = regDiscount(raw.billDiscount);
  if (billDiscount === undefined) return regRefuse("VALIDATION", "ส่วนลดท้ายบิลไม่ถูกต้อง");
  let memberId: string | null = null;
  if (raw.memberId !== undefined && raw.memberId !== null) {
    if (!regIsId(raw.memberId)) return regRefuse("VALIDATION", "รหัสสมาชิกไม่ถูกต้อง");
    memberId = raw.memberId;
  }
  if (memberChoices && !memberId) return regRefuse("VALIDATION", "แนบสมาชิกก่อนเลือกใช้สิทธิ์");
  // POS P2.1 ▸ R10: ช่องทาง (ผิดรูป = VALIDATION · ไม่พบ/สาขาอื่น/เก็บแล้ว/ปิด = CHANNEL_INVALID ตอนคิดราคา) ◂
  let channelId: string | null = null;
  if (raw.channelId !== undefined && raw.channelId !== null) {
    if (!regIsId(raw.channelId)) return regRefuse("VALIDATION", "รหัสช่องทางขายไม่ถูกต้อง");
    channelId = raw.channelId;
  }
  // POS P2.4 ▸ R6: บิลของโต๊ะ — รายการมาจาก session เท่านั้น (lines ต้องว่าง) · ช่องทางมาจากโต๊ะ (Q4 · ส่งเองไม่ได้) ◂
  let tableSessionId: string | null = null;
  if (raw.tableSessionId !== undefined && raw.tableSessionId !== null) {
    if (!regIsId(raw.tableSessionId)) return regRefuse("VALIDATION", "รหัสโต๊ะไม่ถูกต้อง");
    if (raw.lines.length > 0) return regRefuse("VALIDATION", "บิลของโต๊ะคิดจากรายการที่ส่งครัวแล้วเท่านั้น — ไม่ต้องส่งรายการมา");
    if (channelId !== null) return regRefuse("VALIDATION", "ช่องทางขายของบิลโต๊ะมาจากโต๊ะ — ไม่ต้องส่งช่องทาง");
    tableSessionId = raw.tableSessionId;
  }
  // POS P2.5 ▸ R4: ใบของแผนแยกบิล — รายการ/ส่วนลด/ช่องทางมาจากแผน+โต๊ะ (lines ต้องว่าง · ห้ามคู่ tableSessionId/billDiscount/channelId) ◂
  let tableSplitPartId: string | null = null;
  if (raw.tableSplitPartId !== undefined && raw.tableSplitPartId !== null) {
    if (!regIsId(raw.tableSplitPartId)) return regRefuse("VALIDATION", "รหัสบิลย่อยไม่ถูกต้อง");
    if (raw.lines.length > 0) return regRefuse("VALIDATION", "บิลย่อยคิดจากรายการในแผนแยกบิลเท่านั้น — ไม่ต้องส่งรายการมา");
    if (tableSessionId !== null) return regRefuse("VALIDATION", "ส่งได้อย่างใดอย่างหนึ่ง: ทั้งโต๊ะ หรือบิลย่อย");
    if (billDiscount !== null) return regRefuse("VALIDATION", "ส่วนลดของบิลย่อยอยู่บนแผนแยกบิล — แก้แผนแทน");
    if (channelId !== null) return regRefuse("VALIDATION", "ช่องทางขายของบิลย่อยมาจากโต๊ะ — ไม่ต้องส่งช่องทาง");
    tableSplitPartId = raw.tableSplitPartId;
  }
  const lines: RegParsedLine[] = [];
  for (let i = 0; i < raw.lines.length; i++) {
    const l: unknown = raw.lines[i];
    if (!regIsRecord(l) || !regOnlyKeys(l, REG_LINE_KEYS)) return regRefuse("VALIDATION", undefined, i);
    if (typeof l.qty !== "number" || !Number.isInteger(l.qty) || l.qty < 1 || l.qty > REGISTER_MAX_QTY) {
      return regRefuse("INVALID_LINE", `จำนวนต้องเป็นจำนวนเต็ม 1–${REGISTER_MAX_QTY}`, i);
    }
    const discount = regDiscount(l.discount);
    if (discount === undefined) return regRefuse("INVALID_LINE", "ส่วนลดของรายการไม่ถูกต้อง", i);
    if (l.note !== undefined && l.note !== null && (typeof l.note !== "string" || l.note.length > REGISTER_NOTE_MAX || !regCleanText(l.note))) {
      return regRefuse("VALIDATION", undefined, i);
    }
    const note = typeof l.note === "string" && l.note.length > 0 ? l.note : null;
    if (l.openPrice !== undefined && typeof l.openPrice !== "boolean") return regRefuse("VALIDATION", undefined, i);
    // P1.2: ช่องตัวเลือก/น้ำหนัก (undefined/null = ไม่ส่ง)
    const hasOpt = l.options !== undefined && l.options !== null;
    const hasWb = l.weighedBarcode !== undefined && l.weighedBarcode !== null;
    const hasWg = l.weightGrams !== undefined && l.weightGrams !== null;
    if (l.productId !== undefined && l.productId !== null) {
      if (!regIsId(l.productId)) return regRefuse("VALIDATION", undefined, i);
      let openPrice: number | null = null;
      if (l.openPrice === true) {
        if (!regIsMoney(l.unitPriceSatang)) return regRefuse("INVALID_LINE", "ราคาที่กรอกต้องเป็นจำนวนเต็มสตางค์ที่ไม่ติดลบ", i);
        openPrice = l.unitPriceSatang;
      }
      // P1.2 R1: ตัวเลือก — ผิดรูป/ซ้ำ/เกิน 20 = VALIDATION · ราคาเปิดคู่ตัวเลือก = VALIDATION (P1.2)
      let options: string[] = [];
      if (hasOpt) {
        const ids = regOptionIds(l.options);
        if (!ids) return regRefuse("VALIDATION", "ตัวเลือกที่ส่งมาไม่ถูกต้อง", i);
        options = ids;
      }
      if (openPrice !== null && options.length) return regRefuse("VALIDATION", "ราคาที่กรอกเองใช้คู่กับตัวเลือกไม่ได้", i);
      // P1.2 R12: บรรทัดชั่ง — ป้ายหรือน้ำหนักอย่างใดอย่างหนึ่ง · ไม่คู่ราคาเปิด · qty 1 · น้ำหนัก 1–99999 กรัม
      if (hasWb && hasWg) return regRefuse("VALIDATION", "ส่งได้อย่างใดอย่างหนึ่ง: ป้ายชั่ง หรือ น้ำหนัก", i);
      if ((hasWb || hasWg) && openPrice !== null) return regRefuse("VALIDATION", "สินค้าชั่งใช้ราคาที่กรอกเองไม่ได้", i);
      let weighedBarcode: string | null = null;
      let weightGrams: number | null = null;
      if (hasWb) {
        if (typeof l.weighedBarcode !== "string" || l.weighedBarcode.length > 64 || !regCleanText(l.weighedBarcode)) return regRefuse("VALIDATION", "ป้ายชั่งไม่ถูกต้อง", i);
        weighedBarcode = l.weighedBarcode.trim();
      }
      if (hasWg) {
        if (typeof l.weightGrams !== "number") return regRefuse("VALIDATION", "น้ำหนักไม่ถูกต้อง", i);
        if (!Number.isInteger(l.weightGrams) || l.weightGrams < 1 || l.weightGrams > REGISTER_MAX_WEIGHT_GRAMS) {
          return regRefuse("INVALID_LINE", `น้ำหนักต้องเป็นจำนวนเต็ม 1–${REGISTER_MAX_WEIGHT_GRAMS} กรัม`, i);
        }
        weightGrams = l.weightGrams;
      }
      if ((hasWb || hasWg) && l.qty !== 1) return regRefuse("INVALID_LINE", "สินค้าชั่งใส่ได้ครั้งละ 1 ป้าย (จำนวน 1)", i);
      // ราคาที่ client ส่งมากับสินค้าแคตตาล็อก (ไม่ใช่ราคาเปิด) = ไม่ใช้เลย — ราคามาจาก DB เสมอ (มติ R2)
      // ACC T2d ▸ ชนิด VAT ของสินค้ามาจากทะเบียนสินค้าเท่านั้น — ส่งมากับบรรทัดสินค้า = VALIDATION (ไม่ยอมให้ client ทับ) ◂
      if ((l as { vatTreatment?: unknown }).vatTreatment !== undefined) return regRefuse("VALIDATION", "ชนิด VAT ของสินค้ากำหนดที่ทะเบียนสินค้า", i);
      lines.push({ kind: "product", productId: l.productId, qty: l.qty, discount, openPrice, note, options, weighedBarcode, weightGrams });
    } else {
      if (l.openPrice === true) return regRefuse("VALIDATION", undefined, i);
      // P1.2: รายการกำหนดเองไม่มีตัวเลือก/น้ำหนัก
      if (hasOpt || hasWb || hasWg) return regRefuse("VALIDATION", "รายการกำหนดเองใส่ตัวเลือกหรือน้ำหนักไม่ได้", i);
      const name = typeof l.name === "string" ? l.name.trim() : "";
      if (!name || name.length > 200 || !regCleanText(name)) return regRefuse("VALIDATION", "รายการกำหนดเองต้องมีชื่อ", i);
      if (!regIsMoney(l.unitPriceSatang)) return regRefuse("INVALID_LINE", "ราคาต้องเป็นจำนวนเต็มสตางค์ที่ไม่ติดลบ", i);
      // ACC T1.8 ▸ รายการกำหนดเอง (ราคาเปิด) เลือกชนิด VAT ได้ต่อบรรทัด · ไม่ส่ง = มาตรฐาน · ผิดรูป = VALIDATION ◂
      const vt: unknown = (l as { vatTreatment?: unknown }).vatTreatment;
      if (vt !== undefined && vt !== null && !isVatTreatment(vt)) return regRefuse("VALIDATION", "ชนิด VAT ของรายการไม่ถูกต้อง", i);
      lines.push({ kind: "custom", name, qty: l.qty, unitPriceSatang: l.unitPriceSatang, discount, note, ...(isVatTreatment(vt) && vt !== "STANDARD" ? { vatTreatment: vt } : {}) });
    }
  }
  return { lines, billDiscount, memberId, couponCode, memberChoices, channelId, tableSessionId, tableSplitPartId };
}

/**
 * เพดานส่วนลดของผู้ขาย (basis point · null = ไม่จำกัด) — POS P1.15 R4: `pos._maxDiscountBp` ของ membership ชนะ (MANAGER/STAFF · มติ 4) ·
 * ไม่ตั้ง = ค่าตามบทบาทจาก settings.pos.discount.maxBpByRole (ปริยาย STAFF 1000 · MANAGER/OWNER 10000 = ไม่จำกัด) · ≥ 10000 = ไม่จำกัด
 */
function regMaxDiscountBp(a: RegisterActor, caps: PosDiscountCaps = POS_DISCOUNT_CAPS_DEFAULT): number | null {
  const v = a.role === "OWNER" ? undefined : permissionValue(a, "pos._maxDiscountBp");
  const set = v !== undefined && Number.isInteger(v) && v >= 0 ? v : null;
  const bp = set ?? caps[a.role];
  return bp >= 10_000 ? null : bp;
}
/** POS P1.15 R4: เพดานตามบทบาทของระบบ POS นี้ (settings.pos.discount · ผิดรูป/ไม่ตั้ง = ค่าปริยาย) */
async function regDiscountCaps(db: RegDb, s: { tenantId: string; systemId: string }): Promise<PosDiscountCaps> {
  const sys = await db.appSystem.findFirst({ where: { id: s.systemId, tenantId: s.tenantId }, select: { settings: true } });
  return posDiscountCaps(sys?.settings);
}
/** POS P1.15 R4: เพดานตามบทบาทของระบบ POS (หน้าเพจส่งให้ registerSellerLimits) */
export async function registerDiscountCaps(ctx: { tenantId: string; systemId: string }, client?: RegDb): Promise<PosDiscountCaps> {
  if (!regIsRecord(ctx) || !regIsId(ctx.tenantId) || !regIsId(ctx.systemId)) return { ...POS_DISCOUNT_CAPS_DEFAULT };
  return regDiscountCaps(client ?? prisma, ctx);
}

/**
 * สิทธิ์ผู้ขายที่หน้าเพจส่งให้จอ (ปุ่มรายการกำหนดเอง/ราคาเปิด · เพดานส่วนลดของการคิดยอดทันใจ) — กติกาเดียวกับที่ quote/submit
 * บังคับจริง (ตัวตัดสินจริงอยู่ฝั่งเซิร์ฟเวอร์เสมอ · ค่านี้ใช้แสดงผล) · บริสุทธิ์ ไม่แตะ DB
 */
export function registerSellerLimits(actor: RegisterActor, unitId: string, caps?: PosDiscountCaps): { canSell: boolean; canOverridePrice: boolean; maxDiscountBp: number | null } {
  const a = regActorOf(actor);
  if (!a || !regIsId(unitId)) return { canSell: false, canOverridePrice: false, maxDiscountBp: 0 };
  return {
    canSell: evaluate(a, { module: "pos", action: "pos.sale.create", unitId }),
    canOverridePrice: evaluate(a, { module: "pos", action: "pos.sale.priceOverride", unitId }),
    maxDiscountBp: regMaxDiscountBp(a, caps),
  };
}

/**
 * VAT ที่หน้าขายใช้คิดยอดบนจอ (มติ Q25 · R7: VAT ที่ "เก็บลงบิล" = P1.6) — ตามสมุดบัญชีที่ผูก POS นี้ (ทางเดียวกับที่บัญชีลงยอด POS):
 * ไม่ผูกบัญชี / ไม่จด VAT = NONE 0 · จด VAT = INCLUDED ตามอัตราของสมุด (ไม่มีแถวตั้งค่า = จด 7% แบบ account.vatConfigOf)
 * หนี้ (แบบ N5 ของ catalog.ts): อ่าน AccountSettings ตรงเพราะ facade บัญชียังไม่ส่งออก vatConfigOf
 */
async function regVat(db: RegDb, tenantId: string, systemId: string): Promise<{ mode: "INCLUDED" | "NONE"; rateBp: number }> {
  const acct = await account.posAccountSystemId(tenantId, systemId);
  if (!acct) return { mode: "NONE", rateBp: 0 };
  const st = await db.accountSettings.findFirst({ where: { systemId: acct, tenantId }, select: { vatRegistered: true, vatRateBp: true } });
  const registered = st?.vatRegistered ?? true;
  const rate = st?.vatRateBp ?? 700;
  return registered && Number.isInteger(rate) && rate > 0 && rate <= 10_000 ? { mode: "INCLUDED", rateBp: rate } : { mode: "NONE", rateBp: 0 };
}

/** บรรทัดที่คิดแล้ว พร้อมส่งเข้า createSale */
type RegResolvedLine = {
  name: string;
  qty: number;
  unitPriceSatang: number;
  discountSatang: number;
  productId: string | null;
  itemId: string | null;
  serviceId: string | null;
  note: string | null;
  /** P1.2: ตัวเลือกที่ใช้คิดราคา (สำเนาลงบิล) · ส่วนประกอบชุด ต่อ 1 หน่วย · น้ำหนักบรรทัดชั่ง (กรัม) */
  options: RegPickedOption[];
  components: { invItemId: string; qty: number }[];
  weightGrams: number | null;
  /** POS P2.2 ▸ R5 R7: ชั้นราคาที่ชนะ (สำเนาลงบิล) · โปรที่ชนะ · ราคาปกติขั้น ② (OPEN/CUSTOM/WEIGHED = null) ◂ ·
   *  POS P2.4 ▸ บรรทัดบิลโต๊ะ = null (ราคาสำเนาตอนส่งรอบ · ไม่รู้ชั้นราคา — ไม่ส่ง priceSource เข้าบิล) ◂ */
  priceSource: PriceSource | null;
  priceRule: { id: string; name: string } | null;
  listPriceSatang: number | null;
  /** ACC T1.8 ▸ ชนิด VAT (รายการกำหนดเอง = ที่เลือก · สินค้า = ของสินค้า) · ไม่มี = มาตรฐาน ◂ */
  vatTreatment?: VatTreatment;
  /** POS P2.4 ▸ fix 2 F6: บรรทัดบิลโต๊ะที่ตัดสต็อกไม่ได้ (สินค้าขายที่สาขานี้ไม่ได้แล้ว / กระจายสูตรไม่ได้) — บิลผ่าน · log STOCK_CUT_FAILED หลังบิลเกิด ◂ */
  stockCutFail?: "NOT_VISIBLE" | "RECIPE";
};

/**
 * ผลคิดราคาที่ผ่าน (ยอด + บรรทัดพร้อมส่ง createSale) — POS P1.12: coupon = คูปองที่ใช้ได้ (ระบบคูปองของสาขา + โค้ด) ·
 * member = สิทธิ์สมาชิกบนยอด (quote ของกระเป๋า + สำเนาสมาชิก) · conflicts = สิทธิ์ที่เลือกแต่ใช้ไม่ได้ (submit ปฏิเสธ)
 */
type RegPriced = {
  quote: RegisterQuoteTotals;
  resolved: RegResolvedLine[];
  coupon?: { systemId: string; code: string; discountSatang: number } | null;
  member?: RegisterMemberQuote | null;
  conflicts?: RegisterMemberConflict[];
  /** POS P2.1 ▸ R10: ช่องทางที่แก้แล้ว (display = null) ◂ */
  channel?: RegisterQuoteChannel | null;
};

/**
 * คิดราคาฝั่งเซิร์ฟเวอร์ (ใช้ร่วม quote + submit): สิทธิ์ราคาเอง → สมาชิก → สินค้า (ขายได้ที่สาขานี้ · เปิดขาย · ไม่มีตัวเลือกบังคับ ·
 * มีราคา) → priceCart ด้วยราคาจาก DB · เพดานส่วนลดของผู้ขาย · VAT ของสมุดที่ผูก
 */
async function regPrice(
  db: RegDb,
  s: RegScope,
  cart: RegParsedCart,
  pay?: PosPaymentSettings,
  /** POS P1.15: เพดานที่ใช้แทนของผู้ขาย (PIN ผู้จัดการ · ส่วนลดที่อนุมัติ · null = ไม่จำกัด) — ไม่ส่ง = เพดานของ s.actor ตามค่าตั้ง */
  maxBp?: number | null,
  /** POS P1.12: display = คิดราคาเพื่อแสดงสิทธิ์อย่างเดียว (registerBenefitsCart · ไม่ขาย) — ข้ามด่านสิทธิ์ราคาเอง */
  opts: { display?: boolean; at?: Date; snapshotPrices?: ReadonlyMap<string, number> } = {}, // POS P3.4 ▸ R6: at = เวลาขายของบิลออฟไลน์ · snapshotPrices = ราคาที่เครื่องได้ไป (ทางที่สอง) ◂
): Promise<RegPriced | RegisterRefusal> {
  // Q8: รายการกำหนดเอง / ราคาเปิด ต้องมี pos.sale.priceOverride (OWNER/MANAGER ได้ตามบทบาท · STAFF ต้องได้รับ)
  // P1.2 R12 (มติ P4): กรอกน้ำหนักเอง = ตั้งราคาเอง (กันโกงตาชั่ง) · สแกนป้ายชั่งไม่ต้องมีสิทธิ์
  // POS P2.4 ▸ บรรทัดบิลโต๊ะ (kind table) ราคาสำเนาจากรอบที่ส่ง — ไม่ใช่ราคาเอง ◂
  const needOverride = cart.lines.findIndex((l) => l.kind === "custom" || (l.kind === "product" && (l.openPrice !== null || l.weightGrams !== null)));
  if (!opts.display && needOverride >= 0 && !evaluate(s.actor, { module: "pos", action: "pos.sale.priceOverride", unitId: s.unitId })) {
    return regRefuse("PERMISSION_DENIED", "ต้องมีสิทธิ์ตั้งราคาเอง — ให้ผู้จัดการทำรายการนี้", needOverride);
  }
  // POS P2.1 ▸ R10: ช่องทางของตะกร้า (ไม่ส่ง = STORE ของสาขา) — ตัวแก้เดียวกับ createSale · display (แผงสิทธิ์) ไม่แก้ ◂
  let channel: RegisterQuoteChannel | null = null;
  if (!opts.display) {
    const rc = await resolveSaleChannel(db, { tenantId: s.tenantId, systemId: s.systemId, unitId: s.unitId }, { channelId: cart.channelId ?? null, sourceModule: "POS" });
    if (!rc.ok) return regRefuse("CHANNEL_INVALID");
    channel = { id: rc.channel.id, code: rc.channel.code, name: rc.channel.name, payout: rc.channel.payout };
  }
  // POS P1.12 ▸ R1: สมาชิกของบิล = ร้านเดียวกัน + ระบบสมาชิกของสาขา + ยังใช้งาน (เดิมตรวจแค่ร้าน) — ระบบอื่น/รวมแล้ว/ลบแล้ว/ไม่มีจริง =
  //   MEMBER_NOT_FOUND (404-not-403) · ระงับ = MEMBER_SUSPENDED · สาขาไม่มีระบบสมาชิก = MEMBER_SYSTEM_MISSING ◂
  const rm = cart.memberId || cart.couponCode ? await import("./register-member") : null;
  let gate: RegisterMemberGate | null = null;
  if (cart.memberId && rm) {
    const g = await rm.registerMemberGate({ tenantId: s.tenantId, unitId: s.unitId, actor: s.actor }, cart.memberId);
    if (isRegRefusal(g)) return g;
    gate = g;
  }
  const wantIds = [...new Set(cart.lines.flatMap((l) => (l.kind === "product" ? [l.productId] : l.kind === "table" && l.productId ? [l.productId] : [])))];
  const visibleIds = wantIds.length
    ? (await db.$queryRaw<{ id: string }[]>`SELECT p.id FROM "PosProduct" p WHERE ${regVisibleWhere(s)} AND p.id = ANY(${wantIds}::text[])`).map((r) => r.id)
    : [];
  const rows = await regRowsInOrder(db, s.tenantId, visibleIds);
  // POS P2.2 ▸ R5: เวลาเดียว (at) + ชุดราคาเดียวต่อการคิดราคา 1 ครั้ง (แถวราคา + กติกา · 2 คำสั่ง) ⇒ สินค้าเดียวในบิลเดียวได้ราคาเดียว (B1.1) ◂
  const book = await regPriceBook(db, s, rows, opts.at ?? new Date()); // POS P3.4 ▸ R6: บิลออฟไลน์ = ราคา ณ soldAt ◂
  const priceChannelCode = channel?.code ?? "STORE";
  const views = new Map((await regViews(db, s, rows, book)).map((v) => [v.id, v]));
  const rowById = new Map(rows.map((r) => [r.id, r]));
  // P1.2: กลุ่มตัวเลือก (สด) ของเจ้าของกลุ่ม · สูตรชุด · ค่าตั้งป้ายชั่ง (อ่านเมื่อมีบรรทัดที่ต้องใช้เท่านั้น)
  const optCat = await regOptionCatalog(db, s.tenantId, [...new Set(rows.map((r) => r.parentId ?? r.id))]);
  // POS P2.3 ▸ R4: สูตรที่ใช้จริงของชุด (เสมอ) และเมนูที่ตัดตามสูตร (เจ้าของสูตร · มติ 3) — อ่านครั้งเดียวต่อการคิดราคา ◂
  const rowRecipes = await loadRowRecipes(db, s.tenantId, rows);
  const liveRecipes = [...rowRecipes.values()].filter((r) => r.live);
  // P1.2 R2 F1: ตรวจซ้ำบนสูตรที่อ่านจริง (สูตรถูกแก้ระหว่างตรวจมองเห็น) — ส่วนประกอบนอกคลังของสาขานี้ = ชุดนั้นขายไม่ได้ที่นี่
  //   POS P2.3 ▸ มติ Q4: กติกาเดียวกันกับวัตถุดิบของเมนู (สูตรฐาน · และส่วนต่างของตัวเลือกที่เลือก — ตรวจต่อบรรทัดด้านล่าง) ◂
  const compIds = [...new Set(liveRecipes.flatMap((r) => [...r.lines.map((l) => l.invItemId), ...r.choiceLines.map((c) => c.invItemId)]))];
  const compHere = new Set(
    compIds.length && s.unitInv
      ? (await db.invItem.findMany({ where: { tenantId: s.tenantId, systemId: s.unitInv, id: { in: compIds } }, select: { id: true } })).map((x) => x.id)
      : [],
  );
  const bundleBlocked = new Set(rows.filter((r) => { const rc = rowRecipes.get(r.id); return !!rc?.live && rc.lines.some((l) => !compHere.has(l.invItemId)); }).map((r) => r.id));
  const wbs = cart.lines.some((l) => l.kind === "product" && l.weighedBarcode !== null) ? await regWeighedSettings(db, s) : null;
  const priceLines: { qty: number; unitPriceSatang: number; discount: PriceDiscount | null }[] = [];
  const meta: Omit<RegResolvedLine, "discountSatang" | "unitPriceSatang">[] = [];
  for (let i = 0; i < cart.lines.length; i++) {
    const l = cart.lines[i]!;
    if (l.kind === "custom") {
      priceLines.push({ qty: l.qty, unitPriceSatang: l.unitPriceSatang, discount: l.discount });
      meta.push({ name: l.name, qty: l.qty, productId: null, itemId: null, serviceId: null, note: l.note ?? null, options: [], components: [], weightGrams: null, priceSource: "CUSTOM", priceRule: null, listPriceSatang: null, ...(l.vatTreatment ? { vatTreatment: l.vatTreatment } : {}) });
      continue;
    }
    // POS P2.4 ▸ R6: บรรทัดบิลโต๊ะ — ราคา/ตัวเลือก = สำเนาตอนส่งรอบ (ไม่คิดราคาใหม่ · ไม่ตรวจเปิดขาย/ตัวแปร/ตัวเลือก — อาหารสั่งไปแล้ว) ·
    //   itemId/components จากสินค้าปัจจุบันด้วยกติกาเดียวกับบรรทัดหน้าขาย (C2 · สูตร P2.3 + ส่วนต่างตัวเลือก) ⇒ ตัดสต็อกเหมือนบิลหน้าขาย ·
    //   สินค้าที่ขายที่สาขานี้ไม่ได้แล้ว = ไม่มี itemId/components (ไม่ตัดสต็อก · ไม่ปฏิเสธบิลของอาหารที่ส่งไปแล้ว — โน้ต P2.4 ข้อคลาดเคลื่อน) ◂
    if (l.kind === "table") {
      priceLines.push({ qty: l.qty, unitPriceSatang: l.unitPriceSatang, discount: null });
      const tv = l.productId ? views.get(l.productId) : undefined;
      let itemId: string | null = null;
      let serviceId: string | null = null;
      let components: { invItemId: string; qty: number }[] = [];
      // POS P2.4 ▸ fix 2 F6: ไม่ปฏิเสธบิลของอาหารที่เสิร์ฟแล้ว — ตัดไม่ได้ = ธง (จอแสดง "ไม่ตัดสต็อก") + log หลังบิลเกิด ◂
      let stockCutFail: "NOT_VISIBLE" | "RECIPE" | undefined = l.productId && !tv ? "NOT_VISIBLE" : undefined;
      if (tv) {
        itemId = tv.kind === "PRODUCT" && tv.invItemId && tv.trackStock ? tv.invItemId : null;
        serviceId = tv.kind === "SERVICE" && tv.invItemId ? tv.invItemId : null;
        const trc = rowRecipes.get(tv.id);
        if (trc?.live) {
          const x = expandRecipe({ lines: trc.lines, choiceLines: trc.choiceLines, choiceIds: l.choiceIds });
          if (x.ok) components = x.components;
          else stockCutFail = "RECIPE"; // บิลโดยไม่มีส่วนประกอบ
        }
      }
      // POS P2.5 ▸ R3 มติ 3: บรรทัดส่วนแบ่งของใบ — ไม่มี itemId · ใบเจ้าของสต็อก (ใบเลขต่ำสุด) ถือ components = สินค้านับสต็อก × หน่วย + สูตร × หน่วย
      //   (บรรทัด qty 1 ⇒ ตัดครั้งเดียวทั้ง u หน่วย) · ใบอื่นไม่ตัดเลย ⇒ InvItem/BOM ถูกตัดครั้งเดียวต่อรายการ ◂
      if (l.share) {
        const comp = new Map<string, number>();
        if (l.share.owner) {
          if (itemId) comp.set(itemId, l.share.units);
          for (const c of components) comp.set(c.invItemId, (comp.get(c.invItemId) ?? 0) + c.qty * l.share.units);
        } else stockCutFail = undefined;
        components = [...comp.entries()].map(([invItemId, qty]) => ({ invItemId, qty }));
        itemId = null;
        serviceId = null;
      }
      meta.push({ name: l.name, qty: l.qty, productId: l.productId, itemId, serviceId, note: null, options: l.options, components, weightGrams: null, priceSource: null, priceRule: null, listPriceSatang: null, ...(stockCutFail ? { stockCutFail } : {}) });
      continue;
    }
    const v = views.get(l.productId);
    const row = rowById.get(l.productId);
    // มติ 3.1 ข้อ 3: สาขาอื่น / คลังอื่น / ร้านอื่น / เก็บถาวร / ไม่มีจริง = PRODUCT_NOT_FOUND (ไม่คิดราคา · ไม่บอกชื่อ)
    if (!v || !row || bundleBlocked.has(row.id)) return regRefuse("PRODUCT_NOT_FOUND", undefined, i);
    if (v.soldOutReason === "UNAVAILABLE" && !opts.at) return regRefuse("PRODUCT_UNAVAILABLE", undefined, i); // POS P3.4 ▸ fix1 F2: บิลออฟไลน์ (opts.at) ขายไปแล้วก่อน 86 — ไม่ใช้ด่านของหมด (เก็บถาวร = PRODUCT_NOT_FOUND ด้านบน · สต็อกตัด/ตรวจที่ createSale) ◂
    // P1.2 R6: แม่ที่มีตัวแปรขายได้ = ต้องเลือกตัวแปร (ไม่คิดราคา)
    if (v.variantCount > 0) return regRefuse("VARIANT_REQUIRED", undefined, i);
    // P1.2 R1/R2: ตัวเลือก (ตัวแปร = กลุ่มของแม่) — ราคา/ชื่อสดจาก DB · ไม่ส่ง options เลยกับกลุ่มบังคับ = OPTIONS_REQUIRED (P1.3 S3.26 คงเดิม)
    const opt = regResolveOptions(optCat.get(row.parentId ?? row.id) ?? [], l.options);
    if (!opt.ok) return regRefuse(opt.code, undefined, i);
    let base: number;
    let weightGrams: number | null = null;
    // POS P2.2 ▸ R4 ①: สินค้าชั่ง = WEIGHED · ราคาเปิด = OPEN (ไม่โดนแถว/กติกา) · อื่น ๆ = ตัวแก้ราคา ◂
    let priceSource: PriceSource = "WEIGHED";
    let priceRule: { id: string; name: string } | null = null;
    let listPriceSatang: number | null = null;
    if (row.soldByWeight) {
      // P1.2 R12: ราคาต่อกก. = ราคาของแถว (ตัวแปรสืบแม่) · ป้าย WEIGHT = ปัดครึ่งขึ้น(กรัม × ราคา/1000) · ป้าย PRICE = ราคาบนป้าย (สตางค์ · มติ P2)
      if (l.weighedBarcode === null && l.weightGrams === null) return regRefuse("WEIGHT_REQUIRED", undefined, i);
      const perKg = v.priceSatang;
      if (perKg === null) return regRefuse("PRICE_NOT_SET", undefined, i);
      if (l.weighedBarcode !== null) {
        const wb = wbs ? parseWeighedBarcode(l.weighedBarcode, wbs) : null;
        // ป้ายอ่านไม่ได้ (ปิดค่าตั้ง · check digit ผิด · คำนำหน้าไม่อยู่ในกฎ) / PLU ไม่ใช่สินค้านี้ = VALIDATION (ราคา/น้ำหนักจาก client ไม่ถูกใช้)
        if (!wb || wb.itemCode !== row.scalePlu) return regRefuse("VALIDATION", "ป้ายชั่งนี้ไม่ใช่ของสินค้านี้ — สแกนป้ายใหม่", i);
        if (wb.kind === "WEIGHT") {
          weightGrams = wb.grams ?? 0;
          if (weightGrams < 1) return regRefuse("INVALID_LINE", "น้ำหนักบนป้ายต้องมากกว่า 0", i);
          base = weighedPriceSatang(weightGrams, perKg);
        } else {
          base = wb.priceSatang ?? 0;
          if (perKg < 1) return regRefuse("INVALID_LINE", "ตั้งราคาต่อกิโลกรัมก่อนขายด้วยป้ายฝังราคา", i);
          weightGrams = weighedGramsFromPrice(base, perKg);
          // R2 F3: ป้ายราคาที่ราคา < 1 สตางค์ หรือคิดน้ำหนักได้ < 1 กรัม = INVALID_LINE ตั้งแต่ quote (ไม่ใช่ VALIDATION ตอนบันทึก)
          if (base < 1 || weightGrams < 1) return regRefuse("INVALID_LINE", "ราคาบนป้ายน้อยเกินไป — คิดน้ำหนักไม่ได้ สแกนป้ายใหม่", i);
        }
      } else {
        weightGrams = l.weightGrams!;
        base = weighedPriceSatang(weightGrams, perKg);
      }
    } else {
      if (l.weighedBarcode !== null || l.weightGrams !== null) return regRefuse("VALIDATION", "สินค้านี้ไม่ได้ขายตามน้ำหนัก", i);
      // P2.2 ▸ channel price here ◂ (ราคาตามช่องทาง — P2.1 ส่ง channel เข้ามาแล้วแต่ยังไม่ใช้ · ราคาเดิมทุกสตางค์)
      //   POS P2.2 ▸ R4 R5: ราคาเปิด = OPEN · อื่น ๆ = ตัวแก้ราคา (โปร > ช่องทาง+สาขา > ช่องทาง > สาขา > ฐาน) บนช่องทางของตะกร้า ณ book.at
      //   · ไม่ตั้งราคา = PRICE_NOT_SET · แถวที่ชนะเป็น "ไม่ขาย" = CHANNEL_NOT_SOLD (บรรทัดนี้) ◂
      if (l.openPrice !== null) {
        // รีวิว F1/F6: ราคาเปิดไม่ข้ามแถว "ไม่ขาย" — แถวที่ชนะบนช่องทางของตะกร้าเป็นไม่ขาย = CHANNEL_NOT_SOLD (บรรทัดนี้ · เหมือนทางปกติ)
        //   ดูแถวตรง ๆ ไม่ผ่านราคาฐาน (สินค้าไม่ตั้งราคาก็ปิดขายรายช่องทางได้) · ไม่ใช่ไม่ขาย = บรรทัดคงเป็น OPEN ราคาที่กรอก (Q7)
        if (channelNotSold(book, row, priceChannelCode)) return regRefuse("CHANNEL_NOT_SOLD", undefined, i);
        base = l.openPrice;
        priceSource = "OPEN";
      } else {
        const rp = priceOf(book, row, priceChannelCode);
        if (!rp.ok) return regRefuse(rp.code, undefined, i);
        base = rp.priceSatang;
        priceSource = rp.source;
        listPriceSatang = rp.listPriceSatang;
        priceRule = rp.ruleId ? { id: rp.ruleId, name: rp.ruleName ?? "" } : null;
      }
    }
    // POS P3.4 ▸ R6 (ทางที่สองของบิลออฟไลน์): ราคา snapshot ของเครื่องแทนราคาฐาน (ต่อกก. ของสินค้าชั่งที่กรอกน้ำหนัก) + ส่วนต่างตัวเลือก ·
    //   ไม่มีในหลักฐาน = คิดด้วย snapshot ไม่ได้ (คำขอนี้ไม่ผ่านทางที่สอง) · บรรทัดที่ราคาเปลี่ยน = priceSource OPEN (ราคาไม่ได้มาจากสมุดราคา)
    if (opts.snapshotPrices && l.openPrice === null && l.weighedBarcode === null) {
      const sp = opts.snapshotPrices;
      const snap = sp.get(row.id);
      if (snap === undefined || opt.picked.some((c) => !sp.has(c.choiceId))) return regRefuse("INVALID_LINE", "ราคาไม่อยู่ใน snapshot ของเครื่อง", i);
      const nb = row.soldByWeight ? weighedPriceSatang(weightGrams ?? 0, snap) : snap;
      const picked = opt.picked.map((c) => ({ ...c, priceDeltaSatang: sp.get(c.choiceId)! }));
      const nd = picked.reduce((t, c) => t + c.priceDeltaSatang, 0);
      if (nb + nd !== base + opt.delta) {
        priceSource = "OPEN";
        priceRule = null;
      }
      base = nb;
      opt.picked = picked;
      opt.delta = nd;
    } // ◂
    // R1: ราคาต่อหน่วย = ฐาน + Σ delta (ส่วนลดบรรทัด/ท้ายบิลคิดบนราคานี้) · ติดลบ = INVALID_LINE
    const unit = base + opt.delta;
    if (unit < 0 || unit > PRICE_MAX_SATANG) return regRefuse("INVALID_LINE", "ราคารวมตัวเลือกไม่ถูกต้อง", i);
    priceLines.push({ qty: l.qty, unitPriceSatang: unit, discount: l.discount });
    // ตัดสต็อกเฉพาะสินค้าที่นับสต็อกจริง (C2 · trackStock off/AUTO ที่ยังไม่เคยมีสต็อก = ไม่ตัด) · บริการผูก serviceId (มติ R5)
    //   P1.2: ตัวแปรตัด InvItem ของตัวเอง · ชุด (BUNDLE) ไม่มี itemId — ตัดส่วนประกอบตามสูตร ณ ตอนขาย (R8) · สินค้าชั่งตัดเป็นกรัม (P3)
    const itemId = v.kind === "PRODUCT" && v.invItemId && v.trackStock ? v.invItemId : null;
    const serviceId = v.kind === "SERVICE" && v.invItemId ? v.invItemId : null;
    // POS P2.3 ▸ R3 R4: ชุด + เมนูที่ตัดตามสูตร → components = expandRecipe(สูตรฐาน + ส่วนต่างของตัวเลือกที่เลือก) ต่อ 1 หน่วย (ตัด = qty × จำนวน) ·
    //   วัตถุดิบของตัวเลือกที่เลือกอยู่นอกคลังของสาขา = PRODUCT_NOT_FOUND · เกิน 50 รายการหลังรวม = INVALID_LINE · อื่น ๆ = [] (บรรทัดเดิมทุกไบต์) ◂
    const rc = rowRecipes.get(v.id);
    let components: { invItemId: string; qty: number }[] = [];
    if (rc?.live) {
      const picked = new Set(opt.picked.map((c) => c.choiceId));
      if (rc.choiceLines.some((c) => picked.has(c.choiceId) && !compHere.has(c.invItemId))) return regRefuse("PRODUCT_NOT_FOUND", undefined, i);
      const x = expandRecipe({ lines: rc.lines, choiceLines: rc.choiceLines, choiceIds: [...picked] });
      if (!x.ok) return regRefuse("INVALID_LINE", x.message, i);
      components = x.components;
    }
    meta.push({ name: v.name, qty: l.qty, productId: v.id, itemId, serviceId, note: l.note ?? null, options: opt.picked, components, weightGrams, priceSource, priceRule, listPriceSatang });
  }
  const vat = await regVat(db, s.tenantId, s.systemId);
  // P1.6 O19: ค่าบริการตามค่าตั้งของระบบ POS (ปิด = 0 · ยอดเท่าวันนี้)
  const settings = pay ?? (await regPaySettings(db, s));
  // POS P2.1 ▸ CD8: ค่าบริการเฉพาะ STORE/QR_TABLE (ออเดอร์แพลตฟอร์มราคาตามแพลตฟอร์ม · ยอดต้องเท่าที่แพลตฟอร์มเก็บ) ◂
  const serviceChargeOn = channel === null || channel.code === "STORE" || channel.code === "QR_TABLE";
  const serviceChargeBp = settings.serviceCharge.enabled && serviceChargeOn ? settings.serviceCharge.rateBp : 0;
  // POS P2.5 ▸ R4 CD5: ใบแยกบิล — ส่วนลดอยู่บนแผน (เพดานตรวจตอนบันทึกแผนแล้ว ⇒ ไม่จำกัดที่นี่) · ค่าบริการ = ของใบในแผน (คิดครั้งเดียวทั้งโต๊ะ · มติ 4) ◂
  const maxDiscountBp = cart.split ? null : maxBp !== undefined ? maxBp : regMaxDiscountBp(s.actor, await regDiscountCaps(db, s));
  const pc = (i: Parameters<typeof priceCart>[0]) => (cart.split ? regFixedServiceCharge(priceCart({ ...i, serviceChargeBp: 0 }), cart.split.serviceChargeSatang) : priceCart(i));
  const r0 = pc({ lines: priceLines, billDiscount: cart.billDiscount, vat, maxDiscountBp, serviceChargeBp });
  if (!r0.ok) return regRefuse(r0.code, r0.code === "DISCOUNT_EXCEEDS_LIMIT" || r0.code === "TOO_MANY_LINES" ? undefined : r0.message, r0.lineIndex);
  // POS P1.12 ▸ R6 คูปอง: ตรวจบนฐานเดียวกับ createSale (ยอดหลังส่วนลดบรรทัด + ท้ายบิล) ด้วยระบบคูปองของสาขา — ใช้ไม่ได้ = รายงานใน
  //   memberConflicts (quote ไม่ปฏิเสธ · submit = COUPON_INVALID) แล้วคิดยอดแบบไม่มีคูปอง · ส่วนลดคูปองอยู่นอกเพดานของแคชเชียร์ (เหมือนเดิม) ◂
  const conflicts: RegisterMemberConflict[] = [];
  let r = r0;
  let coupon: RegPriced["coupon"] = null;
  if (cart.couponCode && !opts.display) {
    const couponSystemId = await systemForUnit(s.tenantId, s.unitId, "COUPON");
    if (!couponSystemId) conflicts.push({ kind: "COUPON", code: "COUPON_INVALID", message: "สาขานี้ยังไม่ได้เปิดใช้ระบบคูปอง — ใช้โค้ดส่วนลดไม่ได้" });
    else {
      const base = r0.subtotalSatang - r0.lineDiscountSatang - r0.billDiscountSatang;
      const v = await couponSvc.validate({ code: cart.couponCode, tenantId: s.tenantId, systemId: couponSystemId, memberId: cart.memberId, amountSatang: base, unitId: s.unitId });
      if (!v.ok) conflicts.push({ kind: "COUPON", code: "COUPON_INVALID", message: `คูปองใช้ไม่ได้: ${couponSvc.couponReasonText(v.reason)}` });
      else {
        const r1 = pc({ lines: priceLines, billDiscount: cart.billDiscount, vat, maxDiscountBp, serviceChargeBp, couponDiscountSatang: v.discountSatang });
        if (!r1.ok) return regRefuse(r1.code, r1.code === "DISCOUNT_EXCEEDS_LIMIT" || r1.code === "TOO_MANY_LINES" ? undefined : r1.message, r1.lineIndex);
        r = r1;
        coupon = { systemId: couponSystemId, code: cart.couponCode, discountSatang: r1.couponDiscountSatang };
      }
    }
  }
  // POS P1.12 ▸ R6 สิทธิ์สมาชิก (ระดับ · ว่อชเชอร์ · แต้ม) ผ่านกระเป๋าด้วยตะกร้าจาก saleWalletCart ตัวเดียวกับ createSale ⇒ quote = บิลจริง ·
  //   เลิกปฏิเสธ MEMBER_RIGHTS_UNSUPPORTED (คงรหัสไว้ให้จอเก่า) · ส่วนลดสมาชิกอยู่นอกเพดานของแคชเชียร์ (CD6) ◂
  let member: RegisterMemberQuote | null = null;
  if (gate && rm && !opts.display) {
    const walletLines = r.lines.map((x, i) => ({ name: meta[i]!.name, qty: x.qty, unitPriceSatang: x.unitPriceSatang, discountSatang: x.discountSatang, itemId: meta[i]!.itemId, serviceId: meta[i]!.serviceId }));
    member = await rm.registerMemberQuote(gate, saleWalletCart(walletLines, s.unitId, cart.couponCode ?? null), { voucherId: cart.memberChoices?.voucherId ?? null, points: cart.memberChoices?.points ?? 0 });
    conflicts.push(...member.memberConflicts);
  }
  let memberDiscount = member?.memberDiscountSatang ?? 0;
  // POS P5.1 ▸ MA1b (R1 (4) · ตาม service.ts MA1): สิทธิ์สมาชิกไม่กินค่าบริการ — เพดาน = ยอดก่อนสิทธิ์ − ค่าบริการ · ส่วนเกินตัดจากส่วนลดระดับก่อน
  //   (บรรทัด TIER แรก) · ยังเกิน (ว่อชเชอร์/แต้ม/บัตรกำนัล) = BENEFITS_EXCEED_TOTAL ⇒ ยอดบนจอ = ยอดที่ createSale ตัดจริง ◂
  const memberCap = Math.max(0, r.grandTotalSatang - r.serviceChargeSatang);
  if (member && memberDiscount > memberCap) {
    const excess = memberDiscount - memberCap;
    if (excess > member.tierDiscountSatang) return regRefuse("BENEFITS_EXCEED_TOTAL");
    const tierAt = member.memberLines.findIndex((l) => l.kind === "TIER");
    member = { ...member, tierDiscountSatang: member.tierDiscountSatang - excess, memberDiscountSatang: memberCap, memberLines: member.memberLines.map((l, i) => (i === tierAt ? { ...l, discountSatang: Math.max(0, l.discountSatang - excess) } : l)) };
    memberDiscount = memberCap;
  }
  const grand = r.grandTotalSatang - memberDiscount;
  if (grand < 0) return regRefuse("BENEFITS_EXCEED_TOTAL");
  // VAT ของยอดหลังสิทธิ์สมาชิก = สูตรของ createSale (splitIncludedVat บนยอดสุทธิ) · ไม่มีสมาชิก = ค่าของ priceCart เดิมทุกบาท
  let vatSatang = memberDiscount > 0 ? (r.vatMode === "INCLUDED" && r.vatRateBp > 0 ? splitIncludedVat(grand, r.vatRateBp).vatSatang : 0) : r.vatSatang;
  // ACC T1.8 ▸ ชนิด VAT ต่อบรรทัด (สินค้า = vatRateBp เดิม + ธงเก็บแทน · กำหนดเอง = ที่เลือก) → VAT จากกลุ่มมาตรฐาน + ยอดตามกลุ่ม (สูตรเดียวกับ createSale) · มาตรฐานล้วน = ค่าเดิม ◂
  const t18Ids = [...new Set(meta.filter((m) => m.productId && !m.vatTreatment).map((m) => m.productId!))];
  if (t18Ids.length) {
    const tOf = new Map((await db.posProduct.findMany({ where: { tenantId: s.tenantId, id: { in: t18Ids } }, select: { id: true, vatRateBp: true, collectedOnBehalf: true } })).map((p) => [p.id, productVatTreatment(p)]));
    meta.forEach((m) => {
      const t = m.productId && !m.vatTreatment ? tOf.get(m.productId) : undefined;
      if (t && t !== "STANDARD") m.vatTreatment = t;
    });
  }
  let vatGroups: RegisterQuoteTotals["vatGroups"] = undefined;
  if (meta.some((m) => m.vatTreatment && m.vatTreatment !== "STANDARD")) {
    const g = splitBillVat({ lines: r.lines.map((x, i) => ({ lineTotalSatang: x.lineTotalSatang, treatment: meta[i]!.vatTreatment ?? null })), serviceChargeSatang: r.serviceChargeSatang, grandTotalSatang: grand, rateBp: r.vatMode === "INCLUDED" ? r.vatRateBp : 0 });
    if (g.unallocatedDiscount > 0) return regRefuse("VALIDATION", "ส่วนลดใช้กับรายการเก็บแทนไม่ได้ — ส่วนลดรวมมากกว่ายอดรายการที่ลดได้");
    vatSatang = g.vat;
    vatGroups = { standardSatang: g.standardGross, zeroRatedSatang: g.zeroRated, exemptSatang: g.exempt, onBehalfSatang: g.onBehalf, lineTreatments: meta.map((m) => m.vatTreatment ?? "STANDARD") };
  }
  const lines: RegisterQuoteLine[] = r.lines.map((x, i) => {
    const m = meta[i]!;
    const options: RegisterQuoteLineOption[] = m.options.map((o) => ({ choiceId: o.choiceId, groupId: o.groupId, name: o.name, priceDeltaSatang: o.priceDeltaSatang }));
    return {
      productId: m.productId,
      unitPriceSatang: x.unitPriceSatang,
      grossSatang: x.grossSatang,
      discountSatang: x.discountSatang,
      lineTotalSatang: x.lineTotalSatang,
      // P1.2 R3
      optionsSatang: m.options.reduce((t, o) => t + o.priceDeltaSatang, 0),
      options,
      weightGrams: m.weightGrams,
      // POS P2.2 ▸ R5 ◂ · POS P2.4 ▸ บรรทัดบิลโต๊ะไม่มีชั้นราคา (ไม่มีคีย์ priceSource) ◂
      ...(m.priceSource !== null ? { priceSource: m.priceSource } : {}),
      listPriceSatang: m.listPriceSatang,
      priceRule: m.priceRule ? { ...m.priceRule } : null,
      ...(m.stockCutFail ? { stockCut: false as const } : {}), // POS P2.4 ▸ fix 2 F6 (บรรทัดบิลโต๊ะเท่านั้น) ◂
    };
  });
  const quote: RegisterQuoteTotals = {
    subtotalSatang: r.subtotalSatang,
    lineDiscountSatang: r.lineDiscountSatang,
    billDiscountSatang: r.billDiscountSatang,
    couponDiscountSatang: r.couponDiscountSatang,
    netSatang: r.netSatang - memberDiscount,
    serviceChargeSatang: r.serviceChargeSatang,
    vatSatang,
    grandTotalSatang: grand,
    lines,
    vatMode: vat.mode,
    vatRateBp: vat.rateBp,
    // POS P1.12 ▸ R6 ◂
    tierDiscountSatang: member?.tierDiscountSatang ?? 0,
    memberDiscountSatang: memberDiscount,
    memberLines: member?.memberLines ?? [],
    pointsToEarn: member?.pointsToEarn ?? 0,
    stampsToAdd: member?.stampsToAdd ?? [],
    memberConflicts: conflicts,
    ...(channel ? { channel } : {}), // POS P2.1 ▸ R10 ◂
    ...(vatGroups ? { vatGroups } : {}), // ACC T1.8 ◂
  };
  const resolved = r.lines.map((x, i) => ({ ...meta[i]!, unitPriceSatang: x.unitPriceSatang, discountSatang: x.discountSatang }));
  return { quote, resolved, coupon, member, conflicts, channel };
}

/**
 * POS P2.5 ▸ R4: ยอดของใบแยกบิลด้วยค่าบริการคงที่ของแผน (แทนการคิดจาก bp) — ฐาน VAT = สุทธิ + ค่าบริการ · VAT รวมในยอดระดับบิลของใบ (สูตรเดียวกับ priceCart) ·
 * หน้าขายมีแค่ INCLUDED | NONE (regVat · fix1 มติ 5 / CD-P25-N3) ⇒ ยอดบิล = ฐาน VAT เสมอ ◂
 */
function regFixedServiceCharge(r: ReturnType<typeof priceCart>, serviceChargeSatang: number): ReturnType<typeof priceCart> {
  if (!r.ok) return r;
  const vatBase = r.netSatang + serviceChargeSatang;
  const vatSatang = r.vatMode === "INCLUDED" && r.vatRateBp > 0 ? roundHalfUp(vatBase * r.vatRateBp, 10_000 + r.vatRateBp) : 0;
  return { ...r, serviceChargeSatang, vatSatang, grandTotalSatang: vatBase };
}

/** P1.6: ค่าตั้งการชำระเงินของระบบ POS นี้ (อ่านไม่ได้ = ปิดทั้งคู่ — ยอดเท่าวันนี้ ไม่เดาค่าบริการ) */
async function regPaySettings(db: RegDb, s: RegScope): Promise<PosPaymentSettings> {
  const r = await posPaymentSettings({ tenantId: s.tenantId, systemId: s.systemId }, db);
  // POS P2.9b ▸ + deposit (ค่าตั้งรับมัดจำ · อ่านไม่ได้ = ปิด) ◂
  return r.ok ? { serviceCharge: r.serviceCharge, tip: r.tip, deposit: r.deposit } : { serviceCharge: { enabled: false, rateBp: 0 }, tip: { enabled: false, ledgerAccountId: null }, deposit: { enabled: false } };
}

// ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════
// POS P2.4 ▸ บิลของโต๊ะ (R6 R7 · มติ CD3 CD4 Q4) — quote/submit ของหน้าขายรับ tableSessionId (lines ต้องเป็น []):
//   บรรทัด = รายการที่ส่งครัวแล้วและยังไม่จ่ายของ session (ราคาสำเนาตอนส่งรอบ · ตัวเลือกจากสำเนา) · สมาชิก = ที่ส่งมา ?? ของโต๊ะ ·
//   ช่องทาง = QR_TABLE เมื่อแขกเปิดโต๊ะเองผ่าน QR ไม่งั้น STORE · ค่าบริการ/VAT/ส่วนลดท้ายบิล/คูปอง/สิทธิ์สมาชิก = คณิตของหน้าขายตามเดิม ·
//   submit = ยึดรายการ (FOR UPDATE) + createSale (จุดเรียกเดิม regCreateSale) + ผูกรายการ + ปิดโต๊ะ ในธุรกรรมเดียว (CONTROLLER-DECISION 9)
//   ข้อมูลร้านอาหารผ่าน facade `restaurant/index.ts` แบบ lazy เท่านั้น (CD1 · วงโหลด restaurant → pos) ◂
type RestFacade = typeof import("@/lib/modules/restaurant");
const regRestaurant = (): Promise<RestFacade> => import("@/lib/modules/restaurant");
type RegTableSession = Awaited<ReturnType<RestFacade["tableSessionForPos"]>> & {};

/**
 * POS P2.4 ▸ Q4: ช่องทางของบิลโต๊ะ — แขกเปิดโต๊ะเองผ่าน QR (openedByUserId null) = QR_TABLE · อื่น ๆ = STORE ·
 * QR_TABLE ถูกปิด/เก็บ = STORE (ไม่ปฏิเสธบิลของอาหารที่สั่งไปแล้ว) · ไม่มีแถวเลย = null (ตัวแก้ช่องทางเลือก STORE เอง) ◂
 */
export async function registerTableChannelId(client: RegDb, s: { tenantId: string; systemId: string; unitId: string }, guestOpened: boolean): Promise<string | null> {
  const rows = await ensureUnitChannels(client, s);
  const pick = (code: string) => rows.find((r) => r.code === code && r.kind === "BUILTIN" && r.active && !r.archivedAt);
  return (guestOpened ? pick("QR_TABLE") : undefined)?.id ?? pick("STORE")?.id ?? null;
}

/** session ของโต๊ะในสาขานี้ — ร้านอื่น/สาขาอื่น/ไม่มีจริง = TABLE_NOT_FOUND (404-not-403) */
async function regTableSession(db: RegDb, s: RegScope, sessionId: string): Promise<RegTableSession | RegisterRefusal> {
  const sess = await (await regRestaurant()).tableSessionForPos(db, { tenantId: s.tenantId, unitId: s.unitId, sessionId });
  return sess ?? regRefuse("TABLE_NOT_FOUND");
}

/** รายการค้างจ่ายของโต๊ะ → บรรทัดบิล (R6): ไม่ OPEN = TABLE_SESSION_CLOSED · ไม่มีรายการ = TABLE_EMPTY · เกินเพดานบรรทัด = TOO_MANY_LINES (แยกบิล = P2.5) */
async function regTableLines(db: RegDb, s: RegScope, sess: RegTableSession): Promise<{ lines: RegParsedLine[]; table: RegTableBill } | RegisterRefusal> {
  if (sess.status !== "OPEN") return regRefuse("TABLE_SESSION_CLOSED");
  // POS P2.5 ▸ R5 มติ 6: แผนแยกบิลเปิดอยู่ = จ่าย/คิดยอดทั้งโต๊ะไม่ได้ (ชำระทีละใบ หรือยกเลิกแผนก่อน) — submit ตรวจซ้ำในธุรกรรมหลังยึดรายการ ◂
  if (await (await regSplitMod()).openSplitOfSession(db, { tenantId: s.tenantId, sessionId: sess.id })) return regRefuse("TABLE_SPLIT_OPEN");
  const items = await (await regRestaurant()).tableUnpaidItemsForPos(db, { tenantId: s.tenantId, unitId: s.unitId, sessionId: sess.id });
  if (!items.length) return regRefuse("TABLE_EMPTY");
  if (items.length > REGISTER_MAX_LINES) return regRefuse("TOO_MANY_LINES");
  const lines: RegParsedLine[] = items.map((it) => {
    // ตัวเลือกที่ยังรู้กลุ่ม = สำเนาลงบิล (PosSaleLineOption) · ตัวเลือกที่ถูกลบไปแล้ว = ต่อท้ายชื่อบรรทัด (ราคาอยู่ในราคาต่อหน่วยแล้ว)
    const kept = it.options.filter((o) => !!o.choiceId && !!o.groupId);
    const lost = it.options.filter((o) => !o.choiceId || !o.groupId).map((o) => o.choiceName);
    return {
      kind: "table" as const,
      tableItemId: it.id,
      productId: it.productId,
      name: lost.length ? `${it.name} (${lost.join(", ")})` : it.name,
      qty: it.qty,
      unitPriceSatang: it.unitPrice + it.optionsTotal,
      options: kept.map((o) => ({ choiceId: o.choiceId!, groupId: o.groupId!, groupName: o.groupName, name: o.choiceName, priceDeltaSatang: o.priceDelta })),
      choiceIds: it.options.flatMap((o) => (o.choiceId ? [o.choiceId] : [])),
      discount: null,
    };
  });
  const itemIds = items.map((i) => i.id);
  return { lines, table: { sessionId: sess.id, tableName: sess.tableName, itemIds, itemsHash: tableItemsHash(itemIds) } };
}

/** ตะกร้าของบิลโต๊ะ (quote): session → บรรทัด · สมาชิก = ที่ส่งมา ?? ของโต๊ะ · ช่องทาง = ของโต๊ะ */
async function regTableCart(db: RegDb, s: RegScope, cart: RegParsedCart): Promise<RegParsedCart | RegisterRefusal> {
  const sess = await regTableSession(db, s, cart.tableSessionId!);
  if (isRegRefusal(sess)) return sess;
  const tl = await regTableLines(db, s, sess);
  if (isRegRefusal(tl)) return tl;
  return { ...cart, lines: tl.lines, table: tl.table, memberId: cart.memberId ?? sess.memberId, channelId: await registerTableChannelId(db, s, sess.openedByUserId === null) };
}
const regTableOut = (c: RegParsedCart) => ({
  ...(c.table ? { table: { sessionId: c.table.sessionId, tableName: c.table.tableName, itemIds: [...c.table.itemIds], itemsHash: c.table.itemsHash } } : {}),
  ...(c.split ? { split: { splitId: c.split.splitId, partId: c.split.partId, partNo: c.split.partNo, partCount: c.split.partCount, version: c.split.version } } : {}), // POS P2.5 ▸ R4 ◂
});
// ◂ POS P2.4

// ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════
// POS P2.5 ▸ ใบของแผนแยกบิล (R3 R4 · มติ 3 5 7 · ตารางชื่อของข้อสอบแถว 15–17) — quote/submit ของหน้าขายรับ tableSplitPartId (lines ต้องเป็น []):
//   บรรทัด = ส่วนของใบในแผน (หน่วยเต็ม = บรรทัดบิลโต๊ะ qty k · ส่วนแบ่ง = "<รายการ> (u/N)" qty 1 ราคา = ส่วนแบ่ง ไม่มี itemId · ใบเลขต่ำสุดถือสต็อก) ·
//   ส่วนลดท้ายบิล = d_i ของแผน · ค่าบริการ = s_i ของแผน · สมาชิก/คูปอง/สิทธิ์ = เฉพาะใบที่มีสมาชิก (คณิตหน้าขายปกติบน t_i) · ช่องทาง = ของโต๊ะ ·
//   submit = ยึดรายการของใบ → ล็อกใบ → session → แผน → createSale (จุดเรียกเดิม regCreateSale · callerTx) → ใบ PAID → ผูกรายการที่ครบทุกใบ → ปิดโต๊ะ (ธุรกรรมเดียว)
//   แผน/ใบเป็นของ POS (table-split.ts · import แบบ lazy กันวงโหลด) · ข้อมูลโต๊ะผ่าน facade ร้านอาหาร ◂
type SplitMod = typeof import("./table-split");
const regSplitMod = (): Promise<SplitMod> => import("./table-split");

/** ใบของแผน → ตะกร้า (quote/submit/ใบรายการ): ไม่พบ/แผนยกเลิก = TABLE_SPLIT_NOT_FOUND · โต๊ะไม่ OPEN = TABLE_SESSION_CLOSED · ใบจ่ายแล้ว = TABLE_SPLIT_PART_PAID ·
 *  memberId ที่ส่ง ≠ ของใบ = VALIDATION · คูปอง/สิทธิ์บนใบที่ไม่มีสมาชิก = VALIDATION ·
 *  strict (submit): รายการของใบถูกยกเลิก/จ่ายนอกแผน = TABLE_ITEMS_CHANGED (ไม่เขียนอะไร) · ไม่ strict (quote/ใบรายการ): ยอดตามแผนเสมอ (แบบ quote ทั้งโต๊ะที่ไม่ปฏิเสธ
 *  เพราะรายการเปลี่ยน — submit เป็นด่านจริง) */
async function regSplitCart(db: RegDb, s: RegScope, cart: RegParsedCart, strict = false): Promise<RegParsedCart | RegisterRefusal> {
  const sp = await (await regSplitMod()).splitPartForPay(db, { tenantId: s.tenantId, unitId: s.unitId, partId: cart.tableSplitPartId! });
  if (!sp) return regRefuse("TABLE_SPLIT_NOT_FOUND");
  const sess = await regTableSession(db, s, sp.plan.sessionId);
  if (isRegRefusal(sess)) return sess;
  if (sess.status !== "OPEN") return regRefuse("TABLE_SESSION_CLOSED");
  if (sp.part.status === "PAID") return regRefuse("TABLE_SPLIT_PART_PAID");
  if (cart.memberId && cart.memberId !== sp.part.memberId) return regRefuse("VALIDATION", "สมาชิกของบิลย่อยกำหนดในแผนแยกบิล — แก้แผนแทน");
  if (!sp.part.memberId && (cart.couponCode || cart.memberChoices)) return regRefuse("VALIDATION", "คูปองและสิทธิ์สมาชิกใช้ได้เฉพาะบิลที่มีสมาชิก");
  const rest = await regRestaurant();
  const items = strict
    ? await rest.tableUnpaidItemsForPos(db, { tenantId: s.tenantId, unitId: s.unitId, sessionId: sess.id })
    : (await rest.tableItemsByIdsForPos(db, { tenantId: s.tenantId, unitId: s.unitId, itemIds: sp.itemIds })).filter((i) => i.sessionId === sess.id);
  const byId = new Map(items.map((i) => [i.id, i]));
  if (sp.itemIds.some((id) => !byId.has(id))) return regRefuse("TABLE_ITEMS_CHANGED");
  const order = new Map(items.map((i, k) => [i.id, k]));
  const planLines = [...sp.lines].sort((a, b) => order.get(a.itemId)! - order.get(b.itemId)! || (a.qty === null ? 1 : 0) - (b.qty === null ? 1 : 0));
  const lines: RegParsedLine[] = [];
  for (const pl of planLines) {
    const it = byId.get(pl.itemId)!;
    const kept = it.options.filter((o) => !!o.choiceId && !!o.groupId);
    const lost = it.options.filter((o) => !o.choiceId || !o.groupId).map((o) => o.choiceName);
    const name = lost.length ? `${it.name} (${lost.join(", ")})` : it.name;
    const base = {
      kind: "table" as const,
      tableItemId: it.id,
      productId: it.productId,
      options: kept.map((o) => ({ choiceId: o.choiceId!, groupId: o.groupId!, groupName: o.groupName, name: o.choiceName, priceDeltaSatang: o.priceDelta })),
      choiceIds: it.options.flatMap((o) => (o.choiceId ? [o.choiceId] : [])),
      discount: null,
    };
    if (pl.qty !== null) {
      // หน่วยเต็มของใบ: ยอดในแผน = k × ราคาต่อหน่วยสำเนา (รายการเดียวกันยอดต้องเท่ากันเสมอ — ไม่เท่า = รายการถูกแก้ระหว่างทาง)
      if (pl.amountSatang !== pl.qty * (it.unitPrice + it.optionsTotal)) return regRefuse("TABLE_ITEMS_CHANGED");
      lines.push({ ...base, name, qty: pl.qty, unitPriceSatang: it.unitPrice + it.optionsTotal });
    } else {
      lines.push({ ...base, name: tableSplitShareName(name, pl.shareNum ?? 0, pl.shareDen ?? 0), qty: 1, unitPriceSatang: pl.amountSatang, share: { units: pl.shareNum ?? 0, owner: pl.stockOwner } });
    }
  }
  if (lines.length > REGISTER_MAX_LINES) return regRefuse("TOO_MANY_LINES");
  const amt = tableSplitSaleAmounts(sp.part);
  const itemIds = [...sp.itemIds];
  return {
    ...cart,
    lines,
    billDiscount: amt.billDiscountSatang > 0 ? { type: "AMOUNT", value: amt.billDiscountSatang } : null,
    memberId: sp.part.memberId,
    channelId: await registerTableChannelId(db, s, sess.openedByUserId === null),
    table: { sessionId: sess.id, tableName: sess.tableName, itemIds, itemsHash: tableItemsHash(itemIds) },
    split: {
      splitId: sp.plan.id,
      partId: sp.part.id,
      partNo: sp.part.no,
      partCount: sp.plan.partCount,
      version: sp.plan.version,
      sessionId: sess.id,
      serviceChargeSatang: amt.serviceChargeSatang,
      status: sp.part.status,
      memberId: sp.part.memberId,
      serviceChargeBp: sp.plan.serviceChargeBp,
    },
  };
}

/** POS P2.5 ▸ R9: ยอดของใบรายการ (pre-bill) — ทางคิดเงินเดียวกับ quote ของโต๊ะ/ใบ (ยอดตรงกันทุกสตางค์) · ไม่เขียนอะไร · บรรทัดพร้อมชื่อ (จอ/เครื่องพิมพ์) ◂ */
export type RegisterTableBillPreview = {
  ok: true;
  quote: RegisterQuoteTotals;
  lines: { qty: number; name: string; options: string[]; amountSatang: number }[];
  sessionId: string;
  tableName: string;
  itemsHash: string;
  serviceChargeBp: number;
  memberId: string | null;
  part: { id: string; no: number; of: number } | null;
};
export async function registerTableBillPreview(
  ctx: RegisterCtx,
  actor: RegisterActor,
  input: { tableSessionId?: string | null; tableSplitPartId?: string | null },
  perms: readonly string[],
  client?: RegDb,
): Promise<RegisterTableBillPreview | RegisterRefusal> {
  return regGuard("registerTableBillPreview", async (): Promise<RegisterTableBillPreview | RegisterRefusal> => {
    const db: RegDb = client ?? prisma;
    const s = await regScope(db, ctx, actor, perms.length ? perms : REG_SELL_PERMS);
    if (isRegRefusal(s)) return s;
    const sid = regIsRecord(input) && regIsId(input.tableSessionId) ? input.tableSessionId : null;
    const pid = regIsRecord(input) && regIsId(input.tableSplitPartId) ? input.tableSplitPartId : null;
    if ((sid === null) === (pid === null)) return regRefuse("VALIDATION");
    let cart: RegParsedCart | RegisterRefusal = { lines: [], billDiscount: null, memberId: null, tableSessionId: sid, tableSplitPartId: pid };
    cart = sid ? await regTableCart(db, s, cart) : await regSplitCart(db, s, cart);
    if (isRegRefusal(cart)) return cart;
    const p = await regPrice(db, s, cart);
    if (isRegRefusal(p)) return p;
    const t = cart.table!;
    // อัตราค่าบริการที่พิมพ์: ใบ = ของแผน · ทั้งโต๊ะ = ค่าตั้งหน้าขาย (เฉพาะช่องทาง STORE/QR_TABLE · กติกาเดียวกับ regPrice)
    const scOn = !p.channel || p.channel.code === "STORE" || p.channel.code === "QR_TABLE";
    const pay = cart.split || !scOn ? null : await regPaySettings(db, s);
    const bp = cart.split ? cart.split.serviceChargeBp : pay?.serviceCharge.enabled ? pay.serviceCharge.rateBp : 0;
    return {
      ok: true as const,
      quote: p.quote,
      lines: p.resolved.map((l, i) => ({ qty: l.qty, name: l.name, options: l.options.map((o) => o.name), amountSatang: p.quote.lines[i]?.lineTotalSatang ?? l.qty * l.unitPriceSatang - l.discountSatang })),
      sessionId: t.sessionId,
      tableName: t.tableName,
      itemsHash: t.itemsHash,
      serviceChargeBp: bp,
      memberId: cart.memberId,
      part: cart.split ? { id: cart.split.partId, no: cart.split.partNo, of: cart.split.partCount } : null,
    };
  });
}
// ◂ POS P2.5

/** ยอดบนจอจากราคาฝั่งเซิร์ฟเวอร์ (ไม่บันทึกอะไร) — ปฏิเสธไม่มียอดติดมา */
export async function quoteRegisterCart(ctx: RegisterCtx, actor: RegisterActor, input: RegisterQuoteInput, client?: RegDb): Promise<RegisterQuoteResult> {
  return regGuard("quoteRegisterCart", async (): Promise<RegisterQuoteResult> => {
    const db: RegDb = client ?? prisma;
    const s = await regScope(db, ctx, actor);
    if (isRegRefusal(s)) return s;
    let cart = regParseCart(input, REG_QUOTE_KEYS);
    if (isRegRefusal(cart)) return cart;
    // POS P2.4 ▸ R6: บิลของโต๊ะ ◂
    if (cart.tableSessionId) {
      const tc = await regTableCart(db, s, cart);
      if (isRegRefusal(tc)) return tc;
      cart = tc;
    }
    // POS P2.5 ▸ R4: ใบของแผนแยกบิล ◂
    if (cart.tableSplitPartId) {
      const sc = await regSplitCart(db, s, cart);
      if (isRegRefusal(sc)) return sc;
      cart = sc;
    }
    const p = await regPrice(db, s, cart);
    if (isRegRefusal(p)) return p;
    return { ok: true, ...p.quote, ...regTableOut(cart) };
  });
}

/**
 * POS P1.15: ยอดจากราคาฝั่งเซิร์ฟเวอร์ด้วยเพดานที่ระบุ (null = ไม่จำกัด) — ใช้ภายในเท่านั้น (พักบิลส่วนลดเกินสิทธิ์รออนุมัติ) ·
 * ไม่มี action ห่อ (จอใช้ quoteRegisterCart ที่บังคับเพดานของผู้ขายเสมอ)
 */
export async function quoteRegisterCartWithCap(ctx: RegisterCtx, actor: RegisterActor, input: RegisterQuoteInput, maxDiscountBp: number | null, client?: RegDb): Promise<RegisterQuoteResult> {
  return regGuard("quoteRegisterCartWithCap", async (): Promise<RegisterQuoteResult> => {
    const db: RegDb = client ?? prisma;
    const s = await regScope(db, ctx, actor);
    if (isRegRefusal(s)) return s;
    const cart = regParseCart(input, REG_QUOTE_KEYS);
    if (isRegRefusal(cart)) return cart;
    if (cart.tableSessionId || cart.tableSplitPartId) return regRefuse("VALIDATION"); // POS P2.4 ▸ ภายใน (บิลพักรออนุมัติ) — บิลโต๊ะไม่ผ่านทางนี้ ◂ · POS P2.5 ▸ ใบแยกบิลก็ไม่ผ่าน ◂
    const p = await regPrice(db, s, cart, undefined, maxDiscountBp);
    if (isRegRefusal(p)) return p;
    return { ok: true, ...p.quote };
  });
}

const REG_OVERRIDE_KEYS: ReadonlySet<string> = new Set(["cart", "staffToken", "managerPin", "managerUserId", "heldCartId", "idempotencyKey"]);
/**
 * POS P1.12U fix รอบ 1 (F1) — quote ของจอสำหรับตะกร้าที่มีสิทธิ์เกินเพดาน (PIN ผู้จัดการที่เตรียมไว้ · บิลพักที่อนุมัติแล้ว) — อ่านอย่างเดียว:
 *   quote ปกติก่อน (เพดานของผู้ขาย) ⇒ ไม่ใช่ DISCOUNT_EXCEEDS_LIMIT = คืนตามนั้นทุกไบต์ · เป็น = ตัดสินเพดานด้วย regResolveOverrideCap (①/② ชุดเดียวกับ submit)
 *   แล้วคิดราคาด้วยเพดานนั้น (สิทธิ์สมาชิก/แต้ม/ว่อชเชอร์/คูปองครบเหมือน quote ปกติ)
 *   ปฏิเสธ: VALIDATION (คีย์แปลก · ชนิดผิด · PIN ไม่มีผู้จัดการ · คีย์บิลผิดรูป) · PIN_INVALID/PIN_LOCKED/DEVICE_REVOKED (verifyManagerPin — นับผิดเหมือน submit) ·
 *   APPROVAL_MISMATCH · DISCOUNT_EXCEEDS_LIMIT (ไม่มีสิทธิ์/สิทธิ์ไม่ครอบ/อนุมัติถูกใช้แล้ว) · รหัสอื่นของ quote ปกติ
 *   ไม่มีผลข้างเคียงของ ③/④: ไม่พักบิล ไม่ยื่นคำขอ ไม่ cancelOpenPosRequest ไม่ยึดสิทธิ์ ไม่ audit pos.discount.override
 *   fix รอบ 2 (F1): staffToken = ผู้กระทำแบบเดียวกับ submitRegisterSale (ตรวจก่อนคิดราคา · ผิดชนิด/ผิด/หมดอายุ/เครื่องอื่น = STAFF_TOKEN_INVALID ·
 *   ไม่ถอยไปใช้ผู้ใช้ session) ⇒ เพดานของผู้ขาย + ด่าน "คนพักบิล/pos.sale.manage" ของบิลพักที่อนุมัติ = คนในโทเคน
 */
export async function quoteRegisterCartOverride(ctx: RegisterCtx, actor: RegisterActor, input: RegisterQuoteOverrideInput, client?: RegDb): Promise<RegisterQuoteResult> {
  return regGuard("quoteRegisterCartOverride", async (): Promise<RegisterQuoteResult> => {
    const db: RegDb = client ?? prisma;
    const s0 = await regScope(db, ctx, actor);
    if (isRegRefusal(s0)) return s0;
    const deviceId = regDeviceOf(ctx);
    if (deviceId === false) return regRefuse("VALIDATION", "รหัสเครื่องไม่ถูกต้อง");
    if (!regIsRecord(input) || !regOnlyKeys(input, REG_OVERRIDE_KEYS)) return regRefuse("VALIDATION");
    // fix รอบ 2 (F1): โทเคนผู้ขาย — ตัวตรวจชนิดเดียวกับ regParseSubmit (ผิดชนิด = STAFF_TOKEN_INVALID)
    const staffToken = regOptStr(input.staffToken, 1000);
    if (staffToken === undefined) return regRefuse("STAFF_TOKEN_INVALID");
    const auth = regParseOverrideAuth(input);
    if (isRegRefusal(auth)) return auth;
    let idempotencyKey = "";
    if (input.idempotencyKey !== undefined && input.idempotencyKey !== null) {
      if (!regIsIdemKey(input.idempotencyKey)) return regRefuse("VALIDATION", "ข้อมูลบิลไม่ครบ — ลองใหม่อีกครั้ง");
      idempotencyKey = REG_KEY_PREFIX + input.idempotencyKey;
    }
    let cart = regParseCart(input.cart, REG_QUOTE_KEYS);
    if (isRegRefusal(cart)) return cart;
    // POS P2.4 ▸ บิลโต๊ะ: PIN ผู้จัดการได้ · บิลพักที่อนุมัติไม่ได้ (บิลโต๊ะไม่มีบิลพักรออนุมัติ) ◂
    if (cart.tableSessionId && auth.heldCartId !== null) return regRefuse("VALIDATION", "บิลของโต๊ะใช้บิลพักที่อนุมัติไม่ได้ — ใช้ PIN ผู้จัดการ");
    // fix รอบ 2 (F1): ผู้ขาย = คนในโทเคน เหมือน submitRegisterSale (R3 ของ P1.15) — ตรวจก่อนคิดราคา · ไม่ส่งโทเคน = ผู้ใช้ session เหมือนเดิม
    let s: RegScope = s0;
    if (staffToken !== null) {
      const ta = deviceId ? await staffActorFromToken({ tenantId: s0.tenantId, unitId: s0.unitId, deviceId }, staffToken, db) : null;
      const st = ta ? await regScope(db, ctx, ta) : null;
      if (!st || isRegRefusal(st)) return regRefuse("STAFF_TOKEN_INVALID");
      s = st;
    }
    if (cart.tableSessionId) {
      const tc = await regTableCart(db, s, cart);
      if (isRegRefusal(tc)) return tc;
      cart = tc;
    }
    // POS P2.5 ▸ ใบแยกบิล: บิลพักที่อนุมัติใช้ไม่ได้ (ส่วนลดอยู่บนแผน · ไม่เกินเพดานที่นี่) ◂
    if (cart.tableSplitPartId) {
      if (auth.heldCartId !== null) return regRefuse("VALIDATION");
      const sc = await regSplitCart(db, s, cart);
      if (isRegRefusal(sc)) return sc;
      cart = sc;
    }
    // quote ปกติ (ตัวเดียวกับ quoteRegisterCart) — ไม่เกินเพดานของผู้ขาย = ไม่แตะ PIN/บิลพักเลย
    const p = await regPrice(db, s, cart);
    if (!isRegRefusal(p)) return { ok: true, ...p.quote, ...regTableOut(cart) };
    if (p.code !== "DISCOUNT_EXCEEDS_LIMIT") return p;
    const pay = await regPaySettings(db, s);
    const caps = await regDiscountCaps(db, s);
    const c = await regResolveOverrideCap(db, s, cart, { ...auth, idempotencyKey }, pay, caps, deviceId);
    if (isRegRefusal(c)) return c;
    if (c.via === "none") return p;
    return { ok: true, ...c.priced.quote, ...regTableOut(cart) };
  });
}

// ── POS P1.5 ▸ ตัวช่วยของ held-cart.ts (พัก/เรียกคืน) — ใช้ด่านขอบเขต + ตัวตรวจตะกร้า "ชุดเดียว" กับ quote/submit ◂ ──
/** ด่านขอบเขตเดียวกับหน้าขาย (ร้าน · ระบบ POS · สาขา · เข้าสาขาได้ · pos.sale.create) — ok = ctx/actor ที่ตรวจแล้ว */
export async function registerScopeCheck(
  ctx: RegisterCtx,
  actor: RegisterActor,
  client?: RegDb,
): Promise<{ ok: true; ctx: RegisterCtx; actor: RegisterActor } | RegisterRefusal> {
  const s = await regScope(client ?? prisma, ctx, actor);
  if (isRegRefusal(s)) return s;
  return { ok: true, ctx: { tenantId: s.tenantId, systemId: s.systemId, unitId: s.unitId }, actor: s.actor };
}

/**
 * ตะกร้าจาก client/DB → รูปมาตรฐานของ RegisterQuoteInput (ตัวตรวจเดียวกับ quote · คีย์แปลก/คูปอง = VALIDATION) —
 * ราคาของสินค้าแคตตาล็อกที่ไม่ใช่ราคาเปิด "ถูกตัดทิ้ง" (ไม่เก็บ ไม่เชื่อ · มติ R2) · note ไม่เก็บ (quote/submit ไม่ใช้)
 */
export function registerCanonicalCart(raw: unknown): RegisterQuoteInput | RegisterRefusal {
  // POS P1.12 ▸ มติ 12 (รีวิว F8): บิลพักทิ้ง memberChoices ก่อนตรวจ (ตัดเงียบ ๆ — คีย์แปลกข้างในก็ไม่ถูกตรวจ · เลือกใหม่ที่จอชำระเท่านั้น) ◂
  let held: unknown = raw;
  if (regIsRecord(raw) && "memberChoices" in raw) {
    const { memberChoices: _dropped, ...rest } = raw;
    void _dropped;
    held = rest;
  }
  const c = regParseCart(held, REG_QUOTE_KEYS);
  if (isRegRefusal(c)) return c;
  // POS P2.4 ▸ tableSessionId อยู่นอกตะกร้า (holdRegisterCart({cart, tableSessionId})) — ในตะกร้า = VALIDATION ไม่เงียบทิ้ง ◂
  if (c.tableSessionId) return regRefuse("VALIDATION", "ระบุโต๊ะนอกตะกร้า (tableSessionId) — ไม่ใช่ในตะกร้า");
  if (c.tableSplitPartId) return regRefuse("VALIDATION"); // POS P2.5 ▸ บิลย่อยของแผนแยกบิลพักไม่ได้ ◂
  const lines: RegisterQuoteLineInput[] = c.lines.map((l) => {
    const discount = l.discount ? { discount: { ...l.discount } } : {};
    if (l.kind === "custom") return { name: l.name, qty: l.qty, unitPriceSatang: l.unitPriceSatang, ...discount };
    if (l.kind === "table") return { name: l.name, qty: l.qty, unitPriceSatang: l.unitPriceSatang }; // POS P2.4 ▸ ไม่เกิดจากตัวแกะ (บรรทัดเซิร์ฟเวอร์สร้าง) — กันชนิดเท่านั้น ◂
    return {
      productId: l.productId,
      qty: l.qty,
      ...discount,
      ...(l.openPrice !== null ? { openPrice: true as const, unitPriceSatang: l.openPrice } : {}),
      // P1.2 R13: บิลพักเก็บตัวเลือก (choiceId เท่านั้น) + ป้ายชั่ง/น้ำหนัก — เรียกคืนแล้ว quote ใหม่ด้วยราคาสด
      ...(l.options.length ? { options: l.options.map((choiceId) => ({ choiceId })) } : {}),
      ...(l.weighedBarcode !== null ? { weighedBarcode: l.weighedBarcode } : {}),
      ...(l.weightGrams !== null ? { weightGrams: l.weightGrams } : {}),
    };
  });
  // POS P1.12 ▸ R3 มติ 12: บิลพักเก็บ couponCode (ตรวจใหม่ตอนเรียกคืน) · memberChoices ถูกตัดทิ้งเงียบ ๆ (เลือกใหม่ที่จอชำระเท่านั้น · CD4) ◂
  return {
    lines,
    ...(c.billDiscount ? { billDiscount: { ...c.billDiscount } } : {}),
    ...(c.memberId ? { memberId: c.memberId } : {}),
    ...(c.couponCode ? { couponCode: c.couponCode } : {}),
    ...(c.channelId ? { channelId: c.channelId } : {}), // POS P2.1 ▸ R10 บิลพักเก็บช่องทาง ◂
  };
}

/**
 * POS P1.12 (R5) — ตะกร้าของหน้าขาย → ตะกร้าของกระเป๋าสิทธิ์ (saleWalletCart) สำหรับแผงสิทธิ์ (registerMemberBenefits · อ่านอย่างเดียว):
 * ด่านขอบเขต/สิทธิ์ขายเดียวกับ quote · ราคาจาก DB ชุดเดียวกับ quote · ไม่ตรวจสิทธิ์ราคาเอง/เพดานส่วนลด/สมาชิก/สิทธิ์ที่เลือก (ใช้แสดงสิทธิ์เท่านั้น ไม่ขาย)
 */
export async function registerBenefitsCart(ctx: RegisterCtx, actor: RegisterActor, raw: unknown, client?: RegDb): Promise<{ ok: true; cart: SaleWalletCart } | RegisterRefusal> {
  const db: RegDb = client ?? prisma;
  const s = await regScope(db, ctx, actor);
  if (isRegRefusal(s)) return s;
  let cart = regParseCart(raw, REG_QUOTE_KEYS);
  if (isRegRefusal(cart)) return cart;
  // POS P2.4 ▸ แผงสิทธิ์ของบิลโต๊ะ = บรรทัดจากรายการค้างจ่ายของโต๊ะ (อ่านอย่างเดียว) ◂
  if (cart.tableSessionId) {
    const tc = await regTableCart(db, s, cart);
    if (isRegRefusal(tc)) return tc;
    cart = tc;
  }
  // POS P2.5 ▸ แผงสิทธิ์ของบิลย่อย = บรรทัดของใบ (อ่านอย่างเดียว · ค่าบริการของแผน) ◂
  if (cart.tableSplitPartId) {
    const sc = await regSplitCart(db, s, cart);
    if (isRegRefusal(sc)) return sc;
    cart = sc;
  }
  const p = await regPrice(db, s, { lines: cart.lines, billDiscount: cart.billDiscount, memberId: null, split: cart.split ?? null }, undefined, null, { display: true });
  if (isRegRefusal(p)) return p;
  return { ok: true, cart: saleWalletCart(p.resolved, s.unitId, null) };
}

/** สินค้าที่ "ยังขายได้ที่สาขานี้" ตาม id (กติกามองเห็นเดียวกับกริด) — จอใช้แสดงชื่อ/ราคาบรรทัดที่เรียกคืน · ไม่เจอ = ไม่อยู่ในผล */
export async function registerProductsByIds(ctx: RegisterCtx, actor: RegisterActor, ids: string[], client?: RegDb): Promise<RegisterProduct[]> {
  const db: RegDb = client ?? prisma;
  const s = await regScope(db, ctx, actor);
  const want = [...new Set(ids.filter(regIsId))].slice(0, REGISTER_MAX_LINES);
  if (isRegRefusal(s) || !want.length) return [];
  const visible = (await db.$queryRaw<{ id: string }[]>`SELECT p.id FROM "PosProduct" p WHERE ${regVisibleWhere(s)} AND p.id = ANY(${want}::text[])`).map((r) => r.id);
  return regViews(db, s, await regRowsInOrder(db, s.tenantId, visible));
}

// ── ส่งบิล ──
type RegParsedSubmit = {
  cart: RegParsedCart;
  /** คีย์ที่เก็บจริง = REG_KEY_PREFIX + คีย์ของ client (R4 K1) */
  idempotencyKey: string;
  // POS P2.9 ▸ giftCard เฉพาะ GIFT_CARD ◂ · POS P2.9b ▸ depositId เฉพาะ DEPOSIT · refSaleId = ใบรับมัดจำ (เซิร์ฟเวอร์แก้จาก depositId หลังขอบเขต) ◂
  payMethods: { type: RegisterPayType; amountSatang: number; reference: string | null; giftCard?: { number: string; pin: string }; depositId?: string; refSaleId?: string; phoneLast4?: string }[]; // POS P2.9b fix1 มติ 6 ▸ phoneLast4 ◂
  cashReceivedSatang: number | null;
  expected: number;
  /** P1.6 ทิป (0 = ไม่มี) · หมายเหตุบิล (null = ไม่มี) */
  tipSatang: number;
  note: string | null;
  /** P1.2 R14: ค่าตั้งป้ายชั่ง ณ ตอนเทียบคำขอซ้ำ (โหลดเมื่อมีบรรทัดป้ายชั่งเท่านั้น) */
  wb?: WeighedBarcodeSettings | null;
  /** POS P1.15: โทเคนผู้ขาย (R3) · PIN ผู้จัดการ + ผู้จัดการ (R4) · บิลพักที่อนุมัติส่วนลดแล้ว (R6) — null = ไม่ส่ง */
  staffToken: string | null;
  managerPin: string | null;
  managerUserId: string | null;
  heldCartId: string | null;
  /** ตะกร้าดิบของคำขอ (lines · billDiscount · memberId) — ใช้พักบิลรออนุมัติ (ผ่านตัวตรวจของ held-cart อีกชั้น) */
  rawCart: Record<string, unknown>;
  /** POS P1.13: ผู้ซื้อใบกำกับเต็มรูป (แกะแล้ว · null = ไม่ขอ) · จำผู้ซื้อไว้กับสมาชิกของบิล */
  taxInvoice: TaxInvoiceBuyer | null;
  rememberBuyer: boolean;
  /** ACC T2.11: รหัสคำเตือนที่ติ๊กรับทราบ (ผ่านด่านแล้ว) ◂ */
  taxInvoiceAck: string[];
  /** POS P2.1 ▸ R10: เลขออเดอร์แพลตฟอร์ม (แกะแล้ว · null = ไม่มี) ◂ */
  channelRef: string | null;
  /** POS P2.4 ▸ R7: แฮชชุดรายการจาก quote ของโต๊ะ (บังคับเมื่อมี tableSessionId) · แฮชของรายการที่ผูกบิลเดิม (เทียบคำขอซ้ำ) ◂ */
  expectedTableItemsHash: string | null;
  tableReplayHash?: string | null;
  /** POS P2.4 ▸ fix 2 F6: บรรทัดบิลโต๊ะที่ตัดสต็อกไม่ได้ (จาก regPrice) — log หลังบิลเกิด ◂ */
  tableStockCutFails?: { productId: string | null; code: "NOT_VISIBLE" | "RECIPE" }[];
  /** POS P2.5 ▸ R4: เวอร์ชันของแผนจาก quote ของใบ (บังคับเมื่อมี tableSplitPartId) · บิลเดิมของคีย์เป็นบิลของใบนี้ไหม (เทียบคำขอซ้ำ) ◂ */
  expectedSplitVersion: number | null;
  splitReplaySaleId?: string | null;
};

/** POS P1.15: สตริงเสริม — ไม่ส่ง/null = null · สตริง 1…max ตัวที่สะอาด = ค่า · อื่น = undefined (ผู้เรียกปฏิเสธ) */
const regOptStr = (v: unknown, max: number): string | null | undefined => (v === undefined || v === null ? null : typeof v === "string" && v.length > 0 && v.length <= max && regCleanText(v) ? v : undefined);
type RegOverrideAuth = { managerPin: string | null; managerUserId: string | null; heldCartId: string | null };
/**
 * POS P1.12U fix รอบ 1 (F1) — ตัวตรวจ "สิทธิ์เกินเพดาน" ชุดเดียวของ submit และ quoteRegisterCartOverride (ย้ายมาจาก regParseSubmit · ข้อความ/ลำดับเดิมทุกตัว):
 *   PIN/ผู้จัดการผิดชนิด = VALIDATION · PIN ไม่มีผู้จัดการ = VALIDATION (fix รอบ 1 F2 ของ P1.15) · heldCartId ผิดชนิด = VALIDATION
 */
function regParseOverrideAuth(raw: Record<string, unknown>): RegOverrideAuth | RegisterRefusal {
  const managerPin = regOptStr(raw.managerPin, 32);
  const managerUserId = regOptStr(raw.managerUserId, 200);
  const heldCartId = regOptStr(raw.heldCartId, 200);
  if (managerPin === undefined || managerUserId === undefined) return regRefuse("VALIDATION", "PIN ผู้จัดการไม่ถูกต้อง");
  // fix รอบ 1 F2: PIN ผู้จัดการต้องมาคู่ managerUserId เสมอ (ไม่มีทาง "จับทุกแถว" สำหรับ PIN ผู้จัดการ)
  if (managerPin !== null && managerUserId === null) return regRefuse("VALIDATION", "เลือกผู้จัดการก่อนใส่ PIN");
  if (heldCartId === undefined) return regRefuse("VALIDATION", "รหัสบิลที่พักไม่ถูกต้อง");
  return { managerPin, managerUserId, heldCartId };
}

/** โครงของ submit (ไม่แตะ DB) — วิธีจ่าย CASH/PROMPTPAY เท่านั้น (Addendum 2) · expected ต้องเป็นจำนวนเต็ม ≥ 0 */
function regParseSubmit(raw: unknown): RegParsedSubmit | RegisterRefusal {
  if (!regIsRecord(raw)) return regRefuse("VALIDATION");
  const cart = regParseCart(raw, REG_SUBMIT_KEYS);
  if (isRegRefusal(cart)) return cart;
  if (cart.lines.length === 0 && !cart.tableSessionId && !cart.tableSplitPartId) return regRefuse("VALIDATION", "ยังไม่มีสินค้าในตะกร้า"); // POS P2.4 ▸ บิลโต๊ะ lines = [] ◂ · POS P2.5 ▸ บิลย่อยเช่นกัน ◂
  if (!regIsIdemKey(raw.idempotencyKey)) return regRefuse("VALIDATION", "ข้อมูลบิลไม่ครบ — ลองใหม่อีกครั้ง");
  if (!regIsMoney(raw.expectedGrandTotalSatang)) return regRefuse("VALIDATION", "ยอดที่ต้องชำระไม่ถูกต้อง — ตรวจยอดใหม่อีกครั้ง");
  const pmRaw: unknown = raw.payMethods;
  // B1.1 (มติ 3.2 ข้อ 5): รายการว่างได้ (บิลยอด 0) — ว่างกับยอด ≠ 0 = PAYMENT_MISMATCH ที่ขั้น ④
  if (!Array.isArray(pmRaw)) return regRefuse("VALIDATION", "วิธีชำระเงินไม่ถูกต้อง");
  // P1.6 R2: แบ่งจ่าย 1…10 รายการ (ชนิดซ้ำได้ — เช่น บัตรสองใบ) · เกิน = SPLIT_INVALID ไม่มีบิล
  if (pmRaw.length > REGISTER_MAX_PAY_METHODS) return regRefuse("SPLIT_INVALID");
  const payMethods: RegParsedSubmit["payMethods"] = [];
  for (const p of pmRaw as unknown[]) {
    if (!regIsRecord(p) || !regOnlyKeys(p, REG_PAY_KEYS)) return regRefuse("VALIDATION", "วิธีชำระเงินไม่ถูกต้อง");
    if (!(REGISTER_PAY_TYPES as readonly unknown[]).includes(p.type)) return regRefuse("VALIDATION", "หน้าขายนี้รับเงินสด พร้อมเพย์ โอน บัตร เครดิตร้าน และแพลตฟอร์ม (เฉพาะออเดอร์แพลตฟอร์ม) เท่านั้น");
    // B1.1: แต่ละรายการต้อง ≥ 1 สตางค์ (รายการยอด 0 = VALIDATION — บิลยอด 0 ส่งรายการว่าง)
    if (!regIsMoney(p.amountSatang) || p.amountSatang < 1) return regRefuse("VALIDATION", "จำนวนเงินของแต่ละวิธีต้องเป็นจำนวนเต็มสตางค์ตั้งแต่ 1");
    // เงินสดได้รายการเดียว (เงินที่รับ/ทอนผูกกับแถวเงินสดแถวเดียว · มติ §8 ข้อ 2)
    if (p.type === "CASH" && payMethods.some((x) => x.type === "CASH")) return regRefuse("VALIDATION", "เงินสดใส่ได้รายการเดียว");
    // POS P2.9 ▸ R7: เครดิตร้านได้รายการเดียว ไม่มีเลขอ้างอิง (สมาชิกของบิล = เจ้าของเครดิต — ตรวจตอนส่ง) ◂
    if (p.type === "STORE_CREDIT" && (payMethods.some((x) => x.type === "STORE_CREDIT") || (p.reference !== undefined && p.reference !== null))) return regRefuse("VALIDATION", "เครดิตร้านใส่ได้รายการเดียว และไม่มีเลขอ้างอิง");
    // POS P2.9 ▸ R1 R3 (มติ 3 4): บัตรของขวัญ = giftCard {number, pin} ตรงตัว · ไม่มีเลขอ้างอิง · ≤ 3 ใบ ไม่ซ้ำ · giftCard บนแถวอื่น = VALIDATION ◂
    let giftCard: { number: string; pin: string } | undefined;
    if (p.giftCard !== undefined || p.type === "GIFT_CARD") {
      const g = p.giftCard;
      // POS P2.9 ▸ fix1 H6 (มติ 8): pin ไม่ส่งได้ (จอลบ PIN ออกจากที่เก็บบิลค้างส่ง) — รับเฉพาะการส่งซ้ำคีย์ที่มีบิลแล้ว (ตรวจหลังค้นคีย์ซ้ำใน submit) ◂
      const pinless = regIsRecord(g) && (g.pin === undefined || g.pin === null);
      if (p.type !== "GIFT_CARD" || !regIsRecord(g) || !regOnlyKeys(g, REG_GIFT_KEYS) || typeof g.number !== "string" || (!pinless && typeof g.pin !== "string")) return regRefuse("VALIDATION", "ข้อมูลบัตรของขวัญไม่ถูกต้อง");
      const number = g.number.trim().toUpperCase();
      if (!number || number.length > 40 || !regCleanText(number) || (!pinless && !/^[0-9]{4,12}$/.test(String(g.pin))) || (p.reference !== undefined && p.reference !== null)) return regRefuse("VALIDATION", "ข้อมูลบัตรของขวัญไม่ถูกต้อง");
      if (payMethods.filter((x) => x.type === "GIFT_CARD").length >= MAX_GIFT_CARD_ROWS || payMethods.some((x) => x.giftCard?.number === number)) return regRefuse("VALIDATION", "ใช้บัตรของขวัญได้ไม่เกิน 3 ใบต่อบิล และใบเดียวกันได้รายการเดียว");
      giftCard = { number, pin: pinless ? "" : String(g.pin) };
    }
    // POS P2.9b ▸ R4 มติ 2: มัดจำ = {DEPOSIT, amountSatang, depositId} ตรงตัว (ไม่มี depositId = VALIDATION — PAR p1.3 S3.38 / p1.6 T6) ·
    //   ไม่มีเลขอ้างอิง · ≤ 3 ใบ ไม่ซ้ำ · depositId บนแถวอื่น = VALIDATION (ใบรับของ depositId ตรวจหลังขอบเขตใน submit) ◂
    let depositId: string | undefined;
    if (p.depositId !== undefined || p.type === "DEPOSIT") {
      if (p.type !== "DEPOSIT" || !regIsId(p.depositId) || (p.reference !== undefined && p.reference !== null)) return regRefuse("VALIDATION", "เลือกมัดจำที่จะใช้ก่อนชำระ");
      if (payMethods.filter((x) => x.type === "DEPOSIT").length >= MAX_DEPOSIT_ROWS || payMethods.some((x) => x.depositId === p.depositId)) return regRefuse("VALIDATION", "ใช้มัดจำได้ไม่เกิน 3 ใบต่อบิล และใบเดียวกันได้รายการเดียว");
      depositId = p.depositId;
    }
    // POS P2.9b ▸ fix1 มติ 6 (hunt D5): 4 หลักท้ายของเบอร์ผู้ฝากมัดจำ walk-in — เฉพาะแถว DEPOSIT · ตัวเลข 4 หลักเท่านั้น ◂
    let phoneLast4: string | undefined;
    if (p.phoneLast4 !== undefined && p.phoneLast4 !== null) {
      if (p.type !== "DEPOSIT" || typeof p.phoneLast4 !== "string" || !/^\d{4}$/.test(p.phoneLast4)) return regRefuse("VALIDATION", "4 หลักท้ายของเบอร์ไม่ถูกต้อง");
      phoneLast4 = p.phoneLast4;
    }
    let reference: string | null = null;
    if (p.reference !== undefined && p.reference !== null) {
      // POS P1.7 ▸ พร้อมเพย์รับเลขอ้างอิงได้เฉพาะ id ใบขอรับเงิน (pi_…) · อื่น ๆ = VALIDATION เหมือน P1.6 ◂
      if (p.type !== "CARD" && p.type !== "TRANSFER" && !(p.type === "PROMPTPAY" && isPaymentIntentId(p.reference))) return regRefuse("VALIDATION", "เลขอ้างอิงใส่ได้เฉพาะบัตรและโอน");
      // POS P1.7 fix F1a ▸ id ใบขอรับเงิน (pi_…) ใช้ได้กับพร้อมเพย์/บัตรเท่านั้น — บนโอน = VALIDATION (กันอ้าง intent ซ้อนในบิลเดียว) ◂
      if (p.type !== "PROMPTPAY" && p.type !== "CARD" && typeof p.reference === "string" && isPaymentIntentId(p.reference.trim())) return regRefuse("VALIDATION", "เลขอ้างอิงนี้ใช้ได้กับพร้อมเพย์/บัตรเท่านั้น");
      if (typeof p.reference !== "string" || p.reference.length > REGISTER_REFERENCE_MAX || !regCleanText(p.reference)) return regRefuse("VALIDATION", "เลขอ้างอิงไม่ถูกต้อง");
      reference = p.reference.trim() || null;
    }
    payMethods.push({ type: p.type as RegisterPayType, amountSatang: p.amountSatang, reference, ...(giftCard ? { giftCard } : {}), ...(depositId ? { depositId } : {}), ...(phoneLast4 ? { phoneLast4 } : {}) });
  }
  let cashReceivedSatang: number | null = null;
  if (raw.cashReceivedSatang !== undefined && raw.cashReceivedSatang !== null) {
    if (!regIsMoney(raw.cashReceivedSatang)) return regRefuse("VALIDATION", "จำนวนเงินที่รับต้องเป็นจำนวนเต็มสตางค์ที่ไม่ติดลบ");
    cashReceivedSatang = raw.cashReceivedSatang;
  }
  const cash = payMethods.find((p) => p.type === "CASH")?.amountSatang ?? 0;
  if (cash === 0 && cashReceivedSatang !== null && cashReceivedSatang !== 0) return regRefuse("VALIDATION", "ไม่มีส่วนเงินสด — ไม่ต้องกรอกเงินที่รับ");
  // P1.6 ทิป: จำนวนเต็มสตางค์ ≥ 0 (เปิดรับทิปไหม ตรวจกับค่าตั้งของระบบตอน submit)
  let tipSatang = 0;
  if (raw.tipSatang !== undefined && raw.tipSatang !== null) {
    if (!regIsMoney(raw.tipSatang)) return regRefuse("VALIDATION", "ทิปต้องเป็นจำนวนเต็มสตางค์ที่ไม่ติดลบ");
    tipSatang = raw.tipSatang;
  }
  // P1.6 R5 หมายเหตุบิล
  let note: string | null = null;
  if (raw.note !== undefined && raw.note !== null) {
    if (typeof raw.note !== "string" || raw.note.length > REGISTER_NOTE_MAX || !regCleanText(raw.note)) return regRefuse("VALIDATION", `หมายเหตุบิลยาวได้ไม่เกิน ${REGISTER_NOTE_MAX} ตัวอักษร`);
    note = raw.note.length > 0 ? raw.note : null;
  }
  // POS P1.15 ▸ คีย์ใหม่ (ตรงตัว) — ผิดชนิด = VALIDATION · PIN ผิดรูปไม่ใช่ VALIDATION (= PIN_INVALID ตอนตรวจ) ◂
  const staffToken = regOptStr(raw.staffToken, 1000);
  if (staffToken === undefined) return regRefuse("STAFF_TOKEN_INVALID");
  // POS P1.12U fix รอบ 1 (F1): PIN ผู้จัดการ · ผู้จัดการ · บิลพัก — ตัวตรวจชุดเดียวกับ quoteRegisterCartOverride ◂
  const auth = regParseOverrideAuth(raw);
  if (isRegRefusal(auth)) return auth;
  const { managerPin, managerUserId, heldCartId } = auth;
  // POS P1.13 ▸ R2: ผู้ซื้อของใบกำกับเต็มรูป — ผิด = TAX_ID_INVALID / VALIDATION ก่อนเขียนอะไรทั้งสิ้น (ก่อนค้นคีย์ซ้ำ) ◂
  let taxInvoice: TaxInvoiceBuyer | null = null;
  if (raw.taxInvoice !== undefined && raw.taxInvoice !== null) {
    const b = parseTaxInvoiceBuyer(raw.taxInvoice);
    if (!b.ok) return regRefuse(b.code, b.message);
    taxInvoice = b.buyer;
  }
  // ACC T2.11 ▸ ผู้ซื้อไม่มีเลข = คำเตือน BUYER_TAX_ID_MISSING ต้องติ๊กรับทราบ (taxInvoiceAck) — ไม่ติ๊ก = LEGAL_ACK_REQUIRED ก่อนเขียนอะไร (ไม่บล็อกถาวร) ◂
  const taxInvoiceAck = parseAckCodes(raw.taxInvoiceAck);
  if (!taxInvoiceAck) return regRefuse("VALIDATION", "รหัสรับทราบคำเตือนไม่ถูกต้อง");
  if (taxInvoice) {
    const unacked = buyerTaxIdUnacked(taxInvoice, taxInvoiceAck);
    if (unacked.length) return { ...regRefuse("LEGAL_ACK_REQUIRED"), legal: { code: "LEGAL_ACK_REQUIRED", warnings: unacked } };
  }
  if (raw.rememberBuyer !== undefined && raw.rememberBuyer !== null && typeof raw.rememberBuyer !== "boolean") return regRefuse("VALIDATION", "ค่าจำผู้ซื้อไม่ถูกต้อง");
  const rememberBuyer = raw.rememberBuyer === true;
  // POS P2.1 ▸ R10: เลขออเดอร์แพลตฟอร์ม (ตัดช่องว่าง · ≤ 40 · ว่าง = null) ◂
  let channelRef: string | null = null;
  if (raw.channelRef !== undefined && raw.channelRef !== null) {
    if (typeof raw.channelRef !== "string" || [...raw.channelRef.trim()].length > CHANNEL_REF_MAX || !regCleanText(raw.channelRef)) return regRefuse("VALIDATION", `เลขออเดอร์แพลตฟอร์มยาวได้ไม่เกิน ${CHANNEL_REF_MAX} ตัวอักษร`);
    channelRef = raw.channelRef.trim() || null;
  }
  // POS P2.4 ▸ R7: แฮชชุดรายการ (บังคับคู่ tableSessionId · ไม่มีโต๊ะ = ห้ามส่ง) · บิลโต๊ะไม่ใช้บิลพักที่อนุมัติ ◂
  let expectedTableItemsHash: string | null = null;
  if (raw.expectedTableItemsHash !== undefined && raw.expectedTableItemsHash !== null) {
    if (!cart.tableSessionId || !regIsId(raw.expectedTableItemsHash)) return regRefuse("VALIDATION", "ข้อมูลรายการของโต๊ะไม่ถูกต้อง — ตรวจยอดใหม่อีกครั้ง");
    expectedTableItemsHash = raw.expectedTableItemsHash;
  }
  if (cart.tableSessionId && expectedTableItemsHash === null) return regRefuse("VALIDATION", "ข้อมูลรายการของโต๊ะไม่ครบ — ตรวจยอดใหม่อีกครั้ง");
  if (cart.tableSessionId && heldCartId !== null) return regRefuse("VALIDATION", "บิลของโต๊ะใช้บิลพักที่อนุมัติไม่ได้ — ใช้ PIN ผู้จัดการ");
  // POS P2.5 ▸ R4: เวอร์ชันของแผน (บังคับคู่ tableSplitPartId · ไม่มีบิลย่อย = ห้ามส่ง) · บิลย่อยไม่ใช้บิลพักที่อนุมัติ ◂
  let expectedSplitVersion: number | null = null;
  if (raw.expectedSplitVersion !== undefined && raw.expectedSplitVersion !== null) {
    const v = raw.expectedSplitVersion;
    if (!cart.tableSplitPartId || typeof v !== "number" || !Number.isInteger(v) || v < 1) return regRefuse("VALIDATION", "ข้อมูลแผนแยกบิลไม่ถูกต้อง — ตรวจยอดใหม่อีกครั้ง");
    expectedSplitVersion = v;
  }
  if (cart.tableSplitPartId && expectedSplitVersion === null) return regRefuse("VALIDATION", "ข้อมูลแผนแยกบิลไม่ครบ — ตรวจยอดใหม่อีกครั้ง");
  if (cart.tableSplitPartId && heldCartId !== null) return regRefuse("VALIDATION", "บิลย่อยใช้บิลพักที่อนุมัติไม่ได้");
  const rawCart: Record<string, unknown> = { lines: raw.lines };
  if (raw.billDiscount !== undefined && raw.billDiscount !== null) rawCart.billDiscount = raw.billDiscount;
  if (raw.memberId !== undefined && raw.memberId !== null) rawCart.memberId = raw.memberId;
  if (cart.couponCode) rawCart.couponCode = cart.couponCode; // POS P1.12 ◂
  if (cart.channelId) rawCart.channelId = cart.channelId; // POS P2.1 ◂
  return {
    cart,
    idempotencyKey: REG_KEY_PREFIX + raw.idempotencyKey,
    payMethods,
    cashReceivedSatang,
    expected: raw.expectedGrandTotalSatang,
    tipSatang,
    note,
    staffToken,
    managerPin,
    managerUserId,
    heldCartId,
    rawCart,
    taxInvoice,
    rememberBuyer,
    taxInvoiceAck, // ACC T2.11 ◂
    channelRef, // POS P2.1 ◂
    expectedTableItemsHash, // POS P2.4 ◂
    expectedSplitVersion, // POS P2.5 ◂
  };
}

// P1.2 R14: บรรทัดพกตัวเลือกที่บันทึก (PosSaleLineOption) มาด้วย — ใช้เทียบคำขอซ้ำ
// POS P1.12: + คูปองของบิล (โค้ด · ส่วนลด) — ใช้แยกส่วนลดท้ายบิลออกจากคูปอง/สิทธิ์สมาชิกตอนเทียบคำขอซ้ำ
type RegSaleRowBase = Prisma.PosSaleGetPayload<{ include: { lines: { include: { options: true } }; payments: true } }>;
// POS P2.9 ▸ fix3 N4: payments[].giftCardNumber = หมายเลขบัตรของแถว GIFT_CARD (เทียบคำขอซ้ำเท่านั้น) ◂
type RegSaleRow = Omit<RegSaleRowBase, "payments"> & { payments: (RegSaleRowBase["payments"][number] & { giftCardNumber?: string })[]; coupons: { code: string; discountSatang: number }[] };
async function regLoadSale(db: RegDb, tenantId: string, idempotencyKey: string): Promise<RegSaleRow | null> {
  // B1.1: ลำดับคงที่ (การเทียบเป็น multiset อยู่แล้ว — ลำดับนี้ให้ผลอ่านซ้ำได้เหมือนเดิมทุกครั้ง)
  const sale = await db.posSale.findUnique({
    where: { tenantId_idempotencyKey: { tenantId, idempotencyKey } },
    include: { lines: { orderBy: { id: "asc" }, include: { options: { orderBy: { id: "asc" } } } }, payments: { orderBy: { id: "asc" } } },
  });
  if (!sale) return null;
  const reds = await db.couponRedemption.findMany({
    where: { tenantId, OR: [{ saleId: sale.id }, { refType: "PosSale", refId: sale.id }] },
    select: { discountSatang: true, coupon: { select: { code: true } } },
  });
  // POS P2.9 ▸ fix3 N4: หมายเลขบัตรของแถว GIFT_CARD เดิม (เทียบคำขอซ้ำ · ไม่มีแถวบัตร = ไม่มี query · ไม่ส่งออกจอ) ◂
  const gcIds = sale.payments.filter((p) => p.type === "GIFT_CARD" && p.giftCardId).map((p) => p.giftCardId!);
  const cardNo = gcIds.length ? await (await import("@/lib/modules/member")).giftCardNumbersByIds(tenantId, gcIds) : new Map<string, string>();
  return {
    ...sale,
    payments: sale.payments.map((p) => ({ ...p, giftCardNumber: p.type === "GIFT_CARD" && p.giftCardId ? (cardNo.get(p.giftCardId) ?? "") : "" })),
    coupons: reds.map((r) => ({ code: (r.coupon?.code ?? "").toUpperCase(), discountSatang: r.discountSatang })),
  };
}

/** กุญแจของบรรทัดแบบมาตรฐาน (ราคาต่อหน่วย · จำนวน · ส่วนลดเป็นสตางค์) */
const regTup = (unitPriceSatang: number, qty: number, discountSatang: number) => `${unitPriceSatang}|${qty}|${discountSatang}`;
/** multiset → สตริงเดียว (เรียงแล้ว) */
const regBag = (xs: string[]) => xs.slice().sort().join("\n");

/**
 * B1.1 (มติ 3.2 ข้อ 1) — บรรทัดของคำขอ = บรรทัดของบิลที่บันทึกไหม แบบไม่ขึ้นกับลำดับและตรงตัว (ไม่ใช่จับคู่แบบตะกละ):
 *   • รายการกำหนดเอง: multiset ของ (ชื่อ · ราคา · จำนวน · ส่วนลดสตางค์) ต้องเท่ากันทุกตัว
 *   • สินค้า: แยกตาม productId — บรรทัดราคาเปิด (ราคารู้จากคำขอ) + บรรทัดปกติ (ราคา = ราคาแคตตาล็อกตอนขาย ไม่ได้เก็บแยก
 *     แต่ทุกบรรทัดปกติของสินค้าเดียวในบิลเดียวใช้ราคาเดียวกันเสมอ เพราะ regPrice อ่านราคาครั้งเดียว) ⇒ ต้องมีราคา c หนึ่งค่า
 *     จากราคาที่บันทึกของสินค้านั้น ที่ทำให้ multiset (ราคาเปิด ∪ ปกติ@c) เท่ากับ multiset ที่บันทึกพอดี
 *   ส่วนลดของคำขอคิดด้วยสูตรเดียวกับ priceCart บนฐานราคาที่ใช้เทียบ · ราคาแคตตาล็อกที่เปลี่ยนหลังขายไม่ทำให้ "ต่าง"
 */
type RegProductLine = Extract<RegParsedLine, { kind: "product" }>;
type RegStoredLine = RegSaleRow["lines"][number];
/** P1.2 R14: ชุดตัวเลือกแบบไม่ขึ้นกับลำดับ */
const regOptKey = (ids: readonly string[]) => [...ids].sort().join(",");
const regIsWeighedReq = (l: RegProductLine) => l.weighedBarcode !== null || l.weightGrams !== null;

/**
 * P1.2 R14 — บรรทัดชั่งของคำขอ ↔ บรรทัดชั่งที่บันทึก (จับคู่หนึ่งต่อหนึ่งแบบ augmenting path · ไม่ตะกละ):
 *   สินค้า · ชุดตัวเลือก · จำนวน เท่ากัน และ น้ำหนักกรอกเอง/ป้าย WEIGHT = กรัมเท่ากัน · ป้าย PRICE = ราคาบนป้าย = ราคาที่บันทึก − Σ delta ที่บันทึก ·
 *   ส่วนลดของคำขอคิดบนราคาที่บันทึก = ส่วนลดที่บันทึก · ป้ายที่อ่านไม่ได้แล้ว (ปิดค่าตั้งภายหลัง) = ไม่ตรง
 */
function regWeighedEqual(req: RegProductLine[], stored: RegStoredLine[], wb: WeighedBarcodeSettings | null): boolean {
  if (req.length !== stored.length) return false;
  if (!req.length) return true;
  const fits = (r: RegProductLine, x: RegStoredLine): boolean => {
    if (x.productId !== r.productId || x.qty !== r.qty || x.weightGrams === null) return false;
    if (regOptKey(x.options.map((o) => o.choiceId)) !== regOptKey(r.options)) return false;
    if (regDiscountSatang(r.discount, x.unitPriceSatang * x.qty) !== x.discountSatang) return false;
    if (r.weightGrams !== null) return x.weightGrams === r.weightGrams;
    const p = wb && r.weighedBarcode !== null ? parseWeighedBarcode(r.weighedBarcode, wb) : null;
    if (!p) return false;
    if (p.kind === "WEIGHT") return x.weightGrams === p.grams;
    return x.unitPriceSatang - x.options.reduce((t, o) => t + o.priceDeltaSatang, 0) === p.priceSatang;
  };
  const owner: (number | null)[] = stored.map(() => null);
  const tryAssign = (ri: number, seen: boolean[]): boolean => {
    for (let si = 0; si < stored.length; si++) {
      if (seen[si] || !fits(req[ri]!, stored[si]!)) continue;
      seen[si] = true;
      if (owner[si] === null || tryAssign(owner[si]!, seen)) {
        owner[si] = ri;
        return true;
      }
    }
    return false;
  };
  for (let ri = 0; ri < req.length; ri++) if (!tryAssign(ri, stored.map(() => false))) return false;
  return true;
}

function regLinesEqual(req: RegParsedLine[], stored: RegSaleRow["lines"], wb: WeighedBarcodeSettings | null = null): boolean {
  if (stored.length !== req.length) return false;
  const sCustom = stored.filter((x) => x.productId === null).map((x) => `${x.name}|${regTup(x.unitPriceSatang, x.qty, x.discountSatang)}`);
  const rCustom = req.flatMap((l) => (l.kind === "custom" ? [`${l.name}|${regTup(l.unitPriceSatang, l.qty, regDiscountSatang(l.discount, l.unitPriceSatang * l.qty))}`] : []));
  if (regBag(sCustom) !== regBag(rCustom)) return false;
  // P1.2 R14: บรรทัดชั่งเทียบแยก (น้ำหนัก/ป้ายเป็นส่วนหนึ่งของตัวตนบรรทัด)
  const rProd = req.filter((l): l is RegProductLine => l.kind === "product");
  const sProd = stored.filter((x) => x.productId !== null);
  if (!regWeighedEqual(rProd.filter(regIsWeighedReq), sProd.filter((x) => x.weightGrams !== null), wb)) return false;
  // บรรทัดปกติ: กลุ่ม = สินค้า + ชุดตัวเลือก (ทุกบรรทัดของกลุ่มเดียวกันในบิลเดียวใช้ราคาเดียวกันเสมอ — ฐาน + Σ delta อ่านครั้งเดียว) ·
  //   ไม่มีตัวเลือกเลย = กลุ่มของสินค้าแบบเดิมทุกประการ (payload แบบ P1.3 เทียบเหมือนวันนี้)
  const rPlain = rProd.filter((l) => !regIsWeighedReq(l));
  const sPlain = sProd.filter((x) => x.weightGrams === null);
  const gk = (pid: string, opts: readonly string[]) => `${pid}#${regOptKey(opts)}`;
  const sKey = (x: RegStoredLine) => gk(x.productId!, x.options.map((o) => o.choiceId));
  const groups = new Set<string>([...sPlain.map(sKey), ...rPlain.map((l) => gk(l.productId, l.options))]);
  for (const g of groups) {
    const sLines = sPlain.filter((x) => sKey(x) === g);
    const target = regBag(sLines.map((x) => regTup(x.unitPriceSatang, x.qty, x.discountSatang)));
    const mine = rPlain.filter((l) => gk(l.productId, l.options) === g);
    const open = mine.filter((l) => l.openPrice !== null).map((l) => regTup(l.openPrice!, l.qty, regDiscountSatang(l.discount, l.openPrice! * l.qty)));
    const plain = mine.filter((l) => l.openPrice === null);
    if (sLines.length !== mine.length) return false;
    if (plain.length === 0) {
      if (regBag(open) !== target) return false;
      continue;
    }
    const candidates = [...new Set(sLines.map((x) => x.unitPriceSatang))];
    const fits = candidates.some((c) => regBag([...open, ...plain.map((l) => regTup(c, l.qty, regDiscountSatang(l.discount, c * l.qty)))]) === target);
    if (!fits) return false;
  }
  return true;
}

/**
 * บิลที่มีคีย์นี้อยู่แล้ว = คำขอเดียวกันไหม (ไม่มีคอลัมน์เก็บลายนิ้วมือคำขอ ⇒ เทียบคำขอกับบิลที่บันทึกจริง ด้วยราคาที่บันทึกไว้):
 * สาขา/ระบบ/ที่มา POS · สมาชิก · ยอดที่คาด = ยอดบิล · วิธีจ่าย+จำนวน (multiset) · ส่วนลดท้ายบิล · บรรทัด (regLinesEqual)
 * (cashReceivedSatang ไม่ได้บันทึก ⇒ ไม่อยู่ในการเทียบ · เงินทอนของคำตอบซ้ำคิดจากคำขอ — D12)
 */
function regSameSubmission(s: RegScope, req: RegParsedSubmit, sale: RegSaleRow): boolean {
  if (sale.unitId !== s.unitId || sale.systemId !== s.systemId || sale.sourceModule !== regSaleSource(s)) return false; // POS P2.13 ▸ ที่มา API = คำขอของคีย์เดียวกัน ◂
  if (s.apiKeyId && sale.sourceId !== s.apiKeyId) return false; // POS P2.13 ◂
  if ((sale.memberId ?? null) !== req.cart.memberId) return false;
  if (sale.grandTotalSatang !== req.expected) return false;
  // P1.6: ทิป + หมายเหตุบิลเป็นส่วนหนึ่งของคำขอ
  if (sale.tipSatang !== req.tipSatang || (sale.note ?? null) !== req.note) return false;
  // POS P2.9 ▸ fix3 N4: แถว GIFT_CARD เทียบหมายเลขบัตรด้วย (คีย์เดิมบัตรคนละใบ = IDEMPOTENCY_CONFLICT) ◂
  // POS P2.9b ▸ N4: แถว DEPOSIT เทียบใบรับมัดจำด้วย (คีย์เดิมมัดจำคนละใบ = IDEMPOTENCY_CONFLICT) ◂
  const payKey = (xs: { type: string; amountSatang: number; card: string; dep: string }[]) => regBag(xs.map((p) => `${p.type}:${p.amountSatang}${p.type === "GIFT_CARD" ? `:${p.card}` : ""}${p.type === "DEPOSIT" ? `:${p.dep}` : ""}`));
  if (payKey(sale.payments.map((p) => ({ type: p.type, amountSatang: p.amountSatang, card: p.giftCardNumber ?? "", dep: p.refSaleId ?? "" }))) !== payKey(req.payMethods.map((p) => ({ type: p.type, amountSatang: p.amountSatang, card: p.giftCard?.number ?? "", dep: p.refSaleId ?? "" })))) return false;
  // POS P1.12: PosSale.discountSatang = ท้ายบิล + คูปอง + สิทธิ์สมาชิก (Σ memberBenefits) — เทียบส่วนท้ายบิลหลังหักสองส่วนนั้น ·
  //   คูปอง (โค้ด) · แต้มที่ตัด · ว่อชเชอร์ ต้องตรงคำขอ (บิลก่อน P1.12 ไม่มี memberBenefits/คูปอง = 0 เหมือนเดิม)
  const ben = regIsRecord(sale.memberBenefits) ? sale.memberBenefits : null;
  const benLines = ben && Array.isArray(ben.lines) ? (ben.lines as unknown[]) : [];
  const memberPart = benLines.reduce<number>((t, l) => t + (regIsRecord(l) && typeof l.discountSatang === "number" ? l.discountSatang : 0), 0);
  const couponPart = sale.coupons.reduce((t, c) => t + c.discountSatang, 0);
  if (sale.discountSatang - couponPart - memberPart !== regDiscountSatang(req.cart.billDiscount, sale.subtotalSatang)) return false;
  if (regBag(sale.coupons.map((c) => c.code)) !== regBag(req.cart.couponCode ? [req.cart.couponCode.toUpperCase()] : [])) return false;
  if ((ben && typeof ben.pointsBurned === "number" ? ben.pointsBurned : 0) !== (req.cart.memberChoices?.points ?? 0)) return false;
  if ((sale.voucherUseIds[0] ?? null) !== (req.cart.memberChoices?.voucherId ?? null)) return false;
  // POS P2.4 ▸ R7: บิลโต๊ะ = คำขอเดียวกันเมื่อเป็นบิลของ session เดียวกัน และชุดรายการที่ผูกบิลเดิม = ชุดที่ quote ให้มา (แฮช) ◂
  if (req.cart.tableSessionId) return sale.sourceId === req.cart.tableSessionId && !!req.tableReplayHash && req.tableReplayHash === req.expectedTableItemsHash;
  // POS P2.5 ▸ R4: บิลย่อย = คำขอเดียวกันเมื่อบิลเดิมของคีย์คือบิลที่ใบนี้ถืออยู่ (void แล้ว/จ่ายใหม่ด้วยคีย์อื่น = ต่าง) ◂
  if (req.cart.tableSplitPartId) return !!req.splitReplaySaleId && req.splitReplaySaleId === sale.id && !!sale.sourceId;
  return regLinesEqual(req.cart.lines, sale.lines, req.wb ?? null);
}

const regChange = (req: RegParsedSubmit): number => {
  const cash = req.payMethods.find((p) => p.type === "CASH")?.amountSatang ?? 0;
  return cash > 0 && req.cashReceivedSatang !== null ? req.cashReceivedSatang - cash : 0;
};
/**
 * คีย์นี้มีบิลแล้ว: payload เดิม + บิลยัง PAID = บิลเดิม (ok) · อย่างอื่นทั้งหมด (payload ต่าง หรือบิลถูก VOIDED/คืนแล้ว) =
 * IDEMPOTENCY_CONFLICT ที่พก saleId · receiptNo · saleStatus ของบิลนั้น (มติ 3.2 ข้อ 1–2 — ห้ามตอบ ok ให้บิลที่ยกเลิกแล้ว)
 * — R4 K2: พกรายละเอียดเฉพาะบิล POS ของระบบ+สาขาเดียวกัน · อื่น ๆ = CONFLICT เปล่า
 */
function regDuplicate(s: RegScope, req: RegParsedSubmit, sale: RegSaleRow, duplicated: boolean): RegisterSubmitResult {
  // POS P1.8 F7 ▸ คีย์นี้เป็นของใบคืน (REFUND) = ชนเปล่า ๆ — ไม่ตอบใบคืนเป็นบิลขาย และไม่พกรายละเอียดของมัน ◂
  if (sale.docType === "REFUND") return regRefuse("IDEMPOTENCY_CONFLICT");
  // POS P2.1 ▸ CD3: ช่องทางต่าง = คำขอต่าง (ไม่ส่ง = หน้าร้าน · บิลเดิมไม่มีช่องทาง = หน้าร้าน) ◂
  const channelDiffers = req.cart.channelId ? sale.channelId !== req.cart.channelId : !!sale.channelCode && sale.channelCode !== "STORE";
  if (sale.status !== "PAID" || channelDiffers || !regSameSubmission(s, req, sale)) {
    // R4 K2: รายละเอียดบิล (saleId · receiptNo · สถานะ) เฉพาะบิล POS ของระบบ+สาขาเดียวกับคำขอ (ผู้ขายผ่าน regScope ของสาขานี้แล้ว = มองเห็นได้)
    //   อย่างอื่น (สาขาอื่น · โมดูลอื่นที่ถือคีย์ reg2:… ผ่านหน้าขายเดิม) = CONFLICT เปล่า ไม่มีฟิลด์บิลเลย
    if (sale.sourceModule !== regSaleSource(s) || sale.unitId !== s.unitId || sale.systemId !== s.systemId) return regRefuse("IDEMPOTENCY_CONFLICT"); // POS P2.13 ▸ regSaleSource ◂
    return { ok: false, code: "IDEMPOTENCY_CONFLICT", message: REG_MESSAGE.IDEMPOTENCY_CONFLICT, saleId: sale.id, receiptNo: sale.receiptNo, saleStatus: sale.status };
  }
  // POS P4.3 ▸ F-P3-16 · CD-P43-O6: บิลวางบิล = พกวันครบกำหนด (สำเนาที่ createSale เขียนครั้งเดียว · บิลซ้ำคีย์ได้ค่าเดิม) · บิลอื่นไม่มีคีย์ ◂
  const creditTerms = saleCreditTermsView(sale.creditTerms);
  return { ok: true, saleId: sale.id, receiptNo: sale.receiptNo, grandTotalSatang: sale.grandTotalSatang, changeSatang: regChange(req), duplicated, ...(creditTerms ? { creditTerms } : {}) };
}

/**
 * ส่งบิล (สเปก §3.4 · Addendum 2) — ลำดับ:
 *   ขอบเขต/สิทธิ์ขาย → โครงคำขอ (VALIDATION · TOO_MANY_LINES · INVALID_LINE) → ⑤ เงินสดที่รับ (R4 K4 · ก่อนค้นคีย์) → ① คีย์เดิม (reg2:+คีย์ · R4 K1): payload เดิม = บิลเดิม (duplicated:true
 *   แม้ราคาเปลี่ยนแล้ว) · payload ต่าง = IDEMPOTENCY_CONFLICT → ② คิดราคาใหม่จาก DB (ปฏิเสธของ quote ทั้งหมด) → ③ expected ≠ ยอด =
 *   PRICE_CHANGED (พกยอดสด) → ④ Σ วิธีจ่าย ≠ ยอด = PAYMENT_MISMATCH → ⑤ เงินสดที่รับขาด/ไม่ส่ง = PAYMENT_MISMATCH → ⑥ createSale เดิม
 * 🔴 กันบิลซ้ำจากคำขอพร้อมกัน: unique (tenantId, idempotencyKey) ของ PosSale ในธุรกรรมของ createSale — คำขอที่แพ้ได้ P2002
 *    (insert ชนแถวของผู้ชนะ · ธุรกรรมของผู้แพ้ rollback ทั้งก้อน รวมตัวนับใบเสร็จ) แล้วที่นี่อ่านบิลของผู้ชนะมาเทียบ payload
 */
export async function submitRegisterSale(ctx: RegisterCtx, actor: RegisterActor, input: RegisterSubmitInput, client?: RegDb): Promise<RegisterSubmitResult> {
  return regGuard("submitRegisterSale", async (): Promise<RegisterSubmitResult> => {
    const startedAt = Date.now();
    const db: RegDb = client ?? prisma;
    const s0 = await regScope(db, ctx, actor);
    if (isRegRefusal(s0)) return s0;
    const off = regOfflineOf(ctx); // POS P3.4 ▸ บิลออฟไลน์ (null = หน้าขายออนไลน์เหมือนเดิมทุกไบต์) ◂
    // POS P1.9: รหัสเครื่องผิดรูป = VALIDATION (ไม่ส่ง = ไม่มีเครื่อง → ตัดสินตามค่าตั้ง S6 หลังค้นคีย์)
    const deviceId = regDeviceOf(ctx);
    if (deviceId === false) return regRefuse("VALIDATION", "รหัสเครื่องไม่ถูกต้อง");
    const req = regParseSubmit(input);
    if (isRegRefusal(req)) return req;
    // R4 K4 (มติ R4.1 ข้อ 3): ⑤ เงินสดที่รับ ตรวจ "ก่อน" ค้นคีย์ — คำขอแรกและคำขอซ้ำผ่านด่านเดียวกัน (ไม่มีทอนติดลบจากการส่งซ้ำ)
    //   ส่วนเงินสดมาจากคำขอเอง (ไม่ต้องคิดราคา) · ติดลบ/ไม่ใช่จำนวนเต็ม = VALIDATION ที่ regParseSubmit แล้ว
    const cash = req.payMethods.find((x) => x.type === "CASH")?.amountSatang ?? 0;
    if (cash > 0 && (req.cashReceivedSatang === null || req.cashReceivedSatang < cash)) {
      return regRefuse("PAYMENT_MISMATCH", "เงินที่รับน้อยกว่าส่วนที่จ่ายเงินสด");
    }
    // P1.2 R14: ป้ายชั่งเป็นส่วนหนึ่งของตัวตนบรรทัด — โหลดค่าตั้งไว้เทียบคำขอซ้ำ (เฉพาะเมื่อมีบรรทัดป้ายชั่ง)
    req.wb = req.cart.lines.some((l) => l.kind === "product" && l.weighedBarcode !== null) ? await regWeighedSettings(db, s0) : null;
    // POS P2.4 ▸ R7: บิลโต๊ะ — session ของสาขานี้ก่อนค้นคีย์ (ไม่พบ = TABLE_NOT_FOUND) · สมาชิกของบิล = ที่ส่งมา ?? ของโต๊ะ · ช่องทาง = ของโต๊ะ
    //   (คำขอซ้ำเทียบด้วยค่าชุดเดียวกับบิลจริง) ◂
    let tableSess: RegTableSession | null = null;
    if (req.cart.tableSessionId) {
      const ts = await regTableSession(db, s0, req.cart.tableSessionId);
      if (isRegRefusal(ts)) return ts;
      tableSess = ts;
      req.cart.memberId = req.cart.memberId ?? ts.memberId;
      req.cart.channelId = await registerTableChannelId(db, s0, ts.openedByUserId === null);
    }
    // POS P2.5 ▸ R4: บิลย่อย — ใบของสาขานี้ก่อนค้นคีย์ (ไม่พบ/แผนยกเลิก = TABLE_SPLIT_NOT_FOUND) · สมาชิก/ส่วนลด/ช่องทางของบิล = ของใบ+โต๊ะ
    //   (คำขอซ้ำเทียบด้วยค่าชุดเดียวกับบิลจริง · บิลเดิมของคีย์ต้องเป็นบิลที่ใบนี้ถืออยู่) ◂
    let splitPart: Awaited<ReturnType<SplitMod["splitPartForPay"]>> = null;
    if (req.cart.tableSplitPartId) {
      splitPart = await (await regSplitMod()).splitPartForPay(db, { tenantId: s0.tenantId, unitId: s0.unitId, partId: req.cart.tableSplitPartId });
      if (!splitPart) return regRefuse("TABLE_SPLIT_NOT_FOUND");
      if (req.cart.memberId && req.cart.memberId !== splitPart.part.memberId) {
        // POS P2.5 ▸ fix1 มติ 7 (F4): เครดิตร้านของสมาชิกอื่นบนใบ = ไม่ใช่เจ้าของเครดิต (รหัสเดียวกับ P2.9) · อื่น = VALIDATION ◂
        return req.payMethods.some((x) => x.type === "STORE_CREDIT") ? regRefuse("STORE_CREDIT_NOT_OWNER") : regRefuse("VALIDATION", "สมาชิกของบิลย่อยกำหนดในแผนแยกบิล — แก้แผนแทน");
      }
      const ts = await regTableSession(db, s0, splitPart.plan.sessionId);
      if (isRegRefusal(ts)) return ts;
      const amt = tableSplitSaleAmounts(splitPart.part);
      req.cart.memberId = splitPart.part.memberId;
      req.cart.billDiscount = amt.billDiscountSatang > 0 ? { type: "AMOUNT", value: amt.billDiscountSatang } : null;
      req.cart.channelId = await registerTableChannelId(db, s0, ts.openedByUserId === null);
      req.splitReplaySaleId = splitPart.part.saleId;
    }
    // POS P2.9b ▸ R4 มติ 2 4: depositId → ใบรับมัดจำ (refSaleId) ของร้าน + สาขานี้เท่านั้น — ไม่พบ/สาขาอื่น/ร้านอื่น = DEPOSIT_NOT_FOUND ข้อความเดียว (X2) ·
    //   ก่อนค้นคีย์ซ้ำ (คำขอซ้ำเทียบใบรับด้วย · N4) · สถานะ/เจ้าของ/คงเหลือตัดสินใน tx ของบิล (createSale ล็อกแถวมัดจำ) ◂
    if (req.payMethods.some((x) => x.depositId)) {
      const ids = req.payMethods.flatMap((x) => (x.depositId ? [x.depositId] : []));
      const deps = await db.posDeposit.findMany({ where: { tenantId: s0.tenantId, unitId: s0.unitId, id: { in: ids } }, select: { id: true, receiptSaleId: true, customerId: true, phoneLast4: true } });
      const byId = new Map(deps.map((d) => [d.id, d]));
      for (const x of req.payMethods) {
        if (!x.depositId) continue;
        const d = byId.get(x.depositId);
        // POS P2.14 ▸ DEP-1 (P1): คำปฏิเสธของมัดจำพก depositId ของแถวนั้น (เพิ่มล้วน) — จอชี้แถวที่ผิดได้ ไม่ต้องเดา ◂
        if (!d) return { ...regRefuse("DEPOSIT_NOT_FOUND"), depositId: x.depositId };
        // POS P2.9b ▸ fix1 มติ 6 (hunt D5): มัดจำ walk-in ที่บันทึกเบอร์ไว้ = ผู้ถือต้องบอก 4 หลักท้าย (ไม่ส่ง/ผิด = DEPOSIT_NOT_OWNER) · ไม่มีเบอร์ = ผู้ถือใบรับ ◂
        // POS P2.9b ▸ fix2 มติ 3 (hunter N2): เทียบผ่านตัวนับต่อมัดจำ (ผิด 5 ครั้ง = DEPOSIT_LOCKED 15 นาที · ถูกระหว่างล็อก = ยังล็อก) ◂
        if (!d.customerId && d.phoneLast4) {
          const ph = await (await import("./deposit-links")).checkDepositPhone(s0.tenantId, d, x.phoneLast4, db);
          if (ph === "LOCKED") return { ...regRefuse("DEPOSIT_LOCKED"), depositId: d.id }; // POS P2.14 ▸ DEP-1 ◂
          if (ph !== "OK") return { ...regRefuse("DEPOSIT_NOT_OWNER"), depositId: d.id }; // POS P2.14 ▸ DEP-1 ◂
        }
        x.refSaleId = d.receiptSaleId;
      }
    }
    // ① คีย์เดิมก่อนคิดราคา (ลองซ้ำหลังราคาเปลี่ยนต้องได้บิลเดิม)
    const prior = await regLoadSale(db, s0.tenantId, req.idempotencyKey);
    if (prior) return tableSess ? regTableDuplicate(db, s0, req, prior, true) : regDuplicate(s0, req, prior, true);
    // POS P2.9 ▸ fix1 H6 (มติ 8): แถวบัตรของขวัญไม่มี PIN = ส่งซ้ำได้เฉพาะคีย์ที่มีบิลแล้ว (ด้านบน) · คีย์ใหม่ = VALIDATION ไม่มีบิล ◂
    if (req.payMethods.some((x) => x.type === "GIFT_CARD" && x.giftCard && !x.giftCard.pin)) return regRefuse("VALIDATION", "ใส่ PIN ของบัตรของขวัญก่อนชำระ");
    // POS P1.15 ▸ R3: โทเคนผู้ขายบนเครื่อง — ผู้ขาย/สิทธิ์/เพดานส่วนลด = คนในโทเคน (มติ 2) · ผิด/หมดอายุ/เครื่องอื่น/ถูกถอดสิทธิ์ = STAFF_TOKEN_INVALID
    //   (ไม่ถอยไปใช้ผู้ใช้ session เงียบ ๆ) · ไม่ส่งโทเคน = ผู้ใช้ session เหมือนเดิม ◂
    let s: RegScope = s0;
    if (req.staffToken !== null) {
      const ta = deviceId ? await staffActorFromToken({ tenantId: s0.tenantId, unitId: s0.unitId, deviceId }, req.staffToken, db) : null;
      const st = ta ? await regScope(db, ctx, ta) : null;
      if (!st || isRegRefusal(st)) return regRefuse("STAFF_TOKEN_INVALID");
      s = st;
      actor = st.actor; // ผู้ขายของบิลนี้ = คนในโทเคน (ไม่ใช่ผู้ใช้ session)
    }
    // POS HF-PP ▸ (P2.4U R2 F8 · brief §9): ร้านตั้ง manualConfirmRequiresManager ⇒ พร้อมเพย์/บัตรที่ไม่อ้างใบขอรับเงิน (pi_) = ยืนยันเงินเข้าเอง →
    //   ต้องมี pos.shift.manage ที่สาขานี้ (ผู้กระทำ = คนในโทเคนเมื่อส่งโทเคน) · ด่านเดียวเหนือทางแยก regSubmitTable/regSubmitWithIntents/regCreate ·
    //   ก่อนเขียนอะไร · อ่านค่าตั้งเฉพาะเมื่อมีวิธีจ่ายแบบนี้และผู้กระทำไม่มีสิทธิ์ (เงินสด/โอน/อ้าง pi_ ไม่แตะ DB เพิ่ม) ◂
    // POS P2.13 ▸ fix1 F3/H2 (option b): ผู้ขายผ่าน REST (apiKeyId) ไม่ผ่านด่านผู้จัดการเสมอ — scope pos.shift.manage ของคีย์ (อ่านกะ) ไม่ใช่การยืนยันเงินเข้า ◂
    if (
      req.payMethods.some((x) => REG_MANUAL_METHODS.has(x.type) && !isPaymentIntentId(x.reference)) &&
      (!!s.apiKeyId || !evaluate(s.actor, { module: "pos", action: "pos.shift.manage", unitId: s.unitId }))
    ) {
      const sys = await db.appSystem.findFirst({ where: { id: s.systemId, tenantId: s.tenantId }, select: { settings: true } });
      if (parsePosIntentSettings(sys?.settings).manualConfirmRequiresManager) return regRefuse("PERMISSION_DENIED", REG_MANUAL_MANAGER_MESSAGE);
    }
    // POS P1.10 ▸ R2: เครื่องที่ถูกเพิกถอนของสาขานี้ขายไม่ได้ (หลังคีย์ซ้ำ ⇒ ลองซ้ำบิลที่ commit ก่อนเพิกถอน = บิลเดิม) · ไม่ลงทะเบียน = ขายได้ (Q3) ◂
    if (!off && deviceId && (await posDeviceRevoked(db, s.tenantId, s.unitId, deviceId))) return regRefuse("DEVICE_REVOKED"); // POS P3.4 ▸ CD-12: บิลออฟไลน์ = revokedAt เทียบ soldAt ที่ facade ◂
    // POS P1.9 ▸ S6: กะของเครื่อง (หลังคีย์ซ้ำ ⇒ ลองซ้ำบิลที่ commit ในกะที่ปิดแล้ว = บิลเดิม) · บังคับมีกะแต่ไม่มี = SHIFT_REQUIRED ไม่มีบิล ◂
    // POS P2.13 ▸ CD5 มติ 6: ผู้ขายผ่าน REST ไม่มีเครื่อง ⇒ ไม่ส่ง shiftId (createSale ผูกกะตามกติกา "ทางอื่น") หรือส่งกะที่ระบุ (createSale ตรวจ OPEN/สาขาเดียวกัน) ◂
    const shift: Awaited<ReturnType<typeof resolveRegisterShift>> | { ok: true; shiftId: string | undefined } = off ? { ok: true, shiftId: off.shiftId } : s.apiKeyId ? { ok: true, shiftId: regApiShiftOf(ctx) } : await resolveRegisterShift(db, s, deviceId); // POS P3.4 ▸ R8: กะที่เครื่องบันทึก ◂
    if (!shift.ok) return regRefuse("SHIFT_REQUIRED");
    // P1.6: ค่าตั้งการชำระเงิน (ค่าบริการ · ทิป) — ทิปส่งมาตอนระบบไม่เปิดรับทิป = VALIDATION (ไม่มีบิล)
    const paySettings = await regPaySettings(db, s);
    if (req.tipSatang > 0 && !paySettings.tip.enabled) return regRefuse("VALIDATION", "จุดขายนี้ยังไม่เปิดรับทิป");
    // POS P2.9 ▸ R7 R9 (มติ 3 7): เครดิตร้าน = บิลต้องมีสมาชิก (เจ้าของตรวจที่ createSale) · ทิปจ่ายจากเงินจริงเท่านั้น (ไม่ใช่บัตร/เครดิต) — ก่อนเขียนอะไร ◂
    if (req.payMethods.some((x) => x.type === "STORE_CREDIT") && !req.cart.memberId) return regRefuse("STORE_CREDIT_NOT_OWNER");
    if (req.tipSatang > req.payMethods.filter((x) => x.type === "CASH" || x.type === "PROMPTPAY" || x.type === "TRANSFER" || x.type === "CARD").reduce((t, x) => t + x.amountSatang, 0)) {
      return regRefuse("VALIDATION", "ทิปต้องจ่ายด้วยเงินสด พร้อมเพย์ โอน หรือบัตรธนาคาร");
    }
    // POS P2.4 ▸ R7 (CONTROLLER-DECISION 3): บิลโต๊ะ — โต๊ะยัง OPEN · มีรายการค้างจ่าย · ชุดรายการปัจจุบัน = ที่ quote ให้มา (ก่อนคิดราคา ⇒
    //   รอบใหม่ระหว่าง quote กับ submit = TABLE_ITEMS_CHANGED ไม่ใช่ PRICE_CHANGED · ไม่เขียนอะไร) ◂
    if (tableSess) {
      const tl = await regTableLines(db, s, tableSess);
      if (isRegRefusal(tl)) return tl;
      if (tl.table.itemsHash !== req.expectedTableItemsHash) return regRefuse("TABLE_ITEMS_CHANGED");
      req.cart.lines = tl.lines;
      req.cart.table = tl.table;
    }
    // POS P2.5 ▸ R4: บิลย่อย — โต๊ะ OPEN · ใบยังไม่จ่าย · รายการของใบยังค้างจ่ายครบ · เวอร์ชันของแผน = ที่ quote ให้มา (ก่อนคิดราคา ⇒ ไม่เขียนอะไร) ◂
    if (splitPart) {
      const sc = await regSplitCart(db, s, req.cart, true);
      if (isRegRefusal(sc)) return sc;
      if (sc.split!.version !== req.expectedSplitVersion) return regRefuse("VERSION_CHANGED");
      req.cart = { ...req.cart, lines: sc.lines, table: sc.table, split: sc.split, billDiscount: sc.billDiscount, memberId: sc.memberId, channelId: sc.channelId };
      // POS P2.5 ▸ fix1 มติ 7 (F4): ด่านเครดิตร้านของ P2.9 หลัง regSplitCart — สมาชิกของบิล = สมาชิกของใบ (ไม่ใช่ของ session · client ไม่ต้องส่งก็ได้) ◂
      if (req.payMethods.some((x) => x.type === "STORE_CREDIT") && !req.cart.memberId) return regRefuse("STORE_CREDIT_NOT_OWNER");
    }
    // ②
    const caps = await regDiscountCaps(db, s);
    let p = await regPrice(db, s, req.cart, paySettings, regMaxDiscountBp(s.actor, caps));
    // POS P3.4 ▸ R6 CD-4 (มติ 10): บิลออฟไลน์ — คิดราคาใหม่ ณ soldAt · ไม่ตรงยอดที่เครื่องอ้าง (expectedGrandTotalSatang) แต่ตรงราคา snapshot = ขายที่ราคา snapshot + drift ·
    //   ไม่ตรงทั้งคู่ = PRICE_CHANGED ที่ ③ · ปฏิเสธของการคิดราคา (รวมส่วนลดเกินสิทธิ์) = คืนทันที ไม่เข้าทางพักบิล/PIN ผู้จัดการ
    if (off) {
      // POS P3.4 ▸ fix2 N7: ผู้ขายที่อ้าง ≠ ผู้ซิงก์ ⇒ เพดานส่วนลดต่ำกว่าของสองคน (null = ไม่จำกัด) · ราคาเปิด/กำหนดเอง ต้องมีสิทธิ์ทั้งคู่
      const ownBp = regMaxDiscountBp(s.actor, caps);
      const capBp = off.capActor ? regMaxDiscountBp(off.capActor, caps) : null;
      const maxBp = !off.capActor ? ownBp : ownBp === null ? capBp : capBp === null ? ownBp : Math.min(ownBp, capBp);
      if (off.capActor && req.cart.lines.some((l) => l.kind === "custom" || (l.kind === "product" && (l.openPrice !== null || l.weightGrams !== null))) && !evaluate(off.capActor, { module: "pos", action: "pos.sale.priceOverride", unitId: s.unitId })) {
        return regRefuse("PERMISSION_DENIED", "ผู้ขายที่อ้างไม่มีสิทธิ์ตั้งราคาเอง");
      }
      // POS P3.4 ▸ fix2 G2 N6: ราคาตอนซิงก์คิดทางออฟไลน์ (opts.at = เวลาซิงก์ · ไม่ใช้ด่าน 86 — แคชเชียร์ 86 สินค้าเพื่อหลบการตรวจไม่ได้) · ยังปฏิเสธ = null = ปิดทางแบบปลอดภัย (ตรวจ)
      const pSync = await regPrice(db, s, req.cart, paySettings, maxBp, { at: new Date(off.nowMs ?? Date.now()) });
      p = await regPrice(db, s, req.cart, paySettings, maxBp, { at: off.soldAt });
      if (isRegRefusal(p)) return p;
      off.drift = null;
      // POS P3.4 ▸ fix1 N3: โปรตามเวลา ณ soldAt ถูกกว่าราคาตอนซิงก์ + ซิงก์ช้า > 30 นาที = ไม่ขายเอง (ผู้จัดการตรวจ) — ผู้จัดการรับ = คิด ณ soldAt ได้
      off.priceAtSyncSatang = isRegRefusal(pSync) ? null : pSync.quote.grandTotalSatang;
      const lateMs = (off.nowMs ?? Date.now()) - off.soldAt.getTime();
      const late = !off.skipWindowReview && lateMs > REG_OFFLINE_WINDOW_REVIEW_MS;
      const cheaperThanSync = (t: number) => off.priceAtSyncSatang === null || off.priceAtSyncSatang === undefined || t < off.priceAtSyncSatang;
      if (late && p.quote.grandTotalSatang === req.expected && p.resolved.some((l) => l.priceRule !== null) && cheaperThanSync(p.quote.grandTotalSatang)) {
        off.windowReview = true;
        return regRefuse("PRICE_CHANGED");
      }
      if (p.quote.grandTotalSatang !== req.expected && off.snapshotPrices) {
        const ps = await regPrice(db, s, req.cart, paySettings, maxBp, { at: off.soldAt, snapshotPrices: off.snapshotPrices });
        if (!isRegRefusal(ps) && ps.quote.grandTotalSatang === req.expected) {
          // POS P3.4 ▸ fix2 N6: ทาง snapshot ในช่วงผ่อนหลัง priceValidUntil + ซิงก์ช้า + ถูกกว่าราคาตอนซิงก์ = ตรวจ (กันใช้ snapshot ช่วงโปรขายทั้งวัน)
          if (late && off.snapshotPastPvu && cheaperThanSync(ps.quote.grandTotalSatang)) {
            off.windowReview = true;
            return regRefuse("PRICE_CHANGED");
          }
          const at = p.resolved;
          const lines = ps.resolved.flatMap((l, i) => (l.unitPriceSatang !== at[i]?.unitPriceSatang ? [{ productId: l.productId ?? "", priceAtSoldAtSatang: at[i]?.unitPriceSatang ?? null, snapshotPriceSatang: l.unitPriceSatang }] : []));
          off.drift = { totalAtSoldAtSatang: p.quote.grandTotalSatang, snapshotTotalSatang: ps.quote.grandTotalSatang, lines };
          p = ps;
        }
      }
    } // ◂
    // POS P1.15 ▸ R4/R5/R6: ส่วนลดเกินเพดานของผู้ขาย — บิลพักที่อนุมัติแล้ว · PIN ผู้จัดการ · กติกา POS_DISCOUNT_OVER (พักบิล + ยื่นคำขอ) ◂
    //   POS P2.4 ▸ บิลโต๊ะ: PIN ผู้จัดการเท่านั้น (ไม่พักบิลรออนุมัติ — ตะกร้ามาจากโต๊ะ) ◂
    let over: RegDiscountOverride | null = null;
    if (isRegRefusal(p) && p.code === "DISCOUNT_EXCEEDS_LIMIT" && !(req.cart.table && req.managerPin === null)) {
      const o = await regDiscountOver(db, s, req, paySettings, caps, deviceId);
      if (o.ok === false) return o;
      p = o.priced;
      over = o.override;
    }
    if (isRegRefusal(p)) return p;
    const q = p.quote;
    // POS P2.1 ▸ R5 R10: วิธีชำระตามช่องทาง — payout PLATFORM = "แพลตฟอร์ม" แถวเดียว ไม่มีทิป/เงินที่รับ · ช่องทางอื่นใช้ PLATFORM ไม่ได้ (ก่อนเขียนอะไร) ◂
    {
      const plat = req.payMethods.filter((x) => x.type === "PLATFORM").length;
      const platformChannel = p.channel?.payout === "PLATFORM";
      const okPlatform = req.payMethods.length === 1 && plat === 1 && req.tipSatang === 0 && !req.cashReceivedSatang;
      if (platformChannel ? !okPlatform : plat > 0) return regRefuse("CHANNEL_PAY_MISMATCH");
    }
    // POS P1.12 ▸ R7: โค้ดคูปอง/สิทธิ์ที่เลือกแต่ใช้ไม่ได้ = ปฏิเสธด้วยรหัสของมันก่อนเขียนอะไร (คูปอง → ว่อชเชอร์ → แต้ม) ·
    //   แต้มที่กระเป๋าตัดให้พอดีเพดาน ≠ แต้มที่ขอ = POINTS_CAPPED {allowedPoints} (ห้ามตัดแต้มต่างจากที่แคชเชียร์เห็น) ◂
    const bad = p.conflicts?.[0];
    if (bad) {
      if (bad.code === "POINTS_CAPPED") return { ok: false, code: "POINTS_CAPPED", message: bad.message, allowedPoints: bad.allowedPoints ?? 0 };
      return regRefuse(bad.code, bad.message);
    }
    // ③
    if (req.expected !== q.grandTotalSatang) return { ok: false, code: "PRICE_CHANGED", message: REG_MESSAGE.PRICE_CHANGED, ...q };
    // ④ (⑤ ย้ายไปก่อน ① — R4 K4) · P1.6: ทิปอยู่นอกยอดบิล ⇒ Σ วิธีจ่าย = ยอด + ทิป (มติ §8 ข้อ 1)
    if (req.payMethods.reduce((t, x) => t + x.amountSatang, 0) !== q.grandTotalSatang + req.tipSatang) return regRefuse("PAYMENT_MISMATCH");
    // POS P1.13 follow-up 3: ขอใบกำกับเต็มรูปแต่บิลนี้จะไม่ได้ใบกำกับ (ไม่ผูกสมุดจด VAT · ไม่มีเลขภาษี · ปิดใบอย่างย่อ · ไม่มี VAT) ⇒ NOT_ELIGIBLE ก่อนเขียนอะไร ◂
    if (req.taxInvoice && !(await taxInvoiceEligibleAtPay(s.tenantId, s.systemId, q.vatSatang))) return regRefuse("NOT_ELIGIBLE");
    // POS P1.15 ▸ R6: ยึดส่วนลดที่อนุมัติไว้ให้บิลคีย์นี้ (ใช้ได้ครั้งเดียว · แข่งกัน = ผู้ชนะคนเดียว) — ตรวจทุกอย่างผ่านแล้วจึงยึด ◂
    if (over?.claimRequestId && !(await claimApprovedDiscount(s.tenantId, over.claimRequestId, req.idempotencyKey))) return regRefuse("DISCOUNT_EXCEEDS_LIMIT");
    // POS P3.6 ▸ R5 R6 R10 มติ 2 CD-1 CD-4: บริษัทของบิล · ดีล (ต้องอยู่ในตัวเลือกของผู้ขาย ณ ตอนส่ง) · PIN ผู้จัดการอนุญาตเกินวงเงิน (verifyManagerPin เดิม ·
    //   ผิด = PIN_INVALID +1 บนแถวผู้จัดการ · ต้องถือ pos.credit.manage ที่สาขา) — ก่อนเขียนอะไร · ไม่ส่งทั้งสาม = เดิมทุกไบต์ (createSale ตัดสินวงเงิน/บริษัทอีกชั้น)
    const p36 = await regP36(db, s, input, req, deviceId, actor.userId);
    if (isRegRefusal(p36)) {
      if (over?.claimRequestId) await releasePosApprovalClaim(s.tenantId, over.claimRequestId, req.idempotencyKey).catch(() => undefined);
      return p36;
    }
    // ◂ POS P3.6
    // ⑥
    const saleInput: CreateSaleInput = {
      tenantId: s.tenantId,
      unitId: s.unitId,
      systemId: s.systemId,
      ...(req.cart.memberId ? { memberId: req.cart.memberId } : {}),
      // POS P1.12 ▸ R1 R7 R9: ระบบสมาชิกของบิลส่งชัดเสมอ (ทาง askedNothing ของ createSale ไม่ทำงานจากหน้าขาย) · สิทธิ์ที่เลือก · คูปองที่ตรวจแล้ว ·
      //   สำเนาสมาชิก ณ ตอนขาย (เพิ่มล้วน · ไม่อยู่ใน samePayload) ◂
      ...(p.member
        ? {
            memberSystemId: p.member.memberSystemId,
            memberSnapshot: { ...p.member.snapshot },
            ...(req.cart.memberChoices
              ? { memberChoices: { voucherIds: req.cart.memberChoices.voucherId ? [req.cart.memberChoices.voucherId] : [], ...(req.cart.memberChoices.points > 0 ? { points: req.cart.memberChoices.points } : {}) } }
              : {}),
          }
        : {}),
      ...(p.coupon ? { couponSystemId: p.coupon.systemId, couponCode: p.coupon.code } : {}),
      sourceModule: regSaleSource(s), // POS P2.13 ▸ REST = "API" ◂
      ...(req.cart.table ? { sourceId: req.cart.table.sessionId } : s.apiKeyId ? { sourceId: s.apiKeyId } : {}), // POS P2.4 ▸ CD4: บิลโต๊ะ = บิลหน้าขายปกติ · sourceId = TableSession.id ◂ · POS P2.13 ▸ REST = keyId ◂
      idempotencyKey: req.idempotencyKey,
      ...(req.cart.channelId ? { channelId: req.cart.channelId } : {}), // POS P2.1 ▸ R10 (ไม่ส่ง = createSale เลือก STORE เอง) ◂
      ...(req.channelRef ? { channelRef: req.channelRef } : {}),
      lines: p.resolved.map((l) => ({
        name: l.name,
        qty: l.qty,
        unitPriceSatang: l.unitPriceSatang,
        discountSatang: l.discountSatang,
        ...(l.itemId ? { itemId: l.itemId } : {}),
        ...(l.serviceId ? { serviceId: l.serviceId } : {}),
        ...(l.productId ? { productId: l.productId } : {}),
        ...(l.note ? { note: l.note } : {}),
        // P1.2: สำเนาตัวเลือก (R4) · ส่วนประกอบชุด (R8) · น้ำหนัก (R12) — ไม่มี = ไม่ส่ง (บิลแบบ P1.3 เหมือนเดิมทุกไบต์)
        ...(l.options.length
          ? { options: l.options.map((o) => ({ choiceId: o.choiceId, groupId: o.groupId, groupName: o.groupName, choiceName: o.name, priceDeltaSatang: o.priceDeltaSatang })) }
          : {}),
        ...(l.components.length ? { components: l.components.map((c) => ({ ...c })) } : {}),
        ...(l.weightGrams !== null ? { weightGrams: l.weightGrams } : {}),
        // POS P2.2 ▸ R7: สำเนาชั้นราคา (เพิ่มล้วน · ไม่อยู่ใน samePayload · createSale ไม่คิดราคาเอง) ◂ · POS P2.4 ▸ บรรทัดบิลโต๊ะ = ไม่ส่ง (null) ◂
        ...(l.priceSource !== null ? { priceSource: l.priceSource } : {}),
        ...(l.priceRule ? { priceRuleId: l.priceRule.id } : {}),
        ...(l.listPriceSatang !== null ? { listPriceSatang: l.listPriceSatang } : {}),
        ...(l.vatTreatment ? { vatTreatment: l.vatTreatment } : {}), // ACC T1.8 ◂
      })),
      billDiscountSatang: q.billDiscountSatang,
      // P1.6: เงินที่รับอยู่บนแถวเงินสด (ทอนคิดที่ createSale) · เลขอ้างอิงบัตร/โอน
      payMethods: req.payMethods.map((x) => ({
        type: x.type,
        amountSatang: x.amountSatang,
        ...(x.reference ? { reference: x.reference } : {}),
        ...(x.giftCard ? { giftCard: { number: x.giftCard.number, pin: x.giftCard.pin } } : {}), // POS P2.9 ▸ R3 ◂
        ...(x.type === "DEPOSIT" && x.refSaleId ? { refSaleId: x.refSaleId } : {}), // POS P2.9b ▸ R4 CD2-A: แถวใช้มัดจำอ้างใบรับ ◂
        ...(x.type === "CASH" && req.cashReceivedSatang !== null ? { cashTenderedSatang: req.cashReceivedSatang } : {}),
      })),
      ...(q.serviceChargeSatang > 0 ? { serviceChargeSatang: q.serviceChargeSatang } : {}),
      ...(req.tipSatang > 0 ? { tipSatang: req.tipSatang } : {}),
      ...(req.note ? { note: req.note } : {}),
      ...(shift.shiftId === undefined ? {} : { shiftId: shift.shiftId }), // POS P2.13 ▸ undefined = กติกา "ทางอื่น" ของ createSale ◂
      soldByUserId: actor.userId, // POS P1.17 ▸ R6 · ผู้ขาย = ผู้ใช้ของ session ◂ · POS P1.15 ▸ R3 = คนในโทเคนเมื่อส่งโทเคน (actor ถูกแทนด้านบน) ◂
      // POS P1.13 ▸ R1 R2: สำเนาผู้ซื้อเขียนใน tx ของบิล (createSale) · requestedAt = เวลาที่ขอ ◂
      ...(req.taxInvoice ? { taxInvoice: { ...req.taxInvoice, requestedAt: new Date().toISOString() } } : {}),
      // ACC T2.11 ▸ รอยรับทราบ "ไม่มีเลขผู้ซื้อ" เขียนใน tx ของบิล (createSale) ◂
      ...(req.taxInvoice && !req.taxInvoice.taxId ? { taxInvoiceLegalAck: { codes: req.taxInvoiceAck, actorId: actor.userId, actorType: "USER" as const, via: "screen" } } : {}),
    };
    if (off) saleInput.offline = { ref: off.ref, soldAt: off.soldAt }; // POS P3.4 ▸ R7 มติ 3: offlineRef · paidAt = soldAt · เลขใบเสร็จเดือนของ soldAt ◂
    Object.assign(saleInput, p36.sale); // POS P3.6 ▸ customerPartyId · crmDealId · creditOverrideByUserId (ส่งเฉพาะที่มี) ◂
    // POS P1.7 ▸ R4: PROMPTPAY/CARD ที่อ้าง "pi_…" = ใช้ใบขอรับเงินที่ PAID ในธุรกรรมเดียวกับบิล (ล็อก FOR UPDATE) · ไม่มี = ทาง P1.6 เดิมทุกไบต์ ◂
    const intentRefs: SaleIntentRef[] = req.payMethods.flatMap((x) =>
      (x.type === "PROMPTPAY" || x.type === "CARD") && x.reference !== null && isPaymentIntentId(x.reference) ? [{ intentId: x.reference, payType: x.type, amountSatang: x.amountSatang }] : [],
    );
    let res: RegisterSubmitResult;
    try {
      res = req.cart.split
        ? await regSubmitSplitPart(db, s, { ...req, tableStockCutFails: p.resolved.flatMap((l) => (l.stockCutFail ? [{ productId: l.productId, code: l.stockCutFail }] : [])) }, saleInput, intentRefs, startedAt) // POS P2.5 ▸ ยึดรายการของใบ + บิล + ใบ PAID + ปิดโต๊ะ ธุรกรรมเดียว ◂
        : req.cart.table
        ? await regSubmitTable(db, s, { ...req, tableStockCutFails: p.resolved.flatMap((l) => (l.stockCutFail ? [{ productId: l.productId, code: l.stockCutFail }] : [])) }, saleInput, intentRefs, startedAt) // POS P2.4 ▸ ยึดรายการ + บิล + ปิดโต๊ะ ธุรกรรมเดียว ◂
        : intentRefs.length
          ? await regSubmitWithIntents(db, s, req, saleInput, intentRefs, startedAt)
          : await regCreate(db, s, req, saleInput, startedAt);
    } catch (e) {
      if (over?.claimRequestId) await releasePosApprovalClaim(s.tenantId, over.claimRequestId, req.idempotencyKey).catch(() => undefined);
      throw e;
    }
    // POS P3.6 ▸ CD-4: ตัวเลขวงเงินของคำปฏิเสธเกินวงเงินเฉพาะผู้ขายที่ถือ pos.credit.manage (ไม่ถือ = รหัส + ข้อความเท่านั้น) ◂
    if (!res.ok && res.code === "CREDIT_LIMIT_EXCEEDED" && !evaluate(s.actor, { module: "pos", action: "pos.credit.manage", unitId: s.unitId })) res = regRefuse("CREDIT_LIMIT_EXCEEDED");
    if (!res.ok) {
      if (over?.claimRequestId) await releasePosApprovalClaim(s.tenantId, over.claimRequestId, req.idempotencyKey).catch(() => undefined);
      return res;
    }
    // POS P1.13 ▸ R6: จำผู้ซื้อไว้กับสมาชิกของบิล (upsert 1 แถวต่อสมาชิก · เฉพาะบิลที่เกิดในคำขอนี้ · ไม่แตะ Customer) ◂
    if (req.taxInvoice && req.rememberBuyer && req.cart.memberId && !res.duplicated) await rememberBuyerForMember(s.tenantId, req.cart.memberId, req.taxInvoice);
    // POS P1.12 ▸ R7 (02b): แต้มที่ตัด · แต้มที่จะได้ (ค่าจริงหลังคิวระบาย) · ยอดแต้มหลังตัด (ก่อนขาย − ที่ตัด) — เฉพาะบิลที่เกิดในคำขอนี้ ◂
    if (p.member && !res.duplicated) {
      res = { ...res, member: { pointsBurned: p.member.pointsBurned, pointsExpected: p.member.pointsToEarn, pointsBalanceAfterBurn: (p.member.pointsBalance ?? 0) - p.member.pointsBurned } };
    }
    // POS P1.15 ▸ audit ของส่วนลดเกินสิทธิ์ (เฉพาะบิลที่เกิดในคำขอนี้ — คำตอบซ้ำไม่เขียนซ้ำ) ◂
    if (over && !res.duplicated) {
      await writeAudit({
        tenantId: s.tenantId,
        actorId: over.byUserId,
        action: "pos.discount.override",
        targetType: "PosSale",
        targetId: res.saleId,
        after: { saleId: res.saleId, byUserId: over.byUserId, forUserId: s.actor.userId, discountBp: over.discountBp, ...(over.claimRequestId ? { requestId: over.claimRequestId, via: "approval" } : { via: "pin" }) },
      });
      if (over.viaPin) {
        await auditPinOverride({ tenantId: s.tenantId, action: "POS_DISCOUNT_OVER", requestId: over.cancelledRequestId ?? null, byUserId: over.byUserId, forUserId: s.actor.userId, targetType: "PosSale", targetId: res.saleId, extra: { saleId: res.saleId } });
      }
    }
    return res;
  });
}

/**
 * POS P1.7: จุดเรียก createSale จุดเดียวของหน้าขาย (ทะเบียนผู้เรียกของ qc-pos-p1.6 U4 นับต่อจุด) —
 * client = prisma ของแอป/ของผู้เรียก (ทาง P1.6 · createSale เป็นเจ้าของ tx) หรือ `callerTx(tx)` ของธุรกรรมใบขอรับเงิน/โต๊ะ
 * HF-TX ▸ แก้คอมเมนต์เดิม "createSale ไม่เปิด tx ซ้อน" ที่ไม่จริง: tx ดิบของ Prisma 7 มี `$transaction` ⇒ createSale เปิด SAVEPOINT ซ้อน
 *   + ทำงานหลัง commit ก่อนผู้เรียก commit — ต้องห่อ `callerTx(tx)` เสมอ แล้วผู้เรียกเรียก `afterSaleCommitted` หลังธุรกรรม ◂
 */
function regCreateSale(input: CreateSaleInput, client: RegDb | Prisma.TransactionClient) {
  return createSale(input, client);
}
// POS P2.9b ▸ มติ 18: export อ่านอย่างเดียวของจุดเรียกเดิม (ไม่แก้ตัวฟังก์ชัน) — pos/deposit.ts ออกใบรับมัดจำผ่านตัวนี้ ⇒ ไม่มีจุดเรียก createSale ใหม่ (ทะเบียน U4/HT6.4/L2 = 19/16) ◂
export { regCreateSale };

/**
 * POS P1.12 ▸ R7: สิทธิ์ถูกแย่งระหว่าง quote กับธุรกรรมของบิล (ว่อชเชอร์ถูกใช้กับบิลอื่น · แต้มคงเหลือขยับ · คูปองครบสิทธิ์) — ธุรกรรมย้อนทั้งก้อน
 * (ไม่มีบิล ไม่มีการตัดแต้ม) ⇒ MEMBER_RIGHTS_CHANGED / COUPON_INVALID ให้จอคิดยอดใหม่ · ตัดสินจากชื่อชนิด error ของโมดูลเจ้าของสิทธิ์ (POS import ตรงไม่ได้) ◂
 */
const REG_RIGHTS_ERRORS = new Set(["MemberInputError", "MemberNotFoundError", "VoucherStateError", "VoucherInputError", "VoucherNotFoundError", "GiftCardStateError", "GiftCardInputError"]);
function regRightsRace(e: unknown): RegisterRefusal | null {
  if (!(e instanceof Error)) return null;
  if (e.message.startsWith("คูปองใช้ไม่ได้")) return regRefuse("COUPON_INVALID", e.message.slice(0, 200));
  if (REG_RIGHTS_ERRORS.has(e.name) || e.message.startsWith("แต้มคงเหลือไม่พอ")) return regRefuse("MEMBER_RIGHTS_CHANGED");
  return null;
}

/** POS P1.7: ข้อผิดพลาดภายในธุรกรรมขายแบบใบขอรับเงิน (โยนเพื่อให้ธุรกรรมย้อนทั้งก้อน แล้วคืนเป็นคำปฏิเสธ) */
class RegIntentRefusal extends Error {
  constructor(readonly refusal: RegisterRefusal) {
    super(refusal.code);
  }
}

/**
 * POS P1.7 R4 — ส่งบิลที่อ้างใบขอรับเงิน: ธุรกรรมเดียว = ล็อก intent (FOR UPDATE) → ตรวจ → createSale(…, callerTx(tx)) → CONSUMED + saleId + PosPayment.note
 * ⇒ สองคำขอแย่ง intent เดียว = บิลเกิดใบเดียว (ผู้แพ้รอล็อกแล้วเห็น CONSUMED) · คีย์เดิมซ้ำ = บิลเดิม (ค้นคีย์ก่อนล็อก + หลังแพ้)
 * หลัง commit: afterSaleCommitted (ตัดสต็อก perpetual + scheduleDrain ให้ pos.sale.paid ทำงานทันที · มติ I) — ชุดเดียวกับ createSale ตอนเป็นเจ้าของ tx
 * HF-TX ▸ P2002 ของแถวตัวนับใบเสร็จเดือนใหม่ (createSale ใต้ callerTx ไม่ลองใหม่เอง) ⇒ ธุรกรรมทั้งก้อน rollback แล้ววนรอบใหม่ (`continue` ใน catch · ≤ 3 รอบ) ◂
 */
async function regSubmitWithIntents(
  db: RegDb,
  s: RegScope,
  req: RegParsedSubmit,
  saleInput: CreateSaleInput,
  refs: SaleIntentRef[],
  startedAt: number,
): Promise<RegisterSubmitResult> {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const saleId = await db.$transaction(
        async (tx) => {
          const locked = await lockSaleIntents(tx, s, refs);
          if (!locked.ok) throw new RegIntentRefusal(regRefuse(locked.code));
          // fix F1b ▸ ตัดสินจากตัวบิล: ถือล็อกคีย์เดียวกับ createSale (advisory ต่อ ร้าน+คีย์ · ซ้อนในธุรกรรมเดียวได้) แล้วดูว่าบิลของคีย์นี้มีอยู่ก่อนไหม
          //   ไม่มี = บิลที่ createSale สร้างในธุรกรรมนี้ ⇒ ใช้ intent · มีแล้ว = createSale คืนบิลเดิม (เล่นซ้ำ) ⇒ ไม่แตะ intent ◂
          await tx.$queryRaw`SELECT 1 AS x FROM (SELECT pg_advisory_xact_lock(hashtext(${saleInput.tenantId}::text || ':' || ${saleInput.idempotencyKey}::text))) l`;
          const existed = await tx.posSale.findUnique({ where: { tenantId_idempotencyKey: { tenantId: saleInput.tenantId, idempotencyKey: saleInput.idempotencyKey } }, select: { id: true } });
          // HF-TX ▸ switched: callerTx(tx) — บิลอยู่ใน xid เดียวกับ intent (ไม่มี savepoint · ไม่มีงานหลัง commit ก่อน commit) ◂
          const r = await regCreateSale(saleInput, callerTx(tx));
          if (!existed) await consumeSaleIntents(tx, s, r.saleId, locked.notes);
          return r.saleId;
        },
        { timeout: 20_000, maxWait: 10_000 },
      );
      await afterSaleCommitted(saleInput, saleId); // HF-TX ▸ งานหลัง commit ชุดเดียว (ตัดสต็อก + scheduleDrain) ◂
      // POS P2.6 ▸ R3 มติ 3: ตั๋วครัวหลัง commit (ทางใบขอรับเงิน · หลัง afterSaleCommitted · ไม่ปฏิเสธบิล — ล้ม = log แล้ว heal ตอนอ่านบอร์ด) ◂
      await (await import("./kds")).ticketForSale(s.tenantId, s.unitId, saleId);
      const row = await regLoadSale(db, s.tenantId, req.idempotencyKey);
      if (!row || row.id !== saleId) return regRefuse("INTERNAL");
      return regDuplicate(s, req, row, row.createdAt.getTime() < startedAt);
    } catch (e) {
      if (e instanceof RegIntentRefusal) {
        // แพ้การแย่ง intent ให้คำขอคีย์เดียวกันที่ commit ไปแล้ว = บิลเดิม (ไม่ใช่ INTENT_CONSUMED)
        if (e.refusal.code === "INTENT_CONSUMED") {
          const row = await regLoadSale(db, s.tenantId, req.idempotencyKey);
          if (row) return regDuplicate(s, req, row, true);
        }
        return e.refusal;
      }
      const code = (e as { code?: unknown } | null)?.code;
      if (code === "P2002") {
        const row = await regLoadSale(db, s.tenantId, req.idempotencyKey);
        if (row) return regDuplicate(s, req, row, true);
        continue;
      }
      if (code === "P2034" || code === "P2028") continue;
      if (e instanceof PosSaleError) {
        if (e.code === "IDEMPOTENCY_CONFLICT") {
          const row = await regLoadSale(db, s.tenantId, req.idempotencyKey);
          return row ? regDuplicate(s, req, row, true) : regRefuse("IDEMPOTENCY_CONFLICT");
        }
        return regPinRow(e, regRefuse(e.code === "HAS_REFUNDS" ? "VALIDATION" : e.code, e.code === "STOCK_INSUFFICIENT" ? e.message : undefined)); // POS P2.14 ▸ UI-9 ◂
      }
      if (e instanceof Error && e.message.startsWith("PAYMENT_MISMATCH")) return regRefuse("PAYMENT_MISMATCH");
      if (e instanceof Error && e.message.startsWith("INTENT_CONSUMED")) return regRefuse("INTENT_CONSUMED");
      const race = regRightsRace(e); // POS P1.12 ◂
      if (race) return race;
      throw e;
    }
  }
  return regRefuse("BUSY");
}

/** POS P2.4 ▸ คำขอซ้ำของบิลโต๊ะ: แฮชของรายการที่ผูกบิลเดิม (บิล POS ของระบบ+สาขานี้เท่านั้น) แล้วเทียบแบบ regDuplicate ◂ */
async function regTableDuplicate(db: RegDb, s: RegScope, req: RegParsedSubmit, sale: RegSaleRow, duplicated: boolean): Promise<RegisterSubmitResult> {
  req.tableReplayHash = null;
  if (sale.sourceModule === "POS" && sale.unitId === s.unitId && sale.systemId === s.systemId && sale.sourceId) {
    const ids = await (await regRestaurant()).tableItemIdsOfSale(db, { tenantId: s.tenantId, unitId: s.unitId, saleId: sale.id });
    req.tableReplayHash = ids.length ? tableItemsHash(ids) : null;
  }
  return regDuplicate(s, req, sale, duplicated);
}

/**
 * POS P2.4 ▸ R7 — ส่งบิลของโต๊ะ: ธุรกรรมเดียว = (ล็อกใบขอรับเงิน ถ้ามี) → ล็อกคีย์บิล → ยึดรายการ FOR UPDATE (ได้ไม่ครบ = TABLE_ITEMS_CHANGED + rollback) →
 *   regCreateSale(…, tx) (จุดเรียกเดิม · sourceModule "POS" · sourceId = session) → (ใช้ใบขอรับเงิน) → ผูกรายการ saleId/settledAt →
 *   ไม่มีรายการค้างจ่าย + ไม่มีรอบร่าง HELD ⇒ session CLOSED + โต๊ะ dirtySince (CONTROLLER-DECISION 9: แถวรายการ/session/บรรทัดบิล xmin เดียวกัน)
 *   สองเครื่องจ่ายโต๊ะเดียวกันพร้อมกัน (คนละคีย์) = บิลเดียว · ผู้แพ้รอล็อกรายการแล้วยึดไม่ได้ ⇒ ไม่มีบิล/เลขใบเสร็จ/event (rollback ทั้งก้อน)
 *   หลัง commit: afterSaleCommitted (ตัดสต็อก + scheduleDrain · ชุดเดียวกับทางใบขอรับเงิน) ◂
 */
async function regSubmitTable(
  db: RegDb,
  s: RegScope,
  req: RegParsedSubmit,
  saleInput: CreateSaleInput,
  refs: SaleIntentRef[],
  startedAt: number,
): Promise<RegisterSubmitResult> {
  const t = req.cart.table!;
  const rest = await regRestaurant();
  const failedCuts = (req.tableStockCutFails ?? []).filter((f) => !!f.productId);
  // POS P2.5 ▸ fix2 มติ 4 (hunter Low): PIN บัตรของขวัญตรวจก่อนเปิดธุรกรรม (เหมือนทางปกติที่ createSale เป็นเจ้าของ tx) — คลื่น PIN ผิดไม่ถือ connection ของธุรกรรม ◂
  try {
    await preverifySaleGiftPins(saleInput);
  } catch (e) {
    if (e instanceof PosSaleError) return regPinRow(e, regRefuse(e.code === "HAS_REFUNDS" ? "VALIDATION" : e.code)); // POS P2.14 ▸ UI-9 ◂
    throw e;
  }
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const saleId = await db.$transaction(
        async (tx) => {
          const locked = refs.length ? await lockSaleIntents(tx, s, refs) : null;
          if (locked && !locked.ok) throw new RegIntentRefusal(regRefuse(locked.code));
          await tx.$queryRaw`SELECT 1 AS x FROM (SELECT pg_advisory_xact_lock(hashtext(${saleInput.tenantId}::text || ':' || ${saleInput.idempotencyKey}::text))) l`;
          const existed = await tx.posSale.findUnique({ where: { tenantId_idempotencyKey: { tenantId: saleInput.tenantId, idempotencyKey: saleInput.idempotencyKey } }, select: { id: true } });
          // คีย์นี้ถูกบันทึกระหว่างที่เราตรวจ (คำขอซ้ำพร้อมกัน) = บิลเดิม — ไม่ยึดรายการ/ไม่ใช้ intent ซ้ำ (เทียบ payload หลัง commit)
          if (existed) return existed.id;
          const scope = { tenantId: s.tenantId, unitId: s.unitId, sessionId: t.sessionId };
          const claimed = await rest.claimTableItemsInTx(tx, { ...scope, itemIds: t.itemIds });
          if (claimed.length !== t.itemIds.length) throw new RegIntentRefusal(regRefuse("TABLE_ITEMS_CHANGED"));
          // POS P2.5 ▸ R5 มติ 6: แผนแยกบิลที่ commit ระหว่างรอล็อกรายการ (สร้างแผนยึดรายการชุดเดียวกันก่อน) ⇒ จ่ายทั้งโต๊ะไม่ได้ — ย้อนทั้งก้อน ◂
          if (await (await regSplitMod()).openSplitOfSession(tx, { tenantId: s.tenantId, sessionId: t.sessionId })) throw new RegIntentRefusal(regRefuse("TABLE_SPLIT_OPEN"));
          // POS P2.4 ▸ HF-TX: switched — proxy เฉพาะที่ของ P2.4 ถูกลบ ใช้ callerTx กลาง (core/caller-tx) · บิล + ยึดรายการ + ปิดโต๊ะ = xid เดียว (CONTROLLER-DECISION 9) ◂
          const r = await regCreateSale(saleInput, callerTx(tx));
          if (locked) await consumeSaleIntents(tx, s, r.saleId, locked.notes);
          const drafts = await tx.posHeldCart.count({ where: { tenantId: s.tenantId, systemId: s.systemId, unitId: s.unitId, tableSessionId: t.sessionId, status: "HELD" } });
          const st = await rest.settleTableItemsInTx(tx, { ...scope, itemIds: t.itemIds, saleId: r.saleId, closeWhenPaid: drafts === 0 });
          if (st.settled !== t.itemIds.length) throw new RegIntentRefusal(regRefuse("TABLE_ITEMS_CHANGED"));
          return r.saleId;
        },
        { timeout: 20_000, maxWait: 10_000 },
      );
      await afterSaleCommitted(saleInput, saleId); // HF-TX ▸ งานหลัง commit ชุดเดียว (ตัดสต็อก + scheduleDrain) ◂
      const row = await regLoadSale(db, s.tenantId, req.idempotencyKey);
      if (!row || row.id !== saleId) return regRefuse("INTERNAL");
      // POS P2.4 ▸ fix 2 F6: บรรทัดที่ตัดสต็อกไม่ได้ — 1 บรรทัด log ต่อสินค้า (เฉพาะบิลที่เกิดในคำขอนี้ · ไม่มีข้อมูลลูกค้า) ◂
      if (row.createdAt.getTime() >= startedAt) {
        for (const f of failedCuts) console.error("[pos] STOCK_CUT_FAILED", { saleId, productId: f.productId, code: f.code });
      }
      return regTableDuplicate(db, s, req, row, row.createdAt.getTime() < startedAt);
    } catch (e) {
      if (e instanceof RegIntentRefusal) {
        if (e.refusal.code === "INTENT_CONSUMED") {
          const row = await regLoadSale(db, s.tenantId, req.idempotencyKey);
          if (row) return regTableDuplicate(db, s, req, row, true);
        }
        return e.refusal;
      }
      const code = (e as { code?: unknown } | null)?.code;
      if (code === "P2002") {
        const row = await regLoadSale(db, s.tenantId, req.idempotencyKey);
        if (row) return regTableDuplicate(db, s, req, row, true);
        continue;
      }
      if (code === "P2034" || code === "P2028") continue;
      if (e instanceof PosSaleError) {
        if (e.code === "IDEMPOTENCY_CONFLICT") {
          const row = await regLoadSale(db, s.tenantId, req.idempotencyKey);
          return row ? regTableDuplicate(db, s, req, row, true) : regRefuse("IDEMPOTENCY_CONFLICT");
        }
        return regPinRow(e, regRefuse(e.code === "HAS_REFUNDS" ? "VALIDATION" : e.code, e.code === "STOCK_INSUFFICIENT" ? e.message : undefined)); // POS P2.14 ▸ UI-9 ◂
      }
      if (e instanceof Error && e.message.startsWith("PAYMENT_MISMATCH")) return regRefuse("PAYMENT_MISMATCH");
      if (e instanceof Error && e.message.startsWith("INTENT_CONSUMED")) return regRefuse("INTENT_CONSUMED");
      const race = regRightsRace(e);
      if (race) return race;
      throw e;
    }
  }
  return regRefuse("BUSY");
}

/**
 * POS P2.5 ▸ R4 (ตารางชื่อแถว 15–17 · มติ 7) — ส่งบิลของใบแยกบิล: ธุรกรรมเดียว = (ล็อกใบขอรับเงิน ถ้ามี) → ล็อกคีย์บิล → ยึดรายการของใบ FOR UPDATE
 *   (ได้ไม่ครบ = TABLE_ITEMS_CHANGED) → ล็อกใบ (PAID แล้ว = TABLE_SPLIT_PART_PAID) → session FOR UPDATE (ไม่ OPEN = TABLE_SESSION_CLOSED) → แผน FOR UPDATE
 *   (ยกเลิก = TABLE_SPLIT_NOT_FOUND · เวอร์ชันไม่ตรง = VERSION_CHANGED) → regCreateSale(…, callerTx(tx)) (จุดเรียกเดิม · sourceId = session) →
 *   (ใช้ใบขอรับเงิน) → ใบ PAID + saleId → รายการที่ทุกใบที่ถือมันจ่ายแล้ว ผูกกับบิลนี้ → ไม่มีรายการค้าง + ไม่มีรอบร่าง HELD ⇒ session CLOSED + dirtySince ·
 *   ทุกใบ PAID ⇒ แผน DONE · หลัง commit: afterSaleCommitted · ไม่สร้างตั๋วครัวจากบิลของใบ (มติ P2.6 ข้อ 3 ขยายถึงบิลย่อย) ◂
 */
async function regSubmitSplitPart(
  db: RegDb,
  s: RegScope,
  req: RegParsedSubmit,
  saleInput: CreateSaleInput,
  refs: SaleIntentRef[],
  startedAt: number,
): Promise<RegisterSubmitResult> {
  const t = req.cart.table!;
  const sp = req.cart.split!;
  const rest = await regRestaurant();
  const split = await regSplitMod();
  const failedCuts = (req.tableStockCutFails ?? []).filter((f) => !!f.productId);
  // POS P2.5 ▸ fix2 มติ 4 (hunter Low): PIN บัตรของขวัญตรวจก่อนเปิดธุรกรรม (เหมือนทางปกติที่ createSale เป็นเจ้าของ tx) — คลื่น PIN ผิดไม่ถือ connection ของธุรกรรม ◂
  try {
    await preverifySaleGiftPins(saleInput);
  } catch (e) {
    if (e instanceof PosSaleError) return regPinRow(e, regRefuse(e.code === "HAS_REFUNDS" ? "VALIDATION" : e.code)); // POS P2.14 ▸ UI-9 ◂
    throw e;
  }
  // คีย์เดียวกันที่ commit แล้ว: บิลเดิม = บิลที่ใบนี้ถืออยู่ตอนนี้เท่านั้น (เทียบ payload ตามปกติ)
  const replay = async (row: RegSaleRow) => {
    req.splitReplaySaleId = (await split.splitPartForPay(db, { tenantId: s.tenantId, unitId: s.unitId, partId: sp.partId }))?.part.saleId ?? null;
    return regDuplicate(s, req, row, true);
  };
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const saleId = await db.$transaction(
        async (tx) => {
          const locked = refs.length ? await lockSaleIntents(tx, s, refs) : null;
          if (locked && !locked.ok) throw new RegIntentRefusal(regRefuse(locked.code));
          await tx.$queryRaw`SELECT 1 AS x FROM (SELECT pg_advisory_xact_lock(hashtext(${saleInput.tenantId}::text || ':' || ${saleInput.idempotencyKey}::text))) l`;
          const existed = await tx.posSale.findUnique({ where: { tenantId_idempotencyKey: { tenantId: saleInput.tenantId, idempotencyKey: saleInput.idempotencyKey } }, select: { id: true } });
          if (existed) return existed.id;
          const scope = { tenantId: s.tenantId, unitId: s.unitId, sessionId: t.sessionId };
          const claimed = await rest.claimTableItemsInTx(tx, { ...scope, itemIds: t.itemIds });
          if (claimed.length !== t.itemIds.length) {
            // POS P2.5 ▸ fix1 มติ 3 (F2): ยึดรายการไม่ครบเพราะอีกเครื่องจ่ายใบเดียวกัน (รายการหน่วยเต็มของใบถูกผูกบิลแล้ว) = TABLE_SPLIT_PART_PAID ◂
            const now = await tx.posTableSplitPart.findFirst({ where: { id: sp.partId, tenantId: s.tenantId }, select: { status: true } });
            throw new RegIntentRefusal(regRefuse(now?.status === "PAID" ? "TABLE_SPLIT_PART_PAID" : "TABLE_ITEMS_CHANGED"));
          }
          const part = await split.lockSplitPartInTx(tx, { tenantId: s.tenantId, partId: sp.partId });
          if (!part || part.splitId !== sp.splitId) throw new RegIntentRefusal(regRefuse("TABLE_SPLIT_NOT_FOUND"));
          if (part.status === "PAID") throw new RegIntentRefusal(regRefuse("TABLE_SPLIT_PART_PAID"));
          const sess = await rest.lockTableSessionInTx(tx, scope);
          if (!sess) throw new RegIntentRefusal(regRefuse("TABLE_NOT_FOUND"));
          if (sess.status !== "OPEN") throw new RegIntentRefusal(regRefuse("TABLE_SESSION_CLOSED"));
          const bad = await split.checkSplitPlanInTx(tx, { tenantId: s.tenantId, splitId: sp.splitId, expectedVersion: sp.version });
          if (bad) throw new RegIntentRefusal(regRefuse(bad));
          const r = await regCreateSale(saleInput, callerTx(tx)); // HF-TX ▸ บิล + ใบ + รายการ + ปิดโต๊ะ = xid เดียว ◂
          if (locked) await consumeSaleIntents(tx, s, r.saleId, locked.notes);
          const m = await split.markSplitPartPaidInTx(tx, { tenantId: s.tenantId, splitId: sp.splitId, partId: sp.partId, saleId: r.saleId, itemIds: t.itemIds });
          const drafts = await tx.posHeldCart.count({ where: { tenantId: s.tenantId, systemId: s.systemId, unitId: s.unitId, tableSessionId: t.sessionId, status: "HELD" } });
          if (m.completingItemIds.length) {
            const st = await rest.settleTableItemsInTx(tx, { ...scope, itemIds: m.completingItemIds, saleId: r.saleId, closeWhenPaid: drafts === 0 });
            if (st.settled !== m.completingItemIds.length) throw new RegIntentRefusal(regRefuse("TABLE_ITEMS_CHANGED"));
          }
          return r.saleId;
        },
        { timeout: 20_000, maxWait: 10_000 },
      );
      await afterSaleCommitted(saleInput, saleId); // HF-TX ▸ งานหลัง commit ชุดเดียว (ตัดสต็อก + scheduleDrain) ◂
      const row = await regLoadSale(db, s.tenantId, req.idempotencyKey);
      if (!row || row.id !== saleId) return regRefuse("INTERNAL");
      if (row.createdAt.getTime() >= startedAt) {
        for (const f of failedCuts) console.error("[pos] STOCK_CUT_FAILED", { saleId, productId: f.productId, code: f.code });
      }
      req.splitReplaySaleId = (await split.splitPartForPay(db, { tenantId: s.tenantId, unitId: s.unitId, partId: sp.partId }))?.part.saleId ?? null;
      return regDuplicate(s, req, row, row.createdAt.getTime() < startedAt);
    } catch (e) {
      if (e instanceof RegIntentRefusal) {
        if (e.refusal.code === "INTENT_CONSUMED") {
          const row = await regLoadSale(db, s.tenantId, req.idempotencyKey);
          if (row) return replay(row);
        }
        return e.refusal;
      }
      const code = (e as { code?: unknown } | null)?.code;
      if (code === "P2002") {
        const row = await regLoadSale(db, s.tenantId, req.idempotencyKey);
        if (row) return replay(row);
        continue;
      }
      if (code === "P2034" || code === "P2028") continue;
      if (e instanceof PosSaleError) {
        if (e.code === "IDEMPOTENCY_CONFLICT") {
          const row = await regLoadSale(db, s.tenantId, req.idempotencyKey);
          return row ? replay(row) : regRefuse("IDEMPOTENCY_CONFLICT");
        }
        return regPinRow(e, regRefuse(e.code === "HAS_REFUNDS" ? "VALIDATION" : e.code, e.code === "STOCK_INSUFFICIENT" ? e.message : undefined)); // POS P2.14 ▸ UI-9 ◂
      }
      if (e instanceof Error && e.message.startsWith("PAYMENT_MISMATCH")) return regRefuse("PAYMENT_MISMATCH");
      if (e instanceof Error && e.message.startsWith("INTENT_CONSUMED")) return regRefuse("INTENT_CONSUMED");
      const race = regRightsRace(e);
      if (race) return race;
      throw e;
    }
  }
  return regRefuse("BUSY");
}

/**
 * POS P2.4 ▸ R5 — ราคาของรอบร่างตอนส่งครัว (ตัวแก้ราคาของหน้าขาย · ช่องทางของโต๊ะ · ราคาแช่แข็งตั้งแต่นี้ CD3):
 *   ตัวตรวจตะกร้า + regPrice ชุดเดียวกับ quote (สินค้าขายได้ที่สาขา · เปิดขาย · ตัวเลือก · ราคาเอง = pos.sale.priceOverride · สูตรที่วัตถุดิบไม่อยู่สาขา = PRODUCT_NOT_FOUND
 *   มติผู้คุม 14) · คืนบรรทัดพร้อมส่ง createOrderInTx: unitPrice = ราคาไม่รวมตัวเลือก · optionsTotal = Σ ส่วนต่าง · สำเนาตัวเลือก · หมายเหตุ ◂
 */
export type RegisterTableRoundLine = {
  productId: string | null;
  name: string;
  qty: number;
  unitPrice: number;
  optionsTotal: number;
  choiceIds: string[];
  options: { choiceId: string; groupName: string; name: string; priceDeltaSatang: number }[];
  note: string | null;
};
export async function registerPriceTableRound(
  ctx: RegisterCtx,
  actor: RegisterActor,
  input: { cart: unknown; channelId: string | null },
  client?: RegDb,
): Promise<{ ok: true; lines: RegisterTableRoundLine[] } | RegisterRefusal> {
  return regGuard("registerPriceTableRound", async () => {
    const db: RegDb = client ?? prisma;
    const s = await regScope(db, ctx, actor);
    if (isRegRefusal(s)) return s;
    const cart = regParseCart(input?.cart, REG_QUOTE_KEYS);
    if (isRegRefusal(cart)) return cart;
    if (cart.tableSessionId || cart.tableSplitPartId || cart.billDiscount || cart.memberId || cart.couponCode || cart.memberChoices || cart.channelId || !cart.lines.length) return regRefuse("VALIDATION"); // POS P2.5 ▸ + tableSplitPartId ◂
    const bad = cart.lines.findIndex((l) => l.discount !== null || (l.kind === "product" && (l.weighedBarcode !== null || l.weightGrams !== null)));
    if (bad >= 0) return regRefuse("VALIDATION", undefined, bad);
    const p = await regPrice(db, s, { ...cart, channelId: input.channelId }, undefined, null);
    if (isRegRefusal(p)) return p;
    return {
      ok: true as const,
      lines: p.resolved.map((l) => {
        const optionsTotal = l.options.reduce((t, o) => t + o.priceDeltaSatang, 0);
        return {
          productId: l.productId,
          name: l.name,
          qty: l.qty,
          unitPrice: l.unitPriceSatang - optionsTotal,
          optionsTotal,
          choiceIds: l.options.map((o) => o.choiceId),
          options: l.options.map((o) => ({ choiceId: o.choiceId, groupName: o.groupName, name: o.name, priceDeltaSatang: o.priceDeltaSatang })),
          note: l.note,
        };
      }),
    };
  });
}

/** POS P2.4 ▸ ขอบเขตของหน้าขายด้วยสิทธิ์ใดสิทธิ์หนึ่งที่ระบุ (โหมดโต๊ะ: ผัง = pos.sale.create หรือ pos.sale.read) — ok = ctx/actor ที่ตรวจแล้ว ◂ */
export async function registerScopeFor(
  ctx: RegisterCtx,
  actor: RegisterActor,
  perms: readonly string[],
  client?: RegDb,
): Promise<{ ok: true; ctx: RegisterCtx; actor: RegisterActor; unitName: string } | RegisterRefusal> {
  const s = await regScope(client ?? prisma, ctx, actor, perms.length ? perms : REG_SELL_PERMS);
  if (isRegRefusal(s)) return s;
  return { ok: true, ctx: { tenantId: s.tenantId, systemId: s.systemId, unitId: s.unitId }, actor: s.actor, unitName: s.unitName };
}

/** POS P1.15: ผู้อนุญาตส่วนลดเกินเพดาน (audit pos.discount.override) */
type RegDiscountOverride = {
  byUserId: string;
  discountBp: number;
  /** คำขอ POS_DISCOUNT_OVER ที่อนุมัติแล้ว (ยึดก่อนบันทึก · ใช้ได้ครั้งเดียว) */
  claimRequestId?: string;
  viaPin?: true;
  /** PIN ผู้จัดการ: คำขอที่รออยู่ของบิลพักนี้ซึ่งถูกยกเลิก (null = ไม่มี) */
  cancelledRequestId?: string | null;
};

/**
 * fix รอบ 1 F1: แฮชของตะกร้า (sha256 ของบรรทัดเรียงแล้ว `สินค้า|ตัวแปร|จำนวน|ราคาต่อหน่วย|ตัวเลือก` + ยอดก่อนส่วนลด) — ผูกส่วนลดที่อนุมัติกับตะกร้านั้น ·
 * ไม่รวม discountBp ในแฮช: ส่วนลดเทียบแยก (≤ ที่อนุมัติ) เพื่อให้ตะกร้าเดิมที่ลดมากกว่าได้ DISCOUNT_EXCEEDS_LIMIT (AP9) ไม่ใช่ APPROVAL_MISMATCH
 * (ตัวแปร = สินค้าคนละแถวในแคตตาล็อกเดียว ⇒ ช่อง variant = "-")
 */
function regCartHash(p: RegPriced): string {
  const lines = p.resolved
    .map((l) => `${l.productId ?? `custom:${l.name}`}|-|${l.qty}|${l.unitPriceSatang}|${l.options.map((o) => o.choiceId).sort().join(",")}`)
    .sort();
  return createHash("sha256").update(`${lines.join("\n")}\nsubtotal=${p.quote.subtotalSatang}`).digest("hex");
}

/** ส่วนลดรวม (บรรทัด + ท้ายบิล) เป็น basis point ของยอดก่อนส่วนลด — ปัดขึ้น (เพดานเท่านี้ครอบส่วนลดนี้เสมอ) */
const regDiscountBpOf = (q: RegisterQuoteTotals) => (q.subtotalSatang > 0 ? Math.ceil(((q.lineDiscountSatang + q.billDiscountSatang) * 10_000) / q.subtotalSatang) : 0);

/**
 * POS P1.12U fix รอบ 1 (F1) — ①/② ของ regDiscountOver แยกเป็นตัวช่วยเดียว (ใช้ทั้ง submit และ quoteRegisterCartOverride):
 *   free = ราคาไม่จำกัดเพดาน (ปฏิเสธอื่น = คืนตามนั้น)
 *   ① heldCartId: บิลพักของสาขานี้ (ยังไม่ถูกทิ้ง) ที่อนุมัติ POS_DISCOUNT_OVER (ยังไม่ถูกใช้ — หรือถูกใช้โดยคีย์บิลนี้เอง) ⇒ ผู้ขายเป็นคนพักบิล/มี pos.sale.manage +
 *      แฮชตะกร้าตรง ไม่งั้น APPROVAL_MISMATCH · ส่วนลด ≤ ที่อนุมัติ ⇒ ราคาด้วยเพดานที่อนุมัติ · ไม่ผ่าน + ไม่มี PIN = DISCOUNT_EXCEEDS_LIMIT
 *   ② managerPin: verifyManagerPin (ตัวนับผิด/ล็อกเดียวกับ submit) ⇒ ราคาด้วยเพดานของผู้จัดการคนนั้น (ไม่ครอบ = DISCOUNT_EXCEEDS_LIMIT)
 *   ไม่มีทั้งคู่ ⇒ via "none" (submit ไปต่อ ③/④ · quote = DISCOUNT_EXCEEDS_LIMIT)
 * ไม่เขียนอะไรเลยนอกจากตัวนับ PIN ผิดของ verifyManagerPin — ไม่พักบิล ไม่ยื่น/ยกเลิกคำขอ ไม่ยึดสิทธิ์ ไม่ audit (ผลข้างเคียงอยู่ที่ submit)
 */
type RegOverrideCap =
  | { via: "approved"; free: RegPriced; priced: RegPriced; approved: { requestId: string; deciderId: string } }
  | { via: "pin"; free: RegPriced; priced: RegPriced; manager: RegisterActor }
  | { via: "none"; free: RegPriced };
async function regResolveOverrideCap(
  db: RegDb,
  s: RegScope,
  cart: RegParsedCart,
  auth: RegOverrideAuth & { idempotencyKey: string },
  pay: PosPaymentSettings,
  caps: PosDiscountCaps,
  deviceId: string | undefined,
): Promise<RegOverrideCap | RegisterRefusal> {
  const free = await regPrice(db, s, cart, pay, null);
  if (isRegRefusal(free)) return free;
  const discountSatang = free.quote.lineDiscountSatang + free.quote.billDiscountSatang;
  const exceeds = regRefuse("DISCOUNT_EXCEEDS_LIMIT");
  // ① (fix รอบ 1 F1) ส่วนลดที่อนุมัติผูกกับตะกร้า + ยอด + เจ้าของบิลพัก: บิลพักของสาขานี้ที่ยังไม่ถูกทิ้ง · ผู้ขาย = คนพักบิล (หรือมี pos.sale.manage) ·
  //    ตะกร้าเดิม (แฮชบรรทัด + ยอดก่อนส่วนลด) ⇒ ไม่ตรง = APPROVAL_MISMATCH · ส่วนลด (สตางค์) เกินที่อนุมัติ = DISCOUNT_EXCEEDS_LIMIT
  if (auth.heldCartId !== null) {
    const held = await db.posHeldCart.findFirst({
      where: { id: auth.heldCartId, tenantId: s.tenantId, systemId: s.systemId, unitId: s.unitId },
      select: { approvedRequestId: true, status: true, heldByUserId: true },
    });
    const ap = held && held.status !== "DISCARDED" ? await approvedDiscountOf(s.tenantId, held.approvedRequestId, auth.idempotencyKey, s.unitId) : null; // POS P5.2 ▸ R1 F2 (CD-P52-O3-2): ผู้ตัดสินยังมีสิทธิ์ที่สาขานี้ ◂
    if (held && ap) {
      const mine = held.heldByUserId === s.actor.userId || evaluate(s.actor, { module: "pos", action: "pos.sale.manage", unitId: s.unitId });
      if (!mine || ap.cartHash !== regCartHash(free)) return regRefuse("APPROVAL_MISMATCH");
      if (discountSatang <= ap.discountSatang) {
        const priced = await regPrice(db, s, cart, pay, ap.discountBp >= 10_000 ? null : ap.discountBp);
        if (!isRegRefusal(priced)) return { via: "approved", free, priced, approved: { requestId: ap.requestId, deciderId: ap.deciderId } };
        if (priced.code !== "DISCOUNT_EXCEEDS_LIMIT") return priced;
      }
    }
    if (auth.managerPin === null) return exceeds;
  }
  // ②
  if (auth.managerPin !== null) {
    const v = await verifyManagerPin({ tenantId: s.tenantId, unitId: s.unitId, deviceId: deviceId ?? null }, { managerPin: auth.managerPin, managerUserId: auth.managerUserId });
    if (isRegRefusal(v)) return v;
    const priced = await regPrice(db, s, cart, pay, regMaxDiscountBp(v.actor, caps));
    if (isRegRefusal(priced)) return priced;
    return { via: "pin", free, priced, manager: v.actor };
  }
  return { via: "none", free };
}

/**
 * POS P1.15 R4–R6 — ตะกร้าเกินเพดานของผู้ขาย:
 *   ① heldCartId ที่ได้รับอนุมัติ POS_DISCOUNT_OVER (ยังไม่ถูกใช้) และส่วนลด ≤ ที่อนุมัติ = ผ่านด้วยเพดานที่อนุมัติ · ใช้แล้ว/เกิน = DISCOUNT_EXCEEDS_LIMIT (มติ 5 — ไม่ยื่นใหม่)
 *   ② managerPin (+ managerUserId) = ผ่านเมื่อเพดานของผู้จัดการคนนั้นครอบ · PIN ผิด = PIN_INVALID (+1 บนแถวของเขา) · เพดานไม่ครอบ = DISCOUNT_EXCEEDS_LIMIT
 *   ③ มีกติกา POS_DISCOUNT_OVER = พักบิล (heldBy = ผู้ขาย) + ยื่นคำขอ entityId = heldCartId amount = ส่วนลด (สตางค์) ⇒ APPROVAL_REQUIRED
 *   ④ อื่น = DISCOUNT_EXCEEDS_LIMIT (เดิม)
 */
async function regDiscountOver(
  db: RegDb,
  s: RegScope,
  req: RegParsedSubmit,
  pay: PosPaymentSettings,
  caps: PosDiscountCaps,
  deviceId: string | undefined,
): Promise<{ ok: true; priced: RegPriced; override: RegDiscountOverride } | RegisterRefusal | PosApprovalRefusal> {
  // ①② POS P1.12U fix รอบ 1 (F1): ตัดสินเพดานด้วยตัวช่วยเดียวกับ quoteRegisterCartOverride (ความจริงชุดเดียว · พฤติกรรมเดิมทุกทาง)
  const c = await regResolveOverrideCap(db, s, req.cart, req, pay, caps, deviceId);
  if (isRegRefusal(c)) return c;
  const free = c.free;
  const discountSatang = free.quote.lineDiscountSatang + free.quote.billDiscountSatang;
  const discountBp = regDiscountBpOf(free.quote);
  const exceeds = regRefuse("DISCOUNT_EXCEEDS_LIMIT");
  if (c.via === "approved") return { ok: true, priced: c.priced, override: { byUserId: c.approved.deciderId, discountBp, claimRequestId: c.approved.requestId } };
  if (c.via === "pin") {
    // CD4: PIN ชนะคำขอที่รอของบิลพักนี้ (ถ้ามี) · fix รอบ 1 F8: audit pin_override ทุกครั้งที่ใช้ PIN (requestId null เมื่อไม่มีคำขอ) — ผลข้างเคียงของ submit เท่านั้น
    // POS P5.2 ▸ fix F (F7): ยกเลิกคำขอที่รอเฉพาะเมื่อบิลพักเป็นของสาขานี้ (ร้าน · ระบบ · สาขาของคำขอขาย) — heldCartId ของสาขาอื่น = ไม่แตะคำขอของสาขานั้น ◂
    const heldHere =
      req.heldCartId !== null &&
      !!(await db.posHeldCart.findFirst({ where: { id: req.heldCartId, tenantId: s.tenantId, systemId: s.systemId, unitId: s.unitId }, select: { id: true } }));
    const cancelledRequestId = heldHere && req.heldCartId !== null ? await cancelOpenPosRequest(s.tenantId, "POS_DISCOUNT_OVER", req.heldCartId) : null;
    return { ok: true, priced: c.priced, override: { byUserId: c.manager.userId, discountBp, viaPin: true, cancelledRequestId } };
  }
  // ③ (fix รอบ 1 F5) ส่งซ้ำด้วยคีย์เดิม = คำขอ/บิลพักเดิม (ไม่พักใหม่ ไม่ยื่นใหม่)
  const prev = await discountRequestBySubmitKey(s.tenantId, req.idempotencyKey);
  if (prev) return { ok: false, code: "PENDING_APPROVAL", message: POS_APPROVAL_MESSAGE.PENDING_APPROVAL, requestId: prev.requestId, heldCartId: prev.heldCartId };
  if (!(await posApprovalPolicyExists(s.tenantId, "POS_DISCOUNT_OVER", s.unitId, s.systemId, discountSatang))) return exceeds;
  // POS P1.18 ▸ K3 (F5 ที่เหลือ): ส่งพร้อมกันคีย์เดียว ⇒ ทั้งคู่ผ่าน ③ ก่อนมีคำขอ — id บิลพักคิดจาก (ร้าน · ระบบ · สาขา · คีย์) ⇒
  //   แถวเดียว (ตัวที่ชนคีย์หลักใช้แถวของผู้ชนะ) และคำขอเดียว (submitForApproval/PosApprovalPayload กันซ้ำต่อ entity อยู่แล้ว) ◂
  const heldId = `hcap${createHash("sha256").update(`${s.tenantId}|${s.systemId}|${s.unitId}|${req.idempotencyKey}`).digest("hex").slice(0, 21)}`;
  const held = await (await import("./held-cart")).holdCartForApproval({ tenantId: s.tenantId, systemId: s.systemId, unitId: s.unitId }, s.actor, req.rawCart, db, { id: heldId });
  if (held.ok === false) return held;
  const r = await submitPosApproval({
    tenantId: s.tenantId,
    unitId: s.unitId,
    systemId: s.systemId,
    kind: "POS_DISCOUNT_OVER",
    ref: held.id,
    entityIdOf: (n) => (n === 1 ? held.id : `${held.id}:${n}`),
    amountSatang: discountSatang,
    requestedById: s.actor.userId,
    payload: {
      heldCartId: held.id,
      submitKey: req.idempotencyKey,
      cartHash: regCartHash(free),
      discountBp,
      discountSatang,
      subtotalSatang: free.quote.subtotalSatang,
      grandTotalSatang: free.quote.grandTotalSatang,
      deviceId: deviceId ?? null,
      // POS P1.15U ▸ เพดานของผู้ขอ ณ ตอนขอ (ชิป "เกินเพดาน x% ของ<บทบาท>" ในหน้าอนุมัติ 21A) ◂
      capBp: regMaxDiscountBp(s.actor, caps),
      capRole: s.actor.role,
      title: `ส่วนลด ${(discountBp / 100).toLocaleString("th-TH", { maximumFractionDigits: 2 })}% · บิล ฿${(free.quote.subtotalSatang / 100).toLocaleString("th-TH", { maximumFractionDigits: 2 })}`,
    },
  });
  if (r.status === "AUTO") return exceeds; // กติกาถูกปิดระหว่างทาง — บิลพักยังอยู่ให้เรียกคืน
  const code = r.status === "PENDING" ? "PENDING_APPROVAL" : "APPROVAL_REQUIRED";
  return { ok: false, code, message: POS_APPROVAL_MESSAGE[code], requestId: r.requestId, heldCartId: held.id };
}

// ═══════ POS P3.6 ▸ ตัวตรวจของ submit: บริษัท · ดีล · อนุญาตเกินวงเงิน (R5 R6 R10 มติ 2 · CD-1 CD-2) ═══════
//   customerPartyId = id ล้วน (บริษัทของร้านจริงไหม = createSale CUSTOMER_INVALID) · crmDealId ∈ registerDealOptions ของผู้ขาย (บริษัท/สมาชิกในบิล) ไม่งั้น DEAL_INVALID ·
//   creditOverride {managerUserId, managerPin} เฉพาะบิลที่มีแถว ON_ACCOUNT → verifyManagerPin (ตัวนับผิด/ล็อกเดิม) → ผู้จัดการต้องถือ pos.credit.manage ที่สาขา
//   (ไม่ถือ = PERMISSION_DENIED) ⇒ creditOverrideByUserId (createSale ตรวจซ้ำ CD-2)
type RegP36 = { sale: Pick<CreateSaleInput, "customerPartyId" | "crmDealId" | "creditOverrideByUserId"> };
async function regP36(db: RegDb, s: RegScope, raw: RegisterSubmitInput, req: RegParsedSubmit, deviceId: string | undefined, sellerUserId: string): Promise<RegP36 | RegisterRefusal> {
  const r = raw as unknown as Record<string, unknown>;
  const has = (k: string) => r[k] !== undefined && r[k] !== null;
  if (!has("customerPartyId") && !has("crmDealId") && !has("creditOverride")) return { sale: {} };
  const sale: RegP36["sale"] = {};
  if (has("customerPartyId")) {
    if (!regIsId(r.customerPartyId)) return regRefuse("CUSTOMER_INVALID");
    sale.customerPartyId = r.customerPartyId;
  }
  if (has("crmDealId")) {
    if (!regIsId(r.crmDealId)) return regRefuse("DEAL_INVALID");
    const opts = await (await import("./crm-link")).registerDealOptions({ tenantId: s.tenantId, systemId: s.systemId, unitId: s.unitId }, s.actor, { memberId: req.cart.memberId ?? null, customerPartyId: sale.customerPartyId ?? null });
    if (!opts.ok || !opts.items.some((d) => d.id === r.crmDealId)) return regRefuse("DEAL_INVALID");
    sale.crmDealId = r.crmDealId;
  }
  if (has("creditOverride")) {
    const o = r.creditOverride;
    if (!regIsRecord(o) || !regOnlyKeys(o, new Set(["managerUserId", "managerPin"])) || !regIsId(o.managerUserId) || typeof o.managerPin !== "string") return regRefuse("VALIDATION", "PIN ผู้จัดการไม่ถูกต้อง");
    if (!req.payMethods.some((x) => (x.type as string) === "ON_ACCOUNT")) return regRefuse("VALIDATION", "PIN อนุญาตเกินวงเงินใช้กับบิลวางบิลเท่านั้น");
    const v = await verifyManagerPin({ tenantId: s.tenantId, unitId: s.unitId, deviceId: deviceId ?? null }, { managerPin: o.managerPin, managerUserId: o.managerUserId }, db);
    if (isRegRefusal(v)) return v;
    if (!evaluate(v.actor, { module: "pos", action: "pos.credit.manage", unitId: s.unitId })) return regRefuse("PERMISSION_DENIED", "ผู้จัดการคนนี้ไม่มีสิทธิ์อนุญาตวางบิลเกินวงเงิน");
    // fix2 H4 (CD-2 = บทบาท): ผู้อนุญาตต้องเป็นเจ้าของร้าน/ผู้จัดการ และไม่ใช่ผู้ขายของบิลนี้
    if ((v.actor.role !== "OWNER" && v.actor.role !== "MANAGER") || v.actor.userId === sellerUserId) return regRefuse("PERMISSION_DENIED", "ต้องให้เจ้าของร้านหรือผู้จัดการคนอื่น (ไม่ใช่ผู้ขาย) อนุญาตวางบิลเกินวงเงิน");
    sale.creditOverrideByUserId = v.actor.userId;
  }
  return { sale };
}
// ◂ POS P3.6

/** ทาง P1.6 (ไม่มีใบขอรับเงิน): regCreateSale + เทียบคำขอซ้ำ (ลอจิกเดิมของ submit ขั้น ⑥) */
async function regCreate(db: RegDb, s: RegScope, req: RegParsedSubmit, saleInput: CreateSaleInput, startedAt: number): Promise<RegisterSubmitResult> {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const r = await regCreateSale(saleInput, db);
      // POS P2.6 ▸ R3 มติ 3: ตั๋วครัวหลัง commit (ทางปกติ · createSale เป็นเจ้าของธุรกรรมและทำงานหลัง commit แล้ว · ไม่ปฏิเสธบิล — ล้ม = log แล้ว heal) ◂
      if (!saleInput.offline) await (await import("./kds")).ticketForSale(s.tenantId, s.unitId, r.saleId); // POS P3.4 ▸ R9: บิลออฟไลน์ไม่ออกตั๋วครัว (ครัวทำไปแล้ว) ◂
      // createSale คืนบิลเดิมเงียบ ๆ เมื่อคีย์ถูกบันทึกระหว่างที่เราตรวจ ⇒ อ่านบิลจริงมาเทียบ payload ทุกครั้ง
      const row = await regLoadSale(db, s.tenantId, req.idempotencyKey);
      if (!row || row.id !== r.saleId) return regRefuse("INTERNAL");
      return regDuplicate(s, req, row, row.createdAt.getTime() < startedAt);
    } catch (e) {
      const code = (e as { code?: unknown } | null)?.code;
      if (code === "P2002") {
        // แพ้การแข่ง: บิลของผู้ชนะ commit แล้ว → เทียบ payload · ยังไม่เห็นบิล (ชนตัวนับใบเสร็จ) → ลองใหม่
        const row = await regLoadSale(db, s.tenantId, req.idempotencyKey);
        if (row) return regDuplicate(s, req, row, true);
        continue;
      }
      if (code === "P2034" || code === "P2028") continue; // ธุรกรรมชน/หมดเวลา = rollback แล้ว ลองซ้ำได้ (คีย์กันซ้ำ)
      // P1.6: คำปฏิเสธของ createSale เป็นข้อมูล (ไม่มีบิลเกิด) — คีย์ชนแต่ payload ต่าง = อ่านบิลจริงมาตอบแบบคีย์ซ้ำ
      if (e instanceof PosSaleError) {
        if (e.code === "IDEMPOTENCY_CONFLICT") {
          const row = await regLoadSale(db, s.tenantId, req.idempotencyKey);
          return row ? regDuplicate(s, req, row, true) : regRefuse("IDEMPOTENCY_CONFLICT");
        }
        // POS P1.8: HAS_REFUNDS มาจาก voidSale เท่านั้น (createSale ไม่โยน) — กันชนิดไว้เป็น VALIDATION
        return regPinRow(e, regRefuse(e.code === "HAS_REFUNDS" ? "VALIDATION" : e.code, e.code === "STOCK_INSUFFICIENT" ? e.message : undefined)); // POS P2.14 ▸ UI-9 ◂
      }
      // createSale ตรวจยอดอีกชั้น (เช่น ส่วนลดอัตโนมัติของระดับสมาชิกที่ P1.3 ยังไม่คิด · P1.12) — ไม่มีบิลเกิด
      if (e instanceof Error && e.message.startsWith("PAYMENT_MISMATCH")) return regRefuse("PAYMENT_MISMATCH");
      const race = regRightsRace(e); // POS P1.12 ◂
      if (race) return race;
      throw e;
    }
  }
  return regRefuse("BUSY");
}

/** POS P1.9: ctx.deviceId — ไม่ส่ง = undefined · ผิดรูป = false */
function regDeviceOf(ctx: unknown): string | undefined | false {
  const v = regIsRecord(ctx) ? ctx.deviceId : undefined;
  if (v === undefined || v === null) return undefined;
  return isShiftDeviceId(v) ? v : false;
}

/** แถบสถานะ (สเปก §4.5) — กะของเครื่อง (P1.9) · ออฟไลน์ = P3 (0) · รอตัดสต็อก = บิลวันนี้ (เวลาไทย) ที่บรรทัดผูกสต็อกยังไม่ถูกตัดครบ */
export async function registerStatus(ctx: RegisterCtx, actor: RegisterActor, client?: RegDb): Promise<RegisterStatusResult> {
  return regGuard("registerStatus", async (): Promise<RegisterStatusResult> => {
    const db: RegDb = client ?? prisma;
    const s = await regScope(db, ctx, actor);
    if (isRegRefusal(s)) return s;
    const deviceId = regDeviceOf(ctx);
    if (deviceId === false) return regRefuse("VALIDATION", "รหัสเครื่องไม่ถูกต้อง");
    // POS P1.10 ▸ R2: heartbeat ของเครื่องที่ลงทะเบียน (ในการอ่านสถานะเดิม · throttle 30 วิ · ไม่ได้ลงทะเบียน = ไม่สร้างแถว) — ล้มไม่ทำให้สถานะล้ม ◂
    // แก้รอบ 1 F10: deviceStatus = สถานะทะเบียนของเครื่องนี้ (null = ไม่ส่ง deviceId / ไม่ได้ลงทะเบียน / heartbeat ล้ม) — ฟิลด์เสริม
    let deviceStatus: "ACTIVE" | "REVOKED" | null = null;
    if (deviceId) {
      try {
        const t = await touchPosDevice(db, s.tenantId, s.unitId, deviceId);
        deviceStatus = t.row ? t.row.status : null;
      } catch (e) {
        console.error("[pos/register] registerStatus heartbeat", e);
      }
    }
    const sh = await registerShiftStatus(db, s, deviceId);
    const user = await db.user.findUnique({ where: { id: s.actor.userId }, select: { name: true, email: true } });
    // POS P2.3 ▸ fix round 1 (รีวิว F2): "วันนี้" ตัวเดียวกับ retryPendingStockCuts (service.posDayStart) ◂
    const dayStart = posDayStart();
    // คีย์ตัดสต็อกต่อบรรทัดของ createSale = `pos-consume-<saleId>-<lineId>` (service.ts consumeSaleInventory) — ใช้ unique (tenantId, idempotencyKey)
    // POS P1.8 ▸ R3: เฉพาะบิลขาย (docType SALE) — บรรทัดใบคืนถือ itemId ของบรรทัดเดิมแต่ไม่มีการตัดสต็อก ◂
    // P1.2 R8: บรรทัดชุดนับจนกว่าคีย์ของ "ทุก" ส่วนประกอบ `pos-consume-<saleId>-<lineId>-<invItemId>` จะมีครบ
    // POS P2.3 ▸ มติ 4: ตัวนับเดียวกับ retryPendingStockCuts (pendingStockParts) — ส่วนที่สินค้าไม่อยู่ในคลังของสาขา/เป็นบริการ ไม่นับ (consumeBatch ข้ามเหมือนกัน) ◂
    const pendingSales = new Set((await pendingStockParts(db, { tenantId: s.tenantId, unitId: s.unitId, since: dayStart })).map((x) => x.saleId));
    // POS P1.13U ▸ มติ 2: ปุ่ม "ใบกำกับเต็มรูป" บนจอ — เงื่อนไขเดียวกับ NOT_ELIGIBLE ตอนชำระ (ไม่นับ VAT ของบิล) · อ่านพลาด = false ◂
    const taxInvoiceEligible = await taxInvoiceEligibleForSystem(s.tenantId, s.systemId).catch(() => false);
    // POS P1.12U ▸ มติ 2: สาขานี้มีระบบสมาชิก (R1) — false = จอไม่มีแถวสมาชิก/ส่วนสิทธิ์เลย · อ่านพลาด = false ◂
    const memberEnabled = await systemForUnit(s.tenantId, s.unitId, "MEMBER").then((id) => !!id, () => false);
    return {
      ok: true,
      unit: { id: s.unitId, name: s.unitName },
      user: { name: user?.name?.trim() || user?.email || "-", roleLabel: REG_ROLE_LABEL[s.actor.role], role: s.actor.role },
      shift: sh.shift,
      shiftRequired: sh.required,
      pendingStockCount: pendingSales.size,
      pendingSyncCount: 0,
      deviceStatus,
      taxInvoiceEligible,
      memberEnabled,
    };
  });
}

/** VAT ของระบบ POS นี้ (มติ Q25) — ค่าเดียวกับ vatMode/vatRateBp ที่ quote ใช้ · หน้าเพจส่งให้ client คิดยอดทันใจก่อน quote แรก */
export async function registerVatConfig(ctx: { tenantId: string; systemId: string; unitId?: string }, client?: RegDb): Promise<RegisterVatConfigResult> {
  return regGuard("registerVatConfig", async (): Promise<RegisterVatConfigResult> => {
    const db: RegDb = client ?? prisma;
    if (!regIsRecord(ctx) || !regIsId(ctx.tenantId) || !regIsId(ctx.systemId)) return regRefuse("NOT_FOUND");
    // B1.1: ระบบ POS ที่ปิดใช้งาน = NOT_FOUND แบบเดียวกับฟังก์ชันอื่นของหน้าขาย (regScope)
    const sys = await db.appSystem.findFirst({ where: { id: ctx.systemId, tenantId: ctx.tenantId, type: "POS", active: true }, select: { id: true } });
    if (!sys) return regRefuse("NOT_FOUND");
    const v = await regVat(db, ctx.tenantId, ctx.systemId);
    return { ok: true, mode: v.mode, rateBp: v.rateBp };
  });
}
// ◂ POS P1.3
