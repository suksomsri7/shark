// ─────────────────────────────────────────────────────────────
// ticket/slip.ts — สลิปโอนเงินของออเดอร์ตั๋วออนไลน์ (RUN TRIPS K1.3 c1) · ใบ ledger/trips-briefs/K1.3.md §3.7 ร่าง 3 · มติ OQ286
//
//   submitTicketSlip            ลูกค้าส่งสลิป (token ของออเดอร์) → ชั้นสลิปกลาง payment/slip-verify (domain TICKET) → ยืดเวลาถือครั้งเดียว
//   onTicketSlipApproved        consumer ของ payment.slip.approved → markPaid (PROMPTPAY) หรือแจ้งเงินที่ลงออเดอร์ไม่ได้ (ticket.order.paidAfterCancel)
//   onTicketPaidAfterCancel     consumer ของ ticket.order.paidAfterCancel → แจ้งเจ้าของร้านครั้งเดียวต่อสลิป
//
// 🔴 เงิน: ตัดสินจากแถวสลิป/ออเดอร์ในฐานเท่านั้น (ไม่เชื่อ payload) · event ถูกส่งซ้ำได้เสมอ และใช้ร่วมกับจองคิว/หอ/โรงแรม ⇒ ทุกขั้นต้อง idempotent ต่อ slipId
// 🔴 "สลิปใบนี้เป็นผู้จ่าย" = audit ticket.order.paidBySlip ที่ markPaid เขียนในธุรกรรมเดียวกับการเปลี่ยน PENDING→PAID (ถอย ⇒ .reverted ในธุรกรรมถอย)
//    อ่านพร้อมสถานะออเดอร์ในคำสั่ง SQL เดียว (ภาพเดียวกัน) — แยกสองคำสั่งแล้วเห็น PAID โดยไม่เห็นหลักฐาน = ฟ้องจ่ายซ้ำผิด ๆ
// 🔴 ไม่คืนเงินเอง · ไม่บันทึกชื่อ/เบอร์/ชื่อผู้โอนลง outbox · audit · แจ้งเตือน · log
// ─────────────────────────────────────────────────────────────
import { createHash } from "node:crypto";
import { tenantDb } from "@/lib/core/db";
import { logOps } from "@/lib/core/ops";
import { emitOutboxOutsideTx } from "@/lib/core/outbox";
import { evaluate } from "@/lib/core/rbac";
import { resolveSettings } from "@/lib/core/settings";
import { storageEnabled } from "@/lib/storage/service";
import { submitSlip, type SubmitSlipDeps } from "@/lib/payment/slip-verify";
import { SLIP_REVIEW_KEY, type SlipStatus } from "@/lib/payment/slip-shared";
import * as pos from "@/lib/modules/pos/service";
import { systemForUnit } from "@/lib/modules/system/service";
import { formatBaht } from "@/lib/ui/money";
import { K2_KEY, gateOf, orderByToken, sourceOf, tokenOk, type PublicSlipView } from "./public-buy";
import { SALE_MODE_OPEN_DATED, effectiveCutoffOf, type Gate, type Tx } from "./quota";
import { PAID_BY_SLIP_AUDIT, PAID_BY_SLIP_REVERTED_AUDIT, markPaid } from "./service";

const SLIP_KEY = "ticket.sell.slipEnabled";
/** เพดานสลิปต่อออเดอร์ รวมใบที่ถูกปฏิเสธ (OQ286 Q10) */
export const TICKET_SLIP_LIMIT = 5;
/** สลิปรับแล้ว ⇒ ยืดเวลาถือเป็น เวลาส่งใบแรกที่รับ + 120 นาที (OQ286 Q1 · ครั้งเดียวต่อออเดอร์) */
export const TICKET_SLIP_HOLD_MIN = 120;
/** อายุสลิปที่อนุมัติอัตโนมัติได้ (ชม. · OQ286 Q5) — ออเดอร์อายุสั้น สลิปเก่ายอดเท่ากันต้องให้พนักงานตรวจ */
const TICKET_SLIP_MAX_AGE_HOURS = 1;
export const PAID_AFTER_CANCEL_EVENT = "ticket.order.paidAfterCancel";
const NOTIFIED_AUDIT = "ticket.order.paidAfterCancel.notified";

const raw = (g: Gate) => tenantDb(g) as unknown as Tx;
const isRec = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const errName = (e: unknown) => (e instanceof Error ? e.name : "error");
/** รหัสเหตุสำหรับ log: ข้อความที่เป็นรหัสล้วน (SHIFT_REQUIRED …) หรือชื่อชนิด error — ไม่เขียนข้อความดิบ (อาจมีข้อมูลบุคคล · X8) */
const errCode = (e: unknown) => (e instanceof Error && /^[A-Z][A-Z0-9_]{2,59}$/.test(e.message) ? e.message : errName(e));
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const isUnique = (e: unknown) => isRec(e) && (e as { code?: unknown }).code === "P2002";

// ═══════════════════════ ลูกค้าส่งสลิป ═══════════════════════
export type TicketSlipCode = "NOT_FOUND" | "FORBIDDEN" | "STATE_CONFLICT" | "NO_PAYMENT_NEEDED" | "VALIDATION" | "STORAGE_NOT_CONFIGURED" | "BUSY" | "UNKNOWN";
export type TicketSlipFail = { ok: false; code: TicketSlipCode; details?: Record<string, unknown> };
export type TicketSlipFile = { data: Uint8Array; contentType: string };
/** 🔴 deps (ที่เก็บไฟล์) ฝั่งเซิร์ฟเวอร์เท่านั้น ห้ามมาจาก request */
export type TicketSlipOpts = { qrPayload?: string; deps?: Pick<SubmitSlipDeps, "put" | "del"> };
const nope = (code: TicketSlipCode, details?: Record<string, unknown>): TicketSlipFail => (details ? { ok: false, code, details } : { ok: false, code });

type SlipLite = { id: string; status: SlipStatus; createdAt: Date };
async function slipsOf(g: Gate, orderId: string): Promise<SlipLite[]> {
  return raw(g).$queryRaw<SlipLite[]>`
    SELECT "id", "status", "createdAt" FROM "PaymentSlip"
     WHERE "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "domain" = 'TICKET' AND "refType" = 'TICKET_ORDER' AND "refId" = ${orderId}
     ORDER BY "createdAt", "id"`;
}

/**
 * K1.3 c2 ▸ สถานะสลิปของออเดอร์ให้จอลูกค้า · ไม่ throw · ไม่พบ/ต้นทาง STAFF ⇒ NOT_FOUND (เท่าทางส่ง)
 *   enabled = สวิตช์เปิด ∧ ที่เก็บไฟล์พร้อม (ตัวตรวจเดียวกับ submitSlip: storageEnabled หรือ deps.put ฝั่งเซิร์ฟเวอร์ · r1 m8) · canSubmit = enabled ∧ PENDING ∧ ยอด > 0 ∧ ไม่มีสลิปที่ยังไม่ถูกปฏิเสธ ∧ ไม่ครบ TICKET_SLIP_LIMIT — เงื่อนไขเดียวกับ submitTicketSlip (ซึ่งตรวจซ้ำเองเสมอ) ·
 *   remaining = ส่งได้อีกกี่ใบ (เพดาน − ทุกใบที่ส่งแล้ว รวมใบที่ถูกปฏิเสธ · b2a) ◂
 */
export async function ticketSlipStateOf(gIn: unknown, token: unknown, opts: Pick<TicketSlipOpts, "deps"> = {}): Promise<{ ok: true; enabled: boolean; canSubmit: boolean; remaining: number; slip: PublicSlipView | null } | TicketSlipFail> {
  try {
    const g = gateOf(gIn);
    const o = g && tokenOk(token) ? await orderByToken(g, token) : null;
    if (!g || !o || sourceOf(o) === "STAFF") return nope("NOT_FOUND");
    const [sw, rows] = await Promise.all([resolveSettings({ tenantId: g.tenantId }, [SLIP_KEY], { unitId: g.unitId }), slipsOf(g, o.id)]);
    const enabled = sw[SLIP_KEY]?.value === true && (typeof opts.deps?.put === "function" || storageEnabled());
    const last = rows.at(-1);
    return {
      ok: true,
      enabled,
      canSubmit: enabled && o.status === "PENDING" && o.totalSatang > 0 && rows.length < TICKET_SLIP_LIMIT && rows.every((s) => s.status === "REJECTED"),
      remaining: Math.max(0, TICKET_SLIP_LIMIT - rows.length),
      slip: last ? { status: last.status, at: last.createdAt.toISOString() } : null,
    };
  } catch (e) {
    console.error("[ticket.slip] state", errName(e));
    return nope("UNKNOWN");
  }
}

/**
 * ลูกค้าส่งสลิปของออเดอร์ค้างจ่ายของตัวเอง · ไม่ throw · ผลไม่มี id ภายใน
 *   token ไม่พบ/ต้นทาง STAFF ⇒ NOT_FOUND · สวิตช์ปิด ⇒ FORBIDDEN · ไม่ PENDING ⇒ STATE_CONFLICT{status} · ยอด 0 ⇒ NO_PAYMENT_NEEDED · ไฟล์เสีย ⇒ VALIDATION ·
 *   ครบ 5 ใบ ⇒ STATE_CONFLICT{reason:"SLIP_LIMIT"}
 * existing: true = คำตอบมาจากใบเดิมที่ยังไม่ถูกปฏิเสธ — ไฟล์ที่ส่งครั้งนี้ไม่ถูกเก็บ (c2 r1 m3)
 * สลิปที่ยังไม่ถูกปฏิเสธมีได้ใบเดียวต่อออเดอร์: กุญแจกันซ้ำ = ช่องที่ (จำนวนใบที่ถูกปฏิเสธ) — ส่งซ้ำ/พร้อมกัน ⇒ คืนใบเดิม · ช่อง 0–4 ⇒ เพดาน 5 กันแข่งด้วยดัชนี unique ของกุญแจ
 */
export async function submitTicketSlip(gIn: unknown, token: unknown, file: TicketSlipFile, opts: TicketSlipOpts = {}): Promise<{ ok: true; slip: PublicSlipView; existing?: true } | TicketSlipFail> {
  try {
    const g = gateOf(gIn);
    if (!g || !tokenOk(token)) return nope("NOT_FOUND");
    const o = await orderByToken(g, token);
    if (!o || sourceOf(o) === "STAFF") return nope("NOT_FOUND");
    const sw = await resolveSettings({ tenantId: g.tenantId }, [SLIP_KEY], { unitId: g.unitId });
    if (sw[SLIP_KEY]?.value !== true) return nope("FORBIDDEN", { reason: "SLIP_NOT_ENABLED" });
    if (o.status !== "PENDING") return nope("STATE_CONFLICT", { status: o.status });
    if (o.totalSatang <= 0) return nope("NO_PAYMENT_NEEDED");
    const deps = isRec(opts.deps) ? opts.deps : {};

    let slip: SlipLite | null = null;
    let existing = false;
    for (let i = 0; i < TICKET_SLIP_LIMIT && !slip; i++) {
      const rows = await slipsOf(g, o.id);
      const live = rows.find((s) => s.status !== "REJECTED");
      if (live) {
        slip = live;
        existing = true;
        break;
      }
      if (rows.length >= TICKET_SLIP_LIMIT) return nope("STATE_CONFLICT", { reason: "SLIP_LIMIT" });
      const r = await submitSlip(
        { tenantId: g.tenantId },
        {
          unitId: g.unitId,
          domain: "TICKET",
          refType: "TICKET_ORDER",
          refId: o.id,
          file,
          expectedSatang: o.totalSatang,
          idempotencyKey: `tk-slip:${createHash("sha256").update(`${g.unitId}:${o.id}:slot${rows.length}`).digest("hex").slice(0, 48)}`,
          ...(typeof opts.qrPayload === "string" && opts.qrPayload ? { qrPayload: opts.qrPayload } : {}),
        },
        { ...(typeof deps.put === "function" ? { put: deps.put } : {}), ...(typeof deps.del === "function" ? { del: deps.del } : {}), policy: { maxAgeHours: TICKET_SLIP_MAX_AGE_HOURS } },
      );
      if (r.ok) slip = (await slipsOf(g, o.id)).find((s) => s.id === r.slipId) ?? null;
      else if (r.code !== "IDEMPOTENCY_CONFLICT") {
        // ช่องนี้มีคนส่งพร้อมกันไปแล้ว (IDEMPOTENCY_CONFLICT) ⇒ อ่านใหม่: ได้ใบที่รอตรวจ หรือช่องถัดไปถ้าใบนั้นถูกตีซ้ำทันที
        if (r.code === "VALIDATION") return nope("VALIDATION", { fields: ["file"] });
        return nope(r.code === "NOT_FOUND" || r.code === "STORAGE_NOT_CONFIGURED" ? r.code : "UNKNOWN");
      }
    }
    if (!slip) return nope("BUSY");
    await extendHoldOnce(g, o.id);
    if (slip.status === "PENDING" || slip.status === "NEEDS_REVIEW") await notifySlipWaiting(g, o.id, slip.id);
    if (slip.status === "AUTO_APPROVED") {
      // ลงเงินทันที (ลูกค้าเห็นผลเลย) · event ในคิวเป็นตัวสำรอง (idempotent ต่อสลิป) + ปลุกคิว ไม่รอ cron
      try {
        await onTicketSlipApproved({ tenantId: g.tenantId, payload: { slipId: slip.id } });
      } catch (e) {
        await logOps("WARN", "ticket.slip", "ลงเงินจากสลิปที่อนุมัติอัตโนมัติไม่สำเร็จ — คิวจะลองใหม่", { tenantId: g.tenantId, detail: `${o.id} ${errCode(e)}` }).catch(() => undefined);
      }
      await wakeQueue();
    }
    // r1 (MAJOR-2) ▸ อัปรูป + ตัวตรวจใช้หลายวินาที — ออเดอร์ถูกยกเลิก/หมดเวลาระหว่างนั้น ⇒ บอกความจริง ไม่ตอบ ok · slipReceived = ร้านมีสลิปใบนี้ให้ตรวจ ◂
    const after = await orderByToken(g, token);
    if (after?.status === "CANCELLED") return nope("STATE_CONFLICT", { status: "CANCELLED", slipReceived: slip.status !== "REJECTED" });
    return { ok: true, slip: { status: slip.status, at: slip.createdAt.toISOString() }, ...(existing ? { existing: true as const } : {}) };
  } catch (e) {
    console.error("[ticket.slip] submit", errName(e));
    return nope("UNKNOWN");
  }
}

async function wakeQueue(): Promise<void> {
  try {
    (await import("@/lib/outbox-consumers")).scheduleDrain(); // โหลดตอนใช้ — ไฟล์นั้นโหลดโมดูลนี้ (วงโหลด)
  } catch (e) {
    console.error("[ticket.slip] wake", errName(e));
  }
}

const WAITING_NOTIFIED_AUDIT = "ticket.slip.waiting.notified";
/**
 * K1.3 b2a (มติ Q4) ▸ สลิปเข้าคิว ⇒ แจ้งเตือนในแอปถึงผู้มีสิทธิ์ตรวจสลิปของหน่วยนี้ ครั้งเดียวต่อสลิป (ล็อกต่อสลิป + audit ในธุรกรรมเดียว แบบ onTicketPaidAfterCancel)
 *   ไม่มีเลขออเดอร์/ชื่อ/เบอร์ — รายละเอียดอยู่ในคิว · ล้ม ⇒ log ไม่ทำให้การส่งสลิปพลาด (ส่งซ้ำแล้วแจ้งได้อีก) ◂
 */
async function notifySlipWaiting(g: Gate, orderId: string, slipId: string): Promise<void> {
  try {
    const none = await tenantDb(g).$transaction(async (t): Promise<boolean> => {
      const tx = t as unknown as Tx;
      await tx.$executeRaw`SET LOCAL lock_timeout = '3s'`; // อยู่ในคำขอของลูกค้า — ห้ามรอล็อกยาว (เกิน ⇒ log ข้างล่าง ส่งสลิปยังสำเร็จ)
      await tx.$queryRaw`SELECT count(*)::int AS n FROM (SELECT pg_advisory_xact_lock(hashtextextended(${`${WAITING_NOTIFIED_AUDIT}:${g.tenantId}:${slipId}`}::text, 0))) q`;
      const [o] = await tx.$queryRaw<{ unitName: string; totalSatang: number; until: Date | null; done: boolean }[]>`
        SELECT u."name" AS "unitName", o."totalSatang", h."expiresAt" AS "until",
               EXISTS (SELECT 1 FROM "AuditLog" a WHERE a."tenantId" = o."tenantId" AND a."action" = ${WAITING_NOTIFIED_AUDIT} AND a."targetId" = ${slipId}) AS "done"
          FROM "TicketOrder" o JOIN "BusinessUnit" u ON u."id" = o."unitId" AND u."tenantId" = o."tenantId"
          LEFT JOIN "TicketHold" h ON h."id" = o."holdId" AND h."tenantId" = o."tenantId" AND h."status" = 'ACTIVE'
         WHERE o."id" = ${orderId} AND o."tenantId" = ${g.tenantId} AND o."unitId" = ${g.unitId}`;
      if (!o || o.done) return false;
      const members = await tx.membership.findMany({ where: { tenantId: g.tenantId, acceptedAt: { not: null } }, select: { userId: true, role: true, unitAccess: true, permissions: true } });
      const can = (m: (typeof members)[number]) =>
        evaluate({ role: m.role, unitAccess: Array.isArray(m.unitAccess) ? m.unitAccess.filter((x): x is string => typeof x === "string") : [], permissions: isRec(m.permissions) ? m.permissions : {} }, { module: "payments", action: SLIP_REVIEW_KEY, unitId: g.unitId });
      const ids = [...new Set(members.filter(can).map((m) => m.userId))];
      if (!ids.length) return true; // ไม่มีผู้รับ ⇒ ไม่จดว่าแจ้งแล้ว
      const hold = o.until ? ` · กันที่นั่งไว้ถึง ${new Date(o.until.getTime() + 7 * 3_600_000).toISOString().slice(11, 16)} น.` : "";
      const body = `${o.unitName} · ยอดออเดอร์ ${formatBaht(Number(o.totalSatang), { decimals: true })}${hold} · เปิดเมนูตั๋ว › สลิป เพื่อตรวจ`;
      await tx.appNotification.createMany({ data: ids.map((recipientUserId) => ({ tenantId: g.tenantId, recipientUserId, title: "มีสลิปค่าตั๋วรอตรวจ", body })) });
      await tx.auditLog.create({ data: { tenantId: g.tenantId, unitId: g.unitId, actorType: "SYSTEM", action: WAITING_NOTIFIED_AUDIT, targetType: "PaymentSlip", targetId: slipId, after: { orderId, slipId } } });
      return false;
    });
    if (none) await logOps("WARN", "ticket.slip", "มีสลิปค่าตั๋วรอตรวจ แต่หน่วยนี้ไม่มีผู้มีสิทธิ์ตรวจสลิปให้แจ้งเตือน", { tenantId: g.tenantId, detail: `slip=${slipId}` });
  } catch (e) {
    await logOps("WARN", "ticket.slip", "แจ้งเตือนสลิปรอตรวจไม่สำเร็จ — สลิปยังอยู่ในคิว", { tenantId: g.tenantId, detail: `slip=${slipId} ${errName(e)}` }).catch(() => undefined);
  }
}

/**
 * OQ286 Q1: ยืดเวลาถือ = เวลาส่งของ "สลิปใบแรกที่รับไว้" (ไม่ถูกตีซ้ำทันทีตอนส่ง) + 120 นาที ไม่เกินเวลาเริ่มรอบ/ปิดขาย · ไม่หดเวลาเดิม
 *   ครั้งเดียวต่อออเดอร์โดยสูตร: ใบถัดไป/ส่งซ้ำ/โปรเซสตายกลางทาง ⇒ ค่าเดิมเสมอ (ไม่ต้องมีธง) · คำสั่งเดียว CAS hold ACTIVE ∧ ออเดอร์ PENDING —
 *   ตัวกวาดตรวจ expiresAt ซ้ำใน CAS ของตัวเอง ⇒ ผู้ชนะเดียว · ตัวนับไม่ขยับ (ที่ยังนับใน held) · ล้ม ⇒ log ไม่ทำให้การส่งสลิปพลาด
 */
async function extendHoldOnce(g: Gate, orderId: string): Promise<void> {
  try {
    const [x] = await raw(g).$queryRaw<{ holdId: string; eventId: string; saleMode: string; startsAt: Date; endsAt: Date | null; cutoffAt: Date | null; firstAt: Date | null }[]>`
      SELECT h."id" AS "holdId", e."id" AS "eventId", e."saleMode", s."startsAt", s."endsAt", s."cutoffAt",
             (SELECT min(p."createdAt") FROM "PaymentSlip" p
               WHERE p."tenantId" = o."tenantId" AND p."unitId" = o."unitId" AND p."domain" = 'TICKET' AND p."refType" = 'TICKET_ORDER' AND p."refId" = o."id"
                 AND (p."status" <> 'REJECTED' OR p."checks" -> 'decided' IS NOT NULL)) AS "firstAt"
        FROM "TicketOrder" o
        JOIN "TicketHold" h ON h."id" = o."holdId" AND h."tenantId" = o."tenantId" AND h."unitId" = o."unitId" AND h."status" = 'ACTIVE'
        JOIN "TicketSession" s ON s."id" = h."sessionId" AND s."tenantId" = o."tenantId" AND s."unitId" = o."unitId" AND s."status" <> 'CANCELLED'
        JOIN "TicketEvent" e ON e."id" = s."eventId" AND e."tenantId" = o."tenantId" AND e."unitId" = o."unitId" AND e."status"::text <> 'CANCELLED'
       WHERE o."id" = ${orderId} AND o."tenantId" = ${g.tenantId} AND o."unitId" = ${g.unitId} AND o."status" = 'PENDING'`;
    if (!x?.firstAt) return;
    const k2 = (await resolveSettings({ tenantId: g.tenantId }, [K2_KEY], { unitId: g.unitId, productId: x.eventId }))[K2_KEY]?.value;
    const cutoff = effectiveCutoffOf(x, x.saleMode, typeof k2 === "number" ? k2 : 0).getTime();
    const cap = x.saleMode === SALE_MODE_OPEN_DATED ? cutoff : Math.min(cutoff, x.startsAt.getTime());
    const until = new Date(Math.min(x.firstAt.getTime() + TICKET_SLIP_HOLD_MIN * 60_000, cap)).toISOString();
    await raw(g).$executeRaw`
      UPDATE "TicketHold" h SET "expiresAt" = ${until}::timestamp, "updatedAt" = now()
       WHERE h."id" = ${x.holdId} AND h."tenantId" = ${g.tenantId} AND h."unitId" = ${g.unitId} AND h."status" = 'ACTIVE' AND h."expiresAt" < ${until}::timestamp
         AND EXISTS (SELECT 1 FROM "TicketOrder" o WHERE o."id" = ${orderId} AND o."tenantId" = ${g.tenantId} AND o."unitId" = ${g.unitId} AND o."status" = 'PENDING')`;
  } catch (e) {
    await logOps("WARN", "ticket.slip", "ยืดเวลาถือที่หลังรับสลิปไม่สำเร็จ — ออเดอร์อาจหมดเวลาก่อนร้านตรวจสลิป", { tenantId: g.tenantId, detail: `${orderId} ${errName(e)}` }).catch(() => undefined);
  }
}

// ═══════════════════════ consumer: payment.slip.approved ═══════════════════════
export type PaidAfterCancelReason = "ORDER_CANCELLED" | "DUPLICATE_PAYMENT" | "EVENT_CANCELLED" | "AMOUNT_SHORT" | "PAY_FAILED";
type SlipRow = { id: string; unitId: string; domain: string; refType: string; refId: string; status: string; amountSatang: number | null; checks: unknown };

/** ยอดที่อนุมัติ + ขาดไหมเทียบยอดออเดอร์: บางส่วน/ไม่รู้ยอด ⇒ ขาดเสมอ · อนุมัติอัตโนมัติ ⇒ ยอมขาดไม่เกิน tolerance ที่ใช้ตัดสินตอนนั้น */
export function approvedOf(s: Pick<SlipRow, "status" | "amountSatang" | "checks">, totalSatang: number): { amountSatang: number; short: boolean } {
  const checks = isRec(s.checks) ? s.checks : {};
  const int = (v: unknown): number | null => (typeof v === "number" && Number.isSafeInteger(v) && v >= 0 ? v : null);
  if (s.status === "AUTO_APPROVED") {
    const amount = int(s.amountSatang);
    const tolerance = int(isRec(checks.policy) ? checks.policy.toleranceSatang : null) ?? 0;
    return { amountSatang: amount ?? 0, short: amount === null || amount + tolerance < totalSatang };
  }
  const decided = isRec(checks.decided) ? checks.decided : {};
  const amount = int(decided.amountSatang) ?? int(s.amountSatang);
  const partial = decided.partial === true || decided.decision === "APPROVE_PARTIAL";
  return { amountSatang: amount ?? 0, short: partial || amount === null || amount < totalSatang };
}

type OrderNow = { status: string; totalSatang: number; paidAt: Date | null; closed: boolean; ownNet: number };
/** สถานะออเดอร์ + หลักฐานว่าสลิปนี้เป็นผู้จ่าย (audit จ่าย − ถอย) จากภาพเดียวกัน */
async function orderNow(g: Gate, orderId: string, slipId: string): Promise<OrderNow | null> {
  const [r] = await raw(g).$queryRaw<OrderNow[]>`
    SELECT o."status"::text AS "status", o."totalSatang", o."paidAt",
           (e."status"::text = 'CANCELLED' OR COALESCE(s."status", '') = 'CANCELLED') AS "closed",
           (SELECT COALESCE(sum(CASE WHEN a."action" = ${PAID_BY_SLIP_AUDIT} THEN 1 ELSE -1 END), 0)::int FROM "AuditLog" a
             WHERE a."tenantId" = o."tenantId" AND a."action" IN (${PAID_BY_SLIP_AUDIT}, ${PAID_BY_SLIP_REVERTED_AUDIT}) AND a."targetId" = o."id" AND a."after" ->> 'slipId' = ${slipId}) AS "ownNet"
      FROM "TicketOrder" o
      JOIN "TicketEvent" e ON e."id" = o."eventId" AND e."tenantId" = o."tenantId"
      LEFT JOIN "TicketSession" s ON s."id" = o."sessionId" AND s."tenantId" = o."tenantId"
     WHERE o."id" = ${orderId} AND o."tenantId" = ${g.tenantId} AND o."unitId" = ${g.unitId}`;
  return r ? { ...r, totalSatang: Number(r.totalSatang), ownNet: Number(r.ownNet) } : null;
}
/** ออเดอร์ PAID ของหน่วยที่ผูก POS แต่ยังไม่มีบิล (คีย์บิลเดียวกับ service.markPaid) */
async function billMissing(g: Gate, orderId: string, o: OrderNow): Promise<boolean> {
  if (o.status !== "PAID" || o.totalSatang <= 0 || !(await systemForUnit(g.tenantId, g.unitId, "POS"))) return false;
  return (await pos.saleStatusByKey(g.tenantId, `ticket-sale-${orderId}`)) === null;
}
const IN_FLIGHT_MS = 60_000;
const IN_FLIGHT_WAIT_MS = 5_000;

type Verdict = { kind: "GONE" | "DONE" | "IN_FLIGHT" } | { kind: "PAY"; order: OrderNow } | { kind: "REFUSE"; reason: PaidAfterCancelReason };
async function judge(g: Gate, slip: SlipRow): Promise<Verdict> {
  let o = await orderNow(g, slip.refId, slip.id);
  // PAID เพิ่งเกิดแต่ยังไม่มีบิล = อีกคำเรียก (ร้านกด / ทางลงเงินทันที) อยู่ระหว่างออกบิล ซึ่งถอยเป็น PENDING ได้ถ้า POS ล้ม ⇒ ห้ามสรุปตอนนี้: รอสั้น ๆ แล้วให้คิวลองใหม่
  const until = Date.now() + IN_FLIGHT_WAIT_MS;
  let missing = o !== null && (await billMissing(g, slip.refId, o));
  while (o && missing && o.paidAt && Date.now() - o.paidAt.getTime() < IN_FLIGHT_MS) {
    if (Date.now() >= until) return { kind: "IN_FLIGHT" };
    await sleep(200);
    o = await orderNow(g, slip.refId, slip.id);
    missing = o !== null && (await billMissing(g, slip.refId, o));
  }
  if (!o) return { kind: "GONE" };
  if (o.ownNet > 0) {
    if (missing) await logOps("ERROR", "ticket.slip", "ออเดอร์ตั๋วจ่ายด้วยสลิปแล้วแต่ไม่มีบิล POS — ตรวจและออกบิลด้วยมือ", { tenantId: g.tenantId, detail: `${slip.refId} slip=${slip.id}` });
    return { kind: "DONE" };
  }
  if (o.status === "CANCELLED") return { kind: "REFUSE", reason: "ORDER_CANCELLED" };
  if (o.status !== "PENDING") return { kind: "REFUSE", reason: "DUPLICATE_PAYMENT" };
  if (o.closed) return { kind: "REFUSE", reason: "EVENT_CANCELLED" };
  if (approvedOf(slip, o.totalSatang).short) return { kind: "REFUSE", reason: "AMOUNT_SHORT" };
  return { kind: "PAY", order: o };
}

/**
 * สลิปตั๋วที่อนุมัติแล้ว ⇒ รับเงินออเดอร์ (§3.7) · ไม่ใช่ของตั๋ว/ยังไม่อนุมัติ/ไม่พบออเดอร์ในร้าน+หน่วยของสลิป ⇒ จบเงียบ ·
 *   ลงเงินไม่ได้เพราะสถานะ ⇒ ticket.order.paidAfterCancel (คีย์ต่อสลิป) · ลงเงินล้มและออเดอร์ยังค้าง ⇒ throw ให้คิวลองใหม่ · ไม่ดูสวิตช์ (Q3)
 * r1 (MAJOR-1): คิวลองไม่เกิน 5 ครั้งแล้วเลิกถาวร ⇒ ครั้งสุดท้ายแจ้งร้านเหตุ PAY_FAILED ก่อน throw (ไม่งั้นเงินเข้า ไม่มีตั๋ว ไม่มีใครรู้)
 */
export async function onTicketSlipApproved(evt: { id?: string; tenantId: string; payload: unknown }): Promise<void> {
  const slipId = isRec(evt.payload) ? evt.payload.slipId : null;
  if (typeof evt.tenantId !== "string" || !evt.tenantId || typeof slipId !== "string" || !slipId) return;
  const [slip] = await (tenantDb({ tenantId: evt.tenantId }) as unknown as Tx).$queryRaw<SlipRow[]>`
    SELECT "id", "unitId", "domain", "refType", "refId", "status", "amountSatang", "checks" FROM "PaymentSlip" WHERE "tenantId" = ${evt.tenantId} AND "id" = ${slipId}`;
  if (!slip || slip.domain !== "TICKET" || slip.refType !== "TICKET_ORDER" || (slip.status !== "APPROVED" && slip.status !== "AUTO_APPROVED")) return;
  const g: Gate = { tenantId: evt.tenantId, unitId: slip.unitId };

  let v: Verdict;
  try {
    v = await applySlip(g, slip);
  } catch (e) {
    const last = await lastAttempt(g.tenantId, evt.id);
    await logOps("ERROR", "ticket.slip", last ? "ลงเงินจากสลิปที่อนุมัติแล้วไม่สำเร็จครบทุกครั้ง — แจ้งร้านให้กดรับเงินเอง" : "ลงเงินจากสลิปที่อนุมัติแล้วไม่สำเร็จ — คิวจะลองใหม่", { tenantId: g.tenantId, detail: `${slip.refId} slip=${slip.id} ${errCode(e)}` }).catch(() => undefined);
    if (last) {
      try {
        await emitUnapplied(g, slip, "PAY_FAILED");
      } catch (e2) {
        console.error("[ticket.slip] pay-failed notice", errName(e2));
      }
    }
    throw e;
  }
  if (v.kind === "GONE") {
    await logOps("WARN", "ticket.slip", "สลิปตั๋วที่อนุมัติแล้วไม่พบออเดอร์ในสาขาของสลิป — ไม่ลงเงิน", { tenantId: g.tenantId, detail: `slip=${slip.id}` }).catch(() => undefined);
    return;
  }
  if (v.kind === "REFUSE") await emitUnapplied(g, slip, v.reason);
}

/** ลงเงินหนึ่งรอบ · throw = ยังไม่จบ ให้คิวลองใหม่ */
async function applySlip(g: Gate, slip: SlipRow): Promise<Verdict> {
  let v = await judge(g, slip);
  if (v.kind === "PAY") {
    const { amountSatang } = approvedOf(slip, v.order.totalSatang);
    let err: unknown = null;
    try {
      await markPaid(g, slip.refId, { claimed: false }, { tender: "PROMPTPAY", slip: { slipId: slip.id, amountSatang } });
    } catch (e) {
      err = e;
    }
    // ผลจริงอ่านจากฐานเสมอ (แพ้แข่งร้านกด/ตัวกวาด · งานถูกยกเลิกก่อน claim · POS โยนแต่มีบิลแล้ว · ถอยเป็น PENDING)
    v = await judge(g, slip);
    if (v.kind === "PAY") throw err ?? new Error("TICKET_SLIP_NOT_APPLIED");
  }
  if (v.kind === "IN_FLIGHT") throw new Error("TICKET_SLIP_PAYMENT_IN_FLIGHT");
  return v;
}

/** = MAX_ATTEMPTS ของ core/outbox.ts (ไม่ export) — attempts ในแถวนับเฉพาะครั้งที่ล้มไปแล้ว ⇒ กำลังทำครั้งสุดท้ายเมื่อ attempts ≥ 4 */
const OUTBOX_MAX_ATTEMPTS = 5;
/** คำเรียกนี้เป็นครั้งสุดท้ายของคิวไหม · เรียกตรง (ไม่มีแถว event) ⇒ ไม่ใช่ · อ่านไม่ได้ ⇒ ไม่ใช่ */
async function lastAttempt(tenantId: string, eventId: string | undefined): Promise<boolean> {
  if (!eventId) return false;
  try {
    const r = await tenantDb({ tenantId }).outboxEvent.findFirst({ where: { id: eventId, tenantId }, select: { attempts: true } });
    return r !== null && r.attempts >= OUTBOX_MAX_ATTEMPTS - 1;
  } catch (e) {
    console.error("[ticket.slip] attempts", errName(e));
    return false;
  }
}

/** event เงินที่ลงออเดอร์ไม่ได้ · คีย์ต่อสลิป · PAY_FAILED คีย์แยก (ออเดอร์อาจถูกยกเลิกตามมา ⇒ ORDER_CANCELLED ต้องแจ้งได้อีก) */
async function emitUnapplied(g: Gate, slip: SlipRow, reason: PaidAfterCancelReason): Promise<void> {
  try {
    await emitOutboxOutsideTx({
      tenantId: g.tenantId,
      unitId: g.unitId,
      type: PAID_AFTER_CANCEL_EVENT,
      idempotencyKey: `${PAID_AFTER_CANCEL_EVENT}#${slip.id}${reason === "PAY_FAILED" ? "#PAY_FAILED" : ""}`,
      payload: { orderId: slip.refId, unitId: g.unitId, slipId: slip.id, reason, amountSatang: approvedOf(slip, 0).amountSatang },
    });
  } catch (e) {
    if (!isUnique(e)) throw e; // เขียนพร้อมกันด้วยคีย์เดียวกัน = มีแล้ว
  }
}

// ═══════════════════════ consumer: ticket.order.paidAfterCancel ═══════════════════════
const NOTICE_TITLE = "เงินค่าตั๋วออนไลน์ยังไม่ลงออเดอร์ — ตรวจก่อนคืนเงิน";
function noticeBody(reason: PaidAfterCancelReason, code: string, amountSatang: number, totalSatang: number): string {
  const head = `ออเดอร์ ${code} · ยอดตามสลิป ${formatBaht(amountSatang, { decimals: true })}`;
  if (reason === "DUPLICATE_PAYMENT") return `${head} · ออเดอร์นี้บันทึกรับเงินไปแล้ว อาจเป็นเงินก้อนเดียวกัน — ตรวจว่าโอนสองครั้งจริงก่อนคืนเงิน`;
  if (reason === "AMOUNT_SHORT") return `${head} น้อยกว่ายอดออเดอร์ ${formatBaht(totalSatang, { decimals: true })} · ยังไม่ออกตั๋ว — ติดต่อลูกค้า และตรวจยอดกับบัญชีก่อนคืนเงิน`;
  if (reason === "EVENT_CANCELLED") return `${head} · งานหรือรอบนี้ถูกยกเลิก จึงไม่ออกตั๋ว — ตรวจยอดกับบัญชีก่อนคืนเงินให้ลูกค้า`;
  if (reason === "PAY_FAILED") return `${head} · อนุมัติสลิปแล้วแต่ลงเงินไม่สำเร็จ กดรับเงินที่ออเดอร์นี้ก่อนหมดเวลาถือที่ (ถ้าขึ้นว่าชำระแล้ว ให้ตรวจบิล)`;
  return `${head} · ออเดอร์ถูกยกเลิกไปก่อนแล้ว จึงไม่ออกตั๋ว — ตรวจยอดกับบัญชีก่อนคืนเงินให้ลูกค้า`;
}
const REASONS: readonly PaidAfterCancelReason[] = ["ORDER_CANCELLED", "DUPLICATE_PAYMENT", "EVENT_CANCELLED", "AMOUNT_SHORT", "PAY_FAILED"];

/** แจ้งเตือนในแอปถึงเจ้าของร้านทุกคน ครั้งเดียวต่อสลิป (PAY_FAILED นับแยกอีกหนึ่งครั้ง) (OQ286 Q4 · ล็อกต่อสลิป + audit ในธุรกรรมเดียว) · เลขออเดอร์ + ยอด + เหตุ ไม่มีชื่อ/เบอร์ */
export async function onTicketPaidAfterCancel(evt: { tenantId: string; payload: unknown }): Promise<void> {
  const p = isRec(evt.payload) ? evt.payload : {};
  const { orderId, unitId, slipId, amountSatang } = p;
  const reason = REASONS.find((x) => x === p.reason);
  if (!reason || typeof orderId !== "string" || typeof unitId !== "string" || typeof slipId !== "string" || typeof amountSatang !== "number") return;
  const tenantId = evt.tenantId;
  const noOwner = await tenantDb({ tenantId, unitId }).$transaction(async (t): Promise<boolean> => {
    const tx = t as unknown as Tx;
    await tx.$queryRaw`SELECT count(*)::int AS n FROM (SELECT pg_advisory_xact_lock(hashtextextended(${`${NOTIFIED_AUDIT}:${tenantId}:${slipId}`}::text, 0))) q`;
    const [o] = await tx.$queryRaw<{ code: string; totalSatang: number; done: boolean }[]>`
      SELECT COALESCE(o."code", o."orderNo") AS "code", o."totalSatang",
             EXISTS (SELECT 1 FROM "AuditLog" a WHERE a."tenantId" = o."tenantId" AND a."action" = ${NOTIFIED_AUDIT} AND a."targetId" = o."id" AND a."after" ->> 'slipId' = ${slipId}
                        AND (a."after" ->> 'reason' = 'PAY_FAILED') = ${reason === "PAY_FAILED"}) AS "done"
        FROM "TicketOrder" o WHERE o."id" = ${orderId} AND o."tenantId" = ${tenantId} AND o."unitId" = ${unitId}`;
    if (!o || o.done) return false;
    const owners = await tx.membership.findMany({ where: { tenantId, role: "OWNER", acceptedAt: { not: null } }, select: { userId: true }, orderBy: { userId: "asc" } });
    const ids = [...new Set(owners.map((m) => m.userId))];
    const body = noticeBody(reason, o.code, amountSatang, Number(o.totalSatang));
    if (!ids.length) return true; // ไม่มีผู้รับ ⇒ ไม่จดว่าแจ้งแล้ว
    await tx.appNotification.createMany({ data: ids.map((recipientUserId) => ({ tenantId, recipientUserId, title: NOTICE_TITLE, body })) });
    await tx.auditLog.create({ data: { tenantId, unitId, actorType: "SYSTEM", action: NOTIFIED_AUDIT, targetType: "TicketOrder", targetId: orderId, after: { orderId, slipId, reason, amountSatang } } });
    return false;
  });
  if (noOwner) await logOps("ERROR", "ticket.slip", "มีเงินค่าตั๋วที่ลงออเดอร์ไม่ได้ แต่ร้านไม่มีเจ้าของให้แจ้งเตือน", { tenantId, detail: `${orderId} slip=${slipId} ${reason}` }).catch(() => undefined);
}
