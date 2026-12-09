// ─────────────────────────────────────────────────────────────
// trips/crew.ts — ลิงก์ทีมงาน (ไกด์/คนขับอิสระ) ของรอบ (RUN TRIPS T1.5 รอบ a1 · ใบ §5 + มติผู้คุม รอบ 1 MINOR 9 12 · รอบ 2 SN-3 SN-6 SN-7 ข้อ ง · รอบ 3 D1 D2)
//   ฝั่งร้าน: issueCrewLink · revokeCrewLink · listCrewLinks (สิทธิ์ trips.ops.share · audit ออก/เพิกถอน)
//   ฝั่งลิงก์ (ผู้เรียก = platform/trips-crew.ts หลังตรวจโทเค็น/คุกกี้ + จำกัดอัตรา): crewLinkByToken · crewSessionOf · crewRoster · crewRecordCheckins · crewSubmitReport
// 🔴 โทเค็นสุ่ม 32 ไบต์ (base64url) · ฐานเก็บ sha256 hex เท่านั้น · โทเค็นออกจากบริการครั้งเดียวตอนออก (ใน url fragment + token) · ไม่เข้า audit/log/outbox
// 🔴 ทุกคำขอฝั่งลิงก์อ่านแถวลิงก์สด (เพิกถอน/หมดอายุมีผลทันที) · ผูกร้าน + รอบ + บทบาท ของแถว · DRIVER เห็นเฉพาะการจองบนรถของตัวเอง เช็กอินไม่ได้
// 🔴 ผู้ถือลิงก์ไม่เห็น: เบอร์/อีเมล/เลขเอกสาร/สุขภาพ/ยอดเงิน/ช่องทาง/เอเจนซี่/วันที่ของการจองรอบอื่น · audit ของฝั่งลิงก์ = actorType SYSTEM + meta.crewLinkId (MINOR 12)
// ─────────────────────────────────────────────────────────────
import { createHash, randomBytes } from "node:crypto";
import { Prisma } from "@prisma/client";
import { tenantDb } from "@/lib/core/db";
import { resolveSettings } from "@/lib/core/settings";
import { parseRunStops } from "./manifest-core";
import {
  CREW_LINK_HOURS_DEFAULT,
  CREW_LINK_HOURS_KEY,
  CREW_TOKEN_RE,
  crewCheckinInput,
  crewLinkDeadReason,
  crewLinkExpiry,
  crewReportInput,
  crewUrlOf,
  departureRefInput,
  fieldsOf,
  issueCrewLinkInput,
  opsFail,
  revokeCrewLinkInput,
  type CrewLinkDeadReason,
  type CrewRole,
  type OpsFail,
  type OpsLocale,
} from "./ops-core";
import {
  buildCheckinRoster,
  crewReportTexts,
  insertCrewReport,
  opsClient,
  opsStaffGate,
  opsTx,
  opsUnitOf,
  readOpsDeparture,
  recordCheckinCore,
  type CheckinBatchValue,
  type CheckinRosterVM,
  type CrewReportValue,
  type OpsDeparture,
  type OpsUnit,
  type QrResolver,
} from "./ops";

type Tx = Prisma.TransactionClient;
const P_SHARE = "trips.ops.share";
const TARGET = "TripCrewLink";
const LIST_CAP = 100;
const sha256hex = (s: string) => createHash("sha256").update(s).digest("hex");
const newId = (p: string) => `${p}${Date.now().toString(36)}${randomBytes(8).toString("hex")}`;

// ═══════════════ ฝั่งร้าน ═══════════════
export type CrewLinkView = {
  id: string;
  role: CrewRole;
  vehicleRunId: string | null;
  createdById: string;
  createdAt: string;
  lastUsedAt: string | null;
  revokedAt: string | null;
  expiresAt: string;
  /** ใช้ได้ ⇒ ACTIVE · ไม่งั้นเหตุ */
  state: "ACTIVE" | CrewLinkDeadReason;
};
export type IssueCrewLinkValue = { link: { id: string; role: CrewRole; expiresAt: string }; url: string; token: string };

/**
 * ออกลิงก์ทีมงานต่อรอบต่อบทบาท (สิทธิ์ trips.ops.share): DRIVER ต้องมี vehicleRunId ของรอบนี้ · หมดอายุ endsAt + trips.ops.crewLinkHours ·
 * url = `/crew/<ร้าน>#k=<token>` (ไม่มีชื่อโดเมน · โทเค็นใน fragment เท่านั้น · SN-7) · audit trips.crew_link.issue (ไม่มีโทเค็น)
 */
export async function issueCrewLink(ctx: unknown, input: unknown): Promise<{ ok: true; value: IssueCrewLinkValue } | OpsFail> {
  const g = await opsStaffGate(ctx, [P_SHARE]);
  if ("ok" in g) return g;
  const p = issueCrewLinkInput.safeParse(input);
  if (!p.success) return opsFail("VALIDATION", { fields: fieldsOf(p.error) }, g.locale);
  const v = p.data;
  const db = opsClient(g);
  const dep = await readOpsDeparture(db, g, v.departureId);
  if (!dep) return opsFail("NOT_FOUND", undefined, g.locale);
  if (dep.status === "CANCELLED") return opsFail("STATE_CONFLICT", { reason: "CANCELLED" }, g.locale);
  if (v.vehicleRunId) {
    const run = await db.$queryRaw<{ id: string }[]>`
      SELECT "id" FROM "TripVehicleRun" WHERE "id" = ${v.vehicleRunId} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "departureId" = ${dep.id}`;
    if (!run.length) return opsFail("NOT_FOUND", { reason: "VEHICLE_NOT_IN_DEPARTURE", fields: ["vehicleRunId"] }, g.locale);
  }
  const hv = (await resolveSettings({ tenantId: g.tenantId }, [CREW_LINK_HOURS_KEY], { unitId: g.unitId, productId: dep.productId, departureId: dep.id }, g.now))[CREW_LINK_HOURS_KEY]?.value;
  const hours = typeof hv === "number" && Number.isSafeInteger(hv) && hv >= 1 ? hv : CREW_LINK_HOURS_DEFAULT;
  const expiresAt = crewLinkExpiry(dep.endsAt, hours);
  if (expiresAt.getTime() <= g.now.getTime()) return opsFail("STATE_CONFLICT", { reason: "LINK_WOULD_EXPIRE" }, g.locale);
  const shop = await tenantDb({ tenantId: g.tenantId }).tenant.findFirst({ where: { id: g.tenantId }, select: { slug: true } });
  if (!shop) return opsFail("NOT_FOUND", undefined, g.locale);
  const token = randomBytes(32).toString("base64url");
  const id = newId("cl");
  const r = await opsTx(g, g.locale, async (tx) => {
    await tx.$executeRaw`
      INSERT INTO "TripCrewLink" ("id", "tenantId", "unitId", "departureId", "role", "vehicleRunId", "tokenHash", "expiresAt", "createdById", "createdAt")
      VALUES (${id}, ${g.tenantId}, ${g.unitId}, ${dep.id}, ${v.role}, ${v.vehicleRunId ?? null}, ${sha256hex(token)}, ${expiresAt}, ${g.userId}, ${g.now})`;
    await audit(tx, g, "USER", g.userId, "trips.crew_link.issue", id, { departureId: dep.id, role: v.role, vehicleRunId: v.vehicleRunId ?? null, expiresAt: expiresAt.toISOString() });
    return { done: true as const };
  });
  if ("ok" in r) return r;
  return { ok: true, value: { link: { id, role: v.role, expiresAt: expiresAt.toISOString() }, url: crewUrlOf(shop.slug, token), token } };
}

/** เพิกถอน (สิทธิ์ trips.ops.share · มีผลทันทีกับคำขอถัดไปของผู้ถือ) · เพิกถอนแล้ว ⇒ ok revoked:false (ไม่เขียนซ้ำ) */
export async function revokeCrewLink(ctx: unknown, input: unknown): Promise<{ ok: true; value: { id: string; revoked: boolean } } | OpsFail> {
  const g = await opsStaffGate(ctx, [P_SHARE]);
  if ("ok" in g) return g;
  const p = revokeCrewLinkInput.safeParse(input);
  if (!p.success) return opsFail("VALIDATION", { fields: fieldsOf(p.error) }, g.locale);
  const id = p.data.crewLinkId;
  const r = await opsTx(g, g.locale, async (tx) => {
    const n = await tx.$executeRaw`
      UPDATE "TripCrewLink" SET "revokedAt" = ${g.now}, "revokedById" = ${g.userId}
      WHERE "id" = ${id} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "revokedAt" IS NULL`;
    if (n === 0) {
      const ex = await tx.$queryRaw<{ id: string }[]>`SELECT "id" FROM "TripCrewLink" WHERE "id" = ${id} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId}`;
      if (!ex.length) return null;
      return { id, revoked: false };
    }
    await audit(tx, g, "USER", g.userId, "trips.crew_link.revoke", id, { revokedAt: g.now.toISOString() });
    return { id, revoked: true };
  });
  if (r === null) return opsFail("NOT_FOUND", undefined, g.locale);
  return "ok" in r ? r : { ok: true, value: r };
}

/** ลิงก์ของรอบ (สิทธิ์ trips.ops.share) — ไม่มีโทเค็น/แฮช */
export async function listCrewLinks(ctx: unknown, input: unknown): Promise<{ ok: true; value: { links: CrewLinkView[] } } | OpsFail> {
  const g = await opsStaffGate(ctx, [P_SHARE]);
  if ("ok" in g) return g;
  const p = departureRefInput.safeParse(input);
  if (!p.success) return opsFail("VALIDATION", { fields: fieldsOf(p.error) }, g.locale);
  const db = opsClient(g);
  const dep = await readOpsDeparture(db, g, p.data.departureId);
  if (!dep) return opsFail("NOT_FOUND", undefined, g.locale);
  const rows = await db.$queryRaw<{ id: string; role: CrewRole; vehicleRunId: string | null; createdById: string; createdAt: Date; lastUsedAt: Date | null; revokedAt: Date | null; expiresAt: Date }[]>`
    SELECT "id", "role", "vehicleRunId", "createdById", "createdAt", "lastUsedAt", "revokedAt", "expiresAt" FROM "TripCrewLink"
    WHERE "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "departureId" = ${dep.id} ORDER BY "createdAt" DESC, "id" DESC LIMIT ${LIST_CAP}`;
  const iso = (d: Date | null) => (d ? d.toISOString() : null);
  return {
    ok: true,
    value: {
      links: rows.map((r) => ({
        id: r.id,
        role: r.role,
        vehicleRunId: r.vehicleRunId,
        createdById: r.createdById,
        createdAt: r.createdAt.toISOString(),
        lastUsedAt: iso(r.lastUsedAt),
        revokedAt: iso(r.revokedAt),
        expiresAt: r.expiresAt.toISOString(),
        state: crewLinkDeadReason(r, dep.status, g.now) ?? "ACTIVE",
      })),
    },
  };
}

async function audit(tx: Tx, g: { tenantId: string; unitId: string }, actorType: "USER" | "SYSTEM", actorId: string | null, action: string, targetId: string, after: Record<string, unknown>): Promise<void> {
  await tx.auditLog.create({ data: { tenantId: g.tenantId, unitId: g.unitId, actorType, actorId, action, targetType: TARGET, targetId, after: after as Prisma.InputJsonValue } });
}

// ═══════════════ ฝั่งลิงก์ ═══════════════
export type CrewSession = { tenantId: string; unitId: string; linkId: string; departureId: string; role: CrewRole; vehicleRunId: string | null; expiresAt: Date };
export type CrewSessionResult = { ok: true; session: CrewSession; unit: OpsUnit; dep: OpsDeparture } | { ok: false; reason: CrewLinkDeadReason };
type LinkRow = { id: string; unitId: string; departureId: string; role: CrewRole; vehicleRunId: string | null; expiresAt: Date; revokedAt: Date | null };

async function sessionOfRow(tenantId: string, row: LinkRow | undefined, now: Date): Promise<CrewSessionResult> {
  if (!row) return { ok: false, reason: "INVALID" };
  const unit = await opsUnitOf(tenantId, row.unitId);
  if (!unit) return { ok: false, reason: "INVALID" };
  const dep = await readOpsDeparture(opsClient(unit), unit, row.departureId);
  const dead = crewLinkDeadReason(row, dep?.status ?? null, now);
  if (dead || !dep) return { ok: false, reason: dead ?? "INVALID" };
  return { ok: true, session: { tenantId, unitId: unit.unitId, linkId: row.id, departureId: dep.id, role: row.role, vehicleRunId: row.vehicleRunId, expiresAt: row.expiresAt }, unit, dep };
}
const LINK_COLS = Prisma.raw(`"id", "unitId", "departureId", "role", "vehicleRunId", "expiresAt", "revokedAt"`);

/** แลกโทเค็น (ร้านที่ resolve จาก slug แล้ว): หาแถวด้วย sha256 ของโทเค็น + ร้าน · ใช้ได้ ⇒ ตั้ง lastUsedAt · โทเค็นผิดรูป/ไม่พบ ⇒ INVALID */
export async function crewLinkByToken(tenantId: string, token: unknown, now: Date): Promise<CrewSessionResult> {
  if (typeof token !== "string" || !CREW_TOKEN_RE.test(token)) return { ok: false, reason: "INVALID" };
  const db = tenantDb({ tenantId }) as unknown as Tx;
  const row = (await db.$queryRaw<LinkRow[]>`SELECT ${LINK_COLS} FROM "TripCrewLink" WHERE "tokenHash" = ${sha256hex(token)} AND "tenantId" = ${tenantId} LIMIT 1`)[0];
  const s = await sessionOfRow(tenantId, row, now);
  if (s.ok) await touch(s.session, now);
  return s;
}
/** ตรวจแถวลิงก์สดจาก id (คุกกี้ของ platform เซ็นแล้ว) — ทุกคำขอฝั่งลิงก์ผ่านที่นี่ (เพิกถอน/หมดอายุมีผลทันที) */
export async function crewSessionOf(tenantId: string, linkId: string, now: Date): Promise<CrewSessionResult> {
  if (typeof linkId !== "string" || !linkId || linkId.length > 128) return { ok: false, reason: "INVALID" };
  const db = tenantDb({ tenantId }) as unknown as Tx;
  const row = (await db.$queryRaw<LinkRow[]>`SELECT ${LINK_COLS} FROM "TripCrewLink" WHERE "id" = ${linkId} AND "tenantId" = ${tenantId} LIMIT 1`)[0];
  return sessionOfRow(tenantId, row, now);
}
async function touch(s: CrewSession, now: Date): Promise<void> {
  const db = tenantDb({ tenantId: s.tenantId, unitId: s.unitId }) as unknown as Tx;
  await db.$executeRaw`UPDATE "TripCrewLink" SET "lastUsedAt" = ${now} WHERE "id" = ${s.linkId} AND "tenantId" = ${s.tenantId} AND "unitId" = ${s.unitId}`;
}
const gone = (reason: CrewLinkDeadReason, locale: OpsLocale): OpsFail => opsFail(reason === "INVALID" ? "UNAUTHORIZED" : "LINK_GONE", { reason }, locale);

export type CrewRosterVM = CheckinRosterVM & { role: CrewRole; link: { expiresAt: string } };
/** รายชื่อของผู้ถือลิงก์ (มติรอบ 2 ข้อ ง + รอบ 3 D1): GUIDE = ทุกการจองที่เช็กอินได้ · DRIVER = เฉพาะการจองบนรถของตัวเอง */
export async function crewRoster(tenantId: string, linkId: string, opts: { now: Date; locale?: OpsLocale }): Promise<{ ok: true; vm: CrewRosterVM } | OpsFail> {
  const L = opts.locale ?? "th";
  const s = await crewSessionOf(tenantId, linkId, opts.now);
  if (!s.ok) return gone(s.reason, L);
  let only: Set<string> | undefined;
  if (s.session.role === "DRIVER") {
    const db = opsClient(s.unit);
    const run = (await db.$queryRaw<{ stops: unknown }[]>`
      SELECT "stops" FROM "TripVehicleRun" WHERE "id" = ${s.session.vehicleRunId ?? ""} AND "tenantId" = ${tenantId} AND "unitId" = ${s.unit.unitId} AND "departureId" = ${s.dep.id}`)[0];
    only = new Set(parseRunStops(run?.stops).map((x) => x.bookingId));
  }
  const vm = await buildCheckinRoster(s.unit, s.dep, opts.now, only ? { onlyBookingIds: only } : {});
  return { ok: true, vm: { ...vm, role: s.session.role, link: { expiresAt: s.session.expiresAt.toISOString() } } };
}
/**
 * เหตุการณ์เช็กอินจากผู้ถือลิงก์ (SN-6): รูปผิด/มี UNDO ⇒ VALIDATION ทั้งคำขอ · DRIVER ⇒ FORBIDDEN · การจองนอกรอบ ⇒ REJECTED NOT_THIS_TRIP ·
 * หลังปิดทริป (ลิงก์ยังใช้ได้) ⇒ LATE_AFTER_CLOSE (M7) · actorKind CREW_LINK actorRef = crewLinkId
 */
export async function crewRecordCheckins(tenantId: string, linkId: string, input: unknown, opts: { now: Date; locale?: OpsLocale; resolveQr?: QrResolver }): Promise<{ ok: true; value: CheckinBatchValue } | OpsFail> {
  const L = opts.locale ?? "th";
  const s = await crewSessionOf(tenantId, linkId, opts.now);
  if (!s.ok) return gone(s.reason, L);
  const p = crewCheckinInput.safeParse(input);
  if (!p.success) return opsFail("VALIDATION", { fields: fieldsOf(p.error) }, L);
  if (s.session.role !== "GUIDE") return opsFail("FORBIDDEN", { reason: "DRIVER_CANNOT_CHECKIN" }, L);
  await touch(s.session, opts.now);
  const r = await recordCheckinCore(s.unit, s.dep, { kind: "CREW_LINK", crewLinkId: s.session.linkId }, "CREW", p.data.events, opts.now, L, opts.resolveQr);
  return "ok" in r ? r : { ok: true, value: r };
}
/** บันทึกของไกด์ถึงร้าน (มติรอบ 3 D2 · ส่งซ้ำ = แถวใหม่ · ข้อความไม่เข้า audit/log) */
export async function crewSubmitReport(tenantId: string, linkId: string, input: unknown, opts: { now: Date; locale?: OpsLocale }): Promise<{ ok: true; value: CrewReportValue } | OpsFail> {
  const L = opts.locale ?? "th";
  const s = await crewSessionOf(tenantId, linkId, opts.now);
  if (!s.ok) return gone(s.reason, L);
  const p = crewReportInput.safeParse(input);
  if (!p.success) return opsFail("VALIDATION", { fields: fieldsOf(p.error) }, L);
  const t = crewReportTexts(p.data, L);
  if ("ok" in t) return t;
  await touch(s.session, opts.now);
  return { ok: true, value: await insertCrewReport(s.unit, s.dep, { kind: "CREW_LINK", crewLinkId: s.session.linkId }, t, opts.now) };
}
