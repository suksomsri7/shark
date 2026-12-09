// ─────────────────────────────────────────────────────────────
// trips/agency-link.ts — การจองผ่านลิงก์ขายของเอเจนซี่ฝั่ง trips · RUN TRIPS A1.8a (ใบสั่ง ledger/trips-briefs/A1.8.md §3.3 §3.4 §3.8 + มติผู้คุม รอบ 1–2 · OE-6 OE-8 OE-10 OE-11 OE-12)
// attribution ของตะกร้า (เขียนตอนถือ · อ่านตอนยืนยัน) · ลิงก์ "ใช้ได้" ตอนเตรียม/ใต้ล็อก (FOR SHARE · ล็อกสุดท้าย) · INSERT AgentCommission PAYOUT PENDING
//   · attributedAgentOf (ตัวอ่านเดียวของ "เอเจนซี่ของการจองนี้" · m-6) · ผลของลิงก์ (ถึงกำหนด/รอเดินทาง ตาม travelDate) + CSV
// 🔴 ไม่ import โมดูล agency (trips ไม่ import agency · F2) — อ่านแถว AgentLink/AgentAccount ตรงด้วย tenantId ของร้านเสมอ
// 🔴 ไม่เขียนสมุดเอเจนซี่ (CC §G.0 · มติ "PAYOUT ไม่ลงสมุด") · ไม่เขียน VOID · ไม่แตะทางเงิน/คืนเงินของร้าน
// ─────────────────────────────────────────────────────────────
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { tenantDb } from "@/lib/core/db";
import { evaluate, type MembershipCtx } from "@/lib/core/rbac";
import type { SellResult } from "@/lib/core/sellable";
import {
  agentLinkUsable,
  effectiveLinkCommission,
  isLinkLiveStatus,
  linkResultRowShown,
  linkCommissionBucket,
  linkCommissionRowOf,
  linkResultsCsv,
  type AgentLinkFacts,
  type LinkCommissionIn,
  type LinkResultCsvRow,
} from "./agency-link-core";
import type { Tx } from "./capacity";

const isRec = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const ID_RE = /^[A-Za-z0-9_-]{1,128}$/;
type Db = Pick<Tx, "$queryRaw">;
const dbOf = (tenantId: string): Db => tenantDb({ tenantId }) as unknown as Db;

// ═══════════════ attribution ของตะกร้า (OE-11) ═══════════════
export type BasketAttribution = { v: 1; linkId?: string; agentAccountId?: string; staffUserId?: string; boundAt: string };
/** แถว SellBasket.attribution ⇒ รูปที่ตรวจแล้ว (ผิดรูป/ไม่มี ⇒ null) */
export function basketAttributionShape(v: unknown): BasketAttribution | null {
  if (!isRec(v) || v.v !== 1 || typeof v.boundAt !== "string") return null;
  const out: BasketAttribution = { v: 1, boundAt: v.boundAt };
  if (typeof v.linkId === "string" && ID_RE.test(v.linkId) && typeof v.agentAccountId === "string" && ID_RE.test(v.agentAccountId)) {
    out.linkId = v.linkId;
    out.agentAccountId = v.agentAccountId;
  }
  if (typeof v.staffUserId === "string" && ID_RE.test(v.staffUserId)) out.staffUserId = v.staffUserId;
  return out;
}
/** attribution ของตะกร้า (ฝั่งเซิร์ฟเวอร์ · ตัวเดียวที่หน้ายืนยัน/ยืนยันเชื่อ) */
export async function basketAttributionOf(tenantId: string, basketId: string, db: Db = dbOf(tenantId)): Promise<BasketAttribution | null> {
  const rows = await db.$queryRaw<{ attribution: unknown }[]>`SELECT "attribution" FROM "SellBasket" WHERE "id" = ${basketId} AND "tenantId" = ${tenantId}`;
  return basketAttributionShape(rows[0]?.attribution ?? null);
}

/**
 * attribution ที่เขียนลงตะกร้าตอนถือ (ผู้กระทำ PUBLIC): linkId ของลิงก์ที่คิดราคาได้จริง (ผู้เรียกส่งเฉพาะเมื่อใบเสนอราคามีชั้นเอเจนซี่ · OE-13) + เอเจนซี่ของลิงก์
 * · staffUserId = ผู้ใช้ที่ยังเป็นสมาชิก (ตอบรับแล้ว) ของร้าน (?s · ไม่มีเงิน) · ไม่มีอะไรผูก ⇒ null
 */
export async function holdAttributionOf(a: { tenantId: string; linkId: string | null; staffUserId: string | null; now: Date }, db: Db = dbOf(a.tenantId)): Promise<BasketAttribution | null> {
  const out: BasketAttribution = { v: 1, boundAt: a.now.toISOString() };
  if (a.linkId && ID_RE.test(a.linkId)) {
    const l = await db.$queryRaw<{ agentAccountId: string }[]>`SELECT "agentAccountId" FROM "AgentLink" WHERE "id" = ${a.linkId} AND "tenantId" = ${a.tenantId}`;
    if (l[0]) {
      out.linkId = a.linkId;
      out.agentAccountId = l[0].agentAccountId;
    }
  }
  if (a.staffUserId && ID_RE.test(a.staffUserId)) {
    const m = await db.$queryRaw<{ x: number }[]>`SELECT 1 AS "x" FROM "Membership" WHERE "tenantId" = ${a.tenantId} AND "userId" = ${a.staffUserId} AND "acceptedAt" IS NOT NULL`;
    if (m.length) out.staffUserId = a.staffUserId;
  }
  return out.linkId || out.staffUserId ? out : null;
}

// ═══════════════ ลิงก์ที่ใช้ได้ตอนเตรียม/ยืนยัน (§3.3) ═══════════════
export type UsableLink = { linkId: string; agentAccountId: string; salesUserId: string | null; discountBp: number };
type LinkRow = AgentLinkFacts & { id: string; agentAccountId: string; salesUserId: string | null; discountBp: number | null };
type AccRow = { status: string; unitIds: string[] };
/**
 * ลิงก์ของร้านนี้ "ใช้ได้" กับทุกสินค้าในรายการ ณ now (หน่วยของคำขอ) — ไม่ใช้ได้ ⇒ null
 * lock = true (ในธุรกรรมยืนยัน · หลังแปลงที่นั่ง): AgentLink แล้ว AgentAccount `FOR SHARE` (ล็อกสุดท้าย · ไม่ถือล็อกสมุดเอเจนซี่)
 */
export async function usableLinkOf(db: Db, a: { tenantId: string; unitId: string; linkId: string; productIds: readonly string[]; now: Date; lock?: boolean }): Promise<UsableLink | null> {
  if (!ID_RE.test(a.linkId)) return null;
  const links = a.lock
    ? await db.$queryRaw<LinkRow[]>`
        SELECT "id", "agentAccountId", "salesUserId", "discountBp", "active", "revokedAt", "expiresAt", "unitId", "productKind", "productId" FROM "AgentLink" WHERE "id" = ${a.linkId} AND "tenantId" = ${a.tenantId} FOR SHARE`
    : await db.$queryRaw<LinkRow[]>`
        SELECT "id", "agentAccountId", "salesUserId", "discountBp", "active", "revokedAt", "expiresAt", "unitId", "productKind", "productId" FROM "AgentLink" WHERE "id" = ${a.linkId} AND "tenantId" = ${a.tenantId}`;
  const l = links[0];
  if (!l) return null;
  const accs = a.lock
    ? await db.$queryRaw<AccRow[]>`SELECT "status", "unitIds" FROM "AgentAccount" WHERE "id" = ${l.agentAccountId} AND "tenantId" = ${a.tenantId} FOR SHARE`
    : await db.$queryRaw<AccRow[]>`SELECT "status", "unitIds" FROM "AgentAccount" WHERE "id" = ${l.agentAccountId} AND "tenantId" = ${a.tenantId}`;
  const acc = accs[0] ?? null;
  if (!a.productIds.length) return null;
  for (const productId of a.productIds) if (!agentLinkUsable(l, acc, { unitId: a.unitId, productId, now: a.now })) return null;
  return { linkId: l.id, agentAccountId: l.agentAccountId, salesUserId: l.salesUserId, discountBp: l.discountBp ?? 0 };
}

/**
 * ใต้ล็อกในธุรกรรมยืนยัน (M-1 (3) · M5): ลิงก์ยังใช้ได้ + เอเจนซี่/ส่วนลดของลิงก์ตรงกับที่ snapshot คิดไว้ ⇒ INSERT AgentCommission PAYOUT PENDING
 * (ON CONFLICT ต่อการจอง×เอเจนซี่ DO NOTHING) · ไม่ตรง ⇒ false (ผู้เรียกยกเลิกธุรกรรมด้วย STATE_CONFLICT LINK_INVALID)
 */
export async function bindLinkCommissionInTx(
  t: Tx,
  a: { tenantId: string; unitId: string; bookingId: string; productId: string; now: Date; expect: UsableLink; commission: LinkCommissionIn | null; currency: string },
): Promise<boolean> {
  const cur = await usableLinkOf(t, { tenantId: a.tenantId, unitId: a.unitId, linkId: a.expect.linkId, productIds: [a.productId], now: a.now, lock: true });
  const c = a.commission;
  if (!cur || cur.agentAccountId !== a.expect.agentAccountId || cur.discountBp !== a.expect.discountBp) return false;
  if (!c || c.agentAccountId !== cur.agentAccountId || c.collectMode !== "SHOP_COLLECTS" || a.currency !== "THB") return false;
  const r = linkCommissionRowOf(c);
  const id = `acm_${randomUUID().replace(/-/g, "")}`;
  await t.$executeRaw`
    INSERT INTO "AgentCommission" ("id", "tenantId", "agentAccountId", "bookingKind", "bookingId", "bookingUnitId", "baseSatang", "rateBp", "commissionSatang", "vatSatang", "whtMode", "whtRateBp", "whtSatang", "settleMode", "status", "createdAt", "updatedAt")
    VALUES (${id}, ${a.tenantId}, ${cur.agentAccountId}, 'TRIP', ${a.bookingId}, ${a.unitId}, ${r.baseSatang}, ${r.rateBp}, ${r.commissionSatang}, ${r.vatSatang}, ${r.whtMode}, ${r.whtRateBp}, ${r.whtSatang}, 'PAYOUT', 'PENDING', now(), now())
    ON CONFLICT ("bookingKind", "bookingId", "agentAccountId") DO NOTHING`;
  return true;
}

// ═══════════════ เอเจนซี่ของการจอง (m-6 · OE-10) ═══════════════
/** agentAccountId ?? AgentLink(linkId).agentAccountId ของร้านเดียวกัน — การจองตรง ⇒ null · ตัวอ่านเดียวของ "การจองนี้เป็นของเอเจนซี่ไหน" (ตัวกรอง/รายงานช่องทาง) */
export async function attributedAgentOf(booking: { tenantId: string; agentAccountId: string | null; linkId: string | null }): Promise<string | null> {
  if (!isRec(booking) || typeof booking.tenantId !== "string") return null;
  if (typeof booking.agentAccountId === "string" && booking.agentAccountId) return booking.agentAccountId;
  if (typeof booking.linkId !== "string" || !ID_RE.test(booking.linkId)) return null;
  const rows = await dbOf(booking.tenantId).$queryRaw<{ agentAccountId: string }[]>`SELECT "agentAccountId" FROM "AgentLink" WHERE "id" = ${booking.linkId} AND "tenantId" = ${booking.tenantId}`;
  return rows[0]?.agentAccountId ?? null;
}

/** TRIPS A1.8b รอบแก้ ▸ มติรอบ 6 ข้อ 7 (m-7): attributedAgentOf แบบกลุ่ม — กติกาเดียวกัน (agentAccountId ก่อน · ไม่มี ⇒ บัญชีของลิงก์) · คิวรีเดียว · คืน bookingId → agentAccountId|null ◂ */
export async function attributedAgentsOf(tenantId: string, rows: readonly { id: string; agentAccountId: string | null; linkId: string | null }[]): Promise<Map<string, string | null>> {
  const out = new Map<string, string | null>();
  if (typeof tenantId !== "string" || !ID_RE.test(tenantId)) return out;
  const linkIds = [...new Set(rows.filter((r) => !r.agentAccountId && typeof r.linkId === "string" && ID_RE.test(r.linkId)).map((r) => r.linkId as string))];
  const accOf = new Map(
    linkIds.length ? (await dbOf(tenantId).$queryRaw<{ id: string; agentAccountId: string }[]>`SELECT "id", "agentAccountId" FROM "AgentLink" WHERE "id" = ANY(${linkIds}::text[]) AND "tenantId" = ${tenantId}`).map((r) => [r.id, r.agentAccountId] as const) : [],
  );
  for (const r of rows) out.set(r.id, r.agentAccountId ? r.agentAccountId : r.linkId ? (accOf.get(r.linkId) ?? null) : null);
  return out;
}

// ═══════════════ TRIPS A1.8b ▸ ป้ายเอเจนซี่ของหน้าจองสาธารณะ (มติรอบ 5 · D2 D10) ◂ ═══════════════
/**
 * ชื่อที่หน้าลูกค้าแสดงได้ของลิงก์ (ฝั่งเซิร์ฟเวอร์ · tenantId ของร้านที่ resolve แล้ว): showBrand ปิด ⇒ name = null เสมอ (ไม่อ่านชื่อเลย)
 * ลิงก์ไม่พบ ⇒ null · ไม่มีอัตราคอมฯ/รหัสเอเจนซี่ในผล (หน้าลูกค้าห้ามเผย)
 */
export async function linkBrandOf(tenantId: string, linkId: string | null, db: Db = dbOf(tenantId)): Promise<{ showBrand: boolean; name: string | null } | null> {
  if (typeof tenantId !== "string" || !ID_RE.test(tenantId) || typeof linkId !== "string" || !ID_RE.test(linkId)) return null;
  const rows = await db.$queryRaw<{ showBrand: boolean; name: string | null }[]>`
    SELECT l."showBrand", CASE WHEN l."showBrand" THEN a."legalName" ELSE NULL END AS "name"
    FROM "AgentLink" l JOIN "AgentAccount" a ON a."id" = l."agentAccountId" AND a."tenantId" = l."tenantId"
    WHERE l."id" = ${linkId} AND l."tenantId" = ${tenantId}`;
  const r = rows[0];
  if (!r) return null;
  const name = r.showBrand && typeof r.name === "string" && r.name.trim() ? r.name.trim() : null;
  return { showBrand: r.showBrand === true, name };
}
/** การจองผ่านลิงก์ของหน้า "การจองของฉัน" (D10): ไม่มีลิงก์ ⇒ null · มี ⇒ ชื่อเฉพาะเมื่อ showBrand */
export async function bookingLinkBrandOf(tenantId: string, bookingId: string): Promise<{ name: string | null } | null> {
  if (typeof tenantId !== "string" || !ID_RE.test(tenantId) || typeof bookingId !== "string" || !ID_RE.test(bookingId)) return null;
  const db = dbOf(tenantId);
  const b = await db.$queryRaw<{ linkId: string | null }[]>`SELECT "linkId" FROM "TripBooking" WHERE "id" = ${bookingId} AND "tenantId" = ${tenantId}`;
  const linkId = b[0]?.linkId ?? null;
  if (!linkId) return null;
  const brand = await linkBrandOf(tenantId, linkId, db);
  return { name: brand?.name ?? null };
}

// ═══════════════ ผลของลิงก์ (§3.8 · L5 · R2 · OE-6) ═══════════════
export type LinkResultsCtx = { tenantId: string; actorUserId: string };
export type LinkResultsQuery = { agentAccountId?: string; linkIds?: string[]; from: string; to: string };
export type LinkResultRow = {
  bookingId: string; code: string; linkId: string; travelDate: string; status: string; saleSatang: number; discountSatang: number; effectiveCommissionSatang: number; pax: number;
  /** TRIPS A1.8b ▸ ข้อเท็จจริงของคำอธิบายใต้สถานะ (จอ · ไม่ใช่เงินใหม่): ยอดก่อนเก็บแทน · รับสุทธิส่วนไม่ใช่เก็บแทน (ก่อนหักคืน) · คืนส่วนไม่ใช่เก็บแทน · ช่องของผล ◂ */
  baseSatang: number; receivedNonPtSatang: number; refundedNonPtSatang: number; bucket: "DUE" | "AWAITING" | null;
};
export type LinkResultLink = { linkId: string; code: string; agentAccountId: string; views: number; bookings: number; pax: number; dueSatang: number; awaitingSatang: number; discountGivenSatang: number };
export type LinkResultsValue = { ok: true; links: LinkResultLink[]; rows: LinkResultRow[] };
type Fail = Extract<SellResult<never>, { ok: false }>;
const fail = (code: Fail["code"], reason?: string): Fail => ({ ok: false, code, messageTh: code === "FORBIDDEN" ? "ไม่มีสิทธิ์ดูผลของลิงก์ขาย" : "ข้อมูลยังไม่ครบหรือรูปแบบยังไม่ตรง", retryable: false, ...(reason ? { details: { reason } } : {}) });
const YMD = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((s) => !Number.isNaN(Date.parse(`${s}T00:00:00Z`)) && new Date(`${s}T00:00:00Z`).toISOString().slice(0, 10) === s);
const CTX = z.object({ tenantId: z.string().regex(ID_RE), actorUserId: z.string().regex(ID_RE) });
const QUERY = z
  .object({ agentAccountId: z.string().regex(ID_RE).optional(), linkIds: z.array(z.string().regex(ID_RE)).min(1).max(200).optional(), from: YMD, to: YMD })
  .strict()
  .refine((q) => (q.agentAccountId === undefined) !== (q.linkIds === undefined) && q.from <= q.to);
const num = (v: unknown): number => (typeof v === "bigint" ? Number(v) : typeof v === "number" ? v : typeof v === "string" && /^-?\d+$/.test(v) ? Number(v) : 0);
const ymd = (d: unknown): string => (d instanceof Date ? d.toISOString().slice(0, 10) : String(d).slice(0, 10));

/** ผู้อ่าน: agency.account.view หรือ agency.link.manage · หน่วยที่ผู้ใช้เข้าได้ (OWNER/"*" = ทุกหน่วย) */
async function readerOf(ctx: unknown): Promise<{ tenantId: string; units: string[] | null } | null> {
  const c = CTX.safeParse(ctx);
  if (!c.success) return null;
  const { tenantId, actorUserId } = c.data;
  const mem = await tenantDb({ tenantId }).membership.findFirst({ where: { tenantId, userId: actorUserId, acceptedAt: { not: null } }, select: { role: true, unitAccess: true, permissions: true } });
  if (!mem) return null;
  const m: MembershipCtx = { role: mem.role, unitAccess: Array.isArray(mem.unitAccess) ? mem.unitAccess.filter((x): x is string => typeof x === "string") : [], permissions: isRec(mem.permissions) ? mem.permissions : {} };
  if (!evaluate(m, { module: "agency", action: "agency.account.view" }) && !evaluate(m, { module: "agency", action: "agency.link.manage" })) return null;
  return { tenantId, units: m.role === "OWNER" || m.unitAccess.includes("*") ? null : m.unitAccess };
}

async function loadResults(ctx: unknown, input: unknown): Promise<LinkResultsValue | Fail> {
  const g = await readerOf(ctx);
  if (!g) return fail("FORBIDDEN");
  const p = QUERY.safeParse(input);
  if (!p.success) return fail("VALIDATION", "BAD_INPUT");
  const q = p.data;
  const db = dbOf(g.tenantId);
  type L = { id: string; code: string; agentAccountId: string; unitIds: string[] };
  const all = q.agentAccountId
    ? await db.$queryRaw<L[]>`SELECT l."id", l."code", l."agentAccountId", a."unitIds" FROM "AgentLink" l JOIN "AgentAccount" a ON a."id" = l."agentAccountId" AND a."tenantId" = l."tenantId"
        WHERE l."tenantId" = ${g.tenantId} AND l."agentAccountId" = ${q.agentAccountId} ORDER BY l."createdAt", l."id"`
    : await db.$queryRaw<L[]>`SELECT l."id", l."code", l."agentAccountId", a."unitIds" FROM "AgentLink" l JOIN "AgentAccount" a ON a."id" = l."agentAccountId" AND a."tenantId" = l."tenantId"
        WHERE l."tenantId" = ${g.tenantId} AND l."id" = ANY(${q.linkIds ?? []}::text[]) ORDER BY l."createdAt", l."id"`;
  // TRIPS A1.8a r2 ▸ G4 (m-3): กติกาการมองเห็นเดียวกับ listAgentLinks — บัญชีที่ผู้อ่านมองไม่เห็น ⇒ ไม่คืนลิงก์/การจอง ◂
  const links = g.units === null ? all : all.filter((l) => l.unitIds.length === 0 || l.unitIds.some((u) => (g.units ?? []).includes(u)));
  return resultsOfLinks(db, g.tenantId, g.units, links, q.from, q.to, null);
}

/**
 * TRIPS A2.1a ▸ แกนของผลลิงก์ (แยกจาก readerOf · ใบ A2.1 §5 ง): ลิงก์ที่ผู้อ่านเห็นแล้ว → เปิดดู/การจอง/คอมฯ ช่วงวันเดินทาง [from, to]
 * units = หน่วยที่ผู้อ่านเห็น (null = ทุกหน่วย) · bookingUserId (ไม่ null = SALES ของเอเจนซี่) ⇒ เฉพาะการจองที่ agentUserId ตรง ◂
 */
async function resultsOfLinks(db: Db, tenantId: string, units: string[] | null, links: { id: string; code: string; agentAccountId: string }[], from: string, to: string, bookingUserId: string | null): Promise<LinkResultsValue> {
  if (!links.length) return { ok: true, links: [], rows: [] };
  const g = { tenantId };
  const q = { from, to };
  const ids = links.map((l) => l.id);
  const views = await db.$queryRaw<{ linkId: string; v: unknown }[]>`
    SELECT "linkId", COALESCE(sum("views"), 0)::int AS "v" FROM "TripLinkStat"
    WHERE "tenantId" = ${g.tenantId} AND "linkId" = ANY(${ids}::text[]) AND "day" BETWEEN ${q.from}::date AND ${q.to}::date
      AND (${units === null}::boolean OR "unitId" = ANY(${units ?? []}::text[]))
    GROUP BY "linkId"`;
  const bookings = await db.$queryRaw<{ id: string; code: string; linkId: string; travelDate: Date; status: string; agentDiscountSatang: number; policySnapshot: unknown; commissionSatang: unknown; pax: unknown; rcv: unknown; rcvPt: unknown; rfd: unknown; rfdPt: unknown }[]>`
    SELECT b."id", b."code", b."linkId", b."travelDate", b."status", b."agentDiscountSatang", b."policySnapshot",
      (SELECT c."commissionSatang" FROM "AgentCommission" c WHERE c."bookingKind" = 'TRIP' AND c."bookingId" = b."id" AND c."tenantId" = b."tenantId" AND c."settleMode" = 'PAYOUT' ORDER BY c."id" LIMIT 1) AS "commissionSatang",
      (SELECT COALESCE(sum(i."qty"), 0)::int FROM "TripBookingItem" i WHERE i."bookingId" = b."id" AND i."tenantId" = b."tenantId" AND i."kind" = 'SEAT' AND i."active") AS "pax",
      (SELECT COALESCE(sum(e."amountSatang"), 0)::bigint FROM "TripMoneyEvent" e WHERE e."bookingId" = b."id" AND e."tenantId" = b."tenantId" AND e."kind" = 'RECEIVED') AS "rcv",
      (SELECT COALESCE(sum(e."passThroughSatang"), 0)::bigint FROM "TripMoneyEvent" e WHERE e."bookingId" = b."id" AND e."tenantId" = b."tenantId" AND e."kind" = 'RECEIVED') AS "rcvPt",
      (SELECT COALESCE(sum(e."amountSatang"), 0)::bigint FROM "TripMoneyEvent" e WHERE e."bookingId" = b."id" AND e."tenantId" = b."tenantId" AND e."kind" = 'REFUNDED') AS "rfd",
      (SELECT COALESCE(sum(e."passThroughSatang"), 0)::bigint FROM "TripMoneyEvent" e WHERE e."bookingId" = b."id" AND e."tenantId" = b."tenantId" AND e."kind" = 'REFUNDED') AS "rfdPt"
    FROM "TripBooking" b
    WHERE b."tenantId" = ${g.tenantId} AND b."linkId" = ANY(${ids}::text[]) AND b."travelDate" BETWEEN ${q.from}::date AND ${q.to}::date
      AND (${units === null}::boolean OR b."unitId" = ANY(${units ?? []}::text[]))
      AND (${bookingUserId === null}::boolean OR b."agentUserId" = ${bookingUserId ?? ""})
    ORDER BY b."travelDate", b."code"`;
  const rows: LinkResultRow[] = bookings.map((b) => {
    const snap = isRec(b.policySnapshot) ? b.policySnapshot : {};
    const totals = isRec(snap.totals) ? snap.totals : {};
    const comm = isRec(snap.commission) ? snap.commission : {};
    const payable = num(totals.payableSatang);
    const eff = effectiveLinkCommission({
      status: b.status,
      commissionSatang: b.commissionSatang === null || b.commissionSatang === undefined ? num(comm.commissionSatang) : num(b.commissionSatang),
      clawbackRule: typeof comm.clawbackRule === "string" ? comm.clawbackRule : null,
      payableSatang: payable,
      passThroughSatang: num(totals.passThroughSatang),
      receivedSatang: num(b.rcv),
      receivedPassThroughSatang: num(b.rcvPt),
      refundedSatang: num(b.rfd),
      refundedPassThroughSatang: num(b.rfdPt),
    });
    const pt = num(totals.passThroughSatang);
    return {
      bookingId: b.id, code: b.code, linkId: b.linkId, travelDate: ymd(b.travelDate), status: b.status, saleSatang: payable, discountSatang: num(b.agentDiscountSatang), effectiveCommissionSatang: eff, pax: num(b.pax),
      baseSatang: Math.max(0, payable - pt), receivedNonPtSatang: Math.max(0, num(b.rcv) - num(b.rcvPt)), refundedNonPtSatang: Math.max(0, num(b.rfd) - num(b.rfdPt)), bucket: linkCommissionBucket(b.status, eff), // TRIPS A1.8b ◂
    };
  });
  const viewOf = new Map(views.map((v) => [v.linkId, num(v.v)]));
  const out: LinkResultLink[] = links.map((l) => {
    const mine = rows.filter((r) => r.linkId === l.id);
    const live = mine.filter((r) => isLinkLiveStatus(r.status));
    const sumOf = (xs: LinkResultRow[], f: (r: LinkResultRow) => number) => xs.reduce((s, r) => s + f(r), 0);
    return {
      linkId: l.id,
      code: l.code,
      agentAccountId: l.agentAccountId,
      views: viewOf.get(l.id) ?? 0,
      bookings: live.length,
      pax: sumOf(live, (r) => r.pax),
      dueSatang: sumOf(mine.filter((r) => linkCommissionBucket(r.status, r.effectiveCommissionSatang) === "DUE"), (r) => r.effectiveCommissionSatang),
      awaitingSatang: sumOf(mine.filter((r) => linkCommissionBucket(r.status, r.effectiveCommissionSatang) === "AWAITING"), (r) => r.effectiveCommissionSatang),
      discountGivenSatang: sumOf(live, (r) => r.discountSatang),
    };
  });
  return { ok: true, links: out, rows };
}

/**
 * ผลของลิงก์ต่อช่วงวันเดินทาง [from, to] (ร้าน · ไม่มีชื่อ/เบอร์ผู้จอง · OQ158): ต่อลิงก์ = เปิดดู · การจอง/คน/ส่วนลด (สถานะมีผล) ·
 * ถึงกำหนด (เดินทางแล้ว/ไม่มา/ยกเลิกแล้วคอมฯ มีผล > 0) · รอเดินทาง (CONFIRMED/PART_PAID/PAID) — ระบบยังไม่บันทึกการจ่ายคอมฯ (A1.7)
 */
export async function linkResults(ctx: LinkResultsCtx, q: LinkResultsQuery, _opts?: { now?: Date }): Promise<LinkResultsValue | Fail> {
  try {
    return await loadResults(ctx, q);
  } catch {
    return fail("BUSY");
  }
}
/**
 * TRIPS A2.1a ▸ ผลลิงก์ "ของฉัน" ฝั่งเอเจนซี่ (ใบ A2.1 §5 ง · มติ D6) — ผู้เรียก = agency/agent-portal.ts หลังประตูพอร์ทัล (tenantId/agentAccountId จากขอบเขตเท่านั้น):
 * ลิงก์ของบัญชีนี้เท่านั้น (ไม่มีทาง linkIds) · หน่วย = AgentAccount.unitIds (ว่าง = ทุกหน่วย) แทน unitAccess ของสมาชิกร้าน ·
 * salesUserId (SALES) ⇒ ลิงก์ที่ salesUserId = ตัวเอง และการจองที่ agentUserId = ตัวเอง · linkId (ไม่บังคับ) = กรองหลังอ่าน · ผลชนิดเดิม LinkResultLink/LinkResultRow ◂
 */
export async function agentLinkResultsOf(q: { tenantId: string; agentAccountId: string; salesUserId: string | null; from: string; to: string; linkId?: string }): Promise<LinkResultsValue | Fail> {
  try {
    const p = z
      .object({ tenantId: z.string().regex(ID_RE), agentAccountId: z.string().regex(ID_RE), salesUserId: z.string().regex(ID_RE).nullable(), from: YMD, to: YMD, linkId: z.string().regex(ID_RE).optional() })
      .strict()
      .refine((x) => x.from <= x.to)
      .safeParse(q);
    if (!p.success) return fail("VALIDATION", "BAD_INPUT");
    const v = p.data;
    const db = dbOf(v.tenantId);
    const acc = (await db.$queryRaw<{ unitIds: string[] }[]>`SELECT "unitIds" FROM "AgentAccount" WHERE "id" = ${v.agentAccountId} AND "tenantId" = ${v.tenantId}`)[0];
    if (!acc) return { ok: true, links: [], rows: [] };
    const sales = v.salesUserId;
    const all = await db.$queryRaw<{ id: string; code: string; agentAccountId: string }[]>`
      SELECT l."id", l."code", l."agentAccountId" FROM "AgentLink" l
      WHERE l."tenantId" = ${v.tenantId} AND l."agentAccountId" = ${v.agentAccountId} AND (${sales === null}::boolean OR l."salesUserId" = ${sales ?? ""})
      ORDER BY l."createdAt", l."id"`;
    const units = acc.unitIds.length === 0 ? null : acc.unitIds;
    const r = await resultsOfLinks(db, v.tenantId, units, all, v.from, v.to, sales);
    if (!v.linkId) return r;
    return { ok: true, links: r.links.filter((l) => l.linkId === v.linkId), rows: r.rows.filter((x) => x.linkId === v.linkId) };
  } catch {
    return fail("BUSY");
  }
}
/** CSV ต่อการจอง (OE-8 · สตางค์จำนวนเต็ม) ของช่วงเดียวกับ linkResults */
export async function exportLinkResultsCsv(ctx: LinkResultsCtx, q: LinkResultsQuery, opts?: { now?: Date; shownOnly?: boolean /* TRIPS A1.8b รอบแก้ ▸ เฉพาะแถวที่จอแสดง (linkResultRowShown) · ไม่ส่ง = ทุกแถวเหมือนเดิม ◂ */ }): Promise<{ ok: true; csv: string; filename: string } | Fail> {
  try {
    const r = await loadResults(ctx, q);
    if (!r.ok) return r;
    const codeOf = new Map(r.links.map((l) => [l.linkId, l.code]));
    const rows: LinkResultCsvRow[] = r.rows.filter((x) => opts?.shownOnly !== true || linkResultRowShown(x.status)).map((x) => ({ code: x.code, travelDate: x.travelDate, saleSatang: x.saleSatang, discountSatang: x.discountSatang, effectiveCommissionSatang: x.effectiveCommissionSatang, status: x.status, linkCode: codeOf.get(x.linkId) ?? "" }));
    const p = QUERY.safeParse(q);
    const span = p.success ? `${p.data.from}_${p.data.to}` : "range";
    return { ok: true, csv: linkResultsCsv(rows), filename: `agent-link-results_${span}.csv` };
  } catch {
    return fail("BUSY");
  }
}
