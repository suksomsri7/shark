// service ผู้ช่วย AI (Phase 1) — guard → provider → persist (docs/AI_LAYER.md)
// scope: AiConversation/AiMessage/AiUsage เป็น tenant-scoped → tenantDb({ tenantId })
// 14 พ.ย. 2026 ▸ sendMessage รับ `documents` (PDF แนบของห้องเลขา) คู่กับ `imageUrls` · ประวัติที่มีไฟล์แนบ = ป้าย "[แนบ: …]" (ไม่ส่งไบต์ซ้ำ) ◂

import { accountNow } from "@/lib/modules/account/clock"; // ACC T7.8 ▸ วันนี้ของงานบัญชีใน persona ◂
import { randomUUID } from "node:crypto";
import { prisma, tenantDb } from "@/lib/core/db";
import { logOps } from "@/lib/core/ops";
import { approvedPromptTweaksText } from "@/lib/platform/ai-tuning";
import { recordSample } from "./dataset";
import { isHrSecretTool } from "@/lib/modules/hr/api/tools"; // HRAPI-INT ◂
import { CALENDAR_ROOM_CORE, CALENDAR_SKILL_ID, turnTouchesCalendar } from "./tools-calendar"; // calendar_b ◂
import { memoryBlock } from "./memory";
import { buildSystemPrompt } from "./persona";
import { dailyLimits, FAST_MODEL, SMART_MODEL, pickModel, resolveProvider, type AiChatMessage, type AiDocument, type AiProvider } from "./provider";
import { attachmentMarker, attachmentsOf } from "./secretary/attachments-shared";
import { dayKeyBangkok, overBudget, titleFrom, trimHistory } from "./rules";
import { runTool, toolRegistry } from "./tools";
import type { AiActor } from "./actor";
import { canSeeConversationId, newConversationId, sightOf, visibleConversationWhere, withRoomSight, type ConvCtx } from "./conversation-owner";
import { findVisibleConversation, latestVisibleConversation, roomSightFor } from "./conversations";
import { toolsOfferedTo } from "./tool-access";
import {
  CORE_TOOLS, LOAD_SKILL_TOOL, accountSkillsForPage, expandSkillIds, skillById, skillIndexPrompt, skillsForTenant, toolNamesOfSkills,
} from "./skills";
import { applyDegrade } from "./usage";
import { canRunAi, chargeUsageSafe, LOW_BALANCE_MICRO, walletPeek } from "./credit";
import type { AiCreditSource, Prisma } from "@prisma/client";
import { withToolCallKey } from "./tool-call-key"; // SEC S3a.1-S1 R-Z7
import { identityOf, secretaryOf } from "./secretary/secretary";
import { getAccess } from "./secretary/access";
import { NOT_SYSTEM_MESSAGE, visibleMessagesWhere } from "./secretary/members";
import { digestBlockFor } from "./secretary/digest";
import { customerBlock, customerContextOf } from "./secretary/customer-context";
import { applyPageMarkers, pageContextPromptBlock, toJson as pageContextJson } from "./secretary/page-context"; // Lekaa FAB ◂

export type Ctx = { tenantId: string };
/**
 * CRM C5.5-G1 ▸ ctx ของการส่งข้อความ = ร้าน + **ผู้กระทำ (บังคับ)** — ทุกเครื่องมือในเทิร์นนี้รันด้วยสิทธิ์ของผู้กระทำนี้
 *   และโมเดลได้รับเฉพาะเครื่องมือ/สกิลที่ผู้กระทำใช้ได้ (ดู ./tool-access.ts) ◂
 */
export type SendCtx = Ctx & { actor: AiActor };

const HISTORY_MAX_CHARS = 24_000; // งบบริบทต่อ request (ประมาณ ~6k token)
const HISTORY_TAKE = 40; // ดึงล่าสุดกี่แถวก่อน trim
/** ACC T7.8 ▸ ข้อความที่เป็นงานเอกสาร/เงินของสมุดบัญชี (ใช้ตัดสินว่าต้องค้นก่อนถามกลับ) */
const ACCOUNT_DOC_RE = /ใบแจ้งหนี้|ใบเสนอราคา|ใบเสร็จ|ใบกำกับ|ใบลดหนี้|ใบสั่งซื้อ|รับเงิน|รับชำระ|จ่ายเงิน|บันทึกจ่าย|บิล|ตามหนี้|ลงบัญชี|JV|ปิดเดือน|ปิดงวด/;
const MAX_TOOL_ROUNDS = 5; // เพดานรอบ agent loop (กันวนไม่จบ)
/** SEC S3a.1-R2 ▸ R-Z52 (ข): ห้องเลขา (worker) ต้องโหลด 2 สกิล + ค้น + สร้าง + ส่ง ⇒ เพดาน 8 รอบ · ห้องเดิมคง 5 ◂ */
export const ROOM_MAX_TOOL_ROUNDS = 8;
/** SEC S3a.1-R2 ▸ R-Z52 (ค): ข้อความเมื่อชนเพดานรอบ — บอกสิ่งที่ทำไปแล้ว (ไม่เรียกโมเดลเพิ่ม) */
export function roundCapReply(toolNames: readonly string[]): string {
  const names = [...new Set(toolNames.filter((n) => n && n !== "ask_clarify"))];
  const work = names.filter((n) => n !== "load_skill");
  const shown = (work.length ? work : names).slice(0, 8);
  return shown.length ? `ทำไปแล้ว: ${shown.join(", ")} · ยังไม่เสร็จ: ต้องสั่งต่อ` : FALLBACK_REPLY;
}
// เครดิตเหลือน้อยกว่า LOW_BALANCE_MICRO ($0.50 · credit.ts) → ลดชั้นเป็น haiku อัตโนมัติ เพื่อยืดเครดิตก้อนสุดท้ายให้คุยได้นานขึ้น
// ข้อความปิดสุภาพเมื่อวนครบเพดานแต่ยังไม่ได้คำตอบ
const FALLBACK_REPLY =
  "ขอโทษครับ ผมยังหาคำตอบให้ไม่เสร็จในตอนนี้ ลองถามใหม่หรือถามให้เจาะจงขึ้นอีกนิดได้ครับ";

export type ClarifyOption = { label: string; value: string };
export type Clarify = { question: string; options: ClarifyOption[] };

export type SendResult =
  | { ok: true; conversationId: string; reply: string; clarify?: Clarify }
  // over_budget: scope="credit" = เครดิตในกระเป๋าหมด (ต้องเติม) · "day" = ชนตาข่ายกันยิงรัวรายวัน · "jobs" = โควตางานเลขาของเดือนหมด (SEC S1.13 · R-K6)
  | { ok: false; error: "ai_disabled" | "over_budget" | "empty"; scope?: "credit" | "day" | "jobs"; resetAt?: string };

// แปลง args ของ ask_clarify เป็น Clarify ที่สะอาด (กัน args เพี้ยน) — คืน null ถ้าไม่มีคำถาม/ตัวเลือกใช้ได้
function parseClarify(rawArgs: unknown): Clarify | null {
  const a = (rawArgs && typeof rawArgs === "object" ? rawArgs : {}) as Record<string, unknown>;
  const question = String(a.question ?? "").trim();
  const options = Array.isArray(a.options)
    ? a.options
        .map((o) => {
          const r = (o && typeof o === "object" ? o : {}) as Record<string, unknown>;
          const label = String(r.label ?? "").trim();
          const value = String(r.value ?? label).trim();
          return { label, value };
        })
        .filter((o) => o.label.length > 0)
    : [];
  if (!question || options.length === 0) return null;
  return { question, options };
}

/** SEC S1.22 ▸ รหัสห้องแชทลูกค้าใน `AiRoom.contextJson` (ไม่มี/รูปเพี้ยน = null) ◂ */
function roomCustomerConversationId(contextJson: unknown): string | null {
  if (!contextJson || typeof contextJson !== "object" || Array.isArray(contextJson)) return null;
  const v = (contextJson as Record<string, unknown>).chatConversationId;
  return typeof v === "string" && v.trim() ? v.trim() : null;
}

/** SEC S1.22 ▸ เติม conversationId ปริยายให้ send_customer_message เมื่อโมเดลไม่ส่ง (ค่าที่ส่งมาชนะเสมอ) ◂ */
function withDefaultCustomerConversation(args: unknown, conversationId: string): unknown {
  const a = args && typeof args === "object" && !Array.isArray(args) ? (args as Record<string, unknown>) : {};
  const given = typeof a.conversationId === "string" ? a.conversationId.trim() : "";
  return given ? args : { ...a, conversationId };
}

/**
 * บทสนทนาล่าสุด **ที่ผู้ดูเห็น** (ไม่มี = null)
 * CRM C5.5-G2 ▸ เดิม = ห้องล่าสุดของทั้งร้าน (ของใครก็ได้) · ตอนนี้ = ของผู้ดูเอง (+ เจ้าของร้าน: ห้องที่ไม่ได้สร้างโดยคนในร้าน) ◂
 */
export async function latestConversation(ctx: ConvCtx, exceptIds: readonly string[] = []) {
  return latestVisibleConversation(ctx, exceptIds);
}

/**
 * ข้อความในบทสนทนา (เรียงเก่า→ใหม่) — CRM C5.5-G2 ▸ เฉพาะบทสนทนาที่ผู้ดูเห็น (ไม่เห็น = ว่าง เหมือนไม่มีอยู่) ·
 *   ตรวจสองชั้น: รหัสก่อน query + เงื่อนไขของห้องใน query เดียวกัน ◂
 */
/** S1.14 R-S1.14d ▸ หน้าแบบ cursor คู่ — `before` = แถวที่เก่าที่สุดของหน้าก่อน (createdAt, id) · ไม่ส่ง = หน้าล่าสุด ◂ */
export type MessagePage = { before?: { at: Date; id: string } | null; take?: number };

export async function listMessages(ctx: ConvCtx, conversationId: string, opts: number | MessagePage = 100) {
  // S1.4 R-K1 ▸ ไม่เห็นจากรหัส ⇒ ดูห้องเลขาร่วม (สมาชิก · OWNER เฉพาะห้องที่มี AiRoom — เงื่อนไข room อยู่ใน query) ◂
  const base = sightOf(ctx);
  const s = canSeeConversationId(base, conversationId) ? base : await roomSightFor(ctx);
  if (!canSeeConversationId(s, conversationId) && s.tenantRooms !== true) return [];
  // S1.6 ▸ สมาชิกห้องที่ seeHistory=false เห็นเฉพาะข้อความหลัง addedAt (ผู้เปิดห้อง/OWNER/ห้องเดิม = {}) ◂
  const since = s === base ? {} : await visibleMessagesWhere(ctx, conversationId);
  if (typeof opts === "number") {
    // ผู้เรียกเดิม (take เป็นตัวเลข) = เดิมทุกตัวอักษร: เก่า→ใหม่ จากต้นห้อง
    return tenantDb({ tenantId: ctx.tenantId }).aiMessage.findMany({
      where: { conversationId, conversation: visibleConversationWhere(s), ...since },
      orderBy: { createdAt: "asc" },
      take: opts,
    });
  }
  // S1.14 ▸ หน้าล่าสุดก่อน: ใหม่→เก่า (createdAt, id) ตัดที่ cursor คู่ แล้วกลับเป็นเก่า→ใหม่ ◂
  const take = Math.min(Math.max(Math.floor(Number(opts.take) || 50), 1), 200);
  const b = opts.before;
  const rows = await tenantDb({ tenantId: ctx.tenantId }).aiMessage.findMany({
    where: {
      AND: [
        { conversationId, conversation: visibleConversationWhere(s), ...since },
        ...(b ? [{ OR: [{ createdAt: { lt: b.at } }, { createdAt: b.at, id: { lt: b.id } }] }] : []),
      ],
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take,
  });
  return rows.reverse();
}

/** เปิดใช้ได้ไหม (มี provider) — UI ใช้ตัดสินใจแสดงสถานะ */
export function aiEnabled(): boolean {
  return resolveProvider() !== null;
}

/**
 * ส่งข้อความหา AI: ตรวจเพดาน → เรียก provider → persist USER+ASSISTANT + นับ usage
 * ไม่มี provider/เกินเพดาน = คืน error สุภาพ (ไม่ throw — UI ต้องแสดงข้อความได้เสมอ)
 */
export async function sendMessage(
  ctx: SendCtx,
  input: { conversationId?: string; text: string; imageUrls?: string[]; documents?: AiDocument[] },
  deps?: {
    provider?: AiProvider;
    source?: AiCreditSource;
    /**
     * (M3.10) แจ้งชื่อเครื่องมือทุกตัวที่ถูกเรียกในเทิร์นนี้ (ไม่รวม load_skill) — หน้าผู้ช่วยของโมดูลใช้แสดง
     * บรรทัด "เครื่องมือที่ใช้" ใต้คำตอบ · ไม่ส่ง = พฤติกรรมเดิมทุกประการ · callback ล้ม = ข้าม (ไม่พาแชทล้ม)
     */
    onToolCall?: (name: string) => void;
    /**
     * SEC S1.5 ▸ ข้อความ USER ที่บันทึกไว้แล้ว (ห้องเลขา: `startRoom`/`sendRoomMessage` เขียนแถวก่อนเข้าคิว) —
     *   มี ⇒ ไม่สร้างแถว USER ซ้ำ · ประวัติที่ป้อนโมเดลไม่รวมแถวนี้ (ส่งเป็นเทิร์นปัจจุบันผ่าน `text` แล้ว) ·
     *   บทสนทนาที่ผู้กระทำมองไม่เห็น ⇒ throw (ห้ามเปิดห้องใหม่ให้ข้อความที่อยู่ในคิว) · ไม่ส่ง = พฤติกรรมเดิมทุกไบต์ ◂
     */
    userMessageId?: string;
    /**
     * SEC S3a.1-S1 ▸ R-Z9: ป้ายต้นทุนของเทิร์นนี้บน `AiCreditTxn.note` (worker ส่ง `room-worker:<jobId>` — เพดาน assist ไม่นับแถวป้ายนี้) ·
     *   ใช้เฉพาะทาง worker ของห้องเลขาที่ยังเปิด (`roomWorker`) · ไม่ส่ง = แถวเดิมทุกไบต์ ◂
     */
    usageNote?: string;
    /**
     * SEC S3a.1-S1 ▸ R-Z1: รันใน transaction เดียวกับการบันทึกคำตอบ **ก่อน** เขียน (worker: ตรวจ fence + ตั้ง DONE) — throw ⇒ ทั้ง tx ย้อน
     *   (ไม่มีคำตอบ/ยอดใช้) แล้ว error เดิมโยนออกจาก sendMessage · ไม่ส่ง = tx แบบเดิมทุกไบต์ ◂
     */
    persistGuard?: (tx: Prisma.TransactionClient) => Promise<void>;
    /** ACC T7.8 ▸ ผู้ให้บริการชั้น SMART ของผู้เรียกที่ฉีด `provider` เอง (ข้อสอบ/ตัววัดผล) — ใช้เมื่อเทิร์นยกชั้นเพราะโหลดสกิลบัญชี · ไม่ส่ง = ไม่ยกชั้น */
    smartProvider?: AiProvider;
  },
): Promise<SendResult> {
  const text = input.text.trim();
  if (!text) return { ok: false, error: "empty" };
  // CRM C5.5-G1 ▸ ผู้กระทำต้องเป็นของร้านเดียวกับ ctx (กันประตูที่ประกอบ ctx ผิด) ◂
  if (!ctx.actor || ctx.actor.tenantId !== ctx.tenantId) throw new Error("AI actor does not belong to this tenant");

  // routing ชั้น 1: เลือกโมเดลตามเนื้อความ (env SHARK_AI_MODEL ตั้งไว้ = คืนตัวนั้นเสมอ)
  // → ชั้น 2: resolveProvider ตาม tier · provider ฉีดได้ (ข้อสอบ) ไม่งั้นเลือกจาก env
  // 14 พ.ย. ▸ PDF แนบ (ห้องเลขา) นับเป็นงานที่ต้องอ่านไฟล์ ⇒ ใช้เส้นเดียวกับรูป (SMART · ไม่ลดชั้น) — ไม่แตะรหัสโมเดล/ราคา ◂
  const hasImages = (input.imageUrls?.length ?? 0) > 0 || (input.documents?.length ?? 0) > 0;
  let routedModel = pickModel(text, hasImages);
  let provider = deps?.provider ?? resolveProvider(routedModel === FAST_MODEL ? "fast" : "smart");
  if (!provider) return { ok: false, error: "ai_disabled" };

  const db = tenantDb({ tenantId: ctx.tenantId });
  const now = new Date();

  // กระเป๋าเครดิต (prepaid) — เช็คก่อนแตะ provider เสมอ (ห้ามจ่ายเงินให้ผู้ให้บริการแล้วค่อยพบว่าเครดิตหมด)
  // SEC S1.13 ▸ ด่านเดียว `canRunAi` (R-K7) แทน canSpend เดิม: ข้อความในห้อง = "assist" (ห้องเลขานับงานที่ startRoom แล้ว — R-K6)
  //   รุ่นแรกแพ็กฟรีเปิด ⇒ assist ผ่านเสมอ (ยังหักลง AiCreditTxn เป็นบันทึกต้นทุน) · แพ็กปิด ⇒ ต้องมียอด > 0 เหมือนเดิม ◂
  // R-S1.13c/d ▸ ทาง worker ของห้องเลขาที่ยังเปิด (`deps.userMessageId` + AiRoom ที่ผู้กระทำเห็น + ยังไม่ปิด) = นับงาน+ผ่านด่านแล้วตอน
  //   startRoom (R-K6/Q3) ⇒ ไม่ผ่าน canRunAi (ทั้ง assist และ job) แต่ยังบันทึกต้นทุน AiCreditTxn/AiUsage ตามเดิม
  //   ประตูเดิม (ไม่มี userMessageId) ที่ชี้ห้องเลขา · ห้องที่ปิดแล้ว · บทสนทนาเดิม ⇒ "assist" ตามปกติ
  //   ตรวจจาก `findVisibleConversation` (ต้องมองเห็นห้อง) — รหัสห้องที่มองไม่เห็น = ไม่มี ⇒ ผ่านด่าน assist ◂
  const conv = input.conversationId ? await findVisibleConversation(ctx, input.conversationId) : null;
  const roomWorker = Boolean(deps?.userMessageId && conv?.room && !conv.room.closedAt);
  const run = roomWorker ? ({ ok: true } as const) : await canRunAi(ctx.tenantId, { scope: "assist", now });
  if (!run.ok) {
    // R-S1.13b ▸ ชนเพดานต้นทุน assist ของวัน (reason credit + resetAt) = ตาข่ายรายวัน ⇒ scope "day" (ข้อความ "วันนี้…กลับมาใช้ได้ …") ไม่ใช่ "เติมเครดิต" ◂
    const scope = run.reason === "credit" && run.resetAt ? "day" : run.reason;
    return { ok: false, error: "over_budget", scope, ...(run.resetAt ? { resetAt: run.resetAt.toISOString() } : {}) };
  }

  // เพดานรายวันเดิม = ตาข่ายชั้นนอก (กันยอดรวมทั้งวันของร้าน — ยังคงไว้ ไม่ถอด)
  const day = dayKeyBangkok(now);
  const usage = await db.aiUsage.findFirst({ where: { day } });
  if (
    overBudget(
      { requests: usage?.requests ?? 0, tokensIn: usage?.tokensIn ?? 0, tokensOut: usage?.tokensOut ?? 0 },
      dailyLimits(),
    )
  ) {
    return { ok: false, error: "over_budget", scope: "day" };
  }

  // soft degrade: ใกล้เต็มโควตา → ลดชั้นเหลือ haiku ก่อน (ยังคุยได้) ค่อยตัดเมื่อครบเพดานจริง
  // ข้อยกเว้น: เจ้าของบังคับโมเดลเอง (SHARK_AI_MODEL) หรือมีรูปแนบ (งาน vision) = ไม่ลดชั้น
  const forcedModel = Boolean(process.env.SHARK_AI_MODEL?.trim());
  // SEC S1.13 ▸ อ่านยอดแบบไม่เปิดกระเป๋า: ไม่มีกระเป๋า (ร้านใหม่ในแพ็กฟรี) = ไม่ลดชั้น · ร้านเดิมยอด < $0.50 = ลดชั้นเหมือนเดิม ◂
  const wallet = await walletPeek(ctx.tenantId);
  const lowBalance = wallet !== null && wallet.grantedAt !== null && wallet.balanceMicro < LOW_BALANCE_MICRO;
  let degradedForBalance = false;
  if (lowBalance && !forcedModel && !hasImages && !deps?.provider) {
    const degraded = applyDegrade(routedModel, true);
    if (degraded !== routedModel) {
      const fallback = resolveProvider("fast");
      if (fallback) {
        routedModel = degraded;
        provider = fallback;
        degradedForBalance = true;
      }
    }
  }

  // persona ต้องรู้ชื่อกิจการ + ระบบที่เปิด + ความจำถาวรของร้าน + แนวทางที่ปรับปรุงระดับแพลตฟอร์ม
  // (พ่วง Promise.all เดิม ไม่เพิ่ม round-trip แยก · promptTweaks best-effort: query พลาด → "" ไม่ให้แชทพัง)
  // SEC S1.2/S1.3 ▸ + ตัวตนเลขาของคนที่พิมพ์ (อ่านอย่างเดียว ไม่สร้าง · คีย์/งานภายใน = ไม่มี) + ระดับต่อระบบของร้าน (ไม่มีแถว = ค่าเริ่มต้น) ◂
  const [tenant, systems, memories, promptTweaks, secretaryRow, access, lessons] = await Promise.all([
    prisma.tenant.findUniqueOrThrow({ where: { id: ctx.tenantId } }),
    db.appSystem.findMany({ select: { type: true, name: true }, orderBy: { createdAt: "asc" } }),
    memoryBlock({ tenantId: ctx.tenantId, actor: ctx.actor }), // CRM C5.5-G3: the viewer's memories only (own + shop facts)
    approvedPromptTweaksText().catch(() => ""),
    // ตัวตนเลขาเป็นของแต่ง — อ่านแถวพลาด (ฐานสะดุด) = ใช้ persona ปริยาย ไม่ให้แชททั้งหมดล้ม (ระดับสิทธิ์ getAccess ยังล้มแบบปิด)
    ctx.actor.kind === "member" ? secretaryOf(ctx.actor.userId).catch(() => null) : Promise.resolve(null),
    getAccess(ctx.tenantId),
    // SEC S1.15 ▸ บทเรียนที่เจ้าของยืนยันแล้ว (best-effort · ไม่มี = "" ⇒ prompt เดิมทุกไบต์) · import ตอนเรียก ◂
    import("./secretary/learn").then((m) => m.lessonBlock(ctx.tenantId)).catch(() => ""),
  ]);
  const secretary = secretaryRow ? identityOf(secretaryRow) : undefined;
  // สรุป DNA facts (ข้อมูลตอนสร้างกิจการ) — ฉีดเข้า persona ให้ AI เข้าใจธุรกิจตั้งแต่แรก (best-effort)
  const dnaSummary = await dnaFactsSummary(ctx.tenantId);

  // ── โหลดเครื่องมือแบบทยอย (progressive disclosure) ──
  // เดิมยัด tool ครบ 63 ตัวทุกคำขอ = 76,703 token = 94.5% ของบิล (วัดจริงบน prod)
  // ตอนนี้: แกนกลาง + load_skill เท่านั้น · AI สั่งโหลดชุดที่ต้องใช้เอง แล้วเครื่องมือจะโผล่ในรอบถัดไป
  const registry = toolRegistry();
  const defOf = (name: string) => registry.find((t) => t.def.name === name)?.def;
  // CRM C5.5-G1 ▸ ยื่นเฉพาะสิ่งที่ผู้กระทำใช้ได้: สกิลที่ไม่มีเครื่องมือให้ผู้กระทำนี้เลย = ไม่อยู่ในสารบัญ · แกนกลาง/สกิลที่โหลด
  //   = กรองรายเครื่องมือ (runTool ตรวจซ้ำทุกครั้งอยู่แล้ว — ชั้นนี้คือไม่ชวนโมเดลเรียกสิ่งที่จะโดนปฏิเสธ + ประหยัด token) ◂
  const offeredOf = (names: readonly string[]) => toolsOfferedTo(ctx.actor, names, access);
  // calendar_b ▸ review b m1: ปฏิทินส่วนตัวเฉพาะห้องเลขา (AiRoom) — ห้องเดิม/ไม่มีห้อง = ไม่เห็นสกิล calendar และไม่ยื่นเครื่องมือ ◂
  const calendarRoom = !!conv?.room && ctx.actor.kind === "member";
  const visibleSkills = skillsForTenant(systems.map((s) => s.type)).filter((s) => (calendarRoom || s.id !== CALENDAR_SKILL_ID) && offeredOf(s.tools).length > 0);
  // SEC S1.12 ▸ R-S1.12d: กติกาส่งถึงลูกค้าใน prompt เฉพาะเมื่อยื่นเครื่องมือ send_customer_message ได้จริง (skill chat เห็น + ผู้ถามผ่านด่าน) ◂
  const customerChatOffered = visibleSkills.some((s) => s.tools.includes("send_customer_message")) && offeredOf(["send_customer_message"]).length > 0;
  const loadedSkillIds = new Set<string>();
  const activeToolNames = new Set<string>([...offeredOf(CORE_TOOLS), ...(calendarRoom ? offeredOf(CALENDAR_ROOM_CORE) : [])]); // calendar_b ▸ "เตือนฉัน…" ไม่ต้องโหลดสกิลในห้องเลขา ◂
  // ACC T7.9 ▸ ห้องเลขาที่เปิดจากหน้าบัญชี (pageContext · ตรวจสิทธิ์แล้วตอน startRoom) ⇒ หมวดของหน้านั้น + แกนบัญชี โหลดตั้งแต่รอบแรก
  //   (กลไกเดียวกับ load_skill: loadedSkillIds + activeToolNames · สกิลที่ร้าน/ผู้ถามไม่เห็น = ข้าม) — ประหยัดรอบ load_skill ◂
  const pageRow = conv?.room?.pageContext;
  const pageObj = pageRow && typeof pageRow === "object" && !Array.isArray(pageRow) ? (pageRow as Record<string, unknown>) : null;
  const pageSkills = pageObj ? accountSkillsForPage({ system: typeof pageObj.system === "string" ? pageObj.system : null, path: typeof pageObj.path === "string" ? pageObj.path : null }) : [];
  for (const id of pageSkills) {
    if (!visibleSkills.some((v) => v.id === id) || loadedSkillIds.has(id)) continue;
    loadedSkillIds.add(id);
    for (const n of offeredOf(toolNamesOfSkills([id]))) activeToolNames.add(n);
  }
  const currentTools = () => {
    const list = [...activeToolNames].map(defOf).filter((d): d is NonNullable<typeof d> => Boolean(d));
    // ยื่น load_skill ต่อเมื่อยังมีสกิลให้โหลด (โหลดครบแล้วยื่นต่อ = ชวนให้ AI เรียกวนเปล่า ๆ)
    if (visibleSkills.some((s) => !loadedSkillIds.has(s.id))) {
      list.push(LOAD_SKILL_TOOL(visibleSkills.filter((s) => !loadedSkillIds.has(s.id)).map((s) => s.id)));
    }
    return list;
  };

  // บทสนทนา: ต่อของเดิมถ้าระบุ ไม่งั้นเปิดใหม่
  // CRM C5.5-G2 ▸ ต่อได้เฉพาะห้องที่ผู้กระทำเห็น (ของตัวเอง · เจ้าของร้าน + ห้องที่ไม่ได้สร้างโดยคนในร้าน) — ห้องของคนอื่น
  //   = เหมือนไม่มีอยู่ ⇒ เปิดห้องใหม่ของผู้กระทำ (รหัสฝังผู้สร้าง) · ประวัติที่ป้อนโมเดลกรองด้วยกติกาเดียวกันอีกชั้นใน query ◂
  // (SEC S1.13c: `conv` อ่านไว้แล้วก่อนด่าน canRunAi ด้านบน — อ่านอย่างเดียว)
  // SEC S1.5 ▸ ข้อความในคิวต้องตอบในห้องของมันเท่านั้น ◂
  if (deps?.userMessageId && !conv) throw new Error("AI room conversation is not visible to this actor");
  const conversation =
    conv ??
    (await prisma.aiConversation.create({
      data: { id: newConversationId(ctx), tenantId: ctx.tenantId, title: titleFrom(text) },
    }));
  // S1.4 R-K1 ▸ ห้องเลขาที่เห็นผ่านห้องร่วม (สมาชิก/OWNER — `findVisibleConversation` ตรวจแถวแล้ว) ⇒ sight ของเทิร์นนี้รวมห้องนี้ ◂
  const sight = conv && !canSeeConversationId(sightOf(ctx), conv.id) ? withRoomSight(sightOf(ctx), { memberOf: [conv.id] }) : sightOf(ctx);
  if (!canSeeConversationId(sight, conversation.id)) throw new Error("AI conversation is not visible to this actor");
  // S1.6 ▸ ประวัติที่ป้อนโมเดลกรอง seeHistory แบบเดียวกับ listMessages (สมาชิกห้อง seeHistory=false ⇒ หลัง addedAt) ◂
  const since = conv?.room && !canSeeConversationId(sightOf(ctx), conv.id) ? await visibleMessagesWhere(ctx, conv.id) : {};

  const history = await db.aiMessage.findMany({
    where: {
      conversationId: conversation.id,
      conversation: visibleConversationWhere(sight),
      ...since,
      ...NOT_SYSTEM_MESSAGE, // S1.6 R-S1.6b: ข้อความระบบห้องเลขา (🔔) ไม่ป้อนเข้าประวัติของโมเดล
      ...(deps?.userMessageId ? { NOT: { id: deps.userMessageId } } : {}), // SEC S1.5 ▸ เทิร์นปัจจุบันไม่ซ้ำในประวัติ ◂
    },
    orderBy: { createdAt: "desc" },
    take: HISTORY_TAKE,
  });

  // SEC S1.16 ▸ ข้อมูลกิจการสด เฉพาะห้องเลขา (มีแถว AiRoom) ตามสิทธิ์ของคนที่พิมพ์ ∩ ระดับของร้าน · ห้องเดิม = ไม่อ่าน (prompt เดิมทุกไบต์) ◂
  const digest = conv?.room ? await digestBlockFor(ctx.tenantId, { actor: ctx.actor, access }).catch(() => "") : "";
  // SEC S1.22 ▸ ห้องเลขาที่เปิดจากห้องแชทลูกค้า ⇒ บริบทลูกค้าตามสายตาของคนที่พิมพ์ (มองไม่เห็น/อ่านพลาด = ไม่แทรก · ห้องอื่น = prompt เดิมทุกไบต์) ◂
  const roomCustomerConvId = roomCustomerConversationId(conv?.room?.contextJson);
  const customer =
    roomCustomerConvId && ctx.actor.kind === "member"
      ? await customerContextOf(ctx.tenantId, { chatConversationId: roomCustomerConvId }, ctx.actor).then((c) => (c ? customerBlock(c) : "")).catch(() => "")
      : "";
  // Lekaa FAB ▸ หน้าที่ผู้ใช้เปิดอยู่ตอนสั่ง (AiRoom.pageContext · ตรวจสิทธิ์แล้วตอน startRoom) — ห้องเลขาที่มีเท่านั้น · อื่น = prompt เดิมทุกไบต์ ◂
  const pageContext = conv?.room?.pageContext ? pageContextPromptBlock(conv.room.pageContext) : "";
  const messages: AiChatMessage[] = [
    {
      role: "system",
      content: [
        buildSystemPrompt({ tenantName: tenant.name, dna: dnaSummary, systems, memories, promptTweaks, ...(secretary ? { secretary } : {}), access, ...(digest ? { digest } : {}), ...(customer ? { customer } : {}), ...(lessons ? { lessons } : {}), ...(pageContext ? { pageContext } : {}), ...(customerChatOffered ? { customerChat: true } : {}), ...(calendarRoom ? { calendar: true } : {}), accountToday: accountNow() }), // SEC S1.12 R-S1.12d ◂ · calendar_b ▸ กติกาปฏิทินเมื่อยื่นเครื่องมือปฏิทิน ◂
        skillIndexPrompt(visibleSkills),
      ].filter(Boolean).join("\n\n"),
    },
    ...trimHistory(
      history
        .reverse()
        // 14 พ.ย. ▸ ข้อความเก่าที่มีไฟล์แนบ = ป้าย "[แนบ: …]" ต่อท้าย (ไบต์ส่งเฉพาะเทิร์นปัจจุบัน) ◂
        .map((m) => {
          const marker = m.attachments ? attachmentMarker(attachmentsOf(m.attachments)) : "";
          return { role: m.role === "USER" ? ("user" as const) : ("assistant" as const), content: marker ? `${m.content}\n${marker}` : m.content };
        }),
      HISTORY_MAX_CHARS,
    ),
    // แนบรูปเข้ากับข้อความ user (ส่งเข้าโมเดล vision inline) — ไม่ persist รูปใน DB
    {
      role: "user",
      content: text,
      ...(input.imageUrls && input.imageUrls.length > 0 ? { imageUrls: input.imageUrls } : {}),
      ...(input.documents && input.documents.length > 0 ? { documents: input.documents } : {}),
    },
  ];

  // ── agent loop ── ส่ง tools ทุกรอบ · LLM ขอเรียกเครื่องมือ → รัน (read-only) แล้วป้อนผลกลับรอบถัดไป
  // เพดาน 5 รอบ (กันวนไม่จบ) · ครบเพดานยังไม่ได้คำตอบ = ปิดด้วยข้อความสุภาพ
  // token/usage รวมทุกรอบ · persist เฉพาะ USER + ASSISTANT ตัวจบ (ไม่เก็บ tool traffic)
  // ยื่นเครื่องมือครบชุดเสมอ (test = prod ห้ามต่างกัน) — action tools แค่ "เสนอ" proposal
  // การทำจริงเกิดที่ปุ่มยืนยันใน UI + assertCan สิทธิ์คนกด จึงปลอดภัยแม้ LLM เรียกมั่ว
  let tokensIn = 0;
  let tokensOut = 0;
  let cacheWrite = 0; // SEC S3a.1-R2 ▸ R-Z44: token แคช (ราคาแยก) — AiMessage/AiUsage ยังนับขาเข้ารวม (ความหมายเดิมของเพดานรายวัน) ◂
  let cacheRead = 0;
  let finalText = "";
  let clarify: Clarify | null = null;
  const usedTools: { name: string; args: unknown }[] = []; // เครื่องมือที่ถูกเรียกจริงในเทิร์นนี้ (dataset)
  let toolCallIndex = 0; // SEC S3a.1-S1 R-Z7: ลำดับ tool call ในเทิร์น (กุญแจ tc:<messageId>:<i>)

  // SEC S3a.1-R2 ▸ R-Z52 (ก): เทิร์นล้มหลังได้คำตอบ ≥1 ⇒ หักยอดสะสมก่อนโยนต่อ (token ที่จ่ายผู้ให้บริการแล้วไม่หาย) ◂
  let replies = 0;
  let charged = false;
  const maxRounds = roomWorker ? ROOM_MAX_TOOL_ROUNDS : MAX_TOOL_ROUNDS;
  let hitCap = true;
  try {
  // ACC T7.8 ▸ เทิร์นที่โหลดสกิลบัญชี (load_skill + ค้น + ร่าง กินรอบ) ⇒ เพดานเท่าห้องเลขา · ห้องเดิมที่ไม่แตะบัญชีคง 5 (R-Z52) ◂
  let clarifyNudged = false;
  const accountTurn = () => [...loadedSkillIds].some((id) => id === "account" || id.startsWith("account_"));
  const roundCap = () => (!roomWorker && accountTurn() ? ROOM_MAX_TOOL_ROUNDS : maxRounds);
  for (let round = 0; round < roundCap(); round++) {
    let reply;
    try {
      // ACC T7.8 ▸ งานบัญชี + ชั้น SMART: เพดานคำตอบ 4,096 (ค่าเริ่ม 1,024 ตัดอาร์กิวเมนต์เครื่องมือ/คำตอบกลางประโยค และทำให้ชั้น SMART 'ตอบว่าง' — รันจริง 20 พ.ย.) · ชั้น FAST คงเดิม ◂
      reply = await provider.chat(messages, { tools: currentTools(), ...(accountTurn() || routedModel !== FAST_MODEL ? { maxTokens: 4096 } : {}) });
    } catch (e) {
      // provider ล่ม → บันทึก ERROR แล้วโยนต่อ (พฤติกรรมเดิมห้ามเปลี่ยน)
      await logOps("ERROR", "ai", "provider.chat ล้มเหลว", {
        tenantId: ctx.tenantId,
        detail: e instanceof Error ? (e.stack ?? e.message) : String(e),
      });
      throw e;
    }
    tokensIn += reply.tokensIn;
    tokensOut += reply.tokensOut;
    cacheWrite += reply.cacheWrite ?? 0; // SEC S3a.1-R2 ▸ R-Z44 ◂
    cacheRead += reply.cacheRead ?? 0;
    replies += 1;

    if (reply.toolCalls && reply.toolCalls.length > 0) {
      // ask_clarify — คำสั่งกำกวม: จบเทิร์นด้วยคำถาม + ตัวเลือกให้กด (ไม่วน tool ต่อ ไม่สร้าง proposal)
      const clarifyCall = reply.toolCalls.find((tc) => tc.name === "ask_clarify");
      // ACC T7.8 ▸ งานเอกสารบัญชี: ถามกลับก่อนค้นข้อมูลของร้านเลย (รันจริง: "ลูกค้าคนไหน" ทั้งที่มีใบร่าง/ใบค้างที่ตรงอยู่) ⇒ ตีกลับ 1 ครั้งให้ค้นก่อน ◂
      const nudgeClarify =
        !!clarifyCall && !clarifyNudged && ACCOUNT_DOC_RE.test(text) && systems.some((sy) => sy.type === "ACCOUNT") &&
        !usedTools.some((t) => t.name !== "load_skill" && t.name !== "ask_clarify");
      if (clarifyCall && !nudgeClarify) {
        const parsed = parseClarify(clarifyCall.args);
        if (parsed) {
          clarify = parsed;
          // ข้อความที่โมเดลเขียนมาพร้อมคำถาม (สรุปผลเครื่องมือ) ไม่ทิ้ง — เดิมเหลือแต่คำถาม
          finalText = [reply.text?.trim(), parsed.question].filter((x) => x && x !== parsed.question).concat(parsed.question).join("\n\n");
          hitCap = false;
          break;
        }
      }
      messages.push({ role: "assistant", content: reply.text ?? "", toolCalls: reply.toolCalls });
      for (const tc of reply.toolCalls) {
        usedTools.push({ name: tc.name, args: tc.args });
        if (nudgeClarify && tc.name === "ask_clarify") {
          clarifyNudged = true;
          messages.push({ role: "tool", toolCallId: tc.id, content: "Not asked yet. First look in the shop's books with a read tool (load the accounting skill if needed): account_list_documents by words/amount/status for an existing draft or unpaid document, account_search_contacts for the customer, or the matching draft tool. Ask the person only if it is still unclear after that." });
          continue;
        }
        // load_skill = เครื่องมือของชั้น service เอง ไม่ได้อยู่ในทะเบียน tool ธุรกิจ
        if (tc.name === "load_skill") {
          // ACC T7.9 ▸ + สกิลที่ติดมา (`alsoLoads` — หมวดบัญชี → แกน account) ◂
          const want = expandSkillIds(Array.isArray((tc.args as { skills?: unknown })?.skills)
            ? ((tc.args as { skills: unknown[] }).skills.map(String))
            : []);
          const ok: string[] = [];
          const again: string[] = []; // SEC S3a.1-R2 ▸ R-Z51 (ง): สกิลที่โหลดแล้วในเทิร์นนี้ — ไม่โหลดซ้ำ · บอกเครื่องมือที่ใช้ได้อยู่แล้ว ◂
          for (const id of want) {
            const sk = skillById(id);
            if (!sk || !visibleSkills.some((v) => v.id === id)) continue;
            if (loadedSkillIds.has(id)) {
              again.push(id);
              continue;
            }
            loadedSkillIds.add(id);
            ok.push(id);
          }
          for (const n of offeredOf(toolNamesOfSkills(ok))) activeToolNames.add(n);
          // ACC T7.8 ▸ เทิร์นที่โหลดสกิลบัญชี = งานบัญชี ⇒ ยกเป็นชั้น SMART ตั้งแต่รอบถัดไป (วัดจริง 20 พ.ย.: งานบัญชีบนชั้น FAST ถูก 42% + ทำเกิน · SMART 76%)
          //   ไม่ยก: เจ้าของบังคับโมเดล (SHARK_AI_MODEL) · ลดชั้นเพราะเครดิตใกล้หมด · ทั้งเทิร์นคิดราคาชั้น SMART (ไม่คิดถูกไป) ◂
          if (routedModel === FAST_MODEL && !forcedModel && !degradedForBalance && ok.some((id) => id === "account" || id.startsWith("account_"))) {
            const up = deps?.provider ? (deps.smartProvider ?? null) : resolveProvider("smart");
            if (up) {
              provider = up;
              routedModel = SMART_MODEL;
            }
          }
          const toolsOf = (ids: string[]) => offeredOf(toolNamesOfSkills(ids)).join(", ");
          const parts: string[] = [];
          if (ok.length) parts.push(`Loaded skills: ${ok.join(", ")}. These tools are available from now on: ${toolsOf(ok)} — call them now.`);
          if (again.length) parts.push(`Already loaded: ${again.join(", ")} (tools ${toolsOf(again)} are available) — do not load again; call the tool you need.`);
          messages.push({
            role: "tool",
            toolCallId: tc.id,
            content: parts.length ? parts.join(" ") : "No matching skill. Pick an id from the AVAILABLE SKILLS list.",
          });
          continue;
        }
        try {
          deps?.onToolCall?.(tc.name);
        } catch {
          // ผู้ฟังพัง = ไม่ใช่เรื่องของแชท
        }
        // ส่ง conversation.id เข้าไปด้วย — action tool ต้องใช้ผูก proposal กับบทสนทนา
        // CRM C5.5-G1 ▸ ผู้กระทำของเทิร์นนี้ไปกับทุกการเรียก (runTool ตรวจสิทธิ์ซ้ำ — ชื่อที่ไม่ได้ยื่นก็โดนปฏิเสธ) ◂
        // SEC S1.22 ▸ send_customer_message ในห้องที่ผูกห้องลูกค้า: โมเดลไม่ส่ง conversationId ⇒ ใช้ห้องลูกค้าของห้องนี้ (เครื่องมือตรวจสิทธิ์ซ้ำเอง) ◂
        const toolArgs = tc.name === "send_customer_message" && roomCustomerConvId ? withDefaultCustomerConversation(tc.args, roomCustomerConvId) : tc.args;
        // SEC S3a.1-S1 ▸ R-Z7: เทิร์นที่รันซ้ำได้ (มี userMessageId) ⇒ ผลข้างเคียงของ tool ใช้กุญแจ tc:<messageId>:<i> (รันซ้ำ = แถวเดิม) ◂
        const toolKey = deps?.userMessageId ? `tc:${deps.userMessageId}:${toolCallIndex++}` : null;
        const result = await withToolCallKey(toolKey, () => runTool(
          { tenantId: ctx.tenantId, actor: ctx.actor, conversationId: conversation.id, access, sight },
          tc.name,
          toolArgs,
        ));
        messages.push({ role: "tool", content: result, toolCallId: tc.id });
      }
      continue; // ไปรอบถัดไปให้ LLM เรียบเรียงคำตอบจากผลเครื่องมือ
    }

    finalText = reply.text;
    hitCap = false;
    break;
  }
  // R-Z52 (ค): ชนเพดานรอบ ⇒ สรุปสิ่งที่ทำไปแล้ว (ไม่ใช่ข้อความขอโทษเฉย ๆ) · คำตอบว่างทั่วไป = FALLBACK_REPLY เดิม
  if (hitCap && !finalText.trim()) finalText = roundCapReply(usedTools.map((t) => t.name));
  if (!finalText.trim()) finalText = FALLBACK_REPLY;
  // Lekaa FAB ▸ เครื่องหมายอ้าง/ถามหน้าที่เปิดอยู่ (⟦ref⟧ ⟦ask⟧) — ตัดออกจากข้อความเสมอ · ห้องที่มี pageContext ⇒ สถานะใหม่เขียนใน tx เดียวกับคำตอบ ◂
  const assistantId = randomUUID();
  const page = applyPageMarkers(finalText, conv?.room?.pageContext ?? null, assistantId);
  finalText = page.text || FALLBACK_REPLY;
  const pageNext = conv?.room && page.next ? page.next : null;

  // persist คู่ข้อความ + ยอดใช้ อะตอมมิก (ผ่าน prisma ตรง — ใส่ tenantId เองให้ตรง type)
  // SEC S1.5 ▸ มี userMessageId = แถว USER มีอยู่แล้ว (ไม่สร้างซ้ำ) ◂
  // SEC S3a.1-S1 ▸ R-Z1: ชุดเขียนเดียวกันรับ client ได้ (prisma = tx แบบ array เดิม · tx = แบบมี persistGuard) ◂
  const persistOps = (db: Prisma.TransactionClient) => [
    ...(deps?.userMessageId
      ? []
      : [
          db.aiMessage.create({
            // S1.4 (R-K2) ▸ ห้องเลขา: เก็บคนที่พิมพ์ (ห้องร่วมมีหลายคน) · ห้องเดิม (ไม่มี AiRoom) = แถวเดิมทุกตัวอักษร ◂
            data: { tenantId: ctx.tenantId, conversationId: conversation.id, role: "USER", content: text, ...(conv?.room && ctx.actor.kind === "member" ? { authorUserId: ctx.actor.userId } : {}) },
          }),
        ]),
    db.aiMessage.create({
      data: {
        id: assistantId,
        tenantId: ctx.tenantId,
        conversationId: conversation.id,
        role: "ASSISTANT",
        content: finalText,
        tokensIn: tokensIn + cacheWrite + cacheRead,
        tokensOut,
      },
    }),
    db.aiConversation.update({ where: { id: conversation.id }, data: { updatedAt: new Date() } }),
    ...(pageNext && conv?.room ? [db.aiRoom.updateMany({ where: { id: conv.room.id, tenantId: ctx.tenantId }, data: { pageContext: pageContextJson(pageNext) } })] : []),
    db.aiUsage.upsert({
      where: { tenantId_day: { tenantId: ctx.tenantId, day } },
      create: { tenantId: ctx.tenantId, day, requests: 1, tokensIn: tokensIn + cacheWrite + cacheRead, tokensOut },
      update: {
        requests: { increment: 1 },
        tokensIn: { increment: tokensIn + cacheWrite + cacheRead },
        tokensOut: { increment: tokensOut },
      },
    }),
  ];
  const guard = deps?.persistGuard;
  if (guard) {
    await prisma.$transaction(async (tx) => {
      await guard(tx);
      for (const op of persistOps(tx)) await op;
    });
  } else {
    await prisma.$transaction(persistOps(prisma));
  }
  } catch (e) {
    // R-Z52 (ก): provider โยนรอบถัดไป · tool โยน · persistGuard ล้ม · อื่น ๆ — มีคำตอบแล้ว ⇒ หักยอดสะสม (ref กันซ้ำต่อเทิร์น) แล้วโยนต่อ
    if (replies > 0 && !charged) {
      charged = true;
      const reason = (e instanceof Error ? `${e.name}: ${e.message}` : String(e)).replace(/\s+/g, " ").slice(0, 60);
      const baseNote = roomWorker && deps?.usageNote ? `${deps.usageNote.slice(0, 120)} · ` : "";
      await chargeUsageSafe({ tenantId: ctx.tenantId }, {
        source: deps?.source ?? "CHAT",
        model: routedModel,
        tokensIn,
        tokensOut,
        cacheWrite,
        cacheRead,
        conversationId: conversation.id,
        note: `${baseNote}turn-failed:${reason}`.slice(0, 200),
        // กุญแจต่อ "ความพยายาม" ของเทิร์น: worker ลองงานเดิมซ้ำ (userMessageId เดิม) ทุกครั้งที่ล้มจ่ายผู้ให้บริการจริง ⇒ ต้องได้แถวของตัวเอง
        ref: `turnfail:${conversation.id}:${deps?.userMessageId ?? "chat"}:${Date.now().toString(36)}`,
      }).catch(() => 0);
    }
    throw e;
  }

  // หักเงินจากกระเป๋าเครดิต (prepaid) — คนละ write กับ tx ข้างบนเพราะต้องอ่านยอดสดก่อนหัก
  // ล้ม = บันทึก OpsEvent แล้วไปต่อ (ห้ามให้คำตอบที่ผู้ใช้ได้แล้วหายไปเพราะบัญชีเครดิต)
  await chargeUsageSafe({ tenantId: ctx.tenantId }, {
    source: deps?.source ?? "CHAT",
    model: routedModel,
    tokensIn,
    tokensOut,
    cacheWrite, // SEC S3a.1-R2 ▸ R-Z44: ราคาแคชแยก ◂
    cacheRead,
    conversationId: conversation.id,
    ...(roomWorker && deps?.usageNote ? { note: deps.usageNote.slice(0, 200) } : {}), // SEC S3a.1-S1 R-Z9
  });

  // เก็บ dataset (ฐาน self-host) — best-effort เท่านั้น: ห้ามให้พังการตอบ · gate ด้วย env ภายใน
  try {
    // calendar_b ▸ review b M7: เทิร์นที่ใช้เครื่องมือปฏิทิน (ข้อมูลส่วนตัว/Google — Limited Use) ไม่เข้า dataset ฝึกโมเดลเด็ดขาด ◂
    // HRAPI-INT ▸ เทิร์นที่ใช้เครื่องมือ HR เรื่องเงิน/เรื่องส่วนตัวก็ไม่เข้า dataset ◂
    if (!turnTouchesCalendar(usedTools) && !usedTools.some((t) => isHrSecretTool(t.name)))
    await recordSample({ tenantId: ctx.tenantId }, {
      userText: text,
      toolCalls: usedTools,
      replyText: finalText,
      model: routedModel,
    });
  } catch {
    // เก็บไม่ได้ = ข้าม (dataset เป็นงานเบื้องหลัง ไม่กระทบผู้ใช้)
  }

  return {
    ok: true,
    conversationId: conversation.id,
    reply: finalText,
    ...(clarify ? { clarify } : {}),
  };
}

// สรุปข้อเท็จจริง DNA เป็น bullet ไทยสั้น ๆ (best-effort — ไม่มี/parse ไม่ผ่าน = undefined)
export async function dnaFactsSummary(tenantId: string): Promise<string | undefined> {
  try {
    const { ZDnaFacts } = await import("@/lib/dna/schema");
    const profile = await prisma.dnaProfile.findFirst({ where: { tenantId }, orderBy: { createdAt: "desc" } });
    if (!profile) return undefined;
    const parsed = ZDnaFacts.safeParse(profile.facts);
    if (!parsed.success) return undefined;
    const f = parsed.data;
    const hintTh: Record<string, string> = { SALON: "ร้านเสริมสวย/บริการ", RESTAURANT: "ร้านอาหาร", HOTEL: "ที่พัก/โรงแรม", CLINIC: "คลินิก", RETAIL: "ค้าปลีก", SERVICE: "งานบริการ", OTHER: "อื่น ๆ" };
    const b: string[] = [
      `- ประเภทธุรกิจ: ${hintTh[f.industryHint] ?? f.industryHint} · สาขา ${f.branchCount} แห่ง · พนักงาน ~${f.staffCount} คน`,
      `- ${f.vatRegistered ? "จดทะเบียน VAT" : "ไม่ได้จด VAT"} · ${f.wantsAccounting ? "ใช้ระบบบัญชี" : "ไม่เน้นบัญชี"}${f.usesLineOA ? " · ใช้ LINE OA คุยลูกค้า" : ""}`,
    ];
    const traits: string[] = [];
    if (f.appointment) traits.push("รับนัดหมาย/จองคิวล่วงหน้า");
    if (f.walkinQueue) traits.push("มีคิวหน้าร้าน");
    if (f.tables) traits.push("มีโต๊ะนั่ง");
    if (f.rooms) traits.push("มีห้องพัก");
    if (f.sellsGoods) traits.push("ขายสินค้าหน้าร้าน");
    if (f.membership) traits.push(f.rewardRedeem ? "มีสมาชิก+แลกแต้ม" : "มีระบบสมาชิก");
    if (traits.length) b.push(`- ลักษณะงาน: ${traits.join(" · ")}`);
    return b.join("\n");
  } catch {
    return undefined;
  }
}
