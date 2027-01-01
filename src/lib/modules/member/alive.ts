// alive.ts — "บิลใบนี้ผูกกับสมาชิกคนไหนได้จริง" (ตัวตัดสินเดียวของสะพานขาย · ตราจากบิล · และ POS ตอนผูกสมาชิก)
//
// กติกาเจ้าของ (31 ธ.ค.): ระงับ = ขายได้ แต่ไม่ผูกบิล ไม่สะสม · ถูกรวม = ผูกกับคนที่เก็บไว้ (ตามสายจนสุด) · ปิด/ลบข้อมูลแล้ว = ไม่ผูก
//
// 🔴 `PosSale.memberId` ไม่ถูกเขียนทับเมื่อสมาชิกถูกรวมทีหลัง (POS เทียบค่านี้ตอนบิลถูกส่งซ้ำ) ⇒ ผู้ให้/ผู้ย้อนของของบิลต้องเดินสายเองทุกครั้ง
//    และค้น "เคยทำไปแล้วหรือยัง" จาก **ทุกคนในสาย** ไม่ใช่แค่ปลายสาย (ไทม์ไลน์ย้ายตามการรวม · สมุดแต้มไม่ย้าย)
// 🔴 ไฟล์นี้ import แค่ ./db โดยตั้งใจ: โมดูลสแตมป์ import ตรงได้โดยไม่เกิดวงโหลดไฟล์ (แบบเดียวกับ access.ts · db-errors.ts)

import type { Prisma } from "@prisma/client";
import { prisma } from "./db";

type Tx = Prisma.TransactionClient;
type Scope = { tenantId: string; /** ระบบสมาชิก */ systemId: string };

/** สายรวมยาวกว่านี้ = ข้อมูลผิดปกติ (คนจริงถูกรวมไม่กี่ทอด) — หยุด ไม่ผูกใคร */
export const MERGE_CHAIN_MAX = 20;

export type BillMemberReason = "ACTIVE" | "MERGED" | "SUSPENDED" | "CLOSED" | "NOT_FOUND" | "MERGE_CHAIN_BROKEN";

export type BillMember = {
  tenantId: string;
  /** รหัสที่อยู่บนบิล → … → ปลายสาย (ว่าง = ไม่พบในระบบสมาชิกนี้) */
  chain: string[];
  /** ปลายสาย — เจ้าของประวัติของบิล ไม่ว่าสถานะใด (null = ไม่พบ) */
  endId: string | null;
  endStatus: string | null;
  /** คนที่ได้ของจากบิลนี้ (ปลายสายที่ใช้งานอยู่) — null = ไม่ให้ใคร */
  earnId: string | null;
  reason: BillMemberReason;
};

/**
 * เดินสาย `mergedIntoId` จากรหัสบนบิลถึงปลายสาย (อ่านล้วน · ไม่ออกนอกร้าน/ระบบสมาชิกที่ระบุ)
 * 🔴 เดินตาม `mergedIntoId` อย่างเดียว ไม่ดูสถานะระหว่างทาง (นิยามเดียวกับ `holdConsentChain`): รหัสที่ถูกรวมแล้วยังถูกลบข้อมูลเป็น CLOSED ได้
 *    หยุดที่สถานะ = ขายกเลิกบิลหาของที่เคยให้ปลายสายไม่เจอ · มีแค่สถานะของ **ปลายสาย** ที่ตัดสินว่าได้ของไหม
 */
export async function resolveBillMember(scope: Scope, memberId: string, db: Tx | typeof prisma = prisma): Promise<BillMember> {
  const chain: string[] = [];
  let endStatus: string | null = null;
  const end = (reason: BillMemberReason): BillMember => {
    const endId = chain.at(-1) ?? null;
    return { tenantId: scope.tenantId, chain, endId, endStatus, earnId: reason === "ACTIVE" || reason === "MERGED" ? endId : null, reason };
  };
  for (let next: string | null = memberId; next; ) {
    if (chain.includes(next) || chain.length > MERGE_CHAIN_MAX) return end("MERGE_CHAIN_BROKEN");
    const row: { status: string; mergedIntoId: string | null } | null = await db.customer.findFirst({
      where: { id: next, tenantId: scope.tenantId, memberSystemId: scope.systemId },
      select: { status: true, mergedIntoId: true },
    });
    if (!row) return end(chain.length === 0 ? "NOT_FOUND" : "MERGE_CHAIN_BROKEN");
    chain.push(next);
    endStatus = row.status;
    next = row.mergedIntoId;
  }
  if (endStatus === null) return end("NOT_FOUND"); // รหัสว่าง
  if (endStatus === "MERGED") return end("MERGE_CHAIN_BROKEN"); // ถูกรวมแต่ไม่มีปลายทาง
  if (endStatus === "ACTIVE") return end(chain.length === 1 ? "ACTIVE" : "MERGED");
  return end(endStatus === "SUSPENDED" ? "SUSPENDED" : "CLOSED");
}

/** เหตุที่บิลไม่มีคนได้ของ — ข้อความในบันทึกของร้าน (สะพานขาย · journey) */
export function billMemberWhy(reason: BillMemberReason): string {
  if (reason === "SUSPENDED") return "สมาชิกถูกระงับอยู่";
  if (reason === "CLOSED") return "บัญชีสมาชิกปิดไปแล้ว";
  return reason === "NOT_FOUND" ? "ไม่พบสมาชิกในระบบสมาชิกนี้" : "สายการรวมสมาชิกไม่ครบ";
}

// ───────────────────────── กันสมาชิกถูกรวม/ระงับ "ระหว่าง" ที่กำลังให้ของ ─────────────────────────

/** ปลายสายที่ตัดสินไว้เปลี่ยนสถานะไปแล้ว — ผู้เรียกต้องเดินสายใหม่แล้วทำต่อ (ไม่ใช่ข้อความถึงผู้ใช้) */
export class BillMemberMovedError extends Error {
  constructor() {
    super("สมาชิกของบิลถูกรวมหรือเปลี่ยนสถานะระหว่างทำรายการ");
    this.name = "BillMemberMovedError";
  }
}

const holderKey = (tenantId: string, id: string): string => `member-holder|${tenantId}|${id}`;

/** โยน `BillMemberMovedError` ถ้าปลายสายไม่ใช่สถานะที่ตัดสินไว้แล้ว */
export async function assertBillMemberStill(m: BillMember, db: Tx | typeof prisma = prisma): Promise<void> {
  const row = m.endId ? await db.customer.findFirst({ where: { id: m.endId, tenantId: m.tenantId }, select: { status: true } }) : null;
  if (row?.status !== m.endStatus) throw new BillMemberMovedError();
}

/**
 * เรียกเป็น **คำสั่งแรก** ของ tx ที่ให้/ย้อนของของบิล — การรวมสมาชิกคนนี้ต้องรอจน tx จบ (ใช้ร่วมกันได้หลายบิล)
 * ⇒ ของที่เพิ่งให้ถูกยกไปกับการรวมครบ หรือไม่ก็ยังไม่ได้ให้แล้วเดินสายใหม่ ไม่มีทางค้างอยู่ที่บัญชีที่ถูกรวมไปแล้ว
 */
export async function lockBillMember(tx: Tx, m: BillMember): Promise<void> {
  if (m.endId) await tx.$executeRaw`SELECT pg_advisory_xact_lock_shared(hashtextextended(${holderKey(m.tenantId, m.endId)}, 0))`;
  await assertBillMemberStill(m, tx);
}

/** คู่ของ `lockBillMember` ฝั่งการรวมสมาชิก — คำสั่งแรกของ tx รวม ก่อนอ่านยอดแต้มที่จะโอน */
export async function lockMembersForMerge(tx: Tx, tenantId: string, ids: string[]): Promise<void> {
  for (const id of [...new Set(ids)].sort()) {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${holderKey(tenantId, id)}, 0))`;
  }
}

/** รัน `fn` กับปลายสายล่าสุด · ปลายสายขยับกลางทาง = เดินสายใหม่แล้วรันซ้ำ (`fn` ต้องทำซ้ำได้) */
export async function withBillMember<T>(scope: Scope, memberId: string, fn: (m: BillMember) => Promise<T>): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await fn(await resolveBillMember(scope, memberId));
    } catch (e) {
      if (!(e instanceof BillMemberMovedError) || attempt >= 5) throw e;
    }
  }
}

// ───────────────────────── ให้ POS เรียกตอนผูกสมาชิกกับบิล ─────────────────────────

export type MemberForBill = {
  /** รหัสสมาชิกที่ต้องใส่บนบิล · null = บิลนี้ไม่ผูกสมาชิก */
  linkTo: string | null;
  /** บิลนี้สะสมแต้ม/ตรา/ยอดได้ไหม */
  earn: boolean;
  /** ข้อความแจ้งพนักงาน (null = ไม่มีอะไรต้องบอก) — ไม่มีชื่อ/ข้อมูลติดต่อของใคร */
  notice: string | null;
  reason: BillMemberReason;
};

const BILL_NOTICE: Record<BillMemberReason, string | null> = {
  ACTIVE: null,
  MERGED: "สมาชิกคนนี้ถูกรวมเข้ากับอีกบัญชีแล้ว — บิลนี้ผูกกับบัญชีที่ใช้อยู่ให้แล้ว",
  SUSPENDED: "สมาชิกคนนี้ถูกระงับอยู่ — ขายได้ตามปกติ แต่บิลนี้ไม่ผูกสมาชิกและไม่สะสมแต้ม",
  CLOSED: "บัญชีสมาชิกนี้ปิดไปแล้ว — ขายได้ตามปกติ แต่บิลนี้ไม่ผูกสมาชิกและไม่สะสมแต้ม",
  NOT_FOUND: "ไม่พบสมาชิกคนนี้ในระบบสมาชิกของสาขา — บิลนี้ไม่ผูกสมาชิก",
  MERGE_CHAIN_BROKEN: "ข้อมูลการรวมของสมาชิกคนนี้ไม่ครบ — บิลนี้ไม่ผูกสมาชิก ให้ผู้จัดการค้นบัญชีที่ใช้อยู่แล้วเลือกใหม่",
};

/** รหัสสมาชิก → ผูกบิลกับใคร · สะสมได้ไหม · ต้องบอกพนักงานว่าอะไร (อ่านล้วน · คู่มือ: ledger/native-plan/member/MEMBER-ALIVE-FOR-POS.md) */
export async function memberForBill(ctx: Scope, memberId: string, tx?: Tx): Promise<MemberForBill> {
  const m = await resolveBillMember(ctx, memberId, tx ?? prisma);
  return { linkTo: m.earnId, earn: m.earnId !== null, notice: BILL_NOTICE[m.reason], reason: m.reason };
}
