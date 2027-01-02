// immediate-outcome.ts — "AI ทำทันทีแล้วเกิดผลจริงไหม" จากหลักฐานในฐาน (native B2-R3 · M4)
//
// ตอนลงมือ คำสั่งเขียนรหัส `mcp-auto:<รหัสข้อเสนอ>` ในธุรกรรมเดียวกับผลของมัน (การ์ดใหม่ = `sourceKey` · การย้าย = ประวัติการ์ด)
//   ⇒ ล้มหลังเขียน (แจ้งเตือนล้ม) หรือโพรเซสตายหลังจอง ก็สรุปได้ว่าเกิดแล้วหรือยัง โดยไม่เดา
// ไม่เจอหลักฐาน = "ไม่ทราบผล" (FAILED ที่ยังมี `autoGrantId`) — 🔴 ห้ามคืนเป็น PENDING: คนกดซ้ำจะได้ผลสองครั้งถ้าหลักฐานมาช้า
import { prisma } from "@/lib/core/db";
import { logOps } from "@/lib/core/ops";
import { AT_ONCE_REF } from "@/lib/api/actor";
import { summaryHead } from "./summary-head";
import { amountSatangOf } from "./secretary/kind-class";

type Row = { id: string; tenantId: string; conversationId: string; kind: string; summary: string; payload: unknown; executedAt: Date | null };
export type Landed = { entity: { type: string; id: string }; before: Record<string, unknown> | null };

/** คำขึ้นต้นของทุกบันทึก "ไม่ทราบผล" (เขียนโดยเซิร์ฟเวอร์เท่านั้น · บันทึกของเหตุอื่นไม่ขึ้นต้นด้วยข้อความจากผู้ใช้) */
const UNKNOWN_HEAD = "ลงมือแล้วไม่ทราบผล";
export const isUnknownNote = (note: string | null | undefined): boolean => typeof note === "string" && note.startsWith(UNKNOWN_HEAD);
export const UNKNOWN_RESULT_NOTE = `${UNKNOWN_HEAD} — ตรวจที่รายการจริงก่อนสั่งใหม่`;

/** สำเร็จแต่ยอดที่ตัดจริงไม่ตรงการ์ด: คำเตือนอยู่หน้าสุดของบันทึก คนที่กดซ้ำได้คำเตือนนี้ด้วย — ไม่ได้ส่วนหลัง (มีรหัสรับของ) */
const CHANGED_HEAD = "แลกแล้ว แต่ยอดที่ตัดจริงต่างจากการ์ด";
const CHANGED_REST = " · รายละเอียด: ";
export const changedNote = (warn: string, rest: string): string => `${CHANGED_HEAD} — ${warn}${CHANGED_REST}${rest}`;
const changedWarning = (note: string | null): string => (note?.startsWith(CHANGED_HEAD) ? ` · ${note.split(CHANGED_REST)[0]}` : "");

/** ข้อความที่ระบบเขียนเองขึ้นต้นด้วยคำไทยเสมอ — นอกนั้น = ข้อความดิบของฐาน/บริการ ห้ามแสดง */
export const isOwnText = (s: string): boolean => /^[\u0e00-\u0e7f]/.test(s);
export const cutText = (s: string, max: number): string => (s.length > max ? `${s.slice(0, max - 1).replace(/[\ud800-\udbff]$/, "")}…` : s);
/** เหตุที่ล้มเมื่ออ่านย้อนหลัง (กดซ้ำ · คนที่สอง): ข้อความดิบไม่หลุด · เหตุยาวถูกตัด · คำเตือน "ไม่ทราบผล" ไม่ถูกตัด (เซิร์ฟเวอร์เขียน ความยาวจำกัดอยู่แล้ว) */
export const pastReason = (note: unknown, max = 270): string =>
  typeof note !== "string" || !isOwnText(note) ? "ทำไม่สำเร็จ ตรวจที่รายการจริงก่อนเสนอใหม่" : isUnknownNote(note) ? note : cutText(note, max);
/**
 * ใบ/แผนที่ไม่ได้รออยู่แล้วจบแบบไหน — ข้อความเดียวของแอป เว็บ และทุกทางที่กดซ้ำ · `null` = ยังรออยู่
 *   `note` = บันทึกผลของใบ (แผน = ข้อความรวมของขั้น เฉพาะตอนล้ม) · EXECUTED ไม่มีบันทึก = จองแล้วคำตอบหาย หรือกำลังทำอยู่
 */
export function endedNoteOf(status: string, note: string | null): string | null {
  if (status === "PENDING") return null;
  if (status === "REJECTED") return "รายการนี้ถูกตีกลับไปแล้ว ไม่มีอะไรเปลี่ยนในร้าน";
  if (status === "EXPIRED") return note && isOwnText(note) ? note : EXPIRED_NOTE; // มีบันทึก = ถูกปิดเพราะใบคู่แฝดถูกทำไปแล้ว (immediate.ts) ไม่ใช่เลยเวลา
  if (status === "RUNNING") return "รายการนี้มีคนยืนยันแล้ว กำลังทำอยู่ — ถ้าค้างนาน ให้ตรวจที่รายการจริงก่อน อย่าเพิ่งสั่งใหม่";
  if (status === "DONE" || (status === "EXECUTED" && note !== null)) return `รายการนี้ถูกดำเนินการไปแล้ว — มีคนยืนยันและทำไปแล้ว${changedWarning(note)}`;
  if (status === "EXECUTED") return "รายการนี้ถูกดำเนินการหรือปิดไปแล้ว แต่ยังไม่ทราบผล (อาจกำลังทำอยู่) — ตรวจที่รายการจริงก่อน อย่าเพิ่งสั่งใหม่";
  return `รายการนี้มีคนยืนยันแล้ว — ${pastReason(note)}`;
}
export const EXPIRED_NOTE = "รายการนี้หมดอายุแล้ว ไม่มีอะไรเปลี่ยนในร้าน — ถ้ายังต้องการ ให้เสนอใหม่อีกครั้ง";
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

/** ลงบันทึกการกระทำของใบที่สรุปผลทีหลัง — มีอยู่แล้ว = ไม่ลงซ้ำ · ล้ม = log เท่านั้น */
async function logOnce(row: Row, approverId: string | null, done: { entity: Landed["entity"] | undefined; before: Landed["before"] }): Promise<void> {
  if (await prisma.aiActionLog.findFirst({ where: { tenantId: row.tenantId, proposalId: row.id }, select: { id: true } })) return;
  const { recordFromDispatch } = await import("./secretary/actions");
  await recordFromDispatch({ tenantId: row.tenantId, conversationId: row.conversationId, kind: row.kind, summary: summaryHead(row.summary), approverId, proposalId: row.id, payload: row.payload, out: done.entity ? { entity: done.entity } : {}, before: done.before, executedAt: row.executedAt ?? new Date() }).catch((e: unknown) =>
    logOps("WARN", "ai.immediate", "บันทึกการกระทำของใบที่สรุปผลทีหลังไม่สำเร็จ", { tenantId: row.tenantId, detail: String(e).slice(0, 300) }).catch(() => undefined),
  );
}

/** ปิดใบที่จองไว้ตามหลักฐาน: เกิดแล้ว = สำเร็จ + บันทึกให้ย้อน · ไม่เจอ = null (ผู้เรียกตัดสิน) */
export async function closeLanded(row: Row, approverId: string | null): Promise<Landed | null> {
  const landed = await landedOf(row);
  if (!landed) return null;
  const won = await prisma.aiProposal.updateMany({ where: { id: row.id, tenantId: row.tenantId, status: "EXECUTED", resultNote: null }, data: { resultNote: LANDED_NOTE } });
  if (won.count === 1) await logOnce(row, approverId, landed);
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
type AiSale = NonNullable<Awaited<ReturnType<typeof aiSale>>>;
/** บิลนี้เป็นของใบนี้จริง (คีย์อย่างเดียวไม่พอ) */
export const isOwnSale = (sale: AiSale, proposalId: string, netSatang: number): boolean => sale.sourceId === proposalId && sale.grandTotalSatang === netSatang;
/** ของจริงของใบที่เพิ่งลงมือแล้วการเชื่อมต่อขาด — ค้นสามครั้งหน่วงสั้น (ฐานอาจเพิ่งกลับมา/กำลัง COMMIT) · null = ไม่พบหรือค้นไม่ได้ (ผู้เรียกห้ามสรุปว่าไม่เกิด) */
export async function findLanded<T>(find: () => Promise<T | null>): Promise<T | null> {
  for (const wait of [0, 400, 1_200]) {
    if (wait) await new Promise((ok) => setTimeout(ok, wait));
    const s = await find().catch(() => null);
    if (s) return s;
  }
  return null;
}
export const aiSaleByKey = (tenantId: string, proposalId: string): Promise<AiSale | null> => findLanded(() => aiSale(tenantId, proposalId));

/** เรียกระบบขายแล้วสรุปไม่ได้ว่าบิลลงหรือยัง — บันทึกขึ้นต้นด้วย `SALE_UNKNOWN_HEAD` เสมอ ตัวเก็บตกใช้หาใบเหล่านี้ */
const SALE_UNKNOWN_HEAD = `${UNKNOWN_HEAD} อาจเปิดบิลไปแล้ว`;
export class SaleUnknown extends Error {
  constructor(netSatang: number, unitName: string) {
    super(`${SALE_UNKNOWN_HEAD} — ตรวจหาบิลยอด ${baht(netSatang)} บาท ที่ "${unitName.slice(0, 80)}" ก่อน อย่าสั่งใหม่จนกว่าจะตรวจ`);
  }
}
const baht = (satang: number): string => (satang / 100).toLocaleString("th-TH", { minimumFractionDigits: 2 });
/** คำขอหนึ่งอยู่ได้ไม่เกิน 300 วินาที (รวม createSale ที่ลองซ้ำ) — พ้นระยะนี้ไม่มีโพรเซสเดิมที่ยังเปิดบิลของใบได้อีก */
const SALE_STUCK_MS = 15 * 60_000;

/**
 * ใบขายที่คนกดแล้วยังไม่รู้ผล → ตัดสินจากบิลจริง · เรียกจากงานรายชั่วโมงเดียวกับ `settleStuckImmediate`
 *   เลือก: ค้าง EXECUTED ไม่มีบันทึกผล (ฐานล้มตอนเขียนผล · โพรเซสตาย) และ FAILED ที่บันทึกว่าไม่ทราบผล ·
 *   บิลตรงใบ = สำเร็จ · ไม่มีบิล = ไม่ได้เปิดบิล · มีบิลแต่ไม่ตรงใบ = ไม่ทราบผล (ไม่ตรวจซ้ำอีก) · เขียนเฉพาะเมื่อใบยังเป็นอย่างที่อ่าน
 */
async function settleStuckSales(now: Date): Promise<void> {
  const rows = await prisma.aiProposal.findMany({
    where: {
      kind: "pos_create_sale",
      autoGrantId: null,
      executedAt: { lt: new Date(now.getTime() - SALE_STUCK_MS) },
      OR: [{ status: "EXECUTED", resultNote: null }, { status: "FAILED", resultNote: { startsWith: SALE_UNKNOWN_HEAD } }],
    },
    orderBy: { executedAt: "asc" },
    take: 200,
  });
  for (const row of rows) {
    try {
      const sale = await aiSale(row.tenantId, row.id);
      const own = !!sale && isOwnSale(sale, row.id, amountSatangOf(row.payload) ?? 0);
      const bill = sale ? `ใบเสร็จ ${sale.receiptNo ?? "-"} ยอด ${baht(sale.grandTotalSatang)} บาท` : "";
      const won = await prisma.aiProposal.updateMany({
        where: { id: row.id, tenantId: row.tenantId, status: row.status, resultNote: row.resultNote },
        data: own
          ? { status: "EXECUTED", resultNote: sale.status === "VOIDED" ? `เคยเปิดบิลแล้วและถูกยกเลิก · ${bill}` : `เปิดบิลแล้ว (ยืนยันจากบิลจริง) · ${bill}` }
          : sale
            ? { status: "FAILED", resultNote: `${UNKNOWN_HEAD} — พบบิลที่ใช้รหัสของใบนี้แต่ไม่ตรงกับใบ ตรวจที่รายการจริงก่อนสั่งใหม่ (${bill})` }
            : { status: "FAILED", executedAt: null, resultNote: "ตรวจแล้วไม่ได้เปิดบิลจากใบนี้ — สั่งใหม่ได้" },
      });
      if (own && won.count === 1) await logOnce(row, null, { entity: undefined, before: null });
    } catch (e) {
      await logOps("WARN", "ai", "สรุปผลใบขายที่ค้างไม่สำเร็จ", { tenantId: row.tenantId, detail: `${row.id} ${String(e).slice(0, 200)}` }).catch(() => undefined);
    }
  }
}
