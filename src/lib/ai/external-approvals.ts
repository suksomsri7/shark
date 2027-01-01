// external-approvals.ts — ข้อมูลของหน้าเว็บ "รออนุมัติ" (/app/ai-inbox · ใบงาน H2) = ข้อเสนอ/แผนจาก AI ภายนอก (คีย์ API + แอปที่เชื่อม OAuth) ของร้านเดียว
//   รายการ + สิทธิ์กด (`canApprove`) = `inboxForUser` ตัวเดียวกับกล่องของแอป — ไม่มีกติกาสิทธิ์ใหม่ที่นี่ · การกดจริงผ่าน action เดิม (ตรวจซ้ำทั้งหมด)
//   ข้อความ: คนที่กดได้ = ฉบับเต็ม (แบบเดียวกับ inboxProposalFull / การ์ดเว็บเดิม) · คนที่กดไม่ได้ = ข้อความของกล่องรวม (ปิดเบอร์/อีเมล ตัดยาว) · ไม่มี payload ออกไปหน้าจอ
//   ไม่ขึ้นกับสวิตช์ LEKHA_OWN_AI (ทำงานเหมือนกันทั้งสองค่า)
import { tenantDb } from "@/lib/core/db";
import { grantRoomOrigins } from "./grant-room-origins";
import type { ConfirmKind } from "./confirm-text";
import { toPending, toPendingPlan, type PendingFence, type PendingPlanStep } from "./pending-view";
import { approvableIdsFor, inboxForUser } from "./secretary/inbox";
import { kindLabelsOf } from "./secretary/dto";

export type ExternalApproval = {
  id: string;
  type: "proposal" | "plan";
  /** ชื่อการเชื่อมต่อ (ชื่อคีย์/ชื่อแอป · "" = คีย์ถูกลบ) */
  connection: string;
  /** key = คีย์ API ของร้าน · app = แอปที่ผู้ใช้เชื่อมเอง */
  via: "key" | "app";
  /** การเชื่อมต่อถูกตัด/หมดอายุแล้ว ⇒ ยืนยันไม่ได้ ตีกลับได้ */
  inactive: boolean;
  summary: string;
  steps: PendingPlanStep[];
  kindLabel: string | null;
  moduleLabel: string | null;
  canApprove: boolean;
  /** ต้องยืนยัน 2 ชั้น */
  destructive: boolean;
  neutralConfirm: string | null;
  /** ประเภทของการยืนยันสองชั้น · null = ชั้นเดียว หรือคนนี้กดไม่ได้ */
  confirmKind: ConfirmKind | null;
  /** แผนที่มีขั้นส่งถึงลูกค้าปนกับงานประเภทอื่น */
  alsoSends: boolean;
  fence: PendingFence | null;
  createdAt: string;
  expiresAt: string | null;
};

const TAKE = 100; // เพดานต่อกลุ่ม (ห้องคีย์ · ห้องของแอปที่เชื่อมเอง) — แยกกลุ่ม ใบท่วมของกลุ่มหนึ่งจึงไม่บังอีกกลุ่ม

/** รายการที่ผู้ใช้นี้เห็นในร้านนี้ (ใหม่ → เก่า) · ไม่ได้เป็นสมาชิกของร้าน = [] */
export async function listExternalApprovals(tenantId: string, userId: string): Promise<ExternalApproval[]> {
  if (!tenantId || !userId) return [];
  const items = (await inboxForUser(userId, { tenantId, take: TAKE, external: true })).filter((i) => i.origin);
  if (items.length === 0) return [];
  const db = tenantDb({ tenantId });
  const idsOf = (type: "proposal" | "plan") => items.filter((i) => i.type === type && i.canApprove).map((i) => i.id);
  const [props, plans, dangerous] = await Promise.all([
    db.aiProposal.findMany({ where: { id: { in: idsOf("proposal") } }, select: { id: true, kind: true, summary: true, risk: true, payload: true } }),
    db.aiPlan.findMany({ where: { id: { in: idsOf("plan") } }, select: { id: true, title: true, hasDestructive: true, stepsJson: true } }),
    db.aiPlan.findMany({ where: { id: { in: items.filter((i) => i.type === "plan").map((i) => i.id) }, hasDestructive: true }, select: { id: true } }),
  ]);
  const full = new Map(props.map((p) => [p.id, toPending(p)]));
  const fullPlan = new Map(await Promise.all(plans.map(async (p) => [p.id, await toPendingPlan(tenantId, p)] as const)));
  const planDanger = new Set(dangerous.map((p) => p.id));
  return items.map((i) => {
    const p = full.get(i.id);
    const labels = kindLabelsOf(i.kind);
    return {
      id: i.id,
      type: i.type,
      connection: i.origin!.name,
      via: i.origin!.kind === "external_app" ? "app" : "key",
      inactive: i.origin!.inactive === true,
      summary: p?.summary ?? fullPlan.get(i.id)?.title ?? i.summary + (i.summaryTruncated ? "…" : ""),
      steps: fullPlan.get(i.id)?.steps ?? [],
      kindLabel: labels.kindLabel ?? null,
      moduleLabel: labels.moduleLabel ?? null,
      canApprove: i.canApprove,
      destructive: i.type === "plan" ? planDanger.has(i.id) : i.risk === "DESTRUCTIVE",
      neutralConfirm: p?.neutralConfirm ?? null,
      confirmKind: (p ?? fullPlan.get(i.id))?.confirmKind ?? null,
      alsoSends: fullPlan.get(i.id)?.alsoSends === true,
      fence: p?.fence ?? null,
      createdAt: i.createdAt.toISOString(),
      expiresAt: i.expiresAt?.toISOString() ?? null,
    };
  });
}

/** จำนวนที่ผู้ใช้นี้กดยืนยันได้ (ตัวเลขข้างเมนู "รออนุมัติ") — ตัวนับเบาตัวเดียวกับ badge ของแอป จำกัดเฉพาะห้องของ AI ภายนอก */
export async function externalApprovalCount(tenantId: string, userId: string): Promise<number> {
  if (!tenantId || !userId) return 0;
  const grantRooms = [...(await grantRoomOrigins(tenantId, userId)).keys()];
  const [byKey, byApp] = await Promise.all([
    approvableIdsFor(tenantId, [userId], { startsWith: "k~" }),
    grantRooms.length ? approvableIdsFor(tenantId, [userId], { in: grantRooms }) : null,
  ]);
  return Math.min(TAKE, byKey.get(userId)?.size ?? 0) + Math.min(TAKE, byApp?.get(userId)?.size ?? 0);
}
