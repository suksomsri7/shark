// consent-lock.ts — คิวเดียวของ "ความยินยอมรับข่าวสาร" ต่อลูกค้าหนึ่งคน
//
// 🔴 ทุกจุดที่เขียน `MemberConsent` ของลูกค้าที่มีอยู่แล้ว ต้องถือคิวนี้ **ก่อนอ่าน** ค่าที่ใช้ตัดสิน (setConsent · รวมสมาชิก · ลบข้อมูล)
//    ใช้ advisory lock ไม่ใช่ล็อกแถว: ช่องทางที่ยังไม่เคยถามไม่มีแถวให้ล็อก และจองแถวเปล่าไว้ = ลูกค้าที่ไม่เคยถูกถามกลายเป็น "ไม่ยินยอม"
//    สมัครใหม่/นำเข้าไม่ต้องถือ — เขียนในธุรกรรมเดียวกับที่สร้างลูกค้า ยังไม่มีใครเห็นรหัสนี้
// 🔴 ลำดับล็อกทั้งโซน: คิวตราสะสม (รวมสมาชิก) → คิวนี้ (หลายคน = เรียงรหัส) → แถว MemberConsent → แถว Customer
//    ธุรกรรมต้องเป็น READ COMMITTED (ค่าเริ่มต้น) — ระดับสูงกว่านับจากภาพก่อนได้ล็อก
// ไฟล์ปลายทาง: ไม่ import ไฟล์ข้อมูลของโมดูล (privacy/profile/service ใช้ร่วมได้โดยไม่เกิดวงโหลด)

import type { Customer, Prisma } from "@prisma/client";
import { MemberConflictError } from "./errors";

type Tx = Prisma.TransactionClient;

/** ช่องทางที่ธงรวม `Customer.marketingConsent` (คอลัมน์ของ v1) เป็นตัวแทนอยู่ — §4.5 */
export const LEGACY_CONSENT_CHANNELS: readonly string[] = ["LINE", "EMAIL", "SMS"];

/** ถือคิวความยินยอมของลูกค้าเหล่านี้จนจบธุรกรรม · ถือซ้ำในธุรกรรมเดิมได้ · ไม่เขียนอะไร */
export async function holdConsents(tx: Tx, tenantId: string, customerIds: readonly string[]): Promise<void> {
  for (const id of [...new Set(customerIds)].sort()) {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`member:consent:${tenantId}:${id}`}, 0))`;
  }
}

/**
 * ถือคิวของคนที่ **ถือความยินยอมอยู่จริง** แล้วคืนแถวลูกค้าคนนั้น — ถูกรวมไปแล้วตาม `mergedIntoId` จนสุดสาย · `null` = ไม่พบในระบบนี้
 * ดูที่ `mergedIntoId` อย่างเดียว ไม่ดูสถานะ: รหัสที่ถูกรวมแล้วยังถูกตั้งสถานะใหม่/ลบข้อมูลได้
 * ถือทีละคนแล้วอ่านใต้คิว: คนที่ยังไม่ถูกรวมตอนได้คิว จะถูกรวมไม่ได้จนกว่าธุรกรรมนี้จบ
 */
export async function holdConsentOwner(tx: Tx, scope: { tenantId: string; systemId: string }, customerId: string): Promise<Customer | null> {
  const seen = new Set<string>();
  for (let id = customerId; ; ) {
    if (seen.has(id)) throw new MemberConflictError("ข้อมูลการรวมสมาชิกคนนี้วนกันเอง ระบบจึงยังไม่บันทึกความยินยอม — แจ้งทีมงานให้ตรวจข้อมูลก่อน");
    seen.add(id);
    await holdConsents(tx, scope.tenantId, [id]);
    const row = await tx.customer.findFirst({ where: { id, tenantId: scope.tenantId, memberSystemId: scope.systemId } });
    if (!row?.mergedIntoId) return row;
    id = row.mergedIntoId;
  }
}

/** ตั้งธงรวมตามแถวจริง (ต้องถือคิวอยู่) — เทียบกับค่าปัจจุบันของแถวในคำสั่งเดียว ไม่ใช่ค่าที่อ่านไว้ก่อน */
export async function syncMarketingFlag(tx: Tx, customerId: string, now: Date): Promise<void> {
  const granted = (await tx.memberConsent.count({ where: { customerId, channel: { in: [...LEGACY_CONSENT_CHANNELS] }, granted: true } })) > 0;
  await tx.customer.updateMany({
    where: { id: customerId, marketingConsent: !granted },
    data: { marketingConsent: granted, ...(granted ? { consentAt: now } : {}) },
  });
}

/** ลูกค้าถูกรวม/ปิดไประหว่างที่รอคิว ⇒ ค่าที่ตัดสินใจไว้ก่อนรอใช้ไม่ได้แล้ว */
export function goneWhileWaiting(before: { status: string }, after: { status: string } | null): boolean {
  return !after || (after.status !== before.status && (after.status === "MERGED" || after.status === "CLOSED"));
}

/** ฐานยกเลิกธุรกรรมเพราะล็อกไขว้ (40P01) หรือชนกัน (40001) — ย้อนครบแล้ว ทำใหม่ได้ */
export function isTxConflict(e: unknown): boolean {
  let cur: unknown = e;
  for (let depth = 0; depth < 5 && cur && typeof cur === "object"; depth += 1) {
    const o = cur as { code?: unknown; originalCode?: unknown; kind?: unknown; cause?: unknown; meta?: { code?: unknown; driverAdapterError?: unknown } | null };
    if ([o.code, o.originalCode, o.meta?.code].some((c) => c === "P2034" || c === "40P01" || c === "40001") || o.kind === "TransactionWriteConflict") return true;
    cur = o.cause ?? o.meta?.driverAdapterError;
  }
  return false;
}

const TRIES = 4;

/**
 * ทำธุรกรรมที่ **เราเป็นเจ้าของ** ใหม่เมื่อฐานยกเลิกเพราะล็อกไขว้ · ครบจำนวนแล้วยังชน = 409 (ไม่ใช่ 500)
 * 🔴 `run` ต้องเริ่มธุรกรรมใหม่ทุกรอบ · อยู่ในธุรกรรมของผู้เรียกห้ามใช้ (ธุรกรรมนั้นตายแล้ว ผู้เรียกต้องเป็นคนเริ่มใหม่)
 */
export async function retryTxConflict<T>(run: () => Promise<T>): Promise<T> {
  for (let i = 1; ; i += 1) {
    try {
      return await run();
    } catch (e) {
      if (!isTxConflict(e)) throw e;
      if (i >= TRIES) throw new MemberConflictError("มีคนแก้ข้อมูลของสมาชิกคนนี้พร้อมกันอยู่ ระบบจึงยังไม่ได้บันทึก — รอสักครู่แล้วลองใหม่อีกครั้ง");
      await new Promise((r) => setTimeout(r, 40 * i + Math.floor(Math.random() * 60)));
    }
  }
}
