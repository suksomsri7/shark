// erase-wait.ts — ระยะรอ 7 วันก่อนลบข้อมูลส่วนบุคคลของผู้ติดต่อ (ใบ ง-E1 · แบบ: ledger/native-plan/crm/briefs/D-erase-wait-design.md)
//
//   requestContactErase  คนขอลบ → แถวคำขอ + หลักฐาน + แจ้งเจ้าของร้าน/ผู้ดูแล · ขอซ้ำ = คำขอเดิม วันเดิม
//   cancelContactErase   ยกเลิกได้จนกว่าจะลบจริง (แม้เลยกำหนด) · ลบไปแล้ว = บอกตรง ๆ
//   listEraseRequests    คำขอที่ยังไม่จบ เฉพาะคนที่ผู้ดูมองเห็น
//   openEraseRequestOf · erasePreviewOf  สถานะ/ผลของผู้ติดต่อคนเดียว ให้ op อ่านผู้ติดต่อ (ผู้เรียกตรวจการมองเห็นแล้ว)
//   runDueErasures       ตัวลบเมื่อครบกำหนด — ขี่งานรายวัน `crm.retention.leads` (`privacy.ts#retentionLeads`)
// การลบทันที (`privacy.eraseContact`) ยังเป็นทางของสมาชิกที่ถูกลบ/อายุเก็บ และปิดคำขอที่ค้างให้เองใน tx เดียวกัน (ปุ่มเว็บขอลบผ่านที่นี่แล้ว — ใบ ง-E4)
//
// แถวคำขอ = `CrmImportJob` kind CONTACT_ERASE: status QUEUED (รอ) · RUNNING (กำลังลบ) · DONE · CANCELLED · FAILED ·
//   options { contactId, dueAt, reason, source, memberAllowed, memberCustomerIds, via } · result { attempts, closedBy, cancelledById, cancelledAt }
// 🔴 ไม่มี unique ต่อผู้ติดต่อในฐาน ⇒ กันซ้ำด้วยล็อกแถวผู้ติดต่อ · ลำดับล็อกทุกทาง: แถวผู้ติดต่อ → แถวคำขอ
//   (ตัวรันจอง/ปล่อยใบจองแตะแถวคำขอแถวเดียวในคำสั่งเดียว ไม่ถือล็อกอื่น — ไม่ไขว้กับใคร)
import { Prisma } from "@prisma/client";
import { errDetail, logOps } from "@/lib/core/ops";
import { shownStaffName } from "@/lib/core/staff-name";
import type { MemberActor } from "@/lib/modules/member";
import { formatThaiDateFull } from "@/lib/ui/date";
import { prisma } from "./db";
import { crmCan, crmForbiddenMessage, isApiActor } from "./access";
import { dueAtOf, eraseTestClock, notifyEraseInTx, type EraseClaim } from "./erase-hold";
import { isErasedContact } from "./erased";
import { eraseClaimedRequest, type PrivacyCtx, type PrivacyDeps } from "./privacy";
import {
  confirmedEraseReason,
  CONTACT_ERASE_KIND,
  ERASE_CANCELLED_AUDIT_ACTION,
  ERASE_OPEN_STATUSES,
  ERASE_OVERDUE_MS,
  ERASE_REQUESTED_AUDIT_ACTION,
  eraseDays,
  eraseDueAt,
  PRIVACY_REASON_MAX,
  PRIVACY_REASON_MIN,
  PrivacyError,
  type DueErasureSummary,
  type ErasePreview,
  type EraseRequestDto,
  type EraseRequestInfo,
  type EraseRequestListItem,
} from "./privacy-shared";
import { contactWhere, visibleContactSql } from "./where";

type Tx = Prisma.TransactionClient;
const DELETE_KEY = "crm.contact.delete";
/** ยาวกว่าธุรกรรมลบจริง (60 วินาที) — คนที่กดชนกับตัวลบรอจนรู้ผลแทนที่จะหมดเวลาก่อน */
const TX_OPTS = { maxWait: 30_000, timeout: 90_000 } as const;
const LEASE_MS = 15 * 60_000;
const RUN_MAX = 200;
/** ขัดข้องชั่วคราว: ลองได้กี่รอบ (วันละรอบ) ก่อนเป็น FAILED ถาวร */
const TRIES_MAX = 3;
/** รอการรายงานถึงทีมงาน (OpsEvent + อีเมล) ได้นานเท่านี้ — ผู้ให้บริการอีเมลค้างต้องไม่กินเวลาของการลบ · งานที่ค้างเดินต่อเบื้องหลัง */
const REPORT_WAIT_MS = 3_000;
const NOT_FOUND_MSG = "ไม่พบผู้ติดต่อนี้ในระบบ CRM ที่เปิดอยู่ (อาจถูกลบหรืออยู่นอกทีมของคุณ) — รีเฟรชหน้าแล้วลองใหม่";
const API_MSG = "การขอลบและยกเลิกการลบข้อมูลส่วนบุคคลต้องทำโดยพนักงานที่เข้าสู่ระบบ (คีย์ API ไม่มีตัวตนของผู้ขอ)";

const fail = (code: PrivacyError["code"], message: string) => new PrivacyError(code, message);
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const str = (v: unknown): string => (typeof v === "string" ? v.trim() : "");
const strs = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && !!x) : []);
const tsSql = (d: Date) => Prisma.sql`(${d.toISOString()}::timestamptz AT TIME ZONE 'UTC')`;
const openStatuses = (): string[] => [...ERASE_OPEN_STATUSES];
/** รอ `p` ไม่เกิน `ms` แล้วไปต่อ (ไม่โยน · ไม่ยกเลิก `p`) */
async function waitAtMost(p: Promise<unknown>, ms: number): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  await Promise.race([p.catch(() => undefined), new Promise((done) => { timer = setTimeout(done, ms); })]);
  clearTimeout(timer);
}

// ───────────────────────── ด่าน ─────────────────────────

/** ระบบของร้านนี้ → มองเห็นผู้ติดต่อ (ไม่เห็น = ไม่พบ) → คีย์ลบ — ลำดับเดียวกับการลบทันที */
async function enter(ctx: PrivacyCtx, actor: MemberActor | null | undefined, contactId: unknown): Promise<{ actor: MemberActor; scope: { tenantId: string; systemId: string }; contactId: string }> {
  const scope = await system(ctx, actor);
  const id = str(contactId);
  const row = id ? await prisma.crmContact.findFirst({ where: { AND: [await contactWhere(scope, actor as MemberActor), { id, tenantId: scope.tenantId, systemId: scope.systemId }] }, select: { id: true } }) : null;
  if (!row) throw fail("NOT_FOUND", NOT_FOUND_MSG);
  need(actor as MemberActor);
  return { actor: actor as MemberActor, scope, contactId: row.id };
}
async function system(ctx: PrivacyCtx, actor: MemberActor | null | undefined): Promise<{ tenantId: string; systemId: string }> {
  if (!actor || actor.role === "CUSTOMER") throw fail("NOT_FOUND", NOT_FOUND_MSG);
  const sys = str(ctx?.tenantId) && str(ctx?.systemId) ? await prisma.appSystem.findFirst({ where: { id: ctx.systemId, tenantId: ctx.tenantId, type: "CRM" }, select: { id: true, tenantId: true } }) : null;
  if (!sys) throw fail("NOT_FOUND", "ไม่พบระบบ CRM นี้ในร้านที่เปิดอยู่ — รีเฟรชหน้าแล้วลองใหม่");
  return { tenantId: sys.tenantId, systemId: sys.id };
}
function need(actor: MemberActor): void {
  if (!crmCan(actor, DELETE_KEY)) throw fail("FORBIDDEN", crmForbiddenMessage(DELETE_KEY));
}
function needPerson(actor: MemberActor): string {
  if (isApiActor(actor) || !str(actor.userId)) throw fail("FORBIDDEN", API_MSG);
  return actor.userId;
}

/**
 * ผู้ขอลบข้อมูล "สมาชิก" ที่ผูกอยู่ได้ไหม — ชุดเดียวกับหน้าสมาชิก (`member/privacy-actions.ts`: gate → `member.privacy.manage` ·
 * `requestErase` → `member.customer.delete`) · ผู้จัดการไม่ได้ `member.privacy.manage` โดยปริยาย ⇒ ลบเฉพาะผู้ติดต่อ
 */
async function mayEraseMember(actor: MemberActor): Promise<boolean> {
  const m = await import("@/lib/modules/member");
  return m.canReadMember(actor) && m.hasMemberPerm(actor, "member.privacy.manage") && m.hasMemberPerm(actor, "member.customer.delete");
}

type Scope = { tenantId: string; systemId: string };
const lockContact = (tx: Tx, scope: { tenantId: string; systemId: string }, id: string) =>
  tx.$queryRaw`SELECT "id" FROM "CrmContact" WHERE "id" = ${id} AND "tenantId" = ${scope.tenantId} AND "systemId" = ${scope.systemId} FOR UPDATE`;

type JobRow = { id: string; status: string; options: unknown; createdAt: Date; createdById: string | null };
const JOB_SELECT = { id: true, status: true, options: true, createdAt: true, createdById: true } as const;
/** คำขอที่ยังไม่จบของคนนี้ (ผู้เรียกถือล็อกแถวผู้ติดต่อ) — ล็อกแถวคำขอด้วย */
async function openRequestInTx(tx: Tx, scope: { tenantId: string; systemId: string }, contactId: string): Promise<JobRow | null> {
  const ids = await tx.$queryRaw<{ id: string }[]>`
    SELECT "id" FROM "CrmImportJob"
     WHERE "tenantId" = ${scope.tenantId} AND "systemId" = ${scope.systemId} AND "kind" = ${CONTACT_ERASE_KIND}
       AND "status" = ANY(${openStatuses()}::text[]) AND "options"->>'contactId' = ${contactId}
     ORDER BY "id" FOR UPDATE`;
  if (ids.length === 0) return null;
  return tx.crmImportJob.findFirst({ where: { id: ids[0]!.id }, select: JOB_SELECT });
}

/** ชื่อผู้ขอที่แสดงได้ (ชื่อที่เป็นอีเมล = ปิด · กติกาเดียวกับชื่อพนักงานทุกที่) */
async function requesterNames(rows: readonly { createdById: string | null }[]): Promise<Map<string, string | null>> {
  const ids = [...new Set(rows.map((r) => r.createdById).filter((x): x is string => !!x))];
  if (ids.length === 0) return new Map();
  return new Map((await prisma.user.findMany({ where: { id: { in: ids } }, select: { id: true, name: true } })).map((u) => [u.id, u.name ? shownStaffName(u.name) : null]));
}
/** คำขอหลายแถว → สิ่งที่แสดงได้ (ผู้ขอ · การผูกสมาชิกตอนนี้ · ต้องอนุมัติไหม) — คิวรีคงที่ต่อหน้า */
async function describe(scope: Scope, jobs: readonly JobRow[], now: Date): Promise<EraseRequestInfo[]> {
  const rows = jobs.map((job) => ({ job, dto: dtoOf(job, now), asked: strs(isObj(job.options) ? job.options.memberCustomerIds : null) }));
  const [names, linked] = await Promise.all([requesterNames(jobs), linkedMembers(prisma, scope, rows.map((r) => r.dto.contactId))]);
  // ตอนลบจริง ลบเฉพาะสมาชิกที่อยู่ในคำขอ **และ** ยังผูกอยู่ (`privacy.ts` memberAsk) — ผูกเปลี่ยนคนระหว่างรอ = ไม่ลบทั้งคู่ จึงห้ามบอกว่าจะลบ
  const targets = (r: (typeof rows)[number]): string[] => (r.dto.memberWillErase ? (linked.get(r.dto.contactId) ?? []).filter((m) => r.asked.includes(m)) : []);
  const needs = await membersNeedingApproval(scope.tenantId, rows.flatMap(targets));
  return rows.map((r) => ({ ...r, hit: targets(r) })).map(({ job, dto, hit }) => ({
    ...dto,
    memberLinked: (linked.get(dto.contactId) ?? []).length > 0,
    memberWillErase: hit.length > 0,
    memberEraseNeedsApproval: hit.some((m) => needs.has(m)),
    requestedById: job.createdById,
    requestedByName: job.createdById ? (names.get(job.createdById) ?? null) : null,
  }));
}

/** สมาชิกในชุดนี้ที่การลบต้องผ่านสายอนุมัติของร้าน (`member.erase` — คำถามเดียวกับที่ระบบสมาชิกถามตอนยื่นลบ · อ่านอย่างเดียว) */
async function membersNeedingApproval(tenantId: string, customerIds: readonly string[]): Promise<Set<string>> {
  const ids = [...new Set(customerIds)];
  if (ids.length === 0) return new Set();
  const rows = await prisma.customer.findMany({ where: { tenantId, id: { in: ids } }, select: { id: true, memberSystemId: true, homeUnitId: true } });
  const { resolvePolicy } = await import("@/lib/modules/approval");
  const byPlace = new Map<string, Promise<boolean>>();
  const out = new Set<string>();
  for (const m of rows) {
    const key = `${m.memberSystemId ?? ""}|${m.homeUnitId ?? ""}`;
    const ask = byPlace.get(key) ?? resolvePolicy({ tenantId }, { entityType: "member.erase", systemId: m.memberSystemId, unitId: m.homeUnitId }).then((p) => p !== null);
    byPlace.set(key, ask);
    if (await ask) out.add(m.id);
  }
  return out;
}

/**
 * สมาชิกที่ผูกอยู่ตอนนี้ ต่อผู้ติดต่อ — รวมทุกคนที่ถูกรวมเข้ามา (ขอบเขตเดียวกับการลบ · ลึกไม่เกิน 20 ชั้น) · คิวรีเดียวทั้งหน้า
 * 🔴 `scope` อาจเป็น ctx เต็ม (มีช่องอื่น) — ระบุช่องเอง ห้ามกระจายลงเงื่อนไข
 */
async function linkedMembers(db: Pick<Tx, "$queryRaw">, scope: Scope, contactIds: readonly string[]): Promise<Map<string, string[]>> {
  const rows = await db.$queryRaw<{ root: string; member: string }[]>`
    WITH RECURSIVE ch AS (
      SELECT c."id" AS "root", c."id" AS "id", c."memberCustomerId" AS "member", 0 AS "depth" FROM "CrmContact" c
       WHERE c."id" = ANY(${[...contactIds]}::text[]) AND c."tenantId" = ${scope.tenantId} AND c."systemId" = ${scope.systemId}
      UNION ALL
      SELECT ch."root", m."id", m."memberCustomerId", ch."depth" + 1 FROM "CrmContact" m JOIN ch ON m."mergedIntoId" = ch."id"
       WHERE m."tenantId" = ${scope.tenantId} AND m."systemId" = ${scope.systemId} AND ch."depth" < 20
    )
    SELECT DISTINCT "root", "member" FROM ch WHERE "member" IS NOT NULL ORDER BY "root", "member"`;
  const out = new Map<string, string[]>();
  for (const r of rows) out.set(r.root, [...(out.get(r.root) ?? []), r.member]);
  return out;
}

function dtoOf(job: JobRow, now: Date): EraseRequestDto {
  const o = isObj(job.options) ? job.options : {};
  const due = dueAtOf(o) ?? eraseDueAt(new Date(job.createdAt));
  const memberLinked = strs(o.memberCustomerIds).length > 0;
  return {
    requestId: job.id,
    contactId: str(o.contactId),
    state: job.status === "FAILED" ? "FAILED" : job.status === "RUNNING" ? "ERASING" : "WAITING",
    requestedAt: new Date(job.createdAt).toISOString(),
    ...eraseDays(due),
    eraseAfter: due.toISOString(),
    memberLinked,
    memberWillErase: memberLinked && o.memberAllowed === true,
    overdue: now.getTime() >= due.getTime() + ERASE_OVERDUE_MS,
  };
}

// ───────────────────────── ขอลบ ─────────────────────────

export type RequestEraseInput = { contactId: string; confirm?: boolean | null; reason?: string | null; /** ทางที่ขอ เช่น "APP" (เก็บเป็นหลักฐาน) */ via?: string | null };

/** ขอบเขตจริงเมื่อคำขอลบสมาชิกด้วย (`privacy.ts#onMemberErased`) — ใช้ทั้งข้อความหลังกดและการ์ดยืนยันของ AI ห้ามบอกว่าระบบ CRM อื่นไม่ถูกแตะ */
export const MEMBER_ERASE_REACH_TH = "เมื่อสมาชิกถูกลบ ผู้ติดต่อทุกคนที่ผูกกับสมาชิกคนนี้ในทุกระบบ CRM ของร้านจะถูกลบตามทันที ไม่มีระยะรอเพิ่ม";

/**
 * ข้อความถึงคนที่กดขอลบ (ปุ่มเว็บ · ผลของข้อเสนอ AI) — ตามสถานะจริงของคำขอ
 * 🔴 คำขอเดิมอาจล้มถาวรหรือถึงกำหนดไปแล้ว: ห้ามสัญญาวันที่ที่ผ่านไปแล้ว · FAILED = ตัวรันไม่ลองเองอีก ทางต่อมีทางเดียวคือยกเลิกแล้วขอใหม่
 */
export function eraseRequestMessage(r: Pick<EraseRequestInfo, "state" | "eraseAfter" | "eraseOn" | "cancelUntil" | "memberLinked" | "memberWillErase" | "memberEraseNeedsApproval"> & { already: boolean }, now: Date = new Date()): string {
  if (r.state === "FAILED") return "คำขอลบที่มีอยู่ลบไม่สำเร็จ และระบบหยุดลองแล้ว ข้อมูลในระบบนี้ยังอยู่ — ระบบแจ้งทีมงานแล้ว · ถ้าต้องการให้ลบอีกครั้ง ให้ยกเลิกคำขอนี้ในแอป Lekha แล้วขอลบใหม่ (นับ 7 วันใหม่)";
  if (r.state === "ERASING") return "กำลังลบข้อมูลของลูกค้าคนนี้ในระบบนี้อยู่ — รอสักครู่แล้วเปิดดูอีกครั้ง";
  if (now.getTime() >= Date.parse(r.eraseAfter)) return `มีคำขอลบอยู่แล้ว ใช้คำขอเดิม — ถึงกำหนดตั้งแต่วันที่ ${formatThaiDateFull(r.eraseOn)} แต่ยังไม่ได้ลบ ระบบจะลองอีกในรอบเช้ามืดถัดไป · ระหว่างนี้ยังยกเลิกได้ในแอป Lekha`;
  // ขอซ้ำ: ระหว่างรออาจมีสมาชิกผูกเพิ่ม (เช่น รวมผู้ติดต่อ) ซึ่งคำขอเดิมไม่ลบ ⇒ ไม่พูดเหมารวม · ขอใหม่ = ทุกคนที่ผูกอยู่ตอนนี้จริง
  const whom = r.already ? "ของเฉพาะสมาชิกที่ผูกไว้ตั้งแต่ตอนขอและยังผูกอยู่" : "สมาชิกที่ผูกไว้";
  const late = r.already ? " (สมาชิกที่ผูกเพิ่มทีหลังจะไม่ถูกลบตามคำขอนี้)" : "";
  const member = !r.memberLinked
    ? ""
    : !r.memberWillErase
      ? " · ข้อมูลสมาชิกที่ผูกไว้จะไม่ถูกลบตามคำขอนี้ — ให้ผู้มีสิทธิ์ลบในระบบสมาชิก"
      : r.memberEraseNeedsApproval
        ? ` · เมื่อถึงกำหนดระบบจะยื่นลบข้อมูล${whom}ให้ด้วย ซึ่งต้องผ่านการอนุมัติของร้านก่อนจึงจะลบ${late} · ${MEMBER_ERASE_REACH_TH}`
        : ` · ข้อมูล${whom}จะถูกลบด้วย${late} · ${MEMBER_ERASE_REACH_TH}`;
  return `${r.already ? "มีคำขอลบรออยู่แล้ว ใช้คำขอเดิม" : "รับคำขอลบแล้ว ยังไม่ลบทันที"} — ข้อมูลของลูกค้าคนนี้ในระบบนี้จะถูกลบถาวรเช้ามืดวันที่ ${formatThaiDateFull(r.eraseOn)} · ยกเลิกได้ในแอป Lekha ถึงสิ้นวันที่ ${formatThaiDateFull(r.cancelUntil)}${member}`;
}

/** ถูกรวมเข้ากับอีกคนแล้ว = ขอลบที่คนนี้ไม่ได้ ต้องขอที่คนที่เก็บไว้ — ใช้ทั้งตอนปฏิเสธคำขอและตอนตัดสินว่าจะส่ง `erasePreview` ไหม */
export const mergedAway = (c: { mergedIntoId: string | null }): boolean => c.mergedIntoId !== null;

/** ขอลบ — ยังไม่แตะข้อมูลใดของผู้ติดต่อ/สมาชิก */
export async function requestContactErase(ctx: PrivacyCtx, actor: MemberActor, input: RequestEraseInput, deps?: PrivacyDeps | null): Promise<EraseRequestInfo & { already: boolean }> {
  const reason = confirmedEraseReason(input?.confirm, input?.reason);
  const e = await enter(ctx, actor, input?.contactId);
  const userId = needPerson(e.actor);
  const { scope, contactId } = e;
  const memberAllowed = await mayEraseMember(e.actor);
  const via = str(input?.via).slice(0, 20) || null;

  const r = await prisma.$transaction(async (tx) => {
    await lockContact(tx, scope, contactId);
    const c = await tx.crmContact.findFirst({ where: { id: contactId, ...scope }, select: { mergedIntoId: true, ownerUserId: true } });
    if (!c) throw fail("NOT_FOUND", NOT_FOUND_MSG);
    if (await isErasedContact(scope.tenantId, contactId, tx)) throw fail("CONFLICT", "ผู้ติดต่อนี้ถูกลบข้อมูลส่วนบุคคลไปแล้ว");
    // เวลาหลังได้ล็อก: คนที่รอคิวนานไม่ได้ระยะรอที่สั้นลง
    const now = eraseTestClock(deps) ?? new Date();
    const open = await openRequestInTx(tx, scope, contactId);
    if (open) return { job: open, now, already: true };
    if (mergedAway(c)) throw fail("VALIDATION", "ผู้ติดต่อนี้ถูกรวมเข้ากับอีกคนแล้ว — ขอลบที่ผู้ติดต่อที่เก็บไว้แทน (ระบบลบข้อมูลของทั้งสองคนพร้อมกัน)");

    const memberCustomerIds = (await linkedMembers(tx, scope, [contactId])).get(contactId) ?? [];
    const dueAt = eraseDueAt(now);
    const job = await tx.crmImportJob.create({
      data: {
        ...scope,
        kind: CONTACT_ERASE_KIND,
        status: "QUEUED",
        createdById: userId,
        createdAt: now,
        options: { contactId, dueAt: dueAt.toISOString(), reason, source: "REQUEST", memberAllowed, memberCustomerIds, via },
      },
      select: JOB_SELECT,
    });
    await tx.auditLog.create({
      data: {
        tenantId: scope.tenantId,
        actorType: "USER",
        actorId: userId,
        action: ERASE_REQUESTED_AUDIT_ACTION,
        targetType: "CrmContact",
        targetId: contactId,
        after: { requestId: job.id, systemId: scope.systemId, reason, dueAt: dueAt.toISOString(), memberAllowed, memberCustomerIds, via },
      },
    });
    const d = eraseDays(dueAt);
    await notifyEraseInTx(tx, scope.tenantId, [c.ownerUserId], "มีคำขอลบข้อมูลลูกค้า", `ผู้ติดต่อ 1 รายในระบบลูกค้าจะถูกลบข้อมูลส่วนบุคคลถาวรเช้ามืดวันที่ ${formatThaiDateFull(d.eraseOn)} — ยกเลิกคำขอได้ถึงสิ้นวันที่ ${formatThaiDateFull(d.cancelUntil)}`);
    return { job, now, already: false };
  }, TX_OPTS);
  return { ...(await describe(scope, [r.job], r.now))[0]!, already: r.already };
}

// ───────────────────────── ยกเลิก ─────────────────────────

/** ยกเลิกคำขอ — เหตุผลบังคับ (หลักฐานว่าทำไมไม่ลบตามที่ลูกค้าขอ · อยู่ใน AuditLog ที่เดียว) */
export async function cancelContactErase(ctx: PrivacyCtx, actor: MemberActor, input: { contactId: string; reason?: string | null }): Promise<{ requestId: string; contactId: string; cancelled: true }> {
  const reason = str(input?.reason);
  if (reason.length < PRIVACY_REASON_MIN) throw fail("VALIDATION", `ใส่เหตุผลของการยกเลิกอย่างน้อย ${PRIVACY_REASON_MIN} ตัวอักษร เพื่อเก็บเป็นหลักฐานว่าทำไมไม่ลบตามคำขอ`);
  if (reason.length > PRIVACY_REASON_MAX) throw fail("VALIDATION", `เหตุผลยาวเกิน ${PRIVACY_REASON_MAX} ตัวอักษร — ย่อให้สั้นลงแล้วลองใหม่`);
  const e = await enter(ctx, actor, input?.contactId);
  const userId = needPerson(e.actor);
  const { scope, contactId } = e;
  return prisma.$transaction(async (tx) => {
    await lockContact(tx, scope, contactId);
    if (await isErasedContact(scope.tenantId, contactId, tx)) throw fail("CONFLICT", "ข้อมูลของผู้ติดต่อนี้ถูกลบไปแล้ว จึงยกเลิกไม่ได้");
    const job = await openRequestInTx(tx, scope, contactId);
    if (!job) throw fail("CONFLICT", "ผู้ติดต่อนี้ไม่มีคำขอลบที่รออยู่ (อาจมีคนยกเลิกไปแล้ว) — รีเฟรชหน้าเพื่อดูสถานะล่าสุด");
    const now = new Date();
    await tx.$executeRaw`
      UPDATE "CrmImportJob" SET "status" = 'CANCELLED', "leaseUntil" = NULL, "error" = NULL, "finishedAt" = ${tsSql(now)}, "updatedAt" = ${tsSql(now)}, "options" = "options" - 'reason',
             "result" = (CASE WHEN jsonb_typeof("result") = 'object' THEN "result" ELSE '{}'::jsonb END) || ${JSON.stringify({ cancelledById: userId, cancelledAt: now.toISOString() })}::jsonb
       WHERE "id" = ${job.id}`;
    await tx.auditLog.create({
      data: { tenantId: scope.tenantId, actorType: "USER", actorId: userId, action: ERASE_CANCELLED_AUDIT_ACTION, targetType: "CrmContact", targetId: contactId, after: { requestId: job.id, systemId: scope.systemId, reason, wasStatus: job.status } },
    });
    const c = await tx.crmContact.findFirst({ where: { id: contactId, ...scope }, select: { ownerUserId: true } });
    await notifyEraseInTx(tx, scope.tenantId, [c?.ownerUserId, job.createdById === userId ? null : job.createdById], "ยกเลิกคำขอลบข้อมูลลูกค้าแล้ว", `คำขอลบข้อมูลส่วนบุคคลของผู้ติดต่อ 1 รายถูกยกเลิก ข้อมูลยังอยู่ครบ — ดูผู้ยกเลิกและเหตุผลได้ในประวัติการแก้ไข${dtoOf(job, now).memberWillErase ? " · คำขอนี้รวมข้อมูลสมาชิกด้วย ถ้าขอใหม่ ระบบใช้สิทธิ์ของผู้ขอคนใหม่" : ""}`);
    return { requestId: job.id, contactId, cancelled: true as const };
  }, TX_OPTS);
}

// ───────────────────────── รายการ ─────────────────────────

/** คำขอที่ยังไม่จบของผู้ติดต่อคนเดียว — 🔴 ผู้เรียกตรวจการมองเห็นผู้ติดต่อมาแล้ว และตัดสินเองว่าผู้ดูได้เห็นช่องไหน · ไม่มี = null */
export async function openEraseRequestOf(scope: { tenantId: string; systemId: string }, contactId: string): Promise<EraseRequestInfo | null> {
  const [job] = await prisma.$queryRaw<JobRow[]>`
    SELECT "id", "status", "options", "createdAt", "createdById" FROM "CrmImportJob"
     WHERE "tenantId" = ${scope.tenantId} AND "systemId" = ${scope.systemId} AND "kind" = ${CONTACT_ERASE_KIND}
       AND "status" = ANY(${openStatuses()}::text[]) AND "options"->>'contactId' = ${contactId}
     ORDER BY "id" LIMIT 1`;
  return job ? (await describe(scope, [job], new Date()))[0]! : null;
}

/** ถ้าคนนี้ขอลบตอนนี้: ยกเลิกได้ถึง · วันลบ · สมาชิกที่ผูกจะถูกลบด้วยไหม — 🔴 ผู้เรียกตรวจการมองเห็นผู้ติดต่อมาแล้ว · ตัวตัดสินชุดเดียวกับตอนขอจริง */
export async function erasePreviewOf(scope: { tenantId: string; systemId: string }, actor: MemberActor, contactId: string): Promise<ErasePreview> {
  const members = (await linkedMembers(prisma, scope, [contactId])).get(contactId) ?? [];
  const memberLinked = members.length > 0;
  const memberWillErase = memberLinked && (await mayEraseMember(actor));
  return { ...eraseDays(eraseDueAt(new Date())), memberLinked, memberWillErase, memberEraseNeedsApproval: memberWillErase && (await membersNeedingApproval(scope.tenantId, members)).size > 0 };
}

/** คำขอที่ยังไม่จบ (ใกล้ลบก่อน) — เฉพาะผู้ติดต่อที่ผู้ดูมองเห็น · `contactId` = ของคนเดียว · ไม่ส่งเหตุผล (มักมีข้อมูลลูกค้า) */
export async function listEraseRequests(
  ctx: PrivacyCtx,
  actor: MemberActor,
  input: { contactId?: string | null; take?: number | null; cursor?: string | null } = {},
): Promise<{ items: EraseRequestListItem[]; nextCursor: string | null }> {
  const scope = await system(ctx, actor);
  need(actor);
  const take = Math.min(100, Math.max(1, Math.floor(Number(input?.take) || 50)));
  const only = str(input?.contactId);
  const cursor = str(input?.cursor);
  const due = Prisma.sql`(j."options"->>'dueAt') COLLATE "C"`;
  const rows = await prisma.$queryRaw<(JobRow & { contactName: string })[]>`
    SELECT j."id", j."status", j."options", j."createdAt", j."createdById", c."name" AS "contactName"
      FROM "CrmImportJob" j JOIN "CrmContact" c ON c."id" = j."options"->>'contactId'
     WHERE j."tenantId" = ${scope.tenantId} AND j."systemId" = ${scope.systemId} AND j."kind" = ${CONTACT_ERASE_KIND} AND j."status" = ANY(${openStatuses()}::text[])
       AND c."tenantId" = ${scope.tenantId} AND c."systemId" = ${scope.systemId} AND ${await visibleContactSql(scope, actor, "c")}
       ${only ? Prisma.sql`AND c."id" = ${only}` : Prisma.empty}
       ${cursor ? Prisma.sql`AND (${due}, j."id") > (SELECT (k."options"->>'dueAt') COLLATE "C", k."id" FROM "CrmImportJob" k WHERE k."id" = ${cursor} AND k."systemId" = ${scope.systemId} AND k."kind" = ${CONTACT_ERASE_KIND})` : Prisma.empty}
     ORDER BY ${due} ASC, j."id" ASC LIMIT ${take + 1}`;
  const page = rows.slice(0, take);
  const shown = await describe(scope, page, new Date());
  return {
    items: page.map((r, i) => ({ ...shown[i]!, contactName: r.contactName })),
    nextCursor: rows.length > take ? page[page.length - 1]!.id : null,
  };
}

// ───────────────────────── ลบเมื่อครบกำหนด ─────────────────────────

export type RunDueOpts = { now?: Date; tenantIds?: string[]; systemIds?: string[]; deadline?: number; signal?: AbortSignal; deps?: PrivacyDeps | null };

/**
 * ลบผู้ติดต่อที่คำขอครบกำหนด (`dueAt <= now`) — จองทีละแถวด้วย lease (SKIP LOCKED) แล้วให้ `eraseClaimedRequest` ตรวจใบจองซ้ำใต้ล็อกแถวผู้ติดต่อ
 * แถวคำขอเป็น DONE ใน tx เดียวกับการลบ ⇒ ตายกลางทาง = ไม่มีอะไรถูกลบ หมด lease แล้วรอบหลังทำต่อ · ขัดข้องชั่วคราว = กลับไปรอรอบหน้า ครบ 3 รอบ = FAILED ·
 * หมดเวลาธุรกรรม (รอล็อก/ฐานช้า/ใหญ่เกิน) นับเป็นเหตุชั่วคราวเดียวกัน · โพรเซสตายกลางทางก็นับ (นับตอนจอง) ⇒ จองครั้งที่ 4 = FAILED โดยไม่ลองลบ
 * เจอแถวเลยกำหนด/FAILED = OpsEvent (id ล้วน) ทั้งก่อนและหลังลูป — รอบที่ตายกลางทางยังได้รายงาน · แถวเดียวรายงานครั้งเดียวต่อรอบ
 */
export async function runDueErasures(opts: RunDueOpts = {}): Promise<DueErasureSummary> {
  const out: DueErasureSummary = { claimed: 0, erased: 0, skipped: 0, retried: 0, failed: 0, overdue: 0, cutOff: false };
  const list = (v: unknown): string[] | null => (Array.isArray(v) ? strs(v) : null);
  const [tenants, systems] = [list(opts.tenantIds), list(opts.systemIds)];
  if (tenants?.length === 0 || systems?.length === 0) return out;
  // 🔴 ไม่เกินเวลาจริงเสมอ: `now` ที่ผิดไปข้างหน้าต้องไม่ทำให้ลบก่อนกำหนด (ตรวจซ้ำกับเวลาจริงใต้ล็อกอีกชั้น)
  const given = opts.now instanceof Date && !Number.isNaN(opts.now.getTime()) ? opts.now.getTime() : Date.now();
  const clock = (tenants ? eraseTestClock(opts.deps) : null) ?? new Date(Math.min(given, Date.now()));
  const within = Prisma.sql`${tenants ? Prisma.sql`AND x."tenantId" = ANY(${tenants}::text[])` : Prisma.empty} ${systems ? Prisma.sql`AND x."systemId" = ANY(${systems}::text[])` : Prisma.empty}`;
  const stopped = () => !!opts.signal?.aborted || (typeof opts.deadline === "number" && Date.now() >= opts.deadline - 500);
  const t0 = Date.now();
  const tried: string[] = [];
  const reported = new Set<string>();
  await waitAtMost(reportOverdue(clock, within, reported), REPORT_WAIT_MS); // รายงานไม่ได้/อีเมลค้าง ต้องไม่ขวางการลบ

  while (tried.length < RUN_MAX) {
    if (stopped()) {
      out.cutOff = true;
      break;
    }
    const now = new Date(clock.getTime() + (Date.now() - t0));
    const lease = new Date(now.getTime() + LEASE_MS);
    // เทียบ dueAt เป็นข้อความ ISO (รูปเดียวเสมอจาก toISOString) — แถวที่รูปผิดไม่ทำให้คำสั่งของทั้งรอบล้ม · แถวที่เคยล้มไปท้ายคิว
    const [job] = await prisma.$queryRaw<{ id: string; tenantId: string; systemId: string; createdById: string | null; options: unknown; attempts: number }[]>`
      UPDATE "CrmImportJob" j SET "status" = 'RUNNING', "leaseUntil" = ${tsSql(lease)}, "startedAt" = COALESCE(j."startedAt", ${tsSql(now)}), "updatedAt" = ${tsSql(now)},
             "result" = (CASE WHEN jsonb_typeof(j."result") = 'object' THEN j."result" ELSE '{}'::jsonb END)
               || jsonb_build_object('attempts', CASE WHEN jsonb_typeof(j."result"->'attempts') = 'number' THEN (j."result"->>'attempts')::int + 1 ELSE 1 END)
       WHERE j."id" = (
         SELECT x."id" FROM "CrmImportJob" x
          WHERE x."kind" = ${CONTACT_ERASE_KIND}
            AND (x."status" = 'QUEUED' OR (x."status" = 'RUNNING' AND (x."leaseUntil" IS NULL OR x."leaseUntil" <= ${tsSql(now)})))
            AND (x."options"->>'dueAt') COLLATE "C" <= ${now.toISOString()}
            AND NOT (x."id" = ANY(${tried}::text[])) ${within}
          ORDER BY x."result"->'attempts' ASC NULLS FIRST, (x."options"->>'dueAt') COLLATE "C" ASC, x."id" ASC
          LIMIT 1 FOR UPDATE SKIP LOCKED)
      RETURNING j."id", j."tenantId", j."systemId", j."createdById", j."options", (j."result"->>'attempts')::int AS "attempts"`;
    if (!job) break;
    tried.push(job.id);
    out.claimed += 1;
    /** ปล่อยใบจอง — เฉพาะเมื่อยังเป็นของรอบนี้ (ถูกยกเลิก/คนอื่นหยิบต่อ/ลบสำเร็จแล้ว = ไม่แตะ) */
    const release = (data: Prisma.CrmImportJobUpdateManyMutationInput) => prisma.crmImportJob.updateMany({ where: { id: job.id, status: "RUNNING", leaseUntil: lease }, data: { ...data, leaseUntil: null } });
    const o = isObj(job.options) ? job.options : {};
    const contactId = str(o.contactId);
    const ref = JSON.stringify({ requestId: job.id, contactId, systemId: job.systemId });
    if (!contactId || !dueAtOf(o)) {
      await release({ status: "FAILED", error: "INVALID", finishedAt: now });
      out.failed += 1;
      continue;
    }
    // ลองครบแล้วแต่ไม่เคยถึง catch ข้างล่าง (โพรเซสตาย/ถูกตัดทุกคืน) — หยุดลอง ไม่งั้นคำขอเดียวพางานรายวันล้มทุกคืนไม่จบ
    if (job.attempts > TRIES_MAX) {
      const r = await release({ status: "FAILED", error: "RETRY_EXHAUSTED", finishedAt: now }).catch(() => null);
      if (r?.count) out.failed += 1;
      continue;
    }
    const claim: EraseClaim = {
      jobId: job.id,
      tenantId: job.tenantId,
      systemId: job.systemId,
      contactId,
      requestedById: job.createdById,
      reason: str(o.reason) || "ลูกค้าขอลบข้อมูลส่วนบุคคล",
      memberAllowed: o.memberAllowed === true,
      memberCustomerIds: strs(o.memberCustomerIds),
      lease,
    };
    try {
      const r = await eraseClaimedRequest(claim, opts.deps);
      if (r.erased) out.erased += 1;
      else {
        out.skipped += 1;
        if (r.stopped === "NOT_DUE") await release({ status: "QUEUED" });
      }
    } catch (err) {
      const why = err instanceof PrivacyError ? err.code : null;
      // หมดเวลาธุรกรรม (TOO_LARGE) แยกไม่ออกจากรอล็อก/ฐานช้า ⇒ ลองซ้ำเหมือนเหตุชั่วคราว และไม่ใช้เป็นป้ายของคำขอ (เหตุของแต่ละคืนอยู่ใน WARN)
      const code = why === "NOT_FOUND" ? why : job.attempts < TRIES_MAX ? null : "RETRY_EXHAUSTED";
      if (why !== "NOT_FOUND") await logOps("WARN", "crm.privacy", `ลบข้อมูลตามคำขอที่ครบกำหนดไม่สำเร็จ (ครั้งที่ ${job.attempts} จาก ${TRIES_MAX}) — ยังไม่มีอะไรถูกลบ`, { tenantId: job.tenantId, detail: `${ref} ${errDetail(err)}` });
      // ปล่อยใบจองไม่ได้ (ฐานยังสะดุด) = หมด lease แล้วรอบหลังหยิบเอง — ไม่พาคำขอของคนอื่นในรอบนี้ล้ม
      await release(code ? { status: "FAILED", error: code, finishedAt: now } : { status: "QUEUED" }).catch(() => undefined);
      if (code) out.failed += 1;
      else out.retried += 1;
    }
  }
  if (tried.length >= RUN_MAX) out.cutOff = true;
  out.overdue = await reportOverdue(new Date(clock.getTime() + (Date.now() - t0)), within, reported);
  return out;
}

/** คำขอที่ล้มถาวรหรือเลยกำหนดเกิน 48 ชม. — OpsEvent ร้านละหนึ่งแถวต่อครั้ง (id ล้วน) จนกว่าจะมีคนจัดการ · `reported` = ที่รายงานไปแล้วในรอบนี้ (ไม่รายงานซ้ำ) · คืนจำนวนที่ยังค้างทั้งหมด */
async function reportOverdue(now: Date, within: Prisma.Sql, reported: Set<string>): Promise<number> {
  const rows = await prisma.$queryRaw<{ id: string; tenantId: string; contactId: string | null; status: string }[]>`
    SELECT x."id", x."tenantId", x."options"->>'contactId' AS "contactId", x."status" FROM "CrmImportJob" x
     WHERE x."kind" = ${CONTACT_ERASE_KIND}
       AND (x."status" = 'FAILED' OR (x."status" IN ('QUEUED', 'RUNNING') AND (x."options"->>'dueAt') COLLATE "C" <= ${new Date(now.getTime() - ERASE_OVERDUE_MS).toISOString()})) ${within}
     ORDER BY x."id" LIMIT 500`;
  const until = Date.now() + REPORT_WAIT_MS; // เพดานรวมทุกร้าน — อีเมลค้างหลายร้านต้องไม่กินเวลางานอายุเก็บที่ตามมา
  const byTenant = new Map<string, typeof rows>();
  for (const r of rows) {
    if (reported.has(r.id)) continue;
    reported.add(r.id);
    byTenant.set(r.tenantId, [...(byTenant.get(r.tenantId) ?? []), r]);
  }
  for (const [tenantId, mine] of byTenant) {
    await waitAtMost(logOps("ERROR", "crm.privacy", `คำขอลบข้อมูลส่วนบุคคล ${mine.length} รายการลบไม่สำเร็จหรือเลยกำหนดเกิน 48 ชั่วโมง — ต้องให้ทีมงานตรวจ`, {
      tenantId,
      detail: JSON.stringify(mine.slice(0, 20).map((r) => ({ requestId: r.id, contactId: r.contactId, status: r.status }))),
    }), Math.max(250, until - Date.now()));
  }
  return rows.length;
}
