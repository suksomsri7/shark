// posting-queue.ts — audit 1214 B2 (R3 กลาง 9 · R3 กลาง 10) · รายการลงบัญชีจากระบบอื่นที่ค้าง/ล้ม ของสมุดเล่มนี้
//
//   เหตุ: event จากระบบอื่น (ขาย/คืน/ยกเลิกบิล POS · ขายบัตรกำนัล · สลิปมัดจำ · ออเดอร์ออนไลน์ …) ถูกลงบัญชีโดยตัวรับของ outbox
//         (`src/lib/outbox-consumers.ts`) · ล้มครบ 5 ครั้ง (`core/outbox.ts` MAX_ATTEMPTS) = FAILED ไม่มีใครยิงซ้ำ และร้านไม่เห็น
//         → ร้านปิดงวดไปโดยไม่รู้ว่ารายการขายหาย · รายการที่มาช้าหลังปิดงวดตายเงียบ (`gl.assertPeriodOpen` โยน "งวด … ปิดแล้ว")
//
//   ที่นี่: อ่านรายการค้าง/ล้มของสมุด (`listPostingIssues`) · นับรายการที่กันปิดงวด (`countBlockingPostings` — ใช้ในเช็กลิสต์ปิดงวดและตัวปิดงวดอัตโนมัติ) ·
//          รีเซ็ตเพื่อลองใหม่ (`resetPostingEventsForRetry` — ผู้เรียกในชั้นแอปสั่ง `dispatchOutboxNow` ต่อ ⇒ ทางเดียวกับ drain)
//   🔴 การลองใหม่ไม่ลงซ้ำเพราะ (1) รีเซ็ตแบบ CAS ต่อแถว (attempts + availableAt ที่อ่านมา) — กดพร้อมกันสองคน = รีเซ็ตได้ครั้งเดียว ·
//      (2) การประมวลผลผ่าน lease ของ outbox (ผู้ถือ lease เท่านั้นที่ทำงาน) · (3) ตัวรับทุกตัวในรายการนี้ idempotent ต่อคีย์ใบสำคัญ
//      (`PosSale#<id>#PAID` ฯลฯ — `gl` alreadyPosted) ⇒ ลองใหม่หลังลงสำเร็จไปบางส่วนแล้ว = ข้ามส่วนที่ลงแล้ว
//
//   ขอบเขตสมุด: event ของสมุดเองหรือของระบบ/หน่วยที่ผูกกับสมุดนี้ (`AccountSystemLink` linkedId = event.systemId หรือ unitId) ·
//   ร้านที่มีสมุดเล่มเดียว = ทุก event ชนิดลงบัญชีของร้าน (ไม่มีเล่มอื่นให้ลง)
//   audit 1214 RV3 (M2 หมายเหตุหลายสมุด) ▸ event ที่ไม่มีสมุดเล่มไหนอ้างได้ (systemId ของระบบสมาชิก/บัตร · มีแค่ unitId ที่ไม่ได้ผูก) = แสดง/กันปิดในทุกเล่มของร้าน
//     (ไม่ซ่อน — เดิมหายจากทุกเล่ม) ◂
//
//   audit 1214 RV3 (M2) ▸ อะไร "กันปิดงวด" (countBlockingPostings · listPostingIssues.blocking):
//     · ชนิดที่ลงบัญชี (blocks) · PENDING/FAILED · **ยังไม่รับทราบ** (ackAt ว่าง) · **ไม่ใช่ "ไม่มี consumer"** (กดลองใหม่ไม่ช่วย — ปัญหาของการ deploy ไม่ใช่ของงวด)
//     · วันลงบัญชีของ event (≈ เดือนที่ event เกิด ตามเวลาไทย — ตัวรับลงวันที่ของรายการต้นทางซึ่งเกิดพร้อม event) อยู่ ≤ งวดที่จะปิด **และงวดนั้นยังไม่ปิด**
//       ⇒ event ของงวดที่ปิดไปแล้ว (error = "งวด … ปิดแล้ว") ไม่กันงวดถัด ๆ ไปตลอดกาล แต่ยังอยู่ในรายการให้เห็น/ลองใหม่/รับทราบ
//     · ทางออกของรายการที่ลงไม่ได้จริง = "รับทราบ" (ต้องมีเหตุผล · สิทธิ์ account.period.close · audit `account.posting.ack` ผู้กดจริง) —
//       ไม่มี "ลงในงวดปัจจุบัน" เพราะตัวรับทุกตัวลงวันที่ตามรายการต้นทาง (บิล/สลิป/บัตร) ไม่มีตัวไหนรับวันที่ใหม่ได้อย่างปลอดภัย
import { tenantDb } from "@/lib/core/db";

export type PostingCtx = { tenantId: string; systemId: string };

/** ชนิด event ที่ตัวรับลงบัญชี (blocks = ล้มแล้วสมุดขาดรายการ ⇒ กันปิดงวด) หรือแจ้งระบบอื่นจากการลงบัญชี (blocks = false · แสดงให้เห็นอย่างเดียว) */
export const POSTING_EVENT_TYPES: Record<string, { labelTh: string; blocks: boolean }> = {
  "pos.sale.paid": { labelTh: "บิลขายหน้าร้าน (POS) → ลงบัญชีขาย", blocks: true },
  "pos.sale.refunded": { labelTh: "คืนเงินบิล POS → กลับรายการขาย", blocks: true },
  "pos.sale.voided": { labelTh: "ยกเลิกบิล POS → กลับรายการขาย", blocks: true },
  "giftcard.sold": { labelTh: "ขายบัตรกำนัล → เงินรับล่วงหน้า (2110)", blocks: true },
  "payment.slip.approved": { labelTh: "สลิปโอนที่อนุมัติ → รับมัดจำ/ชำระ (จอง · หอ · โรงแรม)", blocks: true },
  "shop.order.paid": { labelTh: "ออเดอร์ออนไลน์ชำระแล้ว → บิลขาย", blocks: true },
  "hotel.deposit.refund_due": { labelTh: "คืนมัดจำส่วนเกินหลังเช็กเอาต์โรงแรม (ยังไม่ได้คืน)", blocks: false },
  "hr.payroll.paid": { labelTh: "จ่ายเงินเดือน → ปิดคอมมิชชันใน CRM", blocks: false },
  "account.payment.recorded": { labelTh: "รับ/จ่ายชำระ → แจ้ง CRM", blocks: false },
  "account.invoice.paid": { labelTh: "ใบแจ้งหนี้ชำระครบ → แจ้ง CRM/บอร์ดงาน", blocks: false },
  "account.payment.voided": { labelTh: "ยกเลิกการชำระ → แจ้ง CRM", blocks: false },
  "account.document.voided": { labelTh: "ยกเลิกเอกสาร → แจ้ง CRM", blocks: false },
};
const TYPES = Object.keys(POSTING_EVENT_TYPES);
const BLOCKING_TYPES = TYPES.filter((t) => POSTING_EVENT_TYPES[t]!.blocks);

/** audit 1214 RV3 (M2) ▸ ข้อความของ outbox เมื่อไม่มีตัวรับ (core/outbox.ts) */
const NO_CONSUMER_PREFIX = "ไม่มี consumer";
export const isNoConsumerError = (e: string | null | undefined): boolean => (e ?? "").startsWith(NO_CONSUMER_PREFIX);
const notNoConsumer = { OR: [{ lastError: null }, { NOT: { lastError: { startsWith: NO_CONSUMER_PREFIX } } }] };

/** PENDING ที่ยังไม่เคยล้มและอายุไม่ถึงนี้ = กำลังรอคิวตามปกติ (ไม่แสดง) — ตรงกับเกณฑ์ "ค้างผิดปกติ" ของ `outboxHealth` */
export const POSTING_STALE_MS = 15 * 60_000;

export type PostingIssueState = "FAILED" | "RETRYING" | "STUCK" | "ACKED";
export const POSTING_STATE_TH: Record<PostingIssueState, string> = { FAILED: "ล้มถาวร (ระบบเลิกลองแล้ว)", RETRYING: "ล้ม — ระบบกำลังลองใหม่", STUCK: "ค้างในคิว", ACKED: "รับทราบแล้ว (ไม่กันปิดงวด)" };

export type PostingIssue = {
  id: string;
  type: string;
  labelTh: string;
  /** audit 1214 RV3 (M2) ▸ กันปิดงวดอยู่ตอนนี้ (ชนิดลงบัญชี · ยังไม่รับทราบ · ไม่ใช่ไม่มีตัวรับ · งวดของ event ยังไม่ปิด) */
  blocks: boolean;
  /** ชนิดนี้ลงบัญชี (ล้ม = สมุดขาดรายการ) */
  postsToBook: boolean;
  state: PostingIssueState;
  /** รับทราบแล้ว: เวลา · ผู้กด · เหตุผล */
  ack: { at: Date; byId: string | null; reason: string | null } | null;
  /** เดือนของ event (เวลาไทย) และงวดนั้นปิดแล้วไหม */
  periodKey: string;
  periodClosed: boolean;
  stateTh: string;
  attempts: number;
  lastError: string | null;
  /** คำแนะนำไทยตามสาเหตุ (งวดปิด · วันที่ล็อก · ไม่มีตัวรับ) — null = ลองใหม่ได้เลย */
  hintTh: string | null;
  /** งวดที่ข้อความผิดพลาดอ้างว่าปิดแล้ว (ใช้ทำลิงก์เปิดงวด) */
  closedPeriodKey: string | null;
  createdAt: Date;
  nextTryAt: Date | null;
  /** เลขอ้างอิงจาก payload (saleId / giftCardId / slipId / documentId …) */
  refTh: string | null;
};

const ymBkk = (d: Date) => new Date(d.getTime() + 7 * 3600_000).toISOString().slice(0, 7);
const monthEndExcl = (pk: string) => {
  const [y, m] = pk.split("-").map(Number) as [number, number];
  return new Date(`${m === 12 ? y + 1 : y}-${String(m === 12 ? 1 : m + 1).padStart(2, "0")}-01T00:00:00+07:00`);
};

/** ตัวกรองขอบเขตสมุด (where ของ OutboxEvent) */
async function scopeWhere(ctx: PostingCtx): Promise<Record<string, unknown>> {
  const books = await tenantDb({ tenantId: ctx.tenantId }).appSystem.findMany({ where: { type: "ACCOUNT" }, select: { id: true } });
  if (books.length <= 1) return {};
  const linksOf = async (systemId: string) => (await tenantDb({ tenantId: ctx.tenantId, systemId }).accountSystemLink.findMany({ where: { archivedAt: null }, select: { linkedId: true } })).map((l) => l.linkedId);
  const ids = [ctx.systemId, ...(await linksOf(ctx.systemId))];
  // audit 1214 RV3 (M2) ▸ ไอดีที่สมุดเล่มใดเล่มหนึ่งของร้านอ้างไว้ — event ที่ไม่ตรงไอดีเหล่านี้เลย (ทั้ง systemId และ unitId) = ไม่รู้เล่ม ⇒ ทุกเล่มเห็น ◂
  const claimed = [...new Set([...books.map((b) => b.id), ...(await Promise.all(books.map((b) => linksOf(b.id)))).flat()])];
  return {
    OR: [
      { systemId: { in: ids } },
      { unitId: { in: ids } },
      { AND: [{ OR: [{ systemId: null }, { systemId: { notIn: claimed } }] }, { OR: [{ unitId: null }, { unitId: { notIn: claimed } }] }] },
    ],
  };
}

/** audit 1214 RV3 (M2) ▸ งวดที่ปิดแล้วของสมุด (periodKey) */
async function closedPeriodsOf(ctx: PostingCtx): Promise<Set<string>> {
  return new Set((await tenantDb(ctx).accountPeriod.findMany({ where: { status: "CLOSED" }, select: { periodKey: true } })).map((p) => p.periodKey));
}
const monthStart = (pk: string) => new Date(`${pk}-01T00:00:00+07:00`);
/** where: event ที่เกิดนอกงวดที่ปิดแล้ว */
const outsideClosed = (closed: Set<string>) => [...closed].map((pk) => ({ NOT: { createdAt: { gte: monthStart(pk), lt: monthEndExcl(pk) } } }));
/** where: event ที่กันปิดงวดได้ (ชนิดลงบัญชี · ค้าง/ล้ม · ยังไม่รับทราบ · มีตัวรับ · นอกงวดที่ปิด) */
const blockingWhere = (closed: Set<string>) => ({
  AND: [{ type: { in: BLOCKING_TYPES } }, { status: { in: ["PENDING", "FAILED"] as ("PENDING" | "FAILED")[] } }, { ackAt: null }, notNoConsumer, ...outsideClosed(closed)],
});

function refOf(payload: unknown): string | null {
  if (!payload || typeof payload !== "object") return null;
  const p = payload as Record<string, unknown>;
  for (const k of ["saleId", "giftCardId", "slipId", "documentId", "paymentId", "runId", "orderId", "id"]) {
    const v = p[k];
    if (typeof v === "string" && v) return `${k} ${v}`;
  }
  return null;
}

/** คำแนะนำตามข้อความผิดพลาด — รายการที่มาช้าหลังปิดงวดต้องบอกทางแก้ ไม่ใช่ตายเงียบ */
export function postingHint(lastError: string | null): { hintTh: string | null; closedPeriodKey: string | null } {
  const e = lastError ?? "";
  const closed = e.match(/งวด (\d{4}-\d{2}) ปิดแล้ว/);
  if (closed) return { closedPeriodKey: closed[1]!, hintTh: `งวด ${closed[1]} ปิดไปแล้ว รายการนี้จึงลงไม่ได้ — เปิดงวด ${closed[1]} ที่หน้า "งวดบัญชี" (ต้องมีสิทธิ์เปิดงวด) แล้วกด "ลองใหม่" จากนั้นปิดงวดอีกครั้ง` };
  if (/ถูกล็อกไว้/.test(e)) return { closedPeriodKey: null, hintTh: "วันที่ของรายการอยู่ก่อนวันล็อกข้อมูล — ปลดล็อกที่ ตั้งค่า › นโยบายบัญชี แล้วกด \"ลองใหม่\"" };
  if (/ไม่มี consumer/.test(e)) return { closedPeriodKey: null, hintTh: "ระบบยังไม่มีตัวรับเหตุการณ์ชนิดนี้ — แจ้งผู้ดูแลระบบ (กดลองใหม่ไม่ช่วย)" };
  return { closedPeriodKey: null, hintTh: null };
}

/** รายการค้าง/ล้มของสมุด (ใหม่สุดก่อน · เพดาน limit) + ตัวนับ */
export async function listPostingIssues(
  ctx: PostingCtx,
  opts: { now?: Date; limit?: number } = {},
): Promise<{ issues: PostingIssue[]; total: number; blocking: number }> {
  const now = opts.now ?? new Date();
  const scope = await scopeWhere(ctx);
  const staleBefore = new Date(now.getTime() - POSTING_STALE_MS);
  const where = {
    AND: [scope, { type: { in: TYPES } }, { OR: [{ status: "FAILED" as const }, { status: "PENDING" as const, OR: [{ attempts: { gt: 0 } }, { createdAt: { lt: staleBefore } }] }] }],
  };
  const db = tenantDb({ tenantId: ctx.tenantId });
  const closed = await closedPeriodsOf(ctx);
  const [rows, total, blocking] = await Promise.all([
    db.outboxEvent.findMany({ where, orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: Math.min(Math.max(opts.limit ?? 200, 1), 500), select: { id: true, type: true, status: true, attempts: true, lastError: true, createdAt: true, availableAt: true, payload: true, ackAt: true, ackById: true, ackReason: true } }),
    db.outboxEvent.count({ where }),
    db.outboxEvent.count({ where: { AND: [scope, blockingWhere(closed)] } }),
  ]);
  const issues = rows.map((r) => {
    const meta = POSTING_EVENT_TYPES[r.type]!;
    const state: PostingIssueState = r.ackAt ? "ACKED" : r.status === "FAILED" ? "FAILED" : r.attempts > 0 ? "RETRYING" : "STUCK";
    const periodKey = ymBkk(r.createdAt);
    const periodClosed = closed.has(periodKey);
    return {
      id: r.id,
      type: r.type,
      labelTh: meta.labelTh,
      blocks: meta.blocks && !r.ackAt && !isNoConsumerError(r.lastError) && !periodClosed,
      postsToBook: meta.blocks,
      ack: r.ackAt ? { at: r.ackAt, byId: r.ackById, reason: r.ackReason } : null,
      periodKey,
      periodClosed,
      state,
      stateTh: POSTING_STATE_TH[state],
      attempts: r.attempts,
      lastError: r.lastError,
      ...postingHint(r.lastError),
      createdAt: r.createdAt,
      nextTryAt: r.status === "PENDING" ? r.availableAt : null,
      refTh: refOf(r.payload),
    };
  });
  return { issues, total, blocking };
}

/**
 * จำนวนรายการลงบัญชีที่ยังไม่สำเร็จ (PENDING ทุกอายุ + FAILED) ของชนิดที่กันปิดงวด ซึ่งเกิดก่อนสิ้นงวด periodKey
 * — ใช้ในเช็กลิสต์ปิดงวด (`period-close.periodChecklist` ข้อ POSTINGS · บังคับ) และตัวปิดงวดอัตโนมัติ
 *   PENDING อายุน้อยก็นับ: ปิดงวดตอนนี้ = รายการนั้นตายเมื่อถูกประมวลผล (gl ปฏิเสธงวดที่ปิดแล้ว)
 *   audit 1214 RV3 (M2) ▸ ไม่นับ: event ที่เกิดในงวดที่ปิดแล้ว · รับทราบแล้ว · ไม่มีตัวรับ (ดูหัวไฟล์) ◂
 */
export async function countBlockingPostings(ctx: PostingCtx, periodKey: string): Promise<{ count: number; failed: number }> {
  const scope = await scopeWhere(ctx);
  const closed = await closedPeriodsOf(ctx);
  const base = { AND: [scope, blockingWhere(closed), { createdAt: { lt: monthEndExcl(periodKey) } }] };
  const db = tenantDb({ tenantId: ctx.tenantId });
  const [count, failed] = await Promise.all([
    db.outboxEvent.count({ where: base }),
    db.outboxEvent.count({ where: { AND: [base, { status: "FAILED" as const }] } }),
  ]);
  return { count, failed };
}

export const POSTING_ACK_REASON_MIN = 5;
/**
 * audit 1214 RV3 (M2) — "รับทราบ/ปิดรายการ": event FAILED ของสมุดนี้ที่ลงไม่ได้จริง (เช่น บิลของงวดที่ปิดไปแล้วและตัดสินใจไม่เปิดงวด ·
 *   ลงมือด้วยวิธีอื่นแล้ว) ⇒ เลิกกันปิดงวด · ยังแสดงในรายการเป็น "รับทราบแล้ว" พร้อมผู้กด/เหตุผล · ไม่ลบ/ไม่เปลี่ยนสถานะ outbox
 *   ผู้เรียก (หน้าจอ) ตรวจสิทธิ์ account.period.close + บันทึก audit ผู้กดจริง · CAS ต่อแถว (FAILED + ยังไม่รับทราบ) · ลองใหม่ = ล้างการรับทราบ
 */
export async function acknowledgePostingEvents(ctx: PostingCtx, ids: string[], by: { userId: string; reason: string }, now: Date = new Date()): Promise<{ acked: string[]; skipped: string[]; reasonTooShort?: boolean }> {
  const reason = String(by.reason ?? "").trim().slice(0, 300);
  const uniq = [...new Set(ids.filter((x) => typeof x === "string" && x.length > 0 && x.length <= 40))].slice(0, 200);
  if (reason.length < POSTING_ACK_REASON_MIN) return { acked: [], skipped: uniq, reasonTooShort: true };
  if (uniq.length === 0 || !by.userId) return { acked: [], skipped: uniq };
  const scope = await scopeWhere(ctx);
  const db = tenantDb({ tenantId: ctx.tenantId });
  const rows = await db.outboxEvent.findMany({ where: { AND: [scope, { id: { in: uniq } }, { type: { in: TYPES } }, { status: "FAILED" as const }, { ackAt: null }] }, select: { id: true } });
  const acked: string[] = [];
  for (const r of rows) {
    const u = await db.outboxEvent.updateMany({ where: { id: r.id, status: "FAILED", ackAt: null }, data: { ackAt: now, ackById: by.userId, ackReason: reason } });
    if (u.count === 1) acked.push(r.id);
  }
  return { acked, skipped: uniq.filter((id) => !acked.includes(id)) };
}

/**
 * รีเซ็ต event ของสมุดนี้เพื่อลองใหม่: attempts = 0 · availableAt = ตอนนี้ · status = PENDING
 * CAS ต่อแถว (status + attempts + availableAt ตามที่อ่าน) ⇒ กดพร้อมกัน/แถวที่ drain กำลังถือ lease (availableAt เปลี่ยนแล้ว) = ไม่รีเซ็ตซ้ำ
 * id นอกสมุด/ไม่ใช่ชนิดลงบัญชี/สำเร็จแล้ว = ไม่แตะ · คืน id ที่รีเซ็ตได้จริง (ผู้เรียกส่งต่อให้ `dispatchOutboxNow`)
 */
export async function resetPostingEventsForRetry(ctx: PostingCtx, ids: string[], now: Date = new Date()): Promise<{ reset: string[]; skipped: string[] }> {
  const uniq = [...new Set(ids.filter((x) => typeof x === "string" && x.length > 0 && x.length <= 40))].slice(0, 200);
  if (uniq.length === 0) return { reset: [], skipped: [] };
  const scope = await scopeWhere(ctx);
  const db = tenantDb({ tenantId: ctx.tenantId });
  const rows = await db.outboxEvent.findMany({ where: { AND: [scope, { id: { in: uniq } }, { type: { in: TYPES } }, { status: { in: ["PENDING", "FAILED"] as ("PENDING" | "FAILED")[] } }] }, select: { id: true, status: true, attempts: true, availableAt: true } });
  const reset: string[] = [];
  for (const r of rows) {
    // แถว PENDING ที่ availableAt อยู่ในอนาคต = drain ถือ lease อยู่ (handler กำลังทำงาน) หรือรอรอบ backoff ⇒ ไม่แย่ง
    //   audit 1214 RV3 (S4) ▸ เดิมข้ามเฉพาะ attempts = 0 — แถว RETRYING ที่ถูกถือ lease (availableAt = claim + 6 นาที) ถูกรีเซ็ตแล้ว dispatch ซ้อน
    //   (ตัวรับบัญชีกันด้วยคีย์ แต่ตัวแจ้ง CRM ยิงซ้ำได้) · แยก lease กับ backoff จากแถวไม่ได้ (enum ไม่มี PROCESSING) ⇒ ข้ามทั้งคู่ —
    //   backoff หมดแล้ว drain หยิบเอง / กดใหม่หลังเวลา "รอบถัดไป" · FAILED ไม่มีใครถือ lease (เขียน FAILED ตอนปล่อย lease) ⇒ ลองใหม่ได้ทันที ◂
    if (r.status === "PENDING" && r.availableAt > now) continue;
    const u = await db.outboxEvent.updateMany({
      where: { id: r.id, status: r.status, attempts: r.attempts, availableAt: r.availableAt },
      data: { status: "PENDING", attempts: 0, availableAt: now, lastError: null, ackAt: null, ackById: null, ackReason: null },
    });
    if (u.count === 1) reset.push(r.id);
  }
  return { reset, skipped: uniq.filter((id) => !reset.includes(id)) };
}

export { ymBkk as postingMonthOf };
