// consents.ts — ความยินยอมรายช่องทางของผู้ติดต่อ CRM (ใบ C1.4 · มติ C20 · R-E.11 · พิมพ์เขียว §4.3 §11.4 §11.7)
//
// ของที่ไฟล์นี้เป็นเจ้าของ
//   • `set` — **append-only** ลง CrmContactConsent (ไม่มี update/delete แถวเดิมเด็ดขาด — ประวัติคือหลักฐาน PDPA)
//   • `current` / `history` — สถานะล่าสุดต่อช่องทาง = แถวล่าสุดของช่องทางนั้น
//   • `canContact(contact, channel, {transactional?})` — **ตัวตัดสินตัวเดียว** ที่ผู้ส่งทุกเส้นทางของใบหลังเรียก (อีเมล · LINE ·
//     sequence · กฎอัตโนมัติ · portal) "ตอนส่งจริง" — ห้ามเขียนกติกานี้ซ้ำที่อื่น
// 🔴 แหล่งความจริงแหล่งเดียว (C20): ผู้ติดต่อที่ผูกสมาชิกแล้ว (`memberCustomerId`) อ่าน/เขียน `MemberConsent` ผ่าน facade สมาชิก
//    (`getConsents` / `lockConsents` / `setConsent`) และ **ไม่เขียน** CrmContactConsent — สองที่เก็บ = วันหนึ่งไม่ตรงกันเงียบ ๆ
// 🔴 native C7: CRM ไม่เขียนและไม่ล็อกแถว `MemberConsent` เอง — อ่านเพื่อตัดสินใน tx = `lockConsents` (คิวเดียวกับทุกผู้เขียนฝั่งสมาชิก ไม่มีแถวจอง)
//    ลำดับล็อก: แถว CrmContact → `lockConsents` → `setConsent` · READ COMMITTED · ห้ามแตะแถว Customer ก่อน `lockConsents` ในธุรกรรมเดียวกัน
//    คู่มือ: ledger/native-plan/member/CONSENT-LOCK-FOR-CRM.md
// 🔴 native C7: ลูกค้าขอไม่รับจริง = เรียก `setConsent(granted: false)` เสมอ แม้แถวเป็น false อยู่แล้ว — false มีสองความหมาย
//    (ถอนจริง / ไม่ได้ติ๊กตอนสมัคร) และมีแค่โมดูลสมาชิกที่แยกออก · แถวที่ถอนจริงอยู่แล้วไม่ถูกทับเวลา/ที่มา
// 🔴 `lockConsents` ของรหัสที่ถูกรวม = true ถ้ารหัสใดในสายยังยินยอม ("ยังมีอะไรให้ถอน") — ห้ามใช้ตัดสินว่าส่งได้ไหม (`canContact` ใช้ `getConsents`)
// 🔴 ระบบสมาชิกของลูกค้าคนนั้นหาได้ผ่าน facade (`memberRefs` ต่อระบบ MEMBER ของร้าน) · อ่านตาราง Customer ตรงแค่ `memberMerged`
// AUDIT-CLASS X8: marketing ต้องมีความยินยอมที่ "ให้ไว้" + ไม่ได้ขอไม่รับ · transactional ข้ามความยินยอม/การขอไม่รับได้
//   แต่ **อีเมลที่เด้ง (emailBouncedAt) = ส่งไม่ได้เสมอ** (มติผู้คุมงาน C1.4 ข้อ 7) · ไม่มีแถวความยินยอม = ไม่ส่ง marketing

import { randomUUID } from "node:crypto";
import type { CrmContact, Prisma } from "@prisma/client";
import { writeAudit } from "@/lib/core/audit";
import { consentChannels, getChannel } from "@/lib/core/channels";
import { emitOutbox } from "@/lib/core/outbox";
import type { ConsentDto, MemberActor } from "@/lib/modules/member";
import { prisma } from "./db";
import { listTargetCandidates } from "./integrations"; // CRM C3.6 ▸ raw lookup ตัวเดียวของระบบปลายทาง ◂
import { isAwaitingErase } from "./erase-hold";
import { contactWhere } from "./where";
import {
  CONSENT_SOURCES,
  ContactsError,
  OPT_OUT_CHANNEL,
  type ConsentHistoryRow,
  type ConsentState,
  type ConsentView,
  type ContactConsentSource,
} from "./contacts-shared";

// facade สมาชิก **โหลดตอนใช้** — crm facade ถูก import จาก account/ทะเบียน AI (วงกลมตอนโหลดไฟล์ = TDZ · เหตุผลเดียวกับ companies.ts)
const memberFacade = () => import("@/lib/modules/member");

export type ConsentsCtx = { tenantId: string; systemId: string; actorUserId?: string | null };
type Tx = Prisma.TransactionClient;
type Db = typeof prisma | Tx;

const NOT_FOUND_MSG = "ไม่พบผู้ติดต่อนี้ในระบบ CRM ที่เปิดอยู่ (อาจถูกลบหรืออยู่คนละระบบ) — รีเฟรชหน้าแล้วลองใหม่";
const fail = (code: ContactsError["code"], message: string, extra: { current?: string } = {}) => new ContactsError(code, message, extra);
const str = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : null);

/** ช่องที่ canContact / current ต้องรู้ (รับแถวเต็มของ CrmContact หรือส่วนย่อยที่มีคอลัมน์เหล่านี้) */
export type ContactConsentSubject = Pick<CrmContact, "id" | "tenantId" | "memberCustomerId" | "marketingOptOut" | "emailOptOut" | "emailBouncedAt"> &
  Partial<Pick<CrmContact, "systemId">>;

// ───────────────────────── ขอบเขต ─────────────────────────

async function resolveSystem(ctx: ConsentsCtx): Promise<void> {
  const ok =
    typeof ctx?.systemId === "string" && typeof ctx?.tenantId === "string" && ctx.systemId && ctx.tenantId
      ? await prisma.appSystem.findFirst({ where: { id: ctx.systemId, tenantId: ctx.tenantId, type: "CRM" }, select: { id: true } })
      : null;
  if (!ok) throw fail("NOT_FOUND", "ไม่พบระบบ CRM นี้ในร้านที่เปิดอยู่ — รีเฟรชหน้าแล้วลองใหม่");
}

/** AUDIT-CLASS X1: ผู้ติดต่อ 1 แถวผ่าน contactWhere (ระบบอื่น/ร้านอื่น = NOT_FOUND · ข้อความไม่สะท้อนข้อมูลของเขา) */
async function loadContact(ctx: ConsentsCtx, actor: MemberActor | null | undefined, id: unknown, db: Db = prisma): Promise<CrmContact> {
  if (!actor || actor.role === "CUSTOMER") throw fail("NOT_FOUND", NOT_FOUND_MSG);
  await resolveSystem(ctx);
  const cid = str(id);
  const row = cid ? await db.crmContact.findFirst({ where: { AND: [await contactWhere(ctx, actor, { db }), { id: cid }] } }) : null;
  if (!row) throw fail("NOT_FOUND", NOT_FOUND_MSG);
  return row;
}

/**
 * ระบบสมาชิกของลูกค้าคนนี้ (ถามผ่าน facade ทีละระบบ MEMBER ของร้าน — ร้านส่วนใหญ่มี 1–2 ระบบ)
 * null = ไม่พบในระบบสมาชิกใดของร้าน (ถูกลบตาม PDPA / id เก่า) ⇒ ผู้เรียกถือว่า "ไม่มีความยินยอม"
 */
export async function memberSystemOf(tenantId: string, customerId: string | null | undefined): Promise<{ systemId: string; memberCode: string; name: string } | null> {
  const cid = str(customerId);
  if (!tenantId || !cid) return null;
  // CRM C3.6 ▸ "ลูกค้าคนนี้อยู่ระบบสมาชิกไหน" = raw lookup ตัวเดียวของระบบปลายทาง (`listTargetCandidates` — ทุกระบบสมาชิกของร้าน) ◂
  const systems = (await listTargetCandidates(tenantId, "member")).slice(0, 20);
  const m = await memberFacade();
  for (const s of systems) {
    const refs = await m.memberRefs({ tenantId, systemId: s.id, actorUserId: null }, [cid]);
    const hit = refs.find((r) => r.id === cid);
    if (hit) return { systemId: s.id, memberCode: hit.memberCode, name: hit.name };
  }
  return null;
}

function memberError(e: unknown): unknown {
  if (e instanceof ContactsError) return e;
  const name = e instanceof Error ? e.name : "";
  if (name === "MemberNotFoundError") return fail("NOT_FOUND", (e as Error).message);
  if (name === "MemberInputError") return fail("VALIDATION", (e as Error).message);
  if (name === "MemberForbiddenError") return fail("FORBIDDEN", (e as Error).message);
  if (name === "MemberConflictError") return fail("CONFLICT", (e as Error).message);
  return e;
}

/** ช่องทางที่เก็บความยินยอมได้จริง (ทะเบียนกลาง D19 · `canConsent`) — ไม่รู้จัก/เก็บไม่ได้ = VALIDATION */
function consentChannel(raw: unknown): string {
  const key = String(raw ?? "").trim().toUpperCase();
  const def = key ? getChannel(key) : undefined;
  if (!def) throw fail("VALIDATION", `ยังไม่รู้จักช่องทาง "${String(raw ?? "").slice(0, 30)}" — เลือกจากรายการช่องทางของระบบ`);
  if (!def.canConsent) throw fail("VALIDATION", `ช่องทาง "${def.label}" ไม่ได้ใช้ส่งข่าวสารถึงลูกค้าโดยตรง จึงไม่ต้องเก็บความยินยอม — เลือกช่องทางอื่น`);
  return def.key;
}

/**
 * native C2b ▸ คนนี้ตั้งความยินยอมของผู้ติดต่อคนนี้ได้ไหม (เฉพาะเหตุสิทธิ์) — ผูกสมาชิก = สิทธิ์ของโมดูลสมาชิก (คีย์ที่ `setConsent` ของสมาชิกตรวจ) ·
 *   คีย์ API ของ CRM แตะความยินยอมของสมาชิกไม่ได้ (`crmOnly` ใน `set`) ◂
 */
export async function mayConsent(actor: MemberActor, memberLinked: boolean, crmOnly: boolean): Promise<boolean> {
  if (!memberLinked) return true;
  if (crmOnly) return false;
  return (await memberFacade()).hasMemberPerm(actor, "member.customer.update");
}

/** native C2b ▸ สถานะที่ผู้กดเห็นตอนกด (`at` = เวลาของแถวล่าสุด — แยกคำขอเก่าที่ค้างในเครือข่ายออกจากค่าที่บังเอิญเท่ากัน) ◂ */
export type ConsentExpected = { granted: boolean | null; at?: string | null };
/** ไม่ตรง = CONFLICT พร้อมสถานะปัจจุบัน (ยังไม่เขียนอะไร) · ผู้กดที่ไม่มีสิทธิ์เห็นเวลาของสมาชิกได้ `at: null` ⇒ เทียบแค่ค่า */
function assertConsentAsSeen(cur: { granted: boolean | null; at: Date | null } | undefined, seen: ConsentExpected): void {
  const granted = cur?.granted ?? null;
  const atKnown = seen.at !== undefined && !(seen.at === null && granted !== null);
  if (granted === seen.granted && (!atKnown || (cur?.at?.getTime() ?? null) === (seen.at ? new Date(seen.at).getTime() : null))) return;
  throw consentMoved(granted);
}
/** 409 ของ `expected` — มี `current` เสมอ ⇒ ชั้น REST ติดธง nothingWritten (รหัสกันกดซ้ำเดิมใช้ลองใหม่ได้) */
function consentMoved(granted: boolean | null, linkMoved = false): ContactsError {
  const [current, th] = granted === null ? ["none", "ยังไม่เคยบันทึก"] : granted ? ["granted", "ยินยอม"] : ["withdrawn", "ไม่ยินยอม"];
  return fail("CONFLICT", `${linkMoved ? "การผูกสมาชิกของผู้ติดต่อนี้เพิ่งเปลี่ยนระหว่างบันทึก ความยินยอมช่องทางนี้" : "ความยินยอมช่องทางนี้เพิ่งถูกบันทึกจากที่อื่น"} ตอนนี้คือ "${th}" ระบบจึงยังไม่บันทึก — ดูสถานะล่าสุดแล้วเลือกอีกครั้ง`, { current });
}

/** native C6 ▸ การผูกสมาชิกของผู้ติดต่อเปลี่ยนไประหว่างบันทึก (`expected` เป็นของที่เก็บเดิม จึงเทียบกับของใหม่ไม่ได้) */
class LinkChanged extends Error {}
/** native C7 ▸ สถานะของช่องทางในรูปที่ `expected` เทียบ (`granted: null` = ไม่เคยมีรายการ) */
const stateOf = (r: ConsentDto | undefined) => ({ granted: r?.granted ?? null, at: r?.grantedAt ?? r?.revokedAt ?? null });
/**
 * native C7 ▸ แถวนี้พิสูจน์ได้ไหมว่าเป็นการถอนจริงแล้ว (เรียก `setConsent` ซ้ำก็ไม่มีอะไรให้ประทับ) — ใช้กันการยิงซ้ำของ `ifChanged` เท่านั้น
 *   · เคยยืนยันไม่รับซ้ำ (`lastRefusedAt`) — โมดูลสมาชิกลงให้เฉพาะแถวที่ถอนจริง
 *   · ลูกค้าถอนเอง (`CUSTOMER_SELF`) — แถวไม่ติ๊กมาจากฟอร์มสมัคร/หน้าขายเท่านั้น
 *   นอกนั้น (STAFF · SIGNUP_FORM · LIFF · ไม่มีเวลา) บอกไม่ได้จากค่าที่คืน ⇒ ต้องเรียก
 */
const surelyWithdrawn = (r: ConsentDto | undefined): boolean => r?.granted === false && (r.lastRefusedAt !== null || (r.revokedAt !== null && r.source === "CUSTOMER_SELF"));
/** native C7 ▸ สมาชิกที่ผูกไว้ถูกรวมเข้าอีกคนแล้ว (ผู้ติดต่อยังไม่ถูกย้ายไปชี้คนที่เก็บไว้) — ดู `mergedIntoId` ไม่ใช่สถานะ */
const memberMerged = async (db: Db, tenantId: string, customerId: string): Promise<boolean> =>
  (await db.customer.count({ where: { id: customerId, tenantId, mergedIntoId: { not: null } } })) > 0;

/** native C6 ▸ ฐานยกเลิกธุรกรรมเพราะล็อกไขว้ (40P01) / ชนกัน (40001) · native C7 ▸ รอคิวความยินยอมเกินเวลาของธุรกรรม (P2028) = ย้อนครบแล้ว ลองใหม่ได้ ◂ */
function isTransient(e: unknown): boolean {
  let cur: unknown = e;
  for (let depth = 0; depth < 5 && cur && typeof cur === "object"; depth += 1) {
    const o = cur as { code?: unknown; originalCode?: unknown; kind?: unknown; cause?: unknown; meta?: { code?: unknown; driverAdapterError?: unknown } | null };
    if ([o.code, o.originalCode, o.meta?.code].some((c) => c === "P2034" || c === "P2028" || c === "40001" || c === "40P01") || o.kind === "TransactionWriteConflict") return true;
    cur = o.cause ?? o.meta?.driverAdapterError;
  }
  return false;
}
const EXPECTED_TRIES = 4;

function consentSource(raw: unknown): ContactConsentSource {
  const s = String(raw ?? "STAFF").trim().toUpperCase() || "STAFF";
  if (!(CONSENT_SOURCES as readonly string[]).includes(s)) throw fail("VALIDATION", `ที่มาของความยินยอม "${s.slice(0, 30)}" ยังไม่อยู่ในรายการของระบบ`);
  return s as ContactConsentSource;
}

/** ที่มาฝั่ง CRM → ที่มาที่ enum ของสมาชิกรับ (ค่าที่ตรงกันส่งตรง · ที่เหลือแปลงตามความหมาย) */
function memberSource(s: ContactConsentSource): string {
  switch (s) {
    case "WEB_FORM":
      return "SIGNUP_FORM";
    case "CHAT":
    case "PORTAL":
    case "UNSUBSCRIBE":
      return "CUSTOMER_SELF";
    default:
      return s;
  }
}

/**
 * AUDIT-CLASS X8: สถานะล่าสุดต่อช่องทางจากแถว CrmContactConsent (ใช้ใน tx ของการแปลงด้วย — R-E.11 คัดลอกครั้งเดียว)
 * ไม่รวมช่องทางเทียมของการขอไม่รับ (OPT_OUT_CHANNEL)
 */
export async function latestCrmStates(db: Db, tenantId: string, contactId: string): Promise<Map<string, { granted: boolean; source: string; at: Date }>> {
  const rows = await db.crmContactConsent.findMany({
    where: { tenantId, contactId, channel: { not: OPT_OUT_CHANNEL } },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: 500,
  });
  const out = new Map<string, { granted: boolean; source: string; at: Date }>();
  for (const r of rows) if (!out.has(r.channel)) out.set(r.channel, { granted: r.granted, source: r.source, at: r.createdAt });
  return out;
}

// ───────────────────────── set / current / history ─────────────────────────

/**
 * บันทึกความยินยอม 1 ช่องทาง
 * · ผู้ติดต่อที่ยังไม่เป็นสมาชิก ⇒ **เพิ่มแถวใหม่** ใน CrmContactConsent (append-only) + event `crm.contact.updated` ใน tx เดียวกัน
 * · ผู้ติดต่อที่ผูกสมาชิกแล้ว ⇒ เขียน MemberConsent ผ่าน facade สมาชิก (`setConsent`) และ **ไม่มี** แถวฝั่ง CRM
 * AUDIT-CLASS X3 (รีวิว C1.4 S3): ตัดสิน "CRM หรือสมาชิก" **หลังล็อกแถวผู้ติดต่อ** ใน tx — แปลงเป็นสมาชิกพร้อมกันไม่ทำให้เขียนผิดที่
 * CRM C5.4-D r2 ▸ S4 (มติผู้คุมงาน): `opts.ifChanged` — ตรวจ "ค่าล่าสุดของช่องทางนี้เท่ากับที่จะเขียนอยู่แล้วไหม" **ภายใต้ล็อกแถวผู้ติดต่อ**
 *   เท่ากัน (native C7: สมาชิก + ถอน = ต้องเป็นการถอนจริงแล้วด้วย `surelyWithdrawn`) = ไม่เขียนแถว/event/สมุดตรวจ แล้วคืน `unchanged: true` ⇒ ผู้เรียกที่อาจถูกยิงซ้ำพร้อมกัน (webhook แจ้งสแปมของ Resend)
 *   ได้ผลครั้งเดียวจริงระดับฐาน · ผู้ติดต่อที่ผูกสมาชิก: อ่าน/เขียน MemberConsent ผ่าน facade สมาชิก **ใน tx เดียวกัน** (ลำดับล็อก
 *   CrmContact → Customer แบบเดียวกับ `revokeOnMember`) และเขียนสมุดตรวจ `member.privacy.consent` เองหลัง tx (setConsent ใน tx ไม่เขียนให้)
 *   ผู้เรียกเดิมทุกรายไม่ส่งธงนี้ = พฤติกรรมเดิมทุกประการ (การบันทึกของพนักงานคือเหตุการณ์ที่ต้องมีแถวเสมอ แม้ค่าเท่าเดิม) ◂
 * native C6 ▸ `opts.expected` = เทียบแล้วเขียนเป็นอะตอมต่อผู้เขียนทุกทาง:
 *   · ยังไม่ผูกสมาชิก — ผู้เขียน CrmContactConsent ทุกทางล็อกแถว CrmContact ⇒ ล็อกนั้นพอ (READ COMMITTED)
 *   · ผูกสมาชิก — ผู้เขียน MemberConsent ทุกทางถือคิวความยินยอมของลูกค้าก่อนอ่าน ⇒ `lockConsents` เข้าคิวเดียวกันแล้วค่อยเทียบ
 *     คนที่บันทึกก่อนเรา = เรารอแล้วเห็นค่าใหม่ → 409 · คนที่มาทีหลัง = รอเราแล้วทับ (ลำดับจริง) ◂
 */
export async function set(
  ctx: ConsentsCtx,
  actor: MemberActor,
  contactId: string,
  input: { channel: string; granted: boolean; source?: string | null; note?: string | null },
  /** `crmOnly` = ผู้เรียกแตะความยินยอมของสมาชิกไม่ได้ (คีย์ API ของ CRM) — ตัดสินใต้ล็อกแถวผู้ติดต่อ */
  opts: SetOpts = {},
): Promise<SetResult> {
  if (!opts?.expected) return setOnce(ctx, actor, contactId, input, opts);
  const link = (await loadContact(ctx, actor, contactId)).memberCustomerId;
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await setOnce(ctx, actor, contactId, input, opts, link);
    } catch (e) {
      if (isTransient(e) && attempt < EXPECTED_TRIES) continue;
      if (!(e instanceof LinkChanged) && !isTransient(e)) throw e;
      // ธุรกรรมย้อนครบแล้ว ⇒ อ่านค่าปัจจุบัน (ที่เก็บปัจจุบัน) บอกผู้เรียก
      const channel = consentChannel(input?.channel);
      const { channels } = await channelsOf(ctx.tenantId, await loadContact(ctx, actor, contactId), true);
      throw consentMoved(channels.find((c) => c.channel === channel)?.granted ?? null, e instanceof LinkChanged);
    }
  }
}
type SetOpts = { ifChanged?: boolean; crmOnly?: boolean; expected?: ConsentExpected | null };
type SetResult = { channel: string; granted: boolean; via: "CRM" | "MEMBER"; unchanged?: true; at?: Date | null };

/** หนึ่งรอบของ `set` · `link` = การผูกสมาชิกตอนเริ่มคำสั่ง (ส่งเฉพาะเมื่อมี `expected`) — เปลี่ยนไปแล้ว = LinkChanged */
async function setOnce(
  ctx: ConsentsCtx,
  actor: MemberActor,
  contactId: string,
  input: { channel: string; granted: boolean; source?: string | null; note?: string | null },
  opts: SetOpts,
  link?: string | null,
): Promise<SetResult> {
  const channel = consentChannel(input?.channel);
  const source = consentSource(input?.source);
  const granted = input?.granted === true;
  const note = str(input?.note)?.slice(0, 500) ?? null;
  const contact = await loadContact(ctx, actor, contactId);
  if (contact.mergedIntoId) throw fail("VALIDATION", "ผู้ติดต่อนี้ถูกรวมเข้ากับอีกคนแล้ว — บันทึกความยินยอมที่ผู้ติดต่อที่เก็บไว้แทน");
  const ifChanged = opts?.ifChanged === true;
  const expected = opts?.expected ?? null;
  if (expected && contact.memberCustomerId !== link) throw new LinkChanged();
  const memberInTx = ifChanged || expected !== null; // native C2b ▸ `expected` ต้องอ่าน-เทียบ-เขียนฝั่งสมาชิกใน tx เดียวด้วย ◂
  // S4: ระบบสมาชิกหาไว้ก่อนเปิด tx (ไม่เปิด connection ที่สองระหว่างถือล็อก — กติกาเดียวกับ revokeOnMember)
  const preMemberSys = memberInTx && contact.memberCustomerId ? await memberSystemOf(ctx.tenantId, contact.memberCustomerId) : null;
  const mctxOf = (systemId: string) => ({ tenantId: ctx.tenantId, systemId, actorUserId: ctx.actorUserId ?? actor.userId ?? null });

  const decided = await prisma.$transaction(async (tx): Promise<{ member: string | null; unchanged?: true; memberWritten?: string; at?: Date | null; again?: boolean }> => {
    await tx.$queryRaw`SELECT "id" FROM "CrmContact" WHERE "id" = ${contact.id} AND "tenantId" = ${ctx.tenantId} FOR UPDATE`;
    const pre = await tx.crmContact.findFirst({ where: { id: contact.id, tenantId: ctx.tenantId, systemId: contact.systemId }, select: { memberCustomerId: true, mergedIntoId: true } });
    if (!pre) throw fail("NOT_FOUND", NOT_FOUND_MSG);
    if (pre.mergedIntoId) throw fail("VALIDATION", "ผู้ติดต่อนี้ถูกรวมเข้ากับอีกคนแล้ว — บันทึกความยินยอมที่ผู้ติดต่อที่เก็บไว้แทน");
    if (pre.memberCustomerId && opts?.crmOnly) throw fail("FORBIDDEN", "ลูกค้าคนนี้เป็นสมาชิกของร้าน — คีย์ API ของ CRM ตั้งความยินยอมของสมาชิกไม่ได้ ใช้คีย์ของระบบสมาชิก");
    if (expected && pre.memberCustomerId !== contact.memberCustomerId) throw new LinkChanged(); // native C6 ▸ ผูก/ถอด/เปลี่ยนสมาชิกแทรก: `set` ตอบ 409 พร้อมค่าปัจจุบัน ◂
    if (pre.memberCustomerId && memberInTx) {
      // CRM C5.4-D r3 ▸ R2-N5 (มติผู้คุมงาน): ผู้ติดต่อเพิ่งถูกผูกสมาชิก (หรือเปลี่ยนสมาชิก) ระหว่างที่อ่านไว้กับตอนล็อก = สถานะชั่วคราว
      //   ⇒ โยน error ที่ไม่มีรหัส (ผู้เรียกลองใหม่ได้ — webhook ตอบ 500 ให้ผู้ให้บริการยิงซ้ำ แล้วรอบนั้นเห็นการผูกครบ) ไม่ใช่ CONFLICT
      //   ถาวรที่ทำให้การถอนความยินยอมถูกข้ามเงียบ ๆ · สมาชิกที่ผูกไว้แต่หาไม่เจอจริง ๆ ยังเป็น CONFLICT เหมือนเดิม ◂
      if (pre.memberCustomerId !== contact.memberCustomerId) {
        throw new Error("ผู้ติดต่อนี้เพิ่งถูกผูกกับสมาชิกระหว่างบันทึกความยินยอม — ระบบจะบันทึกใหม่อีกครั้งอัตโนมัติ");
      }
      const sysId = preMemberSys?.systemId ?? null;
      if (!sysId) throw fail("CONFLICT", "ผู้ติดต่อนี้ผูกกับสมาชิกที่ไม่พบในระบบสมาชิกแล้ว — ตรวจการผูกสมาชิกก่อนบันทึกความยินยอม");
      let savedAt: Date | null = null;
      let again = false;
      try {
        const m = await memberFacade();
        const cur = (await m.lockConsents(mctxOf(sysId), pre.memberCustomerId, tx)).find((r) => r.channel === channel);
        const now = stateOf(cur);
        if (expected) assertConsentAsSeen(now, expected);
        // ให้: รหัสที่ถูกรวมแล้วตอบ unchanged ไม่ได้ (ค่า true เป็นของคนที่เก็บไว้) — ให้ `setConsent` ปฏิเสธ
        if (ifChanged && (granted ? now.granted === true && !(await memberMerged(tx, ctx.tenantId, pre.memberCustomerId)) : surelyWithdrawn(cur))) return { member: null, unchanged: true };
        const saved = await m.setConsent(mctxOf(sysId), actor, pre.memberCustomerId, { channel, granted, source: memberSource(source) }, tx);
        savedAt = stateOf(saved).at;
        again = saved.lastRefusedAt !== null && now.granted !== true; // R1 ต2 ▸ สมาชิกที่ถูกรวม: คนที่เก็บไว้ถอนแล้วแต่รหัสเก่ายังยินยอม = เพิ่งถอน (กติกาเดียวกับ `revokeOnMember`) ◂
      } catch (e) {
        // ให้ที่รหัสที่ถูกรวม = CONFLICT ข้อความของโมดูลสมาชิก **ไม่ติด `current`**: มี `current` แอปจะอ่านว่า "มีคนเปลี่ยนค่าไปก่อน" แล้วทิ้งข้อความที่บอกให้ไปหน้าสมาชิกที่เก็บไว้
        throw memberError(e);
      }
      return { member: null, memberWritten: pre.memberCustomerId, at: savedAt, again };
    }
    if (pre.memberCustomerId) return { member: pre.memberCustomerId };
    if (expected) assertConsentAsSeen((await latestCrmStates(tx, ctx.tenantId, contact.id)).get(channel), expected);
    if (ifChanged && (await latestCrmStates(tx, ctx.tenantId, contact.id)).get(channel)?.granted === granted) return { member: null, unchanged: true };
    const at = new Date();
    await tx.crmContactConsent.create({
      data: {
        tenantId: ctx.tenantId,
        systemId: contact.systemId,
        contactId: contact.id,
        channel,
        granted,
        source,
        note,
        createdById: ctx.actorUserId ?? null,
        // เวลาหลังได้ล็อกแถว (ไม่ใช้ now() ของ Postgres = เวลาเริ่ม tx) ⇒ ลำดับประวัติตรงลำดับที่บันทึกจริง
        createdAt: at,
      },
    });
    // AUDIT-CLASS X4: event ใน tx ของการเขียน · key `crm.contact.updated#<id>#<seq>` (R-C.8) · payload id/คีย์ล้วน
    await emitOutbox(tx, {
      tenantId: ctx.tenantId,
      systemId: contact.systemId,
      type: "crm.contact.updated",
      idempotencyKey: `crm.contact.updated#${contact.id}#${randomUUID().replace(/-/g, "")}`,
      payload: { contactId: contact.id, changedKeys: ["consent"], channel },
    });
    return { member: null as string | null, at };
  });

  if (decided.unchanged) return { channel, granted, via: contact.memberCustomerId ? "MEMBER" : "CRM", unchanged: true };
  if (decided.memberWritten) {
    await writeAudit({
      tenantId: ctx.tenantId,
      actorId: ctx.actorUserId ?? null,
      action: "member.privacy.consent",
      targetType: "Customer",
      targetId: decided.memberWritten,
      after: { channel, granted, source: memberSource(source), ...(decided.again ? { alreadyRefused: true } : {}) }, // รูปเดียวกับที่โมดูลสมาชิกเขียนเอง
    });
    return { channel, granted, via: "MEMBER", at: decided.at };
  }
  if (decided.member) {
    const sys = await memberSystemOf(ctx.tenantId, decided.member);
    if (!sys) throw fail("CONFLICT", "ผู้ติดต่อนี้ผูกกับสมาชิกที่ไม่พบในระบบสมาชิกแล้ว — ตรวจการผูกสมาชิกก่อนบันทึกความยินยอม");
    let saved: { grantedAt: Date | null; revokedAt: Date | null };
    try {
      saved = await (await memberFacade()).setConsent(
        { tenantId: ctx.tenantId, systemId: sys.systemId, actorUserId: ctx.actorUserId ?? actor.userId ?? null },
        actor,
        decided.member,
        { channel, granted, source: memberSource(source) },
      );
    } catch (e) {
      throw memberError(e);
    }
    return { channel, granted, via: "MEMBER", at: saved.grantedAt ?? saved.revokedAt };
  }
  await writeAudit({
    tenantId: ctx.tenantId,
    actorId: ctx.actorUserId ?? null,
    action: "crm.contact.consent",
    targetType: "CrmContact",
    targetId: contact.id,
    after: { channel, granted, source },
  });
  return { channel, granted, via: "CRM", at: decided.at };
}

/** native C2b ▸ การขอรับ/ไม่รับข่าวสารครั้งล่าสุด (แถวช่องทางเทียม MARKETING ที่ setOptOut เพิ่มทุกครั้ง) — null = ไม่เคยบันทึก · `granted` = รับข่าวสารได้ ◂ */
export async function latestMarketing(ctx: ConsentsCtx, actor: MemberActor, contactId: string): Promise<{ granted: boolean; source: string; at: Date } | null> {
  const contact = await loadContact(ctx, actor, contactId);
  const r = await prisma.crmContactConsent.findFirst({ where: { tenantId: ctx.tenantId, contactId: contact.id, channel: OPT_OUT_CHANNEL }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], select: { granted: true, source: true, createdAt: true } });
  return r ? { granted: r.granted, source: r.source, at: r.createdAt } : null;
}

/**
 * B1 (รีวิว C1.4 · C20 "เข้มสุดชนะ"): ช่องทางที่ผู้ติดต่อคนนี้ **ถอน/ไม่รับ** ฝั่ง CRM — แถวล่าสุดที่ granted=false ·
 * `marketingOptOut` ⇒ ทุกช่องทางที่เก็บความยินยอมได้ · `emailOptOut` ⇒ EMAIL
 * ใช้ตอนผู้ติดต่อกลายเป็น/ถูกรวมกับสมาชิก — ช่องทางเหล่านี้ต้องถูกถอนฝั่งสมาชิกด้วย (ไม่มีวัน "ให้" แทนลูกค้า)
 */
export async function crmRevocations(
  db: Db,
  tenantId: string,
  contact: { id: string; marketingOptOut: boolean; emailOptOut: boolean },
): Promise<string[]> {
  const out = new Set<string>();
  for (const [channel, s] of await latestCrmStates(db, tenantId, contact.id)) if (!s.granted) out.add(channel);
  for (const key of flaggedChannels(contact)) out.add(key);
  return [...out].sort();
}

/** native C11 ▸ ธงขอไม่รับ → คีย์ช่องทาง (กติกาเดียวกับ `canContact`): ไม่รับข่าวสาร = ทุกช่องทางที่ `canConsent` · ไม่รับอีเมล = EMAIL ◂ */
export const flaggedChannels = (c: { marketingOptOut: boolean; emailOptOut: boolean }): string[] =>
  consentChannels().map((d) => d.key as string).filter((key) => c.marketingOptOut || (c.emailOptOut && key === "EMAIL"));

/**
 * ถอนความยินยอมของสมาชิกผ่าน facade สมาชิก (`setConsent` granted=false · ที่มา STAFF) — **ถอนอย่างเดียว ไม่เคยให้**
 * native C7 ▸ เรียก `setConsent` **ทุกช่องทางที่ขอ** แม้ค่าเป็น false อยู่แล้ว (ไม่ติ๊กตอนสมัคร ≠ ถอน — ดูหัวไฟล์) · ผลแยกสองกอง:
 *   `revoked` = ถอนใหม่ (แถวเปลี่ยน) · `reaffirmed` = ถอนจริงอยู่ก่อนแล้ว แถวเดิมไม่ถูกแตะ โมดูลสมาชิกลงประวัติยืนยันซ้ำ — ห้ามบอกผู้ใช้/สมุดตรวจว่า "เพิ่งถอน" ◂
 *   `skipped` (R1 ต5) = ไม่ได้ส่งถึงสมาชิกเพราะผู้กดไม่มีสิทธิ์แก้สมาชิก และช่องนั้นไม่ยินยอมอยู่แล้ว — ผู้เรียกต้องลงสมุดตรวจของตัวเอง
 * · `opts.tx` (มติผู้คุมงาน C1.4 — atomic): อ่าน/เขียนใน transaction ของผู้เรียก · ถอนช่องไหนไม่ได้ = **โยน** (ผู้เรียก rollback ทั้งก้อน) ·
 *   ผู้เรียกต้องส่ง `memberSystemId` มาเอง (หาไว้ก่อนเปิด tx — ไม่เปิด connection ที่สองระหว่างถือล็อก) · ลำดับล็อก: แถว CrmContact → คิวความยินยอม (`lockConsents`) → แถว Customer
 * · ไม่ส่ง tx (setOptOut — ถอนก่อนบันทึกฝั่ง CRM): คืนช่องทางที่ถอนไม่สำเร็จให้ผู้เรียกตัดสิน · สมาชิกหาไม่พบ = ทุกช่องทางไม่สำเร็จ
 */
export async function revokeOnMember(
  ctx: ConsentsCtx,
  actor: MemberActor,
  customerId: string,
  channels: readonly string[],
  /** `source` (native C2b) = ที่มาที่บันทึกฝั่งสมาชิก — ไม่ส่ง = STAFF */
  opts: { tx?: Tx; memberSystemId?: string | null; source?: ContactConsentSource } = {},
): Promise<{ revoked: string[]; reaffirmed: string[]; failed: string[]; skipped: string[] }> {
  const want = [...new Set(channels)].filter((c) => getChannel(c)?.canConsent);
  if (want.length === 0) return { revoked: [], reaffirmed: [], failed: [], skipped: [] };
  const systemId = opts.memberSystemId ?? (opts.tx ? null : (await memberSystemOf(ctx.tenantId, customerId))?.systemId ?? null);
  if (!systemId) {
    if (opts.tx) throw fail("CONFLICT", "ไม่พบสมาชิกที่ผูกไว้ในระบบสมาชิก จึงถอนความยินยอมไม่ได้ — ระบบยกเลิกรายการทั้งหมดให้แล้ว (ข้อมูลไม่เปลี่ยน)");
    return { revoked: [], reaffirmed: [], failed: want, skipped: [] };
  }
  const m = await memberFacade();
  const mctx = { tenantId: ctx.tenantId, systemId, actorUserId: ctx.actorUserId ?? actor.userId ?? null };
  // ถือคิวก่อนเขียนช่องแรก + รู้ว่าช่องไหนยังยินยอมอยู่ (สมาชิกที่ถูกรวม: คนที่เก็บไว้ถอนแล้วแต่รหัสเก่ายังยินยอม = ยังเป็นการถอนใหม่)
  // R1 ต1 ▸ ไม่มี tx + รอคิวไม่ไหว = **ไม่รู้ค่า** ⇒ ไม่ข้ามช่องใดเลย (ห้ามใช้ค่าสำรองของจอจากรหัสเก่า) · ถอนไม่ได้จริง = อยู่ใน `failed` ผู้เรียกไม่บันทึก ◂
  const seen = opts.tx
    ? await m.lockConsents(mctx, customerId, opts.tx)
    : await memberStates(ctx.tenantId, systemId, customerId, "decide").catch((e: unknown): ConsentDto[] => {
        if (!isTransient(e)) throw e;
        return [];
      });
  const before = new Map(seen.map((r) => [r.channel, r.granted]));
  const mayStamp = m.hasMemberPerm(actor, "member.customer.update");
  const source = memberSource(opts.source ?? "STAFF");
  const revoked: string[] = [];
  const reaffirmed: string[] = [];
  const failed: string[] = [];
  const skipped: string[] = [];
  for (const channel of want) {
    // ผู้กดไม่มีสิทธิ์แก้สมาชิก + ไม่เหลืออะไรให้ถอน = ข้ามเหมือนเดิม (ไม่งั้นพนักงานขายบันทึกขอไม่รับ/แปลง/รวมไม่ได้เลย) — แถวไม่ติ๊กที่ยังไม่ประทับ
    //   โมดูลสมาชิกอ่านธง/บันทึกฝั่ง CRM ชดเชยตอนรวมสมาชิก (`crmRefusedOf`)
    if (!mayStamp && before.get(channel) === false) {
      skipped.push(channel);
      continue;
    }
    try {
      const saved = await m.setConsent(mctx, actor, customerId, { channel, granted: false, source }, opts.tx);
      (saved.lastRefusedAt !== null && before.get(channel) !== true ? reaffirmed : revoked).push(channel);
    } catch (e) {
      if (opts.tx) throw e;
      failed.push(channel);
    }
  }
  return { revoked, reaffirmed, failed, skipped };
}

/**
 * ความยินยอมของสมาชิกที่ผูกไว้ · `view` (จอ + ค่าที่แนบกับ 409) = ค่าเดียวกับที่ `set` เทียบ: รหัสที่ถูกรวมแล้วอ่านผ่าน `lockConsents`
 *   ไม่งั้นจอได้ "ยังไม่เคยบันทึก" จากรหัสเก่า ส่ง `expected` นั้นแล้วได้ 409 วนไม่จบ · 🔴 `canContact` ไม่ใช้ทางนี้
 *   `decide` (R1 ต1) = อ่านเพื่อตัดสินการเขียน: เหมือน `view` แต่รอคิวไม่ไหว = โยน ไม่ถอยไปอ่านรหัสเดิม
 */
async function memberStates(tenantId: string, systemId: string, customerId: string, mode: "send" | "view" | "decide"): Promise<ConsentDto[]> {
  const m = await memberFacade();
  const mctx = { tenantId, systemId, actorUserId: null };
  if (mode !== "send" && (await memberMerged(prisma, tenantId, customerId))) {
    try {
      return await prisma.$transaction((tx) => m.lockConsents(mctx, customerId, tx));
    } catch (e) {
      if (mode === "decide" || !isTransient(e)) throw e; // คิวยาว (กำลังรวมสมาชิกก้อนใหญ่) — อ่านรหัสเดิมไปก่อน ไม่ทำให้หน้าลูกค้าเปิดไม่ได้
    }
  }
  return m.getConsents(mctx, customerId);
}

async function channelsOf(tenantId: string, contact: ContactConsentSubject, view = false): Promise<{ memberLinked: boolean; channels: ConsentState[] }> {
  const defs = consentChannels();
  if (contact.memberCustomerId) {
    const sys = await memberSystemOf(tenantId, contact.memberCustomerId);
    if (!sys) return { memberLinked: true, channels: defs.map((d) => ({ channel: d.key, label: d.label, granted: null, source: null, at: null })) };
    const rows = await memberStates(tenantId, sys.systemId, contact.memberCustomerId, view ? "view" : "send");
    const byKey = new Map(rows.map((r) => [r.channel, r]));
    return {
      memberLinked: true,
      channels: defs.map((d) => {
        const r = byKey.get(d.key);
        return { channel: d.key, label: d.label, granted: r?.granted ?? null, source: r?.source ?? null, at: r?.grantedAt ?? r?.revokedAt ?? null };
      }),
    };
  }
  const latest = await latestCrmStates(prisma, tenantId, contact.id);
  return {
    memberLinked: false,
    channels: defs.map((d) => {
      const r = latest.get(d.key);
      return { channel: d.key, label: d.label, granted: r ? r.granted : null, source: r?.source ?? null, at: r?.at ?? null };
    }),
  };
}

/** สถานะปัจจุบันต่อช่องทาง (+ ธงขอไม่รับ/อีเมลเด้ง) — ผู้ติดต่อที่ผูกสมาชิกอ่านจาก MemberConsent ที่เดียว */
export async function current(ctx: ConsentsCtx, actor: MemberActor, contactId: string): Promise<ConsentView> {
  const contact = await loadContact(ctx, actor, contactId);
  const { memberLinked, channels } = await channelsOf(ctx.tenantId, contact, true);
  // CRM C5.5-fix14 r4 (รีวิว RV14-13) ▸ ผู้ติดต่อที่ผูกสมาชิก + ผู้ดูที่โมดูลสมาชิกไม่ให้เห็นสมาชิกคนนั้น: คง `granted` (ตัดสินการส่ง) และ `memberLinked`
  //   (ล็อกการแก้) ไว้ แต่ตัดที่มา/เวลาของความยินยอมฝั่งสมาชิก (`source`/`at` = ข้อมูลของสมาชิก ไม่จำเป็นต่อการติดต่อ) ·
  //   ผู้ดูที่เห็นสมาชิก/งานระบบ (OWNER) = เดิมทุกไบต์ · ธง `memberLinked` ที่เหลือ = คำถามเจ้าของ (Q4) ◂
  if (memberLinked && contact.memberCustomerId) {
    const seen = await (await memberFacade()).memberIdsVisibleTo(ctx.tenantId, actor, [contact.memberCustomerId]);
    if (!seen.has(contact.memberCustomerId)) {
      return { memberLinked, optOut: contact.marketingOptOut, emailBounced: !!contact.emailBouncedAt, trackingOptOut: contact.trackingOptOut === true, channels: channels.map((c) => ({ ...c, source: null, at: null })) };
    }
  }
  return { memberLinked, optOut: contact.marketingOptOut, emailBounced: !!contact.emailBouncedAt, trackingOptOut: contact.trackingOptOut === true, channels };
}

/** ประวัติ (ใหม่สุดก่อน) — แถว CrmContactConsent ของผู้ติดต่อนี้ (รวมแถวขอไม่รับเมื่อไม่ระบุช่องทาง) */
export async function history(ctx: ConsentsCtx, actor: MemberActor, contactId: string, channel?: string | null): Promise<ConsentHistoryRow[]> {
  const contact = await loadContact(ctx, actor, contactId);
  const ch = str(channel)?.toUpperCase() ?? null;
  const rows = await prisma.crmContactConsent.findMany({
    where: { tenantId: ctx.tenantId, contactId: contact.id, ...(ch ? { channel: ch } : {}) },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: 200,
  });
  return rows.map((r) => ({ id: r.id, channel: r.channel, granted: r.granted, source: r.source, note: r.note, createdAt: r.createdAt, createdById: r.createdById }));
}

/**
 * ส่งหาผู้ติดต่อคนนี้ทางช่องทางนี้ได้ไหม — ผู้ส่งทุกตัวเรียก "ตอนส่งจริง" (ไม่ใช่ตอนตั้งคิว)
 *   1) EMAIL ที่เคยเด้ง ⇒ ไม่ได้เสมอ (รวม transactional)
 *   2) transactional (ใบเสนอราคา/ใบแจ้งหนี้/ใบเสร็จ · เชิญ/OTP พอร์ทัล · ตอบในเธรดที่ลูกค้าเริ่ม — R-E.11) ⇒ ได้
 *   2ก) marketing: อยู่ระหว่างรอลบข้อมูลส่วนบุคคล (ใบ ง-E2) ⇒ ไม่ได้ — คำนวณจากคำขอที่รออยู่ ไม่แตะธงขอไม่รับ ⇒ ยกเลิกคำขอแล้วกลับมาเอง
 *   3) marketing: ขอไม่รับ (marketingOptOut · emailOptOut สำหรับอีเมล) ⇒ ไม่ได้
 *   4) marketing: ต้องมีความยินยอมที่ "ให้ไว้" ของช่องทางนั้น (ผูกสมาชิก ⇒ MemberConsent · ไม่ผูก ⇒ แถวล่าสุดของ CrmContactConsent)
 */
export async function canContact(contact: ContactConsentSubject, channel: string, opts: { transactional?: boolean } = {}): Promise<boolean> {
  if (!contact || !contact.id || !contact.tenantId) return false;
  const ch = String(channel ?? "").trim().toUpperCase();
  const def = getChannel(ch);
  if (!def) return false;
  if (ch === "EMAIL" && contact.emailBouncedAt) return false;
  if (opts?.transactional === true) return true;
  if (contact.marketingOptOut) return false;
  if (ch === "EMAIL" && contact.emailOptOut) return false;
  if (!def.canConsent) return false;
  if (await isAwaitingErase(contact.tenantId, contact.id)) return false;
  const { channels } = await channelsOf(contact.tenantId, contact);
  return channels.find((c) => c.channel === ch)?.granted === true;
}
