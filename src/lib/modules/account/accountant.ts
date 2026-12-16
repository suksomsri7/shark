// accountant.ts — ACC T6.4 (เลน 2 · T6b) ▸ พื้นที่ของนักบัญชี/สำนักงานบัญชี
// design note: ledger/wo-notes/T6.4.md
//
// - เชิญ: ใช้คำเชิญพนักงานของแกนกลาง (`inviteStaff` ช่องทาง "app" = ไม่ส่ง SMS · ได้ลิงก์ให้ร้านส่งเอง) + บทบาทบัญชีของร้าน
//   (ค่าเริ่ม = บทบาท "นักบัญชีภายนอก" สิทธิ์น้อยที่สุดที่ทำงานปิดงวดได้: ดูทุกอย่าง · ลง/อนุมัติ JV · ปิดงวด · ไม่รับจ่ายเงิน ไม่ยกเลิกเอกสาร)
// - รับคำเชิญแล้ว → ระบบกำหนดบทบาทให้ตอนเปิดหน้านี้ (assignRole) · ถอนได้ทุกเมื่อ (ยกเลิกคำเชิญ / ถอดสิทธิ์บัญชี) · ทุกขั้นลง AuditLog
// - คิว "รอตรวจ": JV ที่ติดธง · JV มือที่ยังไม่อนุมัติ · ข้อค้นพบของตัวตรวจสมุด (เลน 1 · T7.3) · เอกสารที่ทำเครื่องหมายรอตรวจพร้อมความเห็น
// - ปิดงวดร่วม: สถานะปิดเดือนของเลน 1 (T7.4 monthCloseStatus) + ลงนาม "นักบัญชีอนุมัติ" / "เจ้าของรับทราบ" (ไม่ใช่การปิดงวดเอง)
// - ชุดปิดบัญชี: ZIP ของรายงานที่มีอยู่ (งบทดลอง · แยกประเภท · สมุดรายวัน · ลูกหนี้/เจ้าหนี้รายตัว · ภ.พ.30 · ภาษีซื้อ · รายการไฟล์แนบ) + ป้ายร่าง
import type { Prisma } from "@prisma/client";
import { tenantDb } from "@/lib/core/db";
import { writeAudit } from "@/lib/core/audit";
import { csvRow } from "@/lib/core/csv";
import { buildZip, type ZipEntry } from "@/lib/core/zip";
import type { MembershipCtx } from "@/lib/core/rbac";
import { addRole, assignRole, getPermissionSettings, revokeAccountAccess } from "./permissions-service";
import type { MatrixCells } from "./permissions-matrix";

const dbOf = (c: { tenantId: string; systemId?: string }) => tenantDb(c) as unknown as Prisma.TransactionClient; // fitness F5.1 ▸ ไม่ใช้ prisma ดิบในโมดูล ◂
type Ctx = { tenantId: string; systemId: string };

export const ACCOUNTANT_ROLE_NAME = "นักบัญชีภายนอก";
/** สิทธิ์น้อยที่สุดของนักบัญชีภายนอก (ตารางเดียวกับหน้าสิทธิ์ผู้ใช้งาน) */
export const ACCOUNTANT_ROLE_CELLS: MatrixCells = {
  revenue: { view: true },
  expense: { view: true },
  contact: { view: true },
  product: { view: true },
  finance: { view: true },
  accounting: { view: true, create: true, approve: true, close: true },
  document: { view: true },
  settings: { view: true },
};

/** บทบาท "นักบัญชีภายนอก" ของสมุด (ไม่มี = สร้างจากตารางข้างบน) */
export async function ensureAccountantRole(ctx: Ctx): Promise<string> {
  const st = await getPermissionSettings(ctx);
  const hit = st.roles.find((r) => !r.system && r.name === ACCOUNTANT_ROLE_NAME);
  if (hit) return hit.key;
  const r = await addRole(ctx, ACCOUNTANT_ROLE_NAME, ACCOUNTANT_ROLE_CELLS, null);
  if (!r.ok) throw new Error(r.reason);
  return r.key;
}

export type AccountantRow = { id: string; firmName: string | null; name: string; phoneMasked: string; roleKey: string; roleName: string; status: "PENDING" | "ACTIVE" | "REVOKED" | "EXPIRED"; link: string | null; createdAt: Date; membershipId: string | null };

const maskPhone = (p: string) => (p.length > 6 ? `${p.slice(0, 4)}•••${p.slice(-3)}` : "•••");

/** เชิญนักบัญชี — ไม่ส่ง SMS/อีเมล (ร้านส่งลิงก์เอง) */
export async function inviteAccountant(ctx: Ctx, actor: { userId: string; membership: MembershipCtx }, input: { name: string; phone: string; firmName?: string | null; roleKey?: string | null }): Promise<{ ok: true; id: string; link: string } | { ok: false; reason: string }> {
  const roleKey = input.roleKey?.trim() || (await ensureAccountantRole(ctx));
  const st = await getPermissionSettings(ctx);
  const role = st.roles.find((r) => r.key === roleKey && !r.system);
  if (!role) return { ok: false, reason: "ไม่พบบทบาทบัญชีนี้ — เลือกบทบาทจากรายการ" };
  const { accountKeysOf } = await import("./permissions-service");
  const permissions = Object.fromEntries(accountKeysOf(role.cells).map((k) => [k, true]));
  const { inviteStaff } = await import("@/lib/staff/invite");
  const r = await inviteStaff({ tenantId: ctx.tenantId, actorUserId: actor.userId, membership: actor.membership }, { name: input.name.trim().slice(0, 60) || "นักบัญชี", phone: input.phone, role: "STAFF", permissions }, new Date(), { channel: "app" });
  if (!r.ok) return { ok: false, reason: r.message };
  const row = await dbOf(ctx).accountAccountantInvite.create({ data: { tenantId: ctx.tenantId, systemId: ctx.systemId, staffInviteId: r.inviteId, firmName: input.firmName?.trim().slice(0, 120) || null, displayName: input.name.trim().slice(0, 60) || "นักบัญชี", phoneMasked: maskPhone(input.phone.replace(/\D/g, "")), roleKey, createdById: actor.userId } });
  await writeAudit({ tenantId: ctx.tenantId, actorId: actor.userId, action: "account.accountant.invite", targetType: "AccountAccountantInvite", targetId: row.id, after: { roleKey, firm: row.firmName } });
  return { ok: true, id: row.id, link: r.link };
}

/** คำเชิญที่รับแล้วแต่ยังไม่ได้บทบาทบัญชี → กำหนดให้ (เรียกตอนเปิดหน้าพื้นที่นักบัญชี) */
export async function syncAccountantInvites(ctx: Ctx, actorUserId: string): Promise<number> {
  const db = dbOf(ctx);
  const rows = await db.accountAccountantInvite.findMany({ where: { systemId: ctx.systemId, assignedAt: null, revokedAt: null }, select: { id: true, staffInviteId: true, roleKey: true } });
  let n = 0;
  for (const r of rows) {
    const inv = await tenantDb({ tenantId: ctx.tenantId }).staffInvite.findFirst({ where: { id: r.staffInviteId, tenantId: ctx.tenantId }, select: { acceptedUserId: true } });
    if (!inv?.acceptedUserId) continue;
    const m = await tenantDb({ tenantId: ctx.tenantId }).membership.findFirst({ where: { tenantId: ctx.tenantId, userId: inv.acceptedUserId }, select: { id: true } });
    if (!m) continue;
    const a = await assignRole(ctx, actorUserId, m.id, r.roleKey);
    if (!a.ok) continue;
    await db.accountAccountantInvite.update({ where: { id: r.id }, data: { membershipId: m.id, assignedAt: new Date() } });
    await writeAudit({ tenantId: ctx.tenantId, actorId: actorUserId, action: "account.accountant.assign", targetType: "AccountAccountantInvite", targetId: r.id, after: { membershipId: m.id, roleKey: r.roleKey } });
    n += 1;
  }
  return n;
}

export async function listAccountants(ctx: Ctx, now: Date = new Date()): Promise<AccountantRow[]> {
  const db = dbOf(ctx);
  const rows = await db.accountAccountantInvite.findMany({ where: { systemId: ctx.systemId }, orderBy: { createdAt: "desc" }, take: 100 });
  const invites = await tenantDb({ tenantId: ctx.tenantId }).staffInvite.findMany({ where: { tenantId: ctx.tenantId, id: { in: rows.map((r) => r.staffInviteId) } }, select: { id: true, name: true, phone: true, expiresAt: true, acceptedAt: true } });
  const st = await getPermissionSettings(ctx);
  return rows.map((r) => {
    const inv = invites.find((i) => i.id === r.staffInviteId);
    const status: AccountantRow["status"] = r.revokedAt ? "REVOKED" : r.assignedAt || inv?.acceptedAt ? "ACTIVE" : !inv || inv.expiresAt < now ? "EXPIRED" : "PENDING";
    return { id: r.id, firmName: r.firmName, name: inv?.name ?? r.displayName ?? "—", phoneMasked: inv ? maskPhone(inv.phone) : (r.phoneMasked ?? "—"), roleKey: r.roleKey, roleName: st.roles.find((x) => x.key === r.roleKey)?.name ?? r.roleKey, status, link: null, createdAt: r.createdAt, membershipId: r.membershipId };
  });
}

/** ถอน: คำเชิญที่ยังไม่รับ = ยกเลิกคำเชิญ · รับแล้ว = ถอดสิทธิ์บัญชีทั้งหมด (คนยังอยู่ในร้าน) */
export async function revokeAccountant(ctx: Ctx, actor: { userId: string; membership: MembershipCtx }, id: string): Promise<{ ok: true } | { ok: false; reason: string }> {
  const db = dbOf(ctx);
  const r = await db.accountAccountantInvite.findFirst({ where: { id, systemId: ctx.systemId } });
  if (!r) return { ok: false, reason: "ไม่พบนักบัญชีรายนี้" };
  if (r.revokedAt) return { ok: false, reason: "ถอนสิทธิ์ไปแล้ว" };
  if (r.membershipId) {
    const x = await revokeAccountAccess(ctx, actor.userId, r.membershipId);
    if (!x.ok) return x;
  } else {
    const { cancelInvite } = await import("@/lib/staff/invite");
    await cancelInvite({ tenantId: ctx.tenantId, actorUserId: actor.userId, membership: actor.membership }, r.staffInviteId);
  }
  await db.accountAccountantInvite.update({ where: { id: r.id }, data: { revokedAt: new Date() } });
  await writeAudit({ tenantId: ctx.tenantId, actorId: actor.userId, action: "account.accountant.revoke", targetType: "AccountAccountantInvite", targetId: r.id, after: { membershipId: r.membershipId } });
  return { ok: true };
}

// ─────────────────────────────── คิวรอตรวจ ───────────────────────────────

export type ReviewTarget = "DOCUMENT" | "JOURNAL" | "PERIOD";
export type ReviewQueueItem = { kind: "FLAGGED_JV" | "UNAPPROVED_JV" | "AUDIT_FINDING" | "REVIEW_NOTE"; id: string; titleTh: string; detailTh: string; href: string | null; at: Date | null };

export async function addReviewItem(ctx: Ctx, input: { targetType: ReviewTarget; targetId: string; body: string }, authorId: string | null): Promise<{ ok: true; id: string } | { ok: false; reason: string }> {
  const body = input.body.trim();
  if (!body) return { ok: false, reason: "กรุณาเขียนความเห็น" };
  const db = dbOf(ctx);
  if (input.targetType === "DOCUMENT" && !(await db.accountDocument.findFirst({ where: { id: input.targetId, systemId: ctx.systemId }, select: { id: true } }))) return { ok: false, reason: "ไม่พบเอกสาร" };
  if (input.targetType === "JOURNAL" && !(await db.accountJournalEntry.findFirst({ where: { id: input.targetId, systemId: ctx.systemId }, select: { id: true } }))) return { ok: false, reason: "ไม่พบใบสำคัญ" };
  if (input.targetType === "PERIOD" && !/^\d{4}-(0[1-9]|1[0-2])$/.test(input.targetId)) return { ok: false, reason: "รูปแบบงวดไม่ถูกต้อง" };
  const row = await db.accountReviewItem.create({ data: { tenantId: ctx.tenantId, systemId: ctx.systemId, targetType: input.targetType, targetId: input.targetId, body: body.slice(0, 2000), authorId } });
  await writeAudit({ tenantId: ctx.tenantId, actorId: authorId, action: "account.review.add", targetType: "AccountReviewItem", targetId: row.id, after: { targetType: input.targetType, targetId: input.targetId } });
  return { ok: true, id: row.id };
}

export async function resolveReviewItem(ctx: Ctx, id: string, note: string | null, actorId: string | null): Promise<{ ok: true } | { ok: false; reason: string }> {
  const r = await dbOf(ctx).accountReviewItem.updateMany({ where: { id, systemId: ctx.systemId, resolvedAt: null }, data: { resolvedAt: new Date(), resolvedById: actorId, resolveNote: note?.trim().slice(0, 500) || null } });
  if (!r.count) return { ok: false, reason: "ไม่พบรายการ หรือปิดไปแล้ว" };
  await writeAudit({ tenantId: ctx.tenantId, actorId, action: "account.review.resolve", targetType: "AccountReviewItem", targetId: id, after: { note } });
  return { ok: true };
}

export async function reviewItemsOf(ctx: Ctx, targetType: ReviewTarget, targetId: string) {
  return dbOf(ctx).accountReviewItem.findMany({ where: { systemId: ctx.systemId, targetType, targetId }, orderBy: { createdAt: "asc" }, take: 100 });
}

/** คิวรอตรวจ (ทุกแหล่ง) — แต่ละแหล่งไม่เกิน `perSource` รายการ (บอกจำนวนจริงใน counts) */
export async function reviewQueue(ctx: Ctx, base: string, opts: { perSource?: number; withAudit?: boolean } = {}): Promise<{ items: ReviewQueueItem[]; counts: Record<ReviewQueueItem["kind"], number> }> {
  const db = dbOf(ctx);
  const take = Math.min(Math.max(opts.perSource ?? 50, 1), 200);
  // JV มือที่ยังไม่อนุมัติติดธง "ร่าง" ให้อยู่แล้ว (T4.1) — นับในหมวด "รออนุมัติ" ไม่นับซ้ำเป็น "ติดธง"
  const flaggedWhere = { systemId: ctx.systemId, needsReview: true, status: "POSTED" as const, NOT: { source: "MANUAL" as const, approvedAt: null } };
  const unapprovedWhere = { systemId: ctx.systemId, source: "MANUAL" as const, approvedAt: null, status: "POSTED" as const };
  const notesWhere = { systemId: ctx.systemId, resolvedAt: null };
  const [flagged, nFlagged, unapproved, nUnapproved, notes, nNotes] = await Promise.all([
    db.accountJournalEntry.findMany({ where: flaggedWhere, orderBy: { date: "desc" }, take, select: { id: true, docNo: true, date: true, memo: true, flagNote: true } }),
    db.accountJournalEntry.count({ where: flaggedWhere }),
    db.accountJournalEntry.findMany({ where: unapprovedWhere, orderBy: { date: "desc" }, take, select: { id: true, docNo: true, date: true, memo: true } }),
    db.accountJournalEntry.count({ where: unapprovedWhere }),
    db.accountReviewItem.findMany({ where: notesWhere, orderBy: { createdAt: "desc" }, take }),
    db.accountReviewItem.count({ where: notesWhere }),
  ]);
  const items: ReviewQueueItem[] = [];
  for (const e of flagged) items.push({ kind: "FLAGGED_JV", id: e.id, titleTh: `ใบสำคัญ ${e.docNo} ติดธงต้องตรวจ`, detailTh: e.flagNote ?? e.memo ?? "", href: `${base}/journal/${e.id}`, at: e.date });
  for (const e of unapproved) items.push({ kind: "UNAPPROVED_JV", id: e.id, titleTh: `ใบสำคัญทั่วไป ${e.docNo} ยังไม่อนุมัติ`, detailTh: e.memo ?? "", href: `${base}/journal/${e.id}`, at: e.date });
  const docIds = notes.filter((n) => n.targetType === "DOCUMENT").map((n) => n.targetId);
  const docs = docIds.length ? await db.accountDocument.findMany({ where: { id: { in: docIds }, systemId: ctx.systemId }, select: { id: true, docNo: true, docType: true } }) : [];
  const { editorDetailPath } = await import("./doc-editor-config");
  for (const n of notes) {
    const d = n.targetType === "DOCUMENT" ? docs.find((x) => x.id === n.targetId) : null;
    items.push({ kind: "REVIEW_NOTE", id: n.id, titleTh: n.targetType === "DOCUMENT" ? `เอกสาร ${d?.docNo ?? "(ร่าง)"} รอตรวจ` : n.targetType === "JOURNAL" ? "ใบสำคัญรอตรวจ" : `งวด ${n.targetId} รอตรวจ`, detailTh: n.body, href: n.targetType === "DOCUMENT" && d ? editorDetailPath(base, d.docType, d.id) : n.targetType === "JOURNAL" ? `${base}/journal/${n.targetId}` : `${base}/month-close?period=${n.targetId}`, at: n.createdAt });
  }
  let nAudit = 0;
  if (opts.withAudit !== false) {
    try {
      const audit = await import("./audit-checks");
      const run = await audit.runAudit(ctx, { minSeverity: "MEDIUM", limitPerCheck: take });
      nAudit = run.totals.findings;
      for (const f of run.findings.slice(0, take) as { checkId: string; key: string; titleTh?: string; messageTh?: string; detailTh?: string; href?: string | null }[]) {
        items.push({ kind: "AUDIT_FINDING", id: `${f.checkId}:${f.key}`, titleTh: f.titleTh ?? f.checkId, detailTh: f.messageTh ?? f.detailTh ?? "", href: f.href ?? `${base}/audit`, at: null });
      }
    } catch {
      /* ตัวตรวจสมุดของเลน 1 ล้ม = คิวยังแสดงแหล่งอื่น */
    }
  }
  return { items, counts: { FLAGGED_JV: nFlagged, UNAPPROVED_JV: nUnapproved, AUDIT_FINDING: nAudit, REVIEW_NOTE: nNotes } };
}

// ─────────────────────────────── ปิดงวดร่วม ───────────────────────────────

export type SignoffRole = "ACCOUNTANT" | "OWNER";

/**
 * audit 1214 A2 (ข้อ 4) — ผู้ลงนามเป็นเจ้าของร้าน "ตอนนี้" ไหม (สมาชิกที่รับคำเชิญแล้ว บทบาท OWNER)
 *   ใช้กับทาง REST/AI ที่ผู้ลงนามคือคนเบื้องหลังคีย์ (ผู้ออกคีย์) — membership ของคีย์เป็น STAFF เสมอ จึงตัดสินจากตัวคนแทน
 */
export async function isTenantOwner(tenantId: string, userId: string | null | undefined): Promise<boolean> {
  if (!userId) return false;
  const m = await tenantDb({ tenantId }).membership.findFirst({ where: { tenantId, userId, acceptedAt: { not: null } }, select: { role: true } });
  return m?.role === "OWNER";
}
export async function signoffPeriod(ctx: Ctx, periodKey: string, role: SignoffRole, user: { userId: string; isOwner: boolean }, note: string | null): Promise<{ ok: true } | { ok: false; reason: string }> {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(periodKey)) return { ok: false, reason: "รูปแบบงวดไม่ถูกต้อง" };
  if (role === "OWNER" && !user.isOwner) return { ok: false, reason: "เฉพาะเจ้าของร้านรับทราบการปิดงวดได้" };
  const db = dbOf(ctx);
  const dup = await db.accountPeriodSignoff.findFirst({ where: { systemId: ctx.systemId, periodKey, role, revokedAt: null } });
  if (dup) return { ok: false, reason: role === "ACCOUNTANT" ? "นักบัญชีอนุมัติงวดนี้แล้ว" : "เจ้าของรับทราบงวดนี้แล้ว" };
  if (role === "OWNER" && !(await db.accountPeriodSignoff.findFirst({ where: { systemId: ctx.systemId, periodKey, role: "ACCOUNTANT", revokedAt: null } }))) return { ok: false, reason: "รอนักบัญชีอนุมัติก่อน" };
  const row = await db.accountPeriodSignoff.create({ data: { tenantId: ctx.tenantId, systemId: ctx.systemId, periodKey, role, userId: user.userId, note: note?.trim().slice(0, 500) || null } });
  await writeAudit({ tenantId: ctx.tenantId, actorId: user.userId, action: `account.period.signoff.${role.toLowerCase()}`, targetType: "AccountPeriodSignoff", targetId: row.id, after: { periodKey, note } });
  return { ok: true };
}

export async function revokeSignoff(ctx: Ctx, periodKey: string, role: SignoffRole, actorId: string, reason: string): Promise<{ ok: true } | { ok: false; reason: string }> {
  if (!reason.trim()) return { ok: false, reason: "กรุณาระบุเหตุผลที่ถอนการลงนาม" };
  const db = dbOf(ctx);
  const rows = await db.accountPeriodSignoff.findMany({ where: { systemId: ctx.systemId, periodKey, revokedAt: null, ...(role === "ACCOUNTANT" ? {} : { role }) } });
  if (!rows.length) return { ok: false, reason: "ยังไม่มีการลงนามให้ถอน" };
  // ถอนการอนุมัติของนักบัญชี = การรับทราบของเจ้าของที่อิงอยู่ถูกถอนด้วย
  await db.accountPeriodSignoff.updateMany({ where: { id: { in: rows.map((r) => r.id) } }, data: { revokedAt: new Date() } });
  await writeAudit({ tenantId: ctx.tenantId, actorId, action: "account.period.signoff.revoke", targetType: "AccountPeriodSignoff", targetId: rows[0]!.id, after: { periodKey, role, reason } });
  return { ok: true };
}

export async function periodSignoffs(ctx: Ctx, periodKey: string) {
  const rows = await dbOf(ctx).accountPeriodSignoff.findMany({ where: { systemId: ctx.systemId, periodKey }, orderBy: { createdAt: "asc" } });
  const live = rows.filter((r) => !r.revokedAt);
  return { accountant: live.find((r) => r.role === "ACCOUNTANT") ?? null, owner: live.find((r) => r.role === "OWNER") ?? null, history: rows };
}

// ─────────────────────────────── ชุดปิดบัญชี (ZIP) ───────────────────────────────

const money = (s: number) => (s / 100).toFixed(2);
const ymd = (d: Date) => new Date(d.getTime() + 7 * 3600_000).toISOString().slice(0, 10);
export const CLOSING_PACK_DRAFT_TH = "ร่าง — งบและรายงานในชุดนี้ยังไม่ได้รับการตรวจสอบและรับรองโดยผู้สอบบัญชี และไม่ใช่การยื่นแบบต่อหน่วยงานใด";

export async function buildClosingPack(ctx: Ctx, periodKey: string, opts: { /** audit 1214 A2 ▸ ผู้ขอมี hr.payroll.read · ไม่ส่ง = ใบเงินเดือนบรรทัดเดียว */ showPayroll?: boolean } = {}): Promise<{ zip: Buffer; filename: string; files: string[] }> {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(periodKey)) throw new Error("รูปแบบงวดไม่ถูกต้อง");
  const [y, m] = periodKey.split("-").map(Number) as [number, number];
  const fromKey = `${periodKey}-01`;
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const toKey = `${periodKey}-${String(last).padStart(2, "0")}`;
  const from = new Date(`${fromKey}T00:00:00+07:00`);
  const to = new Date(`${toKey}T23:59:59.999+07:00`);
  const reports = await import("./reports");
  const books = await import("./books-report");
  const { purchaseTaxReport } = await import("./purchase-tax-report");
  const { monthCloseStatus, DRAFT_NOTICE_TH } = await import("./month-close");
  const [tb, gl, jb, ar, ap, pp30, pt, mc, sig] = await Promise.all([
    reports.trialBalance(ctx, fromKey, toKey),
    books.ledgerBookAll(ctx, { from, to, showPayroll: opts.showPayroll }),
    books.journalBookAll(ctx, { from, to, showPayroll: opts.showPayroll }),
    books.subsidiaryLedger(ctx, { side: "AR", from, to, showPayroll: opts.showPayroll }), // audit 1214 RV3 (S5) ◂
    books.subsidiaryLedger(ctx, { side: "AP", from, to, showPayroll: opts.showPayroll }),
    reports.pp30Csv(ctx, periodKey).catch(() => null),
    purchaseTaxReport(ctx, periodKey).catch(() => null),
    monthCloseStatus(ctx, periodKey),
    periodSignoffs(ctx, periodKey),
  ]);
  const files: ZipEntry[] = [];
  const csv = (name: string, rows: (string | number | null)[][]) => files.push({ name, data: `﻿${rows.map((r) => csvRow(r)).join("\r\n")}\r\n` });
  files.push({
    name: "อ่านก่อน.txt",
    data: [
      `ชุดปิดบัญชี งวด ${periodKey}`,
      CLOSING_PACK_DRAFT_TH,
      DRAFT_NOTICE_TH,
      `สถานะงวด: ${mc.periodStatus === "CLOSED" ? "ปิดแล้ว" : "ยังเปิด"} · ขั้นปิดเดือนเรียบร้อย ${mc.summary.done} · ต้องทำ ${mc.summary.needsAction}`,
      `นักบัญชีอนุมัติ: ${sig.accountant ? ymd(sig.accountant.createdAt) : "ยังไม่อนุมัติ"} · เจ้าของรับทราบ: ${sig.owner ? ymd(sig.owner.createdAt) : "ยังไม่รับทราบ"}`,
      `งบทดลองสมดุล: ${tb.balanced ? "ใช่" : "ไม่ — ตรวจก่อนใช้"}`,
      journalTruncNote(jb.truncated),
    ].filter(Boolean).join("\r\n"),
  });
  csv("งบทดลอง (ร่าง).csv", [["รหัส", "ชื่อบัญชี", "ยกมา เดบิต", "ยกมา เครดิต", "งวดนี้ เดบิต", "งวดนี้ เครดิต", "ยกไป เดบิต", "ยกไป เครดิต"], ...tb.rows.map((r) => [r.code, r.name, money(r.openingDebit), money(r.openingCredit), money(r.movementDebit), money(r.movementCredit), money(r.closingDebit), money(r.closingCredit)])]);
  csv("บัญชีแยกประเภท.csv", [["รหัส", "ชื่อบัญชี", "วันที่", "เลขที่", "คำอธิบาย", "เดบิต", "เครดิต", "คงเหลือ"], ...gl.flatMap((a) => [[a.code, a.name, "", "", "ยอดยกมา", "", "", money(a.opening)], ...a.lines.map((l) => [a.code, a.name, ymd(l.date), l.docNo, l.memo ?? "", money(l.debit), money(l.credit), money(l.balance)])])]);
  csv("สมุดรายวัน.csv", [["วันที่", "เลขที่", "สมุด", "คำอธิบาย", "อ้างอิง", "สถานะ", "เดบิตรวม", "เครดิตรวม"], ...jb.entries.map((e) => [ymd(e.date), e.docNo, e.bookLabel, e.memo ?? "", e.refDocNo ?? "", e.status === "REVERSED" ? "กลับรายการแล้ว" : "ลงบัญชี", money(e.totalDebit), money(e.totalCredit)])]);
  for (const [name, s] of [["บัญชีย่อยลูกหนี้รายตัว.csv", ar], ["บัญชีย่อยเจ้าหนี้รายตัว.csv", ap]] as const) csv(name, [["ผู้ติดต่อ", "ยกมา", "เดบิต", "เครดิต", "คงเหลือ"], ...s.rows.map((r) => [r.contactName, money(r.opening), money(r.debit), money(r.credit), money(r.closing)])]);
  if (pp30) files.push({ name: "ภ.พ.30 (ร่าง).csv", data: `﻿${pp30}` });
  if (pt) {
    const rows: (string | number)[][] = [];
    reports.purchaseTaxCsv(pt, (cells) => rows.push(cells));
    csv("รายงานภาษีซื้อ.csv", rows);
  }
  const docs = await dbOf(ctx).accountDocument.findMany({ where: { systemId: ctx.systemId, issueDate: { gte: from, lte: to } }, select: { id: true, docNo: true }, take: 5000 });
  const atts = docs.length ? await dbOf(ctx).accountAttachment.findMany({ where: { systemId: ctx.systemId, documentId: { in: docs.map((d) => d.id) } }, select: { documentId: true, fileName: true, createdAt: true }, take: 10000 }).catch(() => []) : [];
  csv("รายการไฟล์แนบ.csv", [["เลขที่เอกสาร", "ชื่อไฟล์", "แนบเมื่อ"], ...atts.map((a: { documentId: string | null; fileName: string; createdAt: Date }) => [docs.find((d) => d.id === a.documentId)?.docNo ?? "", a.fileName, ymd(a.createdAt)])]);
  return { zip: buildZip(files), filename: `ชุดปิดบัญชี-${periodKey}.zip`, files: files.map((f) => f.name) };
}

function journalTruncNote(truncated: boolean): string {
  return truncated ? "สมุดรายวันงวดนี้ยาวเกินเพดานส่งออก — ไฟล์มีเฉพาะส่วนแรก (ส่งออกเต็มที่หน้าสมุดรายวัน)" : "";
}
