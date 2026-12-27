// visibility.ts — สวิตช์ "พนักงานทุกสาขาเห็นสมาชิกทั้งกิจการ" ของระบบสมาชิก (native M5a รอบ 2 · มติเจ้าของ 24 ธ.ค. · M5A-DECISIONS ข้อ 2)
//
// เก็บที่ `AppSystem.settings.member.visibility.allBranches` · ไม่มีค่า = ปิด = ขอบเขตสาขาเดิม (§6.1)
// 🔴 มีสองด่าน ห้ามปนกัน:
//    "มองเห็น"  = สาขาตน (`inOwnBranches`) หรือสวิตช์เปิด — ค้น/เปิดดูสมาชิก · ให้แต้มจากยอดซื้อ · ประทับตรา · แลกของรางวัล · ดูกระเป๋าสิทธิ์
//    "ติดแท็กได้" = สาขาตนเท่านั้น ไม่ถามสวิตช์ — แท็กไม่ใช่มูลค่า จึงยังนับ "เคยใช้บริการ" (รอบ 16ข)
//    ข้อมูลอ่อนไหวของสมาชิกนอกสาขาตนปิดเสมอ แม้นโยบายปริยาย `sameUnitOnly: false` (ก่อนมีสวิตช์ ด่านสาขากันไว้ก่อนถึงนโยบาย)
//    ช่องทางติดต่อ (เบอร์ · อีเมล · ไลน์ · เฟซบุ๊ก) ของสมาชิกนอกสาขาตน = แบบปิดบังเสมอ ทุกทางที่คืนข้อมูลรายคน (`contact-mask.ts`)
//    ไม่แตะ: สิทธิ์ (คีย์ `member.*`) · สาขาที่ลงรายการ/ตั้งสาขาหลักได้ · ไฟล์ส่งออก · รายงาน · กลุ่มลูกค้า · แผงสมาชิกในแชท
// 🔴 ด่านที่สาม (รอบ 16 · มติเจ้าของ 27 ธ.ค.) "ทำงานหลังร้านที่แตะมูลค่าได้" = `mayHandleValue` — แคบกว่าสองด่านบน: ไม่ถามสวิตช์ และไม่นับ "เคยใช้บริการ"
//    ปรับแต้ม · ยกเลิกตรา · ส่งมอบ/ยกเลิกการแลก · ออก/ยกเลิก/คืน voucher · คูปองรายคน · ตั้งระดับมือ · แพ็กเกจ · แก้ข้อมูล/สถานะ/ผู้ดูแล · ย้ายสาขาสังกัด · รวมคน · ผูกช่องทาง · ลบข้อมูล
//    (งานเคาน์เตอร์ตอนขายยังใช้ด่าน "มองเห็น" · บัตรของขวัญดูสาขาที่ขายบัตร = `giftcard.mayReissuePin`)
// ไฟล์ปลายทาง (ไม่ import บริการอื่นของโมดูล) — โมดูลสแตมป์ใช้ร่วมได้โดยไม่เกิดวงโหลด

import type { Prisma } from "@prisma/client";
import { writeAudit } from "@/lib/core/audit";
import { chatChannelToKey } from "@/lib/core/channels";
import { canManagePrivacy, coversUnit, isUnitScoped, VISIT_SCOPE_MODULES, type MemberActor } from "./access";
import { prisma } from "./db";
import { MemberForbiddenError, MemberInputError, MemberNotFoundError } from "./errors";

type Ctx = { tenantId: string; systemId: string; actorUserId?: string | null };

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const read = (settings: unknown): boolean => obj(obj(obj(settings).member).visibility).allBranches === true;

/** สมาชิกคนนี้อยู่ในสาขาของคนนี้ไหม: เห็นทั้งร้าน · สาขาหลักอยู่ในสิทธิ์ตน · หรือเคยมาใช้บริการที่สาขาตน (ไม่ขึ้นกับสวิตช์) */
export async function inOwnBranches(
  ctx: Pick<Ctx, "tenantId">,
  actor: MemberActor,
  customer: { id: string; homeUnitId: string | null },
  db: Pick<Prisma.TransactionClient, "memberActivity"> = prisma,
): Promise<boolean> {
  if (!isUnitScoped(actor) || coversUnit(actor, customer.homeUnitId)) return true;
  const seen = await db.memberActivity.count({
    where: { tenantId: ctx.tenantId, customerId: customer.id, unitId: { in: actor.unitAccess }, module: { in: [...VISIT_SCOPE_MODULES] } },
  });
  return seen > 0;
}

/**
 * คนที่กดย้ายห้องแชทนี้ (และบัญชีแชทของห้อง) ไปให้ลูกค้าคนอื่นได้ไหม (รอบ 16) — ผูกห้องได้ = ลูกค้าคนนั้นล็อกอินด้วยบัญชีแชทนี้ได้
 * ถูกจำกัดสาขา = ไม่ได้เมื่อห้อง **หรือ** บัญชีแชทของห้องเป็นของลูกค้าที่ไม่ได้สังกัดสาขาตน (ห้องที่ยังไม่บันทึกลูกค้าแต่บัญชีผูกอยู่แล้วก็นับ)
 */
export async function mayTakeRoom(
  ctx: Pick<Ctx, "tenantId">,
  viewer: MemberActor,
  room: { channel: Parameters<typeof chatChannelToKey>[0]; externalUserId: string; customerId: string | null },
): Promise<boolean> {
  if (!isUnitScoped(viewer)) return true;
  const row = await prisma.memberChannelIdentity.findFirst({
    where: { tenantId: ctx.tenantId, channel: chatChannelToKey(room.channel), externalId: room.externalUserId },
    select: { customerId: true },
  });
  const ids = [row?.customerId, room.customerId].filter((x): x is string => !!x);
  if (ids.length === 0) return true;
  const holders = await prisma.customer.findMany({ where: { id: { in: ids }, tenantId: ctx.tenantId }, select: { homeUnitId: true } });
  return holders.every((h) => coversUnit(viewer, h.homeUnitId));
}

/** รายการมีมูลค่าหนึ่งรายการ: ของสมาชิกคนไหน และเกิดที่สาขาไหน (ว่าง = ไม่รู้ ⇒ ใช้สาขาสังกัดของสมาชิก) */
export type ValueItem = { customerId: string; recordUnitId?: string | null };

/**
 * คนนี้ทำงานหลังร้านที่แตะมูลค่ากับรายการนี้ได้ไหม (รอบ 16) — ไม่ถูกจำกัดสาขา = ได้เสมอ · จำกัดสาขา = รายการของสาขาที่ดูแลเท่านั้น
 * 🔴 ไม่ถามสวิตช์ "เห็นสมาชิกทุกสาขา" และไม่นับ "เคยซื้อ/เคยแวะ" (ทำให้เกิดเองได้ด้วยบิล 1 บาท) · ผู้เรียกตอบ "ไม่พบ" ข้อความเดียวกับรายการที่ไม่มีจริง
 * `ctx.systemId` = ระบบสมาชิก · ไม่พบสมาชิกในระบบนี้และไม่รู้สาขาของรายการ = ไม่ได้
 */
export async function mayHandleValues(ctx: Pick<Ctx, "tenantId" | "systemId">, actor: MemberActor, items: ValueItem[], db: Pick<Prisma.TransactionClient, "customer"> = prisma): Promise<boolean[]> {
  if (!isUnitScoped(actor)) return items.map(() => true);
  const byHome = [...new Set(items.filter((x) => !x.recordUnitId).map((x) => x.customerId))];
  const rows = byHome.length ? await db.customer.findMany({ where: { id: { in: byHome }, tenantId: ctx.tenantId, memberSystemId: ctx.systemId }, select: { id: true, homeUnitId: true } }) : [];
  const home = new Map(rows.map((r) => [r.id, r.homeUnitId]));
  return items.map((x) => coversUnit(actor, x.recordUnitId || home.get(x.customerId)));
}
export async function mayHandleValue(ctx: Pick<Ctx, "tenantId" | "systemId">, actor: MemberActor, x: ValueItem, db?: Pick<Prisma.TransactionClient, "customer">): Promise<boolean> {
  return (await mayHandleValues(ctx, actor, [x], db))[0]!;
}

/** ขอบเขตสาขาของ actor (§6.1) — homeUnitId ในสิทธิ์ตน หรือเคยมีกิจกรรมที่สาขาตน
 *  CRM C5.5-fix14 ▸ export ให้ `service.ts memberLinkScope` (การอ่านสมาชิกตาม Party จากโมดูลอื่น) ใช้ตัวตัดสินเดียวกับหน้ารายชื่อ ◂ */
export function actorScopeWhere(actor: MemberActor): Prisma.CustomerWhereInput | null {
  if (!isUnitScoped(actor)) return null;
  // M3.7 — นับเฉพาะแถว "ซื้อ/จอง/ใช้บริการ" (VISIT_SCOPE_MODULES) ด่านเดียวกับ profile.assertVisible
  return { OR: [{ homeUnitId: { in: actor.unitAccess } }, { activities: { some: { unitId: { in: actor.unitAccess }, module: { in: [...VISIT_SCOPE_MODULES] } } } }] };
}

/** ร้านเปิดให้พนักงานที่จำกัดสาขาเห็นสมาชิกทุกคนของระบบสมาชิกนี้ไหม */
export async function seesAllBranches(ctx: Pick<Ctx, "tenantId" | "systemId">, db: Pick<Prisma.TransactionClient, "appSystem"> = prisma): Promise<boolean> {
  const sys = await db.appSystem.findFirst({ where: { id: ctx.systemId, tenantId: ctx.tenantId, type: "MEMBER" }, select: { settings: true } });
  return read(sys?.settings);
}

/** เปิด/ปิดสวิตช์ — ขยายการเห็นข้อมูลส่วนบุคคล ⇒ ต้องมี `member.privacy.manage` (ผู้จัดการไม่ได้โดยปริยาย) */
export async function setSeesAllBranches(ctx: Ctx, actor: MemberActor, allBranches: boolean): Promise<{ allBranches: boolean; previous: boolean }> {
  if (!canManagePrivacy(actor)) {
    throw new MemberForbiddenError("บัญชีของคุณยังไม่ได้รับสิทธิ์ตั้งการเห็นสมาชิกข้ามสาขา — ขอสิทธิ์ \"จัดการความเป็นส่วนตัว\" จากเจ้าของร้านก่อน");
  }
  if (typeof allBranches !== "boolean") throw new MemberInputError("เลือกเปิดหรือปิดการเห็นสมาชิกข้ามสาขา");
  // ล็อกแถว: ค่าตั้งทุกเรื่องของระบบอยู่ก้อนเดียวกัน — อ่านแล้วเขียนทับโดยไม่ล็อกจะลบค่าที่เรื่องอื่นเพิ่งบันทึก
  const previous = await prisma.$transaction(async (tx) => {
    const [row] = await tx.$queryRaw<{ settings: unknown }[]>`SELECT "settings" FROM "AppSystem" WHERE "id" = ${ctx.systemId} AND "tenantId" = ${ctx.tenantId} AND "type" = 'MEMBER' FOR UPDATE`;
    if (!row) throw new MemberNotFoundError("ไม่พบระบบสมาชิกนี้ในร้านนี้");
    const root = obj(row.settings);
    const member = obj(root.member);
    const settings = { ...root, member: { ...member, visibility: { ...obj(member.visibility), allBranches } } };
    await tx.appSystem.update({ where: { id: ctx.systemId }, data: { settings: settings as Prisma.InputJsonValue } });
    return read(row.settings);
  });
  await writeAudit({
    tenantId: ctx.tenantId,
    actorId: ctx.actorUserId ?? (actor.userId || null),
    action: "member.visibility.all_branches",
    targetType: "AppSystem",
    targetId: ctx.systemId,
    before: { allBranches: previous },
    after: { allBranches },
  });
  return { allBranches, previous };
}
