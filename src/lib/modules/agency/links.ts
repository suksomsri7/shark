// ─────────────────────────────────────────────────────────────
// agency/links.ts — บริการลิงก์ขายของเอเจนซี่ฝั่งร้าน · RUN TRIPS A1.8a (ใบสั่ง ledger/trips-briefs/A1.8.md §3.1 §3.7 + มติผู้คุม รอบ 1–2 · OE-1 … OE-5 · OE-13)
// สร้าง (รหัสสุ่ม · อายุ A38 · เพดานส่วนลด A24 ตอนสร้าง) · เพิกถอน (ทางเดียว · CAS ด้วย version) · รายการ · ตัวแก้รหัสของหน้าจองสาธารณะ ·
//   ข้อมูลลิงก์ของ port ราคา (rates.ts) — กติกา "ใช้ได้" = agentLinkUsable ของ trips (ตัวเดียว)
// 🔴 ตาราง tenant ผ่าน tenantDb เท่านั้น · audit ใน tx เดียวกับการเขียน · trips ผ่าน facade แบบ lazy (trips ไม่ import agency)
// 🔴 ไม่มีรหัสตั้งเอง (OQ150) · ส่วนลดอยู่ที่แถวลิงก์ ไม่อยู่ใน URL · ไม่มีเงิน/สมุดในไฟล์นี้
// ─────────────────────────────────────────────────────────────
import { createHash } from "node:crypto";
import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { tenantDb } from "@/lib/core/db";
import { logOps } from "@/lib/core/ops";
import { evaluate, type MembershipCtx } from "@/lib/core/rbac";
import { resolveSettings, type ScopeRefs } from "@/lib/core/settings";
import { AGENCY_FAIL_MESSAGES, AGENCY_ID_RE, isPgRetryable, pgErrorCode, type AgencyErrorCode } from "./accounts-core";
import { AGENT_LINK_CODE_RE, linkDiscountWithinCap, linkExpiresAt, newLinkCode } from "./links-core";

type TripsMod = typeof import("@/lib/modules/trips");
type Db = ReturnType<typeof tenantDb>;
type Tx = Prisma.TransactionClient;

export type AgentLinkCtx = { tenantId: string; actorUserId: string };
export type AgentLinkOpts = { now?: Date };
export type AgentLinkErrorCode = AgencyErrorCode | "STATE_CONFLICT";
export type AgentLinkFail = { ok: false; code: AgentLinkErrorCode; message: string; reason?: string; capPct?: number /* TRIPS A1.8b รอบแก้ ▸ LINK_DISCOUNT_OVER_CAP: เพดานที่ใช้ตัดสินจริง (%) ◂ */ };
export type AgentLinkDTO = {
  id: string;
  code: string;
  agentAccountId: string;
  unitId: string | null;
  productKind: string | null;
  productId: string | null;
  salesUserId: string | null;
  discountBp: number | null;
  showBrand: boolean;
  active: boolean;
  expiresAt: string | null;
  revokedAt: string | null;
  revokedById: string | null;
  createdById: string | null;
  version: number;
  createdAt: string;
};

const ID = z.string().regex(AGENCY_ID_RE);
const CTX = z.object({ tenantId: ID, actorUserId: ID }).strict();
const KEY = z.string().min(8).max(128).regex(/^[A-Za-z0-9_:.-]+$/);
const CREATE = z
  .object({
    agentAccountId: ID,
    unitId: ID.optional(),
    productId: ID.optional(),
    salesUserId: ID.optional(),
    discountBp: z.number().int().min(0).max(10_000).optional(),
    showBrand: z.boolean().optional(),
    idempotencyKey: KEY,
  })
  .strict();
const REVOKE = z.object({ linkId: ID, expectedVersion: z.number().int().min(0).max(1_000_000).optional(), unitId: ID.optional() /* TRIPS A1.8b รอบแก้ ▸ หน่วยของหน้า ◂ */ }).strict();
const LIST = z.object({ agentAccountId: ID.optional() }).strict();
/** สถานะบัญชีที่ออกลิงก์ได้ (ลิงก์ของบัญชีที่ไม่ ACTIVE ใช้ไม่ได้จนบัญชีกลับมา ACTIVE) */
const ACCOUNT_LINKABLE = ["ACTIVE", "SUSPENDED", "PENDING"];
const TX_OPTS = { maxWait: 10_000, timeout: 30_000 } as const;

class Abort extends Error {
  constructor(readonly fail: AgentLinkFail) {
    super(fail.code);
  }
}
const failOf = (code: AgentLinkErrorCode, reason?: string): AgentLinkFail => ({
  ok: false,
  code,
  message: code === "STATE_CONFLICT" ? "ลิงก์ถูกแก้ไขไปแล้ว — โหลดใหม่แล้วลองอีกครั้ง" : AGENCY_FAIL_MESSAGES[code],
  ...(reason ? { reason } : {}),
});
function stop(code: AgentLinkErrorCode, reason?: string): never {
  throw new Abort(failOf(code, reason));
}
const isRec = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const isPlain = (v: unknown): v is Record<string, unknown> => isRec(v) && (Object.getPrototypeOf(v) === Object.prototype || Object.getPrototypeOf(v) === null);
function parseIn<T>(schema: z.ZodType<T>, raw: unknown): T {
  if (!isPlain(raw)) stop("VALIDATION", "BAD_INPUT");
  const p = schema.safeParse(raw);
  if (!p.success) stop("VALIDATION", "BAD_INPUT");
  return p.data;
}
const nowOf = (o: AgentLinkOpts | undefined): Date => (o?.now instanceof Date && Number.isFinite(o.now.getTime()) ? o.now : new Date());
const iso = (d: Date | null): string | null => (d instanceof Date ? d.toISOString() : null);
const tenantOf = (ctx: unknown): string | null => (isRec(ctx) && typeof ctx.tenantId === "string" && AGENCY_ID_RE.test(ctx.tenantId) ? ctx.tenantId : null);

async function safely<T>(where: string, ctx: unknown, fn: () => Promise<T>): Promise<T | AgentLinkFail> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof Abort) return e.fail;
    const code = pgErrorCode(e);
    if (isPgRetryable(code) || code === "55P03" || code === "TX_TIMEOUT") return failOf("BUSY", "LOCK");
    const err = e instanceof Error ? e : null;
    await logOps("ERROR", "agency.links", `ข้อผิดพลาดที่ไม่คาดคิดใน ${where}`, { tenantId: tenantOf(ctx) ?? undefined, detail: JSON.stringify({ where, name: err?.name ?? typeof e, code }) }).catch(() => undefined);
    return failOf("BUSY", "UNEXPECTED");
  }
}

// ═══════════════ ด่านสิทธิ์ ═══════════════
type Gate = { tenantId: string; userId: string; member: MembershipCtx; unrestricted: boolean; canManage: boolean; canRead: boolean; db: Db };
/** TRIPS A1.8b ▸ ด่านเดียวกันของตัวโหลดจอ (links-vm.ts) ◂ */
export async function agentLinkGateOf(ctx: unknown): Promise<Gate | AgentLinkFail> {
  try {
    return await gateOf(ctx);
  } catch (e) {
    if (e instanceof Abort) return e.fail;
    throw e;
  }
}
export type AgentLinkGate = Gate;
export { hasNetRates as agentHasNetRates, LINK_SELECT as AGENT_LINK_SELECT, dtoOf as agentLinkDtoOf, ACCOUNT_LINKABLE as AGENT_ACCOUNT_LINKABLE };
async function gateOf(ctx: unknown): Promise<Gate> {
  const c = CTX.safeParse(ctx);
  if (!c.success) stop("FORBIDDEN");
  const { tenantId, actorUserId } = c.data;
  const db = tenantDb({ tenantId });
  const mem = await db.membership.findFirst({ where: { tenantId, userId: actorUserId, acceptedAt: { not: null } }, select: { role: true, unitAccess: true, permissions: true } });
  if (!mem) stop("FORBIDDEN");
  const member: MembershipCtx = {
    role: mem.role,
    unitAccess: Array.isArray(mem.unitAccess) ? mem.unitAccess.filter((x): x is string => typeof x === "string") : [],
    permissions: isRec(mem.permissions) ? mem.permissions : {},
  };
  const can = (action: string) => evaluate(member, { module: "agency", action });
  const canManage = can("agency.link.manage");
  return { tenantId, userId: actorUserId, member, unrestricted: member.role === "OWNER" || member.unitAccess.includes("*"), canManage, canRead: canManage || can("agency.account.view"), db };
}
/** TRIPS A1.8b รอบแก้ ▸ หน่วยของลิงก์: unitId ของลิงก์ → หน่วยของทริป → null (ทั้งร้าน) — ตัวเดียวของบริการเพิกถอนและ canRevoke ของจอ ◂ */
export const linkUnitOf = (l: { unitId: string | null; productUnitId: string | null }): string | null => l.unitId ?? l.productUnitId ?? null;
const visible = (g: Gate, unitIds: readonly string[]) => g.unrestricted || unitIds.length === 0 || unitIds.some((u) => g.member.unitAccess.includes(u));

type LinkRow = {
  id: string; code: string; agentAccountId: string; unitId: string | null; productKind: string | null; productId: string | null; salesUserId: string | null; discountBp: number | null;
  showBrand: boolean; active: boolean; expiresAt: Date | null; revokedAt: Date | null; revokedById: string | null; createdById: string | null; version: number; createdAt: Date;
};
const LINK_SELECT = {
  id: true, code: true, agentAccountId: true, unitId: true, productKind: true, productId: true, salesUserId: true, discountBp: true,
  showBrand: true, active: true, expiresAt: true, revokedAt: true, revokedById: true, createdById: true, version: true, createdAt: true,
} as const;
const dtoOf = (l: LinkRow): AgentLinkDTO => ({
  id: l.id, code: l.code, agentAccountId: l.agentAccountId, unitId: l.unitId, productKind: l.productKind, productId: l.productId, salesUserId: l.salesUserId, discountBp: l.discountBp,
  showBrand: l.showBrand, active: l.active, expiresAt: iso(l.expiresAt), revokedAt: iso(l.revokedAt), revokedById: l.revokedById, createdById: l.createdById, version: l.version, createdAt: iso(l.createdAt) ?? "",
});
const auditInTx = (tx: Tx, g: Gate, action: string, targetId: string, after: Record<string, unknown>) =>
  tx.auditLog.create({ data: { tenantId: g.tenantId, actorType: "USER", actorId: g.userId, action, targetType: "AgentLink", targetId, after: after as Prisma.InputJsonValue } });

/** บัญชีมีการ์ดโหมด NET/MARKUP ที่ใช้อยู่ (ระดับเอเจนซี่หรือระดับชั้น) — ลิงก์ของบัญชีนี้ไม่คิดราคาเน็ต (L1 · OE-5 เตือน ไม่ปฏิเสธ) */
async function hasNetRates(db: Db, tenantId: string, acc: { id: string; tierId: string | null }, productId: string | null): Promise<boolean> {
  const rows = await db.$queryRaw<{ x: number }[]>`
    SELECT 1 AS "x" FROM "AgentRate" r JOIN "AgentRateCard" c ON c."id" = r."rateCardId" AND c."tenantId" = r."tenantId"
    WHERE r."tenantId" = ${tenantId} AND c."status" = 'ACTIVE' AND r."active" AND r."mode" IN ('NET', 'MARKUP')
      AND ((c."ownerKind" = 'AGENT' AND c."agentAccountId" = ${acc.id}) OR (c."ownerKind" = 'TIER' AND c."tierId" = ${acc.tierId}::text))
      AND (${productId}::text IS NULL OR r."productId" = ${productId}::text)
    LIMIT 1`;
  return rows.length > 0;
}

// ═══════════════ สร้าง ═══════════════
/**
 * สร้างลิงก์ขาย (agency.link.manage) — รหัสสุ่ม 22 ตัว · expiresAt = now + A38 (0 = ไม่หมด) · discountBp เกินเพดาน A24 ปัจจุบัน ⇒ VALIDATION LINK_DISCOUNT_OVER_CAP
 * กันซ้ำด้วย idempotencyKey (คีย์เดิม + เนื้อเดิม = ลิงก์เดิม · เนื้อต่าง = IDEMPOTENCY_CONFLICT) · audit ใน tx เดียวกัน · บัญชีโหมด NET/MARKUP ⇒ warnings (L1)
 */
export async function createAgentLink(
  ctx: AgentLinkCtx,
  input: { agentAccountId: string; unitId?: string; productId?: string; salesUserId?: string; discountBp?: number; showBrand?: boolean; idempotencyKey: string },
  opts: AgentLinkOpts = {},
): Promise<{ ok: true; link: AgentLinkDTO; warnings: string[]; replayed: boolean } | AgentLinkFail> {
  return safely("createAgentLink", ctx, async () => {
    const g = await gateOf(ctx);
    if (!g.canManage) stop("FORBIDDEN");
    const i = parseIn(CREATE, input);
    const now = nowOf(opts);
    const acc = await g.db.agentAccount.findFirst({ where: { id: i.agentAccountId, tenantId: g.tenantId }, select: { id: true, tierId: true, status: true, unitIds: true, identityId: true } });
    if (!acc || !visible(g, acc.unitIds)) stop("NOT_FOUND");
    if (!ACCOUNT_LINKABLE.includes(acc.status)) stop("VALIDATION", "ACCOUNT_NOT_ACTIVE");
    // TRIPS A1.8b รอบแก้ ▸ มติรอบ 6 ข้อ 7: พนักงานขายต้องเป็นสมาชิกที่ใช้งานอยู่ของบัญชีเอเจนซี่นี้ — id อื่น ⇒ VALIDATION SALES_NOT_MEMBER ◂
    //   สมาชิก = แถวสมาชิกบัญชีของร้านที่ใช้งานอยู่ หรือผู้ใช้เอเจนซี่ ACTIVE ของตัวตนเดียวกับบัญชี (ผ่านทางเข้า entry.ts · F17)
    if (i.salesUserId !== undefined) {
      const member = await g.db.agentAccountMember.findFirst({ where: { tenantId: g.tenantId, agentAccountId: acc.id, agentUserId: i.salesUserId, active: true }, select: { id: true } });
      const actor = member ? null : await (await import("./entry")).agentActorNow(i.salesUserId);
      if (!member && !(actor && acc.identityId !== null && actor.identityId === acc.identityId)) stop("VALIDATION", "SALES_NOT_MEMBER");
    }
    let unitId: string | null = i.unitId ?? null;
    if (unitId !== null) {
      const u = await g.db.businessUnit.findFirst({ where: { id: unitId, tenantId: g.tenantId, status: "ACTIVE", type: "TRIPS" }, select: { id: true } });
      if (!u) stop("NOT_FOUND");
      if (!g.unrestricted && !g.member.unitAccess.includes(unitId)) stop("NOT_FOUND");
      if (acc.unitIds.length > 0 && !acc.unitIds.includes(unitId)) stop("VALIDATION", "ACCOUNT_NOT_IN_UNIT");
    }
    let productId: string | null = null;
    let refUnit: string | null = unitId;
    if (i.productId !== undefined) {
      const p = (await g.db.$queryRaw<{ id: string; unitId: string; status: string; productType: string }[]>`
        SELECT "id", "unitId", "status", "productType"::text AS "productType" FROM "TripProduct" WHERE "id" = ${i.productId} AND "tenantId" = ${g.tenantId}`)[0];
      if (!p || p.status === "ARCHIVED" || p.productType === "LIVEABOARD" || (unitId !== null && p.unitId !== unitId)) stop("NOT_FOUND"); // TRIPS L1.5a1b ▸ M6: ไม่รับสินค้าเรือ (จน L1.12) ◂
      if (!g.unrestricted && !g.member.unitAccess.includes(p.unitId)) stop("NOT_FOUND");
      productId = p.id;
      refUnit = p.unitId;
      if (!g.unrestricted && unitId === null) {
        if (acc.unitIds.length > 0 && !acc.unitIds.includes(p.unitId)) stop("VALIDATION", "ACCOUNT_NOT_IN_UNIT");
        unitId = p.unitId; // G3: ผู้ใช้ที่ถูกจำกัดหน่วย ⇒ ลิงก์ผูกหน่วยของสินค้า
      }
    }
    // TRIPS A1.8a r2 ▸ G3 (m-2): ผู้ใช้ที่ถูกจำกัดหน่วยสร้างลิงก์ "ทุกหน่วย" ไม่ได้ — ต้องผูกหน่วยที่ตนเข้าได้ ◂
    if (!g.unrestricted && unitId === null) stop("VALIDATION", "UNIT_REQUIRED");
    // หน่วยอ้างอิงของค่าตั้ง (ชั้น UNIT ของ A24/A38): หน่วยของลิงก์ → หน่วยของสินค้า → หน่วยแรกที่บัญชีรับ → หน่วยทัวร์แรกของร้าน (ชั้น AGENT ทับทุกกรณี)
    refUnit ??= acc.unitIds[0] ?? (await g.db.businessUnit.findFirst({ where: { tenantId: g.tenantId, type: "TRIPS", status: "ACTIVE" }, select: { id: true }, orderBy: [{ createdAt: "asc" }, { id: "asc" }] }))?.id ?? null;
    if (refUnit === null) stop("VALIDATION", "NO_TRIPS_UNIT");
    const discountBp = i.discountBp ?? null;
    const refs: ScopeRefs = { unitId: refUnit, agentId: acc.id };
    if (productId) refs.productId = productId;
    if (acc.tierId) refs.agentTierId = acc.tierId;
    const set = await resolveSettings({ tenantId: g.tenantId }, ["agency.comm.discountFromCommission", "agency.link.defaultExpiryDays"], refs, now);
    const capV = set["agency.comm.discountFromCommission"]?.value;
    if (!linkDiscountWithinCap(discountBp, capV)) {
      // TRIPS A1.8b รอบแก้ ▸ มติรอบ 6 ข้อ 7: ข้อความในฟอร์มใช้เพดานที่บริการใช้จริง (ชั้นทริป/หน่วยของลิงก์) ◂
      const c = isRec(capV) && capV.enabled === true && typeof capV.capPct === "number" ? capV.capPct : 0;
      throw new Abort({ ...failOf("VALIDATION", "LINK_DISCOUNT_OVER_CAP"), capPct: c });
    }
    const expiresAt = linkExpiresAt(now, set["agency.link.defaultExpiryDays"]?.value);
    const warnings = (await hasNetRates(g.db, g.tenantId, acc, productId)) ? ["LINK_NET_RATE_NOT_USED"] : [];
    const body = { agentAccountId: acc.id, unitId, productId, salesUserId: i.salesUserId ?? null, discountBp, showBrand: i.showBrand ?? true };
    const idem = createHash("sha256").update(`agency.link.create.v1:${g.tenantId}:${i.idempotencyKey}`).digest("hex");
    const bodyHash = createHash("sha256").update(JSON.stringify(body)).digest("hex");
    const out = await tenantDb({ tenantId: g.tenantId }).$transaction(async (t) => {
      const tx = t as unknown as Tx;
      await tx.$queryRaw`SELECT 1 AS "locked" FROM pg_advisory_xact_lock(hashtext('agency.link.v1'), hashtext(${idem}))`;
      const prior = await tx.$queryRaw<{ targetId: string | null; bodyHash: string | null }[]>`
        SELECT "targetId", "after"->>'bodyHash' AS "bodyHash" FROM "AuditLog"
        WHERE "tenantId" = ${g.tenantId} AND "action" = 'agency.link.create' AND "targetType" = 'AgentLink' AND "after"->>'idem' = ${idem} LIMIT 1`;
      if (prior[0]) {
        if (prior[0].bodyHash !== bodyHash) stop("IDEMPOTENCY_CONFLICT");
        const row = await tx.agentLink.findFirst({ where: { id: prior[0].targetId ?? "", tenantId: g.tenantId }, select: LINK_SELECT });
        if (!row) stop("IDEMPOTENCY_CONFLICT");
        return { row, replayed: true };
      }
      const row = await tx.agentLink.create({
        data: {
          tenantId: g.tenantId, agentAccountId: acc.id, code: newLinkCode(), salesUserId: body.salesUserId, productKind: productId ? "TRIP" : null, productId, unitId,
          showBrand: body.showBrand, discountBp, active: true, expiresAt, createdById: g.userId, version: 0,
        },
        select: LINK_SELECT,
      });
      await auditInTx(tx, g, "agency.link.create", row.id, { idem, bodyHash, agentAccountId: acc.id, unitId, productId, discountBp, showBrand: body.showBrand, expiresAt: iso(expiresAt) });
      return { row, replayed: false };
    }, TX_OPTS);
    if (!AGENT_LINK_CODE_RE.test(out.row.code)) stop("BUSY", "UNEXPECTED");
    return { ok: true as const, link: dtoOf(out.row), warnings, replayed: out.replayed };
  });
}

// ═══════════════ เพิกถอน ═══════════════
/** เพิกถอน (ทางเดียว · ไม่ลบแถว · เปิดกลับไม่ได้) — expectedVersion ไม่ตรง ⇒ STATE_CONFLICT · เพิกถอนซ้ำ = ผลเดิม (revokedAt เดิม) · การจองที่ยืนยันแล้วคงคอมฯ (OQ157) */
export async function revokeAgentLink(ctx: AgentLinkCtx, input: { linkId: string; expectedVersion?: number; unitId?: string }, opts: AgentLinkOpts = {}): Promise<{ ok: true; link: AgentLinkDTO; changed: boolean } | AgentLinkFail> {
  return safely("revokeAgentLink", ctx, async () => {
    const g = await gateOf(ctx);
    if (!g.canManage) stop("FORBIDDEN");
    const i = parseIn(REVOKE, input);
    const now = nowOf(opts);
    const out = await tenantDb({ tenantId: g.tenantId }).$transaction(async (t) => {
      const tx = t as unknown as Tx;
      const cur = (await tx.$queryRaw<{ id: string; agentAccountId: string; version: number; revokedAt: Date | null; unitId: string | null; productUnitId: string | null }[]>`
        SELECT l."id", l."agentAccountId", l."version", l."revokedAt", l."unitId", p."unitId" AS "productUnitId"
        FROM "AgentLink" l LEFT JOIN "TripProduct" p ON p."id" = l."productId" AND p."tenantId" = l."tenantId"
        WHERE l."id" = ${i.linkId} AND l."tenantId" = ${g.tenantId} FOR UPDATE OF l`)[0];
      if (!cur) stop("NOT_FOUND");
      const acc = await tx.agentAccount.findFirst({ where: { id: cur.agentAccountId, tenantId: g.tenantId }, select: { unitIds: true } });
      if (!acc || !visible(g, acc.unitIds)) stop("NOT_FOUND");
      // TRIPS A1.8b รอบแก้ ▸ มติรอบ 6 ข้อ 2 (สมมาตรกับ G3): หน่วยของลิงก์ = unitId หรือหน่วยของทริป · ผู้ถูกจำกัดหน่วยเพิกถอนได้เฉพาะลิงก์ของหน่วยที่ตนดูแล
      //   (ลิงก์ทั้งร้านไม่ได้) · ส่งหน่วยของหน้ามา ⇒ ลิงก์ของหน่วยอื่นไม่ได้ — ผลเดียวกับไม่พบ (ไม่บอกว่ามีลิงก์) ◂
      const linkUnit = linkUnitOf(cur);
      if (!g.unrestricted && (linkUnit === null || !g.member.unitAccess.includes(linkUnit))) stop("NOT_FOUND");
      if (i.unitId !== undefined && linkUnit !== null && linkUnit !== i.unitId) stop("NOT_FOUND");
      if (i.expectedVersion !== undefined && i.expectedVersion !== cur.version) stop("STATE_CONFLICT", "VERSION");
      if (cur.revokedAt !== null) return { changed: false };
      const n = await tx.$executeRaw`
        UPDATE "AgentLink" SET "active" = false, "revokedAt" = ${now.toISOString()}::timestamp, "revokedById" = ${g.userId}, "version" = "version" + 1, "updatedAt" = now()
        WHERE "id" = ${cur.id} AND "tenantId" = ${g.tenantId} AND "version" = ${cur.version} AND "revokedAt" IS NULL`;
      if (n !== 1) stop("STATE_CONFLICT", "VERSION");
      await auditInTx(tx, g, "agency.link.revoke", cur.id, { agentAccountId: cur.agentAccountId, revokedAt: now.toISOString(), version: cur.version + 1 });
      return { changed: true };
    }, TX_OPTS);
    const row = await g.db.agentLink.findFirst({ where: { id: i.linkId, tenantId: g.tenantId }, select: LINK_SELECT });
    if (!row) stop("NOT_FOUND");
    return { ok: true as const, link: dtoOf(row), changed: out.changed };
  });
}

// ═══════════════ รายการ ═══════════════
/** รายการลิงก์ของร้าน (agency.account.view หรือ agency.link.manage) · เฉพาะบัญชีที่ผู้ใช้มองเห็น · ใหม่ก่อน */
export async function listAgentLinks(ctx: AgentLinkCtx, input: { agentAccountId?: string } = {}, _opts: AgentLinkOpts = {}): Promise<{ ok: true; links: AgentLinkDTO[] } | AgentLinkFail> {
  return safely("listAgentLinks", ctx, async () => {
    const g = await gateOf(ctx);
    if (!g.canRead) stop("FORBIDDEN");
    const i = parseIn(LIST, input ?? {});
    const rows = await g.db.agentLink.findMany({ where: { tenantId: g.tenantId, ...(i.agentAccountId ? { agentAccountId: i.agentAccountId } : {}) }, select: LINK_SELECT, orderBy: [{ createdAt: "desc" }, { id: "asc" }], take: 500 });
    if (g.unrestricted) return { ok: true as const, links: rows.map(dtoOf) };
    const accs = await g.db.agentAccount.findMany({ where: { tenantId: g.tenantId, id: { in: [...new Set(rows.map((r) => r.agentAccountId))] } }, select: { id: true, unitIds: true } });
    const seen = new Set(accs.filter((a) => visible(g, a.unitIds)).map((a) => a.id));
    return { ok: true as const, links: rows.filter((r) => seen.has(r.agentAccountId)).map(dtoOf) };
  });
}

// ═══════════════ ตัวแก้ของหน้าจอง + port ราคา ═══════════════
type UsableRow = Pick<LinkRow, "id" | "agentAccountId" | "discountBp" | "showBrand" | "active" | "revokedAt" | "expiresAt" | "unitId" | "productKind" | "productId">;
async function usableRow(tenantId: string, where: { code: string } | { id: string }, at: { unitId: string | null; productId: string | null; now: Date }): Promise<UsableRow | null> {
  const db = tenantDb({ tenantId });
  const l = await db.agentLink.findFirst({
    where: { tenantId, ...where },
    select: { id: true, agentAccountId: true, discountBp: true, showBrand: true, active: true, revokedAt: true, expiresAt: true, unitId: true, productKind: true, productId: true },
  });
  if (!l) return null;
  const acc = await db.agentAccount.findFirst({ where: { id: l.agentAccountId, tenantId }, select: { status: true, unitIds: true } });
  const trips: TripsMod = await import("@/lib/modules/trips");
  return trips.agentLinkUsable(l, acc, at) ? l : null;
}
/**
 * ตัวแก้รหัสของหน้าจองสาธารณะ (ลงทะเบียนใน registerBookLinkResolver ผ่าน installAgencyPricingPort) — tenantId ของร้านที่ resolve แล้วเสมอ
 * ใช้ได้ ⇒ { linkId, agentAccountId, productId, active: true, showBrand } · อื่นทุกกรณี ⇒ null (หน้าเหมือนไม่มีรหัส · ไม่มี oracle)
 * หน่วย = หน่วยของสินค้า (productId) หรือหน่วยที่ส่งมา (หน้าร้าน) · โหมดราคาไม่ตัดสินที่นี่ (นับเปิดดูได้ · OE-13)
 */
export async function resolveAgentLinkForBook(q: { tenantId: string; code: string; productId?: string | null; unitId?: string | null; travelDate?: string | null }, opts: AgentLinkOpts = {}): Promise<{ linkId: string; agentAccountId: string; productId: string | null; active: boolean; showBrand: boolean; agentName: string | null } | null> {
  try {
    if (!isRec(q) || typeof q.tenantId !== "string" || !AGENCY_ID_RE.test(q.tenantId) || typeof q.code !== "string" || !AGENT_LINK_CODE_RE.test(q.code)) return null;
    const productId = typeof q.productId === "string" && AGENCY_ID_RE.test(q.productId) ? q.productId : null;
    let unitId = typeof q.unitId === "string" && AGENCY_ID_RE.test(q.unitId) ? q.unitId : null;
    if (productId) {
      const p = (await tenantDb({ tenantId: q.tenantId }).$queryRaw<{ unitId: string }[]>`SELECT "unitId" FROM "TripProduct" WHERE "id" = ${productId} AND "tenantId" = ${q.tenantId}`)[0];
      if (!p) return null;
      unitId = p.unitId;
    }
    const l = await usableRow(q.tenantId, { code: q.code }, { unitId, productId, now: nowOf(opts) });
    if (!l) return null;
    // TRIPS A1.8b ▸ ชื่อบนแถบ "จองผ่าน …" (มติรอบ 5): เฉพาะ showBrand · ไม่มีอัตราคอมฯ ◂
    // TRIPS A1.8b รอบแก้ ▸ มติรอบ 6 ข้อ 3: แถบขึ้นเมื่อตัวคิดราคาของลิงก์ขายแบบค่าคอมฯ จริง (linkSellsAsCommission = สูตรเดียวกับ linkPortLoad) — ราคาถอยเป็นการจองตรง ⇒ ไม่มีแถบ · หน้าที่ไม่มีทริป (หน้าร้าน) ⇒ ไม่มีแถบ ◂
    let agentName: string | null = null;
    if (l.showBrand && productId !== null) {
      const db = tenantDb({ tenantId: q.tenantId });
      const acc = await db.agentAccount.findFirst({ where: { id: l.agentAccountId, tenantId: q.tenantId }, select: { legalName: true } });
      const { linkSellsAsCommission } = await import("./rates");
      if (acc && acc.legalName.trim() && (await linkSellsAsCommission({ tenantId: q.tenantId, productId, linkId: l.id, at: nowOf(opts), travelDate: typeof q.travelDate === "string" ? q.travelDate : null })) === true) agentName = acc.legalName.trim();
    }
    return { linkId: l.id, agentAccountId: l.agentAccountId, productId: l.productId, active: true, showBrand: l.showBrand, agentName };
  } catch {
    return null;
  }
}
/** ลิงก์ของ port ราคา (rates.ts · ทาง linkId): ใช้ได้กับหน่วย/สินค้านี้ ณ at ⇒ เอเจนซี่ + ส่วนลดของลิงก์ · อื่น ⇒ null */
export async function linkPricingOf(q: { tenantId: string; unitId: string; productId: string; linkId: string; at: Date }): Promise<{ linkId: string; agentAccountId: string; discountBp: number } | null> {
  if (!AGENCY_ID_RE.test(q.linkId)) return null;
  const l = await usableRow(q.tenantId, { id: q.linkId }, { unitId: q.unitId, productId: q.productId, now: q.at });
  return l ? { linkId: l.id, agentAccountId: l.agentAccountId, discountBp: l.discountBp ?? 0 } : null;
}
