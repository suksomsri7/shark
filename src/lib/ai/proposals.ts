// ข้อเสนอการกระทำของผู้ช่วย AI (Phase 3.5 — WO-0020) — proposal → user ยืนยัน → execute
// วิสัยทัศน์เจ้าของ: user บางคนไม่รู้วิธีใช้ระบบ → ถาม AI แล้วสั่งให้ทำแทน
//   AI "เสนอ" การกระทำ (สร้าง proposal) · user "ตัดสินใจ" (กดยืนยัน/ยกเลิก) · AI "ลงมือแทน" (execute ผ่าน service เดิม)
//
// กฎเหล็ก:
// - execute อ่าน payload จากแถว DB เท่านั้น (id คือ input เดียว) — ห้ามเชื่อ client
// - assertCan สิทธิ์ของ "คนที่กดยืนยัน" ณ ตอน execute (ไม่ใช่ของ AI) ด้วย action string เดียวกับปุ่มจริงใน UI
// - ต้องเรียก service เดิมเท่านั้น (invSvc.receive / hrSvc.decideLeave / mktSvc.createCampaign) — ห้ามแตะ DB ข้าม service เพื่อ mutate
// - AiProposal เป็น tenant-scoped → tenantDb({ tenantId }) inject tenantId ให้ทุก query (กันข้ามร้าน)

import { safeCardSummary } from "@/lib/core/card-text"; // H2-R2 (M1) ◂
import { opKindProblem } from "@/lib/api/op-kind-match"; // H2-R2 (M5) ◂
import { CONFIRM_AGAIN_TH, type ConfirmKind } from "./confirm-text";
import { prisma, tenantDb } from "@/lib/core/db";
import { assertCan, evaluate, ForbiddenError, type MembershipCtx } from "@/lib/core/rbac";
import { Prisma as PrismaNs, type Prisma, type SystemType, type UnitType, type PosPayType } from "@prisma/client";
import { currentToolCallKey, parseRequestKey, toolCallRowId } from "./tool-call-key"; // SEC S3a.1-S1 R-Z7
import * as invSvc from "@/lib/modules/inventory/service";
import * as hrSvc from "@/lib/modules/hr/service";
import * as mktSvc from "@/lib/modules/marketing/service";
import * as memberSvc from "@/lib/modules/member/service";
import * as couponSvc from "@/lib/modules/coupon/service";
import * as kanbanSvc from "@/lib/modules/kanban/service";
import * as posSvc from "@/lib/modules/pos/service";
import * as bookingSvc from "@/lib/modules/booking/service";
import { canBookingAction } from "@/lib/modules/booking/access"; // AIGAP ก16 (pure) ◂
import * as hotelSvc from "@/lib/modules/hotel/service";
import * as queueSvc from "@/lib/modules/queue/service";
import * as shopSvc from "@/lib/modules/shop/service";
import * as crmSvc from "@/lib/modules/crm";
import * as kbSvc from "@/lib/modules/kb/service";
import * as schoolSvc from "@/lib/modules/school/service";
import * as clinicSvc from "@/lib/modules/clinic/service";
import * as rentalSvc from "@/lib/modules/rental/service";
import * as approvalSvc from "@/lib/modules/approval/service";
import * as rewardSvc from "@/lib/modules/reward/service";
import * as pointSvc from "@/lib/modules/point/service";
import { adjustWithApproval, manualAdjustVerdict } from "@/lib/modules/point"; // AIGAP2 ▸ ประตูปรับแต้มมือตัวเดียวกับหน้าเว็บ (เพดาน + สายอนุมัติ) ◂
import { canReadMember, hasMemberPerm, toMemberActor, type MemberActor } from "@/lib/modules/member/access"; // AIGAP2 ◂
import { MemberInputError, MemberNotFoundError } from "@/lib/modules/member/errors";
import type { RewardCtx } from "@/lib/modules/reward";
import * as ticketSvc from "@/lib/modules/ticket/service";
import * as restaurantSvc from "@/lib/modules/restaurant/order";
import * as accountFacade from "@/lib/modules/account";
import * as automationSvc from "@/lib/automation/service";
import { AUTOMATION_EVENTS, eventLabel } from "@/lib/automation/labels";
import { createSystemAutoLink, systemForUnit } from "@/lib/modules/system/service";
import type { ConvCtx } from "./conversation-owner";
import { CHAT_SEND_SENDER_NAME, chatSendBodyMax, chatSendClientMessageId, chatSendSignature } from "./secretary/chat-send"; // SEC S1.12 (pure) ◂
import { ownAiEnabled } from "@/lib/core/own-ai"; // H1-R1 ◂
import type { DispatchOut } from "./secretary/actions"; // SEC S1.8 (type เท่านั้น — ไม่มีวงโหลด) ◂
import { logOps } from "@/lib/core/ops";
import { canActOnApproval, canConfirmerSeeConversation, canSeeConversationById, findVisibleConversation } from "./conversations";
import { originRevokedNote } from "./key-room-pending"; // รอบแก้ 21 ธ.ค. (a) ◂
import { summaryHead } from "./summary-head";
import { aiSaleByKey, aiSaleKey, changedNote, cutText, endedNoteOf, findLanded, isOwnSale, isOwnText, isUnknownNote, SaleUnknown, UNKNOWN_RESULT_NOTE } from "./immediate-outcome"; // native B2-R3 ◂
import { visibleSinceFor, visibleSinceForUser, withinSight } from "./secretary/members";
import {
  accountDestructiveKinds,
  accountFenceCategories,
  accountKindAccess,
  accountPreConfirm,
  approverCanIssueDocument,
  dispatchAccountKind,
  issueDocumentAsApprover,
  isAccountKind,
} from "./account-ops";
import {
  dispatchKanbanKind,
  isKanbanKind,
  kanbanDestructiveKinds,
  kanbanKindAccess,
} from "./kanban-ops";
// M1.11 — ระบบสมาชิก: สะพานอยู่ในโมดูล (`member/api/tools.ts`) ไม่ใช่ที่นี่ เพราะทะเบียน op ของมัน
// เป็นของโมดูลล้วน ๆ · ไฟล์นี้รู้แค่ "kind `member.*` ส่งต่อไปที่ไหน" เหมือนบัญชี/บอร์ดงาน
import {
  dispatchMemberKind,
  isMemberKind,
  memberDestructiveKinds,
  memberKindAccess,
} from "@/lib/modules/member/api/tools";
// CRM C1.10 ▸ kind `crm.*` เดินผ่านทะเบียน op ของ REST CRM (สะพานอยู่ในโมดูล `crm/api/tools.ts`) ◂
// POS P3.9 ▸ R1 R3 R4 R5: kind `pos.*` + void_sale (เดิม) + pos_draft_po เดินผ่านสะพานในโมดูล (`pos/api/tools.ts`) · ด่าน R3 ของ pos_create_sale ◂
import { assertLegacySaleAllowed, dispatchPosKind, isPosKind, posDestructiveKinds, posKindAccess } from "@/lib/modules/pos/api/tools";
import { isHrApprovalEntity } from "@/lib/modules/hr/api/caller"; // HRAPI-INT-2B ◂
import { dispatchHrOpKind, hrActionSummary, hrDestructiveKinds, hrKindAccess, hrKindAnyOf, hrKindClass, hrOpCanConfirm, hrOpPreClaim, isHrOpKind, isHrSelfKind } from "@/lib/modules/hr/api/tools"; // HRAPI-0 ▸ kind `hr.*` จากทะเบียน op ของ HR ◂
import { maskName } from "./mask-name"; // AIGAP2 ◂
import * as scheduledSvc from "./scheduled";
import { AVAILABLE_FEATURE, systemDef } from "@/lib/systems";
import { fenceOf, isFenceAckNeeded, type FenceWarning } from "./account-fence"; // ACC T7.6 ◂
import { DESTRUCTIVE_KINDS, KIND_ACCESS, STALE_CARD_NOTE, UNIT_UNPICKED, hasCardPin, isBatchBKind, kindAccessKeysOf, isKnownKind as ktIsKnownKind, kindAccessOf as ktKindAccessOf, registerDerivedKinds, confirmKindField, confirmKindOf, type StaticProposalKind } from "./kind-tables"; // SEC S1.7 R-S1.7d ◂

// SEC S1.7 ▸ R-S1.7d: ชนิดคงที่ (StaticProposalKind) · ตารางสิทธิ์ · ชุดยืนยัน 2 ชั้น ย้ายไป `./kind-tables` (pure ล้วน) —
//   ไฟล์นี้เติมส่วนที่ derive จากทะเบียน op ด้วย `registerDerivedKinds` ข้างล่าง แล้ว re-export ชื่อเดิม (ผู้เรียกเดิมไม่แตะ) ◂

/**
 * kind ทั้งหมด — รวมของโมดูลบัญชีที่ derive จากทะเบียน op (`account.documents.create` ฯลฯ)
 * ไม่พิมพ์รายชื่อบัญชีซ้ำที่นี่: op เปลี่ยน/เพิ่มเมื่อไร ข้อเสนอเปลี่ยนตามทันที
 */
export type ProposalKind = StaticProposalKind | `account.${string}` | `kanban.${string}` | `member.${string}` | `crm.${string}` | `pos.${string}` | `hr.${string}`; // POS P3.9 ▸ + pos.* ◂ · HRAPI-0 ▸ + hr.* ◂

type Ctx = { tenantId: string };
/** H2-R1 ข้อ 6 ▸ ป้ายที่มาของแถวที่เกิดใหม่จากข้อเสนอ (หมายเหตุการเคลื่อนไหวสต็อก) ◂ */
const aiDoerTh = () => (ownAiEnabled() ? "ผู้ช่วย AI" : " AI ภายนอก");

const TTL_MS = 24 * 60 * 60 * 1000; // 24 ชม.

// kind ที่ "ลบข้อมูล/ยกเลิกถาวร" → risk=DESTRUCTIVE (ยืนยัน 2 ชั้นก่อนทำจริง) · ตารางสิทธิ์ต่อ kind (ต้องตรงกับ assertCan ของปุ่มจริง)
// SEC S1.7 ▸ R-S1.7d: ชุดคงที่อยู่ใน `./kind-tables` · ที่นี่เติมส่วนที่ derive จากทะเบียน op (ลำดับเดิม: คงที่ก่อน · ทะเบียนทับเมื่อชื่อชน) ◂
registerDerivedKinds({
  access: {
    ...accountKindAccess(),
    // บอร์ดงาน (K1.15) — derive จาก `op.action` ของทะเบียน API เหมือนบัญชี
    ...kanbanKindAccess(),
    // ระบบสมาชิก (M1.11) — เงื่อนไขเดียวกัน (kind `member.*` → `op.action` ของทะเบียน)
    ...memberKindAccess(),
    // CRM C1.10 ▸ kind `crm.*` → `op.action` ของทะเบียน REST CRM (kind เดิม `crm_create_lead` คงอยู่ใน STATIC_KIND_ACCESS) ◂
    ...crmSvc.crmApi.crmKindAccess(),
    // POS P3.9 ▸ R1 มติ 7: kind `pos.*` → op.action ของทะเบียน REST POS (setPrice → pos.product.setPrice · 86 → pos.sale.create · void → pos.sale.void) ◂
    ...posKindAccess(),
    ...hrKindAccess(), // HRAPI-0 ▸ kind `hr.*` → คีย์ RBAC ของปุ่มจริง ◂
  },
  anyOf: hrKindAnyOf(), // HRAPI-0 ◂
  classes: hrKindClass(), // HRAPI-FINAL-FIX L2 ◂
  fence: accountFenceCategories(),
  destructive: [
    // บัญชี: ทุก op ชนิด `danger` ที่เปิดเป็นเครื่องมือ (ยกเลิกเอกสาร/ยกเลิกการชำระ/เปิดงวด/รวมผู้ติดต่อ)
    ...accountDestructiveKinds(),
    // บอร์ดงาน (K1.15): ทุก op ชนิด `danger` ที่เปิดเป็นเครื่องมือ (เก็บการ์ด/บอร์ด/คอลัมน์ · ถอดสมาชิก)
    ...kanbanDestructiveKinds(),
    // ระบบสมาชิก (M1.11): ทุก op ชนิด `danger` ที่เปิดเป็นเครื่องมือ (รวมคนซ้ำ · ตั้งระดับด้วยมือ)
    ...memberDestructiveKinds(),
    // CRM C1.10 ▸ ทุก op ชนิด danger ของ CRM ที่เปิดเป็นเครื่องมือ ◂
    ...crmSvc.crmApi.crmDestructiveKinds(),
    ...posDestructiveKinds(), // POS P3.9 ▸ R4: pos.sales.void ◂
    ...hrDestructiveKinds(), // HRAPI-0 ▸ op danger + งานเงิน (tool.risk DESTRUCTIVE) ◂
  ],
});
export { DESTRUCTIVE_KINDS } from "./kind-tables";



// ── payload ต่อ kind (server-side เท่านั้น) ──
type ReceivePayload = { sku: string; qty: number; costSatang?: number };
type DecideLeavePayload = { leaveId: string; decision: "APPROVED" | "REJECTED" };
type CreateCampaignPayload = { name: string; channel: string; segment?: Record<string, unknown> };
type MemberCreatePayload = { name: string; phone?: string; email?: string };
type OpenSystemPayload = { type: string; name?: string };
type CreateItemPayload = { sku: string; name: string; reorderPoint?: number; costSatang?: number };
type AdjustPayload = { sku: string; newQty: number; note?: string };
type CreateEmployeePayload = { name: string; position?: string };
type CouponCreatePayload = {
  code: string;
  type: "PERCENT" | "FIXED";
  percent?: number;
  valueSatang?: number;
  usageLimit?: number;
};
type KanbanCreateCardPayload = { title: string; detail?: string; boardName?: string };
type KanbanCreateBoardPayload = { name: string; description?: string };
type RecordExpensePayload = { vendor?: string; note: string; amountSatang: number; date?: string };
type PosCreateSalePayload = {
  unitName?: string;
  memberId?: string; // SEC S3a.1-R2 ▸ R-Z42 ◂
  lines: { name: string; qty: number; unitPriceSatang: number }[];
  payType: "CASH" | "TRANSFER" | "PROMPTPAY";
  /** ยอดสุทธิที่การ์ดแสดง (เซิร์ฟเวอร์ตรึงตอนเสนอ · เฉพาะบิลที่ผูกสมาชิก) */
  totalSatang?: number;
};
type BookingCreateApptPayload = {
  unitName?: string;
  serviceName: string;
  staffName?: string;
  dateStr: string;
  startMin: number;
  customerName: string;
  customerPhone: string;
};
type HotelCreateReservationPayload = {
  unitName?: string;
  roomTypeName: string;
  guestName: string;
  guestPhone?: string;
  checkInDate: string;
  checkOutDate: string;
};
type QueueIssueTicketPayload = { unitName?: string; typeName?: string; customerName?: string };
type ShopConfirmOrderPayload = { orderCode: string };
type ShopRefundOrderPayload = { orderCode: string };
// ── Phase B2 payload ──
type CrmCreateLeadPayload = { name: string; phone?: string; email?: string; note?: string };
type KbCreateArticlePayload = { title: string; body: string; category?: string };
type SchoolEnrollPayload = {
  unitName?: string;
  courseName: string;
  className?: string;
  studentName: string;
  studentPhone: string;
};
type SchoolMarkPaidPayload = { studentName?: string; studentPhone?: string; courseName?: string; className?: string };
type ClinicCreatePatientPayload = { unitName?: string; name: string; phone: string; allergies?: string };
type RentalCreateBookingPayload = {
  unitName?: string;
  assetName: string;
  customerName: string;
  customerPhone: string;
  startDate: string;
  endDate: string;
};
type ApprovalDecidePayload = {
  requestId?: string;
  requestSummary?: string;
  decision: "APPROVED" | "REJECTED";
  note?: string;
  expectedStep?: number; // HR LEAVE-3 ▸ R2: ขั้นที่เห็นตอนเสนอ (ข้อเสนอรุ่นเก่าไม่มี) ◂
  notHr?: boolean; // HRAPI-INT-2B ▸ แอปที่เสนอไม่ได้รับอนุญาตเรื่องงานบุคคล ◂
};
type InventoryConsumePayload = { sku: string; qty: number; note?: string };
type PointAdjustPayload = {
  delta: number;
  reason?: string;
  memberCode?: string;
  customerPhone?: string;
  customerName?: string;
};
type TicketMarkPaidPayload = {
  /** audit 1214 B2 (R3 กลาง 11) ▸ ช่องทางรับเงิน · ไม่มี = เงินสด (ข้อเสนอเก่า) ◂ */
  payType?: "CASH" | "TRANSFER" | "PROMPTPAY" | "CARD";
  orderNo?: string;
  eventName?: string;
  buyerName?: string;
  buyerPhone?: string;
};
type RestaurantCloseBillPayload = {
  unitName?: string;
  tableName: string;
  payMethod?: "CASH" | "TRANSFER" | "PROMPTPAY";
};
type AiScheduleTaskPayload = { instruction: string; hourBkk: number; frequency?: string; days?: number[] };
type AutomationCreateRulePayload = {
  name: string;
  event: string;
  minAmountSatang?: number;
  notifyTitle?: string;
};
// POS P3.9 ▸ R4: VoidSalePayload ย้ายไป pos/api/tools.ts (dispatchPosKind · kind เดิม void_sale) ◂
type CancelAppointmentPayload = { appointmentId: string };
type CancelReservationPayload = { reservationId: string; reason?: string };
type KanbanArchiveCardPayload = { cardId: string };

// ── สร้างข้อเสนอ (PENDING + TTL 24 ชม.) ──
// SEC S3a.1-S1 ▸ R-Z7: ใน tool call ที่มีกุญแจ (`tc:<messageId>:<i>` — เทิร์นห้องเลขาที่รันซ้ำได้) รหัสข้อเสนอ = hash(ร้าน · บทสนทนา · กุญแจ · kind)
//   ⇒ รันซ้ำ = ใบเดิม (มีอยู่แล้ว/PK ชนตอนพร้อมกัน = คืนใบเดิม) · ไม่มีกุญแจ = cuid เดิมทุกไบต์ ◂
export async function createProposal(
  ctx: Ctx,
  input: { conversationId: string; kind: ProposalKind; summary: string; payload: Record<string, unknown>; risk?: "DESTRUCTIVE"; /** ทุกค่าใน `summary` เป็นบรรทัดเดียวแล้ว (ดู safeCardSummary) */ linesBuilt?: boolean },
): Promise<{ id: string }> {
  const mismatch = opKindProblem(input.kind, input.payload); // H2-R2 (M5) ◂
  if (mismatch) throw new Error(mismatch);
  const tcKey = currentToolCallKey();
  // ACC T7.6 ▸ ชุดข้อเสนอ: หลายใบ kind เดียวกันในเครื่องมือเดียว ⇒ ใส่ลำดับในชุดเข้ากุญแจ (ไม่มีชุด = กุญแจเดิมทุกไบต์) ◂
  const bt = fenceOf(input.payload)?.batch;
  const request = parseRequestKey(tcKey); // native B2-R3 ◂
  const fixedId = request ? request.id : tcKey ? toolCallRowId("tc", [ctx.tenantId, input.conversationId, tcKey, input.kind, ...(bt ? [`${bt.id}#${bt.index}`] : [])]) : null;
  if (fixedId) {
    const existing = await tenantDb(ctx).aiProposal.findFirst({ where: { id: fixedId }, select: { id: true } });
    if (existing) return { id: existing.id };
  }
  if (request?.reuse) {
    // native B2-R3 (H2) ▸ ใบเนื้อเดียวกันที่ยังรอคนในห้องนี้ = ใบเดียวกัน (สองใบ = AI ทำใบหนึ่ง คนกดอีกใบ = ผลสองครั้ง) ◂
    const [twin] = await prisma.$queryRaw<{ id: string }[]>`
      UPDATE "AiProposal" SET "payload" = "payload" || jsonb_build_object('_request', ${request.print}::text)
       WHERE "id" = (SELECT "id" FROM "AiProposal"
                      WHERE "tenantId" = ${ctx.tenantId} AND "conversationId" = ${input.conversationId} AND "kind" = ${input.kind} AND "status" = 'PENDING' AND "expiresAt" > now()
                        AND ("payload" - '_request') = ${JSON.stringify(input.payload)}::jsonb
                      ORDER BY "createdAt" LIMIT 1)
         AND "status" = 'PENDING'
      RETURNING "id"`;
    if (twin) return { id: twin.id };
  }
  // tenantId ใส่ตรง ๆ ให้ตรง type (guard inject ค่าเดียวกันซ้ำ — convention repo นี้) · status = PENDING (default schema)
  const row = await tenantDb(ctx).aiProposal.create({
    data: {
      ...(fixedId ? { id: fixedId } : {}),
      tenantId: ctx.tenantId,
      conversationId: input.conversationId,
      kind: input.kind,
      summary: safeCardSummary(input.summary, input.payload, input.linesBuilt === true), // H2-R2 (M1) ▸ ตาข่ายสุดท้ายของทุกเครื่องมือ ◂
      payload: { ...input.payload, ...(request ? { _request: request.print } : {}) } as Prisma.InputJsonValue,
      // ลบ/void/ยกเลิก → DESTRUCTIVE (ยืนยัน 2 ชั้น) · อื่น ๆ NORMAL (ชั้นเดียว เหมือนเดิม)
      // ACC T7.6 ▸ ผู้สร้างยกระดับเป็นสองชั้นได้ (งานบัญชีที่กลับไม่ได้) — ลดระดับไม่ได้ ◂
      risk: DESTRUCTIVE_KINDS.has(input.kind) || input.risk === "DESTRUCTIVE" ? "DESTRUCTIVE" : "NORMAL",
      expiresAt: new Date(Date.now() + TTL_MS),
    },
  }).catch(async (e: unknown) => {
    // R-Z7: สองรอบพร้อมกัน — ใบแรกเพิ่งเกิด (PK ชน) ⇒ คืนใบนั้น
    if (fixedId && e instanceof PrismaNs.PrismaClientKnownRequestError && e.code === "P2002") {
      const again = await tenantDb(ctx).aiProposal.findFirst({ where: { id: fixedId }, select: { id: true } });
      if (again) return again;
    }
    throw e;
  });
  return { id: row.id };
}

/**
 * SEC S3a.1-S1 ▸ R-Z9: ข้อเสนอ/แผนในห้องเลขาที่ปิดแล้วทำต่อไม่ได้ — ข้อความไทย (null = ไม่ใช่ห้องเลขา หรือห้องยังเปิด) ·
 *   ผู้เรียก: `executeProposal` (หลังด่านการมองเห็น) · `plans.executePlan` ◂
 */
export async function closedRoomNote(tenantId: string, conversationId: string): Promise<string | null> {
  const room = await tenantDb({ tenantId }).aiRoom.findFirst({ where: { conversationId }, select: { closedAt: true } });
  return room?.closedAt ? "ห้องงานนี้ปิดแล้ว — รายการที่รออยู่ในห้องนี้ทำต่อไม่ได้ เปิดห้องใหม่แล้วสั่งอีกครั้ง" : null;
}

// ── ข้อเสนอที่ยังรออยู่ของบทสนทนา (PENDING + ยังไม่หมดอายุ) เรียงเก่า→ใหม่ ──
// CRM C5.5-G2 ▸ เฉพาะบทสนทนาที่ผู้ดูเห็น (ไม่เห็น / ไม่มีห้องจริง = ว่าง) ◂
export async function listPendingProposals(ctx: ConvCtx, conversationId: string) {
  const conv = await findVisibleConversation(ctx, conversationId);
  if (!conv) return [];
  const since = conv.room ? await visibleSinceFor(ctx, conv.id) : null; // S1.6 R-S1.6a: สมาชิก seeHistory=false ไม่เห็นข้อเสนอก่อน addedAt
  const rows = await tenantDb({ tenantId: ctx.tenantId }).aiProposal.findMany({
    where: { conversationId: conv.id, status: "PENDING", expiresAt: { gt: new Date() }, ...(since ? { createdAt: since } : {}) },
    orderBy: { createdAt: "asc" },
  });
  // H2-R2 (M4) ▸ การ์ด CRM/สมาชิกแสดงเบอร์/อีเมลที่จะบันทึก — เฉพาะคนที่ยืนยันงานนี้ได้ · คนอื่นในห้องได้ฉบับปิด (ทุกจอของห้องผ่านฟังก์ชันนี้) ◂
  if (!rows.some((r) => /^(crm|member)\./.test(r.kind))) return rows;
  const [{ actorCanConfirmKind }, { maskedForNonConfirmer }] = await Promise.all([import("./tool-access"), import("./pii-view")]);
  return rows.map((r) => (actorCanConfirmKind(ctx.actor, r.kind) ? r : maskedForNonConfirmer(r)));
}

// ── ยกเลิกข้อเสนอ — PENDING→REJECTED เท่านั้น (สถานะอื่น/ไม่พบ → false) ──
// CRM C3.4 ▸ (addendum ข้อ 9 · มติผู้คุมงาน (2)) ประตูนี้ "ไม่รู้ว่าใครกด" ⇒ **ปฏิเสธข้อเสนอของ CRM เสมอ** (`crm.*` ทุกตัว +
//   `crm_create_lead` ที่มี systemId — นามบัตร): ข้อเสนอเหล่านั้นยกเลิกได้เฉพาะคนที่ยืนยันได้ ผ่าน `crm.aiBridges.cancelProposal`
//   (ผู้เรียกสองราย — `ai/actions.ts#rejectProposalAction` · `/api/mobile/proposals/reject` — ส่งข้อเสนอ CRM ไปทางนั้นพร้อมตัวคนกดแล้ว)
//   🔴 ช่องโหว่เดียวกันของ kind โมดูลอื่น (ปิดอะไรก็ได้ด้วย id) ยังอยู่ — จดเป็น finding ให้เลน AI/สมาชิก (CRM-RUN §4) ◂
// CRM C5.5-G2 ▸ ยกเลิกได้เฉพาะข้อเสนอในบทสนทนาที่ผู้กดเห็น (ของคนอื่น = false เหมือนไม่มีอยู่) ◂
export async function rejectProposal(ctx: ConvCtx, id: string): Promise<boolean> {
  const row = await tenantDb({ tenantId: ctx.tenantId }).aiProposal.findFirst({ where: { id }, select: { kind: true, payload: true, conversationId: true, createdAt: true } });
  if (!row) return false;
  if (crmSvc.aiBridges.isCrmDoorKind(row.kind, row.payload)) return false; // CRM C3.4 ◂
  if (!(await canActOnApproval(ctx, row.conversationId))) return false; // S1.4 R-K1: + ห้องเลขาร่วม
  if (!withinSight(await visibleSinceFor(ctx, row.conversationId), row.createdAt)) return false; // S1.6 R-S1.6a
  const res = await tenantDb({ tenantId: ctx.tenantId }).aiProposal.updateMany({
    where: { id, status: "PENDING" },
    data: { status: "REJECTED" },
  });
  return res.count > 0;
}

// ── ลงมือทำจริง — อ่าน proposal จาก DB, ตรวจสิทธิ์คนกด, เรียก service เดิม ──
/** native B2d ▸ AI ทำทันที: จุดจอง การลงมือ และการคืนใบ เป็นของ `lib/ai/immediate.ts` — ด่านอื่นทุกข้อเดินทางเดียวกับคนกด ◂ */
export type AutoRun = { claim: () => Promise<boolean>; run: <T>(fn: () => Promise<T>) => Promise<T>; recover: () => Promise<"released" | "landed" | null> };

type ExecResult = { ok: boolean; note: string; needsSecondConfirm?: boolean; confirmKind?: ConfirmKind; why?: string; needsAck?: boolean; warnings?: FenceWarning[]; /** ไม่พบ/มองไม่เห็น — หน้าจอเอาการ์ดออก */ gone?: true };
type ExecOpts = { confirm2x?: boolean; userId?: string | null; ackCodes?: readonly string[]; auto?: AutoRun };

/**
 * FOLLOW2 ▸ คนกดยืนยัน = ได้คำตอบไทยเสมอ ไม่โยนออก: error ที่หลุดถึงหน้าจอกลายเป็น "ลองใหม่อีกครั้ง" ทั้งที่งานเงินอาจเกิดแล้ว ·
 *   ก่อนจองใบ = ยังไม่ได้ทำอะไร กดใบเดิมใหม่ได้ · หลังจองใบ = ไม่ทราบผล · AI ทำทันที (`auto`) มีตัวรับของตัวเองใน immediate.ts ⇒ โยนเหมือนเดิม ◂
 */
export async function executeProposal(m: MembershipCtx, ctx: Ctx, id: string, opts?: ExecOpts): Promise<ExecResult> {
  const at = { claimed: false };
  try {
    return await runProposal(m, ctx, id, opts, at);
  } catch (e) {
    if (opts?.auto) throw e;
    await logOps("WARN", "ai", `กดยืนยันข้อเสนอแล้วระบบสะดุด (${at.claimed ? "หลังจองใบ" : "ก่อนจองใบ"})`, { tenantId: ctx.tenantId, detail: `${id} ${String(e).slice(0, 300)}` }).catch(() => {});
    return { ok: false, note: at.claimed ? UNKNOWN_RESULT_NOTE : "ระบบสะดุดชั่วคราว ยังไม่ได้ทำรายการ — กดยืนยันใบเดิมอีกครั้งได้เลย" };
  }
}

async function runProposal(m: MembershipCtx, ctx: Ctx, id: string, opts: ExecOpts | undefined, at: { claimed: boolean }): Promise<ExecResult> {
  const notFound = { ok: false, note: "ไม่พบข้อเสนอนี้ (อาจถูกลบไปแล้ว)", gone: true as const };
  const row = await tenantDb(ctx).aiProposal.findFirst({ where: { id } });
  if (!row) return notFound;
  // รอบแก้ 21 ธ.ค. (a) ▸ คีย์ API / การเชื่อม OAuth ที่สร้างใบนี้ถูกเพิกถอน/หมดอายุแล้ว ⇒ ไม่ทำ (ใบคง PENDING ให้กดปฏิเสธได้) · ห้องของคนในร้าน = ผ่าน ·
  //   ตรวจทั้งทางประตู CRM และทางปกติ (ตอบหลังด่านมองเห็น) · ใบที่ไม่ PENDING ตอบข้อความเดิม ◂
  const goneNote = row.status === "PENDING" ? await originRevokedNote(ctx.tenantId, row.conversationId) : null;

  // CRM C3.4 ▸ ข้อเสนอที่ "ประตู CRM" เป็นเจ้าของ (ต้องใช้การมองเห็นของคนกด **ก่อน** จอง + ธง WORKING#):
  //   `crm.assist.tasks` (หน้าแรก) · `crm.activity.ai_fill` (สรุปสาย) · `crm_create_lead` ที่มี systemId (นามบัตร) ·
  //   รีวิว C3.4 S2: **ทุก `crm.*` ที่ payload มี `requestedByUserId`** (ข้อเสนอจากปุ่ม AI ในหน้า เช่น `crm.deals.nextStep.set`) —
  //   ไม่งั้นเพื่อนร่วมทีมกดใบที่ยังว่างแล้วล้างขั้นถัดไป / คนที่มองไม่เห็นดีลกดแล้วใบของคนอื่นกลายเป็น FAILED
  //   ส่งต่อให้ `crm.aiBridges.confirmProposal` ด้วยสิทธิ์ของคนกด (ต้องรู้ userId) · `crm.<op>` ที่แชทสร้าง (ไม่มี requestedByUserId)
  //   เดินทางเดิม (op ตรวจการมองเห็นเอง · C1.10 S6.3/S10.2) ◂
  const payloadObj = row.payload && typeof row.payload === "object" && !Array.isArray(row.payload) ? (row.payload as Record<string, unknown>) : {};
  if (
    row.kind === "crm.assist.tasks" ||
    row.kind === "crm.activity.ai_fill" ||
    (row.kind === "crm_create_lead" && crmSvc.aiBridges.isCrmDoorKind(row.kind, row.payload)) ||
    (row.kind.startsWith("crm.") && typeof payloadObj.requestedByUserId === "string" && payloadObj.requestedByUserId.length > 0)
  ) {
    if (goneNote) return (await canConfirmerSeeConversation(ctx.tenantId, m, opts?.userId ?? null, row.conversationId)) ? { ok: false, note: goneNote } : notFound;
    // S1.3b ▸ (รีวิว C7) ด่านระดับต่อระบบมาก่อนประตู CRM — crm OFF/READ ⇒ คง PENDING (เจ้าของเปิดระดับแล้วกดใหม่ได้) ·
    //   kind ของประตูที่ไม่มีใน KIND_ACCESS (crm.assist.tasks · crm.activity.ai_fill) ตรวจด้วยโมดูล crm ◂
    const doorLevel = await accessLevelGate(ctx.tenantId, row.kind, "crm");
    if (!doorLevel.ok) return { ok: false, note: doorLevel.reason };
    if (!opts?.userId) return { ok: false, note: "ต้องรู้ตัวผู้กดยืนยันก่อนจึงจะทำรายการของ CRM ได้ — เปิดจากหน้าแอปแล้วลองอีกครั้ง" };
    const r = await crmSvc.aiBridges.confirmProposalById(ctx.tenantId, { userId: opts.userId, role: m.role, unitAccess: m.unitAccess, permissions: m.permissions }, id, { confirm2x: opts?.confirm2x === true });
    return { ok: r.ok, note: r.note };
  }

  // CRM C5.5-G2 ▸ ข้อเสนอเป็นของบทสนทนาที่มันเกิด: คนกดต้องเห็นบทสนทนานั้น (ผู้สร้าง · เจ้าของร้านสำหรับห้องที่ไม่ได้สร้างโดยคนในร้าน
  //   เช่นห้องของคีย์ API ที่ route เขียนไว้ว่า "เจ้าของต้องกดยืนยันในแอป/เว็บ") — ไม่เห็น = ตอบแบบเดียวกับไม่มีข้อเสนอนี้
  //   (ประตู CRM ข้างบนมีด่านการมองเห็นของตัวเองแล้ว — ข้อเสนอเหล่านั้นไม่ได้อยู่ในห้องแชท) ◂
  if (
    !(await canConfirmerSeeConversation(ctx.tenantId, m, opts?.userId ?? null, row.conversationId)) || // S1.4 R-K1: + ห้องเลขาร่วม
    !withinSight(await visibleSinceForUser(ctx.tenantId, m.role, opts?.userId, row.conversationId), row.createdAt) // S1.6 R-S1.6a
  ) {
    return notFound;
  }

  // CRM C3.4 ▸ รีวิว S2: ใบที่ยังถูก "จองไว้ทำงาน" (`resultNote` = WORKING#<ms> — เนื้อยังไม่มา) ยืนยันไม่ได้ทุก kind ◂
  if (typeof row.resultNote === "string" && row.resultNote.startsWith("WORKING#")) {
    return { ok: false, note: `${ownAiEnabled() ? "ผู้ช่วย AI " : ""}กำลังเตรียมข้อเสนอนี้อยู่ — รอสักครู่แล้วลองอีกครั้ง` };
  }
  // ไม่ใช่ PENDING → ไม่ทำซ้ำ บอกผลจริงของใบ · ก่อนด่านห้องปิด: ใบไม่ทราบผลในห้องที่ปิดแล้วต้องไม่ได้คำตอบ "เปิดห้องใหม่แล้วสั่งอีกครั้ง"
  const ended = await endedProposalNote(ctx.tenantId, m, opts?.userId ?? null, row);
  if (ended) return { ok: false, note: ended };
  // SEC S3a.1-S1 ▸ R-Z9: ห้องเลขาที่ปิดแล้ว ⇒ ปฏิเสธ (ใบคง PENDING จนหมดอายุ) ◂
  const closedNote = await closedRoomNote(ctx.tenantId, row.conversationId);
  if (closedNote) return { ok: false, note: closedNote };
  if (goneNote) return { ok: false, note: goneNote };

  /** มีคนเปลี่ยนสถานะใบไปก่อนเรา = บอกผลของใบตอนนี้ · อ่านไม่ได้ = ยังไม่ทราบสถานะ */
  const lostNote = async (): Promise<string> => {
    const now = await tenantDb(ctx).aiProposal.findFirst({ where: { id }, select: { status: true, resultNote: true } }).catch(() => null);
    return (now && (await endedProposalNote(ctx.tenantId, m, opts?.userId ?? null, { ...row, ...now }))) ?? CLAIM_UNSURE_NOTE;
  };
  // หมดอายุ → ตั้งสถานะ EXPIRED (กันกดของเก่า) · ปิดไม่ได้ = อีกคนจองไปก่อนพอดีและอาจกำลังเปิดบิล ⇒ ห้ามบอกว่าหมดอายุ
  if (row.expiresAt.getTime() <= Date.now()) {
    const shut = await tenantDb(ctx).aiProposal.updateMany({
      where: { id, status: "PENDING" },
      data: { status: "EXPIRED" },
    });
    if (shut.count === 0) return { ok: false, note: await lostNote() };
    return { ok: false, note: "ข้อเสนอนี้หมดอายุแล้ว ลองสั่งใหม่อีกครั้งได้เลย" };
  }

  // H2-R2 (M5) ▸ คำสั่งใน payload ไม่ใช่คำสั่งเดียวกับชื่องาน/สิทธิ์/ชั้นยืนยันของใบ ⇒ ไม่ลงมือ (ตีกลับได้) ◂
  const mismatch = opKindProblem(row.kind, row.payload);
  if (mismatch) return { ok: false, note: mismatch };

  // ตรวจสิทธิ์ของคนที่กดยืนยัน ณ ตอนนี้ — ไม่ผ่าน = คง PENDING (คนมีสิทธิ์มากดทีหลังได้)
  const access = KIND_ACCESS[row.kind as ProposalKind];
  if (!access) return { ok: false, note: "ไม่รู้จักประเภทข้อเสนอนี้" };
  try {
    assertKindAccess(m, row.kind, access);
  } catch (e) {
    if (e instanceof ForbiddenError) {
      return { ok: false, note: "คุณยังไม่มีสิทธิ์ทำรายการนี้ ให้ผู้มีสิทธิ์เป็นผู้กดยืนยัน" };
    }
    throw e;
  }
  // SEC S1.3 ▸ สิทธิ์สุทธิ = สิทธิ์คนกด ∩ ระดับต่อระบบของร้าน (ต้อง DRAFT) — ไม่ผ่าน = คง PENDING (เจ้าของเปิดระดับแล้วกดใหม่ได้) ◂
  const level = await accessLevelGate(ctx.tenantId, row.kind);
  if (!level.ok) return { ok: false, note: level.reason };

  // SEC S1.7 ▸ R-K4 ด่านผู้อนุมัติของห้องเลขา (มีแถว AiRoom ⇒ OWNER/MANAGER + ตัวตัดสินของโมดูล) — ไม่ผ่าน = คง PENDING ·
  //   ห้อง AI เดิม = ผ่านเสมอ ไม่อ่านกฎ (R-S1.7b) · ฐานล้ม = ปฏิเสธไทย ไม่ throw · import ตอนเรียก (secretary/approval-gate → proposals = วงโหลด) ◂
  // HRAPI-INT ▸ งานของตัวพนักงานเอง: ด่านของ HR ก่อนด่านห้องเลขา — คนอื่นกด = ปฏิเสธพร้อมประวัติ (REQUESTER) ตามเดิม ◂
  if (isHrSelfKind(row.kind)) {
    const selfNote = await hrOpPreClaim({ tenantId: ctx.tenantId, proposalId: row.id, userId: opts?.userId ?? null, role: m.role }, row.kind, row.payload);
    if (selfNote) return { ok: false, note: selfNote };
  }
  const approval = await secApprovalGate(ctx.tenantId, m, row, opts?.userId ?? null);
  if (!approval.ok) return { ok: false, note: approval.note };
  const why = approval.why; // R-S1.7b: เหตุผลไทยของห้องเลขา — คืนให้ผู้เรียก (การ์ด/แอป) ไม่ทิ้ง ◂
  // ◂ SEC S1.7

  // SEC S1.12 ▸ R-S1.12e (K-6): ผู้อนุมัติต้องเห็นห้องแชทลูกค้านั้นตามสาขา **ก่อน claim** — ไม่ผ่าน = คง PENDING (คนที่เห็นห้องมากดทีหลังได้) ◂
  if (row.kind === "chat.send") {
    const unitNote = await chatSendUnitGate(ctx.tenantId, m, payloadObj);
    if (unitNote) return { ok: false, note: unitNote };
    // SEC S3a.1-R2 ▸ R-Z45: ส่งใบเสนอราคาที่ยังไม่มีใบอนุมัติในบทสนทนา ⇒ ปฏิเสธไทย **ก่อน claim** (ใบคง PENDING กดใหม่ได้หลังอนุมัติใบ) ◂
    // SEC S3a.5 ▸ ใบที่อ้างยังเป็น DRAFT ⇒ ผู้กดต้องออกเอกสารได้ (`account.doc.issue` ของเล่มนั้น) ไม่งั้นปฏิเสธไทย ก่อน claim (คง PENDING) ◂
    if (payloadObj.kind === "quote") {
      let qdoc: QuoteDoc;
      try {
        qdoc = await quoteSendGate(ctx.tenantId, m, opts?.userId ?? null, row.conversationId, payloadObj);
      } catch (e) {
        if (e instanceof ChatSendNotReady) return { ok: false, note: e.message };
        throw e;
      }
      // ACC T7c ▸ ใบร่าง = การอนุมัตินี้จะ "ออกเลขที่" ใบเสนอราคา ⇒ กติกาเดียวกับ `account.documents.issue` ของรั้วบัญชี:
      //   วงเงินของคนกด (documents.issue อยู่ในชุดลงเงินของรั้ว) + ยืนยันสองชั้น (ออกเลข = กลับไม่ได้) — ไม่ผ่าน = คง PENDING ◂
      if (qdoc.status === "DRAFT") {
        const gate = await quoteIssueFence(m, ctx.tenantId, qdoc, opts?.userId ?? null, opts?.confirm2x === true);
        if (gate) return gate;
      }
    }
  }

  // ACC T7.6 ▸ ข้อเสนอบัญชี: คำเตือนที่ต้องรับทราบ (คนติ๊กเท่านั้น) · วงเงินของคนกด — ไม่ผ่าน = คง PENDING ◂
  if (isAccountKind(row.kind)) {
    const pre = await accountPreConfirm(m, ctx.tenantId, row.payload, opts?.userId ?? null, opts?.ackCodes);
    if (pre) return { ok: false, note: pre.note, ...(pre.needsAck ? { needsAck: true, warnings: pre.warnings } : {}) };
  }

  // HR H4.3 ▸ มติ Q3: ข้อเสนอของเครื่องมือ HR — คนกดที่ไม่ใช่ผู้มีสิทธิ์ของงานนี้ / มองไม่เห็นสาขาหรือพนักงานของข้อเสนอ ⇒ ปฏิเสธ **ก่อนจอง**
  //   (ข้อความคงที่ ไม่มีข้อมูล · คง PENDING ให้ผู้มีสิทธิ์กดทีหลัง · audit hr.ai.proposal.refused) — import ตอนเรียก (hr/ai → โมดูล HR ทั้งชุด) ◂
  if (row.kind === "hr_draft_roster" || row.kind === "hr_flag_pattern") {
    const { hrAiPreClaim } = await import("@/lib/modules/hr/ai");
    const hrNote = await hrAiPreClaim(m, ctx.tenantId, row.id, row.kind, row.payload, opts?.userId ?? null);
    if (hrNote) return { ok: false, note: hrNote };
  }

  // HRAPI-0 ▸ kind `hr.*`: คนกดไม่มีสิทธิ์ของปุ่มนั้น / มองไม่เห็นพนักงานหรือสาขาของข้อเสนอ ⇒ ปฏิเสธก่อนจอง (คง PENDING · audit) ◂
  if (isHrOpKind(row.kind) && !isHrSelfKind(row.kind)) {
    const hrOpNote = await hrOpPreClaim({ tenantId: ctx.tenantId, proposalId: row.id, userId: opts?.userId ?? null, role: m.role }, row.kind, row.payload);
    if (hrOpNote) return { ok: false, note: hrOpNote };
  }

  // MCP batch B ▸ ด่านก่อนจองของ kind ชุด B: แถวยังอยู่ในร้าน · คนกดมองเห็นแถว (สาขา/ห้อง/สมาชิกห้อง) · คีย์รายสาขา/รายสถานะของปุ่มเว็บ ·
  //   สถานะไม่เปลี่ยนตั้งแต่เสนอ — ไม่ผ่าน = ข้อความไทย คง PENDING (คนที่มีสิทธิ์กดทีหลังได้) · dispatch ตรวจซ้ำทุกข้อก่อนลงมือ ◂
  if (isBatchBKind(row.kind)) {
    const { batchBPreClaim } = await import("./proposals-batch-b");
    const bNote = await batchBPreClaim({ tenantId: ctx.tenantId, m, userId: opts?.userId ?? null, proposalId: row.id }, row.kind, payloadObj);
    if (bNote) return { ok: false, note: bNote };
  }

  // AIGAP ก16 · AIGAP2 ▸ งานที่ผูกสาขา: ตรวจสาขาด้วยสิทธิ์คนกดก่อนจองใบ — ไม่ผ่าน = คง PENDING ให้คนที่ทำสาขานั้นได้กดต่อ · dispatch ตรวจซ้ำด้วยตัวเดียวกัน ◂
  //   ใบงานเงิน/แต้มที่ไม่มีรหัสแถวที่เซิร์ฟเวอร์ตรึง = เสนอก่อนขึ้นระบบ ⇒ ไม่หาใหม่ตามสิทธิ์คนกด (คง PENDING ให้สั่งใหม่) ◂
  if (!hasCardPin(row.kind, payloadObj)) return { ok: false, note: STALE_CARD_NOTE };
  const branchNote = await branchGateNote(ctx.tenantId, m, row.kind, payloadObj);
  if (branchNote) return { ok: false, note: branchNote };

  // ── ยืนยัน 2 ชั้น สำหรับรายการลบ/ยกเลิกถาวร (DESTRUCTIVE) ──
  // ชั้นแรก (ไม่มี confirm2x) → คง PENDING ไม่ทำจริง แจ้ง UI ให้ถามยืนยันอีกครั้ง
  if (row.risk === "DESTRUCTIVE" && !opts?.confirm2x) {
    const irr = fenceOf(row.payload)?.irreversible; // ACC T7.6 ▸ สรุปไทยของงานที่กลับไม่ได้ ◂
    return {
      ok: false,
      note: irr ? `${irr.titleTh}: ${irr.whatTh} — ${irr.cannotUndoTh} · กดยืนยันอีกครั้งเพื่อทำจริง` : CONFIRM_AGAIN_TH[confirmKindOf(row.kind, row.payload) ?? "remove"], // ตามประเภท (ลบ/ยกเลิก · งานบุคคล · ส่งถึงลูกค้า)
      needsSecondConfirm: true,
      ...confirmKindField(row),
    };
  }

  // กันแข่งกันกด: claim แบบอะตอมมิก PENDING→EXECUTED ก่อนลงมือ (ผู้ชนะเท่านั้นได้ทำ)
  const take = async () => (await tenantDb(ctx).aiProposal.updateMany({ where: { id, status: "PENDING" }, data: { status: "EXECUTED", executedAt: new Date() } })).count === 1;
  const claimed = opts?.auto ? await opts.auto.claim() : await claimOnce(take, () => tenantDb(ctx).aiProposal.findFirst({ where: { id }, select: { status: true } }));
  if (claimed === null) return { ok: false, note: CLAIM_UNSURE_NOTE };
  if (!claimed) {
    // แพ้ตอนจอง = คนที่ชนะอาจกำลังเปิดบิลอยู่ ⇒ บอกผลของใบตอนนี้ (AI ทำทันทีจองไม่ได้ = ข้อความกลางเดิม ใบอาจยังรออยู่)
    return { ok: false, note: opts?.auto ? "รายการนี้ถูกดำเนินการหรือปิดไปแล้ว" : await lostNote() };
  }
  at.claimed = true;

  let note: string;
  let before: unknown;
  const out: RunOut = {}; // SEC S1.8 ▸ entity ของของที่สร้าง/แตะ (out-param · R-S1.8a) ◂
  try {
    // ส่ง m (คนกดยืนยัน) ให้ dispatch ด้วย — kind ที่ต้องใช้สิทธิ์ผู้กด (เช่น approval_decide) จะหยิบไปใช้
    before = await secSnapshotBefore(ctx.tenantId, row.kind, row.payload); // SEC S1.8 ◂
    const act = () => dispatch(ctx.tenantId, row.id, row.kind as ProposalKind, row.payload, m, opts?.userId ?? null, out, { ackCodes: opts?.ackCodes });
    note = await (opts?.auto ? opts.auto.run(act) : act());
  } catch (e) {
    // ACC T7.6 ▸ op ตอบว่าต้องรับทราบคำเตือน (ยังไม่ได้เขียนอะไร) → ใบกลับเป็น PENDING + คำเตือนขึ้นการ์ด ให้คนติ๊กแล้วกดใหม่ ◂
    if (isFenceAckNeeded(e)) {
      const p0 = (row.payload && typeof row.payload === "object" && !Array.isArray(row.payload) ? row.payload : {}) as Record<string, unknown>;
      const f0 = (p0._fence && typeof p0._fence === "object" ? p0._fence : {}) as Record<string, unknown>;
      const known = Array.isArray(f0.warnings) ? (f0.warnings as FenceWarning[]) : [];
      const merged = [...known, ...e.warnings.filter((w) => !known.some((k) => k.code === w.code))];
      await tenantDb(ctx).aiProposal.updateMany({
        where: { id, status: "EXECUTED" },
        data: { status: "PENDING", executedAt: null, resultNote: null, payload: { ...p0, _fence: { ...f0, warnings: merged } } as Prisma.InputJsonValue },
      });
      return { ok: false, note: "รายการนี้มีคำเตือนที่ต้องกดรับทราบก่อน — อ่านคำเตือนบนการ์ด ติ๊กรับทราบ แล้วกดยืนยันอีกครั้ง", needsAck: true, warnings: merged };
    }
    // native B2d/B2-R3 ▸ AI ทำทันที: ยังไม่ได้เขียน = คืนใบให้คน · เขียนไปแล้วล้มทีหลัง = สำเร็จตามหลักฐาน · ไม่รู้ผล = FAILED ที่ยังรู้ว่า AI เป็นคนลอง ◂
    if (opts?.auto) {
      const end = await opts.auto.recover();
      if (end === "released") return { ok: false, note: "ยังทำทันทีไม่ได้ — รอคนยืนยัน" };
      if (end === "landed") return { ok: true, note: "ทำแล้ว" };
      await tenantDb(ctx).aiProposal.updateMany({ where: { id, status: "EXECUTED" }, data: { status: "FAILED", resultNote: UNKNOWN_RESULT_NOTE } });
      return { ok: false, note: UNKNOWN_RESULT_NOTE };
    }
    // service โยน → FAILED + เหตุผลไทย (rollback สถานะจาก EXECUTED)
    const note = failNote(row.kind, e);
    // ไม่ทราบผล = เก็บเวลาที่ลงมือไว้ ตัวเก็บตกใช้นับระยะก่อนตัดสินจากบิลจริง
    await saveOutcome(ctx, id, row.kind, { status: "FAILED", ...(e instanceof SaleUnknown ? {} : { executedAt: null }), resultNote: note });
    return { ok: false, note };
  }
  // FOLLOW2 ▸ งานเกิดแล้ว (เงินอาจลงแล้ว): ตั้งแต่บรรทัดนี้ไม่มีอะไรทำให้ใบเป็น FAILED ได้ — ใบที่บอกว่าล้มทำให้คนสั่งซ้ำได้รายการที่สอง ◂
  await saveOutcome(ctx, id, row.kind, { resultNote: note });
  // SEC S1.8 ▸ บันทึกการกระทำ (ล้ม = log เท่านั้น · ผลข้อเสนอยังสำเร็จ) ◂
  const did = (s: string) => ranSummary(out, s);
  await secRecordAction({ tenantId: ctx.tenantId, conversationId: row.conversationId, kind: row.kind, summary: did(hrActionSummary(row.kind, summaryHead(row.summary))) /* HRAPI-10 ▸ งานของตัวพนักงานเอง: ไม่เก็บเหตุผล/ยอดเงิน ◂ */, approverId: opts?.userId ?? null, proposalId: row.id, payload: row.payload, out, before });
  await secRecordOutcome(ctx.tenantId, { id: row.id, conversationId: row.conversationId, kind: row.kind, summary: did(summaryHead(row.summary)), payload: row.payload }); // SEC S1.15 ◂
  return why ? { ok: true, note, why } : { ok: true, note };
}

/**
 * จองใบ/แผน: true = ได้ · false = มีคนจองไปก่อน · null = คำตอบของฐานหายและใบไม่ได้รออยู่แล้ว (หรืออ่านไม่ได้) ⇒ บอกว่ายังไม่ทราบสถานะ ไม่ลงมือ ·
 *   อ่านแล้วยังรออยู่ = การจองไม่ถึงฐาน โยนต่อ (ผู้เรียกตอบว่ายังไม่ได้ทำ กดใบเดิมใหม่ได้)
 */
export async function claimOnce(take: () => Promise<boolean>, read: () => Promise<{ status: string } | null>): Promise<boolean | null> {
  try {
    return await take();
  } catch (e) {
    const now = await read().catch(() => null);
    if (now?.status === "PENDING") throw e;
    return null;
  }
}
export const CLAIM_UNSURE_NOTE = "ระบบสะดุดตอนรับคำยืนยัน ยังไม่ทราบสถานะของรายการนี้ — ตรวจที่รายการจริงก่อน อย่าเพิ่งสั่งใหม่";

/**
 * เหตุล้มละเอียดอาจมีเบอร์/ชื่อของลูกค้า ⇒ เฉพาะคนที่ยืนยันงานชนิดนี้ได้ — ตัวตรวจชุดเดียวกับหน้าอ่านเต็มของกล่องรออนุมัติ (inbox.ts `proposalApprovable`) ·
 *   ไม่ดูระดับต่อระบบของร้าน (เรื่องของร้าน ไม่ใช่ของคน) · ตรวจไม่ได้ = ไม่ให้
 */
export async function canReadFailure(tenantId: string, m: MembershipCtx, userId: string | null, p: { id: string; kind: string; conversationId: string; payload: unknown }): Promise<boolean> {
  try {
    const { actorCanConfirmKind } = await import("./tool-access");
    if (!actorCanConfirmKind({ kind: "member", tenantId, userId: userId ?? "", membership: m }, p.kind)) return false;
    if (!(await secApprovalGate(tenantId, m, p, userId)).ok) return false;
    if (isHrOpKind(p.kind)) return await hrOpCanConfirm({ tenantId, proposalId: p.id, userId, role: m.role }, p.kind, p.payload);
    if (p.kind === "hr_draft_roster" || p.kind === "hr_flag_pattern") return await (await import("@/lib/modules/hr/ai")).hrAiCanConfirm(m, tenantId, p.kind, p.payload, userId);
    return true;
  } catch {
    return false;
  }
}
/** ผลของใบที่ไม่ได้รออยู่แล้ว (null = ยังรออยู่) — ทุกทางที่กดซ้ำใช้ตัวนี้ (หลังด่านมองเห็น) · คำเตือนไม่ทราบผลให้ทุกคนที่เห็นห้อง เหตุล้มละเอียดตาม `canReadFailure` */
export async function endedProposalNote(tenantId: string, m: MembershipCtx, userId: string | null, row: { id: string; kind: string; conversationId: string; payload: unknown; status: string; resultNote: string | null }): Promise<string | null> {
  const hide = row.status === "FAILED" && !isUnknownNote(row.resultNote) && !(await canReadFailure(tenantId, m, userId, row));
  return endedNoteOf(row.status, hide ? null : row.resultNote);
}

/** ข้อความที่ระบบเขียนเอง (ขึ้นต้นด้วยคำไทย และไม่ใช่ error ของฐาน) — นอกนั้น = ข้อความดิบ ห้ามแสดง */
const ownWords = (e: unknown): string => (e instanceof Error && !e.name.startsWith("Prisma") && isOwnText(e.message) ? e.message : "");
/** บิลขาย/แลกรางวัล: หลังเรียกระบบปลายทางแล้วทุกเหตุเป็นภาษาไทย (dispatch) ⇒ ข้อความดิบ = สะดุดก่อนลงมือ */
const STUMBLED: Readonly<Record<string, string>> = {
  pos_create_sale: "ระบบสะดุดก่อนเปิดบิล จึงยังไม่ได้เปิดบิล — สั่งใหม่อีกครั้งได้",
  reward_redeem: "ระบบสะดุดก่อนแลกรางวัล จึงยังไม่ได้แลก — สั่งใหม่อีกครั้งได้",
};
/** ข้อความของงานที่ล้ม */
export const failNote = (kind: string, e: unknown): string => {
  const stumbled = STUMBLED[kind];
  if (!stumbled) return (e instanceof Error && e.message) || "ทำรายการไม่สำเร็จ";
  return cutText(ownWords(e) || stumbled, 300);
};

/** เขียนผลของใบที่จองแล้ว (เฉพาะใบที่ยังไม่มีผล — ตัวเก็บตกปิดไปก่อน = ไม่ทับ) — ฐานสะดุด = ลองอีกครั้ง · ยังไม่ได้ = log แล้วปล่อยผ่าน (ใบเป็น EXECUTED ตั้งแต่ตอนจอง ⇒ กดซ้ำไม่ได้ · ใบขายมีตัวเก็บตกรายชั่วโมง) */
async function saveOutcome(ctx: Ctx, id: string, kind: string, data: { resultNote: string; status?: "FAILED"; executedAt?: null }): Promise<void> {
  const write = () => tenantDb(ctx).aiProposal.updateMany({ where: { id, status: "EXECUTED", resultNote: null }, data });
  try {
    await write().catch(write);
  } catch (e) {
    await logOps("WARN", "ai", `เขียนผลของข้อเสนอไม่ได้ (${kind} · ${data.status ?? "สำเร็จ"})`, { tenantId: ctx.tenantId, detail: `${id} ${String(e).slice(0, 300)}` }).catch(() => {});
  }
}

// ── ACC T7.6 ▸ ชุดข้อเสนอ (batch): ข้อเสนอหลายใบที่ `payload._fence.batch.id` เดียวกัน (เช่นชุดปิดเดือน) ──
//   ยืนยันทีละใบ = executeProposal ของใบนั้น · ยืนยันทั้งชุด = ฟังก์ชันนี้ (แต่ละใบเดินทางเดิมทุกด่าน · ใบที่ทำแล้วข้าม = idempotent)
//   มีใบที่ต้องยืนยันสองชั้นในชุด ⇒ ต้อง confirm2x ระดับชุด (สรุปรวมบอกว่าใบไหนกลับไม่ได้) ◂
export type BatchItemResult = { id: string; index: number; summary: string; ok: boolean; note: string; skipped?: boolean; needsAck?: boolean; dependencySkipped?: boolean; blockedBy?: number[] };
export async function listBatchProposals(tenantId: string, batchId: string) {
  const rows = await tenantDb({ tenantId }).aiProposal.findMany({
    where: { payload: { path: ["_fence", "batch", "id"], equals: batchId } },
    orderBy: { createdAt: "asc" },
    take: 60,
  });
  return rows
    .map((r) => ({ row: r, index: fenceOf(r.payload)?.batch?.index ?? 0 }))
    .sort((a, b) => a.index - b.index)
    .map((x) => x.row);
}
export async function executeProposalBatch(
  m: MembershipCtx,
  ctx: Ctx,
  batchId: string,
  opts?: { confirm2x?: boolean; userId?: string | null; ackCodes?: Record<string, readonly string[]> },
): Promise<{ ok: boolean; note: string; needsSecondConfirm?: boolean; items: BatchItemResult[] }> {
  const rows = await listBatchProposals(ctx.tenantId, batchId);
  // H2-R1 (L2) ▸ ใบที่คนกดมองไม่เห็น: ไม่ทำ ไม่คืนสรุป/รหัส/จำนวน · ยังนับเป็น "ยังไม่สำเร็จ" ให้ใบที่ขึ้นกับมัน (ไม่ข้ามลำดับ) ◂
  const sight = new Map<string, boolean>();
  for (const r of rows) {
    const can =
      (await canConfirmerSeeConversation(ctx.tenantId, m, opts?.userId ?? null, r.conversationId)) &&
      withinSight(await visibleSinceForUser(ctx.tenantId, m.role, opts?.userId, r.conversationId), r.createdAt);
    sight.set(r.id, can);
  }
  if (![...sight.values()].some(Boolean)) return { ok: false, note: "ไม่พบชุดข้อเสนอนี้", items: [] };
  const pending = rows.filter((r) => r.status === "PENDING" && sight.get(r.id));
  const irreversible = pending.filter((r) => r.risk === "DESTRUCTIVE");
  if (irreversible.length > 0 && !opts?.confirm2x) {
    return {
      ok: false,
      needsSecondConfirm: true,
      note: `ชุดนี้มี ${irreversible.length} รายการที่ย้อนกลับไม่ได้ (${irreversible.map((r) => fenceOf(r.payload)?.irreversible?.titleTh ?? summaryHead(r.summary)).join(" · ")}) — กดยืนยันทั้งชุดอีกครั้งเพื่อทำจริง`,
      items: [],
    };
  }
  const items: BatchItemResult[] = [];
  // ACC T7c ▸ ใบที่ "ไม่สำเร็จ" ในชุดนี้ (ยืนยันแล้วล้ม · ต้องรับทราบคำเตือน · ถูกปฏิเสธ/หมดอายุ/ล้มมาก่อน) — ใบที่ขึ้นกับใบเหล่านี้ไม่ถูกรัน ◂
  const notDone = new Set<number>();
  // ใบที่จองแล้วไม่มีบันทึกผล / ล้มแบบไม่ทราบผล = ยังไม่รู้ว่าเกิดหรือไม่ ⇒ ไม่นับว่าทำแล้ว และไม่ทำใบที่ขึ้นกับมัน
  const unknown = new Set<number>();
  const isUnknown = (r: { status: string; resultNote: string | null }) => (r.status === "EXECUTED" && r.resultNote === null) || (r.status === "FAILED" && isUnknownNote(r.resultNote));
  const byIndex = new Map<number, string>();
  for (const r of rows) {
    const f = fenceOf(r.payload)?.batch;
    const index = f?.index ?? 0;
    const landed = r.status === "EXECUTED" && r.resultNote !== null;
    if (isUnknown(r)) unknown.add(index);
    if (!sight.get(r.id)) {
      byIndex.set(index, "รายการที่คุณไม่มีสิทธิ์ดู");
      if (!landed) notDone.add(index);
      continue;
    }
    byIndex.set(index, summaryHead(r.summary));
    if (r.status !== "PENDING") {
      if (!landed) notDone.add(index);
      items.push({ id: r.id, index, summary: r.summary, ok: landed, note: landed ? "ทำไปแล้ว" : ((isUnknown(r) && endedNoteOf(r.status, r.resultNote)) || "ปิดไปแล้ว"), skipped: true });
      continue;
    }
    const deps = batchDependenciesOf(r.kind, r.payload, index);
    const blockedBy = deps.filter((d) => notDone.has(d)).sort((a, b) => a - b);
    if (blockedBy.length > 0) {
      notDone.add(index);
      const why = blockedNote(blockedBy, unknown, byIndex, isPeriodLock(r.kind, r.payload));
      items.push({ id: r.id, index, summary: r.summary, ok: false, note: why, skipped: true, dependencySkipped: true, blockedBy });
      continue;
    }
    const res = await executeProposal(m, ctx, r.id, { confirm2x: opts?.confirm2x === true, userId: opts?.userId ?? null, ackCodes: opts?.ackCodes?.[r.id] });
    if (!res.ok) {
      // ใบที่เพิ่งกดแล้วไม่ทราบผล (รวมแพ้การจอง/คำตอบหาย) ตัดสินจากแถวจริง · อ่านไม่ได้ = ถือว่าไม่ทราบผลไว้ก่อน
      const now = await tenantDb(ctx).aiProposal.findFirst({ where: { id: r.id }, select: { status: true, resultNote: true } }).catch(() => null);
      if (now?.status === "EXECUTED" && now.resultNote !== null) { // อีกคนทำเสร็จไปก่อนพอดี = ทำไปแล้ว ใบที่ขึ้นกับมันทำต่อได้
        items.push({ id: r.id, index, summary: r.summary, ok: true, note: "ทำไปแล้ว", skipped: true });
        continue;
      }
      notDone.add(index);
      if (!now || isUnknown(now)) unknown.add(index);
    }
    items.push({ id: r.id, index, summary: r.summary, ok: res.ok, note: res.note, ...(res.needsAck ? { needsAck: true } : {}) });
  }
  const done = items.filter((i) => i.ok && !i.skipped).length;
  const isUnsure = (i: BatchItemResult) => !i.ok && !i.dependencySkipped && unknown.has(i.index);
  const failed = items.filter((i) => !i.ok && !i.skipped && !isUnsure(i)).length;
  const depSkipped = items.filter((i) => i.dependencySkipped).length;
  const unsure = items.filter(isUnsure).length;
  const skipped = items.filter((i) => i.skipped && !i.dependencySkipped && !isUnsure(i)).length;
  return {
    ok: failed === 0 && depSkipped === 0 && unsure === 0,
    note: `ทำแล้ว ${done} รายการ${failed ? ` · ไม่สำเร็จ ${failed}` : ""}${depSkipped ? ` · ไม่ได้ทำ ${depSkipped} (ขึ้นกับรายการที่ไม่สำเร็จ)` : ""}${unsure ? ` · ยังไม่ทราบผล ${unsure} (ตรวจที่รายการจริงก่อน อย่าเพิ่งสั่งใหม่)` : ""}${skipped ? ` · ข้าม ${skipped} (ทำ/ปิดไปก่อนแล้ว)` : ""}`,
    items,
  };
}

/**
 * ทำไมใบนี้ถูกกัน และต้องทำอะไรต่อ · ทุกใบที่กันอยู่ไม่ทราบผล = กดทั้งชุดใหม่ก็ถูกกันอีก ⇒ ตรวจของจริงแล้วกดใบนี้เดี่ยว ๆ ·
 *   มีใบที่รู้แน่ว่ายังไม่ได้ทำปนอยู่ = ห้ามชวนกดใบนี้ (งวดจะปิดโดยขาดใบนั้น)
 */
function blockedNote(blockedBy: number[], unknown: ReadonlySet<number>, names: ReadonlyMap<number, string>, lock: boolean): string {
  const blind = blockedBy.filter((b) => unknown.has(b)), todo = blockedBy.filter((b) => !unknown.has(b));
  const no = (xs: number[]) => `รายการที่ ${xs.join(", ")}`;
  const called = (xs: number[]) => `(${xs.map((b) => names.get(b) ?? `รายการ ${b}`).join(" · ").slice(0, 200)})`;
  const sure = "เมื่อแน่ใจว่าทุกรายการก่อนหน้าลงครบแล้วเท่านั้น";
  const body =
    blind.length && todo.length
      ? `${no(blind)} ยังไม่ทราบผล ${called(blind)} ให้ตรวจที่รายการจริง · ${no(todo)} ยังไม่ได้ทำ ${called(todo)} ให้ทำก่อน · ${lock ? `ยืนยันใบนี้${sure}` : "อย่าเพิ่งยืนยันใบนี้"}`
      : blind.length
        ? `${no(blind)} ซึ่งยังไม่ทราบผล ${called(blind)} · ตรวจผลของใบก่อนหน้าที่รายการจริง แล้วกดยืนยันใบนี้ทีละใบ${lock ? ` ${sure}` : ""}`
        : `${no(todo)} ซึ่งยังไม่สำเร็จ ${called(todo)} · แก้รายการนั้นก่อนแล้วยืนยันใหม่${lock ? ` ${sure}` : ""}`;
  return `ไม่ได้ทำ — ขึ้นกับ${body} (ใบนี้ยังรอยืนยัน)`;
}
const isPeriodLock = (kind: string, payload: unknown): boolean => kind === "account.periods.close" || fenceOf(payload)?.irreversible?.category === "PERIOD";

/**
 * ACC T7c ▸ ใบนี้ขึ้นกับใบไหนในชุด (ลำดับ 1..n):
 *   ปิดงวด (หมวด PERIOD) = ขึ้นกับ **ทุกใบก่อนหน้า** เสมอ (ปิดงวดทั้งที่ขั้นก่อนล้ม = ล็อกตัวเลขที่ยังไม่ครบ) ·
 *   ใบที่ประกาศ `_fence.batch.dependsOn` = ตามที่ประกาศ · อื่น ๆ = อิสระ (ล้มข้างหน้าก็ยังทำ)
 */
export function batchDependenciesOf(kind: string, payload: unknown, index: number): number[] {
  const f = fenceOf(payload);
  const declared = Array.isArray(f?.batch?.dependsOn) ? f!.batch!.dependsOn!.filter((n) => Number.isInteger(n) && n > 0 && n < index) : [];
  if (isPeriodLock(kind, payload)) return Array.from({ length: Math.max(0, index - 1) }, (_, i) => i + 1);
  return [...new Set(declared)];
}

// ── kind ตรวจว่ารู้จักจริงไหม (มีใน KIND_ACCESS) — ใช้ตอนสร้างแผน (plans.ts) ปฏิเสธ kind ปลอม ──
export function isKnownKind(kind: string): kind is ProposalKind {
  return ktIsKnownKind(kind); // SEC S1.7 R-S1.7d: ตารางอยู่ใน ./kind-tables ◂
}

// CRM C5.5-G1 ▸ คีย์สิทธิ์ที่คนกดยืนยันต้องมี (ตารางเดียวกับ executeProposal/runKind) — ด่านของ tool ใช้ตัดสินว่า "ผู้ถามเสนอ kind นี้ได้ไหม"
//   (ผู้ถามที่ไม่มีคีย์นี้เอง ไม่ได้รับเครื่องมือเสนอของ kind นั้น · ไม่มี kind = null) ◂
export function kindAccessOf(kind: string): { module: string; action: string } | null {
  return ktKindAccessOf(kind); // SEC S1.7 R-S1.7d ◂
}

// ── รันงานหนึ่งชิ้น (kind) ด้วยสิทธิ์ของ "คนกด" — ห่อ assertCan (KIND_ACCESS) + dispatch เดิม ──
// ใช้โดย AI Plan (plans.ts) เพื่อรันหลาย step ต่อเนื่องผ่าน dispatch ตัวเดียวกับ proposal เดี่ยว
// refId = คีย์ idempotency/อ้างอิงต่อ step (เช่น plan-<planId>-<index>) · assertCan ไม่ผ่าน → โยน error ไทย
export async function runKind(
  m: MembershipCtx,
  tenantId: string,
  kind: ProposalKind,
  payload: unknown,
  refId?: string,
  /** K3.5 — id ของคนที่สั่งแผนนี้ (ประวัติของโมดูลปลายทางต้องชี้ไปที่คนจริง) */
  userId?: string | null,
  /** SEC S1.8 R-S1.8g — สรุปของขั้นนี้ (ลงบันทึกการกระทำแทนชื่อแผน) */
  summary?: string | null,
  /** AIGAP2 ▸ ช่องรับรหัสของที่ขั้นนี้สร้าง (ส่งให้ขั้นถัดไปของแผน) ◂ */
  made?: { enrollmentId?: string },
): Promise<string> {
  const access = KIND_ACCESS[kind];
  if (!access) throw new Error("ไม่รู้จักประเภทงานนี้");
  const mismatch = opKindProblem(kind, payload); // H2-R2 (M5) ◂
  if (mismatch) throw new Error(mismatch);
  // ACC T7c ▸ งานบัญชีไม่มีทางลัดนอกรั้ว: runKind ไม่มีด่านผู้สั่ง/วงเงิน/สองชั้น/คำเตือนของบัญชี ⇒ ปฏิเสธเสมอ (แผนปฏิเสธตั้งแต่ตอนสร้าง — นี่คือด่านสุดท้ายของแถวที่เขียนตรงลงฐาน) ◂
  if (isAccountKind(kind)) throw new Error("ทำรายการบัญชีผ่านแผนงานไม่ได้ — ให้เสนอทีละรายการ (หรือเป็นชุดข้อเสนอของบัญชี) แล้วผู้มีสิทธิ์กดยืนยันเอง");
  try {
    assertKindAccess(m, kind, access);
  } catch (e) {
    if (e instanceof ForbiddenError) throw new Error("คุณยังไม่มีสิทธิ์ทำรายการนี้ ให้ผู้มีสิทธิ์เป็นผู้กดยืนยัน");
    throw e;
  }
  const level = await accessLevelGate(tenantId, kind); // SEC S1.3 ◂
  if (!level.ok) throw new Error(level.reason);
  // SEC S1.8 ▸ out-param + บันทึกการกระทำของขั้นแผน (planId จาก refId `plan-<id>-<i>` · ล้ม = log เท่านั้น) ◂
  const out: RunOut = {};
  const before = await secSnapshotBefore(tenantId, kind, payload);
  const note = await dispatch(tenantId, refId ?? `run-${kind}-${Date.now()}`, kind, payload, m, userId ?? null, out);
  if (made) made.enrollmentId = out.enrollmentId; // AIGAP2 ◂
  const planId = typeof refId === "string" ? (/^plan-([^-]+)-\d+$/.exec(refId)?.[1] ?? null) : null;
  if (planId) {
    const plan = await tenantDb({ tenantId }).aiPlan.findFirst({ where: { id: planId }, select: { conversationId: true, title: true } }).catch(() => null);
    const stepSummary = typeof summary === "string" && summary.trim() ? summary.trim() : null; // R-S1.8g ◂
    await secRecordAction({ tenantId, conversationId: plan?.conversationId ?? null, kind, summary: ranSummary(out, stepSummary ?? plan?.title ?? kind), approverId: userId ?? null, planId, payload, out, before });
  }
  return note;
}

/**
 * MCP batch B ▸ ด่านคีย์ของคนกด — kind ที่ปุ่มเว็บยอมคีย์ใดคีย์หนึ่ง (KIND_ACCESS_ANY_OF) ผ่านเมื่อถือคีย์ใดก็ได้ ·
 *   kind อื่น = `assertCan(m, access)` เดิมทุกไบต์ · ไม่ผ่าน = ForbiddenError ของคีย์แรก ◂
 */
function assertKindAccess(m: MembershipCtx, kind: string, access: { module: string; action: string }): void {
  // HRAPI-0 รอบแก้ (B5) ▸ งานของตัวพนักงานเองไม่มีคีย์ RBAC — ด่านจริง (ผู้ขอคนเดิม + บัญชีผูกกับพนักงาน) = hrOpPreClaim/dispatchHrOpKind ◂
  if (isHrSelfKind(kind)) return;
  const keys = kindAccessKeysOf(kind);
  if (keys.length > 1 && keys.some((q) => evaluate(m, q))) return;
  assertCan(m, access);
}

// SEC S1.7/S1.8 ▸ hook ของเลขา — import ตอนเรียก (secretary/* import ไฟล์นี้ = วงโหลดถ้า import บนหัวไฟล์) ◂
async function secApprovalGate(tenantId: string, m: MembershipCtx, row: { kind: string; conversationId: string; payload: unknown }, userId: string | null): Promise<{ ok: true; why?: string } | { ok: false; note: string }> {
  try {
    const { approvalGate } = await import("./secretary/approval-gate");
    return await approvalGate(tenantId, m, row, userId);
  } catch {
    return { ok: false, note: "ตรวจกฎอนุมัติไม่ได้ ลองใหม่อีกครั้ง" }; // R-S1.7b fail-closed (โหลดโมดูลไม่ได้) ◂
  }
}

async function secSnapshotBefore(tenantId: string, kind: string, payload: unknown): Promise<unknown | null> {
  try {
    const { snapshotBefore } = await import("./secretary/actions");
    return await snapshotBefore(tenantId, kind, payload);
  } catch {
    return null;
  }
}

async function secRecordAction(input: { tenantId: string; conversationId: string | null; kind: string; summary: string; approverId: string | null; proposalId?: string | null; planId?: string | null; payload: unknown; out: DispatchOut; before: unknown }): Promise<void> {
  try {
    const { recordFromDispatch } = await import("./secretary/actions");
    await recordFromDispatch({ ...input, executedAt: new Date() });
  } catch (e) {
    await logOps("WARN", "ai", `secretary.actionLog: บันทึกการกระทำไม่สำเร็จ (${input.kind})`, { tenantId: input.tenantId, detail: String(e).slice(0, 300) }).catch(() => {});
  }
}
// SEC S1.15 ▸ ผลของข้อเสนอห้องเลขา (APPROVED / EDITED เมื่อ payload._edited) — ห้องเดิมไม่เขียน · ล้ม = log เท่านั้น ◂
async function secRecordOutcome(tenantId: string, row: { id: string; conversationId: string; kind: string; summary: string; payload: unknown }): Promise<void> {
  try {
    const { recordExecutedProposal } = await import("./secretary/learn");
    await recordExecutedProposal(tenantId, row);
  } catch { /* best-effort — learn.ts log เองแล้ว */ }
}
// ◂ SEC S1.7/S1.8

// SEC S1.3 ▸ ด่านระดับต่อระบบตอนลงมือ (executeProposal · runKind) — import ตอนเรียก: secretary/access → tool-access → ไฟล์นี้
//   (import บนหัวไฟล์ = วงโหลด) · ไม่มีแถว AiSystemAccess = ทุกโมดูล DRAFT ⇒ ผ่านเสมอ (พฤติกรรมเดิม) ◂
// S1.3b ▸ (D6) อ่านฐานไม่ได้ ⇒ ปฏิเสธด้วยข้อความไทย (ไม่ปล่อยข้อความของ Prisma ออกไปถึงผู้ใช้ · ไม่ลงมือ = ปิดไว้ก่อน) ·
//   `fallbackModule` = kind ที่ไม่มีใน KIND_ACCESS แต่รู้ว่าเป็นของโมดูลไหน (ประตู CRM) ◂
async function accessLevelGate(tenantId: string, kind: string, fallbackModule?: string): Promise<{ ok: true } | { ok: false; reason: string }> {
  try {
    const { getAccess, kindAllowedByAccess, levelVerdict } = await import("./secretary/access");
    const access = await getAccess(tenantId);
    if (fallbackModule && !kindAccessOf(kind)) return levelVerdict(access, fallbackModule, true);
    return kindAllowedByAccess(access, kind);
  } catch {
    return { ok: false, reason: `ตรวจสิทธิ์ของ${ownAiEnabled() ? "เลขา" : " AI ภายนอก"}ไม่ได้ชั่วคราว ลองใหม่อีกครั้ง` };
  }
}

/** `actual` = ยอดที่ตัดจริงเมื่อต่างจากการ์ด — บันทึกการกระทำต้องมี ไม่ใช่แค่สรุปของการ์ด */
type RunOut = DispatchOut & { actual?: string };
const ranSummary = (out: RunOut, s: string): string => (out.awaitingApproval ? `ส่งขออนุมัติ (ยังไม่มีผล): ${s}` : out.actual ? `${out.actual}: ${s}` : s); // AIGAP2 ◂

// ── dispatch ตาม kind → service เดิม (คืนข้อความผลลัพธ์ภาษาไทย) ──
async function dispatch(
  tenantId: string,
  proposalId: string,
  kind: ProposalKind,
  rawPayload: unknown,
  m?: MembershipCtx,
  /** K3.5 — id ของคนที่กดยืนยัน (MembershipCtx ไม่มีช่องนี้) · null = ไม่รู้ตัวคน */
  userId?: string | null,
  /** SEC S1.8 (R-S1.8a) — handler ตั้ง `out.entity` เมื่อรู้ id ของของที่สร้าง/แตะ (ชนิดคืนของ handler คงเดิม) */
  out?: RunOut,
  /** ACC T7.6 — รหัสคำเตือนที่คนกดติ๊กรับทราบ (บัญชีเท่านั้น) */
  extra?: { ackCodes?: readonly string[] },
): Promise<string> {
  const payload = (rawPayload ?? {}) as Record<string, unknown>;

  // MCP batch B ▸ kind ชุด B ลงมือที่ proposals-batch-b.ts (ด่านเดียวกับก่อนจองซ้ำอีกรอบ แล้วเรียก service ของปุ่มเว็บ) ◂
  if (isBatchBKind(kind)) {
    if (!m) throw new Error("ต้องรู้สิทธิ์ของผู้กดยืนยันก่อนจึงจะทำรายการนี้ได้");
    const { dispatchBatchB } = await import("./proposals-batch-b");
    return dispatchBatchB({ tenantId, m, userId: userId ?? null, proposalId }, kind, payload, out);
  }

  // ── บัญชี (WO E1) ──────────────────────────────────────────────────────────
  // kind `account.*` ไม่มีสาขา if ของตัวเอง: เดินผ่านทะเบียน op เดียวกับ REST
  // (ตรวจ schema ซ้ำ → handler เดิม → audit actorType USER ของคนกด) ดู ./account-ops
  if (isAccountKind(kind)) {
    if (!m) throw new Error("ต้องรู้สิทธิ์ของผู้กดยืนยันก่อนจึงจะทำรายการบัญชีได้");
    // ACC T7.6 ▸ userId ของคนกดลง audit ("ผ่านเลขา · ยืนยันโดย") · รหัสรับทราบของคนกด ◂
    return dispatchAccountKind(m, tenantId, proposalId, kind, payload, userId ?? null, out, { ackCodes: extra?.ackCodes }); // SEC S3a.1-R2 R-Z45: entity ของเอกสาร ◂
  }

  // ── บอร์ดงาน (K1.15) ──────────────────────────────────────────────────────
  // kind `kanban.*` เดินผ่านทะเบียน op เดียวกับ REST เช่นกัน (ไม่มีสาขา if ต่อคำสั่ง)
  // 🔴 kind รุ่นเก่า `kanban_create_board` / `kanban_create_card` (ขีดล่าง) ยังอยู่ข้างล่าง —
  //    ข้อเสนอที่ค้างอยู่ในระบบก่อน K1.15 ต้องกดยืนยันได้ต่อ ห้ามลบทิ้ง
  if (isKanbanKind(kind)) {
    if (!m) throw new Error("ต้องรู้สิทธิ์ของผู้กดยืนยันก่อนจึงจะทำรายการบอร์ดงานได้");
    // 🔴 K3.5: ส่ง userId ของคนกดต่อลงไปด้วย — ประวัติของบอร์ด (`actorUserId`) ต้องชี้ไปที่ "คนกด"
    //    ไม่ใช่ null (= ระบบทำเอง) และบางคำสั่ง (สร้างการ์ดจากแชท) ต้องมีตัวตนของคนจริงถึงจะทำได้
    return dispatchKanbanKind(m, tenantId, proposalId, kind, payload, userId, out); // SEC S1.8 ▸ out ◂
  }

  // ── ระบบสมาชิก (M1.11) ────────────────────────────────────────────────────
  // kind `member.*` เดินผ่านทะเบียน op เดียวกับ REST เช่นกัน
  // 🔴 kind รุ่นเก่า `member_create` (ขีดล่าง) ยังอยู่ข้างล่าง — ข้อเสนอที่ค้างอยู่ก่อน M1.11
  //    ต้องกดยืนยันได้ต่อ ห้ามลบทิ้ง
  if (isMemberKind(kind)) {
    if (!m) throw new Error("ต้องรู้สิทธิ์ของผู้กดยืนยันก่อนจึงจะทำรายการของระบบสมาชิกได้");
    return dispatchMemberKind(m, tenantId, proposalId, kind, payload, userId);
  }

  // CRM C1.10 ▸ kind `crm.*` เดินผ่านทะเบียน op เดียวกับ REST (ระบบ CRM รุ่นเดิม = ปฏิเสธ ไม่เขียนอะไร)
  //   🔴 kind รุ่นเก่า `crm_create_lead` (ขีดล่าง) ยังอยู่ข้างล่าง — ข้อเสนอค้างเก่า + ระบบ CRM รุ่นเดิม ใช้ทางนั้นต่อ ห้ามลบ
  if (crmSvc.crmApi.isCrmKind(kind)) {
    if (!m) throw new Error("ต้องรู้สิทธิ์ของผู้กดยืนยันก่อนจึงจะทำรายการของ CRM ได้");
    return crmSvc.crmApi.dispatchCrmKind({ tenantId, ...m, userId: userId ?? null, proposalId }, kind, payload);
  }
  // ◂ CRM C1.10

  // POS P3.9 ▸ R1 R4 R5 มติ 2 7 8: kind `pos.*` (ทะเบียน op · คนกด = actor user · idempotencyKey = id ข้อเสนอ) · kind เดิม void_sale
  //   (re-route → sales.void → voidSaleByActor: เหตุผลปริยาย CD-4 · กติกาอนุมัติ · audit) · pos_draft_po (ร่าง PO ผ่าน facade คลัง) ◂
  if (isPosKind(kind)) {
    if (!m) throw new Error("ต้องรู้สิทธิ์ของผู้กดยืนยันก่อนจึงจะทำรายการของระบบขายหน้าร้านได้");
    return dispatchPosKind({ tenantId, ...m, userId: userId ?? "", proposalId }, kind, payload);
  }

  // HRAPI-0 ▸ kind `hr.*` เดินผ่านทะเบียน op เดียวกับ REST — สิทธิ์ของคนกดอ่านจากฐานใหม่ · idempotencyKey = id ข้อเสนอ ◂
  if (isHrOpKind(kind)) {
    if (!m) throw new Error("ต้องรู้สิทธิ์ของผู้กดยืนยันก่อนจึงจะทำรายการพนักงานได้");
    return dispatchHrOpKind({ tenantId, proposalId, userId: userId ?? null, role: m.role }, kind, payload);
  }

  // HR H4.3 ▸ ร่างตารางกะ / บันทึกข้อสังเกต — ลงมือด้วยสิทธิ์ของคนกด (ผู้ดูจากแถว Membership ในฐาน) ผ่าน service ของ HR (stale ⇒ โยน = FAILED ไม่มีแถว) ◂
  if (kind === "hr_draft_roster" || kind === "hr_flag_pattern") {
    if (!m) throw new Error("ต้องรู้สิทธิ์ของผู้กดยืนยันก่อนจึงจะทำรายการพนักงานได้");
    const { dispatchHrAiKind } = await import("@/lib/modules/hr/ai");
    return dispatchHrAiKind(m, tenantId, proposalId, kind, payload, userId ?? null);
  }

  if (kind === "inventory_receive") {
    const p = payload as ReceivePayload;
    const system = await resolveSystem(tenantId, "INVENTORY");
    if (!system) throw new Error("ยังไม่ได้เปิดระบบสินค้า/บริการ");
    // resolve item จาก sku (อ่านในขอบเขตระบบเดิม — mutate จริงยังผ่าน invSvc.receive)
    const item = await tenantDb({ tenantId, systemId: system.id }).invItem.findFirst({
      where: { sku: String(p.sku ?? "").trim() },
    });
    if (!item) throw new Error(`ไม่พบสินค้ารหัส ${p.sku} ในคลัง`);
    const qty = Math.max(1, Math.round(Number(p.qty)));
    await invSvc.receive(
      { tenantId, systemId: system.id },
      {
        itemId: item.id,
        qty,
        costSatang: Number.isFinite(Number(p.costSatang)) ? Number(p.costSatang) : item.costSatang,
        idempotencyKey: `ai-${proposalId}`, // execute ซ้ำ = กันโดยธรรมชาติ
        sourceModule: "ai",
        refType: "AiProposal",
        refId: proposalId,
        note: `รับเข้าโดย${aiDoerTh()}`,
      },
    );
    return `รับ ${qty} ${item.unitLabel} เข้าคลัง "${item.name}" เรียบร้อยแล้ว`;
  }

  if (kind === "hr_decide_leave") {
    const p = payload as DecideLeavePayload;
    // HF-HR-0 ▸ รอบ 4 (R4.1a): ไม่รู้ตัวคนกดยืนยัน (เช่นแผนงานหลายขั้น — MembershipCtx ไม่มี user id) = ไม่มีผู้ตัดสินจริง
    //   ⇒ ห้ามอนุมัติ/ไม่อนุมัติ/ถอน (กติกาห้ามตัดสินใบของตัวเอง + การถอนต้องมีผู้ตัดสิน จะถูกข้ามเงียบ ๆ) ◂
    if (!userId) throw new Error("ทำรายการนี้ผ่านแผนงานอัตโนมัติไม่ได้ กรุณาอนุมัติใบลาในหน้าระบบพนักงาน");
    const system = await resolveSystem(tenantId, "HR");
    if (!system) throw new Error("ยังไม่ได้เปิดระบบพนักงาน");
    const decision = p.decision === "REJECTED" ? "REJECTED" : "APPROVED";
    // HR H1.1 ▸ R5: ผู้กดที่จำกัดสาขา ตัดสินได้เฉพาะใบลาของพนักงานในสาขาตัวเอง (ณ วันเริ่มลา) — ไม่รู้สิทธิ์ผู้กด = ไม่ทำ ◂
    if (!m) throw new Error("ต้องรู้สิทธิ์ของผู้กดยืนยันก่อนจึงจะตัดสินใบลาได้");
    const branchNo = await hrSvc.leaveBranchRefusal({ tenantId, systemId: system.id }, m, String(p.leaveId ?? ""));
    if (branchNo) throw new Error(branchNo);
    await hrSvc.decideLeave({ tenantId, systemId: system.id }, String(p.leaveId ?? ""), decision, userId ?? null); // HF-HR-0 ▸ ผู้กดยืนยัน = ผู้ตัดสิน (กันอนุมัติใบลาของตัวเอง) ◂
    return decision === "APPROVED" ? "อนุมัติใบลาเรียบร้อยแล้ว" : "ไม่อนุมัติใบลาเรียบร้อยแล้ว";
  }

  if (kind === "marketing_create_campaign") {
    const p = payload as CreateCampaignPayload;
    // เปิดระบบการตลาดให้อัตโนมัติถ้ายังไม่มี (แคมเปญ system-scoped ต้องมีระบบก่อน)
    const system =
      (await resolveSystem(tenantId, "MARKETING")) ?? (await createSystemAutoLink(tenantId, "MARKETING", "การตลาด"));
    const member = await resolveSystem(tenantId, "MEMBER");
    await mktSvc.createCampaign(
      { tenantId, systemId: system.id },
      {
        name: String(p.name ?? "").trim() || "แคมเปญใหม่",
        channel: String(p.channel ?? "LINE"),
        message: "",
        segment: (p.segment ?? {}) as Record<string, unknown>,
        memberSystemId: member?.id ?? "", // DRAFT — ยังไม่ส่ง จึงยังไม่ต้องผูกสมาชิก
      },
    );
    return `สร้างแคมเปญ "${p.name}" เป็นฉบับร่างแล้ว — ตรวจแล้วกดส่งเองในระบบการตลาด`;
  }

  if (kind === "member_create") {
    const p = payload as MemberCreatePayload;
    const system = await resolveSystem(tenantId, "MEMBER");
    if (!system) throw new Error("ยังไม่ได้เปิดระบบสมาชิก");
    // สมัครสมาชิกผ่าน service เดิม (dedup by phone→email) · source STAFF = พนักงานสมัครให้
    const c = await memberSvc.findOrCreate({
      tenantId,
      memberSystemId: system.id,
      name: String(p.name ?? "").trim() || undefined,
      phone: p.phone ? String(p.phone).trim() : undefined,
      email: p.email ? String(p.email).trim() : undefined,
      source: "STAFF",
    });
    const who = maskName(c.name ?? (String(p.name ?? "").trim() || "ลูกค้า"));
    return `สมัครสมาชิกให้ "${who}" เรียบร้อยแล้ว${c.memberCode ? ` (รหัสสมาชิก ${c.memberCode})` : ""}`;
  }

  if (kind === "open_system") {
    const p = payload as OpenSystemPayload;
    const type = String(p.type ?? "").trim().toUpperCase();
    const def = systemDef(type);
    // validate กับทะเบียน systems.ts — ต้องเป็น feature ที่เปิดให้ใช้งาน
    if (!def || !AVAILABLE_FEATURE.has(type as SystemType)) throw new Error("ไม่รู้จักระบบที่จะเปิด");
    // มีระบบประเภทนี้อยู่แล้ว → ไม่เปิดซ้ำ (→ FAILED)
    const existing = await resolveSystem(tenantId, type as SystemType);
    if (existing) throw new Error(`ระบบ${def.label}เปิดอยู่แล้ว`);
    const name = String(p.name ?? "").trim() || def.label;
    await createSystemAutoLink(tenantId, type as SystemType, name);
    return `เปิดระบบ${def.label}ให้ร้านเรียบร้อยแล้ว`;
  }

  if (kind === "inventory_create_item") {
    const p = payload as CreateItemPayload;
    const system = await resolveSystem(tenantId, "INVENTORY");
    if (!system) throw new Error("ยังไม่ได้เปิดระบบสินค้า/บริการ");
    const sku = String(p.sku ?? "").trim();
    const name = String(p.name ?? "").trim();
    if (!sku || !name) throw new Error("ต้องระบุรหัสสินค้าและชื่อสินค้า");
    // กัน sku ซ้ำ (อ่านในขอบเขตระบบเดิม) — ซ้ำ = FAILED ไทย
    const dup = await tenantDb({ tenantId, systemId: system.id }).invItem.findFirst({ where: { sku } });
    if (dup) throw new Error(`มีสินค้ารหัส ${sku} อยู่แล้วในคลัง`);
    await invSvc.createItem(
      { tenantId, systemId: system.id },
      {
        sku,
        name,
        reorderPoint: Number.isFinite(Number(p.reorderPoint)) ? Number(p.reorderPoint) : null,
        costSatang: Number.isFinite(Number(p.costSatang)) ? Number(p.costSatang) : null,
      },
    );
    return `เพิ่มสินค้า "${name}" (รหัส ${sku}) เข้าคลังเรียบร้อยแล้ว`;
  }

  if (kind === "inventory_adjust") {
    const p = payload as AdjustPayload;
    const system = await resolveSystem(tenantId, "INVENTORY");
    if (!system) throw new Error("ยังไม่ได้เปิดระบบสินค้า/บริการ");
    const sku = String(p.sku ?? "").trim();
    const item = await tenantDb({ tenantId, systemId: system.id }).invItem.findFirst({ where: { sku } });
    if (!item) throw new Error(`ไม่พบสินค้ารหัส ${sku} ในคลัง`);
    const newQty = Math.round(Number(p.newQty));
    if (!Number.isFinite(newQty)) throw new Error("ยอดคงเหลือใหม่ไม่ถูกต้อง");
    await invSvc.adjust(
      { tenantId, systemId: system.id },
      {
        itemId: item.id,
        newQty,
        idempotencyKey: `ai-${proposalId}`, // execute ซ้ำ = กันโดยธรรมชาติ
        note: p.note ? String(p.note).trim() : `ปรับสต็อกโดย${aiDoerTh()}`,
      },
    );
    return `ปรับสต็อก "${item.name}" เป็น ${newQty} ${item.unitLabel} เรียบร้อยแล้ว`;
  }

  if (kind === "hr_create_employee") {
    const p = payload as CreateEmployeePayload;
    const system = await resolveSystem(tenantId, "HR");
    if (!system) throw new Error("ยังไม่ได้เปิดระบบพนักงาน");
    const name = String(p.name ?? "").trim();
    if (!name) throw new Error("ต้องระบุชื่อพนักงาน");
    // HR H1.1 ▸ R5: ข้อเสนอนี้ไม่มีสาขา ⇒ เฉพาะผู้ดูแลทุกสาขา (ผู้จัดการสาขาเพิ่มที่หน้าระบบพนักงานโดยเลือกสาขา) ◂
    if (!m) throw new Error("ต้องรู้สิทธิ์ของผู้กดยืนยันก่อนจึงจะเพิ่มพนักงานได้");
    const branchNo = hrSvc.createWithoutUnitRefusal(m);
    if (branchNo) throw new Error(branchNo);
    await hrSvc.createEmployee(
      { tenantId, systemId: system.id },
      {
        name,
        position: p.position ? String(p.position).trim() : null,
      }, // HRAPI-24-FIX ▸ ไม่เขียนเบอร์จากข้อเสนอเก่า: การ์ดไม่เคยบอกคนกด ◂
    );
    return `เพิ่มพนักงาน "${name}" เข้าระบบเรียบร้อยแล้ว`;
  }

  if (kind === "coupon_create") {
    const p = payload as CouponCreatePayload;
    const system = await resolveSystem(tenantId, "COUPON");
    if (!system) throw new Error("ยังไม่ได้เปิดระบบคูปอง");
    const code = String(p.code ?? "").trim();
    const type = p.type === "FIXED" ? "FIXED" : "PERCENT";
    // service คืน { ok:false, reason } เมื่อโค้ดซ้ำ/ค่าผิด → โยน Error(reason) ให้กลไก FAILED เดิมจัดการ
    const res = await couponSvc.createCoupon({
      tenantId,
      systemId: system.id,
      code,
      name: code, // ผู้ช่วยไม่ถามชื่อคูปอง — ใช้โค้ดเป็นชื่อ
      type,
      percent: type === "PERCENT" && Number.isFinite(Number(p.percent)) ? Number(p.percent) : null,
      valueSatang: type === "FIXED" && Number.isFinite(Number(p.valueSatang)) ? Number(p.valueSatang) : null,
      usageLimit: Number.isFinite(Number(p.usageLimit)) ? Number(p.usageLimit) : null,
    });
    if (!res.ok) throw new Error(res.reason);
    return `สร้างคูปอง "${code}" เรียบร้อยแล้ว`;
  }

  if (kind === "kanban_create_board") {
    const p = payload as KanbanCreateBoardPayload;
    const system = await resolveSystem(tenantId, "KANBAN");
    if (!system) throw new Error("ยังไม่ได้เปิดระบบบอร์ดงาน (Kanban)");
    const name = String(p.name ?? "").trim();
    if (!name) throw new Error("ต้องระบุชื่อบอร์ด");
    const board = await kanbanSvc.createBoard({
      tenantId,
      systemId: system.id,
      name,
      description: p.description ? String(p.description).trim() : null,
    });
    return `สร้างบอร์ด "${board.name}" เรียบร้อยแล้ว (มีคอลัมน์เริ่มต้นให้พร้อมใช้งาน)`;
  }

  if (kind === "kanban_create_card") {
    const p = payload as KanbanCreateCardPayload;
    const system = await resolveSystem(tenantId, "KANBAN");
    if (!system) throw new Error("ยังไม่มีบอร์ด");
    const title = String(p.title ?? "").trim();
    if (!title) throw new Error("ต้องระบุหัวข้อการ์ด");
    // หาบอร์ด: ชื่อตรง (boardName) หรือบอร์ดแรกถ้าไม่ระบุ
    const boards = await kanbanSvc.listBoards(tenantId, system.id);
    const wanted = String(p.boardName ?? "").trim();
    const board = wanted ? boards.find((b) => b.name.trim() === wanted) : boards[0];
    if (!board) throw new Error(wanted ? `ไม่พบบอร์ดชื่อ "${wanted}"` : "ยังไม่มีบอร์ด");
    // คอลัมน์แรกของบอร์ด (โหลดเต็มเพื่อได้คอลัมน์ active เรียงซ้าย→ขวา)
    const full = await kanbanSvc.getBoard(tenantId, system.id, board.id);
    const column = full?.columns[0];
    if (!column) throw new Error(`บอร์ด "${board.name}" ยังไม่มีคอลัมน์`);
    const card = await kanbanSvc.createCard({
      tenantId,
      systemId: system.id,
      columnId: column.id,
      title,
      description: p.detail ? String(p.detail).trim() : null,
    });
    if (!card) throw new Error("สร้างการ์ดไม่สำเร็จ");
    if (out) out.entity = { type: "kanban.card", id: card.id }; // SEC S1.8 ◂
    return `เพิ่มการ์ด "${title}" ลงบอร์ด "${board.name}" เรียบร้อยแล้ว`;
  }

  if (kind === "record_expense") {
    const p = payload as RecordExpensePayload;
    const system = await resolveSystem(tenantId, "ACCOUNT");
    if (!system) throw new Error("ยังไม่ได้เปิดระบบบัญชี");
    const amountSatang = Math.round(Number(p.amountSatang));
    if (!Number.isFinite(amountSatang) || amountSatang <= 0) throw new Error("ยอดเงินไม่ถูกต้อง");
    const note = String(p.note ?? "").trim() || "ค่าใช้จ่าย";
    const vendor = p.vendor ? String(p.vendor).trim() : "";
    // ผ่าน facade account/index เท่านั้น (สร้างเอกสาร EXPENSE เป็น DRAFT — ไม่แตะเลขบัญชี/gl ตรง)
    await accountFacade.createExpenseDoc({
      tenantId,
      systemId: system.id,
      vendor: vendor || null,
      note,
      amountSatang,
      date: p.date ? String(p.date) : undefined,
    });
    const baht = (amountSatang / 100).toLocaleString("th-TH");
    return `บันทึกค่าใช้จ่าย${vendor ? ` "${vendor}"` : ""} ${baht} บาท เข้าบัญชีเป็นฉบับร่างแล้ว — ตรวจแล้วออกเอกสารในระบบบัญชีได้เลย`;
  }

  if (kind === "pos_create_sale") {
    const p = payload as PosCreateSalePayload;
    const system = await resolveSystem(tenantId, "POS");
    if (!system) throw new Error("ยังไม่ได้เปิดระบบขายหน้าร้าน (POS)");
    // resolve unit ที่ผูก POS ได้ (ทุก type) — หน่วยเดียวใช้เลย · หลายหน่วยไม่ระบุ = throw ไทย + รายชื่อ (เฉพาะที่คนกดเข้าได้ · AIGAP2)
    const unit = await confirmerUnit(tenantId, m, kind, payload);
    const lines = saleLinesOf(p.lines);
    if (lines.length === 0) throw new Error("ไม่มีรายการสินค้าในบิล");
    for (const l of lines) {
      if (!Number.isFinite(l.qty) || l.qty <= 0) throw new Error(`จำนวนของ "${l.name}" ต้องมากกว่า 0`);
      if (!Number.isFinite(l.unitPriceSatang) || l.unitPriceSatang < 0) throw new Error(`ราคาของ "${l.name}" ติดลบไม่ได้`);
    }
    // POS P3.9 ▸ R3 มติ 9: ผู้กดยืนยันต้องใช้สาขานี้ได้ + สาขาผูกระบบ POS นี้ · บรรทัดที่ไม่ตรงชื่อ+ราคาแคตตาล็อก = ราคาเอง ⇒ ต้องมี pos.sale.priceOverride ◂
    if (!m) throw new Error("ต้องรู้สิทธิ์ของผู้กดยืนยันก่อนจึงจะเปิดบิลได้");
    await assertLegacySaleAllowed({ tenantId, systemId: system.id, unitId: unit.id }, m, lines);
    let payType: PosPayType = "CASH";
    if (p.payType === "TRANSFER") payType = "TRANSFER";
    else if (p.payType === "PROMPTPAY") payType = "PROMPTPAY";
    // SEC S3a.1-R2 ▸ R-Z42 (F2): ผูกสมาชิก (ตรวจซ้ำตอนลงมือว่าเป็นสมาชิกของร้านนี้) ⇒ สะพานสมาชิกคิดแต้มตามอัตราร้านเมื่อบิล PAID ◂
    const wantMember = typeof p.memberId === "string" ? p.memberId.trim() : "";
    const member = wantMember ? await saleMemberRow(tenantId, wantMember) : null;
    const unusable = wantMember ? await saleMemberProblem(tenantId, unit.id, member) : null; // AIGAP2 ▸ ถูกรวม/ปิด/พักใช้/คนละระบบสมาชิก = ไม่เปิดบิล (กติกาหน้าขาย) ◂
    if (unusable) throw new Error(saleMemberRedo(unusable));
    // FOLLOW2 ▸ createSale หักส่วนลดตามระดับของสมาชิกเอง ⇒ แถวชำระต้องเป็นยอดสุทธิ และต้องเท่ากับที่การ์ดแสดง ◂
    const total = await saleTotal(tenantId, unit.id, member?.id ?? null, lines);
    const changed = member ? saleTotalProblem(p, total) : null;
    if (changed) throw new Error(changed);
    // สะพานสมาชิกให้แต้มเฉพาะสาขาที่เชื่อมระบบแต้ม (member-bridges.ts earnForSale) · 🔴 อ่านก่อนเปิดบิล: หลัง createSale เงินลงแล้ว อะไรที่โยนตรงนั้นทำให้ใบเป็น FAILED แล้วคนสั่งซ้ำได้บิลที่สอง
    const points = member ? ((await systemForUnit(tenantId, unit.id, "POINT")) ? "แต้มคิดตามอัตราของร้าน" : "สาขานี้ไม่ได้เชื่อมระบบแต้ม บิลนี้จึงไม่ได้แต้ม") : "";
    try {
      await posSvc.createSale({
        tenantId,
        unitId: unit.id,
        systemId: system.id,
        sourceModule: "AI",
        sourceId: proposalId,
        idempotencyKey: aiSaleKey(proposalId), // execute ซ้ำ = กันโดยธรรมชาติ
        lines,
        payMethods: [{ type: payType, amountSatang: total.netSatang }],
        ...(member ? { memberId: member.id } : {}),
      });
    } catch (e) {
      if (e instanceof Error && e.message.startsWith("PAYMENT_MISMATCH")) throw new Error(SALE_TOTAL_MOVED);
      if (e instanceof posSvc.PosSaleError || ownWords(e)) throw e; // ระบบขายปฏิเสธเอง = ไม่มีบิลจากใบนี้ (รวมคีย์ชน)
      // FOLLOW2 ▸ นอกนั้น (การเชื่อมต่อขาดตอนรอผล COMMIT ฯลฯ) บิลอาจลงแล้ว: ค้นด้วยคีย์ของใบ · สำเร็จเฉพาะบิลของใบนี้ที่ยอดตรง ·
      //   ไม่พบก็ยังสรุปไม่ได้ (ฐานอาจกำลัง COMMIT) = ไม่ทราบผล ให้คนดูบิลจริงก่อนสั่งใหม่ ◂
      const sale = await aiSaleByKey(tenantId, proposalId);
      if (sale?.status !== "PAID" || !isOwnSale(sale, proposalId, total.netSatang)) throw new SaleUnknown(total.netSatang, unit.name);
    }
    const baht = (satang: number) => (satang / 100).toLocaleString("th-TH");
    const off = total.discountSatang > 0 ? ` (ยอดเต็ม ${baht(total.grossSatang)} ส่วนลดสมาชิก ${baht(total.discountSatang)})` : "";
    return `เปิดบิลขาย ${baht(total.netSatang)} บาท${off} ที่ "${unit.name}" เรียบร้อยแล้ว${member ? ` · ผูกสมาชิก ${maskName(member.name?.trim() || "สมาชิก")} (${points})` : ""}`;
  }

  if (kind === "booking_create_appointment") {
    const p = payload as BookingCreateApptPayload;
    const unit = await confirmerUnit(tenantId, m, kind, payload); // AIGAP ก16 ◂
    const wantSvc = String(p.serviceName ?? "").trim();
    const services = await prisma.bookingService.findMany({
      where: { tenantId, unitId: unit.id, active: true },
      select: { id: true, name: true },
      orderBy: { createdAt: "asc" },
    });
    const service = services.find((s) => s.name.includes(wantSvc)) ?? (wantSvc ? undefined : services[0]);
    if (!service) {
      const list = services.map((s) => s.name).join(", ") || "ยังไม่มีบริการ";
      throw new Error(`ไม่พบบริการ "${wantSvc}" — บริการที่มี: ${list}`);
    }
    const wantStaff = String(p.staffName ?? "").trim();
    const staffs = await prisma.bookingStaff.findMany({
      where: { tenantId, unitId: unit.id, active: true },
      select: { id: true, name: true },
      orderBy: { createdAt: "asc" },
    });
    const staff = wantStaff ? staffs.find((s) => s.name.includes(wantStaff)) : staffs[0];
    if (!staff) throw new Error(wantStaff ? `ไม่พบช่างชื่อ "${wantStaff}"` : "ยังไม่มีช่างที่พร้อมรับงาน");
    const res = await bookingSvc.createAppointment({
      tenantId,
      unitId: unit.id,
      serviceId: service.id,
      staffId: staff.id,
      dateStr: String(p.dateStr ?? ""),
      startMin: Math.round(Number(p.startMin)),
      customerName: String(p.customerName ?? "").trim() || "ลูกค้า",
      customerPhone: String(p.customerPhone ?? "").trim(),
      source: "STAFF",
      idempotencyKey: `ai-appt-${proposalId}`, // execute ซ้ำ = กันสร้างนัดซ้ำโดยธรรมชาติ
    });
    if (!res.ok) throw new Error(res.reason);
    if (out) out.entity = { type: "booking.appointment", id: res.id, unitId: unit.id }; // SEC S1.8 ◂
    return `จองนัด "${service.name}" ให้ ${maskName(String(p.customerName ?? "").trim() || "ลูกค้า")} กับ ${staff.name} ที่ "${unit.name}" เรียบร้อยแล้ว`;
  }

  if (kind === "hotel_create_reservation") {
    const p = payload as HotelCreateReservationPayload;
    const unit = await confirmerUnit(tenantId, m, kind, payload); // AIGAP2 ◂
    const wantRt = String(p.roomTypeName ?? "").trim();
    const roomTypes = await prisma.hotelRoomType.findMany({
      where: { tenantId, unitId: unit.id, active: true },
      select: { id: true, name: true },
      orderBy: { createdAt: "asc" },
    });
    const rt = roomTypes.find((r) => r.name.includes(wantRt)) ?? (wantRt ? undefined : roomTypes[0]);
    if (!rt) {
      const list = roomTypes.map((r) => r.name).join(", ") || "ยังไม่มีประเภทห้อง";
      throw new Error(`ไม่พบประเภทห้อง "${wantRt}" — ประเภทห้องที่มี: ${list}`);
    }
    // ห้าม auto-เปิดห้องแทนร้าน (จองทั้งที่ไม่มีห้องจริง = จองผี) — บอกให้ตั้งห้องก่อน
    const roomCount = await prisma.hotelRoom.count({
      where: { tenantId, unitId: unit.id, roomTypeId: rt.id, active: true },
    });
    if (roomCount === 0) {
      throw new Error(`ประเภทห้อง "${rt.name}" ยังไม่มีห้องจริงในระบบ — เพิ่มห้องในเมนูที่พักก่อน แล้วค่อยจอง`);
    }
    const res = await hotelSvc.createReservation({
      tenantId,
      unitId: unit.id,
      roomTypeId: rt.id,
      guestName: String(p.guestName ?? "").trim() || "ผู้เข้าพัก",
      guestPhone: p.guestPhone ? String(p.guestPhone).trim() : undefined,
      checkInDate: String(p.checkInDate ?? ""),
      checkOutDate: String(p.checkOutDate ?? ""),
      source: "PHONE", // SVC H.3 ▸ ผู้ช่วย AI จองแทนลูกค้า (หน้าเคาน์เตอร์/โทร) ◂
    });
    if (!res.ok) throw new Error(res.reason);
    return `จองห้อง "${rt.name}" ให้ ${maskName(String(p.guestName ?? "").trim() || "ผู้เข้าพัก")} เรียบร้อยแล้ว (รหัสจอง ${res.code})`;
  }

  if (kind === "queue_issue_ticket") {
    const p = payload as QueueIssueTicketPayload;
    const unit = await confirmerUnit(tenantId, m, kind, payload); // AIGAP ก16 ◂
    const wantType = String(p.typeName ?? "").trim();
    const types = await prisma.queueType.findMany({
      where: { tenantId, unitId: unit.id, status: "ACTIVE" },
      select: { id: true, name: true },
      orderBy: { priority: "desc" },
    });
    const qType = wantType ? types.find((t) => t.name.includes(wantType)) : types[0];
    if (!qType) {
      const list = types.map((t) => t.name).join(", ") || "ยังไม่มีประเภทคิว";
      throw new Error(wantType ? `ไม่พบประเภทคิว "${wantType}" — ที่มี: ${list}` : "ยังไม่มีประเภทคิวในจุดนี้");
    }
    const customerName = String(p.customerName ?? "").trim();
    const res = await queueSvc.issueTicket({
      tenantId,
      unitId: unit.id,
      typeId: qType.id,
      channel: "STAFF",
      contact: customerName ? { name: customerName } : undefined,
      actorType: "STAFF",
    });
    if (!res.ok) throw new Error(res.reason);
    return `ออกบัตรคิว ${res.ticket.number} (${qType.name})${customerName ? ` ให้ ${maskName(customerName)}` : ""} ที่ "${unit.name}" เรียบร้อยแล้ว`;
  }

  if (kind === "shop_confirm_order") {
    const p = payload as ShopConfirmOrderPayload;
    const code = String(p.orderCode ?? "").trim();
    // หาออเดอร์จาก code ในสาขาที่คนกดทำได้ (code รันต่อ unit · AIGAP2) — mutate จริงผ่าน shopSvc.confirmOrderPaid
    const order = await confirmerRow(tenantId, m, kind, payload);
    if (order.status !== "PENDING_PAYMENT") throw new Error(`ออเดอร์ ${code} ไม่ได้อยู่ในสถานะรอชำระ (สถานะปัจจุบัน: ${order.status})`);
    const res = await shopSvc.confirmOrderPaid({ tenantId, unitId: order.unitId }, order.id);
    if (!res.ok) throw new Error(`ยืนยันรับเงินออเดอร์ ${code} ไม่สำเร็จ`);
    return `ยืนยันรับเงินออเดอร์ ${code} เรียบร้อยแล้ว — บันทึกเป็นยอดขายให้อัตโนมัติ`;
  }

  if (kind === "shop_refund_order") {
    const p = payload as ShopRefundOrderPayload;
    const code = String(p.orderCode ?? "").trim();
    // หาออเดอร์จาก code ในสาขาที่คนกดทำได้ (code รันต่อ unit · AIGAP2) — mutate จริงผ่าน shopSvc.refundOrder
    const order = await confirmerRow(tenantId, m, kind, payload);
    if (order.status !== "PAID") throw new Error(`คืนเงินออเดอร์ ${code} ไม่ได้ (สถานะปัจจุบัน: ${order.status})`);
    const res = await shopSvc.refundOrder({ tenantId, unitId: order.unitId }, order.id);
    if (!res.ok) throw new Error(res.reason ?? `คืนเงินออเดอร์ ${code} ไม่สำเร็จ`);
    return `คืนเงินออเดอร์ ${code} เรียบร้อยแล้ว — กลับรายการขาย คืนแต้ม/คูปอง และคืนสต็อกให้อัตโนมัติ`;
  }

  // POS P3.9 ▸ R4: kind void_sale เดินผ่านบล็อก pos.* ข้างบน (voidSaleByActor) — ทางเดิม voidSale ไม่มี audit/เหตุผล/สายอนุมัติ ถอดแล้ว ◂

  if (kind === "cancel_appointment") {
    const p = payload as CancelAppointmentPayload;
    const appointmentId = String(p.appointmentId ?? "").trim();
    if (!appointmentId) throw new Error("ต้องระบุรหัสนัดหมายที่จะยกเลิก");
    const appt = await confirmerRow(tenantId, m, kind, payload); // AIGAP2 ◂
    // POS P5.1 ▸ RC F11 (CD-P51-O10b): ถูกปฏิเสธ (เช่น บิลริบมัดจำยกเลิกไม่ได้) = โยนข้อความของ service — ไม่รายงานว่ายกเลิกแล้ว ◂
    const st = await bookingSvc.setAppointmentStatus(tenantId, appt.unitId, appointmentId, "CANCELLED", { actorUserId: userId ?? null });
    if (st.ok === false) throw new Error(st.reason);
    return "ยกเลิกนัดหมายเรียบร้อยแล้ว";
  }

  if (kind === "cancel_reservation") {
    const p = payload as CancelReservationPayload;
    const reservationId = String(p.reservationId ?? "").trim();
    if (!reservationId) throw new Error("ต้องระบุรหัสการจองที่จะยกเลิก");
    const rsv = await confirmerRow(tenantId, m, kind, payload); // AIGAP2 ◂
    const res = await hotelSvc.cancelReservation(
      tenantId,
      rsv.unitId,
      reservationId,
      p.reason ? String(p.reason).trim() : undefined,
    );
    if (!res.ok) throw new Error(res.reason);
    return "ยกเลิกการจองห้องพักเรียบร้อยแล้ว";
  }

  if (kind === "kanban_archive_card") {
    const p = payload as KanbanArchiveCardPayload;
    const system = await resolveSystem(tenantId, "KANBAN");
    if (!system) throw new Error("ยังไม่ได้เปิดระบบบอร์ดงาน (Kanban)");
    const cardId = String(p.cardId ?? "").trim();
    if (!cardId) throw new Error("ต้องระบุการ์ดที่จะลบ");
    // ชื่อการ์ดสำหรับข้อความผล (best-effort) — mutate จริงผ่าน kanbanSvc.archiveCard
    const card = await tenantDb({ tenantId, systemId: system.id }).kanbanCard.findFirst({
      where: { id: cardId },
      select: { title: true },
    });
    await kanbanSvc.archiveCard(tenantId, system.id, cardId);
    return `ลบการ์ด${card?.title ? ` "${card.title}"` : ""} เรียบร้อยแล้ว`;
  }

  // ══ Phase B2 (ชุดปิด) ══

  if (kind === "crm_create_lead") {
    const p = payload as CrmCreateLeadPayload;
    const system = await resolveSystem(tenantId, "CRM");
    if (!system) throw new Error("ยังไม่ได้เปิดระบบ CRM (ลูกค้ามุ่งหวัง)");
    // CRM C5.4-B ▸ hunter H5: ข้อเสนอแบบเดิม (v1) ที่ค้างอยู่ ห้ามสร้างผู้ติดต่อผ่านทางลัด v1 บนระบบที่เปิด CRM ใหม่แล้ว (ไม่มีกันซ้ำ/การมองเห็น)
    //   อ่านรุ่นไม่ได้ = ปฏิเสธเหมือนกัน (fail closed) · ให้ผู้ใช้ถามผู้ช่วยใหม่ (ข้อเสนอรุ่นใหม่ผ่านบริการ v2)
    if (await crmSvc.isCrmV1Closed({ tenantId, systemId: system.id })) {
      throw new Error("ข้อเสนอนี้สร้างจากระบบ CRM รุ่นเดิม จึงยืนยันไม่ได้แล้ว — ขอให้ผู้ช่วยเพิ่มลูกค้ามุ่งหวังใหม่อีกครั้ง");
    }
    const name = String(p.name ?? "").trim();
    if (!name) throw new Error("ต้องระบุชื่อผู้ติดต่อ");
    // source = "AI" ระบุที่มาว่าผู้ช่วยสร้างให้ · note: service ไม่รับ (เก็บ company/source เท่านั้น) → ไม่ persist
    await crmSvc.createContact(
      { tenantId, systemId: system.id },
      {
        name,
        phone: p.phone ? String(p.phone).trim() : null,
        email: p.email ? String(p.email).trim() : null,
        source: "AI",
      },
    );
    return `บันทึกลูกค้ามุ่งหวัง "${maskName(name)}" เข้าระบบ CRM เรียบร้อยแล้ว`;
  }

  if (kind === "kb_create_article" || kind === "kb.save") { // SEC S3a.1-S2 ▸ R-Z22: kb.save (ห้องเลขา) ใช้ทางเดียวกัน ◂
    const p = payload as KbCreateArticlePayload;
    // KB เป็น tenant-scoped ล้วน (ไม่มีระบบย่อย) — service โยน error ไทยถ้า title/body ว่าง
    await kbSvc.createArticle(
      { tenantId },
      {
        title: String(p.title ?? "").trim(),
        body: String(p.body ?? "").trim(),
        category: p.category ? String(p.category).trim() : null,
      },
    );
    return `เพิ่มบทความ "${String(p.title ?? "").trim()}" เข้าคลังความรู้เรียบร้อยแล้ว`;
  }

  if (kind === "school_enroll") {
    const p = payload as SchoolEnrollPayload;
    const unit = await confirmerUnit(tenantId, m, kind, payload); // AIGAP2 ◂
    const { course, cls } = await enrollTarget(tenantId, unit.id, payload); // AIGAP2 ◂
    const studentName = String(p.studentName ?? "").trim();
    const made = await schoolSvc.enroll(
      { tenantId, unitId: unit.id },
      { classId: cls.id, studentName, studentPhone: String(p.studentPhone ?? "").trim() },
    );
    if (out) out.enrollmentId = made.id; // AIGAP2 ◂
    return `สมัคร ${maskName(studentName || "นักเรียน")} เข้าคอร์ส "${course.name}" (${cls.name}) เรียบร้อยแล้ว`;
  }

  if (kind === "school_mark_paid") {
    // แถวที่ตรึงไว้ตอนเสนอ (ใบเก่า: จากชื่อ/เบอร์) · เฉพาะสาขาที่คนกดรับเงินได้ · ตรงมากกว่าหนึ่งแถว = ไม่เลือกเอง (AIGAP2)
    const target = await confirmerRow(tenantId, m, kind, payload);
    const res = await schoolSvc.markPaid({ tenantId, unitId: target.unitId }, target.id);
    if (!res.ok) throw new Error("รับชำระไม่สำเร็จ — อาจชำระไปแล้วหรือถูกยกเลิก");
    return `รับชำระค่าเรียนของ ${maskName(target.studentName)} เรียบร้อยแล้ว`;
  }

  if (kind === "clinic_create_patient") {
    const p = payload as ClinicCreatePatientPayload;
    const unit = await confirmerUnit(tenantId, m, kind, payload); // AIGAP2 ◂
    const name = String(p.name ?? "").trim();
    await clinicSvc.createPatient(
      { tenantId, unitId: unit.id },
      {
        name,
        phone: String(p.phone ?? "").trim(),
        allergies: p.allergies ? String(p.allergies).trim() : null,
      },
    );
    return `เพิ่มผู้ป่วย "${maskName(name)}" เข้าคลินิกเรียบร้อยแล้ว`;
  }

  if (kind === "rental_create_booking") {
    const p = payload as RentalCreateBookingPayload;
    const unit = await confirmerUnit(tenantId, m, kind, payload); // AIGAP2 ◂
    const wantAsset = String(p.assetName ?? "").trim();
    const assets = await prisma.rentalAsset.findMany({
      where: { tenantId, unitId: unit.id, active: true },
      select: { id: true, name: true },
      orderBy: { createdAt: "asc" },
    });
    const asset = assets.find((a) => a.name.includes(wantAsset)) ?? (wantAsset ? undefined : assets[0]);
    if (!asset) {
      const list = assets.map((a) => a.name).join(", ") || "ยังไม่มีของให้เช่า";
      throw new Error(`ไม่พบของให้เช่า "${wantAsset}" — ที่มี: ${list}`);
    }
    const start = new Date(String(p.startDate ?? ""));
    const end = new Date(String(p.endDate ?? ""));
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
      throw new Error("วันที่เช่า/คืนไม่ถูกต้อง (รูปแบบ YYYY-MM-DD)");
    }
    const customerName = String(p.customerName ?? "").trim();
    // จองซ้อนช่วงเดียวกัน service โยนเอง — ปล่อยให้ propagate เป็น FAILED ไทย
    const res = await rentalSvc.createBooking(
      { tenantId, unitId: unit.id },
      {
        assetId: asset.id,
        customerName: customerName || "ลูกค้า",
        customerPhone: String(p.customerPhone ?? "").trim(),
        startDate: start,
        endDate: end,
      },
    );
    const baht = (res.quoteSatang / 100).toLocaleString("th-TH");
    return `จองเช่า "${asset.name}" ให้ ${maskName(customerName || "ลูกค้า")} ${res.days} วัน (ประเมิน ${baht} บาท) เรียบร้อยแล้ว`;
  }

  if (kind === "approval_decide") {
    if (!m) throw new Error("ต้องมีสิทธิ์ผู้ใช้เพื่ออนุมัติคำขอ");
    // HF-HR-0 ▸ รอบ 5 (R5.5): ผู้ตัดสิน = ผู้กดยืนยันที่ระบบรู้ตัว (userId จากทางยืนยัน · ผู้เรียกบางรายใส่ไว้ใน m) — ไม่รู้ตัว (เช่นแผนงานอัตโนมัติ)
    //   ⇒ ปฏิเสธไทยก่อนค้น/เขียน (เดิม cast m ทั้งที่ MembershipCtx ไม่มี userId ⇒ Prisma error ดิบพร้อม path/รหัสร้าน/รหัสคำขอหลุดถึงผู้ใช้)
    const mUser = (m as { userId?: unknown }).userId;
    const uid = userId || (typeof mUser === "string" && mUser.trim() ? mUser : null);
    if (!uid) throw new Error("ทำรายการนี้ไม่ได้ เพราะระบบไม่ทราบว่าใครเป็นผู้กดยืนยัน — กรุณาตัดสินคำขอในหน้า “อนุมัติ”");
    // ◂ HF-HR-0
    const p = payload as ApprovalDecidePayload;
    const decision = p.decision === "REJECTED" ? "REJECTED" : "APPROVED";
    let requestId = String(p.requestId ?? "").trim();
    let expectedStep: number | undefined = typeof p.expectedStep === "number" && Number.isInteger(p.expectedStep) ? p.expectedStep : undefined; // HR LEAVE-3 ▸ R2 ◂
    if (!requestId) {
      // ค้นจาก summary → เทียบ entityType/entityId ใน PENDING (ไม่มี field summary ในตาราง)
      const summary = String(p.requestSummary ?? "").trim();
      // POS P5.2 ▸ fix A (F1): ค้นเฉพาะคำขอที่ "คนกดยืนยัน" ตัดสินได้ (listPending · สาขาของคำขอ) — ข้อความ "มีหลายคำขอ" ไม่เปิดคำขอของสาขาอื่น ◂
      const pending = (await approvalSvc.listPending({ tenantId }, { ...m, userId: uid })).filter((r) => p.notHr !== true || !isHrApprovalEntity(r.entityType)); // HRAPI-INT-2B ◂
      const matched = summary
        ? pending.filter((r) => r.entityType.includes(summary) || r.entityId.includes(summary))
        : pending;
      if (matched.length === 0) throw new Error("ไม่พบคำขอที่รออนุมัติตามที่ระบุ");
      if (matched.length > 1) {
        const list = matched.map((r) => `${r.entityType}/${r.entityId}`).join(", ");
        throw new Error(`มีหลายคำขอที่ตรง กรุณาระบุให้ชัด — ${list}`);
      }
      requestId = matched[0].id;
      expectedStep = matched[0].currentStepOrder; // HR LEAVE-3 ▸ R2: ขั้นที่เพิ่งค้นเจอ ◂
    }
    // HRAPI-INT-2B ▸ เสนอโดยแอปภายนอกที่คนไม่ได้อนุญาตเรื่องงานบุคคล = ไม่ตัดสินคำขอของงานบุคคลแทน ◂
    if (p.notHr === true) {
      const req = await prisma.approvalRequest.findFirst({ where: { id: requestId, tenantId }, select: { entityType: true } });
      if (req && isHrApprovalEntity(req.entityType)) throw new Error("คำขอนี้เป็นงานบุคคล ซึ่งแอปที่เสนอไม่ได้รับอนุญาตให้ใช้ — ตัดสินได้ที่หน้า “อนุมัติ” ในแอปเลขา");
    }
    // decide ตรวจสิทธิ์ตาม step ด้วย (m ต้องมี userId ตอน runtime — คนกดยืนยันจริง)
    const res = await approvalSvc.decide(
      { ...m, userId: uid },
      { tenantId },
      requestId,
      { decision, note: p.note ? String(p.note).trim() : null, ...(expectedStep === undefined ? {} : { expectedStep }) }, // HR LEAVE-3 ▸ R2 ◂
    );
    if (!res.ok) throw new Error(res.reason ?? "ตัดสินคำขอไม่สำเร็จ — คำขออาจถูกปิดไปแล้วหรือคุณไม่มีสิทธิ์ในขั้นนี้"); // HF-HR-0 ▸ R5.1: เหตุผลเฉพาะก่อน ◂
    if (res.status === "APPROVED") return "อนุมัติคำขอเรียบร้อยแล้ว";
    if (res.status === "REJECTED") return "ปฏิเสธคำขอเรียบร้อยแล้ว";
    return "บันทึกการพิจารณาแล้ว — รอผู้อนุมัติขั้นถัดไป";
  }

  if (kind === "inventory_consume") {
    const p = payload as InventoryConsumePayload;
    const system = await resolveSystem(tenantId, "INVENTORY");
    if (!system) throw new Error("ยังไม่ได้เปิดระบบสินค้า/บริการ");
    const sku = String(p.sku ?? "").trim();
    // resolve item จาก sku (อ่านในขอบเขตระบบเดิม — ตัดจริงผ่าน invSvc.consume)
    const item = await tenantDb({ tenantId, systemId: system.id }).invItem.findFirst({ where: { sku } });
    if (!item) throw new Error(`ไม่พบสินค้ารหัส ${sku} ในคลัง`);
    const qty = Math.round(Number(p.qty));
    if (!Number.isFinite(qty) || qty <= 0) throw new Error("จำนวนที่ตัดออกต้องมากกว่า 0");
    await invSvc.consume(
      { tenantId, systemId: system.id },
      {
        itemId: item.id,
        qty,
        idempotencyKey: `ai-${proposalId}`, // execute ซ้ำ = กันโดยธรรมชาติ
        sourceModule: "AI",
        refType: "AiProposal",
        refId: proposalId,
        note: p.note ? String(p.note).trim() : `ตัดออกโดย${aiDoerTh()}`,
      },
    );
    return `ตัดสินค้า "${item.name}" ออก ${qty} ${item.unitLabel} เรียบร้อยแล้ว`;
  }

  if (kind === "reward_redeem") {
    if (!userId && m?.role !== "OWNER") throw new Error("ต้องรู้ตัวผู้กดยืนยันก่อนจึงจะแลกรางวัลได้");
    const { ctx, actor, reward, customer, unitId, shownPoints } = await redeemTarget(tenantId, m, payload, userId); // ตรวจซ้ำด้วยตัวเดียวกับด่านก่อนจองใบ
    const key = `ai-${proposalId}`; // execute ซ้ำ = redeemV2 คืนใบแลกเดิม ไม่ตัดแต้มอีก
    const mine = (r: { customerId: string; rewardId: string }) => r.customerId === customer.id && r.rewardId === reward.id;
    const taken = await redemptionByKey(tenantId, key);
    if (taken && !mine(taken)) throw new Error("มีใบแลกอื่นใช้รหัสของใบนี้อยู่แล้ว จึงยังไม่ได้แลก — ให้สั่งใหม่");
    const { redeemV2 } = await import("@/lib/modules/reward");
    await rewardTarget(tenantId, ctx.systemId, payload); // redeemV2 ไม่รับ "ยอดที่คาดไว้" ⇒ อ่านราคา/ชื่อซ้ำชิดกับการเรียกที่สุด ให้เหลือช่องแข่งน้อยที่สุด
    try {
      await redeemV2(ctx, actor, { rewardId: reward.id, customerId: customer.id, unitId, idempotencyKey: key });
    } catch (e) {
      if (ownWords(e)) throw e; // ระบบรางวัลปฏิเสธเอง = ธุรกรรมย้อนทั้งก้อน ไม่มีใบแลก
      // การเชื่อมต่อขาด ฯลฯ: แต้มอาจตัดไปแล้ว — ตัดสินจากใบแลกจริงข้างล่าง
    }
    // ผลมาจากใบแลกจริงเสมอ: คีย์ที่ถูกใช้ไปก่อน redeemV2 คืนใบเดิมโดยไม่เทียบคน/รางวัล · ไม่เจอ/ไม่ใช่ของเรา = สรุปไม่ได้ (ฐานอาจกำลัง COMMIT)
    const res = await findLanded(() => redemptionByKey(tenantId, key));
    if (!res || !mine(res)) throw new Error(UNKNOWN_RESULT_NOTE);
    const who = maskName(customer.name ?? customer.memberCode);
    if (res.pointsCost !== shownPoints || res.stampsCost) {
      // ร้านแก้ราคาในช่องที่เหลือ = ตัดราคาใหม่ไปแล้ว ต้องบอกตรง ๆ พร้อมทางคืน
      const actual = `ตัดจริง ${res.pointsCost} แต้ม${res.stampsCost ? `และตรา ${res.stampsCost} ดวง` : ""} (การ์ดแสดง ${shownPoints} แต้ม)`;
      if (out) out.actual = actual;
      await logOps("WARN", "ai", "แลกรางวัลจากข้อเสนอ: ยอดที่ตัดจริงต่างจากการ์ด", { tenantId, detail: `${proposalId} ${actual}` }).catch(() => {});
      return changedNote(
        `${actual} เพราะร้านเปลี่ยนราคาพอดีระหว่างทำรายการ ถ้าไม่ต้องการ ยกเลิกใบแลกได้ก่อนส่งมอบของ โดยผู้มีสิทธิ์ส่งมอบของรางวัล ที่หน้าสมาชิก › รางวัล แล้วระบบคืนให้`,
        `แลกรางวัล "${reward.name}" ให้ ${who} — โค้ดรับของ ${res.code}`,
      );
    }
    return `แลกรางวัล "${reward.name}" ให้ ${who} เรียบร้อยแล้ว — โค้ดรับของ ${res.code}`;
  }

  if (kind === "point_adjust") {
    const p = payload as PointAdjustPayload;
    const system = await resolveSystem(tenantId, "POINT");
    if (!system) throw new Error("ยังไม่ได้เปิดระบบแต้ม");
    const delta = Math.round(Number(p.delta));
    if (!Number.isInteger(delta) || delta === 0) throw new Error("จำนวนแต้มต้องเป็นจำนวนเต็มที่ไม่เท่ากับ 0");
    const customer = await memberTarget(tenantId, kind, system.id, payload); // AIGAP2 ▸ customerId ที่ตรึงตอนเสนอ ◂
    if (!m) throw new Error("ต้องรู้สิทธิ์ของผู้กดยืนยันก่อนจึงจะปรับแต้มได้");
    if (!userId && m.role !== "OWNER") throw new Error("ต้องรู้ตัวผู้กดยืนยันก่อนจึงจะปรับแต้มได้");
    // AIGAP2 ▸ มติเจ้าของ 31 ธ.ค.: ผ่านเพดาน/สายอนุมัติเดียวกับหน้าเว็บ (เดิมเรียก adjustPoints ตรง = ข้ามทั้งสองอย่าง) · ผู้ขอ = คนกดยืนยัน ·
    //   กันหักเกิน/เบิ้ลด้วย idempotencyKey ของใบ (คำขออนุมัติใช้คีย์เดียวกัน — อนุมัติแล้วยิงซ้ำก็ลงครั้งเดียว) ◂
    const res = await adjustWithApproval({ tenantId, systemId: system.id, actorUserId: userId ?? null }, toMemberActor(userId ?? "", m), {
      customerId: customer.id,
      delta,
      reason: String(p.reason ?? "").trim() || NO_POINT_REASON,
      idempotencyKey: `ai-${proposalId}`,
    });
    const who = maskName(customer.name ?? customer.memberCode);
    const verb = delta > 0 ? `แจก ${delta} แต้มให้` : `หัก ${Math.abs(delta)} แต้มจาก`;
    if ("pending" in res) {
      if (out) out.awaitingApproval = true;
      return `ส่งคำขอ${verb} ${who} เข้าสายอนุมัติแล้ว — ยังไม่ได้ปรับแต้ม รอผู้มีอำนาจอนุมัติ (เกินเพดานที่ปรับเองได้) · ดูผลที่หน้า “อนุมัติ” ใบนี้ไม่เปลี่ยนตามผลอนุมัติ`;
    }
    return `${verb} ${who} เรียบร้อยแล้ว — แต้มคงเหลือ ${res.balance} แต้ม`;
  }

  if (kind === "ticket_mark_paid") {
    const p = payload as TicketMarkPaidPayload;
    // หา TicketOrder ที่ยังรอชำระในสาขาที่คนกดทำได้ · ตรงหลายใบ = ปฏิเสธ (AIGAP2)
    const order = await confirmerRow(tenantId, m, kind, payload);
    // markPaid: PENDING→PAID + post เส้นเงินถ้าผูก POS (idempotent — PAID แล้วไม่ post ซ้ำ)
    await ticketSvc.markPaid({ tenantId, unitId: order.unitId }, order.id, p.payType ? { payType: p.payType } : {});
    const baht = (order.totalSatang / 100).toLocaleString("th-TH");
    return `รับชำระออเดอร์ตั๋ว ${order.orderNo} (${order.event.name}) ${baht} บาท เรียบร้อยแล้ว`;
  }

  if (kind === "restaurant_close_bill") {
    const p = payload as RestaurantCloseBillPayload;
    const unit = await confirmerUnit(tenantId, m, kind, payload); // AIGAP2 ◂
    const { table, session, itemIds } = await tableTarget(tenantId, unit.id, payload); // AIGAP2 ▸ สาขาผูก POS = ปฏิเสธ (POS_LINKED) · โต๊ะ + รอบบิล + ยอดที่ตรึงตอนเสนอ ◂
    // conservative: ปิดด้วยวิธีที่ระบุ (ค่าเริ่มต้นเงินสด) ยอดตามบิลทั้งหมดที่ค้าง · checkout กันเบิ้ลด้วย idempotencyKey ในตัว
    let payMethod: "CASH" | "TRANSFER" | "PROMPTPAY" = "CASH";
    if (p.payMethod === "TRANSFER") payMethod = "TRANSFER";
    else if (p.payMethod === "PROMPTPAY") payMethod = "PROMPTPAY";
    // POS P2.5 ▸ fix2 มติ 1 (F1 = hunter N2): โต๊ะที่แยกบิลอยู่ใน POS (แผน OPEN) ปิดบิลทั้งโต๊ะไม่ได้ — ตัวกันเดียวกับหน้าเดิม (กันเก็บเงินซ้ำกับใบที่จ่ายแล้ว) ◂
    const splitGuard = await (await import("@/lib/modules/pos/table-split")).legacyCheckoutSplitGuard({ tenantId, unitId: unit.id, sessionId: session.id });
    if (!splitGuard.ok) throw new Error(splitGuard.reason);
    const res = await restaurantSvc.checkout({ tenantId, unitId: unit.id, sessionId: session.id, payMethod, itemIds }); // AIGAP2 ▸ เฉพาะรายการที่ตรวจยอดแล้ว (สั่งเพิ่มเสี้ยววินาทีสุดท้าย = ค้างในโต๊ะ ไม่ถูกเก็บเกินการ์ด) ◂
    if (!res.ok) throw new Error(res.reason);
    const baht = (res.totalSatang / 100).toLocaleString("th-TH");
    const payLabel = payMethod === "TRANSFER" ? "โอน" : payMethod === "PROMPTPAY" ? "พร้อมเพย์" : "เงินสด";
    return `ปิดบิลโต๊ะ "${table.name}" ${baht} บาท (${payLabel})${res.sessionClosed ? " และปิดโต๊ะเรียบร้อยแล้ว" : " — ยังมีรายการค้างในโต๊ะ"}`;
  }

  if (kind === "ai_schedule_task") {
    const p = payload as AiScheduleTaskPayload;
    // createTask ตรวจ instruction ว่าง / hour นอกช่วง / เกินเพดาน 10 เอง → โยน error ไทย (→ FAILED)
    // S1.9 (R-K5) ▸ รู้ตัวคนกด = งานของคนตั้ง (ownerUserId · รันด้วยสิทธิ์ของเขา · ห้องใหม่ต่อรอบ) · ไม่รู้ = ทางเดิม ◂
    const frequency = typeof p.frequency === "string" && p.frequency.trim() ? (p.frequency.trim().toUpperCase() as scheduledSvc.Frequency) : undefined;
    const days = Array.isArray(p.days) ? p.days.map((x) => Number(x)) : undefined;
    await scheduledSvc.createTask(
      { tenantId },
      {
        instruction: String(p.instruction ?? "").trim(),
        hourBkk: Math.round(Number(p.hourBkk)),
        ownerUserId: userId ?? undefined,
        ...(frequency ? { frequency } : {}),
        ...(days ? { days } : {}),
      },
    );
    const hh = String(Math.round(Number(p.hourBkk))).padStart(2, "0");
    if (!userId) return `ตั้งงานประจำให้ผู้ช่วยทำทุกวันเวลา ${hh}:00 น. เรียบร้อยแล้ว — ผลจะส่งเป็นการแจ้งเตือนให้อ่าน`;
    return `ตั้งงานประจำให้เลขาทำ${scheduledSvc.describeFrequency(frequency ?? "DAILY", days)} เวลา ${hh}:00 น. เรียบร้อยแล้ว — ทุกรอบจะเปิดห้องงานใหม่และแจ้งเตือนให้อ่าน`;
  }

  // SEC S1.12 ▸ ส่งถึงลูกค้า (R-K15) · คืนมัดจำนัดหมาย (R-K16) ◂
  if (kind === "chat.send") return dispatchChatSend(tenantId, proposalId, payload, m, userId, out);
  if (kind === "booking_refund_deposit") return dispatchBookingRefundDeposit(tenantId, payload, userId, out);
  // SEC S3a.1-S2 ▸ R-Z22: ลบความจำด้วยสิทธิ์ของผู้อนุมัติ (forgetMemory ตรวจว่าเขาลบแถวนั้นได้) ◂
  if (kind === "memory.forget") return (await import("./secretary/memory-proposals")).dispatchMemoryForget(tenantId, payload, m, userId);
  // SEC S3a.1-S2 ▸ R-Z34: เปิดเคสแจ้งทีมงานหลังคนอนุมัติ (ผู้เปิด = ผู้อนุมัติ · ห้องเดิมของข้อเสนอ) ◂
  if (kind === "support.open") return (await import("./secretary/memory-proposals")).dispatchSupportOpen(tenantId, proposalId, payload, userId);

  if (kind === "automation_create_rule") {
    const p = payload as AutomationCreateRulePayload;
    const name = String(p.name ?? "").trim();
    if (!name) throw new Error("ต้องระบุชื่อกฎ");
    const event = String(p.event ?? "").trim();
    // ตรวจ event กับ catalog จริงอีกครั้งฝั่ง execute (กัน payload เพี้ยน) — ไม่รู้จัก → FAILED ไทย
    if (!AUTOMATION_EVENTS.some((e) => e.value === event)) {
      throw new Error(`ไม่รู้จักเหตุการณ์ "${event}"`);
    }
    const minAmountSatang =
      Number.isFinite(Number(p.minAmountSatang)) && Number(p.minAmountSatang) >= 0
        ? Math.round(Number(p.minAmountSatang))
        : null;
    const notifyTitle = String(p.notifyTitle ?? "").trim();
    // v1: action = NOTIFY เท่านั้น · enabled = true (default schema) · เรียก service เดิมของ automation
    await automationSvc.createRule(
      { tenantId },
      {
        name,
        event,
        minAmountSatang,
        actionType: "NOTIFY",
        actionConfig: notifyTitle ? { title: notifyTitle } : {},
      },
    );
    const baht = minAmountSatang != null ? ` ยอด ≥ ${(minAmountSatang / 100).toLocaleString("th-TH")} บาท` : "";
    return `ตั้งกฎแจ้งเตือน "${name}" เมื่อ${eventLabel(event)}${baht} เรียบร้อยแล้ว — จะแจ้งในศูนย์แจ้งเตือนของแอป`;
  }

  throw new Error("ไม่รู้จักประเภทข้อเสนอนี้");
}

// ── SEC S1.12 ▸ chat.send — ข้อความถึงลูกค้าที่คนอนุมัติแล้ว ส่งผ่าน `sendReply` ของโมดูลแชท (ทางเดียวกับทีมพิมพ์ตอบ) ──
// กติกา (R-K15 · แบบ §5 PDPA · §10 จุดเชื่อม 2):
//   ผู้ส่ง = คนกดอนุมัติ (ไม่ใช่ผู้สั่ง) · ป้ายผู้ส่งที่ลูกค้าเห็น = "เลขา (ผู้ช่วย AI)" (เดิม "Shark" · 17 พ.ย.) ทับนามแฝงของร้าน (ลูกค้าต้องรู้ว่า AI เขียน)
//     H1-R1 ▸ สวิตช์ AI ของเราเองปิด: ไม่มีป้าย/ลายเซ็น/meta `ai_*` — ส่งเหมือนพนักงานตอบเอง (senderUserId = คนอนุมัติ · ชื่อที่ลูกค้าเห็น = นามแฝงของร้าน) ◂
//   เฉพาะผู้ติดต่อที่ผูกสมาชิก/CRM แล้ว (`ChatContact.customerId`) · ห้องต้องยังไม่ปิด · หน้าต่างตอบของช่องทาง (FB/IG/WA) ต้องยังเปิด
//   ข้อความ ≤ 1,000 ตัวอักษร · ไม่มีไฟล์แนบในรุ่นแรก · `clientMessageId` = id ข้อเสนอ ⇒ ส่งซ้ำ = ไม่ส่งซ้ำ (unique ของแชท)
//   ป้าย meta คีย์แบน `ai_roomId` `ai_proposalId` `ai_approvedBy` — S1.21 อ่านไปทำป้าย "ส่งโดย Shark · อนุมัติโดย X"
//   ข้อความที่ส่งแล้วย้อนไม่ได้ (ไม่อยู่ในรายการย้อนของ S1.8)
export { CHAT_SEND_SENDER_NAME, CHAT_SEND_MAX_CHARS, CHAT_SEND_SIGNATURE, CHAT_SEND_BODY_MAX, chatSendClientMessageId } from "./secretary/chat-send";

/** R-S1.12e (K-6): ผู้อนุมัติเห็นห้องนี้ตามสาขาไหม — null = ผ่าน (ห้องไม่พบ/ข้อมูลอื่นผิด ให้ dispatch ตัดสินเป็น FAILED ตามเดิม) */
async function chatSendUnitGate(tenantId: string, m: MembershipCtx, payload: Record<string, unknown>): Promise<string | null> {
  if (m.role === "OWNER") return null;
  const conversationId = typeof payload.conversationId === "string" ? payload.conversationId.trim() : "";
  if (!conversationId) return null;
  const conv = await prisma.chatConversation.findFirst({ where: { id: conversationId, tenantId }, select: { unitId: true } });
  if (!conv) return null;
  const { canAccessConvUnit } = await import("@/lib/modules/chat/service");
  return canAccessConvUnit(m.unitAccess, conv.unitId) ? null : "คุณไม่มีสิทธิ์ตอบแชทลูกค้าของสาขานี้ — ให้ผู้มีสิทธิ์ของสาขานั้นเป็นผู้กดอนุมัติ";
}

async function dispatchChatSend(
  tenantId: string,
  proposalId: string,
  payload: Record<string, unknown>,
  m: MembershipCtx | undefined,
  userId: string | null | undefined,
  out?: DispatchOut,
): Promise<string> {
  if (!m || !userId) throw new Error("ต้องรู้ตัวผู้กดอนุมัติก่อนจึงจะส่งข้อความถึงลูกค้าได้ — เปิดข้อเสนอจากแอปแล้วกดอนุมัติอีกครั้ง");
  const ownAi = ownAiEnabled(); // H1-R1 ▸ ปิด = ส่งในนามร้านโดยคนที่อนุมัติ เหมือนพนักงานตอบเอง (ไม่มีชื่อ/ลายเซ็น/ป้ายของเลขา) ◂
  const again = ownAi ? "สั่งเลขาใหม่อีกครั้ง" : "เสนอรายการใหม่อีกครั้ง";
  const conversationId = typeof payload.conversationId === "string" ? payload.conversationId.trim() : "";
  const body = typeof payload.body === "string" ? payload.body.trim() : "";
  if (!conversationId) throw new Error(`ข้อเสนอนี้ไม่ได้ระบุห้องแชทลูกค้า — ${again}`);
  if (!body) throw new Error(ownAi ? "ข้อความถึงลูกค้าว่างอยู่ — สั่งเลขาเขียนข้อความใหม่" : `ข้อความถึงลูกค้าว่างอยู่ — ${again}`);
  if (body.length > chatSendBodyMax()) throw new Error(`ข้อความถึงลูกค้ายาวเกิน ${chatSendBodyMax().toLocaleString("th-TH")} ตัวอักษร — ${ownAi ? "ให้เลขาย่อข้อความแล้วเสนอใหม่" : "ย่อข้อความแล้วเสนอใหม่"}`);
  const conv = await prisma.chatConversation.findFirst({
    where: { id: conversationId, tenantId },
    select: { id: true, systemId: true, contactId: true, channel: true, status: true, replyWindowExpiresAt: true, contact: { select: { customerId: true, displayName: true } } },
  });
  if (!conv || (typeof payload.systemId === "string" && payload.systemId !== "" && payload.systemId !== conv.systemId)) {
    throw new Error("ไม่พบห้องแชทลูกค้านี้ (อาจถูกลบไปแล้ว)");
  }
  if (typeof payload.contactId === "string" && payload.contactId !== "" && payload.contactId !== conv.contactId) {
    throw new Error(`ลูกค้าในข้อเสนอไม่ตรงกับห้องแชท — ${again}`);
  }
  if (!conv.contact.customerId) throw new Error("ส่งได้เฉพาะลูกค้าที่ผูกกับสมาชิก/CRM แล้ว — ผูกลูกค้ารายนี้ในห้องแชทก่อน แล้วค่อยสั่งใหม่");
  if (conv.status === "RESOLVED") throw new Error("ห้องแชทนี้ปิดไปแล้ว จึงยังส่งข้อความไม่ได้ — เปิดห้องใหม่จากหน้าแชทลูกค้าก่อน");
  if (conv.replyWindowExpiresAt && conv.replyWindowExpiresAt.getTime() <= Date.now()) {
    throw new Error("หน้าต่างตอบของช่องทางนี้ปิดแล้ว — รอลูกค้าทักเข้ามาใหม่ก่อนจึงจะส่งได้");
  }
  // ห้องเลขาที่ข้อเสนอเกิด (ถ้ามี) — ห้องเดิม/แผนงาน = ไม่มีคีย์ ai_roomId
  const prop = await tenantDb({ tenantId }).aiProposal.findFirst({ where: { id: proposalId }, select: { conversationId: true } });
  const room = prop ? await tenantDb({ tenantId }).aiRoom.findFirst({ where: { conversationId: prop.conversationId }, select: { id: true } }) : null;
  // SEC S3a.1-R2 ▸ R-Z45 (F6): ใบเสนอราคาที่ไม่ได้ระบุเอกสาร ⇒ ใบที่อนุมัติแล้วล่าสุดของบทสนทนาเดียวกัน ◂
  // SEC S3a.5 ▸ kind=quote ทุกครั้ง: ใบ DRAFT ⇒ ออกเอกสารด้วยสิทธิ์ผู้กด · ต่อท้าย "เลขที่ · ยอด · ดูใบ: <origin>/doc/<token>" (ลิงก์สาธารณะของใบเสนอราคา) ◂
  const quote = payload.kind === "quote" && prop ? await quoteLineForSend(tenantId, proposalId, m, userId, prop.conversationId, payload) : null;
  const docLine = quote?.line ?? "";
  const chatSvc = await import("@/lib/modules/chat/service");
  const res = await chatSvc.sendReply({
    tenantId,
    systemId: conv.systemId,
    conversationId: conv.id,
    senderUserId: userId,
    ...(ownAi ? { senderName: CHAT_SEND_SENDER_NAME } : {}),
    body: `${body}${docLine}${chatSendSignature()}`, // R-S1.12c ◂
    unitAccess: m.role === "OWNER" ? ["*"] : m.unitAccess,
    // H1-R1 ▸ ปิด: คีย์คนละชุดกับ `ai_*` (จอทีมอ่าน `ai_proposalId` เป็น "ส่งโดยเลขา") — ยังตามรอยถึงข้อเสนอและคนอนุมัติได้ ◂
    meta: ownAi ? { ...(room ? { ai_roomId: room.id } : {}), ai_proposalId: proposalId, ai_approvedBy: userId } : { ext_proposalId: proposalId, ext_approvedBy: userId },
    clientMessageId: chatSendClientMessageId(proposalId), // R-S1.12e ◂
  });
  if (!res.ok) {
    // SEC S3a.5 R-Z62 ▸ ออกใบไปแล้วในการอนุมัตินี้แต่ส่งข้อความล้ม ⇒ บอกให้ชัดว่าใบถูกออกแล้ว (ข้อเสนอใหม่จะไม่ออกซ้ำ) ◂
    const why = res.reason ? `: ${res.reason}` : "";
    throw new Error(quote?.issuedNo ? `ออกใบ ${quote.issuedNo} แล้ว แต่ส่งข้อความถึงลูกค้าไม่สำเร็จ${why} — ${ownAi ? "สั่งเลขาส่งใหม่ได้" : "เสนอส่งใหม่ได้"} (ใบจะไม่ถูกออกซ้ำ)` : `ส่งข้อความถึงลูกค้าไม่สำเร็จ${why}`);
  }
  // SEC S1.8 (R-S1.8a) ▸ log ชี้แถวข้อความที่ส่งจริง (ซ้ำ = แถวเดิม) · ไม่อยู่ใน UNDOABLE_KINDS ⇒ undoableUntil null ◂
  if (out && res.messageId) out.entity = { type: "chat.message", id: res.messageId };
  const { channelSentenceLabel } = await import("@/lib/modules/chat/channel-icon");
  const who = maskName(conv.contact.displayName?.trim() || "ลูกค้า");
  if (res.duplicate) return `ข้อความนี้ส่งถึง ${who} ไปแล้ว — ไม่ส่งซ้ำ`;
  return `ส่งถึง ${who} ทาง ${channelSentenceLabel(conv.channel)} แล้ว${ownAi ? ' (ลงชื่อ "เลขา (ผู้ช่วย AI)")' : ""}`;
}

/** SEC S3a.1-R2 ▸ R-Z45: documentId ที่ข้อเสนอ chat.send อ้าง (`refs.documentId`) — ไม่มี = null */
function docIdOf(payload: Record<string, unknown>): string | null {
  const refs = payload.refs && typeof payload.refs === "object" && !Array.isArray(payload.refs) ? (payload.refs as Record<string, unknown>) : {};
  return typeof refs.documentId === "string" && refs.documentId.trim() ? refs.documentId.trim() : null;
}

export const NO_APPROVED_DOC_NOTE = "ยังไม่มีใบที่อนุมัติแล้วในห้องนี้ — อนุมัติใบเสนอราคาก่อน แล้วค่อยอนุมัติข้อความนี้";

type QuoteDoc = { id: string; systemId: string; docNo: string | null; docType: string; status: string; grandTotal: number; buyer: string };

/** ชื่อผู้ซื้อของใบ (สำเนาตอนออก → ผู้ติดต่อ) — ปิดเบอร์/อีเมลที่อยู่ในชื่อ (แบบชื่อลูกค้าใน summary · R-S1.12a) */
function buyerOf(doc: { contactSnapshot: unknown; contact: { name: string } | null }): string {
  const snap = doc.contactSnapshot && typeof doc.contactSnapshot === "object" ? (doc.contactSnapshot as Record<string, unknown>) : null;
  const name = (typeof snap?.name === "string" && snap.name.trim()) || doc.contact?.name?.trim() || "ลูกค้า";
  return maskName(name);
}

/** ใบ `account.document` ที่บันทึกการกระทำของบทสนทนานี้อ้างถึง (ข้อเสนอของบทสนทนานี้เท่านั้น) — R-Z62 M2 */
async function docLoggedInConversation(tenantId: string, conversationId: string, docId: string): Promise<boolean> {
  const db = tenantDb({ tenantId });
  const props = await db.aiProposal.findMany({ where: { conversationId }, select: { id: true }, take: 500 });
  if (props.length === 0) return false;
  return !!(await db.aiActionLog.findFirst({ where: { entityType: "account.document", entityId: docId, proposalId: { in: props.map((x) => x.id) } }, select: { id: true } }));
}

export const QUOTE_NOT_IN_ROOM_NOTE = "เอกสารที่อ้างไม่ได้สร้างในงานนี้ — ส่งให้ลูกค้าได้เฉพาะใบเสนอราคาที่สร้างในห้องเดียวกัน";
export const QUOTE_WRONG_TYPE_NOTE = "ข้อความแบบส่งใบเสนอราคาแนบได้เฉพาะใบเสนอราคา — เอกสารนี้เป็นเอกสารชนิดอื่น จึงไม่ส่งและไม่ออกเอกสารให้";

/**
 * SEC S3a.1-R2 ▸ R-Z45 + S3a.5 + R-Z62: ใบที่ข้อความ chat.send kind=quote อ้าง
 *   `refs.documentId` ⇒ ต้องมีบันทึก `account.document` ของบทสนทนาเดียวกัน (M2) · ไม่ระบุ ⇒ ใบ `account.documents.create` ล่าสุดที่ EXECUTED ในบทสนทนา ·
 *   ต้องเป็น QUOTATION เท่านั้น (M1) · ไม่ผ่าน ⇒ ChatSendNotReady ไทย (คง PENDING)
 */
async function resolveQuoteDoc(tenantId: string, conversationId: string, payload: Record<string, unknown>): Promise<QuoteDoc> {
  const select = { id: true, systemId: true, docNo: true, docType: true, status: true, grandTotal: true, contactSnapshot: true, contact: { select: { name: true } } } as const;
  const explicit = docIdOf(payload);
  let row;
  if (explicit) {
    if (!(await docLoggedInConversation(tenantId, conversationId, explicit))) throw new ChatSendNotReady(QUOTE_NOT_IN_ROOM_NOTE);
    row = await prisma.accountDocument.findFirst({ where: { id: explicit, tenantId }, select });
    if (!row) throw new ChatSendNotReady(ownAiEnabled() ? "ไม่พบเอกสารที่ข้อความนี้อ้างถึง — สั่งเลขาใหม่อีกครั้ง" : "ไม่พบเอกสารที่ข้อความนี้อ้างถึง — ให้เสนอใหม่อีกครั้ง");
  } else {
    const approved = await tenantDb({ tenantId }).aiProposal.findFirst({
      where: { conversationId, kind: "account.documents.create", status: "EXECUTED" },
      orderBy: [{ executedAt: "desc" }, { createdAt: "desc" }],
      select: { id: true },
    });
    const log = approved ? await tenantDb({ tenantId }).aiActionLog.findFirst({ where: { proposalId: approved.id, entityType: "account.document" }, select: { entityId: true } }) : null;
    row = log?.entityId ? await prisma.accountDocument.findFirst({ where: { id: log.entityId, tenantId }, select }) : null;
    if (!row) throw new ChatSendNotReady(NO_APPROVED_DOC_NOTE);
  }
  if (row.docType !== "QUOTATION") throw new ChatSendNotReady(QUOTE_WRONG_TYPE_NOTE);
  return { id: row.id, systemId: row.systemId, docNo: row.docNo, docType: row.docType, status: row.status, grandTotal: row.grandTotal, buyer: buyerOf(row) };
}

/**
 * SEC S3a.5 ▸ R-Z62: บรรทัด "แนบใบเสนอราคา …" ใน summary ของข้อเสนอ chat.send kind=quote (ตอนเสนอ · ให้ผู้อนุมัติเห็นว่าจะแนบใบไหนของใคร)
 *   ระบุ documentId ⇒ ตรวจแบบเดียวกับตอนอนุมัติ (ไม่ผ่าน ⇒ ok:false ให้เครื่องมือตอบ error) ·
 *   ไม่ระบุ ⇒ ข้อเสนอสร้างเอกสารล่าสุดของบทสนทนา (EXECUTED ⇒ ใบจริง · PENDING ⇒ ร่างที่รออนุมัติ + ชื่อผู้ติดต่อ) · ไม่มี ⇒ บอกว่ายังไม่มีใบ
 */
export async function quoteAttachmentSummary(tenantId: string, conversationId: string, documentId: string | null): Promise<{ ok: true; line: string } | { ok: false; error: string }> {
  try {
    if (documentId) {
      const doc = await resolveQuoteDoc(tenantId, conversationId, { refs: { documentId } });
      return { ok: true, line: `แนบใบเสนอราคา ${doc.docNo ? `เลขที่ ${doc.docNo}` : "ฉบับร่าง"} ของ ${doc.buyer}` };
    }
    const last = await tenantDb({ tenantId }).aiProposal.findFirst({
      where: { conversationId, kind: "account.documents.create", status: { in: ["PENDING", "EXECUTED"] } },
      orderBy: { createdAt: "desc" },
      select: { status: true, payload: true },
    });
    if (!last) return { ok: true, line: "แนบใบเสนอราคา: ยังไม่มีใบในงานนี้ — อนุมัติข้อความนี้ได้หลังอนุมัติใบเสนอราคาแล้ว" };
    if (last.status === "EXECUTED") {
      const doc = await resolveQuoteDoc(tenantId, conversationId, {});
      return { ok: true, line: `แนบใบเสนอราคา ${doc.docNo ? `เลขที่ ${doc.docNo}` : "ฉบับร่าง"} ของ ${doc.buyer}` };
    }
    const pl = last.payload && typeof last.payload === "object" ? (last.payload as Record<string, unknown>) : {};
    const input = pl.input && typeof pl.input === "object" ? (pl.input as Record<string, unknown>) : {};
    const type = typeof input.type === "string" ? input.type : typeof input.docType === "string" ? input.docType : "";
    if (type && type !== "QUOTATION") return { ok: false, error: QUOTE_WRONG_TYPE_NOTE };
    const contactId = typeof input.contactId === "string" ? input.contactId : "";
    const contact = contactId ? await prisma.accountContact.findFirst({ where: { id: contactId, tenantId }, select: { name: true } }) : null;
    const buyer = contact?.name ? maskName(contact.name) : "ลูกค้า (ยังไม่ระบุผู้ติดต่อ)";
    return { ok: true, line: `แนบใบเสนอราคา ฉบับร่าง (รออนุมัติในงานนี้) ของ ${buyer}` };
  } catch (e) {
    if (e instanceof ChatSendNotReady) return documentId ? { ok: false, error: e.message } : { ok: true, line: `แนบใบเสนอราคา: ${e.message}` };
    throw e;
  }
}

const QUOTE_DEAD_STATUSES = new Set(["CANCELLED", "VOIDED", "REJECTED"]);
export const QUOTE_ISSUE_DENIED_NOTE = "ใบเสนอราคานี้ยังเป็นฉบับร่าง และคุณยังไม่มีสิทธิ์ออกเอกสารบัญชี — ให้ผู้มีสิทธิ์ออกเอกสารเป็นผู้กดอนุมัติข้อความนี้";
export const QUOTE_DEAD_NOTE = "ใบเสนอราคานี้ถูกยกเลิกหรือปฏิเสธแล้ว — ส่งให้ลูกค้าไม่ได้";

/** SEC S3a.5 ▸ ด่านก่อน claim: ใบต้องมี · เป็นใบเสนอราคาของงานนี้ · ไม่ถูกยกเลิก/ปฏิเสธ · ใบ DRAFT ⇒ ผู้กดออกเอกสารได้ (ไม่ผ่าน = throw ChatSendNotReady → คง PENDING) */
async function quoteSendGate(tenantId: string, m: MembershipCtx, userId: string | null, conversationId: string, payload: Record<string, unknown>): Promise<QuoteDoc> {
  const doc = await resolveQuoteDoc(tenantId, conversationId, payload);
  if (QUOTE_DEAD_STATUSES.has(doc.status)) throw new ChatSendNotReady(QUOTE_DEAD_NOTE);
  if (doc.status === "DRAFT" && !approverCanIssueDocument(m, tenantId, doc.systemId, userId)) throw new ChatSendNotReady(QUOTE_ISSUE_DENIED_NOTE);
  return doc;
}

/**
 * ACC T7c ▸ รั้วบัญชีของ "ออกใบเสนอราคาก่อนส่งให้ลูกค้า" (chat.send kind=quote ที่ใบยังเป็นร่าง) — กติกาเดียวกับข้อเสนอ `account.documents.issue`:
 *   1) วงเงินของคนกดตามบทบาทบัญชี (account-fence.assistantLimitFor · ยอดใบ) เกิน = คง PENDING
 *   2) ออกเลขที่ = กลับไม่ได้ ⇒ ชั้นแรกคืน needsSecondConfirm + สรุปไทย (หมวด NUMBERED) · ชั้นสองจึงทำ
 *   null = ผ่าน (ให้ executeProposal ทำต่อ)
 */
async function quoteIssueFence(m: MembershipCtx, tenantId: string, doc: QuoteDoc, userId: string | null, confirm2x: boolean): Promise<{ ok: false; note: string; needsSecondConfirm?: boolean; confirmKind?: ConfirmKind } | null> {
  const { assistantLimitFor, overLimitMessage, IRREVERSIBLE_TEXT, POSTING_OPS, bahtTh } = await import("./account-fence");
  if (POSTING_OPS.has("documents.issue")) {
    const lim = await assistantLimitFor(tenantId, doc.systemId, m, userId);
    if (lim.limitSatang !== null && doc.grandTotal > lim.limitSatang) return { ok: false, note: overLimitMessage("confirmer", doc.grandTotal, lim) };
  }
  if (!confirm2x) {
    const t = IRREVERSIBLE_TEXT.NUMBERED;
    return { ok: false, needsSecondConfirm: true, confirmKind: "send", note: `${t.titleTh}: ใบเสนอราคาฉบับร่างของ ${doc.buyer} ยอด ${bahtTh(doc.grandTotal)} จะได้เลขที่ก่อนส่งให้ลูกค้า — ${t.cannotUndoTh} · กดยืนยันอีกครั้งเพื่อทำจริง` };
  }
  return null;
}

/** SEC S3a.5 ▸ R-Z62 (MINOR): origin ของลิงก์ที่ส่งให้ลูกค้า = โดเมนร้านที่ใช้งานแล้ว (ACTIVE) หรือ origin หลักจาก env — ไม่ใช้ header ของคำขอผู้กด */
async function customerLinkOrigin(tenantId: string): Promise<string> {
  const t = await prisma.tenant.findFirst({ where: { id: tenantId }, select: { customDomain: true, domainStatus: true } });
  if (t?.customDomain && t.domainStatus === "ACTIVE") return `https://${t.customDomain.replace(/\/+$/, "")}`;
  try {
    const { env } = await import("@/lib/env");
    return (env.APP_URL || "https://shark.in.th").replace(/\/+$/, "");
  } catch {
    return "https://shark.in.th";
  }
}

/**
 * SEC S3a.5 ▸ บรรทัดอ้างใบของข้อความถึงลูกค้า (หลัง claim) — ใบ DRAFT ⇒ ออกเอกสาร (op `documents.issue` ด้วยสิทธิ์ผู้กด · ใบที่ออกแล้วไม่แตะ) +
 *   บันทึกการกระทำของเลขา (R-Z62) → ลิงก์ `ensurePublicDocumentLink` ⇒ "\n\nใบเสนอราคา เลขที่ … · ยอด … บาท · ดูใบ: <origin>/doc/<token>"
 *   ร้านปิดลิงก์สาธารณะ (§9.2 publicView) ⇒ ไม่ใส่ลิงก์ (หน้าจะตอบ 404) · `issuedNo` = เลขที่ใบที่ออกในการอนุมัตินี้ (ไว้บอกเมื่อส่งล้ม)
 */
async function quoteLineForSend(tenantId: string, proposalId: string, m: MembershipCtx, userId: string, conversationId: string, payload: Record<string, unknown>): Promise<{ line: string; issuedNo: string | null }> {
  let doc = await resolveQuoteDoc(tenantId, conversationId, payload);
  if (QUOTE_DEAD_STATUSES.has(doc.status)) throw new Error(QUOTE_DEAD_NOTE);
  let issuedNo: string | null = null;
  if (doc.status === "DRAFT") {
    await issueDocumentAsApprover(m, tenantId, doc.systemId, doc.id, proposalId, userId);
    const fresh = await prisma.accountDocument.findFirst({ where: { id: doc.id, tenantId }, select: { docNo: true, status: true, grandTotal: true } });
    if (!fresh?.docNo) throw new Error("ออกใบเสนอราคาไม่สำเร็จ — ลองอนุมัติอีกครั้ง");
    doc = { ...doc, docNo: fresh.docNo, status: fresh.status, grandTotal: fresh.grandTotal };
    issuedNo = fresh.docNo;
    try {
      const { recordAction } = await import("./secretary/actions");
      await recordAction({ tenantId, conversationId, kind: "account.documents.issue", summary: `ออกใบเสนอราคา ${fresh.docNo} ของ ${doc.buyer} (ก่อนส่งให้ลูกค้า)`, approverId: userId, proposalId, entity: { type: "account.document", id: doc.id }, executedAt: new Date() });
    } catch (e) {
      await logOps("WARN", "ai", "บันทึกการกระทำ (ออกใบเสนอราคา) ไม่สำเร็จ", { tenantId, detail: e instanceof Error ? e.message.slice(0, 200) : String(e).slice(0, 200) });
    }
  }
  const no = doc.docNo ? `เลขที่ ${doc.docNo}` : "ฉบับร่าง";
  const baht = (Number(doc.grandTotal ?? 0) / 100).toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const acc = await import("@/lib/modules/account/service");
  const [pub, settings] = await Promise.all([acc.ensurePublicDocumentLink(tenantId, doc.systemId, doc.id), acc.getSettings(tenantId, doc.systemId)]);
  const link = pub.ok && settings.doc.publicView.enabled ? ` · ดูใบ: ${await customerLinkOrigin(tenantId)}/doc/${pub.token}` : "";
  return { line: `\n\nใบเสนอราคา ${no} · ยอด ${baht} บาท${link}`, issuedNo };
}

/** ส่งใบยังไม่ได้เพราะยังไม่มีใบที่อนุมัติ — executeProposal คืนใบเป็น PENDING (ไม่ใช่ FAILED) ให้กดใหม่ได้ */
export class ChatSendNotReady extends Error {}

// ── SEC S1.12 ▸ booking_refund_deposit — คืนมัดจำนัดหมายที่ค้างคืน (เส้นสาธิต 3 · R-K16) ──
//   ทางเดียวกับปุ่ม "คืนมัดจำ" ในคิวมัดจำของร้าน (`refundDepositByShop`: สิทธิ์สดของคนกด + ล็อกแถวนัด + ใบคืนของ POS + audit + event)
//   เงินออก ⇒ classOfKind = money (ต้องอนุมัติเสมอ) · ไม่ใช่ DESTRUCTIVE (ไม่ลบข้อมูล)
async function dispatchBookingRefundDeposit(tenantId: string, payload: Record<string, unknown>, userId: string | null | undefined, out?: DispatchOut): Promise<string> {
  if (!userId) throw new Error("คืนมัดจำผ่านแผนงานอัตโนมัติไม่ได้ — กดอนุมัติข้อเสนอนี้จากแอป");
  const appointmentId = typeof payload.appointmentId === "string" ? payload.appointmentId.trim() : "";
  if (!appointmentId) throw new Error("ต้องระบุนัดหมายที่จะคืนมัดจำ");
  const appt = await prisma.appointment.findFirst({ where: { tenantId, id: appointmentId }, select: { unitId: true } });
  if (!appt) throw new Error("ไม่พบนัดหมายนี้");
  const reason = typeof payload.reason === "string" && payload.reason.trim() ? payload.reason.trim() : (ownAiEnabled() ? "คืนมัดจำตามที่อนุมัติผ่านเลขา" : "คืนมัดจำตามข้อเสนอที่อนุมัติแล้ว");
  const { refundDepositByShop } = await import("@/lib/modules/booking/deposit");
  const r = await refundDepositByShop({ tenantId, actorUserId: userId }, { unitId: appt.unitId, appointmentId, reason });
  if (r.ok === false) throw new Error(r.reason);
  if (out) out.entity = { type: "booking.appointment", id: appointmentId, unitId: appt.unitId }; // SEC S1.8 ◂
  const baht = (r.info.refundedSatang / 100).toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return r.duplicated ? "มัดจำของนัดนี้คืนไปแล้ว — ไม่คืนซ้ำ" : `คืนมัดจำ ${baht} บาทเรียบร้อยแล้ว`;
}

/** AIGAP ก16 ▸ เลือกสาขา/แถวตามสิทธิ์คนกดไม่ได้ — ข้อความไทยพร้อมแสดง (executeProposal คง PENDING) */
export class UnitNotChosen extends Error {
  constructor(
    message: string,
    /** ชื่อสาขาซ้ำกัน — ระบุชื่อให้ตรงกว่านี้ไม่ช่วย */
    readonly sameName = false,
    /** ต่อท้ายเมื่อเป็นใบที่ค้างอยู่ (คนกดแก้ใบไม่ได้ ต้องสั่งใหม่) — ผู้เสนอไม่เห็นส่วนนี้ */
    readonly again = "",
  ) {
    super(message);
  }
}

/** AIGAP2 ▸ kind ที่เลือกสาขาจากชื่อ (`payload.unitName`) → ชนิดกิจการ (ไม่ระบุ = ทุกชนิด) + คำเรียกในข้อความ ◂ */
export const UNIT_KINDS: Readonly<Record<string, { type?: UnitType; label: string }>> = {
  booking_create_appointment: { type: "BOOKING", label: "ร้านรับจองนัด" },
  queue_issue_ticket: { type: "QUEUE", label: "จุดออกบัตรคิว" },
  hotel_create_reservation: { type: "HOTEL", label: "โรงแรม/ที่พัก" },
  school_enroll: { type: "SCHOOL", label: "โรงเรียน/สถาบัน" },
  clinic_create_patient: { type: "CLINIC", label: "คลินิก" },
  rental_create_booking: { type: "RENTAL", label: "จุดให้เช่า" },
  restaurant_close_bill: { type: "RESTAURANT", label: "ร้านอาหาร" },
  pos_create_sale: { label: "จุดขาย" }, // สาขาต้องผูก POS ด้วย — ตรวจต่อที่ assertLegacySaleAllowed
};

/** AIGAP2 ▸ คนกดทำงานนี้ที่สาขานี้ได้ไหม = ด่านของปุ่มเว็บ (requireUnit + assertCan @unit = KIND_ACCESS เติมสาขา · ระบบจองใช้ตัวตัดสินของโมดูล) ◂ */
function canAtUnit(m: MembershipCtx, kind: string, unitId: string): boolean {
  if (kind === "booking_create_appointment") return canBookingAction(m, unitId, "bookForCustomerAction");
  if (kind === "cancel_appointment") return canBookingAction(m, unitId, "setStatusAction", { status: "CANCELLED" });
  if (kind === "booking_refund_deposit") return canBookingAction(m, unitId, "refundDueDepositAction");
  const access = KIND_ACCESS[kind];
  return !!access && evaluate(m, { ...access, unitId });
}

/**
 * AIGAP ก16 ▸ เลือกสาขาจากชื่อ โดยเห็นเฉพาะสาขาที่ `can` ยอม — ใช้ทั้งคนกดยืนยัน (`confirmerUnit`) และผู้เสนอ (tools.ts)
 * - ไม่เดา: ร้านหลายสาขารับเฉพาะชื่อตรงตัว ("สาขา 1" ที่ปิดไปแล้วต้องไม่ลง "สาขา 10") · ไม่ระบุ/คำบางส่วนใช้ได้เมื่อร้านมีสาขาเดียว
 * - สาขาที่ `can` ไม่ยอม: ไม่ถูกเลือก · ไม่มีชื่อในข้อความ · ระบุมาตรง ๆ = ข้อความเดียวกับชื่อที่ไม่มีจริง
 * - `unitId` (เซิร์ฟเวอร์ตรึงไว้ตอนเสนอ) มาก่อนชื่อ: `can` ไม่ยอม/สาขาปิดแล้ว = ไม่พบ — ไม่ถอยไปหาสาขาอื่นที่ชื่อเหมือนกัน · ใบเก่าไม่มีช่องนี้ = เลือกจากชื่อ
 * `total` = จำนวนสาขาที่เปิดอยู่ของชนิดนี้ทั้งร้าน · `sameName` = เลือกไม่ได้เพราะชื่อสาขาซ้ำ ◂
 */
export async function chooseUnit(tenantId: string, kind: string, pick: { unitName?: unknown; unitId?: unknown }, can: (unitId: string) => boolean, again = ""): Promise<{ total: number; unit?: { id: string; name: string }; note: string; sameName?: true }> {
  const { type, label } = UNIT_KINDS[kind]!;
  const all = await prisma.businessUnit.findMany({
    where: { tenantId, status: "ACTIVE", ...(type ? { type } : {}) },
    orderBy: { createdAt: "asc" },
    select: { id: true, name: true },
  });
  const total = all.length;
  const mine = all.filter((u) => can(u.id));
  if (mine.length === 0) return { total, note: `ยังไม่มี${label}ในร้านที่คุณทำรายการนี้ได้` };
  const names = (units: { name: string }[]) => units.map((u) => u.name).join(", ");
  const wanted = String(pick.unitName ?? "").trim();
  if (typeof pick.unitId === "string" && pick.unitId) {
    const pinned = mine.find((u) => u.id === pick.unitId);
    if (!pinned && mine.some((u) => u.name.trim() === wanted)) {
      // ใบนี้เป็นของอีกแห่งที่ชื่อเหมือนกัน (คนกดเข้าไม่ได้ หรือปิดไปแล้ว) — ถ้อยคำกลาง: ไม่บอกว่ามีสาขาที่คนกดมองไม่เห็น
      return { total, sameName: true, note: `ใบนี้ทำกับ${label} "${wanted}" ของคุณไม่ได้ — ให้สั่งใหม่ หรือทำรายการจากหน้าของสาขาโดยตรง` };
    }
    return pinned ? { total, unit: pinned, note: "" } : { total, note: `ไม่พบ${label}${wanted ? ` "${wanted}"` : "ของใบนี้"} — ที่มี: ${names(mine)}${again}` };
  }
  if (!wanted) {
    if (total === 1) return { total, unit: mine[0]!, note: "" };
    return { total, note: `มีหลายสาขา กรุณาระบุ${label} — ที่มี: ${names(mine)}${again}` };
  }
  // คำบางส่วน: เฉพาะร้านสาขาเดียว และไม่ใช่ชื่อเต็มของที่อื่นในร้าน (สาขาที่ปิดแล้ว · กิจการคนละชนิด) — ชื่อเต็มของที่อื่น = หมายถึงที่นั่น
  const partial = total === 1 && !(await prisma.businessUnit.findMany({ where: { tenantId }, select: { name: true } })).some((u) => u.name.trim() === wanted);
  let ok = mine.filter((u) => u.name.trim() === wanted || (partial && u.name.includes(wanted)));
  if (ok.length > 1 && kind === "pos_create_sale") {
    // จุดขายเป็นกิจการได้ทุกชนิด ชื่อจึงซ้ำกันข้ามชนิดได้ — ขายได้เฉพาะแห่งที่ผูก POS
    const linked = await prisma.appSystemUnit.findMany({ where: { tenantId, type: "POS", unitId: { in: ok.map((u) => u.id) } }, select: { unitId: true } });
    const sells = ok.filter((u) => linked.some((l) => l.unitId === u.id));
    if (sells.length > 0) ok = sells;
  }
  if (ok.length === 0) return { total, note: `ไม่พบ${label} "${wanted}" — ที่มี: ${names(mine)}${again}` };
  if (ok.length > 1) return { total, sameName: true, note: `มีสาขาชื่อ "${wanted}" ซ้ำกันหลายแห่ง จึงเลือกให้ไม่ได้ — เปลี่ยนชื่อสาขาให้ต่างกัน หรือทำรายการจากหน้าของสาขานั้นโดยตรง` };
  return { total, unit: ok[0]!, note: "" };
}

const ASK_AGAIN = " · ใบนี้แก้ชื่อสาขาไม่ได้ ให้สั่งใหม่พร้อมชื่อสาขาเต็ม";

/** AIGAP ก16 ▸ สาขาของข้อเสนอ = สาขาที่ "คนกดยืนยัน" กดปุ่มเดียวกันบนเว็บได้ (`canAtUnit`) — เลือกไม่ได้ = UnitNotChosen ◂ */
async function confirmerUnit(tenantId: string, m: MembershipCtx | undefined, kind: string, payload: Record<string, unknown>): Promise<{ id: string; name: string }> {
  if (!m) throw new Error("ต้องรู้สิทธิ์ของผู้กดยืนยันก่อนจึงจะทำรายการนี้ได้");
  // การ์ดของใบนี้เขียนไว้ว่ายังไม่ได้เลือกสาขา (pos_create_sale) ⇒ ไม่เลือกให้ใหม่ตามสิทธิ์คนกด
  if (payload[UNIT_UNPICKED] === true) throw new UnitNotChosen(`ใบนี้ยังไม่ได้เลือก${UNIT_KINDS[kind]!.label} (ตอนเสนอยังเลือกสาขาไม่ได้) — ให้สั่งใหม่พร้อมชื่อสาขาเต็ม`);
  const r = await chooseUnit(tenantId, kind, payload, (unitId) => canAtUnit(m, kind, unitId), ASK_AGAIN);
  if (r.total === 0 && m.role === "OWNER") throw new UnitNotChosen(`ยังไม่มี${UNIT_KINDS[kind]!.label}ในร้าน`); // เจ้าของเห็นทุกสาขา = ไม่มีจริง (ข้อความเดิม)
  if (!r.unit) throw new UnitNotChosen(r.note);
  return r.unit;
}

// ── AIGAP2 ▸ kind ที่หาแถวจากรหัส/ชื่อทั้งร้าน: สาขามาจากแถว ⇒ เห็นเฉพาะแถวของสาขาที่ `can` ยอม (แถวของสาขาอื่น = ไม่พบ ข้อความเดียวกัน) ·
//   ตรงมากกว่าหนึ่งสาขา = ไม่เลือกเอง (รหัส SO-0001 รันแยกต่อสาขา) — ระบุสาขาได้ด้วย payload.unitId (เครื่องมือใส่ตอนเสนอ) หรือ payload.unitName (ชื่อตรงตัว) ◂
type CanUnit = (unitId: string) => boolean;

/** แถวที่เหลือหลังตัดสาขาที่ทำไม่ได้ และสาขาที่ไม่ตรงกับที่ใบระบุ */
async function rowsInReach<T extends { unitId: string }>(tenantId: string, payload: Record<string, unknown>, rows: T[], can: CanUnit): Promise<T[]> {
  const mine = rows.filter((r) => can(r.unitId));
  if (typeof payload.unitId === "string" && payload.unitId) return mine.filter((r) => r.unitId === payload.unitId);
  const wanted = String(payload.unitName ?? "").trim();
  if (!wanted || mine.length === 0) return mine;
  const units = await prisma.businessUnit.findMany({ where: { tenantId, id: { in: mine.map((r) => r.unitId) } }, select: { id: true, name: true } });
  return mine.filter((r) => units.some((u) => u.id === r.unitId && u.name.trim() === wanted));
}

/** แถวเหล่านี้อยู่หลายสาขา = UnitNotChosen พร้อมชื่อสาขา (ทุกแถวผ่าน rowsInReach มาแล้ว) */
async function assertOneUnit(tenantId: string, what: string, rows: { unitId: string }[]): Promise<void> {
  const ids = [...new Set(rows.map((r) => r.unitId))];
  if (ids.length <= 1) return;
  const units = await prisma.businessUnit.findMany({ where: { tenantId, id: { in: ids } }, orderBy: { createdAt: "asc" }, select: { name: true } });
  if (new Set(units.map((u) => u.name.trim())).size === 1) {
    throw new UnitNotChosen(`${what} มีในหลายสาขาที่ชื่อเหมือนกัน ("${units[0]?.name}") จึงเลือกให้ไม่ได้ — เปลี่ยนชื่อสาขาให้ต่างกัน หรือทำรายการจากหน้าของสาขานั้นโดยตรง`, true);
  }
  throw new UnitNotChosen(`${what} มีในหลายสาขา จึงเลือกให้ไม่ได้ กรุณาระบุสาขา — ที่มี: ${units.map((u) => u.name).join(", ")}`, false, ASK_AGAIN);
}

/** รายการในข้อความกำกวม — ไม่เกิน 5 */
const few = (items: string[]): string => `${items.slice(0, 5).join(", ")}${items.length > 5 ? ` และอีก ${items.length - 5} รายการ` : ""}`;
const REDO = " · ใบนี้แก้ข้อมูลไม่ได้ ให้สั่งใหม่";

/**
 * AIGAP2 ▸ สมาชิกที่จะปรับแต้ม/แลกรางวัล — ตัวเลือกเดียวของเครื่องมือ (ตอนเสนอ) และ dispatch
 * - `customerId` (เซิร์ฟเวอร์ตรึงตอนเสนอ) = คนนั้นเท่านั้น · ไม่อยู่แล้ว = ให้สั่งใหม่
 * - ไม่ตรึง (ตอนเสนอ): ตัวระบุตัวเดียว รหัส > เบอร์ > ชื่อ · ไม่พบ = ปฏิเสธ ไม่ถอยไปหาด้วยตัวถัดไป · ตรงหลายคน = ถาม
 * `see` = ตัดแถวที่ผู้เสนอมองไม่เห็น (ไม่เห็น = ข้อความเดียวกับไม่มีจริง) ◂
 */
export type PointKind = "point_adjust" | "reward_redeem";
/** เหตุผลที่การ์ดแสดงและสมุดแต้มบันทึก เมื่อไม่มีใครระบุ (ประตูปรับแต้มบังคับเหตุผล) */
export const NO_POINT_REASON = "ไม่ได้ระบุเหตุผล (เสนอผ่าน AI)";
/** ด่านปรับแต้มก่อนจองใบ/ก่อนเริ่มแผน = ด่านหน้าเว็บ: เข้าระบบสมาชิกได้ · พนักงานไม่เกินเพดาน — ไม่ผ่าน = ใบคง PENDING ให้ผู้จัดการ/เจ้าของกดต่อ (ตัวตัดสินของโมดูลแต้ม) */
async function pointGateNote(tenantId: string, m: MembershipCtx, delta: number): Promise<string | null> {
  const actor = toMemberActor("", m);
  if (!canReadMember(actor)) return "คุณยังไม่มีสิทธิ์เข้าระบบสมาชิก จึงปรับแต้มไม่ได้ — ให้ผู้มีสิทธิ์เป็นผู้กดยืนยัน";
  if (!Number.isInteger(delta) || delta === 0) return null; // dispatch ตอบเรื่องจำนวนเอง
  return (await manualAdjustVerdict(tenantId, actor, delta)) === "REFUSED" ? "จำนวนแต้มเกินเพดานที่พนักงานปรับเองได้ — ให้ผู้จัดการหรือเจ้าของร้านเป็นผู้กดยืนยัน" : null;
}
export type MemberKey = pointSvc.MemberKey;
export async function memberTarget(tenantId: string, kind: PointKind, systemId: string, p: Record<string, unknown>, see?: (rows: pointSvc.MemberMatch[], key: MemberKey) => Promise<pointSvc.MemberMatch[]>): Promise<pointSvc.MemberMatch> {
  return usableMember(kind, await findMember(tenantId, kind, systemId, p, see));
}
/** หาคนอย่างเดียว ยังไม่ตอบสถานะ — ผู้เรียกที่ไม่ส่ง `see` ต้องผ่านด่านมองเห็นก่อน `usableMember` */
async function findMember(tenantId: string, kind: PointKind, systemId: string, p: Record<string, unknown>, see?: (rows: pointSvc.MemberMatch[], key: MemberKey) => Promise<pointSvc.MemberMatch[]>): Promise<pointSvc.MemberMatch> {
  const text = (v: unknown) => (typeof v === "string" || typeof v === "number" ? String(v).trim() : "");
  const [id, code, phone, name] = [text(p.customerId), text(p.memberCode).toUpperCase(), text(p.customerPhone), text(p.customerName)];
  const key: MemberKey | null = id ? { customerId: id } : code ? { memberCode: code } : phone ? { phone } : name ? { name } : null;
  if (!key) throw new UnitNotChosen("ต้องระบุรหัสสมาชิก เบอร์โทร หรือชื่อสมาชิกอย่างใดอย่างหนึ่ง");
  const found = await (kind === "point_adjust" ? pointSvc.findPointCustomers : rewardSvc.findRewardCustomers)(tenantId, systemId, key);
  if (!found) throw new UnitNotChosen(`ยังไม่มีสมาชิกในกิจการที่เชื่อมกับระบบ${kind === "point_adjust" ? "แต้ม" : "รางวัล"}นี้`);
  const rows = see ? await see(found, key) : found;
  // ตัดคนที่ผู้เสนอมองไม่เห็นก่อน — คนที่ไม่เห็นใครเลยต้องได้ "ไม่พบ" ไม่ใช่คำบอกใบ้ว่ามีคนชื่อนี้มาก
  if (found.length > pointSvc.MEMBER_MATCH_MAX && rows.length > 0) throw new UnitNotChosen("มีสมาชิกที่ตรงมากเกินไป กรุณาระบุรหัสสมาชิก");
  if (rows.length === 0) {
    throw new UnitNotChosen(id ? `ไม่พบสมาชิกที่เสนอไว้${code ? ` (รหัส "${code}")` : ""} — อาจถูกลบหรือรวมกับคนอื่นไปแล้ว ให้สั่งใหม่`
      : code ? `ไม่พบสมาชิกรหัส "${code}" — ตรวจรหัสแล้วสั่งใหม่ (ไม่ทราบรหัสให้ระบุเบอร์หรือชื่อแทน)` : `ไม่พบสมาชิก "${phone || name}"`);
  }
  if (rows.length > 1) throw new UnitNotChosen(`มีสมาชิกหลายคนที่ตรง กรุณาระบุรหัสสมาชิกให้ชัด — ${few(rows.map((c) => `${maskName(c.name ?? "ไม่ระบุชื่อ")} (${c.memberCode})`))}`);
  return rows[0]!;
}
function usableMember(kind: PointKind, one: pointSvc.MemberMatch): pointSvc.MemberMatch {
  // แถวที่ตรึงใช้ไม่ได้แล้ว: ไม่ลงบัญชีนั้น และไม่ตามไปลงคนที่รับรวมเอง (การ์ดที่คนกดเห็นคือคนเดิม)
  if (one.status === "MERGED") throw new UnitNotChosen(`สมาชิกรหัส "${one.memberCode}" ถูกรวมกับคนอื่นแล้ว ให้สั่งใหม่`);
  if (one.status === "CLOSED") throw new UnitNotChosen(`สมาชิกรหัส "${one.memberCode}" ปิดบัญชีไปแล้ว ให้สั่งใหม่`);
  if (kind === "reward_redeem" && one.status === "SUSPENDED") throw new UnitNotChosen(`สมาชิกรหัส "${one.memberCode}" ถูกระงับอยู่ จึงแลกรางวัลไม่ได้`);
  return one;
}

/** AIGAP2 ▸ รางวัลที่จะแลก — `rewardId` ที่ตรึง = รางวัลนั้นที่ยังเปิด ชื่อและแต้มตรงกับที่การ์ดบอก (ไม่ไหลไปชื่อคล้าย) · ไม่ตรึง: ชื่อตรงตัวก่อน ตรงหลายอย่าง = ถาม ◂ */
export async function rewardTarget(tenantId: string, systemId: string, p: Record<string, unknown>): Promise<{ id: string; name: string; pointsCost: number }> {
  const rewards = await rewardSvc.listRewards(tenantId, systemId, true);
  const want = String(p.rewardName ?? "").trim();
  if (typeof p.rewardId === "string" && p.rewardId) {
    const r = rewards.find((x) => x.id === p.rewardId);
    if (!r) throw new UnitNotChosen(`รางวัลที่เสนอไว้ ("${want}") ปิดหรือถูกลบไปแล้ว — ให้สั่งใหม่`);
    if (want && r.name.trim() !== want) throw new UnitNotChosen(`รางวัลที่เสนอไว้ ("${want}") ถูกเปลี่ยนชื่อเป็น "${r.name}" หลังเสนอ — ให้สั่งใหม่`);
    if (p.pointsCost !== undefined && r.pointsCost !== p.pointsCost) throw new UnitNotChosen(`แต้มที่ใช้แลก "${r.name}" เปลี่ยนจาก ${String(p.pointsCost)} เป็น ${r.pointsCost} แต้ม หลังเสนอ — ให้สั่งใหม่`);
    return pointsOnly(r);
  }
  const hits = want ? byName(rewards, want, (r) => r.name) : [];
  if (hits.length === 0) throw new UnitNotChosen(`ไม่พบรางวัล "${want}" — รางวัลที่มี: ${rewards.map((r) => r.name).join(", ") || "ยังไม่มีรางวัล"}`);
  if (hits.length > 1) throw new UnitNotChosen(`มีหลายรางวัลที่ตรง กรุณาระบุชื่อรางวัลให้ชัด (ถ้าชื่อเหมือนกันให้แลกจากหน้าระบบแลกรางวัล) — ${few(hits.map((r) => `${r.name} ${r.pointsCost.toLocaleString("th-TH")} แต้ม`))}`);
  return pointsOnly(hits[0]!);
}
/** การ์ดแสดงเฉพาะแต้ม ⇒ รางวัลที่ตัดตราสะสมด้วยแลกทางนี้ไม่ได้ (ทางแลกรุ่นใหม่ตัดตราจริง) */
function pointsOnly<T extends { name: string; stampCardId: string | null; stampsCost: number | null }>(r: T): T {
  if (r.stampCardId && r.stampsCost) throw new UnitNotChosen(`รางวัล "${r.name}" ต้องใช้ตราสะสม ซึ่งการ์ดยืนยันนี้ไม่ได้แสดง จึงแลกทางนี้ไม่ได้ — แลกที่หน้าสมาชิก › รางวัล`);
  return r;
}

/** ใบแลกจริงของคีย์นี้ + จำนวนตราที่ตัดจริง (ใบแลกไม่เก็บตรา ⇒ อ่านสมุดเหตุการณ์ตรา ตัวเดียวกับที่ใช้คืนตอนยกเลิก) */
async function redemptionByKey(tenantId: string, idempotencyKey: string) {
  const r = await prisma.rewardRedemption.findUnique({ where: { tenantId_idempotencyKey: { tenantId, idempotencyKey } }, select: { id: true, code: true, pointsCost: true, customerId: true, rewardId: true } });
  if (!r) return null;
  const { usedStampsOf } = await import("@/lib/modules/stamp");
  return { ...r, stampsCost: (await usedStampsOf({ tenantId }, `reward:${r.id}`))?.count ?? 0 };
}
/**
 * แลกรางวัล: ทุกอย่างที่ redeemV2 ต้องใช้ — ตัวเดียวของด่านก่อนจองใบและ dispatch · ไม่ผ่าน = UnitNotChosen (ใบคง PENDING ให้คนที่ทำได้กดต่อ)
 *   คน/รางวัล/แต้ม = ที่การ์ดตรึง · ใครแลกให้ใครที่สาขาไหน = ด่านของหน้าเว็บ (`assertCounterRedeem` · ดูแลหลายสาขาต้องเลือก ซึ่งใบนี้เลือกไม่ได้) ·
 *   ระบบรางวัล/แต้ม = ชุดที่หน้าเว็บใช้กับสมาชิกคนนี้ และต้องเป็นระบบเดียวกับรางวัลบนการ์ด · สต็อก ระดับ โควตา ช่วงเวลา แต้มพอไหม = redeemV2 ตัดสิน
 */
async function redeemTarget(tenantId: string, m: MembershipCtx | undefined, payload: unknown, userId?: string | null): Promise<{ ctx: RewardCtx; actor: MemberActor; reward: { id: string; name: string }; customer: pointSvc.MemberMatch; unitId: string | null; shownPoints: number }> {
  if (!m) throw new Error("ต้องรู้สิทธิ์ของผู้กดยืนยันก่อนจึงจะแลกรางวัลได้");
  const p = asPayload(payload);
  const actor = toMemberActor(userId ?? "", m);
  if (!hasMemberPerm(actor, "member.loyalty.read") && !hasMemberPerm(actor, "member.loyalty.fulfil")) throw new UnitNotChosen("คุณยังไม่มีสิทธิ์แลกของรางวัลให้สมาชิก — ให้ผู้มีสิทธิ์เป็นผู้กดยืนยัน");
  const system = await resolveSystem(tenantId, "REWARD");
  if (!system) throw new UnitNotChosen("ยังไม่ได้เปิดระบบแลกรางวัล");
  const reward = await rewardTarget(tenantId, system.id, p);
  const customer = await findMember(tenantId, "reward_redeem", system.id, p);
  if (typeof p.pointsCost !== "number") throw new UnitNotChosen(STALE_CARD_NOTE);
  const memberSystemId = customer.memberSystemId ?? "";
  const unitId = await rewardSvc.assertCounterRedeem(actor, { tenantId, rewardSystemId: system.id, customerId: customer.id, mustPick: true }).catch((e: unknown) => {
    if (e instanceof MemberInputError) throw new UnitNotChosen("คุณดูแลหลายสาขา แต่ใบนี้เลือกสาขาที่แลกไม่ได้ — แลกที่หน้าสมาชิก › รางวัล หรือให้เจ้าของร้าน/คนที่ดูแลสาขาเดียวเป็นผู้กดยืนยัน");
    if (e instanceof MemberNotFoundError) throw new UnitNotChosen(e.message);
    throw e;
  });
  usableMember("reward_redeem", customer); // หลังด่านมองเห็น: คนที่มองไม่เห็นสมาชิกต้องไม่รู้สถานะ
  if (unitId && (await systemForUnit(tenantId, unitId, "MEMBER")) !== memberSystemId) throw new UnitNotChosen("สาขาที่คุณดูแลไม่ได้ใช้ระบบสมาชิกของสมาชิกคนนี้ จึงแลกรางวัลไม่ได้ — ให้คนที่ดูแลสาขาของสมาชิกเป็นผู้กดยืนยัน");
  const { resolveRewardCtx, resolveRewardCtxForUnit } = await import("@/lib/modules/reward"); // import ตอนเรียก: facade นี้ลากโมดูลสมาชิกทั้งชุด
  const ctx = unitId ? await resolveRewardCtxForUnit(tenantId, memberSystemId, unitId, userId ?? null) : await resolveRewardCtx(tenantId, memberSystemId, userId ?? null);
  if (ctx?.systemId !== system.id) throw new UnitNotChosen("รางวัลนี้ไม่ได้อยู่ในระบบรางวัลที่เชื่อมกับสาขาของสมาชิก จึงแลกทางนี้ไม่ได้ — แลกที่หน้าสมาชิก › รางวัล");
  if (!ctx.pointSystemId) throw new UnitNotChosen("ระบบรางวัลนี้ยังไม่ได้เชื่อมกับระบบแต้ม — เชื่อมกิจการเดียวกันกับระบบแต้มก่อน");
  return { ctx, actor, reward, customer, unitId, shownPoints: p.pointsCost };
}

/**
 * AIGAP2 ▸ สมาชิกที่จะผูกกับบิลขาย + เหตุที่ผูกไม่ได้ (null = ผูกได้) — กติกาเดียวกับหน้าขาย (pos/register-member.ts registerMemberGate):
 *   MERGED/CLOSED = ไม่พบ · SUSPENDED = ถูกระงับ · ต้องอยู่ในระบบสมาชิกที่เชื่อมกับสาขาของบิล (คนละระบบ = สะพานสมาชิกไม่ให้แต้ม) ·
 *   `unitId` ว่าง = ใบที่ยังไม่ได้เลือกสาขา (กดไม่ผ่านอยู่แล้ว) ◂
 */
export const saleMemberRow = (tenantId: string, id: string) => prisma.customer.findFirst({ where: { id, tenantId }, select: { id: true, name: true, memberSystemId: true, status: true } });
const NO_MEMBER_SYSTEM = "สาขานี้ยังไม่ได้เชื่อมระบบสมาชิก จึงผูกสมาชิกกับบิลไม่ได้ (เชื่อมได้บนเว็บ ที่เมนู ตั้งค่า › สาขาและการเชื่อมระบบ)";
/** เหตุ + สิ่งที่ต้องทำต่อ — สาขาไม่ได้เชื่อมระบบสมาชิก: ค้นสมาชิกใหม่ไม่ช่วย จึงไม่แนะ */
const saleMemberRedo = (why: string): string => (why === NO_MEMBER_SYSTEM ? why : `${why} — ให้สั่งใหม่โดยค้นสมาชิกอีกครั้ง`);
export async function saleMemberProblem(tenantId: string, unitId: string | undefined, row: { status: string; memberSystemId: string | null } | null): Promise<string | null> {
  if (!row || row.status === "MERGED" || row.status === "CLOSED") return "ไม่พบสมาชิกที่จะผูกกับบิลนี้ในร้าน (อาจถูกรวมกับคนอื่นหรือปิดบัญชีไปแล้ว)";
  if (unitId) {
    const systemId = await systemForUnit(tenantId, unitId, "MEMBER");
    if (!systemId) return NO_MEMBER_SYSTEM;
    if (row.memberSystemId !== systemId) return "สมาชิกคนนี้ไม่ได้อยู่ในระบบสมาชิกที่เชื่อมกับสาขานี้ จึงผูกกับบิลไม่ได้";
  }
  return row.status === "SUSPENDED" ? "สมาชิกคนนี้ถูกระงับอยู่ ผูกกับบิลไม่ได้" : null;
}

/** บรรทัดขายในค่าที่จะถูกบันทึกจริง (จำนวนเต็ม) — ยังไม่ตรวจความถูกต้อง */
const saleLinesOf = (raw: unknown): { name: string; qty: number; unitPriceSatang: number }[] =>
  (Array.isArray(raw) ? raw : []).map((l) => ({ name: String(l?.name ?? "").trim() || "รายการ", qty: Math.round(Number(l?.qty)), unitPriceSatang: Math.round(Number(l?.unitPriceSatang)) }));

/**
 * FOLLOW2 ▸ ยอดที่บิลจะเก็บจริง — ตัวเดียวของเครื่องมือ (การ์ด) ด่านก่อนจองใบ และ dispatch
 *   ส่วนลด = ส่วนลดตามระดับที่ createSale หักเองเมื่อผูกสมาชิกโดยไม่เลือกสิทธิ์ (ขั้นแรกของกระเป๋าสิทธิ์ · ตะกร้าเดียวกับหน้าขาย · อ่านอย่างเดียว) ·
 *   แต้ม ว่อชเชอร์ คูปอง บัตรของขวัญ ไม่ถูกหักถ้าไม่ได้เลือก และบิลจาก AI ไม่เลือกให้ ◂
 */
export type SaleTotal = { grossSatang: number; discountSatang: number; netSatang: number };
export async function saleTotal(tenantId: string, unitId: string, memberId: string | null, lines: { name: string; qty: number; unitPriceSatang: number }[]): Promise<SaleTotal> {
  const grossSatang = lines.reduce((s, l) => s + l.unitPriceSatang * l.qty, 0);
  const systemId = memberId ? await systemForUnit(tenantId, unitId, "MEMBER") : null;
  if (!memberId || !systemId) return { grossSatang, discountSatang: 0, netSatang: grossSatang };
  const { automaticDiscountForSale } = await import("@/lib/modules/member"); // import ตอนเรียก: facade นี้วนกลับมาที่ pos (แบบเดียวกับ createSale)
  const discountSatang = await automaticDiscountForSale({ tenantId, systemId, actorUserId: null }, memberId, posSvc.saleWalletCart(lines, unitId, null));
  return { grossSatang, discountSatang, netSatang: grossSatang - discountSatang };
}
const SALE_TOTAL_MOVED = "ส่วนลดตามระดับของสมาชิกเปลี่ยนระหว่างทำรายการ จึงยังไม่ได้เปิดบิล — ให้สั่งใหม่";
/** ยอดตอนนี้ไม่เท่าที่การ์ดแสดง = เหตุ (null = เท่า) · ใบที่ไม่มียอดตรึง (เสนอก่อนมีส่วนลดบนการ์ด) เขียนยอดเต็มไว้ */
function saleTotalProblem(p: Record<string, unknown>, now: SaleTotal): string | null {
  const shown = typeof p.totalSatang === "number" ? p.totalSatang : now.grossSatang;
  if (now.netSatang === shown) return null;
  const baht = (satang: number) => (satang / 100).toLocaleString("th-TH", { minimumFractionDigits: 2 });
  return `การ์ดนี้แสดงยอด ${baht(shown)} บาท แต่ตอนนี้ต้องเก็บ ${baht(now.netSatang)} บาทตามส่วนลดของระดับสมาชิก จึงยังไม่ได้เปิดบิล — ให้สั่งใหม่`;
}

/**
 * AIGAP2 ▸ โต๊ะที่จะปิดบิล — ตัวเลือกเดียวของเครื่องมือ (ตอนเสนอ) ด่านก่อนจองใบ และ dispatch
 * - ตรึงแล้ว (`tableId` `sessionId` `totalSatang` — เซิร์ฟเวอร์ตั้งตอนเสนอ): โต๊ะเดิม รอบบิลเดิมที่ยังเปิด และยอดเท่าการ์ด ไม่งั้น = ให้สั่งใหม่
 *   (ลูกค้าชุดใหม่นั่งโต๊ะเดิม · สั่งเพิ่มหลังเสนอ — ปิดไปเลย = เก็บเงินผิดชุด/ผิดยอดจากที่คนกดเห็น)
 * - ไม่ตรึง (ตอนเสนอ): ชื่อตรงตัวก่อน ("A1" ต้องไม่กลายเป็น "A10" เมื่อมี A1) · ตรงบางส่วนหลายโต๊ะ = ถาม · ต้องมีบิลค้าง
 * - POS P2.14 ▸ LEG-3 มติ 1: สาขาที่ผูก POS ⇒ ผู้ช่วยปิดบิลทางเดิมไม่ได้ (POS_LINKED — ทางเดิมไม่มีล็อกโต๊ะ/แผนแยกบิลของ POS) · ค้นไม่ได้ = ปฏิเสธ (fail-closed · ทางเงิน) ◂
 */
export async function tableTarget(tenantId: string, unitId: string, p: Record<string, unknown>): Promise<{ table: { id: string; name: string }; session: { id: string }; totalSatang: number; itemIds: string[] }> {
  const baht = (v: unknown) => (Number(v) / 100).toLocaleString("th-TH", { minimumFractionDigits: 2 });
  if (await (await import("@/lib/modules/pos/legacy-door")).posLinkedLegacyDoor(tenantId, unitId, { write: true }))
    throw new UnitNotChosen("POS_LINKED: สาขานี้ใช้ POS แล้ว — ปิดบิลโต๊ะที่ POS › โต๊ะ (ผู้ช่วยปิดบิลทางหน้าร้านอาหารเดิมไม่ได้)");
  const tables = await prisma.restaurantTable.findMany({ where: { tenantId, unitId, status: "ACTIVE" }, select: { id: true, name: true }, orderBy: { name: "asc" } });
  const want = String(p.tableName ?? "").trim();
  const pinned = typeof p.tableId === "string" && p.tableId !== "";
  if (!pinned && !want) throw new UnitNotChosen("ต้องระบุหมายเลข/ชื่อโต๊ะ");
  const hits = pinned ? tables.filter((t) => t.id === p.tableId) : byName(tables, want, (t) => t.name);
  const table = hits[0];
  if (!table) throw new UnitNotChosen(pinned ? `โต๊ะที่เสนอไว้ ("${want}") ไม่มีแล้ว — ให้สั่งใหม่` : `ไม่พบโต๊ะ "${want}" — โต๊ะที่มี: ${tables.map((t) => t.name).join(", ") || "ยังไม่มีโต๊ะ"}`);
  if (hits.length > 1) throw new UnitNotChosen(`มีหลายโต๊ะที่ตรง กรุณาระบุให้ชัด — ${hits.map((t) => t.name).join(", ")}`);
  const session = await prisma.tableSession.findFirst({ where: { tenantId, unitId, tableId: table.id, status: "OPEN" }, orderBy: { openedAt: "desc" }, select: { id: true } });
  if (pinned && session?.id !== p.sessionId) throw new UnitNotChosen(`บิลของโต๊ะ "${table.name}" รอบที่เสนอไว้ปิดหรือย้ายไปแล้ว (ตอนนี้โต๊ะ${session ? "เป็นลูกค้าชุดใหม่" : "ว่าง"}) — ให้สั่งใหม่`);
  if (!session) throw new UnitNotChosen(`โต๊ะ "${table.name}" ไม่มีบิลที่เปิดอยู่`);
  const { lines, totalSatang } = await restaurantSvc.billPreview(tenantId, unitId, session.id); // สูตรยอดเดียวกับ checkout (รายการค้าง + ค่าบริการ)
  if (pinned && totalSatang !== p.totalSatang) throw new UnitNotChosen(`ยอดของโต๊ะ "${table.name}" เปลี่ยนจาก ${baht(p.totalSatang)} เป็น ${baht(totalSatang)} บาท หลังเสนอ — ให้สั่งใหม่`);
  if (lines.length === 0) throw new UnitNotChosen(`โต๊ะ "${table.name}" ไม่มีบิลที่ค้างชำระ`);
  return { table, session, totalSatang, itemIds: lines.map((l) => l.itemId) };
}

async function findShopOrder(tenantId: string, payload: Record<string, unknown>, can: CanUnit): Promise<{ id: string; unitId: string; status: string; totalSatang: number; customerName: string }> {
  const code = String(payload.orderCode ?? "").trim();
  if (!code) throw new UnitNotChosen("ต้องระบุรหัสออเดอร์");
  const found = await prisma.shopOrder.findMany({ where: { tenantId, code }, select: { id: true, unitId: true, status: true, totalSatang: true, customerName: true } });
  const rows = await rowsInReach(tenantId, payload, found, can);
  if (rows.length === 0) throw new UnitNotChosen(`ไม่พบออเดอร์รหัส ${code}`);
  await assertOneUnit(tenantId, `ออเดอร์รหัส ${code}`, rows);
  return rows[0]!; // รหัสไม่ซ้ำในสาขาเดียว (@@unique([unitId, code]))
}

/** ชื่อตรงตัวชนะก่อน แล้วค่อยชื่อที่มีคำนี้ ("ดนตรี" ต้องไม่กลายเป็น "ดนตรีขั้นสูง") */
const byName = <T,>(rows: T[], want: string, name: (r: T) => string): T[] => {
  const exact = rows.filter((r) => name(r).trim() === want);
  return exact.length > 0 ? exact : rows.filter((r) => name(r).includes(want));
};

/**
 * คอร์ส + รอบที่การสมัครจะลง — ตัวเลือกเดียวของ dispatch (school_enroll) · การ์ด · ด่านก่อนเริ่ม
 * - ใบ/ขั้นที่ตรึงแล้ว (`courseId` `classId` `priceSatang` — เซิร์ฟเวอร์ตั้งตอนเสนอ): ต้องเป็นแถวเดิมที่ยังเปิดอยู่และราคาเดิม ไม่งั้น = ให้สั่งใหม่ (ไม่ถอยไปหาคอร์สชื่อคล้าย)
 * - ไม่ตรึง (ตอนเสนอ · ใบเก่า): ชื่อตรงตัวชนะก่อน · ตรงมากกว่าหนึ่ง = ถาม · ไม่ระบุรอบ = รอบแรก
 */
export async function enrollTarget(tenantId: string, unitId: string, payload: Record<string, unknown>): Promise<{ course: { id: string; name: string; priceSatang: number }; cls: { id: string; name: string } }> {
  const courses = await prisma.schoolCourse.findMany({
    where: { tenantId, unitId, active: true },
    select: { id: true, name: true, priceSatang: true },
    orderBy: { createdAt: "asc" },
  });
  const classesOf = (courseId: string) =>
    prisma.schoolClass.findMany({
      where: { tenantId, unitId, courseId },
      select: { id: true, name: true },
      orderBy: { createdAt: "asc" },
    });
  const baht = (satang: number) => (satang / 100).toLocaleString("th-TH", { minimumFractionDigits: 2 });
  if (typeof payload.classId === "string") {
    const course = courses.find((c) => c.id === payload.courseId);
    const cls = course && (await classesOf(course.id)).find((c) => c.id === payload.classId);
    if (!course || !cls) throw new UnitNotChosen(`คอร์สหรือรอบเรียนที่เสนอไว้ ("${String(payload.courseName ?? "")}" ${String(payload.className ?? "")}) ปิดหรือถูกลบไปแล้ว — ให้สั่งใหม่`);
    if (course.priceSatang !== payload.priceSatang) throw new UnitNotChosen(`ราคาคอร์ส "${course.name}" เปลี่ยนจาก ${baht(Number(payload.priceSatang))} เป็น ${baht(course.priceSatang)} บาท หลังเสนอ — ให้สั่งใหม่`);
    return { course, cls };
  }
  const wantCourse = String(payload.courseName ?? "").trim();
  const hits = byName(courses, wantCourse, (c) => c.name);
  const course = hits[0];
  if (!course) {
    const list = courses.map((c) => c.name).join(", ") || "ยังไม่มีคอร์ส";
    throw new UnitNotChosen(`ไม่พบคอร์ส "${wantCourse}" — คอร์สที่มี: ${list}`);
  }
  if (hits.length > 1) throw new UnitNotChosen(`มีหลายคอร์สที่ตรง กรุณาระบุชื่อคอร์สให้ชัด (ถ้าชื่อเหมือนกันให้สมัครจากหน้าโรงเรียน) — ${few(hits.map((c) => `${c.name} ${baht(c.priceSatang)} บาท`))}`, false, REDO);
  const wantClass = String(payload.className ?? "").trim();
  const rounds = byName(await classesOf(course.id), wantClass, (c) => c.name);
  const cls = rounds[0];
  if (!cls) {
    throw new UnitNotChosen(wantClass ? `ไม่พบรอบเรียน "${wantClass}" ในคอร์ส ${course.name}` : `คอร์ส ${course.name} ยังไม่มีรอบเรียน`);
  }
  if (wantClass && rounds.length > 1) throw new UnitNotChosen(`คอร์ส ${course.name} มีหลายรอบที่ตรง กรุณาระบุชื่อรอบให้ชัด — ${few(rounds.map((c) => c.name))}`, false, REDO);
  return { course, cls };
}

/** `soon` = การสมัครที่ขั้นก่อนหน้าของแผนเดียวกันกำลังจะสร้าง (ตรวจแผนก่อนเริ่ม · id ว่าง) — นับเหมือนแถวที่มีอยู่แล้ว */
type Enrollment = { id: string; unitId: string; studentName: string; studentPhone: string; priceSatang: number; course: string; className: string; /** ลำดับขั้นของแผนที่จะสร้างแถวนี้ */ fromStep?: number };
async function findEnrollment(tenantId: string, payload: Record<string, unknown>, can: CanUnit, soon: Enrollment[] = []): Promise<Enrollment> {
  if (typeof payload.fromStep === "number") {
    // ขั้นรับเงินของแผนที่ตรึงกับขั้นสมัครก่อนหน้า (ตรวจก่อนเริ่ม — ตอนลงมือตัวรันแผนใส่ enrollmentId ของแถวจริงให้) ⇒ ไม่ค้นด้วยชื่ออีก
    const row = (await rowsInReach(tenantId, payload, soon, can)).find((r) => r.fromStep === payload.fromStep);
    if (!row) throw new UnitNotChosen("รับชำระค่าเรียนของขั้นสมัครเรียนก่อนหน้าไม่ได้ — คุณไม่มีสิทธิ์รับชำระที่สาขานั้น หรือขั้นสมัครทำไม่ได้แล้ว ให้สั่งใหม่");
    return row;
  }
  const enrollmentId = typeof payload.enrollmentId === "string" ? payload.enrollmentId : ""; // เซิร์ฟเวอร์ตรึงตอนเสนอ
  const phone = String(payload.studentPhone ?? "").trim();
  const name = String(payload.studentName ?? "").trim();
  const course = String(payload.courseName ?? "").trim();
  const className = String(payload.className ?? "").trim();
  if (!phone && !name) throw new UnitNotChosen("ต้องระบุชื่อหรือเบอร์นักเรียน");
  // มีทั้งเบอร์และชื่อ = ต้องตรงทั้งคู่ (พี่น้องใช้เบอร์ผู้ปกครองเดียวกัน) · เฉพาะที่ยังรอชำระ
  const found = (
    await prisma.schoolEnrollment.findMany({
      where: {
        tenantId,
        status: "ENROLLED",
        ...(enrollmentId ? { id: enrollmentId } : { ...(phone ? { studentPhone: { contains: phone } } : {}), ...(name ? { studentName: { contains: name } } : {}) }),
      },
      orderBy: { createdAt: "desc" },
      select: { id: true, unitId: true, studentName: true, studentPhone: true, priceSatang: true, class: { select: { name: true, course: { select: { name: true } } } } },
    })
  ).map(({ class: c, ...r }) => ({ ...r, course: c.course.name, className: c.name }));
  if (!enrollmentId) found.unshift(...soon.filter((r) => r.studentPhone.includes(phone) && r.studentName.includes(name)));
  let rows = await rowsInReach(tenantId, payload, found, can);
  const who = [name, phone].filter(Boolean).join(" ");
  if (!enrollmentId) {
    const exact = name ? rows.filter((r) => r.studentName.trim() === name) : [];
    if (exact.length > 0) rows = exact;
    // คอร์สและรอบระบุพร้อมกันได้ · ช่องคอร์สรับชื่อรอบด้วยเมื่อไม่มีคอร์สชื่อนั้น
    if (course) rows = [byName(rows, course, (r) => r.course), byName(rows, course, (r) => r.className)].find((x) => x.length > 0) ?? [];
    if (className) rows = byName(rows, className, (r) => r.className);
  }
  if (rows.length === 0) throw new UnitNotChosen(`ไม่พบการสมัครที่รอชำระของ ${who}${course ? ` คอร์ส "${course}"` : ""}${className ? ` รอบ "${className}"` : ""}`);
  const people = new Map(rows.map((r) => [`${r.studentName}|${r.studentPhone}`, r]));
  if (people.size > 1) {
    const samePhone = new Set(rows.map((r) => r.studentPhone)).size === 1;
    throw new UnitNotChosen(`มีนักเรียนหลายคนที่ตรง กรุณาระบุ${samePhone ? "ชื่อนักเรียนและคอร์ส" : "ทั้งชื่อและเบอร์"}ให้ชัด — ${few([...people.values()].map((r) => maskName(r.studentName)))}`, false, REDO);
  }
  await assertOneUnit(tenantId, `การสมัครที่รอชำระของ ${who}`, rows);
  if (rows.length > 1) {
    throw new UnitNotChosen(`${maskName(rows[0]!.studentName)} ค้างชำระหลายคอร์ส จึงเลือกให้ไม่ได้ กรุณาระบุชื่อคอร์สและรอบเรียน (ถ้าชื่อเหมือนกันให้รับเงินจากหน้าโรงเรียน) — ${few(rows.map((r) => `${r.course} · ${r.className}`))}`, false, REDO);
  }
  return rows[0]!;
}

async function findTicketOrder(tenantId: string, payload: Record<string, unknown>, can: CanUnit): Promise<{ id: string; unitId: string; orderNo: string; buyerName: string; totalSatang: number; event: { name: string } }> {
  const orderNo = String(payload.orderNo ?? "").trim();
  const eventName = String(payload.eventName ?? "").trim();
  const buyerName = String(payload.buyerName ?? "").trim();
  const buyerPhone = String(payload.buyerPhone ?? "").trim();
  if (!orderNo && !eventName && !buyerName && !buyerPhone) {
    throw new UnitNotChosen("ต้องระบุเลขที่ออเดอร์ตั๋ว หรือชื่องาน/ผู้ซื้อ");
  }
  // หา TicketOrder ที่ยังรอชำระ (PENDING) — orderId (เซิร์ฟเวอร์ตรึงตอนเสนอ) · orderNo แม่นสุด · ไม่งั้นกรองด้วยชื่องาน/ผู้ซื้อ (contains)
  // เลขออเดอร์รันแยกต่อสาขา: ดูเลขซ้ำข้ามสาขาจากทุกสถานะก่อน — ใบเลขเดียวกันของสาขาหนึ่งจ่ายแล้ว ต้องไม่ไหลไปรับเงินของอีกสาขา
  const orderId = typeof payload.orderId === "string" ? payload.orderId : "";
  const found = await prisma.ticketOrder.findMany({
    where: {
      tenantId,
      ...(orderId ? { id: orderId } : {}),
      ...(orderNo && !orderId ? {} : { status: "PENDING" as const }),
      ...(orderNo ? { orderNo: { contains: orderNo } } : {}),
      ...(eventName ? { event: { name: { contains: eventName } } } : {}),
      ...(buyerName ? { buyerName: { contains: buyerName } } : {}),
      ...(buyerPhone ? { buyerPhone: { contains: buyerPhone } } : {}),
    },
    orderBy: { createdAt: "desc" },
    select: { id: true, unitId: true, orderNo: true, buyerName: true, totalSatang: true, status: true, event: { select: { name: true } } },
  });
  const reach = await rowsInReach(tenantId, payload, found, can);
  const exact = reach.filter((r) => r.orderNo === orderNo);
  const same = exact.length > 0 ? exact : reach;
  if (orderNo) await assertOneUnit(tenantId, `ออเดอร์ตั๋วเลขที่ ${orderNo}`, same);
  const rows = same.filter((r) => r.status === "PENDING");
  if (rows.length === 0) throw new UnitNotChosen("ไม่พบออเดอร์ตั๋วที่รอชำระตามที่ระบุ");
  if (rows.length > 1) {
    throw new UnitNotChosen(`มีหลายออเดอร์ที่ตรง กรุณาระบุเลขที่ออเดอร์ให้ชัด — ${few(rows.map((r) => `${r.orderNo} (${maskName(r.buyerName)} · ${r.event.name})`))}`, false, REDO);
  }
  return rows[0]!;
}

/** แถวที่ชี้ด้วยรหัสตรง ๆ (ไม่กำกวม) — ไม่มี/อยู่สาขาที่ทำไม่ได้ = ข้อความเดียวกัน */
async function findOwnUnit(row: { unitId: string } | null, missing: string, can: CanUnit): Promise<{ unitId: string }> {
  if (!row || !can(row.unitId)) throw new UnitNotChosen(missing);
  return row;
}
const findAppointment = async (tenantId: string, payload: Record<string, unknown>, can: CanUnit) =>
  findOwnUnit(await prisma.appointment.findFirst({ where: { tenantId, id: String(payload.appointmentId ?? "").trim() }, select: { unitId: true } }), "ไม่พบนัดหมายนี้", can);
const findReservation = async (tenantId: string, payload: Record<string, unknown>, can: CanUnit) =>
  findOwnUnit(await prisma.hotelReservation.findFirst({ where: { tenantId, id: String(payload.reservationId ?? "").trim() }, select: { unitId: true } }), "ไม่พบการจองนี้", can);

const ROW_KINDS = {
  shop_confirm_order: findShopOrder,
  shop_refund_order: findShopOrder,
  school_mark_paid: findEnrollment,
  ticket_mark_paid: findTicketOrder,
  cancel_appointment: findAppointment,
  booking_refund_deposit: findAppointment,
  cancel_reservation: findReservation,
} as const;
type RowKind = keyof typeof ROW_KINDS;
const isRowKind = (kind: string): kind is RowKind => Object.prototype.hasOwnProperty.call(ROW_KINDS, kind);

/** แถวของข้อเสนอที่ "คนกดยืนยัน" ทำได้ — ไม่พบ/ทำไม่ได้/กำกวม = UnitNotChosen */
async function confirmerRow<K extends RowKind>(tenantId: string, m: MembershipCtx | undefined, kind: K, payload: Record<string, unknown>, soon: Enrollment[] = []): Promise<Awaited<ReturnType<(typeof ROW_KINDS)[K]>>> {
  if (!m) throw new Error("ต้องรู้สิทธิ์ของผู้กดยืนยันก่อนจึงจะทำรายการนี้ได้");
  try {
    const can = (unitId: string) => canAtUnit(m, kind, unitId);
    return (await (kind === "school_mark_paid" ? findEnrollment(tenantId, payload, can, soon) : ROW_KINDS[kind](tenantId, payload, can))) as Awaited<ReturnType<(typeof ROW_KINDS)[K]>>;
  } catch (e) {
    throw e instanceof UnitNotChosen && e.again ? new UnitNotChosen(`${e.message}${e.again}`, e.sameName) : e;
  }
}

/** ขั้นก่อนหน้าของแผนที่เป็นการสมัครเรียน → แถวที่กำลังจะเกิด (เลือกสาขาด้วย `can` ของผู้ถาม) */
type PlanStepLike = { kind: string; payload: unknown };
const asPayload = (v: unknown) => (v && typeof v === "object" && !Array.isArray(v) ? v : {}) as Record<string, unknown>;
async function soonEnrollments(tenantId: string, before: readonly PlanStepLike[], can: CanUnit): Promise<Enrollment[]> {
  const out: Enrollment[] = [];
  for (const [fromStep, st] of before.entries()) {
    if (st.kind !== "school_enroll") continue;
    const e = asPayload(st.payload);
    const { unit } = await chooseUnit(tenantId, "school_enroll", e, can);
    const s = (k: string) => String(e[k] ?? "").trim();
    if (!unit) continue;
    try {
      const t = await enrollTarget(tenantId, unit.id, e);
      out.push({ id: "", unitId: unit.id, studentName: s("studentName"), studentPhone: s("studentPhone"), priceSatang: t.course.priceSatang, course: t.course.name, className: t.cls.name, fromStep });
    } catch (err) {
      if (!(err instanceof UnitNotChosen)) throw err; // ขั้นสมัครลงไม่ได้ = ไม่มีแถวเกิด
    }
  }
  return out;
}

/** แถวที่ผู้เสนอเห็น (tools.ts ตรึงสาขา/แถวลงใบ) — ไม่พบ · อยู่สาขาที่เข้าไม่ได้ (ข้อความเดียวกัน) · กำกวม = UnitNotChosen · id ว่าง = แถวที่ขั้นก่อนหน้าของแผนจะสร้าง */
export type RowTool = "shop_confirm_order" | "shop_refund_order" | "school_mark_paid" | "ticket_mark_paid";
export type ProposerRow = { id: string; unitId: string; order?: { customerName: string; totalSatang: number }; ticket?: { orderNo: string; buyerName: string; totalSatang: number; eventName: string }; enrollment?: Enrollment };
export async function proposerRow(tenantId: string, kind: RowTool, payload: Record<string, unknown>, can: CanUnit, before: readonly PlanStepLike[] = []): Promise<ProposerRow> {
  if (kind === "school_mark_paid") {
    const e = await findEnrollment(tenantId, payload, can, await soonEnrollments(tenantId, before, can));
    return { id: e.id, unitId: e.unitId, enrollment: e };
  }
  if (kind !== "ticket_mark_paid") {
    const o = await findShopOrder(tenantId, payload, can);
    return { id: o.id, unitId: o.unitId, order: { customerName: o.customerName, totalSatang: o.totalSatang } };
  }
  const t = await findTicketOrder(tenantId, payload, can);
  return { id: t.id, unitId: t.unitId, ticket: { orderNo: t.orderNo, buyerName: t.buyerName, totalSatang: t.totalSatang, eventName: t.event.name } };
}

/**
 * AIGAP2 ▸ ด่านสาขาก่อนจองใบ/ก่อนเริ่มแผน: เลือกสาขาด้วยสิทธิ์คนกด — ไม่ผ่าน = ข้อความไทย (ใบคง PENDING ให้คนที่ทำสาขานั้นได้กดต่อ) ·
 *   null = ผ่าน หรือ kind นี้ไม่ผูกสาขา · dispatch เลือกซ้ำด้วยตัวเดียวกัน ·
 *   `before` = ขั้นก่อนหน้าของแผนเดียวกัน (รับชำระค่าเรียนของคนที่เพิ่งสมัครในแผน: ตรวจที่สาขาของขั้นสมัครนั้น) ◂
 */
export async function branchGateNote(tenantId: string, m: MembershipCtx, kind: string, payload: unknown, before: readonly PlanStepLike[] = []): Promise<string | null> {
  const p = asPayload(payload);
  if (kind === "point_adjust") return pointGateNote(tenantId, m, Math.round(Number(p.delta)));
  try {
    if (kind === "reward_redeem") await redeemTarget(tenantId, m, p);
    // ร้านไม่มีระบบ POS = ให้ dispatch ตอบเรื่องนั้นก่อนเหมือนเดิม
    if (UNIT_KINDS[kind] && (kind !== "pos_create_sale" || (await resolveSystem(tenantId, "POS")))) {
      const unit = await confirmerUnit(tenantId, m, kind, p);
      if (kind === "school_enroll") await enrollTarget(tenantId, unit.id, p); // คอร์ส/รอบ/ราคายังเป็นอย่างที่การ์ดแสดง
      if (kind === "restaurant_close_bill" && p.tableId) await tableTarget(tenantId, unit.id, p); // โต๊ะ/รอบบิล/ยอดยังเป็นอย่างที่การ์ดแสดง
      if (kind === "pos_create_sale" && typeof p.memberId === "string" && p.memberId.trim()) {
        const memberId = p.memberId.trim();
        const unusable = await saleMemberProblem(tenantId, unit.id, await saleMemberRow(tenantId, memberId));
        if (unusable) return saleMemberRedo(unusable);
        const lines = saleLinesOf(p.lines);
        if (lines.every((l) => Number.isFinite(l.qty * l.unitPriceSatang))) return saleTotalProblem(p, await saleTotal(tenantId, unit.id, memberId, lines)); // บรรทัดผิดรูป = dispatch ตอบเรื่องนั้นเอง
      }
    }
    else if (isRowKind(kind)) await confirmerRow(tenantId, m, kind, p, kind === "school_mark_paid" ? await soonEnrollments(tenantId, before, (unitId) => canAtUnit(m, "school_enroll", unitId)) : []);
    return null;
  } catch (e) {
    if (e instanceof UnitNotChosen) return kind === "school_enroll" ? `${e.message}${e.again}` : e.message;
    throw e;
  }
}

// resolve ระบบของ tenant ตามประเภท (null = ยังไม่เปิด) — AppSystem เป็น tenant-scoped
async function resolveSystem(tenantId: string, type: SystemType): Promise<{ id: string } | null> {
  return prisma.appSystem.findFirst({
    where: { tenantId, type },
    orderBy: { createdAt: "asc" },
    select: { id: true },
  });
}
