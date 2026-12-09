"use server";
// ─────────────────────────────────────────────────────────────
// agency/link-actions.ts — server action ของจอ "ลิงก์ขายของเอเจนซี่" (RUN TRIPS A1.8b · มติผู้คุม รอบ 5)
// 🔴 ส่งออกเฉพาะ async function · requireUnit (ร้าน/ผู้ใช้/หน่วยจาก session + slug ของหน้า) — ไม่รับ tenantId/unitId/actor จากฟอร์ม
// 🔴 สิทธิ์ตรวจฝั่งเซิร์ฟเวอร์สองชั้น: assertCan จากสมาชิกภาพของ session (ชั้นแรก) + บริการ (createAgentLink/revokeAgentLink: agency.link.manage + การมองเห็นบัญชี/หน่วย/ทริป) — ไม่มีสิทธิ์ ⇒ { ok:false, code:"FORBIDDEN" } ไม่ throw
// 🔴 agentAccountId/productId/linkId จากฟอร์มเป็นค่าที่บริการตรวจการมองเห็นซ้ำเสมอ · หน่วยของลิงก์ = หน่วยของหน้าเท่านั้น
// ─────────────────────────────────────────────────────────────
import { requireUnit } from "@/lib/core/context";
import { assertCan, ForbiddenError, type MembershipCtx } from "@/lib/core/rbac";
import { createAgentLink, revokeAgentLink } from "./links";
import { agentLinkUrlFor, exportAgentLinkResultsCsv } from "./links-vm";

const isRec = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const str = (o: Record<string, unknown>, k: string): string | undefined => (typeof o[k] === "string" && (o[k] as string).length <= 200 ? (o[k] as string) : undefined);
export type AgentLinkActionResult =
  | { ok: true; link: { id: string; code: string; version: number }; warnings: string[]; url?: string | null /* TRIPS A1.8b รอบแก้ ▸ URL ของลิงก์ที่เพิ่งสร้าง (ตัวช่วยเดียวกับจอ) ◂ */ }
  | { ok: false; code: string; reason?: string; capPct?: number /* TRIPS A1.8b รอบแก้ ▸ เพดานที่บริการใช้จริง ◂ */ };

/** ร้าน/ผู้ใช้/หน่วยจาก session + ด่านสิทธิ์ชั้นแรก (บริการตรวจซ้ำจากสมาชิกภาพสดเสมอ) — ไม่มีสิทธิ์ ⇒ allowed false */
async function ctxOf(unitSlug: unknown, needs: readonly string[]) {
  const { auth, unit } = await requireUnit(String(unitSlug ?? ""));
  const p = auth.active.permissions;
  const m: MembershipCtx = {
    role: auth.active.role,
    unitAccess: Array.isArray(auth.active.unitAccess) ? auth.active.unitAccess.filter((x): x is string => typeof x === "string") : [],
    permissions: typeof p === "object" && p !== null && !Array.isArray(p) ? (p as Record<string, unknown>) : {},
  };
  let allowed = false;
  for (const action of needs) {
    try {
      assertCan(m, { module: "agency", action });
      allowed = true;
      break;
    } catch (err) {
      if (!(err instanceof ForbiddenError)) throw err;
    }
  }
  return { ctx: { tenantId: auth.active.tenantId, actorUserId: auth.user.id }, unitId: unit.id, allowed };
}
const MANAGE = ["agency.link.manage"] as const;
const READ = ["agency.link.manage", "agency.account.view"] as const;

/**
 * สร้างลิงก์ — input: { agentAccountId, scope: "SHOP"|"UNIT"|"PRODUCT", productId?, discountPct? ("5" · ว่าง = ไม่มี), salesUserId?, showBrand, idempotencyKey }
 * % ⇒ bp (×100 · ทศนิยมไม่เกิน 2 ตำแหน่ง) · ขอบเขต UNIT/PRODUCT ⇒ unitId ของหน้า (ไม่รับ unitId จากฟอร์ม)
 */
export async function createAgentLinkAction(unitSlug: string, input: unknown): Promise<AgentLinkActionResult> {
  const { ctx, unitId, allowed } = await ctxOf(unitSlug, MANAGE);
  if (!allowed) return { ok: false, code: "FORBIDDEN" };
  const i = isRec(input) ? input : {};
  const scope = str(i, "scope");
  if (scope !== "SHOP" && scope !== "UNIT" && scope !== "PRODUCT") return { ok: false, code: "VALIDATION", reason: "BAD_INPUT" };
  const raw = (str(i, "discountPct") ?? "").trim();
  let discountBp: number | undefined;
  if (raw !== "") {
    if (/^\d{1,3}\.\d{3,}$/.test(raw)) return { ok: false, code: "VALIDATION", reason: "DISCOUNT_DECIMALS" }; // TRIPS A1.8b รอบแก้ ▸ ข้อความเฉพาะ "ทศนิยมเกิน 2 ตำแหน่ง" ◂
    if (!/^\d{1,3}(\.\d{1,2})?$/.test(raw)) return { ok: false, code: "VALIDATION", reason: "DISCOUNT_FORMAT" };
    discountBp = Math.round(Number(raw) * 100);
    if (discountBp > 10_000) return { ok: false, code: "VALIDATION", reason: "DISCOUNT_FORMAT" };
    if (discountBp === 0) discountBp = undefined;
  }
  const productId = scope === "PRODUCT" ? str(i, "productId") : undefined;
  if (scope === "PRODUCT" && !productId) return { ok: false, code: "VALIDATION", reason: "PRODUCT_REQUIRED" };
  const sales = str(i, "salesUserId");
  const r = await createAgentLink(ctx, {
    agentAccountId: str(i, "agentAccountId") ?? "",
    ...(scope === "SHOP" ? {} : { unitId }),
    ...(productId ? { productId } : {}),
    ...(sales ? { salesUserId: sales } : {}),
    ...(discountBp !== undefined ? { discountBp } : {}),
    showBrand: i.showBrand === true,
    idempotencyKey: str(i, "idempotencyKey") ?? "",
  });
  if (!r.ok) return { ok: false, code: r.code, ...(r.reason ? { reason: r.reason } : {}), ...(typeof r.capPct === "number" ? { capPct: r.capPct } : {}) };
  const url = await agentLinkUrlFor(ctx.tenantId, { code: r.link.code, productId: r.link.productId }).catch(() => null);
  return { ok: true, link: { id: r.link.id, code: r.link.code, version: r.link.version }, warnings: r.warnings, url };
}

/** เพิกถอน — input: { linkId, expectedVersion } · บริการตรวจสิทธิ์/การมองเห็น/เวอร์ชัน */
export async function revokeAgentLinkAction(unitSlug: string, input: unknown): Promise<AgentLinkActionResult> {
  const { ctx, unitId, allowed } = await ctxOf(unitSlug, MANAGE);
  if (!allowed) return { ok: false, code: "FORBIDDEN" };
  const i = isRec(input) ? input : {};
  const v = i.expectedVersion;
  // TRIPS A1.8b รอบแก้ ▸ มติรอบ 6 ข้อ 2: ส่งหน่วยของหน้า — บริการปฏิเสธลิงก์ของหน่วยอื่น และลิงก์ทั้งร้านเมื่อผู้ใช้ถูกจำกัดหน่วย ◂
  const r = await revokeAgentLink(ctx, { linkId: str(i, "linkId") ?? "", unitId, ...(typeof v === "number" && Number.isInteger(v) ? { expectedVersion: v } : {}) });
  if (!r.ok) return { ok: false, code: r.code, ...(r.reason ? { reason: r.reason } : {}) };
  return { ok: true, link: { id: r.link.id, code: r.link.code, version: r.link.version }, warnings: [] };
}

/** ส่งออก CSV ของผลของลิงก์ (ช่วง/เอเจนซี่/ลิงก์เดียวกับจอ) — input: { agentId?, linkId?, range? } */
export async function exportAgentLinkResultsCsvAction(unitSlug: string, input: unknown): Promise<{ ok: true; csv: string; filename: string } | { ok: false; code: string }> {
  const { ctx, unitId, allowed } = await ctxOf(unitSlug, READ);
  if (!allowed) return { ok: false, code: "FORBIDDEN" };
  const i = isRec(input) ? input : {};
  const r = await exportAgentLinkResultsCsv(ctx, { unitId, ...(str(i, "agentId") ? { agentId: str(i, "agentId") } : {}), ...(str(i, "linkId") ? { linkId: str(i, "linkId") } : {}), ...(str(i, "range") ? { range: str(i, "range") } : {}) });
  return r.ok ? r : { ok: false, code: r.code };
}
