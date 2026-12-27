// campaign-port.ts — ช่องเสียบ "แคมเปญ" ของ REST ระบบสมาชิก (M3.10 · op `campaigns.*`)
//
// ปัญหา: แคมเปญ v2 (M3.2) เป็นของโมดูล **marketing** — แต่ op ของมันต้องอยู่ในทะเบียน REST ของระบบสมาชิก
// (`/api/v1/member/campaigns/*` · สกิล AI `members`) ⇒ ถ้า `ops/campaigns.ts` import `@/lib/modules/marketing`
// ตรง ๆ = เกิดเส้น member→marketing ใหม่ใน fitness F2 (ทิศที่อนุญาตวันนี้คือ marketing→member ทางเดียว)
// และเกิดวงจรตอนโหลดไฟล์ marketing ⇄ member
//
// ทางออก (แบบเดียวกับ `member-hooks.ts` / `approval-effects.ts`): โมดูลสมาชิกประกาศ "ช่องเสียบ" ที่นี่
// โดยไม่รู้จัก marketing เลย แล้ว **composition root** `src/lib/member-api-ports.ts` (นอก modules) เป็นคนเสียบ
// ตัวจริงของ marketing เข้ามา · ยังไม่มีใครเสียบ = โหลด root แบบ dynamic ครั้งแรกที่ถูกเรียก (idempotent)
//
// 🔴 ชนิดข้อมูลของ marketing ไม่ข้ามมาที่นี่ (import type ก็นับเป็นเส้น) — ผลลัพธ์เป็น `unknown` ที่ผ่าน
//    `jsonSafe` ที่ชั้น op · ข้อมูลขาเข้าเป็นรูปของสัญญา REST เอง (`CampaignPortInput`)

import { ApiError, nothingWritten } from "@/lib/api/respond"; // CRM C5.5 ▸ RV-2 +nothingWritten ◂
import type { MemberActor } from "../access";

export type CampaignPortCtx = {
  tenantId: string;
  /** ระบบสมาชิกที่คีย์ผูก (แคมเปญเล็งสมาชิกของระบบนี้) */
  memberSystemId: string;
  actorUserId: string | null;
};

/** ข้อมูลแคมเปญตามสัญญา REST (ส่วนที่ PATCH ไม่ส่ง = ใช้ค่าเดิม · กลุ่มเป้าหมาย: `audienceChange`) */
export type CampaignPortInput = {
  name?: string;
  segmentId?: string | null;
  definition?: unknown;
  channels?: string[];
  content?: unknown;
  variantB?: unknown;
  holdoutPct?: number;
  attachVoucherTemplateId?: string | null;
  couponCode?: string | null;
  scheduledAt?: string | null;
  /** ใบที่ผู้เรียกอ่านไป (`updatedAt`) — ใบถูกแก้หลังจากนั้น = 409 */
  expectedUpdatedAt?: string;
  /** แบบ voucher ที่ผู้เรียกเห็น (`voucherMark` ของ `get` · null = ไม่ได้แนบ/ไม่พบแบบ) — ใบที่บันทึกจะแนบแบบที่ไม่ใช่อย่างนี้ = 409 */
  expectedVoucherMark?: string | null;
};
/** สิ่งที่คนกดส่งเห็นก่อนกด (ความหมายเดียวกับตอนแก้) */
export type CampaignSendInput = Pick<CampaignPortInput, "expectedUpdatedAt" | "expectedVoucherMark">;

export type CampaignTestInput = { channel?: string | null };

export type MemberCampaignPort = {
  list(c: CampaignPortCtx, actor: MemberActor): Promise<unknown>;
  get(c: CampaignPortCtx, actor: MemberActor, id: string): Promise<unknown>;
  create(c: CampaignPortCtx, actor: MemberActor, input: CampaignPortInput): Promise<{ id: string; note?: string; note_th?: string }>;
  /** `note` (อังกฤษ) + `note_th` (ไทย) = ใบที่ตั้งเวลาไว้จะส่งด้วยสิทธิ์ของใคร แนบ voucher อะไร · หรือบันทึกแล้วแต่จะไม่ถูกส่งเอง/ส่งไม่ได้เลย เพราะอะไร */
  update(c: CampaignPortCtx, actor: MemberActor, id: string, input: CampaignPortInput): Promise<{ id: string; note?: string; note_th?: string }>;
  preview(c: CampaignPortCtx, actor: MemberActor, id: string): Promise<unknown>;
  testSend(c: CampaignPortCtx, actor: MemberActor, id: string, input: CampaignTestInput): Promise<unknown>;
  send(c: CampaignPortCtx, actor: MemberActor, id: string, input?: CampaignSendInput): Promise<unknown>;
  cancel(c: CampaignPortCtx, actor: MemberActor, id: string): Promise<unknown>;
  stats(c: CampaignPortCtx, actor: MemberActor, id: string): Promise<unknown>;
};

/**
 * ระบบสมาชิกที่แคมเปญนี้เป็นของ — ระบบการตลาดมีตัวเดียวต่อร้าน ⇒ แคมเปญของทุกระบบสมาชิกอยู่รวมกัน ต้องแยกด้วยค่านี้เสมอ
 *   ใบรุ่นแรกไม่มีช่องของตัวเอง เก็บไว้ใน `segmentJson.memberSystemId` · null = ใบเก่าที่ไม่ได้บันทึกเจ้าของไว้เลย
 */
export function campaignOwner(row: { memberSystemId: string | null; segmentJson?: unknown }): string | null {
  const old = (row.segmentJson as { memberSystemId?: unknown } | null)?.memberSystemId;
  return row.memberSystemId ?? (typeof old === "string" && old ? old : null);
}

/** อายุการจองใบของรอบส่ง: ยาวกว่าเพดานเวลาของ cron/คำขอ (300 วิ) · ผู้ส่งต่ออายุทุกนาที ⇒ เกินนี้ = โปรเซสดับ */
export const CAMPAIGN_LEASE_MS = 10 * 60_000;
/** มีรอบส่งถือใบอยู่ตอนนี้ไหม — ตัวตัดสินเดียวของตัวส่ง การ์ดยืนยัน และ REST */
export const campaignSending = (row: { sendClaimedAt: Date | null }, now: Date): boolean => !!row.sendClaimedAt && row.sendClaimedAt.getTime() >= now.getTime() - CAMPAIGN_LEASE_MS;

let port: MemberCampaignPort | null = null;

/** เสียบตัวจริง (เรียกจาก composition root เท่านั้น · เรียกซ้ำ = ทับด้วยตัวเดิม) */
export function registerMemberCampaignPort(p: MemberCampaignPort): void {
  port = p;
}

/** ตัวจริงของแคมเปญ — ยังไม่เสียบ = โหลด composition root ให้เอง 1 ครั้ง */
export async function campaignPort(): Promise<MemberCampaignPort> {
  if (!port) {
    const root = await import("@/lib/member-api-ports");
    root.registerMemberApiPorts();
  }
  if (!port) {
    // CRM C5.5 ▸ RV-2: ยังไม่ได้เริ่มงานใด (ไม่มีตัวแคมเปญให้เรียก) ⇒ ติดธงให้การจอง idempotency ถูกปล่อย ◂
    throw nothingWritten(
      new ApiError(
        503,
        "upstream_unavailable",
        "ระบบแคมเปญยังไม่พร้อมให้บริการในตอนนี้ — ลองใหม่อีกครั้งในอีกสักครู่",
        "The campaign module is not wired into the member API on this server.",
      ),
    );
  }
  return port;
}
