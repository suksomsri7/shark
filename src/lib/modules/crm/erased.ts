// erased.ts — ธง "ผู้ติดต่อถูกลบข้อมูลส่วนบุคคลตาม PDPA แล้ว" สำหรับตัวเขียนของ CRM (ใบ C3.9-fix · H7 — ล่าความปลอดภัย M2)
//
// ธงจริง = แถว AuditLog `crm.contact.erase` (มติผู้คุมงาน C3.9 S2 — ชื่อ "ลบตามคำขอ PDPA" เป็นแค่ป้าย) · ไฟล์นี้อ่านอย่างเดียว
// ผู้เรียก: กิจกรรม/โน้ต (`activities.ts#resolveTargets` ของ logActivity — ทุกชนิดรวมโน้ต) · ไฟล์แนบ (`files.ts#attachFile`)
//   ⇒ ไม่มีข้อมูลใหม่ไปงอกบนผู้ติดต่อที่ถูกลบ (ระบุผู้ติดต่อตรง = VALIDATION ภาษาไทย · มากับดีล = ไม่ผูกผู้ติดต่อ)
//   (เรคคอร์ดกำหนดเอง/ดีล ปฏิเสธอยู่แล้วเพราะผู้ติดต่อที่ถูกลบถูกเก็บถาวร · แก้ผู้ติดต่อ = ARCHIVED)
//   มติข้อ 4: ตัวเขียนของระบบ (`activities.ts` recordBusinessActivityOnce · createChatActivityOnce · createSequenceTaskOnce = ข้าม + WARN id ล้วน ·
//   touchContactsFromChat = ข้ามเงียบ · recordSystemActivityInTx = ไม่ผูกผู้ติดต่อ) · `contacts.ts#markCustomerFromBridge` ข้าม · กฎอัตโนมัติไม่เลือกเป็นเป้า
// แยกไฟล์จาก privacy.ts เพราะ privacy.ts import บริการผู้ติดต่อ/อีเมล/สาย ⇒ ถ้าตัวเขียนพวกนั้น import privacy.ts จะเป็นวง
import type { Prisma } from "@prisma/client";
import { prisma } from "./db";
import { ERASED_MEMBER_NAME } from "@/lib/modules/party";
import { CRM_ERASE_AUDIT_ACTION, CRM_ERASED_RECORD_TITLE } from "./privacy-shared";

type Db = Pick<Prisma.TransactionClient, "auditLog">;
type MemberDb = Pick<Prisma.TransactionClient, "customer" | "memberActivity">;

export const ERASED_CONTACT_WRITE_MSG =
  "ผู้ติดต่อนี้ถูกลบข้อมูลส่วนบุคคลตาม PDPA แล้ว จึงบันทึกข้อมูลใหม่ลงไปไม่ได้ — ถ้าลูกค้ากลับมาติดต่ออีกครั้ง ให้เพิ่มเป็นผู้ติดต่อใหม่";

/** ผู้ติดต่อในชุดนี้ที่ถูกลบตาม PDPA แล้ว (ขอบเขตร้าน) */
export async function erasedContactIds(tenantId: string, ids: readonly (string | null | undefined)[], db: Db = prisma): Promise<Set<string>> {
  const want = [...new Set(ids.filter((x): x is string => typeof x === "string" && !!x))];
  if (!tenantId || want.length === 0) return new Set();
  const rows = await db.auditLog.findMany({ where: { tenantId, action: CRM_ERASE_AUDIT_ACTION, targetId: { in: want } }, select: { targetId: true } });
  return new Set(rows.map((r) => r.targetId).filter((x): x is string => !!x));
}

export async function isErasedContact(tenantId: string, id: string | null | undefined, db: Db = prisma): Promise<boolean> {
  return !!id && (await erasedContactIds(tenantId, [id], db)).has(id);
}

/** เวลาที่ผู้ติดต่อคนนี้ถูกลบข้อมูล · ยังไม่ถูกลบ = null (ผู้เรียกตรวจการมองเห็นแล้ว) */
export async function contactErasedAt(tenantId: string, contactId: string): Promise<Date | null> {
  if (!tenantId || !contactId) return null;
  return (await prisma.auditLog.findFirst({ where: { tenantId, action: CRM_ERASE_AUDIT_ACTION, targetId: contactId }, select: { createdAt: true }, orderBy: { createdAt: "asc" } }))?.createdAt ?? null;
}

/** ชั้นสูงสุดของสายสมาชิก/ผู้ติดต่อที่ถูกรวม */
export const CHAIN_DEPTH_MAX = 20;

/**
 * สมาชิกในชุดนี้ที่ **ถูกลบข้อมูลจริง** ไม่ใช่แค่ร้านปิดบัญชี: CLOSED + ชื่อที่ระบบเขียนทับ + แถวไทม์ไลน์ `PDPA_ERASED`
 * ตารางสมาชิกไม่มีคอลัมน์เวลาลบ · แถว PDPA_ERASED เขียนใน tx เดียวกับการลบและไม่ถูกลบ = หลักฐานที่คนพิมพ์เองไม่ได้ ·
 * ต้องมีชื่อด้วย: ถูกลบแล้วเปิดกลับ ใส่ข้อมูลใหม่ แล้วปิดเอง = คนที่ยังมีข้อมูลจริง · ไม่ครบ = ถือว่าไม่ถูกลบ (ข้ามผิดลบตามได้ ลบผิดกู้ไม่ได้)
 */
export async function erasedMemberIds(tenantId: string, ids: readonly string[], db: MemberDb = prisma): Promise<Set<string>> {
  if (!tenantId || ids.length === 0) return new Set();
  const named = (await db.customer.findMany({ where: { tenantId, id: { in: [...ids] }, status: "CLOSED", name: ERASED_MEMBER_NAME }, select: { id: true } })).map((c) => c.id);
  if (named.length === 0) return new Set();
  const proof = await db.memberActivity.findMany({ where: { tenantId, customerId: { in: named }, module: "member", type: "PDPA_ERASED" }, select: { customerId: true } });
  return new Set(proof.map((p) => p.customerId));
}

/**
 * ระเบียนที่ชื่อต้องคงเป็นคำกลาง: ชื่อเป็นคำกลางอยู่แล้ว **และ** แม่ถูกลบจริง (ผู้ติดต่อ · สมาชิก หรือคนที่ถูกรวมเข้าสมาชิกที่ถูกลบ)
 * ชื่อตรงโดยบังเอิญบนระเบียนของคนที่ยังอยู่ = ไม่นับ
 */
export async function erasedTitleRecordIds(tenantId: string, rows: readonly { id: string; title: string; parentType: string; parentId: string | null }[], db: MemberDb & Db = prisma): Promise<Set<string>> {
  const named = rows.filter((r) => r.title === CRM_ERASED_RECORD_TITLE && !!r.parentId);
  if (named.length === 0) return new Set();
  const contacts = await erasedContactIds(tenantId, named.filter((r) => r.parentType === "CONTACT").map((r) => r.parentId), db);
  const out = new Set(named.filter((r) => r.parentType === "CONTACT" && contacts.has(r.parentId ?? "")).map((r) => r.id));
  // เดินขึ้นตามสายที่ถูกรวม จนเจอคนที่ถูกลบจริง (เจอคนที่ยังใช้งาน/ร้านปิดเอง = หยุด)
  let at = new Map(named.filter((r) => r.parentType === "CUSTOMER").map((r) => [r.id, r.parentId ?? ""]));
  for (let depth = 0; at.size && depth < CHAIN_DEPTH_MAX; depth += 1) {
    const ids = [...new Set(at.values())];
    const dead = await erasedMemberIds(tenantId, ids, db);
    const up = new Map((await db.customer.findMany({ where: { tenantId, id: { in: ids }, status: "MERGED" }, select: { id: true, mergedIntoId: true } })).map((c) => [c.id, c.mergedIntoId]));
    const next = new Map<string, string>();
    for (const [rec, member] of at) {
      const into = up.get(member);
      if (dead.has(member)) out.add(rec);
      else if (into) next.set(rec, into);
    }
    at = next;
  }
  return out;
}
