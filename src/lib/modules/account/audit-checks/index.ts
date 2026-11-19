// audit-checks/index.ts — ACC T7.3 ตัวรันชุดตรวจสมุด (ledger/wo-notes/T7.3.md)
//   runAudit: รันทุกเช็ก (หรือเฉพาะที่ขอ) แบบจำกัดเวลา/จำนวนต่อเช็ก · ตัดข้อค้นพบที่คนปิดไว้ · เรียงตามความสำคัญ
//   dismissFinding / reopenFinding: ปิด/เปิดคืนพร้อมเหตุผล (AuditLog `account.audit.dismiss|reopen`)
// 🔴 อ่านอย่างเดียว (ยกเว้นตารางการปิด) · ไม่มีเช็กไหนแก้สมุด — "ให้เลขาแก้" = ข้อเสนอผ่านเครื่องมือเดิม

import { tenantDb } from "@/lib/core/db";
import { writeAudit } from "@/lib/core/audit";
import { LEGAL_WARNINGS, publicCitationTh } from "@/lib/core/settings/legal/warnings";
import { AUDIT_CHECKS, auditCheckById, auditNow } from "./checks";
import { SEVERITY_RANK, type AuditCtx, type AuditFinding, type AuditSeverity } from "./types";

export * from "./types";
export { AUDIT_CHECKS, auditCheckById } from "./checks";

export type AuditCheckStatus = "OK" | "FOUND" | "TIMEOUT" | "ERROR";
export type AuditCheckResult = {
  id: string;
  titleTh: string;
  severity: AuditSeverity;
  looksAtTh: string;
  lawTh: string | null;
  fixTool: string | null;
  status: AuditCheckStatus;
  count: number;
  dismissed: number;
  ms: number;
  errorTh?: string;
};
export type AuditRun = {
  asOf: string;
  checks: AuditCheckResult[];
  findings: AuditFinding[];
  totals: { findings: number; high: number; medium: number; low: number; dismissed: number; checksRun: number; checksWithFindings: number };
};

const PER_CHECK_MS = 15_000;
const PER_CHECK_LIMIT = 200;

function lawOf(code: string | undefined): string | null {
  if (!code) return null;
  const d = (LEGAL_WARNINGS as Record<string, { lawTh?: string; citation: string }>)[code];
  if (!d) return null;
  return d.lawTh || publicCitationTh(d.citation) || null;
}

async function withTimeout<T>(p: Promise<T>, ms: number): Promise<{ ok: true; v: T } | { ok: false; timeout: boolean; e?: unknown }> {
  let t: ReturnType<typeof setTimeout> | null = null;
  try {
    const v = await Promise.race([p.then((v) => ({ ok: true as const, v })), new Promise<{ ok: false; timeout: boolean }>((r) => { t = setTimeout(() => r({ ok: false, timeout: true }), ms); })]);
    return v;
  } catch (e) {
    return { ok: false, timeout: false, e };
  } finally {
    if (t) clearTimeout(t);
  }
}

/**
 * ตรวจสมุด — `checkIds` ไม่ส่ง = ทุกเช็ก · `minSeverity` = ตัดเช็กที่ต่ำกว่า · `includeDismissed` = แสดงที่ปิดไว้ด้วย (มีธง)
 * แต่ละเช็กจำกัด 200 แถว + 15 วินาที (เกิน = TIMEOUT · ไม่ล้มทั้งรอบ)
 */
export async function runAudit(
  ctx: AuditCtx,
  opts: { asOf?: Date; checkIds?: readonly string[]; minSeverity?: AuditSeverity; includeDismissed?: boolean; limitPerCheck?: number } = {},
): Promise<AuditRun & { dismissedKeys: string[] }> {
  const asOf = opts.asOf ?? auditNow();
  const min = SEVERITY_RANK[opts.minSeverity ?? "LOW"];
  const checks = AUDIT_CHECKS.filter((c) => (!opts.checkIds?.length || opts.checkIds.includes(c.id)) && SEVERITY_RANK[c.severity] >= min);
  const dis = await tenantDb(ctx).accountAuditDismissal.findMany({ where: { reopenedAt: null, checkId: { in: checks.map((c) => c.id) } }, select: { checkId: true, findingKey: true, reason: true } });
  const disKey = new Map<string, string>(dis.map((d: { checkId: string; findingKey: string; reason: string }) => [`${d.checkId}:${d.findingKey}`, d.reason]));
  const results: AuditCheckResult[] = [];
  const findings: (AuditFinding & { dismissedReason?: string })[] = [];
  for (const c of checks) {
    const t0 = Date.now();
    const r = await withTimeout(c.run(ctx, { asOf, limit: opts.limitPerCheck ?? PER_CHECK_LIMIT }), PER_CHECK_MS);
    const base = { id: c.id, titleTh: c.titleTh, severity: c.severity, looksAtTh: c.looksAtTh, lawTh: lawOf(c.legalCode), fixTool: c.fixTool ?? null };
    if (!r.ok) {
      results.push({ ...base, status: r.timeout ? "TIMEOUT" : "ERROR", count: 0, dismissed: 0, ms: Date.now() - t0, errorTh: r.timeout ? "ตรวจไม่ทันเวลา (สมุดใหญ่) — ลองตรวจเฉพาะเช็กนี้อีกครั้ง" : "ตรวจข้อนี้ไม่สำเร็จ" });
      continue;
    }
    let shown = 0;
    let hidden = 0;
    for (const f of r.v) {
      const reason = disKey.get(`${c.id}:${f.key}`);
      if (reason !== undefined) {
        hidden++;
        if (!opts.includeDismissed) continue;
      } else shown++;
      findings.push({ ...f, checkId: c.id, severity: c.severity, lawTh: base.lawTh, ...(reason !== undefined ? { dismissedReason: reason } : {}) });
    }
    results.push({ ...base, status: shown > 0 ? "FOUND" : "OK", count: shown, dismissed: hidden, ms: Date.now() - t0 });
  }
  findings.sort((a, b) => SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity] || a.checkId.localeCompare(b.checkId) || a.key.localeCompare(b.key));
  const live = findings.filter((f) => !f.dismissedReason);
  return {
    asOf: new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" }).format(asOf),
    checks: results,
    findings,
    dismissedKeys: [...disKey.keys()],
    totals: {
      findings: live.length,
      high: live.filter((f) => f.severity === "HIGH").length,
      medium: live.filter((f) => f.severity === "MEDIUM").length,
      low: live.filter((f) => f.severity === "LOW").length,
      dismissed: results.reduce((s, r) => s + r.dismissed, 0),
      checksRun: results.length,
      checksWithFindings: results.filter((r) => r.status === "FOUND").length,
    },
  };
}

/** ข้อค้นพบหนึ่งรายการ (ตรวจเฉพาะเช็กนั้นใหม่ — ไม่เชื่อข้อมูลจากผู้เรียก) */
export async function findAuditFinding(ctx: AuditCtx, checkId: string, key: string, asOf?: Date): Promise<AuditFinding | null> {
  if (!auditCheckById(checkId)) return null;
  const r = await runAudit(ctx, { asOf, checkIds: [checkId], includeDismissed: true });
  return r.findings.find((f) => f.key === key) ?? null;
}

export type DismissResult = { ok: true } | { ok: false; reason: string };

/** ปิดข้อค้นพบพร้อมเหตุผล (ต้องเป็นข้อค้นพบที่มีอยู่จริงตอนนี้) · ซ้ำ = อัปเดตเหตุผล */
export async function dismissFinding(
  ctx: AuditCtx,
  input: { checkId: string; key: string; reason: string },
  actor: { actorType: "USER" | "API_KEY"; actorId: string | null; via?: string },
): Promise<DismissResult> {
  const reason = input.reason.trim();
  if (reason.length < 3) return { ok: false, reason: "กรุณาระบุเหตุผลที่ปิดข้อค้นพบนี้ (อย่างน้อย 3 ตัวอักษร)" };
  const f = await findAuditFinding(ctx, input.checkId, input.key);
  if (!f) return { ok: false, reason: "ไม่พบข้อค้นพบนี้ในการตรวจรอบล่าสุด (อาจถูกแก้ไปแล้ว)" };
  const db = tenantDb(ctx);
  // tenantDb ใส่ tenantId เข้า where ⇒ upsert ด้วยกุญแจ unique ไม่ได้ — หาแถวเดิมก่อน (unique systemId+checkId+findingKey กันซ้ำที่ฐาน)
  const prev = await db.accountAuditDismissal.findFirst({ where: { checkId: input.checkId, findingKey: input.key }, select: { id: true } });
  if (prev) await db.accountAuditDismissal.update({ where: { id: prev.id }, data: { reason, dismissedById: actor.actorId, actorType: actor.actorType, reopenedAt: null, reopenedById: null, createdAt: new Date() } });
  else await db.accountAuditDismissal.create({ data: { tenantId: ctx.tenantId, systemId: ctx.systemId, checkId: input.checkId, findingKey: input.key, reason, dismissedById: actor.actorId, actorType: actor.actorType } });
  await writeAudit({ tenantId: ctx.tenantId, actorType: actor.actorType, actorId: actor.actorId, action: "account.audit.dismiss", targetType: "AppSystem", targetId: ctx.systemId, after: { systemId: ctx.systemId, checkId: input.checkId, findingKey: input.key, title: f.titleTh, reason, ...(actor.via ? { via: actor.via } : {}) } });
  return { ok: true };
}

export async function reopenFinding(ctx: AuditCtx, input: { checkId: string; key: string }, actor: { actorType: "USER" | "API_KEY"; actorId: string | null }): Promise<DismissResult> {
  const db = tenantDb(ctx);
  const r = await db.accountAuditDismissal.updateMany({ where: { checkId: input.checkId, findingKey: input.key, reopenedAt: null }, data: { reopenedAt: new Date(), reopenedById: actor.actorId } });
  if (r.count === 0) return { ok: false, reason: "ข้อค้นพบนี้ไม่ได้ถูกปิดไว้" };
  await writeAudit({ tenantId: ctx.tenantId, actorType: actor.actorType, actorId: actor.actorId, action: "account.audit.reopen", targetType: "AppSystem", targetId: ctx.systemId, after: { systemId: ctx.systemId, checkId: input.checkId, findingKey: input.key } });
  return { ok: true };
}
