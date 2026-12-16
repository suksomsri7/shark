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

/** PENDING ที่ยังไม่เคยล้มและอายุไม่ถึงนี้ = กำลังรอคิวตามปกติ (ไม่แสดง) — ตรงกับเกณฑ์ "ค้างผิดปกติ" ของ `outboxHealth` */
export const POSTING_STALE_MS = 15 * 60_000;

export type PostingIssueState = "FAILED" | "RETRYING" | "STUCK";
export const POSTING_STATE_TH: Record<PostingIssueState, string> = { FAILED: "ล้มถาวร (ระบบเลิกลองแล้ว)", RETRYING: "ล้ม — ระบบกำลังลองใหม่", STUCK: "ค้างในคิว" };

export type PostingIssue = {
  id: string;
  type: string;
  labelTh: string;
  blocks: boolean;
  state: PostingIssueState;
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
  const books = await tenantDb({ tenantId: ctx.tenantId }).appSystem.count({ where: { type: "ACCOUNT" } });
  if (books <= 1) return {};
  const links = await tenantDb(ctx).accountSystemLink.findMany({ where: { archivedAt: null }, select: { linkedId: true } });
  const ids = [ctx.systemId, ...links.map((l) => l.linkedId)];
  return { OR: [{ systemId: { in: ids } }, { unitId: { in: ids } }] };
}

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
  const [rows, total, blocking] = await Promise.all([
    db.outboxEvent.findMany({ where, orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: Math.min(Math.max(opts.limit ?? 200, 1), 500), select: { id: true, type: true, status: true, attempts: true, lastError: true, createdAt: true, availableAt: true, payload: true } }),
    db.outboxEvent.count({ where }),
    db.outboxEvent.count({ where: { AND: [where, { type: { in: BLOCKING_TYPES } }] } }),
  ]);
  const issues = rows.map((r) => {
    const meta = POSTING_EVENT_TYPES[r.type]!;
    const state: PostingIssueState = r.status === "FAILED" ? "FAILED" : r.attempts > 0 ? "RETRYING" : "STUCK";
    return {
      id: r.id,
      type: r.type,
      labelTh: meta.labelTh,
      blocks: meta.blocks,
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
 */
export async function countBlockingPostings(ctx: PostingCtx, periodKey: string): Promise<{ count: number; failed: number }> {
  const scope = await scopeWhere(ctx);
  const base = { AND: [scope, { type: { in: BLOCKING_TYPES } }, { createdAt: { lt: monthEndExcl(periodKey) } }] };
  const db = tenantDb({ tenantId: ctx.tenantId });
  const [count, failed] = await Promise.all([
    db.outboxEvent.count({ where: { AND: [base, { status: { in: ["PENDING", "FAILED"] as ("PENDING" | "FAILED")[] } }] } }),
    db.outboxEvent.count({ where: { AND: [base, { status: "FAILED" as const }] } }),
  ]);
  return { count, failed };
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
    // แถว PENDING ที่ availableAt อยู่ในอนาคตแต่ attempts = 0 = drain กำลังถือ lease อยู่ (ยังไม่เคยล้ม) ⇒ ไม่แย่ง
    if (r.status === "PENDING" && r.attempts === 0 && r.availableAt > now) continue;
    const u = await db.outboxEvent.updateMany({
      where: { id: r.id, status: r.status, attempts: r.attempts, availableAt: r.availableAt },
      data: { status: "PENDING", attempts: 0, availableAt: now, lastError: null },
    });
    if (u.count === 1) reset.push(r.id);
  }
  return { reset, skipped: uniq.filter((id) => !reset.includes(id)) };
}

export { ymBkk as postingMonthOf };
