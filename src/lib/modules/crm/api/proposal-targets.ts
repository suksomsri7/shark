// proposal-targets.ts — "ข้อเสนอนี้ทำกับใคร" ของเครื่องมือผู้ช่วย (ผู้ตรวจอิสระ S1/S2 ของงานรวม C2a)
//
// การ์ดยืนยันต้องบอกชื่อเป้าหมาย และผู้เสนอต้องมองเห็นเป้าหมายนั้นก่อน (มองไม่เห็น = ไม่มีจริง ข้อความเดียวกัน)
// 🔴 คืนเฉพาะชื่อ (ปิดเบอร์/อีเมลที่พิมพ์ไว้ในชื่อ) — ห้ามคืนเบอร์ อีเมล หรือรหัส

import type { MemberActor } from "@/lib/modules/member";
import { crmCan } from "../access";
import { ACTIVITY_NO_TARGET_MSG } from "../activities-shared";
import { contactLabel } from "../contacts-shared";
import { prisma } from "../db";
import { companyWhere, contactWhere, dealWhere } from "../where";
import { maskPiiDeep } from "./serialize";

type Scope = { tenantId: string; systemId: string };
type Kind = "contact" | "company" | "deal" | "pipeline";
type Target = { kind: Kind; id: string; label: string };

export const NAMED_TARGET_OPS: ReadonlySet<string> = new Set(["contacts.consents.set", "contacts.privacy.eraseRequest", "contacts.privacy.eraseCancel", "activities.calls.log", "deals.pipeline.set", "companies.setParent"]);

const NOT_FOUND: Record<Kind, string> = {
  contact: "ไม่พบลูกค้าคนนี้ในระบบ CRM นี้",
  company: "ไม่พบบริษัทนี้ในระบบ CRM นี้",
  deal: "ไม่พบดีลนี้ในระบบ CRM นี้",
  pipeline: "ไม่พบสายงานนี้ในระบบ CRM นี้",
};

const text = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : null);
const shown = (name: string): string => {
  const one = String(maskPiiDeep(name.replace(/["\s]+/g, " ").trim()));
  return one.length > 80 ? `${one.slice(0, 79)}…` : one;
};

function targetsOf(opId: string, input: Record<string, unknown>, params: Record<string, string>): Target[] {
  const add = (kind: Kind, id: unknown, label: string): Target[] => (text(id) ? [{ kind, id: text(id)!, label }] : []);
  switch (opId) {
    case "contacts.consents.set":
    case "contacts.privacy.eraseRequest":
    case "contacts.privacy.eraseCancel":
      return add("contact", params.id, "ลูกค้า");
    case "activities.calls.log":
      return [...add("contact", input.contactId, "ลูกค้า"), ...add("deal", input.dealId, "ดีล"), ...add("company", input.companyId, "บริษัท")];
    case "deals.pipeline.set":
      return [...add("deal", params.id, "ดีล"), ...add("pipeline", input.pipelineId, "ไปสายงาน")];
    case "companies.setParent":
      return [...add("company", params.id, "บริษัท"), ...add("company", input.parentCompanyId, "บริษัทแม่")];
    default:
      return [];
  }
}

/** `who` null = คีย์ API (ไม่มีคน): ตรวจแค่ว่าอยู่ในระบบนี้ — ผู้เรียกห้ามส่งชื่อกลับให้คีย์ */
async function nameOf(ctx: Scope, who: MemberActor | null, t: Target): Promise<string | null> {
  const own = { id: t.id, tenantId: ctx.tenantId, systemId: ctx.systemId };
  if (t.kind === "pipeline") return (await prisma.crmPipeline.findFirst({ where: own, select: { name: true } }))?.name ?? null;
  if (who && !crmCan(who, `crm.${t.kind}.read`)) return null;
  if (t.kind === "contact") {
    const c = await prisma.crmContact.findFirst({ where: who ? { AND: [await contactWhere(ctx, who), own] } : own, select: { name: true, firstName: true, lastName: true } });
    return c ? contactLabel(c) : null;
  }
  if (t.kind === "company") return (await prisma.crmCompany.findFirst({ where: who ? { AND: [await companyWhere(ctx, who), own] } : own, select: { name: true } }))?.name ?? null;
  return (await prisma.crmDeal.findFirst({ where: who ? { AND: [await dealWhere(ctx, who), own] } : own, select: { title: true } }))?.title ?? null;
}

/** ชื่อเป้าหมายทุกตัวของข้อเสนอ เช่น `ลูกค้า "สมใจ"` · ตัวใดตัวหนึ่งมองไม่เห็น = ไม่พบทั้งใบ */
export async function proposalTargets(ctx: Scope, who: MemberActor | null, opId: string, input: unknown, params: Record<string, string>): Promise<{ ok: true; names: string[] } | { ok: false; error: string }> {
  const names: string[] = [];
  const targets = targetsOf(opId, typeof input === "object" && input !== null ? (input as Record<string, unknown>) : {}, params);
  if (opId === "activities.calls.log" && targets.length === 0) return { ok: false, error: ACTIVITY_NO_TARGET_MSG };
  for (const t of targets) {
    const name = await nameOf(ctx, who, t);
    if (name === null) return { ok: false, error: NOT_FOUND[t.kind] };
    names.push(`${t.label} "${shown(name)}"`);
  }
  return { ok: true, names };
}
