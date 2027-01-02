// immediate-outcome.ts — "AI ทำทันทีแล้วเกิดผลจริงไหม" จากหลักฐานในฐาน (native B2-R3 · M4)
//
// ตอนลงมือ คำสั่งเขียนรหัส `mcp-auto:<รหัสข้อเสนอ>` ในธุรกรรมเดียวกับผลของมัน (การ์ดใหม่ = `sourceKey` · การย้าย = ประวัติการ์ด)
//   ⇒ ล้มหลังเขียน (แจ้งเตือนล้ม) หรือโพรเซสตายหลังจอง ก็สรุปได้ว่าเกิดแล้วหรือยัง โดยไม่เดา
// ไม่เจอหลักฐาน = "ไม่ทราบผล" (FAILED ที่ยังมี `autoGrantId`) — 🔴 ห้ามคืนเป็น PENDING: คนกดซ้ำจะได้ผลสองครั้งถ้าหลักฐานมาช้า
import { prisma } from "@/lib/core/db";
import { logOps } from "@/lib/core/ops";
import { AT_ONCE_REF } from "@/lib/api/actor";
import { summaryHead } from "./summary-head";

type Row = { id: string; tenantId: string; conversationId: string; kind: string; summary: string; payload: unknown; executedAt: Date | null };
export type Landed = { entity: { type: string; id: string }; before: Record<string, unknown> | null };

export const UNKNOWN_RESULT_NOTE = "ลงมือแล้วไม่ทราบผล — ตรวจที่รายการจริงก่อนสั่งใหม่";
const LANDED_NOTE = "ทำแล้ว (ยืนยันจากรายการจริง)";
/** จองแล้วเงียบเกินนี้ = โพรเซสตาย (คำขอหนึ่งใช้เวลาไม่กี่วินาที) */
const STUCK_MS = 5 * 60_000;

const rec = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

export async function landedOf(row: Pick<Row, "id" | "tenantId" | "kind" | "payload">): Promise<Landed | null> {
  const ref = `${AT_ONCE_REF}${row.id}`;
  if (row.kind === "kanban.cards.create") {
    const card = await prisma.kanbanCard.findFirst({ where: { tenantId: row.tenantId, sourceKey: ref }, select: { id: true } });
    return card ? { entity: { type: "kanban.card", id: card.id }, before: null } : null;
  }
  if (row.kind === "kanban.cards.move") {
    const cardId = rec(rec(row.payload).params).id;
    if (typeof cardId !== "string") return null;
    const a = await prisma.kanbanActivity.findFirst({ where: { tenantId: row.tenantId, cardId, type: "CARD_MOVED", data: { path: ["ref"], equals: ref } }, select: { data: true } });
    return a ? { entity: { type: "kanban.card", id: cardId }, before: { columnId: rec(a.data).fromColumnId ?? null } } : null;
  }
  return null;
}

/** ปิดใบที่จองไว้ตามหลักฐาน: เกิดแล้ว = สำเร็จ + บันทึกให้ย้อน · ไม่เจอ = null (ผู้เรียกตัดสิน) */
export async function closeLanded(row: Row, approverId: string | null): Promise<Landed | null> {
  const landed = await landedOf(row);
  if (!landed) return null;
  const won = await prisma.aiProposal.updateMany({ where: { id: row.id, tenantId: row.tenantId, status: "EXECUTED", resultNote: null }, data: { resultNote: LANDED_NOTE } });
  if (won.count === 1 && !(await prisma.aiActionLog.findFirst({ where: { tenantId: row.tenantId, proposalId: row.id }, select: { id: true } }))) {
    const { recordFromDispatch } = await import("./secretary/actions");
    await recordFromDispatch({ tenantId: row.tenantId, conversationId: row.conversationId, kind: row.kind, summary: summaryHead(row.summary), approverId, proposalId: row.id, payload: row.payload, out: { entity: landed.entity }, before: landed.before, executedAt: row.executedAt ?? new Date() }).catch((e: unknown) =>
      logOps("WARN", "ai.immediate", "บันทึกการกระทำของใบที่สรุปผลทีหลังไม่สำเร็จ", { tenantId: row.tenantId, detail: String(e).slice(0, 300) }).catch(() => undefined),
    );
  }
  return landed;
}

/** งานรายชั่วโมง: ใบที่ AI จองแล้วไม่มีผลกลับมา (โพรเซสตาย) → สรุปจากหลักฐาน · ไม่เจอ = ไม่ทราบผล */
export async function settleStuckImmediate(now: Date): Promise<{ landed: number; unknown: number }> {
  await settleStuckSales(now).catch((e: unknown) => logOps("WARN", "ai", "เก็บตกใบขายที่ค้างล้ม", { detail: String(e).slice(0, 200) }).catch(() => undefined)); // FOLLOW2 ◂
  const out = { landed: 0, unknown: 0 };
  const rows = await prisma.aiProposal.findMany({
    where: { status: "EXECUTED", autoGrantId: { not: null }, resultNote: null, executedAt: { lt: new Date(now.getTime() - STUCK_MS) } },
    orderBy: { executedAt: "asc" },
    take: 200,
  });
  for (const row of rows) {
    try {
      const grant = row.autoGrantId ? await prisma.mcpOAuthGrant.findFirst({ where: { id: row.autoGrantId, tenantId: row.tenantId }, select: { userId: true } }) : null;
      if (await closeLanded(row, grant?.userId ?? null)) out.landed += 1;
      else out.unknown += (await prisma.aiProposal.updateMany({ where: { id: row.id, tenantId: row.tenantId, status: "EXECUTED", resultNote: null }, data: { status: "FAILED", resultNote: UNKNOWN_RESULT_NOTE } })).count;
    } catch (e) {
      await logOps("WARN", "ai.immediate", "สรุปผลใบที่ค้างไม่สำเร็จ", { tenantId: row.tenantId, detail: `${row.id} ${String(e).slice(0, 200)}` }).catch(() => undefined);
    }
  }
  return out;
}

// ── FOLLOW2 ▸ บิลขายจากข้อเสนอ (`pos_create_sale`): หลักฐาน = บิลที่มีคีย์ของใบ ◂ ──
export const aiSaleKey = (proposalId: string): string => `ai-${proposalId}`;
const aiSale = async (tenantId: string, proposalId: string) => {
  const s = await prisma.posSale.findUnique({ where: { tenantId_idempotencyKey: { tenantId, idempotencyKey: aiSaleKey(proposalId) } }, select: { status: true, docType: true, sourceId: true, receiptNo: true, grandTotalSatang: true } });
  return s && s.docType !== "REFUND" ? s : null;
};
/** บิลของใบที่เพิ่งลงมือแล้วการเชื่อมต่อขาด — ค้นสามครั้งหน่วงสั้น (ฐานอาจเพิ่งกลับมา/กำลัง COMMIT) · null = ไม่พบหรือค้นไม่ได้ (ผู้เรียกห้ามสรุปว่าไม่มีบิล) */
export async function aiSaleByKey(tenantId: string, proposalId: string): ReturnType<typeof aiSale> {
  for (const wait of [0, 400, 1_200]) {
    if (wait) await new Promise((ok) => setTimeout(ok, wait));
    const s = await aiSale(tenantId, proposalId).catch(() => null);
    if (s) return s;
  }
  return null;
}

/**
 * ใบขายที่คนกดแล้วค้าง EXECUTED โดยไม่มีบันทึกผล (ฐานล้มตอนเขียนผล · โพรเซสตาย) → ตัดสินจากบิลจริง · เรียกจากงานรายชั่วโมงเดียวกับ `settleStuckImmediate`
 *   เงียบเกิน STUCK_MS แล้วไม่มีบิล = ไม่ได้เปิดบิล (ธุรกรรมของบิลหมดเวลาใน 30 วินาที)
 */
async function settleStuckSales(now: Date): Promise<void> {
  const rows = await prisma.aiProposal.findMany({
    where: { status: "EXECUTED", kind: "pos_create_sale", autoGrantId: null, resultNote: null, executedAt: { lt: new Date(now.getTime() - STUCK_MS) } },
    orderBy: { executedAt: "asc" },
    take: 200,
    select: { id: true, tenantId: true },
  });
  for (const row of rows) {
    try {
      const sale = await aiSale(row.tenantId, row.id);
      await prisma.aiProposal.updateMany({
        where: { id: row.id, tenantId: row.tenantId, status: "EXECUTED", resultNote: null },
        data: sale
          ? { resultNote: `เปิดบิลแล้ว (ยืนยันจากบิลจริง) · ใบเสร็จ ${sale.receiptNo ?? "-"} ยอด ${(sale.grandTotalSatang / 100).toLocaleString("th-TH", { minimumFractionDigits: 2 })} บาท` }
          : { status: "FAILED", executedAt: null, resultNote: "ระบบสะดุดตอนทำรายการ ตรวจแล้วไม่ได้เปิดบิลจากใบนี้ — สั่งใหม่ได้" },
      });
    } catch (e) {
      await logOps("WARN", "ai", "สรุปผลใบขายที่ค้างไม่สำเร็จ", { tenantId: row.tenantId, detail: `${row.id} ${String(e).slice(0, 200)}` }).catch(() => undefined);
    }
  }
}
