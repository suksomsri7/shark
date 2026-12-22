// ─────────────────────────────────────────────────────────────
// supplier/requests.ts — คำขอจองไปผู้ให้บริการ: สร้าง · ตอบ (CAS) · ปิดพร้อมการจอง · รอบใหม่ · เปิดอ่าน/ผลส่ง · ลิงก์ · RUN TRIPS S1.2 a1 · ระดับเต็ม
// ใบ ledger/trips-briefs/S1.2-current.md §2.3 · ลำดับล็อก ledger/trips-briefs/S1.2-review.md §4 · CC §G.2 §D.5 ชั้น 2g
// 🔴 ภายในเท่านั้น: ไม่มีด่านสิทธิ์/สมาชิกภาพ — ผู้เรียกตรวจก่อน · ห้ามเรียกจาก src/app · src/components · src/lib/actions
// 🔴 ทุกคำสั่งกรอง tenantId + unitId · ร้าน/หน่วยอื่น = NOT_FOUND (รหัสเดียวกับไม่มีจริง)
// 🔴 version ขยับเฉพาะเส้นที่เปลี่ยน "สิทธิ์ตอบ" (ตอบ · หมดเวลา · ปิด · รอบใหม่ · ออกลิงก์ใหม่) — เปิดอ่าน/ผลส่งไม่ขยับ (B2: ไม่งั้นปุ่มยืนยันของหน้าที่เพิ่งเปิดใช้ไม่ได้)
// 🔴 แถวคำขอ = ชั้น 2g: ผู้เรียก …InTx ที่แตะรอบ/ที่ถือ/การจองด้วย ต้องล็อกชั้นเหล่านั้นก่อนเสมอ (สลับ ⇒ 40P01 จริง) · หลายแถว = ล็อกเรียง id
// 🔴 ฐานเก็บ sha256(token) เท่านั้น · ห้ามคืน/log token ดิบจากฟังก์ชันอื่นนอก requestTokenOf · เวลา now มาจากผู้เรียกเสมอ
// ─────────────────────────────────────────────────────────────
import { createHash, createHmac, randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import {
  SUPPLIER_REQUEST_ACTORS,
  SUPPLIER_REQUEST_LIMITS,
  SupplierRequestError,
  actorCanEverReach,
  canTransitionRequest,
  closedRequestCode,
  normalizeRequestResponse,
  requestCloseTarget,
  supplierRequestSnapshotOf,
  type SupplierRequestActor,
  type SupplierRequestResponse,
  type SupplierRequestStatus,
} from "./requests-core";
import { SUPPLIER_CHANNELS, type SupplierChannel } from "./suppliers-core";

/** client ของร้าน หรือ tx ของผู้เรียก */
export type SupplierRequestDb = Pick<Prisma.TransactionClient, "$queryRaw" | "$executeRaw">;
export type SupplierRequestRef = { tenantId: string; unitId: string };
type Row = { id: string; bookingId: string; status: SupplierRequestStatus; version: number; round: number; tokenSeq: number; respondBy: Date };

// ═══════════════ ตรวจอินพุต ═══════════════
const fail = (code: ConstructorParameters<typeof SupplierRequestError>[0], details?: Record<string, unknown>): never => {
  throw new SupplierRequestError(code, details);
};
const need = (ok: boolean, field: string): void => {
  if (!ok) fail("INVALID", { field });
};
const isId = (v: unknown): v is string => typeof v === "string" && v !== "" && v.length <= 100;
const isInt = (v: unknown, min: number, max = Number.MAX_SAFE_INTEGER): v is number => typeof v === "number" && Number.isSafeInteger(v) && v >= min && v <= max;
const isDate = (v: unknown): v is Date => v instanceof Date && Number.isFinite(v.getTime());
const isChannel = (v: unknown): v is SupplierChannel => (SUPPLIER_CHANNELS as readonly unknown[]).includes(v);
const needRef = (ref: SupplierRequestRef): void => need(isId(ref?.tenantId) && isId(ref?.unitId), "ref");
const needWindow = (i: { respondBy: Date; payHours: number; now: Date }): void => {
  need(isDate(i.now), "now");
  need(isDate(i.respondBy) && i.respondBy.getTime() > i.now.getTime(), "respondBy");
  need(isInt(i.payHours, 1, SUPPLIER_REQUEST_LIMITS.payHoursMax), "payHours");
};
const ts = (d: Date) => Prisma.sql`${d.toISOString()}::timestamp`;

// ═══════════════ token ของลิงก์ /sp ═══════════════
/** base64url 43 ตัว (HMAC-SHA256 · กุญแจติดป้าย) ผูก (ร้าน, คำขอ, รุ่นลิงก์) · ไม่มี SESSION_SECRET/สั้นกว่า 32 ⇒ null (ไม่มีกุญแจสำรอง) · 🔴 ห้าม log */
export function requestTokenOf(tenantId: string, requestId: string, tokenSeq: number): string | null {
  const secret = process.env.SESSION_SECRET;
  if (typeof secret !== "string" || secret.length < 32) return null;
  if (!isId(tenantId) || !isId(requestId) || !isInt(tokenSeq, 1)) return null;
  return createHmac("sha256", `trips-supplier-request:v1:${secret}`).update(JSON.stringify([tenantId, requestId, tokenSeq])).digest("base64url");
}
function tokenHashOf(tenantId: string, requestId: string, tokenSeq: number): string {
  const token = requestTokenOf(tenantId, requestId, tokenSeq);
  if (token === null) throw new SupplierRequestError("SERVER_KEY_MISSING");
  return createHash("sha256").update(token).digest("hex");
}

// ═══════════════ อ่านแถว ═══════════════
async function rowOf(db: SupplierRequestDb, ref: SupplierRequestRef, requestId: string, lock: boolean): Promise<Row> {
  const rows = await db.$queryRaw<Row[]>`
    SELECT id, "bookingId", status, version, round, "tokenSeq", "respondBy" FROM "TripSupplierRequest"
    WHERE id = ${requestId} AND "tenantId" = ${ref.tenantId} AND "unitId" = ${ref.unitId} ${lock ? Prisma.sql`FOR UPDATE` : Prisma.empty}`;
  return rows[0] ?? fail("NOT_FOUND");
}

// ═══════════════ สร้าง ═══════════════
export type InsertSupplierRequestInput = { bookingId: string; supplierId: string; channel: SupplierChannel; respondBy: Date; payHours: number; requestSnapshot: unknown; now: Date };
/** 1 การจอง = 1 แถว (คีย์ sr:<bookingId>) · ซ้ำ ⇒ DUPLICATE โดยไม่ทำให้ tx ของผู้เรียกเสีย (ON CONFLICT · ไม่ปล่อย 23505) */
export async function insertRequestInTx(tx: SupplierRequestDb, ref: SupplierRequestRef, input: InsertSupplierRequestInput): Promise<{ requestId: string; status: "DRAFT"; version: 0; round: 1; tokenSeq: 1 }> {
  needRef(ref);
  need(isId(input.bookingId), "bookingId");
  need(isId(input.supplierId), "supplierId");
  need(isChannel(input.channel), "channel");
  needWindow(input);
  const snap = supplierRequestSnapshotOf(input.requestSnapshot);
  need(snap !== null, "requestSnapshot");
  const requestId = `tsr_${randomUUID().replace(/-/g, "")}`;
  const hash = tokenHashOf(ref.tenantId, requestId, 1);
  const n = await tx.$executeRaw`
    INSERT INTO "TripSupplierRequest" (id, "tenantId", "unitId", "bookingId", "supplierId", channel, status, "responseTokenHash", "respondBy", "payHours", "requestSnapshot", "idempotencyKey", "createdAt", "updatedAt")
    VALUES (${requestId}, ${ref.tenantId}, ${ref.unitId}, ${input.bookingId}, ${input.supplierId}, ${input.channel}, 'DRAFT', ${hash}, ${ts(input.respondBy)}, ${input.payHours}, ${JSON.stringify(snap)}::jsonb, ${`sr:${input.bookingId}`}, ${ts(input.now)}, ${ts(input.now)})
    ON CONFLICT DO NOTHING`; // ไม่ระบุคีย์: ครอบทั้ง sr:<bookingId> และ unique (tenantId, bookingId) — ระบุตัวเดียว อีกตัวจะปล่อย 23505 ตอนแข่งกัน
  if (n !== 1) fail("DUPLICATE");
  return { requestId, status: "DRAFT", version: 0, round: 1, tokenSeq: 1 };
}

// ═══════════════ ตอบ / หมดเวลา / ยกเลิก (แถวเดียว · CAS) ═══════════════
const CAS_TARGETS = ["CONFIRMED", "DECLINED", "EXPIRED", "CANCELLED"] as const;
export type CasSupplierRequestInput = {
  requestId: string;
  actor: SupplierRequestActor;
  to: (typeof CAS_TARGETS)[number];
  expectedVersion: number;
  now: Date;
  /** บังคับเมื่อ to = CONFIRMED | DECLINED (ปลายทางอื่นไม่อ่าน) */
  response?: SupplierRequestResponse;
};
export type CasSupplierRequestResult = { requestId: string; bookingId: string; from: SupplierRequestStatus; status: SupplierRequestStatus; version: number; round: number };
/**
 * ลำดับตรวจ: ปลายทาง/ผู้กระทำ (TRANSITION_NOT_ALLOWED) → อินพุต INVALID → NOT_FOUND → สถานะ (ALREADY_ANSWERED {current} · REQUEST_CLOSED · REQUEST_EXPIRED)
 *   → ลิงก์ now < respondBy (เท่ากัน = หมด) → รุ่น / SYSTEM หมดเวลาก่อนกำหนด ⇒ STATE_CONFLICT
 */
export async function casRequestInTx(tx: SupplierRequestDb, ref: SupplierRequestRef, input: CasSupplierRequestInput): Promise<CasSupplierRequestResult> {
  const { requestId, actor, to, expectedVersion, now } = input;
  need((SUPPLIER_REQUEST_ACTORS as readonly unknown[]).includes(actor), "actor");
  if (!(CAS_TARGETS as readonly unknown[]).includes(to) || !actorCanEverReach(to, actor)) fail("TRANSITION_NOT_ALLOWED", { to, actor });
  needRef(ref);
  need(isId(requestId), "requestId");
  need(isInt(expectedVersion, 0), "expectedVersion");
  need(isDate(now), "now");
  const answer = to === "CONFIRMED" || to === "DECLINED" ? normalizeRequestResponse(input.response, to, actor) : null;
  if (to === "CONFIRMED" || to === "DECLINED") need(answer !== null, "response");

  const cur = await rowOf(tx, ref, requestId, true);
  if (!canTransitionRequest(cur.status, to, actor)) fail(closedRequestCode(cur.status) ?? "TRANSITION_NOT_ALLOWED", { current: cur.status });
  if (actor === "SUPPLIER_LINK" && now.getTime() >= cur.respondBy.getTime()) fail("REQUEST_EXPIRED", { current: cur.status });
  if (cur.version !== expectedVersion || (to === "EXPIRED" && now.getTime() < cur.respondBy.getTime())) fail("STATE_CONFLICT", { current: cur.status, version: cur.version });

  const sets: Prisma.Sql[] = [Prisma.sql`status = ${to}`, Prisma.sql`version = version + 1`, Prisma.sql`"updatedAt" = ${ts(now)}`];
  if (answer) {
    sets.push(
      Prisma.sql`"respondedAt" = ${ts(now)}`,
      Prisma.sql`"respondedVia" = ${actor === "STAFF" ? "STAFF" : "LINK"}`,
      Prisma.sql`"respondedById" = ${answer.userId}`,
      Prisma.sql`"respondedName" = ${answer.name}`,
      Prisma.sql`"confirmationRef" = ${answer.reference}`,
      Prisma.sql`"declineReason" = ${answer.reason}`,
      Prisma.sql`"responseNote" = ${answer.note}`,
    );
  }
  if (to === "EXPIRED") sets.push(Prisma.sql`"expiredAt" = ${ts(now)}`);
  if (to === "CANCELLED") sets.push(Prisma.sql`"cancelledAt" = ${ts(now)}`);
  if (cur.status === "CONFIRMED") sets.push(Prisma.sql`"cancelNotice" = 'PENDING'`); // ยืนยันแล้วหลุด ⇒ ต้องแจ้งผู้ให้บริการปล่อยที่
  const n = await tx.$executeRaw`
    UPDATE "TripSupplierRequest" SET ${Prisma.join(sets, ", ")}
    WHERE id = ${requestId} AND "tenantId" = ${ref.tenantId} AND "unitId" = ${ref.unitId} AND status = ${cur.status} AND version = ${expectedVersion}
      ${actor === "SUPPLIER_LINK" ? Prisma.sql`AND "respondBy" > ${ts(now)}` : Prisma.empty}`;
  if (n !== 1) fail("STATE_CONFLICT");
  return { requestId, bookingId: cur.bookingId, from: cur.status, status: to, version: expectedVersion + 1, round: cur.round };
}

// ═══════════════ ปิดพร้อมการจอง (หลายแถว) ═══════════════
export type ClosedSupplierRequest = { requestId: string; bookingId: string; from: SupplierRequestStatus; to: "EXPIRED" | "CANCELLED" };
/**
 * ปิดคำขอของการจองที่หลุดในธุรกรรมเดียวกัน (ไม่ตรวจ version — การจองจบแล้ว คำขอต้องจบตาม) · ทำซ้ำได้ (แถวที่จบแล้วไม่แตะ)
 * CONFIRMED ⇒ CANCELLED + cancelNotice PENDING ทั้งสองเหตุ · คืนเฉพาะแถวที่เปลี่ยน · ชุดว่าง = ไม่มีคำสั่ง SQL
 */
export async function closeRequestsInTx(tx: SupplierRequestDb, ref: SupplierRequestRef, input: { bookingIds: readonly string[]; cause: "EXPIRED" | "CANCELLED"; now: Date }): Promise<ClosedSupplierRequest[]> {
  const { bookingIds, cause, now } = input;
  needRef(ref);
  need(Array.isArray(bookingIds) && bookingIds.every(isId), "bookingIds");
  need(cause === "EXPIRED" || cause === "CANCELLED", "cause");
  need(isDate(now), "now");
  if (!bookingIds.length) return [];
  // ล็อกเรียง id (สองชุดซ้อนกันลำดับกลับกัน ⇒ ไม่ค้างกัน) · ไม่กรองสถานะใน WHERE เพื่อเห็นสถานะล่าสุดหลังได้ล็อก
  const rows = await tx.$queryRaw<{ id: string; bookingId: string; status: SupplierRequestStatus }[]>`
    SELECT id, "bookingId", status FROM "TripSupplierRequest"
    WHERE "tenantId" = ${ref.tenantId} AND "unitId" = ${ref.unitId} AND "bookingId" = ANY(${[...new Set(bookingIds)]}::text[])
    ORDER BY id FOR UPDATE`;
  const out = rows.flatMap((r): ClosedSupplierRequest[] => {
    const to = requestCloseTarget(r.status, cause);
    return to === null ? [] : [{ requestId: r.id, bookingId: r.bookingId, from: r.status, to }];
  });
  for (const to of ["EXPIRED", "CANCELLED"] as const) {
    const ids = out.filter((o) => o.to === to).map((o) => o.requestId);
    if (!ids.length) continue;
    const n = await tx.$executeRaw`
      UPDATE "TripSupplierRequest" SET status = ${to}, version = version + 1, "updatedAt" = ${ts(now)},
        ${to === "EXPIRED" ? Prisma.sql`"expiredAt" = ${ts(now)}` : Prisma.sql`"cancelledAt" = ${ts(now)}, "cancelNotice" = CASE WHEN status = 'CONFIRMED' THEN 'PENDING' ELSE "cancelNotice" END`}
      WHERE id = ANY(${ids}::text[]) AND "tenantId" = ${ref.tenantId} AND "unitId" = ${ref.unitId}`;
    if (n !== ids.length) fail("STATE_CONFLICT");
  }
  return out;
}

// ═══════════════ รอบใหม่ (EXPIRED → DRAFT · STAFF) ═══════════════
/** ผู้เรียกต้องต่ออายุที่ถือได้ก่อนใน tx เดียวกัน (CC §G.2) · ลิงก์เดิมใช้ต่อ (NQ6) · sentAt/lastSentAt คงไว้เป็นประวัติ */
export async function reopenRequestInTx(
  tx: SupplierRequestDb,
  ref: SupplierRequestRef,
  input: { requestId: string; expectedVersion: number; respondBy: Date; payHours: number; channel?: SupplierChannel; now: Date },
): Promise<{ requestId: string; bookingId: string; status: "DRAFT"; version: number; round: number }> {
  const { requestId, expectedVersion, respondBy, payHours, channel, now } = input;
  needRef(ref);
  need(isId(requestId), "requestId");
  need(isInt(expectedVersion, 0), "expectedVersion");
  needWindow(input);
  need(channel === undefined || isChannel(channel), "channel");
  const cur = await rowOf(tx, ref, requestId, true);
  if (!canTransitionRequest(cur.status, "DRAFT", "STAFF")) fail(closedRequestCode(cur.status) ?? "TRANSITION_NOT_ALLOWED", { current: cur.status });
  if (cur.version !== expectedVersion) fail("STATE_CONFLICT", { current: cur.status, version: cur.version });
  if (cur.round >= SUPPLIER_REQUEST_LIMITS.roundMax) fail("ROUND_LIMIT", { round: cur.round });
  const n = await tx.$executeRaw`
    UPDATE "TripSupplierRequest" SET status = 'DRAFT', version = version + 1, round = round + 1, "respondBy" = ${ts(respondBy)}, "payHours" = ${payHours},
      channel = COALESCE(${channel ?? null}, channel), "viewedAt" = NULL, "expiredAt" = NULL, "sendError" = NULL, attempts = 0, "updatedAt" = ${ts(now)}
    WHERE id = ${requestId} AND "tenantId" = ${ref.tenantId} AND "unitId" = ${ref.unitId} AND status = ${cur.status} AND version = ${expectedVersion}`;
  if (n !== 1) fail("STATE_CONFLICT");
  return { requestId, bookingId: cur.bookingId, status: "DRAFT", version: expectedVersion + 1, round: cur.round + 1 };
}

// ═══════════════ เส้นที่แตะเฉพาะ 2g · 🔴 ไม่ขยับ version ═══════════════
/** หน้า /sp แจ้งเปิดอ่าน (ผู้ถือลิงก์) · ซ้ำ/จบแล้ว/ร้านอื่น ⇒ changed:false */
export async function markRequestViewed(db: SupplierRequestDb, ref: SupplierRequestRef, input: { requestId: string; now: Date }): Promise<{ changed: boolean }> {
  needRef(ref);
  need(isId(input.requestId), "requestId");
  need(isDate(input.now), "now");
  const n = await db.$executeRaw`
    UPDATE "TripSupplierRequest" SET status = 'VIEWED', "viewedAt" = ${ts(input.now)}, "updatedAt" = ${ts(input.now)}
    WHERE id = ${input.requestId} AND "tenantId" = ${ref.tenantId} AND "unitId" = ${ref.unitId} AND status IN ('DRAFT', 'SENT')`;
  return { changed: n === 1 };
}

const SEND_ERROR_RE = /^[A-Z0-9_]{1,60}$/;
/**
 * ผลส่งหนึ่งครั้งของรอบ (อีเมล/ร้านกด "ส่งแล้ว") · สำเร็จ ⇒ DRAFT→SENT (VIEWED คง VIEWED) · ล้ม ⇒ สถานะเดิม + sendError
 * รอบเก่า/ลิงก์รุ่นเก่า (tokenSeq — ฉบับที่ส่งไปใช้ไม่ได้แล้ว ห้ามขึ้น SENT)/จบแล้ว/ร้านอื่น ⇒ applied:false ไม่เขียน · sendError เก็บเฉพาะรหัส (ข้อความดิบของผู้ให้บริการอีเมลอาจมีที่อยู่ ⇒ SEND_FAILED)
 */
export async function recordRequestSendResult(db: SupplierRequestDb, ref: SupplierRequestRef, input: { requestId: string; round: number; tokenSeq: number; ok: boolean; error?: string | null; now: Date }): Promise<{ applied: boolean }> {
  needRef(ref);
  need(isId(input.requestId), "requestId");
  need(isInt(input.round, 1), "round");
  need(isInt(input.tokenSeq, 1), "tokenSeq");
  need(typeof input.ok === "boolean", "ok");
  need(isDate(input.now), "now");
  const error = typeof input.error === "string" && SEND_ERROR_RE.test(input.error) ? input.error : "SEND_FAILED";
  const sets = input.ok
    ? Prisma.sql`status = CASE WHEN status = 'DRAFT' THEN 'SENT' ELSE status END, "sentAt" = COALESCE("sentAt", ${ts(input.now)}), "lastSentAt" = GREATEST("lastSentAt", ${ts(input.now)}), "sendError" = NULL`
    : Prisma.sql`"sendError" = ${error}`;
  const n = await db.$executeRaw`
    UPDATE "TripSupplierRequest" SET ${sets}, attempts = attempts + 1, "updatedAt" = ${ts(input.now)}
    WHERE id = ${input.requestId} AND "tenantId" = ${ref.tenantId} AND "unitId" = ${ref.unitId} AND round = ${input.round} AND "tokenSeq" = ${input.tokenSeq} AND status IN ('DRAFT', 'SENT', 'VIEWED')`;
  return { applied: n === 1 };
}

// ═══════════════ ออกลิงก์ใหม่ (ขยับ version — หน้าที่เปิดด้วยลิงก์เก่าใช้ไม่ได้) ═══════════════
/** ลิงก์เก่าใช้ไม่ได้ทันที · DECLINED/CANCELLED ⇒ REQUEST_CLOSED · token ใหม่อ่านจาก requestTokenOf(tenantId, requestId, tokenSeq) */
export async function rotateRequestToken(db: SupplierRequestDb, ref: SupplierRequestRef, input: { requestId: string; expectedVersion: number; now: Date }): Promise<{ tokenSeq: number; version: number }> {
  const { requestId, expectedVersion, now } = input;
  needRef(ref);
  need(isId(requestId), "requestId");
  need(isInt(expectedVersion, 0), "expectedVersion");
  need(isDate(now), "now");
  const read = async (): Promise<Row> => {
    const r = await rowOf(db, ref, requestId, false);
    if (r.status === "DECLINED" || r.status === "CANCELLED") fail("REQUEST_CLOSED", { current: r.status });
    if (r.version !== expectedVersion) fail("STATE_CONFLICT", { current: r.status, version: r.version });
    return r;
  };
  const cur = await read();
  const tokenSeq = cur.tokenSeq + 1;
  const hash = tokenHashOf(ref.tenantId, requestId, tokenSeq);
  const n = await db.$executeRaw`
    UPDATE "TripSupplierRequest" SET "tokenSeq" = ${tokenSeq}, "responseTokenHash" = ${hash}, version = version + 1, "updatedAt" = ${ts(now)}
    WHERE id = ${requestId} AND "tenantId" = ${ref.tenantId} AND "unitId" = ${ref.unitId} AND version = ${expectedVersion} AND status NOT IN ('DECLINED', 'CANCELLED')`;
  if (n !== 1) {
    const now2 = await read(); // แพ้การแข่ง: อ่านซ้ำเพื่อบอกเหตุ/สถานะจริง (read ปฏิเสธเองเมื่อแถวเปลี่ยน)
    fail("STATE_CONFLICT", { current: now2.status, version: now2.version });
  }
  return { tokenSeq, version: expectedVersion + 1 };
}
