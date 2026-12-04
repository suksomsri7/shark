// ─────────────────────────────────────────────────────────────
// trips/quota.ts — ฝั่งโควตาของตัวนับที่นั่ง (AgentAllotment) · ปิดคำขอของ hold · RUN TRIPS A1.4a1 (ผู้กระทำ STAFF/SYSTEM เท่านั้น)
// ใบสั่ง ledger/trips-briefs/A1.4.md §1 §4 §5.1 §5.3 (มติ §9–§11 ชนะ) · เจ้าของคำสั่งตัวนับโควตาแหล่งเดียว (มติ Q-9)
//
// 🔴 ด่านคงที่ (เดียวกับ capacity.ts:5–14): ฟังก์ชัน *InTx/*Tx ทำงานผ่าน `tx` ที่ผู้เรียกส่งมาเท่านั้น — ห้าม import `@/lib/core/db` · `@/lib/core/settings` ·
//    `@/lib/core/rate-limit-db` · `@/lib/core/ops` และห้ามมีชื่อ prisma / tenantDb / resolveSettings · ค่าตั้งเข้ามาเป็นอาร์กิวเมนต์ (ผู้เรียกอ่านก่อนเปิด tx)
//    ข้อยกเว้นเดียว: ตัวอ่านนอก tx สองตัว (departureAllotmentsOf · departuresForBlock) ขอ client ของหน่วยจาก capacity-service แบบ lazy (ไม่ใช่ใน tx)
// 🔴 ตารางของ agency ที่ trips แตะ (§5.1 · ไฟล์นี้ไฟล์เดียวที่ INSERT/UPDATE "AgentAllotment" / "AgentRequest"):
//    AgentAllotment  อ่าน+เขียน — ใต้ล็อก 1a ของรอบ (slotId) เสมอ · agency อ่านผ่าน facade trips เท่านั้น
//    AgentRequest    อ่าน+เขียน — CAS สถานะใต้ล็อก 1a ของรอบของ hold (INSERT = รอบ a2)
//    AgentAccount    อ่านอย่างเดียว (สถานะ/หน่วย) — ห้ามขอล็อกหลังล็อกรอบใด (§4.1) · รอบ a1 ไม่อ่านในไฟล์นี้ (งานคืนอ่านก่อนเปิด tx ใน jobs.ts)
//    AgentStopSell   อ่านอย่างเดียว (รอบ a2) — agency เขียนเองหลังเรียกตัวล็อกของไฟล์นี้ (lockDeparturesInTx · lockProductForStopSellInTx)
//    AgentAllotmentBlock ไม่แตะ — agency ส่งค่าเข้าเป็นอาร์กิวเมนต์
// 🔴 ลำดับล็อก (§4.1): 1a แถวรอบ (เรียง id) → 1b แถวโควตาที่เกี่ยว (เรียง id · FOR UPDATE) → UPDATE/INSERT โควตา → ตัวนับรอบ → 2a′ คำขอ → 2h outbox
// 🔴 ตัวนับ (§4.2): ฝั่งโควตา = UPDATE คำสั่งเดียวต่อแถว เงื่อนไขทั้งหมดใน WHERE + RETURNING + ตรวจจำนวนแถว · ฝั่งรอบ = ฟังก์ชัน SQL ของ capacity.ts เท่านั้น
//    (ไฟล์นี้ไม่มี UPDATE "TripDeparture") · ตัวเลขของปล่อย/แปลงมาจาก RETURNING ของ CAS hold ที่ผู้เรียกทำ · สาขาตัดสินจาก releasedAt ที่อ่านหลัง 1b
// 🔴 นาฬิกาเดียว = ctx.now / clock ของผู้เรียก · ไม่ลบแถว · ไม่มี any · ไม่แตะเงิน (§3)
// 🔴 วงโหลดโมดูล: capacity.ts ↔ quota.ts ↔ departures.ts อ้างกันได้ — ไฟล์นี้ห้ามใช้ค่าจาก ./capacity ที่ระดับบนสุดของไฟล์ (ใช้ในฟังก์ชันเท่านั้น)
// ─────────────────────────────────────────────────────────────
import { randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { emitOutboxMany } from "@/lib/core/outbox";
import type { SellResult } from "@/lib/core/sellable";
import { agentAccountAdmits, publicLeftOf } from "./capacity-core";
import {
  CapacityAbort,
  REASON_TH,
  asTx,
  audit,
  blockOf,
  departurePolicyOf,
  expectRows,
  extendCoreTx,
  gateOfTx,
  invalidInput,
  lockDeparture,
  offerNextInTx,
  parseCtx,
  readHold,
  releaseLockedHold,
  releaseSeatsSql,
  reserveSeatsSql,
  returnSoldSql,
  returnSoldToReservedSql,
  sellFail,
  staffOnly,
  sweepDeparturesTx,
  unholdToReservedSql,
  unreserveSeatsSql,
  type Clock,
  type Counters,
  type Ctx,
  type DepRow,
  type Failure,
  type CapacityPolicies,
  type Gate,
  type Tx,
} from "./capacity";

// ═══════════════════════ ชนิด · อินพุต ═══════════════════════
const ID = z.string().trim().min(1).max(128);
const QTY0 = z.number().int().min(0).max(100_000);
const QTY1 = z.number().int().min(1).max(100_000);
const INSTANT = z.string().max(40).refine((s) => Number.isFinite(Date.parse(s)));
const YMD = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((s) => Number.isFinite(Date.parse(`${s}T00:00:00.000Z`)));
/** เพดานรอบต่อการอ่าน (ใบ §5.3) · ช่วงวันของ departuresForBlock (ค่าทางเทคนิค ไม่ใช่ตัวเลขธุรกิจ) */
const READ_DEPARTURES_MAX = 62;
const BLOCK_SPAN_MAX_DAYS = 400;
export const ALLOTMENT_RELEASED_EVENT = "agency.allotment.released";

export type SetAllotmentValue = { allotmentId: string; qty: number; reserved: number; publicLeft: number; replayed: boolean };
export type GrantValue = { allotmentId: string | null; granted: number; wanted: number; existed: boolean };
export type ReleasedAllotment = { allotmentId: string; agentAccountId: string; qty: number };
export type ReleaseAllotmentsValue = { released: ReleasedAllotment[]; reserved: number };
export type PullValue = { reserved: number; allotLeft: number };
export type DepartureAllotmentRow = {
  departureId: string;
  allotmentId: string;
  agentAccountId: string;
  qty: number;
  used: number;
  held: number;
  returnedToPublic: number;
  releaseAt: string | null;
  releasedAt: string | null;
  releasedQty: number | null;
  allotLeft: number;
};
export type BlockDepartureRow = { departureId: string; localDate: string; startsAt: string; status: string; hasAllotmentFor: string[] };
export type QuotaOnlyDetails = { reason: "QUOTA_ONLY"; agents: number; seats: number };

type AllotRow = { id: string; agentAccountId: string; qty: number; used: number; held: number; returnedToPublic: number; releaseAt: Date | null; releasedAt: Date | null };

function abortOf(f: Failure): never {
  throw new CapacityAbort(f.code, f.details);
}
const conflict = (reason: string) => new CapacityAbort("STATE_CONFLICT", { reason });
function parseIn<T>(schema: z.ZodType<T>, raw: unknown): T {
  const p = schema.safeParse(raw);
  if (!p.success) abortOf(invalidInput(p.error));
  return p.data;
}
const newAllotId = () => `aa_${randomUUID().replace(/-/g, "")}`;
const minDate = (a: Date, b: Date) => (a.getTime() <= b.getTime() ? a : b);
const ok = <T>(value: T): SellResult<T> => ({ ok: true, value });

/** ctx ชั้นความจุ (STAFF/SYSTEM) + หน่วย TRIPS ผ่าน tx ของผู้เรียก · PUBLIC ⇒ FORBIDDEN/VALIDATION · AGENT ⇒ FORBIDDEN (parseCtx) */
async function open(tx: unknown, ctx: unknown): Promise<{ t: Tx; c: Ctx; g: Gate }> {
  const t = asTx(tx);
  const pc = parseCtx(ctx);
  if (!pc.ok) abortOf(pc);
  const so = staffOnly(pc.c);
  if (so) abortOf(so);
  const g = await gateOfTx(t, pc.c);
  if (!g) throw new CapacityAbort("NOT_FOUND");
  return { t, c: pc.c, g };
}
/** 1a: ล็อกแถวรอบ · ไม่พบ/ร้านอื่น/หน่วยอื่น ⇒ NOT_FOUND ข้อความเดียว */
async function lock1a(t: Tx, g: Gate, departureId: string): Promise<DepRow> {
  const d = await lockDeparture(t, g, departureId);
  if (!d) throw new CapacityAbort("NOT_FOUND");
  return d;
}
const ALLOT_COLS = Prisma.raw(`"id", "agentAccountId", "qty", "used", "held", "returnedToPublic", "releaseAt", "releasedAt"`);
/** 1b: แถวโควตาของเอเจนซี่บนรอบนี้ (FOR UPDATE · หลัง 1a) · lock = false ⇒ อ่านไม่ล็อก (ผลของคีย์ซ้ำ · A1.4a2) */
export async function lockAllotOfAgent(t: Tx, g: Gate, departureId: string, agentAccountId: string, lock = true): Promise<AllotRow | null> {
  const rows = await t.$queryRaw<AllotRow[]>`
    SELECT ${ALLOT_COLS} FROM "AgentAllotment" WHERE "tenantId" = ${g.tenantId} AND "agentAccountId" = ${agentAccountId} AND "productKind" = 'TRIP' AND "slotId" = ${departureId} ${lock ? Prisma.sql`FOR UPDATE` : Prisma.empty}`;
  return rows[0] ?? null;
}
/** 1b: แถวโควตาตาม id บนรอบนี้ (FOR UPDATE · หลัง 1a) */
async function lockAllotById(t: Tx, g: Gate, departureId: string, allotmentId: string): Promise<AllotRow> {
  const rows = await t.$queryRaw<AllotRow[]>`
    SELECT ${ALLOT_COLS} FROM "AgentAllotment" WHERE "id" = ${allotmentId} AND "tenantId" = ${g.tenantId} AND "productKind" = 'TRIP' AND "slotId" = ${departureId} FOR UPDATE`;
  const a = rows[0];
  if (!a) throw new CapacityAbort("NOT_FOUND");
  return a;
}
export const allotLeftOf = (a: { qty: number; used: number; held: number; returnedToPublic: number; releaseAt: Date | null; releasedAt: Date | null }, now: Date): number =>
  a.releasedAt === null && a.releaseAt !== null && a.releaseAt.getTime() > now.getTime() ? a.qty - a.used - a.held - a.returnedToPublic : 0;

/** D.1(7) ขาเพิ่ม (ฝั่งรอบ): รอบต้อง OPEN/GUARANTEED (FULL/ไม่พอ ⇒ SOLD_OUT · อื่น ⇒ SLOT_CLOSED) แล้ว reserved + n ใต้ความจุ */
async function growReservedTx(t: Tx, g: Gate, d: DepRow, n: number, clock: Clock): Promise<Counters> {
  if (d.status === "FULL" || publicLeftOf(d) < n) throw new CapacityAbort("SOLD_OUT", { publicLeft: Math.max(0, publicLeftOf(d)) });
  if (d.status !== "OPEN" && d.status !== "GUARANTEED") throw new CapacityAbort("SLOT_CLOSED");
  return reserveSeatsSql(t, g, d.id, n, clock);
}
/** INSERT แถวโควตา (ใต้ 1a · unique (agentAccountId, productKind, slotId) = ด่านสุดท้าย · ชน ⇒ STATE_CONFLICT) */
async function insertAllotTx(t: Tx, g: Gate, d: DepRow, agentAccountId: string, qty: number, releaseAt: Date, blockId: string | null): Promise<string> {
  const id = newAllotId();
  const rows = await t.$queryRaw<{ id: string }[]>`
    INSERT INTO "AgentAllotment" ("id", "tenantId", "agentAccountId", "productKind", "slotId", "unitId", "productId", "slotDate", "qty", "used", "held", "returnedToPublic",
      "releaseAt", "blockId", "createdAt", "updatedAt")
    VALUES (${id}, ${g.tenantId}, ${agentAccountId}, 'TRIP', ${d.id}, ${g.unitId}, ${d.productId}, ${d.localDate}::date, ${qty}, 0, 0, 0,
      ${releaseAt.toISOString()}::timestamp, ${blockId}, now(), now())
    ON CONFLICT ("agentAccountId", "productKind", "slotId") DO NOTHING
    RETURNING "id"`;
  return expectRows(rows, "STATE_CONFLICT").id;
}

// ═══════════════════════ ตั้งโควตารายรอบ (§4.2 (7) · §4.3 · H12) ═══════════════════════
const setInput = z.strictObject({ departureId: ID, agentAccountId: ID, qty: QTY0, expectedQty: QTY0.nullable(), releaseAt: INSTANT, blockId: ID.optional() });
/**
 * ค่าเป้าหมาย qty ของ (เอเจนซี่, รอบ): คืนแล้ว ⇒ ALLOTMENT_RELEASED · เป้าเดิม ⇒ replayed · expectedQty ไม่ตรงค่าปัจจุบัน (null = ยังไม่มีแถว) ⇒ STALE ·
 * releaseAt (ของแถว หรือที่ส่งมาเมื่อสร้าง) ≤ now ⇒ RELEASE_PASSED (สร้าง · เพิ่ม · ลด) · เพิ่ม = รอบก่อน (SOLD_OUT/SLOT_CLOSED) แล้วโควตา ·
 * ลด = โควตาก่อน (BELOW_USED) แล้วรอบ · releaseAt ของแถวใหม่ไม่เกิน startsAt (I11)
 */
export async function setAllotmentInTx(tx: unknown, ctx: unknown, input: unknown): Promise<SellResult<SetAllotmentValue>> {
  const { t, c, g } = await open(tx, ctx);
  const v = parseIn(setInput, input);
  const d = await lock1a(t, g, v.departureId);
  const a = await lockAllotOfAgent(t, g, d.id, v.agentAccountId); // 1b
  if (a?.releasedAt) throw conflict("ALLOTMENT_RELEASED");
  if (a && a.qty === v.qty) return ok({ allotmentId: a.id, qty: a.qty, reserved: d.reserved, publicLeft: publicLeftOf(d), replayed: true });
  if ((a?.qty ?? null) !== v.expectedQty) throw conflict("STALE");
  const releaseAt = a ? a.releaseAt : minDate(new Date(v.releaseAt), d.startsAt);
  if (!releaseAt || releaseAt.getTime() <= c.clock.now.getTime()) throw conflict("RELEASE_PASSED");
  const delta = v.qty - (a?.qty ?? 0);
  let k: Counters = d;
  if (delta > 0) k = await growReservedTx(t, g, d, delta, c.clock);
  if (!a) {
    const id = await insertAllotTx(t, g, d, v.agentAccountId, v.qty, releaseAt, v.blockId ?? null);
    return ok({ allotmentId: id, qty: v.qty, reserved: k.reserved, publicLeft: publicLeftOf(k), replayed: false });
  }
  if (delta > 0) {
    const up = await t.$queryRaw<{ id: string }[]>`
      UPDATE "AgentAllotment" SET "qty" = "qty" + ${delta}, "updatedAt" = now()
      WHERE "id" = ${a.id} AND "tenantId" = ${g.tenantId} AND "releasedAt" IS NULL AND "releaseAt" > ${c.clock.iso}::timestamp
      RETURNING "id"`;
    expectRows(up, "STATE_CONFLICT", { reason: "RELEASE_PASSED" });
  } else {
    const down = await t.$queryRaw<{ id: string }[]>`
      UPDATE "AgentAllotment" SET "qty" = "qty" - ${-delta}, "updatedAt" = now()
      WHERE "id" = ${a.id} AND "tenantId" = ${g.tenantId} AND "releasedAt" IS NULL AND "releaseAt" > ${c.clock.iso}::timestamp
        AND "used" + "held" + "returnedToPublic" <= "qty" - ${-delta}
      RETURNING "id"`;
    expectRows(down, "STATE_CONFLICT", { reason: "BELOW_USED" });
    k = await unreserveSeatsSql(t, g, d.id, -delta, c.clock);
  }
  return ok({ allotmentId: a.id, qty: v.qty, reserved: k.reserved, publicLeft: publicLeftOf(k), replayed: false });
}

// ═══════════════════════ สร้างจากแม่แบบ (§1.1 · Q-4 · MAJOR-6) ═══════════════════════
const grantInput = z.strictObject({ departureId: ID, agentAccountId: ID, qtyWanted: QTY0, releaseAt: INSTANT, blockId: ID });
/**
 * มีแถวแล้ว (แม้ qty 0) ⇒ existed (ไม่เติม) · releaseAt ≤ now หรือรอบไม่ OPEN/GUARANTEED ⇒ ข้าม (allotmentId null · ไม่มีแถว) ·
 * ไม่งั้นสร้างแถวเสมอ granted = min(qtyWanted, ที่ว่างสาธารณะ) (0 ได้) · ไม่ล้มเมื่อที่ไม่พอ
 */
export async function grantFromBlockInTx(tx: unknown, ctx: unknown, input: unknown): Promise<SellResult<GrantValue>> {
  const { t, c, g } = await open(tx, ctx);
  const v = parseIn(grantInput, input);
  const d = await lock1a(t, g, v.departureId);
  const releaseAt = minDate(new Date(v.releaseAt), d.startsAt);
  if (releaseAt.getTime() <= c.clock.now.getTime() || (d.status !== "OPEN" && d.status !== "GUARANTEED")) return ok({ allotmentId: null, granted: 0, wanted: v.qtyWanted, existed: false });
  const a = await lockAllotOfAgent(t, g, d.id, v.agentAccountId); // 1b
  if (a) return ok({ allotmentId: a.id, granted: a.qty, wanted: v.qtyWanted, existed: true });
  const granted = Math.max(0, Math.min(v.qtyWanted, publicLeftOf(d)));
  if (granted > 0) await reserveSeatsSql(t, g, d.id, granted, c.clock);
  const id = await insertAllotTx(t, g, d, v.agentAccountId, granted, releaseAt, v.blockId);
  return ok({ allotmentId: id, granted, wanted: v.qtyWanted, existed: false });
}

// ═══════════════════════ คืนโควตา (§4.2 (6) · H8) ═══════════════════════
const releaseInput = z.strictObject({ departureId: ID, allotmentIds: z.array(ID).max(500).optional(), mode: z.enum(["DUE", "NOW"]) });
/**
 * ใต้ 1a: 1b แถวที่ยังไม่คืน (เรียง id) → CAS releasedAt IS NULL (DUE เพิ่ม releaseAt ≤ now) ตั้ง releasedQty = ที่เหลือ → รอบ reserved − Σ ·
 * reserved ของรอบน้อยกว่า Σ (ข้อมูลเพี้ยน) ⇒ STATE_CONFLICT INTEGRITY (rollback ทั้งก้อน · งานคืนรายงานครั้งเดียวต่อแถวต่อวัน) ·
 * event agency.allotment.released เฉพาะแถวที่คืน > 0 (H8) · ซ้ำ ⇒ released [] · ไม่เสนอรายการรอ (งาน 5 นาทีเป็นตัวเสนอ)
 */
export async function releaseAllotmentsCoreTx(t: Tx, g: Gate, clock: Clock, v: { departureId: string; allotmentIds?: readonly string[]; mode: "DUE" | "NOW" }): Promise<ReleaseAllotmentsValue> {
  const d = await lock1a(t, g, v.departureId);
  const all = v.allotmentIds === undefined;
  const ids = (
    await t.$queryRaw<{ id: string }[]>`
      SELECT "id" FROM "AgentAllotment"
      WHERE "tenantId" = ${g.tenantId} AND "productKind" = 'TRIP' AND "slotId" = ${d.id} AND "releasedAt" IS NULL AND (${all} OR "id" = ANY(${[...(v.allotmentIds ?? [])]}::text[]))
      ORDER BY "id" FOR UPDATE`
  ).map((r) => r.id); // 1b
  if (!ids.length) return { released: [], reserved: d.reserved };
  const rows = await t.$queryRaw<{ id: string; agentAccountId: string; releasedQty: number }[]>`
    UPDATE "AgentAllotment" SET "releasedAt" = ${clock.iso}::timestamp, "releasedQty" = "qty" - "used" - "held" - "returnedToPublic", "updatedAt" = now()
    WHERE "id" = ANY(${ids}::text[]) AND "tenantId" = ${g.tenantId} AND "slotId" = ${d.id} AND "releasedAt" IS NULL
      AND ("releaseAt" <= ${clock.iso}::timestamp OR ${v.mode === "NOW"})
    RETURNING "id", "agentAccountId", "releasedQty"`;
  if (rows.length === 0) return { released: [], reserved: d.reserved };
  const sum = rows.reduce((s, r) => s + r.releasedQty, 0);
  if (d.reserved < sum) throw new CapacityAbort("STATE_CONFLICT", { reason: "INTEGRITY" });
  const k = sum > 0 ? await unreserveSeatsSql(t, g, d.id, sum, clock) : d;
  const evts = rows.filter((r) => r.releasedQty > 0).sort((x, y) => (x.id < y.id ? -1 : 1));
  if (evts.length) {
    await emitOutboxMany(
      t,
      evts.map((r) => ({
        tenantId: g.tenantId,
        unitId: g.unitId,
        type: ALLOTMENT_RELEASED_EVENT,
        idempotencyKey: `${ALLOTMENT_RELEASED_EVENT}:${r.id}`,
        payload: { allotmentId: r.id, slotId: d.id, qty: r.releasedQty, agentAccountId: r.agentAccountId },
      })),
    );
  }
  return { released: rows.map((r) => ({ allotmentId: r.id, agentAccountId: r.agentAccountId, qty: r.releasedQty })), reserved: k.reserved };
}
/** คืนโควตาในธุรกรรมของผู้เรียก (งาน/ร้าน/ยกเลิกรอบ) — ctx STAFF/SYSTEM */
export async function releaseAllotmentsInTx(tx: unknown, ctx: unknown, input: unknown): Promise<SellResult<ReleaseAllotmentsValue>> {
  const { t, c, g } = await open(tx, ctx);
  return ok(await releaseAllotmentsCoreTx(t, g, c.clock, parseIn(releaseInput, input)));
}
/** ยกเลิก/รวมรอบที่มีแต่โควตา (§1.7 · departures.ts ถือ 1a แล้ว) — คืนทุกแถวที่ยังไม่คืนของรอบ (mode NOW) */
export async function releaseDepartureQuotaTx(t: Tx, g: Gate, now: Date, departureId: string): Promise<ReleaseAllotmentsValue> {
  return releaseAllotmentsCoreTx(t, g, { now, iso: now.toISOString() }, { departureId, mode: "NOW" });
}
/** รายละเอียดของ HAS_BOOKINGS/MERGE_NEEDS_BOOKINGS บนรอบที่มีแต่โควตา (H1) — อ่านด้วย client/tx ของผู้เรียก */
export async function quotaOnlyOf(db: Tx, g: { tenantId: string }, departureId: string): Promise<{ message: string; details: QuotaOnlyDetails }> {
  const r = (
    await db.$queryRaw<{ agents: number; seats: number }[]>`
      SELECT count(DISTINCT "agentAccountId")::int AS "agents", COALESCE(sum("qty" - "used" - "held" - "returnedToPublic"), 0)::int AS "seats"
      FROM "AgentAllotment" WHERE "tenantId" = ${g.tenantId} AND "productKind" = 'TRIP' AND "slotId" = ${departureId} AND "releasedAt" IS NULL`
  )[0];
  return { message: REASON_TH.QUOTA_ONLY ?? "", details: { reason: "QUOTA_ONLY", agents: r?.agents ?? 0, seats: r?.seats ?? 0 } };
}

// ═══════════════════════ ดึงโควตาหน้าร้าน (§4.4 ช · H11) ═══════════════════════
const pullInput = z.strictObject({ departureId: ID, allotmentId: ID, qty: QTY1 });
/** ลด qty ของโควตา d (ไม่ต่ำกว่า used + held + rtp · ยังไม่คืน · ก่อนวันคืน — ไม่ผ่าน ⇒ SOLD_OUT) แล้วรอบ reserved − d · ผู้เรียกถือที่สาธารณะเองในธุรกรรมเดียวกัน */
export async function pullAllotmentForCounterInTx(tx: unknown, ctx: unknown, input: unknown): Promise<SellResult<PullValue>> {
  const { t, c, g } = await open(tx, ctx);
  const v = parseIn(pullInput, input);
  const d = await lock1a(t, g, v.departureId);
  const a = await lockAllotById(t, g, d.id, v.allotmentId); // 1b
  const rows = await t.$queryRaw<{ allotLeft: number }[]>`
    UPDATE "AgentAllotment" SET "qty" = "qty" - ${v.qty}, "updatedAt" = now()
    WHERE "id" = ${a.id} AND "tenantId" = ${g.tenantId} AND "slotId" = ${d.id} AND "releasedAt" IS NULL AND "releaseAt" > ${c.clock.iso}::timestamp
      AND "used" + "held" + "returnedToPublic" <= "qty" - ${v.qty}
    RETURNING ("qty" - "used" - "held" - "returnedToPublic")::int AS "allotLeft"`;
  const left = expectRows(rows, "SOLD_OUT", { allotLeft: allotLeftOf(a, c.clock.now) });
  const k = await unreserveSeatsSql(t, g, d.id, v.qty, c.clock);
  return ok({ reserved: k.reserved, allotLeft: left.allotLeft });
}

// ═══════════════════════ ฝั่งโควตาของ ปล่อย/กวาด/แปลง/คืนหลังขาย (capacity.ts เรียก · ไม่ส่งออกทาง index.ts) ═══════════════════════
export type AllotLocks = ReadonlyMap<string, { releasedAt: Date | null }>;
/**
 * 1b ของ hold (หลัง 1a · ก่อน CAS hold): แถวโควตาที่ hold ในชุดอ้าง เรียง id FOR UPDATE — allotmentId ของ hold ไม่เปลี่ยนหลัง INSERT (MINOR-7) ·
 * จำกัดเฉพาะแถวของรอบที่ผู้เรียกถือ 1a แล้ว (departureIds · J4 · §4.1) — แถวของรอบอื่น (I7 เพี้ยน) ไม่ถูกล็อก ⇒ releaseHeldSeatsTx โยน HOLD_ALLOTMENT_MISSING
 */
export async function lockAllotsOfHoldsTx(t: Tx, g: Gate, departureIds: readonly string[], holdIds: readonly string[]): Promise<AllotLocks> {
  if (!holdIds.length) return new Map();
  const rows = await t.$queryRaw<{ id: string; releasedAt: Date | null }[]>`
    SELECT a."id", a."releasedAt" FROM "AgentAllotment" a
    WHERE a."tenantId" = ${g.tenantId} AND a."slotId" = ANY(${[...departureIds]}::text[]) AND a."id" IN (
      SELECT h."allotmentId" FROM "TripHold" h WHERE h."id" = ANY(${[...holdIds]}::text[]) AND h."tenantId" = ${g.tenantId} AND h."allotmentId" IS NOT NULL)
    ORDER BY a."id" FOR UPDATE`;
  return new Map(rows.map((r) => [r.id, { releasedAt: r.releasedAt }]));
}
export type HeldPart = { qtyPublic: number; qtyAllot: number; allotmentId: string | null };
/**
 * D.1(4) ของ hold ที่ CAS ได้บนรอบเดียว: ส่วนสาธารณะ + ส่วนโควตาที่คืนแล้ว ⇒ held − q (releaseSeatsSql) · ส่วนโควตาที่ยังไม่คืน ⇒ held − q, reserved + q
 * (unholdToReservedSql) · ฝั่งโควตาคำสั่งเดียวต่อแถว: held − q (+ returnedToPublic + q เมื่อคืนแล้ว) · คืนตัวนับรอบล่าสุด
 */
export async function releaseHeldSeatsTx(t: Tx, g: Gate, departureId: string, holds: readonly HeldPart[], allots: AllotLocks, clock: Clock): Promise<Counters> {
  let toPublic = 0;
  let toReserved = 0;
  const perAllot = new Map<string, { n: number; released: boolean }>();
  for (const h of holds) {
    toPublic += h.qtyPublic;
    if (h.qtyAllot <= 0) continue;
    const a = h.allotmentId ? allots.get(h.allotmentId) : undefined;
    if (!h.allotmentId || !a) throw new CapacityAbort("STATE_CONFLICT", { reason: "INTEGRITY" }, "HOLD_ALLOTMENT_MISSING");
    const released = a.releasedAt !== null;
    if (released) toPublic += h.qtyAllot;
    else toReserved += h.qtyAllot;
    perAllot.set(h.allotmentId, { n: (perAllot.get(h.allotmentId)?.n ?? 0) + h.qtyAllot, released });
  }
  let k: Counters | null = toPublic > 0 ? await releaseSeatsSql(t, g, departureId, toPublic, clock) : null;
  if (toReserved > 0) k = await unholdToReservedSql(t, g, departureId, toReserved, clock);
  for (const [id, x] of [...perAllot.entries()].sort(([a], [b]) => (a < b ? -1 : 1))) {
    const rows = await t.$queryRaw<{ id: string }[]>`
      UPDATE "AgentAllotment" SET "held" = "held" - ${x.n}, "returnedToPublic" = "returnedToPublic" + ${x.released ? x.n : 0}, "updatedAt" = now()
      WHERE "id" = ${id} AND "tenantId" = ${g.tenantId} AND "slotId" = ${departureId} AND "held" >= ${x.n}
      RETURNING "id"`;
    expectRows(rows, "STATE_CONFLICT", { reason: "INTEGRITY" }, "ALLOT_HELD_BELOW_HOLDS");
  }
  if (!k) throw new CapacityAbort("STATE_CONFLICT", { reason: "INTEGRITY" }, "EMPTY_HOLD");
  return k;
}
/** D.1(3e′) แปลง (primitive · ผ่าน convertCoreTx allowAllot เท่านั้น): โควตา held − qa, used + qa · ผูก slotId = รอบที่ล็อก 1a (ด่าน I7 · J4) */
export async function convertAllotTx(t: Tx, g: Gate, departureId: string, allotmentId: string, qa: number): Promise<void> {
  const rows = await t.$queryRaw<{ id: string }[]>`
    UPDATE "AgentAllotment" SET "held" = "held" - ${qa}, "used" = "used" + ${qa}, "updatedAt" = now()
    WHERE "id" = ${allotmentId} AND "tenantId" = ${g.tenantId} AND "slotId" = ${departureId} AND "held" >= ${qa}
    RETURNING "id"`;
  expectRows(rows, "STATE_CONFLICT", { reason: "INTEGRITY" }, "ALLOT_HELD_BELOW_HOLDS");
}
/**
 * 2a′ ปิดคำขอของ hold (CAS PENDING → to) ในธุรกรรมเดียวกับการปล่อย/กวาด/ปฏิเสธ (Q-3 · I9) · คืนจำนวนที่ปิด ·
 * A1.4a2 §5.8: EXPIRED ⇒ agency.request.expired {requestId} · CANCELLED/REJECTED ⇒ agency.request.decided {requestId, status} (ถอน = CANCELLED · มติ §15)
 */
export async function settleRequestsTx(t: Tx, g: Gate, holdIds: readonly string[], to: "CANCELLED" | "EXPIRED" | "REJECTED"): Promise<number> {
  if (!holdIds.length) return 0;
  const rows = await t.$queryRaw<{ id: string }[]>`
    UPDATE "AgentRequest" SET "status" = ${to}, "updatedAt" = now()
    WHERE "tenantId" = ${g.tenantId} AND "holdId" = ANY(${[...holdIds]}::text[]) AND "status" = 'PENDING'
    RETURNING "id"`;
  await requestEvents(t, g, rows.map((r) => r.id), to);
  return rows.length;
}
const REQ_CREATED = "agency.request.created";
const REQ_DECIDED = "agency.request.decided";
const REQ_EXPIRED = "agency.request.expired";
async function requestEvents(t: Tx, g: Gate, ids: readonly string[], status: string): Promise<void> {
  if (!ids.length) return;
  const type = status === "EXPIRED" ? REQ_EXPIRED : REQ_DECIDED;
  const payload = (id: string) => (status === "EXPIRED" ? { requestId: id } : { requestId: id, status });
  await emitOutboxMany(t, [...ids].sort().map((id) => ({ tenantId: g.tenantId, unitId: g.unitId, type, idempotencyKey: `${type}:${id}`, payload: payload(id) })));
}

const returnAllotInput = z.strictObject({ departureId: ID, allotmentId: ID, qty: QTY1, returnToQuota: z.boolean() });
/**
 * คืนที่ขายแล้วจากโควตา (primitive 5b/5c · ไม่ส่งออกทาง facade · ต่อสายใน A1.5 · H7): returnToQuota = X25 จาก snapshot agency.booking ของการจอง (ผู้เรียกอ่าน)
 * 5b (ยังไม่คืน ∧ X25 จริง): โควตา used − n · รอบ sold − n, reserved + n · 5c (คืนแล้ว ∨ X25 เท็จ): used − n, returnedToPublic + n · รอบ sold − n
 */
export async function returnAllotSeatsInTx(tx: unknown, ctx: unknown, input: unknown): Promise<SellResult<Counters & { departureId: string }>> {
  const { t, c, g } = await open(tx, ctx);
  const v = parseIn(returnAllotInput, input);
  const d = await lock1a(t, g, v.departureId);
  const a = await lockAllotById(t, g, d.id, v.allotmentId); // 1b · สาขาจาก releasedAt ที่อ่านหลัง 1b
  const toQuota = v.returnToQuota && a.releasedAt === null;
  const k = toQuota ? await returnSoldToReservedSql(t, g, d.id, v.qty, c.clock) : await returnSoldSql(t, g, d.id, v.qty, c.clock);
  const rows = await t.$queryRaw<{ id: string }[]>`
    UPDATE "AgentAllotment" SET "used" = "used" - ${v.qty}, "returnedToPublic" = "returnedToPublic" + ${toQuota ? 0 : v.qty}, "updatedAt" = now()
    WHERE "id" = ${a.id} AND "tenantId" = ${g.tenantId} AND "slotId" = ${d.id} AND "used" >= ${v.qty} AND ("releasedAt" IS NULL OR ${!toQuota})
    RETURNING "id"`;
  expectRows(rows, "STATE_CONFLICT", { reason: "INTEGRITY" }, "ALLOT_USED_BELOW_RETURN");
  return ok({ ...k, departureId: d.id });
}

// ═══════════════════════ ตัวล็อกให้ agency (หยุดขาย · §1.6 MINOR-11) ═══════════════════════
const lockDepsInput = z.strictObject({ departureIds: z.array(ID).min(1).max(READ_DEPARTURES_MAX) });
/** 1a หลายรอบเรียง id (ผู้เขียน AgentStopSell ระบุรอบ) · ไม่พบรอบใด ⇒ NOT_FOUND */
export async function lockDeparturesInTx(tx: unknown, ctx: unknown, input: unknown): Promise<SellResult<{ departureIds: string[] }>> {
  const { t, g } = await open(tx, ctx);
  const ids = [...new Set(parseIn(lockDepsInput, input).departureIds)].sort();
  for (const id of ids) await lock1a(t, g, id);
  return ok({ departureIds: ids });
}
/** สินค้า FOR UPDATE (ผู้เขียน AgentStopSell ทั้งสินค้า) · ไม่พบ/หน่วยอื่น ⇒ NOT_FOUND */
export async function lockProductForStopSellInTx(tx: unknown, ctx: unknown, input: unknown): Promise<SellResult<{ productId: string }>> {
  const { t, g } = await open(tx, ctx);
  const v = parseIn(z.strictObject({ productId: ID }), input);
  const rows = await t.$queryRaw<{ id: string }[]>`SELECT "id" FROM "TripProduct" WHERE "id" = ${v.productId} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} FOR UPDATE`;
  return ok({ productId: expectRows(rows, "NOT_FOUND").id });
}

// ═══════════════════════ ตัวอ่าน (นอก tx · H3: ctx ชั้นความจุ STAFF/SYSTEM + now · คืน array ตรง · ปฏิเสธ = Failure) ═══════════════════════
async function readGate(ctx: unknown): Promise<{ c: Ctx; db: Tx; g: Gate } | Failure> {
  const pc = parseCtx(ctx);
  if (!pc.ok) return pc;
  const so = staffOnly(pc.c);
  if (so) return so;
  const svc = await import("./capacity-service");
  const g = await svc.gateOf(pc.c);
  if (!g) return sellFail("NOT_FOUND");
  return { c: pc.c, db: svc.unitClient(g), g };
}
const readInput = z.strictObject({ departureIds: z.array(ID).max(READ_DEPARTURES_MAX) });
/** โควตาของรอบ (หน่วยของ ctx) · allotLeft = 0 เมื่อคืนแล้วหรือเลย releaseAt แม้งานยังไม่วิ่ง (MINOR-5) */
export async function departureAllotmentsOf(ctx: unknown, input: unknown): Promise<DepartureAllotmentRow[] | Failure> {
  const r = await readGate(ctx);
  if ("ok" in r) return r;
  const p = readInput.safeParse(input);
  if (!p.success) return invalidInput(p.error);
  const rows = await r.db.$queryRaw<(AllotRow & { slotId: string; releasedQty: number | null })[]>`
    SELECT a."id", a."slotId", a."agentAccountId", a."qty", a."used", a."held", a."returnedToPublic", a."releaseAt", a."releasedAt", a."releasedQty"
    FROM "AgentAllotment" a JOIN "TripDeparture" d ON d."id" = a."slotId" AND d."tenantId" = a."tenantId"
    WHERE a."tenantId" = ${r.g.tenantId} AND d."unitId" = ${r.g.unitId} AND a."productKind" = 'TRIP' AND a."slotId" = ANY(${[...new Set(p.data.departureIds)]}::text[])
    ORDER BY a."slotId", a."id"`;
  return rows.map((a) => ({
    departureId: a.slotId,
    allotmentId: a.id,
    agentAccountId: a.agentAccountId,
    qty: a.qty,
    used: a.used,
    held: a.held,
    returnedToPublic: a.returnedToPublic,
    releaseAt: a.releaseAt ? a.releaseAt.toISOString() : null,
    releasedAt: a.releasedAt ? a.releasedAt.toISOString() : null,
    releasedQty: a.releasedQty,
    allotLeft: allotLeftOf(a, r.c.clock.now),
  }));
}
const blockInput = z.strictObject({ unitId: ID, productId: ID, optionId: ID.optional(), from: YMD, to: YMD });
/** รอบของสินค้า (+ตัวเลือก) ในช่วง localDate ทุกสถานะ (ผู้เรียกกรอง) + เอเจนซี่ที่มีแถวโควตาแล้ว — หน่วยต้องตรง ctx */
export async function departuresForBlock(ctx: unknown, input: unknown): Promise<BlockDepartureRow[] | Failure> {
  const r = await readGate(ctx);
  if ("ok" in r) return r;
  const p = blockInput.safeParse(input);
  if (!p.success) return invalidInput(p.error);
  const v = p.data;
  if (v.unitId !== r.g.unitId) return sellFail("NOT_FOUND");
  if (v.to < v.from || Date.parse(v.to) - Date.parse(v.from) > BLOCK_SPAN_MAX_DAYS * 86_400_000) return sellFail("VALIDATION", { fields: ["to"] });
  const rows = await r.db.$queryRaw<{ departureId: string; localDate: string; startsAt: Date; status: string; hasAllotmentFor: string[] }[]>`
    SELECT d."id" AS "departureId", to_char(d."localDate", 'YYYY-MM-DD') AS "localDate", d."startsAt", d."status",
      COALESCE(array_agg(a."agentAccountId" ORDER BY a."agentAccountId") FILTER (WHERE a."id" IS NOT NULL), ARRAY[]::text[]) AS "hasAllotmentFor"
    FROM "TripDeparture" d LEFT JOIN "AgentAllotment" a ON a."slotId" = d."id" AND a."tenantId" = d."tenantId" AND a."productKind" = 'TRIP'
    WHERE d."tenantId" = ${r.g.tenantId} AND d."unitId" = ${r.g.unitId} AND d."productId" = ${v.productId}
      AND (${v.optionId ?? null}::text IS NULL OR d."optionId" = ${v.optionId ?? null}) AND d."localDate" BETWEEN ${v.from}::date AND ${v.to}::date
    GROUP BY d."id" ORDER BY d."localDate", d."startsAt", d."id"`;
  return rows.map((x) => ({ departureId: x.departureId, localDate: x.localDate, startsAt: new Date(x.startsAt).toISOString(), status: x.status, hasAllotmentFor: x.hasAllotmentFor }));
}

// ═══════════════════════ ผู้กระทำ AGENT · คิวคำขอ (TRIPS A1.4a2 · ใบ A1.4 §1.4–§1.6 §4.1 §5.3) ═══════════════════════
type AccountGate = { status: string; unitIds: string[] };
async function agentAccountTx(db: Tx, g: Gate, agentAccountId: string, lock: boolean): Promise<AccountGate | null> {
  const rows = await db.$queryRaw<AccountGate[]>`
    SELECT "status", "unitIds" FROM "AgentAccount" WHERE "id" = ${agentAccountId} AND "tenantId" = ${g.tenantId} ${lock ? Prisma.sql`FOR SHARE` : Prisma.empty}`;
  return rows[0] ?? null;
}
/** 0′ ประตูบัญชี (ก่อนล็อกรอบใด · §4.1): ร้านอื่น/ไม่มี ⇒ NOT_FOUND · ไม่ผ่าน agentAccountAdmits ⇒ AGENT_SUSPENDED (สถานะ) | SLOT_CLOSED AGENT_NOT_IN_UNIT (หน่วย) */
export async function agentGateTx(t: Tx, g: Gate, agentAccountId: string): Promise<void> {
  const a = await agentAccountTx(t, g, agentAccountId, true);
  if (!a) throw new CapacityAbort("NOT_FOUND");
  if (agentAccountAdmits(a, g.unitId)) return;
  throw a.status !== "ACTIVE" ? new CapacityAbort("AGENT_SUSPENDED") : new CapacityAbort("SLOT_CLOSED", { reason: "AGENT_NOT_IN_UNIT" });
}
/**
 * หยุดขายที่มีผล (§1.6): liftedAt IS NULL · from ≤ now < to · เอเจนซี่นี้หรือทุกเอเจนซี่ · ช่องทางนี้หรือทุกช่องทาง · ทั้งสินค้า (slotId NULL) หรือรอบใน slotIds ·
 * คืน slotId ของแถวที่ตรง (null = ทั้งสินค้า) — ทางถือเรียกหลัง สินค้า FOR SHARE (ทั้งสินค้า) และหลัง 1a (ระบุรอบ · MINOR-11)
 */
export async function agentStopSellsTx(db: Tx, g: Gate, s: { agentAccountId: string; productId: string; channel: string; now: Date; slotIds: readonly string[] }): Promise<(string | null)[]> {
  const iso = s.now.toISOString();
  const rows = await db.$queryRaw<{ slotId: string | null }[]>`
    SELECT "slotId" FROM "AgentStopSell"
    WHERE "tenantId" = ${g.tenantId} AND "productKind" = 'TRIP' AND "liftedAt" IS NULL AND "from" <= ${iso}::timestamp AND ("to" IS NULL OR "to" > ${iso}::timestamp)
      AND ("agentAccountId" IS NULL OR "agentAccountId" = ${s.agentAccountId}) AND ("channel" IS NULL OR "channel" = ${s.channel})
      AND (("slotId" IS NULL AND "productId" = ${s.productId}) OR ("slotId" = ANY(${[...s.slotIds]}::text[]) AND ("productId" IS NULL OR "productId" = ${s.productId})))`;
  return rows.map((r) => r.slotId);
}
/** (2b) ถือจากโควตา — 0 แถว ⇒ INSUFFICIENT_ALLOTMENT · คืน allotLeft หลังถือ */
export async function holdFromAllotTx(t: Tx, g: Gate, departureId: string, agentAccountId: string, allotmentId: string, n: number, clock: Clock): Promise<number> {
  const rows = await t.$queryRaw<{ allotLeft: number }[]>`
    UPDATE "AgentAllotment" SET "held" = "held" + ${n}, "updatedAt" = now()
    WHERE "id" = ${allotmentId} AND "tenantId" = ${g.tenantId} AND "agentAccountId" = ${agentAccountId} AND "productKind" = 'TRIP' AND "slotId" = ${departureId}
      AND "releasedAt" IS NULL AND "releaseAt" > ${clock.iso}::timestamp AND "used" + "held" + "returnedToPublic" + ${n} <= "qty"
    RETURNING ("qty" - "used" - "held" - "returnedToPublic")::int AS "allotLeft"`;
  return expectRows(rows, "INSUFFICIENT_ALLOTMENT").allotLeft;
}
/** 2a′ INSERT คำขอ "ต้องขอก่อน" ของ hold (ธุรกรรมเดียวกับ hold · คีย์ = คีย์ของ hold · payload {}) + event created */
export async function insertAgentRequestTx(
  t: Tx,
  g: Gate,
  r: { holdId: string; agentAccountId: string; agentUserId: string; productId: string; slotId: string; qty: number; idempotencyKey: string },
): Promise<string> {
  const id = `ar_${randomUUID().replace(/-/g, "")}`;
  const rows = await t.$queryRaw<{ id: string }[]>`
    INSERT INTO "AgentRequest" ("id", "tenantId", "agentAccountId", "requestedByAgentUserId", "kind", "payload", "holdId", "productKind", "productId", "slotId", "qty", "status",
      "expiresAt", "idempotencyKey", "createdAt", "updatedAt")
    VALUES (${id}, ${g.tenantId}, ${r.agentAccountId}, ${r.agentUserId}, 'BOOKING', '{}'::jsonb, ${r.holdId}, 'TRIP', ${r.productId}, ${r.slotId}, ${r.qty}, 'PENDING',
      NULL, ${r.idempotencyKey}, now(), now())
    ON CONFLICT DO NOTHING RETURNING "id"`;
  expectRows(rows, "IDEMPOTENCY_CONFLICT", { sameRequest: false });
  const payload = { requestId: id, holdId: r.holdId, slotId: r.slotId, qty: r.qty, agentAccountId: r.agentAccountId };
  await emitOutboxMany(t, [{ tenantId: g.tenantId, unitId: g.unitId, type: REQ_CREATED, idempotencyKey: `${REQ_CREATED}:${id}`, payload }]);
  return id;
}
export async function requestIdOfHoldTx(t: Tx, g: Gate, holdId: string): Promise<string | null> {
  const rows = await t.$queryRaw<{ id: string }[]>`SELECT "id" FROM "AgentRequest" WHERE "tenantId" = ${g.tenantId} AND "holdId" = ${holdId}`;
  return rows[0]?.id ?? null;
}

type ReqRow = { id: string; status: string; holdId: string | null; agentAccountId: string };
const readRequestTx = async (t: Tx, g: Gate, id: string): Promise<ReqRow | null> =>
  (await t.$queryRaw<ReqRow[]>`SELECT "id", "status", "holdId", "agentAccountId" FROM "AgentRequest" WHERE "id" = ${id} AND "tenantId" = ${g.tenantId} AND "kind" = 'BOOKING'`)[0] ?? null;
export type DecideValue = { settled: string; fail?: "AGENT_SUSPENDED" | "DEPARTURE_CLOSED" | "HOLD_GONE" | "REQUEST_NOT_PENDING"; replayed: boolean };
/** คำขอที่จบแล้ว: ผลเดียวกันซ้ำ ⇒ replayed · ผลต่าง ⇒ REQUEST_NOT_PENDING (§4.3) */
const notPending = (status: string, decision: "APPROVE" | "REJECT"): DecideValue =>
  status === (decision === "APPROVE" ? "APPROVED" : "REJECTED") ? { settled: status, replayed: true } : { settled: status, fail: "REQUEST_NOT_PENDING", replayed: false };
/** hold ของคำขอไม่ ACTIVE/เลยเวลา (ใต้ 1a): เลยเวลาแต่ยังไม่กวาด ⇒ กวาด hold นี้ (EXPIRED · มติ §15) · EXPIRED ⇒ EXPIRED · อื่น ⇒ CANCELLED — commit แล้วคืน HOLD_GONE */
async function holdGoneTx(t: Tx, g: Gate, c: Ctx, departureId: string, holdId: string, policies: CapacityPolicies | undefined): Promise<DecideValue> {
  const h = await readHold(t, g, holdId);
  if (h?.status === "ACTIVE" && h.expiresAt.getTime() <= c.clock.now.getTime()) await sweepDeparturesTx(t, g, [{ departureId, holdIds: [holdId] }], policies, c.clock);
  else if (h?.status !== "ACTIVE") await settleRequestsTx(t, g, [holdId], h?.status === "EXPIRED" ? "EXPIRED" : "CANCELLED");
  const r = await t.$queryRaw<{ id: string; status: string }[]>`SELECT "id", "status" FROM "AgentRequest" WHERE "tenantId" = ${g.tenantId} AND "holdId" = ${holdId}`;
  // Q2 (มติ §19): ร้านปิดคำขอด้วย HOLD_GONE ⇒ audit ผู้กระทำ (id + สถานะเท่านั้น) · ซ้ำ ⇒ notPending ก่อนถึงที่นี่ ไม่ลงซ้ำ
  if (r[0] && r[0].status !== "PENDING") await audit(t, g, c, "agency.request.gone", "AgentRequest", r[0].id, { holdId, status: r[0].status });
  return { settled: r[0]?.status ?? "PENDING", fail: "HOLD_GONE", replayed: false };
}
const decideInput = z.strictObject({ requestId: ID, decision: z.enum(["APPROVE", "REJECT"]), note: z.string().trim().max(200).optional(), holdMinutes: z.number().int().min(1).max(525_600) });
/**
 * ร้านตัดสินคำขอ (§1.4 · ctx STAFF/SYSTEM) — คืนค่าตรง ไม่โยนผลทางธุรกิจ (มติ §15: commit แล้วคืน fail) · คำขอ/hold ไม่พบ/หน่วยอื่น ⇒ โยน NOT_FOUND
 * อนุมัติ: อ่านไม่ล็อก → 0′ บัญชี FOR SHARE (ไม่ผ่าน ⇒ AGENT_SUSPENDED คง PENDING) → 1a → อ่านคำขอซ้ำใต้ 1a → ปิดรับของช่องทางของ hold ⇒ DEPARTURE_CLOSED →
 * 2a CAS hold AGENT_REQUEST → AGENT_HOLD (expiresAt = now + holdMinutes) (0 แถว ⇒ HOLD_GONE) → 2a′ CAS คำขอ APPROVED → 2h · ปฏิเสธ: 1a → ปล่อย hold (REJECTED)
 */
export async function decideAgentRequestInTx(tx: unknown, ctx: unknown, input: unknown, policies?: CapacityPolicies): Promise<DecideValue> {
  const { t, c, g } = await open(tx, ctx);
  const v = parseIn(decideInput, input);
  const r0 = await readRequestTx(t, g, v.requestId);
  const h0 = r0?.holdId ? await readHold(t, g, r0.holdId) : null;
  if (!r0 || !h0) throw new CapacityAbort("NOT_FOUND");
  if (r0.status !== "PENDING") return notPending(r0.status, v.decision);
  if (v.decision === "APPROVE") {
    const acc = await agentAccountTx(t, g, r0.agentAccountId, true); // 0′
    if (!acc || !agentAccountAdmits(acc, g.unitId)) return { settled: "PENDING", fail: "AGENT_SUSPENDED", replayed: false };
  }
  const d = await lock1a(t, g, h0.departureId);
  const r = await readRequestTx(t, g, v.requestId); // ผู้เขียนคำขอทุกทางถือ 1a ของรอบ (§4.1) ⇒ ค่าคงที่ใต้ล็อก
  if (!r || r.status !== "PENDING") return notPending(r?.status ?? r0.status, v.decision);
  if (v.decision === "REJECT") {
    const rel = await releaseLockedHold(t, g, c, d, h0.id, "AGENT_REQUEST_REJECTED", "CANCELLED", "REJECTED");
    if (!rel.released) return holdGoneTx(t, g, c, d.id, h0.id, policies);
    await offerNextInTx(t, g, rel.dep, departurePolicyOf(policies, g, d.id), c.clock, c.offerFailures);
    await audit(t, g, c, "agency.request.reject", "AgentRequest", r.id, { decision: "REJECT", holdId: h0.id });
    return { settled: "REJECTED", replayed: false };
  }
  const pol = departurePolicyOf(policies, g, d.id);
  if (!pol) throw new CapacityAbort("VALIDATION", { reason: "POLICIES_REQUIRED", retryable: true, departureId: d.id });
  if (blockOf(d, pol, g.tz, h0.channel, c.clock.now, true, r.agentAccountId)) return { settled: "PENDING", fail: "DEPARTURE_CLOSED", replayed: false };
  const exp = new Date(c.clock.now.getTime() + v.holdMinutes * 60_000).toISOString();
  const cas = await t.$queryRaw<{ id: string }[]>`
    UPDATE "TripHold" SET "purpose" = 'AGENT_HOLD', "expiresAt" = ${exp}::timestamp, "updatedAt" = now()
    WHERE "id" = ${h0.id} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "departureId" = ${d.id} AND "status" = 'ACTIVE'
      AND "expiresAt" > ${c.clock.iso}::timestamp AND "purpose" = 'AGENT_REQUEST'
    RETURNING "id"`;
  if (!cas.length) return holdGoneTx(t, g, c, d.id, h0.id, policies);
  const decidedBy = c.actor.kind === "STAFF" ? c.actor.userId : null;
  const up = await t.$queryRaw<{ id: string }[]>`
    UPDATE "AgentRequest" SET "status" = 'APPROVED', "decidedById" = ${decidedBy}, "decidedAt" = ${c.clock.iso}::timestamp, "decisionNote" = ${v.note ?? null}, "updatedAt" = now()
    WHERE "id" = ${r.id} AND "tenantId" = ${g.tenantId} AND "status" = 'PENDING'
    RETURNING "id"`;
  expectRows(up, "STATE_CONFLICT", { reason: "INTEGRITY" }, "REQUEST_NOT_PENDING_UNDER_1A");
  await requestEvents(t, g, [r.id], "APPROVED");
  await audit(t, g, c, "agency.request.approve", "AgentRequest", r.id, { decision: "APPROVE", holdId: h0.id, expiresAt: exp });
  return { settled: "APPROVED", replayed: false };
}
/** ร้านต่ออายุ hold ของเอเจนซี่ (OQ104 · MINOR-12): holdMinutes ของ AgentSellPolicy · ผู้กระทำ AGENT ⇒ FORBIDDEN EXTEND_STAFF_ONLY · บัญชีไม่ผ่าน ⇒ AGENT_SUSPENDED */
export async function extendAgentHoldInTx(tx: unknown, ctx: unknown, input: unknown): Promise<SellResult<{ holdId: string; expiresAt: string }>> {
  const actor = ctx !== null && typeof ctx === "object" ? (ctx as { actor?: { kind?: unknown } }).actor : undefined;
  if (actor?.kind === "AGENT") throw new CapacityAbort("FORBIDDEN", { reason: "EXTEND_STAFF_ONLY" });
  const { t, c, g } = await open(tx, ctx);
  const v = parseIn(z.strictObject({ holdId: ID, holdMinutes: z.number().int().min(1).max(525_600) }), input);
  // Q3 (มติ §19): บัญชีไม่ผ่าน agentAccountAdmits ⇒ ไม่ต่อ · AGENT_SUSPENDED เหมือนทางอนุมัติ (0′ FOR SHARE ก่อน 1a · hold ไม่เปลี่ยน)
  const h = await readHold(t, g, v.holdId);
  const acc = h?.agentAccountId ? await agentAccountTx(t, g, h.agentAccountId, true) : null;
  if (h?.agentAccountId && !(acc && agentAccountAdmits(acc, g.unitId))) throw new CapacityAbort("AGENT_SUSPENDED");
  return ok(await extendCoreTx(t, g, c, v.holdId, undefined, undefined, v.holdMinutes));
}
/** ตัวสำรอง agency.requestsExpire ทีละแถว (§1.4 · MINOR-6): 1a รอบของ hold → คำขอ PENDING FOR UPDATE SKIP LOCKED → CAS ตามสถานะ hold (ACTIVE ⇒ ไม่แตะ) */
export async function reconcileRequestTx(t: Tx, g: Gate, requestId: string, departureId: string): Promise<number> {
  await lock1a(t, g, departureId);
  const r = (await t.$queryRaw<{ holdId: string }[]>`
    SELECT "holdId" FROM "AgentRequest" WHERE "id" = ${requestId} AND "tenantId" = ${g.tenantId} AND "status" = 'PENDING' AND "holdId" IS NOT NULL FOR UPDATE SKIP LOCKED`)[0];
  if (!r) return 0;
  const h = await readHold(t, g, r.holdId);
  if (h?.status === "ACTIVE") return 0;
  return settleRequestsTx(t, g, [r.holdId], h?.status === "EXPIRED" ? "EXPIRED" : "CANCELLED");
}
/** ข้อเท็จจริงของเอเจนซี่ต่อชุดรอบ (agentSlotsOf · อ่านไม่ล็อก): บัญชี · โควตา (allotLeft · releaseAt) · หยุดขาย */
export async function agentSlotFactsOf(db: Tx, g: Gate, s: { agentAccountId: string; productId: string; channel: string; now: Date; slotIds: readonly string[] }) {
  const account = await agentAccountTx(db, g, s.agentAccountId, false);
  const rows = await db.$queryRaw<(AllotRow & { slotId: string })[]>`
    SELECT ${ALLOT_COLS}, "slotId" FROM "AgentAllotment" WHERE "tenantId" = ${g.tenantId} AND "agentAccountId" = ${s.agentAccountId} AND "productKind" = 'TRIP' AND "slotId" = ANY(${[...s.slotIds]}::text[])`;
  const stops = await agentStopSellsTx(db, g, s);
  const allots = new Map(rows.map((a) => [a.slotId, { allotLeft: allotLeftOf(a, s.now), releaseAt: a.releaseAt ? a.releaseAt.toISOString() : null }]));
  return { account, allots, stopped: (slotId: string) => stops.some((x) => x === null || x === slotId) };
}
