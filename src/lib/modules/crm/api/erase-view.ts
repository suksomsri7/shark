// erase-view.ts — สถานะ "รอลบข้อมูลส่วนบุคคล" ของผู้ติดต่อในคำตอบของคำสั่งอ่าน (ใบ ง-E3)
//
// 🔴 ผู้เรียกอ่านผู้ติดต่อผ่านการมองเห็นมาแล้ว (`getContact360` / `listContacts`) — ไฟล์นี้ไม่ตรวจซ้ำ ตัดสินแค่ "ช่องไหนให้ใครเห็น"
//   ทุกคนที่เห็นผู้ติดต่อ = รู้ว่ารอลบ + วัน (ต้องรู้ว่าทำไมรวม/แปลง/ส่งข่าวสารไม่ได้) · ผู้ขอและเรื่องสมาชิก = เฉพาะคนที่มีสิทธิ์ลบ · เหตุผลที่พิมพ์ไม่ส่งให้ใคร

import type { ApiActor } from "@/lib/api/actor";
import { contactRights } from "../contacts";
import { awaitingEraseIds } from "../erase-hold";
import * as eraseWait from "../erase-wait";
import { contactErasedAt } from "../erased";
import { crmActorOf } from "./actor";

/**
 * `contact` = แถวที่ผู้เรียกอ่านมาแล้ว (ไม่คิวรีซ้ำ)
 * `can` = ธงของ `contactCan` (ไม่ขึ้นกับวัน: ยกเลิกได้จนกว่าจะลบจริง แม้เลย `cancelUntil`)
 */
export async function contactErasure(actor: ApiActor, contact: { id: string; mergedIntoId: string | null }, can: { eraseRequest: boolean; eraseCancel: boolean }) {
  const who = crmActorOf(actor);
  const contactId = contact.id;
  const c = { tenantId: actor.tenantId, systemId: actor.systemId }; // ขอบเขตล้วน — ไม่ส่ง ctx เต็มให้ตัวอ่านที่เอาไปต่อเป็นเงื่อนไขของฐาน
  const [erasedAt, open] = await Promise.all([contactErasedAt(c.tenantId, contactId), eraseWait.openEraseRequestOf(c, contactId)]);
  const waiting = erasedAt ? null : open;
  const secret = contactRights(who).archive ? {} : { requestId: null, requestedById: null, requestedByName: null, memberLinked: null, memberWillErase: null, memberEraseNeedsApproval: null };
  return {
    erased: erasedAt !== null,
    erasedAt,
    erasure: waiting ? { ...waiting, ...secret, canCancel: can.eraseCancel } : null,
    erasePreview: can.eraseRequest && !erasedAt && !waiting && !eraseWait.mergedAway(contact) ? await eraseWait.erasePreviewOf(c, who, contactId) : null,
  };
}

/** ติดธง `awaitingErase` ให้แถวของรายการ (ป้าย "รอลบ") — คิวรีเดียวต่อหน้า */
export async function withAwaitingErase<T extends { id: string }>(actor: ApiActor, items: readonly T[]): Promise<(T & { awaitingErase: boolean })[]> {
  const waiting = await awaitingEraseIds(actor.tenantId, items.map((x) => x.id));
  return items.map((x) => ({ ...x, awaitingErase: waiting.has(x.id) }));
}
