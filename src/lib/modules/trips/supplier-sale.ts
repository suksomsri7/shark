// ─────────────────────────────────────────────────────────────
// trips/supplier-sale.ts — ธงขายสินค้าของผู้ให้บริการต่อช่องทาง + ทุน/คำขอของบรรทัดผู้ให้บริการ · RUN TRIPS S1.2 a2a · ระดับเต็ม (เงิน/ที่นั่ง)
// ใบ ledger/trips-briefs/S1.2-current.md §2.1 §2.4 · มติ Q1 (ธงเป็น object ที่ลงทะเบียน ไม่ใช่ boolean)
//
// 🔴 ธง = "ตัว object" ที่ supplierSaleGrant ของกระบวนการนี้ออกให้เท่านั้น (WeakMap แบบเดียวกับ SEALED ใน booking.ts) — ค่าที่มาจากคำขอ
//    (JSON · ฟอร์ม · spread · structuredClone · true) เป็นคนละตัว ⇒ ไม่ใช่ธง · ชื่อช่องไม่อยู่บนตัวธง (แก้/อ่านจากธงไม่ได้)
// 🔴 ผู้ออกธงต้องเป็นโค้ดเซิร์ฟเวอร์ของช่องทางนั้นหลังตรวจสิทธิ์แล้ว · รอบ a2a ยังไม่มีผู้เรียกใน src/ ⇒ ทุกช่องทางยังขายไม่ได้ (ข้อสอบ F-2)
// 🔴 ไม่ส่งออกทาง trips/index.ts · trips/public.ts
// 🔴 ผู้เรียก supplierCostRowsForSale ไฟล์เดียวของ src/ (นอกโมดูล supplier) — ทุนเข้า snapshot เท่านั้น ห้ามลง audit/outbox/log/ข้อความปฏิเสธ
// ─────────────────────────────────────────────────────────────
import type { Prisma } from "@prisma/client";
import {
  SupplierRequestError,
  closeRequestsInTx,
  insertRequestInTx,
  supplierBookingCostsOf,
  supplierCostRowsForSale,
  supplierRequestSnapshotOf,
  type SupplierChannel,
  type SupplierRequestErrorCode,
  type SupplierRequestSnapshot,
} from "@/lib/modules/supplier";
import { attachSupplierCosts, type TripsBookingSnapshot } from "./snapshot";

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

// ═══════════════ เตรียมบรรทัดของผู้ให้บริการ (นอก tx · อ่านอย่างเดียว 3 คำสั่ง) ═══════════════
/** สิ่งที่ผนึกใน PreparedConfirm ต่อบรรทัด — 🔴 ไม่มีทุน (ทุนอยู่ใน snapshot เท่านั้น) */
export type SupplierSaleLine = {
  readonly supplierId: string;
  readonly channel: SupplierChannel;
  readonly payHours: number;
  /** ก้อนที่ผู้ให้บริการเห็น · bookingCode เติมตอนเขียน (เลขจองออกในธุรกรรม) */
  readonly requestSnapshot: SupplierRequestSnapshot;
};
export type SupplierSaleRefusal = "PRODUCT_SOURCE_CHANGED" | "SUPPLIER_ARCHIVED" | "SUPPLIER_TOO_LATE" | "COST_OVERFLOW" | "SNAPSHOT_INVALID";
type Db = Prisma.TransactionClient;
/** ตอนรันบรรทัดของ snapshot ยังมี paxTypeId/extraId (toTripsSnapshot คัดเฉพาะ paxTypeCode ออกมา) แต่ชนิดไม่บอก */
type RawLine = { kind: string; itemRef: string; qty: number; paxTypeCode?: string; paxTypeId?: unknown; extraId?: unknown; priceTrace: { step: string; amountMinor: number }[] };
const textId = (v: unknown): string | null => (typeof v === "string" && v !== "" ? v : null);
/** รวมจำนวนตาม id (บรรทัดที่นั่งฟรี/รายการเสริมต่อประเภทคนแยกบรรทัด แต่ผู้ให้บริการต้องเห็นยอดเดียว) — คงลำดับบรรทัด */
function qtyById(lines: readonly RawLine[], idOf: (l: RawLine) => string | null): Map<string, { qty: number; line: RawLine }> {
  const m = new Map<string, { qty: number; line: RawLine }>();
  for (const l of lines) {
    const id = idOf(l);
    if (id === null || l.qty < 1) continue;
    const cur = m.get(id);
    m.set(id, { qty: (cur?.qty ?? 0) + l.qty, line: cur?.line ?? l });
  }
  return m;
}
type InfoRow = {
  title: unknown; endsAt: Date; optionName: unknown; defaultChannel: string | null; hasEmail: boolean;
  zoneName: string | null; zoneNameEn: string | null; paxLabels: Record<string, unknown> | null; extraNames: Record<string, unknown> | null;
};
const labelOf = (v: unknown): { th: unknown; en: unknown } => {
  const o = typeof v === "object" && v !== null ? (v as Record<string, unknown>) : {};
  return { th: o.th, en: o.en ?? null };
};
/** ช่องทางส่งคำขอ: ตามที่ร้านตั้ง · ไม่ตั้งแต่มีอีเมล ⇒ EMAIL · อื่น (รวม PEER ที่ยังไม่มี) ⇒ LINK */
const channelOf = (r: InfoRow): SupplierChannel =>
  r.defaultChannel === "EMAIL" || r.defaultChannel === "LINE" || r.defaultChannel === "LINK" ? r.defaultChannel : r.defaultChannel === null && r.hasEmail ? "EMAIL" : "LINK";

/**
 * ทุน + ข้อมูลคำขอของบรรทัดหนึ่ง (ใบ §2.4) — ผลมีก้อน `supplier` ใน snapshot เสมอแม้ไม่รู้ทุน (ป้ายว่าการจองมีคำขอ)
 * ลำดับ: ผู้ขายตรงกับที่อ่านตอนเตรียม → ผู้ให้บริการยังใช้อยู่ → เวลา → ทุน → ก้อนคำขอ · ผู้เรียกแปลเหตุเป็นรหัสตามผู้กระทำ
 * 🔴 บรรทัดที่นั่งไม่มี paxTypeId ⇒ ปฏิเสธ (ส่ง null จะตกไปใช้แถวทุน "ทั้งสินค้า" เงียบ ๆ)
 */
export async function prepareSupplierSaleLine(
  db: Db,
  i: { tenantId: string; unitId: string; productId: string; departureId: string; optionId: string | null; supplierId: string | null; pickupZoneId: string | null; inTime: boolean; payHours: number; seats: number; snapshot: TripsBookingSnapshot },
): Promise<{ ok: true; snapshot: TripsBookingSnapshot; line: SupplierSaleLine } | { ok: false; reason: SupplierSaleRefusal }> {
  const ref = { tenantId: i.tenantId, unitId: i.unitId };
  const sale = await supplierCostRowsForSale(db, { ...ref, productId: i.productId });
  if (!sale || sale.supplierId !== i.supplierId) return { ok: false, reason: "PRODUCT_SOURCE_CHANGED" };
  if (sale.status !== "ACTIVE") return { ok: false, reason: "SUPPLIER_ARCHIVED" };
  if (!i.inTime) return { ok: false, reason: "SUPPLIER_TOO_LATE" };
  const lines = i.snapshot.lines as unknown as RawLine[];
  const seats = lines.filter((l) => l.kind === "SEAT");
  if (seats.some((l) => textId(l.paxTypeId) === null)) return { ok: false, reason: "SNAPSHOT_INVALID" };
  const cost = supplierBookingCostsOf(sale, {
    optionId: i.optionId,
    travelDate: i.snapshot.travel.localDate,
    currency: i.snapshot.currency,
    lines: seats.map((l) => ({ itemRef: l.itemRef, kind: l.kind, paxTypeId: textId(l.paxTypeId), qty: l.qty, priceTrace: l.priceTrace })),
  });
  if (!cost.ok) return { ok: false, reason: "COST_OVERFLOW" };

  const pax = qtyById(seats, (l) => textId(l.paxTypeId));
  const extras = qtyById(lines.filter((l) => l.kind === "EXTRA"), (l) => textId(l.extraId));
  const rows = await db.$queryRaw<InfoRow[]>`
    SELECT p."title", d."endsAt", o."name" AS "optionName", s."defaultChannel", COALESCE(btrim(s."contact"->>'email'), '') <> '' AS "hasEmail", z."name" AS "zoneName", z."nameEn" AS "zoneNameEn",
      (SELECT jsonb_object_agg(t."id", t."label") FROM "TripPaxType" t WHERE t."id" = ANY(${[...pax.keys()]}::text[]) AND t."tenantId" = p."tenantId" AND t."unitId" = p."unitId") AS "paxLabels",
      (SELECT jsonb_object_agg(e."id", e."name") FROM "TripExtra" e WHERE e."id" = ANY(${[...extras.keys()]}::text[]) AND e."tenantId" = p."tenantId" AND e."unitId" = p."unitId") AS "extraNames"
    FROM "TripDeparture" d
      JOIN "TripProduct" p ON p."id" = d."productId" AND p."tenantId" = d."tenantId" AND p."unitId" = d."unitId"
      JOIN "TripSupplier" s ON s."id" = ${sale.supplierId} AND s."tenantId" = d."tenantId"
      LEFT JOIN "TripOption" o ON o."id" = ${i.optionId}::text AND o."productId" = p."id" AND o."tenantId" = d."tenantId" AND o."unitId" = d."unitId"
      LEFT JOIN "TripPickupZone" z ON z."id" = ${i.pickupZoneId}::text AND z."tenantId" = d."tenantId" AND z."unitId" = d."unitId"
    WHERE d."id" = ${i.departureId} AND d."productId" = ${i.productId} AND d."tenantId" = ${i.tenantId} AND d."unitId" = ${i.unitId}`;
  const r = rows[0];
  if (!r) return { ok: false, reason: "PRODUCT_SOURCE_CHANGED" };
  const named = (v: unknown, qty: number) => ({ labelTh: labelOf(v).th, labelEn: labelOf(v).en, qty });
  // รายการขาวของ supplierRequestSnapshotOf ตัดสินรูป — ชื่อขาดภาษาไทย/ไม่มีคน ⇒ null (ไม่ส่งคำขอที่ผู้ให้บริการอ่านไม่ครบ)
  const requestSnapshot = supplierRequestSnapshotOf({
    v: 1,
    bookingCode: "-",
    title: labelOf(r.title),
    option: i.optionId === null ? null : labelOf(r.optionName),
    localDate: i.snapshot.travel.localDate,
    startsAt: i.snapshot.travel.startsAt,
    endsAt: new Date(r.endsAt).toISOString(),
    tz: i.snapshot.travel.tz,
    pax: [...pax].map(([id, x]) => ({ code: x.line.paxTypeCode, ...named(r.paxLabels?.[id], x.qty) })),
    seats: i.seats,
    extras: [...extras].map(([id, x]) => named(r.extraNames?.[id], x.qty)),
    pickupZone: i.pickupZoneId === null ? null : { th: r.zoneName, en: r.zoneNameEn },
  });
  if (!requestSnapshot) return { ok: false, reason: "SNAPSHOT_INVALID" };
  return { ok: true, snapshot: attachSupplierCosts(i.snapshot, cost.supplier, cost.costByItemRef), line: { supplierId: sale.supplierId, channel: channelOf(r), payHours: i.payHours, requestSnapshot } };
}

// ═══════════════ แถวคำขอ (ในธุรกรรมยืนยัน · ชั้น 2g) ═══════════════
/** INSERT คำขอของการจองที่เพิ่งสร้าง — null = สำเร็จ · รหัส ⇒ ผู้เรียก rollback ทั้งธุรกรรม (ไม่มีการจองไร้คำขอ) */
export async function insertSupplierRequestInTx(
  tx: Db,
  ref: { tenantId: string; unitId: string },
  i: { bookingId: string; bookingCode: string; line: SupplierSaleLine; respondBy: Date; now: Date },
): Promise<SupplierRequestErrorCode | null> {
  try {
    const { supplierId, channel, payHours, requestSnapshot } = i.line;
    await insertRequestInTx(tx, ref, { bookingId: i.bookingId, supplierId, channel, respondBy: i.respondBy, payHours, requestSnapshot: { ...requestSnapshot, bookingCode: i.bookingCode }, now: i.now });
    return null;
  } catch (e) {
    if (e instanceof SupplierRequestError) return e.code;
    throw e;
  }
}

// ═══════════════ TRIPS S1.2a2b ▸ ปิดคำขอพร้อมการจองที่หลุด (ชั้น 2g) ◂ ═══════════════
/** ป้ายว่าการจองมีคำขอไปผู้ให้บริการ = ก้อน `supplier` ใน snapshot (เขียนเสมอแม้ไม่รู้ทุน · ไม่มีเส้นใดลบ) */
export const hasSupplierRequest = (snapshot: unknown): boolean =>
  typeof snapshot === "object" && snapshot !== null && (snapshot as Record<string, unknown>).supplier !== undefined;
/**
 * การจองหลุด (ยกเลิก/หมดเวลา/โอนคืนเสร็จ) ⇒ คำขอปิดในธุรกรรมเดียวกัน · เคยยืนยันแล้ว ⇒ CANCELLED + cancelNotice PENDING (a3 ส่งข่าว)
 * 🔴 ผู้เรียกถือ 1a ของรอบ + 2b ของการจองแล้ว · ส่งเฉพาะการจองที่มีป้าย (hasSupplierRequest) — ชุดว่าง = ไม่มีคำสั่ง SQL (สินค้าร้านเอง +0)
 */
export async function closeSupplierRequestsInTx(tx: Db, ref: { tenantId: string; unitId: string }, bookingIds: readonly string[], cause: "EXPIRED" | "CANCELLED", now: Date): Promise<void> {
  if (bookingIds.length) await closeRequestsInTx(tx, { tenantId: ref.tenantId, unitId: ref.unitId }, { bookingIds, cause, now });
}
