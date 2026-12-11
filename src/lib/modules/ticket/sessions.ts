// ─────────────────────────────────────────────────────────────
// ticket/sessions.ts — คำสั่งฝั่งร้านของรอบ/โควตา (K1.2) · รอบ a1: setChannelQuota
// ใบ ledger/trips-briefs/K1.2-current.md §4 · ลำดับล็อก §6 · CC §D.0 §D.5
//
// 🔴 ความหมายของแถวช่องทาง = เพดาน ไม่ใช่การกันที่ (มติรอบ 1 ข้อ 3) · ผลรวม % เกิน 100 ได้ · สิทธิ์ตรวจที่ action (b1) ด้วย ticket.quota.edit
// 🔴 ลำดับ: 1a รอบ FOR UPDATE → (สร้าง (type,"*") ที่ขาด) → 1b แถว (รอบ, ประเภท|ทุกประเภท, กลุ่ม) FOR UPDATE → 1b′ ประเภท (เมื่อเพิ่งสร้างแถว + ซิงก์สำเนา) → เขียน
// 🔴 แถวใหม่นับยอดด้วย ticket_v2_i1c (ที่เดียวของสูตร · ไม่คัดลอกใน TS) ภายใต้ 1a (ไม่มีขายแทรก) · ไม่ throw ต่อผู้เรียก · lock_timeout 5 วิ ⇒ BUSY
// 🔴 ไม่ import prisma ดิบ (tenantDb) · SQL ดิบทุกคำสั่งมี "tenantId" + "unitId"
// ─────────────────────────────────────────────────────────────
import { z } from "zod";
import { tenantDb } from "@/lib/core/db";
import { QUOTA_GROUPS, copyResyncTx, ensureStarRowsTx, lockSessionsTx, lockTypesTx, newId, readTypesTx, type Gate, type Tx } from "./quota";

export type ChannelQuotaRow = { id: string; sessionId: string; ticketTypeId: string | null; channel: string; quota: number; sold: number; held: number };
export type SetChannelQuotaResult =
  | { ok: true; row: ChannelQuotaRow | null }
  | { ok: false; code: "NOT_FOUND" | "VALIDATION" | "QUOTA_BELOW_SOLD" | "BUSY"; reason?: string; details?: Record<string, unknown> };

const ID = z.string().trim().min(1).max(128);
const INPUT = z
  .object({
    sessionId: ID,
    ticketTypeId: ID.nullable(),
    channel: z.enum(QUOTA_GROUPS),
    quota: z.number().int().min(0).max(1_000_000).nullable(),
  })
  .strict();
const CTX = z.object({ tenantId: ID, unitId: ID });

const REASON_TH: Record<string, string> = {
  SESSION_CANCELLED: "รอบนี้ถูกยกเลิกแล้ว ตั้งโควตาไม่ได้",
  TYPE_NOT_IN_EVENT: "ประเภทตั๋วไม่ใช่ของงานนี้",
  QUOTA_BELOW_SOLD: "โควตาต่ำกว่าที่ขายและถือไว้แล้ว",
  BUSY: "ระบบกำลังทำรายการของรอบนี้อยู่ กรุณาลองใหม่อีกครั้ง",
  NOT_FOUND: "ไม่พบรอบนี้",
  INVALID: "ข้อมูลไม่ถูกต้อง",
};
class Stop extends Error {
  constructor(readonly result: SetChannelQuotaResult) {
    super("STOP");
  }
}
const stop = (code: "NOT_FOUND" | "VALIDATION" | "QUOTA_BELOW_SOLD", reason: string, details?: Record<string, unknown>): never => {
  throw new Stop({ ok: false, code, reason, ...(details ? { details } : {}) });
};
const isLockTimeout = (e: unknown) =>
  !!e && typeof e === "object" && /55P03|lock timeout/i.test(`${String((e as { code?: unknown }).code ?? "")} ${String((e as { message?: unknown }).message ?? "")} ${JSON.stringify((e as { meta?: unknown }).meta ?? "")}`);

/**
 * ตั้งเพดานแถวช่องทาง (type|ทุกประเภท, กลุ่ม) ของรอบ — quota null ⇒ ลบแถว (row null) · มีแถว ⇒ UPDATE เมื่อ sold+held ≤ quota ·
 * ไม่มีแถว ⇒ INSERT ด้วยยอด I-1c (ตัวที่ต่ำกว่า sold+held ⇒ QUOTA_BELOW_SOLD {sold, held} ไม่เขียน)
 */
export async function setChannelQuota(ctx: { tenantId: string; unitId: string }, input: unknown): Promise<SetChannelQuotaResult> {
  const pc = CTX.safeParse(ctx);
  const p = INPUT.safeParse(input);
  if (!pc.success || !p.success) {
    const fields = p.success ? ["ctx"] : [...new Set(p.error.issues.map((i) => i.path.join(".") || "(root)"))].slice(0, 10);
    return { ok: false, code: "VALIDATION", reason: "INVALID", details: { fields } };
  }
  const g: Gate = { tenantId: pc.data.tenantId, unitId: pc.data.unitId };
  const { sessionId, ticketTypeId, channel, quota } = p.data;
  try {
    const row = await tenantDb(g).$transaction(
      async (raw) => {
        const tx = raw as unknown as Tx;
        await tx.$executeRaw`SET LOCAL lock_timeout = '5s'`;
        // ── 1a ──
        const [s] = await lockSessionsTx(tx, g, [sessionId]);
        if (!s) return stop("NOT_FOUND", "NOT_FOUND");
        if (s.status === "CANCELLED") return stop("VALIDATION", "SESSION_CANCELLED");
        let created = new Set<string>();
        if (ticketTypeId !== null) {
          const t = (await readTypesTx(tx, g, [ticketTypeId])).get(ticketTypeId);
          if (!t || t.eventId !== s.eventId) return stop("VALIDATION", "TYPE_NOT_IN_EVENT");
          created = await ensureStarRowsTx(tx, g, s.id, [ticketTypeId]);
        }
        // ── 1b ──
        const cur = await tx.$queryRaw<ChannelQuotaRow[]>`
          SELECT "id", "sessionId", "ticketTypeId", "channel", "quota", "sold", "held" FROM "TicketChannelQuota"
           WHERE "sessionId" = ${s.id} AND "ticketTypeId" IS NOT DISTINCT FROM ${ticketTypeId}::text AND "channel" = ${channel}
             AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId}
           FOR UPDATE`;
        // ── 1b′ (เมื่อเพิ่งสร้างแถว (type,"*") · สำเนาต้องเท่าตัวนับ · ผลตรวจ B-2) ──
        if (created.size) {
          await lockTypesTx(tx, g, [...created]);
          await copyResyncTx(tx, g, [...created]);
        }
        const have = cur[0];
        if (quota === null) {
          if (have) await tx.$executeRaw`DELETE FROM "TicketChannelQuota" WHERE "id" = ${have.id} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId}`;
          return null;
        }
        if (have) {
          const upd = await tx.$queryRaw<ChannelQuotaRow[]>`
            UPDATE "TicketChannelQuota" SET "quota" = ${quota}, "updatedAt" = now()
             WHERE "id" = ${have.id} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "sold" + "held" <= ${quota}
            RETURNING "id", "sessionId", "ticketTypeId", "channel", "quota", "sold", "held"`;
          if (!upd[0]) return stop("QUOTA_BELOW_SOLD", "QUOTA_BELOW_SOLD", { sold: have.sold, held: have.held });
          return upd[0];
        }
        const c = (await tx.$queryRaw<{ sold: number; held: number }[]>`
          SELECT "sold", "held" FROM ticket_v2_i1c(${g.tenantId}, ${g.unitId}, ${s.id}, ${ticketTypeId}, ${channel})`)[0] ?? { sold: 0, held: 0 };
        const sold = Number(c.sold), held = Number(c.held);
        if (sold + held > quota) return stop("QUOTA_BELOW_SOLD", "QUOTA_BELOW_SOLD", { sold, held });
        const ins = await tx.$queryRaw<ChannelQuotaRow[]>`
          INSERT INTO "TicketChannelQuota" ("id", "tenantId", "unitId", "sessionId", "ticketTypeId", "channel", "quota", "sold", "held", "createdAt", "updatedAt")
          SELECT ${newId("tkq_")}, ${g.tenantId}, ${g.unitId}, ${s.id}, ${ticketTypeId}, ${channel}, ${quota}, i."sold", i."held", now(), now()
            FROM ticket_v2_i1c(${g.tenantId}, ${g.unitId}, ${s.id}, ${ticketTypeId}, ${channel}) i
          RETURNING "id", "sessionId", "ticketTypeId", "channel", "quota", "sold", "held"`;
        if (!ins[0]) throw new Error("[ticket/sessions] สร้างแถวโควตาไม่สำเร็จ");
        return ins[0];
      },
      { maxWait: 20_000, timeout: 60_000 },
    );
    return { ok: true, row: row ? normalize(row) : null };
  } catch (e) {
    if (e instanceof Stop) return e.result;
    if (isLockTimeout(e)) return { ok: false, code: "BUSY", reason: "BUSY" };
    throw e; // ข้อผิดพลาดไม่คาดคิด (ไม่ใช่ผลปฏิเสธ) — ชั้น action แปลงเป็น 500 แบบ CC §C ข้อ 5

  }
}

const normalize = (r: ChannelQuotaRow): ChannelQuotaRow => ({
  id: r.id,
  sessionId: r.sessionId,
  ticketTypeId: r.ticketTypeId,
  channel: r.channel,
  quota: Number(r.quota),
  sold: Number(r.sold),
  held: Number(r.held),
});

/** ป้ายไทยของเหตุ (ให้จอ b1 แสดง) */
export const setChannelQuotaReasonTh = (reason: string | undefined): string => REASON_TH[reason ?? ""] ?? REASON_TH.INVALID;
