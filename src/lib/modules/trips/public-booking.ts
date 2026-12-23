// ─────────────────────────────────────────────────────────────
// trips/public-booking.ts — ตัวอ่านของเส้นจองหน้าสาธารณะ `/book/[shop]` (เลือก → ถือ → ยืนยัน → หน้าการจอง) · RUN TRIPS W1.2a
// ใบสั่ง ledger/trips-briefs/W1.2.md §2 §3.2
//
// 🔴 อ่านอย่างเดียว: ไม่มีคำสั่งเขียนฐาน (การเขียนทั้งหมดผ่าน holdTrips/confirmTrips ของ booking.ts) · ไม่เปิดธุรกรรม
// 🔴 ทุกคิวรีผูก tenantId + หน่วยของร้านที่ผู้เรียก resolve แล้ว (ผ่าน unitDb ของโมดูล)
// 🔴 คืน id ภายในให้ผู้เรียกฝั่งเซิร์ฟเวอร์ (platform/trips-book) เพื่อเรียกบริการ — ผู้เรียกแปลงเป็น ref สาธารณะก่อนออก VM เสมอ
// 🔴 ที่ว่าง = listAvailability (T0.4) · ไม่อ่านตารางราคา/ตัวนับที่นั่งเอง
// ─────────────────────────────────────────────────────────────
import type { SellCtx } from "@/lib/core/sellable";
import { normalizePartyPhone } from "@/lib/modules/party";
import { bookerPhoneKey, typedBookerOf } from "./booking-view-core";
import { listAvailability } from "./capacity-service";
import { hhmm, normalizeTimezone, stopSellBlocks, utcToLocal } from "./departures-core";
import { localize, type I18n, type I18nText } from "./products-core";
import { unitDb } from "./resources";

export type BookText = { text: string | null; fallback: boolean };
export type BookCatalog = {
  paxTypes: { id: string; code: string; label: BookText; ageMin: number | null; ageMax: number | null; seat: boolean; active: boolean }[];
  extras: { id: string; productLevel: boolean; mandatory: boolean; active: boolean; basis: string; name: BookText; note: BookText }[];
  zones: { id: string; kind: string; name: BookText; areas: BookText; surchargeSatang: number; active: boolean }[];
};
/** optionName = ชื่อตัวเลือกของรอบตามภาษา (ตัวอ่านเดียวกับหน้าสินค้า) — ใช้จับคู่รอบกับแถวของหน้าสินค้า (มติ Y3) */
export type BookDaySlot = { departureId: string; optionId: string | null; optionName: BookText; startsAt: string; startTime: string; timeText: string; status: string; publicLeft: number; saleBlock: string | null; /** TRIPS L1.5a2 r1 ▸ จำนวนเคบินว่าง (เฉพาะผู้เรียกทางเรือที่ขอ · ทัวร์ไม่มีคีย์) ◂ */ freeCabins?: number };
export type BookDepartureRow = {
  departureId: string;
  productId: string;
  optionId: string | null;
  localDate: string;
  /** TRIPS L1.5b2 ▸ วันสุดท้ายของทริป (เวลาร้านของ endsAt · ทริปเรือหลายคืน) ◂ */
  endDate: string;
  startsAt: string;
  startTime: string;
  timeText: string;
  product: { slug: string; title: BookText; status: string; productType: string; deepDive: boolean };
};
export type BookBasketRow = {
  basketId: string;
  status: string;
  channel: string;
  unitId: string;
  holds: { id: string; departureId: string; qty: number; status: string; expiresAt: string }[];
  bookingIds: string[];
};
export type BookReservationRow = {
  bookingId: string;
  unitId: string;
  code: string;
  status: string;
  departureId: string;
  paidSatang: number;
  /** ผู้เก็บเงินของการจอง (SHOP | AGENT) — หน้าการจองออก QR ของร้านเฉพาะ SHOP */
  collectMode: string;
  policySnapshot: unknown;
  holdExpiresAt: string | null;
  /** TRIPS W1.4a ▸ expiresAt ล่าสุดของที่ถือทุกสถานะ (อ่านเฉพาะการจอง EXPIRED · อื่น ⇒ null) ◂ */
  heldUntil?: string | null;
  named: number;
  waiversSigned: number;
};

const isRec = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const isId = (v: unknown): v is string => typeof v === "string" && v.length > 0 && v.length <= 128;
const dbOf = (tenantId: string, unitId: string) => unitDb({ tenantId, unitId, tz: "", actorId: null, actorType: "SYSTEM" });
const textOf = (json: unknown, locale: string): BookText => {
  const l = localize(isRec(json) ? (json as I18nText | I18n) : null, locale);
  return { text: l.text, fallback: l.fallback };
};
/** ชื่อโซน: ไทยเป็นคอลัมน์ name · อังกฤษเป็น nameEn (ว่าง ⇒ ไทย + fallback) */
const zoneNameOf = (name: string, nameEn: string | null, locale: string): BookText => {
  if (locale === "en") {
    const en = typeof nameEn === "string" ? nameEn.trim() : "";
    return en ? { text: en, fallback: false } : { text: name.trim() || null, fallback: name.trim() !== "" };
  }
  return { text: name.trim() || null, fallback: false };
};
const ymdOf = (d: Date): string => d.toISOString().slice(0, 10);
const local = (tz: string, d: Date): string => hhmm(utcToLocal(tz, d).minutes);
/** ช่วงเวลาของรอบ "HH:MM–HH:MM" ตามเวลาร้าน */
const timeTextOf = (tz: string, startsAt: Date, endsAt: Date): string => `${local(tz, startsAt)}–${local(tz, endsAt)}`;

/** ประเภทคน · รายการเสริม (ของสินค้า + ของหน่วย) · โซนรับส่งของหน่วย — ทุกแถว (ผู้เรียกกรองตาม active/ชนิดเอง) ข้อความตามภาษา */
export async function loadBookCatalog(ref: { tenantId: string; unitId: string; productId: string }, locale: string): Promise<BookCatalog> {
  const { tenantId, unitId, productId } = ref;
  const db = dbOf(tenantId, unitId);
  const [pax, extras, zones] = await Promise.all([
    db.tripPaxType.findMany({ where: { tenantId, unitId, productId }, orderBy: [{ sortOrder: "asc" }, { id: "asc" }], select: { id: true, code: true, label: true, ageMin: true, ageMax: true, countsCapacity: true, active: true } }),
    db.tripExtra.findMany({
      where: { tenantId, unitId, OR: [{ productId }, { productId: null }] },
      orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
      select: { id: true, productId: true, mandatory: true, active: true, basis: true, name: true, note: true },
    }),
    db.tripPickupZone.findMany({ where: { tenantId, unitId }, orderBy: [{ sortOrder: "asc" }, { id: "asc" }], select: { id: true, kind: true, name: true, nameEn: true, areas: true, surchargeSatang: true, active: true } }),
  ]);
  return {
    paxTypes: pax.map((p) => ({ id: p.id, code: p.code, label: textOf(p.label, locale), ageMin: p.ageMin, ageMax: p.ageMax, seat: p.countsCapacity, active: p.active })),
    extras: extras.map((e) => ({ id: e.id, productLevel: e.productId === productId, mandatory: e.mandatory, active: e.active, basis: e.basis, name: textOf(e.name, locale), note: textOf(e.note, locale) })),
    // kind null = โซนรุ่นเก่า (ยังไม่ย้าย · A1.1) ⇒ ถือเป็นโซนรับปกติ · active null = ยังไม่ย้าย ⇒ เปิด
    zones: zones.map((z) => ({ id: z.id, kind: z.kind === "SELF" ? "SELF" : "ZONE", name: zoneNameOf(z.name, z.nameEn, locale), areas: textOf(z.areas, locale), surchargeSatang: z.surchargeSatang, active: z.active !== false })),
  };
}

/** รอบของวันเดียวของสินค้า (ตัวกรองสาธารณะของ T0.4 · รวมรอบที่ขายไม่ได้พร้อมเหตุ) เรียงเวลาออก — บริการปฏิเสธ ⇒ null
 *  TRIPS L1.5a1b ▸ `berthOnly` (หน้าเรือ) = เฉพาะรอบที่มีผัง (deckPlanVersionId ไม่ว่าง · เงื่อนไขในคำสั่งเดิม ไม่มีคำสั่งเพิ่ม) ◂ */
export async function loadBookDay(ref: { tenantId: string; unitId: string; productId: string; tz: string }, date: string, opts: { now: Date; locale: "th" | "en"; berthOnly?: boolean; /** L1.5a2 r1 ▸ + freeCabins ต่อรอบ (คำสั่งเดียว · ทางเรือ) */ freeCabins?: boolean }): Promise<BookDaySlot[] | null> {
  const { tenantId, unitId, productId } = ref;
  const tz = normalizeTimezone(ref.tz);
  const ctx: SellCtx = { tenantId, unitId, channel: "WEB", actor: { kind: "PUBLIC", clientKey: "book-view" }, now: opts.now, locale: opts.locale };
  const av = await listAvailability(ctx, { productId, from: date, to: date });
  if (!av.ok) return null;
  const rows = [...av.value].sort((a, b) => (a.startsAt < b.startsAt ? -1 : a.startsAt > b.startsAt ? 1 : a.slotId < b.slotId ? -1 : 1));
  if (!rows.length) return [];
  const db = dbOf(tenantId, unitId);
  const [deps, options, free] = await Promise.all([
    db.tripDeparture.findMany({ where: { tenantId, unitId, productId, id: { in: rows.map((r) => r.slotId) }, ...(opts.berthOnly ? { deckPlanVersionId: { not: null } } : {}) }, select: { id: true, optionId: true, startsAt: true, endsAt: true } }),
    db.tripOption.findMany({ where: { tenantId, unitId, productId }, select: { id: true, name: true } }),
    opts.freeCabins ? freeCabinsOf(ref, rows.map((r) => r.slotId)) : null,
  ]);
  const byId = new Map(deps.map((d) => [d.id, d]));
  const optById = new Map(options.map((o) => [o.id, o]));
  const out: BookDaySlot[] = [];
  for (const r of rows) {
    const d = byId.get(r.slotId);
    if (!d) continue;
    out.push({
      departureId: d.id,
      optionId: d.optionId,
      optionName: textOf(d.optionId ? optById.get(d.optionId)?.name : null, opts.locale),
      startsAt: d.startsAt.toISOString(),
      startTime: local(tz, d.startsAt),
      timeText: timeTextOf(tz, d.startsAt, d.endsAt),
      status: r.status,
      publicLeft: Number.isInteger(r.publicLeft) && r.publicLeft > 0 ? r.publicLeft : 0,
      saleBlock: r.saleBlock,
      ...(free ? { freeCabins: free.get(d.id) ?? 0 } : {}),
    });
  }
  return out;
}
/** TRIPS L1.5a2 ▸ จำนวนเคบินว่างต่อรอบ (คำสั่งเดียว) — นิยามเดียวกับสถานะ FREE ของผัง: มีเตียงหลัก · ทุกเตียงหลักขายได้และ FREE ◂ */
async function freeCabinsOf(ref: { tenantId: string; unitId: string; productId: string }, depIds: string[]): Promise<Map<string, number>> {
  const { tenantId, unitId, productId } = ref;
  const free = await dbOf(tenantId, unitId).$queryRaw<{ id: string; n: number }[]>`
    SELECT x."d" AS "id", count(*) FILTER (WHERE x."free")::int AS "n" FROM (
      SELECT u."departureId" AS "d", u."cabinId" AS "c",
        coalesce(bool_and(b."sellable" AND u."status" = 'FREE') FILTER (WHERE b."bedKind" <> 'EXTRA'), false) AS "free"
      FROM "TripDeparture" d
        JOIN "TripUnit" u ON u."departureId" = d."id" AND u."tenantId" = d."tenantId" AND u."unitId" = d."unitId"
        JOIN "VesselBerth" b ON b."id" = u."berthId" AND b."tenantId" = u."tenantId" AND b."versionId" = d."deckPlanVersionId"
      WHERE d."id" = ANY(${depIds}::text[]) AND d."tenantId" = ${tenantId} AND d."unitId" = ${unitId} AND d."productId" = ${productId} AND d."deckPlanVersionId" IS NOT NULL
      GROUP BY 1, 2) x
    GROUP BY 1`;
  return new Map(free.map((r) => [r.id, Number(r.n)]));
}

/** รอบ + สินค้าของรอบ (หน้ายืนยัน/หน้าการจอง) — ไม่ใช่ของหน่วยนี้ ⇒ null */
export async function loadBookDeparture(ref: { tenantId: string; unitId: string; tz: string }, departureId: string, locale: string): Promise<BookDepartureRow | null> {
  if (!isId(departureId)) return null;
  const { tenantId, unitId } = ref;
  const tz = normalizeTimezone(ref.tz);
  const db = dbOf(tenantId, unitId);
  const d = await db.tripDeparture.findFirst({ where: { id: departureId, tenantId, unitId }, select: { id: true, productId: true, optionId: true, localDate: true, startsAt: true, endsAt: true } });
  if (!d) return null;
  const p = await db.tripProduct.findFirst({ where: { id: d.productId, tenantId, unitId }, select: { slug: true, title: true, status: true, productType: true, deepDive: true } });
  if (!p) return null;
  return {
    departureId: d.id,
    productId: d.productId,
    optionId: d.optionId,
    localDate: ymdOf(d.localDate),
    endDate: utcToLocal(tz, d.endsAt).ymd,
    startsAt: d.startsAt.toISOString(),
    startTime: local(tz, d.startsAt),
    timeText: timeTextOf(tz, d.startsAt, d.endsAt),
    product: { slug: p.slug, title: textOf(p.title, locale), status: p.status, productType: p.productType, deepDive: p.deepDive },
  };
}

/** ตะกร้าสาธารณะจาก sha256(token ตะกร้า) ของร้านนี้ (หน่วยต้องอยู่ใน unitIds) + ที่ถือ + การจองที่เกิดจากตะกร้า — ไม่พบ ⇒ null */
export async function findBookBasket(ref: { tenantId: string; unitIds: string[] }, tokenHash: string): Promise<BookBasketRow | null> {
  if (!/^[0-9a-f]{64}$/.test(tokenHash) || !ref.unitIds.length) return null;
  const { tenantId } = ref;
  const db = dbOf(tenantId, ref.unitIds[0] ?? "");
  const bs = await db.$queryRaw<{ id: string; status: string; channel: string; unitIds: string[] }[]>`
    SELECT "id", "status", "channel", "unitIds" FROM "SellBasket" WHERE "publicTokenHash" = ${tokenHash} AND "tenantId" = ${tenantId} LIMIT 1`;
  const b = bs[0];
  if (!b) return null;
  const holds = await db.$queryRaw<{ id: string; unitId: string; departureId: string; qtyPublic: number; qtyAllot: number; status: string; expiresAt: Date; idempotencyKey: string }[]>`
    SELECT "id", "unitId", "departureId", "qtyPublic", "qtyAllot", "status", "expiresAt", "idempotencyKey" FROM "TripHold" WHERE "basketId" = ${b.id} AND "tenantId" = ${tenantId}`;
  const unitId = holds[0]?.unitId ?? b.unitIds[0] ?? "";
  if (!ref.unitIds.includes(unitId) || holds.some((h) => h.unitId !== unitId)) return null;
  const idx = (k: string) => Number(/_(\d+)@[^@]*$/.exec(k)?.[1] ?? "9999");
  holds.sort((a, z) => idx(a.idempotencyKey) - idx(z.idempotencyKey) || (a.id < z.id ? -1 : 1));
  const bookings = await db.$queryRaw<{ id: string }[]>`
    SELECT "id" FROM "TripBooking" WHERE "basketId" = ${b.id} AND "tenantId" = ${tenantId} AND "unitId" = ${unitId} ORDER BY "id"`;
  return {
    basketId: b.id,
    status: b.status,
    channel: b.channel,
    unitId,
    holds: holds.map((h) => ({ id: h.id, departureId: h.departureId, qty: Number(h.qtyPublic) + Number(h.qtyAllot), status: h.status, expiresAt: new Date(h.expiresAt).toISOString() })),
    bookingIds: bookings.map((x) => x.id),
  };
}

/** การจองจาก sha256(token การจอง) ของร้านนี้ (หน่วย TRIPS ที่ resolve แล้ว) + เวลาถือที่ยัง ACTIVE + จำนวนผู้เดินทางที่มีชื่อ/เซ็นแล้ว — ไม่พบ ⇒ null
 *  TRIPS S1.2a2a ▸ 🔴 ก้อนนี้ข้ามไป platform (หน้าลูกค้า): ทุนผู้ให้บริการ (`supplier` + `lines[].costSatang`) ตัดตั้งแต่ SQL · แถวไม่มี `supplier` = นิพจน์เดิม ไบต์เท่าเดิม ◂ */
export async function findBookReservation(ref: { tenantId: string; unitIds: string[] }, tokenHash: string): Promise<BookReservationRow | null> {
  if (!/^[0-9a-f]{64}$/.test(tokenHash) || !ref.unitIds.length) return null;
  const { tenantId } = ref;
  const db = dbOf(tenantId, ref.unitIds[0] ?? "");
  const rows = await db.$queryRaw<{ id: string; unitId: string; code: string; status: string; departureId: string; paidSatang: number; collectMode: string; policySnapshot: unknown }[]>`
    SELECT "id", "unitId", "code", "status", "departureId", "paidSatang", "collectMode",
      CASE WHEN "policySnapshot"->'supplier' IS NULL THEN "policySnapshot" - 'booker'
        ELSE jsonb_set("policySnapshot" - 'booker' - 'supplier', '{lines}', COALESCE((
          SELECT jsonb_agg(CASE WHEN jsonb_typeof(x.l) = 'object' THEN x.l - 'costSatang' ELSE x.l END ORDER BY x.n)
          FROM jsonb_array_elements(CASE WHEN jsonb_typeof("policySnapshot"->'lines') = 'array' THEN "policySnapshot"->'lines' ELSE '[]'::jsonb END) WITH ORDINALITY AS x(l, n)), '[]'::jsonb))
      END AS "policySnapshot"
    FROM "TripBooking"
    WHERE "publicTokenHash" = ${tokenHash} AND "tenantId" = ${tenantId} AND "unitId" = ANY(${ref.unitIds}::text[]) LIMIT 1`;
  const b = rows[0];
  if (!b) return null;
  const [holds, pax] = await Promise.all([
    db.$queryRaw<{ expiresAt: Date }[]>`
      SELECT "expiresAt" FROM "TripHold" WHERE "bookingId" = ${b.id} AND "tenantId" = ${tenantId} AND "unitId" = ${b.unitId} AND "status" = 'ACTIVE' ORDER BY "expiresAt" ASC`,
    db.$queryRaw<{ named: number; signed: number }[]>`
      SELECT count(*) FILTER (WHERE btrim("fullName") <> '')::int AS "named", count(*) FILTER (WHERE "waiverSignedAt" IS NOT NULL)::int AS "signed"
      FROM "TripPassenger" WHERE "bookingId" = ${b.id} AND "tenantId" = ${tenantId} AND "unitId" = ${b.unitId}`,
  ]);
  const exp = holds[0]?.expiresAt;
  const last = b.status === "EXPIRED" ? (await db.$queryRaw<{ last: Date | null }[]>`
    SELECT max("expiresAt") AS "last" FROM "TripHold" WHERE "bookingId" = ${b.id} AND "tenantId" = ${tenantId} AND "unitId" = ${b.unitId}`)[0]?.last : null;
  return {
    bookingId: b.id,
    unitId: b.unitId,
    code: b.code,
    status: b.status,
    departureId: b.departureId,
    paidSatang: Number(b.paidSatang),
    collectMode: String(b.collectMode),
    policySnapshot: b.policySnapshot,
    holdExpiresAt: exp ? new Date(exp).toISOString() : null,
    heldUntil: last ? new Date(last).toISOString() : null,
    named: Number(pax[0]?.named ?? 0),
    waiversSigned: Number(pax[0]?.signed ?? 0),
  };
}

// TRIPS W1.3 ▸ ข้อเท็จจริงของก้อน "จัดการการจอง" (ใบสั่ง W1.3 §3.2 §4 · อ่านอย่างเดียว) — ผู้เรียก (platform/trips-self · trips-book) ใช้ตัดสิน
//   ไม่ออก VM: เบอร์ผู้จอง (phoneNorm) ใช้เทียบในเซิร์ฟเวอร์เท่านั้น · ข้อมูลผู้จองถูกลบ (piiPurgedAt) ⇒ ไม่มีเบอร์ · คำขอคืนเงิน = แถวล่าสุดที่ไม่ถูกถอน (P3 · K8) ◂
export type BookSelfFacts = {
  channel: string;
  collectMode: string;
  agentAccountId: string | null;
  version: number;
  bookerPhoneNorm: string | null;
  refund: { status: string; amountSatang: number; by: string } | null;
  /** ยกเลิกแล้วโดยเส้นลูกค้า (audit trips.booking.cancel ของ trips.public.self · V2) */
  cancelledBySelf: boolean;
};
export async function findBookSelfFacts(ref: { tenantId: string; unitId: string }, bookingId: string): Promise<BookSelfFacts | null> {
  if (!isId(bookingId) || !isId(ref.unitId)) return null;
  const { tenantId, unitId } = ref;
  const db = dbOf(tenantId, unitId);
  const rows = await db.$queryRaw<{ channel: string; collectMode: string; agentAccountId: string | null; version: number; purged: boolean; phoneNorm: string | null; self: boolean }[]>`
    SELECT b."channel", b."collectMode", b."agentAccountId", b."version", (b."piiPurgedAt" IS NOT NULL) AS "purged", p."phoneNorm",
      b."policySnapshot"->'booker' AS "typed",
      (b."status" = 'CANCELLED' AND EXISTS (SELECT 1 FROM "AuditLog" a WHERE a."tenantId" = b."tenantId" AND a."createdAt" >= b."createdAt" - interval '1 day' AND a."targetId" = b."id" AND a."action" = 'trips.booking.cancel' AND a."actorId" = 'trips.public.self')) AS "self"
    FROM "TripBooking" b LEFT JOIN "Party" p ON p."id" = b."bookerPartyId" AND p."tenantId" = b."tenantId"
    WHERE b."id" = ${bookingId} AND b."tenantId" = ${tenantId} AND b."unitId" = ${unitId} LIMIT 1`;
  const b = rows[0];
  if (!b) return null;
  const rq = await db.$queryRaw<{ status: string; amountSatang: number; by: string }[]>`
    SELECT "status", "amountSatang", "by" FROM "TripRefundRequest" WHERE "bookingId" = ${bookingId} AND "tenantId" = ${tenantId} AND "unitId" = ${unitId} AND "status" <> 'WITHDRAWN'
    ORDER BY "createdAt" DESC, "id" DESC LIMIT 1`;
  const r = rq[0];
  const typed = typedBookerOf((b as Record<string, unknown>).typed), typedPhone = normalizePartyPhone(typed?.phone);
  return {
    channel: String(b.channel),
    collectMode: String(b.collectMode),
    agentAccountId: b.agentAccountId ?? null,
    version: Number(b.version),
    // TRIPS W1.2b ▸ ถูกลบ ⇒ null ก่อนทุกอย่าง · มีคีย์ booker ⇒ เบอร์ที่พิมพ์ที่ใช้ได้ (เลขสำคัญ ≥ 8) เท่านั้น ไม่งั้น null (ป้ายลบด้วย) ·
    //   ไม่มีคีย์ ⇒ เบอร์ของ Party แบบเดิม (ใบสั่ง W1.2b §3.4 · มติ E2 E7 E9 แทน C-3) ◂
    bookerPhoneNorm: b.purged ? null : typed ? (bookerPhoneKey(typedPhone) ? typedPhone : null) : typeof b.phoneNorm !== "string" || !b.phoneNorm ? null : b.phoneNorm,
    refund: r ? { status: String(r.status), amountSatang: Number(r.amountSatang), by: String(r.by) } : null,
    cancelledBySelf: b.self === true,
  };
}
/** ผลเดิมของคีย์ฟอร์มลูกค้า (K5 · คีย์อย่างเดียว): คำขอคืนเงินของคีย์ หรือแถว audit ยกเลิกที่จด idemKeyHash (ช่วงเผื่อ 24 ชม. ก่อนเวลาสร้างการจอง แบบ T0.6 F1) — ไม่เคยทำ ⇒ null */
export async function findSelfReplay(ref: { tenantId: string; unitId: string }, b: { id: string; createdAt: Date }, key: string, keyHash: string): Promise<{ request: { id: string; status: string; amountSatang: number; keptSatang: number; step: { daysBefore: number; refundBp: number } | null } | null } | null> {
  const db = dbOf(ref.tenantId, ref.unitId);
  const rq = (await db.$queryRaw<{ id: string; status: string; amountSatang: number; computed: unknown }[]>`
    SELECT "id", "status", "amountSatang", "computed" FROM "TripRefundRequest" WHERE "tenantId" = ${ref.tenantId} AND "idempotencyKey" = ${key} AND "bookingId" = ${b.id}`)[0];
  if (rq) {
    const cp = isRec(rq.computed) ? rq.computed : {};
    const step = isRec(cp.step) ? { daysBefore: Number(cp.step.daysBefore), refundBp: Number(cp.step.refundBp) } : null;
    return { request: { id: rq.id, status: rq.status, amountSatang: Number(rq.amountSatang), keptSatang: Number(cp.keptSatang ?? 0), step } };
  }
  const since = new Date(new Date(b.createdAt).getTime() - 86_400_000).toISOString();
  const a = await db.$queryRaw<{ x: number }[]>`
    SELECT 1 AS "x" FROM "AuditLog" WHERE "tenantId" = ${ref.tenantId} AND "createdAt" >= ${since}::timestamp AND "targetId" = ${b.id} AND "action" = 'trips.booking.cancel' AND "after"->>'idemKeyHash' = ${keyHash} LIMIT 1`;
  return a.length ? { request: null } : null;
}

// TRIPS W1.4a ▸ "ทริปอื่นวันเดียวกัน" (ใบสั่ง W1.4 §4.1 · มติ C-5 D3): สินค้าทัวร์อื่นที่มองเห็นของหน่วยเดียวกัน (ACTIVE + TOUR) ที่มีรอบวันนั้น (ไม่ยกเลิก)
//   ที่ว่างแบบหยาบพอ (ความจุ − ขาย − ถือ − กัน ≥ need) · `take` สินค้าแรกเรียง slug แล้วเรียงเวลาออกรอบแรกที่ผ่าน · ที่ว่างจริงผู้เรียกอ่านด้วย listAvailability · คิวรีเดียว อ่านอย่างเดียว ◂
export async function loadSameDayProducts(ref: { tenantId: string; unitId: string }, q: { date: string; excludeProductId: string; need: number; locale: string; take: number }): Promise<{ productId: string; slug: string; title: BookText }[]> {
  const { tenantId, unitId } = ref;
  const take = Number.isInteger(q.take) && q.take > 0 ? q.take : 1;
  const need = Number.isInteger(q.need) && q.need > 0 ? q.need : 1;
  const rows = await dbOf(tenantId, unitId).$queryRaw<{ id: string; slug: string; title: unknown }[]>`
    SELECT x."id", x."slug", x."title" FROM (
      SELECT p."id", p."slug", p."title", min(d."startsAt") AS "firstAt"
      FROM "TripProduct" p JOIN "TripDeparture" d ON d."productId" = p."id" AND d."tenantId" = p."tenantId" AND d."unitId" = p."unitId"
        AND d."localDate" = ${q.date}::date AND d."status" <> 'CANCELLED' AND d."capacity" - d."sold" - d."held" - d."reserved" >= ${need}
      WHERE EXISTS (SELECT 1 FROM "TripPrice" pr WHERE pr."productId" = p."id" AND pr."tenantId" = p."tenantId" AND pr."unitId" = p."unitId") AND p."tenantId" = ${tenantId} AND p."unitId" = ${unitId} AND p."id" <> ${q.excludeProductId} AND p."status" = 'ACTIVE' AND p."productType" = 'TOUR'
      GROUP BY p."id", p."slug", p."title" ORDER BY p."slug" ASC LIMIT ${take}) x
    ORDER BY x."firstAt" ASC, x."slug" ASC`;
  return rows.map((r) => ({ productId: r.id, slug: r.slug, title: textOf(r.title, q.locale) }));
}

// TRIPS T1.6b ▸ หน้าลูกค้าของการจองบนรอบที่ร้านยกเลิก (ใบสั่ง T1.6b §5.2 · J6 · อ่านอย่างเดียว · คิวรีเดียว)
//   ตัดสินจากรอบปัจจุบันของการจองเท่านั้น (ผู้เรียกส่ง departureId ของการจอง) ⇒ การจองที่ย้ายแล้วไม่มีแถวผลบนรอบปลายทาง ⇒ null (A7)
//   ไม่ออก id คำขอ · เหตุที่ร้านพิมพ์ · ชื่อพนักงาน · ข้อมูลบุคคล — ตัวคิดสถานะคือ bookDepCancelOf (platform/trips-book-core) ◂
export type BookDepCancelRow = {
  kind: string; decideBy: Date | null; options: unknown; choice: string; request: { status: string; amountSatang: number } | null; agent: boolean;
  paidSatang: number; refundedSatang: number;
};
export async function findBookDepCancel(ref: { tenantId: string; unitId: string }, bookingId: string, departureId: string): Promise<BookDepCancelRow | null> {
  if (!isId(bookingId) || !isId(departureId) || !isId(ref.unitId)) return null;
  const { tenantId, unitId } = ref;
  const rows = await dbOf(tenantId, unitId).$queryRaw<{ kind: string; decideBy: Date | null; options: unknown; choice: string; rs: string | null; ra: number | null; agent: boolean; paid: number; refunded: number }[]>`
    SELECT d."cancelKind" AS "kind", d."cancelDecideBy" AS "decideBy", d."cancelOptions" AS "options", o."choice", r."status" AS "rs", r."amountSatang" AS "ra",
      (starts_with(b."channel", 'AGENT_') OR b."collectMode" = 'AGENT' OR b."agentAccountId" IS NOT NULL) AS "agent", b."paidSatang" AS "paid", b."refundedSatang" AS "refunded"
    FROM "TripDeparture" d
      JOIN "TripDepartureCancelOutcome" o ON o."departureId" = d."id" AND o."tenantId" = d."tenantId" AND o."bookingId" = ${bookingId}
      JOIN "TripBooking" b ON b."id" = o."bookingId" AND b."tenantId" = o."tenantId" AND b."departureId" = d."id"
      LEFT JOIN "TripRefundRequest" r ON r."id" = o."refundRequestId" AND r."tenantId" = o."tenantId" AND r."bookingId" = o."bookingId"
    WHERE d."id" = ${departureId} AND d."tenantId" = ${tenantId} AND d."unitId" = ${unitId} AND d."cancelKind" IS NOT NULL LIMIT 1`;
  const x = rows[0];
  if (!x) return null;
  return {
    kind: String(x.kind), decideBy: x.decideBy ? new Date(x.decideBy) : null, options: x.options, choice: String(x.choice), agent: x.agent === true,
    request: x.rs === null ? null : { status: String(x.rs), amountSatang: Number(x.ra) },
    paidSatang: Number(x.paid), refundedSatang: Number(x.refunded),
  };
}

// ═══════════════ TRIPS L1.5a1b ▸ หน้าจองลูกค้าเรือ (ใบ L1.5-current.md ข้อ 1 · 5 · 8 · อ่านอย่างเดียว · คืน id ให้ platform เท่านั้น) ◂ ═══════════════
const SLUG_MAX_LA = 120;
/**
 * สินค้าเรือที่หน้าสาธารณะมองเห็น (ทางแยกจาก findPublicProduct ซึ่งเป็นทัวร์เท่านั้น · ห้ามขยายตัวนั้น):
 * ACTIVE + LIVEABOARD + ผูกเรือ + THB + หน่วยของร้าน + มีรอบที่มีผังอย่างน้อย 1 — ไม่ใช่ ⇒ null (สาเหตุเดียวทุกกรณี) · คำสั่งเดียว
 */
export async function findPublicLiveaboard(ref: { tenantId: string; unitIds: string[] }, productSlug: unknown): Promise<{ productId: string; unitId: string } | null> {
  if (!isRec(ref) || !isId(ref.tenantId) || !Array.isArray(ref.unitIds) || !ref.unitIds.length || !ref.unitIds.every(isId)) return null;
  if (typeof productSlug !== "string" || productSlug.length === 0 || productSlug.length > SLUG_MAX_LA || productSlug.includes("\u0000")) return null;
  const rows = await dbOf(ref.tenantId, ref.unitIds[0] ?? "").$queryRaw<{ id: string; unitId: string }[]>`
    SELECT p."id", p."unitId" FROM "TripProduct" p
    WHERE p."tenantId" = ${ref.tenantId} AND p."slug" = ${productSlug} AND p."unitId" = ANY(${ref.unitIds}::text[])
      AND p."status" = 'ACTIVE' AND p."productType" = 'LIVEABOARD' AND p."vesselId" IS NOT NULL AND p."currency" = 'THB'
      AND EXISTS (SELECT 1 FROM "TripDeparture" d WHERE d."productId" = p."id" AND d."tenantId" = p."tenantId" AND d."unitId" = p."unitId" AND d."deckPlanVersionId" IS NOT NULL)
    LIMIT 1`;
  const r = rows[0];
  return r ? { productId: r.id, unitId: r.unitId } : null;
}
/**
 * เคบินของผังที่รอบชี้ (TripUnit ของรอบ) — main = จำนวนเตียงหลัก (ไม่ใช่ EXTRA · รวมเตียงที่ร้านปิด) · closed = มีเตียงหลักที่ร้านปิดขาย · คำสั่งเดียว
 * TRIPS L1.5a2 ▸ + code · ดาดฟ้า · ชื่อประเภท (ตามภาษา) · busy = มีเตียงหลักที่ขายได้ซึ่งไม่ FREE (ถือ/ขาย/กัน) ยกเว้นเตียงของ hold ใน `mine`
 *   (hold ของตะกร้า nonce เดิม · ฟอร์มส่งซ้ำ) · เรียงดาดฟ้า → เคบิน (ลำดับผัง) · ผู้เรียกรวม closed/busy เป็นสถานะเดียวให้ลูกค้า (Q2) ◂
 */
export type BookCabinRow = { cabinId: string; cabinTypeId: string; main: number; closed: boolean; busy: boolean; code: string; deck: BookText; typeName: BookText };
export async function loadBookCabins(ref: { tenantId: string; unitId: string }, departureId: string, opts?: { mine?: readonly string[]; locale?: string }): Promise<BookCabinRow[]> {
  if (!isId(departureId) || !isId(ref.unitId)) return [];
  const { tenantId, unitId } = ref;
  const mine = (opts?.mine ?? []).filter(isId);
  const locale = opts?.locale === "en" ? "en" : "th";
  const rows = await dbOf(tenantId, unitId).$queryRaw<{ id: string; t: string; main: number; closed: boolean; busy: boolean; code: string; deck: unknown; tn: unknown }[]>`
    SELECT c."id", c."cabinTypeId" AS "t", count(*) FILTER (WHERE b."bedKind" <> 'EXTRA')::int AS "main", coalesce(bool_or(b."bedKind" <> 'EXTRA' AND NOT b."sellable"), false) AS "closed",
      coalesce(bool_or(b."bedKind" <> 'EXTRA' AND b."sellable" AND u."status" <> 'FREE' AND (u."holdId" IS NULL OR NOT (u."holdId" = ANY(${mine}::text[])))), false) AS "busy",
      c."code", dk."name" AS "deck", ct."name" AS "tn"
    FROM "TripDeparture" d
      JOIN "TripUnit" u ON u."departureId" = d."id" AND u."tenantId" = d."tenantId" AND u."unitId" = d."unitId"
      JOIN "VesselBerth" b ON b."id" = u."berthId" AND b."tenantId" = u."tenantId" AND b."versionId" = d."deckPlanVersionId"
      JOIN "VesselCabin" c ON c."id" = b."cabinId" AND c."tenantId" = b."tenantId" AND c."versionId" = d."deckPlanVersionId"
      JOIN "VesselDeck" dk ON dk."id" = c."deckId" AND dk."tenantId" = c."tenantId"
      LEFT JOIN "VesselCabinType" ct ON ct."id" = c."cabinTypeId" AND ct."tenantId" = c."tenantId"
    WHERE d."id" = ${departureId} AND d."tenantId" = ${tenantId} AND d."unitId" = ${unitId} AND d."deckPlanVersionId" IS NOT NULL
    GROUP BY c."id", c."cabinTypeId", c."code", c."sortOrder", dk."id", dk."name", dk."sortOrder", ct."name" ORDER BY dk."sortOrder", dk."id", c."sortOrder", c."id"`;
  return rows.map((r) => ({ cabinId: r.id, cabinTypeId: r.t, main: Number(r.main), closed: r.closed === true, busy: r.busy === true, code: String(r.code), deck: textOf(r.deck, locale), typeName: textOf(r.tn, locale) }));
}
/** เคบินที่การจองถือ (ลิงก์ถือใหม่ของการจองที่หมดเวลา) — TRIPS L1.5a2 ▸ m-3: hold ล่าสุดของการจองอย่างเดียว (createdAt · id) ◂ · คำสั่งเดียว */
export async function loadBookingCabinIds(ref: { tenantId: string; unitId: string }, bookingId: string): Promise<string[]> {
  if (!isId(bookingId) || !isId(ref.unitId)) return [];
  const { tenantId, unitId } = ref;
  const rows = await dbOf(tenantId, unitId).$queryRaw<{ id: string }[]>`
    SELECT DISTINCT u."cabinId" AS "id" FROM (
      SELECT h."unitIds", h."departureId", h."tenantId" FROM "TripHold" h
      WHERE h."bookingId" = ${bookingId} AND h."tenantId" = ${tenantId} AND h."unitId" = ${unitId} ORDER BY h."createdAt" DESC, h."id" DESC LIMIT 1) h
      JOIN "TripUnit" u ON u."id" = ANY(h."unitIds") AND u."tenantId" = h."tenantId" AND u."departureId" = h."departureId"
    WHERE u."cabinId" IS NOT NULL ORDER BY 1`;
  return rows.map((r) => r.id);
}

/**
 * TRIPS L1.5a2 ▸ รอบของสินค้าเรือในช่วงวัน (หน้าเรือ: รายการรอบของเดือน) = loadBookDay หลายวัน เฉพาะรอบที่มีผัง · listAvailability ตัวกรองสาธารณะเดิม
 * + รอบ/ตัวเลือก + จำนวนเคบินว่าง (`freeCabins`) ของทุกรอบในคำสั่งเดียว — นิยามเดียวกับสถานะ FREE ของผัง (loadBookCabins: มีเตียงหลัก · ทุกเตียงหลักขายได้และ FREE)
 * ⇒ "เต็ม" ของรอบตัดสินจากเคบิน ไม่ใช่ publicLeft (นับเตียง · แยกร้านปิดบางเตียงกับมีคนถือได้ · Q2) ◂
 */
export type BookBerthDepRow = BookDaySlot & { localDate: string; endDate: string; freeCabins: number };
export async function loadBookBerthRange(ref: { tenantId: string; unitId: string; productId: string; tz: string }, from: string, to: string, opts: { now: Date; locale: "th" | "en" }): Promise<BookBerthDepRow[] | null> {
  const { tenantId, unitId, productId } = ref;
  const tz = normalizeTimezone(ref.tz);
  const ctx: SellCtx = { tenantId, unitId, channel: "WEB", actor: { kind: "PUBLIC", clientKey: "book-view" }, now: opts.now, locale: opts.locale };
  const av = await listAvailability(ctx, { productId, from, to });
  if (!av.ok) return null;
  const rows = [...av.value].sort((a, b) => (a.startsAt < b.startsAt ? -1 : a.startsAt > b.startsAt ? 1 : a.slotId < b.slotId ? -1 : 1));
  if (!rows.length) return [];
  const db = dbOf(tenantId, unitId);
  const depIds = rows.map((r) => r.slotId);
  const [deps, options, free] = await Promise.all([
    db.tripDeparture.findMany({ where: { tenantId, unitId, productId, id: { in: depIds }, deckPlanVersionId: { not: null } }, select: { id: true, optionId: true, localDate: true, startsAt: true, endsAt: true } }),
    db.tripOption.findMany({ where: { tenantId, unitId, productId }, select: { id: true, name: true } }),
    freeCabinsOf(ref, depIds),
  ]);
  const byId = new Map(deps.map((d) => [d.id, d]));
  const optById = new Map(options.map((o) => [o.id, o]));
  const out: BookBerthDepRow[] = [];
  for (const r of rows) {
    const d = byId.get(r.slotId);
    if (!d) continue;
    out.push({
      departureId: d.id,
      optionId: d.optionId,
      optionName: textOf(d.optionId ? optById.get(d.optionId)?.name : null, opts.locale),
      startsAt: d.startsAt.toISOString(),
      startTime: local(tz, d.startsAt),
      timeText: timeTextOf(tz, d.startsAt, d.endsAt),
      status: r.status,
      publicLeft: Number.isInteger(r.publicLeft) && r.publicLeft > 0 ? r.publicLeft : 0,
      saleBlock: r.saleBlock,
      localDate: ymdOf(d.localDate),
      endDate: utcToLocal(tz, d.endsAt).ymd,
      freeCabins: free.get(d.id) ?? 0,
    });
  }
  return out;
}
/**
 * TRIPS L1.5b2 ▸ เดือนแรกหลัง `after` (YYYY-MM-DD) ที่มีรอบเรือซึ่งยังขายหน้าเว็บได้ ⇒ "YYYY-MM" · ไม่มี ⇒ null · คำสั่งเดียว
 * ข้าม: ไม่มีผัง · ไม่ใช่ OPEN/GUARANTEED · ตัวเลือกปิด · เลย cutoffAt (ช่องทางที่ปิดช้าสุด) · หยุดขายช่องทาง WEB (stopSellBlocks ตัวเดียวกับด่านขาย)
 * เวลาปิดรับเฉพาะช่องทาง WEB (ค่าตั้งต่อรอบ) ไม่ตรวจที่นี่ (ต้องอ่านค่าตั้งเพิ่ม) — ที่ว่าง/ปิดรับจริงตัดสินที่ loadBookBerthRange ◂
 */
export async function findFirstBerthMonth(ref: { tenantId: string; unitId: string; productId: string }, after: string, now: Date): Promise<string | null> {
  const { tenantId, unitId, productId } = ref;
  const rows = await dbOf(tenantId, unitId).$queryRaw<{ m: string; stopSell: unknown }[]>`
    SELECT to_char(d."localDate", 'YYYY-MM') AS "m", d."stopSell" FROM "TripDeparture" d LEFT JOIN "TripOption" o ON o."id" = d."optionId" AND o."tenantId" = d."tenantId"
    WHERE d."productId" = ${productId} AND d."tenantId" = ${tenantId} AND d."unitId" = ${unitId} AND d."deckPlanVersionId" IS NOT NULL
      AND d."status" IN ('OPEN', 'GUARANTEED') AND (d."optionId" IS NULL OR o."active") AND d."localDate" > ${after}::date AND (d."cutoffAt" IS NULL OR d."cutoffAt" > ${now})
    ORDER BY d."localDate", d."id" LIMIT ${FIRST_MONTH_SCAN}`;
  return rows.find((r) => !stopSellBlocks(r.stopSell, "WEB", null, now))?.m ?? null;
}
/** เพดานรอบที่ไล่หาเดือนแรก (มากกว่ารอบเรือหนึ่งปีของสินค้าเดียว) */
const FIRST_MONTH_SCAN = 400;

/**
 * TRIPS L1.5a2 ▸ ก้อนเรือของหน้าการจอง (ใบ L1.5 §2.6) — คำสั่งเดียว:
 * cabins = เคบินของ hold ล่าสุดของการจอง (กติกาเดียวกับ loadBookingCabinIds · m-3) เรียงดาดฟ้า → เคบิน · dues = งวดของการจอง (TripPaymentDue · ไม่รวม CANCELLED · เรียง seq)
 * · linked = มีผู้ติดต่อแชตที่ผูกกับการจองแล้ว (ChatLinkCode TRIP_BOOKING ใช้แล้ว = ทางเดียวที่ข้อความเตือนงวดของการจอง WEB ถึงลูกค้า · notify.ts pickRecipient)
 */
export type BookResLaRow = {
  cabins: { code: string; deck: BookText; typeName: BookText }[];
  dues: { kind: string; amountSatang: number; paidSatang: number; status: string; dueAt: Date }[];
  linked: boolean;
};
export async function loadBookReservationLa(ref: { tenantId: string; unitId: string }, bookingId: string, locale: string): Promise<BookResLaRow> {
  if (!isId(bookingId) || !isId(ref.unitId)) return { cabins: [], dues: [], linked: false };
  const { tenantId, unitId } = ref;
  const rows = await dbOf(tenantId, unitId).$queryRaw<{ cabins: unknown; dues: unknown; linked: boolean }[]>`
    SELECT
      (SELECT coalesce(json_agg(json_build_object('code', c."code", 'deck', dk."name", 'tn', ct."name") ORDER BY dk."sortOrder", dk."id", c."sortOrder", c."id"), '[]'::json)
        FROM (SELECT DISTINCT u."cabinId" FROM (
            SELECT h."unitIds", h."departureId" FROM "TripHold" h
            WHERE h."bookingId" = ${bookingId} AND h."tenantId" = ${tenantId} AND h."unitId" = ${unitId} ORDER BY h."createdAt" DESC, h."id" DESC LIMIT 1) h
          JOIN "TripUnit" u ON u."id" = ANY(h."unitIds") AND u."tenantId" = ${tenantId} AND u."departureId" = h."departureId"
          WHERE u."cabinId" IS NOT NULL) x
        JOIN "VesselCabin" c ON c."id" = x."cabinId" AND c."tenantId" = ${tenantId}
        JOIN "VesselDeck" dk ON dk."id" = c."deckId" AND dk."tenantId" = c."tenantId"
        LEFT JOIN "VesselCabinType" ct ON ct."id" = c."cabinTypeId" AND ct."tenantId" = c."tenantId") AS "cabins",
      (SELECT coalesce(json_agg(json_build_object('kind', p."kind", 'amount', p."amountSatang", 'paid', p."paidSatang", 'status', p."status", 'at', (extract(epoch FROM p."dueAt") * 1000)::bigint) ORDER BY p."seq"), '[]'::json)
        FROM "TripPaymentDue" p WHERE p."bookingId" = ${bookingId} AND p."tenantId" = ${tenantId} AND p."unitId" = ${unitId} AND p."status" <> 'CANCELLED') AS "dues",
      EXISTS (SELECT 1 FROM "ChatLinkCode" l WHERE l."tenantId" = ${tenantId} AND l."purpose" = 'TRIP_BOOKING' AND l."refId" = ${bookingId} AND l."usedAt" IS NOT NULL AND l."usedByChatContactId" IS NOT NULL) AS "linked"`;
  const r = rows[0];
  const arr = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v.filter((x): x is Record<string, unknown> => !!x && typeof x === "object") : []);
  return {
    cabins: arr(r?.cabins).map((c) => ({ code: String(c.code ?? ""), deck: textOf(c.deck, locale), typeName: textOf(c.tn, locale) })),
    dues: arr(r?.dues).map((d) => ({ kind: String(d.kind ?? ""), amountSatang: Number(d.amount), paidSatang: Number(d.paid), status: String(d.status ?? ""), dueAt: new Date(Number(d.at)) })),
    linked: r?.linked === true,
  };
}
