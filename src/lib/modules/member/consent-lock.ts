// consent-lock.ts — คิวเดียวของ "ความยินยอมรับข่าวสาร" ต่อลูกค้าหนึ่งคน
//
// 🔴 ทุกจุดที่เขียน `MemberConsent` ของลูกค้าที่มีอยู่แล้ว ต้องถือคิวนี้ **ก่อนอ่าน** ค่าที่ใช้ตัดสิน (setConsent · รวมสมาชิก · ลบข้อมูล)
//    ใช้ advisory lock ไม่ใช่ล็อกแถว: ช่องทางที่ยังไม่เคยถามไม่มีแถวให้ล็อก และจองแถวเปล่าไว้ = ลูกค้าที่ไม่เคยถูกถามกลายเป็น "ไม่ยินยอม"
//    สมัครใหม่/นำเข้าไม่ต้องถือ — เขียนในธุรกรรมเดียวกับที่สร้างลูกค้า ยังไม่มีใครเห็นรหัสนี้
// 🔴 ลำดับล็อกทั้งโซน: ผู้ถือของจากบิล (`alive.ts` — คำสั่งแรกของธุรกรรมเสมอ: รวมสมาชิก · ให้/ย้อนของของบิล) → คิวตราสะสม (รวมสมาชิก · ประทับตรา) → คิวนี้ (หลายคน = เรียงรหัส) → แถวข้อมูล
//    แถว Customer หลายแถวในธุรกรรมเดียว: **คนที่เก็บไว้ → รหัสเก่า** — บิลถือแถวปลายสายก่อน (ลงแถวประวัติ) แล้วค่อยแก้ยอดที่รหัสเก่า (`member-bridges.ts spentBy`) กลับลำดับ = ไขว้กัน บิลแพ้แล้วยอดไม่ถูกหัก (ข้อสอบ EF-2.18–2.20)
//      การรวมสมาชิกแก้ "รหัสเก่า → คนที่เก็บไว้" ได้ เพราะถือผู้ถือของจากบิลกับคิวนี้ของทั้งคู่ก่อนแล้ว
//    ใต้คิวนี้ แถว Customer กับ MemberConsent สลับลำดับกันได้ (`setConsent` เริ่มที่ความยินยอม · ลบข้อมูล/ฟอร์มแก้ข้อมูลเริ่มที่ลูกค้า) เพราะทุกทางที่แตะสองตารางถือคิวก่อน
//    ยกเว้น CRM ที่จองแถว MemberConsent ก่อนคิว — ไขว้กันได้ ทั้งสองฝั่งทำใหม่เอง (`retryTxConflict`)
//    บิลไม่ถือคิวนี้ (ผู้ถือ → แถวลูก → แถว Customer) ⇒ จะเขียนข้อมูลลูกค้าต้อง `lockWritable`/`lockCustomer` ครั้งเดียวก่อนเขียนอะไร ห้ามยกระดับทีหลัง
//    ทางที่แตะแถว Customer แถวเดียวไม่ต้องถือคิว
//    ธุรกรรมต้องเป็น READ COMMITTED (ค่าเริ่มต้น) — ระดับสูงกว่านับจากภาพก่อนได้ล็อก
// ไฟล์ปลายทาง: ไม่ import ไฟล์ข้อมูลของโมดูล (privacy/profile/service ใช้ร่วมได้โดยไม่เกิดวงโหลด)

import type { Customer, MemberStatus, Prisma } from "@prisma/client";
import { ERASED_MEMBER_NAME } from "@/lib/modules/party";
import { MemberConflictError } from "./errors";

type Tx = Prisma.TransactionClient;

/** ช่องทางที่ธงรวม `Customer.marketingConsent` (คอลัมน์ของ v1) เป็นตัวแทนอยู่ — §4.5 */
export const LEGACY_CONSENT_CHANNELS: readonly string[] = ["LINE", "EMAIL", "SMS"];

/** ชื่อบนแถวลูกค้าที่ลบข้อมูลส่วนบุคคลแล้ว (คู่กับสถานะ CLOSED · รหัสเก่าที่ถูกล้างตามคนที่เก็บไว้ = MERGED) */
export const ERASED_NAME = ERASED_MEMBER_NAME; // ค่าจริงอยู่ของกลาง — ตัวนับผู้ถือ Party ใช้แยกแถวที่ลบแล้ว
/** ค่าที่เขียนทับตัวตนกลาง (Party) ที่ไม่มีผู้ถือเหลือ — `phoneNorm`/`taxId` เป็นกุญแจจับคู่ ค้างไว้ = คนใหม่ที่ใช้เบอร์เดิมถูกผูกเข้าตัวที่ลบแล้ว (ชุดเดียวกับ `crm/privacy.ts`) */
export const ERASED_PARTY = { name: ERASED_NAME, phone: null, phoneNorm: null, email: null, taxId: null, address: null } satisfies Prisma.PartyUpdateManyMutationInput;
const ERASED_STATUSES = ["CLOSED", "MERGED"] satisfies MemberStatus[];
type LiveMark = Pick<Customer, "name" | "status">;
export const isErased = (c: LiveMark): boolean => c.name === ERASED_NAME && ERASED_STATUSES.some((s) => s === c.status);
/** `!isErased` เป็นเงื่อนไขใน UPDATE — สำหรับทางที่แก้แถวเดียวโดยไม่ล็อกก่อน (ฐานเทียบกับแถวล่าสุดหลังรอ) · `name: null` แยกบรรทัด: `<>` ของ NULL ไม่เป็นจริง คนไม่มีชื่อจะหลุด */
export const NOT_ERASED: Prisma.CustomerWhereInput = { OR: [{ name: null }, { name: { not: ERASED_NAME } }, { status: { notIn: ERASED_STATUSES } }] };
/** ผูกช่องทาง/ห้องแชทกับคนที่ลบข้อมูลแล้ว = ชื่อและ id ช่องทางกลับมาอยู่บนรหัสที่ลูกค้าขอลบ */
export const erasedNoLink = () => new MemberConflictError("สมาชิกคนนี้ลบข้อมูลส่วนบุคคลไปแล้ว จึงผูกช่องทางหรือห้องแชทไม่ได้ — ถ้าลูกค้ากลับมาใช้บริการ ให้สมัครสมาชิกใหม่");

/** ถือคิวความยินยอมของลูกค้าเหล่านี้จนจบธุรกรรม · ถือซ้ำในธุรกรรมเดิมได้ · ไม่เขียนอะไร */
export async function holdConsents(tx: Tx, tenantId: string, customerIds: readonly string[]): Promise<void> {
  for (const id of [...new Set(customerIds)].sort()) {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`member:consent:${tenantId}:${id}`}, 0))`;
  }
}

/**
 * ถือคิวของทุกรหัสในสายการรวม (`mergedIntoId`) ที่เริ่มจาก `customerId` แล้วคืนแถวลูกค้าตามลำดับสาย — ตัวแรก = รหัสที่ขอ · ตัวสุดท้าย = คนที่เก็บไว้ · `[]` = ไม่พบ
 * ดูที่ `mergedIntoId` อย่างเดียว ไม่ดูสถานะ: รหัสที่ถูกรวมแล้วยังถูกเปิดกลับ/ลบข้อมูลได้ · สายที่วนกัน = ทุกรหัสในวงครั้งเดียว
 * ถือเรียงรหัสแล้วเดินสายใหม่ใต้คิว: มีรหัสเพิ่ม (เพิ่งถูกรวมระหว่างรอ) = ถือเพิ่มแล้วตรวจอีกรอบ
 */
export async function holdConsentChain(tx: Tx, scope: { tenantId: string; systemId: string }, customerId: string): Promise<Customer[]> {
  const held = new Set<string>();
  for (;;) {
    const chain = new Map<string, Customer>();
    for (let id: string | null = customerId; id && !chain.has(id); ) {
      const row: Customer | null = await tx.customer.findFirst({ where: { id, tenantId: scope.tenantId, memberSystemId: scope.systemId } });
      if (!row) break;
      chain.set(row.id, row);
      id = row.mergedIntoId;
    }
    const more = [...chain.keys()].filter((id) => !held.has(id));
    if (more.length === 0) return [...chain.values()];
    await holdConsents(tx, scope.tenantId, more);
    for (const id of more) held.add(id);
  }
}

/** ถูกรวมเกินนี้ต่อคน = ข้อมูลผิดปกติ — ไม่ลบครึ่ง ๆ */
const MERGED_CODES_MAX = 500;

/**
 * รหัสเก่าที่ถูกรวมเข้ามาในคนนี้ (ทุกทอด · ไม่รวมตัวเอง · ใกล้ตัวก่อน) โดยถือคิวของคนนี้และทุกรหัสแล้ว — ใช้ตอนลบข้อมูล
 * ถือคิวของคนที่เก็บไว้แล้ว ไม่มีใครรวมเข้ามาเพิ่มได้ · รหัสที่เพิ่มมาระหว่างรอ = ถือเพิ่มแล้วไล่ใหม่
 * 🔴 ข้ามรหัสที่ถูกเปิดกลับมาใช้ (ACTIVE/SUSPENDED) และทุกรหัสใต้เขา: เป็นบัญชีที่มีคนใช้อยู่ ล้างแล้วกู้ไม่ได้ — ต้องขอลบที่รหัสนั้นเอง
 */
export async function holdMergedCodes(tx: Tx, scope: { tenantId: string; systemId: string }, customerId: string): Promise<{ codes: string[]; reopened: string[] }> {
  const held = new Set<string>();
  for (;;) {
    const codes: string[] = [];
    const reopened: string[] = [];
    for (let frontier = [customerId]; frontier.length > 0; ) {
      const rows = await tx.customer.findMany({ where: { tenantId: scope.tenantId, memberSystemId: scope.systemId, mergedIntoId: { in: frontier } }, select: { id: true, status: true }, orderBy: { id: "asc" } });
      const fresh = rows.filter((r) => r.id !== customerId && !codes.includes(r.id));
      reopened.push(...fresh.filter((r) => r.status !== "MERGED" && r.status !== "CLOSED").map((r) => r.id));
      frontier = fresh.filter((r) => !reopened.includes(r.id)).map((r) => r.id);
      codes.push(...frontier);
      if (codes.length > MERGED_CODES_MAX) throw new MemberConflictError("สมาชิกคนนี้มีรหัสเก่าที่ถูกรวมเข้ามามากผิดปกติ ระบบจึงยังไม่ได้ลบข้อมูล — แจ้งทีมงานให้ตรวจก่อน");
    }
    const more = [customerId, ...codes].filter((id) => !held.has(id));
    if (more.length === 0) return { codes, reopened };
    await holdConsents(tx, scope.tenantId, more);
    for (const id of more) held.add(id);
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

/** ลูกค้าคนนี้ + ทุกคนที่เคยถูกรวมเข้ามา (ทุกทอด) */
async function mergedInto(tx: Tx, scope: { tenantId: string; systemId: string }, customerId: string): Promise<string[]> {
  const ids = new Set([customerId]);
  for (let frontier = [customerId]; frontier.length > 0; ) {
    const rows = await tx.customer.findMany({ where: { tenantId: scope.tenantId, memberSystemId: scope.systemId, mergedIntoId: { in: frontier } }, select: { id: true } });
    frontier = rows.map((r) => r.id).filter((id) => !ids.has(id));
    for (const id of frontier) ids.add(id);
  }
  return [...ids];
}

/**
 * "ไม่ได้ติ๊กตอนสมัคร" ≠ "ถอน" (มติเจ้าของ 31 ธ.ค.) — คืนตัวตัดสินสำหรับแถวไม่ยินยอมของลูกค้าคนนี้
 * หลักฐาน: `createMember` ประทับเวลาเดียวกันลง `revokedAt` ของแถว กับที่มาครั้งแรก (`MemberAttribution` FIRST ไม่เคยถูกทับ) ⇒ ตรงกันทุกมิลลิวินาที = เกิดพร้อมการสมัคร
 *   ถอน/ปฏิเสธภายหลังและลบข้อมูล ประทับเวลาใหม่ทุกครั้ง **แม้ค่าเดิมเป็น false อยู่แล้ว** จึงไม่ตรง (แถวที่ต้องประทับ: `notYetQuitOf`)
 * และต้องมาจากฟอร์มสมัคร: ลูกค้าสมัครเอง (LIFF) · ฟอร์มพนักงาน (SIGNUP_FORM) · หน้าขาย (STAFF ที่ที่มาเป็น POS)
 * 🔴 นอกนั้นถือเป็นถอนจริง (ผิดไปทางไม่ส่ง): แปลงจาก CRM (STAFF · ที่มา CRM = คัดลอกการขอไม่รับ) · API/AI · ย้ายข้อมูลเดิม (IMPORT ไม่มีเวลา)
 * แถวที่ย้ายมาจากการรวมครั้งก่อนมีเวลาของคนเดิม ⇒ เทียบกับทุกคนที่เคยถูกรวมเข้ามาในคนนี้ด้วย
 */
export async function signupUntickedOf(tx: Tx, scope: { tenantId: string; systemId: string }, customerId: string): Promise<(row: { granted: boolean; source: string; revokedAt: Date | null }) => boolean> {
  const ids = await mergedInto(tx, scope, customerId);
  const firsts = await tx.memberAttribution.findMany({ where: { tenantId: scope.tenantId, customerId: { in: ids }, touch: "FIRST" }, select: { source: true, occurredAt: true } });
  return (row) =>
    !row.granted &&
    firsts.some(
      (f) =>
        f.source !== "CRM" &&
        f.occurredAt.getTime() === row.revokedAt?.getTime() &&
        (row.source === "LIFF" || row.source === "SIGNUP_FORM" || (row.source === "STAFF" && f.source === "POS")),
    );
}

type ConsentRow = { granted: boolean; source: string; grantedAt: Date | null; revokedAt: Date | null };

/** แถวที่ยังไม่มีหลักฐานการถอนจริง (ยินยอมอยู่ · ไม่ติ๊กตอนสมัคร · ไม่มีเวลาเลย) — คำสั่งถอน/ลบข้อมูลต้องประทับทับ ไม่ใช่ข้ามเพราะค่าเป็น false แล้ว */
export async function notYetQuitOf(tx: Tx, scope: { tenantId: string; systemId: string }, customerId: string): Promise<(row: ConsentRow) => boolean> {
  const unticked = await signupUntickedOf(tx, scope, customerId);
  return (row) => row.granted || (row.grantedAt === null && row.revokedAt === null) || unticked(row);
}

const CRM_CONTACTS_MAX = 2_000;

async function samePartiesOf(tx: Tx, tenantId: string, customerIds: string[]): Promise<string[]> {
  const mine = await tx.customer.findMany({ where: { tenantId, id: { in: customerIds }, partyId: { not: null } }, select: { partyId: true } });
  return partyGroup(tx, tenantId, mine.map((c) => c.partyId!));
}

/** ตัวตนกลาง (Party) เหล่านี้ + ทุกตัวที่รวมเป็นรายเดียวกัน (ขึ้นไปถึงตัวปลายทาง แล้วลงทุกทอด) — การรวม Party ไม่ย้าย `partyId` ที่โมดูลอื่นเก็บไว้ */
async function partyGroup(tx: Tx, tenantId: string, partyIds: string[]): Promise<string[]> {
  const ids = new Set(partyIds);
  for (let frontier = [...ids]; frontier.length > 0 && ids.size <= CRM_CONTACTS_MAX; ) {
    const near = await tx.party.findMany({ where: { tenantId, OR: [{ id: { in: frontier } }, { mergedIntoId: { in: frontier } }] }, select: { id: true, mergedIntoId: true } });
    frontier = [...new Set(near.flatMap((p) => (p.mergedIntoId ? [p.id, p.mergedIntoId] : [p.id])))].filter((id) => !ids.has(id));
    for (const id of frontier) ids.add(id);
  }
  return [...ids];
}

/**
 * คนนี้เคยขอลบข้อมูลไปแล้วไหม แม้หาสมาชิกที่ใช้งานอยู่ไม่เจอ — งานอัตโนมัติต้องถามก่อนสมัครสมาชิกใหม่จากข้อมูลของโมดูลอื่น (อ่านล้วน)
 * `customerId` = รหัสที่โมดูลนั้นผูกไว้: ไล่สายการรวมถึงปลายสาย ใครในสายลบแล้ว = ใช่
 * `partyId` = ตัวตนกลางที่โมดูลนั้นถือ: รหัสที่ลบแล้วยังถือตัวใดในกลุ่มที่รวมเป็นรายเดียวกัน หรือเคยถือตอนถูกลบ (แถว `PDPA_ERASED` — รหัสเก่าที่ถูกล้าง/รวมหลังลบไม่เหลือ `partyId` แล้ว)
 */
export async function erasedPerson(db: Tx, scope: { tenantId: string; systemId: string }, who: { customerId: string } | { partyId: string }): Promise<boolean> {
  if ("customerId" in who) {
    const seen = new Set<string>();
    for (let id: string | null = who.customerId; id && !seen.has(id); ) {
      seen.add(id);
      const row: (LiveMark & { mergedIntoId: string | null }) | null = await db.customer.findFirst({ where: { id, tenantId: scope.tenantId, memberSystemId: scope.systemId }, select: { name: true, status: true, mergedIntoId: true } });
      if (row && isErased(row)) return true;
      id = row?.mergedIntoId ?? null;
    }
    return false;
  }
  const ids = await partyGroup(db, scope.tenantId, [who.partyId]);
  if (ids.length > CRM_CONTACTS_MAX) return true; // ผิดปกติ — ไล่ไม่ครบ = ไม่สมัครให้
  const holders = await db.customer.findMany({ where: { tenantId: scope.tenantId, memberSystemId: scope.systemId, partyId: { in: ids }, name: ERASED_NAME }, select: { name: true, status: true } });
  if (holders.some(isErased)) return true;
  const marks = await db.memberActivity.findMany({ where: { tenantId: scope.tenantId, type: "PDPA_ERASED", customer: { memberSystemId: scope.systemId } }, select: { data: true } });
  return marks.some((m) => ids.includes((m.data as { partyId?: string } | null)?.partyId ?? ""));
}

/**
 * ช่องทางที่ฝั่ง CRM มีบันทึกว่าลูกค้าคนนี้ไม่รับ (ธงขอไม่รับ · บันทึกรายช่องทางล่าสุด) ของผู้ติดต่อที่เป็นคนเดียวกัน: ผูกสมาชิกไว้ หรือ Party เดียวกัน (นิยามเดียวกับการเชื่อมต่อในหน้า 360) — ใช้ตอนรวมสมาชิกเท่านั้น
 * เหตุที่ต้องถาม: CRM ข้าม `setConsent` เมื่อแถวสมาชิกเป็น false อยู่แล้ว ⇒ การขอไม่รับจริงไม่ถึงแถว "ไม่ติ๊กตอนสมัคร" (ดู CONSENT-LOCK-FOR-CRM.md)
 * 🔴 อ่านตาราง CRM ตรงแบบอ่านอย่างเดียว (วิธีเดียวกับ `segments.ts`/`profile.ts`): facade ของ CRM ต้องมีผู้กดและตรวจการมองเห็นผู้ติดต่อ — คนที่กดรวมมองไม่เห็นผู้ติดต่อ = พลาดการขอไม่รับ
 */
export async function crmRefusedOf(tx: Tx, scope: { tenantId: string; systemId: string }, customerId: string): Promise<(channel: string) => boolean> {
  const pick = { id: true, marketingOptOut: true, emailOptOut: true } as const;
  const ids = await mergedInto(tx, scope, customerId);
  const partyIds = await samePartiesOf(tx, scope.tenantId, ids);
  if (partyIds.length > CRM_CONTACTS_MAX) return () => true;
  const contacts = await tx.crmContact.findMany({ where: { tenantId: scope.tenantId, OR: [{ memberCustomerId: { in: ids } }, { partyId: { in: partyIds } }] }, select: pick });
  // ผู้ติดต่อที่ถูกรวมเข้ามาทุกทอด: CRM ไม่ย้ายแถวความยินยอมและไม่ผูกสมาชิกให้คนที่ถูกรวม — การขอไม่รับของเขาอยู่ที่แถวเดิมเท่านั้น
  const seen = new Set(contacts.map((c) => c.id));
  for (let frontier = [...seen]; frontier.length > 0; ) {
    const more = (await tx.crmContact.findMany({ where: { tenantId: scope.tenantId, mergedIntoId: { in: frontier } }, select: pick })).filter((c) => !seen.has(c.id));
    for (const c of more) { seen.add(c.id); contacts.push(c); }
    if (contacts.length > CRM_CONTACTS_MAX) return () => true; // ผิดปกติ — ไล่ไม่ครบ = ถือว่าไม่รับ
    frontier = more.map((c) => c.id);
  }
  if (contacts.length === 0) return () => false;
  const all = contacts.some((c) => c.marketingOptOut);
  const email = contacts.some((c) => c.emailOptOut);
  const rows = await tx.crmContactConsent.findMany({ where: { tenantId: scope.tenantId, contactId: { in: contacts.map((c) => c.id) } }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], select: { contactId: true, channel: true, granted: true } });
  const last = new Map<string, { channel: string; granted: boolean }>();
  for (const r of rows) if (!last.has(`${r.contactId}:${r.channel}`)) last.set(`${r.contactId}:${r.channel}`, r);
  const off = new Set([...last.values()].filter((r) => !r.granted).map((r) => r.channel));
  return (channel) => all || (email && channel === "EMAIL") || off.has(channel);
}

/** ลูกค้าถูกรวม/ปิด/ลบข้อมูลไประหว่างที่รอคิว ⇒ ค่าที่ตัดสินใจไว้ก่อนรอใช้ไม่ได้แล้ว · คนที่ปิดอยู่ก่อนแล้วถูกลบข้อมูล สถานะไม่เปลี่ยน จึงต้องดูชื่อด้วย */
export function goneWhileWaiting(before: LiveMark, after: LiveMark | null): boolean {
  return !after || (isErased(after) && !isErased(before)) || (after.status !== before.status && (after.status === "MERGED" || after.status === "CLOSED"));
}

/**
 * ล็อกแถวลูกค้าแล้วคืนค่าสด (`null` = ไม่มีแล้ว) — เรียกครั้งเดียวต่อธุรกรรม หลังคิวความยินยอม **ก่อนเขียนอะไร**
 * `changesKey(แถว)` = เทียบกับแถวนี้แล้วจะแก้คอลัมน์ในคีย์ unique ไหม (`changesCustomerKey`) ⇒ ต้องล็อกแรงตั้งแต่แรก · ต้องอยู่ใน `retryTxConflict`:
 *   คีย์ถูกคนอื่นเปลี่ยนคั่นพอดีจนล็อกเบาไม่พอ = เริ่มธุรกรรมใหม่ด้วยล็อกแรง
 * 🔴 ห้ามยกระดับล็อกกลางธุรกรรม: บิลลงแถวลูกก่อน (ล็อกอ่านคีย์) แล้วรอแก้แถวลูกค้า — เราขอล็อกแรงขึ้นทีหลัง = ไขว้กัน บิลเป็นฝ่ายแพ้และไม่ได้แต้ม
 * ปกติใช้ล็อกเบา: ไม่ขวางแถวลูกใหม่ของลูกค้าคนนี้ (บิล · นัด · แถวความยินยอมที่ CRM จอง)
 */
export async function lockCustomer(tx: Tx, customerId: string, changesKey: (row: Customer) => boolean): Promise<Customer | null> {
  const read = () => tx.customer.findFirst({ where: { id: customerId } });
  const seen = await read();
  const strong = seen !== null && changesKey(seen);
  if (strong) await tx.$queryRaw`SELECT "id" FROM "Customer" WHERE "id" = ${customerId} FOR UPDATE`;
  else await tx.$queryRaw`SELECT "id" FROM "Customer" WHERE "id" = ${customerId} FOR NO KEY UPDATE`;
  const live = await read();
  if (live && !strong && changesKey(live)) throw Object.assign(new Error("ต้องล็อกแถวลูกค้าแรงขึ้น"), { code: "40001" }); // รหัสเดียวกับที่ฐานบอกว่าชนกัน — `isTxConflict` รู้จัก
  return live;
}

/** ค่าที่จะเขียนเปลี่ยนคอลัมน์ในคีย์ unique ของลูกค้าไหม (เบอร์ · รหัสสมาชิก) — ตัดช่องว่างหัวท้ายแบบเดียวกับตอนบันทึก */
export function changesCustomerKey(before: Pick<Customer, "phone" | "memberCode">, next: Readonly<Record<string, unknown>> | null | undefined): boolean {
  return (["phone", "memberCode"] as const).some((k) => {
    const raw = next?.[k];
    const v = typeof raw === "string" ? raw.trim() : raw;
    return v !== undefined && (v || null) !== before[k];
  });
}

/**
 * `lockCustomer` + ตรวจว่ายังแก้ข้อมูลได้ · `before` = แถวที่ผู้เรียกอ่านไว้ก่อนเริ่ม `tx`
 * ถูกปิด/รวมไปหลังอ่าน = 409 · ลบข้อมูลส่วนบุคคลแล้ว = 409 เสมอ แม้ลบก่อนที่ผู้เรียกจะอ่าน (ฟอร์มที่เปิดค้างไว้ยังถือข้อมูลเดิมอยู่)
 */
export async function lockWritable(tx: Tx, before: Pick<Customer, "id" | "name" | "status">, changesKey: (row: Customer) => boolean): Promise<Customer> {
  const live = await lockCustomer(tx, before.id, changesKey);
  if (!live || isErased(live) || goneWhileWaiting(before, live)) throw notWritable();
  return live;
}
export const notWritable = () =>
  new MemberConflictError("สมาชิกคนนี้ถูกปิด ลบข้อมูล หรือรวมกับสมาชิกอีกคนไปแล้ว ระบบจึงไม่ได้บันทึกที่แก้ไว้ — เปิดหน้าสมาชิกใหม่แล้วตรวจอีกครั้ง");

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
