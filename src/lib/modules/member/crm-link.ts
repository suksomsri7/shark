// crm-link.ts — สมาชิกที่ CRM ค้นเจอ และตัวตนเต็มของสมาชิกที่ CRM กำลังดึงเข้าเป็นผู้ติดต่อ (คู่มือ: ledger/native-plan/member/CRM-LINK-FACADE.md)
//
// 🔴 CRM เห็นผู้ติดต่อตามเจ้าของ/ทีม ไม่ใช่ตามสาขา ⇒ ตัวตนเต็มที่ออกจากไฟล์นี้หลุดพ้นกฎสาขาของสมาชิกถาวร
//    ออกได้เฉพาะ: คนกดเอง · อ่านสมาชิกได้ · เห็นทั้งร้านหรือดูแลสาขาหลักของสมาชิก · ACTIVE · ดูเบอร์/อีเมล/ชื่อของคนนี้ได้ตามนโยบายข้อมูลอ่อนไหว · มีบันทึกการเข้าถึงในธุรกรรมเดียวกัน
//    ไม่ผ่านข้อไหนก็ `null` เหมือนกัน — ผู้เรียกห้ามแต่งเหตุผลเอง
// กติกาค้น/ปิดบังไม่ได้เขียนใหม่ที่นี่: ขอบเขตสาขา + เพดานค้นเบอร์ = `list.buildWhere` · ปิดเบอร์/ชื่อของคนสาขาอื่น = `profile.briefFor` · ชื่อที่เป็นเบอร์/อีเมลที่ดูไม่ได้ = `app-contact.shownName`

import type { Prisma } from "@prisma/client";
import { emitOutbox } from "@/lib/core/outbox";
import type { ApiActor } from "@/lib/api/actor";
import { canReadMember, coversUnit, type MemberActor } from "./access";
import { hiddenContacts, shownName, viewerOf } from "./api/app-contact";
import { prisma } from "./db";
import { listLayout } from "./fields";
import { buildWhere, ownMemberIds } from "./list";
import { evaluateSensitiveAccess, type SensitiveTarget } from "./privacy";
import { briefFor, type MemberCtx } from "./profile";

type Tx = Prisma.TransactionClient;
type Db = Tx | typeof prisma;

/**
 * ผู้เรียกต้องบอกเองว่าเป็น AI/ระบบอัตโนมัติไหม — `MemberActor` แยก "AI ทำในนามคน" (`via: assistant/mcp-auto`) ออกจากคนกดเองไม่ได้
 * ค่า = `isAgentActor(apiActor)` · คนที่ล็อกอินหน้าเว็บ = false · ไม่ส่ง/ไม่ใช่ false = ถือเป็น AI
 */
export type LinkActor = MemberActor & { agent: boolean };

export type LinkCandidate = {
  id: string;
  memberCode: string;
  name: string;
  phoneMasked: string;
  tier: { name: string; color: string } | null;
  points: number;
  /** ดึงไม่ได้ (`linkable: false`) = `null` · ใช้ฝั่งเซิร์ฟเวอร์เท่านั้น ห้ามส่งออกไปถึงจอ/AI */
  partyId: string | null;
  /** สมาชิกของสาขาผู้ดู รวมคนที่เคยใช้บริการ (ไม่ขึ้นกับสวิตช์ "เห็นทุกสาขา") — ใช้แสดงผลเท่านั้น ไม่ใช่สิทธิ์ดึง */
  own: boolean;
  /** ผู้เรียกคนนี้เรียก `identityForLink` ตอนนี้แล้วจะได้ค่า — ใช้ตัดสินว่าโชว์ปุ่มดึงไหม (ตัดสินซ้ำเสมอตอนดึง) */
  linkable: boolean;
};

export type LinkIdentity = {
  id: string;
  memberCode: string;
  partyId: string | null;
  name: string;
  firstName: string | null;
  lastName: string | null;
  phone: string | null;
  email: string | null;
  status: "ACTIVE";
};

const TAKE_MAX = 10;
/** เท่ากับ op `members.search` */
const Q_MIN = 2;
const Q_MAX = 120;
/** 🔴 ห้ามขึ้นต้นด้วย `crm.` — `listAccessLog` ตัดแถวแบบนั้นทิ้ง (เป็นบันทึกของฝั่ง CRM) */
const LOG_PAGE = "member.crm_link";

/** พนักงาน/คีย์ที่อ่านโมดูลสมาชิกได้ — ลูกค้าเองไม่ใช่ผู้ใช้ CRM */
const mayRead = (actor: MemberActor | null | undefined): actor is MemberActor => !!actor && actor.role !== "CUSTOMER" && canReadMember(actor);

/** ไม่มีวันเห็นข้อมูลอ่อนไหว (ผู้ช่วยของ CRM ติดธงนี้ — `privacy.evaluateSensitiveAccess`) */
const isBlind = (actor: MemberActor): boolean => (actor as { noSensitive?: unknown }).noSensitive === true;

/** คนจริงที่กดเอง — คีย์ API มี `userId` ของผู้ออกคีย์ จึงดูแค่ userId ไม่ได้ */
const isPerson = (actor: LinkActor): boolean => actor.agent === false && !actor.apiRole && !actor.keyId && !isBlind(actor) && !!actor.userId;

/** ค่าว่างใน `where` ของ Prisma = ไม่กรอง (ข้ามร้าน/ข้ามระบบ) */
const isCtx = (ctx: MemberCtx | null | undefined): boolean => !!ctx?.tenantId && !!ctx.systemId;

/** ช่องที่ตัวตนเต็มพาออกไป — เบอร์สำรองไม่ได้ส่ง แต่ปนอยู่ในชื่อได้ (`app-contact.hiddenContacts` ปิดเหมือนกัน) */
const IDENTITY_KEYS: readonly string[] = ["name", "firstName", "lastName", "phone", "phone2", "email"];

/**
 * ในสมาชิกชุดนี้ ผู้เรียกดึงใครเข้า CRM ได้บ้าง — ด่านเดียวของทั้ง `linkable` และ `identityForLink`
 * 🔴 แคบกว่า `own` โดยตั้งใจ (มติ 1 ม.ค.): ดูสาขาหลักอย่างเดียว ไม่นับ "เคยใช้บริการ" — สร้างเองได้ด้วยบิล 1 บาท แล้วจะได้เบอร์เต็มของคนสาขาอื่น
 *    ไม่มีสาขาหลัก = เฉพาะผู้ที่เห็นทั้งร้าน
 */
async function linkableIds(ctx: MemberCtx, actor: LinkActor, ids: string[], db: Db): Promise<Set<string>> {
  if (ids.length === 0 || !isPerson(actor) || !mayRead(actor)) return new Set();
  const rows = await db.customer.findMany({
    where: { id: { in: ids }, tenantId: ctx.tenantId, memberSystemId: ctx.systemId, status: "ACTIVE", mergedIntoId: null },
    select: { id: true, homeUnitId: true },
  });
  const mine = rows.filter((r) => coversUnit(actor, r.homeUnitId)).map((r) => r.id);
  if (mine.length === 0) return new Set(); // รวมกรณีไม่ใช่ระบบสมาชิกของร้านนี้ ซึ่ง `listLayout` โยน
  // นับฟิลด์ที่เก็บถาวรด้วย — เก็บฟิลด์เบอร์ที่ตั้งอ่อนไหวไว้ ไม่ใช่การเปิดเบอร์
  const secret = (await listLayout(ctx, { includeArchived: true }, db)).sections.flatMap((s) =>
    s.fields
      .filter((f) => IDENTITY_KEYS.includes(f.key) && (s.sensitive || f.sensitive))
      .map((f): Pick<SensitiveTarget, "targetType" | "targetId"> => (s.sensitive ? { targetType: "SECTION", targetId: s.id } : { targetType: "FIELD", targetId: f.id })),
  );
  // คำตอบขึ้นกับตัวสมาชิกแค่ "สาขาหลักอยู่ในสิทธิ์" ซึ่งทุกคนใน `mine` ผ่านแล้ว ⇒ ถามครั้งเดียวต่อเป้าหมาย
  for (const t of new Map(secret.map((x) => [`${x.targetType}:${x.targetId}`, x])).values()) {
    if (!(await evaluateSensitiveAccess(ctx, actor, { ...t, customerId: mine[0]! }, db)).allowed) return new Set();
  }
  return new Set(mine);
}

/** รูปผู้เรียกของประตูแอป (`app-contact.ts` รับ `ApiActor`) — ผู้ที่ไม่มีวันเห็นข้อมูลอ่อนไหว = คีย์ไม่มี scope ซึ่งถูกปฏิเสธทุกฟิลด์อ่อนไหวเหมือนกัน */
function doorActorOf(ctx: MemberCtx, actor: MemberActor): ApiActor {
  const blind = isBlind(actor) || (!!actor.apiRole && actor.apiRole.toUpperCase() !== "ADMIN");
  return {
    kind: blind ? "apikey" : "user",
    module: "member",
    tenantId: ctx.tenantId,
    systemId: ctx.systemId,
    userId: actor.userId || null,
    keyName: "",
    scopes: [],
    membership: { role: actor.role === "CUSTOMER" ? "STAFF" : actor.role, unitAccess: actor.unitAccess, permissions: actor.permissions },
    can: () => false,
  };
}

/**
 * ค้นสมาชิกให้ CRM — ชื่อ · รหัสสมาชิก · เบอร์ · อีเมล (กติกาเดียวกับช่องค้นของแอปสมาชิก) · ไม่คืนจำนวนรวม (ใช้ไล่เบอร์ได้)
 * ไม่มีสิทธิ์อ่าน · คำค้นสั้น/ยาวเกิน · ไม่เจอ = `{ items: [] }` เหมือนกัน
 */
export async function searchForLink(ctx: MemberCtx, actor: LinkActor, input: { q: string; take?: number }): Promise<{ items: LinkCandidate[] }> {
  const q = String(input?.q ?? "").trim();
  if (!isCtx(ctx) || !mayRead(actor) || q.length < Q_MIN || q.length > Q_MAX) return { items: [] };
  const take = Math.min(Math.max(Math.trunc(Number(input.take ?? TAKE_MAX)) || 1, 1), TAKE_MAX);

  const found = await prisma.customer.findMany({
    where: { AND: [await buildWhere(ctx, actor, { q }), { status: { notIn: ["MERGED", "CLOSED"] }, mergedIntoId: null }] },
    select: { id: true, partyId: true },
    orderBy: [{ lastActivityAt: { sort: "desc", nulls: "last" } }, { id: "asc" }],
    take,
  });
  if (found.length === 0) return { items: [] };

  const ids = found.map((r) => r.id);
  const door = doorActorOf(ctx, actor);
  const [briefs, own, linkable, hidden] = await Promise.all([
    briefFor(ctx, actor, ids),
    ownMemberIds(ctx, actor, ids),
    linkableIds(ctx, actor, ids, prisma),
    hiddenContacts(door, viewerOf(door), ids),
  ]);
  const byId = new Map(briefs.map((b) => [b.id, b]));
  return {
    items: found.flatMap(({ id, partyId }) => {
      const b = byId.get(id);
      if (!b) return [];
      return [{
        id,
        memberCode: b.memberCode,
        name: shownName(b.name, b.memberCode, hidden(id)),
        phoneMasked: b.phoneMasked,
        tier: b.tier && { name: b.tier.name, color: b.tier.color },
        points: b.points,
        partyId: linkable.has(id) ? partyId : null,
        own: !own || own.has(id),
        linkable: linkable.has(id),
      }];
    }),
  };
}

/**
 * ตัวตนเต็มของสมาชิกหนึ่งคน สำหรับสร้าง/ผูกผู้ติดต่อ CRM — เงื่อนไขดูหัวไฟล์ · ไม่ผ่าน = `null`
 * 🔴 `tx` = ธุรกรรมที่สร้างผู้ติดต่อ และเรียกก่อนล็อกแถวอื่น: แถวสมาชิกถูกล็อกไว้จนจบ ⇒ การลบตาม PDPA ที่มาพร้อมกันต้องรอ
 *    แล้วจึงเห็นผู้ติดต่อที่เพิ่งผูกและลบตาม (ไม่งั้นตัวตนที่ลบไปแล้วค้างใน CRM) · ลำดับล็อกกับทางอื่นของ CRM: คู่มือข้อ 4
 */
export async function identityForLink(ctx: MemberCtx, actor: LinkActor, customerId: string, tx: Tx): Promise<LinkIdentity | null> {
  if (!isCtx(ctx) || !actor || !isPerson(actor) || !mayRead(actor) || typeof customerId !== "string" || !customerId) return null;
  // ไม่ใช้ FOR SHARE: สองธุรกรรมที่ดึงคนเดียวกันจะถือพร้อมกัน แล้วเดดล็อกตอนฝั่งใดเขียนแถวสมาชิก
  await tx.$queryRaw`SELECT "id" FROM "Customer" WHERE "id" = ${customerId} AND "tenantId" = ${ctx.tenantId} AND "memberSystemId" = ${ctx.systemId} FOR NO KEY UPDATE`;
  if (!(await linkableIds(ctx, actor, [customerId], tx)).has(customerId)) return null;
  const c = await tx.customer.findFirst({
    where: { id: customerId, tenantId: ctx.tenantId, memberSystemId: ctx.systemId, status: "ACTIVE", mergedIntoId: null },
    select: { id: true, memberCode: true, partyId: true, name: true, firstName: true, lastName: true, phone: true, email: true, homeUnitId: true },
  });
  if (!c) return null;
  await logIdentityRead(ctx, actor, c, tx);
  return {
    id: c.id,
    memberCode: c.memberCode ?? "",
    partyId: c.partyId,
    name: c.name ?? ([c.firstName, c.lastName].filter(Boolean).join(" ") || c.memberCode || ""),
    firstName: c.firstName,
    lastName: c.lastName,
    phone: c.phone,
    email: c.email,
    status: "ACTIVE",
  };
}

/** แถว `MemberAccessLog` + event ชุดเดียวกับ `privacy.logAccess` (ตัวนั้นเปิดธุรกรรมเอง จึงใช้ใน tx ของผู้เรียกไม่ได้) · บันทึกเสมอ ไม่ขึ้นกับนโยบาย `logAccess` ของฟิลด์ */
async function logIdentityRead(ctx: MemberCtx, actor: LinkActor, c: { id: string; homeUnitId: string | null }, tx: Tx): Promise<void> {
  const hr = await tx.hrEmployee.findFirst({ where: { tenantId: ctx.tenantId, linkedUserId: actor.userId }, select: { id: true, position: true }, orderBy: { createdAt: "asc" } });
  // ชนิดที่หน้าบันทึกการเข้าถึงมีป้ายไทยอยู่แล้ว ("ส่งออกข้อมูลของสมาชิก") — ต้นทางดูที่ `page`
  const target = { targetType: "EXPORT", targetId: c.id };
  const row = await tx.memberAccessLog.create({
    data: { tenantId: ctx.tenantId, customerId: c.id, userId: actor.userId, hrEmployeeId: hr?.id ?? null, hrPosition: hr?.position ?? null, ...target, page: LOG_PAGE },
    select: { id: true },
  });
  await emitOutbox(tx, {
    tenantId: ctx.tenantId,
    type: "member.sensitive.viewed",
    idempotencyKey: `member.sensitive.viewed#${row.id}`,
    payload: { customerId: c.id, userId: actor.userId, target, ...target, hrPosition: hr?.position ?? null },
    systemId: ctx.systemId,
    unitId: c.homeUnitId,
  });
}
