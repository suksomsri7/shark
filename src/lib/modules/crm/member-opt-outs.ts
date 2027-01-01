// member-opt-outs.ts — "ลูกค้าสมาชิกคนนี้เคยขอไม่รับช่องทางไหนฝั่ง CRM" ให้โมดูลสมาชิกถามตอนรวมสมาชิก (native C11)
//
// 🔴 เรียกระหว่างโมดูลฝั่งเซิร์ฟเวอร์เท่านั้น: **ไม่ตรวจสิทธิ์ผู้เรียก** และข้ามขอบเขตการมองเห็นของ CRM — ห้ามต่อออก API/เครื่องมือ/หน้าจอ
// อ่านล้วน ไม่ล็อกแถว · คืนรหัส คีย์ช่องทาง และเวลาเท่านั้น (ไม่มีชื่อ เบอร์ อีเมล)
//
// ผู้ติดต่อที่นับ — ทุกระบบ CRM ของร้าน รวมที่เก็บถาวร (`archiveContact` แตะแค่ `archivedAt`):
//   linked     = `memberCustomerId` ชี้สมาชิกในรายการ
//   sameParty  = Party เดียวกัน (ตามการรวม Party ทั้งสาย) และยังไม่ผูกสมาชิกคนใด
//   samePartyOtherMember = Party เดียวกัน แต่ผูกสมาชิกที่ไม่อยู่ในรายการ (ร้านมีสองระบบสมาชิก · สมาชิกซ้ำที่ยังไม่รวม) — คนเดียวกัน จึงนับ (เกินดีกว่าขาด)
//   mergedInto = ถูกรวมเข้าผู้ติดต่อที่นับ ทุกทอด — `mergeContacts` ไม่ย้ายแถว CrmContactConsent และไม่ใส่ `memberCustomerId` ให้แถวที่ถูกรวม
//   keptAfterMerge = ตัวที่เก็บไว้ของผู้ติดต่อสามแบบแรก ทุกทอด — ปกติได้ Party/สมาชิกตามมาด้วย แต่ย้าย Party ได้ตอนรวมแล้วเลือกเบอร์ของอีกคน (`partyAfterChange`)
// แหล่งของ "ขอไม่รับ" (อย่างใดอย่างหนึ่งพอ):
//   ธง `marketingOptOut` = ทุกช่องทางที่ `canConsent` ในทะเบียน `core/channels.ts` (วันนี้ LINE · WHATSAPP · EMAIL · SMS · PHONE · PUSH)
//   ธง `emailOptOut` = EMAIL อย่างเดียว
//   แถว CrmContactConsent ล่าสุดของช่องทางนั้นเป็น "ไม่รับ" (ตรรกะเดียวกับ `latestCrmStates`) — แถวล่าสุดเป็น "รับ" ไม่ล้างธง (ตรงกับ `canContact`)
//   `emailBouncedAt` (เด้ง ≠ ขอไม่รับ) และ `trackingOptOut` ไม่นับ
// คีย์ช่องทาง = ทะเบียนเดียวกับ `MemberConsent.channel` ของสมาชิก — ชื่อตรงกันทุกตัว ไม่ต้องแปลง

import { Prisma } from "@prisma/client";
import { getChannel } from "@/lib/core/channels";
import { flaggedChannels } from "./consents";
import { OPT_OUT_CHANNEL } from "./contacts-shared";
import { prisma } from "./db";
import { erasedContactIds } from "./erased";

type Tx = Prisma.TransactionClient;
type Db = typeof prisma | Tx;

/** เพดานของการเรียกหนึ่งครั้ง — ถูกเรียกขณะโมดูลสมาชิกถือล็อก · เกินข้อใด = `incomplete: true` */
export const OPT_OUT_LIMITS = { members: 200, parties: 1_000, contacts: 1_000, depth: 20 } as const;

export type OptOutVia = "linked" | "sameParty" | "samePartyOtherMember" | "mergedInto" | "keptAfterMerge";
export type MemberOptOut = {
  /**
   * ช่องทางที่ขอไม่รับ (ลำดับทะเบียน) · `at` = ครั้งล่าสุดที่บันทึกว่าไม่รับ จากแถว CrmContactConsent
   * 🔴 null = มีที่มาอย่างน้อยหนึ่งแห่งที่ไม่รู้เวลา ⇒ ถือว่าใหม่กว่าเสมอ — เช็ก `at === null` ก่อนเทียบ (`null >= Date` ใน JS เป็น false = กลายเป็น "เก่ากว่า")
   *   ธง `emailOptOut` ไม่เคยรู้เวลา: ตั้งคนละธุรกรรมกับแถว และผู้ติดต่อที่ผูกสมาชิกไม่มีแถวฝั่ง CRM · ลบตาม PDPA ตั้งธงโดยไม่มีแถว
   *   ธง `marketingOptOut` รู้เวลา: `setOptOut` และการรวมผู้ติดต่อเขียนแถว MARKETING ในธุรกรรมเดียวกับธงทุกครั้ง (การรวม ⇒ เวลาที่รวม)
   */
  channels: { channel: string; at: Date | null }[];
  /** ผู้ติดต่อที่เป็นที่มา (เฉพาะที่มีช่องทางขอไม่รับ) · `via` = เจอจากทั้งชุดที่ส่งมาทางไหน (ค่าเดียวกันทั้งใน `all` และ `byCustomer`) · `erased` = ถูกลบตาม PDPA: ธงของเขา**ระบบเปิดให้ตอนลบ** ลูกค้าไม่ได้กดเอง */
  contacts: { id: string; via: OptOutVia; erased: boolean; channels: string[] }[];
};
export type MemberOptOuts = {
  /** ทุกรหัสที่ส่งมามีคำตอบ (ไม่มีการขอไม่รับ = รายการว่าง) · ผู้ติดต่อหนึ่งคนอยู่ใต้สมาชิกได้หลายคน (Party เดียวกัน) */
  byCustomer: Record<string, MemberOptOut>;
  /** รวมทั้งชุดที่ส่งมา */
  all: MemberOptOut;
  /** true = ชนเพดาน อ่านไม่ครบ ⇒ ผู้เรียกต้องถือว่าขอไม่รับ "ทุกช่องทาง" ไม่ใช่เชื่อรายการที่ได้ */
  incomplete: boolean;
};

type Parents = ReadonlyMap<string, string | null>;
/** ไต่ `mergedIntoId` ขึ้นไปทุกทอดในชุดที่อ่านมา (รวมตัวเอง · วงวน = หยุดเมื่อเจอซ้ำ) */
function upward(id: string, parentOf: Parents): string[] {
  const path = new Set<string>();
  for (let cur: string | null | undefined = id; cur && !path.has(cur); cur = parentOf.get(cur)) path.add(cur);
  return [...path];
}
/** ปลายสายการรวม = ตัวแทนของ "คนเดียวกัน" (วงวน = ตัวที่รหัสน้อยสุดในวง — ทุกจุดเข้าได้ตัวเดียวกัน) */
function rootOf(id: string, parentOf: Parents): string {
  const top = upward(id, parentOf).at(-1)!;
  return parentOf.get(top) ? upward(top, parentOf).sort()[0]! : top;
}

/** Party ทุกตัวที่ถูกรวมเป็นคนเดียวกับชุดนี้ (ขึ้นหาตัวที่เหลือ + ลงหาตัวที่ถูกรวม) — หนึ่งคิวรีต่อทอด */
async function partyFamily(db: Db, tenantId: string, ids: string[]): Promise<{ parentOf: Map<string, string | null>; incomplete: boolean }> {
  const parentOf = new Map<string, string | null>(ids.map((id) => [id, null]));
  let frontier = ids;
  for (let depth = 0; frontier.length > 0; depth += 1) {
    if (depth > OPT_OUT_LIMITS.depth || parentOf.size > OPT_OUT_LIMITS.parties) return { parentOf, incomplete: true };
    const rows = await db.party.findMany({
      where: { tenantId, OR: [{ id: { in: frontier } }, { mergedIntoId: { in: frontier } }] },
      select: { id: true, mergedIntoId: true },
      take: 2 * OPT_OUT_LIMITS.parties + 1,
    });
    if (rows.length > 2 * OPT_OUT_LIMITS.parties) return { parentOf, incomplete: true };
    const next = new Set<string>();
    for (const r of rows) for (const id of [r.id, r.mergedIntoId]) if (id && !parentOf.has(id)) next.add(id);
    for (const id of next) parentOf.set(id, null);
    for (const r of rows) parentOf.set(r.id, r.mergedIntoId);
    frontier = [...next];
  }
  return { parentOf, incomplete: false };
}

const CONTACT_SELECT = { id: true, systemId: true, partyId: true, memberCustomerId: true, mergedIntoId: true, marketingOptOut: true, emailOptOut: true } as const;

/**
 * `members` = สมาชิกทั้งสายการรวม พร้อม `partyId` ของแต่ละคน (แถว Customer ส่งตรงได้) — CRM ไม่อ่านตารางสมาชิกเอง และบังคับช่อง
 * `partyId` ให้ผู้เรียกลืมไม่ได้ · ต้องส่งตัวที่ถูกรวมไปก่อนด้วย เพราะผู้ติดต่อย้ายไปชี้ตัวที่เก็บไว้หลัง commit และเฉพาะ CRM ที่เปิดสะพาน
 *
 * `tx` = อ่านใน transaction ของผู้เรียก · จำนวนคิวรีไม่ขึ้นกับจำนวนรหัส: Party (ทอดการรวม + 1) · ผู้ติดต่อ (1 + ทอดการรวมที่ไกลสุด + 1) · ความยินยอม 1 · ลบ PDPA ≤ 1
 */
export async function optOutsOfMember(tenantId: string, members: readonly { id: string; partyId: string | null }[], tx?: Tx): Promise<MemberOptOuts> {
  if (!tenantId) throw new Error("optOutsOfMember: ต้องระบุร้าน");
  const db: Db = tx ?? prisma;
  const customerIds = [...new Set(members.map((m) => m.id))];
  let incomplete = customerIds.length > OPT_OUT_LIMITS.members;
  const asked = new Set(customerIds.slice(0, OPT_OUT_LIMITS.members));
  const partyIds = [...new Set(members.flatMap((m) => (asked.has(m.id) && m.partyId ? [m.partyId] : [])))];

  // ── Party → สมาชิก: คนละตัวแต่ถูกรวมเป็นคนเดียวกัน = ปลายสายเดียวกัน ──
  const family = partyIds.length > 0 ? await partyFamily(db, tenantId, partyIds) : { parentOf: new Map<string, string | null>(), incomplete: false };
  incomplete ||= family.incomplete;
  const ownersByParty = new Map<string, Set<string>>();
  for (const m of members) {
    if (!asked.has(m.id) || !m.partyId) continue;
    const root = rootOf(m.partyId, family.parentOf);
    ownersByParty.set(root, (ownersByParty.get(root) ?? new Set()).add(m.id));
  }

  // ── ผู้ติดต่อ: ผูกตรง + Party เดียวกัน แล้วไล่สายการรวมทั้งลง (ตัวที่ถูกรวมเข้ามา) และขึ้น (ตัวที่เก็บไว้) หนึ่งคิวรีต่อทอด
  //   รวมข้ามระบบ CRM ไม่ได้ ⇒ ขาลงกรอง systemId ให้ใช้ดัชนี ──
  type Row = Prisma.CrmContactGetPayload<{ select: typeof CONTACT_SELECT }>;
  const contacts = new Map<string, Row>();
  const seeds = new Map<string, { via: OptOutVia; owners: ReadonlySet<string> }>();
  let where: Prisma.CrmContactWhereInput = { OR: [{ memberCustomerId: { in: [...asked] } }, { partyId: { in: [...family.parentOf.keys()] } }] };
  for (let depth = 0; asked.size > 0; depth += 1) {
    if (depth > OPT_OUT_LIMITS.depth + 1) {
      incomplete = true;
      break;
    }
    const rows: Row[] = await db.crmContact.findMany({ where: { AND: [{ tenantId }, where] }, select: CONTACT_SELECT, orderBy: { id: "asc" }, take: OPT_OUT_LIMITS.contacts + 1 });
    const fresh = rows.filter((r) => !contacts.has(r.id));
    if (contacts.size + fresh.length > OPT_OUT_LIMITS.contacts) incomplete = true;
    for (const r of fresh.slice(0, OPT_OUT_LIMITS.contacts - contacts.size)) {
      contacts.set(r.id, r);
      if (depth > 0) continue;
      const linked = r.memberCustomerId !== null && asked.has(r.memberCustomerId);
      const byParty = r.partyId ? ownersByParty.get(rootOf(r.partyId, family.parentOf)) : undefined;
      seeds.set(r.id, { via: linked ? "linked" : r.memberCustomerId ? "samePartyOtherMember" : "sameParty", owners: new Set([...(linked ? [r.memberCustomerId!] : []), ...(byParty ?? [])]) });
    }
    if (fresh.length === 0 || incomplete) break;
    const kept = [...new Set(fresh.flatMap((r) => (r.mergedIntoId && !contacts.has(r.mergedIntoId) ? [r.mergedIntoId] : [])))];
    where = { OR: [{ systemId: { in: [...new Set(fresh.map((r) => r.systemId))] }, mergedIntoId: { in: fresh.map((r) => r.id) } }, { id: { in: kept } }] };
  }

  // ── การถอนรายช่องทาง: แถวล่าสุดต่อ (ผู้ติดต่อ, ช่องทาง) ──
  const states =
    contacts.size > 0
      ? await db.$queryRaw<{ contactId: string; channel: string; granted: boolean; createdAt: Date }[]>`
          SELECT DISTINCT ON ("contactId", "channel") "contactId", "channel", "granted", "createdAt" FROM "CrmContactConsent"
           WHERE "tenantId" = ${tenantId} AND "contactId" = ANY(${[...contacts.keys()]}::text[])
           ORDER BY "contactId", "channel", "createdAt" DESC, "id" DESC`
      : [];
  const refusedAt = new Map<string, Map<string, Date>>();
  for (const s of states) if (!s.granted) refusedAt.set(s.contactId, (refusedAt.get(s.contactId) ?? new Map<string, Date>()).set(s.channel, s.createdAt));

  // การลบตาม PDPA เปิดธงทั้งสองเสมอ (`anonymizeContactInTx`) ⇒ ถามเฉพาะแถวที่เปิดทั้งคู่
  const erased = await erasedContactIds(tenantId, [...contacts.values()].filter((c) => c.marketingOptOut && c.emailOptOut).map((c) => c.id), db);

  // ── ประกอบ: สายการรวมเดียวกัน = คนเดียวกัน ⇒ เป็นของสมาชิกทุกคนที่เจอในสายนั้น ──
  const mergedInto = new Map([...contacts.values()].map((c) => [c.id, c.mergedIntoId]));
  const ownersByChain = new Map<string, Set<string>>();
  const aboveSeeds = new Set<string>();
  for (const [id, seed] of seeds) {
    const root = rootOf(id, mergedInto);
    const owners = ownersByChain.get(root) ?? new Set<string>();
    for (const o of seed.owners) owners.add(o);
    ownersByChain.set(root, owners);
    for (const up of upward(id, mergedInto)) aboveSeeds.add(up);
  }
  const viaOf = (id: string): OptOutVia =>
    seeds.get(id)?.via ?? (aboveSeeds.has(id) && !upward(id, mergedInto).some((up) => seeds.has(up)) ? "keptAfterMerge" : "mergedInto");
  const found = [...contacts.values()].flatMap((c) => {
    const rows = refusedAt.get(c.id) ?? new Map<string, Date>();
    const at = new Map<string, Date | null>();
    for (const [channel, when] of rows) if (channel !== OPT_OUT_CHANNEL && getChannel(channel)?.canConsent) at.set(channel, when);
    // ไม่รู้ว่าธงถูกตั้งเมื่อไร = null ไม่ยืมเวลาจากแถวอื่น (เหตุผลที่ `MemberOptOut.channels`)
    const newsAt = erased.has(c.id) ? null : (rows.get(OPT_OUT_CHANNEL) ?? null);
    for (const channel of flaggedChannels(c)) at.set(channel, c.emailOptOut && channel === "EMAIL" ? null : latest(at.get(channel), newsAt));
    if (at.size === 0) return [];
    return [{ id: c.id, via: viaOf(c.id), erased: erased.has(c.id), owners: ownersByChain.get(rootOf(c.id, mergedInto)) ?? new Set<string>(), at }];
  });
  const summary = (list: typeof found): MemberOptOut => {
    const at = new Map<string, Date | null>();
    for (const f of list) for (const [channel, when] of f.at) at.set(channel, latest(at.get(channel), when));
    const inOrder = (m: ReadonlyMap<string, unknown>) => ALL_CHANNELS().filter((key) => m.has(key));
    return { channels: inOrder(at).map((channel) => ({ channel, at: at.get(channel) ?? null })), contacts: list.map((f) => ({ id: f.id, via: f.via, erased: f.erased, channels: inOrder(f.at) })) };
  };
  return { byCustomer: Object.fromEntries(customerIds.map((id) => [id, summary(found.filter((f) => f.owners.has(id)))])), all: summary(found), incomplete };
}

/** เวลาล่าสุดของสองที่มา (`a` undefined = ยังไม่มีที่มาก่อนหน้า) · ฝั่งใดไม่รู้เวลา = ไม่รู้เวลา */
const latest = (a: Date | null | undefined, b: Date | null): Date | null => (a === undefined ? b : a && b ? (a > b ? a : b) : null);
const ALL_CHANNELS = () => flaggedChannels({ marketingOptOut: true, emailOptOut: true });
