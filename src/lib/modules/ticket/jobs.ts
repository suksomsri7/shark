// ─────────────────────────────────────────────────────────────
// ticket/jobs.ts — งาน `ticket.expireHolds` (ทุก 1 นาที · ข้ามร้าน) · RUN TRIPS K1.1
// ใบ ledger/trips-briefs/K1.1-current.md §3.1 + มติผู้คุม รอบ 2 ข้อ 3 · 7 · 9 · สัญญา CC §D.4
//
// 🔴 รับ client จาก platform/minute-jobs.ts (ไม่ import prisma ดิบ · F5 คงเดิม · มติ ร่าง :144)
// 🔴 อ่านรายการครบกำหนดไม่ล็อก ≤ 200 (ดัชนีบางส่วน TicketHold_expiresAt_active_idx) → ธุรกรรมละรอบ (expireSessionHoldsTx: 1a → 1b → 1b′ → 2a → 2b)
//    เวลาตัดสินจากอาร์กิวเมนต์ now (OC-11 · ไม่ใช่ now() ของฐาน) · ทุกคำสั่งผูก tenantId/unitId ของแถว (แยกร้าน · X5)
// 🔴 รับเงินหลังหมดเวลาแต่ก่อนตัวกวาด (markPaid ชนะ) ⇒ hold CONVERTED + แปลง held→sold · บันทึก ops WARN (มติ 2.9 · ห้าม release)
// 🔴 ไม่ปล่อย outbox ticket.* (มติ 2.3) · รอบที่ล้มจดใน failed แล้วข้ามในรอบงานนี้ · เคารพ signal/deadline
// ─────────────────────────────────────────────────────────────
import { logOps } from "@/lib/core/ops";
import { CapacityAbort, expireSessionHoldsTx, type Tx } from "./quota";

export type ExpireHoldsOpts = { signal?: AbortSignal; deadline?: number };
export type ExpireHoldsResult = { expired: number; sessions: number; cancelledOrders: number; converted: number; failed: { sessionId: string; code: string }[] };

const PAGE = 200;
const TX_OPTS = { maxWait: 20_000, timeout: 60_000 } as const;
type Client = { $queryRaw: Tx["$queryRaw"]; $transaction: (fn: (tx: Tx) => Promise<unknown>, opts?: { maxWait?: number; timeout?: number }) => Promise<unknown> };
const stopped = (o?: ExpireHoldsOpts) => o?.signal?.aborted === true || (typeof o?.deadline === "number" && Date.now() >= o.deadline);

export async function expireHolds(client: unknown, now: Date, opts?: ExpireHoldsOpts): Promise<ExpireHoldsResult> {
  const db = client as Client;
  const out: ExpireHoldsResult = { expired: 0, sessions: 0, cancelledOrders: 0, converted: 0, failed: [] };
  const skip = new Set<string>();
  const iso = now.toISOString();
  while (!stopped(opts)) {
    const due = await db.$queryRaw<{ id: string; tenantId: string; unitId: string; sessionId: string }[]>`
      SELECT "id", "tenantId", "unitId", "sessionId" FROM "TicketHold"
       WHERE "status" = 'ACTIVE' AND "expiresAt" <= ${iso}::timestamp AND NOT ("sessionId" = ANY(${[...skip]}::text[]))
       ORDER BY "sessionId", "id" LIMIT ${PAGE}`;
    if (!due.length) break;
    const groups = new Map<string, { tenantId: string; unitId: string; sessionId: string; ids: string[] }>();
    for (const h of due) {
      const k = `${h.tenantId}|${h.unitId}|${h.sessionId}`;
      const grp = groups.get(k) ?? { tenantId: h.tenantId, unitId: h.unitId, sessionId: h.sessionId, ids: [] };
      grp.ids.push(h.id);
      groups.set(k, grp);
    }
    let progressed = false;
    for (const grp of groups.values()) {
      if (stopped(opts)) break;
      const g = { tenantId: grp.tenantId, unitId: grp.unitId };
      try {
        const r = (await db.$transaction(async (tx) => {
          await tx.$executeRaw`SET LOCAL lock_timeout = '5s'`; // รอบแก้ MINOR-3 · ล้ม = failed ของรอบนี้ (รอบงานหน้าลองใหม่)
          return expireSessionHoldsTx(tx, g, grp.sessionId, grp.ids, now);
        }, TX_OPTS)) as Awaited<ReturnType<typeof expireSessionHoldsTx>>;
        out.sessions++;
        out.expired += r.expired;
        out.cancelledOrders += r.cancelledOrders;
        out.converted += r.converted;
        if (r.expired + r.converted > 0) progressed = true;
        else skip.add(grp.sessionId); // ไม่มีแถวที่ CAS ได้ (ถูกยืนยัน/ยกเลิกไปแล้ว) — ไม่วนอ่านซ้ำในรอบงานนี้
        if (r.converted > 0) {
          await logOps("WARN", "ticket.expireHolds", `รับเงินหลังที่ถือหมดเวลา ${r.converted} ออเดอร์ — แปลงเป็นขายแล้ว (ไม่คืนที่)`, { tenantId: g.tenantId, detail: `session=${grp.sessionId}` });
        }
      } catch (e) {
        out.failed.push({ sessionId: grp.sessionId, code: e instanceof CapacityAbort ? e.code : "ERROR" });
        skip.add(grp.sessionId);
      }
    }
    if (!progressed && due.length < PAGE) break;
  }
  if (out.failed.length) {
    await logOps("ERROR", "ticket.expireHolds", `ปล่อยที่ถือหมดเวลาไม่สำเร็จ ${out.failed.length} รอบ`, { detail: out.failed.map((f) => `${f.sessionId}:${f.code}`).join(",").slice(0, 2000) });
  }
  return out;
}
