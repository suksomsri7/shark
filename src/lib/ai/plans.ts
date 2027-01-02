// AI Plan L2 (agentic-2) — แผนหลายขั้น: user สั่งงานหลายอย่างพร้อมกัน → AI เสนอทั้งชุด → ยืนยันครั้งเดียว → ทำต่อเนื่อง รายงานทีละขั้น
// วิสัยทัศน์: แทนที่จะเสนอทีละ proposal หลายรอบ ผู้ช่วยรวบทุกงานเป็น "แผนเดียว" ให้ผู้ใช้เห็นภาพรวมแล้วกดยืนยันครั้งเดียว
//
// กฎเหล็ก:
// - execute อ่าน step จากแถว DB เท่านั้น (planId คือ input เดียว) — ห้ามเชื่อ client
// - รันแต่ละ step ผ่าน runKind (proposals.ts) = assertCan สิทธิ์ "คนกดยืนยัน" ต่อ step + dispatch เดิม (ไม่แตะ DB ข้าม service)
// - claim PENDING→RUNNING แบบอะตอมมิก (updateMany) กันกดซ้ำ · step ล้ม = หยุด ไม่รันต่อ step ที่เหลือคง PENDING · plan = FAILED
// - AiPlan เป็น tenant-scoped → tenantDb({ tenantId }) inject tenantId ให้ทุก query

import { ownAiEnabled } from "@/lib/core/own-ai"; // H2-R1 ▸ ข้อความตามสวิตช์ AI ของเราเอง ◂
import { tenantDb } from "@/lib/core/db";
import { neutralAiWords } from "./neutral-words";
import { cardText } from "@/lib/core/card-text"; // H2-R2 (M1) ◂
import { opKindProblem } from "@/lib/api/op-kind-match"; // H2-R2 (M5) ◂
import { type MembershipCtx } from "@/lib/core/rbac";
import type { Prisma } from "@prisma/client";
import { branchGateNote, canReadFailure, CLAIM_UNSURE_NOTE, claimOnce, closedRoomNote, DESTRUCTIVE_KINDS, failNote, isKnownKind, runKind, type ProposalKind } from "./proposals";
import { isBatchBKind, needsPin, planConfirmKindField, STALE_PLAN_NOTE, trustedPlanPayload, type ConfirmKind } from "./kind-tables";
import type { DetailLine } from "./payload-detail";
import { endedNoteOf, EXPIRED_NOTE, isUnknownNote, pastReason, UNKNOWN_RESULT_NOTE } from "./immediate-outcome";
import { logOps } from "@/lib/core/ops";
import { lekhaRoomOf, type ConvCtx } from "./conversation-owner";
import { currentToolCallKey, toolCallRowId } from "./tool-call-key"; // SEC S3a.1-S2 R-Z34 ◂
import { canActOnApproval, canConfirmerSeeConversation, canSeeConversationById, findVisibleConversation } from "./conversations";
import { visibleSinceFor, visibleSinceForUser, withinSight } from "./secretary/members";
import { originRevokedNote } from "./key-room-pending"; // รอบแก้ 21 ธ.ค. (a) ◂

type Ctx = { tenantId: string };

const TTL_MS = 24 * 60 * 60 * 1000; // 24 ชม.
export const MAX_STEPS = 8;

// step ที่ผู้ใช้/LLM ส่งเข้ามาตอนสร้างแผน
type StepInput = { kind: string; summary: string; payload?: Record<string, unknown>; /** AIGAP2 ▸ เครื่องมือ propose_plan ตั้งเองเท่านั้น (ดู StepState) ◂ */ facts?: DetailLine[]; pinned?: boolean };
// step ที่เก็บใน stepsJson (มีสถานะ/หมายเหตุต่อขั้น)
type StepState = {
  kind: ProposalKind;
  summary: string;
  /** AIGAP2 ▸ ค่าจริงที่เซิร์ฟเวอร์เขียนเป็นบรรทัดมีป้าย (summary = บรรทัดเดียวกันต่อกัน) — การ์ดแสดงเป็นรายละเอียด ไม่ใช่ "ผู้ช่วยเขียนไว้ว่า" (pending-view.ts) ◂ */
  facts?: DetailLine[];
  /** AIGAP2 ▸ ช่อง SERVER_PINS ใน payload เซิร์ฟเวอร์เป็นคนใส่ · ไม่มีเครื่องหมายนี้ = AI ใส่มาเอง ไม่เชื่อ ◂ */
  pinned?: true;
  payload: Record<string, unknown>;
  status: "PENDING" | "DONE" | "FAILED";
  note?: string;
};

// HF-HR-0 ▸ รอบ 5 (R5.4): ขั้นที่ต้องมี "คนตัดสินจริง" (ผู้กดยืนยันที่ระบบรู้ตัว) — แผนงานรันผ่าน runKind โดยไม่มี user id
//   ⇒ ขั้นพวกนี้ไม่มีวันทำได้ในแผน (hr_decide_leave: R4.1a · approval_decide: R5.5) และแผนจะทำครึ่งเดียวแล้วล้ม
//   ⇒ ห้ามสร้างแผน + ตรวจทุกขั้นก่อนเริ่มขั้นแรก (แถวแผนที่เขียนตรงลง DB) · R4.1a ยังเป็นด่านสุดท้ายใน dispatch
const PLAN_HUMAN_ONLY: Record<string, string> = {
  hr_decide_leave: "ทำรายการนี้ผ่านแผนงานอัตโนมัติไม่ได้ กรุณาอนุมัติใบลาในหน้าระบบพนักงาน",
  approval_decide: "ทำรายการนี้ผ่านแผนงานอัตโนมัติไม่ได้ กรุณาตัดสินคำขอในหน้า “อนุมัติ”",
  // POS P3.9 ▸ fix1 F2 (=N1 · CD-P39c): ขั้นของหน้าขายต้องให้คนกดยืนยันเองทีละรายการ — payload ของแผนมาจากโมเดล (ร่าง PO เชื่อผู้ขาย/จำนวน/ต้นทุน)
  //   และการลงมือของ POS ต้องรู้ตัวผู้กด (ไม่ส่ง userId เข้าแผนโดยตั้งใจ) · kind `pos.*` ทุกตัวใช้ข้อความเดียวกัน (humanOnlyNote) ◂
  void_sale: "ทำรายการขายหน้าร้านผ่านแผนงานอัตโนมัติไม่ได้ — ให้ผู้ช่วยเสนอทีละรายการแล้วกดยืนยันเอง",
  pos_draft_po: "ทำรายการขายหน้าร้านผ่านแผนงานอัตโนมัติไม่ได้ — ให้ผู้ช่วยเสนอทีละรายการแล้วกดยืนยันเอง",
  // SEC S1.12 ▸ R-S1.12b (K-2): ส่งถึงลูกค้า + คืนเงินมัดจำ = ผู้อนุมัติต้องเห็นข้อความ/ยอดเต็มทีละใบ (summary ของขั้นแผนมาจากโมเดล) ◂
  "chat.send": "ส่งข้อความถึงลูกค้าผ่านแผนงานไม่ได้ — ให้เลขาเสนอทีละข้อความแล้วผู้มีสิทธิ์กดอนุมัติเอง",
  booking_refund_deposit: "คืนมัดจำผ่านแผนงานไม่ได้ — ให้เลขาเสนอทีละรายการแล้วผู้มีสิทธิ์กดอนุมัติเอง",
  // AIGAP2 ▸ เปิดเคสผูกกับตัวข้อเสนอ (dispatchSupportOpen อ่านแถวข้อเสนอ) — ในแผนล้มเสมอหลังขั้นก่อนหน้าทำไปแล้ว ◂
  "support.open": "แจ้งทีมงานผ่านแผนงานไม่ได้ — ให้ผู้ช่วยเสนอทีละรายการแล้วผู้มีสิทธิ์กดยืนยันเอง",
  // HR H4.3 ▸ ร่างตารางกะ/บันทึกข้อสังเกตจากผู้ช่วย = คนต้องเห็นรายการและกดยืนยันเองทีละใบ (ด่านก่อนจองของ HR อยู่ใน executeProposal) ◂
  hr_draft_roster: "ร่างตารางกะผ่านแผนงานอัตโนมัติไม่ได้ — ให้ผู้ช่วยเสนอทีละรายการแล้วผู้มีสิทธิ์กดยืนยันเอง",
  hr_flag_pattern: "บันทึกข้อสังเกตพนักงานผ่านแผนงานอัตโนมัติไม่ได้ — ให้ผู้ช่วยเสนอทีละรายการแล้วผู้มีสิทธิ์กดยืนยันเอง",
};
export const ACCOUNT_PLAN_NOTE = "ทำรายการบัญชีผ่านแผนงานไม่ได้ — ให้เลขาเสนอทีละรายการ (หรือเป็นชุดข้อเสนอของบัญชี) แล้วผู้มีสิทธิ์กดยืนยันเอง";
/** H2-R1 ข้อ 6 ▸ ข้อความตามสวิตช์ (ปิด = "AI ภายนอก") ◂ */
const humanOnlyNote = (kind: unknown): string | null => {
  const t = humanOnlyText(kind);
  return t === null || ownAiEnabled() ? t : neutralAiWords(t);
};
const humanOnlyText = (kind: unknown): string | null =>
  typeof kind === "string" && Object.prototype.hasOwnProperty.call(PLAN_HUMAN_ONLY, kind)
    ? PLAN_HUMAN_ONLY[kind]!
    : typeof kind === "string" && kind.startsWith("pos.") // POS P3.9 ▸ fix1 F2 ◂
      ? PLAN_HUMAN_ONLY.void_sale!
      : typeof kind === "string" && kind.startsWith("account.") // ACC T7c ▸ งานบัญชีทุกตัวต้องผ่านรั้วบัญชี (ผู้สั่ง · วงเงิน · สองชั้น · คำเตือน) ทีละใบ — แผนงานรันขั้นผ่าน runKind ซึ่งไม่มีรั้วนี้ ◂
        ? ACCOUNT_PLAN_NOTE
        : typeof kind === "string" && kind.startsWith("hr.") // HRAPI-0 ▸ kind `hr.*` ทุกตัวต้องผ่านด่านก่อนจองของ HR ทีละใบ ◂
          ? "ทำรายการงานบุคคลผ่านแผนงานอัตโนมัติไม่ได้ — ให้ผู้ช่วยเสนอทีละรายการแล้วผู้มีสิทธิ์กดยืนยันเอง"
        : typeof kind === "string" && isBatchBKind(kind) // MCP batch B ▸ สรุปของข้อเสนอสร้างจากฐานตอนเสนอ (ขั้นของแผน = ข้อความโมเดล) ⇒ ทีละใบเท่านั้น ◂
          ? "ทำรายการนี้ผ่านแผนงานอัตโนมัติไม่ได้ — ให้ผู้ช่วยเสนอทีละรายการแล้วผู้มีสิทธิ์กดยืนยันเอง"
          : null;
// ◂ HF-HR-0
/** SEC S1.12 ▸ R-S1.12b: kind นี้ต้องให้คนกดยืนยันเองทีละใบ (เสนอเป็นขั้นของแผนไม่ได้) ◂ */
export function isPlanHumanOnly(kind: string): boolean {
  return humanOnlyNote(kind) !== null;
}

// ── สร้างแผน (PENDING + TTL 24 ชม.) — steps ว่าง/เกิน 8 หรือ kind ปลอม → throw ไทย ──
export async function createPlan(
  ctx: Ctx,
  input: { conversationId: string; title: string; steps: StepInput[] },
): Promise<{ id: string }> {
  // W03a (D6) ▸ ห้อง Lekha AI เสนอทีละใบเท่านั้น: แผนไม่ผูกกับแถวงานและไม่ผ่านด่านรายใบ ◂
  if (lekhaRoomOf(input.conversationId)) throw new Error("Lekha AI เสนอหลายขั้นเป็นแผนเดียวไม่ได้ — ให้เสนอทีละรายการแล้วกดยืนยันทีละใบ");
  const steps = Array.isArray(input.steps) ? input.steps : [];
  if (steps.length === 0) throw new Error("แผนต้องมีอย่างน้อย 1 ขั้น");
  if (steps.length > MAX_STEPS) throw new Error(`แผนมีได้มากที่สุด ${MAX_STEPS} ขั้น`);
  for (const s of steps) {
    if (!isKnownKind(String(s.kind ?? ""))) throw new Error(`ไม่รู้จักประเภทงาน "${s.kind}" ในแผน`);
    const why = humanOnlyNote(s.kind); // HF-HR-0 ▸ R5.4 ◂
    if (why) throw new Error(`แผนงานนี้มีขั้นที่ต้องให้คนตัดสินเอง — ${why}`);
    const mismatch = opKindProblem(s.kind, s.payload); // H2-R2 (M5) ◂
    if (mismatch) throw new Error(mismatch);
  }
  // hasDestructive = มี step ใด ๆ เป็น kind ที่ลบ/ยกเลิกถาวร → ยืนยัน 2 ชั้นระดับแผน (ใช้ค่าเดียวกับ proposal เดี่ยว)
  const hasDestructive = steps.some((s) => DESTRUCTIVE_KINDS.has(s.kind as ProposalKind));
  const stepsJson: StepState[] = steps.map((s) => ({
    kind: s.kind as ProposalKind,
    summary: cardText(s.summary) || "ทำรายการ",
    ...(s.facts ? { facts: s.facts } : {}),
    ...(s.pinned === true ? { pinned: true as const } : {}),
    payload: (s.payload ?? {}) as Record<string, unknown>,
    status: "PENDING",
  }));
  // SEC S3a.1-S2 ▸ R-Z34 (RC2 MINOR-4): กุญแจ tool call เดียวกับข้อเสนอ (R-Z7) — เทิร์นห้องเลขาที่รันซ้ำ = แผนเดิม · ไม่มีกุญแจ = cuid เดิม ◂
  const tcKey = currentToolCallKey();
  const fixedId = tcKey ? toolCallRowId("tp", [ctx.tenantId, input.conversationId, tcKey, "plan"]) : null;
  if (fixedId) {
    const existing = await tenantDb(ctx).aiPlan.findFirst({ where: { id: fixedId }, select: { id: true } });
    if (existing) return { id: existing.id };
  }
  const row = await tenantDb(ctx).aiPlan.create({
    data: {
      ...(fixedId ? { id: fixedId } : {}),
      tenantId: ctx.tenantId,
      conversationId: input.conversationId,
      title: cardText(input.title) || "แผนงาน",
      hasDestructive,
      stepsJson: stepsJson as unknown as Prisma.InputJsonValue,
      expiresAt: new Date(Date.now() + TTL_MS),
    },
  }).catch(async (e: unknown) => {
    if (fixedId && (e as { code?: unknown } | null)?.code === "P2002") {
      const again = await tenantDb(ctx).aiPlan.findFirst({ where: { id: fixedId }, select: { id: true } });
      if (again) return again;
    }
    throw e;
  });
  return { id: row.id };
}

export type PlanStepResult = { summary: string; ok: boolean; note: string };
export type PlanExecResult = {
  ok: boolean;
  results: PlanStepResult[];
  doneCount: number;
  needsSecondConfirm?: boolean;
  /** ประเภทของการยืนยันชั้นที่สองของแผน (kind-tables.ts planConfirmKindField) */
  confirmKind?: ConfirmKind;
  alsoSends?: true;
  /** SEC S1.7 R-S1.7a — เหตุที่ไม่เริ่มแผน (ด่านผู้อนุมัติของห้องเลขา) · ไทย · optional */
  note?: string;
  /** ไม่พบ/มองไม่เห็น (คำตอบเดียวกันทุกช่อง) — หน้าจอเอาการ์ดออก */
  gone?: true;
};

// ── ลงมือทำแผนจริง — อ่าน step จาก DB, ตรวจสิทธิ์คนกดต่อ step, รันต่อเนื่องผ่าน runKind ──
// CRM C5.5-G2 ▸ `opts.userId` = คนกด — แผนเป็นของบทสนทนาที่มันเกิด: คนกดต้องเห็นบทสนทนานั้น (ไม่เห็น = เหมือนไม่มีแผนนี้) ◂
// FOLLOW2 ▸ ไม่โยนออก (แบบเดียวกับ executeProposal): ก่อนจองแผน = ยังไม่ได้ทำ กดแผนเดิมใหม่ได้ · หลังจอง = ผลจริงของแต่ละขั้นเสมอ ◂
export async function executePlan(m: MembershipCtx, ctx: Ctx, planId: string, opts?: PlanOpts): Promise<PlanExecResult> {
  const at = { claimed: false };
  try {
    return await runPlan(m, ctx, planId, opts, at);
  } catch (e) {
    await logOps("WARN", "ai", `กดยืนยันแผนแล้วระบบสะดุด (${at.claimed ? "หลังจองแผน" : "ก่อนจองแผน"})`, { tenantId: ctx.tenantId, detail: `${planId} ${String(e).slice(0, 300)}` }).catch(() => {});
    return { ok: false, results: [], doneCount: 0, note: at.claimed ? UNKNOWN_RESULT_NOTE : "ระบบสะดุดชั่วคราว ยังไม่ได้ทำสักขั้น — กดยืนยันแผนเดิมอีกครั้งได้เลย" };
  }
}

/**
 * สิ่งที่คนต้องรู้เมื่อแผนหยุดกลางทาง: ขั้นไหนทำแล้ว ขั้นไหนยัง และอย่าสั่งทั้งชุดใหม่ (ขั้นที่ทำแล้วจะเกิดซ้ำ) ·
 *   ยังไม่มีขั้นไหนทำและเหตุชัด = ข้อความเหตุอย่างเดียว · ใช้ทั้งคำตอบตอนกดและคนที่มากดทีหลัง ·
 *   `past` = อ่านย้อนหลัง: กรองเหตุของขั้นก่อนต่อข้อความ (ต่อแล้วมีคำไทยเสมอ กรองทีหลังไม่ได้ผล) · 150 = เหลือที่ให้ท้ายข้อความ รวมไม่เกิน 300
 */
export function planStopNote(steps: readonly { status?: unknown; note?: unknown }[], past = false): string {
  const at = steps.findIndex((s) => s.status === "FAILED");
  const raw = at >= 0 ? steps[at]!.note : undefined;
  const why = past ? pastReason(raw, 150) : typeof raw === "string" ? raw : "ทำแผนไม่สำเร็จ";
  const nos = (of: string) => steps.flatMap((s, i) => (s.status === of ? [i + 1] : []));
  const [done, left] = [nos("DONE"), nos("PENDING")];
  const unknown = isUnknownNote(why);
  if (done.length === 0 && !unknown) return why;
  const list = (n: number[]) => `ขั้นที่ ${n.join(", ")}`;
  return [
    why,
    ...(done.length ? [`${list(done)} ทำแล้ว`] : []),
    ...(left.length ? [`${list(left)} ยังไม่ได้ทำ`] : []),
    unknown ? `อย่าสั่งแผนเดิมทั้งชุดใหม่ ตรวจผลของขั้นที่ ${at + 1} ก่อน แล้วสั่งเฉพาะขั้นที่ยังไม่ทำ` : "อย่าสั่งแผนเดิมทั้งชุดใหม่ สั่งเฉพาะขั้นที่ยังไม่ทำ",
  ].join(" · ");
}

/** ผลของแผนที่ไม่ได้รออยู่แล้ว (null = ยังรออยู่) — ทุกทางที่กดซ้ำใช้ตัวนี้ (หลังด่านมองเห็น) · เหตุละเอียดของขั้นที่ล้ม = กติกาเดียวกับใบเดี่ยว (`canReadFailure`) */
export async function endedPlanNote(tenantId: string, m: MembershipCtx, userId: string | null, row: { id: string; conversationId: string; status: string; stepsJson: unknown }): Promise<string | null> {
  if (row.status !== "FAILED") return endedNoteOf(row.status, null);
  const steps = (Array.isArray(row.stepsJson) ? row.stepsJson : []) as { kind?: unknown; payload?: unknown; status?: unknown; note?: unknown }[];
  const bad = steps.find((s) => s.status === "FAILED");
  const hide = !!bad && typeof bad.note === "string" && !isUnknownNote(bad.note) && !(await canReadFailure(tenantId, m, userId, { id: row.id, kind: String(bad.kind ?? ""), conversationId: row.conversationId, payload: bad.payload }));
  return endedNoteOf(row.status, planStopNote(hide ? steps.map((s) => (s === bad ? { ...s, note: undefined } : s)) : steps, true));
}

/** ไม่พบ กับ มองไม่เห็นแล้ว (ถูกถอดจากห้อง) = คำตอบเดียวกัน ไม่บอกใบ้ว่าแผนมีอยู่ · คนกดอาจเคยกดไปแล้วคำตอบหาย ⇒ ให้ตรวจก่อน */
const PLAN_GONE = { ok: false, results: [], doneCount: 0, note: "ไม่พบแผนนี้ หรือคุณดูแผนนี้ไม่ได้แล้ว — ตรวจที่รายการจริงก่อน อย่าเพิ่งสั่งใหม่", gone: true as const };

type PlanOpts = { confirm2x?: boolean; userId?: string | null };
async function runPlan(m: MembershipCtx, ctx: Ctx, planId: string, opts: PlanOpts | undefined, at: { claimed: boolean }): Promise<PlanExecResult> {
  const row = await tenantDb(ctx).aiPlan.findFirst({ where: { id: planId } });
  if (!row) return { ...PLAN_GONE };
  if (!(await canConfirmerSeeConversation(ctx.tenantId, m, opts?.userId ?? null, row.conversationId))) return { ...PLAN_GONE }; // S1.4 R-K1
  if (!withinSight(await visibleSinceForUser(ctx.tenantId, m.role, opts?.userId, row.conversationId), row.createdAt)) return { ...PLAN_GONE }; // S1.6 R-S1.6a

  // ไม่ใช่ PENDING (ทำไปแล้ว/ถูกปิด) → ไม่ทำซ้ำ บอกผลจริง (ไม่มี note = แอปแสดง "ลองใหม่" แล้วคนสั่งแผนที่สอง)
  const ended = await endedPlanNote(ctx.tenantId, m, opts?.userId ?? null, row);
  if (ended) return { ok: false, results: [], doneCount: 0, note: ended };
  // SEC S3a.1-S1 ▸ R-Z9: แผนในห้องเลขาที่ปิดแล้ว ⇒ ไม่ทำสักขั้น (แผนคง PENDING) ◂
  const closedNote = await closedRoomNote(ctx.tenantId, row.conversationId);
  if (closedNote) return { ok: false, results: [], doneCount: 0, note: closedNote };
  // รอบแก้ 21 ธ.ค. (a) ▸ คีย์ API / การเชื่อม OAuth ที่สร้างแผนนี้ถูกเพิกถอน/หมดอายุแล้ว ⇒ ไม่ทำสักขั้น (แผนคง PENDING ให้กดปฏิเสธได้) ◂
  const goneNote = await originRevokedNote(ctx.tenantId, row.conversationId);
  if (goneNote) return { ok: false, results: [], doneCount: 0, note: goneNote };

  /** มีคนเปลี่ยนสถานะแผนไปก่อนเรา = บอกผลของแผนตอนนี้ · อ่านไม่ได้ = ยังไม่ทราบสถานะ */
  const lostNote = async (): Promise<string> => {
    const now = await tenantDb(ctx).aiPlan.findFirst({ where: { id: planId }, select: { status: true, stepsJson: true } }).catch(() => null);
    return (now && (await endedPlanNote(ctx.tenantId, m, opts?.userId ?? null, { ...row, ...now }))) ?? CLAIM_UNSURE_NOTE;
  };
  // หมดอายุ → EXPIRED (กันกดของเก่า) · ปิดไม่ได้ = อีกคนจองไปก่อนพอดีและอาจกำลังทำ ⇒ ห้ามบอกว่าหมดอายุ
  if (row.expiresAt.getTime() <= Date.now()) {
    const shut = await tenantDb(ctx).aiPlan.updateMany({ where: { id: planId, status: "PENDING" }, data: { status: "EXPIRED" } });
    if (shut.count === 0) return { ok: false, results: [], doneCount: 0, note: await lostNote() };
    return { ok: false, results: [], doneCount: 0, note: EXPIRED_NOTE };
  }

  // HF-HR-0 ▸ รอบ 5 (R5.4): ตรวจทุกขั้นก่อนเริ่มขั้นแรก — มีขั้นที่ทำผ่านแผนไม่ได้ ⇒ ปิดแผน FAILED โดยไม่ทำสักขั้น (ทุกขั้นคง PENDING)
  const preSteps = (Array.isArray(row.stepsJson) ? row.stepsJson : []) as unknown as StepState[];
  const whyNot = (st: StepState) => humanOnlyNote(st?.kind) ?? opKindProblem(st?.kind, st?.payload); // H2-R2 (M5) ▸ + opId ไม่ตรง kind ◂
  const blocked = preSteps.find((st) => whyNot(st) !== null);
  if (blocked) {
    await tenantDb(ctx).aiPlan.updateMany({ where: { id: planId, status: "PENDING" }, data: { status: "FAILED" } });
    return { ok: false, results: [{ summary: String(blocked.summary ?? ""), ok: false, note: whyNot(blocked)! }], doneCount: 0 };
  }
  // ◂ HF-HR-0

  // S1.3b ▸ (รีวิว C6 D3) ระดับต่อระบบของร้าน — อ่านครั้งเดียว · ทุกขั้นต้องผ่าน (DRAFT) **ก่อน claim** ไม่งั้นแผนทำครึ่งเดียวแล้ว FAILED
  //   ขั้นใดไม่ผ่าน ⇒ ไม่ทำสักขั้น · แผน **คง PENDING** (ต่างจาก HF-HR-0: เจ้าของเปิดระดับแล้วกดใหม่ได้) · runKind ยังตรวจซ้ำรายขั้น ◂
  const levelBlock = await planLevelBlock(ctx.tenantId, preSteps);
  if (levelBlock) return { ok: false, results: [levelBlock], doneCount: 0 };

  // SEC S1.7 ▸ R-S1.7a ด่านผู้อนุมัติของห้องเลขา (มีแถว AiRoom) ต่อทุกขั้น **ก่อน claim** — ผู้กดต้องเป็น OWNER/MANAGER ที่เห็นห้อง (R-K4)
  //   ไม่ผ่าน ⇒ ไม่ทำสักขั้น · แผน **คง PENDING** · ห้องเดิม (ไม่มี AiRoom) = ผ่านเหมือนเดิม · import ตอนเรียก (approval-gate → proposals) ◂
  const approverNote = await planApproverBlock(ctx.tenantId, m, row.conversationId, preSteps, opts?.userId ?? null);
  if (approverNote) return { ok: false, results: [], doneCount: 0, note: approverNote };

  // AIGAP2 ▸ ขั้นงานเงิน/แต้มที่เซิร์ฟเวอร์ไม่ได้ตรึงแถว = แผนที่เสนอก่อนขึ้นระบบ ⇒ ไม่ทำสักขั้น · แผน **คง PENDING** ◂
  const stale = preSteps.find((st) => needsPin(st?.kind) && st.pinned !== true);
  if (stale) return { ok: false, results: [{ summary: String(stale.summary ?? ""), ok: false, note: STALE_PLAN_NOTE }], doneCount: 0, note: STALE_PLAN_NOTE };

  // ── ยืนยัน 2 ชั้นระดับแผน เมื่อมี step ลบ/ยกเลิกถาวร ──
  // ชั้นแรก (ไม่มี confirm2x) → คง PENDING ไม่ทำจริง แจ้ง UI ให้ถามยืนยันอีกครั้ง
  if (row.hasDestructive && !opts?.confirm2x) {
    return { ok: false, results: [], doneCount: 0, needsSecondConfirm: true, ...planConfirmKindField(row.stepsJson) };
  }

  // AIGAP2 ▸ ขั้นใดเป็นสาขาที่คนกดทำไม่ได้ ⇒ ไม่ทำสักขั้น · แผน **คง PENDING** ให้คนที่ทำได้กดต่อ · runKind ยังตรวจซ้ำรายขั้น ◂
  const branchBlock = await planBranchBlock(ctx.tenantId, m, preSteps);
  if (branchBlock) return { ok: false, results: [branchBlock], doneCount: 0 };

  // กันแข่งกันกด: claim อะตอมมิก PENDING→RUNNING ก่อนลงมือ (ผู้ชนะเท่านั้นได้ทำ)
  const claimed = await claimOnce(
    async () => (await tenantDb(ctx).aiPlan.updateMany({ where: { id: planId, status: "PENDING" }, data: { status: "RUNNING" } })).count === 1,
    () => tenantDb(ctx).aiPlan.findFirst({ where: { id: planId }, select: { status: true } }),
  );
  if (claimed === null) return { ok: false, results: [], doneCount: 0, note: CLAIM_UNSURE_NOTE };
  if (!claimed) return { ok: false, results: [], doneCount: 0, note: await lostNote() };
  at.claimed = true;

  const steps = (Array.isArray(row.stepsJson) ? row.stepsJson : []) as unknown as StepState[];
  // CRM C5.5-fix13 r2 ▸ ค่าที่อ่านตอนเริ่ม (ก่อน steps ถูกแก้ในที่) — ใช้เป็นเงื่อนไขของการเขียนกลับ ◂
  const original = JSON.parse(JSON.stringify(row.stepsJson ?? [])) as Prisma.InputJsonValue;
  const results: PlanStepResult[] = [];
  let doneCount = 0;
  let failed = false;
  const enrolledBy = new Map<number, string>(); // AIGAP2 ▸ ขั้นสมัครเรียน → แถวที่เพิ่งสร้าง ◂

  for (const st of steps) {
    if (failed) break; // step ที่เหลือคง PENDING (ไม่รันต่อ)
    try {
      const idx = steps.indexOf(st);
      // HR H0.7 ▸ R7: ส่งผู้กดยืนยันแผน (opts.userId) ให้ทุกขั้น — ใช้ช่อง userId ตัวที่ 6 ของ runKind ที่มีอยู่แล้ว (K3.5 · Q-D) ·
      //   hr_decide_leave / approval_decide ยังถูกกันไว้ข้างบน (PLAN_HUMAN_ONLY · R5.4) ◂
      const { fromStep, ...payload } = trustedPlanPayload(st);
      if (typeof fromStep === "number") {
        const enrollmentId = enrolledBy.get(fromStep);
        if (!enrollmentId) throw new Error("ขั้นสมัครเรียนก่อนหน้าไม่ได้สร้างรายการ จึงรับชำระไม่ได้");
        payload.enrollmentId = enrollmentId;
      }
      const made: { enrollmentId?: string } = {};
      const note = await runKind(m, ctx.tenantId, st.kind, payload, `plan-${planId}-${idx}`, opts?.userId ?? null, st.summary, made); // SEC S1.8 §B.3 ผู้กดยืนยันแผน · R-S1.8g สรุปของขั้น ◂
      if (made.enrollmentId) enrolledBy.set(idx, made.enrollmentId);
      st.status = "DONE";
      st.note = note;
      results.push({ summary: st.summary, ok: true, note });
      doneCount += 1;
    } catch (e) {
      const note = failNote(st.kind, e);
      st.status = "FAILED";
      st.note = note;
      results.push({ summary: st.summary, ok: false, note });
      failed = true;
    }
  }

  // เขียนสถานะทุก step + สถานะแผน กลับ DB (สำเร็จครบ → DONE + executedAt · ล้ม → FAILED)
  // CRM C5.5-fix13 r2 ▸ (RV13-4 · race ของแผนที่กำลังทำ): เขียนแบบมีเงื่อนไข "stepsJson ยังเป็นค่าที่อ่านตอนเริ่ม" — ถ้าระหว่างทำมีคนแก้ขั้น (การลบตาม PDPA
  //   ปิดคำในแผนนี้) ⇒ ไม่เขียนค่าเดิมทับ: เอาขั้นปัจจุบันในฐาน + สถานะของแต่ละขั้นจากรอบนี้ (ไม่ใส่ note ใหม่ — note มาจากข้อมูลก่อนถูกแก้ ·
  //   ยกเว้นขั้นที่ไม่ทราบผล: ใส่ข้อความคงที่ ไม่งั้นคนกดซ้ำไม่เห็นคำเตือนแล้วสั่งใหม่) ◂
  const status = failed ? "FAILED" : "DONE";
  const executedAt = failed ? null : new Date();
  const save = async () => {
    const wrote = await tenantDb(ctx).aiPlan.updateMany({
      where: { id: planId, stepsJson: { equals: original } },
      data: { status, stepsJson: steps as unknown as Prisma.InputJsonValue, executedAt },
    });
    if (wrote.count === 0) {
      const cur = await tenantDb(ctx).aiPlan.findFirst({ where: { id: planId }, select: { stepsJson: true } });
      const now = (Array.isArray(cur?.stepsJson) ? cur.stepsJson : []) as unknown as Record<string, unknown>[];
      const lostWarning = (st: Record<string, unknown>, i: number) => isUnknownNote(steps[i]!.note) && !(typeof st.note === "string" && isUnknownNote(st.note));
      const merged = now.map((st, i) => (steps[i] ? { ...st, status: steps[i]!.status, ...(lostWarning(st, i) ? { note: UNKNOWN_RESULT_NOTE } : {}) } : st));
      await tenantDb(ctx).aiPlan.update({ where: { id: planId }, data: { status, stepsJson: merged as unknown as Prisma.InputJsonValue, executedAt } });
    }
  };
  // FOLLOW2 ▸ เขียนสถานะแผนไม่ได้ = ลองอีกครั้ง แล้ว log · ผลของขั้นที่ทำไปแล้วต้องถึงคนกดเสมอ (แผนค้าง RUNNING กดซ้ำไม่ได้) ◂
  await save().catch(save).catch((e: unknown) => logOps("WARN", "ai", `เขียนสถานะแผนไม่ได้ (${status} · ทำแล้ว ${doneCount} ขั้น)`, { tenantId: ctx.tenantId, detail: `${planId} ${String(e).slice(0, 300)}` }).catch(() => {}));
  if (failed) results.at(-1)!.note = planStopNote(steps);

  return { ok: !failed, results, doneCount };
}

// S1.3b ▸ ขั้นแรกที่ระดับต่อระบบไม่ยอม (null = ผ่านทุกขั้น) · import ตอนเรียก (secretary/access → tool-access → proposals ← ไฟล์นี้)
//   อ่านฐานไม่ได้ = ปฏิเสธด้วยข้อความไทย (ปิดไว้ก่อน — แบบเดียวกับ accessLevelGate ของ proposals.ts) ◂
async function planLevelBlock(tenantId: string, steps: readonly StepState[]): Promise<PlanStepResult | null> {
  try {
    const { getAccess, kindAllowedByAccess } = await import("./secretary/access");
    const access = await getAccess(tenantId);
    for (const st of steps) {
      const v = kindAllowedByAccess(access, String(st?.kind ?? ""));
      if (!v.ok) return { summary: String(st?.summary ?? ""), ok: false, note: v.reason };
    }
    return null;
  } catch {
    return { summary: "", ok: false, note: ownAiEnabled() ? "ตรวจสิทธิ์ของเลขาไม่ได้ชั่วคราว ลองใหม่อีกครั้ง" : "ตรวจสิทธิ์ของ AI ภายนอกไม่ได้ชั่วคราว ลองใหม่อีกครั้ง" };
  }
}

// AIGAP2 ▸ ขั้นแรกที่ด่านสาขาของข้อเสนอเดี่ยวไม่ยอม (null = ผ่านทุกขั้น) · ส่งขั้นก่อนหน้าไปด้วย: รับชำระค่าเรียนของคนที่เพิ่งสมัครในแผนนี้ยังไม่มีแถวในฐาน ◂
async function planBranchBlock(tenantId: string, m: MembershipCtx, steps: readonly StepState[]): Promise<PlanStepResult | null> {
  const trusted = steps.map((st) => ({ kind: st.kind, payload: trustedPlanPayload(st) }));
  for (const [i, st] of steps.entries()) {
    const note = await branchGateNote(tenantId, m, st.kind, trusted[i]!.payload, trusted.slice(0, i));
    if (note) return { summary: String(st.summary ?? ""), ok: false, note };
  }
  return null;
}

// SEC S1.7 ▸ R-S1.7a ด่านผู้อนุมัติของแผน (null = ผ่าน) — โหลดโมดูลไม่ได้ = ปฏิเสธไทย (ปิดไว้ก่อน) ◂
async function planApproverBlock(tenantId: string, m: MembershipCtx, conversationId: string, steps: readonly StepState[], userId: string | null): Promise<string | null> {
  try {
    const { planApprovalGate } = await import("./secretary/approval-gate");
    return await planApprovalGate(tenantId, m, conversationId, steps, userId);
  } catch {
    return "ตรวจกฎอนุมัติไม่ได้ ลองใหม่อีกครั้ง";
  }
}

// ── ยกเลิกแผน — PENDING→REJECTED เท่านั้น (สถานะอื่น/ไม่พบ → false) ──
// CRM C5.5-G2 ▸ เฉพาะแผนในบทสนทนาที่ผู้กดเห็น ◂
export async function rejectPlan(ctx: ConvCtx, id: string): Promise<boolean> {
  const row = await tenantDb({ tenantId: ctx.tenantId }).aiPlan.findFirst({ where: { id }, select: { conversationId: true, createdAt: true } });
  if (!row || !(await canActOnApproval(ctx, row.conversationId))) return false; // S1.4 R-K1: + ห้องเลขาร่วม
  if (!withinSight(await visibleSinceFor(ctx, row.conversationId), row.createdAt)) return false; // S1.6 R-S1.6a (เหมือน rejectProposal)
  const res = await tenantDb({ tenantId: ctx.tenantId }).aiPlan.updateMany({
    where: { id, status: "PENDING" },
    data: { status: "REJECTED" },
  });
  return res.count > 0;
}

// ── แผนที่ยังรออยู่ของบทสนทนา (PENDING + ยังไม่หมดอายุ) เรียงเก่า→ใหม่ — CRM C5.5-G2 ▸ เฉพาะบทสนทนาที่ผู้ดูเห็น ◂ ──
export async function listPendingPlans(ctx: ConvCtx, conversationId: string) {
  const conv = await findVisibleConversation(ctx, conversationId);
  if (!conv) return [];
  const since = conv.room ? await visibleSinceFor(ctx, conv.id) : null; // S1.6 R-S1.6a: สมาชิก seeHistory=false ไม่เห็นแผนก่อน addedAt
  return tenantDb({ tenantId: ctx.tenantId }).aiPlan.findMany({
    where: { conversationId: conv.id, status: "PENDING", expiresAt: { gt: new Date() }, ...(since ? { createdAt: since } : {}) },
    orderBy: { createdAt: "asc" },
  });
}
