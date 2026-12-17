// ACC T6.7 (เลน 2) — สายอนุมัติหลายขั้น + วงเงิน (กติกาภายในที่ร้านตั้งเอง · ค่าเริ่มปิด · ไม่ใช่ด่านกฎหมาย)
// design note ledger/wo-notes/T6.7.md
//
// - ค่าตั้ง account.approval.enabled + account.approval.rules (ชนิดเอกสาร × ยอดตั้งแต่ → ผู้อนุมัติทีละขั้น)
// - แถว AccountDocApproval = append-only (SUBMIT / APPROVE / REJECT) · สถานะของสายคำนวณจากแถว
// - การอนุมัติผูกกับยอด ณ ตอนกด: แก้ร่างจนยอดเปลี่ยน = เริ่มสายใหม่ (แถวเก่ายังอยู่เป็นร่องรอย)
//   audit 1214 S2-A (S4-M1): + ผูกกับเนื้อหา (contentHash) — แก้ผู้ขาย/บรรทัด/บัญชีโดยคงยอด = การอนุมัติเดิมไม่นับ
// - ผู้อนุมัติขั้น = สมาชิกในบทบาทบัญชี roleKey (accountRoleMembers) หรือผู้ใช้ที่ระบุ · เจ้าของร้านอนุมัติได้ทุกขั้น · ผู้สร้างอนุมัติของตัวเองไม่ได้ (เว้น allowSelf)
import { tenantDb } from "@/lib/core/db";
import type { Prisma } from "@prisma/client";
import { writeAudit } from "@/lib/core/audit";
import { resolveBookSettings, setSettings, type SettingsActor } from "@/lib/core/settings";
import { ACCOUNT_SETTING_KEYS, APPROVAL_RULE_SCHEMA, type ApprovalRule } from "@/lib/core/settings/defs/account";
import { getPermissionSettings } from "./permissions-service";
import { createHash } from "node:crypto";
const dbOf = (c: { tenantId: string; systemId?: string }) => tenantDb(c) as unknown as Prisma.TransactionClient; // fitness F5.1 ▸ ไม่ใช้ prisma ดิบในโมดูล ◂

type Ctx = { tenantId: string; systemId: string };
type Db = Prisma.TransactionClient;

export type ApprovalConfig = { enabled: boolean; rules: ApprovalRule[] };

/** audit 1214 REL §5 ▸ inTx = tx ของผู้เรียกที่อยู่ในธุรกรรม (ออกเอกสาร) — อ่านค่าตั้งด้วยการเชื่อมต่อเดียวกัน ไม่ยืมการเชื่อมต่อที่สองจาก pool ระหว่างถือล็อก
 *  (เดิม: ออกเอกสารพร้อมกันเท่าขนาด pool บนแถวที่ล็อกเดียวกัน = ทุกธุรกรรมรอจนหมดเวลา — SVC qc-svc-d.8 A-2) ◂ */
export async function loadApprovalConfig(ctx: Ctx, inTx?: Db): Promise<ApprovalConfig> {
  const r = await resolveBookSettings({ tenantId: ctx.tenantId }, [ACCOUNT_SETTING_KEYS.approvalEnabled, ACCOUNT_SETTING_KEYS.approvalRules], ctx.systemId, undefined, inTx);
  const raw = r[ACCOUNT_SETTING_KEYS.approvalRules]?.value;
  const rules = Array.isArray(raw) ? raw.map((x) => APPROVAL_RULE_SCHEMA.safeParse(x)).filter((p) => p.success).map((p) => p.data!) : [];
  return { enabled: r[ACCOUNT_SETTING_KEYS.approvalEnabled]?.value === true, rules };
}

export async function saveApprovalConfig(actor: SettingsActor, ctx: Ctx, patch: { enabled?: boolean; rules?: unknown[] }): Promise<{ ok: true; config: ApprovalConfig; warning: string | null; unsatisfiable: { id: string; steps: number; approvers: number }[] } | { ok: false; reason: string }> {
  const changes: { key: string; scope: string; scopeId: string; value: unknown }[] = [];
  if (patch.rules !== undefined) {
    const parsed = patch.rules.map((x) => APPROVAL_RULE_SCHEMA.safeParse(x));
    const bad = parsed.findIndex((p) => !p.success);
    if (bad >= 0) return { ok: false, reason: `กฎแถวที่ ${bad + 1}: ${parsed[bad]!.error!.issues[0]?.message ?? "ข้อมูลไม่ถูกต้อง"}` };
    const ids = parsed.map((p) => p.data!.id);
    if (new Set(ids).size !== ids.length) return { ok: false, reason: "รหัสกฎซ้ำกัน" };
    const roles = new Set((await getPermissionSettings(ctx)).roles.map((r) => r.key));
    for (const p of parsed) for (const st of p.data!.steps) if (st.roleKey && !roles.has(st.roleKey)) return { ok: false, reason: `กฎ ${p.data!.id}: ไม่พบบทบาท "${st.roleKey}"` };
    changes.push({ key: ACCOUNT_SETTING_KEYS.approvalRules, scope: "ACCOUNT_BOOK", scopeId: ctx.systemId, value: parsed.map((p) => p.data!) });
  }
  if (patch.enabled !== undefined) changes.push({ key: ACCOUNT_SETTING_KEYS.approvalEnabled, scope: "ACCOUNT_BOOK", scopeId: ctx.systemId, value: !!patch.enabled });
  if (changes.length) {
    const res = await setSettings(actor, { tenantId: ctx.tenantId }, changes);
    if (!res.ok) return { ok: false, reason: "บันทึกไม่สำเร็จ" };
  }
  const config = await loadApprovalConfig(ctx);
  const unsat = await unsatisfiableRules(ctx, config.rules);
  return { ok: true, config, warning: unsatisfiableText(unsat), unsatisfiable: unsat };
}

/** กฎที่ใช้กับเอกสาร: docType ตรง + minSatang ≤ ยอด · หลายกฎ = วงเงินสูงสุด */
export function pickRule(rules: readonly ApprovalRule[], docType: string, amountSatang: number): ApprovalRule | null {
  let best: ApprovalRule | null = null;
  for (const r of rules) if (r.docTypes.includes(docType) && r.minSatang <= amountSatang && (!best || r.minSatang > best.minSatang)) best = r;
  return best;
}

export type ChainRow = { ruleId: string; step: number; action: string; amountSatang: number; actorId: string | null; note: string | null; createdAt: Date; contentHash?: string | null };

/**
 * audit 1214 S2-A (S4-M1) — ลายนิ้วมือของเนื้อหาเอกสารที่ผู้อนุมัติเห็น ณ ตอนกด
 *   แก้ร่างจุดใดจุดหนึ่งหลังอนุมัติ = ค่าเปลี่ยน ⇒ แถวอนุมัติเดิมไม่นับ (ยอดเท่าเดิมก็ตาม)
 * audit 1214 RV2 (SF3) — รุ่น 2 (`v2:` นำหน้า): เพิ่มทุกช่องที่เปลี่ยนความหมายของการจ่าย/ภาษีได้
 *   ระดับเอกสาร: หมายเหตุ · อ้างอิง · สถานะภาษีซื้อ · จุดรับรู้ภาษี · หัก ณ ที่จ่าย (ประเภท/อัตรา) · สาขา · วันที่ใบผู้ขาย ·
 *     โครงการ/ศูนย์ต้นทุน · สกุลเงิน/อัตราแลกเปลี่ยน/ยอดเงินตราต่างประเทศ
 *   ผู้รับเงิน: ชื่อ · เลขภาษี/สาขา · บัญชีธนาคารที่จะโอนจ่าย (payBankCode payBankName payAccountNo payAccountName bankAccountNote)
 *   หลักฐาน: ไฟล์แนบที่ยังไม่ลบ (id + sha256 + ขนาด)
 *   บรรทัด: เดิม + ยอดเงินตราต่างประเทศ
 */
const HASH_V = "v2:";
async function contentStateOf(db: Db, ctx: Ctx, docId: string): Promise<{ hash: string; open: boolean } | null> {
  const d = await db.accountDocument.findFirst({
    where: { id: docId, tenantId: ctx.tenantId, systemId: ctx.systemId },
    select: {
      status: true,
      docType: true, contactId: true, issueDate: true, dueDate: true, vatMode: true, discountAmount: true, grandTotal: true, subTotal: true, vatAmount: true, whtAmount: true,
      note: true, reference: true, inputVatStatus: true, vatTiming: true, whtIncomeType: true, whtRateBp: true, branchCode: true, vendorInvoiceDate: true,
      projectCode: true, costCentreCode: true, currency: true, fxRate: true, fxRateDate: true, fcSubTotal: true, fcDiscountAmount: true, fcVatAmount: true, fcGrandTotal: true,
      contact: { select: { name: true, taxId: true, branchCode: true, payBankCode: true, payBankName: true, payAccountNo: true, payAccountName: true, bankAccountNote: true } },
      attachments: { where: { archivedAt: null }, orderBy: { id: "asc" }, select: { id: true, sha256: true, sizeBytes: true } },
      lines: {
        orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
        select: { description: true, qty: true, unitPrice: true, discount: true, vatRateBp: true, accountId: true, productId: true, whtIncomeType: true, whtRateBp: true, inputVatStatus: true, inputVatReason: true, projectCode: true, costCentreCode: true, fcUnitPrice: true, fcDiscount: true, fcAmount: true },
      },
    },
  });
  if (!d) return null;
  const { status, ...rest } = d;
  const iso = (x: Date | null) => x?.toISOString() ?? null;
  const body = JSON.stringify({
    ...rest,
    issueDate: iso(d.issueDate), dueDate: iso(d.dueDate), vendorInvoiceDate: iso(d.vendorInvoiceDate), fxRateDate: iso(d.fxRateDate),
    fxRate: d.fxRate == null ? null : String(d.fxRate),
    lines: d.lines.map((l) => ({ ...l, qty: String(l.qty) })),
  });
  return { hash: HASH_V + createHash("sha256").update(body).digest("hex"), open: OPEN.has(status) };
}
export async function approvalContentHash(db: Db, ctx: Ctx, docId: string): Promise<string | null> {
  return (await contentStateOf(db, ctx, docId))?.hash ?? null;
}
export type ChainStepView = { step: number; roleKey: string | null; userId: string | null; label: string; approvedById: string | null; approvedAt: Date | null; ownerOverride?: boolean };

/** ข้อความบนแถวอนุมัติเมื่อเจ้าของอนุมัติแทน (Job 0 ข้อ 3 · ร้านที่มีผู้อนุมัติไม่พอจำนวนขั้น) */
export const OWNER_OVERRIDE_PREFIX = "เจ้าของอนุมัติแทนขั้นที่";
export type ChainState = {
  required: boolean;
  enabled: boolean;
  rule: ApprovalRule | null;
  amountSatang: number;
  steps: ChainStepView[];
  /** ขั้นถัดไปที่รอ (1-based) · null = ครบ/ไม่ต้อง */
  nextStep: number | null;
  complete: boolean;
  rejected: { byId: string | null; at: Date; note: string | null } | null;
  /** audit 1214 RV2 (SF3) ▸ ลายนิ้วมือเนื้อหาปัจจุบัน — หน้าจอส่งกลับมาตอนกดอนุมัติ (ไม่ตรง = ถูกแก้หลังเปิดหน้า) */
  contentHash?: string | null;
};

/** pure — สถานะของสายจากแถว (เฉพาะแถวของกฎนี้และยอดนี้) */
export function chainStateOf(rule: ApprovalRule | null, amountSatang: number, rows: readonly ChainRow[], roleNames: Record<string, string> = {}, enabled = true, currentHash?: string | null, docOpen = false): ChainState {
  if (!enabled || !rule) return { required: false, enabled, rule: null, amountSatang, steps: [], nextStep: null, complete: true, rejected: null, contentHash: currentHash ?? null };
  const approved = new Map<number, { by: string | null; at: Date; override: boolean }>();
  let rejected: ChainState["rejected"] = null;
  for (const r of [...rows].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())) {
    if (r.ruleId !== rule.id || r.amountSatang !== amountSatang) continue;
    if (r.action === "SUBMIT") {
      approved.clear();
      rejected = null;
    } else if (r.action === "REJECT") {
      approved.clear();
      rejected = { byId: r.actorId, at: r.createdAt, note: r.note };
    } else if (r.action === "APPROVE" && docOpen && currentHash != null && r.contentHash !== currentHash) {
      // audit 1214 S2-A (S4-M1) ▸ อนุมัติเนื้อหาอื่น (แก้ร่างหลังกด) = ไม่นับ ◂
      // audit 1214 RV2 (SF3) ▸ เอกสารที่ยังเปิด (ร่าง/รออนุมัติ): นับเฉพาะแถวที่ hash รุ่นปัจจุบันตรง — แถวเก่าไม่มี hash / hash รุ่น 1 = ต้องอนุมัติใหม่
      //   (เดิมแถว null นับเสมอ) · เอกสารที่ออก/ปิดแล้ว: ไม่เทียบ (ด่านทำงานตอนออกไปแล้ว · ไฟล์แนบ/หมายเหตุหลังออกไม่ทำให้ประวัติสายกลายเป็นไม่ครบ) ◂
      continue;
    } else if (r.action === "APPROVE" && !rejected && r.step === approved.size + 1) approved.set(r.step, { by: r.actorId, at: r.createdAt, override: !!r.note?.startsWith(OWNER_OVERRIDE_PREFIX) });
  }
  const steps = rule.steps.map((s, i) => ({ step: i + 1, roleKey: s.roleKey ?? null, userId: s.userId ?? null, label: s.roleKey ? `บทบาท ${roleNames[s.roleKey] ?? s.roleKey}` : "ผู้ใช้ที่ระบุ", approvedById: approved.get(i + 1)?.by ?? null, approvedAt: approved.get(i + 1)?.at ?? null, ...(approved.get(i + 1)?.override ? { ownerOverride: true } : {}) }));
  const complete = !rejected && approved.size >= rule.steps.length;
  return { required: true, enabled, rule, amountSatang, steps, nextStep: complete || rejected ? null : approved.size + 1, complete, rejected, contentHash: currentHash ?? null };
}

export async function chainState(ctx: Ctx, doc: { id: string; docType: string; grandTotal: number }, db: Db = dbOf(ctx), config?: ApprovalConfig): Promise<ChainState> {
  const cfg = config ?? (await loadApprovalConfig(ctx));
  const rule = cfg.enabled ? pickRule(cfg.rules, doc.docType, doc.grandTotal) : null;
  if (!rule) return chainStateOf(null, doc.grandTotal, [], {}, cfg.enabled);
  const [rows, perms, cs] = await Promise.all([
    db.accountDocApproval.findMany({ where: { documentId: doc.id, systemId: ctx.systemId }, select: { ruleId: true, step: true, action: true, amountSatang: true, actorId: true, note: true, createdAt: true, contentHash: true }, orderBy: { createdAt: "asc" } }),
    getPermissionSettings(ctx),
    contentStateOf(db, ctx, doc.id),
  ]);
  return chainStateOf(rule, doc.grandTotal, rows, Object.fromEntries(perms.roles.map((r) => [r.key, r.name])), cfg.enabled, cs?.hash ?? null, cs?.open ?? false);
}

/** ข้อความรอขั้นถัดไป (ข้อความระบบ — กติกาของร้าน) */
export function chainPendingText(st: ChainState): string {
  if (st.rejected) return `เอกสารนี้ถูกตีกลับในสายอนุมัติ${st.rejected.note ? ` (${st.rejected.note})` : ""} — แก้แล้วส่งอนุมัติใหม่`;
  const next = st.steps[(st.nextStep ?? 1) - 1];
  return `ต้องผ่านการอนุมัติ ${st.steps.length} ขั้นตามกฎของร้าน (${st.rule?.id}) — รอขั้นที่ ${st.nextStep}: ${next?.label ?? "-"}`;
}

/** ด่านตอนออกเอกสาร/อนุมัติใบสั่งซื้อ — ไม่ครบ = throw ข้อความไทย */
export async function assertApprovalCompleteInTx(tx: Db, ctx: Ctx, doc: { id: string; docType: string; grandTotal: number }): Promise<void> {
  const st = await chainState(ctx, doc, tx, await loadApprovalConfig(ctx, tx)); // audit 1214 REL §5 ▸ ค่าตั้งอ่านใน tx ◂
  if (st.required && !st.complete) throw new Error(chainPendingText(st));
}

type Actor = { userId: string; actorType?: "USER" | "API_KEY" | "SYSTEM" };

/**
 * จำนวนผู้อนุมัติ "คนละคน" ที่ร้านมีจริงสำหรับกฎนี้ (เจ้าของ = ทุกขั้น · บทบาทบัญชี/บทบาทระบบตรงขั้น · ผู้ใช้ที่ระบุ)
 *   excludeUserId = ผู้สร้างเอกสาร (เมื่อกฎไม่ให้อนุมัติของตัวเอง)
 */
export async function eligibleApproverCount(ctx: Ctx, rule: ApprovalRule, excludeUserId: string | null = null): Promise<number> {
  const [members, perms] = await Promise.all([
    dbOf({ tenantId: ctx.tenantId }).membership.findMany({ where: { tenantId: ctx.tenantId }, select: { id: true, userId: true, role: true } }),
    getPermissionSettings(ctx),
  ]);
  const ok = new Set<string>();
  for (const m of members) {
    if (excludeUserId && m.userId === excludeUserId) continue;
    const fits = m.role === "OWNER" || rule.steps.some((st) => (st.userId && st.userId === m.userId) || (st.roleKey && (perms.members[m.id] === st.roleKey || m.role === st.roleKey)));
    if (fits) ok.add(m.userId);
  }
  return ok.size;
}

/** กฎที่ผู้อนุมัติปัจจุบันไม่พอจำนวนขั้น (คำเตือนตอนบันทึกกฎ) */
export async function unsatisfiableRules(ctx: Ctx, rules: readonly ApprovalRule[]): Promise<{ id: string; steps: number; approvers: number }[]> {
  const out: { id: string; steps: number; approvers: number }[] = [];
  for (const r of rules) {
    const n = await eligibleApproverCount(ctx, r);
    if (n < r.steps.length) out.push({ id: r.id, steps: r.steps.length, approvers: n });
  }
  return out;
}

export function unsatisfiableText(rows: readonly { id: string; steps: number; approvers: number }[]): string | null {
  if (!rows.length) return null;
  return `คำเตือน: ${rows.map((r) => `กฎ ${r.id} มี ${r.steps} ขั้น แต่ร้านมีผู้อนุมัติได้ ${r.approvers} คน`).join(" · ")} — ขั้นที่เหลือเจ้าของร้านอนุมัติแทนได้ (บันทึกว่า "${OWNER_OVERRIDE_PREFIX} n") หรือเพิ่มสมาชิกในบทบาทนั้น`;
}

async function canDecide(ctx: Ctx, st: ChainState, actor: Actor, doc: { createdById: string | null }, decision: "APPROVE" | "REJECT" = "APPROVE"): Promise<{ ok: true; ownerOverride?: boolean } | { ok: false; reason: string }> {
  if (!st.required || !st.rule) return { ok: false, reason: "เอกสารนี้ไม่ต้องผ่านสายอนุมัติ" };
  if (st.complete) return { ok: false, reason: "อนุมัติครบทุกขั้นแล้ว" };
  if (st.rejected) return { ok: false, reason: "เอกสารถูกตีกลับ — ต้องส่งอนุมัติใหม่ก่อน" };
  const step = st.rule.steps[(st.nextStep ?? 1) - 1]!;
  // Job 0 ข้อ 3 ▸ ร้านมีผู้อนุมัติคนละคนไม่พอจำนวนขั้น (เช่น ร้านเจ้าของคนเดียว) = เจ้าของอนุมัติขั้นที่เหลือแทนได้ (บันทึกว่าแทน) ◂
  if (decision === "APPROVE") {
    const self = !st.rule.allowSelf && doc.createdById === actor.userId;
    const again = st.steps.some((s) => s.approvedById === actor.userId);
    if (self || again) {
      const mm = await dbOf({ tenantId: ctx.tenantId }).membership.findFirst({ where: { tenantId: ctx.tenantId, userId: actor.userId }, select: { role: true } });
      if (mm?.role === "OWNER" && (await eligibleApproverCount(ctx, st.rule, st.rule.allowSelf ? null : doc.createdById)) < st.steps.length) return { ok: true, ownerOverride: true };
    }
  }
  if (!st.rule.allowSelf && doc.createdById && doc.createdById === actor.userId) return { ok: false, reason: "ผู้สร้างเอกสารอนุมัติเอกสารของตัวเองไม่ได้ตามกฎของร้าน" };
  // ตีกลับได้แม้เคยอนุมัติขั้นก่อน (การอนุมัติแต่ละขั้นต้องเป็นคนละคน — การตีกลับไม่ต้อง)
  if (decision === "APPROVE" && st.steps.some((s) => s.approvedById === actor.userId)) return { ok: false, reason: "อนุมัติขั้นก่อนหน้าไปแล้ว — ขั้นถัดไปต้องเป็นผู้อนุมัติคนอื่น" };
  const m = await dbOf({ tenantId: ctx.tenantId }).membership.findFirst({ where: { tenantId: ctx.tenantId, userId: actor.userId }, select: { id: true, role: true } });
  if (m?.role === "OWNER") return { ok: true };
  if (step.userId && step.userId === actor.userId) return { ok: true };
  if (step.roleKey && m) {
    const perms = await getPermissionSettings(ctx);
    // บทบาทบัญชีของร้าน (accountRoleMembers) หรือบทบาทระบบ (OWNER/MANAGER = Membership.role)
    if (perms.members[m.id] === step.roleKey || m.role === step.roleKey) return { ok: true };
  }
  return { ok: false, reason: `ขั้นที่ ${st.nextStep} ต้องอนุมัติโดย ${st.steps[(st.nextStep ?? 1) - 1]?.label ?? "-"}` };
}

async function docOf(ctx: Ctx, docId: string) {
  return dbOf(ctx).accountDocument.findFirst({ where: { id: docId, tenantId: ctx.tenantId, systemId: ctx.systemId }, select: { id: true, docType: true, grandTotal: true, status: true, createdById: true, docNo: true } });
}

const OPEN = new Set(["DRAFT", "AWAITING_APPROVAL"]);

export async function decideApproval(
  ctx: Ctx,
  docId: string,
  actor: Actor,
  decision: "APPROVE" | "REJECT",
  note?: string | null,
  /** audit 1214 RV2 (SF3) ▸ expectedHash = ลายนิ้วมือที่ผู้อนุมัติเห็นบนหน้าจอ (ไม่ส่ง = ไม่เทียบ · ส่งค่าว่าง/ไม่ตรง = ปฏิเสธการอนุมัติ) */
  opts: { expectedHash?: string | null } = {},
): Promise<{ ok: true; state: ChainState; poApproved?: boolean } | { ok: false; reason: string }> {
  if (decision === "REJECT" && !note?.trim()) return { ok: false, reason: "กรุณาระบุเหตุผลที่ตีกลับ" };
  // audit 1214 RV2 (SF3) ▸ ตัดสิน + เขียนแถวใต้ล็อกแถวเอกสาร (แก้ร่างที่ล็อกแถวรอจนบันทึกเสร็จ · hash ที่บันทึก = hash ที่เทียบ) ◂
  const out = await dbOf(ctx).$transaction(async (t) => {
    const tx = t as unknown as Db;
    await tx.$queryRaw`SELECT "id" FROM "AccountDocument" WHERE "id" = ${docId} AND "tenantId" = ${ctx.tenantId} AND "systemId" = ${ctx.systemId} FOR UPDATE`;
    const doc = await tx.accountDocument.findFirst({ where: { id: docId, tenantId: ctx.tenantId, systemId: ctx.systemId }, select: { id: true, docType: true, grandTotal: true, status: true, createdById: true, docNo: true } });
    if (!doc) return { ok: false as const, reason: "ไม่พบเอกสาร" };
    if (!OPEN.has(doc.status)) return { ok: false as const, reason: "อนุมัติได้เฉพาะเอกสารร่าง/รออนุมัติ" };
    const st = await chainState(ctx, doc, tx);
    if (decision === "APPROVE" && opts.expectedHash !== undefined && (!opts.expectedHash || opts.expectedHash !== st.contentHash)) {
      return { ok: false as const, reason: "เอกสารถูกแก้ไขหลังจากที่คุณเปิดหน้านี้ — โหลดหน้าใหม่ ตรวจเนื้อหาล่าสุด แล้วจึงอนุมัติ" };
    }
    // audit 1214 RV3 (SF3) ▸ ตีกลับก็เทียบเมื่อส่ง hash มา (ไม่ว่าง) — ตีกลับเนื้อหาที่ไม่ได้เห็นจริงไม่ได้ · ฟอร์มเก่าที่ไม่มีช่อง (ค่าว่าง) ตีกลับได้ตามเดิม ◂
    if (decision === "REJECT" && opts.expectedHash && opts.expectedHash !== st.contentHash) {
      return { ok: false as const, reason: "เอกสารถูกแก้ไขหลังจากที่คุณเปิดหน้านี้ — โหลดหน้าใหม่ ตรวจเนื้อหาล่าสุด แล้วจึงตีกลับ" };
    }
    const can = await canDecide(ctx, st, actor, doc, decision);
    if (!can.ok) return can;
    // audit 1214 S2-A (S4-M3) ▸ ขั้นสุดท้ายของสาย = การอนุมัติที่มีผลจริง ⇒ ผู้กดต้องอยู่ในเพดานอนุมัติรายคนของตัวเอง (ชนิดที่มีเพดาน) ◂
    if (decision === "APPROVE" && st.nextStep === st.steps.length) {
      const { checkPersonCapForDoc, membershipCtxOfUser } = await import("./approval-cap");
      const cap = await checkPersonCapForDoc({ tenantId: ctx.tenantId, systemId: ctx.systemId, docId: doc.id, m: await membershipCtxOfUser(ctx.tenantId, actor.userId), userId: actor.userId });
      if (!cap.ok) return { ok: false as const, reason: cap.reason };
    }
    const override = "ownerOverride" in can && can.ownerOverride === true;
    const rowNote = override ? `${OWNER_OVERRIDE_PREFIX} ${st.nextStep}${note?.trim() ? ` · ${note.trim()}` : ""}` : note?.trim() || null;
    await tx.accountDocApproval.create({ data: { tenantId: ctx.tenantId, systemId: ctx.systemId, documentId: doc.id, ruleId: st.rule!.id, step: st.nextStep!, totalSteps: st.steps.length, action: decision, amountSatang: doc.grandTotal, actorId: actor.userId, note: rowNote, contentHash: st.contentHash ?? null } });
    return { ok: true as const, doc, st, override, rowNote };
  }, { timeout: 20_000, maxWait: 10_000 });
  if (!out.ok) return out;
  const { doc, st, override, rowNote } = out;
  await writeAudit({ tenantId: ctx.tenantId, actorId: actor.userId, actorType: actor.actorType ?? "USER", action: `account.doc.approval.${decision === "APPROVE" ? "approve" : "reject"}`, targetType: "AccountDocument", targetId: doc.id, after: { rule: st.rule!.id, step: st.nextStep, of: st.steps.length, amountSatang: doc.grandTotal, note: rowNote, ...(override ? { ownerOverride: true } : {}) } });
  const after = await chainState(ctx, doc);
  let poApproved: boolean | undefined;
  if ((doc.docType === "PURCHASE_ORDER" || doc.docType === "ASSET_PURCHASE_ORDER") && doc.status === "AWAITING_APPROVAL") {
    // ตีกลับในสาย = ใบสั่งซื้อยังรออนุมัติ (แก้แล้วส่งอนุมัติใหม่ได้) · ปฏิเสธถาวรใช้ปุ่ม "ไม่อนุมัติ" เดิม
    const { approvePurchaseOrder } = await import("./expense");
    if (after.complete) poApproved = (await approvePurchaseOrder(ctx.tenantId, ctx.systemId, doc.id, actor.userId)).ok;
  }
  return { ok: true, state: after, ...(poApproved !== undefined ? { poApproved } : {}) };
}

/** ส่งอนุมัติ (เริ่มรอบใหม่หลังตีกลับ/แก้ยอด) — บันทึกแถว SUBMIT */
export async function submitApproval(ctx: Ctx, docId: string, actor: Actor): Promise<{ ok: true; state: ChainState } | { ok: false; reason: string }> {
  const doc = await docOf(ctx, docId);
  if (!doc) return { ok: false, reason: "ไม่พบเอกสาร" };
  if (!OPEN.has(doc.status)) return { ok: false, reason: "ส่งอนุมัติได้เฉพาะเอกสารร่าง/รออนุมัติ" };
  const st = await chainState(ctx, doc);
  if (!st.required) return { ok: false, reason: "เอกสารนี้ไม่ต้องผ่านสายอนุมัติ (ไม่มีกฎที่ตรงชนิด/ยอด หรือปิดค่าตั้งอยู่)" };
  await dbOf(ctx).accountDocApproval.create({ data: { tenantId: ctx.tenantId, systemId: ctx.systemId, documentId: doc.id, ruleId: st.rule!.id, step: 0, totalSteps: st.steps.length, action: "SUBMIT", amountSatang: doc.grandTotal, actorId: actor.userId, contentHash: await approvalContentHash(dbOf(ctx), ctx, doc.id) } });
  await writeAudit({ tenantId: ctx.tenantId, actorId: actor.userId, actorType: actor.actorType ?? "USER", action: "account.doc.approval.submit", targetType: "AccountDocument", targetId: doc.id, after: { rule: st.rule!.id, amountSatang: doc.grandTotal } });
  return { ok: true, state: await chainState(ctx, doc) };
}

/** เอกสารที่รอขั้นของผู้ใช้นี้ (ร่าง/รออนุมัติ · ไม่เกิน 200 ใบล่าสุด) */
export async function pendingForUser(ctx: Ctx, userId: string): Promise<{ id: string; docType: string; docNo: string | null; grandTotal: number; nextStep: number; label: string }[]> {
  const cfg = await loadApprovalConfig(ctx);
  if (!cfg.enabled || !cfg.rules.length) return [];
  const types = [...new Set(cfg.rules.flatMap((r) => r.docTypes))];
  const docs = await dbOf(ctx).accountDocument.findMany({ where: { tenantId: ctx.tenantId, systemId: ctx.systemId, status: { in: ["DRAFT", "AWAITING_APPROVAL"] }, docType: { in: types as never[] } }, select: { id: true, docType: true, docNo: true, grandTotal: true, createdById: true, status: true }, orderBy: { updatedAt: "desc" }, take: 200 });
  const out: { id: string; docType: string; docNo: string | null; grandTotal: number; nextStep: number; label: string }[] = [];
  for (const d of docs) {
    const st = await chainState(ctx, d, undefined, cfg);
    if (!st.required || st.complete || st.rejected) continue;
    if ((await canDecide(ctx, st, { userId }, d)).ok) out.push({ id: d.id, docType: d.docType, docNo: d.docNo, grandTotal: d.grandTotal, nextStep: st.nextStep!, label: st.steps[st.nextStep! - 1]!.label });
  }
  return out;
}
