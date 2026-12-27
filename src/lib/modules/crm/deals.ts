// deals.ts — บริการ "ดีล" ของ CRM v2 (ใบ C1.5 · พิมพ์เขียว §5.4 §3.2 §3.3 §11.3 · มติผู้คุมงาน C1.5 ข้อ 1–6 · R-A · R-C.8 · R-E.7/8 · มติ C28)
//
// ของที่ไฟล์นี้เป็นเจ้าของ
//   • CrmDeal: create · move (+เงื่อนไขก่อนเข้าขั้น · เหตุผลที่แพ้ · ประวัติขั้น) · reopen · reassign · forecast category · next step ·
//     collaborators · update · lines (+เพดานส่วนลด → สายอนุมัติ `crm.discount`) · ใบเสนอราคา/ใบแจ้งหนี้ · ย้าย pipeline · ลบ · กลุ่ม
//   • อ่าน: getDeal360 · listDeals · getBoard · forecast · exportDeals (+ ตัวเลือกของหน้าจอ)
//   • event `crm.deal.created / stage.changed / won / lost / reopened / reassigned / updated` — ยิงใน tx ของการเขียนเสมอ
//   • ทางเข้าของ v1 (`service.ts` createDeal/moveDeal/issueQuotation) และของ "แปลง lead" (`contacts.convertContact` → createDeal(…, tx))
//
// 🔴 คอลัมน์ที่ engine ฟิลด์ปฏิเสธ (GOVERNED_CRM_SYSTEM_KEYS.deal — มูลค่า ขั้น ผู้ดูแล ส่วนลด ฯลฯ) ไฟล์นี้เขียนเองที่เดียว
//    แล้วส่งเฉพาะ key ของฟิลด์กำหนดเองเข้า engine (เรียก `lockRecordForFieldWrite` ก่อนล็อกแถวทุกครั้งที่เขียนทั้งสองอย่างใน tx เดียว)
// 🔴 ลำดับล็อก (หัวไฟล์ companies.ts · มติผู้คุมงาน C1.5): ต้นไม้ → engine → เลขภาษี → Party → แถว CrmCompany (เรียง id) →
//    แถว CrmContact (เรียง id) → แถว CrmDeal (เรียง id) — ดีลล็อก "บริษัทก่อนดีล" เสมอ แม้แค่ย้ายขั้น
//    AUDIT-CLASS X3: บริษัทของดีลอาจเปลี่ยนระหว่างรอล็อก (รวมบริษัท) ⇒ ได้ล็อกแล้วอ่านแถวดีลใหม่ ถ้าบริษัทไม่ตรงกับที่ล็อกไว้ = เริ่ม tx ใหม่
// 🔴 การอ่าน "สิ่งที่ actor เห็น" ผ่าน `./where.ts` `dealWhere(ctx, actor)` เท่านั้น (R-A — C1.7 แทนไส้ใน)
// 🔴 facade บัญชี/สมาชิก/สายอนุมัติ/คลัง โหลดตอนใช้ (dynamic import) — crm facade ถูก import จากโมดูลบัญชี (account→crm) ⇒ import หัวไฟล์ = วงโหลด (TDZ)

import { createHash, randomUUID } from "node:crypto";
import { MemberSource, Prisma } from "@prisma/client";
import type { CrmDeal, CrmForecastCategory, CrmStage, CrmStageKind } from "@prisma/client";
import { writeAudit } from "@/lib/core/audit";
import { csvRow } from "@/lib/core/csv";
import { emitOutbox } from "@/lib/core/outbox";
import { logOps } from "@/lib/core/ops";
import type { MemberActor } from "@/lib/modules/member";
import { prisma } from "./db";
import { assertCrmLimit, perParentCap } from "./limits"; // CRM C3.9 ▸ เพดานดีลเปิด + รายการต่อดีล ◂
import { listTargetCandidates, resolveCrmTargets } from "./integrations"; // CRM C3.6 ▸ ตัวตัดสินปลายทางตัวเดียว ◂
import { activityWhere, contactWhere, visibleDealSql, dealWhere } from "./where";
import { andSql, containsSql, cursorSql, enumEqSql, inOrder, orderBySql, sqlSortOf } from "./list-sql"; // CRM C5.1-fix ◂
import { crmScope } from "./request-scope";
import { resolveViewFilters, viewOptions } from "./views"; // CRM C3.2 ▸ มุมมองที่บันทึก (ทีมจริง) ◂
// CRM C1.7 ▸ คีย์สิทธิ์ตัวเดียวของ CRM (หลังการมองเห็นเสมอ) ◂
import { crmCan, crmForbiddenMessage } from "./access";
import { crmCapFor } from "./key-caps"; // CRM C3.8 ▸ เพดานของคีย์ = ของผู้สร้างคีย์ ◂
import * as companies from "./companies";
import { CompaniesError } from "./companies-shared";
import { dealStateForStage, lifecycleAfterDealWon } from "./rules";
// CRM C2.7 ▸ ธง "เอกสารถูกยกเลิก" + เพดานของทางเดินเงิน อยู่ที่ `./payments-shared` (บริสุทธิ์ — `payments.ts` import `deals.ts` ทางเดียว ไม่มีวงโหลด) ◂
import { DEAL_VOIDED_TAG } from "./payments-shared";
// CRM C2.7 ▸ มติรอบ 2 (SF-3): ประตู uiVersion ของ "มูลค่าที่รับเงินจริง" ใน `moveCore` (ร้าน v1 = พฤติกรรมเดิมของ C1.5) ◂
import { crmUiVersion } from "./ui-version";
// CRM C2.10 ▸ ดีลนิ่ง: ตัวแจ้งเตือนพนักงาน (สรุปรายวัน) + ค่า `staleDaysDefault` ของร้าน ◂
import { notifyStaff, type CrmNotifyDeps } from "./notifications";
import { CRM_STALE_DAYS_DEFAULT } from "./notifications-shared";
import { crmStaleDaysDefaultOf } from "./settings";
// CRM C1.6 ▸ การ์ดบอร์ดงานของดีลใน getDeal360 ◂
import { auditSystemActivity, dealKanbanCards, mentionOptions, recordSystemActivityInTx, type DealKanbanCard } from "./activities";
import {
  HIDDEN_CONTACT_NAME, // CRM C5.5-fix10 ◂
  DEAL_BOARD_CARDS_MAX,
  DEAL_BULK_MAX,
  DEAL_COLLABORATORS_MAX,
  DEAL_DISCOUNT_CAP_BP_DEFAULT,
  DEAL_EXPORT_MAX_ROWS,
  DEAL_KIND_LABEL,
  DEAL_NOTE_MAX,
  DEAL_PAGE_MAX,
  DEAL_REASON_MAX,
  DEAL_REASON_MIN,
  DEAL_SORTS,
  DEAL_TAG_MAX,
  DEAL_TAGS_MAX,
  DEAL_TITLE_MAX,
  DEAL_VALUE_MAX_SATANG,
  DealsError,
  FORECAST_CATEGORIES,
  FORECAST_CATEGORY_LABEL,
  FORECAST_GROUPS,
  FORECAST_NONE_KEY,
  STAGE_FILLABLE_SYSTEM_KEYS,
  STAGE_REQUIRABLE_LABEL,
  STAGE_REQUIRABLE_SYSTEM_KEYS,
  checkDealLines,
  dayKey,
  dealTotals,
  formatThaiMonth,
  lineAmountSatang,
  lineGrossSatang,
  linesFingerprint,
  thaiDayUtc,
  type BoardColumnDto,
  type BoardDto,
  type Deal360,
  type DealCardDto,
  type DealDocRow,
  type DealDto,
  type DealHistoryRow,
  type DealKind,
  type DealLineDto,
  type DealLineInput,
  type DealListInput,
  type DealListResult,
  type DealListRow,
  type DealSort,
  type DealTimelineItem,
  type ForecastCategory,
  type ForecastGroup,
  type ForecastResult,
  type ForecastRow,
  type NormalizedDealLine,
  type PipelineDto,
  type StageDto,
} from "./deals-shared";
import { crmSystemRow } from "./visibility"; // CRM C5.1-fix ▸ ระบบ CRM ผ่านด่านรวมคำสั่งเดียว (memo ต่อคำขอ) ◂

export { DealsError };

const accountFacade = () => import("@/lib/modules/account");
const approvalFacade = () => import("@/lib/modules/approval");
const inventoryFacade = () => import("@/lib/modules/inventory");
const memberFacade = () => import("@/lib/modules/member");
/** engine ฟิลด์ตัวเดียวของระบบ (member facade → namespace `fields` · ใบ C1.2a) */
const engine = async () => (await memberFacade()).fields;

// ───────────────────────── ชนิด ─────────────────────────

export type DealsCtx = { tenantId: string; systemId: string; actorUserId: string | null };
type Tx = Prisma.TransactionClient;
type Db = typeof prisma | Tx;
/** ผู้กระทำ: actor จริง (หน้า/REST) · `null` = ทางเข้าของระบบ (v1 wrapper · effect ของสายอนุมัติ) — ไม่มีตัวกรองการมองเห็นเกินร้าน+ระบบ */
type Who = MemberActor | null;

export type CreateDealInput = {
  pipelineId: string;
  stageId?: string | null;
  title: string;
  contactId: string;
  companyId?: string | null;
  valueSatang?: number | null;
  lines?: DealLineInput[] | null;
  discountBp?: number | null;
  expectedCloseAt?: string | Date | null;
  ownerUserId?: string | null;
  collaboratorUserIds?: string[] | null;
  forecastCategory?: string | null;
  probabilityOverride?: number | null;
  nextStep?: string | null;
  sourceKind?: string | null;
  sourceDetail?: Record<string, unknown> | null;
  fields?: Record<string, unknown> | null;
  tags?: string[] | null;
};

export type MoveDealInput = {
  stageId: string;
  note?: string | null;
  lostReasonId?: string | null;
  lostNote?: string | null;
  /** ค่าที่กรอกจากโมดัล "เงื่อนไขก่อนเข้าขั้น" (ฟิลด์ระบบ expectedCloseAt/nextStep/probabilityOverride หรือ key ฟิลด์กำหนดเองของดีล) */
  requireFieldsValues?: Record<string, unknown> | null;
};

export type UpdateDealInput = {
  title?: string | null;
  expectedCloseAt?: string | Date | null;
  valueSatang?: number | null;
  probabilityOverride?: number | null;
  tags?: string[] | null;
  fields?: Record<string, unknown> | null;
};

export type DangerOpts = { confirm?: boolean | null; reason?: string | null };
export type SetLinesInput = { lines: DealLineInput[]; discountBp?: number | null };
export type SetLinesResult =
  | { status: "APPLIED"; deal: DealDto }
  | { status: "APPROVAL_REQUIRED"; approvalRequestId: string; deal: DealDto };
// CRM C5.5-fix15 ▸ O-it6-a: `unchanged` = ดีลที่อยู่ขั้นปลายทางอยู่แล้ว (moveCore `changed:false` — ไม่มีประวัติ/event) · `ok` นับเฉพาะที่ย้ายจริง
//   (เดิมนับรวม ⇒ ปุ่มบอก "ย้ายขั้นสำเร็จ N ดีล" ทั้งที่ไม่มีอะไรย้าย) · ใส่เฉพาะ bulkMove ◂
export type BulkResult = { ok: number; failed: { id: string; error: string }[]; unchanged?: number };

// ───────────────────────── ตัวช่วยพื้นฐาน ─────────────────────────

const EVT = {
  created: "crm.deal.created",
  stageChanged: "crm.deal.stage.changed",
  won: "crm.deal.won",
  lost: "crm.deal.lost",
  reopened: "crm.deal.reopened",
  reassigned: "crm.deal.reassigned",
  updated: "crm.deal.updated",
} as const;
const TX_OPTS = { maxWait: 20_000, timeout: 40_000 } as const;
const NOT_FOUND_MSG = "ไม่พบดีลนี้ในระบบ CRM ที่เปิดอยู่ (อาจถูกลบหรืออยู่คนละระบบ) — รีเฟรชหน้าแล้วลองใหม่";
const RACE_MSG = "ดีลนี้เพิ่งถูกแก้จากที่อื่นพร้อมกัน ระบบจึงยังไม่บันทึก — รีเฟรชหน้าแล้วลองอีกครั้ง";
const CLOSED_MSG = "ดีลนี้ปิดแล้ว (ชนะ/แพ้) จึงแก้รายการหรือมูลค่าไม่ได้ — ให้ผู้จัดการเปิดดีลใหม่ก่อนถ้าต้องการแก้";

const fail = (code: DealsError["code"], message: string, extra: { missing?: string[]; approvalRequestId?: string; current?: string } = {}) => new DealsError(code, message, extra);
const str = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : null);
const newSeq = () => randomUUID().replace(/-/g, "");
const iso = (d: Date | null | undefined): string | null => (d ? d.toISOString() : null);
const toNum = (v: bigint | number | null | undefined): number | null => (v === null || v === undefined ? null : Number(v));
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const isManager = (who: Who) => who === null || who.role === "OWNER" || who.role === "MANAGER";
const actorIdOf = (ctx: DealsCtx) => ctx.actorUserId ?? null;
const coCtx = (ctx: DealsCtx) => ({ tenantId: ctx.tenantId, systemId: ctx.systemId, actorUserId: ctx.actorUserId ?? null });
const identityScope = (ctx: DealsCtx) => ({ tenantId: ctx.tenantId, systemId: ctx.systemId });

/** เริ่ม tx ใหม่เพราะบริษัทของดีลเปลี่ยนระหว่างรอล็อก (ไม่ใช่ข้อผิดพลาดของผู้ใช้) */
class RelockNeeded extends Error {}

function assertActor(actor: MemberActor | null | undefined): asserts actor is MemberActor {
  // ลูกค้า (portal) ไม่มีทางเข้าบริการนี้ — ตอบ "ไม่พบ" (404-not-403)
  if (!actor || actor.role === "CUSTOMER") throw fail("NOT_FOUND", NOT_FOUND_MSG);
}

/** AUDIT-CLASS X1: ctx.systemId ต้องเป็นระบบ **CRM** ของร้านนี้จริง (ระบบร้านอื่น/ระบบชนิดอื่น = ไม่พบ) — ห้ามเชื่อ id จากผู้เรียก */
async function resolveSystem(ctx: DealsCtx, db: Db = prisma): Promise<void> {
  const sys =
    typeof ctx?.systemId === "string" && typeof ctx?.tenantId === "string" && ctx.systemId && ctx.tenantId
      ? await crmSystemRow(ctx, db)
      : null;
  if (!sys) throw fail("NOT_FOUND", "ไม่พบระบบ CRM นี้ในร้านที่เปิดอยู่ — รีเฟรชหน้าแล้วลองใหม่");
}

async function enter(ctx: DealsCtx, actor: MemberActor | null | undefined, db: Db = prisma): Promise<MemberActor> {
  assertActor(actor);
  await resolveSystem(ctx, db);
  return actor;
}

/** AUDIT-CLASS X1: ขอบเขตการอ่านดีล — actor จริงผ่าน dealWhere · ทางเข้าของระบบ = ร้าน+ระบบ */
async function scopeOf(ctx: DealsCtx, who: Who, db: Db = prisma): Promise<Prisma.CrmDealWhereInput> {
  return who ? await dealWhere(ctx, who, { db }) : identityScope(ctx);
}

/** AUDIT-CLASS X1: ดีล 1 แถวผ่าน dealWhere — ระบบอื่น/ร้านอื่น = NOT_FOUND (ข้อความไม่สะท้อนข้อมูลของเขา) */
async function loadDeal(ctx: DealsCtx, who: Who, id: unknown, db: Db = prisma): Promise<CrmDeal> {
  const did = str(id);
  const row = did ? await db.crmDeal.findFirst({ where: { AND: [await scopeOf(ctx, who, db), { id: did }] } }) : null;
  if (!row) throw fail("NOT_FOUND", NOT_FOUND_MSG);
  return row;
}

// CRM C1.7 ▸ ลำดับในทุกคำสั่ง: ระบบ (enter) → การมองเห็น (loadDeal · มองไม่เห็น = NOT_FOUND) → คีย์ (need · เห็นแต่ไม่มีคีย์ = FORBIDDEN)
/** AUDIT-CLASS X2: คีย์สิทธิ์ผ่าน `crm/access.ts` — ทางเข้าของระบบ (who = null: v1 wrapper · ผลสายอนุมัติ) ไม่ตรวจคีย์ */
function need(who: Who, key: string): void {
  if (who && !crmCan(who, key)) throw fail("FORBIDDEN", crmForbiddenMessage(key));
}
// ◂ CRM C1.7

// native C2b ▸ คีย์ของคำสั่งเขียนต่อดีล — คำสั่งและธง `dealRights` อ่านจากตารางเดียวกัน (ห้ามพิมพ์คีย์ซ้ำที่อื่น) ◂
const DEAL_KEY = {
  move: "crm.deal.move", reopen: "crm.deal.move", edit: "crm.deal.update", changePipeline: "crm.deal.update", reassign: "crm.deal.update",
  forecast: "crm.deal.forecast", lines: "crm.deal.lines", quote: "crm.deal.quote", invoice: "crm.deal.quote", delete: "crm.deal.delete",
} as const;
/** §11.3: ดีลที่ปิดแล้ว (ชนะ/แพ้) ย้าย/เปิดใหม่ได้เฉพาะผู้จัดการขึ้นไป */
const closedToStaff = (who: Who, kind: string) => kind !== "OPEN" && !isManager(who);
export type DealRights = Record<keyof typeof DEAL_KEY, boolean>;
/** คนนี้ถูกปฏิเสธด้วยเหตุสิทธิ์ไหม ต่อคำสั่ง (ดีลที่มองเห็นแล้ว) — ไม่รวมเหตุอื่น เช่นดีลปิดแล้วแก้รายการไม่ได้ */
export function dealRights(who: MemberActor, kind: DealKind): DealRights {
  const out = Object.fromEntries(Object.entries(DEAL_KEY).map(([k, key]) => [k, crmCan(who, key)])) as DealRights;
  out.move &&= !closedToStaff(who, kind);
  out.reopen &&= isManager(who);
  out.changePipeline &&= isManager(who);
  return out;
}

/** error จากบริการอื่น (บริษัท · engine ฟิลด์ · สมาชิก) → DealsError · error ของฐานข้อมูลโยนต่อตามจริง */
function mapError(e: unknown): unknown {
  if (e instanceof DealsError) return e;
  if (e instanceof CompaniesError) return fail(e.code === "PARTIAL" ? "CONFLICT" : e.code === "DUPLICATE" ? "CONFLICT" : e.code, e.message);
  if (e instanceof Prisma.PrismaClientKnownRequestError || e instanceof Prisma.PrismaClientUnknownRequestError || e instanceof Prisma.PrismaClientValidationError) {
    return e;
  }
  const name = e instanceof Error ? e.name : "";
  if (name === "MemberNotFoundError") return fail("NOT_FOUND", (e as Error).message);
  if (name === "MemberInputError") return fail("VALIDATION", (e as Error).message);
  if (name === "MemberForbiddenError") return fail("FORBIDDEN", (e as Error).message);
  if (name === "MemberConflictError") return fail("CONFLICT", (e as Error).message);
  if (e instanceof Error && e.constructor === Error && /[ก-๙]/.test(e.message)) return fail("VALIDATION", e.message);
  return e;
}

function fctx(ctx: DealsCtx, who: Who) {
  return { tenantId: ctx.tenantId, systemId: ctx.systemId, actorUserId: actorIdOf(ctx), objectKey: "deal", ...(who ? { actor: who } : {}) };
}

/**
 * AUDIT-CLASS X4: idempotencyKey `crm.deal.<type>#<dealId>#<seq>` (R-C.8) · emit ใน tx ของการเขียน
 * ⇒ เขียนไม่สำเร็จ = ไม่มี event · event เขียนไม่ได้ = การเขียนทั้งก้อนถูกยกเลิก
 * AUDIT-CLASS X8: payload = id/คีย์ล้วน (ไม่มีชื่อดีล/ชื่อคน/เบอร์/อีเมล/โน้ต) — รวม `crm.deal.won` (ล้างเป็น id ล้วนในใบ C1.8)
 */
async function emitDeal(tx: Tx, ctx: DealsCtx, type: (typeof EVT)[keyof typeof EVT], dealId: string, seq: string | null, payload: Record<string, unknown>): Promise<void> {
  // seq = null ⇒ key ต่อดีล (`<type>#<dealId>`) — ใช้เฉพาะ `crm.deal.won` ของทางเข้า v1 (คงพฤติกรรมเดิม: ยิงครั้งเดียวต่อดีลตลอดอายุ)
  await emitOutbox(tx, { tenantId: ctx.tenantId, systemId: ctx.systemId, type, idempotencyKey: seq === null ? `${type}#${dealId}` : `${type}#${dealId}#${seq}`, payload });
}

async function audit(ctx: DealsCtx, action: string, targetId: string, body: { before?: unknown; after?: unknown }): Promise<void> {
  await writeAudit({ tenantId: ctx.tenantId, actorId: actorIdOf(ctx), actorType: ctx.actorUserId ? "USER" : "SYSTEM", action, targetType: "CrmDeal", targetId, ...body });
}

async function lockDealRows(tx: Tx, ctx: DealsCtx, ids: string[]): Promise<void> {
  const sorted = [...new Set(ids.filter(Boolean))].sort();
  if (sorted.length === 0) return;
  await tx.$queryRaw`SELECT "id" FROM "CrmDeal" WHERE "id" = ANY(${sorted}::text[]) AND "tenantId" = ${ctx.tenantId} AND "systemId" = ${ctx.systemId} ORDER BY "id" FOR UPDATE`;
}

/** รีวิว C1.5 S6: ล็อกแถว pipeline แบบแชร์ (สร้างดีล/ย้าย pipeline หลายรายการพร้อมกันได้ · ขวางการเก็บถาวร) แล้วตรวจ archivedAt ใต้ล็อก */
async function lockPipelineShared(tx: Tx, ctx: DealsCtx, pipelineId: string): Promise<void> {
  const rows = await tx.$queryRaw<{ archivedAt: Date | null }[]>`SELECT "archivedAt" FROM "CrmPipeline" WHERE "id" = ${pipelineId} AND "tenantId" = ${ctx.tenantId} AND "systemId" = ${ctx.systemId} FOR SHARE`;
  if (rows.length === 0) throw fail("NOT_FOUND", "ไม่พบ pipeline นี้ในระบบ CRM ที่เปิดอยู่ — เลือกใหม่จากรายการ");
  if (rows[0]!.archivedAt) throw fail("VALIDATION", "pipeline นี้เพิ่งถูกเก็บถาวร — เลือก pipeline อื่น");
}

async function lockContactRow(tx: Tx, ctx: DealsCtx, id: string): Promise<void> {
  await tx.$queryRaw`SELECT "id" FROM "CrmContact" WHERE "id" = ${id} AND "tenantId" = ${ctx.tenantId} FOR UPDATE`;
}

/**
 * ธุรกรรมที่แก้ดีล 1 ใบ — AUDIT-CLASS X3 (ลำดับล็อกของทั้งระบบ): [engine] → แถวบริษัท → [แถวผู้ติดต่อ] → แถวดีล
 * ได้ล็อกแล้วอ่านแถวดีลใหม่ (READ COMMITTED · คำสั่งใหม่ = ภาพใหม่) ⇒ ทุกการตัดสินใน `fn` ใช้ค่าล่าสุดที่ commit แล้ว
 * บริษัทเปลี่ยนระหว่างรอ (รวมบริษัท/ย้ายบริษัท) ⇒ ยกเลิก tx นี้แล้วเริ่มใหม่กับบริษัทที่ถูก (ไม่ล็อกย้อนลำดับ)
 */
async function withDealLocks<T>(ctx: DealsCtx, who: Who, id: string, opts: { contact?: boolean; engine?: boolean }, fn: (tx: Tx, deal: CrmDeal) => Promise<T>): Promise<T> {
  for (let attempt = 0; ; attempt += 1) {
    const pre = await loadDeal(ctx, who, id);
    try {
      return await prisma.$transaction(async (tx) => {
        if (opts.engine) await (await engine()).lockRecordForFieldWrite(tx, pre.id);
        await companies.lockCompanyRowsInTx(tx, coCtx(ctx), [pre.companyId]);
        if (opts.contact) await lockContactRow(tx, ctx, pre.contactId);
        await lockDealRows(tx, ctx, [pre.id]);
        const cur = await tx.crmDeal.findFirst({ where: { ...identityScope(ctx), id: pre.id } });
        if (!cur) throw fail("NOT_FOUND", NOT_FOUND_MSG);
        if (cur.companyId !== pre.companyId || (opts.contact && cur.contactId !== pre.contactId)) throw new RelockNeeded();
        return fn(tx, cur);
      }, TX_OPTS);
    } catch (e) {
      if (e instanceof RelockNeeded) {
        if (attempt < 4) continue;
        throw fail("CONFLICT", RACE_MSG);
      }
      throw mapError(e);
    }
  }
}

function toDto(row: CrmDeal): DealDto {
  return {
    id: row.id,
    systemId: row.systemId,
    title: row.title,
    contactId: row.contactId,
    companyId: row.companyId,
    pipelineId: row.pipelineId,
    stageId: row.stageId,
    kind: row.kind as DealKind,
    valueSatang: row.valueSatang,
    // CRM C5.4-C ▸ (SF3) ดีลที่ชนะแล้วมีมูลค่าที่ชนะเสมอ — ค่าว่างของข้อมูลเก่า (เงินก้อนเดียวถูกถอนก่อนใบนี้) = มูลค่าดีล (ก่อน VAT) ◂
    wonValueSatang: row.wonValueSatang === null && row.kind === "WON" ? row.valueSatang : toNum(row.wonValueSatang),
    // CRM C5.4-C ▸ (SF3) เงินที่รับจริงของดีล (สตางค์ · Σ แถวเงินที่ถูกนับ) — REST/AI อ่านได้จากตัวดีลโดยไม่ต้องเปิด 360 ◂
    paidSatang: Number(row.paidSatang ?? 0),
    discountBp: row.discountBp,
    currency: row.currency,
    expectedCloseAt: dayKey(row.expectedCloseAt),
    closedAt: iso(row.closedAt),
    ownerUserId: row.ownerUserId,
    teamId: row.teamId,
    collaboratorUserIds: row.collaboratorUserIds,
    forecastCategory: row.forecastCategory as ForecastCategory,
    probabilityOverride: row.probabilityOverride,
    nextStep: row.nextStep,
    lostReasonId: row.lostReasonId,
    lostNote: row.lostReason,
    tags: row.tags,
    stageEnteredAt: row.stageEnteredAt.toISOString(),
    stalledAt: iso(row.stalledAt),
    reopenedCount: row.reopenedCount,
    quotationDocId: row.quotationDocId,
    invoiceDocId: row.invoiceDocId,
    pendingApprovalRequestId: row.pendingApprovalRequestId,
    hasPendingLines: row.pendingLines !== null && row.pendingLines !== undefined,
    sourceKind: row.sourceKind,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

// ───────────────────────── ตรวจค่าที่กรอก (AUDIT-CLASS X6) ─────────────────────────

function cleanTitle(v: unknown): string {
  const t = typeof v === "string" ? v.trim().replace(/\s+/g, " ") : "";
  if (!t) throw fail("VALIDATION", "ใส่ชื่อดีลก่อน — เช่น \"คอร์สดำน้ำพนักงาน 10 คน\"");
  if (t.length > DEAL_TITLE_MAX) throw fail("VALIDATION", `ชื่อดีลยาวเกิน ${DEAL_TITLE_MAX} ตัวอักษร — ย่อให้สั้นลง`);
  return t;
}

/** AUDIT-CLASS X6: มูลค่าดีล 0 … ฿20,000,000 (มติ C28) — จำนวนเต็มสตางค์ */
function cleanValue(v: unknown): number {
  if (v === undefined || v === null) return 0;
  if (typeof v !== "number" || !Number.isSafeInteger(v) || v < 0) throw fail("VALIDATION", "มูลค่าดีลต้องเป็นจำนวนเต็มสตางค์ตั้งแต่ 0 ขึ้นไป — ตรวจตัวเลขอีกครั้ง");
  if (v > DEAL_VALUE_MAX_SATANG) throw fail("VALIDATION", "มูลค่าดีลเกินเพดาน ฿20,000,000 ต่อดีล — แยกเป็นหลายดีล หรือแจ้งผู้ดูแลระบบถ้าต้องการเพดานสูงกว่านี้");
  return v;
}

function cleanClose(v: unknown): Date | null {
  const d = thaiDayUtc(v);
  if (d === undefined) throw fail("VALIDATION", "วันที่คาดว่าจะปิดอ่านไม่ออก — ใช้รูปแบบ ปี-เดือน-วัน (ค.ศ.) ที่มีอยู่จริง เช่น 2026-10-31");
  return d;
}

function cleanProbability(v: unknown): number | null {
  if (v === undefined || v === null || v === "") return null;
  if (typeof v !== "number" || !Number.isInteger(v) || v < 0 || v > 100) throw fail("VALIDATION", "โอกาสปิดต้องเป็นจำนวนเต็ม 0–100 (%)");
  return v;
}

function cleanNote(v: unknown, label: string): string | null {
  if (v === undefined || v === null) return null;
  if (typeof v !== "string") throw fail("VALIDATION", `${label}ต้องเป็นข้อความ`);
  const t = v.trim();
  if (!t) return null;
  if (t.length > DEAL_NOTE_MAX) throw fail("VALIDATION", `${label}ยาวเกิน ${DEAL_NOTE_MAX.toLocaleString("th-TH")} ตัวอักษร — ย่อให้สั้นลง`);
  return t;
}

function cleanTags(v: unknown): string[] {
  if (v === undefined || v === null) return [];
  if (!Array.isArray(v)) throw fail("VALIDATION", "แท็กต้องเป็นรายการข้อความ");
  const out: string[] = [];
  for (const x of v) {
    const t = typeof x === "string" ? x.trim() : "";
    if (!t) continue;
    if (t.length > DEAL_TAG_MAX) throw fail("VALIDATION", `แท็กยาวเกิน ${DEAL_TAG_MAX} ตัวอักษร — ย่อให้สั้นลง`);
    if (!out.includes(t)) out.push(t);
  }
  if (out.length > DEAL_TAGS_MAX) throw fail("VALIDATION", `ดีลหนึ่งติดแท็กได้ไม่เกิน ${DEAL_TAGS_MAX} แท็ก — ลบแท็กที่ไม่ใช้ก่อน`);
  return out;
}

function cleanCategory(v: unknown): CrmForecastCategory {
  const s = typeof v === "string" ? v.trim().toUpperCase() : "";
  if (!(FORECAST_CATEGORIES as readonly string[]).includes(s)) {
    throw fail("VALIDATION", `หมวดพยากรณ์ต้องเป็นหนึ่งใน ${FORECAST_CATEGORIES.map((c) => FORECAST_CATEGORY_LABEL[c]).join(" · ")}`);
  }
  return s as CrmForecastCategory;
}

function cleanSource(v: unknown): MemberSource | null {
  const s = str(v);
  if (!s) return null;
  const up = s.toUpperCase();
  if (!(Object.values(MemberSource) as string[]).includes(up)) throw fail("VALIDATION", "ที่มาของดีลไม่อยู่ในรายการที่ระบบรู้จัก — เลือกใหม่จากรายการ");
  return up as MemberSource;
}

function reasonOf(opts: DangerOpts | null | undefined, what: string): string {
  // AUDIT-CLASS X9: การกระทำอันตรายต้องยืนยัน + เหตุผล ≥ DEAL_REASON_MIN ตัวอักษร (ตรวจก่อนแตะอะไรทั้งหมด)
  if (opts?.confirm !== true) throw fail("CONFIRM_REQUIRED", `การ${what}ต้องกดยืนยันก่อน — ติ๊กช่องยืนยันแล้วลองอีกครั้ง`);
  const reason = String(opts?.reason ?? "").trim();
  if (reason.length < DEAL_REASON_MIN) throw fail("VALIDATION", `ใส่เหตุผลของการ${what}อย่างน้อย ${DEAL_REASON_MIN} ตัวอักษร เพื่อให้ทีมย้อนดูได้ว่าทำไป เพราะอะไร`);
  if (reason.length > DEAL_REASON_MAX) throw fail("VALIDATION", `เหตุผลยาวเกิน ${DEAL_REASON_MAX} ตัวอักษร — ย่อให้สั้นลง`);
  return reason;
}

/** AUDIT-CLASS X9: รายการ id ของคำสั่งกลุ่ม — เพดาน DEAL_BULK_MAX ตรวจก่อนเขียนอะไรทั้งหมด */
function bulkIds(v: unknown): string[] {
  if (!Array.isArray(v)) throw fail("VALIDATION", "ยังไม่ได้เลือกดีล — ติ๊กดีลที่ต้องการก่อน");
  const ids = [...new Set(v.filter((x): x is string => typeof x === "string" && !!x.trim()).map((x) => x.trim()))];
  if (ids.length === 0) throw fail("VALIDATION", "ยังไม่ได้เลือกดีล — ติ๊กดีลที่ต้องการก่อน");
  if (ids.length > DEAL_BULK_MAX || v.length > DEAL_BULK_MAX) throw fail("VALIDATION", `ทำเป็นกลุ่มได้ครั้งละไม่เกิน ${DEAL_BULK_MAX} ดีล — แบ่งเป็นหลายรอบ`);
  return ids;
}

/** ผู้ใช้ต้องเป็นคนของร้านนี้ (Membership) — ของร้านอื่น = VALIDATION (ไม่บอกว่าเขามีตัวตนที่อื่นไหม) */
async function assertMembers(ctx: DealsCtx, ids: string[], db: Db = prisma, label = "ผู้ดูแล"): Promise<void> {
  const uniq = [...new Set(ids.filter(Boolean))];
  if (uniq.length === 0) return;
  const n = await db.membership.count({ where: { tenantId: ctx.tenantId, userId: { in: uniq } } });
  if (n !== uniq.length) throw fail("VALIDATION", `${label}ที่เลือกไม่ได้อยู่ในร้านนี้ — เลือกใหม่จากรายชื่อทีม`);
}

/** เพดานส่วนลดของผู้ทำ (bp) — `crm._maxDealDiscountBp` ในสิทธิ์ของเขา (แบบ `permissionValue`) · ไม่มี = ค่าเริ่มต้น 1000 */
function discountCapOf(who: Who): number {
  if (!who) return 10_000;
  const v = who.permissions?.["crm._maxDealDiscountBp"];
  return typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.min(10_000, Math.floor(v))) : DEAL_DISCOUNT_CAP_BP_DEFAULT;
}

/**
 * ระบบคลังของร้าน (ปกติ 1) — ใช้หาสินค้าจาก productId ผ่าน facade คลัง
 * CRM C3.6 ▸ ปลายทางจากตัวตัดสินตัวเดียว (`resolveCrmTargets`): มีปลายทาง = ค้นเฉพาะระบบนั้น (สินค้าของคลังอื่น = ไม่พบ) ·
 *   null (หลายคลัง ไม่ได้เลือก ไม่ได้ผูกสาขา) = ไล่ทุกคลังของร้านแบบเดิม ผ่าน raw lookup ตัวเดียว (`listTargetCandidates`) ◂
 */
async function inventoryItems(ctx: DealsCtx, productIds: string[]): Promise<Map<string, { priceSatang: number }>> {
  const out = new Map<string, { priceSatang: number }>();
  const ids = [...new Set(productIds.filter(Boolean))];
  if (ids.length === 0) return out;
  const target = (await resolveCrmTargets(ctx.tenantId, ctx.systemId, ["inventory"])).inventory;
  const systems = target ? [{ id: target }] : (await listTargetCandidates(ctx.tenantId, "inventory")).slice(0, 20);
  const inv = await inventoryFacade();
  // หนึ่งคำสั่งต่อระบบคลัง (ปกติร้านมีระบบเดียว) — ไม่ใช่ทีละสินค้า
  for (const s of systems) {
    const want = ids.filter((pid) => !out.has(pid));
    if (want.length === 0) break;
    for (const item of await inv.getItemsByIds({ tenantId: ctx.tenantId, systemId: s.id }, want)) out.set(item.id, { priceSatang: item.priceSatang });
  }
  return out;
}

/** รายการที่ผ่านตัวตรวจ + สินค้าต้องมีจริงในคลังของร้านนี้ (AUDIT-CLASS X1: สินค้าร้านอื่น = ไม่พบ) */
async function checkLinesOrThrow(ctx: DealsCtx, rawLines: unknown, dealBp: unknown) {
  const c = checkDealLines(rawLines, dealBp ?? 0);
  if (!c.ok) throw fail("VALIDATION", c.error);
  // CRM C3.9 ▸ เพดานรายการต่อดีลของร้าน (§11.9 ค่าเริ่มต้น 100 · `Tenant.limits.crm.linesPerDeal`) — ข้อความ/รหัสเดียวกับเพดานเดิม ◂
  const lineCap = await perParentCap(ctx.tenantId, "linesPerDeal");
  if (c.lines.length > lineCap) throw fail("VALIDATION", `ดีลหนึ่งใส่รายการได้ไม่เกิน ${lineCap.toLocaleString("th-TH")} บรรทัดตามเพดานของร้าน — แยกเป็นหลายดีลหรือรวมบรรทัดที่เหมือนกัน`);
  const pids = c.lines.map((l) => l.productId).filter((x): x is string => !!x);
  if (pids.length > 0) {
    const found = await inventoryItems(ctx, pids);
    const idx = c.lines.findIndex((l) => l.productId && !found.has(l.productId));
    if (idx >= 0) throw fail("NOT_FOUND", `บรรทัดที่ ${idx + 1}: ไม่พบสินค้านี้ในคลังของร้าน (อาจเลิกขายแล้ว) — เลือกสินค้าใหม่หรือลบการผูกสินค้า`);
  }
  return c;
}

// ───────────────────────── pipeline · ขั้น ─────────────────────────

type PipelineWithStages = Prisma.CrmPipelineGetPayload<{ include: { stages: true } }>;

async function loadPipeline(ctx: DealsCtx, id: unknown, db: Db = prisma, opts: { live?: boolean } = {}): Promise<PipelineWithStages> {
  const pid = str(id);
  const row = pid
    ? await db.crmPipeline.findFirst({ where: { ...identityScope(ctx), id: pid, ...(opts.live ? { archivedAt: null } : {}) }, include: { stages: { orderBy: [{ sortOrder: "asc" }, { id: "asc" }] } } })
    : null;
  if (!row) throw fail("NOT_FOUND", "ไม่พบ pipeline นี้ในระบบ CRM ที่เปิดอยู่ (อาจถูกเก็บถาวร) — เลือกใหม่จากรายการ");
  return row;
}

function stageDto(s: CrmStage): StageDto {
  return {
    id: s.id,
    name: s.name,
    kind: s.kind as DealKind,
    probability: s.probability,
    sortOrder: s.sortOrder,
    staleDays: s.staleDays,
    requireFields: s.requireFields,
    requireLines: s.requireLines,
    requireQuotation: s.requireQuotation,
    color: s.color,
    description: s.description,
  };
}

function pipelineDto(p: PipelineWithStages): PipelineDto {
  return { id: p.id, name: p.name, isDefault: p.isDefault, archivedAt: iso(p.archivedAt), stages: p.stages.map(stageDto) };
}

// ───────────────────────── เงื่อนไขก่อนเข้าขั้น ─────────────────────────

const REQUIRABLE_SYSTEM = new Set<string>(STAGE_REQUIRABLE_SYSTEM_KEYS);
const FILLABLE_SYSTEM = new Set<string>(STAGE_FILLABLE_SYSTEM_KEYS);

function blank(v: unknown): boolean {
  if (v === null || v === undefined) return true;
  if (typeof v === "string") return v.trim() === "";
  if (Array.isArray(v)) return v.length === 0;
  return false;
}

/** ค่าจากโมดัลเงื่อนไข → คอลัมน์ของดีล (ไฟล์นี้เขียน) + ค่าฟิลด์กำหนดเอง (engine เขียน) */
function splitRequireValues(values: Record<string, unknown>): { columns: Prisma.CrmDealUpdateInput; custom: Record<string, unknown> } {
  const columns: Prisma.CrmDealUpdateInput = {};
  const custom: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(values)) {
    if (FILLABLE_SYSTEM.has(k)) {
      if (k === "expectedCloseAt") columns.expectedCloseAt = cleanClose(v);
      else if (k === "nextStep") columns.nextStep = cleanNote(v, "ขั้นถัดไป");
      else if (k === "probabilityOverride") columns.probabilityOverride = cleanProbability(typeof v === "string" && v.trim() ? Number(v) : v);
    } else if (REQUIRABLE_SYSTEM.has(k)) {
      throw fail("VALIDATION", `"${STAGE_REQUIRABLE_LABEL[k as keyof typeof STAGE_REQUIRABLE_LABEL]}" แก้จากหน้าดีลโดยตรง ไม่ใช่จากหน้าต่างเงื่อนไข`);
    } else {
      custom[k] = v;
    }
  }
  return { columns, custom };
}

const THAI_DIGITS = "๐๑๒๓๔๕๖๗๘๙";
const TRUE_WORDS = new Set(["ใช่", "true", "1", "yes", "y", "on", "มี"]);
const FALSE_WORDS = new Set(["ไม่", "ไม่ใช่", "false", "0", "no", "n", "off", "ไม่มี"]);
type ChoiceOpt = { value: string; label: string };

/**
 * CRM C5.4-E ▸ L6-M1: ค่าจากหน้าต่างเงื่อนไขก่อนเข้าขั้นเป็น "ข้อความที่คนพิมพ์" (ตัวเลขมีจุลภาค · ป้ายของตัวเลือก · ใช่/ไม่ใช่)
 * ⇒ แปลงตามชนิดของฟิลด์ก่อนส่งให้ engine (ตัวตรวจชนิดจริงยังเป็นของ engine ตัวเดียว — ที่นี่แค่แปลงรูปที่เห็นได้ชัด) ·
 * ค่าที่แปลงไม่ได้ส่งต่อตามเดิม ⇒ engine ตอบข้อความไทยเดิม · ค่าที่เป็นชนิดถูกอยู่แล้ว (REST ส่ง number/boolean) ไม่แตะ
 * ใช้กับทางย้ายขั้นเท่านั้น (API สร้าง/แก้ดีลยังรับค่าชนิดตรงตามสัญญา) ◂
 */
function coerceRequireValue(type: string, choices: ChoiceOpt[], v: unknown): unknown {
  const text = (x: string) => x.trim().replace(/[๐-๙]/g, (d) => String(THAI_DIGITS.indexOf(d)));
  const pick = (x: string): string => {
    const t = x.trim();
    if (choices.some((c) => c.value === t)) return t;
    const low = t.toLowerCase();
    return choices.find((c) => c.label.trim().toLowerCase() === low)?.value ?? t;
  };
  switch (type) {
    case "NUMBER":
    case "MONEY": {
      if (typeof v !== "string") return v;
      const t = text(v).replace(/[,\s฿]/g, "");
      if (t === "") return null;
      const n = Number(t);
      return Number.isFinite(n) ? n : v;
    }
    case "BOOLEAN": {
      if (typeof v !== "string") return v;
      const t = text(v).toLowerCase();
      if (t === "") return null;
      return TRUE_WORDS.has(t) ? true : FALSE_WORDS.has(t) ? false : v;
    }
    case "SELECT":
      return typeof v === "string" ? pick(v) : v;
    case "MULTI_SELECT": {
      const list = typeof v === "string" ? v.split(",") : Array.isArray(v) ? v : null;
      if (!list) return v;
      return list.filter((x): x is string => typeof x === "string" && x.trim() !== "").map(pick);
    }
    case "DATE": {
      // วว/ดด/ปปปป (ค.ศ.) → ปปปป-ดด-วว · ปี พ.ศ. ส่งต่อให้ engine ตอบข้อความ "ใส่ปีเป็น พ.ศ." ของมันเอง (ไม่แปลงเงียบ ๆ)
      if (typeof v !== "string") return v;
      const m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(text(v));
      return m ? `${m[3]}-${m[2]!.padStart(2, "0")}-${m[1]!.padStart(2, "0")}` : text(v);
    }
    default:
      return v;
  }
}

async function coerceRequireValues(tx: Tx, ctx: DealsCtx, custom: Record<string, unknown>): Promise<Record<string, unknown>> {
  const keys = Object.keys(custom);
  if (keys.length === 0) return custom;
  const defs = await tx.memberField.findMany({ where: { tenantId: ctx.tenantId, systemId: ctx.systemId, objectKey: "deal", key: { in: keys } }, select: { key: true, type: true, options: true } });
  const byKey = new Map(defs.map((d) => [d.key, d]));
  const out: Record<string, unknown> = {};
  for (const k of keys) {
    const d = byKey.get(k);
    const opts = isObj(d?.options) ? (d.options as Record<string, unknown>) : {};
    const choices = Array.isArray(opts.choices)
      ? opts.choices.filter((c): c is ChoiceOpt => isObj(c) && typeof c.value === "string" && typeof c.label === "string")
      : [];
    out[k] = d ? coerceRequireValue(String(d.type), choices, custom[k]) : custom[k];
  }
  return out;
}

/** key ที่ยังขาดของขั้นปลายทาง (ฟิลด์ระบบ/ฟิลด์กำหนดเอง + "LINES" + "QUOTATION") — อ่านใน tx เดียวกับการย้าย */
async function missingFor(tx: Tx, ctx: DealsCtx, who: Who, deal: CrmDeal, stage: CrmStage): Promise<string[]> {
  const missing: string[] = [];
  const customKeys: string[] = [];
  for (const key of stage.requireFields) {
    if (!REQUIRABLE_SYSTEM.has(key)) {
      customKeys.push(key);
      continue;
    }
    const v =
      key === "valueSatang" ? (deal.valueSatang > 0 ? deal.valueSatang : null)
        : key === "tags" ? deal.tags
          : (deal as unknown as Record<string, unknown>)[key];
    if (blank(v)) missing.push(key);
  }
  // CRM C5.4-E ▸ L6-M2: ฟิลด์ที่ถูกเก็บเข้าคลัง/ลบไปแล้ว **ไม่บังคับ** (engine อ่านค่าของมันไม่ได้และเขียนไม่ได้ ⇒ เดิมขั้นนั้นล็อกทุกดีล
  //   แม้ดีลที่มีค่าอยู่แล้ว) · key ยังอยู่ในขั้น ⇒ กู้คืนฟิลด์เมื่อไร เงื่อนไขกลับมาเอง ◂
  const liveKeys = customKeys.length > 0
    ? new Set((await tx.memberField.findMany({ where: { tenantId: ctx.tenantId, systemId: ctx.systemId, objectKey: "deal", key: { in: customKeys }, archivedAt: null }, select: { key: true } })).map((f) => f.key))
    : new Set<string>();
  const enforced = customKeys.filter((k) => liveKeys.has(k));
  if (enforced.length > 0) {
    const vals = await (await engine()).getFieldValues(fctx(ctx, who), [deal.id], tx);
    const bag = vals[deal.id] ?? {};
    for (const key of enforced) if (blank(bag[key])) missing.push(key);
  }
  if (stage.requireLines && (await tx.crmDealLine.count({ where: { dealId: deal.id } })) === 0) missing.push("LINES");
  if (stage.requireQuotation && !deal.quotationDocId) missing.push("QUOTATION");
  return missing;
}

async function missingMessage(ctx: DealsCtx, who: Who, stage: CrmStage, missing: string[]): Promise<string> {
  const custom = missing.filter((k) => !REQUIRABLE_SYSTEM.has(k) && k !== "LINES" && k !== "QUOTATION");
  const labels = new Map<string, string>();
  if (custom.length > 0) {
    try {
      const layout = await (await engine()).listLayout(fctx(ctx, who));
      for (const s of layout.sections) for (const f of s.fields) labels.set(f.key, f.label);
    } catch {
      /* ป้ายเป็นแค่ความสะดวก — ไม่มีก็ใช้ key */
    }
  }
  const parts = missing.map((k) =>
    k === "LINES" ? "รายการสินค้า" : k === "QUOTATION" ? "ใบเสนอราคา" : REQUIRABLE_SYSTEM.has(k) ? STAGE_REQUIRABLE_LABEL[k as keyof typeof STAGE_REQUIRABLE_LABEL] : (labels.get(k) ?? k),
  );
  return `ขั้น "${stage.name}" ต้องมีข้อมูลนี้ก่อน: ${parts.join(" · ")} — กรอกให้ครบแล้วย้ายอีกครั้ง`;
}

// ═════════════════════════ สร้าง ═════════════════════════

/**
 * สร้างดีล — ตรวจ pipeline/ขั้น/ผู้ติดต่อ/บริษัทของระบบนี้ + ผู้ติดต่อต้องอยู่ในบริษัทที่เลือก (ไม่ระบุ = บริษัทของผู้ติดต่อ) ·
 * ขั้นแรกที่เปิดอยู่เมื่อไม่ระบุ · แถวประวัติขั้นแถวแรก · มูลค่าจากรายการถ้ามี · event `crm.deal.created` ใน tx
 * `tx` = เข้าร่วมธุรกรรมของผู้เรียก (แปลง lead · C1.4) — ผู้เรียกถือล็อกบริษัท/ผู้ติดต่อไว้แล้ว · audit เป็นของผู้เรียก
 */
export async function createDeal(ctx: DealsCtx, actor: MemberActor, input: CreateDealInput, tx?: Tx): Promise<DealDto> {
  try {
    const a = await enter(ctx, actor, tx ?? prisma);
    need(a, "crm.deal.create");
    return await createCore(ctx, a, input, { tx });
  } catch (e) {
    throw mapError(e);
  }
}

async function createCore(ctx: DealsCtx, who: Who, input: CreateDealInput, opts: { tx?: Tx; legacy?: boolean }): Promise<DealDto> {
  const db: Db = opts.tx ?? prisma;
  const title = cleanTitle(input?.title);
  // AUDIT-CLASS X1: pipeline/ขั้น/ผู้ติดต่อ/บริษัท/ผู้ดูแล ต้องเป็นของร้าน+ระบบนี้ทั้งหมด — ตรวจครบก่อนเปิดธุรกรรม
  const pipe = await loadPipeline(ctx, input?.pipelineId, db, { live: true });
  const wantStage = str(input?.stageId);
  const stage = wantStage ? pipe.stages.find((s) => s.id === wantStage) : pipe.stages.find((s) => s.kind === "OPEN");
  if (!stage) {
    throw wantStage
      ? fail("NOT_FOUND", "ขั้นที่เลือกไม่ได้อยู่ใน pipeline นี้ — เลือกขั้นใหม่จากรายการ")
      : fail("VALIDATION", "pipeline นี้ยังไม่มีขั้นที่เปิดอยู่ — เพิ่มขั้นในหน้าตั้งค่า pipeline ก่อนเปิดดีล");
  }
  if (!opts.legacy && stage.kind !== "OPEN") throw fail("VALIDATION", "ดีลใหม่ต้องเริ่มที่ขั้นที่ยังเปิดอยู่ — เลือกขั้นอื่น");
  const contactId = str(input?.contactId);
  const contact = contactId
    ? await db.crmContact.findFirst({ where: { AND: [who ? await contactWhere(ctx, who, { db }) : identityScope(ctx), { id: contactId }] }, select: { id: true, companyId: true, mergedIntoId: true, archivedAt: true } })
    : null;
  if (!contact) throw fail("NOT_FOUND", "ไม่พบผู้ติดต่อที่เลือกในระบบ CRM นี้ — เลือกใหม่จากรายการ");
  if (contact.mergedIntoId) throw fail("VALIDATION", "ผู้ติดต่อนี้ถูกรวมเข้ากับอีกคนแล้ว — เลือกผู้ติดต่อที่เก็บไว้แทน");
  if (contact.archivedAt) throw fail("VALIDATION", "ผู้ติดต่อนี้ถูกเก็บถาวรแล้ว — กู้คืนก่อนถ้าต้องการเปิดดีล");
  const askedCompany = str(input?.companyId);
  let companyId: string | null = null;
  if (askedCompany) {
    const [co] = await companies.companyRefsInTx(db, coCtx(ctx), who, [askedCompany], { live: true });
    if (!co) throw fail("NOT_FOUND", "ไม่พบบริษัทที่เลือกในระบบ CRM นี้ (อาจถูกเก็บถาวรหรือรวมไปแล้ว) — เลือกใหม่จากรายการ");
    companyId = co.id;
  } else {
    // CRM C5.5-fix7 ▸ F6-6 (ตัดสินแล้ว · ไม่เปลี่ยนพฤติกรรม): ไม่ระบุ = บริษัทหลักของผู้ติดต่อ **ไม่ขึ้นกับว่าผู้สร้างมองเห็นบริษัทนั้นไหม** —
    //   พิมพ์เขียว §4.4 (docs/modules/20-crm-v2.md) บอกแค่ "บริษัทที่ผู้ติดต่อหลักสังกัด หรือ null" · STAFF ค่าเริ่มต้นไม่มีคีย์บริษัทเลย ⇒ ถ้าตัดตาม
    //   การมองเห็นของผู้สร้าง ดีลของพนักงานแทบทั้งหมดจะไม่มีบริษัท (ยอดรวม/ดีลในบริษัท 360 ของเจ้าของบริษัทหาย) · ผู้สร้างไม่ได้ชื่อบริษัทกลับไป
    //   (ผลลัพธ์มีแค่ companyId ซึ่งเท่ากับ companyId ใน DTO ผู้ติดต่อที่เขาอ่านได้อยู่แล้ว · ดีล 360 ไม่แสดงชื่อบริษัทที่มองไม่เห็น) ◂
    companyId = contact.companyId ?? null;
  }
  const owner = str(input?.ownerUserId) ?? actorIdOf(ctx) ?? (who && who.userId ? who.userId : null);
  if (owner) await assertMembers(ctx, [owner], db);
  const collaborators = Array.isArray(input?.collaboratorUserIds) ? [...new Set(input.collaboratorUserIds.filter((x) => typeof x === "string" && x))] : [];
  if (collaborators.length > DEAL_COLLABORATORS_MAX) throw fail("VALIDATION", `ผู้ร่วมดูแลได้ไม่เกิน ${DEAL_COLLABORATORS_MAX} คน`);
  await assertMembers(ctx, collaborators, db, "ผู้ร่วมดูแล");
  const expectedCloseAt = cleanClose(input?.expectedCloseAt);
  const forecastCategory = input?.forecastCategory ? cleanCategory(input.forecastCategory) : "PIPELINE";
  const probabilityOverride = cleanProbability(input?.probabilityOverride);
  const nextStep = cleanNote(input?.nextStep, "ขั้นถัดไป");
  const sourceKind = cleanSource(input?.sourceKind);
  const sourceDetail = isObj(input?.sourceDetail) ? input.sourceDetail : null;
  if (sourceDetail && JSON.stringify(sourceDetail).length > 4000) throw fail("VALIDATION", "รายละเอียดที่มาของดีลยาวเกินไป");
  const tags = cleanTags(input?.tags);
  let lines: NormalizedDealLine[] = [];
  let dealBp = 0;
  let valueSatang: number;
  if (Array.isArray(input?.lines) && input.lines.length > 0) {
    const c = await checkLinesOrThrow(ctx, input.lines, input.discountBp ?? 0);
    const cap = discountCapOf(who);
    if (c.dealDiscountBp > cap || c.lines.some((l) => l.discountBp > cap)) {
      throw fail("VALIDATION", "ส่วนลดเกินเพดานของบัญชีนี้ — สร้างดีลก่อน แล้วเพิ่มรายการที่หน้าดีลเพื่อขออนุมัติส่วนลด");
    }
    lines = c.lines;
    dealBp = c.dealDiscountBp;
    valueSatang = c.valueSatang;
  } else {
    if (input?.discountBp !== undefined && input?.discountBp !== null && input.discountBp !== 0) throw fail("VALIDATION", "ส่วนลดท้ายดีลใช้ได้เมื่อมีรายการสินค้า");
    valueSatang = cleanValue(input?.valueSatang);
  }
  const custom = isObj(input?.fields) ? input.fields : {};
  const customKeys = Object.keys(custom);

  const run = async (tx: Tx) => {
    // AUDIT-CLASS X3: ล็อกแถวบริษัทก่อนแถวดีลเสมอ (แคช openDealCount/wonValueSatang คำนวณใหม่ใต้ล็อกเดียวกัน)
    await companies.lockCompanyRowsInTx(tx, coCtx(ctx), [companyId]);
    // รีวิว C1.5 S5: ลำดับล็อก บริษัท → ผู้ติดต่อ → (แถวดีลใหม่) · อ่านผู้ติดต่อใหม่ใต้ล็อก — ถูกรวม/เก็บถาวรระหว่างรอ = ไม่รับ
    await lockContactRow(tx, ctx, contact.id);
    const live = await tx.crmContact.findFirst({ where: { ...identityScope(ctx), id: contact.id }, select: { companyId: true, mergedIntoId: true, archivedAt: true } });
    if (!live) throw fail("NOT_FOUND", "ไม่พบผู้ติดต่อที่เลือกในระบบ CRM นี้ — เลือกใหม่จากรายการ");
    if (live.mergedIntoId) throw fail("VALIDATION", "ผู้ติดต่อนี้เพิ่งถูกรวมเข้ากับอีกคน — เลือกผู้ติดต่อที่เก็บไว้แทน");
    if (live.archivedAt) throw fail("VALIDATION", "ผู้ติดต่อนี้เพิ่งถูกเก็บถาวร — กู้คืนก่อนถ้าต้องการเปิดดีล");
    // ไม่ระบุบริษัท ⇒ บริษัทของผู้ติดต่อจากแถวที่อ่านใหม่ · เปลี่ยนระหว่างรอล็อก (ไม่ใช่บริษัทที่ล็อกไว้) = ยกเลิกแทนการล็อกย้อนลำดับ
    if (!askedCompany && (live.companyId ?? null) !== companyId) {
      throw fail("CONFLICT", "บริษัทของผู้ติดต่อนี้เพิ่งถูกเปลี่ยนจากที่อื่นพร้อมกัน ระบบจึงยังไม่บันทึก — รีเฟรชหน้าแล้วลองอีกครั้ง");
    }
    // รีวิว C1.5 S6: pipeline ถูกเก็บถาวรระหว่างรอ (archivePipeline ล็อกแถวเดียวกันแบบ FOR UPDATE) = ไม่รับ
    await lockPipelineShared(tx, ctx, pipe.id);
    if (askedCompany) {
      // ลิงก์ผู้ติดต่อ↔บริษัท อ่านใต้ล็อกบริษัท (companies.ts เปลี่ยนลิงก์ใต้ล็อกเดียวกัน) — ไม่อยู่ในบริษัทนี้ = ไม่รับ
      const link = await tx.crmCompanyContact.findFirst({ where: { companyId: askedCompany, contactId: contact.id, endedAt: null }, select: { id: true } });
      if (!link) throw fail("VALIDATION", "ผู้ติดต่อคนนี้ไม่ได้อยู่ในบริษัทที่เลือก — เพิ่มผู้ติดต่อเข้าบริษัทก่อน หรือเลือกบริษัทของผู้ติดต่อ");
    }
    const now = new Date();
    const state = dealStateForStage(stage.kind, now);
    // CRM C3.9 ▸ AUDIT-CLASS X3: เพดานดีลที่เปิดอยู่ของระบบ — ล็อก + นับ + insert ใน tx เดียว (ดีลที่เกิดในขั้นปิดแล้วไม่กินเพดาน) ◂
    if (state.kind === "OPEN") await assertCrmLimit(ctx, "openDeals", 1, tx);
    const row = await tx.crmDeal.create({
      data: {
        tenantId: ctx.tenantId,
        systemId: ctx.systemId,
        contactId: contact.id,
        companyId,
        pipelineId: pipe.id,
        stageId: stage.id,
        title,
        valueSatang,
        discountBp: dealBp,
        kind: state.kind,
        closedAt: state.closedAt,
        wonValueSatang: state.kind === "WON" ? BigInt(valueSatang) : null,
        expectedCloseAt,
        ownerUserId: owner,
        collaboratorUserIds: collaborators,
        forecastCategory,
        probabilityOverride,
        nextStep,
        sourceKind,
        ...(sourceDetail ? { sourceDetail: sourceDetail as Prisma.InputJsonValue } : {}),
        tags,
        stageEnteredAt: now,
      },
    });
    await tx.crmDealStageHistory.create({ data: { tenantId: ctx.tenantId, dealId: row.id, fromStageId: null, toStageId: stage.id, byUserId: actorIdOf(ctx), bySource: who ? "MANUAL" : "API", enteredAt: now } });
    if (lines.length > 0) await tx.crmDealLine.createMany({ data: lines.map((l, i) => lineRow(ctx, row.id, l, i)) });
    if (customKeys.length > 0) {
      // แถวใหม่: ยังไม่มีใครถือล็อก engine ของมันได้ (id เพิ่งเกิดใน tx นี้) — ล็อกก่อนเขียนค่าตามกติกาของ engine
      await (await engine()).lockRecordForFieldWrite(tx, row.id);
      await (await engine()).setFieldValues(fctx(ctx, who), row.id, custom, { via: "STAFF", byUserId: actorIdOf(ctx) }, tx);
    }
    await companies.recomputeDealCachesInTx(tx, coCtx(ctx), [companyId]);
    await emitDeal(tx, ctx, EVT.created, row.id, "1", { dealId: row.id, contactId: contact.id, companyId, pipelineId: pipe.id, stageId: stage.id, ownerUserId: owner });
    return row;
  };
  const row = opts.tx ? await run(opts.tx) : await prisma.$transaction(run, TX_OPTS);
  if (!opts.tx) {
    await audit(ctx, "crm.deal.create", row.id, { after: { pipelineId: row.pipelineId, stageId: row.stageId, contactId: row.contactId, companyId: row.companyId, valueSatang: row.valueSatang, lines: lines.length, fields: customKeys } });
  }
  return toDto(row);
}

function lineRow(ctx: DealsCtx, dealId: string, l: NormalizedDealLine, i: number): Prisma.CrmDealLineCreateManyInput {
  return { tenantId: ctx.tenantId, dealId, productId: l.productId, name: l.name, qty: l.qty, unitPriceSatang: l.unitPriceSatang, discountBp: l.discountBp, vatRateBp: l.vatRateBp, note: l.note, sortOrder: i };
}

// ═════════════════════════ ย้ายขั้น ═════════════════════════

/**
 * ย้ายดีลไปขั้นปลายทาง (ใน pipeline เดียวกัน) — AUDIT-CLASS X3: ต่อดีลเรียงคิวด้วยล็อกแถว (ข้ามโพรเซสก็เรียงที่ฐานข้อมูล)
 *   ⇒ แถวประวัติที่เปิดอยู่มีได้แถวเดียว · `crm.deal.won` ยิงครั้งเดียวต่อการเข้า WON หนึ่งครั้ง (คนที่มาทีหลังเห็นว่าอยู่ขั้นนั้นแล้ว = ไม่ทำอะไร)
 * เงื่อนไขของขั้นปลายทาง (requireFields/requireLines/requireQuotation) ไม่ครบ ⇒ STAGE_REQUIREMENTS + `.missing` — ไม่เขียนอะไรเลย
 * LOST ต้องมีเหตุผลที่ยังใช้งานของระบบนี้ · ออกจาก WON/LOST = เปิดใหม่ (MANAGER+ · reopenedCount + 1)
 */
export async function moveDeal(ctx: DealsCtx, actor: MemberActor, id: string, input: MoveDealInput): Promise<DealDto> {
  const a = await enter(ctx, actor);
  await loadDeal(ctx, a, id);
  need(a, DEAL_KEY.move);
  return (await moveCore(ctx, a, id, input, {})).deal;
}

type MoveOutcome = { deal: DealDto; changed: boolean; fromStageId: string; histId: string | null; reopened: boolean };

async function moveCore(ctx: DealsCtx, who: Who, id: string, input: MoveDealInput, opts: { legacy?: boolean; reopenReason?: string; flag?: BridgeMoveFlag }): Promise<MoveOutcome> {
  const stageId = str(input?.stageId);
  if (!stageId) throw fail("VALIDATION", "เลือกขั้นปลายทางก่อน");
  // AUDIT-CLASS X1: ขั้นต้องเป็นของระบบนี้ (ขั้นของระบบ/ร้านอื่น = ไม่พบ) · ต้องอยู่ใน pipeline ของดีล (ตรวจใต้ล็อก)
  const target = await prisma.crmStage.findFirst({ where: { ...identityScope(ctx), id: stageId } });
  if (!target) throw fail("NOT_FOUND", "ไม่พบขั้นนี้ในระบบ CRM ที่เปิดอยู่ — รีเฟรชหน้าแล้วลองใหม่");
  let lostReasonId: string | null = null;
  if (target.kind === "LOST") {
    const lr = str(input?.lostReasonId);
    if (lr) {
      const row = await prisma.crmLostReason.findFirst({ where: { ...identityScope(ctx), id: lr } });
      if (!row) throw fail("NOT_FOUND", "ไม่พบเหตุผลที่แพ้นี้ในระบบ CRM นี้ — เลือกใหม่จากรายการ");
      if (!row.active) throw fail("VALIDATION", "เหตุผลนี้ถูกปิดใช้งานแล้ว — เลือกเหตุผลอื่นจากรายการ");
      lostReasonId = row.id;
    } else if (!opts.legacy && !opts.flag) {
      throw fail("VALIDATION", "ก่อนปิดดีลเป็น \"แพ้\" เลือกเหตุผลที่แพ้ก่อน — ทีมจะใช้ดูว่าเสียดีลเพราะอะไรบ่อยที่สุด");
    }
  }
  const note = cleanNote(input?.note, "โน้ตการย้ายขั้น");
  const lostNote = target.kind === "LOST" ? cleanNote(input?.lostNote, "รายละเอียดที่แพ้") : null;
  const rfv = isObj(input?.requireFieldsValues) ? input.requireFieldsValues : {};
  const split = Object.keys(rfv).length > 0 ? splitRequireValues(rfv) : { columns: {}, custom: {} };
  const hasCustom = Object.keys(split.custom).length > 0;

  // CRM C2.7 ▸ R-E.7: ดีลที่ "รับเงินจริง" มาแล้ว (มีแถว CrmDealPayment ที่ถูกนับ) มีภาพมูลค่าของตัวเอง = ยอดเอกสาร/บิลที่รับเงิน
  //   ⇒ ย้ายขั้นต้องไม่ล้างค่านั้นทิ้ง และไม่ทับด้วย valueSatang · ยังไม่มีเงินเข้าเลย (null) = พฤติกรรมเดิมของ C1.5 ทุกประการ
  //   อ่านผ่าน `payments.ts` (เจ้าของตารางเงิน · อ่านยอดเอกสารผ่าน facade บัญชี) ด้วย dynamic import — ไม่มีวงโหลด
  // 🔴 มติรอบ 2 (SF-3): **อ่านใต้ล็อกด้วย tx ของการย้ายเสมอ** — อ่านก่อนล็อกแล้วเขียนทีหลังคือ TOCTOU:
  //    เงินที่เพิ่งถูกนับระหว่างรอล็อก (ตัวรับ `pos.sale.paid` / `account.payment.recorded`) จะถูกทับเป็น null ⇒ ยอดที่รับจริงหาย
  // 🔴 มติรอบ 2 (SF-3): ประตู v2 — ร้านที่ยังใช้ CRM รุ่นเดิมไม่มีทางเดินเงินของ v2 ⇒ ไม่อ่าน ไม่มีผลกับ `wonValueSatang` เดิมของ C1.5
  const moneyGate = (await crmUiVersion(identityScope(ctx))) === 2;
  let paidWonValue: bigint | null = null;
  const out = await withDealLocks(ctx, who, id, { contact: target.kind === "WON", engine: hasCustom }, async (tx, deal) => {
    // อ่านใต้ล็อกแถวดีล (withDealLocks ถือ `FOR UPDATE` ของแถวนี้แล้ว — ทางเดินเงินก็ล็อกแถวเดียวกันก่อนเขียน)
    //   relock/retry = อ่านซ้ำเองรอบใหม่ (ค่าเป็นของรอบนั้น ๆ เสมอ)
    paidWonValue = moneyGate ? await (await import("./payments")).countedWonValueOf(identityScope(ctx), deal.id, tx).catch(() => null) : null;
    if (target.pipelineId !== deal.pipelineId) throw fail("NOT_FOUND", "ขั้นนี้ไม่ได้อยู่ใน pipeline ของดีลนี้ — เลือกขั้นจากกระดานของดีลนี้");
    // CRM C1.8 ▸ AUDIT-CLASS X4 (H5): ย้ายจากสะพาน = "ตรวจธงก่อน" ใต้ advisory lock ต่อธง + ล็อกแถวดีล — ธงมีแล้ว = ไม่ทำอะไร ·
    //   แถวธง (กิจกรรม AUTO `sourceRef` = ธง) เขียน **ใน tx เดียวกับการย้าย และเฉพาะเมื่อย้ายจริง** (ไม่ย้าย = ไม่มีโน้ต) ·
    //   ย้ายล้ม (เงื่อนไขขั้น/ฐานข้อมูล) = ไม่มีทั้งการย้ายและธง ◂
    if (opts.flag) {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`crm:deal-bridge:${deal.id}:${opts.flag.ref}`}, 0))`;
      const done = await tx.crmActivity.findFirst({ where: { ...identityScope(ctx), dealId: deal.id, source: "AUTO", sourceRef: opts.flag.ref }, select: { id: true } });
      if (done) return { row: deal, changed: false, histId: null, from: deal.stageId, reopened: false };
    }
    // รีวิว C1.5 S7: อ่านชนิดของขั้นแบบ FOR SHARE (updateStage/deleteStage ล็อก FOR UPDATE) — ถูกเปลี่ยน/ลบระหว่างรอ = ไม่ย้าย
    const fresh = await tx.$queryRaw<{ kind: string; pipelineId: string }[]>`SELECT "kind"::text AS "kind", "pipelineId" FROM "CrmStage" WHERE "id" = ${target.id} AND "tenantId" = ${ctx.tenantId} AND "systemId" = ${ctx.systemId} FOR SHARE`;
    if (fresh.length === 0 || fresh[0]!.kind !== target.kind || fresh[0]!.pipelineId !== deal.pipelineId) {
      throw fail("CONFLICT", "ขั้นนี้เพิ่งถูกแก้ไขหรือลบจากหน้าตั้งค่า — รีเฟรชหน้าแล้วลองอีกครั้ง");
    }
    if (deal.stageId === target.id) return { row: deal, changed: false, histId: null, from: deal.stageId, reopened: false };
    const fromClosed = deal.kind !== "OPEN";
    // §11.3: ออกจาก WON/LOST = เปิดดีลใหม่ — ผู้จัดการ/เจ้าของร้านเท่านั้น
    if (closedToStaff(who, deal.kind)) {
      throw fail("FORBIDDEN", "ดีลที่ปิดแล้ว (ชนะ/แพ้) เปิดใหม่หรือย้ายได้เฉพาะผู้จัดการหรือเจ้าของร้าน — ขอให้ผู้จัดการช่วยดำเนินการ");
    }
    // รีวิว C1.5 S3 · AUDIT-CLASS X9: ปิด → เปิด = "เปิดดีลใหม่" ต้องผ่าน reopenDeal (ยืนยัน + เหตุผล) เท่านั้น · ทาง v1 คงพฤติกรรมเดิม
    if (fromClosed && target.kind === "OPEN" && opts.reopenReason === undefined && !opts.legacy) {
      throw fail("CONFIRM_REQUIRED", "ดีลนี้ปิดแล้ว การย้ายกลับไปขั้นที่เปิดอยู่คือ \"เปิดดีลใหม่\" — ใช้ปุ่มเปิดดีลใหม่ แล้วยืนยันพร้อมเหตุผล");
    }
    // รีวิว C1.5 S1: won/lost ยิงเฉพาะ "การเข้า" ขั้นชนิดนั้นจากชนิดอื่น — ย้ายระหว่างขั้นชนะ 2 ขั้น (หรือแพ้ 2 ขั้น) = stage.changed อย่างเดียว
    const intoWon = target.kind === "WON" && deal.kind !== "WON";
    const intoLost = target.kind === "LOST" && deal.kind !== "LOST";
    let working = deal;
    if (Object.keys(split.columns).length > 0) working = await tx.crmDeal.update({ where: { id: deal.id }, data: split.columns });
    if (hasCustom) await (await engine()).setFieldValues(fctx(ctx, who), deal.id, await coerceRequireValues(tx, ctx, split.custom), { via: "STAFF", byUserId: actorIdOf(ctx) }, tx);
    const missing = await missingFor(tx, ctx, who, working, target);
    if (missing.length > 0) throw fail("STAGE_REQUIREMENTS", await missingMessage(ctx, who, target, missing), { missing });

    // ประวัติขั้น: ปิดแถวที่เปิดอยู่ (leftAt · durationSec เต็มวินาที) → เปิดแถวใหม่ · เวลาเดินหน้าเสมอ (เรียงลำดับได้แน่นอน)
    const open = await tx.crmDealStageHistory.findMany({ where: { dealId: deal.id, leftAt: null } });
    let now = new Date();
    const latest = open.reduce((m, h) => Math.max(m, h.enteredAt.getTime()), 0);
    if (now.getTime() <= latest) now = new Date(latest + 1);
    for (const h of open) {
      await tx.crmDealStageHistory.update({ where: { id: h.id }, data: { leftAt: now, durationSec: Math.max(0, Math.floor((now.getTime() - h.enteredAt.getTime()) / 1000)) } });
    }
    const hist = await tx.crmDealStageHistory.create({
      data: { tenantId: ctx.tenantId, dealId: deal.id, fromStageId: deal.stageId, toStageId: target.id, byUserId: actorIdOf(ctx), bySource: who ? "MANUAL" : "API", enteredAt: now, note: opts.reopenReason ?? note },
    });
    const state = dealStateForStage(target.kind as CrmStageKind, now);
    // CRM C5.4-D r3 ▸ R2-S1 (มติผู้คุมงาน): ย้ายระหว่างขั้นปิดชนิดเดียวกัน (WON→WON · LOST→LOST) **คงวันปิดเดิม** — ดีลชนะ/แพ้ตั้งแต่ตอนปิด
    //   ครั้งแรก (ไม่มี `crm.deal.won/lost` ใหม่ · `stageEnteredAt` ยังเดินตามปกติ) · เดิมประทับ closedAt ใหม่ ⇒ ด่านลำดับการติดตาม/ลบดีล
    //   เห็นว่า "ปิดทีหลังการลงทะเบียน" แล้วหยุดลำดับหลังการขาย/win-back ที่ลงทะเบียนหลังการปิดจริง · รายงานชนะ/แพ้ตามงวด · กฎคอมมิชชัน
    //   (`closedAt ≥ rule.createdAt`) ก็เลื่อนตามโดยไม่มีการชนะใหม่ · WON↔LOST · เปิด→ปิด · เปิดใหม่ = เหมือนเดิม · ทาง v1 (`legacy`) ไม่แตะ ◂
    const keepCloseDate = !opts.legacy && fromClosed && deal.kind === target.kind && !!deal.closedAt;
    const closedAt = keepCloseDate ? deal.closedAt : state.closedAt;
    const reopened = fromClosed && target.kind === "OPEN";
    // CRM C3.9 ▸ NOTE รีวิว: เปิดดีลที่ปิดแล้วกลับมา = กลับมานับในเพดานดีลเปิด — ล็อก + นับ + เขียนใน tx เดียว (ดีลที่เก็บถาวรไม่นับ) ◂
    if (reopened && !deal.archivedAt) await assertCrmLimit(ctx, "openDeals", 1, tx);
    const row = await tx.crmDeal.update({
      where: { id: deal.id },
      data: {
        stageId: target.id,
        kind: state.kind,
        closedAt,
        stageEnteredAt: now,
        stalledAt: null,
        lastActivityAt: now,
        lostReasonId: target.kind === "LOST" ? lostReasonId : null,
        lostReason: target.kind === "LOST" ? lostNote : reopened ? null : working.lostReason,
        // R-E.7 (มติผู้คุมงาน C1.5 ข้อ 3): เข้า WON = ถ่ายภาพมูลค่า ณ ตอนชนะ (ครั้งเดียวต่อการเข้า) · WON→WON คงภาพเดิม · C2.7 ปรับตามเอกสารที่รับเงินจริง
        wonValueSatang: paidWonValue !== null ? paidWonValue : intoWon ? BigInt(working.valueSatang) : target.kind === "WON" ? working.wonValueSatang : null,
        ...(reopened ? { reopenedCount: { increment: 1 } } : {}),
      },
    });
    // WON ⇒ lifecycle ของผู้ติดต่อตามกติกา (rules.lifecycleAfterDealWon) — แถวผู้ติดต่อล็อกไว้แล้ว (บริษัท → ผู้ติดต่อ → ดีล)
    const contact = intoWon ? await advanceLifecycleOnWin(tx, ctx, row.contactId) : null;
    // AUDIT-CLASS X3: แคชบริษัทคำนวณใหม่ใต้ล็อกแถวบริษัท (ใน tx เดียวกับการย้าย) ⇒ ตรงกับความจริงหลัง commit เสมอ
    await companies.recomputeDealCachesInTx(tx, coCtx(ctx), [row.companyId]);
    await emitDeal(tx, ctx, EVT.stageChanged, row.id, hist.id, { dealId: row.id, pipelineId: row.pipelineId, fromStageId: deal.stageId, toStageId: target.id, kind: row.kind });
    if (intoWon) {
      // CRM C1.8 ▸ AUDIT-CLASS X8: payload ของ `crm.deal.won` เป็น id ล้วน (มติผู้คุมงาน C1.5 ข้อ 1 · R-C.8) — ไม่มีชื่อ/เบอร์/อีเมล/ชื่อดีล
      //   ผู้รับ (สะพานสมาชิก `onCrmDealWon`) โหลดทุกอย่างจากฐานด้วย id เอง ◂
      // รีวิว C1.5 S2: ทาง v1 = key ต่อดีล (`crm.deal.won#<dealId>` — ยิงครั้งเดียวต่อดีลตลอดอายุ เหมือนก่อน C1.5) · ทาง v2 = ต่อการเข้า WON (`#<histId>`)
      await emitDeal(tx, ctx, EVT.won, row.id, opts.legacy ? null : hist.id, {
        dealId: row.id,
        contactId: row.contactId,
        companyId: row.companyId,
        partyId: contact?.partyId ?? null,
        valueSatang: row.valueSatang,
        ownerUserId: row.ownerUserId,
      });
    }
    if (intoLost) await emitDeal(tx, ctx, EVT.lost, row.id, hist.id, { dealId: row.id, lostReasonId });
    if (reopened) await emitDeal(tx, ctx, EVT.reopened, row.id, hist.id, { dealId: row.id, fromStageId: deal.stageId, toStageId: target.id });
    // CRM C1.8 ▸ ธงของสะพาน = กิจกรรม AUTO ผ่านผู้เขียนกิจกรรมที่เดียว (`activities.recordSystemActivityInTx` · ไม่ยิง crm.activity.logged) ◂
    const flagNote = opts.flag
      ? await recordSystemActivityInTx(tx, ctx, { type: "NOTE", source: "AUTO", sourceRef: opts.flag.ref, title: opts.flag.title, contactId: row.contactId, companyId: row.companyId, dealId: row.id })
      : null;
    return { row, changed: true, histId: hist.id, from: deal.stageId, reopened, flagNote };
  });
  // CRM C3.3 ▸ คอมมิชชันฐาน WON (หลัง commit · ล้ม = WARN ในตัวเอง ไม่พาการย้ายล้ม): อยู่ที่ WON = onWon · ออกจาก WON = ถอนคืน ◂
  if (out.changed) await (await import("./commissions")).afterDealMoved(identityScope(ctx), { dealId: out.row.id, kind: out.row.kind });
  if (out.changed && "flagNote" in out && out.flagNote) await auditSystemActivity(ctx, out.flagNote, "account.quotation.responded");
  if (out.changed) {
    await audit(ctx, out.reopened ? "crm.deal.reopen" : "crm.deal.move", out.row.id, {
      before: { stageId: out.from },
      after: { stageId: out.row.stageId, kind: out.row.kind, lostReasonId: out.row.lostReasonId, ...(opts.reopenReason ? { reason: opts.reopenReason } : {}) },
    });
  }
  // CRM C3.2 ▸ AUDIT-CLASS X3: เข้าขั้น WON แล้ว → ตรวจโควตา **หลัง tx ของการย้าย commit** (ใน tx ยังไม่มีใครเห็นชัยชนะนี้) ·
  //   `crm.quota.reached` ยิงแบบ insert-or-skip ครั้งเดียวต่อ เจ้าของ+งวด+เกณฑ์ · ล้ม = WARN ไม่ทำให้การย้ายที่สำเร็จแล้วดูเหมือนล้ม
  //   รีวิว N1: at = enteredAt ของแถวประวัติที่เข้า WON (= stageEnteredAt ที่เขียนใน tx เดียวกัน) ไม่ใช่นาฬิกาตอนตรวจ ◂
  if (out.changed && out.row.kind === "WON") await (await import("./quotas")).reachedAfterCommit(identityScope(ctx), { dealId: out.row.id, at: out.row.stageEnteredAt });
  return { deal: toDto(out.row), changed: out.changed, fromStageId: out.from, histId: out.histId, reopened: out.reopened };
}

/** WON → เลื่อน lifecycle ของผู้ติดต่อ (เขียนคอลัมน์ lifecycleStage คอลัมน์เดียว) แล้วคืน partyId ที่ payload (id ล้วน) ของ `crm.deal.won` ใช้ */
async function advanceLifecycleOnWin(tx: Tx, ctx: DealsCtx, contactId: string): Promise<{ partyId: string | null } | null> {
  const c = await tx.crmContact.findFirst({ where: { id: contactId, tenantId: ctx.tenantId }, select: { id: true, lifecycleStage: true, partyId: true } });
  if (!c) return null;
  const next = lifecycleAfterDealWon(c.lifecycleStage);
  if (next !== c.lifecycleStage) await tx.crmContact.updateMany({ where: { id: c.id, tenantId: ctx.tenantId }, data: { lifecycleStage: next } });
  return c;
}

/** §11.3: เปิดดีลที่ปิดแล้ว (WON/LOST) กลับเป็นเปิด — MANAGER+ · ยืนยัน + เหตุผล (AUDIT-CLASS X9) · ขั้นเปิดแรกเมื่อไม่ระบุ */
export async function reopenDeal(ctx: DealsCtx, actor: MemberActor, id: string, opts: DangerOpts & { stageId?: string | null }): Promise<DealDto> {
  const reason = reasonOf(opts, "เปิดดีลใหม่");
  const a = await enter(ctx, actor);
  if (!isManager(a)) throw fail("FORBIDDEN", "การเปิดดีลที่ปิดแล้วทำได้เฉพาะผู้จัดการหรือเจ้าของร้าน — ขอให้ผู้จัดการช่วยดำเนินการ");
  const deal = await loadDeal(ctx, a, id);
  need(a, DEAL_KEY.reopen);
  if (deal.kind === "OPEN") throw fail("VALIDATION", "ดีลนี้ยังเปิดอยู่ ไม่ต้องเปิดใหม่");
  const pipe = await loadPipeline(ctx, deal.pipelineId);
  const want = str(opts?.stageId);
  const stage = want ? pipe.stages.find((s) => s.id === want) : pipe.stages.find((s) => s.kind === "OPEN");
  if (!stage) throw fail(want ? "NOT_FOUND" : "VALIDATION", want ? "ขั้นที่เลือกไม่ได้อยู่ใน pipeline ของดีลนี้" : "pipeline นี้ไม่มีขั้นที่เปิดอยู่ — เพิ่มขั้นก่อน");
  if (stage.kind !== "OPEN") throw fail("VALIDATION", "เปิดดีลใหม่ต้องเลือกขั้นที่ยังเปิดอยู่");
  return (await moveCore(ctx, a, id, { stageId: stage.id }, { reopenReason: reason })).deal;
}

/** R-A: ย้ายดีลข้าม pipeline (MANAGER+) — ไปขั้นเปิดแรกของ pipeline ปลายทาง · บันทึกประวัติขั้น · ดีลที่ปิดแล้วต้องเปิดใหม่ก่อน */
export async function changePipeline(ctx: DealsCtx, actor: MemberActor, id: string, input: { pipelineId: string }): Promise<DealDto> {
  const a = await enter(ctx, actor);
  if (!isManager(a)) throw fail("FORBIDDEN", "การย้ายดีลข้าม pipeline ทำได้เฉพาะผู้จัดการหรือเจ้าของร้าน");
  await loadDeal(ctx, a, id);
  need(a, DEAL_KEY.changePipeline);
  const pipe = await loadPipeline(ctx, input?.pipelineId, prisma, { live: true });
  const first = pipe.stages.find((s) => s.kind === "OPEN");
  if (!first) throw fail("VALIDATION", "pipeline ปลายทางยังไม่มีขั้นที่เปิดอยู่ — เพิ่มขั้นก่อน");
  const out = await withDealLocks(ctx, a, id, {}, async (tx, deal) => {
    if (deal.pipelineId === pipe.id) return { row: deal, from: deal.stageId, fromPipe: deal.pipelineId, changed: false };
    if (deal.kind !== "OPEN") throw fail("VALIDATION", "ดีลที่ปิดแล้วย้าย pipeline ไม่ได้ — เปิดดีลใหม่ก่อน");
    await lockPipelineShared(tx, ctx, pipe.id);
    const firstNow = await tx.crmStage.findFirst({ where: { ...identityScope(ctx), id: first.id, pipelineId: pipe.id, kind: "OPEN" }, select: { id: true } });
    if (!firstNow) throw fail("CONFLICT", "ขั้นของ pipeline ปลายทางเพิ่งถูกแก้ — รีเฟรชหน้าแล้วลองใหม่");
    const open = await tx.crmDealStageHistory.findMany({ where: { dealId: deal.id, leftAt: null } });
    let now = new Date();
    const latest = open.reduce((m, h) => Math.max(m, h.enteredAt.getTime()), 0);
    if (now.getTime() <= latest) now = new Date(latest + 1);
    for (const h of open) {
      await tx.crmDealStageHistory.update({ where: { id: h.id }, data: { leftAt: now, durationSec: Math.max(0, Math.floor((now.getTime() - h.enteredAt.getTime()) / 1000)) } });
    }
    const hist = await tx.crmDealStageHistory.create({ data: { tenantId: ctx.tenantId, dealId: deal.id, fromStageId: deal.stageId, toStageId: first.id, byUserId: actorIdOf(ctx), bySource: "MANUAL", enteredAt: now, note: "ย้าย pipeline" } });
    const row = await tx.crmDeal.update({ where: { id: deal.id }, data: { pipelineId: pipe.id, stageId: first.id, kind: "OPEN", closedAt: null, stageEnteredAt: now, stalledAt: null, lastActivityAt: now } });
    await companies.recomputeDealCachesInTx(tx, coCtx(ctx), [row.companyId]);
    await emitDeal(tx, ctx, EVT.stageChanged, row.id, hist.id, { dealId: row.id, pipelineId: pipe.id, fromPipelineId: deal.pipelineId, fromStageId: deal.stageId, toStageId: first.id, kind: row.kind });
    return { row, from: deal.stageId, fromPipe: deal.pipelineId, changed: true };
  });
  if (out.changed) await audit(ctx, "crm.deal.change_pipeline", out.row.id, { before: { pipelineId: out.fromPipe, stageId: out.from }, after: { pipelineId: out.row.pipelineId, stageId: out.row.stageId } });
  return toDto(out.row);
}

// ═════════════════════════ แก้ฟิลด์ทีละเรื่อง ═════════════════════════

/** เขียนคอลัมน์ของดีล 1 ใบ + event `crm.deal.updated` (changedKeys) ใน tx เดียว — ค่าไม่เปลี่ยน = ไม่ยิง */
async function simpleUpdate(
  ctx: DealsCtx,
  who: Who,
  id: string,
  compute: (deal: CrmDeal) => { data: Prisma.CrmDealUpdateInput; keys: string[] },
  opts: { event?: "updated" | "reassigned"; engineValues?: Record<string, unknown>; action: string; guard?: (tx: Tx, deal: CrmDeal) => Promise<void> } = { action: "crm.deal.update" },
): Promise<DealDto> {
  const engineValues = opts.engineValues ?? {};
  const hasCustom = Object.keys(engineValues).length > 0;
  const out = await withDealLocks(ctx, who, id, { engine: hasCustom }, async (tx, deal) => {
    if (opts.guard) await opts.guard(tx, deal);
    const { data, keys } = compute(deal);
    let row = deal;
    if (Object.keys(data).length > 0) row = await tx.crmDeal.update({ where: { id: deal.id }, data });
    const changed = [...keys];
    if (hasCustom) {
      const r = await (await engine()).setFieldValues(fctx(ctx, who), deal.id, engineValues, { via: "STAFF", byUserId: actorIdOf(ctx) }, tx);
      changed.push(...r.changed.map((k) => `f.${k}`));
    }
    if (changed.length > 0) {
      if (opts.event === "reassigned") {
        await emitDeal(tx, ctx, EVT.reassigned, deal.id, newSeq(), { dealId: deal.id, ownerUserId: row.ownerUserId, previousOwnerUserId: deal.ownerUserId });
      } else {
        await emitDeal(tx, ctx, EVT.updated, deal.id, newSeq(), { dealId: deal.id, changedKeys: changed });
      }
    }
    return { row, before: deal, changed };
  });
  if (out.changed.length > 0) {
    const pick = (r: CrmDeal) => Object.fromEntries(out.changed.filter((k) => !k.startsWith("f.")).map((k) => [k, (r as unknown as Record<string, unknown>)[k] ?? null]));
    await audit(ctx, opts.action, out.row.id, { before: jsonSafe(pick(out.before)), after: { ...jsonSafe(pick(out.row)), changedKeys: out.changed } });
  }
  return toDto(out.row);
}

function jsonSafe(o: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === "bigint" ? v.toString() : v instanceof Date ? v.toISOString() : v]));
}

// CRM C1.7 ▸ โอนดีล + ข้ามทีม (พิมพ์เขียว §6.2 · §6.3 · R-C.10 · มติผู้คุมงาน C1.7 ข้อ 7)
/**
 * โอนผู้ดูแล (ผู้ใช้ของร้านนี้เท่านั้น) — event `crm.deal.reassigned` + AuditLog `crm.deal.reassign` ใน tx เดียวกับการเขียน
 * ข้ามทีม = ดีลมีทีมอยู่แล้ว และ "ทีมปลายทาง" (teamId ที่ส่งมา · ไม่ส่ง = ทีมของผู้ดูแลคนใหม่ ถ้าเขาอยู่ทีมเดิมของดีลถือว่าไม่ข้าม)
 *   ต่างจากทีมของดีล ⇒ ต้องมีคีย์ `crm.deal.reassign` (ไม่มี = FORBIDDEN ข้อความไทย แถวไม่เปลี่ยน)
 * เพดานต่อวัน `crm._maxReassignPerDay` (ต่อผู้ทำ ต่อวันไทย · ไม่ตั้ง = ไม่จำกัด · OWNER ไม่มีเพดาน):
 *   ครบเพดานแล้ว ⇒ ยื่นสายอนุมัติ `crm.reassign` (entityId `<dealId>:<seq>`) — มีสาย = โยน APPROVAL_REQUIRED (+approvalRequestId)
 *   และดีลไม่เปลี่ยน · ไม่มีสาย = โอนเลย (ผลของการอนุมัติเป็นของใบ C3.2 — approval-effects)
 * AUDIT-CLASS X3: ตัวนับรายวันแม่นแม้ยิงพร้อมกันหลายโพรเซส — advisory lock ต่อ (ร้าน · ผู้ทำ · วันไทย) แล้ว "นับแถว audit
 *   ของการโอนข้ามทีมที่สำเร็จวันนี้ + เขียนดีล + เขียนแถว audit" ใน tx เดียว (ไม่อ่าน→คิดในแอป→เขียนข้าม tx)
 * teamId ที่ส่งมา = ดีลย้ายไปทีมนั้นด้วย (ต้องเป็นทีมของร้านนี้ที่ยังไม่เก็บถาวร) · ไม่ส่ง + ข้ามทีม = ดีลย้ายไปทีมของผู้ดูแลคนใหม่
 *   (อยู่ทีมเดียว = ทีมนั้น · ไม่อยู่ทีมไหน = ดีลไม่มีทีม · หลายทีม = VALIDATION ให้เลือกทีม พร้อมรายชื่อทีม) — รีวิว C1.7 ข้อ 7
 */
export async function reassignDeal(ctx: DealsCtx, actor: MemberActor, id: string, input: { ownerUserId: string | null; teamId?: string | null }, opts: { reusePending?: boolean } = {}): Promise<DealDto> {
  const a = await enter(ctx, actor);
  const pre = await loadDeal(ctx, a, id);
  need(a, DEAL_KEY.reassign);
  const owner = str(input?.ownerUserId);
  if (owner) await assertMembers(ctx, [owner]);
  const teamIn = str(input?.teamId);
  if (teamIn && !(await prisma.team.findFirst({ where: { id: teamIn, tenantId: ctx.tenantId, archivedAt: null }, select: { id: true } }))) {
    throw fail("NOT_FOUND", "ไม่พบทีมปลายทางในร้านนี้ — เลือกทีมจากรายการ");
  }
  const ownerTeams = owner
    ? (await prisma.teamMember.findMany({ where: { tenantId: ctx.tenantId, userId: owner, team: { archivedAt: null } }, select: { teamId: true }, orderBy: { joinedAt: "asc" } })).map((t) => t.teamId)
    : [];
  const crossOf = (dealTeam: string | null): boolean => {
    if (!dealTeam) return false;
    if (teamIn) return teamIn !== dealTeam;
    if (!owner) return false;
    return !ownerTeams.includes(dealTeam);
  };
  /** ทีมปลายทางของการโอนข้ามทีม (undefined = ไม่เปลี่ยนทีม) — ผู้ดูแลใหม่อยู่หลายทีมและไม่ได้เลือก = ถามกลับ */
  const ambiguousMsg = async () => {
    const names = (await prisma.team.findMany({ where: { id: { in: ownerTeams }, tenantId: ctx.tenantId }, select: { name: true }, orderBy: { name: "asc" } })).map((t) => t.name);
    return `ผู้ดูแลคนใหม่อยู่หลายทีม (${names.join(" · ")}) — เลือกทีมที่จะย้ายดีลไปก่อน แล้วลองอีกครั้ง`;
  };
  const targetTeamOf = (dealTeam: string | null): string | null | undefined | "AMBIGUOUS" => {
    if (teamIn) return teamIn;
    if (!crossOf(dealTeam)) return undefined;
    if (ownerTeams.length === 0) return null;
    return ownerTeams.length === 1 ? ownerTeams[0]! : "AMBIGUOUS";
  };
  if (crossOf(pre.teamId)) need(a, "crm.deal.reassign");
  if (targetTeamOf(pre.teamId) === "AMBIGUOUS") throw fail("VALIDATION", await ambiguousMsg());
  const cap = await crmCapFor(ctx.tenantId, a, "crm._maxReassignPerDay"); // CRM C3.8 รีวิว S2 ▸ คีย์ = เพดานปัจจุบันของผู้สร้างคีย์ ◂
  const actorId = actorIdOf(ctx) ?? a.userId;
  const dayStart = thaiDayUtc(new Date())!;
  const dayFrom = new Date(dayStart.getTime() - 7 * 3_600_000); // 00:00 เวลาไทย = 17:00 UTC ของวันก่อน
  const apply = async (enforceCap: boolean) =>
    withDealLocks(ctx, a, id, {}, async (tx, deal) => {
      const cross = crossOf(deal.teamId);
      if (cross && !crmCan(a, "crm.deal.reassign")) throw fail("FORBIDDEN", crmForbiddenMessage("crm.deal.reassign"));
      if (cross && enforceCap && cap !== undefined) {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`crm:reassign-cap:${ctx.tenantId}:${actorId}:${dayKey(dayStart)}`}, 0))`;
        const used = await tx.auditLog.count({
          where: { tenantId: ctx.tenantId, actorId, action: "crm.deal.reassign", createdAt: { gte: dayFrom }, after: { path: ["crossTeam"], equals: true } },
        });
        if (used >= Math.max(0, Math.floor(cap))) return { over: true as const };
      }
      const data: Prisma.CrmDealUpdateInput = {};
      if (deal.ownerUserId !== owner) data.ownerUserId = owner;
      const target = targetTeamOf(deal.teamId);
      if (target === "AMBIGUOUS") throw fail("VALIDATION", "ผู้ดูแลคนใหม่อยู่หลายทีม — เลือกทีมที่จะย้ายดีลไปก่อน แล้วลองอีกครั้ง");
      if (target !== undefined && deal.teamId !== target) data.teamId = target;
      if (Object.keys(data).length === 0) return { over: false as const, row: deal, changed: false };
      const row = await tx.crmDeal.update({ where: { id: deal.id }, data });
      await emitDeal(tx, ctx, EVT.reassigned, deal.id, newSeq(), { dealId: deal.id, ownerUserId: row.ownerUserId, previousOwnerUserId: deal.ownerUserId, teamId: row.teamId, previousTeamId: deal.teamId });
      // AUDIT-CLASS X9: แถว audit อยู่ใน tx เดียวกับการเขียน — เป็นทั้งหลักฐานและ "ตัวนับ" ของเพดานรายวัน (crossTeam)
      await tx.auditLog.create({
        data: {
          tenantId: ctx.tenantId,
          actorType: ctx.actorUserId ? "USER" : "SYSTEM",
          actorId,
          action: "crm.deal.reassign",
          targetType: "CrmDeal",
          targetId: deal.id,
          before: { ownerUserId: deal.ownerUserId, teamId: deal.teamId },
          after: { ownerUserId: row.ownerUserId, teamId: row.teamId, crossTeam: cross },
        },
      });
      return { over: false as const, row, changed: true };
    });
  const first = await apply(true);
  if (!first.over) return toDto(first.row);
  // เกินเพดานของวันนี้ ⇒ สายอนุมัติ `crm.reassign` (R-C.10) — คำขอใหม่ต่อการยื่น · ดีลยังไม่เปลี่ยน
  const request = { entityType: "crm.reassign", entityId: `${pre.id}:${newSeq()}`, systemId: ctx.systemId, requestedById: a.userId };
  const sub = opts.reusePending
    ? await askReassignOnce(ctx, pre.id, { ownerUserId: owner, teamId: teamIn ?? null }, request)
    : await (await approvalFacade()).submitForApproval({ tenantId: ctx.tenantId }, request);
  if ("requestId" in sub) {
    if ("reused" in sub && sub.reused) throw fail("APPROVAL_REQUIRED", "เคยส่งคำขออนุมัติโอนดีลนี้ให้คนเดียวกันไว้แล้วและยังรอตัดสิน ครั้งนี้จึงไม่ได้ส่งใหม่", { approvalRequestId: sub.requestId });
    if (!opts.reusePending) await audit(ctx, "crm.deal.reassign.pending", pre.id, { after: { approvalRequestId: sub.requestId, ownerUserId: owner, teamId: teamIn ?? null } });
    throw fail("APPROVAL_REQUIRED", "โอนดีลข้ามทีมวันนี้ครบจำนวนที่ทำได้เองแล้ว ระบบส่งคำขออนุมัติให้ผู้จัดการแล้ว — ดีลจะย้ายเมื่อได้รับอนุมัติ", { approvalRequestId: sub.requestId });
  }
  const second = await apply(false);
  if (second.over) throw fail("CONFLICT", RACE_MSG);
  return toDto(second.row);
}
// ◂ CRM C1.7

const REASSIGN_PENDING = "crm.deal.reassign.pending";
/**
 * native C2b ▸ ยื่นคำขอโอนครั้งเดียวต่อ (ผู้ขอ · ดีล · ผู้รับ · ทีม): ใบเดิมของคนเดียวกันยังรอตัดสิน = คืนใบเดิม · ไม่มี = ยื่น + เขียนแถวบันทึกที่จำผู้รับไว้ **ใน tx เดียว**
 *   ใต้ล็อกต่อดีล ⇒ ล้มหลังยื่น = ไม่มีคำขอค้างที่หาไม่เจอ · ยิงพร้อมกัน = ใบเดียว · ใบที่ถูกปฏิเสธ/ยกเลิก/อนุมัติแล้วไม่ถูกใช้ซ้ำ ◂
 */
async function askReassignOnce(ctx: DealsCtx, dealId: string, to: { ownerUserId: string | null; teamId: string | null }, request: { entityType: string; entityId: string; systemId: string; requestedById: string }): Promise<{ autoApproved: true } | { requestId: string; reused: boolean }> {
  const { submitForApproval } = await approvalFacade();
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`crm:reassign-ask:${ctx.tenantId}:${dealId}`}, 0))`;
    const asked = await tx.auditLog.findMany({ where: { tenantId: ctx.tenantId, action: REASSIGN_PENDING, targetId: dealId }, orderBy: { createdAt: "desc" }, take: 50, select: { after: true } });
    const ids = asked.flatMap(({ after: x }) => (isObj(x) && (x.ownerUserId ?? null) === to.ownerUserId && (x.teamId ?? null) === to.teamId && typeof x.approvalRequestId === "string" ? [x.approvalRequestId] : []));
    const open = ids.length ? await tx.approvalRequest.findFirst({ where: { id: { in: ids }, tenantId: ctx.tenantId, entityType: request.entityType, requestedById: request.requestedById, status: "PENDING" }, orderBy: { createdAt: "desc" }, select: { id: true } }) : null;
    if (open) return { requestId: open.id, reused: true };
    const sub = await submitForApproval({ tenantId: ctx.tenantId }, request, { tx });
    if (!("requestId" in sub)) return sub;
    await tx.auditLog.create({ data: { tenantId: ctx.tenantId, actorId: actorIdOf(ctx), actorType: ctx.actorUserId ? "USER" : "SYSTEM", action: REASSIGN_PENDING, targetType: "CrmDeal", targetId: dealId, after: { approvalRequestId: sub.requestId, ...to } } });
    return { requestId: sub.requestId, reused: false };
  }, TX_OPTS);
}

export type DealApproval = { requestId: string; kind: "DISCOUNT" | "REASSIGN"; status: "PENDING" | "REJECTED" | "APPROVED" | "CANCELLED"; requestedAt: string; byUserId: string | null; byName: string | null; toOwnerUserId: string | null; ownerName: string | null };
/**
 * native C2b ▸ คำขออนุมัติที่ยังเกี่ยวกับสภาพปัจจุบันของดีล (R2):
 *   ส่วนลด — ดีลพักรายการไว้ (`pendingApprovalRequestId`) = ใบนั้นใบเดียว**ทุกสถานะ** (ผู้ยื่นถอนเอง = CANCELLED ทั้งที่รายการยังพักอยู่ ·
 *     APPROVED/REJECTED ชั่วครู่ก่อนคิวส่งผล) · ไม่ได้พัก = ใบล่าสุดที่ไม่ผ่าน จนกว่าจะตั้งรายการสำเร็จหลังยื่นใบนั้น
 *   โอน — แต่ละใบตัดสินเอง ใบของคนอื่นไม่บังกัน: รอ = ทุกใบ · อนุมัติแล้ว = ทุกใบที่ดีลยังไม่ย้าย · ไม่ผ่าน = เฉพาะใบล่าสุดของผู้ขอคนนั้น ·
 *     สองสถานะหลังหายเมื่อมีการโอนหลัง**ตัดสิน** (โอนระหว่างรอไม่นับ — ผู้ขอยังไม่รู้ผล) · ถอนแล้ว = ไม่นับ ·
 *     อนุมัติแล้วแต่ทำตามไม่ได้แล้ว (ดีลปิด · ผู้รับไม่ใช่คนของร้านที่รับคำเชิญแล้ว) = ไม่แสดง
 *   ชื่อคน = `shownName` ทุกผู้เรียก (รวมคีย์ API) — ไม่มีอีเมลพนักงาน
 *   ไม่มีรายการ/ตัวเลขของคำขอส่วนลด (หน้าเว็บบอกแค่ว่ามี) · ดีลที่มองไม่เห็น = NOT_FOUND
 *   อ่าน ApprovalRequest ก่อน — ดีลที่ไม่มีคำขอ (กรณีปกติ) ไม่แตะ AuditLog ซึ่งไม่มีดัชนี targetId ◂
 */
export async function dealApprovals(ctx: DealsCtx, actor: MemberActor, id: string): Promise<DealApproval[]> {
  const a = await enter(ctx, actor);
  const deal = await loadDeal(ctx, a, id);
  const held = deal.pendingApprovalRequestId;
  const ofDeal = { tenantId: ctx.tenantId, entityId: { startsWith: `${deal.id}:` } };
  const pick = { orderBy: { createdAt: "desc" as const }, select: { id: true, status: true, createdAt: true, decidedAt: true, requestedById: true } };
  const [discounts, moves] = await Promise.all([
    prisma.approvalRequest.findMany({ where: { ...ofDeal, entityType: "crm.discount", ...(held ? { id: held } : { status: { not: "CANCELLED" } }) }, ...pick, take: 1 }),
    prisma.approvalRequest.findMany({ where: { ...ofDeal, entityType: "crm.reassign", status: { not: "CANCELLED" } }, ...pick, take: 100 }),
  ]);
  const maybe = [
    ...discounts.filter((r) => held || r.status === "REJECTED").map((r) => ({ ...r, kind: "DISCOUNT" as const })),
    ...moves.filter((r) => r.status !== "REJECTED" || moves.find((x) => x.requestedById === r.requestedById) === r).map((r) => ({ ...r, kind: "REASSIGN" as const })),
  ];
  if (maybe.length === 0) return [];
  // แถวบันทึกเขียนพร้อม/หลังคำขอเสมอ (เผื่อนาฬิกาต่างเครื่อง 1 นาที) ⇒ อ่านเฉพาะช่วงหลังใบเก่าสุดที่จะแสดง
  const about = { tenantId: ctx.tenantId, targetId: deal.id, createdAt: { gte: new Date(Math.min(...maybe.map((r) => r.createdAt.getTime())) - 60_000) } };
  const [notes, done, home] = await Promise.all([
    prisma.auditLog.findMany({ where: { ...about, action: { in: [REASSIGN_PENDING, "crm.deal.lines.pending"] } }, orderBy: { createdAt: "desc" }, take: 200, select: { actorId: true, after: true, createdAt: true } }),
    prisma.auditLog.groupBy({ by: ["action"], where: { ...about, action: { in: ["crm.deal.lines.set", "crm.deal.reassign"] } }, _max: { createdAt: true } }),
    // ผู้ดูแลปัจจุบันอยู่ทีมของดีลไหม — ไม่อยู่ = คำขอโอนให้เขาคือ "ดึงดีลตามทีม" ซึ่งยังไม่เกิด
    deal.teamId && deal.ownerUserId ? prisma.teamMember.findFirst({ where: { tenantId: ctx.tenantId, teamId: deal.teamId, userId: deal.ownerUserId, team: { archivedAt: null } }, select: { teamId: true } }) : true,
  ]);
  const noteOf = new Map(notes.flatMap((n) => (isObj(n.after) && typeof n.after.approvalRequestId === "string" ? [[n.after.approvalRequestId, { actorId: n.actorId, createdAt: n.createdAt, to: str(n.after.ownerUserId), team: str(n.after.teamId) }] as const] : [])));
  const lastDone = (action: string) => done.find((d) => d.action === action)?._max.createdAt?.getTime() ?? 0;
  const [linesSet, moved] = [lastDone("crm.deal.lines.set"), lastDone("crm.deal.reassign")];
  const told = new Set<string>();
  const relevant = maybe.flatMap((r) => {
    const n = noteOf.get(r.id);
    const row = { requestId: r.id, kind: r.kind, status: r.status, actorId: n ? n.actorId : r.requestedById, createdAt: n?.createdAt ?? r.createdAt, to: null as string | null };
    if (r.kind === "DISCOUNT") return held || linesSet <= r.createdAt.getTime() ? [row] : [];
    if (!n) return []; // ไม่รู้ว่าขอโอนให้ใคร — ไม่เดา
    if (deal.ownerUserId === n.to && (n.team ? deal.teamId === n.team : home)) return []; // ดีลอยู่กับผู้รับแล้ว
    if (r.status !== "PENDING" && moved > (r.decidedAt ?? r.createdAt).getTime()) return [];
    if (r.status === "APPROVED") {
      const same = JSON.stringify([r.requestedById, n.to, n.team]);
      if (deal.kind !== "OPEN" || told.has(same)) return [];
      told.add(same);
    }
    return [{ ...row, to: n.to }];
  });
  /** ผู้รับของใบที่อนุมัติแล้วรอโอน (null = ใบนี้ไม่ต้องดูผู้รับ) — ค้นสมาชิกเฉพาะเมื่อมีใบแบบนี้ */
  const takerOf = (r: (typeof relevant)[number]) => (r.status === "APPROVED" ? r.to : null);
  const takers = relevant.flatMap((r) => takerOf(r) ?? []);
  const active = new Set(takers.length ? (await prisma.membership.findMany({ where: { tenantId: ctx.tenantId, userId: { in: takers }, acceptedAt: { not: null } }, select: { userId: true } })).map((m) => m.userId) : []);
  const shown = relevant.filter((r) => { const to = takerOf(r); return to === null || active.has(to); });
  shown.sort((x, y) => y.createdAt.getTime() - x.createdAt.getTime());
  const people = await userNames(ctx, shown.flatMap((r) => [r.actorId, r.to]));
  const nameOf = (id: string | null) => (id && people.has(id) ? shownName(people.get(id)) : null);
  return shown.map((r) => ({ requestId: r.requestId, kind: r.kind, status: r.status, requestedAt: r.createdAt.toISOString(), byUserId: r.actorId, byName: nameOf(r.actorId), toOwnerUserId: r.to, ownerName: nameOf(r.to) }));
}

/** หมวดพยากรณ์ (PIPELINE · BEST_CASE · COMMIT · OMITTED) */
export async function setForecastCategory(ctx: DealsCtx, actor: MemberActor, id: string, category: string): Promise<DealDto> {
  const a = await enter(ctx, actor);
  await loadDeal(ctx, a, id);
  need(a, DEAL_KEY.forecast);
  const cat = cleanCategory(category);
  return simpleUpdate(ctx, a, id, (d) => (d.forecastCategory === cat ? { data: {}, keys: [] } : { data: { forecastCategory: cat }, keys: ["forecastCategory"] }));
}

/** ขั้นถัดไป (ข้อความ ≤ DEAL_NOTE_MAX · ว่าง = ล้าง) */
export async function setNextStep(ctx: DealsCtx, actor: MemberActor, id: string, text: string | null): Promise<DealDto> {
  const a = await enter(ctx, actor);
  await loadDeal(ctx, a, id);
  need(a, DEAL_KEY.edit);
  const v = cleanNote(text, "ขั้นถัดไป");
  return simpleUpdate(ctx, a, id, (d) => (d.nextStep === v ? { data: {}, keys: [] } : { data: { nextStep: v }, keys: ["nextStep"] }));
}

/** ผู้ร่วมดูแล (ผู้ใช้ของร้านนี้ · ≤ DEAL_COLLABORATORS_MAX) */
export async function setCollaborators(ctx: DealsCtx, actor: MemberActor, id: string, userIds: string[]): Promise<DealDto> {
  const a = await enter(ctx, actor);
  await loadDeal(ctx, a, id);
  need(a, "crm.deal.update");
  if (!Array.isArray(userIds)) throw fail("VALIDATION", "รายชื่อผู้ร่วมดูแลอ่านไม่ออก");
  const ids = [...new Set(userIds.filter((x) => typeof x === "string" && x))];
  if (ids.length > DEAL_COLLABORATORS_MAX) throw fail("VALIDATION", `ผู้ร่วมดูแลได้ไม่เกิน ${DEAL_COLLABORATORS_MAX} คน`);
  await assertMembers(ctx, ids, prisma, "ผู้ร่วมดูแล");
  return simpleUpdate(ctx, a, id, (d) => ([...d.collaboratorUserIds].sort().join("|") === [...ids].sort().join("|") ? { data: {}, keys: [] } : { data: { collaboratorUserIds: ids }, keys: ["collaboratorUserIds"] }));
}

/** แก้ฟิลด์ระบบที่ไม่มีกติกาเฉพาะ + ฟิลด์กำหนดเอง — มูลค่ากรอกมือได้เฉพาะดีลที่ไม่มีรายการสินค้า (§11.3) */
export async function updateDeal(ctx: DealsCtx, actor: MemberActor, id: string, input: UpdateDealInput): Promise<DealDto> {
  const a = await enter(ctx, actor);
  const pre = await loadDeal(ctx, a, id);
  need(a, DEAL_KEY.edit);
  const fields = isObj(input?.fields) ? { ...input.fields } : {};
  const merged: UpdateDealInput = { ...input };
  // ฟิลด์ระบบที่ส่งมาใน `fields` → เส้นทางของไฟล์นี้ (ตัวตรวจเดียวกัน · วันไทย) · key ที่ engine ปฏิเสธ (governed) ถูก engine ปฏิเสธเอง
  for (const k of ["title", "expectedCloseAt", "probabilityOverride"] as const) {
    if (k in fields) {
      (merged as Record<string, unknown>)[k] = fields[k];
      delete fields[k];
    }
  }
  const data: Prisma.CrmDealUpdateInput = {};
  if (merged.title !== undefined) data.title = cleanTitle(merged.title);
  if (merged.expectedCloseAt !== undefined) data.expectedCloseAt = cleanClose(merged.expectedCloseAt);
  if (merged.probabilityOverride !== undefined) data.probabilityOverride = cleanProbability(merged.probabilityOverride);
  if (merged.tags !== undefined) data.tags = cleanTags(merged.tags);
  let wantValue: number | undefined;
  if (merged.valueSatang !== undefined && merged.valueSatang !== null) {
    wantValue = cleanValue(merged.valueSatang);
    if (pre.kind !== "OPEN") throw fail("VALIDATION", CLOSED_MSG);
  }
  return simpleUpdate(
    ctx,
    a,
    id,
    (d) => {
      const out: Prisma.CrmDealUpdateInput = { ...data };
      if (wantValue !== undefined) {
        if (d.kind !== "OPEN") throw fail("VALIDATION", CLOSED_MSG);
        out.valueSatang = wantValue;
      }
      const keys = Object.keys(out).filter((k) => {
        const cur = (d as unknown as Record<string, unknown>)[k];
        const nv = (out as Record<string, unknown>)[k];
        if (cur instanceof Date || nv instanceof Date) return (cur instanceof Date ? cur.getTime() : null) !== (nv instanceof Date ? nv.getTime() : null);
        if (Array.isArray(cur) && Array.isArray(nv)) return cur.join("") !== nv.join("");
        return cur !== nv;
      });
      return { data: Object.fromEntries(keys.map((k) => [k, (out as Record<string, unknown>)[k]])) as Prisma.CrmDealUpdateInput, keys };
    },
    {
      engineValues: fields,
      action: "crm.deal.update",
      // §11.3: มีรายการสินค้า ⇒ มูลค่ามาจากรายการเท่านั้น (แก้มือไม่ได้) — ตรวจใต้ล็อกแถวดีล (setLines ถือล็อกเดียวกัน)
      guard: async (tx, d) => {
        if (wantValue === undefined) return;
        if ((await tx.crmDealLine.count({ where: { dealId: d.id } })) > 0) {
          throw fail("VALIDATION", "ดีลนี้มีรายการสินค้าแล้ว มูลค่าจึงคิดจากรายการอัตโนมัติ — แก้ที่รายการสินค้าแทน");
        }
      },
    },
  );
}

// ═════════════════════════ รายการสินค้า + ส่วนลด (→ สายอนุมัติ crm.discount) ═════════════════════════

/** CRM C5.4-C ▸ L2-m3: เพดานของ `ApprovalRequest.amountSatang` (คอลัมน์ Int · 2³¹−1 สตางค์ ≈ ฿21.47 ล้าน) ◂ */
const APPROVAL_AMOUNT_MAX = 2_147_483_647;

type LineRevRow = { productId: string | null; name: string; qty: { toString(): string }; unitPriceSatang: number; discountBp: number; vatRateBp: number | null; note: string | null };
/** native C2b ▸ ลายนิ้วมือของสิ่งที่การตั้งรายการจะเขียนทับ (รายการตามลำดับ · ส่วนลดท้ายดีล · มูลค่า · คำขอส่วนลดที่ค้าง) — แก้ชื่อ/ย้ายขั้นไม่เปลี่ยน ◂ */
function linesRevOf(deal: Pick<CrmDeal, "discountBp" | "valueSatang" | "pendingApprovalRequestId">, rows: readonly LineRevRow[]): string {
  const lines = rows.map((l) => [l.productId, l.name, l.qty.toString(), l.unitPriceSatang, l.discountBp, l.vatRateBp, l.note]);
  return createHash("sha256").update(JSON.stringify([deal.discountBp, deal.valueSatang, deal.pendingApprovalRequestId, lines])).digest("hex").slice(0, 24);
}
async function assertLinesAsSeen(db: Db, deal: CrmDeal, expected: string | null | undefined): Promise<void> {
  if (!expected) return;
  const current = linesRevOf(deal, await db.crmDealLine.findMany({ where: { dealId: deal.id }, orderBy: [{ sortOrder: "asc" }, { id: "asc" }] }));
  if (current !== expected) throw fail("CONFLICT", "มีคนแก้รายการสินค้า ส่วนลด หรือยื่นขออนุมัติของดีลนี้หลังจากที่คุณเปิดดู ระบบจึงยังไม่บันทึก — ดูรายการล่าสุดแล้วแก้อีกครั้ง", { current });
}

/**
 * แทนที่รายการสินค้าทั้งชุด — มูลค่า = Σ ยอดบรรทัด − ส่วนลดท้ายดีล (สุทธิ ก่อน VAT)
 * AUDIT-CLASS X3: แทนที่ทั้งชุดใน tx เดียวใต้ล็อกแถวดีล ⇒ ยิงพร้อมกันได้ชุดใดชุดหนึ่งเสมอ ไม่มีวันปนกัน (แถว + มูลค่า + ส่วนลดมาจากชุดเดียวกัน)
 * ส่วนลดบรรทัดใด/ท้ายดีล > เพดานของผู้ทำ (`crm._maxDealDiscountBp` ?? 1000) ⇒ ยื่นสายอนุมัติ `crm.discount` (คำขอใหม่ทุกครั้งที่ยื่น —
 *   entityId = `<dealId>:<รหัสการยื่น>`) · มีสายอนุมัติ ⇒ พักไว้ที่ pendingLines (รายการ/มูลค่าเดิมไม่ถูกแตะ) · ไม่มีสาย = ใช้ทันที
 */
export async function setLines(ctx: DealsCtx, actor: MemberActor, dealId: string, input: SetLinesInput, opts: { expected?: string | null } = {}): Promise<SetLinesResult> {
  const a = await enter(ctx, actor);
  try {
    // AUDIT-CLASS X6: ตัวตรวจเดียวกับหน้าจอ (deals-shared.checkDealLines) — จำนวน/ราคา/ส่วนลด/ชื่อ/จำนวนบรรทัด/เพดานมูลค่า
    const pre = await loadDeal(ctx, a, dealId);
    need(a, DEAL_KEY.lines);
    const c = await checkLinesOrThrow(ctx, input?.lines, input?.discountBp ?? 0);
    if (pre.kind !== "OPEN") throw fail("VALIDATION", CLOSED_MSG);
    await assertLinesAsSeen(prisma, pre, opts.expected); // ก่อนยื่นคำขอใด ๆ · ตรวจซ้ำใต้ล็อกแถวดีล (native C2b)
    const cap = discountCapOf(a);
    const over = c.dealDiscountBp > cap || c.lines.some((l) => l.discountBp > cap);
    if (over) {
      const submission = newSeq();
      const gross = c.lines.reduce((s, l) => s + lineGrossSatang(l), 0);
      // CRM C5.4-C ▸ L2-m3: ส่วนลดรวมเกิน Int ของ ApprovalRequest.amountSatang ได้ (200 บรรทัด × ≤ 2e9 ก่อนลด) ⇒ ตัดที่เพดาน Int
      //   (เกณฑ์ของสายอนุมัติเป็น Int ⇒ ตัดสินเหมือนยอดจริงทุกกรณี) + ธง `approvalAmountCapped` + ยอดจริงในแถว audit ด้านล่าง ◂
      const discountSatang = Math.max(0, gross - c.valueSatang);
      const approvalAmountCapped = discountSatang > APPROVAL_AMOUNT_MAX;
      const sub = await (await approvalFacade()).submitForApproval(
        { tenantId: ctx.tenantId },
        { entityType: "crm.discount", entityId: `${pre.id}:${submission}`, systemId: ctx.systemId, amountSatang: Math.min(APPROVAL_AMOUNT_MAX, discountSatang), requestedById: a.userId },
      );
      if ("requestId" in sub) {
        const requestId = sub.requestId;
        const row = await withDealLocks(ctx, a, dealId, {}, async (tx, deal) => {
          if (deal.kind !== "OPEN") throw fail("VALIDATION", CLOSED_MSG);
          await assertLinesAsSeen(tx, deal, opts.expected);
          const r = await tx.crmDeal.update({
            where: { id: deal.id },
            data: { pendingLines: { lines: c.lines, discountBp: c.dealDiscountBp } as unknown as Prisma.InputJsonValue, pendingApprovalRequestId: requestId },
          });
          await emitDeal(tx, ctx, EVT.updated, deal.id, submission, { dealId: deal.id, changedKeys: ["pendingLines"], approvalRequestId: requestId });
          return r;
        }).catch(async (e: unknown) => {
          // native C2b ▸ คนอื่นแก้แทรกหลังยื่น: ไม่มีอะไรถูกพักไว้ ⇒ ถอนคำขอที่เพิ่งยื่น ◂
          if (e instanceof DealsError && e.current) await (await approvalFacade()).cancelRequest({ tenantId: ctx.tenantId }, requestId);
          throw e;
        });
        await audit(ctx, "crm.deal.lines.pending", row.id, { after: { approvalRequestId: requestId, lines: c.lines.length, valueSatang: c.valueSatang, discountBp: c.dealDiscountBp, discountSatang, ...(approvalAmountCapped ? { approvalAmountCapped: true } : {}) } });
        return { status: "APPROVAL_REQUIRED", approvalRequestId: requestId, deal: toDto(row) };
      }
    }
    const row = await withDealLocks(ctx, a, dealId, {}, async (tx, deal) => {
      if (deal.kind !== "OPEN") throw fail("VALIDATION", CLOSED_MSG);
      await assertLinesAsSeen(tx, deal, opts.expected);
      return applyLinesInTx(tx, ctx, deal, c.lines, c.dealDiscountBp, c.valueSatang, newSeq());
    });
    await audit(ctx, "crm.deal.lines.set", row.id, { after: { lines: c.lines.length, valueSatang: row.valueSatang, discountBp: row.discountBp } });
    return { status: "APPLIED", deal: toDto(row) };
  } catch (e) {
    throw mapError(e);
  }
}

/** ชื่อเดิมตามพิมพ์เขียว §5.4 (`lines.set`) */
export const lines = { set: setLines };

async function applyLinesInTx(tx: Tx, ctx: DealsCtx, deal: CrmDeal, ls: NormalizedDealLine[], dealBp: number, valueSatang: number, seq: string): Promise<CrmDeal> {
  await tx.crmDealLine.deleteMany({ where: { dealId: deal.id } });
  if (ls.length > 0) await tx.crmDealLine.createMany({ data: ls.map((l, i) => lineRow(ctx, deal.id, l, i)) });
  const row = await tx.crmDeal.update({
    where: { id: deal.id },
    data: { valueSatang, discountBp: dealBp, pendingLines: Prisma.DbNull, pendingApprovalRequestId: null, lastActivityAt: new Date() },
  });
  await emitDeal(tx, ctx, EVT.updated, deal.id, seq, { dealId: deal.id, changedKeys: ["lines", "valueSatang", "discountBp"] });
  return row;
}

/**
 * ผลของสายอนุมัติ `crm.discount` (เรียกจาก `src/lib/approval-effects.ts` ผ่าน crm facade)
 * AUDIT-CLASS X4: idempotent — ทำเฉพาะเมื่อดีลยังรอ "คำขอใบนี้" อยู่ (pendingApprovalRequestId ตรง) ใต้ล็อกแถว ·
 *   อนุมัติ = ใช้รายการที่พักไว้ครั้งเดียว · ปฏิเสธ = ล้างของที่พักไว้ (รายการ/มูลค่าเดิมคงอยู่) · ส่งซ้ำ/พร้อมกัน = ไม่มีผลเพิ่ม
 */
export async function applyDiscountDecision(input: { tenantId: string; requestId: string; entityId: string; approved: boolean }): Promise<void> {
  const dealId = String(input?.entityId ?? "").split(":")[0] ?? "";
  if (!dealId || !input.requestId || !input.tenantId) return;
  const pre = await prisma.crmDeal.findFirst({ where: { id: dealId, tenantId: input.tenantId }, select: { id: true, systemId: true, pendingApprovalRequestId: true } });
  if (!pre || pre.pendingApprovalRequestId !== input.requestId) return;
  const ctx: DealsCtx = { tenantId: input.tenantId, systemId: pre.systemId, actorUserId: null };
  const out = await withDealLocks(ctx, null, dealId, {}, async (tx, deal) => {
    if (deal.pendingApprovalRequestId !== input.requestId) return null;
    const pending = isObj(deal.pendingLines) ? deal.pendingLines : null;
    if (input.approved && deal.kind === "OPEN" && pending) {
      const c = checkDealLines(pending.lines, pending.discountBp ?? 0);
      if (c.ok) return { row: await applyLinesInTx(tx, ctx, deal, c.lines, c.dealDiscountBp, c.valueSatang, `approval-${input.requestId}`), applied: true };
    }
    const row = await tx.crmDeal.update({ where: { id: deal.id }, data: { pendingLines: Prisma.DbNull, pendingApprovalRequestId: null } });
    await emitDeal(tx, ctx, EVT.updated, deal.id, `approval-${input.requestId}`, { dealId: deal.id, changedKeys: ["pendingLines"], approvalRequestId: input.requestId });
    return { row, applied: false };
  });
  if (out) {
    await audit(ctx, input.approved ? "crm.deal.discount.approved" : "crm.deal.discount.rejected", dealId, { after: { approvalRequestId: input.requestId, applied: out.applied, valueSatang: out.row.valueSatang } });
  }
}

// ═════════════════════════ เอกสารบัญชี ═════════════════════════

type QuoteResult = { ok: true; docId: string; created: boolean } | { ok: false; reason: string };

/**
 * C4.4-fix ▸ US3: "ลูกค้าบนเอกสาร" ของดีล — ดีลที่ผูกบริษัท = **บริษัท** (Party COMPANY · ชื่อ/เลขภาษี/สาขา/ติดต่อของบริษัท) เพราะ
 *   พอร์ทัล B2B (`portal.ts` scope → `listPortalDocs`) · หน้าบริษัท 360 (`listDocsByParty`) · ยอดค้างของบริษัท อ่านเอกสารตาม
 *   Party ของบริษัท — เดิมส่ง Party ของ "คน" ⇒ ใบเสนอราคา/ใบแจ้งหนี้ของดีลบริษัทไม่เคยโผล่ในพอร์ทัล · ดีลไม่มีบริษัท = ผู้ติดต่อ (เหมือนเดิม)
 *   🔴 ไม่ส่งเบอร์/อีเมลใด ๆ ไปกับบริษัท (ทั้งของคนและของบริษัท): ตัวหา AccountContact จับคู่ด้วยเบอร์/อีเมลได้ ⇒ เอกสารจะไปติด
 *      ผู้ติดต่อบัญชีของตัวตนอื่น · ฝั่งบัญชีก็ปฏิเสธคู่ที่เป็นของ Party อื่นเมื่อผู้เรียกส่ง partyId มา (รอบ 2 · M1 สองชั้น) ◂
 */
async function dealDocInput(ctx: DealsCtx, deal: CrmDeal) {
  const [contact, company, ls] = await Promise.all([
    prisma.crmContact.findFirst({ where: { id: deal.contactId, tenantId: ctx.tenantId }, select: { id: true, name: true, phone: true, email: true, partyId: true } }),
    // ผู้อ่านบริษัทมีที่เดียว (companies.ts — C1.3-S0.3) · ขอบเขตร้าน + ระบบของดีล
    deal.companyId ? companies.companyRowInScope({ tenantId: ctx.tenantId, systemId: ctx.systemId }, deal.companyId) : Promise.resolve(null),
    prisma.crmDealLine.findMany({ where: { dealId: deal.id }, orderBy: [{ sortOrder: "asc" }, { id: "asc" }] }),
  ]);
  const customer = company
    ? // รอบ 2 (M1): บริษัทส่งแค่ ชื่อ/เลขภาษี/สาขา/Party — ไม่ส่งเบอร์/อีเมล (เบอร์บริษัทมักเป็นมือถือเจ้าของ ⇒ จับคู่ผิดตัวตนได้)
      { customer: { name: company.name, taxId: company.taxId, branchCode: company.branchCode }, partyId: company.partyId, companyId: company.id }
    : contact
      ? { customer: { name: contact.name, phone: contact.phone, email: contact.email }, partyId: contact.partyId, companyId: null }
      : null;
  const norm = ls.map((l) => ({ name: l.name, qty: l.qty.toNumber(), unitPriceSatang: l.unitPriceSatang, discountBp: l.discountBp, vatRateBp: l.vatRateBp }));
  const totals = dealTotals(norm, deal.discountBp);
  const accLines = norm.map((l) => {
    const gross = lineGrossSatang(l);
    return { description: l.name, qty: l.qty, unitPrice: l.unitPriceSatang, discount: Math.max(0, gross - lineAmountSatang(l)), ...(l.vatRateBp !== null ? { vatRateBp: l.vatRateBp } : {}) };
  });
  return { contact, customer, norm, totals, accLines };
}

/** C4.4-fix ▸ เอกสารแรกของบริษัทสร้างผู้ติดต่อบัญชีของ Party บริษัท — ผูกเข้า CrmCompany.accountContactId (ยอดค้างบนหน้า 360) · ล้ม = WARN ไม่ล้มการออกเอกสาร ◂ */
async function adoptCompanyAccountContact(ctx: DealsCtx, companyId: string | null): Promise<void> {
  if (!companyId) return;
  await companies.adoptAccountContactFromDoc(coCtx(ctx), companyId).catch(async (e: unknown) => {
    await logOps("WARN", "crm", `ผูกผู้ติดต่อบัญชีของบริษัทหลังออกเอกสารไม่สำเร็จ — บริษัท ${companyId}`, { tenantId: ctx.tenantId, detail: e instanceof Error ? e.name : "unknown" }).catch(() => undefined);
  });
}

async function quoteCore(ctx: DealsCtx, who: Who, dealId: string, opts: { validDays?: number | null; note?: string | null }): Promise<QuoteResult> {
  const deal = await loadDeal(ctx, who, dealId);
  const validDays = opts?.validDays === undefined || opts?.validDays === null ? null : opts.validDays;
  if (validDays !== null && (!Number.isInteger(validDays) || validDays < 1 || validDays > 365)) throw fail("VALIDATION", "อายุใบเสนอราคาต้องเป็นจำนวนวัน 1–365");
  const note = cleanNote(opts?.note, "หมายเหตุใบเสนอราคา");
  const { contact, customer, norm, totals, accLines } = await dealDocInput(ctx, deal);
  if (!contact || !customer) return { ok: false, reason: "ไม่พบผู้ติดต่อของดีลนี้" };
  if (norm.length === 0 && deal.valueSatang <= 0) return { ok: false, reason: "ดีลยังไม่มีมูลค่า — ใส่มูลค่าก่อนออกใบเสนอราคา" };
  const res = await (await accountFacade()).createExternalQuotation({
    tenantId: ctx.tenantId,
    sourceSystemId: ctx.systemId,
    sourceKind: "CRM",
    refType: "CrmDeal",
    refId: deal.id,
    title: deal.title,
    valueSatang: deal.valueSatang,
    customer: customer.customer,
    partyId: customer.partyId,
    sourceContactId: contact.id,
    ...(norm.length > 0 ? { lines: accLines, discountAmount: totals.discountSatang } : {}),
    ...(validDays !== null ? { validUntil: new Date(Date.now() + validDays * 86_400_000) } : {}),
    ...(note ? { note } : {}),
    createdById: actorIdOf(ctx),
  });
  if (!res.ok) return res;
  if (res.created) await adoptCompanyAccountContact(ctx, customer.companyId);
  if (deal.quotationDocId !== res.docId) {
    await withDealLocks(ctx, who, deal.id, {}, async (tx, cur) => {
      if (cur.quotationDocId === res.docId) return;
      await tx.crmDeal.update({ where: { id: cur.id }, data: { quotationDocId: res.docId, lastActivityAt: new Date() } });
      await emitDeal(tx, ctx, EVT.updated, cur.id, `quote-${res.docId}`, { dealId: cur.id, changedKeys: ["quotationDocId"], documentId: res.docId });
      // CRM C2.8 ▸ "ออกใบเสนอราคาจากดีล" — event ของตัวเองใน tx เดียวกับการผูกเอกสาร (ไม่ใช่ `crm.deal.updated` ที่หมายถึงอะไรก็ได้)
      //   กฎคะแนนเริ่มต้น "ได้รับใบเสนอราคา" (+8) รออยู่ที่ event นี้ (ก่อนรอบแก้ 25 ก.ย. ไม่มีใครยิง ⇒ กฎไม่เคยทำงาน)
      //   key `crm.deal.quotation.issued#<dealId>#<docId>` ⇒ ออกใบเดิมซ้ำ/ยิงพร้อมกันกี่รอบ = event ใบเดียว (R-C.8 · X4)
      //   payload = id ล้วน { dealId, contactId, docId } — ไม่มีชื่อ/เบอร์/ยอดเงินของลูกค้า (X8) · contactId ว่างได้ (ดีลไม่มีผู้ติดต่อหลัก)
      await emitOutbox(tx, {
        tenantId: ctx.tenantId,
        systemId: ctx.systemId,
        type: "crm.deal.quotation.issued",
        idempotencyKey: `crm.deal.quotation.issued#${cur.id}#${res.docId}`,
        payload: { dealId: cur.id, contactId: cur.contactId ?? null, docId: res.docId },
      });
      // ◂ CRM C2.8
    });
  }
  if (res.created) {
    // §11.3 "ต่างจากใบเสนอราคา": ลายนิ้วมือของรายการ ณ ตอนออกใบ (เทียบกับรายการปัจจุบันในดีล 360)
    await audit(ctx, "crm.deal.quote", deal.id, { after: { docId: res.docId, fingerprint: linesFingerprint(norm, deal.discountBp), valueSatang: totals.valueSatang || deal.valueSatang } });
  }
  return res;
}

/** ออกใบเสนอราคาจากรายการของดีล (ไม่มีรายการ = บรรทัดเดียวจากชื่อ+มูลค่าแบบเดิม) · idempotent ต่อดีล · เก็บ quotationDocId */
export async function issueQuotation(ctx: DealsCtx, actor: MemberActor, dealId: string, opts: { validDays?: number | null; note?: string | null } = {}): Promise<{ docId: string; created: boolean }> {
  const a = await enter(ctx, actor);
  await loadDeal(ctx, a, dealId);
  need(a, DEAL_KEY.quote);
  const r = await quoteCore(ctx, a, dealId, opts ?? {});
  if (!r.ok) throw fail("VALIDATION", r.reason);
  return { docId: r.docId, created: r.created };
}

/** ออกใบแจ้งหนี้ของดีล — ใบเสนอราคาที่ออกแล้ว (ไม่ใช่ร่าง) = แปลงต่อ · ไม่งั้นสร้างจากรายการของดีล · idempotent · เก็บ invoiceDocId */
export async function issueInvoice(ctx: DealsCtx, actor: MemberActor, dealId: string): Promise<{ docId: string; created: boolean }> {
  const a = await enter(ctx, actor);
  await loadDeal(ctx, a, dealId);
  need(a, DEAL_KEY.invoice);
  return invoiceCore(ctx, a, dealId);
}

/** ไส้ในของ "ออกใบแจ้งหนี้ของดีล" — ผู้เรียก: `issueInvoice` (คน) · `autoInvoiceOnWonFromBridge` (ระบบ · who = null) */
async function invoiceCore(ctx: DealsCtx, who: Who, dealId: string): Promise<{ docId: string; created: boolean }> {
  const pre = await loadDeal(ctx, who, dealId);
  const acc = await accountFacade();
  // รีวิว C1.5 S9 · AUDIT-CLASS X3: ต่อดีลทำทีละคำขอ — advisory lock ตลอด "หา → สร้าง → เก็บ" (ข้ามโพรเซสก็เรียงคิวที่ฐานข้อมูล)
  //   ⇒ กดพร้อมกันกี่ครั้งได้ใบแจ้งหนี้ใบเดียว · ล็อกนี้ไม่มีเส้นทางอื่นถือ จึงไม่ชนลำดับล็อกของใคร (บริษัท → ดีล ถูกล็อกทีหลัง)
  let adoptCompany: string | null = null;
  const out = await prisma.$transaction(
    async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`crm:deal-invoice:${pre.id}`}, 0))`;
      const deal = await tx.crmDeal.findFirst({ where: { ...identityScope(ctx), id: pre.id } });
      if (!deal) throw fail("NOT_FOUND", NOT_FOUND_MSG);
      if (deal.invoiceDocId && (await acc.docLinkInfo(ctx.tenantId, deal.invoiceDocId))) return { docId: deal.invoiceDocId, created: false, store: false };
      let docId: string | null = null;
      let created = true;
      if (deal.quotationDocId) {
        // §11.3: รายการเปลี่ยนหลังออกใบเสนอราคา ⇒ ออกใบแจ้งหนี้จากใบเดิมไม่ได้ (ยอดไม่ตรงดีล)
        if (await quotationDiffersFor(ctx, deal)) throw fail("VALIDATION", "รายการสินค้าเปลี่ยนหลังออกใบเสนอราคาแล้ว — ออกใบเสนอราคาใหม่ก่อน แล้วค่อยออกใบแจ้งหนี้");
        const q = await acc.docLinkInfo(ctx.tenantId, deal.quotationDocId);
        if (q && q.status !== "DRAFT" && q.status !== "VOIDED" && q.status !== "CANCELLED" && q.status !== "REJECTED") {
          const existing = await acc.invoiceConvertedFrom({ tenantId: ctx.tenantId, systemId: q.systemId }, q.docId);
          if (existing) {
            docId = existing.docId;
            created = false;
          } else {
            const r = await acc.convertQuotationToInvoice({ tenantId: ctx.tenantId, systemId: q.systemId }, q.docId, { createdById: actorIdOf(ctx) });
            if (r.ok) docId = r.docId;
          }
        }
      }
      if (!docId) {
        const { contact, customer, norm, totals, accLines } = await dealDocInput(ctx, deal);
        if (!contact || !customer) throw fail("NOT_FOUND", "ไม่พบผู้ติดต่อของดีลนี้");
        if (norm.length === 0 && deal.valueSatang <= 0) throw fail("VALIDATION", "ดีลยังไม่มีมูลค่า — ใส่มูลค่าหรือรายการสินค้าก่อนออกใบแจ้งหนี้");
        const r = await acc.createExternalInvoice({
          tenantId: ctx.tenantId,
          sourceSystemId: ctx.systemId,
          sourceKind: "CRM",
          refType: "CrmDeal",
          refId: deal.id,
          title: deal.title,
          valueSatang: deal.valueSatang,
          customer: customer.customer,
          partyId: customer.partyId,
          sourceContactId: contact.id,
          ...(norm.length > 0 ? { lines: accLines, discountAmount: totals.discountSatang } : {}),
          createdById: actorIdOf(ctx),
        });
        if (!r.ok) throw fail("VALIDATION", r.reason);
        docId = r.docId;
        created = r.created;
        adoptCompany = customer.companyId;
      }
      // เก็บ invoiceDocId ใต้ลำดับล็อกปกติ (บริษัท → ดีล) ใน tx เดียวกับ advisory lock
      await companies.lockCompanyRowsInTx(tx, coCtx(ctx), [deal.companyId]);
      await lockDealRows(tx, ctx, [deal.id]);
      const cur = await tx.crmDeal.findFirst({ where: { ...identityScope(ctx), id: deal.id } });
      if (cur && cur.invoiceDocId !== docId) {
        await tx.crmDeal.update({ where: { id: cur.id }, data: { invoiceDocId: docId, lastActivityAt: new Date() } });
        await emitDeal(tx, ctx, EVT.updated, cur.id, `invoice-${docId}`, { dealId: cur.id, changedKeys: ["invoiceDocId"], documentId: docId });
      }
      return { docId, created, store: true };
    },
    { maxWait: 20_000, timeout: 60_000 },
  ).catch((e: unknown) => {
    throw mapError(e);
  });
  if (out.store) await audit(ctx, "crm.deal.invoice", pre.id, { after: { docId: out.docId, created: out.created } });
  if (out.created) await adoptCompanyAccountContact(ctx, adoptCompany);
  return { docId: out.docId, created: out.created };
}

/** §11.3 "ต่างจากใบเสนอราคา": ลายนิ้วมือของรายการ ณ ตอนออกใบ (audit `crm.deal.quote`) เทียบกับรายการปัจจุบัน */
async function quotationDiffersFor(ctx: DealsCtx, deal: CrmDeal, current?: { name: string; qty: number; unitPriceSatang: number; discountBp: number }[]): Promise<boolean> {
  if (!deal.quotationDocId) return false;
  const q = await prisma.auditLog.findFirst({ where: { tenantId: ctx.tenantId, targetType: "CrmDeal", targetId: deal.id, action: "crm.deal.quote" }, orderBy: { createdAt: "desc" }, select: { after: true } });
  const after = isObj(q?.after) ? (q?.after as Record<string, unknown>) : null;
  if (!after || after.docId !== deal.quotationDocId || typeof after.fingerprint !== "string") return false;
  const lines =
    current ??
    (await prisma.crmDealLine.findMany({ where: { dealId: deal.id }, orderBy: [{ sortOrder: "asc" }, { id: "asc" }] })).map((l) => ({ name: l.name, qty: l.qty.toNumber(), unitPriceSatang: l.unitPriceSatang, discountBp: l.discountBp }));
  return after.fingerprint !== linesFingerprint(lines, deal.discountBp);
}

// ═════════════════════════ ลบ · กลุ่ม ═════════════════════════

/**
 * ลบดีลถาวร (มติผู้คุมงาน C1.5 ข้อ 2 — ไม่มีคอลัมน์ archivedAt จนถึง C2.0) — AUDIT-CLASS X9: ยืนยัน + เหตุผล
 * ปฏิเสธเมื่อดีลชนะแล้ว หรือมีเอกสารบัญชีผูกอยู่ (ใบเสนอราคา/ใบแจ้งหนี้) · audit เก็บเหตุผล + ภาพถ่ายของดีล
 * กิจกรรมของดีลไม่ถูกลบ (ถอดการผูกดีล — ยังอยู่ในไทม์ไลน์ผู้ติดต่อ) · รายการ/ประวัติขั้น/ผู้ร่วมดีลลบตาม
 */
export async function deleteDeal(ctx: DealsCtx, actor: MemberActor, id: string, opts: DangerOpts): Promise<{ ok: true }> {
  const reason = reasonOf(opts, "ลบดีล");
  const a = await enter(ctx, actor);
  await loadDeal(ctx, a, id);
  need(a, DEAL_KEY.delete);
  const out = await withDealLocks(ctx, a, id, {}, async (tx, deal) => {
    if (deal.kind === "WON") throw fail("CONFLICT", "ดีลที่ชนะแล้วลบไม่ได้ (เป็นประวัติยอดขาย) — ถ้าบันทึกผิด ให้ผู้จัดการเปิดดีลใหม่แล้วย้ายเป็นแพ้พร้อมเหตุผล");
    if (deal.quotationDocId || deal.invoiceDocId) throw fail("CONFLICT", "ดีลนี้มีเอกสารบัญชีผูกอยู่ (ใบเสนอราคา/ใบแจ้งหนี้) จึงลบไม่ได้ — ย้ายเป็นแพ้พร้อมเหตุผลแทน");
    // รีวิว C1.5 S8: รายการวัตถุกำหนดเองที่ยังใช้งานและผูกดีลนี้ = ไม่ลบ (ผู้ใช้เก็บถาวรรายการเหล่านั้นก่อน — ไม่มีแม่กำพร้า)
    const records = await tx.customRecord.count({ where: { tenantId: ctx.tenantId, systemId: ctx.systemId, parentType: "DEAL", parentId: deal.id, archivedAt: null } });
    if (records > 0) throw fail("CONFLICT", `ดีลนี้ยังมีรายการที่ผูกอยู่ ${records.toLocaleString("th-TH")} รายการ (วัตถุกำหนดเอง) — เก็บถาวรรายการเหล่านั้นก่อนแล้วค่อยลบดีล`);
    // ไฟล์แนบของดีล: ถอดการผูก (ตัวไฟล์ FileAsset เป็นของเส้นทางไฟล์ · ไม่ลบที่นี่)
    await tx.crmFileLink.deleteMany({ where: { tenantId: ctx.tenantId, systemId: ctx.systemId, entityType: "DEAL", entityId: deal.id } });
    await tx.crmActivity.updateMany({ where: { tenantId: ctx.tenantId, dealId: deal.id }, data: { dealId: null } });
    await tx.customRecordValue.deleteMany({ where: { tenantId: ctx.tenantId, recordType: "DEAL", recordId: deal.id } });
    await tx.crmDealLine.deleteMany({ where: { dealId: deal.id } });
    await tx.crmDealStageHistory.deleteMany({ where: { dealId: deal.id } });
    await tx.crmDealContact.deleteMany({ where: { dealId: deal.id } });
    await tx.crmDeal.delete({ where: { id: deal.id } });
    await companies.recomputeDealCachesInTx(tx, coCtx(ctx), [deal.companyId]);
    return deal;
  });
  // CRM C5.4-D r2 ▸ S2 (มติผู้คุมงาน): ลบดีลที่ "ปิดแล้ว" (ลบได้เฉพาะ LOST — WON ถูกปฏิเสธข้างบน) ⇒ หยุดลำดับการติดตามที่ผูกดีลนี้ทันที
  //   ตามธง stopOnLost ด้วยทางเข้าเดียวกับตัวรับ event (`sequences.stopFor` · เหตุ "LOST") และกติกาเวลาเดียวกับ S1 (เฉพาะแถวที่ลงทะเบียน
  //   ก่อน/พร้อมการปิด) — ไม่ผ่านประตู bridgesEnabled: เมื่อดีลหายไปแล้ว ด่าน ณ เวลาส่งและตัวรับ `crm.deal.lost` หาดีลไม่เจออีก
  //   (เดิมแพ้ → ลบ ก่อนคิวถูกระบาย = อีเมลยังส่งถึงลูกค้าที่ปฏิเสธแล้ว) · ทำหลัง tx ของการลบ: ล้มก็ไม่ย้อนการลบ แต่ลงบันทึก WARN
  //   🔴 มติผู้คุมงาน: ลบดีลที่ยัง "เปิด" และการเก็บดีล (archivedAt — ยังไม่มีทางเขียนในวันนี้) **ไม่หยุด** ลำดับ — ผู้ติดต่อยังเป็นลูกค้ามุ่งหวัง
  //   ที่มีชีวิต ลำดับติดตามต่อได้ · ไม่มีโค้ดเหตุหยุดใหม่ ◂
  if (out.kind === "WON" || out.kind === "LOST") {
    const closedAt = out.closedAt ?? out.stageEnteredAt ?? null;
    try {
      const seq = await import("./sequences");
      await seq.stopFor({ tenantId: ctx.tenantId, systemId: ctx.systemId }, out.contactId ?? "", out.kind, { dealId: out.id, enrolledAtOrBefore: closedAt });
    } catch (e) {
      await logOps("WARN", "crm.deals", "ลบดีลแล้ว แต่หยุดลำดับการติดตามที่ผูกดีลนี้ไม่สำเร็จ", { tenantId: ctx.tenantId, detail: `deal=${out.id} ${e instanceof Error ? e.name : "Error"}` }).catch(() => {});
    }
  }
  // รีวิว C1.5 S8: คำขออนุมัติส่วนลดที่ยังรออยู่ของดีลที่ถูกลบ = ยกเลิก (ไม่ให้ผู้อนุมัติกดผ่านของที่ไม่มีแล้ว) — ผ่าน facade สายอนุมัติ
  if (out.pendingApprovalRequestId) {
    await (await approvalFacade()).cancelRequest({ tenantId: ctx.tenantId }, out.pendingApprovalRequestId).catch(() => false);
  }
  await audit(ctx, "crm.deal.delete", out.id, {
    before: { title: out.title, valueSatang: out.valueSatang, stageId: out.stageId, companyId: out.companyId, contactId: out.contactId },
    after: { reason, deleted: true },
  });
  return { ok: true };
}

/** ย้ายขั้นเป็นกลุ่ม — AUDIT-CLASS X9: ยืนยัน + เหตุผล · ≤ DEAL_BULK_MAX · ทีละดีลตามกติกาเดียวกับ moveDeal */
export async function bulkMove(ctx: DealsCtx, actor: MemberActor, input: { ids: string[]; stageId: string; confirm?: boolean | null; reason?: string | null }): Promise<BulkResult> {
  const reason = reasonOf(input, "ย้ายดีลเป็นกลุ่ม");
  const ids = bulkIds(input?.ids);
  const a = await enter(ctx, actor);
  need(a, "crm.deal.move");
  const res: BulkResult = { ok: 0, failed: [], unchanged: 0 };
  for (const id of ids) {
    try {
      const o = await moveCore(ctx, a, id, { stageId: input.stageId, note: reason }, {});
      if (o.changed) res.ok += 1;
      else res.unchanged = (res.unchanged ?? 0) + 1;
    } catch (e) {
      res.failed.push({ id, error: e instanceof DealsError ? e.message : "ย้ายดีลนี้ไม่สำเร็จ ลองใหม่อีกครั้ง" });
    }
  }
  // CRM C5.5-fix15 ▸ RVR-5 (มติผู้คุมงาน): ไม่มีอะไรเปลี่ยนเลย (ทุกดีลอยู่ขั้นปลายทางอยู่แล้ว ไม่มีที่ล้ม) = ไม่เขียนแถว "ย้าย" ใน audit ◂
  if (res.ok > 0 || res.failed.length > 0) {
    await writeAudit({ tenantId: ctx.tenantId, actorId: actorIdOf(ctx), action: "crm.deal.bulk_move", targetType: "CrmDeal", after: { reason, stageId: input.stageId, ids, ok: res.ok, unchanged: res.unchanged ?? 0, failed: res.failed.length } });
  }
  return res;
}

/** โอนผู้ดูแลเป็นกลุ่ม — AUDIT-CLASS X9: ยืนยัน + เหตุผล · ≤ DEAL_BULK_MAX · event reassigned ต่อดีล */
export async function bulkReassign(ctx: DealsCtx, actor: MemberActor, input: { ids: string[]; ownerUserId: string | null; teamId?: string | null; confirm?: boolean | null; reason?: string | null }): Promise<BulkResult> {
  const reason = reasonOf(input, "โอนดีลเป็นกลุ่ม");
  const ids = bulkIds(input?.ids);
  const a = await enter(ctx, actor);
  const owner = str(input?.ownerUserId);
  if (owner) await assertMembers(ctx, [owner]);
  const res: BulkResult = { ok: 0, failed: [] };
  for (const id of ids) {
    try {
      // CRM C1.7 ▸ ทีมปลายทางเดียวกับการโอนทีละดีล (teamId ที่เลือก · ไม่เลือก = ทีมของผู้ดูแลใหม่) ◂
      await reassignDeal(ctx, a, id, { ownerUserId: owner, teamId: str(input?.teamId) });
      res.ok += 1;
    } catch (e) {
      res.failed.push({ id, error: e instanceof DealsError ? e.message : "โอนดีลนี้ไม่สำเร็จ ลองใหม่อีกครั้ง" });
    }
  }
  await writeAudit({ tenantId: ctx.tenantId, actorId: actorIdOf(ctx), action: "crm.deal.bulk_reassign", targetType: "CrmDeal", after: { reason, ownerUserId: owner, teamId: str(input?.teamId), ids, ok: res.ok, failed: res.failed.length } });
  return res;
}

/** ติดแท็กเป็นกลุ่ม (ไม่ใช่การกระทำอันตราย) · ≤ DEAL_BULK_MAX */
export async function bulkTag(ctx: DealsCtx, actor: MemberActor, input: { ids: string[]; tag: string }): Promise<BulkResult> {
  const ids = bulkIds(input?.ids);
  const [tag] = cleanTags([input?.tag]);
  if (!tag) throw fail("VALIDATION", "ใส่แท็กก่อน");
  const a = await enter(ctx, actor);
  need(a, "crm.deal.update");
  const res: BulkResult = { ok: 0, failed: [] };
  for (const id of ids) {
    try {
      await simpleUpdate(ctx, a, id, (d) => {
        if (d.tags.includes(tag)) return { data: {}, keys: [] };
        if (d.tags.length >= DEAL_TAGS_MAX) throw fail("VALIDATION", `ดีลนี้มีแท็กครบ ${DEAL_TAGS_MAX} แล้ว`);
        return { data: { tags: [...d.tags, tag] }, keys: ["tags"] };
      });
      res.ok += 1;
    } catch (e) {
      res.failed.push({ id, error: e instanceof DealsError ? e.message : "ติดแท็กดีลนี้ไม่สำเร็จ" });
    }
  }
  return res;
}

/**
 * R-A (C1.4): ผู้ติดต่อย้ายบริษัท → ดีลที่ยังเปิดของบริษัทเดิมย้ายตาม (ผู้ใช้เลือก) — ผู้เขียนคอลัมน์ดีลคือไฟล์นี้ที่เดียว
 * AUDIT-CLASS X3: ล็อกแถวบริษัททั้งสอง (เรียง id) → แถวดีล (เรียง id) → ย้าย → แคชทั้งสองบริษัทใน tx เดียว
 */
export async function moveOpenDealsOfContact(ctx: DealsCtx, contactId: string, fromCompanyId: string, toCompanyId: string): Promise<number> {
  await resolveSystem(ctx);
  if (!contactId || !fromCompanyId || !toCompanyId || fromCompanyId === toCompanyId) return 0;
  return prisma.$transaction(async (tx) => {
    await companies.lockCompanyRowsInTx(tx, coCtx(ctx), [fromCompanyId, toCompanyId]);
    const rows = await tx.crmDeal.findMany({ where: { ...identityScope(ctx), contactId, companyId: fromCompanyId, kind: "OPEN" }, select: { id: true } });
    if (rows.length === 0) return 0;
    await lockDealRows(tx, ctx, rows.map((r) => r.id));
    const n = (await tx.crmDeal.updateMany({ where: { ...identityScope(ctx), id: { in: rows.map((r) => r.id) }, companyId: fromCompanyId, kind: "OPEN" }, data: { companyId: toCompanyId } })).count;
    for (const r of rows) await emitDeal(tx, ctx, EVT.updated, r.id, newSeq(), { dealId: r.id, changedKeys: ["companyId"] });
    await companies.recomputeDealCachesInTx(tx, coCtx(ctx), [fromCompanyId, toCompanyId]);
    return n;
  }, TX_OPTS);
}

// ═════════════════════════ อ่าน: รายการ · กระดาน · พยากรณ์ · 360 · ส่งออก ═════════════════════════

const SORTS: Record<DealSort, Prisma.CrmDealOrderByWithRelationInput[]> = {
  "-createdAt": [{ createdAt: "desc" }, { id: "desc" }],
  createdAt: [{ createdAt: "asc" }, { id: "asc" }],
  "-valueSatang": [{ valueSatang: "desc" }, { id: "desc" }],
  expectedCloseAt: [{ expectedCloseAt: { sort: "asc", nulls: "last" } }, { id: "asc" }],
  "-stageEnteredAt": [{ stageEnteredAt: "desc" }, { id: "desc" }],
  title: [{ title: "asc" }, { id: "asc" }],
};

/** ตัวกรองของ URL (§2.3) + มุมมองที่บันทึกไว้ (MemberSavedView objectKey "deal") → where เดียว — ขอบเขตผ่าน dealWhere เสมอ */
/** ตัวกรองที่ใช้จริง = มุมมองที่บันทึก (ถ้ามี) ทับด้วยตัวกรองที่ส่งมา — ใช้ร่วมกันทั้ง where ของ Prisma และ SQL (C5.1-fix) */
async function effectiveListInput(ctx: DealsCtx, a: MemberActor, raw: DealListInput): Promise<DealListInput> {
  let input: DealListInput = { ...(raw ?? {}) };
  const viewId = str(raw?.savedViewId);
  if (viewId) {
    // AUDIT-CLASS X1: มุมมองต้องเป็นของระบบนี้ + ของตัวเองหรือระดับทีม — ของระบบ/คนอื่น = ไม่พบ
    // CRM C3.2 ▸ กติกาการมองเห็นอยู่ที่ `views.ts` ที่เดียว: TEAM = เจ้าของ + สมาชิกปัจจุบันของทีมนั้น (TEAM เดิมไม่มี teamId = ทั้งร้าน) ·
    //   ตัวกรองผ่าน whitelist แล้ว — แถวเก่าที่เก็บ `pipeline` (ชื่อเดิม) ยังอ่านได้จากแถวดิบข้างล่าง ◂
    const vfOk = await resolveViewFilters(ctx, a, "deal", viewId);
    if (!vfOk) throw fail("NOT_FOUND", "ไม่พบมุมมองที่บันทึกไว้นี้ในระบบ CRM นี้ — เลือกมุมมองใหม่");
    const legacy = await prisma.memberSavedView.findFirst({ where: { id: viewId, tenantId: ctx.tenantId, systemId: ctx.systemId, objectKey: "deal" }, select: { filters: true } });
    const raw0 = isObj(legacy?.filters) ? (legacy!.filters as Record<string, unknown>) : {};
    const vf: Record<string, unknown> = { ...vfOk, ...(vfOk.pipelineId === undefined && typeof raw0.pipeline === "string" ? { pipeline: raw0.pipeline } : {}) };
    const fromView: DealListInput = {
      pipelineId: str(vf.pipelineId) ?? str(vf.pipeline),
      owner: str(vf.owner),
      team: str(vf.team),
      stage: str(vf.stage),
      closeFrom: str(vf.closeFrom),
      closeTo: str(vf.closeTo),
      stale: vf.stale === true || vf.stale === "1" || vf.stale === "true" ? true : null,
      tag: str(vf.tag),
      q: str(vf.q),
      companyId: str(vf.companyId),
      // CRM C3.2 ▸ คีย์ใน whitelist ของมุมมองดีลที่เดิมไม่ถูกอ่าน ◂
      contactId: str(vf.contactId),
      kind: (["OPEN", "WON", "LOST"] as const).find((k) => k === vf.kind) ?? null,
      f: isObj(vf.f) ? (Object.fromEntries(Object.entries(vf.f).filter(([, v]) => typeof v === "string")) as Record<string, string>) : null,
    };
    const explicit = Object.fromEntries(Object.entries(raw ?? {}).filter(([, v]) => v !== undefined && v !== null && v !== "")) as DealListInput;
    input = { ...fromView, ...explicit };
  }
  return input;
}

/** `vis` = dealWhere ที่ผู้เรียกคำนวณไว้แล้ว — ไม่ส่ง = คำนวณเอง */
async function listWhereFrom(ctx: DealsCtx, a: MemberActor, input: DealListInput, vis?: Prisma.CrmDealWhereInput): Promise<Prisma.CrmDealWhereInput> {
  const AND: Prisma.CrmDealWhereInput[] = [vis ?? (await dealWhere(ctx, a))];
  const pipelineId = str(input.pipelineId);
  if (pipelineId) AND.push({ pipelineId });
  const owner = str(input.owner);
  if (owner) AND.push({ ownerUserId: owner === "none" ? null : owner });
  const team = str(input.team);
  if (team) AND.push({ teamId: team === "none" ? null : team });
  const stage = str(input.stage);
  if (stage) AND.push({ stageId: stage });
  const kind = str(input.kind);
  if (kind && ["OPEN", "WON", "LOST"].includes(kind)) AND.push({ kind: kind as CrmStageKind });
  const from = input.closeFrom ? cleanClose(input.closeFrom) : null;
  const to = input.closeTo ? cleanClose(input.closeTo) : null;
  if (from || to) AND.push({ expectedCloseAt: { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) } });
  if (input.stale === true) AND.push({ stalledAt: { not: null } });
  const tag = str(input.tag);
  if (tag) AND.push({ tags: { has: tag } });
  const q = str(input.q)?.slice(0, 100);
  if (q) AND.push({ title: { contains: q, mode: "insensitive" } });
  const companyId = str(input.companyId);
  if (companyId) AND.push({ companyId });
  const contactId = str(input.contactId);
  if (contactId) AND.push({ contactId });
  {
    const f = listFieldFilters(input);
    if (Object.keys(f).length > 0) {
      try {
        AND.push((await (await engine()).fieldFilterWhere({ ...fctx(ctx, a), objectKey: "deal" }, f)) as Prisma.CrmDealWhereInput);
      } catch (e) {
        throw mapError(e);
      }
    }
  }
  return { AND };
}

/** ตัวกรองฟิลด์ `f.<key>` ที่เป็นข้อความไม่ว่าง */
function listFieldFilters(input: DealListInput): Record<string, string> {
  return isObj(input.f) ? (Object.fromEntries(Object.entries(input.f).filter(([, v]) => typeof v === "string" && v !== "")) as Record<string, string>) : {};
}

const tsSql = (d: Date): Prisma.Sql => Prisma.sql`(${d.toISOString()}::timestamptz AT TIME ZONE 'UTC')`;

// CRM C5.1-fix ▸ F1/F3: where เดียวกับ listWhere ในรูป SQL ของแถว alias (การมองเห็น = dealSql · ตัวกรองฟิลด์ = EXISTS) —
//   กระดาน/พยากรณ์ใช้ทุกครั้ง · รายการ/ส่งออก/ตรวจมุมมองใช้เมื่อมีตัวกรองฟิลด์ · เทียบผลกับ Prisma: qc-crm-c51fix-equiv ◂
/** `vis` = การมองเห็นที่ผู้เรียกคำนวณไว้แล้ว (alias เดียวกัน) — ไม่ส่ง = คำนวณเอง */
async function listSqlWhere(ctx: DealsCtx, a: MemberActor, input: DealListInput, d = "d", vis?: Prisma.Sql): Promise<Prisma.Sql> {
  const A = Prisma.raw(d);
  const AND: Prisma.Sql[] = [vis ?? (await visibleDealSql(ctx, a, d))];
  const pipelineId = str(input.pipelineId);
  if (pipelineId) AND.push(Prisma.sql`${A}."pipelineId" = ${pipelineId}`);
  const owner = str(input.owner);
  if (owner) AND.push(owner === "none" ? Prisma.sql`${A}."ownerUserId" IS NULL` : Prisma.sql`${A}."ownerUserId" = ${owner}`);
  const team = str(input.team);
  if (team) AND.push(team === "none" ? Prisma.sql`${A}."teamId" IS NULL` : Prisma.sql`${A}."teamId" = ${team}`);
  const stage = str(input.stage);
  if (stage) AND.push(Prisma.sql`${A}."stageId" = ${stage}`);
  const kind = str(input.kind);
  if (kind && ["OPEN", "WON", "LOST"].includes(kind)) AND.push(enumEqSql(d, "kind", "CrmStageKind", kind));
  const from = input.closeFrom ? cleanClose(input.closeFrom) : null;
  const to = input.closeTo ? cleanClose(input.closeTo) : null;
  if (from) AND.push(Prisma.sql`${A}."expectedCloseAt" >= ${tsSql(from)}`);
  if (to) AND.push(Prisma.sql`${A}."expectedCloseAt" <= ${tsSql(to)}`);
  if (input.stale === true) AND.push(Prisma.sql`${A}."stalledAt" IS NOT NULL`);
  const tag = str(input.tag);
  if (tag) AND.push(Prisma.sql`${A}."tags" @> ARRAY[${tag}]::text[]`);
  const q = str(input.q)?.slice(0, 100);
  if (q) AND.push(containsSql(d, "title", q, true));
  const companyId = str(input.companyId);
  if (companyId) AND.push(Prisma.sql`${A}."companyId" = ${companyId}`);
  const contactId = str(input.contactId);
  if (contactId) AND.push(Prisma.sql`${A}."contactId" = ${contactId}`);
  const f = listFieldFilters(input);
  if (Object.keys(f).length > 0) {
    try {
      AND.push(await (await engine()).fieldFilterSql({ ...fctx(ctx, a), objectKey: "deal" }, f, d));
    } catch (e) {
      throw mapError(e);
    }
  }
  return andSql(AND);
}

/** id ของหน้า (ทาง SQL) — ลำดับ/cursor แบบ Prisma (list-sql.ts) */
async function pageIdsSql(where: Prisma.Sql, orderBy: readonly Record<string, unknown>[], take: number, cursor: string | null): Promise<string[]> {
  const sort = sqlSortOf(orderBy);
  const rows = await prisma.$queryRaw<{ id: string }[]>`
    SELECT d."id" FROM "CrmDeal" d
     WHERE ${where} ${cursor ? Prisma.sql`AND ${cursorSql("d", "CrmDeal", sort, cursor)}` : Prisma.empty}
     ORDER BY ${orderBySql("d", sort)} LIMIT ${take} OFFSET ${cursor ? 1 : 0}`;
  return rows.map((r) => r.id);
}

type CardRow = Prisma.CrmDealGetPayload<{ include: { contact: { select: { name: true; score: true } }; stage: { select: { name: true; probability: true } } } }>;

/** ชื่อคนที่ส่งออกได้ทุกผู้เรียก: ไม่มีชื่อ หรือชื่อเป็นอีเมล (`userNames` ใช้อีเมลแทนชื่อที่ว่าง) = "ผู้ใช้" */
const shownName = (name: string | null | undefined): string => (!name?.trim() || name.includes("@") ? "ผู้ใช้" : name);

async function userNames(ctx: DealsCtx, ids: (string | null | undefined)[]): Promise<Map<string, string>> {
  const uniq = [...new Set(ids.filter((x): x is string => !!x))];
  if (uniq.length === 0) return new Map();
  // CRM C5.1-fix ▸ ถาม User ตรง + กรอง "เป็นสมาชิกร้านนี้" ด้วย relation filter = 1 คำสั่ง (เดิม Membership + include User = 2) ·
  //   ชุดผลเท่าเดิม (Membership @@unique[userId, tenantId] ⇒ 1 คน 1 แถวต่อร้าน — วิธีเดียวกับ account/attachment.ts) ◂
  const rows = await prisma.user.findMany({ where: { id: { in: uniq }, memberships: { some: { tenantId: ctx.tenantId } } }, select: { id: true, name: true, email: true } });
  return new Map(rows.map((r) => [r.id, r.name ?? r.email ?? "ผู้ใช้"]));
}

// CRM C5.5-fix10 ▸ FX7-1: ชื่อบริษัท/ผู้ติดต่อบนพื้นผิวของดีล = ตามการมองเห็นของ **ผู้ดู** (กติกาเดียวกับดีล 360 · getDeal360):
//   บริษัทผ่าน `companies.companyRefsInTx(…, ผู้ดู, …)` (companyWhere) · ผู้ติดต่อผ่าน contactWhere · มองไม่เห็น = ไม่มีชื่อ
//   (บริษัท → null/"" = แสดงแบบ "ไม่ผูกบริษัท" · ผู้ติดต่อ → HIDDEN_CONTACT_NAME แบบดีล 360 · คะแนน 0) — ไม่มีข้อความที่ได้จาก id ·
//   เดิมอ่านชื่อในขอบเขตระบบ ⇒ การ์ด/กระดาน/CSV บอกชื่อบริษัทที่ผู้ดูมองไม่เห็น (ตั้งแต่ C1.5) · ดีลยังถือ companyId เดิม
//   (ยอดรวมของบริษัทไม่เปลี่ยน — เปลี่ยนเฉพาะสิ่งที่ "แสดง" ให้ผู้ดูคนนี้) · ต่อหน้า: การมองเห็น 1 ชุดต่อเอนทิตี (ไม่มี N+1) ◂
async function companyNames(ctx: DealsCtx, viewer: MemberActor, ids: (string | null | undefined)[]): Promise<Map<string, string>> {
  const uniq = [...new Set(ids.filter((x): x is string => !!x))];
  if (uniq.length === 0) return new Map();
  const rows = await companies.companyRefsInTx(prisma, coCtx(ctx), viewer, uniq);
  return new Map(rows.map((r) => [r.id, r.name]));
}
/** id ผู้ติดต่อ (ของดีลในหน้านี้) ที่ผู้ดูมองเห็น — คิวรีเดียว */
async function visibleContactIds(ctx: DealsCtx, viewer: MemberActor, ids: (string | null | undefined)[]): Promise<Set<string>> {
  const uniq = [...new Set(ids.filter((x): x is string => !!x))];
  if (uniq.length === 0) return new Set();
  const rows = await prisma.crmContact.findMany({ where: { AND: [await contactWhere(ctx, viewer), { id: { in: uniq } }] }, select: { id: true } });
  return new Set(rows.map((r) => r.id));
}

async function toCards(ctx: DealsCtx, viewer: MemberActor, rows: CardRow[]): Promise<DealCardDto[]> {
  const [owners, cos, seen] = await Promise.all([
    userNames(ctx, rows.map((r) => r.ownerUserId)),
    companyNames(ctx, viewer, rows.map((r) => r.companyId)),
    visibleContactIds(ctx, viewer, rows.map((r) => r.contactId)),
  ]);
  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    companyId: r.companyId,
    companyName: r.companyId ? (cos.get(r.companyId) ?? null) : null,
    contactName: seen.has(r.contactId) ? (r.contact?.name ?? "") : HIDDEN_CONTACT_NAME,
    valueSatang: r.valueSatang,
    ownerUserId: r.ownerUserId,
    ownerName: r.ownerUserId ? (owners.get(r.ownerUserId) ?? null) : null,
    expectedCloseAt: dayKey(r.expectedCloseAt),
    stale: !!r.stalledAt,
    stalledAt: iso(r.stalledAt),
    score: seen.has(r.contactId) ? (r.contact?.score ?? 0) : 0,
    nextActivityAt: iso(r.nextActivityAt),
    nextStep: r.nextStep,
    kind: r.kind as DealKind,
    stageId: r.stageId,
    probability: r.probabilityOverride ?? r.stage?.probability ?? 0,
    tags: r.tags,
    closedAt: iso(r.closedAt),
  }));
}

const CARD_INCLUDE = { contact: { select: { name: true, score: true } }, stage: { select: { name: true, probability: true } } } as const;

// CRM C3.2 ▸ (รีวิวรอบ 2 NOTE-6) ตรวจตัวกรองของมุมมองที่บันทึก "โดยไม่โหลดการ์ด" — where เดียวกับ listDeals + id 1 แถว ◂
/** ตรวจว่าตัวกรองชุดนี้ใช้กับรายการดีลได้ (อ่าน 1 id · ไม่เติมชื่อผู้ติดต่อ/บริษัท) */
export async function probeDealFilters(ctx: DealsCtx, actor: MemberActor, input: DealListInput): Promise<void> {
  const a = await enter(ctx, actor);
  const eff = await effectiveListInput(ctx, a, input ?? {});
  // CRM C5.1-fix ▸ มีตัวกรองฟิลด์ = ตรวจด้วย SQL (ไม่มีรายการ id) ◂
  if (Object.keys(listFieldFilters(eff)).length > 0) {
    await prisma.$queryRaw`SELECT d."id" FROM "CrmDeal" d WHERE ${await listSqlWhere(ctx, a, eff)} LIMIT 1`;
    return;
  }
  await prisma.crmDeal.findFirst({ where: await listWhereFrom(ctx, a, eff), select: { id: true } });
}

/** รายการดีล (ตาราง) — ตัวกรอง §2.3 · มุมมองที่บันทึก · เรียง · cursor (id) */
export async function listDeals(ctx: DealsCtx, actor: MemberActor, input: DealListInput = {}): Promise<DealListResult> {
  return crmScope(async () => {
    const a = await enter(ctx, actor);
    const eff = await effectiveListInput(ctx, a, input ?? {});
    const pageSize = Math.min(DEAL_PAGE_MAX, Math.max(1, Math.floor(Number(input?.pageSize) || 50)));
    const sortKey = input?.sort;
    const orderBy = typeof sortKey === "string" && (DEAL_SORTS as readonly string[]).includes(sortKey) ? SORTS[sortKey as DealSort] : SORTS["-createdAt"];
    const cursor = str(input?.cursor);
    // CRM C5.1-fix ▸ F1: มีตัวกรองฟิลด์ = id ของหน้าด้วย SQL แล้วอ่านการ์ดด้วย Prisma · ไม่มี = ทาง Prisma เดิม ·
    //   F3: listWhere มี dealWhere อยู่แล้ว — ไม่ AND ซ้ำ (เดิมสร้างภาพการมองเห็นสองรอบ · ผลเท่าเดิม) ◂
    let rows: CardRow[];
    if (Object.keys(listFieldFilters(eff)).length > 0) {
      const ids = await pageIdsSql(await listSqlWhere(ctx, a, eff, "d", await visibleDealSql(ctx, a, "d")), orderBy as Record<string, unknown>[], pageSize + 1, cursor);
      rows = ids.length ? inOrder(ids, await prisma.crmDeal.findMany({ where: { id: { in: ids } }, include: CARD_INCLUDE })) : [];
    } else {
      rows = await prisma.crmDeal.findMany({
        where: await listWhereFrom(ctx, a, eff, await dealWhere(ctx, a)),
        include: CARD_INCLUDE,
        orderBy,
        take: pageSize + 1,
        ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      });
    }
    const more = rows.length > pageSize;
    const page = more ? rows.slice(0, pageSize) : rows;
    const cards = await toCards(ctx, a, page);
    const items: DealListRow[] = cards.map((c, i) => ({ ...c, pipelineId: page[i]!.pipelineId, stageName: page[i]!.stage?.name ?? "", forecastCategory: page[i]!.forecastCategory as ForecastCategory }));
    return { items, nextCursor: more ? (page[page.length - 1]?.id ?? null) : null };
  });
}

type BoardCardSqlRow = {
  id: string; title: string; companyId: string | null; contactId: string; contactName: string | null; contactScore: number | null; valueSatang: number;
  ownerUserId: string | null; expectedCloseAt: Date | null; stalledAt: Date | null; nextActivityAt: Date | null; nextStep: string | null;
  kind: string; stageId: string; probabilityOverride: number | null; stageName: string | null; stageProbability: number | null; tags: string[]; closedAt: Date | null;
};

type BoardInput = DealListInput & { pipelineId?: string | null };
/** สายงานของกระดาน + เงื่อนไข SQL ของดีลบนกระดาน (`vis` = visibleDealSql ของผู้เรียก + ตัวกรอง) — ใช้ร่วมกันทั้งคอลัมน์และยอดสรุป */
async function boardScope(ctx: DealsCtx, a: MemberActor, input: BoardInput, vis: Prisma.Sql): Promise<{ pipe: PipelineWithStages; where: Prisma.Sql }> {
  const pid =
    str(input?.pipelineId) ??
    (await prisma.crmPipeline.findFirst({ where: { ...identityScope(ctx), archivedAt: null }, orderBy: [{ isDefault: "desc" }, { sortOrder: "asc" }, { createdAt: "asc" }], select: { id: true } }))?.id;
  const pipe = await loadPipeline(ctx, pid);
  const eff = await effectiveListInput(ctx, a, { ...(input ?? {}), pipelineId: pipe.id, stage: null });
  // เดิม: AND[dealWhere, listWhere({ ...input, pipelineId, stage: null }), { pipelineId }] — `stage: null` ที่ส่งตรงถูกตัดทิ้งตอนรวมกับ
  //   มุมมองที่บันทึก (ค่าว่างไม่ทับ) ⇒ ขั้นของมุมมองยังมีผล · ใช้ตัวกรองที่รวมแล้วชุดเดียวกัน (ความหมายเท่าเดิม)
  return { pipe, where: Prisma.sql`${await listSqlWhere(ctx, a, eff, "d", vis)} AND d."pipelineId" = ${pipe.id}` };
}

/** native C2b ▸ ดีลที่ชนะในเดือนนี้ (ปฏิทินไทย) ของกระดานเดียวกัน ตัวกรองและการมองเห็นชุดเดียวกัน — มูลค่า = มูลค่าที่ชนะ (ไม่มี = มูลค่าดีล แบบเดียวกับ `toDto`) ◂ */
export async function wonThisMonth(ctx: DealsCtx, actor: MemberActor, input: BoardInput = {}): Promise<{ count: number; sumSatang: number }> {
  return crmScope(async () => {
    const a = await enter(ctx, actor);
    const { where } = await boardScope(ctx, a, input, await visibleDealSql(ctx, a, "d"));
    const today = thaiDayUtc(new Date())!;
    const from = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1) - 7 * 3_600_000); // 00:00 ไทยของวันที่ 1
    const [r] = await prisma.$queryRaw<{ n: number; sum: bigint }[]>`
      SELECT count(*)::int AS "n", COALESCE(sum(COALESCE(d."wonValueSatang", d."valueSatang")), 0)::bigint AS "sum"
        FROM "CrmDeal" d WHERE ${where} AND d."kind" = 'WON' AND d."closedAt" >= ${tsSql(from)}`;
    return { count: r?.n ?? 0, sumSatang: Number(r?.sum ?? 0) };
  });
}

/**
 * กระดาน: หนึ่งคอลัมน์ต่อขั้น (เรียง sortOrder) · จำนวน/ยอดรวม/ยอดถ่วงน้ำหนักต่อคอลัมน์รวมใน SQL (groupBy) · การ์ดต่อคอลัมน์ ≤ DEAL_BOARD_CARDS_MAX
 * ถ่วงน้ำหนัก = เฉพาะดีลเปิด · หมวด OMITTED ไม่นับ · (probabilityOverride ?? stage.probability)
 * CRM C5.1-fix ▸ F3: เดิม = คิวรีต่อขั้น ×3 (Prisma แตก include) + ดึง id ดีลทั้งกระดานไปกลับ + ภาพการมองเห็นสองรอบ ⇒ 25–33 คำสั่ง ·
 *   ใหม่ = ผลรวม 1 คำสั่ง + การ์ดทุกคอลัมน์ 1 คำสั่ง (row_number ต่อขั้น · join ผู้ติดต่อ/ขั้นในคำสั่งเดียว) · where = listSqlWhere
 *   (การมองเห็น dealSql + ตัวกรองเดิมทุกตัว) · ลำดับการ์ดเดิม (stageEnteredAt desc, id desc) ◂
 */
export async function getBoard(ctx: DealsCtx, actor: MemberActor, input: DealListInput & { pipelineId?: string | null } = {}): Promise<BoardDto> {
  return crmScope(async () => {
    const a = await enter(ctx, actor);
    const { pipe, where } = await boardScope(ctx, a, input, await visibleDealSql(ctx, a, "d"));
    const stageIds = pipe.stages.map((s) => s.id);
    // R-E.8 (รีวิว C1.5): จำนวน/ยอด/ถ่วงน้ำหนักต่อคอลัมน์รวมใน SQL เป็น bigint (ยอดรวม > 2³¹ ไม่ล้น) — ขอบเขตจาก dealSql
    const [agg, cardRows] = await Promise.all([
      prisma.$queryRaw<{ stageId: string; n: number; sum: bigint; weighted: bigint }[]>`
        SELECT d."stageId" AS "stageId", count(*)::int AS "n",
               COALESCE(sum(d."valueSatang"), 0)::bigint AS "sum",
               COALESCE(sum(CASE WHEN d."kind" = 'OPEN' AND d."forecastCategory" <> 'OMITTED'
                                 THEN round(d."valueSatang"::numeric * COALESCE(d."probabilityOverride", s."probability") / 100) ELSE 0 END), 0)::bigint AS "weighted"
          FROM "CrmDeal" d JOIN "CrmStage" s ON s."id" = d."stageId"
         WHERE ${where}
         GROUP BY d."stageId"`,
      stageIds.length
        ? prisma.$queryRaw<BoardCardSqlRow[]>`
            WITH ranked AS (
              SELECT d."id", row_number() OVER (PARTITION BY d."stageId" ORDER BY d."stageEnteredAt" DESC, d."id" DESC) AS "rn"
                FROM "CrmDeal" d
               WHERE ${where} AND d."stageId" = ANY(${stageIds}::text[])
            )
            SELECT d."id", d."title", d."companyId", d."contactId", c."name" AS "contactName", c."score" AS "contactScore", d."valueSatang",
                   d."ownerUserId", d."expectedCloseAt", d."stalledAt", d."nextActivityAt", d."nextStep", d."kind"::text AS "kind",
                   d."stageId", d."probabilityOverride", st."name" AS "stageName", st."probability" AS "stageProbability", d."tags", d."closedAt"
              FROM ranked r
              JOIN "CrmDeal" d ON d."id" = r."id"
              LEFT JOIN "CrmContact" c ON c."id" = d."contactId"
              LEFT JOIN "CrmStage" st ON st."id" = d."stageId"
             WHERE r."rn" <= ${DEAL_BOARD_CARDS_MAX}
             ORDER BY d."stageId", d."stageEnteredAt" DESC, d."id" DESC`
        : Promise.resolve([] as BoardCardSqlRow[]),
    ]);
    const aggBy = new Map(agg.map((g) => [g.stageId, g]));
    // แถว SQL → รูปเดียวกับ CardRow ที่ toCards อ่าน (contact/stage = relation ที่ include เดิมเลือกไว้)
    const asCard = (r: BoardCardSqlRow) =>
      ({
        ...r,
        contact: r.contactName === null ? null : { name: r.contactName, score: r.contactScore ?? 0 },
        stage: r.stageName === null ? null : { name: r.stageName, probability: r.stageProbability ?? 0 },
      }) as unknown as CardRow;
    const cards = await toCards(ctx, a, cardRows.map(asCard));
    const byId = new Map(cards.map((c) => [c.id, c]));
    const byStage = new Map<string, DealCardDto[]>();
    for (const r of cardRows) {
      const c = byId.get(r.id);
      if (c) byStage.set(r.stageId, [...(byStage.get(r.stageId) ?? []), c]);
    }
    const columns: BoardColumnDto[] = pipe.stages.map((s) => {
      const g = aggBy.get(s.id);
      const count = g?.n ?? 0;
      const sumSatang = Number(g?.sum ?? 0);
      const weightedSatang = Number(g?.weighted ?? 0);
      return {
        stageId: s.id,
        name: s.name,
        kind: s.kind as DealKind,
        probability: s.probability,
        count,
        sumSatang,
        weightedSatang,
        cards: byStage.get(s.id) ?? [],
      };
    });
    return { pipeline: pipelineDto(pipe), columns };
  });
}

/**
 * พยากรณ์ (R-E.8 ยอดรวมใน SQL): เฉพาะดีลเปิด · OMITTED ไม่นับ · ถ่วงน้ำหนัก = value × (probabilityOverride ?? stage.probability) / 100 ·
 * groupBy month = "YYYY-MM" ของวันที่คาดว่าจะปิด (วันไทยเก็บเป็นเที่ยงคืน UTC — 31 ต.ค. ไม่ไหลไปเดือนอื่น) · ไม่มีวันที่ = กลุ่ม "none"
 * CRM C5.1-fix ▸ เดิมดึง id ดีลที่เห็นทั้งหมดไปกลับ (`= ANY($ids)`) — ใหม่ = เงื่อนไขการมองเห็น (dealSql) อยู่ในคำสั่งผลรวมเลย ◂
 */
export async function forecast(ctx: DealsCtx, actor: MemberActor, input: { pipelineId?: string | null; groupBy?: string | null; category?: string | null; from?: string | null; to?: string | null } = {}): Promise<ForecastResult> {
  return crmScope(async () => {
    const a = await enter(ctx, actor);
    const groupBy: ForecastGroup = (FORECAST_GROUPS as readonly string[]).includes(String(input?.groupBy)) ? (input.groupBy as ForecastGroup) : "month";
    const AND: Prisma.Sql[] = [await visibleDealSql(ctx, a, "d"), Prisma.sql`d."kind" = 'OPEN'`, Prisma.sql`d."forecastCategory" <> 'OMITTED'`];
    const pid = str(input?.pipelineId);
    if (pid) {
      await loadPipeline(ctx, pid);
      AND.push(Prisma.sql`d."pipelineId" = ${pid}`);
    }
    if (input?.category) AND.push(enumEqSql("d", "forecastCategory", "CrmForecastCategory", cleanCategory(input.category)));
    const from = input?.from ? cleanClose(input.from) : null;
    const to = input?.to ? cleanClose(input.to) : null;
    if (from) AND.push(Prisma.sql`d."expectedCloseAt" >= ${tsSql(from)}`);
    if (to) AND.push(Prisma.sql`d."expectedCloseAt" <= ${tsSql(to)}`);
    // R-E.8 (รีวิว C1.5): รวมต่อ "ถัง" ที่ขอใน SQL (bigint) · ถังเลือกจากรายการตายตัว (ไม่มีค่าจากผู้ใช้แทรกลงคำสั่ง) · ขอบเขตจาก dealSql
    const bucket =
      groupBy === "month" ? Prisma.sql`COALESCE(to_char(d."expectedCloseAt", 'YYYY-MM'), ${FORECAST_NONE_KEY})`
        : groupBy === "owner" ? Prisma.sql`COALESCE(d."ownerUserId", ${FORECAST_NONE_KEY})`
          : Prisma.sql`COALESCE(d."teamId", ${FORECAST_NONE_KEY})`;
    const agg = await prisma.$queryRaw<{ key: string; n: number; value: bigint; weighted: bigint }[]>`
      SELECT ${bucket} AS "key", count(*)::int AS "n",
             COALESCE(sum(d."valueSatang"), 0)::bigint AS "value",
             COALESCE(sum(round(d."valueSatang"::numeric * COALESCE(d."probabilityOverride", s."probability") / 100)), 0)::bigint AS "weighted"
        FROM "CrmDeal" d JOIN "CrmStage" s ON s."id" = d."stageId"
       WHERE ${andSql(AND)}
       GROUP BY 1`;
    const acc = new Map<string, { valueSatang: number; weightedSatang: number; count: number }>(agg.map((g) => [g.key, { valueSatang: Number(g.value), weightedSatang: Number(g.weighted), count: g.n }]));
    const keys = [...acc.keys()];
    let labels = new Map<string, string>();
    if (groupBy === "owner") labels = await userNames(ctx, keys);
    if (groupBy === "team") {
      const teams = await prisma.team.findMany({ where: { tenantId: ctx.tenantId, id: { in: keys.filter((k) => k !== FORECAST_NONE_KEY) } }, select: { id: true, name: true } });
      labels = new Map(teams.map((t) => [t.id, t.name]));
    }
    const rows: ForecastRow[] = keys
      .map((key) => ({
        key,
        label:
          groupBy === "month" ? formatThaiMonth(key)
            : key === FORECAST_NONE_KEY ? (groupBy === "owner" ? "ยังไม่มีผู้ดูแล" : "ไม่มีทีม")
              : (labels.get(key) ?? "ไม่ทราบชื่อ"),
        ...acc.get(key)!,
      }))
      .sort((x, y) => (x.key === FORECAST_NONE_KEY ? 1 : y.key === FORECAST_NONE_KEY ? -1 : x.key.localeCompare(y.key)));
    return { groupBy, rows };
  });
}

/** ดีล 360 (ภาพ 03): หัว · stepper ขั้น · รายการ (+ป้ายราคาเปลี่ยน) · ประวัติขั้น · บริษัท · ผู้ติดต่อ · ผู้ร่วม · เอกสาร · ไทม์ไลน์ */
export async function getDeal360(ctx: DealsCtx, actor: MemberActor, id: string): Promise<Deal360 & { kanbanCards: DealKanbanCard[] } /* CRM C1.6 ▸ การ์ดบอร์ดงานของดีล ◂ */> {
  return crmScope(async () => {
    const a = await enter(ctx, actor);
    const did = str(id);
    // AUDIT-CLASS X1: อ่านผ่าน dealWhere — ดีลของระบบ/ร้านอื่น = ไม่พบ (ข้อความไม่สะท้อนข้อมูลของเขา)
    const deal = did ? await prisma.crmDeal.findFirst({ where: { AND: [await dealWhere(ctx, a), { id: did }] } }) : null;
    if (!deal) throw fail("NOT_FOUND", NOT_FOUND_MSG);
    const [pipe, lineRows, hist, contact, company, lostReason, acts] = await Promise.all([
      loadPipeline(ctx, deal.pipelineId),
      prisma.crmDealLine.findMany({ where: { dealId: deal.id }, orderBy: [{ sortOrder: "asc" }, { id: "asc" }] }),
      prisma.crmDealStageHistory.findMany({ where: { dealId: deal.id, tenantId: ctx.tenantId }, orderBy: [{ enteredAt: "desc" }, { id: "desc" }], take: 200 }),
      prisma.crmContact.findFirst({ where: { AND: [await contactWhere(ctx, a), { id: deal.contactId }] }, select: { id: true, name: true } }),
      deal.companyId ? companies.companyRefsInTx(prisma, coCtx(ctx), a, [deal.companyId]).then((r) => r[0] ?? null) : Promise.resolve(null),
      deal.lostReasonId ? prisma.crmLostReason.findFirst({ where: { ...identityScope(ctx), id: deal.lostReasonId }, select: { id: true, label: true } }) : Promise.resolve(null),
      prisma.crmActivity.findMany({ where: { AND: [await activityWhere(ctx, a), { dealId: deal.id }] }, orderBy: [{ createdAt: "desc" }], take: 30, select: { id: true, type: true, title: true, createdAt: true, doneAt: true, dueAt: true } }),
    ]);
    const pids = lineRows.map((l) => l.productId).filter((x): x is string => !!x);
    const prices = pids.length ? await inventoryItems(ctx, pids) : new Map<string, { priceSatang: number }>();
    const lines: DealLineDto[] = lineRows.map((l) => {
      const qty = l.qty.toNumber();
      const cur = l.productId ? (prices.get(l.productId)?.priceSatang ?? null) : null;
      return {
        id: l.id,
        productId: l.productId,
        name: l.name,
        qty,
        unitPriceSatang: l.unitPriceSatang,
        discountBp: l.discountBp,
        vatRateBp: l.vatRateBp,
        note: l.note,
        amountSatang: lineAmountSatang({ qty, unitPriceSatang: l.unitPriceSatang, discountBp: l.discountBp }),
        priceChanged: cur !== null && cur !== l.unitPriceSatang,
        currentPriceSatang: cur,
      };
    });
    const totals = dealTotals(lines, deal.discountBp);
    const stageIds = [...new Set(hist.flatMap((h) => [h.fromStageId, h.toStageId]).filter((x): x is string => !!x))];
    const allStages = stageIds.length ? await prisma.crmStage.findMany({ where: { ...identityScope(ctx), id: { in: stageIds } }, select: { id: true, name: true } }) : [];
    const stageName = new Map(allStages.map((s) => [s.id, s.name]));
    const people = await userNames(ctx, [deal.ownerUserId, ...deal.collaboratorUserIds, ...hist.map((h) => h.byUserId)]);
    const history: DealHistoryRow[] = hist.map((h) => ({
      id: h.id,
      fromStageId: h.fromStageId,
      fromStageName: h.fromStageId ? (stageName.get(h.fromStageId) ?? "ขั้นที่ถูกลบ") : null,
      toStageId: h.toStageId,
      toStageName: stageName.get(h.toStageId) ?? "ขั้นที่ถูกลบ",
      byUserId: h.byUserId,
      byName: h.byUserId ? (people.get(h.byUserId) ?? null) : h.bySource === "MANUAL" ? null : "ระบบ",
      bySource: h.bySource,
      enteredAt: h.enteredAt.toISOString(),
      leftAt: iso(h.leftAt),
      durationSec: h.durationSec,
      note: h.note,
    }));
    const acc = await accountFacade();
    const docIds = [deal.quotationDocId, deal.invoiceDocId].filter((x): x is string => !!x);
    const docs: DealDocRow[] = [];
    for (const d of docIds) {
      const info = await acc.docLinkInfo(ctx.tenantId, d).catch(() => null);
      if (info) docs.push({ id: info.docId, docType: info.docType, docNo: info.docNo, status: info.status, grandTotal: info.grandTotal, paidTotal: info.paidTotal });
    }
    const quotationDiffers = await quotationDiffersFor(ctx, deal, lines);
    // CRM C2.7 ▸ ธง "เอกสารบัญชีของดีลนี้ถูกยกเลิก" = แท็กของดีล (ไม่มีคอลัมน์ · R-C.1) ◂
    const documentVoided = deal.tags.includes(DEAL_VOIDED_TAG);
    const timeline: DealTimelineItem[] = [
      ...history.map((h) => ({ at: h.enteredAt, kind: (h.fromStageId ? "STAGE" : "CREATED") as DealTimelineItem["kind"], title: h.fromStageId ? `ย้ายขั้น ${h.fromStageName} → ${h.toStageName}` : `สร้างดีลที่ขั้น ${h.toStageName}`, detail: h.byName })),
      ...acts.map((x) => ({ at: x.createdAt.toISOString(), kind: "ACTIVITY" as const, title: x.title, detail: x.doneAt ? "เสร็จแล้ว" : x.dueAt ? "ค้างอยู่" : null })),
      ...docs.map((d) => ({ at: deal.updatedAt.toISOString(), kind: "DOC" as const, title: `${d.docType === "QUOTATION" ? "ใบเสนอราคา" : d.docType === "INVOICE" ? "ใบแจ้งหนี้" : "เอกสาร"} ${d.docNo ?? "(ร่าง)"}`, detail: null })),
    ].sort((x, y) => y.at.localeCompare(x.at));
    const pending = isObj(deal.pendingLines) && Array.isArray(deal.pendingLines.lines) ? (deal.pendingLines.lines as DealLineInput[]) : null;
    return {
      deal: toDto(deal),
      pipeline: { id: pipe.id, name: pipe.name },
      stages: pipe.stages.map((s) => ({ ...stageDto(s), current: s.id === deal.stageId })),
      lines,
      pendingLines: pending,
      linesRev: linesRevOf(deal, lineRows),
      subtotalSatang: totals.subtotalSatang,
      discountSatang: totals.discountSatang,
      history,
      company: company ? { id: company.id, name: company.name } : null,
      contact: { id: deal.contactId, name: contact?.name ?? HIDDEN_CONTACT_NAME },
      owner: deal.ownerUserId ? { id: deal.ownerUserId, name: people.get(deal.ownerUserId) ?? "ผู้ใช้" } : null,
      collaborators: deal.collaboratorUserIds.map((u) => ({ id: u, name: people.get(u) ?? "ผู้ใช้" })),
      lostReason: lostReason ? { id: lostReason.id, label: lostReason.label } : null,
      docs,
      timeline,
      quotationDiffers,
      documentVoided,
      // CRM C2.7 ▸ เงินที่รับจริงของดีล (คอลัมน์ `paidSatang` ที่ `payments.ts` บวก/ลบให้ในธุรกรรมของการรับเงิน) ◂
      paidSatang: Number(deal.paidSatang ?? 0),
      daysInStage: Math.max(0, Math.floor((Date.now() - deal.stageEnteredAt.getTime()) / 86_400_000)),
      // CRM C1.6 ▸ การ์ดบอร์ดงานที่ผูกดีลนี้ (ลิงก์ DEAL · อ่านผ่าน kanban/links.listCardsForTarget — กรองบอร์ดที่ผู้ดูเห็นเอง) · มติผู้คุมงาน C1.6 ข้อ 2
      kanbanCards: await dealKanbanCards(ctx, a, deal.id),
      // ◂ CRM C1.6
    };
  });
}

/** ส่งออก CSV (AUDIT-CLASS X6: ทุกบรรทัดผ่าน `csvRow` — เซลล์ขึ้นต้น = + - @ ถูกทำให้เป็นกลาง) · ≤ DEAL_EXPORT_MAX_ROWS */
export async function exportDeals(ctx: DealsCtx, actor: MemberActor, filters: DealListInput = {}): Promise<string> {
  // CRM C5.5-fix12 ▸ RV10-4: ครอบขอบเขต memo ต่อการเรียก (crmScope) — ภาพการมองเห็นของผู้ส่งออกคิดครั้งเดียว (เดิม listWhere/dealWhere ·
  //   companyRefsInTx · contactWhere ต่างคนต่างคิด) · ทางอ่าน (บันทึกแค่ audit) ⇒ ครอบได้ตามกติกาของ request-scope ◂
  return crmScope(() => exportDealsIn(ctx, actor, filters));
}
async function exportDealsIn(ctx: DealsCtx, actor: MemberActor, filters: DealListInput): Promise<string> {
  const a = await enter(ctx, actor);
  // CRM C5.1-fix ▸ F1/F3: listWhere มี dealWhere อยู่แล้ว (ไม่ AND ซ้ำ) · มีตัวกรองฟิลด์ = นับ/เลือก id ด้วย SQL (≤ 5,000 id) ◂
  const eff = await effectiveListInput(ctx, a, { ...(filters ?? {}), cursor: null });
  const sw = Object.keys(listFieldFilters(eff)).length > 0 ? await listSqlWhere(ctx, a, eff) : null;
  const where: Prisma.CrmDealWhereInput = sw ? {} : await listWhereFrom(ctx, a, eff);
  const total = sw ? ((await prisma.$queryRaw<{ n: number }[]>`SELECT count(*)::int AS "n" FROM "CrmDeal" d WHERE ${sw}`)[0]?.n ?? 0) : await prisma.crmDeal.count({ where });
  if (total > DEAL_EXPORT_MAX_ROWS) throw fail("VALIDATION", `ผลลัพธ์มี ${total.toLocaleString("th-TH")} ดีล — ส่งออกได้ครั้งละไม่เกิน ${DEAL_EXPORT_MAX_ROWS.toLocaleString("th-TH")} ดีล กรองให้แคบลงก่อน`);
  const include = { contact: { select: { name: true } }, stage: { select: { name: true, probability: true } }, pipeline: { select: { name: true } } } as const;
  const rows = sw
    ? await (async () => {
        const ids = await pageIdsSql(sw, [{ createdAt: "asc" }, { id: "asc" }], DEAL_EXPORT_MAX_ROWS, null);
        return ids.length ? inOrder(ids, await prisma.crmDeal.findMany({ where: { id: { in: ids } }, include })) : [];
      })()
    : await prisma.crmDeal.findMany({ where, include, orderBy: [{ createdAt: "asc" }, { id: "asc" }], take: DEAL_EXPORT_MAX_ROWS });
  // CRM C5.5-fix10 ▸ FX7-1: ชื่อตามการมองเห็นของผู้ส่งออก (เหมือนการ์ด/ดีล 360) · บริษัทที่มองไม่เห็น = ช่องว่าง (เหมือนไม่ผูกบริษัท) ◂
  const [owners, cos, seen] = await Promise.all([
    userNames(ctx, rows.map((r) => r.ownerUserId)),
    companyNames(ctx, a, rows.map((r) => r.companyId)),
    visibleContactIds(ctx, a, rows.map((r) => r.contactId)),
  ]);
  const header = ["ชื่อดีล", "บริษัท", "ผู้ติดต่อ", "pipeline", "ขั้น", "สถานะ", "มูลค่า (บาท)", "หมวดพยากรณ์", "โอกาสปิด (%)", "วันที่คาดว่าจะปิด", "ผู้ดูแล", "แท็ก", "เพิ่มเมื่อ"];
  const out = [csvRow(header)];
  for (const r of rows) {
    out.push(
      csvRow([
        r.title,
        r.companyId ? (cos.get(r.companyId) ?? "") : "",
        seen.has(r.contactId) ? (r.contact?.name ?? "") : HIDDEN_CONTACT_NAME,
        r.pipeline?.name ?? "",
        r.stage?.name ?? "",
        DEAL_KIND_LABEL[r.kind as DealKind],
        r.valueSatang / 100,
        FORECAST_CATEGORY_LABEL[r.forecastCategory as ForecastCategory],
        r.probabilityOverride ?? r.stage?.probability ?? 0,
        dayKey(r.expectedCloseAt) ?? "",
        r.ownerUserId ? (owners.get(r.ownerUserId) ?? "") : "",
        r.tags.join(" "),
        dayKey(thaiDayUtc(r.createdAt) ?? null) ?? "",
      ]),
    );
  }
  await writeAudit({ tenantId: ctx.tenantId, actorId: actorIdOf(ctx), action: "crm.deal.export", targetType: "CrmDeal", after: { rows: rows.length } });
  return out.join("\n");
}

// ═════════════════════════ ตัวเลือกของหน้าจอ (อ่านอย่างเดียว · ค้นฝั่งเซิร์ฟเวอร์) ═════════════════════════

/** pipeline ของระบบนี้ (ที่ยังใช้งาน) พร้อมขั้น — ตัวเลือกบนกระดาน/ฟอร์มเพิ่มดีล */
export async function pipelineOptions(ctx: DealsCtx, actor: MemberActor): Promise<PipelineDto[]> {
  await enter(ctx, actor);
  const rows = await prisma.crmPipeline.findMany({ where: { ...identityScope(ctx), archivedAt: null }, include: { stages: { orderBy: [{ sortOrder: "asc" }, { id: "asc" }] } }, orderBy: [{ isDefault: "desc" }, { sortOrder: "asc" }, { createdAt: "asc" }], take: 50 });
  return rows.map(pipelineDto);
}

/** เหตุผลที่แพ้ที่ยังใช้งาน — โมดัล "แพ้" */
export async function lostReasonOptions(ctx: DealsCtx, actor: MemberActor): Promise<{ id: string; label: string }[]> {
  await enter(ctx, actor);
  return prisma.crmLostReason.findMany({ where: { ...identityScope(ctx), active: true }, select: { id: true, label: true }, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }], take: 100 });
}

/** ผู้ดูแลที่เลือกได้ (คนของร้าน) */
export async function ownerOptions(ctx: DealsCtx, actor: MemberActor): Promise<{ id: string; name: string }[]> {
  const a = await enter(ctx, actor);
  return companies.ownerOptions(coCtx(ctx), a);
}

/**
 * native C2a ▸ คนที่รับเป็นผู้ดูแลได้จริง: อยู่ใน `ownerOptions` และรับคำเชิญแล้ว + ใช้ CRM ได้ (`mentionOptions` — ไม่รวมตัวเอง จึงเติมตัวเอง)
 * ชื่อที่ตั้งเป็นอีเมล = "ผู้ใช้" (ไม่คืนข้อมูลติดต่อของพนักงาน) · หน้าเว็บยังใช้ `ownerOptions` เดิม ◂
 */
export async function assignableOwners(ctx: DealsCtx, actor: MemberActor): Promise<{ id: string; name: string; me: boolean }[]> {
  const a = await enter(ctx, actor);
  const [all, crm] = await Promise.all([companies.ownerOptions(coCtx(ctx), a), mentionOptions(ctx, a)]);
  const ok = new Set([a.userId, ...crm.map((m) => m.id)]);
  return all.filter((o) => ok.has(o.id)).map((o) => ({ id: o.id, name: shownName(o.name), me: o.id === a.userId }));
}

/** บริษัทที่ผู้ติดต่อคนนี้อยู่ (ลิงก์ที่ยังใช้งาน) — ช่องเลือกบริษัทของฟอร์มเพิ่มดีล */
export async function contactCompanyOptions(ctx: DealsCtx, actor: MemberActor, contactId: string): Promise<{ id: string; name: string; primary: boolean }[]> {
  const a = await enter(ctx, actor);
  const cid = str(contactId);
  if (!cid) return [];
  const contact = await prisma.crmContact.findFirst({ where: { AND: [await contactWhere(ctx, a), { id: cid }] }, select: { id: true } });
  if (!contact) return [];
  const links = await prisma.crmCompanyContact.findMany({ where: { contactId: contact.id, endedAt: null }, select: { companyId: true, isPrimary: true } });
  const cos = await companies.companyRefsInTx(prisma, coCtx(ctx), a, links.map((l) => l.companyId), { live: true });
  const primary = new Set(links.filter((l) => l.isPrimary).map((l) => l.companyId));
  return cos.map((c) => ({ id: c.id, name: c.name, primary: primary.has(c.id) })).sort((x, y) => Number(y.primary) - Number(x.primary));
}

/** ชื่อบริษัท (สำหรับเติมฟอร์มจาก ?companyId=) — ต้องมองเห็นได้และยังใช้งาน */
export async function companyRef(ctx: DealsCtx, actor: MemberActor, companyId: string): Promise<{ id: string; name: string } | null> {
  const a = await enter(ctx, actor);
  const id = str(companyId);
  if (!id) return null;
  const [co] = await companies.companyRefsInTx(prisma, coCtx(ctx), a, [id], { live: true });
  return co ?? null;
}

/** ผู้ติดต่อหลักของบริษัท (เติมฟอร์มเพิ่มดีลจากบริษัท 360) */
export async function companyContactOptions(ctx: DealsCtx, actor: MemberActor, companyId: string): Promise<{ id: string; name: string }[]> {
  const a = await enter(ctx, actor);
  const co = await companyRef(ctx, a, companyId);
  if (!co) return [];
  const links = await prisma.crmCompanyContact.findMany({ where: { companyId: co.id, endedAt: null }, orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }], select: { contactId: true }, take: 50 });
  const rows = await prisma.crmContact.findMany({ where: { AND: [await contactWhere(ctx, a), { id: { in: links.map((l) => l.contactId) }, mergedIntoId: null, archivedAt: null }] }, select: { id: true, name: true } });
  const order = new Map(links.map((l, i) => [l.contactId, i]));
  return rows.sort((x, y) => (order.get(x.id) ?? 0) - (order.get(y.id) ?? 0));
}

/** มุมมองที่บันทึกไว้ของดีล (ของตัวเอง + ระดับทีม) */
export async function savedViewOptions(ctx: DealsCtx, actor: MemberActor): Promise<{ id: string; name: string }[]> {
  const a = await enter(ctx, actor);
  // CRM C3.2 ▸ กติกาเดียวกับ listViews (`views.ts`) — ทีมจริง ไม่ใช่ "ทั้งร้าน" ◂
  return (await viewOptions(ctx, a, "deal")).map((v) => ({ id: v.id, name: v.name }));
}

/** ฟิลด์กำหนดเองของดีล (โมดัลเงื่อนไขก่อนเข้าขั้น · ตัวกรอง f.<key>) */
export async function dealFieldLayout(ctx: DealsCtx, actor: MemberActor): Promise<{ key: string; label: string; type: string; filterable: boolean; isSystem: boolean; choices: { value: string; label: string }[] }[]> {
  const a = await enter(ctx, actor);
  try {
    const layout = await (await engine()).listLayout(fctx(ctx, a));
    // CRM C5.4-E ▸ L6-M1: + ตัวเลือก (value/label) — หน้าต่างเงื่อนไขก่อนเข้าขั้นแสดงช่องตามชนิดฟิลด์ ◂
    return layout.sections.flatMap((s) =>
      s.fields.map((f) => ({
        key: f.key,
        label: f.label,
        type: String(f.type),
        filterable: !!f.filterable,
        isSystem: !!f.isSystem,
        choices: (f.options?.choices ?? []).map((c) => ({ value: c.value, label: c.label })),
      })),
    );
  } catch {
    return [];
  }
}

// ═════════════════════════ ทางเข้าของ v1 (`service.ts` — ลายเซ็นเดิม) ═════════════════════════
//   ผู้เรียก: หน้า/ฟอร์มรุ่นเก่า (actions.ts ตรวจ assertCan แล้ว) · เครื่องมือเดิม — ไม่มี actor ⇒ ขอบเขต = ร้าน + ระบบ ·
//   v1 ไม่เคยบังคับเหตุผลที่แพ้/จำกัดการย้ายออกจากขั้นปิด ⇒ ทางนี้คงพฤติกรรมนั้น (เงื่อนไขก่อนเข้าขั้นยังบังคับ)

export async function createDealFromLegacy(
  ctx: { tenantId: string; systemId: string },
  input: { contactId: string; pipelineId: string; stageId: string; title: string; valueSatang: number; expectedCloseAt?: Date | null },
): Promise<{ id: string }> {
  const c: DealsCtx = { tenantId: ctx.tenantId, systemId: ctx.systemId, actorUserId: null };
  try {
    await resolveSystem(c);
    const v = Math.max(0, Math.round(Number(input?.valueSatang) || 0));
    const dto = await createCore(c, null, { contactId: input.contactId, pipelineId: input.pipelineId, stageId: input.stageId, title: input.title, valueSatang: v, expectedCloseAt: input.expectedCloseAt ?? null }, { legacy: true });
    return { id: dto.id };
  } catch (e) {
    throw mapError(e);
  }
}

export async function moveDealFromLegacy(ctx: { tenantId: string; systemId: string }, dealId: string, stageId: string): Promise<void> {
  const c: DealsCtx = { tenantId: ctx.tenantId, systemId: ctx.systemId, actorUserId: null };
  await resolveSystem(c);
  await moveCore(c, null, dealId, { stageId }, { legacy: true });
}

export async function issueQuotationFromLegacy(ctx: { tenantId: string; systemId: string }, dealId: string): Promise<QuoteResult> {
  const c: DealsCtx = { tenantId: ctx.tenantId, systemId: ctx.systemId, actorUserId: null };
  await resolveSystem(c);
  try {
    return await quoteCore(c, null, dealId, {});
  } catch (e) {
    if (e instanceof DealsError && e.code === "NOT_FOUND") return { ok: false, reason: "ไม่พบดีล" };
    throw e;
  }
}

// CRM C1.8 ▸ ทางเข้าของสะพาน (composition root `src/lib/platform/crm-bridges/`) — ไม่มี actor คน · ผู้เรียกตัดสินประตู
//   (uiVersion 2 · bridgesEnabled) มาก่อนแล้ว · AUDIT-CLASS X1: ทุกคำสั่งผูกร้าน + ระบบที่ resolve ใหม่ (resolveSystem)

/** ธงของการย้ายจากสะพาน: `ref` = กุญแจของเหตุการณ์ต้นทาง (หนึ่งธง = ย้ายได้ครั้งเดียว) · `title` = หัวเรื่องกิจกรรม AUTO (ไม่มีข้อมูลบุคคล) */
type BridgeMoveFlag = { ref: string; title: string };

/**
 * `account.quotation.responded` → ดีลที่เปิดอยู่ของระบบนี้ที่ `quotationDocId` = ใบนั้น ย้ายไปขั้นที่ pipeline ตั้งไว้
 * (`stageOnQuoteAcceptedId` / `stageOnQuoteRejectedId` · ไม่ได้ตั้ง = ไม่ย้าย) ผ่าน moveCore (แถวประวัติ + `crm.deal.stage.changed` ใน tx เดียว)
 * AUDIT-CLASS X4: ครั้งเดียวต่อ (เอกสาร, คำตอบ) — ธง `account.quotation.responded#<docId>#<A|R>` ปักใน tx เดียวกับการย้าย
 * คืนจำนวนดีลที่ย้ายจริง
 */
export async function applyQuotationResponse(ctx: { tenantId: string; systemId: string }, input: { documentId: string; accepted: boolean }): Promise<number> {
  const c: DealsCtx = { tenantId: ctx.tenantId, systemId: ctx.systemId, actorUserId: null };
  const docId = str(input?.documentId);
  if (!docId) return 0;
  await resolveSystem(c);
  const rows = await prisma.crmDeal.findMany({
    where: { ...identityScope(c), quotationDocId: docId, kind: "OPEN" },
    select: { id: true, ownerUserId: true, collaboratorUserIds: true, pipeline: { select: { stageOnQuoteAcceptedId: true, stageOnQuoteRejectedId: true } } },
    orderBy: { id: "asc" },
  });
  let moved = 0;
  let firstError: unknown = null;
  for (const d of rows) {
    const stageId = input.accepted ? d.pipeline.stageOnQuoteAcceptedId : d.pipeline.stageOnQuoteRejectedId;
    // CRM C5.4-E ▸ L6-M4: ลูกค้าตอบใบเสนอราคาแต่ไม่มีการย้ายอัตโนมัติ (ไม่ได้ตั้งขั้นปลายทาง) ⇒ ยังต้องบอกผู้ดูแล "ลูกค้าตอบกลับ"
    //   (เดิมเงียบ — แจ้งเฉพาะตอนดีลถูกย้าย) · ย้ายได้ = ข้อความเดิมของ C2.7 ด้านล่าง ◂
    if (!stageId) {
      await (await import("./notify-senders")).customerRepliedOnDeal(c, d);
      continue;
    }
    const flag: BridgeMoveFlag = {
      ref: `account.quotation.responded#${docId}#${input.accepted ? "A" : "R"}`,
      title: input.accepted ? "ลูกค้าตอบรับใบเสนอราคา — ย้ายดีลตามขั้นที่ตั้งไว้" : "ลูกค้าปฏิเสธใบเสนอราคา — ย้ายดีลตามขั้นที่ตั้งไว้",
    };
    // ดีลหนึ่งย้ายไม่ได้ (เงื่อนไขของขั้น/ชนกัน) ต้องไม่ขวางดีลอื่นของใบเดียวกัน — ล้มตัวแรกโยนต่อท้ายสุด (ผู้เรียกบันทึก WARN)
    try {
      const out = await moveCore(c, null, d.id, { stageId }, { flag });
      if (out.changed) {
        moved += 1;
        // CRM C2.7 ▸ แจ้งเจ้าของดีล 1 ใบต่อ (เอกสาร, คำตอบ) — ผูกกับ "การย้ายที่เกิดจริง" ซึ่งธงของ moveCore การันตีว่าเกิดครั้งเดียว
        //   AUDIT-CLASS X8: ข้อความไทยกลาง ๆ + id ล้วน (ไม่มีชื่อลูกค้า/เบอร์/อีเมล/ชื่อดีล/เลขที่เอกสาร) ◂
        await notifyQuoteResponse(c, out.deal.id, out.deal.ownerUserId, input.accepted);
      }
    } catch (e) {
      // เงื่อนไขของขั้นปลายทางไม่ครบ = ส่งซ้ำก็ไม่ผ่าน ⇒ บันทึก WARN (id ล้วน · AUDIT-CLASS X8) แล้วไปดีลถัดไป — ไม่ใช่ความล้มชั่วคราว
      if (e instanceof DealsError && (e.code === "STAGE_REQUIREMENTS" || e.code === "VALIDATION" || e.code === "NOT_FOUND")) {
        await logOps("WARN", "crm", `ย้ายดีลตามคำตอบใบเสนอราคาไม่ได้ (${e.code}) — ดีล ${d.id} · เอกสาร ${docId} · ขั้น ${stageId}`, { tenantId: c.tenantId });
        await (await import("./notify-senders")).customerRepliedOnDeal(c, d); // CRM C5.4-E ▸ ย้ายไม่ได้ก็ต้องบอกผู้ดูแลว่าลูกค้าตอบแล้ว ◂
        continue;
      }
      firstError ??= e;
    }
  }
  if (firstError) throw firstError;
  return moved;
}

/** CRM C2.7 ▸ แจ้งเตือนในแอปให้เจ้าของดีล (ไม่มีเจ้าของ = ไม่แจ้ง) — ล้มแล้วไม่ย้อนการย้าย (WARN แล้วไปต่อ) */
async function notifyQuoteResponse(ctx: DealsCtx, dealId: string, ownerUserId: string | null, accepted: boolean): Promise<void> {
  if (!ownerUserId) return;
  try {
    await prisma.appNotification.create({
      data: {
        tenantId: ctx.tenantId,
        recipientUserId: ownerUserId,
        title: accepted ? "ลูกค้าตอบรับใบเสนอราคาแล้ว" : "ลูกค้าปฏิเสธใบเสนอราคา",
        body: `ดีลถูกย้ายไปขั้นที่ตั้งไว้ในไปป์ไลน์แล้ว — เปิดดูได้ที่ /app/sys/${ctx.systemId}/crm/deals/${dealId}`,
      },
    });
  } catch (e) {
    await logOps("WARN", "crm", `แจ้งเตือนคำตอบใบเสนอราคาไม่สำเร็จ — ดีล ${dealId}`, { tenantId: ctx.tenantId, detail: e instanceof Error ? `${e.name}: ${e.message}` : String(e) });
  }
}

/**
 * `account.document.issued` (ใบแจ้งหนี้ที่แปลงมาจากใบเสนอราคาของดีล) → `CrmDeal.invoiceDocId` ของดีลในระบบนี้
 * AUDIT-CLASS X4: conditional updateMany (`invoiceDocId IS NULL`) ต่อดีลใต้ล็อกแถว ⇒ ส่งซ้ำ/พร้อมกัน = เขียนครั้งเดียว + event ครั้งเดียว
 * ดีลที่มีใบแจ้งหนี้อยู่แล้ว = ไม่ทับ · คืนจำนวนดีลที่ผูก
 */
export async function linkInvoiceFromBridge(ctx: { tenantId: string; systemId: string }, input: { quotationDocId: string; invoiceDocId: string }): Promise<number> {
  const c: DealsCtx = { tenantId: ctx.tenantId, systemId: ctx.systemId, actorUserId: null };
  const qt = str(input?.quotationDocId);
  const inv = str(input?.invoiceDocId);
  if (!qt || !inv) return 0;
  await resolveSystem(c);
  const rows = await prisma.crmDeal.findMany({ where: { ...identityScope(c), quotationDocId: qt, invoiceDocId: null }, select: { id: true }, orderBy: { id: "asc" } });
  let linked = 0;
  for (const d of rows) {
    const done = await prisma.$transaction(async (tx) => {
      await lockDealRows(tx, c, [d.id]);
      const n = await tx.crmDeal.updateMany({ where: { ...identityScope(c), id: d.id, quotationDocId: qt, invoiceDocId: null }, data: { invoiceDocId: inv } });
      if (n.count !== 1) return false;
      await emitDeal(tx, c, EVT.updated, d.id, `invoice-${inv}`, { dealId: d.id, changedKeys: ["invoiceDocId"], documentId: inv });
      return true;
    }, TX_OPTS);
    if (done) {
      linked += 1;
      await audit(c, "crm.deal.invoice.link", d.id, { after: { invoiceDocId: inv, via: "account.document.issued" } });
    }
  }
  return linked;
}
// ◂ CRM C1.8

// CRM C2.7 ▸ ทางเดินเงิน: ป้าย "ต่างจากใบเสนอราคา" · ออกใบแจ้งหนี้อัตโนมัติตอนชนะ · ชนะอัตโนมัติเมื่อจ่ายครบ
//   (ตารางเงิน/ตัวรับ event อยู่ที่ `payments.ts` + `platform/crm-bridges/money.ts` — ที่นี่มีเฉพาะสิ่งที่เป็นของ "ดีล")

/**
 * ประตูเขียน `CrmDeal.wonValueSatang` ให้ "ทางเดินเงิน" (`payments.ts`) ใช้ในธุรกรรมของมันเอง
 * 🔴 ทำไมต้องอยู่ไฟล์นี้: คอลัมน์ที่ควบคุมของดีล (มูลค่า · ขั้น · ชนิด · มูลค่าตอนชนะ …) เขียนได้จาก `crm/deals*.ts`
 *    เท่านั้น (ข้อสอบ C1.5-S0.8) — ผู้เรียกถือ advisory lock ของดีล + ล็อกแถวไว้แล้ว ที่นี่จึงเป็นการเขียนค่าเดียว
 * null = ยังไม่มีเงินเข้าเลย ⇒ กลับไปเป็น "ไม่มีมูลค่าที่รับจริง" (R-E.7)
 */
export async function setWonValueInTx(
  tx: Prisma.TransactionClient,
  ctx: { tenantId: string; systemId: string },
  dealId: string,
  wonValueSatang: bigint | null,
): Promise<void> {
  await tx.crmDeal.updateMany({ where: { id: dealId, tenantId: ctx.tenantId, systemId: ctx.systemId }, data: { wonValueSatang } });
}

/** §11.3: รายการของดีลต่างจากใบเสนอราคาที่ออกไปแล้วไหม (ป้ายบนดีล 360 · ด่านของ `issueInvoice`) */
export async function quotationDiffers(ctx: DealsCtx, actor: MemberActor, dealId: string): Promise<boolean> {
  const a = await enter(ctx, actor);
  const deal = await loadDeal(ctx, a, dealId);
  return quotationDiffersFor(ctx, deal);
}

/**
 * `crm.deal.won` → pipeline ที่ตั้ง `autoInvoiceOnWon` = ออกใบแจ้งหนี้ให้ดีลนั้น **ใบเดียว**
 * AUDIT-CLASS X4: `issueInvoice` ถือ advisory lock ต่อดีลและคืนใบเดิมเมื่อมี `invoiceDocId` แล้ว ⇒ ส่งซ้ำ/พร้อมกัน = ใบเดียว
 * AUDIT-CLASS X9: audit `crm.deal.invoice.auto` (actorType SYSTEM) · ออกไม่ได้ (ยังไม่เชื่อมบัญชี/รายการต่าง) = โยนให้ผู้เรียก WARN —
 *   ดีลยังชนะตามปกติ (การออกบิลเป็น "ของแถม" ของการชนะ ไม่ใช่เงื่อนไข)
 */
export async function autoInvoiceOnWonFromBridge(ctx: { tenantId: string; systemId: string }, input: { dealId: string }): Promise<{ docId: string | null; created: boolean }> {
  const c: DealsCtx = { tenantId: ctx.tenantId, systemId: ctx.systemId, actorUserId: null };
  const dealId = str(input?.dealId);
  if (!dealId) return { docId: null, created: false };
  await resolveSystem(c);
  const deal = await prisma.crmDeal.findFirst({ where: { ...identityScope(c), id: dealId }, select: { id: true, kind: true, invoiceDocId: true, pipeline: { select: { autoInvoiceOnWon: true } } } });
  if (!deal || deal.kind !== "WON" || !deal.pipeline.autoInvoiceOnWon) return { docId: null, created: false };
  if (deal.invoiceDocId) return { docId: deal.invoiceDocId, created: false };
  const out = await invoiceCore(c, null, deal.id);
  if (out.created) await audit(c, "crm.deal.invoice.auto", deal.id, { after: { docId: out.docId, via: "crm.deal.won" } });
  return out;
}

/**
 * เงินเข้าครบ → pipeline ที่ตั้ง `autoWonOnPaid` ย้ายดีลไปขั้นชนะ **ครั้งเดียวต่อดีล**
 * AUDIT-CLASS X4: ใช้ธงของสะพาน (`moveCore` + กิจกรรม AUTO `sourceRef`) ⇒ ยิงซ้ำ/พร้อมกันกี่รอบก็ย้ายครั้งเดียว
 * AUDIT-CLASS X9: audit `crm.deal.won.auto` (actorType SYSTEM — ไม่ผูกกับพนักงานที่บังเอิญกดปุ่มผูกบิล)
 */
export async function autoWinOnPaidFromBridge(ctx: { tenantId: string; systemId: string }, input: { dealId: string }): Promise<{ won: boolean }> {
  const c: DealsCtx = { tenantId: ctx.tenantId, systemId: ctx.systemId, actorUserId: null };
  const dealId = str(input?.dealId);
  if (!dealId) return { won: false };
  await resolveSystem(c);
  const deal = await prisma.crmDeal.findFirst({
    where: { ...identityScope(c), id: dealId },
    select: { id: true, kind: true, valueSatang: true, paidSatang: true, pipelineId: true, invoiceDocId: true, quotationDocId: true, pipeline: { select: { autoWonOnPaid: true } } },
  });
  if (!deal || deal.kind !== "OPEN" || !deal.pipeline.autoWonOnPaid) return { won: false };
  // CRM C5.4-C ▸ L2-m2 (มติผู้คุมงาน 5 · Q14 ค้าง): เงินที่รับ (รวม VAT · รวม WHT ที่ปิดยอด) เทียบกับ **ยอดของเอกสารหลัก**
  //   (ใบแจ้งหนี้ก่อน ไม่งั้นใบเสนอราคา · ยอดก่อนหักมัดจำ − ใบลดหนี้ที่ยังมีผล) — เดิมเทียบกับมูลค่าดีลก่อน VAT ⇒ ชนะเองทั้งที่ยังค้าง VAT
  //   ดีลที่ไม่มีเอกสาร (เงินจากบิลหน้าร้าน) = มูลค่าดีลเหมือนเดิม · อ่านเอกสารไม่ได้ = ไม่ชนะเอง (ไม่เดา) ◂
  const anchor = deal.invoiceDocId ?? deal.quotationDocId;
  let need: bigint;
  if (anchor) {
    const b = await (await accountFacade()).docWonBasis(c.tenantId, anchor).catch(() => null);
    if (!b) return { won: false };
    need = BigInt(Math.max(0, b.vatIncl - b.creditVatIncl));
  } else need = BigInt(Math.max(0, deal.valueSatang));
  if (need <= BigInt(0) || deal.paidSatang < need) return { won: false };
  const stage = await prisma.crmStage.findFirst({ where: { ...identityScope(c), pipelineId: deal.pipelineId, kind: "WON" }, orderBy: [{ sortOrder: "asc" }, { id: "asc" }], select: { id: true } });
  if (!stage) return { won: false };
  const flag: BridgeMoveFlag = { ref: `crm.deal.paid.autowon#${deal.id}`, title: anchor ? "รับเงินครบตามเอกสารของดีล — ย้ายดีลไปขั้นชนะอัตโนมัติ" : "รับเงินครบตามมูลค่าดีล — ย้ายดีลไปขั้นชนะอัตโนมัติ" };
  const out = await moveCore(c, null, deal.id, { stageId: stage.id }, { flag });
  if (out.changed) await audit(c, "crm.deal.won.auto", deal.id, { after: { stageId: stage.id, paidSatang: Number(deal.paidSatang), valueSatang: deal.valueSatang, requiredSatang: Number(need) } });
  return { won: out.changed };
}
// ◂ CRM C2.7

// CRM C2.10 ▸ ดีลนิ่ง — งานรายวัน `crm.deals.stale` (พิมพ์เขียว §7.5 "stale 06:00 ไทย") + "สรุปดีลที่ต้องดู" รายวัน
//
// 🔴 **ไม่มีคอลัมน์ธง** (R-C.1: ใบนี้ไม่มี migration): ธง "ประกาศไปแล้ว" คือ **คีย์กันซ้ำของ OutboxEvent**
//    `crm.deal.stale#<days>#<dealId>#<(lastActivityAt ?? stageEnteredAt).toISOString()>`
//    ซึ่งเป็น **คีย์เดียวกันเป๊ะ** กับที่ตัวตามเก็บรายวันของ C2.1 (`automation.ts#cronCandidatePages`) สร้าง
//    ⇒ ได้สามอย่างฟรี: (ก) 1 ใบต่อ "ช่วงที่นิ่ง" (emitOutbox กันซ้ำที่ (tenantId, idempotencyKey))
//       (ข) มีกิจกรรมใหม่ = จุดยึดขยับ = เริ่มช่วงใหม่ ประกาศได้อีกครั้ง
//       (ค) **C2.1 กับ C2.10 ไม่มีทางทำให้กฎเดียวกันทำงานสองรอบ** (AutomationRun กันซ้ำที่ (ruleId, eventKey))
//    นี่คือบทเรียนตรงข้ามของ `crm.score.threshold` ที่ C2.8 ต้องถอด cron ออกเพราะคีย์สองทางไม่ตรงกัน
// 🔴 `stalledAt` (คอลัมน์ที่มีอยู่แล้วตั้งแต่ C1.5 · ตัวล้างคือ `activities.ts#touchDeal`) ถูก **ปัก** ที่นี่ —
//    ก่อนใบนี้ไม่มีใครปักเลย ⇒ ตัวกรอง "ดีลนิ่ง" ของหน้ารายการ (C1.5) และบล็อก "ดีลที่ต้องดู" ของหน้าแรก (C1.11)
//    ว่างเปล่าตลอด · ปักด้วย conditional update (`stalledAt IS NULL`) ⇒ ยิงซ้อนกี่รอบก็ค่าเดียว
// 🔴 AUDIT-CLASS X4/X5: ยิงพร้อมกันหลายรอบ = event ใบเดียว + สรุปใบเดียว (คีย์ outbox + กันซ้ำรายวันของ
//    `notifications.ts`) · รอบที่ตายกลางทางถูกซ่อมโดยรอบถัดไป (ไม่มีสถานะปลายทางถูกเขียนก่อนงานเสร็จ)
// 🔴 R-E.14: เฉพาะระบบ `settings.crm.uiVersion = 2` (กรองใน SQL) — ระบบรุ่น 1 ไม่ถูกแตะเลย

/** ตัวเลือกของงานกวาดดีลนิ่ง (`tenantIds`/`systemIds` = ขอบเขต · งานรายวันไม่ส่งมา · ข้อสอบส่งเสมอ) */
export type MarkStaleOpts = {
  now?: Date;
  tenantIds?: string[];
  systemIds?: string[];
  deps?: CrmNotifyDeps;
  deadline?: number;
  signal?: AbortSignal;
};

export type MarkStaleResult = { marked: number; digests: number; cutOff: boolean };

const STALE_PAGE = 500;
/** เพดานรหัสดีลที่ใช้นับ "กี่ใบที่คนนี้เห็น" ในคิวรีเดียว (สรุปคือจำนวน ไม่ใช่รายงาน) */
const STALE_DIGEST_MAX = 1_000;

type StaleRow = { id: string; ownerUserId: string | null; teamId: string | null };

/** ระบบ CRM ที่เปิด uiVersion 2 ในขอบเขตที่ขอ (R-E.14 — กรองใน SQL ไม่ใช่ใน JS) */
async function staleSystems(tenantIds?: string[], systemIds?: string[]): Promise<{ id: string; tenantId: string; settings: unknown }[]> {
  return prisma.appSystem.findMany({
    where: {
      type: "CRM",
      settings: { path: ["crm", "uiVersion"], equals: 2 },
      ...(tenantIds ? { tenantId: { in: tenantIds } } : {}),
      ...(systemIds ? { id: { in: systemIds } } : {}),
    },
    select: { id: true, tenantId: true, settings: true },
  });
}

/**
 * กวาดดีลที่ "นิ่งเกินกำหนด" แล้วประกาศ 1 ใบต่อช่วงที่นิ่ง + ส่ง **สรุปใบเดียวต่อคน** (ไม่ใช่ใบต่อดีล)
 *
 * นิ่ง = kind OPEN · ยังไม่ถูกเก็บ (`archivedAt` null) · `(lastActivityAt ?? stageEnteredAt) ≤ now − staleDays`
 * โดย `staleDays` = ของขั้นนั้น (`CrmStage.staleDays`) ถ้าไม่ได้ตั้ง = ค่าของร้าน (`settings.crm.staleDaysDefault`, ปริยาย 14)
 * ผู้รับสรุป = ผู้ดูแลของดีลที่นิ่ง + หัวหน้าทีมของดีลนั้น — **กรองด้วยสิ่งที่คนนั้นเห็นจริง** (`dealWhere`) เสมอ
 */
export async function markStale(opts: MarkStaleOpts = {}): Promise<MarkStaleResult> {
  const now = opts.now instanceof Date && Number.isFinite(opts.now.getTime()) ? opts.now : new Date();
  const tenantIds = Array.isArray(opts.tenantIds) ? opts.tenantIds.filter((t) => typeof t === "string" && t) : undefined;
  const systemIds = Array.isArray(opts.systemIds) ? opts.systemIds.filter((s) => typeof s === "string" && s) : undefined;
  const out: MarkStaleResult = { marked: 0, digests: 0, cutOff: false };
  if ((tenantIds && tenantIds.length === 0) || (systemIds && systemIds.length === 0)) return out;
  const stop = () => !!opts.signal?.aborted || (typeof opts.deadline === "number" && Date.now() > opts.deadline - 500);
  const systems = await staleSystems(tenantIds, systemIds);
  const { toMemberActor } = await memberFacade();

  for (const sys of systems) {
    if (stop()) {
      out.cutOff = true;
      return out;
    }
    const scope = { tenantId: sys.tenantId, systemId: sys.id };
    const defDays = crmStaleDaysDefaultOf(sys.settings, CRM_STALE_DAYS_DEFAULT);
    const stages = await prisma.crmStage.findMany({ where: scope, select: { id: true, staleDays: true } });
    if (stages.length === 0) continue;
    // จัดขั้นเป็นกลุ่มตามจำนวนวัน ⇒ 1 คิวรีต่อกลุ่ม (ไม่ใช่ 1 คิวรีต่อขั้น และไม่กรองในหน่วยความจำ)
    const byDays = new Map<number, string[]>();
    for (const s of stages) {
      const d = Math.trunc(Number(s.staleDays ?? defDays));
      if (!Number.isInteger(d) || d <= 0) continue;
      const list = byDays.get(d) ?? [];
      list.push(s.id);
      byDays.set(d, list);
    }
    const stale: StaleRow[] = [];
    for (const [days, stageIds] of byDays) {
      const cutoff = new Date(now.getTime() - days * 86_400_000);
      for (let cursor: string | null = null; ; ) {
        if (stop()) {
          out.cutOff = true;
          break;
        }
        const rows: { id: string; stageId: string; ownerUserId: string | null; teamId: string | null; lastActivityAt: Date | null; stageEnteredAt: Date }[] = await prisma.crmDeal.findMany({
          where: {
            ...scope,
            kind: "OPEN",
            archivedAt: null,
            stageId: { in: stageIds },
            OR: [{ lastActivityAt: { lte: cutoff } }, { lastActivityAt: null, stageEnteredAt: { lte: cutoff } }],
            ...(cursor ? { id: { gt: cursor } } : {}),
          },
          orderBy: { id: "asc" },
          take: STALE_PAGE,
          select: { id: true, stageId: true, ownerUserId: true, teamId: true, lastActivityAt: true, stageEnteredAt: true },
        });
        for (const row of rows) {
          const anchor = row.lastActivityAt ?? row.stageEnteredAt;
          const key = `crm.deal.stale#${days}#${row.id}#${anchor.toISOString()}`;
          try {
            await prisma.$transaction(async (tx) => {
              // 🔴 มติผู้คุมงานรอบแก้ ข้อ 8(4): ล็อกต่อดีลแบบเดียวกับ `activities.ts#overdueSweep` — `emitOutbox`
              //    กันซ้ำที่ (tenantId, idempotencyKey) อยู่แล้ว แต่รอบที่วิ่งซ้อนกันจะชนกันที่ unique index
              //    (ทรานแซกชันหนึ่งพัง ⇒ `stalledAt` ของดีลใบนั้นไม่ถูกปักในรอบนี้ และมี WARN ใน OpsEvent ฟรี ๆ)
              //    ⇒ เข้าคิวที่ล็อก แล้วเช็กก่อนว่ามีใบของช่วงนี้อยู่แล้วหรือยัง
              await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`crm:deal-stale:${row.id}`}, 0))`;
              const already = await tx.outboxEvent.findUnique({ where: { tenantId_idempotencyKey: { tenantId: sys.tenantId, idempotencyKey: key } }, select: { id: true } });
              if (already) {
                // ช่วงนี้ประกาศไปแล้ว — ยังต้องปัก `stalledAt` ให้ครบ (รอบก่อนอาจตายหลังยิง event)
                await tx.crmDeal.updateMany({ where: { id: row.id, stalledAt: null }, data: { stalledAt: anchor } });
                return;
              }
              // AUDIT-CLASS X8: payload = รหัสล้วน (ผู้รับ event โหลดของที่ต้องใช้เองด้วยรหัส)
              await emitOutbox(tx, {
                tenantId: sys.tenantId,
                systemId: sys.id,
                type: "crm.deal.stale",
                idempotencyKey: key,
                payload: { dealId: row.id, days, stageId: row.stageId, ownerUserId: row.ownerUserId, teamId: row.teamId },
              });
              await tx.crmDeal.updateMany({ where: { id: row.id, stalledAt: null }, data: { stalledAt: anchor } });
            }, TX_OPTS);
          } catch (e) {
            // ดีลใบเดียวพลาด ห้ามตัดทั้งรอบ (รอบถัดไปเก็บได้ — คีย์ผูกกับช่วงที่นิ่ง ไม่ใช่วันที่ cron วิ่ง)
            await logOps("WARN", "crm.deals.stale", `ประกาศดีลนิ่ง ${row.id} ไม่สำเร็จ`, { tenantId: sys.tenantId, detail: e instanceof Error ? e.message.slice(0, 300) : String(e) }).catch(() => {});
            continue;
          }
          out.marked += 1;
          stale.push({ id: row.id, ownerUserId: row.ownerUserId, teamId: row.teamId });
        }
        if (rows.length < STALE_PAGE) break;
        cursor = rows[rows.length - 1]!.id;
      }
      if (out.cutOff) return out;
    }
    if (stale.length === 0) continue;

    // ── สรุป: 1 ใบต่อคน (ไม่ใช่ใบต่อดีล) ⇒ คนที่มีดีลนิ่ง 20 ใบได้ข้อความเดียวที่บอกว่า 20 ──
    const ownerIds = [...new Set(stale.map((d) => d.ownerUserId).filter((x): x is string => !!x))];
    const teamIds = [...new Set(stale.map((d) => d.teamId).filter((x): x is string => !!x))];
    const leads = teamIds.length
      ? await prisma.team.findMany({ where: { tenantId: sys.tenantId, id: { in: teamIds } }, select: { leadUserId: true } })
      : [];
    const recipients = [...new Set([...ownerIds, ...leads.map((t) => t.leadUserId).filter((x): x is string => !!x)])];
    const ids = stale.slice(0, STALE_DIGEST_MAX).map((d) => d.id);
    for (const userId of recipients) {
      if (stop()) {
        out.cutOff = true;
        return out;
      }
      const membership = await prisma.membership.findFirst({
        where: { tenantId: sys.tenantId, userId, acceptedAt: { not: null } },
        select: { role: true, unitAccess: true, permissions: true },
      });
      if (!membership) continue;
      const actor = toMemberActor(userId, membership);
      if (!crmCan(actor, "crm.deal.read")) continue;
      // AUDIT-CLASS X1: จำนวนในสรุป = จำนวนที่ **คนนี้เปิดดูได้จริง** (คิวรีเดียวต่อคน · ไม่ใช่ต่อดีล)
      const count = await prisma.crmDeal.count({ where: { AND: [await dealWhere(scope, actor), { id: { in: ids } }] } });
      if (count === 0) continue;
      // 🔴 มติผู้คุมงานรอบแก้ ข้อ 8(3): จำนวนที่นับมาจากรหัสที่ถูกตัดไว้ที่ 1,000 ใบ ⇒ ถ้าเต็มเพดานต้องบอกว่า
      //    "1000+" ไม่ใช่ "1000" (สรุปคือจำนวน ไม่ใช่รายงาน — แต่ต้องไม่โกหกว่านับครบแล้ว)
      const capped = stale.length > STALE_DIGEST_MAX && count >= STALE_DIGEST_MAX;
      const res = await notifyStaff(
        { tenantId: sys.tenantId, systemId: sys.id, actorUserId: null },
        { key: "deal.stale.digest", userIds: [userId], refType: "CrmStaleDeals", refId: sys.id, vars: { count: capped ? `${STALE_DIGEST_MAX}+` : count, systemId: sys.id }, now },
        { deps: opts.deps },
      );
      // 🔴 มติผู้คุมงานรอบแก้ ข้อ 8(2): นับ "ผู้รับที่ได้ข่าวนี้ทางใดก็ได้" — ก่อนแก้นับแต่ `inApp` ⇒ คนที่ปิด
      //    "ในแอป" แล้วรับทาง push/อีเมลไม่ถูกนับ (ตัวเลขที่รายงานต่ำกว่าความจริง)
      if (res.inApp + res.push + res.email + res.deferred > 0) out.digests += 1;
    }
  }
  return out;
}
// ◂ CRM C2.10
