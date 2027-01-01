// เครื่องมือของผู้ช่วย AI
// - read-only 5 ตัว (Phase 3 v1 — WO-0018): ผู้ช่วย "ดู" ข้อมูลจริงของร้าน (ยอดขาย/สต็อก/สมาชิก/ใบลา/ระบบ)
// - action 3 ตัว (Phase 3.5 — WO-0020): "เสนอ" การกระทำให้ user ยืนยัน (สร้าง proposal ไม่ execute ทันที)
//
// กติกา:
// - ทุก tool คืน JSON string ภาษาไทยอ่านรู้เรื่อง — LLM เอาไปเรียบเรียงตอบต่อ
// - runTool กันพังทุกทาง: tool ไม่รู้จัก / args เพี้ยน / DB error → คืน JSON {"error":"..."} ห้าม throw
// - model แบบ system-scoped (Customer/InvItem/HrLeave/PosSale) ต้องหา AppSystem ประเภทนั้นก่อน
//   แล้วเปิด tenantDb({ tenantId, systemId }) ให้ guard inject ตัวกรองให้ (ดู pattern marketing/service.ts)
// - action tool ต้องมี conversationId (proposal ผูกบทสนทนา) — ไม่มี → คืน error JSON

import { card, cardBody, cardText } from "@/lib/core/card-text"; // H2-R2 (M1) ◂
import { isPiiKey } from "./pii-keys"; // audit 1214 S2-A (R3 กลาง 14) ◂
import { prisma, tenantDb } from "@/lib/core/db";
import type { SystemType } from "@prisma/client";
import { lowStock as invLowStock } from "@/lib/modules/inventory/service";
import { hrScopeOf, leaveListScopeOf, pendingLeaves as hrPendingLeaves, scopedLeaveWhere } from "@/lib/modules/hr/service"; // HR H0.7 R10 ▸ ขอบเขตแถวใบลา ◂ · HR H1.1 ▸ + ขอบเขตสาขา (R12: upcoming_schedule) ◂
import { listCustomers as memberListCustomers } from "@/lib/modules/member/service";
import { listRedemptions as rewardListRedemptions } from "@/lib/modules/reward/service";
import { systemForUnit } from "@/lib/modules/system/service";
import { getCustomerPoints, matchCustomers } from "@/lib/modules/point/service";
import { listMyCards as kanbanListMyCards } from "@/lib/modules/kanban/service";
import { searchKb as kbSearchArticles, createArticle as kbCreateArticleSvc } from "@/lib/modules/kb/service";
import { channelSentenceLabel } from "@/lib/modules/chat/channel-icon";
import { AVAILABLE_FEATURE, systemDef } from "@/lib/systems";
import { accountTools } from "./tools-account";
import { kanbanTools } from "./tools-kanban";
import { calendarTools } from "./tools-calendar"; // CAL1.7 ◂
import { memberTools } from "./tools-member";
// CRM C1.10 ▸ สกิล crm (14 tool จากทะเบียน op ของ REST CRM · แทน crm_create_lead รุ่นเขียนมือ) ◂
import { crmTools } from "./tools-crm";
import { posTools } from "./tools-pos"; // POS P3.9 ▸ R1 ◂
import { isHrApprovalEntity } from "@/lib/modules/hr/api/caller"; // HRAPI-INT-2B ◂
import { hrApprovalsHiddenFrom, hrHiddenFrom, hrRegistryTools, hrSharedChatRefusal, hrSystemForCaller, hrTools } from "./tools-hr"; // HR H4.3 ▸ เครื่องมือ HR 6 ตัว (อ่าน 4 · เสนอ 2) ◂
// MCP batch A (16 ธ.ค.) ▸ เครื่องมืออ่านของระบบบาง 7 ระบบ (นัด · คิว · แชทลูกค้า · แชทภายใน · คลังความรู้ · คูปอง · สินค้า/สต็อก) ◂
import { apptHidden, apptScopeOf, apptSkipNotes, bookingReadTools } from "./tools-booking";
import { queueReadTools } from "./tools-queue";
import { chatReadTools } from "./tools-chat";
import { meetingReadTools } from "./tools-meeting";
import { kbReadTools } from "./tools-kb";
import { couponReadTools } from "./tools-coupon";
import { inventoryReadTools } from "./tools-inventory";
import { bookingWriteTools } from "./tools-write-booking"; // MCP batch B ▸ เสนอ (ข้อเสนอให้คนกด) ◂
import { chatWriteTools, meetingWriteTools } from "./tools-write-chat";
import { miscWriteTools } from "./tools-write-misc";
import { chooseUnit, createProposal, isKnownKind as isKnownKindName, enrollTarget, memberTarget, NO_POINT_REASON, proposerRow, rewardTarget, saleMemberProblem, saleMemberRow, saleTotal, tableTarget, UNIT_KINDS, UnitNotChosen, type MemberKey, type PointKind, type ProposalKind, type ProposerRow, type RowTool, type SaleTotal } from "./proposals";
import type { MemberMatch } from "@/lib/modules/point/service"; // AIGAP2 ◂
import { maskName } from "./mask-name"; // AIGAP2 ◂
import { chatSendBodyMax } from "./secretary/chat-send"; // SEC S1.12 (pure) ◂
import { ownAiEnabled } from "@/lib/core/own-ai"; // H1-R1 ◂
import { createPlan, MAX_STEPS } from "./plans";
import { PLAN_FIELDS, UNIT_UNPICKED } from "./kind-tables"; // AIGAP2 ◂
import { dayKeyBangkok } from "./rules";
import { rememberFact, forgetMemory, listMemories } from "./memory";
import { openCaseFromAi } from "@/lib/support/service";
import { AUTOMATION_EVENTS, eventLabel } from "@/lib/automation/labels";
// CRM C5.5-G1 ▸ ผู้กระทำ + ด่านสิทธิ์ต่อเครื่องมือ + helper การมองเห็นของโมดูล (CRM ผ่าน facade · สมาชิก/แชท/อนุมัติผ่าน service เดิม) ◂
import { actorProblem, aiActorMembership, aiActorUserId, type AiActor } from "./actor";
import { canSeeConversationId, memoryScopeOf, sightOf, type ConvSight } from "./conversation-owner";
import { contactDataRefusal, findContactData } from "./contact-data";
import { CARD_BODY_MAX } from "./proposals-batch-b";
import { summaryHead } from "./summary-head";
import { bahtText2 } from "./payload-detail"; // H2-R1 ◂
import { actorCanConfirmKind, kindAllowedByAccess, toolVerdict } from "./tool-access";
import { contactWhere, crmApi } from "@/lib/modules/crm";
import { visibleCustomerIds } from "@/lib/modules/member/service";
import { isUnitScoped, toMemberActor } from "@/lib/modules/member/access";
import { listMembers, ownMemberIds } from "@/lib/modules/member/list";
import { seesAllBranches } from "@/lib/modules/member/visibility";
import { maskContactText, maskStrangerPhone } from "@/lib/modules/member/contact-mask";
import { listPending as approvalListPending } from "@/lib/modules/approval/service";
import { accountCanMember } from "@/lib/modules/account"; // audit 1214 RV2 (A2 พบเพิ่ม) ▸ financial_summary ดูรายจ่ายตามสิทธิ์ฝั่งจ่าย ◂
import { entityLabel as approvalEntityLabel } from "@/lib/modules/approval/labels"; // HR LEAVE-3 ▸ W10: ป้ายชนิดคำขอแบบหน้าอนุมัติ ◂
import { actorBranches, membershipCan } from "./tool-access";
import { levelVerdict, moduleOff, skippedSectionNote, type AccessMap } from "./secretary/access-rules";

export type ToolCtx = {
  tenantId: string;
  /**
   * CRM C5.5-G1 ▸ **ผู้กระทำ (บังคับ)** — คนที่ถาม / คีย์ API / งานภายในที่ประกาศชื่อ (ดู ./actor.ts)
   *   ทุก tool รันด้วยสิทธิ์ + ขอบเขตการมองเห็นของผู้กระทำนี้ (ด่านคีย์ใน runTool · รายแถวในตัว tool)
   *   ไม่มีค่าปริยาย: ประตูใหม่ที่ลืมส่ง = typecheck แดง ไม่ใช่เห็นทั้งร้าน ◂
   */
  actor: AiActor;
  conversationId?: string;
  /**
   * ระบบ (AppSystem) ที่ผู้เรียกล็อกไว้แล้ว — ปัจจุบันใช้กับสกิลบัญชีเท่านั้น
   * (คีย์ API ที่ผูกสมุดบัญชี หรือหัว `X-Shark-System` ของ /api/v1/ai/tools/*)
   * ไม่ส่ง = ให้ tool เลือกระบบของร้านเองตามเดิม
   */
  systemId?: string;
  /** SEC S1.3 ▸ ระดับต่อระบบของร้าน (OFF/READ/DRAFT) — runTool ตรวจหลังด่าน membership · ไม่ส่ง = เดิม ◂ */
  access?: AccessMap;
  /**
   * S1.4 (R-K1) ▸ การมองเห็นห้องที่ service ตรวจแล้วสำหรับเทิร์นนี้ (รวมห้องเลขาร่วม — สมาชิก/OWNER) · ไม่ส่ง = `sightOf(ctx)` เดิม
   *   ส่งมาจากชั้นที่ตรวจแถวแล้วเท่านั้น (`sendMessage`) — ไม่ query ซ้ำต่อเครื่องมือ ◂
   */
  sight?: ConvSight;
  /** ACC T6.12 ▸ คำขอจากผู้ช่วยภายนอกทาง MCP (คีย์ API) — ติดไปกับข้อเสนอบัญชีเพื่อร่องรอย "ผ่านผู้ช่วยภายนอก <ชื่อคีย์>" ◂ */
  external?: import("./account-fence").ExternalVia; // Leka MCP phase 2 (A7) ▸ หรือการเชื่อม OAuth ของคน { grantId, clientName } ◂
  /** Leka MCP ▸ ผู้เรียกอยากรู้ว่าเครื่องมือ "โยน" (ไม่ใช่ error ที่เครื่องมือตอบเอง) — แจ้งก่อนคืน JSON error เดิม · ไม่ส่ง = เดิมทุกไบต์ ◂ */
  onThrow?: (e: unknown) => void;
};

export type AiTool = {
  def: { name: string; description: string; parameters: object };
  /** action = mutation ผ่าน proposal (ต้องมี conversationId) · undefined = read-only */
  action?: boolean;
  execute(ctx: ToolCtx, args: unknown): Promise<string>;
};

// สคีมาว่าง (ไม่รับอาร์กิวเมนต์) — ใช้ซ้ำหลาย tool
const NO_ARGS = { type: "object", properties: {}, additionalProperties: false } as const;

const asRecord = (args: unknown): Record<string, unknown> =>
  args && typeof args === "object" ? (args as Record<string, unknown>) : {};

// หา system instance ของประเภทที่ต้องการ (tenant-scoped) — null = ยังไม่ได้เปิดระบบนั้น
async function findSystem(tenantId: string, type: SystemType): Promise<{ id: string } | null> {
  return tenantDb({ tenantId }).appSystem.findFirst({
    where: { type },
    orderBy: { createdAt: "asc" },
    select: { id: true },
  });
}

// ── CRM C5.5-G1 ▸ ขอบเขตรายแถวของผู้กระทำ (ด่านคีย์อยู่ที่ runTool → tool-access.ts) ──

/**
 * สาขาที่ผู้กระทำเปิดได้ (`actorBranches` ของ tool-access — ตัวเดียวกับด่านที่ปฏิเสธผู้ที่ไม่มีสาขาเลย) เป็น where
 * null = ไม่จำกัด · รายการ = เฉพาะสาขาเหล่านั้น (ไม่มีสาขาเลย = ถูกปฏิเสธที่ด่านก่อนถึงตรงนี้ — r2 F2)
 */
const unitWhere = (actor: AiActor): { unitId?: { in: string[] } } => {
  const s = actorBranches(actor);
  return s === null ? {} : { unitId: { in: s } };
};

/** AIGAP2 ▸ ผู้เสนอเปิดสาขานี้ได้ไหม (ความหมายเดียวกับ unitWhere) ◂ */
const seesUnit = (actor: AiActor, unitId: string): boolean => {
  const s = actorBranches(actor);
  return s === null || s.includes(unitId);
};

/**
 * แถวลูกค้า (จาก listCustomers) ที่ผู้กระทำมองเห็นได้ — ตัวตัดสินของโมดูลสมาชิก `visibleCustomerIds`
 * (`canReadMember` + ขอบเขตสาขา `briefFor` — ตัวเดียวกับบล็อกเชื่อมสมาชิกของบัญชี) · ลำดับเดิม · OWNER = ทุกแถว (เดิมทุกไบต์)
 * คีย์ API = ไม่มีแถว (เครื่องมือรุ่นแรกของสมาชิกปิดให้คีย์ทุกใบ — AUDIT H1) · แถวที่ไม่ผูกระบบสมาชิก = ตัดสินไม่ได้ ⇒ ซ่อน
 */
async function visibleMembers<T extends { id: string; memberSystemId: string | null }>(actor: AiActor, tenantId: string, rows: T[]): Promise<T[]> {
  if (aiActorMembership(actor)?.role === "OWNER") return rows;
  const viewer = memberActorOf(actor);
  if (!viewer || rows.length === 0) return [];
  const bySystem = new Map<string, string[]>();
  for (const r of rows) if (r.memberSystemId) bySystem.set(r.memberSystemId, [...(bySystem.get(r.memberSystemId) ?? []), r.id]);
  const visible = new Set<string>();
  for (const [systemId, ids] of bySystem) for (const id of await visibleCustomerIds(tenantId, systemId, viewer, ids)) visible.add(id);
  return rows.filter((r) => visible.has(r.id));
}

/**
 * ผลค้นสมาชิกของ customer_search · customer_points — 🔴 ผลไปถึงโมเดล AI ⇒ เบอร์ทุกแถว = `maskStrangerPhone` ไม่ว่าใครถาม
 *   (ห้ามใช้ `maskPhone`: เปิดต้น 3 ท้าย 4 ⇒ เบอร์ 7 หลักอ่านได้ครบ) · คนที่เห็นเพราะสวิตช์ "เห็นทุกสาขา" ชื่อผ่าน `maskContactText` ด้วย
 * ระบบสมาชิกที่เปิดสวิตช์ให้ผู้ถามที่จำกัดสาขา ค้นด้วย `listMembers` เท่านั้น: เบอร์บางส่วนของคนสาขาอื่นไม่เจอ · เบอร์เต็มนับเพดาน
 *   — ห้ามเรียกเฉพาะตอนเจอคนสาขาอื่น (ครั้งที่ไม่เจอก็ต้องนับ ไม่งั้นไล่เดาได้ไม่จำกัด)
 */
async function searchMembers(actor: AiActor, tenantId: string, query: string, take: number) {
  let rows = await visibleMembers(actor, tenantId, await memberListCustomers(tenantId, query));
  const strangers = new Set<string>();
  const viewer = memberActorOf(actor);
  if (viewer && isUnitScoped(viewer)) {
    const systems = await tenantDb({ tenantId }).appSystem.findMany({ where: { type: "MEMBER" }, select: { id: true } });
    for (const { id: systemId } of systems) {
      const ctx = { tenantId, systemId, actorUserId: viewer.userId || null };
      if (!(await seesAllBranches(ctx))) continue;
      // กรองสถานะก่อนจำกัดจำนวน (บัญชีที่ปิดแล้วไม่กินโควตา) · เรียกต่อกันทีละครั้ง: คำค้นเดิมภายใน 60 วิ นับเพดานครั้งเดียว (list.ts mayAskStrangers)
      const hits = [];
      for (const status of ["ACTIVE", "SUSPENDED"]) hits.push(...(await listMembers(ctx, viewer, { q: query, take, status })).items);
      const ids = hits.sort((a, b) => (b.lastActivityAt?.getTime() ?? 0) - (a.lastActivityAt?.getTime() ?? 0)).slice(0, take).map((r) => r.id);
      const own = await ownMemberIds(ctx, viewer, ids);
      for (const id of ids) if (own && !own.has(id)) strangers.add(id);
      rows = [...rows.filter((r) => r.memberSystemId !== systemId), ...(await prisma.customer.findMany({ where: { tenantId, memberSystemId: systemId, id: { in: ids } } }))];
    }
    rows.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  }
  // AIGAP2 ▸ บัญชีที่ถูกรวม/ปิดแล้วไม่ใช่ตัวเลือก (id นี้ถูกส่งต่อเป็น memberId ของบิล) — นิยามเดียวกับ matchCustomers ของแต้ม/รางวัล ◂
  return rows.filter((c) => c.status !== "MERGED" && c.status !== "CLOSED").slice(0, take).map(({ phone, ...c }) => ({
    ...c,
    name: c.name && strangers.has(c.id) ? maskContactText(c.name) : c.name,
    phoneMasked: phone || strangers.has(c.id) ? maskStrangerPhone(phone) : null, // คนสาขาอื่นที่ไม่มีเบอร์ = ปิดหมด (ไม่บอกว่าไม่มี)
  }));
}

/**
 * ผู้ติดต่อ CRM ล่าสุดที่ผู้กระทำมองเห็น — ทุกระบบ CRM ของร้าน แต่ละระบบผ่าน `contactWhere` ของ CRM (ตัวเดียวกับหน้าผู้ติดต่อ):
 *   CRM ใหม่ (uiVersion 2) = `crm.contact.read` ผ่าน `crmCan` + OWN/TEAM/ALL + ทีมตามสาขา · CRM รุ่นเดิม = ขอบเขตระบบตามเดิม
 *   (หน้า CRM รุ่นเดิมไม่มีคีย์อ่าน — R-E.14 · `visibleWhere` ของ CRM ตัดสินเอง ไม่เขียนซ้ำที่นี่)
 * ค่าติดต่อ = `maskPiiDeep` ของ CRM: ผู้ช่วยได้เบอร์/อีเมลแบบปิดบังเสมอ แม้เจ้าของร้านถาม (C5.4-B L5-m3 — กติกาเดียวกับ crm_search)
 * คีย์ API ไม่มาถึงที่นี่ (recent_leads ปิดให้คีย์ใน tool-access)
 */
async function visibleCrmLeads(actor: AiActor, tenantId: string, limit: number) {
  const viewer = memberActorOf(actor);
  if (!viewer) return [];
  const systems = await tenantDb({ tenantId }).appSystem.findMany({ where: { type: "CRM" }, select: { id: true } });
  if (systems.length === 0) return [];
  const perSystem = await Promise.all(systems.map((s) => contactWhere({ tenantId, systemId: s.id }, viewer)));
  const rows = await prisma.crmContact.findMany({
    where: { tenantId, archivedAt: null, OR: perSystem },
    orderBy: { createdAt: "desc" },
    take: limit,
    select: { name: true, source: true, phone: true, createdAt: true },
  });
  return crmApi.maskPiiDeep(rows) as typeof rows;
}

/** ผู้กระทำที่เป็นคน/งานภายใน → MemberActor ของโมดูลสมาชิก/CRM · คีย์ API = null (เครื่องมือเขียนมือของ 2 โมดูลนี้ปิดให้คีย์แล้ว) */
function memberActorOf(actor: AiActor) {
  const m = aiActorMembership(actor);
  if (!m) return null;
  return toMemberActor(aiActorUserId(actor) ?? "", { role: m.role, unitAccess: m.role === "OWNER" ? ["*"] : m.unitAccess, permissions: m.permissions });
}

// วันที่แบบปลอดภัย — Invalid Date → null (กัน toISOString throw)
const safeDate = (d: Date | null | undefined): string | null => {
  if (!d || Number.isNaN(d.getTime())) return null;
  return d.toISOString().slice(0, 10);
};

// ── 1) list_systems — ระบบที่ร้านเปิดใช้อยู่ ──
const listSystems: AiTool = {
  def: {
    name: "list_systems",
    description: "List the systems this business currently has enabled (e.g. members, inventory, staff, point of sale).",
    parameters: NO_ARGS,
  },
  async execute(ctx) {
    const systems = await tenantDb({ tenantId: ctx.tenantId }).appSystem.findMany({
      select: { type: true, name: true },
      orderBy: { createdAt: "asc" },
    });
    return JSON.stringify({
      ระบบที่เปิดใช้: systems.map((s) => ({ ชื่อ: s.name, ประเภท: s.type })),
    });
  },
};

// POS P3.9 ▸ R1 มติ 1: sales_summary / sales_by_day / void_sale ย้ายไปทะเบียน op ของ POS (tools-pos.ts · ชื่อเดิม · pos.report.view + สาขา + วันธุรกิจ + หักคืนเงิน) ◂

// ── 3) low_stock — สินค้าใกล้หมด/หมด (คลังสินค้า) ──
const lowStock: AiTool = {
  def: {
    name: "low_stock",
    description: "ดูรายการสินค้าในคลังที่คงเหลือถึงหรือต่ำกว่าจุดสั่งซื้อ (ต้องเติม)",
    parameters: NO_ARGS,
  },
  async execute(ctx) {
    const inv = await findSystem(ctx.tenantId, "INVENTORY");
    if (!inv) return JSON.stringify({ error: "ร้านนี้ยังไม่ได้เปิดระบบสินค้า/บริการ" });

    const items = await invLowStock({ tenantId: ctx.tenantId, systemId: inv.id });
    return JSON.stringify({
      สินค้าใกล้หมด: items.map((i) => ({
        ชื่อ: i.name,
        รหัส: i.sku,
        คงเหลือ: i.onHand,
        จุดสั่งซื้อ: i.reorderPoint,
      })),
    });
  },
};

// ── 4) pending_leaves — ใบลาที่รออนุมัติ (พนักงาน/HR) ──
const pendingLeaves: AiTool = {
  def: {
    name: "pending_leaves",
    description: "ดูใบลาของพนักงานที่ยังรออนุมัติ พร้อมชื่อพนักงานและช่วงวันลา (เฉพาะแชทส่วนตัว)",
    parameters: NO_ARGS,
  },
  async execute(ctx) {
    // HRAPI-10-FIX (F8) ▸ ชื่อ + ประเภทลา (ป่วย) + วันที่ = เรื่องส่วนตัว: ห้องที่มีคนอื่น = ปฏิเสธ · ระบบ HR ของบทสนทนา/ของผู้ถาม ไม่ใช่ระบบแรกของร้านเสมอ ◂
    const shared = await hrSharedChatRefusal(ctx);
    if (shared) return JSON.stringify({ error: shared });
    const hrId = await hrSystemForCaller(ctx, !("all" in leaveListScopeOf(aiActorMembership(ctx.actor), aiActorUserId(ctx.actor))));
    const hr = hrId ? { id: hrId } : null;
    if (!hr) return JSON.stringify({ error: "ร้านนี้ยังไม่ได้เปิดระบบพนักงาน (HR)" });

    // HR H0.7 R10 ▸ R10.3: ขอบเขตแถวตามสมาชิกภาพของผู้ถาม (กติกาเดียวกับหน้าใบลา) — คีย์ API/ผู้ถามที่ไม่มีสมาชิกภาพ ⇒ 0 แถว
    //   (fail closed · ไม่ error) · ผู้ถามที่มีสมาชิกภาพแต่ไม่ใช่ผู้อ่าน/ผู้ตัดสิน ⇒ เฉพาะใบลาของพนักงานที่ผูกกับบัญชีตัวเอง ◂
    const am = aiActorMembership(ctx.actor);
    // HR H1.1 ▸ R4: + ขอบเขตสาขาของผู้ถาม (ผู้จัดการสาขาเห็นเฉพาะสาขาตัวเอง + คนที่ยืมตัวเข้ามา) ◂
    const leaves = am ? await hrPendingLeaves({ tenantId: ctx.tenantId, systemId: hr.id }, 100, leaveListScopeOf(am, aiActorUserId(ctx.actor))) : [];
    return JSON.stringify({
      ใบลารออนุมัติ: leaves.map((l) => ({
        พนักงาน: l.employee?.name ?? "ไม่ทราบชื่อ",
        ประเภท: l.type,
        ตั้งแต่: safeDate(l.fromDate),
        ถึง: safeDate(l.toDate),
        รหัสใบลา: l.id, // HR H0.3 ▸ D14: ให้ hr_decide_leave ใช้ leaveId จากรายการนี้ได้ (เดิมไม่คืน id ⇒ AI อนุมัติใบลาได้แค่ฟลุ๊ก) ◂
        // HF-HR-0 ▸ ไม่คืนเหตุผลการลา (ลาป่วย = ข้อมูลสุขภาพ · ต้องมี hr.leave.read แต่ ToolCtx ไม่รู้ว่าใครถาม ⇒ ปิดไว้เสมอ) ◂
      })),
    });
  },
};

// ── 5) member_count — จำนวนสมาชิก (ระบบสมาชิก) ──
const memberCount: AiTool = {
  def: {
    name: "member_count",
    description: "นับจำนวนสมาชิก (ลูกค้า) ทั้งหมดของร้าน",
    parameters: NO_ARGS,
  },
  async execute(ctx) {
    const member = await findSystem(ctx.tenantId, "MEMBER");
    if (!member) return JSON.stringify({ error: "ร้านนี้ยังไม่ได้เปิดระบบสมาชิก" });

    // Customer ใช้ฟิลด์ memberSystemId — guard inject ให้เองเมื่อส่ง systemId
    const count = await tenantDb({ tenantId: ctx.tenantId, systemId: member.id }).customer.count();
    return JSON.stringify({ จำนวนสมาชิก: count });
  },
};

// ── 5b) customer_search — ค้นหาลูกค้า/สมาชิกจากชื่อ/เบอร์/รหัส (Phase 3 v2 — WO-0022) ──
const customerSearch: AiTool = {
  def: {
    name: "customer_search",
    description:
      "ค้นหาลูกค้า/สมาชิกของร้านจากชื่อ เบอร์โทร หรือรหัสสมาชิก — คืนรายชื่อสูงสุด 10 ราย (ชื่อ เบอร์ ระดับสมาชิก)",
    parameters: {
      type: "object",
      properties: {
        query: { type: "string", description: "คำค้น เช่น ชื่อลูกค้า เบอร์โทร หรือรหัสสมาชิก" },
      },
      required: ["query"],
      additionalProperties: false,
    },
  },
  async execute(ctx, args) {
    const query = String(asRecord(args).query ?? "").trim();
    // CRM C5.5-G1 ▸ เหลือเฉพาะสมาชิกที่ผู้ถามมองเห็น (ขอบเขตสาขาของโมดูลสมาชิก) ◂ · เบอร์ปิดบังเสมอ (searchMembers)
    const rows = await searchMembers(ctx.actor, ctx.tenantId, query, 10);
    return JSON.stringify({
      ลูกค้า: rows.map((c) => ({
        id: c.id, // SEC S3a.1-R2 ▸ R-Z42: memberId สำหรับ pos_create_sale ◂
        ชื่อ: c.name ?? "ไม่ระบุชื่อ",
        เบอร์: c.phoneMasked,
        ระดับ: c.tier,
        รหัสสมาชิก: c.memberCode,
      })),
    });
  },
};

// ── 5d) growth_recommendations — แนะนำระบบที่ควรเปิดเมื่อธุรกิจโต (WO-0033) ──
// กติกา deterministic (ไม่ใช้ LLM ใน tool) — ระบบที่เปิดแล้วห้ามแนะนำซ้ำ:
//   R1: ลูกค้า > 20 คน และยังไม่เปิด MARKETING → แนะนำ MARKETING
//   R2: บิล POS ที่ชำระแล้ว > 50 ใบ และยังไม่เปิด INVENTORY → แนะนำ INVENTORY
//   R3: ลูกค้า > 20 คน และยังไม่เปิด CRM → แนะนำ CRM
const growthRecommendations: AiTool = {
  def: {
    name: "growth_recommendations",
    description:
      "วิเคราะห์ข้อมูลจริงของร้าน (จำนวนลูกค้า / จำนวนบิลขาย) แล้วแนะนำระบบที่ควรเปิดเพิ่มเมื่อธุรกิจเติบโต — คืนรายการคำแนะนำพร้อมเหตุผลภาษาไทย (ระบบที่เปิดไว้แล้วจะไม่ถูกแนะนำซ้ำ)",
    parameters: NO_ARGS,
  },
  async execute(ctx) {
    const { tenantId } = ctx;
    // S1.3b ▸ (รีวิว C1) อ่านข้ามโมดูล: สมาชิก (จำนวนลูกค้า) / POS (จำนวนบิล) ที่เจ้าของปิด ⇒ ไม่นับ + ไม่ใช้กติกาที่อาศัยตัวเลขนั้น + บอกว่าข้าม ◂
    const memberOff = moduleOff(ctx.access, "member");
    const posOff = moduleOff(ctx.access, "pos");
    const skipped = [...(memberOff ? [skippedSectionNote("member")] : []), ...(posOff ? [skippedSectionNote("pos")] : [])];
    // metric ระดับร้าน (รวมทุกระบบย่อย) — ใช้ตัดสินใจเชิงเติบโต · อ่านตรงแบบเดียวกับ resolveSystem ใน proposals
    const [customers, posPaid, systems] = await Promise.all([
      memberOff ? Promise.resolve(0) : prisma.customer.count({ where: { tenantId } }),
      posOff ? Promise.resolve(0) : prisma.posSale.count({ where: { tenantId, status: "PAID", docType: "SALE" } }),
      prisma.appSystem.findMany({ where: { tenantId }, select: { type: true } }),
    ]);
    const open = new Set<SystemType>(systems.map((s) => s.type));

    const rules: { type: SystemType; when: boolean; reason: string }[] = [
      {
        type: "MARKETING",
        when: customers > 20,
        reason: `ร้านมีลูกค้าแล้ว ${customers} คน ถึงเวลาเปิดระบบการตลาดเพื่อทำแคมเปญและส่งข้อความชวนลูกค้ากลับมาซื้อซ้ำ`,
      },
      {
        type: "INVENTORY",
        when: posPaid > 50,
        reason: `มีบิลขายแล้ว ${posPaid} ใบ ควรเปิดระบบคลังเพื่อคุมสต็อกและรู้ตัวเมื่อของใกล้หมด`,
      },
      {
        type: "CRM",
        when: customers > 20,
        reason: `ร้านมีลูกค้าแล้ว ${customers} คน ควรเปิดระบบดูแลลูกค้าเพื่อติดตามดีลและความสัมพันธ์อย่างเป็นระบบ`,
      },
    ];

    const recs = rules
      .filter((r) => r.when && !open.has(r.type))
      .map((r) => ({ ระบบ: r.type, ชื่อ: systemDef(r.type)?.label ?? r.type, เหตุผล: r.reason }));

    const skipNote = skipped.length > 0 ? { ข้าม: skipped } : {};
    if (recs.length === 0) {
      return JSON.stringify({
        คำแนะนำ: [],
        สรุป: "ยังไม่มีคำแนะนำให้เปิดระบบเพิ่มตอนนี้ — ธุรกิจยังไม่ถึงเกณฑ์ หรือเปิดระบบที่จำเป็นครบแล้ว",
        ...skipNote,
      });
    }
    return JSON.stringify({ คำแนะนำ: recs, ...skipNote });
  },
};

// ── 5e) kb_search — ค้นคลังความรู้/นโยบาย/FAQ ของร้าน (WO-0073) ──
// ให้ AI ค้น "ความรู้ร้าน" ก่อนตอบคำถามเฉพาะร้าน (นโยบายคืนสินค้า/เวลาเปิด/เงื่อนไขบริการ ฯลฯ)
// คืนข้อความไทยรวม title+เนื้อหา (ไม่ใช่ JSON) ให้ LLM เอาไปเรียบเรียงตอบจากข้อมูลจริง · ไม่เจอ → "ไม่พบ..." ห้าม throw
const kbSearch: AiTool = {
  def: {
    name: "kb_search",
    description:
      "Search this business's knowledge base (FAQs, policies, procedures, shop-specific know-how). Use it before answering anything specific to this shop — return policy, opening hours, service terms, how-to steps — so the answer comes from real data instead of a guess. Returns matching article titles and excerpts.",
    parameters: {
      type: "object",
      properties: {
        query: { type: "string", description: "Search terms, e.g. returns, opening hours, delivery" },
      },
      required: ["query"],
      additionalProperties: false,
    },
  },
  async execute(ctx, args) {
    const query = String(asRecord(args).query ?? "").trim();
    if (!query) return `ไม่พบข้อมูลในคลังความรู้ — ยังไม่ได้ระบุคำค้น`;
    const hits = await kbSearchArticles({ tenantId: ctx.tenantId }, query, 5);
    if (hits.length === 0) {
      return `ไม่พบข้อมูลในคลังความรู้ของร้านที่ตรงกับ "${query}"`;
    }
    const parts = hits.map(
      (h, i) => `${i + 1}. ${h.title}${h.category ? ` [${h.category}]` : ""}\n${h.snippet}`,
    );
    return `พบ ${hits.length} บทความในคลังความรู้ของร้าน:\n\n${parts.join("\n\n")}`;
  },
};

// ── reward_list_redemptions — ประวัติการแลกรางวัลของร้าน (อ่าน) · 🔴 ห้ามคืน r.code: โค้ดรับของ 6 ตัว ใครถือก็รับของได้ ──
const rewardListRedemptionsTool: AiTool = {
  def: {
    name: "reward_list_redemptions",
    description:
      "ดูประวัติการแลกรางวัลด้วยแต้มของร้าน (ล่าสุดก่อน) — คืนชื่อรางวัล ชื่อลูกค้า แต้มที่ใช้ และสถานะ (รอรับของ/รับแล้ว/ยกเลิก) · ไม่คืนโค้ดรับของ (ใครถือก็รับของได้ — ให้ดูที่หน้าระบบแลกรางวัล)",
    parameters: {
      type: "object",
      properties: {
        limit: { type: "integer", minimum: 1, maximum: 100, description: "จำนวนรายการล่าสุด (ค่าเริ่มต้น 20)" },
      },
      additionalProperties: false,
    },
  },
  async execute(ctx, args) {
    const reward = await findSystem(ctx.tenantId, "REWARD");
    if (!reward) return JSON.stringify({ error: "ร้านนี้ยังไม่ได้เปิดระบบแลกรางวัล" });
    const raw = Number(asRecord(args).limit);
    const limit = Number.isFinite(raw) && raw > 0 ? Math.min(Math.floor(raw), 100) : 20;
    const rows = await rewardListRedemptions(ctx.tenantId, reward.id, limit);
    const STATUS_TH: Record<string, string> = {
      PENDING: "รอรับของ",
      FULFILLED: "รับแล้ว",
      CANCELLED: "ยกเลิก",
    };
    return JSON.stringify({
      ประวัติการแลกรางวัล: rows.map((r) => ({
        รางวัล: r.rewardName,
        ลูกค้า: r.customerName,
        แต้มที่ใช้: r.pointsCost,
        สถานะ: STATUS_TH[r.status] ?? r.status,
        เมื่อ: safeDate(r.createdAt),
      })),
    });
  },
};

// ── action tools (Phase 3.5) — "เสนอ" การกระทำ ไม่ execute · คืน proposal ให้ user ยืนยัน ──
// helper: สร้าง proposal แล้วคืน JSON มาตรฐานให้ LLM (UI แสดง summary + ปุ่มยืนยันจาก proposal นี้)
async function propose(
  ctx: ToolCtx,
  kind: ProposalKind,
  summary: string,
  payload: Record<string, unknown>,
): Promise<string> {
  if (!ctx.conversationId) {
    return JSON.stringify({ error: "ต้องอยู่ในบทสนทนาก่อนจึงจะเสนอการกระทำได้" });
  }
  const p = await createProposal(
    { tenantId: ctx.tenantId },
    { conversationId: ctx.conversationId, kind, summary, payload },
  );
  // waiting: user_confirm = ยังไม่ทำ ต้องรอ user กดยืนยันในการ์ดใต้แชท
  //   สรุปเต็มอยู่ที่ข้อเสนอ (คนอนุมัติอ่าน) — โมเดลได้แค่หัวสั้น
  return JSON.stringify({ proposalId: p.id, summary: summaryHead(summary), waiting: "user_confirm" });
}

const FULL_UNIT_NAME = "ระบุ unitName เป็นชื่อเต็มตรงตัวของสาขา";
const SAME_UNIT_NAME = "ชื่อสาขาซ้ำกัน การพิมพ์ชื่อซ้ำไม่ช่วย — ให้ผู้ใช้เปลี่ยนชื่อสาขาให้ต่างกัน หรือทำรายการจากหน้าของสาขานั้น";

/**
 * AIGAP2 ▸ ตรึงสาขาลงใบ (`payload.unitId` — เซิร์ฟเวอร์ตั้งเอง AI กรอกไม่ได้): คนกดที่เข้าสาขานี้ไม่ได้จะไม่ไหลไปลงสาขาอื่นที่ชื่อเหมือนกัน ·
 *   ร้านหลายสาขาไม่ระบุสาขา/ระบุไม่ตรงตัว = คืน error ชวนระบุ ไม่สร้างใบที่กดไม่ผ่าน · รายชื่อเฉพาะสาขาที่ผู้เสนอเข้าได้ (คีย์ API กลาง = ทุกสาขา) ·
 *   สาขาที่ผู้เสนอเข้าไม่ได้ = คำตอบเดียวกับชื่อที่ไม่มีจริง · ร้านสาขาเดียว = ไม่ปฏิเสธ (คนกดตัดสิน) · `strict` (ขั้นของแผน · สมัครเรียน · ปิดบิลโต๊ะ) = เลือกไม่ได้ทุกกรณีปฏิเสธ ◂
 */
async function pinUnit(ctx: ToolCtx, kind: ProposalKind, payload: Record<string, unknown>, strict = false): Promise<string | null> {
  const r = await chooseUnit(ctx.tenantId, kind, { unitName: payload.unitName }, (id) => seesUnit(ctx.actor, id));
  if (r.unit) payload.unitId = r.unit.id;
  return r.unit || (!strict && r.total <= 1) ? null : JSON.stringify({ error: r.note, suggestion: r.sameName ? SAME_UNIT_NAME : FULL_UNIT_NAME });
}
/** ส่วนท้ายการ์ด: สาขาที่จะลง (ว่าง = ไม่ได้ระบุ) */
const atUnit = (unitName: string) => (unitName ? card` ที่ "${unitName}"` : "");

const ROW_UNIT_PARAM = { type: "string", description: "ชื่อเต็มตรงตัวของสาขา (ระบุเมื่อรหัส/ชื่อเดียวกันมีในหลายสาขา)" } as const;
const PAY_TH: Record<string, string> = { CASH: "เงินสด", TRANSFER: "โอน", PROMPTPAY: "พร้อมเพย์", CARD: "บัตร" };
const ROW_TOOLS: ReadonlySet<string> = new Set<RowTool>(["shop_confirm_order", "shop_refund_order", "school_mark_paid", "ticket_mark_paid"]);
type Fact = { label: string; value: string };
/** ค่าหนึ่งค่าบนการ์ด: บรรทัดเดียว ไม่เกิน 200 ตัวอักษร (ชื่อที่ลูกค้า/AI พิมพ์ต้องไม่ดันยอดเงินหลุดการ์ด) */
const factValue = (v: unknown): string => { const t = cardText(v); return t.length > 200 ? `${t.slice(0, 200)}…` : t; };
/** ค่าที่พบไม่ตรงกับคำที่ขอ (ตรงบางส่วนตัวเดียว) — บอกคำที่ขอ (AI พิมพ์) ต่อท้ายค่าจริงเสมอ · ล้าง ปิดเบอร์ ไม่เกิน 60 ตัวอักษร · ไม่ได้ระบุ/ตรงตัว = ไม่มีบรรทัด */
const askedFact = (label: string, asked: unknown, real: string): Fact[] => {
  const want = String(asked ?? "").trim();
  if (!want || want === real.trim()) return [];
  const t = [...maskName(want)];
  return [{ label, value: t.length > 60 ? `${t.slice(0, 60).join("")}…` : t.join("") }];
};
/** บรรทัดเดียวของ `facts` (summary ของขั้น — แอปแสดงข้อความนี้) */
const factLine = (facts: Fact[]): string => facts.map((f) => `${f.label}: ${f.value}`).join(" · ");
/** ชื่อคนบนการ์ด (คนนอกร้านพิมพ์เองได้ที่หน้าร้านสาธารณะ): `maskName` (บรรทัดเดียว ปิดเบอร์/อีเมล) · เพดานเท่าฟอร์มเว็บ */
const personValue = (name: string): string => { const t = [...maskName(name)]; return t.length > 120 ? `${t.slice(0, 120).join("")}…` : t.join(""); };
/** บรรทัดบนการ์ดของงานที่หาแถว + ช่องที่ตรึงแถว — จากแถวจริงในฐาน · ยอด → วิธีรับเงิน → สาขา → รหัส แล้วชื่อคนท้ายสุดเสมอ (ข้อความในชื่อปลอมยอด/สถานะ/สาขานำหน้าค่าจริงไม่ได้) */
function rowCard(kind: RowTool, payload: Record<string, unknown>, { id, ticket: o, enrollment: e, order: s }: ProposerRow, unit: Fact): { title: string; facts: Fact[]; pin?: Record<string, unknown> } {
  const money = (label: string, satang: number): Fact => ({ label, value: `${bahtText2(satang)} บาท` });
  const by = (type: string): Fact => ({ label: "รับเงินทาง", value: PAY_TH[type] ?? PAY_TH.CASH! });
  if (o) {
    return {
      title: "รับชำระเงินตั๋ว",
      facts: [money("ยอดรับ", o.totalSatang), by(String(payload.payType ?? "CASH")), unit, { label: "ออเดอร์", value: factValue(o.orderNo) }, { label: "งาน", value: factValue(o.eventName) }, { label: "ผู้ซื้อ", value: personValue(o.buyerName) }],
      pin: { orderId: id },
    };
  }
  if (e) {
    return {
      title: "รับชำระค่าเรียน",
      facts: [money("ค่าเรียน", e.priceSatang), by("CASH"), unit, { label: "คอร์ส", value: factValue(e.course) }, { label: "รอบ", value: factValue(e.className) }, { label: "นักเรียน", value: personValue(e.studentName) }], // เส้นนี้บันทึกเป็นเงินสดเสมอ
      pin: id ? { enrollmentId: id } : { fromStep: e.fromStep },
    };
  }
  const refund = kind === "shop_refund_order";
  return {
    title: refund ? "คืนเงินออเดอร์" : "ยืนยันรับเงินออเดอร์",
    facts: [money(refund ? "ยอดคืน" : "ยอดรับ", s?.totalSatang ?? 0), ...(refund ? [] : [by("PROMPTPAY")]), unit, { label: "ออเดอร์", value: factValue(payload.orderCode) }, { label: "ผู้ซื้อ", value: personValue(s?.customerName ?? "") }], // บิลของร้านออนไลน์บันทึกเป็นพร้อมเพย์เสมอ (shop/service.ts confirmOrderPaid)
  };
}
/**
 * AIGAP2 ▸ งานที่หาแถวจากรหัส/ชื่อ: ตรึงสาขาและแถวลง `payload` (คนกดอาจเห็นรหัสเดียวกันของสาขาอื่น · แถวอาจเปลี่ยนระหว่างรอ) และคืนข้อความการ์ด ·
 *   ไม่พบ · อยู่สาขาที่ผู้เสนอเข้าไม่ได้ (คำตอบเดียวกัน) · กำกวม = คืน error (JSON) · `before` = ขั้นก่อนหน้าของแผน:
 *   แถวที่ขั้นก่อนจะสร้างยังไม่มีรหัส = ตรึงแค่สาขา (คอร์ส/ราคาบนการ์ดมาจากตัวเลือกเดียวกับตอนสมัคร) ◂
 */
async function pinRow(ctx: ToolCtx, kind: RowTool, payload: Record<string, unknown>, before: readonly { kind: string; payload: unknown }[] = []): Promise<{ error: string } | { summary: string; facts: Fact[] }> {
  let row: ProposerRow;
  try {
    row = await proposerRow(ctx.tenantId, kind, payload, (id) => seesUnit(ctx.actor, id), before);
  } catch (e) {
    if (e instanceof UnitNotChosen) return { error: JSON.stringify({ error: e.message, suggestion: e.sameName ? SAME_UNIT_NAME : `ตรวจรหัส/ชื่ออีกครั้ง · ถ้าร้านมีหลายสาขา ${FULL_UNIT_NAME}` }) };
    throw e;
  }
  delete payload.unitName; // สาขาอยู่ใน unitId แล้ว
  payload.unitId = row.unitId;
  const { title, facts, pin } = rowCard(kind, payload, row, await unitFact(ctx, row.unitId));
  Object.assign(payload, pin);
  return { summary: `${title} ${factLine(facts)}`, facts };
}
/** บรรทัด "สาขา" จากสาขาที่ตรึง */
async function unitFact(ctx: ToolCtx, unitId: unknown): Promise<Fact> {
  const unit = typeof unitId === "string" ? await prisma.businessUnit.findFirst({ where: { tenantId: ctx.tenantId, id: unitId }, select: { name: true } }) : null;
  return { label: "สาขา", value: factValue(unit?.name ?? "-") };
}
async function proposeRow(ctx: ToolCtx, kind: RowTool, payload: Record<string, unknown>, unitNameArg: unknown): Promise<string> {
  const unitName = String(unitNameArg ?? "").trim();
  const full: Record<string, unknown> = unitName ? { ...payload, unitName } : { ...payload };
  const r = await pinRow(ctx, kind, full);
  return "error" in r ? r.error : propose(ctx, kind, r.summary, full);
}

const NO_SALE_MEMBER = JSON.stringify({ error: "ไม่พบสมาชิกคนนี้ในร้าน", suggestion: "ค้นด้วย customer_search แล้วใช้ id ที่ได้" });
/**
 * สมาชิกที่จะผูกกับบิล (ใบเดี่ยวและขั้นของแผน) — ของร้านนี้ ผู้เสนอมองเห็น (ตัวกรองเดียวกับ customer_search) และหน้าขายยอมให้ผูกที่สาขานี้ (`saleMemberProblem`) ·
 *   ระบุด้วย `memberId` หรือ `memberCode` (ตรงตัว · ตัวค้นเดียวกับแต้ม/รางวัล) มีทั้งคู่ต้องเป็นคนเดียวกัน · ไม่ระบุเลย = null (ช่องว่างล้วน = ปฏิเสธ ไม่ใช่ "ไม่ระบุ") ·
 *   รหัสไม่ซ้ำแค่ในระบบสมาชิกเดียวกัน: ซ้ำข้ามระบบ = คนในระบบที่เชื่อมกับสาขาของบิล · ไม่มีใครอยู่ในระบบนั้น = เหตุจริง (นับเฉพาะคนที่ผู้เสนอมองเห็น) · ไม่ได้ = JSON ของ error
 */
async function saleMember(ctx: ToolCtx, a: { memberId?: unknown; memberCode?: unknown }, unitId: string | undefined): Promise<{ row: { id: string; name: string | null } } | { error: string } | null> {
  const memberId = String(a.memberId ?? "").trim();
  const memberCode = String(a.memberCode ?? "").trim();
  if (!memberId && !memberCode) {
    return a.memberId || a.memberCode ? { error: JSON.stringify({ error: "memberId/memberCode เป็นช่องว่าง จึงไม่รู้ว่าจะผูกสมาชิกคนไหน", suggestion: "ระบุ id จาก customer_search หรือรหัสสมาชิก · ถ้าไม่ผูกสมาชิกให้ตัดช่องนี้ออก" }) } : null;
  }
  const cannot = (why: string) => ({ error: JSON.stringify({ error: why, suggestion: "เปิดบิลแบบไม่ผูกสมาชิก หรือให้ผู้ดูแลระบบสมาชิกแก้เรื่องนี้ก่อน" }) });
  let id = memberId;
  if (memberCode) {
    const systems = await tenantDb({ tenantId: ctx.tenantId }).appSystem.findMany({ where: { type: "MEMBER" }, select: { id: true } });
    const seen = await visibleMembers(ctx.actor, ctx.tenantId, await matchCustomers(ctx.tenantId, systems.map((s) => s.id), { memberCode }));
    const code = cardText(memberCode).slice(0, 60);
    if (seen.length === 0) return { error: JSON.stringify({ error: `ไม่พบสมาชิกรหัส "${code}"`, suggestion: "ตรวจรหัส หรือค้นด้วย customer_search แล้วใช้ id ที่ได้เป็น memberId" }) };
    if (memberId && !seen.some((c) => c.id === memberId)) return { error: JSON.stringify({ error: `memberId กับรหัสสมาชิก "${code}" เป็นคนละคน`, suggestion: "ระบุอย่างใดอย่างหนึ่ง" }) };
    const home = !memberId && seen.length > 1 && unitId ? await systemForUnit(ctx.tenantId, unitId, "MEMBER") : null;
    const pick = home ? seen.filter((c) => c.memberSystemId === home) : seen;
    const why = !memberId && unitId && seen.length > 1 && (!home || pick.length === 0) ? await saleMemberProblem(ctx.tenantId, unitId, seen[0]!) : null;
    if (why) return cannot(why);
    if (!memberId && pick.length !== 1) return { error: JSON.stringify({ error: `รหัสสมาชิก "${code}" มีหลายคน`, suggestion: "ค้นด้วย customer_search แล้วใช้ id ที่ได้เป็น memberId" }) };
    id = memberId || pick[0]!.id;
  }
  const row = await saleMemberRow(ctx.tenantId, id);
  if (!row || row.status === "MERGED" || row.status === "CLOSED" || (await visibleMembers(ctx.actor, ctx.tenantId, [row])).length === 0) return { error: NO_SALE_MEMBER };
  const why = await saleMemberProblem(ctx.tenantId, unitId, row);
  return why ? cannot(why) : { row };
}
/** ยอดของบิลบนการ์ด — มีส่วนลดตามระดับ = สามบรรทัด (ยอดสุทธิ = ที่จะเก็บจริง) · ไม่มี = ไม่มีบรรทัดเพิ่ม */
const discountFacts = (t: SaleTotal): Fact[] =>
  t.discountSatang > 0 ? ([["ยอดเต็ม", t.grossSatang], ["ส่วนลดสมาชิก", t.discountSatang], ["ยอดสุทธิ", t.netSatang]] as const).map(([label, v]) => ({ label, value: `${bahtText2(v)} บาท` })) : [];

type SaleLine = { name: string; qty: number; unitPriceSatang: number };
/** บรรทัดขายที่ตรวจและปัดเป็นจำนวนเต็มแล้ว (ค่าเดียวกับที่ dispatch บันทึก) — ผิด = JSON ของ error · ใช้ทั้งเครื่องมือเดี่ยวและแผน */
function saleLines(raw: unknown): { lines: SaleLine[] } | { error: string } {
  const bad = (error: string, suggestion: string) => ({ error: JSON.stringify({ error, suggestion }) });
  const rawLines = Array.isArray(raw) ? raw : [];
  if (rawLines.length === 0) return bad("ยังไม่มีรายการสินค้าในบิล", "ระบุอย่างน้อย 1 รายการ (ชื่อ จำนวน ราคาต่อหน่วย)");
  const lines: SaleLine[] = [];
  for (const x of rawLines) {
    const l = asRecord(x);
    const name = String(l.name ?? "").trim();
    const qty = Math.round(Number(l.qty));
    const unitPriceSatang = Math.round(Number(l.unitPriceSatang));
    if (!name) return bad("แต่ละรายการต้องมีชื่อสินค้า", "ระบุชื่อสินค้าให้ครบทุกบรรทัด");
    if (!Number.isFinite(qty) || qty <= 0) return bad(`จำนวนของ "${name}" ต้องมากกว่า 0`, "ตรวจจำนวนอีกครั้ง (ต้องเป็นจำนวนเต็มบวก)");
    if (!Number.isFinite(unitPriceSatang) || unitPriceSatang < 0) return bad(`ราคาของ "${name}" ติดลบไม่ได้`, "ตรวจราคาต่อหน่วยอีกครั้ง");
    lines.push({ name, qty, unitPriceSatang });
  }
  return { lines };
}

/**
 * AIGAP2 ▸ สมัครเรียน (ใบเดี่ยวและขั้นของแผน): เลือกสาขา คอร์ส รอบ แล้วตรึงพร้อมราคาลง `payload` · ชื่อ/เบอร์ที่จะบันทึกถูกทำให้เป็นบรรทัดเดียวและมีเพดานเท่าฟอร์มเว็บ ·
 *   การ์ดเรียง ราคา สาขา คอร์ส รอบ (จากฐาน · ลำดับเดียวกับ rowCard) ก่อนเบอร์/ชื่อ (จาก AI · ชื่อท้ายสุด) — ข้อความในชื่อปลอมบรรทัดราคาไม่ได้ ◂
 */
async function pinEnroll(ctx: ToolCtx, payload: Record<string, unknown>): Promise<{ error: string } | { summary: string; facts: Fact[] }> {
  const fail = (error: string) => ({ error: JSON.stringify({ error }) });
  const clean = (v: unknown) => cardText(String(v ?? "").trim().slice(0, 5000).replace(/\s+/g, " ")); // อักขระล่องหนล้วน = ว่าง
  const studentName = clean(payload.studentName);
  const studentPhone = clean(payload.studentPhone);
  if (!String(payload.courseName ?? "").trim()) return fail("ต้องระบุชื่อคอร์ส");
  if (!studentName) return fail("ต้องระบุชื่อนักเรียน");
  if (!studentPhone) return fail("ต้องระบุเบอร์โทรนักเรียน");
  if (studentName.length > 120) return fail("ชื่อนักเรียนยาวเกิน 120 ตัวอักษร");
  if (studentPhone.length > 30) return fail("เบอร์โทรนักเรียนยาวเกิน 30 ตัวอักษร");
  const bad = await pinUnit(ctx, "school_enroll", payload, true);
  if (bad) return { error: bad };
  try {
    const { course, cls } = await enrollTarget(ctx.tenantId, String(payload.unitId), payload);
    const asked = [...askedFact("คอร์สที่ขอ", payload.courseName, course.name), ...askedFact("รอบที่ขอ", payload.className, cls.name)];
    Object.assign(payload, { studentName, studentPhone, courseName: course.name, className: cls.name, courseId: course.id, classId: cls.id, priceSatang: course.priceSatang });
    const facts: Fact[] = [
      { label: "ค่าเรียน", value: `${bahtText2(course.priceSatang)} บาท` },
      await unitFact(ctx, payload.unitId),
      { label: "คอร์ส", value: factValue(course.name) },
      { label: "รอบ", value: factValue(cls.name) },
      { label: "เบอร์ (จะบันทึกตามนี้)", value: factValue(studentPhone) },
      { label: "นักเรียน (จะบันทึกตามนี้)", value: factValue(studentName) },
      ...asked,
    ];
    return { summary: `สมัครเรียน ${factLine(facts)}`, facts };
  } catch (e) {
    if (e instanceof UnitNotChosen) return fail(e.message);
    throw e;
  }
}

/** ช่องที่เซิร์ฟเวอร์ตั้งเองของงานนี้ (AI ใส่มา = ตัดเงียบได้ เพราะเซิร์ฟเวอร์ใส่ค่าจริงให้) — ช่องของงานอื่น = ช่องไม่รู้จัก */
const PINS_OF: Readonly<Record<string, readonly string[]>> = {
  school_enroll: ["courseId", "classId", "priceSatang"],
  school_mark_paid: ["enrollmentId", "fromStep"],
  ticket_mark_paid: ["orderId"],
  pos_create_sale: [UNIT_UNPICKED],
  point_adjust: ["customerId"],
  reward_redeem: ["customerId", "rewardId", "pointsCost"],
  restaurant_close_bill: ["tableId", "sessionId", "totalSatang"],
};
const pinsOf = (kind: string): readonly string[] => [...(ROW_TOOLS.has(kind) || Object.prototype.hasOwnProperty.call(UNIT_KINDS, kind) ? ["unitId"] : []), ...(PINS_OF[kind] ?? [])];
/**
 * AIGAP2 ▸ แถวสมาชิกที่ผู้เสนอใช้ชี้ตัวได้ — ตัวตัดสินเดียวกับ customer_search (`visibleMembers` + กติกาสวิตช์ "เห็นทุกสาขา":
 *   คนสาขาอื่นที่หาด้วยเบอร์/ชื่อ ต้องผ่าน `listMembers` ซึ่งไม่รับเบอร์บางส่วนและนับเพดานการเดา · ระบุรหัสตรงตัว = ไม่ต้อง) ◂
 */
const pickableMembers = (ctx: ToolCtx) => async (found: MemberMatch[], key: MemberKey): Promise<MemberMatch[]> => {
  let rows = await visibleMembers(ctx.actor, ctx.tenantId, found);
  const viewer = memberActorOf(ctx.actor);
  const q = "phone" in key ? key.phone : "name" in key ? key.name : "";
  if (!q || !viewer || !isUnitScoped(viewer)) return rows;
  const systems = await tenantDb({ tenantId: ctx.tenantId }).appSystem.findMany({ where: { type: "MEMBER" }, select: { id: true } });
  for (const { id: systemId } of systems) {
    const mctx = { tenantId: ctx.tenantId, systemId, actorUserId: viewer.userId || null };
    if (!(await seesAllBranches(mctx))) continue;
    const listed = new Set((await listMembers(mctx, viewer, { q, take: 100 })).items.map((r) => r.id)); // เรียกเสมอ แม้ไม่มีแถวตรง (ครั้งที่ไม่เจอก็ต้องนับ)
    const mine = rows.filter((r) => r.memberSystemId === systemId);
    const own = await ownMemberIds(mctx, viewer, mine.map((r) => r.id));
    rows = rows.filter((r) => r.memberSystemId !== systemId || !own || own.has(r.id) || listed.has(r.id));
  }
  return rows;
};
/**
 * AIGAP2 ▸ ปรับแต้ม/แลกรางวัล (ใบเดี่ยวและขั้นของแผน): หาสมาชิก (และรางวัล) ตั้งแต่ตอนเสนอ แล้วตรึง `customerId` (`rewardId` `pointsCost`) ·
 *   การ์ดแสดงคนจริง: รหัสสมาชิกจากฐาน + ชื่อที่ปิดเบอร์ (ท้ายสุด) — ไม่ใช่คำที่ AI พิมพ์ · ไม่พบ/กำกวม = error ไม่สร้างใบ ◂
 */
async function pinMember(ctx: ToolCtx, kind: PointKind, payload: Record<string, unknown>): Promise<{ error: string } | { summary: string; facts: Fact[] }> {
  const fail = (error: string, suggestion?: string) => ({ error: JSON.stringify({ error, ...(suggestion ? { suggestion } : {}) }) });
  const points = kind === "point_adjust";
  const delta = Math.round(Number(payload.delta));
  if (points && (!Number.isInteger(delta) || delta === 0)) return fail("จำนวนแต้มต้องเป็นจำนวนเต็มที่ไม่เท่ากับ 0", "เช่น 50 (แจก) หรือ -20 (หัก)");
  const system = await findSystem(ctx.tenantId, points ? "POINT" : "REWARD");
  if (!system) return fail(points ? "ยังไม่ได้เปิดระบบแต้ม" : "ยังไม่ได้เปิดระบบแลกรางวัล");
  try {
    const reward = points ? null : await rewardTarget(ctx.tenantId, system.id, payload);
    const who = await memberTarget(ctx.tenantId, kind, system.id, payload, pickableMembers(ctx));
    delete payload.customerPhone; // ตัวคนอยู่ใน customerId แล้ว — ไม่เก็บเบอร์/ชื่อที่ AI พิมพ์
    delete payload.customerName;
    Object.assign(payload, { customerId: who.id, memberCode: who.memberCode }, points ? { delta } : { rewardId: reward!.id, rewardName: reward!.name, pointsCost: reward!.pointsCost });
    const n = (v: number) => v.toLocaleString("th-TH");
    const reason = cardText(payload.reason) || NO_POINT_REASON;
    if (points && reason.length > 200) return fail("เหตุผลยาวเกิน 200 ตัวอักษร"); // การ์ดแสดงครบ = ที่บันทึกลงสมุดแต้ม
    if (points) payload.reason = reason;
    const facts: Fact[] = [
      ...(reward ? [{ label: "แต้มที่ใช้", value: `${n(reward.pointsCost)} แต้ม` }, { label: "รางวัล", value: factValue(reward.name) }] : [{ label: delta > 0 ? "แจก" : "หัก", value: `${n(Math.abs(delta))} แต้ม` }]),
      { label: "รหัสสมาชิก", value: factValue(who.memberCode || "-") },
      ...(points ? [{ label: "เหตุผล", value: factValue(reason) }] : []),
      { label: "สมาชิก", value: personValue(who.name ?? "ไม่ระบุชื่อ") },
    ];
    return { summary: `${points ? "ปรับแต้ม" : "แลกรางวัล"} ${factLine(facts)}`, facts };
  } catch (e) {
    if (e instanceof UnitNotChosen) return fail(e.message);
    throw e;
  }
}

/** AIGAP2 ▸ ปิดบิลโต๊ะ (ใบเดี่ยวและขั้นของแผน · เลือกสาขาแล้ว): หาโต๊ะและบิลที่ค้างตั้งแต่ตอนเสนอ แล้วตรึงโต๊ะ/รอบบิล/ยอด — การ์ดเขียนชื่อโต๊ะจริงและยอดจริง ◂ */
async function pinTable(ctx: ToolCtx, payload: Record<string, unknown>): Promise<{ error: string } | { summary: string; facts: Fact[] }> {
  try {
    const { table, session, totalSatang } = await tableTarget(ctx.tenantId, String(payload.unitId), payload);
    const asked = askedFact("ที่ขอ", payload.tableName, table.name);
    Object.assign(payload, { tableName: table.name, tableId: table.id, sessionId: session.id, totalSatang });
    const facts: Fact[] = [{ label: "ยอด", value: `${bahtText2(totalSatang)} บาท` }, { label: "รับเงินทาง", value: PAY_TH[String(payload.payMethod)] ?? PAY_TH.CASH! }, await unitFact(ctx, payload.unitId), { label: "โต๊ะ", value: factValue(table.name) }, ...asked];
    return { summary: `ปิดบิลโต๊ะ ${factLine(facts)}`, facts };
  } catch (e) {
    if (e instanceof UnitNotChosen) return { error: JSON.stringify({ error: e.message }) };
    throw e;
  }
}

const SALE_LINE_FIELDS: readonly string[] = ["name", "qty", "unitPriceSatang"];
/**
 * ช่องที่งานนี้ไม่รู้จัก = ปฏิเสธพร้อมบอกช่องที่ใช้ได้ (ตัดเงียบ = คูปองไม่จำกัดครั้ง/ต้นทุนหาย/บันทึกเงินสดทั้งที่สั่งโอน โดยไม่มีใครรู้) ·
 *   ช่องที่เซิร์ฟเวอร์ตั้งเองของงานนี้ (`pinsOf`) และช่องว่าง = ไม่นับ
 */
function unknownFields(step: number, kind: string, raw: Record<string, unknown>): string | null {
  const extra = (o: Record<string, unknown>, ok: readonly string[]) => Object.keys(o).filter((k) => !ok.includes(k) && o[k] !== undefined && o[k] !== null && o[k] !== "");
  const no = (where: string, bad: string[], ok: readonly string[]) =>
    JSON.stringify({ error: `ขั้นที่ ${step} (${cardText(kind)})${where}: ไม่รู้จักช่อง ${bad.slice(0, 5).map((k) => `"${cardText(k).slice(0, 60)}"`).join(", ")}`, suggestion: `ใช้ได้เฉพาะช่อง ${ok.join(", ")} (จำนวนเงินเป็นสตางค์)` });
  const bad = extra(raw, [...PLAN_FIELDS[kind]!, ...pinsOf(kind)]);
  if (bad.length > 0) return no("", bad, PLAN_FIELDS[kind]!);
  const lines = kind === "pos_create_sale" && Array.isArray(raw.lines) ? raw.lines : [];
  const badLine = [...new Set(lines.flatMap((l) => extra(asRecord(l), SALE_LINE_FIELDS)))];
  return badLine.length > 0 ? no(" รายการสินค้า", badLine, SALE_LINE_FIELDS) : null;
}

/** ช่องของขั้นที่ dispatch ใช้จริง (PLAN_FIELDS) ด้วยค่าที่จะถูกบันทึกจริง — pin ที่ AI ใส่เอง ถูกทิ้ง (ช่องไม่รู้จักถูกปฏิเสธไปก่อนแล้ว) */
function planPayload(kind: string, raw: Record<string, unknown>): Record<string, unknown> {
  const p = Object.fromEntries(PLAN_FIELDS[kind]!.filter((k) => raw[k] !== undefined && raw[k] !== null && raw[k] !== "").map((k) => [k, raw[k]]));
  const known = (v: unknown, ok: readonly string[]) => (typeof v === "string" && ok.includes(v) ? v : "CASH"); // วิธีที่ไม่รู้จัก = เงินสด (แบบ dispatch)
  if (kind === "pos_create_sale") {
    p.payType = known(raw.payType, ["TRANSFER", "PROMPTPAY"]);
  }
  if (kind === "restaurant_close_bill") p.payMethod = known(raw.payMethod, ["TRANSFER", "PROMPTPAY"]);
  if (kind === "ticket_mark_paid") p.payType = known(raw.payType, Object.keys(PAY_TH));
  return p;
}

/**
 * AIGAP2 ▸ ขั้นของแผนได้การตรึงเท่าใบเดี่ยว: เก็บเฉพาะช่องที่ใช้จริง (`planPayload`) แล้วเลือกสาขา/แถวด้วยสิทธิ์ผู้เสนอ ·
 *   เลือกไม่ได้ = ข้อความเดียวกับเครื่องมือเดี่ยว (ไม่สร้างแผน) · งานรับ/คืนเงินและการสมัครเรียน: เซิร์ฟเวอร์เขียนบรรทัดค่าจริงแทนข้อความของ AI (`facts`) ◂
 */
type PlanStepDraft = { kind: string; summary: string; payload: Record<string, unknown>; facts?: Fact[]; pinned?: boolean };
async function pinPlanSteps(ctx: ToolCtx, steps: PlanStepDraft[]): Promise<string | null> {
  for (const [i, st] of steps.entries()) {
    if (!Object.prototype.hasOwnProperty.call(PLAN_FIELDS, st.kind)) continue;
    const unknown = unknownFields(i + 1, st.kind, st.payload);
    if (unknown) return unknown;
    st.payload = planPayload(st.kind, st.payload);
    st.pinned = true;
    const tell = (facts: Fact[]) => Object.assign(st, { facts, summary: factLine(facts) });
    if (ROW_TOOLS.has(st.kind) || st.kind === "school_enroll") {
      const r = st.kind === "school_enroll" ? await pinEnroll(ctx, st.payload) : await pinRow(ctx, st.kind as RowTool, st.payload, steps.slice(0, i));
      if ("error" in r) return r.error;
      tell(r.facts);
      continue;
    }
    if (st.kind === "point_adjust" || st.kind === "reward_redeem") {
      const r = await pinMember(ctx, st.kind, st.payload);
      if ("error" in r) return r.error;
      tell(r.facts);
      continue;
    }
    if (!Object.prototype.hasOwnProperty.call(UNIT_KINDS, st.kind)) continue;
    if (st.kind === "pos_create_sale") {
      const sale = saleLines(st.payload.lines);
      if ("error" in sale) return sale.error;
      st.payload.lines = sale.lines;
    }
    const bad = await pinUnit(ctx, st.kind as ProposalKind, st.payload, true);
    if (bad) return bad;
    if (st.kind === "pos_create_sale") {
      const cust = await saleMember(ctx, st.payload, String(st.payload.unitId));
      if (cust && "error" in cust) return cust.error;
      delete st.payload.memberCode; // ตัวคนอยู่ใน memberId แล้ว
      if (cust) {
        // FOLLOW2 ▸ บิลที่ผูกสมาชิก: ตรึงยอดสุทธิ (หลังส่วนลดตามระดับ) และเซิร์ฟเวอร์เขียนการ์ดเอง — ยอดในข้อความของ AI ไม่รู้ส่วนลด ◂
        const lines = st.payload.lines as SaleLine[];
        const total = await saleTotal(ctx.tenantId, String(st.payload.unitId), cust.row.id, lines);
        Object.assign(st.payload, { memberId: cust.row.id, totalSatang: total.netSatang });
        const sums = discountFacts(total);
        tell([
          ...(sums.length > 0 ? sums : [{ label: "ยอด", value: `${bahtText2(total.netSatang)} บาท` }]),
          { label: "รับเงินทาง", value: PAY_TH[String(st.payload.payType)] ?? PAY_TH.CASH! },
          await unitFact(ctx, st.payload.unitId),
          { label: "สมาชิก", value: personValue(cust.row.name?.trim() || "สมาชิก") },
          ...lines.map((l) => ({ label: "รายการ", value: `${factValue(l.name)} ${l.qty.toLocaleString("th-TH")} × ${bahtText2(l.unitPriceSatang)} = ${bahtText2(l.qty * l.unitPriceSatang)} บาท` })),
        ]);
      }
    }
    if (st.kind === "restaurant_close_bill") {
      const r = await pinTable(ctx, st.payload);
      if ("error" in r) return r.error;
      tell(r.facts);
    }
  }
  return null;
}

/** การ์ดยืนยันต้องแสดงเนื้อหาบทความทั้งหมดที่จะถูกเขียน (ไม่ตัด) — ยาวเกินที่กล่องรออนุมัติแสดง ⇒ ด่าน "อ่านเต็มก่อนอนุมัติ" ทำงานเอง */
const kbArticleSummary = (head: string, body: string, category: string | null) => `${cardText(head)}${category ? `\nหมวด: ${cardText(category)}` : ""}\nเนื้อหา: ${cardBody(body)}`;

// ── 6) inventory_receive — เสนอรับสินค้าเข้าคลัง ──
const inventoryReceive: AiTool = {
  action: true,
  def: {
    name: "inventory_receive",
    description:
      "เสนอการรับสินค้าเข้าคลัง (ยังไม่ทำทันที — สร้างข้อเสนอให้ผู้ใช้กดยืนยันก่อน) ระบุ sku, จำนวน และต้นทุนต่อหน่วยเป็นบาทถ้ามี",
    parameters: {
      type: "object",
      properties: {
        sku: { type: "string", description: "รหัสสินค้า (SKU)" },
        qty: { type: "integer", minimum: 1, description: "จำนวนที่รับเข้า" },
        costBaht: { type: "number", minimum: 0, description: "ต้นทุนต่อหน่วยเป็นบาท (ถ้ามี)" },
      },
      required: ["sku", "qty"],
      additionalProperties: false,
    },
  },
  async execute(ctx, args) {
    const a = asRecord(args);
    const sku = String(a.sku ?? "").trim();
    const qty = Math.floor(Number(a.qty));
    if (!sku || !Number.isFinite(qty) || qty <= 0) {
      return JSON.stringify({ error: "ต้องระบุรหัสสินค้าและจำนวนที่ถูกต้อง (มากกว่า 0)" });
    }
    const costBaht = Number(a.costBaht);
    // validate-explain: ต้นทุนติดลบไม่สมเหตุสมผล → อธิบาย ไม่สร้าง proposal
    if (a.costBaht !== undefined && Number.isFinite(costBaht) && costBaht < 0) {
      return JSON.stringify({ error: "ต้นทุนต่อหน่วยติดลบไม่ได้", suggestion: "ตรวจตัวเลขต้นทุนอีกครั้ง หรือเว้นว่างถ้าไม่ทราบ" });
    }
    const hasCost = Number.isFinite(costBaht) && costBaht >= 0;
    const payload: Record<string, unknown> = { sku, qty };
    if (hasCost) payload.costSatang = Math.round(costBaht * 100);
    const summary =
      `รับสินค้ารหัส ${cardText(sku)} เข้าคลัง ${qty} หน่วย` + (hasCost ? ` (ต้นทุน ${costBaht} บาท/หน่วย)` : "");
    return propose(ctx, "inventory_receive", summary, payload);
  },
};

// ── 7) hr_decide_leave — เสนออนุมัติ/ไม่อนุมัติใบลา ──
const hrDecideLeave: AiTool = {
  action: true,
  def: {
    name: "hr_decide_leave",
    description:
      "เสนอการอนุมัติหรือไม่อนุมัติใบลาของพนักงาน (ยังไม่ทำทันที — สร้างข้อเสนอให้ผู้ใช้ยืนยันก่อน) ระบุ leaveId และ decision (APPROVED หรือ REJECTED). ดู leaveId ได้จากเครื่องมือ pending_leaves",
    parameters: {
      type: "object",
      properties: {
        leaveId: { type: "string", description: "รหัสใบลา" },
        decision: { type: "string", enum: ["APPROVED", "REJECTED"], description: "ผลการพิจารณา" },
      },
      required: ["leaveId", "decision"],
      additionalProperties: false,
    },
  },
  async execute(ctx, args) {
    const a = asRecord(args);
    const leaveId = String(a.leaveId ?? "").trim();
    const decision = a.decision === "REJECTED" ? "REJECTED" : "APPROVED";
    if (!leaveId) return JSON.stringify({ error: "ต้องระบุรหัสใบลา" });
    // เติมชื่อพนักงานในสรุปถ้าหาเจอ (best-effort — ไม่เจอก็ใช้รหัสแทน)
    const who = await employeeNameForLeave(ctx.tenantId, leaveId);
    const verb = decision === "APPROVED" ? "อนุมัติ" : "ไม่อนุมัติ";
    const summary = who ? card`${verb}ใบลาของ ${who}` : card`${verb}ใบลา (รหัส ${leaveId})`;
    return propose(ctx, "hr_decide_leave", summary, { leaveId, decision });
  },
};

// ── 8) marketing_create_campaign — เสนอสร้างแคมเปญ (ฉบับร่างเสมอ) ──
const marketingCreateCampaign: AiTool = {
  action: true,
  def: {
    name: "marketing_create_campaign",
    description:
      "เสนอการสร้างแคมเปญการตลาดเป็นฉบับร่าง (ยังไม่ส่งจริง — สร้างข้อเสนอให้ผู้ใช้ยืนยันก่อน แล้วผู้ใช้กดส่งเองในระบบ) ระบุ name และ channel (เช่น LINE/SMS/EMAIL)",
    parameters: {
      type: "object",
      properties: {
        name: { type: "string", description: "ชื่อแคมเปญ" },
        channel: { type: "string", description: "ช่องทางส่ง เช่น LINE, SMS, EMAIL" },
      },
      required: ["name", "channel"],
      additionalProperties: false,
    },
  },
  async execute(ctx, args) {
    const a = asRecord(args);
    const name = String(a.name ?? "").trim();
    const channel = String(a.channel ?? "").trim() || "LINE";
    if (!name) return JSON.stringify({ error: "ต้องระบุชื่อแคมเปญ" });
    const summary = card`สร้างแคมเปญ "${name}" ผ่านช่องทาง ${channel} (ฉบับร่าง — ยังไม่ส่ง)`;
    return propose(ctx, "marketing_create_campaign", summary, { name, channel });
  },
};

// ── 9) member_create — เสนอสมัครสมาชิกให้ลูกค้า (Phase 3 v2 — WO-0022) ──
const memberCreate: AiTool = {
  action: true,
  def: {
    name: "member_create",
    description:
      "เสนอการสมัครสมาชิกให้ลูกค้าใหม่ (ยังไม่ทำทันที — สร้างข้อเสนอให้ผู้ใช้กดยืนยันก่อน) ระบุชื่อ และเบอร์โทร/อีเมลถ้ามี",
    parameters: {
      type: "object",
      properties: {
        name: { type: "string", description: "ชื่อลูกค้า" },
        phone: { type: "string", description: "เบอร์โทร (ถ้ามี)" },
        email: { type: "string", description: "อีเมล (ถ้ามี)" },
      },
      required: ["name"],
      additionalProperties: false,
    },
  },
  async execute(ctx, args) {
    const a = asRecord(args);
    const name = String(a.name ?? "").trim();
    const phone = String(a.phone ?? "").trim();
    const email = String(a.email ?? "").trim();
    if (!name) return JSON.stringify({ error: "ต้องระบุชื่อลูกค้า" });
    const payload: Record<string, unknown> = { name };
    if (phone) payload.phone = phone;
    if (email) payload.email = email;
    const contact = phone ? ` (เบอร์ ${phone})` : email ? ` (อีเมล ${email})` : "";
    const summary = card`สมัครสมาชิกให้ '${name}'${contact}`;
    return propose(ctx, "member_create", summary, payload);
  },
};

// ── reward_redeem — เสนอแลกรางวัลด้วยแต้มแทนสมาชิก (WO Wave1-A) ──
const rewardRedeem: AiTool = {
  action: true,
  def: {
    name: "reward_redeem",
    description:
      "เสนอการแลกรางวัลด้วยแต้มให้สมาชิก (ยังไม่ทำทันที — สร้างข้อเสนอให้ผู้ใช้กดยืนยันก่อน) ระบุชื่อรางวัล (rewardName) และตัวระบุสมาชิก: รหัสสมาชิก (memberCode) หรือเบอร์โทร (customerPhone) หรือชื่อ (customerName) อย่างใดอย่างหนึ่ง",
    parameters: {
      type: "object",
      properties: {
        rewardName: { type: "string", description: "ชื่อรางวัลที่จะแลก" },
        memberCode: { type: "string", description: "รหัสสมาชิก 6 ตัว (แม่นสุด ถ้ามี)" },
        customerPhone: { type: "string", description: "เบอร์โทรสมาชิก (ถ้าไม่ทราบรหัส)" },
        customerName: { type: "string", description: "ชื่อสมาชิก (ถ้าไม่ทราบรหัส/เบอร์)" },
      },
      required: ["rewardName"],
      additionalProperties: false,
    },
  },
  async execute(ctx, args) {
    const a = asRecord(args);
    const rewardName = String(a.rewardName ?? "").trim();
    if (!rewardName) return JSON.stringify({ error: "ต้องระบุชื่อรางวัลที่จะแลก" });
    const memberCode = String(a.memberCode ?? "").trim();
    const customerPhone = String(a.customerPhone ?? "").trim();
    const customerName = String(a.customerName ?? "").trim();
    if (!memberCode && !customerPhone && !customerName) {
      return JSON.stringify({ error: "ต้องระบุรหัสสมาชิก เบอร์โทร หรือชื่อสมาชิกอย่างใดอย่างหนึ่ง" });
    }
    const payload: Record<string, unknown> = { rewardName };
    if (memberCode) payload.memberCode = memberCode;
    if (customerPhone) payload.customerPhone = customerPhone;
    if (customerName) payload.customerName = customerName;
    const r = await pinMember(ctx, "reward_redeem", payload); // AIGAP2 ◂
    return "error" in r ? r.error : propose(ctx, "reward_redeem", r.summary, payload);
  },
};

// ── 10) open_system — เสนอเปิดระบบใหม่ให้ร้าน (WO-0033) ──
// validate type กับทะเบียน systems.ts ก่อนเสนอ (ต้องเป็น feature ที่เปิดให้ใช้งาน) · เปิดจริงเมื่อ user ยืนยัน
const openSystem: AiTool = {
  action: true,
  def: {
    name: "open_system",
    description:
      "Propose enabling a new system for this business. Does not enable it immediately — creates a proposal the user must confirm. Set type to a system code such as MARKETING, INVENTORY, CRM, HR; name is optional.",
    parameters: {
      type: "object",
      properties: {
        type: { type: "string", description: "System code to enable, e.g. MARKETING, INVENTORY, CRM, HR" },
        name: { type: "string", description: "Display name; defaults to the standard Thai name if omitted" },
      },
      required: ["type"],
      additionalProperties: false,
    },
  },
  async execute(ctx, args) {
    const a = asRecord(args);
    const type = String(a.type ?? "").trim().toUpperCase();
    const def = systemDef(type);
    if (!def || !AVAILABLE_FEATURE.has(type as SystemType)) {
      return JSON.stringify({
        error: `เปิดระบบ "${type}" ไม่ได้ — ไม่พบระบบนี้ในทะเบียน หรือยังไม่เปิดให้ใช้งาน`,
      });
    }
    const name = String(a.name ?? "").trim();
    const payload: Record<string, unknown> = { type };
    if (name) payload.name = name;
    const summary = card`เปิดระบบ${def.label}ให้ร้านคุณ${name ? ` (ชื่อ: ${name})` : ""}`;
    return propose(ctx, "open_system", summary, payload);
  },
};

// ── 11) inventory_create_item — เสนอเพิ่มสินค้าใหม่เข้าคลัง (WO-0045) ──
const inventoryCreateItem: AiTool = {
  action: true,
  def: {
    name: "inventory_create_item",
    description:
      "เสนอการเพิ่มสินค้าใหม่เข้าคลัง (ยังไม่ทำทันที — สร้างข้อเสนอให้ผู้ใช้กดยืนยันก่อน) ระบุ sku, ชื่อสินค้า และจุดสั่งซื้อ/ต้นทุนต่อหน่วยเป็นบาทถ้ามี — ยอดคงเหลือเริ่มต้นเป็น 0 (รับของเข้าจริงผ่านการรับสินค้า)",
    parameters: {
      type: "object",
      properties: {
        sku: { type: "string", description: "รหัสสินค้า (SKU)" },
        name: { type: "string", description: "ชื่อสินค้า" },
        reorderPoint: { type: "integer", minimum: 0, description: "จุดสั่งซื้อ (แจ้งเตือนเมื่อต่ำกว่านี้) ถ้ามี" },
        costBaht: { type: "number", minimum: 0, description: "ต้นทุนต่อหน่วยเป็นบาท (ถ้ามี)" },
      },
      required: ["sku", "name"],
      additionalProperties: false,
    },
  },
  async execute(ctx, args) {
    const a = asRecord(args);
    const sku = String(a.sku ?? "").trim();
    const name = String(a.name ?? "").trim();
    if (!sku || !name) return JSON.stringify({ error: "ต้องระบุรหัสสินค้าและชื่อสินค้า" });
    const payload: Record<string, unknown> = { sku, name };
    const reorderPoint = Number(a.reorderPoint);
    if (Number.isFinite(reorderPoint) && reorderPoint >= 0) payload.reorderPoint = Math.floor(reorderPoint);
    const costBaht = Number(a.costBaht);
    if (Number.isFinite(costBaht) && costBaht >= 0) payload.costSatang = Math.round(costBaht * 100);
    const summary = card`เพิ่มสินค้าใหม่ "${name}" (รหัส ${sku}) เข้าคลัง`;
    return propose(ctx, "inventory_create_item", summary, payload);
  },
};

// ── 12) inventory_adjust — เสนอปรับยอดสต็อกเป็นค่านับจริง (WO-0045) ──
const inventoryAdjust: AiTool = {
  action: true,
  def: {
    name: "inventory_adjust",
    description:
      "เสนอการปรับยอดคงเหลือของสินค้าในคลังให้ตรงกับที่นับจริง (ยังไม่ทำทันที — สร้างข้อเสนอให้ผู้ใช้กดยืนยันก่อน) ระบุ sku และ newQty (ยอดที่นับได้จริง)",
    parameters: {
      type: "object",
      properties: {
        sku: { type: "string", description: "รหัสสินค้า (SKU)" },
        newQty: { type: "integer", description: "ยอดคงเหลือใหม่ที่นับได้จริง" },
        note: { type: "string", description: "หมายเหตุ เช่น สาเหตุการปรับ (ถ้ามี)" },
      },
      required: ["sku", "newQty"],
      additionalProperties: false,
    },
  },
  async execute(ctx, args) {
    const a = asRecord(args);
    const sku = String(a.sku ?? "").trim();
    const newQty = Math.round(Number(a.newQty));
    if (!sku || !Number.isFinite(newQty)) {
      return JSON.stringify({ error: "ต้องระบุรหัสสินค้าและยอดคงเหลือใหม่ที่ถูกต้อง" });
    }
    // validate-explain: ยอดติดลบทำไม่ได้ → อธิบาย + เสนอทางออก ไม่สร้าง proposal
    if (newQty < 0) {
      return JSON.stringify({ error: "ปรับสต็อกเป็นจำนวนติดลบไม่ได้", suggestion: "ต้องการตั้งเป็น 0 ไหม?" });
    }
    const note = String(a.note ?? "").trim();
    const payload: Record<string, unknown> = { sku, newQty };
    if (note) payload.note = note;
    // ดึงยอดคงเหลือปัจจุบัน + ชื่อสินค้า เพื่อทำสรุปที่อ่านเข้าใจง่าย (best-effort — ไม่เจอก็ใช้ sku)
    let label = sku;
    let fromText = "";
    const inv = await findSystem(ctx.tenantId, "INVENTORY");
    if (inv) {
      const item = await tenantDb({ tenantId: ctx.tenantId, systemId: inv.id }).invItem.findFirst({
        where: { sku },
        select: { name: true, onHand: true },
      });
      if (item) {
        label = item.name;
        fromText = `จาก ${item.onHand} `;
      }
    }
    const summary = card`ปรับสต็อก "${label}" ${fromText}→ ${newQty}${note ? ` (${note})` : ""}`;
    return propose(ctx, "inventory_adjust", summary, payload);
  },
};

// ── 13) hr_create_employee — เสนอเพิ่มพนักงานใหม่ (WO-0045) ──
const hrCreateEmployee: AiTool = {
  action: true,
  def: {
    name: "hr_create_employee",
    description:
      "เสนอการเพิ่มพนักงานใหม่เข้าระบบพนักงาน (ยังไม่ทำทันที — สร้างข้อเสนอให้ผู้ใช้กดยืนยันก่อน) ระบุชื่อ และตำแหน่งถ้ามี",
    parameters: {
      type: "object",
      properties: {
        name: { type: "string", description: "ชื่อพนักงาน" },
        position: { type: "string", description: "ตำแหน่งงาน (ถ้ามี)" },
      },
      required: ["name"],
      additionalProperties: false,
    },
  },
  async execute(ctx, args) {
    const a = asRecord(args);
    // HRAPI-24-FIX ▸ F7: เลิกยื่นแล้ว (ใช้ hr_employees_create) — เหลือไว้ให้บทสนทนาเก่าเรียกได้ · ไม่รับเบอร์โทร (การ์ดไม่เคยแสดง) · คีย์ API ใช้ไม่ได้ ◂
    if (ctx.actor.kind === "apiKey") return JSON.stringify({ error: "คีย์ API ใช้เครื่องมือนี้ไม่ได้แล้ว — ใช้ hr_employees_create แทน" });
    const name = String(a.name ?? "").trim();
    if (!name) return JSON.stringify({ error: "ต้องระบุชื่อพนักงาน" });
    const position = String(a.position ?? "").trim();
    if (a.phone !== undefined && a.phone !== null && String(a.phone).trim()) return JSON.stringify({ error: "เพิ่มเบอร์โทรผ่านผู้ช่วยไม่ได้ — เสนอโดยไม่ใส่เบอร์ แล้วกรอกเบอร์ที่หน้าทะเบียนพนักงาน" });
    const payload: Record<string, unknown> = { name };
    if (position) payload.position = position;
    const summary = card`เพิ่มพนักงานใหม่ "${name}"${position ? ` (${position})` : ""}`;
    return propose(ctx, "hr_create_employee", summary, payload);
  },
};

// ── 14) coupon_create — เสนอสร้างคูปองส่วนลด (WO-0045) ──
const couponCreate: AiTool = {
  action: true,
  def: {
    name: "coupon_create",
    description:
      "เสนอการสร้างคูปองส่วนลด (ยังไม่ทำทันที — สร้างข้อเสนอให้ผู้ใช้กดยืนยันก่อน) ระบุ code, type (PERCENT=ลดเป็นเปอร์เซ็นต์ หรือ FIXED=ลดเป็นบาท), percent (ถ้า PERCENT), valueBaht (ถ้า FIXED) และ maxUses (จำกัดจำนวนครั้งใช้) ถ้ามี",
    parameters: {
      type: "object",
      properties: {
        code: { type: "string", description: "โค้ดคูปอง (A-Z 0-9 - _ อย่างน้อย 3 ตัว)" },
        type: { type: "string", enum: ["PERCENT", "FIXED"], description: "ชนิดส่วนลด" },
        percent: { type: "integer", minimum: 1, maximum: 100, description: "เปอร์เซ็นต์ที่ลด (ถ้า type=PERCENT)" },
        valueBaht: { type: "number", minimum: 0, description: "มูลค่าที่ลดเป็นบาท (ถ้า type=FIXED)" },
        maxUses: { type: "integer", minimum: 1, description: "จำกัดจำนวนครั้งที่ใช้ได้ทั้งหมด (ถ้ามี)" },
      },
      required: ["code", "type"],
      additionalProperties: false,
    },
  },
  async execute(ctx, args) {
    const a = asRecord(args);
    const code = String(a.code ?? "").trim();
    const type = a.type === "FIXED" ? "FIXED" : "PERCENT";
    if (!code) return JSON.stringify({ error: "ต้องระบุโค้ดคูปอง" });
    const payload: Record<string, unknown> = { code, type };
    const percent = Math.round(Number(a.percent));
    const valueBaht = Number(a.valueBaht);
    // validate-explain: ค่าส่วนลดต้องสมเหตุสมผลก่อนเสนอ
    if (type === "PERCENT" && a.percent !== undefined && Number.isFinite(percent) && (percent < 1 || percent > 100)) {
      return JSON.stringify({ error: "ส่วนลดเป็นเปอร์เซ็นต์ต้องอยู่ระหว่าง 1-100", suggestion: "ระบุเปอร์เซ็นต์ใหม่ เช่น 10 หรือ 20" });
    }
    if (type === "FIXED" && a.valueBaht !== undefined && Number.isFinite(valueBaht) && valueBaht < 0) {
      return JSON.stringify({ error: "มูลค่าส่วนลดติดลบไม่ได้", suggestion: "ระบุจำนวนบาทที่มากกว่า 0" });
    }
    if (type === "PERCENT") {
      if (Number.isFinite(percent)) payload.percent = percent;
    } else if (Number.isFinite(valueBaht) && valueBaht >= 0) {
      payload.valueSatang = Math.round(valueBaht * 100);
    }
    const maxUses = Math.round(Number(a.maxUses));
    if (Number.isFinite(maxUses) && maxUses > 0) payload.usageLimit = maxUses;
    const discountText =
      type === "PERCENT"
        ? `ลด ${Number.isFinite(percent) ? percent : "?"}%`
        : `ลด ${Number.isFinite(valueBaht) ? valueBaht : "?"} บาท`;
    const summary = card`สร้างคูปอง "${code}" (${discountText})`;
    return propose(ctx, "coupon_create", summary, payload);
  },
};

// ── kanban_* — เครื่องมือบอร์ดงานทั้งชุด (K1.15) ──
// ย้ายไป `tools-kanban.ts` แล้ว: generate จากทะเบียน op ของ REST (`KANBAN_OPS`) ทั้ง 16 ตัว
// (เดิมมี 3 ตัวเขียนมือที่นี่: kanban_create_board · kanban_create_card · kanban_my_tasks —
//  ชื่อเดิมยังอยู่ครบ แต่สคีมา/ตรรกะมาจากทะเบียนเดียวกับ REST แล้ว ไม่ใช่โค้ดคู่ขนาน)
// 🔴 ข้อเสนอ kind รุ่นเก่า `kanban_create_board`/`kanban_create_card` ยังทำงานได้ใน proposals.ts
//    (ของที่ค้างอยู่ก่อน K1.15 ต้องกดยืนยันได้ต่อ)

// ── 16) record_expense — เสนอบันทึกค่าใช้จ่าย/ใบเสร็จเข้าบัญชี (feedback เจ้าของ #4) ──
// ใช้หลัง AI อ่านใบเสร็จจากรูป → เสนอบันทึกเป็นค่าใช้จ่าย (DRAFT) ให้ user ยืนยันก่อน
const recordExpense: AiTool = {
  action: true,
  def: {
    name: "record_expense",
    description:
      "เสนอบันทึกค่าใช้จ่าย/ใบเสร็จเข้าบัญชี (ยังไม่ทำทันที — สร้างข้อเสนอให้ผู้ใช้กดยืนยันก่อน) เหมาะกับการอ่านใบเสร็จจากรูปแล้วบันทึกเป็นค่าใช้จ่าย ระบุ note (รายละเอียดว่าเป็นค่าอะไร), amountSatang (ยอดเงินรวมเป็นสตางค์ = บาท × 100), vendor (ชื่อร้าน/ผู้ขาย ถ้ามี) และ date (วันที่ในใบเสร็จ รูปแบบ YYYY-MM-DD ถ้ามี)",
    parameters: {
      type: "object",
      properties: {
        vendor: { type: "string", description: "ชื่อร้าน/ผู้ขายในใบเสร็จ (ถ้ามี)" },
        note: { type: "string", description: "รายละเอียดค่าใช้จ่าย เช่น ค่าอะไร ซื้ออะไร" },
        amountSatang: { type: "integer", minimum: 1, description: "ยอดเงินรวมเป็นสตางค์ (บาท × 100)" },
        date: { type: "string", description: "วันที่ในใบเสร็จ รูปแบบ YYYY-MM-DD (ถ้ามี)" },
      },
      required: ["note", "amountSatang"],
      additionalProperties: false,
    },
  },
  async execute(ctx, args) {
    const a = asRecord(args);
    const note = String(a.note ?? "").trim();
    const amountSatang = Math.round(Number(a.amountSatang));
    if (!note) return JSON.stringify({ error: "ต้องระบุรายละเอียดค่าใช้จ่าย" });
    if (!Number.isFinite(amountSatang) || amountSatang <= 0) {
      return JSON.stringify({ error: "ต้องระบุยอดเงินที่ถูกต้อง (มากกว่า 0)" });
    }
    const vendor = String(a.vendor ?? "").trim();
    const date = String(a.date ?? "").trim();
    const payload: Record<string, unknown> = { note, amountSatang };
    if (vendor) payload.vendor = vendor;
    if (date) payload.date = date;
    const baht = (amountSatang / 100).toLocaleString("th-TH");
    const summary = card`บันทึกค่าใช้จ่าย${vendor ? ` "${vendor}"` : ""} ${baht} บาท (${note})`;
    return propose(ctx, "record_expense", summary, payload);
  },
};

// ── schedule_task — เสนอตั้ง "งานประจำ" ให้ผู้ช่วยทำเองตามเวลา (agentic-3) ──
// action → proposal NORMAL: ตั้งงานประจำเป็นการตัดสินใจถาวร ควรให้ผู้ใช้กดยืนยันก่อน
const scheduleTask: AiTool = {
  action: true,
  def: {
    name: "schedule_task",
    description:
      "เสนอการตั้ง 'งานประจำ' ให้ผู้ช่วยทำเองซ้ำทุกวันตามเวลา (ยังไม่ตั้งทันที — สร้างข้อเสนอให้ผู้ใช้กดยืนยันก่อน) เหมาะกับงานสรุป/รายงานที่ต้องการเป็นประจำ เช่น 'ทุกเย็น 6 โมง สรุปยอดขายวันนี้และสินค้าใกล้หมด' · ระบุ instruction (สิ่งที่จะให้ทำ ภาษาไทย) และ hourBkk (ชั่วโมงที่จะทำ 0-23 ตามเวลาไทย เช่น 18 = หกโมงเย็น) · ผลลัพธ์แต่ละวันจะถูกส่งเป็นการแจ้งเตือนให้เจ้าของอ่าน",
    parameters: {
      type: "object",
      properties: {
        instruction: { type: "string", description: "สิ่งที่จะให้ผู้ช่วยทำเป็นงานประจำ (ภาษาไทย)" },
        hourBkk: { type: "integer", minimum: 0, maximum: 23, description: "ชั่วโมงที่จะทำ 0-23 ตามเวลาไทย (เช่น 18 = 18:00)" },
        // S1.9 ▸ ความถี่ (ไม่บังคับ · ปริยาย DAILY) + วันที่เลือก ◂
        frequency: {
          type: "string",
          enum: ["DAILY", "WEEKLY", "MONTHLY"],
          description: "ความถี่ (ไม่บังคับ · ปริยาย DAILY): DAILY = ทุกวัน · WEEKLY = ทุกสัปดาห์ตามวันใน days · MONTHLY = ทุกเดือนตามวันที่ใน days",
        },
        days: {
          type: "array",
          items: { type: "integer", minimum: 0, maximum: 31 },
          description: "วันที่เลือก (ใช้กับ WEEKLY/MONTHLY เท่านั้น): WEEKLY = วันในสัปดาห์ 0=อาทิตย์ 1=จันทร์ … 6=เสาร์ · MONTHLY = วันที่ของเดือน 1-31 · DAILY ไม่ต้องใส่",
        },
      },
      required: ["instruction", "hourBkk"],
      additionalProperties: false,
    },
  },
  async execute(ctx, args) {
    const a = asRecord(args);
    const instruction = String(a.instruction ?? "").trim();
    if (!instruction) return JSON.stringify({ error: "ต้องระบุสิ่งที่จะให้ผู้ช่วยทำเป็นงานประจำ" });
    const hourBkk = Math.round(Number(a.hourBkk));
    if (!Number.isFinite(hourBkk) || hourBkk < 0 || hourBkk > 23) {
      return JSON.stringify({ error: "ชั่วโมงที่ให้ทำต้องอยู่ระหว่าง 0-23 (เวลาไทย)", suggestion: "เช่น 18 = หกโมงเย็น" });
    }
    const hh = String(hourBkk).padStart(2, "0");
    // S1.9 ▸ ความถี่ไม่ระบุ = ข้อเสนอแบบเดิมทุกตัวอักษร (ทุกวัน) · ระบุ = ตรวจเบื้องต้น + ใส่ใน payload (createTask ตรวจซ้ำตอนยืนยัน) ◂
    const freqRaw = a.frequency === undefined || a.frequency === null || a.frequency === "" ? "" : String(a.frequency).trim().toUpperCase();
    if (freqRaw && !["DAILY", "WEEKLY", "MONTHLY"].includes(freqRaw)) {
      return JSON.stringify({ error: `ไม่รู้จักความถี่ "${freqRaw}"`, suggestion: "ใช้ DAILY (ทุกวัน) WEEKLY (ทุกสัปดาห์) หรือ MONTHLY (ทุกเดือน)" });
    }
    const days = Array.isArray(a.days) ? a.days.map((x) => Number(x)).filter((n) => Number.isInteger(n)) : [];
    if ((freqRaw === "WEEKLY" || freqRaw === "MONTHLY") && days.length === 0) {
      return JSON.stringify({ error: "งานประจำรายสัปดาห์/รายเดือนต้องระบุวันใน days", suggestion: "WEEKLY: 1 = จันทร์ · MONTHLY: 1 = วันที่ 1" });
    }
    if (!freqRaw || freqRaw === "DAILY") {
      // บอกค่าใช้จ่ายบนการ์ดยืนยันด้วย — งานประจำ 1 งานกินเครดิตพอ ๆ กับคุยเองทุกวัน
      // (วัดจริง: งานที่ต้องดึงข้อมูล ~$0.036/ครั้ง ≈ $1.1/เดือน) เจ้าของต้องเห็นก่อนกดตกลง
      const summary =
        `ตั้งงานประจำทุกวันเวลา ${hh}:00 น. — ${cardText(instruction)}\n` +
        `⚡ ใช้เครดิตประมาณ $0.01–0.04 ต่อครั้ง (~$0.3–1.1 หรือ 10–40 บาทต่อเดือน) ปิดทีหลังได้ที่ ตั้งค่า → เครดิต AI`;
      return propose(ctx, "ai_schedule_task", summary, freqRaw ? { instruction, hourBkk, frequency: "DAILY" } : { instruction, hourBkk });
    }
    const { describeFrequency } = await import("./scheduled");
    const summary =
      `ตั้งงานประจำ${describeFrequency(freqRaw, days)} เวลา ${hh}:00 น. — ${cardText(instruction)}\n` +
      `⚡ ใช้งานจากโควตา 1 งานต่อครั้งที่ทำ ปิดทีหลังได้ที่หน้างานประจำ`;
    return propose(ctx, "ai_schedule_task", summary, { instruction, hourBkk, frequency: freqRaw, days });
  },
};

// ── automation_create_rule — เสนอตั้ง "กฎอัตโนมัติ" (แจ้งเตือนเมื่อเกิดเหตุการณ์) ──
// v1: action = NOTIFY เท่านั้น (แจ้งเตือนในแอป) · WEBHOOK มี URL ภายนอก = ความเสี่ยง ให้ตั้งเองที่หน้า settings/automation
// event ต้องอยู่ใน AUTOMATION_EVENTS จริง (catalog เดียวกับหน้าตั้งค่า) · เพี้ยน → validate-explain ไม่สร้าง proposal
const automationCreateRule: AiTool = {
  action: true,
  def: {
    name: "automation_create_rule",
    description:
      "เสนอการตั้งกฎอัตโนมัติแบบแจ้งเตือน (ยังไม่ทำทันที — สร้างข้อเสนอให้ผู้ใช้กดยืนยันก่อน) เช่น 'แจ้งเตือนเมื่อขายได้บิลเกิน 1,000 บาท' หรือ 'แจ้งเตือนเมื่อสินค้าใกล้หมดอายุ' · ระบุ name (ชื่อกฎ), event (รหัสเหตุการณ์ที่จะให้ทำงาน เช่น pos.sale.paid=เมื่อขายสำเร็จ, pos.sale.voided=เมื่อยกเลิกบิล, inventory.lot.expiring=เมื่อสินค้าใกล้หมดอายุ), minAmountBaht (ยอดขั้นต่ำเป็นบาท ถ้าต้องการให้ทำงานเฉพาะบิลใหญ่) และ notifyTitle (หัวข้อการแจ้งเตือน) · กฎนี้จะแจ้งเตือนในแอปเท่านั้น — ถ้าต้องการส่งเว็บฮุคภายนอกให้ตั้งเองที่หน้าตั้งค่าอัตโนมัติ",
    parameters: {
      type: "object",
      properties: {
        name: { type: "string", description: "ชื่อกฎ (ให้เจ้าของจำได้ว่ากฎนี้ทำอะไร)" },
        event: {
          type: "string",
          description: "รหัสเหตุการณ์ที่จะให้ทำงาน เช่น pos.sale.paid, pos.sale.voided, inventory.lot.expiring",
        },
        minAmountBaht: { type: "number", minimum: 0, description: "ยอดขั้นต่ำเป็นบาท ถ้าต้องการให้ทำงานเฉพาะยอด ≥ นี้ (ถ้ามี)" },
        notifyTitle: { type: "string", description: "หัวข้อการแจ้งเตือนที่จะขึ้นในแอป (ถ้ามี)" },
      },
      required: ["name", "event"],
      additionalProperties: false,
    },
  },
  async execute(ctx, args) {
    const a = asRecord(args);
    const name = String(a.name ?? "").trim();
    if (!name) return JSON.stringify({ error: "ต้องระบุชื่อกฎ" });
    const event = String(a.event ?? "").trim();
    // validate-explain: event ต้องอยู่ใน catalog จริงของระบบอัตโนมัติ (ไม่พิมพ์ list เอง)
    if (!AUTOMATION_EVENTS.some((e) => e.value === event)) {
      return JSON.stringify({
        error: `ไม่รู้จักเหตุการณ์ "${event}"`,
        suggestion: `เหตุการณ์ที่ตั้งกฎได้ตอนนี้: ${AUTOMATION_EVENTS.map((e) => `${e.label} (${e.value})`).join(", ")}`,
      });
    }
    const minBaht = Number(a.minAmountBaht);
    // validate-explain: ยอดขั้นต่ำติดลบไม่สมเหตุสมผล → อธิบาย ไม่สร้าง proposal
    if (a.minAmountBaht !== undefined && Number.isFinite(minBaht) && minBaht < 0) {
      return JSON.stringify({ error: "ยอดขั้นต่ำติดลบไม่ได้", suggestion: "ระบุยอดเป็นบาทที่มากกว่าหรือเท่ากับ 0 หรือเว้นว่างถ้าไม่จำกัดยอด" });
    }
    const hasMin = a.minAmountBaht !== undefined && Number.isFinite(minBaht) && minBaht >= 0;
    const notifyTitle = String(a.notifyTitle ?? "").trim();
    const payload: Record<string, unknown> = { name, event };
    if (hasMin) payload.minAmountSatang = Math.round(minBaht * 100);
    if (notifyTitle) payload.notifyTitle = notifyTitle;
    const summary =
      `ตั้งกฎ: แจ้งเตือนเมื่อ${eventLabel(event)}` + (hasMin ? ` ยอด ≥ ${minBaht.toLocaleString("th-TH")} บาท` : "") + `\nชื่อกฎ: ${cardText(name)}` + (notifyTitle ? `\nหัวข้อแจ้งเตือน: ${cardText(notifyTitle)}` : "");
    return propose(ctx, "automation_create_rule", summary, payload);
  },
};

// ── propose_plan — เสนอ "แผนหลายขั้น" ในครั้งเดียว (AI Plan L2 · agentic-2) ──
// ใช้เมื่อผู้ใช้สั่งงานหลายอย่างต่อเนื่องในคำสั่งเดียว → รวบทุกขั้นเป็นแผนเดียว ผู้ใช้ยืนยันครั้งเดียว ทำต่อเนื่อง
// แต่ละ step.kind ต้องเป็นชนิดงานจริงเดียวกับที่เครื่องมือ 'เสนอ' อื่น ๆ ใช้ (inventory_receive, pos_create_sale, ฯลฯ)
const proposePlan: AiTool = {
  action: true,
  def: {
    name: "propose_plan",
    description:
      "Propose a multi-step plan when one instruction covers several actions in sequence (e.g. create a product, then receive stock, then adjust it). Nothing runs yet: the user sees every step and confirms once, then the system executes them in order and reports step by step. title is a short plan name in Thai; steps is the ordered list (max 8), each with kind (the action, named after the equivalent single-action tool such as inventory_create_item, inventory_receive, pos_create_sale, member_create), summary (that step described in Thai) and payload (that step's data as stored). Payload field names can differ from the single-action tool: money is always an integer in satang (costSatang, valueSatang, amountSatang, minAmountSatang, unitPriceSatang; never baht) and a coupon limit is usageLimit. An unknown field rejects the whole plan with the list of fields that action accepts; fix the names and propose again.",
    parameters: {
      type: "object",
      properties: {
        title: { type: "string", description: "Short plan name in Thai" },
        steps: {
          type: "array",
          description: "Ordered steps (1-8), executed top to bottom",
          items: {
            type: "object",
            properties: {
              kind: { type: "string", description: "Action for this step, e.g. inventory_create_item, inventory_receive, pos_create_sale" },
              summary: { type: "string", description: "This step described in Thai (shown to the user)" },
              payload: { type: "object", description: "This step's data: stored field names, money in satang", additionalProperties: true },
            },
            required: ["kind", "summary", "payload"],
            additionalProperties: false,
          },
        },
      },
      required: ["title", "steps"],
      additionalProperties: false,
    },
  },
  async execute(ctx, args) {
    if (!ctx.conversationId) {
      return JSON.stringify({ error: "ต้องอยู่ในบทสนทนาก่อนจึงจะเสนอแผนได้" });
    }
    const a = asRecord(args);
    const title = String(a.title ?? "").trim();
    if (!title) return JSON.stringify({ error: "ต้องระบุชื่อแผน" });
    const rawSteps = Array.isArray(a.steps) ? a.steps : [];
    if (rawSteps.length === 0) return JSON.stringify({ error: "แผนต้องมีอย่างน้อย 1 ขั้น" });
    if (rawSteps.length > MAX_STEPS) return JSON.stringify({ error: `แผนมีได้มากที่สุด ${MAX_STEPS} ขั้น` }); // AIGAP2 ▸ ก่อนไล่ค้นแถวทีละขั้น ◂
    const steps: PlanStepDraft[] = rawSteps.map((raw) => {
      const s = asRecord(raw);
      return {
        kind: String(s.kind ?? "").trim(),
        summary: String(s.summary ?? "").trim(),
        payload: asRecord(s.payload),
      };
    });
    // CRM C5.5-G1 ▸ ทุกขั้นต้องเป็นงานที่ผู้ถามกดยืนยันเองได้ (ตาราง KIND_ACCESS เดียวกับตอนลงมือ) — ไม่ได้ = ปฏิเสธทั้งแผน
    //   (kind ที่ไม่รู้จักปล่อยให้ createPlan ปฏิเสธด้วยข้อความเดิม) ◂
    const denied = steps.find((st) => st.kind && isKnownKindName(st.kind) && !actorCanConfirmKind(ctx.actor, st.kind));
    if (denied) {
      return JSON.stringify({ error: `คุณไม่มีสิทธิ์ทำขั้นตอน "${denied.summary || denied.kind}" ในแผนนี้ — ขอให้เจ้าของร้านเปิดสิทธิ์ให้ก่อน หรือให้ผู้มีสิทธิ์เป็นผู้สั่ง` });
    }
    // S1.3b ▸ (รีวิว C6) ระดับต่อระบบของร้าน: ทุกขั้นต้อง "ร่างให้อนุมัติ" — ระบบที่ปิด/ดูอย่างเดียว ⇒ ไม่สร้างแผน (ไม่งั้นแผนติดตอนกดทำ)
    //   ไม่ส่ง access (ประตูเดิม) = เดิม · kind ที่ไม่รู้จักปล่อยให้ createPlan ปฏิเสธด้วยข้อความเดิม ◂
    if (ctx.access) {
      const access = ctx.access;
      for (const st of steps) {
        if (!st.kind || !isKnownKindName(st.kind)) continue;
        const v = kindAllowedByAccess(access, st.kind);
        if (!v.ok) return JSON.stringify({ error: `ขั้นตอน "${st.summary || st.kind}" ในแผนนี้ทำไม่ได้ — ${v.reason}` });
      }
    }
    const unpinned = await pinPlanSteps(ctx, steps); // AIGAP2 ◂
    if (unpinned) return unpinned;
    try {
      const p = await createPlan(
        { tenantId: ctx.tenantId },
        { conversationId: ctx.conversationId, title, steps },
      );
      // waiting: user_confirm_plan = ยังไม่ทำ ต้องรอ user กด "ทำทั้งหมด" บนการ์ดแผน
      return JSON.stringify({ planId: p.id, title, ขั้นตอน: steps.length, waiting: "user_confirm_plan" });
    } catch (e) {
      return JSON.stringify({ error: e instanceof Error ? e.message : "สร้างแผนไม่สำเร็จ" });
    }
  },
};

/** H1-R1 ▸ คำแนะนำในข้อความ error: ask_clarify มีเฉพาะแชทของ AI ของเรา ◂ */
const ASK_USER = () => (ownAiEnabled() ? "ถามผู้ใช้ด้วย ask_clarify" : "ถามผู้ใช้");
// ── ask_clarify — ถามกลับพร้อมตัวเลือกให้กด เมื่อคำสั่งกำกวม (feedback เจ้าของ: ถามกลับเมื่อกำกวม) ──
// def เท่านั้น — ไม่มีผลข้างเคียง · agent loop ใน service.ts ดักชื่อนี้ก่อนถึง execute แล้วจบเทิร์นด้วยคำถาม+ตัวเลือก
const askClarify: AiTool = {
  def: {
    name: "ask_clarify",
    description:
      "Ask the user back with tappable options when the request is ambiguous or missing something required (no quantity given, unclear which board/product/bill). Never guess; call this instead. Question and options must be written in Thai: question is one short question, options is 2-4 choices, each with label (button text) and value (text sent back when tapped). Do not ask about VAT/tax, discounts, document numbering or format: the shop's settings decide and the system fills them in. Ask only for what the system cannot know (which customer, which items, quantity, price, which bill/board). Never ask for confirmation to proceed (e.g. 'shall I create or send it?'): every write is a proposal that a person approves in the app. When the user asks to create and send, propose both now.", // SEC S3a.1-R2 R-Z50/R-Z51 (ASCII)
    parameters: {
      type: "object",
      properties: {
        question: { type: "string", description: "The question, in Thai" },
        options: {
          type: "array",
          description: "2-4 choices for the user to tap",
          items: {
            type: "object",
            properties: {
              label: { type: "string", description: "Button text, in Thai" },
              value: { type: "string", description: "Text sent back when this button is tapped, in Thai" },
            },
            required: ["label", "value"],
            additionalProperties: false,
          },
        },
      },
      required: ["question", "options"],
      additionalProperties: false,
    },
  },
  // ไม่มีผลข้างเคียง (service loop จัดการก่อนถึงตรงนี้) — คืน marker เผื่อถูกเรียกตรง
  async execute() {
    return JSON.stringify({ clarify: true });
  },
};

// ══════════════════════════════════════════════════════════════════
// Phase B1 — ทำแทนโมดูลเงินเดิน (action 5) + ดูข้อมูล (read 3)
// resolve unit อยู่ใน dispatch (proposals.ts) — tool แค่รวบ payload แล้ว propose
// ══════════════════════════════════════════════════════════════════

// ── B1-A1) pos_create_sale — เสนอเปิดบิลขายหน้าร้าน (POS) ──
const posCreateSale: AiTool = {
  action: true,
  def: {
    name: "pos_create_sale",
    description:
      "เสนอเปิดบิลขายหน้าร้าน (POS) — ยังไม่ทำทันที สร้างข้อเสนอให้ผู้ใช้กดยืนยันก่อน · ระบุ lines (แต่ละรายการมี name=ชื่อสินค้า, qty=จำนวน, unitPriceSatang=ราคาต่อหน่วยเป็นสตางค์ คือบาท×100) และ payType (CASH=เงินสด / TRANSFER=โอน / PROMPTPAY=พร้อมเพย์) · ระบุ unitName ถ้าร้านมีหลายสาขา · memberId = id สมาชิกจาก customer_search เพื่อผูกบิลกับสมาชิกและสะสมแต้มตามอัตราของร้าน (ระบบคิดแต้มเอง — ห้ามใช้ point_adjust แทนแต้มจากการซื้อ)",
    parameters: {
      type: "object",
      properties: {
        unitName: { type: "string", description: "ชื่อเต็มตรงตัวของสาขา/จุดขาย (ต้องระบุเมื่อมีหลายสาขา)" },
        lines: {
          type: "array",
          description: "รายการสินค้าในบิล (อย่างน้อย 1 รายการ)",
          items: {
            type: "object",
            properties: {
              name: { type: "string", description: "ชื่อสินค้า/รายการ" },
              qty: { type: "integer", minimum: 1, description: "จำนวน" },
              unitPriceSatang: { type: "integer", minimum: 0, description: "ราคาต่อหน่วยเป็นสตางค์ (บาท×100)" },
            },
            required: ["name", "qty", "unitPriceSatang"],
            additionalProperties: false,
          },
        },
        payType: { type: "string", enum: ["CASH", "TRANSFER", "PROMPTPAY"], description: "วิธีชำระเงิน" },
        memberId: { type: "string", description: "id สมาชิกจาก customer_search เพื่อสะสมแต้มตามอัตราร้าน (ไม่ระบุ = บิลไม่ผูกสมาชิก) · ส่วนลดตามระดับสมาชิกระบบหักให้เองและแสดงบนการ์ด ไม่ต้องลดราคาใน lines" }, // SEC S3a.1-R2 ▸ R-Z42 ◂
        memberCode: { type: "string", description: "รหัสสมาชิกตรงตัว ใช้แทน memberId ได้" },
      },
      required: ["lines", "payType"],
      additionalProperties: false,
    },
  },
  async execute(ctx, args) {
    const a = asRecord(args);
    // validate-explain: ก่อน propose — lines ว่าง/qty≤0/ราคาติดลบ → คืน {error,suggestion} ไม่สร้าง proposal
    const sale = saleLines(a.lines);
    if ("error" in sale) return sale.error;
    const { lines } = sale;
    let payType = "CASH";
    if (a.payType === "TRANSFER") payType = "TRANSFER";
    else if (a.payType === "PROMPTPAY") payType = "PROMPTPAY";
    const payload: Record<string, unknown> = { lines, payType };
    const unitName = String(a.unitName ?? "").trim();
    if (unitName) payload.unitName = unitName;
    const payLabel = payType === "TRANSFER" ? "โอน" : payType === "PROMPTPAY" ? "พร้อมเพย์" : "เงินสด";
    // H2-R1 ข้อ 2 (M6) ▸ การ์ดแจกแจงทุกบรรทัด + สาขาที่บิลจะไปอยู่ (ตัวเลือกสาขาตัวเดียวกับตอนลงมือ · AIGAP2: เฉพาะสาขาที่ผู้เสนอเข้าได้) ◂
    const { unit, total, note, sameName } = await chooseUnit(ctx.tenantId, "pos_create_sale", { unitName }, (id) => seesUnit(ctx.actor, id));
    // AIGAP2 ▸ ร้านหลายสาขาไม่ระบุ/ชื่อซ้ำ = ให้ระบุตั้งแต่ตอนเสนอ · ระบุชื่อแล้วไม่พบ (รวมสาขาที่ผู้เสนอเข้าไม่ได้) = ยังได้การ์ด "ไม่พบสาขาชื่อ…"
    //   แต่ติดเครื่องหมายว่ายังไม่ได้เลือกสาขา — คนกดที่เข้าสาขานั้นได้ต้องไม่เปิดบิลจากการ์ดที่เขียนว่าไม่พบ ◂
    if (sameName || (!unit && !unitName && total > 1)) return JSON.stringify({ error: note, suggestion: sameName ? SAME_UNIT_NAME : FULL_UNIT_NAME });
    if (unit) payload.unitId = unit.id;
    else payload[UNIT_UNPICKED] = true;
    // SEC S3a.1-R2 ▸ R-Z42 (F2): ผูกสมาชิก — ต้องเป็นสมาชิกของร้านนี้ที่ผู้สั่งมองเห็น (ตัวกรองเดียวกับ customer_search) · แต้มคิดโดยสะพานสมาชิกตอนบิล PAID ◂
    const cust = await saleMember(ctx, a, unit?.id);
    if (cust && "error" in cust) return cust.error;
    if (cust) payload.memberId = cust.row.id;
    // FOLLOW2 ▸ ส่วนลดตามระดับถูกหักเองตอนเปิดบิล ⇒ การ์ดแสดงและตรึงยอดสุทธิ (ยังไม่ได้เลือกสาขา = กดไม่ผ่านอยู่แล้ว) ◂
    const sum = await saleTotal(ctx.tenantId, unit?.id ?? "", cust && unit ? cust.row.id : null, lines);
    if (cust && unit) payload.totalSatang = sum.netSatang;
    const baht = (sum.netSatang / 100).toLocaleString("th-TH");
    const memberLabel = cust ? ` · ผูกสมาชิก ${personValue(cust.row.name?.trim() || "สมาชิก")}` : "";
    const unitLine = `สาขา: ${cardText(unit?.name) || (unitName ? `ไม่พบสาขาชื่อ "${cardText(unitName)}"` : total === 0 ? "ร้านยังไม่มีสาขา" : "ไม่พบสาขาที่คุณเข้าได้")}`;
    const lineText = lines.map((l) => `- ${cardText(l.name)} ${l.qty.toLocaleString("th-TH")} × ${bahtText2(l.unitPriceSatang)} = ${bahtText2(l.qty * l.unitPriceSatang)} บาท`);
    const summary = [`เปิดบิลขาย ${baht} บาท (${lines.length} รายการ · ${payLabel})${memberLabel}`, ...discountFacts(sum).map((f) => `${f.label}: ${f.value}`), unitLine, ...lineText].join("\n");
    return propose(ctx, "pos_create_sale", summary, payload);
  },
};

// ── B1-A2) booking_create_appointment — เสนอจองนัดบริการ ──
const bookingCreateAppointment: AiTool = {
  action: true,
  def: {
    name: "booking_create_appointment",
    description:
      "เสนอจองนัดหมายบริการให้ลูกค้า (ยังไม่ทำทันที — สร้างข้อเสนอให้ผู้ใช้กดยืนยันก่อน) · ระบุ serviceName (ชื่อบริการ), dateStr (YYYY-MM-DD), startMin (เวลาเริ่มเป็นนาทีจากเที่ยงคืน เช่น 10:00=600), customerName, customerPhone · staffName ถ้าเจาะจงช่าง (ไม่ระบุ=ช่างว่างคนแรก) · unitName ถ้ามีหลายสาขา",
    parameters: {
      type: "object",
      properties: {
        unitName: { type: "string", description: "ชื่อเต็มตรงตัวของร้าน/สาขา (ต้องระบุเมื่อมีหลายสาขา)" },
        serviceName: { type: "string", description: "ชื่อบริการ (จับคู่แบบบางส่วนได้)" },
        staffName: { type: "string", description: "ชื่อช่าง/พนักงาน (ถ้าเจาะจง)" },
        dateStr: { type: "string", description: "วันที่นัด รูปแบบ YYYY-MM-DD" },
        startMin: { type: "integer", minimum: 0, maximum: 1439, description: "เวลาเริ่มเป็นนาทีจากเที่ยงคืน (เช่น 10:00 = 600)" },
        customerName: { type: "string", description: "ชื่อลูกค้า" },
        customerPhone: { type: "string", description: "เบอร์โทรลูกค้า" },
      },
      required: ["serviceName", "dateStr", "startMin", "customerName", "customerPhone"],
      additionalProperties: false,
    },
  },
  async execute(ctx, args) {
    const a = asRecord(args);
    const serviceName = String(a.serviceName ?? "").trim();
    const dateStr = String(a.dateStr ?? "").trim();
    const startMin = Math.round(Number(a.startMin));
    const customerName = String(a.customerName ?? "").trim();
    const customerPhone = String(a.customerPhone ?? "").trim();
    if (!serviceName) return JSON.stringify({ error: "ต้องระบุชื่อบริการ" });
    if (!dateStr) return JSON.stringify({ error: "ต้องระบุวันที่นัด (YYYY-MM-DD)" });
    if (!Number.isFinite(startMin) || startMin < 0 || startMin > 1439) {
      return JSON.stringify({ error: "เวลาเริ่มไม่ถูกต้อง", suggestion: "ระบุเป็นนาทีจากเที่ยงคืน เช่น 10:00 = 600" });
    }
    if (!customerName) return JSON.stringify({ error: "ต้องระบุชื่อลูกค้า" });
    if (!customerPhone) return JSON.stringify({ error: "ต้องระบุเบอร์โทรลูกค้า" });
    const payload: Record<string, unknown> = { serviceName, dateStr, startMin, customerName, customerPhone };
    const staffName = String(a.staffName ?? "").trim();
    if (staffName) payload.staffName = staffName;
    const unitName = String(a.unitName ?? "").trim();
    if (unitName) payload.unitName = unitName;
    const bad = await pinUnit(ctx, "booking_create_appointment", payload); // AIGAP2 ◂
    if (bad) return bad;
    const hhmm = `${String(Math.floor(startMin / 60)).padStart(2, "0")}:${String(startMin % 60).padStart(2, "0")}`;
    const summary = card`จองนัด "${serviceName}" ${dateStr} ${hhmm} น. ให้ ${customerName}${unitName ? ` ที่ "${unitName}"` : ""}`;
    return propose(ctx, "booking_create_appointment", summary, payload);
  },
};

// ── B1-A3) hotel_create_reservation — เสนอจองห้องพัก ──
const hotelCreateReservation: AiTool = {
  action: true,
  def: {
    name: "hotel_create_reservation",
    description:
      "เสนอจองห้องพักให้ลูกค้า (ยังไม่ทำทันที — สร้างข้อเสนอให้ผู้ใช้กดยืนยันก่อน) · ระบุ roomTypeName (ชื่อประเภทห้อง จับคู่บางส่วนได้), guestName, checkInDate (YYYY-MM-DD), checkOutDate (YYYY-MM-DD) · guestPhone ถ้ามี · unitName ถ้ามีหลายที่พัก",
    parameters: {
      type: "object",
      properties: {
        unitName: { type: "string", description: "ชื่อเต็มตรงตัวของโรงแรม/ที่พัก (ต้องระบุเมื่อมีหลายที่)" },
        roomTypeName: { type: "string", description: "ชื่อประเภทห้อง เช่น Deluxe (จับคู่บางส่วนได้)" },
        guestName: { type: "string", description: "ชื่อผู้เข้าพัก" },
        guestPhone: { type: "string", description: "เบอร์โทรผู้เข้าพัก (ถ้ามี)" },
        checkInDate: { type: "string", description: "วันเช็คอิน รูปแบบ YYYY-MM-DD" },
        checkOutDate: { type: "string", description: "วันเช็คเอาต์ รูปแบบ YYYY-MM-DD" },
      },
      required: ["roomTypeName", "guestName", "checkInDate", "checkOutDate"],
      additionalProperties: false,
    },
  },
  async execute(ctx, args) {
    const a = asRecord(args);
    const roomTypeName = String(a.roomTypeName ?? "").trim();
    const guestName = String(a.guestName ?? "").trim();
    const checkInDate = String(a.checkInDate ?? "").trim();
    const checkOutDate = String(a.checkOutDate ?? "").trim();
    if (!roomTypeName) return JSON.stringify({ error: "ต้องระบุประเภทห้อง" });
    if (!guestName) return JSON.stringify({ error: "ต้องระบุชื่อผู้เข้าพัก" });
    if (!checkInDate || !checkOutDate) return JSON.stringify({ error: "ต้องระบุวันเช็คอินและเช็คเอาต์ (YYYY-MM-DD)" });
    const payload: Record<string, unknown> = { roomTypeName, guestName, checkInDate, checkOutDate };
    const guestPhone = String(a.guestPhone ?? "").trim();
    if (guestPhone) payload.guestPhone = guestPhone;
    const unitName = String(a.unitName ?? "").trim();
    if (unitName) payload.unitName = unitName;
    const bad = await pinUnit(ctx, "hotel_create_reservation", payload); // AIGAP2 ◂
    if (bad) return bad;
    const summary = card`จองห้อง "${roomTypeName}" ให้ ${guestName} (${checkInDate} → ${checkOutDate})`;
    return propose(ctx, "hotel_create_reservation", `${summary}${atUnit(unitName)}`, payload);
  },
};

// ── B1-A4) queue_issue_ticket — เสนอออกบัตรคิว ──
const queueIssueTicket: AiTool = {
  action: true,
  def: {
    name: "queue_issue_ticket",
    description:
      "เสนอออกบัตรคิวให้ลูกค้า (ยังไม่ทำทันที — สร้างข้อเสนอให้ผู้ใช้กดยืนยันก่อน) · typeName ถ้าเจาะจงประเภทคิว (ไม่ระบุ=ประเภทแรก) · customerName ถ้ามี · unitName ถ้ามีหลายจุด",
    parameters: {
      type: "object",
      properties: {
        unitName: { type: "string", description: "ชื่อเต็มตรงตัวของจุดออกบัตรคิว (ต้องระบุเมื่อมีหลายจุด)" },
        typeName: { type: "string", description: "ชื่อประเภทคิว เช่น ทั่วไป/พรีเมียม (ถ้าเจาะจง)" },
        customerName: { type: "string", description: "ชื่อลูกค้า (ถ้ามี)" },
      },
      required: [],
      additionalProperties: false,
    },
  },
  async execute(ctx, args) {
    const a = asRecord(args);
    const payload: Record<string, unknown> = {};
    const typeName = String(a.typeName ?? "").trim();
    if (typeName) payload.typeName = typeName;
    const customerName = String(a.customerName ?? "").trim();
    if (customerName) payload.customerName = customerName;
    const unitName = String(a.unitName ?? "").trim();
    if (unitName) payload.unitName = unitName;
    const bad = await pinUnit(ctx, "queue_issue_ticket", payload); // AIGAP2 ◂
    if (bad) return bad;
    const summary = card`ออกบัตรคิว${typeName ? ` "${typeName}"` : ""}${customerName ? ` ให้ ${customerName}` : ""}${unitName ? ` ที่ "${unitName}"` : ""}`;
    return propose(ctx, "queue_issue_ticket", summary, payload);
  },
};

// ── B1-A5) shop_confirm_order — เสนอยืนยันรับเงินออเดอร์ร้านออนไลน์ ──
const shopConfirmOrder: AiTool = {
  action: true,
  def: {
    name: "shop_confirm_order",
    description:
      "เสนอยืนยันรับเงินออเดอร์ร้านค้าออนไลน์ (ยังไม่ทำทันที — สร้างข้อเสนอให้ผู้ใช้กดยืนยันก่อน) · ระบุ orderCode (รหัสออเดอร์ เช่น SO-0001) · เมื่อยืนยันจะบันทึกเป็นยอดขายให้อัตโนมัติ",
    parameters: {
      type: "object",
      properties: {
        orderCode: { type: "string", description: "รหัสออเดอร์ เช่น SO-0001" },
        unitName: ROW_UNIT_PARAM,
      },
      required: ["orderCode"],
      additionalProperties: false,
    },
  },
  async execute(ctx, args) {
    const orderCode = String(asRecord(args).orderCode ?? "").trim();
    if (!orderCode) return JSON.stringify({ error: "ต้องระบุรหัสออเดอร์" });
    return proposeRow(ctx, "shop_confirm_order", { orderCode }, asRecord(args).unitName);
  },
};

// ── shop_refund_order — เสนอคืนเงินออเดอร์ที่รับเงินแล้ว (destructive — ยืนยัน 2 ชั้น) ──
const shopRefundOrder: AiTool = {
  action: true,
  def: {
    name: "shop_refund_order",
    description:
      "เสนอคืนเงินออเดอร์ร้านค้าออนไลน์ที่รับเงินแล้ว (ยังไม่ทำทันที — สร้างข้อเสนอให้ผู้ใช้ยืนยัน 2 ชั้นก่อน เพราะเป็นการกลับรายการเงินที่ย้อนไม่ได้) · ระบุ orderCode (รหัสออเดอร์ เช่น SO-0001) · เมื่อยืนยันจะกลับรายการขาย คืนแต้ม/คูปอง และคืนสต็อกให้อัตโนมัติ",
    parameters: {
      type: "object",
      properties: {
        orderCode: { type: "string", description: "รหัสออเดอร์ เช่น SO-0001" },
        unitName: ROW_UNIT_PARAM,
      },
      required: ["orderCode"],
      additionalProperties: false,
    },
  },
  async execute(ctx, args) {
    const orderCode = String(asRecord(args).orderCode ?? "").trim();
    if (!orderCode) return JSON.stringify({ error: "ต้องระบุรหัสออเดอร์" });
    return proposeRow(ctx, "shop_refund_order", { orderCode }, asRecord(args).unitName);
  },
};

// SEC S3a.1-R2 ▸ R-Z41 (F1): นัดที่ยกเลิก/ไม่มา + สถานะมัดจำ (ตัวเดียวกับ refund_booking_deposit ใช้ตัดสิน) — อ่านอย่างเดียว ◂
const INCLUDE_CANCELLED_PARAM = {
  type: "boolean",
  description: "true = include cancelled / no-show appointments with their deposit status (use before refund_booking_deposit). Default false.",
} as const;
const DEPOSIT_STATE_TH: Record<string, string> = {
  NONE: "ไม่มีมัดจำ", AWAITING: "รอจ่าย", IN_REVIEW: "รอตรวจสลิป", UNDERPAID: "จ่ายไม่ครบ", PAID: "จ่ายแล้ว", USED: "หักเข้าบิลแล้ว",
  FORFEITED: "ริบแล้ว", REFUND_DUE: "ค้างคืน", REFUNDED: "คืนแล้ว", EXPIRED: "หมดเวลาจ่าย", FORFEIT_PENDING: "รอตัดสินคืน/ริบ", RECORDING: "กำลังบันทึก",
};
async function depositOfAppt(tenantId: string, a: { id: string; unitId: string; status: string; depositSatang: number }): Promise<Record<string, unknown> | undefined> {
  if (a.status !== "CANCELLED" && a.status !== "NO_SHOW") return undefined;
  if (!(a.depositSatang > 0)) return { สถานะ: DEPOSIT_STATE_TH.NONE, จำนวนบาท: 0, คืนได้: false };
  const { depositInfo } = await import("@/lib/modules/booking/deposit");
  const info = await depositInfo({ tenantId, unitId: a.unitId }, a.id).catch(() => null);
  if (!info) return { สถานะ: DEPOSIT_STATE_TH.NONE, จำนวนบาท: 0, คืนได้: false };
  const refundable = (info.state === "REFUND_DUE" || info.state === "FORFEIT_PENDING") && info.refundDueSatang > 0;
  const satang = refundable ? info.refundDueSatang : info.paidSatang;
  return { สถานะ: DEPOSIT_STATE_TH[info.state] ?? info.state, จำนวนบาท: satang / 100, คืนได้: refundable };
}
const APPT_STATUS_TH: Record<string, string> = { CANCELLED: "ยกเลิก", NO_SHOW: "ไม่มา" };

// ── B1-R1) today_appointments — นัดหมายวันนี้ (เวลาไทย) ทุกสาขา ──
const todayAppointments: AiTool = {
  def: {
    name: "today_appointments",
    description:
      "ดูรายการนัดหมายบริการของวันนี้ (ตามเวลาไทย) ทุกสาขา — คืน id เวลา ชื่อลูกค้า บริการ และช่าง · includeCancelled=true รวมนัดที่ยกเลิก/ไม่มา พร้อมสถานะมัดจำ (ใช้หา id ก่อน refund_booking_deposit)",
    parameters: { type: "object", properties: { includeCancelled: INCLUDE_CANCELLED_PARAM }, additionalProperties: false },
  },
  async execute(ctx, args) {
    const includeCancelled = asRecord(args).includeCancelled === true; // R-Z41 ◂
    const today = dayKeyBangkok(new Date()); // YYYY-MM-DD (BKK)
    const start = new Date(`${today}T00:00:00+07:00`);
    const end = new Date(`${today}T00:00:00+07:00`);
    end.setDate(end.getDate() + 1);
    const scope = await apptScopeOf(ctx); // AIGAP ก16 ▸ สาขาที่ผู้ถามเปิดได้ + ด่านคิวแถวเดียว (กติกาเดียวกับ booking_appointments) ◂
    const appts = await prisma.appointment.findMany({
      where: {
        tenantId: ctx.tenantId,
        ...(includeCancelled ? {} : { status: { notIn: ["CANCELLED", "NO_SHOW"] } }),
        startAt: { gte: start, lt: end },
        ...scope.where,
      },
      orderBy: { startAt: "asc" },
      include: { service: { select: { name: true } }, staff: { select: { name: true } } },
    });
    const rows = [];
    for (const ap of appts) {
      const deposit = includeCancelled ? await depositOfAppt(ctx.tenantId, ap) : undefined;
      rows.push({
        id: ap.id,
        เวลา: ap.startAt.toLocaleTimeString("th-TH", { timeZone: "Asia/Bangkok", hour: "2-digit", minute: "2-digit" }),
        ลูกค้า: ap.customerName,
        บริการ: ap.service?.name ?? null,
        ช่าง: ap.staff?.name ?? null,
        ...(APPT_STATUS_TH[ap.status] ? { สถานะ: APPT_STATUS_TH[ap.status] } : {}),
        ...(deposit ? { มัดจำ: deposit } : {}),
      });
    }
    return JSON.stringify({ วันที่: today, นัดวันนี้: rows, ...(scope.hidden.length > 0 ? { ข้าม: apptSkipNotes(scope.hidden) } : {}) });
  },
};

// ── B1-R2) queue_waiting — บัตรคิวที่กำลังรอ แยกตามประเภท ──
const queueWaiting: AiTool = {
  def: {
    name: "queue_waiting",
    description: "ดูบัตรคิวที่กำลังรอเรียกตอนนี้ แยกตามประเภทคิว — คืนจำนวนที่รอและหมายเลขบัตร",
    parameters: NO_ARGS,
  },
  async execute(ctx) {
    // CRM C5.5-G1 ▸ สาขาที่ผู้ถามเปิดได้ · AIGAP2 ▸ บัตรของกิจการจองคิวแถวเดียวอยู่บนจอที่ต้องผ่าน lineAccess (หน้าบัตรคิวพาไปจอนั้น) ◂
    const scope = await apptScopeOf(ctx);
    const tickets = await prisma.queueTicket.findMany({
      where: { tenantId: ctx.tenantId, status: "WAITING", ...scope.where },
      orderBy: { seq: "asc" },
      include: { type: { select: { name: true } } },
    });
    const byType = new Map<string, string[]>();
    for (const t of tickets) {
      const name = t.type?.name ?? "ไม่ระบุประเภท";
      const arr = byType.get(name) ?? [];
      arr.push(t.number);
      byType.set(name, arr);
    }
    return JSON.stringify({
      คิวที่รอทั้งหมด: tickets.length,
      แยกตามประเภท: [...byType.entries()].map(([ประเภท, numbers]) => ({
        ประเภท,
        จำนวนที่รอ: numbers.length,
        หมายเลข: numbers,
      })),
      ...(scope.hidden.length > 0 ? { ข้าม: [`ข้ามบัตรคิวของ ${scope.hidden.join(", ")} (คุณไม่มีสิทธิ์ดูคิวของสาขานี้ — ไม่ได้แปลว่าไม่มีคิว)`] } : {}),
    });
  },
};

// ── B1-R3) shop_pending_orders — ออเดอร์ร้านออนไลน์ที่รอชำระ/รอยืนยัน ──
const shopPendingOrders: AiTool = {
  def: {
    name: "shop_pending_orders",
    description: "ดูออเดอร์ร้านค้าออนไลน์ที่รอชำระ/รอยืนยันรับเงิน — คืนรหัสออเดอร์ ยอดเงิน และชื่อลูกค้า",
    parameters: NO_ARGS,
  },
  async execute(ctx) {
    const orders = await prisma.shopOrder.findMany({
      where: { tenantId: ctx.tenantId, status: "PENDING_PAYMENT", ...unitWhere(ctx.actor) }, // CRM C5.5-G1 ▸ สาขาที่ผู้ถามเปิดได้ ◂
      orderBy: { createdAt: "desc" },
      select: { code: true, totalSatang: true, customerName: true },
    });
    return JSON.stringify({
      ออเดอร์รอชำระ: orders.map((o) => ({
        รหัส: o.code,
        ยอดบาท: Math.round(o.totalSatang) / 100,
        ลูกค้า: o.customerName,
      })),
    });
  },
};

// ── B1-R4) chat_unread_conversations — ห้องแชทที่มีข้อความลูกค้ายังไม่ได้อ่าน ──
// 🔴 หนี้ H4 (ปิด 1 ก.ย. 2026): เดิมที่นี่มีลิสต์ป้ายช่องทางพิมพ์มือเป็น `Record<string, string>`
//    ซึ่งตกค่า APP/TIKTOK ไปเงียบ ๆ ⇒ AI สรุปให้เจ้าของอ่านว่า "ช่องทาง: APP" กลางประโยคไทย
//    ตอนนี้อ่านจากทะเบียนเดียวที่ `chat/channel-icon.tsx` (ผูกกับ enum เต็มรูป ลืมแล้ว typecheck แดง)
const chatUnreadConversations: AiTool = {
  def: {
    name: "chat_unread_conversations",
    description:
      "ดูห้องแชทที่มีลูกค้าทักเข้ามาแล้วพนักงานยังไม่ได้อ่าน (ทุกช่องทาง เช่น LINE/แชทหน้าเว็บ) — คืนจำนวนห้อง ชื่อลูกค้า ช่องทาง จำนวนข้อความค้าง และข้อความล่าสุด",
    parameters: NO_ARGS,
  },
  async execute(ctx) {
    // CRM C5.5-G1 ▸ ด่านคีย์ chat.conversation.read อยู่ที่ runTool · สาขา = `unitAccessWhere` ของแชท (ตัวเดียวกับกล่องแชท M11)
    //   OWNER/คีย์ API = ทั้งร้าน · import แบบ lazy: บริการแชทไม่ต้องเข้ากราฟของทะเบียน (F10 โหมดไร้ env) ◂
    const cm = aiActorMembership(ctx.actor);
    const chatUnitWhere =
      ctx.actor.kind === "apiKey" || cm?.role === "OWNER"
        ? {}
        : (await import("@/lib/modules/chat/service")).unitAccessWhere(cm?.unitAccess ?? []);
    const convs = await prisma.chatConversation.findMany({
      where: { AND: [{ tenantId: ctx.tenantId, staffUnreadCount: { gt: 0 }, hiddenAt: null }, chatUnitWhere] },
      orderBy: { lastMessageAt: "desc" },
      take: 50,
      include: { contact: { select: { displayName: true } } }, // SEC S3a.1-S2 ▸ R-Z24: ไม่อ่านเบอร์ (ไม่ถอยไปใช้เบอร์เป็นชื่อ) ◂
    });
    return JSON.stringify({
      จำนวนห้องที่ยังไม่อ่าน: convs.length,
      ห้องแชท: convs.map((c) => ({
        ลูกค้า: c.contact.displayName ?? "ลูกค้า",
        ช่องทาง: channelSentenceLabel(c.channel),
        ข้อความค้าง: c.staffUnreadCount,
        ล่าสุด: c.lastMessagePreview ?? "—",
      })),
    });
  },
};

// ── SEC S1.12 ▸ send_customer_message — เสนอส่งข้อความถึงลูกค้าในห้องแชทลูกค้า (kind chat.send · ส่งจริงเมื่อคนอนุมัติ) ──
//   เครื่องมือ "เสนอ" เท่านั้น ห้ามส่งเอง · เฉพาะลูกค้าที่ผูกสมาชิก/CRM แล้ว (R-K15) · ห้องต้องอยู่ในสาขาที่ผู้สั่งเห็น (แบบกล่องแชท M11)
//   payload = ids + ข้อความ (ไม่มีชื่อ/เบอร์ลูกค้า) · dispatch ตรวจซ้ำทุกข้อตอนอนุมัติ (proposals.ts dispatchChatSend) ◂
const CUSTOMER_MESSAGE_KINDS = ["reply", "followup", "quote"] as const;
const sendCustomerMessage: AiTool = {
  action: true,
  def: {
    name: "send_customer_message",
    // H1-R1 ▸ อ่านสวิตช์สด (ปิด = ไม่มีลายเซ็น เพดานเต็ม) — ข้อความฝั่งเปิดเดิมทุกตัวอักษร ◂
    get description() {
      return ownAiEnabled()
        ? `Propose a message to a customer in the shop's customer chat (LINE / web chat). Nothing is sent until it is approved by a person with permission (ต้องผ่านการอนุมัติจากผู้มีสิทธิ์); the customer sees it signed "เลขา (ผู้ช่วย AI)" with a fixed signature line added by the system. Only for customers linked to a member/CRM record. conversationId = the customer chat conversation from the room context (ask the user if you do not have it). body = the exact message, at most ${chatSendBodyMax()} characters, no promises about money or discounts the owner did not ask for. kind = reply | followup (service follow-up, not marketing) | quote.`
        : `Propose a message to a customer in the shop's customer chat (LINE / web chat). Nothing is sent until it is approved by a person with permission (ต้องผ่านการอนุมัติจากผู้มีสิทธิ์). It is then sent as a normal reply from the shop by the person who approved it; nothing is added to your text. Only for customers linked to a member/CRM record. conversationId = the customer chat conversation id (from chat_list_conversations). body = the exact message, at most ${chatSendBodyMax()} characters, no promises about money or discounts the owner did not ask for. kind = reply | followup (service follow-up, not marketing) | quote.`;
    },
    get parameters() {
      return {
      type: "object",
      properties: {
        conversationId: { type: "string", description: ownAiEnabled() ? "Customer chat conversation id (from the room context)" : "Customer chat conversation id (from chat_list_conversations)" },
        body: { type: "string", description: `Exact message text for the customer (max ${chatSendBodyMax()} characters)` },
        kind: { type: "string", enum: [...CUSTOMER_MESSAGE_KINDS], description: "reply (default) · followup · quote" },
        documentId: { type: "string", description: "Accounting document this message is about (optional)" },
        dealId: { type: "string", description: "CRM deal this message is about (optional)" },
      },
      required: ["conversationId", "body"],
      additionalProperties: false,
      };
    },
  },
  async execute(ctx, args) {
    const a = asRecord(args);
    const conversationId = String(a.conversationId ?? "").trim();
    const body = String(a.body ?? "").trim();
    if (!conversationId) {
      return JSON.stringify({ error: "ยังไม่รู้ว่าจะส่งถึงลูกค้าห้องไหน", suggestion: `${ASK_USER()} ว่าลูกค้าคนไหน หรือเปิดงานจากห้องแชทลูกค้า` });
    }
    if (!body) return JSON.stringify({ error: "ข้อความถึงลูกค้าว่างอยู่ — เขียนข้อความที่จะส่งก่อน" });
    if (body.length > chatSendBodyMax()) return JSON.stringify({ error: `ข้อความถึงลูกค้ายาวเกิน ${chatSendBodyMax().toLocaleString("th-TH")} ตัวอักษร${ownAiEnabled() ? " (สำรองที่ให้บรรทัดลงชื่อของเลขา)" : ""} — ย่อให้สั้นลงแล้วเสนอใหม่` });
    const kindRaw = a.kind === undefined || a.kind === null || a.kind === "" ? "reply" : String(a.kind).trim().toLowerCase();
    if (!(CUSTOMER_MESSAGE_KINDS as readonly string[]).includes(kindRaw)) {
      return JSON.stringify({ error: `ไม่รู้จักชนิดข้อความ "${kindRaw}"`, suggestion: "ใช้ reply (ตอบ) followup (ติดตาม) หรือ quote (ส่งใบเสนอราคา)" });
    }
    const conv = await prisma.chatConversation.findFirst({
      where: { id: conversationId, tenantId: ctx.tenantId },
      select: { id: true, systemId: true, contactId: true, channel: true, status: true, unitId: true, contact: { select: { customerId: true, displayName: true } } },
    });
    const cm = aiActorMembership(ctx.actor);
    const unitOk =
      !!conv &&
      (ctx.actor.kind === "apiKey" || cm?.role === "OWNER" || (await import("@/lib/modules/chat/service")).canAccessConvUnit(cm?.unitAccess ?? [], conv.unitId));
    if (!conv || !unitOk) {
      // ห้องของสาขาที่ผู้สั่งมองไม่เห็น = ตอบเหมือนไม่มี (404-not-403)
      return JSON.stringify({ error: "ไม่พบห้องแชทลูกค้านี้ในร้าน", suggestion: "ตรวจห้องแชทลูกค้าอีกครั้ง หรือถามผู้ใช้ว่าลูกค้าคนไหน" });
    }
    if (!conv.contact.customerId) {
      return JSON.stringify({ error: "ลูกค้ารายนี้ยังไม่ผูกกับสมาชิก/CRM — ผูกก่อนแล้วค่อยส่ง", suggestion: "ให้ผู้ใช้กดผูกลูกค้าในห้องแชทลูกค้า แล้วสั่งใหม่" });
    }
    if (conv.status === "RESOLVED") {
      return JSON.stringify({ error: "ห้องแชทนี้ปิดไปแล้ว จึงยังส่งข้อความไม่ได้", suggestion: "ให้ผู้ใช้เปิดห้องใหม่จากหน้าแชทลูกค้าก่อน" });
    }
    const who = conv.contact.displayName?.trim() || "ลูกค้า";
    // R-S1.12a (K-1/K-7): ผู้อนุมัติต้องเห็นข้อความเต็มฉบับ · ชื่อผ่าน maskPiiDeep (ชื่อที่เป็นเบอร์/อีเมลถูกปิด) ◂
    const documentId = typeof a.documentId === "string" && a.documentId.trim() ? a.documentId.trim() : null;
    // SEC S3a.5 ▸ R-Z62: kind=quote ⇒ ผู้อนุมัติเห็นตั้งแต่ตอนเสนอว่าจะแนบใบไหน ("แนบใบเสนอราคา <เลขที่/ฉบับร่าง> ของ <ผู้ซื้อ>") ·
    //   documentId ที่ไม่ได้สร้างในงานนี้/ไม่ใช่ใบเสนอราคา ⇒ ไม่สร้างข้อเสนอ (ตอบ error ให้โมเดล) ◂
    let quoteLine = "";
    if (kindRaw === "quote") {
      if (!ctx.conversationId) return JSON.stringify({ error: "ต้องอยู่ในบทสนทนาก่อนจึงจะเสนอการกระทำได้" });
      const { quoteAttachmentSummary } = await import("./proposals");
      const q = await quoteAttachmentSummary(ctx.tenantId, ctx.conversationId, documentId);
      if (!q.ok) return JSON.stringify({ error: q.error, suggestion: "ส่งใบเสนอราคาที่สร้างในงานนี้ (ไม่ต้องใส่ documentId — ระบบหยิบใบล่าสุดของงานนี้ให้เอง)" });
      quoteLine = `\n${q.line}`;
    }
    const summary = `ส่งข้อความถึง ${personValue(who)} (${channelSentenceLabel(conv.channel)}):\n${cardBody(body)}${quoteLine}`;
    const dealId = typeof a.dealId === "string" && a.dealId.trim() ? a.dealId.trim() : null;
    const refs = documentId || dealId ? { refs: { ...(documentId ? { documentId } : {}), ...(dealId ? { dealId } : {}) } } : {};
    return propose(ctx, "chat.send", summary, { systemId: conv.systemId, conversationId: conv.id, contactId: conv.contactId, body, kind: kindRaw, ...refs });
  },
};

// ── SEC S1.12 ▸ R-S1.12b refund_booking_deposit — เสนอคืนมัดจำของนัดที่ค้างคืน (kind booking_refund_deposit · เงินออก ⇒ อนุมัติเสมอ) ──
//   summary สร้างที่เซิร์ฟเวอร์จากข้อมูลจริง (ยอดค้างคืน · ชื่อลูกค้า mask · วันนัด) — ไม่ใช้ข้อความของโมเดล · payload = ids เท่านั้น
//   สาขา = `actorBranches` (ประตูเว็บ requireUnit) · ห้ามเป็นขั้นของแผน (PLAN_HUMAN_ONLY) ◂
const refundBookingDeposit: AiTool = {
  action: true,
  def: {
    name: "refund_booking_deposit",
    description:
      "Propose refunding the deposit of an appointment that was cancelled or marked no-show (state: refund due). Nothing is refunded until it is approved by a person with permission (ต้องผ่านการอนุมัติจากผู้มีสิทธิ์). The amount comes from the system, never from you. appointmentId = the appointment id: call today_appointments or upcoming_schedule with includeCancelled=true and pick the row whose deposit shows คืนได้=true (cancelled/no-show appointments are hidden without that flag); if several match, ask the user.",
    parameters: {
      type: "object",
      properties: { appointmentId: { type: "string", description: "Appointment id" } },
      required: ["appointmentId"],
      additionalProperties: false,
    },
  },
  async execute(ctx, args) {
    const appointmentId = String(asRecord(args).appointmentId ?? "").trim();
    if (!appointmentId) return JSON.stringify({ error: "ต้องระบุนัดหมายที่จะคืนมัดจำ", suggestion: `${ASK_USER()} ว่านัดของใคร วันไหน` });
    const appt = await prisma.appointment.findFirst({
      where: { tenantId: ctx.tenantId, id: appointmentId, ...unitWhere(ctx.actor) },
      select: { id: true, unitId: true, customerName: true, startAt: true },
    });
    // AIGAP รอบ 2 ▸ การ์ดมีชื่อลูกค้า + ยอด ⇒ ต้องดูนัดของสาขานี้ได้ (คิวแถวเดียว — กติกาเดียวกับ booking_*) ◂
    if (!appt || (await apptHidden(ctx, appt.unitId))) return JSON.stringify({ error: "ไม่พบนัดหมายนี้ในร้าน", suggestion: "ตรวจนัดหมายอีกครั้ง หรือถามผู้ใช้ว่านัดของใคร" });
    const { depositInfo } = await import("@/lib/modules/booking/deposit");
    const info = await depositInfo({ tenantId: ctx.tenantId, unitId: appt.unitId }, appt.id);
    if (!info || info.state === "REFUNDED") return JSON.stringify({ error: info ? "มัดจำของนัดนี้คืนไปแล้ว" : "นัดนี้ไม่มีมัดจำให้คืน" });
    if ((info.state !== "REFUND_DUE" && info.state !== "FORFEIT_PENDING") || info.refundDueSatang <= 0) {
      return JSON.stringify({ error: "คืนได้เฉพาะมัดจำที่ค้างคืน (นัดถูกยกเลิกหรือลูกค้าไม่มา)", suggestion: "ถ้าจะยกเลิกนัดก่อน ให้เสนอยกเลิกนัดแยกอีกรายการ" });
    }
    const baht = (info.refundDueSatang / 100).toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const who = personValue(appt.customerName?.trim() || "ลูกค้า");
    const day = appt.startAt.toLocaleDateString("th-TH", { timeZone: "Asia/Bangkok", day: "numeric", month: "short", year: "numeric" });
    const summary = card`คืนมัดจำ ${baht} บาท ให้ ${who} (นัดวันที่ ${day})`;
    return propose(ctx, "booking_refund_deposit", summary, { appointmentId: appt.id, unitId: appt.unitId });
  },
};

// ══════════════════════════════════════════════════════════════════
// Phase B2 (ชุดปิด) — ทำแทน CRM·KB·โรงเรียน·คลินิก·เช่า·สายอนุมัติ·คลังตัดออก (action 8) + ดูข้อมูล (read 2)
// resolve unit/course/asset/enrollment อยู่ใน dispatch (proposals.ts) — tool แค่รวบ payload แล้ว propose
// ══════════════════════════════════════════════════════════════════

// ── B2-A1) crm_create_lead — CRM C1.10 ▸ ย้ายไปเป็น tool ของทะเบียน op REST CRM (`./tools-crm.ts` · ชื่อเดิม) ·
//    ระบบ CRM รุ่นเดิม (uiVersion 1) ยังเสนอ kind เดิม `crm_create_lead` (payload name/phone/email) เหมือนตัวเดิมทุกประการ ◂

// ── B2-A2) kb_create_article — เสนอเพิ่มบทความคลังความรู้ ──
const kbCreateArticle: AiTool = {
  action: true,
  def: {
    name: "kb_create_article",
    description:
      "เสนอเพิ่มบทความเข้าคลังความรู้ของร้าน (FAQ/นโยบาย/ขั้นตอน) — ยังไม่ทำทันที สร้างข้อเสนอให้ผู้ใช้กดยืนยันก่อน · ระบุ title, body และ category ถ้ามี",
    parameters: {
      type: "object",
      properties: {
        title: { type: "string", description: "หัวข้อบทความ" },
        body: { type: "string", description: `เนื้อหาบทความ (ไม่เกิน ${CARD_BODY_MAX} ตัวอักษร — ยาวกว่านั้นแยกเป็นหลายบทความ)` },
        category: { type: "string", description: "หมวดหมู่ (ถ้ามี)" },
      },
      required: ["title", "body"],
      additionalProperties: false,
    },
  },
  async execute(ctx, args) {
    const a = asRecord(args);
    const title = String(a.title ?? "").trim();
    const body = String(a.body ?? "").trim();
    if (!title) return JSON.stringify({ error: "ต้องระบุหัวข้อบทความ" });
    if (!body) return JSON.stringify({ error: "ต้องระบุเนื้อหาบทความ" });
    // ด่านเดียวกับ kb_update_article: การ์ดยืนยันแสดงเนื้อหาทั้งหมด (เพดาน) · คลังความรู้ทุกคนในร้านอ่าน (ห้ามข้อมูลติดต่อของบุคคล)
    if ([...body].length > CARD_BODY_MAX) return JSON.stringify({ error: `เนื้อหาบทความยาวเกิน ${CARD_BODY_MAX.toLocaleString("th-TH")} ตัวอักษร (การ์ดยืนยันต้องแสดงเนื้อหาทั้งหมด) — ย่อให้สั้นลง หรือแยกเป็นหลายบทความ` });
    const payload: Record<string, unknown> = { title, body };
    const category = String(a.category ?? "").trim();
    const contact = findContactData(`${title}\n${body}\n${category}`);
    if (contact.length > 0) return JSON.stringify({ error: contactDataRefusal(contact, "ลงคลังความรู้") });
    if (category) payload.category = category;
    return propose(ctx, "kb_create_article", kbArticleSummary(`เพิ่มบทความ "${title}" เข้าคลังความรู้`, body, category), payload);
  },
};

// ── B2-A3) school_enroll — เสนอสมัครนักเรียนเข้าคอร์ส/รอบเรียน ──
const schoolEnroll: AiTool = {
  action: true,
  def: {
    name: "school_enroll",
    description:
      "เสนอสมัครนักเรียนเข้าคอร์ส (ยังไม่ทำทันที — สร้างข้อเสนอให้ผู้ใช้กดยืนยันก่อน) · ระบุ courseName (ชื่อคอร์ส จับคู่บางส่วนได้), studentName, studentPhone · className ถ้าเจาะจงรอบเรียน (ไม่ระบุ=รอบแรก) · unitName ถ้ามีหลายสาขา",
    parameters: {
      type: "object",
      properties: {
        unitName: { type: "string", description: "ชื่อเต็มตรงตัวของโรงเรียน/สาขา (ต้องระบุเมื่อมีหลายสาขา)" },
        courseName: { type: "string", description: "ชื่อคอร์ส (จับคู่บางส่วนได้)" },
        className: { type: "string", description: "ชื่อรอบเรียน (ถ้าเจาะจง)" },
        studentName: { type: "string", description: "ชื่อนักเรียน" },
        studentPhone: { type: "string", description: "เบอร์โทรนักเรียน/ผู้ปกครอง" },
      },
      required: ["courseName", "studentName", "studentPhone"],
      additionalProperties: false,
    },
  },
  async execute(ctx, args) {
    const a = asRecord(args);
    const courseName = String(a.courseName ?? "").trim();
    const studentName = String(a.studentName ?? "").trim();
    const studentPhone = String(a.studentPhone ?? "").trim();
    const payload: Record<string, unknown> = { courseName, studentName, studentPhone };
    const className = String(a.className ?? "").trim();
    if (className) payload.className = className;
    const unitName = String(a.unitName ?? "").trim();
    if (unitName) payload.unitName = unitName;
    const r = await pinEnroll(ctx, payload); // AIGAP2 ◂
    return "error" in r ? r.error : propose(ctx, "school_enroll", r.summary, payload);
  },
};

// ── B2-A4) school_mark_paid — เสนอรับชำระค่าเรียน (เข้าเส้นเงิน) ──
const schoolMarkPaid: AiTool = {
  action: true,
  def: {
    name: "school_mark_paid",
    description:
      "เสนอรับชำระค่าเรียนของนักเรียนที่สมัครแล้วรอชำระ (ยังไม่ทำทันที — สร้างข้อเสนอให้ผู้ใช้กดยืนยันก่อน · เมื่อยืนยันจะบันทึกเป็นยอดขายให้อัตโนมัติ) · ระบุ studentPhone (เบอร์) หรือ studentName — ใส่ทั้งคู่จะแม่นที่สุด",
    parameters: {
      type: "object",
      properties: {
        studentName: { type: "string", description: "ชื่อนักเรียน" },
        studentPhone: { type: "string", description: "เบอร์โทรนักเรียน (ใส่คู่กับชื่อจะแม่นที่สุด — พี่น้องอาจใช้เบอร์เดียวกัน)" },
        courseName: { type: "string", description: "ชื่อคอร์ส (ระบุเมื่อนักเรียนค้างชำระหลายคอร์ส)" },
        className: { type: "string", description: "ชื่อรอบเรียน (ระบุเมื่อคอร์สเดียวกันมีหลายรอบ)" },
        unitName: ROW_UNIT_PARAM,
      },
      required: [],
      additionalProperties: false,
    },
  },
  async execute(ctx, args) {
    const a = asRecord(args);
    const studentName = String(a.studentName ?? "").trim();
    const studentPhone = String(a.studentPhone ?? "").trim();
    if (!studentName && !studentPhone) {
      return JSON.stringify({ error: "ต้องระบุชื่อหรือเบอร์นักเรียน", suggestion: "ระบุเบอร์โทรจะแม่นที่สุด" });
    }
    const payload: Record<string, unknown> = {};
    if (studentName) payload.studentName = studentName;
    if (studentPhone) payload.studentPhone = studentPhone;
    const courseName = String(a.courseName ?? "").trim();
    if (courseName) payload.courseName = courseName;
    const className = String(a.className ?? "").trim();
    if (className) payload.className = className;
    return proposeRow(ctx, "school_mark_paid", payload, a.unitName);
  },
};

// ── B2-A5) clinic_create_patient — เสนอเพิ่มผู้ป่วยใหม่ ──
const clinicCreatePatient: AiTool = {
  action: true,
  def: {
    name: "clinic_create_patient",
    description:
      "เสนอเพิ่มผู้ป่วยใหม่เข้าคลินิก (ยังไม่ทำทันที — สร้างข้อเสนอให้ผู้ใช้กดยืนยันก่อน) · ระบุ name, phone · allergies (ประวัติแพ้ยา) ถ้ามี · unitName ถ้ามีหลายสาขา",
    parameters: {
      type: "object",
      properties: {
        unitName: { type: "string", description: "ชื่อเต็มตรงตัวของคลินิก/สาขา (ต้องระบุเมื่อมีหลายสาขา)" },
        name: { type: "string", description: "ชื่อผู้ป่วย" },
        phone: { type: "string", description: "เบอร์โทรผู้ป่วย" },
        allergies: { type: "string", description: "ประวัติแพ้ยา (ถ้ามี)" },
      },
      required: ["name", "phone"],
      additionalProperties: false,
    },
  },
  async execute(ctx, args) {
    const a = asRecord(args);
    const name = String(a.name ?? "").trim();
    const phone = String(a.phone ?? "").trim();
    if (!name) return JSON.stringify({ error: "ต้องระบุชื่อผู้ป่วย" });
    if (!phone) return JSON.stringify({ error: "ต้องระบุเบอร์โทรผู้ป่วย" });
    const payload: Record<string, unknown> = { name, phone };
    const allergies = String(a.allergies ?? "").trim();
    if (allergies) payload.allergies = allergies;
    const unitName = String(a.unitName ?? "").trim();
    if (unitName) payload.unitName = unitName;
    const bad = await pinUnit(ctx, "clinic_create_patient", payload); // AIGAP2 ◂
    if (bad) return bad;
    return propose(ctx, "clinic_create_patient", `${card`เพิ่มผู้ป่วย "${name}" (${phone})`}${atUnit(unitName)}`, payload);
  },
};

// ── B2-A6) rental_create_booking — เสนอจองเช่าของ ──
const rentalCreateBooking: AiTool = {
  action: true,
  def: {
    name: "rental_create_booking",
    description:
      "เสนอจองเช่าของให้ลูกค้า (ยังไม่ทำทันที — สร้างข้อเสนอให้ผู้ใช้กดยืนยันก่อน) · ระบุ assetName (ชื่อของที่เช่า จับคู่บางส่วนได้), customerName, customerPhone, startDate (YYYY-MM-DD), endDate (YYYY-MM-DD — วันคืน ไม่นับวันนั้น) · unitName ถ้ามีหลายจุด",
    parameters: {
      type: "object",
      properties: {
        unitName: { type: "string", description: "ชื่อเต็มตรงตัวของจุดให้เช่า (ต้องระบุเมื่อมีหลายจุด)" },
        assetName: { type: "string", description: "ชื่อของที่เช่า (จับคู่บางส่วนได้)" },
        customerName: { type: "string", description: "ชื่อลูกค้า" },
        customerPhone: { type: "string", description: "เบอร์โทรลูกค้า" },
        startDate: { type: "string", description: "วันเริ่มเช่า รูปแบบ YYYY-MM-DD" },
        endDate: { type: "string", description: "วันคืน รูปแบบ YYYY-MM-DD (ไม่นับวันคืน)" },
      },
      required: ["assetName", "customerName", "customerPhone", "startDate", "endDate"],
      additionalProperties: false,
    },
  },
  async execute(ctx, args) {
    const a = asRecord(args);
    const assetName = String(a.assetName ?? "").trim();
    const customerName = String(a.customerName ?? "").trim();
    const customerPhone = String(a.customerPhone ?? "").trim();
    const startDate = String(a.startDate ?? "").trim();
    const endDate = String(a.endDate ?? "").trim();
    if (!assetName) return JSON.stringify({ error: "ต้องระบุชื่อของที่เช่า" });
    if (!customerName) return JSON.stringify({ error: "ต้องระบุชื่อลูกค้า" });
    if (!customerPhone) return JSON.stringify({ error: "ต้องระบุเบอร์โทรลูกค้า" });
    if (!startDate || !endDate) return JSON.stringify({ error: "ต้องระบุวันเริ่มเช่าและวันคืน (YYYY-MM-DD)" });
    const payload: Record<string, unknown> = { assetName, customerName, customerPhone, startDate, endDate };
    const unitName = String(a.unitName ?? "").trim();
    if (unitName) payload.unitName = unitName;
    const bad = await pinUnit(ctx, "rental_create_booking", payload); // AIGAP2 ◂
    if (bad) return bad;
    const summary = card`จองเช่า "${assetName}" ให้ ${customerName} (${startDate} → ${endDate})`;
    return propose(ctx, "rental_create_booking", `${summary}${atUnit(unitName)}`, payload);
  },
};

// ── B2-A7) approval_decide — เสนออนุมัติ/ปฏิเสธคำขอในสายอนุมัติ (สิทธิ์ของคนกดยืนยัน) ──
const approvalDecide: AiTool = {
  action: true,
  def: {
    name: "approval_decide",
    description:
      "เสนออนุมัติหรือปฏิเสธคำขอที่รออยู่ในสายอนุมัติ (ยังไม่ทำทันที — สร้างข้อเสนอให้ผู้ใช้กดยืนยันก่อน · ระบบตัดสินด้วยสิทธิ์ของคนที่กดยืนยัน) · ระบุ decision (APPROVED/REJECTED) และ requestId (ถ้าทราบ) หรือ requestSummary (คำค้นชนิดเอกสาร) · note ถ้ามี · ดูคำขอที่รอได้จากเครื่องมือ approvals_pending",
    parameters: {
      type: "object",
      properties: {
        requestId: { type: "string", description: "รหัสคำขอ (ถ้าทราบ)" },
        requestSummary: { type: "string", description: "คำค้นระบุคำขอ เช่น ชนิดเอกสาร (ถ้าไม่ทราบรหัส)" },
        decision: { type: "string", enum: ["APPROVED", "REJECTED"], description: "ผลการพิจารณา" },
        note: { type: "string", description: "หมายเหตุ (ถ้ามี)" },
      },
      required: ["decision"],
      additionalProperties: false,
    },
  },
  async execute(ctx, args) {
    const a = asRecord(args);
    const decision = a.decision === "REJECTED" ? "REJECTED" : "APPROVED";
    const requestId = String(a.requestId ?? "").trim();
    const requestSummary = String(a.requestSummary ?? "").trim();
    if (!requestId && !requestSummary) {
      return JSON.stringify({ error: "ต้องระบุคำขอ (requestId หรือ requestSummary)", suggestion: "ดูคำขอที่รอได้จากเครื่องมือ approvals_pending" });
    }
    const payload: Record<string, unknown> = { decision };
    if (requestId) payload.requestId = requestId;
    if (requestSummary) payload.requestSummary = requestSummary;
    // HRAPI-INT-2B ▸ แอปที่เชื่อมโดยไม่ได้ติ๊กงานบุคคล: ตอบเหมือนกันทุกกรณี (ไม่บอกว่ามีคำขอของงานบุคคล) และตอนคนกดยืนยัน = ไม่ตัดสินคำขอของงานบุคคล (proposals.ts) ◂
    const noHr = await hrApprovalsHiddenFrom(ctx);
    if (noHr) payload.notHr = true;
    // HR LEAVE-3 ▸ R2: จดขั้นปัจจุบันตอนเสนอ (อ่านผูกร้าน) — กดยืนยันหลังคำขอเลื่อนขั้นแล้ว = ไม่ตัดสินขั้นถัดไปแทน ◂
    if (requestId) {
      const cur = await tenantDb({ tenantId: ctx.tenantId }).approvalRequest.findFirst({ where: { id: requestId }, select: { currentStepOrder: true } });
      if (cur) payload.expectedStep = cur.currentStepOrder;
    }
    let resolved = ""; // HR LEAVE-3 ▸ W10 ◂
    if (!requestId) {
      // HR LEAVE-3 ▸ W2 (r3): ค้นจากคำค้นตอนเสนอ (ชุดเดียวกับหน้าอนุมัติ = listPending ของผู้เสนอ) — เจอใบเดียว ⇒ จด requestId + ขั้นที่เห็นไว้ในข้อเสนอ ·
      //   กดยืนยันหลังมีคนเลื่อนขั้นไปแล้ว = ไม่ตัดสินอะไร · ไม่เจอ/หลายใบ/ไม่รู้ตัวผู้เสนอ = เหมือนเดิม (ค้นตอนยืนยัน) ◂
      const am = aiActorMembership(ctx.actor), uid = aiActorUserId(ctx.actor);
      const hit = am && uid ? (await approvalListPending({ tenantId: ctx.tenantId }, { ...am, userId: uid })).filter((r) => (!noHr || !isHrApprovalEntity(r.entityType)) && (r.entityType.includes(requestSummary) || r.entityId.includes(requestSummary))) : [];
      if (hit.length === 1) {
        payload.requestId = hit[0].id;
        payload.expectedStep = hit[0].currentStepOrder;
        resolved = `${approvalEntityLabel(hit[0].entityType)} รหัส ${hit[0].entityId} (ขั้นที่ ${hit[0].currentStepOrder})`; // HR LEAVE-3 ▸ W10: ข้อเสนอเอ่ยชื่อคำขอที่ค้นเจอ (ชนิด + รหัสแบบหน้าอนุมัติ) ไม่ใช่คำค้น ◂
      }
    }
    const note = String(a.note ?? "").trim();
    if (note) payload.note = note;
    const verb = decision === "APPROVED" ? "อนุมัติ" : "ปฏิเสธ";
    const which = requestId ? `รหัส ${requestId}` : resolved || `"${requestSummary}"`; // HR LEAVE-3 ▸ W10 ◂
    return propose(ctx, "approval_decide", `${verb}คำขอ ${cardText(which)}${note ? `\nหมายเหตุ: ${cardText(note)}` : ""}`, payload);
  },
};

// ── B2-A8) inventory_consume — เสนอตัดสินค้าออกจากคลัง (เบิกใช้/ของเสีย) ──
const inventoryConsume: AiTool = {
  action: true,
  def: {
    name: "inventory_consume",
    description:
      "เสนอตัดสินค้าออกจากคลัง (เบิกใช้/ของเสีย) — ยังไม่ทำทันที สร้างข้อเสนอให้ผู้ใช้กดยืนยันก่อน · ระบุ sku และ qty (จำนวนที่ตัดออก) · note เหตุผลถ้ามี",
    parameters: {
      type: "object",
      properties: {
        sku: { type: "string", description: "รหัสสินค้า (SKU)" },
        qty: { type: "integer", minimum: 1, description: "จำนวนที่ตัดออก" },
        note: { type: "string", description: "เหตุผล เช่น เบิกใช้/ของเสีย (ถ้ามี)" },
      },
      required: ["sku", "qty"],
      additionalProperties: false,
    },
  },
  async execute(ctx, args) {
    const a = asRecord(args);
    const sku = String(a.sku ?? "").trim();
    const qty = Math.round(Number(a.qty));
    if (!sku) return JSON.stringify({ error: "ต้องระบุรหัสสินค้า" });
    // validate-explain: ตัด qty ≤ 0 ไม่ได้ → อธิบาย ไม่สร้าง proposal
    if (!Number.isFinite(qty) || qty <= 0) {
      return JSON.stringify({ error: "จำนวนที่ตัดออกต้องมากกว่า 0", suggestion: "ระบุจำนวนเป็นจำนวนเต็มบวก" });
    }
    const note = String(a.note ?? "").trim();
    const payload: Record<string, unknown> = { sku, qty };
    if (note) payload.note = note;
    const summary = card`ตัดสินค้ารหัส ${sku} ออกจากคลัง ${qty} หน่วย${note ? ` (${note})` : ""}`;
    return propose(ctx, "inventory_consume", summary, payload);
  },
};

// ── B2-R1) approvals_pending — คำขอที่รออนุมัติทั้งหมด แยกตามชนิดเอกสาร ──
const approvalsPending: AiTool = {
  def: {
    name: "approvals_pending",
    description: "ดูคำขอที่รออนุมัติทั้งหมดของร้าน แยกตามชนิดเอกสาร — คืนจำนวนและรายการล่าสุดในแต่ละชนิด",
    parameters: NO_ARGS,
  },
  async execute(ctx) {
    // CRM C5.5-G1 ▸ ประตูเว็บ (/app/approvals) = `listPending(ctx, m)` ของโมดูลอนุมัติ: เฉพาะคำขอที่ขั้นปัจจุบันรอ "คนนี้" ตัดสิน
    //   (ผู้อนุมัติตรงตัว · OWNER ทุกขั้น · MANAGER ขั้น MANAGER) · คีย์ API กลาง = ทั้งร้านตามเดิม ◂
    const actor = ctx.actor;
    const all = await prisma.approvalRequest.findMany({
      where: { tenantId: ctx.tenantId, status: "PENDING" },
      orderBy: { createdAt: "desc" },
      select: { id: true, entityType: true, entityId: true, amountSatang: true, createdAt: true },
    });
    const mine =
      actor.kind === "apiKey"
        ? null
        : new Set(
            (await approvalListPending({ tenantId: ctx.tenantId }, { ...(aiActorMembership(actor) ?? { role: "STAFF" as const, unitAccess: [], permissions: {} }), userId: aiActorUserId(actor) ?? "" })).map((r) => r.id),
          );
    // HRAPI-INT-2B ▸ แอปที่เชื่อมโดยไม่ได้ติ๊กงานบุคคล: ไม่นับ ไม่แสดงคำขอของงานบุคคล ◂
    const noHr = await hrApprovalsHiddenFrom(ctx);
    const rows = (mine ? all.filter((r) => mine.has(r.id)) : all).filter((r) => !noHr || !isHrApprovalEntity(r.entityType));
    const byType = new Map<string, { เอกสาร: string; ยอดบาท: number | null; วันที่: string | null }[]>();
    for (const r of rows) {
      const arr = byType.get(r.entityType) ?? [];
      arr.push({
        เอกสาร: r.entityId,
        ยอดบาท: r.amountSatang != null ? Math.round(r.amountSatang) / 100 : null,
        วันที่: safeDate(r.createdAt),
      });
      byType.set(r.entityType, arr);
    }
    return JSON.stringify({
      คำขอรออนุมัติทั้งหมด: rows.length,
      แยกตามชนิดเอกสาร: [...byType.entries()].map(([ชนิดเอกสาร, items]) => ({
        ชนิดเอกสาร,
        จำนวน: items.length,
        ล่าสุด: items.slice(0, 5),
      })),
    });
  },
};

// ── B2-R2) rental_active — สัญญาเช่าที่ยังค้างคืน (จองแล้ว/รับของไปแล้ว) ทุกจุดให้เช่า ──
const rentalActive: AiTool = {
  def: {
    name: "rental_active",
    description: "ดูสัญญาเช่าที่ยังค้างคืน (จองแล้ว/รับของไปแล้ว) ทุกจุดให้เช่า — คืนของที่เช่า ลูกค้า และช่วงวันเช่า",
    parameters: NO_ARGS,
  },
  async execute(ctx) {
    const rows = await prisma.rentalBooking.findMany({
      where: { tenantId: ctx.tenantId, status: { in: ["BOOKED", "PICKED_UP"] }, ...unitWhere(ctx.actor) }, // CRM C5.5-G1 ▸ สาขาที่ผู้ถามเปิดได้ ◂
      orderBy: { startDate: "asc" },
      include: { asset: { select: { name: true } } },
    });
    return JSON.stringify({
      สัญญาเช่าที่ค้างคืน: rows.map((r) => ({
        ของ: r.asset?.name ?? null,
        ลูกค้า: r.customerName,
        เบอร์: r.customerPhone,
        ตั้งแต่: safeDate(r.startDate),
        ถึง: safeDate(r.endDate),
        สถานะ: r.status,
      })),
    });
  },
};

// ══════════════════════════════════════════════════════════════════
// Wave5-A read tools — เปิดตาให้ AI มองโมดูลที่เดิมไม่มี tool
// (ร้านอาหาร / ตั๋วอีเวนต์ / การเงิน / ลูกค้ามุ่งหวัง / แต้ม / ตารางนัดล่วงหน้า)
// ทุกตัว scope ด้วย tenantId ตรง ๆ (แบบ today_appointments/queue_waiting) — ไม่ throw ถ้าไม่มีข้อมูล
// ══════════════════════════════════════════════════════════════════

// วันแรกของเดือนปัจจุบัน (เวลาไทย) — ใช้ตัดช่วงสรุปการเงินเดือนนี้
function monthStartBkk(): Date {
  const key = dayKeyBangkok(new Date()); // YYYY-MM-DD (BKK)
  return new Date(`${key.slice(0, 7)}-01T00:00:00+07:00`);
}

// ── W5-R1) restaurant_today — สรุปออเดอร์/ยอดขาย/โต๊ะที่เปิดของร้านอาหารวันนี้ ──
const restaurantToday: AiTool = {
  def: {
    name: "restaurant_today",
    description:
      "สรุปร้านอาหารวันนี้ (ตามเวลาไทย) — จำนวนออเดอร์ ยอดขายรวมเป็นบาท และจำนวนโต๊ะที่ยังเปิดอยู่ · ใช้ตอบคำถามเช่น 'วันนี้ร้านอาหารขายไปเท่าไหร่' 'มีกี่ออเดอร์' 'โต๊ะเปิดอยู่กี่โต๊ะ'",
    parameters: NO_ARGS,
  },
  async execute(ctx) {
    const today = dayKeyBangkok(new Date());
    const dayStart = new Date(`${today}T00:00:00+07:00`);
    const [orderCount, openTables, revAgg] = await Promise.all([
      // CRM C5.5-G1 ▸ ทุกตัวนับเฉพาะสาขาที่ผู้ถามเปิดได้ (หน้าร้านอาหาร = requireUnit) ◂
      prisma.restaurantOrder.count({ where: { tenantId: ctx.tenantId, bizDate: today, status: { not: "CANCELLED" }, ...unitWhere(ctx.actor) } }),
      prisma.tableSession.count({ where: { tenantId: ctx.tenantId, status: "OPEN", ...unitWhere(ctx.actor) } }),
      prisma.posSale.aggregate({
        where: { tenantId: ctx.tenantId, sourceModule: "RESTAURANT", status: "PAID", docType: "SALE", createdAt: { gte: dayStart }, ...unitWhere(ctx.actor) }, // MAIN-MERGE ▸ POS docType SALE + CRM unitWhere ◂
        _sum: { grandTotalSatang: true },
      }),
    ]);
    if (orderCount === 0 && openTables === 0 && !revAgg._sum.grandTotalSatang) {
      return JSON.stringify({ วันที่: today, ข้อความ: "ยังไม่มีออเดอร์ร้านอาหารวันนี้" });
    }
    return JSON.stringify({
      วันที่: today,
      จำนวนออเดอร์วันนี้: orderCount,
      ยอดขายวันนี้บาท: Math.round(revAgg._sum.grandTotalSatang ?? 0) / 100,
      โต๊ะที่เปิดอยู่: openTables,
    });
  },
};

// ── W5-R2) ticket_event_sales — ยอดขายตั๋ว/เช็คอิน ต่ออีเวนต์ (param eventId optional) ──
const ticketEventSales: AiTool = {
  def: {
    name: "ticket_event_sales",
    description:
      "สรุปยอดขายตั๋วงานอีเวนต์ — จำนวนตั๋วที่ขาย/เช็คอิน และยอดเงินต่ออีเวนต์ · ไม่ระบุ eventId = สรุปทุกอีเวนต์ที่ยังไม่ถูกเก็บ · ใช้ตอบเช่น 'ขายตั๋วไปเท่าไหร่แล้ว' 'อีเวนต์นี้เช็คอินกี่คน'",
    parameters: {
      type: "object",
      properties: {
        eventId: { type: "string", description: "รหัสอีเวนต์ (ถ้าต้องการเจาะจงงานเดียว)" },
      },
      additionalProperties: false,
    },
  },
  async execute(ctx, args) {
    const eventId = String(asRecord(args).eventId ?? "").trim();
    const events = await prisma.ticketEvent.findMany({
      where: { tenantId: ctx.tenantId, archivedAt: null, ...(eventId ? { id: eventId } : {}), ...unitWhere(ctx.actor) }, // CRM C5.5-G1 ▸ สาขาที่ผู้ถามเปิดได้ ◂
      orderBy: { startAt: "desc" },
      take: 20,
      select: { id: true, name: true, startAt: true, status: true },
    });
    if (events.length === 0) {
      return JSON.stringify({ ข้อความ: eventId ? "ไม่พบอีเวนต์นี้" : "ยังไม่มีอีเวนต์" });
    }
    const ids = events.map((e) => e.id);
    const [paidAgg, admValid, admChecked] = await Promise.all([
      prisma.ticketOrder.groupBy({
        by: ["eventId"],
        where: { tenantId: ctx.tenantId, eventId: { in: ids }, status: "PAID" },
        _sum: { totalSatang: true },
        _count: true,
      }),
      prisma.ticketAdmission.groupBy({
        by: ["eventId"],
        where: { tenantId: ctx.tenantId, eventId: { in: ids }, status: { in: ["VALID", "CHECKED_IN"] } },
        _count: true,
      }),
      prisma.ticketAdmission.groupBy({
        by: ["eventId"],
        where: { tenantId: ctx.tenantId, eventId: { in: ids }, status: "CHECKED_IN" },
        _count: true,
      }),
    ]);
    const paidMap = new Map(paidAgg.map((r) => [r.eventId, { revenue: r._sum.totalSatang ?? 0, orders: r._count }]));
    const validMap = new Map(admValid.map((r) => [r.eventId, r._count]));
    const checkedMap = new Map(admChecked.map((r) => [r.eventId, r._count]));
    return JSON.stringify({
      อีเวนต์: events.map((e) => ({
        อีเวนต์: e.name,
        วันที่: safeDate(e.startAt),
        ตั๋วที่ออก: validMap.get(e.id) ?? 0,
        เช็คอินแล้ว: checkedMap.get(e.id) ?? 0,
        บิลที่ชำระแล้ว: paidMap.get(e.id)?.orders ?? 0,
        ยอดขายบาท: Math.round(paidMap.get(e.id)?.revenue ?? 0) / 100,
      })),
    });
  },
};

// ── W5-R3) financial_summary — สรุปการเงินเดือนนี้ (ประมาณการ ไม่ใช่งบบัญชีทางการ) ──
// conservative: รายได้ = ยอดขาย POS ที่ชำระแล้ว · รายจ่าย = เอกสารค่าใช้จ่าย/บันทึกซื้อที่บันทึกไว้
// (ไม่รวมร่าง ตัด VOIDED/CANCELLED · ยอดขายเฉพาะสาขาที่ผู้ถามเข้าถึง — audit 1214 S2-A) — เป็นตัวเลข "คร่าว ๆ" ให้เจ้าของเห็นภาพ ไม่ใช่ P&L จาก GL
const financialSummary: AiTool = {
  def: {
    name: "financial_summary",
    description:
      "สรุปการเงินเดือนนี้แบบคร่าว ๆ — รายได้ (จากยอดขายที่ชำระแล้ว) รายจ่าย (จากค่าใช้จ่าย/บันทึกซื้อที่บันทึกไว้) และกำไรโดยประมาณ · ใช้ตอบเช่น 'เดือนนี้กำไรเท่าไหร่' 'สรุปรายรับรายจ่ายเดือนนี้' · เป็นตัวเลขประมาณการ ไม่ใช่งบการเงินทางบัญชี",
    parameters: NO_ARGS,
  },
  async execute(ctx) {
    const start = monthStartBkk();
    // S1.3b ▸ (รีวิว C4) รายได้มาจากบิล POS — pos OFF ⇒ ไม่อ่านยอดขาย · ไม่คืนรายได้/กำไร (กำไรเผยรายได้) · บอกว่าข้าม ◂
    const posOff = moduleOff(ctx.access, "pos");
    // audit 1214 S2-A (R3 กลาง 15) ▸ ยอดขายเฉพาะสาขาที่ผู้ถามเข้าถึง (เจ้าของ/สิทธิ์ทุกสาขา = ทั้งร้าน · คีย์ API = ไม่มีสาขา) ◂
    const viewer = aiActorMembership(ctx.actor);
    const allUnits = viewer?.role === "OWNER" || (Array.isArray(viewer?.unitAccess) && viewer.unitAccess.includes("*"));
    const units = allUnits ? null : Array.isArray(viewer?.unitAccess) ? viewer.unitAccess.filter((u): u is string => typeof u === "string") : [];
    // audit 1214 RV2 (A2 พบเพิ่ม) ▸ รายจ่าย = เอกสารฝั่งจ่ายของทั้งร้าน (ไม่มีสาขาของ POS ผูกกับเอกสารซื้อ/ค่าใช้จ่าย) ⇒
    //   ตอบเฉพาะผู้ที่ดูฝั่งรายจ่ายได้ (account.expense.view) และเข้าถึงทุกสาขา · ไม่งั้นข้ามรายจ่าย (และกำไรที่เผยรายจ่าย) พร้อมบอกเหตุ ◂
    const expOk = !!viewer && units === null && accountCanMember(viewer, "account.expense.view");
    const [revAgg, expAgg] = await Promise.all([
      posOff
        ? Promise.resolve(null)
        : prisma.posSale.aggregate({
            where: { tenantId: ctx.tenantId, status: "PAID", docType: "SALE", createdAt: { gte: start }, ...(units ? { unitId: { in: units } } : {}) },
            _sum: { grandTotalSatang: true },
          }),
      expOk
        ? prisma.accountDocument.aggregate({
            where: {
              tenantId: ctx.tenantId,
              docType: { in: ["EXPENSE", "PURCHASE"] },
              status: { notIn: ["VOIDED", "CANCELLED", "DRAFT"] }, // audit 1214 S2-A (R3 กลาง 15) ▸ ร่างยังไม่ใช่รายจ่าย ◂
              issueDate: { gte: start },
            },
            _sum: { grandTotal: true },
          })
        : Promise.resolve(null),
    ]);
    if (!expAgg) {
      const revenueOnly = revAgg ? Math.round(revAgg._sum.grandTotalSatang ?? 0) / 100 : null;
      return JSON.stringify({
        เดือน: dayKeyBangkok(start).slice(0, 7),
        ...(revenueOnly === null ? {} : { รายได้บาท: revenueOnly }),
        ข้าม: [...(revAgg ? [] : [skippedSectionNote("pos")]), "รายจ่าย (ต้องมีสิทธิ์ดูเอกสารฝั่งรายจ่ายและเข้าถึงทุกสาขา — รายจ่ายเป็นยอดของทั้งร้าน)"],
        หมายเหตุ: "ไม่ได้ดูรายจ่าย จึงสรุปกำไรไม่ได้ · ตัวเลขเป็นประมาณการ ไม่ใช่งบการเงินทางบัญชี",
      });
    }
    const expense = Math.round(expAgg._sum.grandTotal ?? 0) / 100;
    if (!revAgg) {
      return JSON.stringify({
        เดือน: dayKeyBangkok(start).slice(0, 7),
        ...(expense === 0 ? { ข้อความ: "ยังไม่มีข้อมูลรายจ่ายเดือนนี้" } : { รายจ่ายบาท: expense }),
        ข้าม: [skippedSectionNote("pos")],
        หมายเหตุ: "ไม่ได้ดูรายได้จากยอดขายหน้าร้าน จึงสรุปกำไรไม่ได้ · ตัวเลขรายจ่ายเป็นประมาณการจากค่าใช้จ่ายที่บันทึกไว้ ไม่ใช่งบการเงินทางบัญชี",
      });
    }
    const revenue = Math.round(revAgg._sum.grandTotalSatang ?? 0) / 100;
    if (revenue === 0 && expense === 0) {
      return JSON.stringify({ เดือน: dayKeyBangkok(start).slice(0, 7), ข้อความ: "ยังไม่มีข้อมูลการเงินเดือนนี้" });
    }
    return JSON.stringify({
      เดือน: dayKeyBangkok(start).slice(0, 7),
      รายได้บาท: revenue,
      รายจ่ายบาท: expense,
      กำไรคร่าวบาท: Math.round((revenue - expense) * 100) / 100,
      หมายเหตุ: "ตัวเลขประมาณการจากยอดขายที่ชำระแล้วและค่าใช้จ่ายที่บันทึกไว้ ไม่ใช่งบการเงินทางบัญชี",
    });
  },
};

// ── W5-R4) recent_leads — ลูกค้ามุ่งหวังล่าสุด (CRM + ผู้กรอกฟอร์ม) ──
// ดึงชื่อจากคำตอบฟอร์มแบบ best-effort (หา key ที่สื่อถึงชื่อ ไม่งั้นใช้ค่าข้อความแรก)
function nameFromAnswers(ans: unknown): string | null {
  if (!ans || typeof ans !== "object") return null;
  const obj = ans as Record<string, unknown>;
  for (const [k, v] of Object.entries(obj)) {
    if (/name|ชื่อ/i.test(k) && typeof v === "string" && v.trim()) return v.trim();
  }
  for (const v of Object.values(obj)) {
    if (typeof v === "string" && v.trim()) return v.trim();
  }
  return null;
}
const recentLeads: AiTool = {
  def: {
    name: "recent_leads",
    description:
      "ดูลูกค้ามุ่งหวัง (lead) ล่าสุดของร้าน — จากระบบ CRM และจากผู้ที่กรอกฟอร์มติดต่อ · คืนชื่อ ช่องทางที่มา และเวลา · ใช้ตอบเช่น 'มีลูกค้ามุ่งหวังใหม่ไหม' 'ใครกรอกฟอร์มเข้ามาบ้าง'",
    parameters: {
      type: "object",
      properties: {
        limit: { type: "integer", minimum: 1, maximum: 50, description: "จำนวนรายการล่าสุด (ค่าเริ่มต้น 15)" },
      },
      additionalProperties: false,
    },
  },
  async execute(ctx, args) {
    const raw = Number(asRecord(args).limit);
    const limit = Number.isFinite(raw) && raw > 0 ? Math.min(Math.floor(raw), 50) : 15;
    const [contacts, subs] = await Promise.all([
      // CRM C5.5-G1 ▸ เดิม = ผู้ติดต่อทุกระบบ CRM ของร้านพร้อมเบอร์เต็ม · ตอนนี้ = เฉพาะที่ผู้ถามมองเห็น + เบอร์ปิดบังตามกติกาผู้ช่วยของ CRM ◂
      visibleCrmLeads(ctx.actor, ctx.tenantId, limit),
      prisma.formSubmission.findMany({
        where: { tenantId: ctx.tenantId, crmContactId: null },
        orderBy: { createdAt: "desc" },
        take: limit,
        select: { answersJson: true, createdAt: true, form: { select: { name: true } } },
      }),
    ]);
    const bkk = (d: Date) => d.toLocaleString("th-TH", { timeZone: "Asia/Bangkok", dateStyle: "short", timeStyle: "short" });
    type Lead = { ชื่อ: string; เบอร์: string | null; ช่องทาง: string; createdAt: Date };
    const merged: Lead[] = [
      ...contacts.map((c) => ({ ชื่อ: c.name, เบอร์: c.phone ?? null, ช่องทาง: c.source?.trim() || "CRM", createdAt: c.createdAt })),
      ...subs.map((s) => ({
        ชื่อ: nameFromAnswers(s.answersJson) ?? "(ไม่ระบุชื่อ)",
        เบอร์: null,
        ช่องทาง: `ฟอร์ม: ${s.form?.name ?? "ไม่ทราบชื่อฟอร์ม"}`,
        createdAt: s.createdAt,
      })),
    ];
    if (merged.length === 0) {
      return JSON.stringify({ ข้อความ: "ยังไม่มีลูกค้ามุ่งหวังหรือผู้กรอกฟอร์มล่าสุด" });
    }
    const items = merged
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .slice(0, limit)
      .map((l) => ({ ชื่อ: l.ชื่อ, เบอร์: l.เบอร์, ช่องทาง: l.ช่องทาง, เมื่อ: bkk(l.createdAt) }));
    return JSON.stringify({ ลูกค้ามุ่งหวังล่าสุด: items });
  },
};

// ── W5-R5) customer_points — แต้มคงเหลือของลูกค้า (ค้นจากชื่อ/เบอร์/รหัสสมาชิก) ──
const customerPoints: AiTool = {
  def: {
    name: "customer_points",
    description:
      "ดูแต้มสะสมคงเหลือของลูกค้า — ค้นจากชื่อ เบอร์โทร หรือรหัสสมาชิก แล้วคืนแต้มคงเหลือ (สูงสุด 5 ราย) · ใช้ตอบเช่น 'ลูกค้าสมชายมีแต้มเท่าไหร่' 'เช็คแต้มเบอร์ 08...'",
    parameters: {
      type: "object",
      properties: {
        query: { type: "string", description: "คำค้น เช่น ชื่อลูกค้า เบอร์โทร หรือรหัสสมาชิก" },
      },
      required: ["query"],
      additionalProperties: false,
    },
  },
  async execute(ctx, args) {
    // S1.3b ▸ (รีวิว C1) แต้มคือเนื้อหาทั้งหมดของเครื่องมือนี้ ⇒ point OFF = ปฏิเสธทั้งเครื่องมือ (ไม่ค้นสมาชิกเลย) ◂
    const pointLevel = ctx.access ? levelVerdict(ctx.access, "point", false) : null;
    if (pointLevel && !pointLevel.ok) return JSON.stringify({ error: pointLevel.reason });
    const query = String(asRecord(args).query ?? "").trim();
    if (!query) return JSON.stringify({ ข้อความ: "ยังไม่ได้ระบุชื่อ/เบอร์/รหัสสมาชิกของลูกค้า" });
    // CRM C5.5-G1 ▸ เฉพาะสมาชิกที่ผู้ถามมองเห็น (ไม่เห็น = "ไม่พบ" เหมือนหน้าสมาชิก ไม่บอกว่ามีอยู่) ◂
    const rows = await searchMembers(ctx.actor, ctx.tenantId, query, 5);
    if (rows.length === 0) {
      return JSON.stringify({ ข้อความ: `ไม่พบลูกค้าที่ตรงกับ "${query}"` });
    }
    const withPoints = await Promise.all(
      rows.map(async (c) => {
        const points = c.memberSystemId ? await getCustomerPoints(ctx.tenantId, c.memberSystemId, c.id) : 0;
        return {
          ชื่อ: c.name ?? "ไม่ระบุชื่อ",
          เบอร์: c.phoneMasked,
          รหัสสมาชิก: c.memberCode ?? null,
          แต้มคงเหลือ: points,
        };
      }),
    );
    return JSON.stringify({ แต้มลูกค้า: withPoints });
  },
};

// ── W5-R6) upcoming_schedule — นัด/เข้าพัก/วันลา ที่กำลังจะถึง (N วันข้างหน้า) ──
// CRM C5.5-G1 ▸ ขอบเขต = ของปฏิทิน (calendar.event.read · สาขาที่เปิดได้ · วันลาต้อง hr.leave.read) — ไม่มี write path ◂
const upcomingSchedule: AiTool = {
  def: {
    name: "upcoming_schedule",
    description:
      "สรุปตารางที่กำลังจะถึงในกี่วันข้างหน้า — นัดหมายบริการ การเข้าพัก (เช็คอิน) และวันลาของพนักงาน · ใช้ตอบเช่น 'สัปดาห์นี้มีนัดอะไรบ้าง' 'ใครจะเข้าพัก/ลาบ้างเร็ว ๆ นี้'",
    parameters: {
      type: "object",
      properties: {
        days: { type: "integer", minimum: 1, maximum: 90, description: "จำนวนวันข้างหน้า (ค่าเริ่มต้น 7)" },
        includeCancelled: INCLUDE_CANCELLED_PARAM,
      },
      additionalProperties: false,
    },
  },
  async execute(ctx, args) {
    const includeCancelled = asRecord(args).includeCancelled === true; // SEC S3a.1-R2 ▸ R-Z41 ◂
    const raw = Number(asRecord(args).days);
    const days = Number.isFinite(raw) && raw > 0 ? Math.min(Math.floor(raw), 90) : 7;
    const from = new Date();
    const to = new Date(from.getTime() + days * 86_400_000);
    // CRM C5.5-G1 ▸ ประตูเว็บ = ปฏิทิน (`calendar.event.read` ที่ runTool) · นัด/เข้าพักกรองสาขาด้วย filterAccessibleUnitIds
    //   ความหมายเดียวกัน (unitWhere) · วันลาต้องมี `hr.leave.read` เพิ่ม (calendar/service ตัวเดียวกัน) — ไม่มี = ไม่ดึงเลย ◂
    const lm = aiActorMembership(ctx.actor);
    // HRAPI-FINAL-FIX (B1 · N1) ▸ แอปที่คนเชื่อมโดยไม่ได้ติ๊ก "กะ เวลา ลา" = ไม่ดึงวันลาเลย · ห้องที่มีคนอื่น = เห็นว่าใครลาวันไหนตามเดิม แต่ไม่บอกประเภท (ลาป่วย) ◂
    const hrHidden = await hrHiddenFrom(ctx, "hr_time");
    const seesLeaves = !hrHidden && (ctx.actor.kind === "apiKey" || (!!lm && membershipCan(lm, { module: "hr", action: "hr.leave.read" })));
    const seesLeaveType = seesLeaves && !(await hrSharedChatRefusal(ctx, "hr_time"));
    // HR H1.1 R12 ▸ R12.2 (M-1): วันลาตามขอบเขตสาขาของผู้ถาม — ต่อระบบ HR: scopedLeaveWhere(hrScopeOf(m)) (ทุกสาขา = ไม่กรอง · คีย์ API = ไม่กรอง) ◂
    const leaveScope = lm ? hrScopeOf(lm) : null;
    const leaveBranch =
      seesLeaves && leaveScope && leaveScope.unitIds !== "*"
        ? {
            OR: (
              await Promise.all(
                (await prisma.appSystem.findMany({ where: { tenantId: ctx.tenantId, type: "HR" }, select: { id: true }, take: 50 })).map(async (s) => {
                  const w = await scopedLeaveWhere({ tenantId: ctx.tenantId, systemId: s.id }, leaveScope);
                  return w ? { AND: [{ systemId: s.id }, w] } : null;
                }),
              )
            ).filter((x) => x !== null),
          }
        : {};
    // S1.3b ▸ (รีวิว C1 D2) อ่านข้ามโมดูล: นัดหมาย (booking) · เข้าพัก (hotel) · วันลา (hr) ที่เจ้าของปิด ⇒ ไม่ดึงส่วนนั้น + บอกว่าข้าม
    //   (ไม่ปฏิเสธทั้งเครื่องมือ — ส่วนที่เหลือยังตอบได้) ◂
    const offBooking = moduleOff(ctx.access, "booking");
    const offHotel = moduleOff(ctx.access, "hotel");
    const offHr = moduleOff(ctx.access, "hr");
    const apptScope = offBooking ? { where: {}, hidden: [] } : await apptScopeOf(ctx); // AIGAP ก16 ▸ เฉพาะส่วนนัด: + ด่านคิวแถวเดียว (กติกาเดียวกับ booking_appointments) ◂
    const skipped = [
      ...(offBooking ? [skippedSectionNote("booking")] : []),
      ...apptSkipNotes(apptScope.hidden),
      ...(offHotel ? [skippedSectionNote("hotel")] : []),
      ...(offHr ? [skippedSectionNote("hr")] : []),
      ...(!offHr && hrHidden && ctx.external ? ["ข้ามวันลาของพนักงาน (แอปนี้ไม่ได้รับอนุญาตเรื่องกะ เวลา และการลา)"] : []),
    ];
    const skipNote = skipped.length > 0 ? { ข้าม: skipped } : {};
    const [appts, stays, leaves] = await Promise.all([
      offBooking
        ? Promise.resolve([])
        : prisma.appointment.findMany({
            where: { tenantId: ctx.tenantId, ...(includeCancelled ? {} : { status: { notIn: ["CANCELLED", "NO_SHOW"] } }), startAt: { gte: from, lt: to }, ...apptScope.where },
            orderBy: { startAt: "asc" },
            take: 50,
            include: { service: { select: { name: true } } },
          }),
      offHotel
        ? Promise.resolve([])
        : prisma.hotelReservation.findMany({
            where: { tenantId: ctx.tenantId, status: { not: "CANCELLED" }, checkInDate: { gte: from, lt: to }, ...unitWhere(ctx.actor) },
            orderBy: { checkInDate: "asc" },
            take: 50,
            include: { roomType: { select: { name: true } } },
          }),
      seesLeaves && !offHr
        ? prisma.hrLeave.findMany({
            where: { tenantId: ctx.tenantId, status: { in: ["PENDING", "APPROVED"] }, fromDate: { gte: from, lt: to }, ...leaveBranch },
            orderBy: { fromDate: "asc" },
            take: 50,
            include: { employee: { select: { name: true } } },
          })
        : Promise.resolve([]),
    ]);
    if (appts.length === 0 && stays.length === 0 && leaves.length === 0) {
      return JSON.stringify({ ข้อความ: `ยังไม่มีนัด/เข้าพัก/วันลา ในช่วง ${days} วันข้างหน้า`, ...skipNote });
    }
    const timeBkk = (d: Date) =>
      d.toLocaleString("th-TH", { timeZone: "Asia/Bangkok", dateStyle: "short", timeStyle: "short" });
    const apptRows = [];
    for (const a of appts) {
      const deposit = includeCancelled ? await depositOfAppt(ctx.tenantId, a) : undefined;
      apptRows.push({ id: a.id, เมื่อ: timeBkk(a.startAt), บริการ: a.service?.name ?? "นัดหมาย", ลูกค้า: a.customerName, ...(APPT_STATUS_TH[a.status] ? { สถานะ: APPT_STATUS_TH[a.status] } : {}), ...(deposit ? { มัดจำ: deposit } : {}) });
    }
    return JSON.stringify({
      ช่วงเวลา: `${days} วันข้างหน้า`,
      นัดหมาย: apptRows,
      การเข้าพัก: stays.map((r) => ({ เช็คอิน: safeDate(r.checkInDate), ห้อง: r.roomType?.name ?? "ห้องพัก", ผู้เข้าพัก: r.guestName })),
      วันลา: leaves.map((l) => ({ ตั้งแต่: safeDate(l.fromDate), ถึง: safeDate(l.toDate), พนักงาน: l.employee?.name ?? "พนักงาน", ...(seesLeaveType ? { ประเภท: l.type } : {}) })),
      ...skipNote,
    });
  },
};

// ══════════════════════════════════════════════════════════════════
// Wave5-B — สั่งงานแทนโมดูลที่เดิม AI ทำแทนไม่ได้
// action 3 (แจก/หักแต้ม · จ่ายเงินตั๋ว · ปิดบิลร้านอาหาร) ผ่าน proposal-confirm
// + read 1 (งานของฉัน) · resolve entity อยู่ใน dispatch (proposals.ts)
// ══════════════════════════════════════════════════════════════════

// ── W5B-A1) point_adjust — เสนอแจก/หักแต้มลูกค้า (NORMAL) ──
const pointAdjust: AiTool = {
  action: true,
  def: {
    name: "point_adjust",
    description:
      "เสนอแจกหรือหักแต้มสะสมของสมาชิก (ยังไม่ทำทันที — สร้างข้อเสนอให้ผู้ใช้กดยืนยันก่อน) · ระบุ delta (จำนวนแต้ม: บวก=แจก ลบ=หัก เช่น 50 หรือ -20) และตัวระบุสมาชิก: รหัสสมาชิก (memberCode) หรือเบอร์โทร (customerPhone) หรือชื่อ (customerName) อย่างใดอย่างหนึ่ง · reason (เหตุผล) ถ้ามี · ใช้เฉพาะปรับแต้มพิเศษ (ของขวัญ/ชดเชย/แก้ยอดผิด) — **ห้ามใช้แทนแต้มจากการซื้อ** (บิลขายให้ใส่ memberId ใน pos_create_sale แล้วระบบคิดแต้มตามอัตราร้านเอง) · เกินเพดานของร้าน = เข้าสายอนุมัติก่อน แต้มยังไม่ขยับ",
    parameters: {
      type: "object",
      properties: {
        delta: { type: "integer", description: "จำนวนแต้ม บวก=แจก ลบ=หัก (ห้ามเป็น 0)" },
        memberCode: { type: "string", description: "รหัสสมาชิก 6 ตัว (แม่นสุด ถ้ามี)" },
        customerPhone: { type: "string", description: "เบอร์โทรสมาชิก (ถ้าไม่ทราบรหัส)" },
        customerName: { type: "string", description: "ชื่อสมาชิก (ถ้าไม่ทราบรหัส/เบอร์)" },
        reason: { type: "string", description: "เหตุผลที่ปรับแต้ม (ถ้ามี)" },
      },
      required: ["delta"],
      additionalProperties: false,
    },
  },
  async execute(ctx, args) {
    const a = asRecord(args);
    const delta = Math.round(Number(a.delta));
    // validate-explain: แต้มต้องเป็นจำนวนเต็มไม่เท่ากับ 0 → อธิบาย ไม่สร้าง proposal
    if (!Number.isInteger(delta) || delta === 0) {
      return JSON.stringify({ error: "จำนวนแต้มต้องเป็นจำนวนเต็มที่ไม่เท่ากับ 0", suggestion: "เช่น 50 (แจก) หรือ -20 (หัก)" });
    }
    const memberCode = String(a.memberCode ?? "").trim();
    const customerPhone = String(a.customerPhone ?? "").trim();
    const customerName = String(a.customerName ?? "").trim();
    if (!memberCode && !customerPhone && !customerName) {
      return JSON.stringify({ error: "ต้องระบุรหัสสมาชิก เบอร์โทร หรือชื่อสมาชิกอย่างใดอย่างหนึ่ง" });
    }
    const reason = String(a.reason ?? "").trim();
    const payload: Record<string, unknown> = { delta };
    if (memberCode) payload.memberCode = memberCode;
    if (customerPhone) payload.customerPhone = customerPhone;
    if (customerName) payload.customerName = customerName;
    if (reason) payload.reason = reason;
    const r = await pinMember(ctx, "point_adjust", payload); // AIGAP2 ◂
    return "error" in r ? r.error : propose(ctx, "point_adjust", r.summary, payload);
  },
};

// ── W5B-A2) ticket_mark_paid — เสนอรับชำระเงินออเดอร์ตั๋วอีเวนต์ (NORMAL) ──
const ticketMarkPaid: AiTool = {
  action: true,
  def: {
    name: "ticket_mark_paid",
    description:
      "เสนอรับชำระเงินออเดอร์ตั๋วงานอีเวนต์ที่รอชำระ (ยังไม่ทำทันที — สร้างข้อเสนอให้ผู้ใช้กดยืนยันก่อน · เมื่อยืนยันจะบันทึกเป็นยอดขายให้อัตโนมัติ) · ระบุ orderNo (เลขที่ออเดอร์ เช่น TO-250711-0001 — แม่นสุด) หรือระบุ eventName (ชื่องาน) + buyerName/buyerPhone (ผู้ซื้อ) เพื่อค้นหาออเดอร์",
    parameters: {
      type: "object",
      properties: {
        orderNo: { type: "string", description: "เลขที่ออเดอร์ตั๋ว เช่น TO-250711-0001" },
        eventName: { type: "string", description: "ชื่องานอีเวนต์ (จับคู่บางส่วนได้)" },
        buyerName: { type: "string", description: "ชื่อผู้ซื้อ (จับคู่บางส่วนได้)" },
        buyerPhone: { type: "string", description: "เบอร์โทรผู้ซื้อ" },
        unitName: ROW_UNIT_PARAM,
        // audit 1214 B2 (R3 กลาง 11) ▸ ช่องทางที่รับเงินจริง — ไม่ระบุ = เงินสด (เดิมลงเงินสดเสมอ) ◂
        payType: { type: "string", enum: ["CASH", "TRANSFER", "PROMPTPAY", "CARD"], description: "ช่องทางที่ลูกค้าจ่าย: CASH เงินสด · TRANSFER โอน · PROMPTPAY พร้อมเพย์ · CARD บัตร (ไม่ระบุ = เงินสด — ถามผู้ใช้ถ้าไม่แน่ใจ)" },
      },
      required: [],
      additionalProperties: false,
    },
  },
  async execute(ctx, args) {
    const a = asRecord(args);
    const orderNo = String(a.orderNo ?? "").trim();
    const eventName = String(a.eventName ?? "").trim();
    const buyerName = String(a.buyerName ?? "").trim();
    const buyerPhone = String(a.buyerPhone ?? "").trim();
    if (!orderNo && !eventName && !buyerName && !buyerPhone) {
      return JSON.stringify({ error: "ต้องระบุเลขที่ออเดอร์ หรือชื่องาน/ผู้ซื้อ", suggestion: "ดูออเดอร์ที่รอชำระได้จากเครื่องมือ ticket_event_sales" });
    }
    const payload: Record<string, unknown> = {};
    if (orderNo) payload.orderNo = orderNo;
    if (eventName) payload.eventName = eventName;
    if (buyerName) payload.buyerName = buyerName;
    if (buyerPhone) payload.buyerPhone = buyerPhone;
    const payType = typeof a.payType === "string" && a.payType in PAY_TH ? a.payType : null;
    if (a.payType !== undefined && a.payType !== null && a.payType !== "" && !payType) return JSON.stringify({ error: "ช่องทางรับเงินต้องเป็น CASH TRANSFER PROMPTPAY หรือ CARD" });
    if (payType) payload.payType = payType;
    // AIGAP2 ▸ การ์ดบอกใบจริงจากฐาน (เลข · งาน · ผู้ซื้อ · ยอด · สาขา) และตรึงใบนั้นไว้ — เลขออเดอร์รันแยกต่อสาขา ◂
    return proposeRow(ctx, "ticket_mark_paid", payload, a.unitName);
  },
};

// ── W5B-A3) restaurant_close_bill — เสนอปิดบิลโต๊ะร้านอาหาร (DESTRUCTIVE — ยืนยัน 2 ชั้น) ──
const restaurantCloseBill: AiTool = {
  action: true,
  def: {
    name: "restaurant_close_bill",
    description:
      "เสนอปิดบิล (เช็คบิล) โต๊ะร้านอาหารที่เปิดอยู่ (ยังไม่ทำทันที — สร้างข้อเสนอให้ผู้ใช้ยืนยัน 2 ชั้นก่อน เพราะสร้างธุรกรรมเงินและปิดโต๊ะ) · ระบุ tableName (หมายเลข/ชื่อโต๊ะ เช่น A1 หรือ 'โต๊ะ 5') · payMethod (CASH=เงินสด ค่าเริ่มต้น / TRANSFER=โอน / PROMPTPAY=พร้อมเพย์) · unitName ถ้ามีหลายสาขา · ยอดคิดตามบิลที่ค้างทั้งหมดตอนเสนอ (สั่งเพิ่มหลังเสนอ = ต้องเสนอใหม่)",
    parameters: {
      type: "object",
      properties: {
        unitName: { type: "string", description: "ชื่อเต็มตรงตัวของร้าน/สาขา (ต้องระบุเมื่อมีหลายสาขา)" },
        tableName: { type: "string", description: "หมายเลข/ชื่อโต๊ะ เช่น A1, โต๊ะ 5 (ชื่อตรงตัวก่อน · ตรงบางส่วนหลายโต๊ะ = ให้ระบุใหม่)" },
        payMethod: { type: "string", enum: ["CASH", "TRANSFER", "PROMPTPAY"], description: "วิธีชำระเงิน (ค่าเริ่มต้นเงินสด)" },
      },
      required: ["tableName"],
      additionalProperties: false,
    },
  },
  async execute(ctx, args) {
    const a = asRecord(args);
    const tableName = String(a.tableName ?? "").trim();
    if (!tableName) return JSON.stringify({ error: "ต้องระบุหมายเลข/ชื่อโต๊ะ" });
    const payload: Record<string, unknown> = { tableName };
    let payMethod = "CASH";
    if (a.payMethod === "TRANSFER") payMethod = "TRANSFER";
    else if (a.payMethod === "PROMPTPAY") payMethod = "PROMPTPAY";
    payload.payMethod = payMethod;
    const unitName = String(a.unitName ?? "").trim();
    if (unitName) payload.unitName = unitName;
    const bad = await pinUnit(ctx, "restaurant_close_bill", payload, true); // AIGAP2 ▸ ใบที่ไม่มีสาขากดไม่ผ่านอยู่แล้ว ⇒ บอกตั้งแต่ตอนเสนอ ◂
    if (bad) return bad;
    const r = await pinTable(ctx, payload); // AIGAP2 ◂
    return "error" in r ? r.error : propose(ctx, "restaurant_close_bill", r.summary, payload);
  },
};

// ── MEM-1) remember_fact — จดความจำถาวร (เขียนทันที) ──
// CRM C5.5-G3 ▸ ผู้จดเป็นเจ้าของร้าน = ข้อเท็จจริงของร้าน (ทุกคนเห็น · ห้ามมีข้อมูลติดต่อ) · คนอื่น = ความจำส่วนตัวของเขา (ดู ./memory.ts) ◂
const rememberFactTool: AiTool = {
  def: {
    name: "remember_fact",
    description:
      "Remember a durable fact or preference for use in later conversations. Writes immediately, no confirmation needed. What the shop owner asks to remember becomes a shop fact every team member's assistant uses; what other team members ask to remember stays private to them. Call it when you hear something worth keeping long term: opening hours, regular closing days, preferred style, shop-specific rules. Never put customers' phone numbers, e-mail addresses or ID numbers into a shop fact (it is refused) — those belong in the member system or CRM. Put one short fact in content.",
    parameters: {
      type: "object",
      properties: {
        content: { type: "string", description: "One short fact, e.g. the shop is closed every Monday" },
      },
      required: ["content"],
      additionalProperties: false,
    },
  },
  async execute(ctx, args) {
    const content = String(asRecord(args).content ?? "").trim();
    if (!content) return JSON.stringify({ error: "ต้องระบุเนื้อหาที่จะจำ" });
    // SEC S1.10 (R-K3) ▸ ในห้องเลขา (มีแถว AiRoom) คนที่ไม่ใช่ OWNER จด = ข้อเท็จจริงของร้านที่รอเจ้าของยืนยัน (PENDING) ·
    //   ห้องเดิม/OWNER = ทางเดิมทุกตัวอักษร · import ตอนเรียก (conversations อ่าน DB) ◂
    let pending = false;
    if (ctx.actor.kind === "member" && ctx.actor.membership.role !== "OWNER" && ctx.conversationId) {
      const { findVisibleConversation } = await import("./conversations");
      pending = !!(await findVisibleConversation({ tenantId: ctx.tenantId, actor: ctx.actor }, ctx.conversationId))?.room;
    }
    // SEC S3a.1-S2 ▸ R-Z22 (L5 M1): ห้องที่มีบริบทลูกค้า (ข้อความลูกค้าอยู่ใน prompt) ⇒ รอเจ้าของยืนยันเสมอ แม้ผู้สั่งเป็น OWNER ◂
    const customerRoom = ctx.actor.kind === "member" && (await secRoomOf(ctx)).customer;
    const saved = await rememberFact(
      { tenantId: ctx.tenantId, actor: ctx.actor },
      content,
      customerRoom ? { pending: true, forcePending: true } : pending ? { pending: true } : undefined,
    );
    if (saved.pending) return JSON.stringify({ จดไว้รอเจ้าของยืนยัน: content, id: saved.id, ขอบเขต: "ข้อเท็จจริงของร้าน — ใช้ได้เมื่อเจ้าของร้านยืนยันแล้ว" });
    const { id, shared } = saved;
    return JSON.stringify({ จำแล้ว: content, id, ขอบเขต: shared ? "ความจำของร้าน (ทุกคนในร้านเห็น)" : "ความจำส่วนตัว (เฉพาะคุณ)" });
  },
};

// ── MEM-2) forget_fact — ลบความจำ (เขียนทันที) โดย id หรือคำค้นในเนื้อหา ──
const forgetFactTool: AiTool = {
  def: {
    name: "forget_fact",
    description:
      "ลบความจำถาวรของร้านที่ไม่ใช้แล้วหรือไม่จริงอีกต่อไป (ลบทันที) — ระบุ id ของความจำ (แม่นสุด) หรือ contentContains (คำค้นในเนื้อหาความจำ) อย่างใดอย่างหนึ่ง · ดูรายการความจำได้จากเครื่องมือ list_memories",
    parameters: {
      type: "object",
      properties: {
        id: { type: "string", description: "รหัสความจำที่จะลบ (ถ้าทราบ)" },
        contentContains: { type: "string", description: "คำค้นในเนื้อหาความจำ (ถ้าไม่ทราบรหัส)" },
      },
      additionalProperties: false,
    },
  },
  async execute(ctx, args) {
    const a = asRecord(args);
    const id = String(a.id ?? "").trim();
    const contentContains = String(a.contentContains ?? "").trim();
    // SEC S3a.1-S2 ▸ R-Z22 (L5 M1): ในห้องเลขา (AiRoom · ห้องบริบทลูกค้า) การลบความจำ = ข้อเสนอ `memory.forget` (คนอนุมัติ · ไม่ลบทันที) ◂
    if ((await secRoomOf(ctx)).room) {
      if (!id && !contentContains) return JSON.stringify({ error: "ต้องระบุ id หรือ contentContains อย่างใดอย่างหนึ่ง" });
      const rows = await listMemories({ tenantId: ctx.tenantId, actor: ctx.actor }, MAX_MEMORY_TAKE, { includePending: true });
      const hits = rows.filter((r) => (id ? r.id === id : r.content.includes(contentContains))).slice(0, 20);
      if (hits.length === 0) return JSON.stringify({ error: id ? `ไม่พบความจำรหัส ${id} ที่คุณลบได้` : `ไม่พบความจำที่ตรงกับ "${contentContains}"` });
      const summary = card`ลบความจำ ${hits.length} เรื่อง: ${hits.map((h) => `"${h.content.slice(0, 60)}"`).join(", ")}`.slice(0, 500);
      return propose(ctx, "memory.forget", summary, { ids: hits.map((h) => h.id) });
    }
    if (id) {
      // CRM C5.5-G3 ▸ ลบได้เฉพาะของตัวเอง (OWNER: + ความจำของร้าน/ระบบ) — อื่น ๆ ตอบเหมือนไม่มี ◂
      const ok = await forgetMemory({ tenantId: ctx.tenantId, actor: ctx.actor }, id);
      return JSON.stringify(ok ? { ลบแล้ว: true, id } : { error: `ไม่พบความจำรหัส ${id} ที่คุณลบได้` });
    }
    if (contentContains) {
      // จับคู่จากคำค้นในความจำที่ผู้ใช้เห็น แล้วลบทีละรายการผ่าน forgetMemory (ด่านสิทธิ์ลบอยู่ข้างใน)
      const rows = await listMemories({ tenantId: ctx.tenantId, actor: ctx.actor }, MAX_MEMORY_TAKE);
      const hits = rows.filter((r) => r.content.includes(contentContains));
      if (hits.length === 0) return JSON.stringify({ error: `ไม่พบความจำที่ตรงกับ "${contentContains}"` });
      const removedRows: string[] = [];
      for (const h of hits) if (await forgetMemory({ tenantId: ctx.tenantId, actor: ctx.actor }, h.id)) removedRows.push(h.content);
      if (removedRows.length === 0) return JSON.stringify({ error: "ความจำที่ตรงกับคำค้นเป็นความจำของร้าน — เจ้าของร้านเท่านั้นที่ลบได้" });
      return JSON.stringify({ ลบแล้ว: removedRows.length, เนื้อหา: removedRows });
    }
    return JSON.stringify({ error: "ต้องระบุ id หรือ contentContains อย่างใดอย่างหนึ่ง" });
  },
};

// ── MEM-3) list_memories — ดูความจำถาวรของร้านทั้งหมด (อ่าน) ──
const listMemoriesTool: AiTool = {
  def: {
    name: "list_memories",
    description:
      "List the durable facts this user's assistant remembers (shop facts plus the user's own private notes), with ids for deletion. Use it when the user asks what you remember, or before forgetting something.",
    parameters: NO_ARGS,
  },
  async execute(ctx) {
    const rows = await listMemories({ tenantId: ctx.tenantId, actor: ctx.actor }, MAX_MEMORY_TAKE);
    const scope = { shop: "ร้าน", private: "ส่วนตัว", system: "ระบบ" } as const;
    return JSON.stringify({
      ความจำของร้าน: rows.map((r) => ({ id: r.id, เนื้อหา: r.content, ขอบเขต: scope[memoryScopeOf(r.id)] })),
    });
  },
};

// ── SUP-1) support_open_case — เปิดเคสแจ้งทีมงานจากห้องแชท (เขียนทันที ไม่ผ่าน proposal) ──
// help-v2: user แจ้งปัญหาระบบ/ร้องเรียน/ขอสิ่งที่ AI ทำแทนไม่ได้ → เปิดเคสส่งแอดมิน แล้วคำตอบเด้งกลับ session เดิม
// action=false (เหมือน remember_fact) — ผูกห้องแชทปัจจุบัน (ctx.conversationId)
// ToolCtx ไม่มี userId (AiConversation ไม่ผูก user) → openedByUserId = "ai-assistant" (sentinel)
const supportOpenCase: AiTool = {
  def: {
    name: "support_open_case",
    description:
      "Open a support case with the Lekaa team when the user reports a system problem, makes a complaint, or asks for something the assistant cannot do (outage, bug, feature request, platform billing issue). Records the case immediately without asking the user to confirm; the team replies inside this same chat. Provide subject (short title) and detail (the problem as the user described it).",
    parameters: {
      type: "object",
      properties: {
        subject: { type: "string", description: "Short title, e.g. receipt printer not working" },
        detail: { type: "string", description: "The problem or request, as the user described it" },
      },
      required: ["subject", "detail"],
      additionalProperties: false,
    },
  },
  async execute(ctx, args) {
    if (!ctx.conversationId) {
      return JSON.stringify({ error: "ต้องอยู่ในห้องแชทก่อนจึงจะเปิดเคสแจ้งทีมงานได้" });
    }
    const a = asRecord(args);
    const subject = String(a.subject ?? "").trim();
    const detail = String(a.detail ?? "").trim();
    if (!subject) return JSON.stringify({ error: "ต้องระบุหัวข้อปัญหา" });
    if (!detail) return JSON.stringify({ error: "ต้องระบุรายละเอียดปัญหา" });
    // SEC S3a.1-S2 ▸ R-Z34 (RC1 M1): ห้องที่มีบริบทลูกค้า ⇒ เปิดเคสเป็นข้อเสนอ `support.open` (ข้อความลูกค้าอยู่ใน prompt — ไม่ให้ส่งออกนอกร้านเอง) ◂
    if ((await secRoomOf(ctx)).customer) {
      return propose(ctx, "support.open", card`แจ้งทีมงานเลขา: ${subject}`.slice(0, 300), { subject: subject.slice(0, 200), detail: detail.slice(0, 4000) });
    }
    const { caseNo } = await openCaseFromAi(
      { tenantId: ctx.tenantId },
      { userId: "ai-assistant", conversationId: ctx.conversationId, subject, body: detail },
    );
    // สคริปต์ตอบรับตามคำสั่งเจ้าของ — รับทราบ + อย่าปิด session + จะตอบกลับในห้องนี้
    return JSON.stringify({
      caseNo,
      ตอบผู้ใช้: `รับทราบความต้องการแล้วครับ ทีมงานจะรีบดำเนินการให้เร็วที่สุด กรุณาอย่าปิด session นี้ — ทีมงานจะตอบกลับมาในห้องนี้ (เคส #${caseNo})`,
    });
  },
};

// ── KB-AUTO) kb_auto_save — เก็บความรู้ถาวรของกิจการเข้าคลังความรู้อัตโนมัติ (เขียนทันที ไม่ผ่าน proposal) ──
// kb-auto: ระหว่างสนทนา ถ้า user ให้ "ความรู้ถาวรของกิจการ" (นโยบาย/ราคา/ขั้นตอน/กติกา/ข้อมูลสินค้า-บริการ)
// → บันทึกเข้า KB ทันทีผ่าน createArticle เดิม (ห้าม fork) แล้วแจ้ง user สั้น ๆ ว่าบันทึกแล้ว
// ต่างจาก remember_fact: fact = ความจำสั้น/บริบทของ AI · KB = ความรู้ที่ทีมงานร้านอ่าน/ใช้ร่วมกัน
const kbAutoSave: AiTool = {
  def: {
    name: "kb_auto_save",
    description:
      "บันทึก 'ความรู้ถาวรของกิจการ' เข้าคลังความรู้ให้ทีมงานร้านใช้ร่วมกันโดยอัตโนมัติ (บันทึกทันที ไม่ต้องให้ผู้ใช้ยืนยัน) — เรียกเมื่อผู้ใช้บอกข้อมูลที่เป็นความรู้ถาวร เช่น นโยบายร้าน ราคา ขั้นตอนการทำงาน กติกา หรือข้อมูลสินค้า-บริการ · ห้ามใช้เก็บเรื่องชั่วคราว คำสั่งงาน หรือบทสนทนาทั่วไป (เรื่องเหล่านั้นไม่ใช่ความรู้ถาวร) · ก่อนบันทึกให้เรียก kb_search เช็คก่อนกันซ้ำ — ถ้ามีบทความเดิมอยู่แล้วให้แก้ผ่านช่องทางปกติ ไม่บันทึกซ้ำ · ระบุ title (หัวข้อสั้น) และ content (เนื้อหาความรู้) และ category ถ้ามี",
    parameters: {
      type: "object",
      properties: {
        title: { type: "string", description: "หัวข้อความรู้สั้น ๆ เช่น 'นโยบายคืนสินค้า'" },
        content: { type: "string", description: "เนื้อหาความรู้ถาวรของกิจการ" },
        category: { type: "string", description: "หมวดหมู่ (ถ้ามี) เช่น 'นโยบายร้าน' 'ราคา'" },
      },
      required: ["title", "content"],
      additionalProperties: false,
    },
  },
  async execute(ctx, args) {
    const a = asRecord(args);
    const title = String(a.title ?? "").trim();
    const content = String(a.content ?? "").trim();
    if (!title) return JSON.stringify({ error: "ต้องระบุหัวข้อความรู้" });
    if (!content) return JSON.stringify({ error: "ต้องระบุเนื้อหาความรู้" });
    // CRM C5.5-G3 ▸ คลังความรู้ทุกคนในร้านอ่านได้ ⇒ ห้ามผู้ช่วยเขียนข้อมูลติดต่อของบุคคลลงไปเอง (ด่านเดียวกับความจำของร้าน) ◂
    //   รอบ 2 (รีวิว RV-2): ตรวจ **ทุกช่องข้อความที่เก็บ** — หัวข้อ · เนื้อหา · หมวดหมู่ (หมวดแสดงในรายการ/ผล kb_search) ◂
    const category = String(a.category ?? "").trim() || null;
    const contactKinds = findContactData(`${title}\n${content}\n${category ?? ""}`);
    if (contactKinds.length > 0) return JSON.stringify({ error: contactDataRefusal(contactKinds, "ลงคลังความรู้") });
    // SEC S3a.1-S2 ▸ R-Z22 (L5 M1): ในห้องเลขา = ข้อเสนอ `kb.save` (คลังความรู้ทุกคนในร้านอ่าน — ข้อความลูกค้าในห้องห้ามเขียนลงเองได้) ◂
    if ((await secRoomOf(ctx)).room) return propose(ctx, "kb.save", kbArticleSummary(`บันทึกลงคลังความรู้: ${title}`.slice(0, 300), content, category), { title, body: content, category });
    // ใช้ service เดิม (ห้าม fork) — content → body ของบทความ
    await kbCreateArticleSvc({ tenantId: ctx.tenantId }, { title, body: content, category });
    return JSON.stringify({ ตอบผู้ใช้: `บันทึกลงคลังความรู้แล้ว: ${title}` });
  },
};

const MAX_MEMORY_TAKE = 100; // ดึงความจำสูงสุดตอน list/ค้นเพื่อลบ

// หาชื่อพนักงานของใบลา (best-effort สำหรับ summary) — พังก็คืน null ไม่โยน
async function employeeNameForLeave(tenantId: string, leaveId: string): Promise<string | null> {
  try {
    const hr = await findSystem(tenantId, "HR");
    if (!hr) return null;
    const leave = await tenantDb({ tenantId, systemId: hr.id }).hrLeave.findFirst({
      where: { id: leaveId },
      include: { employee: { select: { name: true } } },
    });
    return leave?.employee?.name ?? null;
  } catch {
    return null;
  }
}

// ─── SEC S3a.1-S2 ▸ R-Z22/R-Z24/R-Z25 ตัวช่วยของ runTool และเครื่องมือความจำ/คลังความรู้ ───

/** บทสนทนานี้เป็นห้องเลขาไหม (AiRoom) · มีบริบทลูกค้าไหม (contextJson.chatConversationId) — ctx.conversationId มาจากเซิร์ฟเวอร์ */
async function secRoomOf(ctx: ToolCtx): Promise<{ room: boolean; customer: boolean }> {
  if (!ctx.conversationId) return { room: false, customer: false };
  const row = await tenantDb({ tenantId: ctx.tenantId }).aiRoom.findFirst({ where: { conversationId: ctx.conversationId }, select: { contextJson: true } });
  if (!row) return { room: false, customer: false };
  const cj = row.contextJson && typeof row.contextJson === "object" && !Array.isArray(row.contextJson) ? (row.contextJson as Record<string, unknown>) : {};
  return { room: true, customer: typeof cj.chatConversationId === "string" && cj.chatConversationId.trim() !== "" };
}

/** ห้องแชทลูกค้านี้อยู่ในร้าน + สาขาที่ผู้สั่งเห็น (`canAccessConvUnit` ตัวเดียวกับกล่องแชท) — คีย์ API/OWNER = ทั้งร้าน */
async function chatConvVisible(ctx: ToolCtx, conversationId: unknown): Promise<boolean> {
  const id = typeof conversationId === "string" ? conversationId.trim() : "";
  if (!id) return true; // ไม่ระบุ = ให้เครื่องมือตอบเหตุผลของมันเอง
  const conv = await prisma.chatConversation.findFirst({ where: { id, tenantId: ctx.tenantId }, select: { unitId: true } });
  if (!conv) return false;
  const m = aiActorMembership(ctx.actor);
  if (ctx.actor.kind === "apiKey" || m?.role === "OWNER") return true;
  if (!m) return false;
  const { canAccessConvUnit } = await import("@/lib/modules/chat/service");
  return canAccessConvUnit(m.unitAccess, conv.unitId);
}

/** คีย์ที่เป็นรหัสอ้างอิง (โมเดลต้องใช้เรียกเครื่องมือต่อ) — ไม่ปิดตัวเลข */
const ID_KEY = /(^id$|Id$|Ids$|^รหัส|^เลขที่|No$|Code$)/;
/** ตัวเลขติดกัน ≥ 9 หลัก (มีขีด/เว้นวรรคคั่นได้) ⇒ เหลือ 2 ตัวท้าย (แบบ customer-context · R-S1.8e) */
const maskLongDigits = (v: string) =>
  v.replace(/\d(?:[\s-]?\d){8,}/g, (m) => {
    const d = m.replace(/\D/g, "");
    return `${"•".repeat(Math.max(0, d.length - 2))}${d.slice(-2)}`;
  });
function maskDeep(v: unknown, key = ""): unknown {
  // audit 1214 S2-A (R3 กลาง 14) ▸ คีย์ข้อมูลส่วนบุคคล (เลขผู้เสียภาษี · เลขบัญชีธนาคาร · พร้อมเพย์ …) ปิดเสมอ แม้ชื่อคีย์จะดูเป็นรหัสอ้างอิง (…Id/…No) ◂
  if (typeof v === "string") return ID_KEY.test(key) && !isPiiKey(key) ? v : maskLongDigits(v);
  if (typeof v === "number" && isPiiKey(key)) return maskLongDigits(String(v));
  if (Array.isArray(v)) return v.map((x) => maskDeep(x, key));
  if (v && typeof v === "object") return Object.fromEntries(Object.entries(v as Record<string, unknown>).map(([k, x]) => [k, maskDeep(x, k)]));
  return v;
}
/**
 * R-Z24 (L5 M3): ผลของเครื่องมือก่อนคืนโมเดล = ปิดเบอร์/อีเมล (`maskPiiDeep` ของ CRM) + ตัวเลขยาว ≥ 9 หลัก ·
 *   คีย์รหัสอ้างอิง (id/…Id/รหัส…) ไม่ถูกปิด (โมเดลต้องใช้เรียกต่อ) · ผลที่ไม่ใช่ JSON = ปิดทั้งก้อน
 */
function maskToolOutput(_name: string, out: string): string {
  let parsed: unknown;
  try {
    parsed = JSON.parse(out);
  } catch {
    return maskLongDigits(String(crmApi.maskPiiDeep(out)));
  }
  return JSON.stringify(maskDeep(crmApi.maskPiiDeep(parsed)));
}

// CRM C5.5-G1 r2 (F6) ▸ ทุกเครื่องมือในทะเบียนถูกห่อด้วยด่าน actor: ใครเรียก `execute` ตรง ๆ (ข้าม runTool) โดยไม่มี actor ที่ใช้ได้
//   = ได้ข้อความปฏิเสธ ไม่มีทางถอยไปอ่านด้วยชุดกว้าง (adapter ของ 4 โมดูลตรวจซ้ำในตัวเองด้วย — crmTools() ฯลฯ ถูกเรียกตรงได้) ◂
const guarded = (t: AiTool): AiTool => ({
  ...t,
  async execute(ctx: ToolCtx, args: unknown): Promise<string> {
    const bad = actorProblem(ctx);
    if (bad) return JSON.stringify({ error: bad });
    // CRM C5.5-G2 ▸ ห้องที่ผู้กระทำมองไม่เห็น (ของคนอื่น / ห้องเดิมสำหรับคนที่ไม่ใช่เจ้าของร้าน) = เหมือนไม่ได้อยู่ในห้อง —
    //   ข้อเสนอ/แผน/เคสแจ้งทีมงานจึงไม่มีวันถูกผูกเข้าห้องของคนอื่น (เครื่องมือที่ต้องมีห้องตอบ "ต้องอยู่ในบทสนทนาก่อน") ◂
    if (ctx.conversationId !== undefined && !canSeeConversationId(ctx.sight ?? sightOf(ctx), ctx.conversationId)) {
      return t.execute({ ...ctx, conversationId: undefined }, args);
    }
    return t.execute(ctx, args);
  },
});

export function toolRegistry(): AiTool[] {
  return registryTools().map(guarded);
}

function registryTools(): AiTool[] {
  return [
    // read-only (8)
    listSystems,
    lowStock,
    pendingLeaves,
    memberCount,
    customerSearch,
    growthRecommendations,
    kbSearch,
    askClarify,
    proposePlan,
    // Phase B1 read — เงินเดิน (นัดวันนี้ / คิวที่รอ / ออเดอร์รอชำระ)
    todayAppointments,
    queueWaiting,
    shopPendingOrders,
    chatUnreadConversations,
    sendCustomerMessage, // SEC S1.12 ▸ เสนอส่งถึงลูกค้า (skill chat) ◂
    refundBookingDeposit, // SEC S1.12 ▸ R-S1.12b เสนอคืนมัดจำนัดหมาย (skill booking) ◂
    // Phase B2 read — คำขอรออนุมัติ / สัญญาเช่าค้างคืน
    approvalsPending,
    rentalActive,
    rewardListRedemptionsTool,
    // Wave5-A read — ร้านอาหาร / ตั๋วอีเวนต์ / การเงิน / ลูกค้ามุ่งหวัง / แต้ม / ตารางล่วงหน้า
    restaurantToday,
    ticketEventSales,
    financialSummary,
    recentLeads,
    customerPoints,
    upcomingSchedule,
    // AI Memory (agentic-1) — จด/ลบ/ดู ความจำถาวร (remember เขียนทันที ไม่ผ่าน proposal)
    rememberFactTool,
    forgetFactTool,
    listMemoriesTool,
    // help-v2 — แจ้งปัญหา/ร้องเรียนผ่านแชท → เปิดเคสส่งทีมงาน (เขียนทันที ไม่ผ่าน proposal)
    supportOpenCase,
    // kb-auto — เก็บความรู้ถาวรของกิจการเข้าคลังความรู้อัตโนมัติ (เขียนทันที ไม่ผ่าน proposal)
    kbAutoSave,
    // action / ทำแทน
    inventoryReceive,
    hrDecideLeave,
    marketingCreateCampaign,
    memberCreate,
    openSystem,
    inventoryCreateItem,
    inventoryAdjust,
    hrCreateEmployee,
    couponCreate,
    recordExpense,
    scheduleTask,
    automationCreateRule,
    // Phase B1 action — เงินเดิน (เปิดบิล / จองบริการ / จองห้อง / บัตรคิว / ยืนยันออเดอร์)
    posCreateSale,
    bookingCreateAppointment,
    hotelCreateReservation,
    queueIssueTicket,
    shopConfirmOrder,
    shopRefundOrder,
    // Phase B2 action — CRM / KB / โรงเรียน / คลินิก / เช่า / สายอนุมัติ / คลังตัดออก
    // CRM C1.10 ▸ `crm_create_lead` ย้ายไปอยู่ใน crmTools() ข้างล่าง (ชื่อเดิม · ระบบรุ่นเดิมยังเสนอ kind เดิม) ◂
    kbCreateArticle,
    schoolEnroll,
    schoolMarkPaid,
    clinicCreatePatient,
    rentalCreateBooking,
    approvalDecide,
    inventoryConsume,
    rewardRedeem,
    // Wave5-B action — แจก/หักแต้ม · จ่ายเงินตั๋ว · ปิดบิลร้านอาหาร (destructive)
    pointAdjust,
    ticketMarkPaid,
    restaurantCloseBill,
    // สกิลบัญชี (WO E1) — สร้างจากทะเบียน op ของ REST บัญชี ไม่ได้เขียนมือทีละตัว
    // อ่าน = ทำทันที · เขียน/อันตราย = ข้อเสนอให้เจ้าของกดยืนยัน (kind `account.*`)
    ...accountTools(),
    // สกิลบอร์ดงาน (K1.15) — สร้างจากทะเบียน op ของ REST บอร์ดงาน ด้วยกติกาเดียวกัน (kind `kanban.*`)
    ...kanbanTools(),
    // สกิลสมาชิก (M1.11) — สร้างจากทะเบียน op ของ REST ระบบสมาชิก ด้วยกติกาเดียวกัน (kind `member.*`)
    // 🔴 ต่อท้าย tool รุ่นแรกของสกิล `members` ที่ยังเขียนมืออยู่ข้างบน (ชื่อไม่ชนกัน — ดูหัว tools-member.ts)
    ...memberTools(),
    // CRM C1.10 ▸ สกิล crm (R-E.4) — สร้างจากทะเบียน op ของ REST CRM ด้วยกติกาเดียวกัน (kind `crm.*`) ◂
    ...crmTools(),
    // POS P3.9 ▸ R1 มติ 1: สกิล sales จากทะเบียน op ของ REST POS (11 tool · kind `pos.*`) + pos_draft_po ◂
    ...posTools(),
    // HR H4.3 ▸ สกิล hr: ใครทำงานวันนี้ · มาสาย · ค่าแรงต่อยอดขาย · วันลาคงเหลือ (อ่านด้วยสิทธิ์ของคนถาม) + ร่างตารางกะ · บันทึกข้อสังเกต (ข้อเสนอ) ◂
    ...hrTools(),
    ...hrRegistryTools(), // HRAPI-0 ▸ จากทะเบียน op ของ REST HR (kind `hr.*`) ◂
    // CAL1.7 ▸ ปฏิทินส่วนตัวของผู้ใช้ (เตือนฉัน/นัดส่วนตัว · ไม่มีผู้รับ · ไม่ผ่านด่านอนุมัติ — สัญญา 32 §9) ◂
    ...calendarTools(),
    // MCP batch A ▸ อ่านอย่างเดียว 29 ตัว — ด่านสิทธิ์ต่อชื่ออยู่ที่ tool-access.ts (HAND_TOOL_ACCESS · ประตูเว็บเดียวกับหน้านั้น) ◂
    ...bookingReadTools(),
    ...queueReadTools(),
    ...chatReadTools(),
    ...meetingReadTools(),
    ...kbReadTools(),
    ...couponReadTools(),
    ...inventoryReadTools(),
    // MCP batch B ▸ เสนอ 26 ตัว (action) — kind ชุด B (kind-tables BATCH_B_KINDS) · ลงมือที่ proposals-batch-b.ts ด้วยสิทธิ์ของคนกด ◂
    ...bookingWriteTools(),
    ...chatWriteTools(),
    ...meetingWriteTools(),
    ...miscWriteTools(),
  ];
}

// เรียกเครื่องมือตามชื่อ — กันพังทุกทาง: ไม่รู้จัก/execute พัง → JSON {"error":"..."} ห้าม throw
// CRM C5.5-G1 ▸ `ctx.actor` บังคับ (ชนิด) · ตรวจสิทธิ์ของผู้กระทำก่อนแตะข้อมูลทุกครั้ง (ชั้นที่สองหลังการกรองตอนยื่นเครื่องมือ):
//   ไม่มี actor / actor คนละร้าน / ไม่มีสิทธิ์ = ข้อความปฏิเสธสั้น ๆ ให้โมเดลบอกผู้ใช้ — ไม่มีข้อมูลบางส่วน ไม่ throw ◂
export async function runTool(ctx: ToolCtx, name: string, args: unknown): Promise<string> {
  const tool = toolRegistry().find((t) => t.def.name === name);
  if (!tool) return JSON.stringify({ error: `ไม่รู้จักเครื่องมือ "${name}"` });
  const bad = actorProblem(ctx);
  if (bad) return JSON.stringify({ error: bad });
  const actor = ctx.actor;
  try {
    const crmLegacyLead =
      actor.kind === "apiKey" && name === crmApi.LEGACY_CRM_LEAD_TOOL_DEF.name ? await crmApi.crmLegacyLeadOpen(ctx.tenantId, ctx.systemId ?? null) : false;
    const verdict = toolVerdict(actor, name, { crmLegacyLead, ...(ctx.access ? { access: ctx.access } : {}) }); // SEC S1.3 ◂
    if (!verdict.ok) return JSON.stringify({ error: verdict.reason });
    // SEC S3a.1-S2 ▸ R-Z25 (L5 M4): kanban_card_from_chat อ่านแชท (สรุป ≤ 12 ข้อความ) — ห้องต้องอยู่ในสาขาที่ผู้สั่งเห็นก่อนอ่าน ◂
    if (name === "kanban_card_from_chat" && !(await chatConvVisible(ctx, asRecord(args).conversationId))) {
      return JSON.stringify({ error: "ไม่พบบทสนทนานี้ในร้านนี้" });
    }
    return maskToolOutput(name, await tool.execute(ctx, args)); // SEC S3a.1-S2 ▸ R-Z24 ◂
  } catch (e) {
    try {
      ctx.onThrow?.(e); // Leka MCP ▸ ตัวเก็บปัญหาอัตโนมัติของ /api/v1/mcp (ล้มเองก็ไม่กระทบผลเดิม) ◂
    } catch {}
    return JSON.stringify({ error: e instanceof Error ? e.message : "เครื่องมือทำงานผิดพลาด" });
  }
}
