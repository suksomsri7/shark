// teach.ts — ตีกลับพร้อมเหตุผล + สอน + แก้ก่อนอนุมัติ (ใบ S1.10 · แบบ C4 + B6 · สัญญา docs/modules/31-secretary.md §5.10 ·
//   RESOLUTIONS R-K3 · §C Q9 · R-S1.6a/b · R-S1.12e)
//
// - `rejectWithNote` — ข้อเสนอ PENDING ในบทสนทนาที่ผู้ตีกลับเห็น (room-aware) → REJECTED + resultNote "ตีกลับ: <note>" +
//   ข้อความระบบในห้อง "🔁 <ชื่อ> ตีกลับ: <note>" (ASSISTANT · authorUserId = "system" — R-S1.6b: ไม่นับ unread · ไม่เข้าประวัติโมเดล) ·
//   remember JOB = จบแค่งานนี้ (ไม่จดความจำ/บทเรียน) · RULE = ข้อเท็จจริงของร้าน (OWNER ยืนยันทันที · คนอื่น = PENDING รอ OWNER)
//   + บทเรียน (`learn.noteLesson`) · ทุกการตีกลับ ⇒ `learn.recordOutcome("REJECTED")`
// - `editProposal` (Q9) — เฉพาะ kind ของทะเบียน op (`account.*` `kanban.*` `member.*` `crm.*` `pos.*` · ตรวจด้วย zod ของ op) ·
//   kind เขียนมือ (รวม `chat.send` — R-S1.12e) = not_editable · บันทึก `payload._edited = { at, byUserId, before }` (before = input ก่อนแก้ครั้งแรก)
//   ⇒ ตอนอนุมัติ `learn.recordExecutedProposal` ติดป้าย EDITED
// - ความจำ PENDING: `pendingMemories` / `confirmMemory` / `rejectMemory` — OWNER เท่านั้น (คนอื่น = [] / false)
//
// 🔴 ไม่ import `../service` · `../proposals` (proposals → learn แบบ dynamic · teach ใช้แค่ตัวอ่านบทสนทนา) · ข้อความถึงผู้ใช้เป็นไทย

import type { ApiOp } from "@/lib/api/op";
import { prisma, tenantDb } from "@/lib/core/db";
import { isPhonePlaceholderEmail } from "@/lib/core/phone-auth";
import { logOps } from "@/lib/core/ops";
import * as crmSvc from "@/lib/modules/crm";
import { memberToolOps, summarizeMemberPayload, unseenMemberIds } from "@/lib/modules/member/api/tools"; // H2-R3 (ก4) ◂
import { posToolOps, summarizePosPayload } from "@/lib/modules/pos/api/tools"; // H2-R3 (ก4) ◂
import { accountFenceFacts, accountToolOps, fillDocVatDefaults, summarizeAccountOp, unseenAccountIds } from "../account-ops"; // H2-R1 · H2-R2 (S4) ◂
import { cardText, safeCardSummary } from "@/lib/core/card-text"; // H2-R2 (M1) ◂
import { detailLines, IdNameMap } from "@/lib/api/payload-detail"; // H2-R3 (ก4) ◂
import { DESTRUCTIVE_KINDS } from "../kind-tables"; // H2-R2 (M3) ◂
import { actorProblem, type AiMemberActor } from "../actor";
import { contactDataRefusal, findContactData } from "../contact-data";
import { canForgetMemory, canSeeMemory, conversationCreatorOf, memoryAuthorOf, memorySightOf, type ConvCtx } from "../conversation-owner";
import { canActOnApproval } from "../conversations";
import { kanbanToolOps, summarizeKanbanPayload, unseenInKanbanEdit } from "../kanban-ops";
import { MEMORY_PENDING, rememberFact } from "../memory";
import { CARD_BODY_MAX } from "../proposals-batch-b";
import { isHrPrivateProposal } from "./hr-private"; // HRAPI-FINAL-FIX (N6) ◂
import { noteLesson, recordOutcome } from "./learn";
import { SYSTEM_AUTHOR, visibleSinceFor, withinSight } from "./members";

const NOTE_MAX = 500;
/** สรุปหลังแก้: เนื้อหาเต็มที่การ์ดแสดง (CARD_BODY_MAX) + หัว/หมายเหตุการแก้ */
const SUMMARY_MAX = CARD_BODY_MAX + 1000;

const MSG = {
  not_found: "ไม่พบข้อเสนอนี้ (อาจถูกลบไปแล้ว)",
  not_pending: "ข้อเสนอนี้ถูกดำเนินการหรือปิดไปแล้ว",
  empty: "บอกเหตุผลที่ตีกลับสั้น ๆ ก่อน เลขาจะได้แก้ให้ถูก",
  not_editable: "แก้ก่อนอนุมัติได้เฉพาะงานของระบบบัญชี บอร์ดงาน สมาชิก CRM และขายหน้าร้าน — งานนี้ให้ตีกลับแล้วสั่งใหม่",
  invalid: "ข้อมูลที่แก้ไม่ถูกต้อง",
  unseen: "ไม่พบรายการที่อ้างถึง",
  forbidden: "บัญชีนี้ยกเลิกข้อเสนอนี้ไม่ได้ — ต้องเป็นผู้ที่มีสิทธิ์ยืนยันรายการนี้",
} as const;

type RejectError = "not_found" | "not_pending" | "empty" | "pii" | "forbidden";
type EditError = "not_found" | "not_pending" | "not_editable" | "invalid";

const isRec = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const oneLine = (s: string, max: number) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, max);

function memberActorOf(ctx: ConvCtx): AiMemberActor | null {
  if (actorProblem(ctx)) return null;
  return ctx.actor.kind === "member" ? ctx.actor : null;
}
const isOwner = (a: AiMemberActor | null) => a?.membership.role === "OWNER";

async function displayNameOf(userId: string): Promise<string> {
  const u = await prisma.user.findUnique({ where: { id: userId }, select: { name: true, email: true } }).catch(() => null);
  return u?.name?.trim() || (isPhonePlaceholderEmail(u?.email) ? "" : u?.email?.split("@")[0]) || "สมาชิก"; // R-Z26 ◂
}

/** ข้อเสนอที่ผู้ดูนี้เห็น (ห้องตัวเอง · ห้องเลขาร่วม · R-S1.6a seeHistory) — ประตู CRM (ยกเลิกได้จากประตูของ CRM เท่านั้น) = มองไม่เห็น */
async function visibleProposal(ctx: ConvCtx, id: string) {
  const pid = typeof id === "string" ? id.trim() : "";
  if (!pid || !memberActorOf(ctx)) return null;
  const row = await tenantDb({ tenantId: ctx.tenantId }).aiProposal.findFirst({
    where: { id: pid },
    select: { id: true, kind: true, summary: true, payload: true, status: true, conversationId: true, createdAt: true },
  });
  if (!row) return null;
  if (await isDoorRow(ctx.tenantId, row)) return null; // CRM C3.4 — เหมือน rejectProposal · SEC S3a.1-S2 R-Z13: ห้องเลขา = ทางทั่วไป ◂
  if (!(await canActOnApproval(ctx, row.conversationId))) return null; // S1.4 R-K1 · Lekaa FAB: ผู้อนุมัติ (OWNER) ตีกลับ/แก้รายการจากกล่องรออนุมัติได้โดยไม่อ่านห้อง
  if (!withinSight(await visibleSinceFor(ctx, row.conversationId), row.createdAt)) return null; // S1.6 R-S1.6a
  return row;
}

// SEC S3a.1-S2 ▸ R-Z13/R-Z20: ข้อเสนอของ "ประตู CRM" = ชนิด CRM ที่ **ไม่ได้** อยู่ในห้องเลขา (ห้องเลขาเดินทางทั่วไป · R-Z13) ◂
async function isDoorRow(tenantId: string, row: { kind: string; payload: unknown; conversationId: string }): Promise<boolean> {
  if (!crmSvc.aiBridges.isCrmDoorKind(row.kind, row.payload)) return false;
  return !(await tenantDb({ tenantId }).aiRoom.findFirst({ where: { conversationId: row.conversationId }, select: { id: true } }));
}

/**
 * SEC S3a.1-S2 ▸ R-Z20: ตีกลับ/ยกเลิกข้อเสนอแบบเดียวทั้งแอปและเว็บ (มีหรือไม่มีเหตุผล) — ข้อผิดพลาดแยกได้:
 *   ไม่พบ/มองไม่เห็น ⇒ not_found · ไม่ PENDING ⇒ not_pending · ประตู CRM ไม่ให้ยกเลิก (ไม่มีสิทธิ์) ⇒ forbidden
 *   ข้อเสนอประตู CRM: ยกเลิกผ่าน `cancelProposalById` ด้วยสิทธิ์ของคนกด แล้วจึงบันทึกเหตุผล (ถ้ามี) ลงแถว ◂
 */
export async function rejectFor(
  ctx: ConvCtx,
  proposalId: string,
  input?: { note?: string; remember?: "JOB" | "RULE" },
): Promise<{ ok: true; memoryId?: string } | { ok: false; error: RejectError; message: string }> {
  const actor = memberActorOf(ctx);
  const pid = typeof proposalId === "string" ? proposalId.trim() : "";
  if (!actor || !pid) return { ok: false, error: "not_found", message: MSG.not_found };
  const raw = await tenantDb({ tenantId: ctx.tenantId }).aiProposal.findFirst({ where: { id: pid }, select: { id: true, kind: true, payload: true, conversationId: true, status: true } });
  if (!raw) return { ok: false, error: "not_found", message: MSG.not_found };
  const note = oneLine(input?.note ?? "", NOTE_MAX);
  if (!(await isDoorRow(ctx.tenantId, raw))) {
    if (note) return rejectWithNote(ctx, pid, { note, remember: input?.remember === "RULE" ? "RULE" : "JOB" });
    const row = await visibleProposal(ctx, pid);
    if (!row) return { ok: false, error: "not_found", message: MSG.not_found };
    if (row.status !== "PENDING") return { ok: false, error: "not_pending", message: MSG.not_pending };
    const res = await tenantDb({ tenantId: ctx.tenantId }).aiProposal.updateMany({ where: { id: row.id, status: "PENDING" }, data: { status: "REJECTED" } });
    if (res.count !== 1) return { ok: false, error: "not_pending", message: MSG.not_pending };
    return { ok: true };
  }
  // ประตู CRM
  if (note && input?.remember === "RULE") {
    const kinds = findContactData(note);
    if (kinds.length > 0) return { ok: false, error: "pii", message: contactDataRefusal(kinds, "เป็นกติกาของร้าน") };
  }
  const m = actor.membership;
  const r = await crmSvc.aiBridges.cancelProposalById(ctx.tenantId, { userId: actor.userId, role: m.role, unitAccess: m.unitAccess, permissions: m.permissions }, pid);
  if (!r.handled) return { ok: false, error: "not_found", message: MSG.not_found };
  if (!r.ok) {
    const now = await tenantDb({ tenantId: ctx.tenantId }).aiProposal.findFirst({ where: { id: pid }, select: { status: true } });
    if (now?.status === "PENDING") return { ok: false, error: "forbidden", message: r.note || MSG.forbidden };
    return { ok: false, error: "not_pending", message: r.note || MSG.not_pending };
  }
  if (!note) return { ok: true };
  // SEC S3a.1-S2 ▸ R-Z34 (RC1 L3): ทาง CRM+note = ผลเดียวกับทางทั่วไป — บันทึกเหตุผล · ข้อความ "🔁 ตีกลับ" ในบทสนทนา (ถ้าเป็นบทสนทนาของผู้ช่วย) ·
  //   recordOutcome · กติกา (RULE) + noteLesson ◂
  const name = await displayNameOf(actor.userId);
  await tenantDb({ tenantId: ctx.tenantId }).aiProposal.updateMany({ where: { id: pid, status: "REJECTED" }, data: { resultNote: `ตีกลับ: ${note}` } });
  const conv = await tenantDb({ tenantId: ctx.tenantId }).aiConversation.findFirst({ where: { id: raw.conversationId }, select: { id: true } });
  if (conv) {
    await prisma.aiMessage
      .create({ data: { tenantId: ctx.tenantId, conversationId: conv.id, role: "ASSISTANT", content: `🔁 ${name} ตีกลับ: ${note}`, tokensIn: 0, tokensOut: 0, authorUserId: SYSTEM_AUTHOR } })
      .catch((e: unknown) => logOps("WARN", "ai", "secretary.teach: เขียนข้อความตีกลับไม่สำเร็จ", { tenantId: ctx.tenantId, detail: String(e).slice(0, 300) }).catch(() => {}));
  }
  await recordOutcome(ctx.tenantId, { proposalId: pid, conversationId: raw.conversationId, kind: raw.kind, outcome: "REJECTED", note, before: isRec(raw.payload) ? raw.payload.input : undefined });
  if (input?.remember !== "RULE") return { ok: true };
  let memoryId: string | undefined;
  try {
    memoryId = (await rememberFact(ctx, note, { pending: !isOwner(actor) })).id;
  } catch (e) {
    await logOps("WARN", "ai", "secretary.teach: จดกติกาจากการตีกลับไม่สำเร็จ", { tenantId: ctx.tenantId, detail: String(e).slice(0, 300) }).catch(() => {});
  }
  try {
    const summary = (await tenantDb({ tenantId: ctx.tenantId }).aiProposal.findFirst({ where: { id: pid }, select: { summary: true } }))?.summary ?? "";
    await noteLesson(ctx.tenantId, { kind: raw.kind, pattern: note, example: summary, sourceRoomId: null, sourceUserId: actor.userId });
  } catch (e) {
    await logOps("WARN", "ai", "secretary.teach: บันทึกบทเรียนไม่สำเร็จ", { tenantId: ctx.tenantId, detail: String(e).slice(0, 300) }).catch(() => {});
  }
  return memoryId ? { ok: true, memoryId } : { ok: true };
}

// ─────────────────────────────── ตีกลับพร้อมเหตุผล ───────────────────────────────

export async function rejectWithNote(
  ctx: ConvCtx,
  proposalId: string,
  input: { note: string; remember: "JOB" | "RULE" },
): Promise<{ ok: true; memoryId?: string } | { ok: false; error: RejectError; message: string }> {
  const actor = memberActorOf(ctx);
  const row = await visibleProposal(ctx, proposalId);
  if (!actor || !row) return { ok: false, error: "not_found", message: MSG.not_found };
  if (row.status !== "PENDING") return { ok: false, error: "not_pending", message: MSG.not_pending };
  const note = oneLine(input?.note ?? "", NOTE_MAX);
  if (!note) return { ok: false, error: "empty", message: MSG.empty };
  const rule = input?.remember === "RULE";
  if (rule) {
    // กติกาเป็นข้อเท็จจริงของร้าน (ทุกคนเห็น) ⇒ ด่านข้อมูลติดต่อเดียวกับ remember_fact — ไม่ตีกลับ ไม่จด ให้แก้ข้อความก่อน
    const kinds = findContactData(note);
    if (kinds.length > 0) return { ok: false, error: "pii", message: contactDataRefusal(kinds, "เป็นกติกาของร้าน") };
  }

  const name = await displayNameOf(actor.userId);
  const done = await prisma.$transaction(async (tx) => {
    const res = await tx.aiProposal.updateMany({
      where: { id: row.id, tenantId: ctx.tenantId, status: "PENDING" },
      data: { status: "REJECTED", resultNote: `ตีกลับ: ${note}` },
    });
    if (res.count !== 1) return false;
    await tx.aiMessage.create({
      data: { tenantId: ctx.tenantId, conversationId: row.conversationId, role: "ASSISTANT", content: `🔁 ${name} ตีกลับ: ${note}`, tokensIn: 0, tokensOut: 0, authorUserId: SYSTEM_AUTHOR },
    });
    await tx.aiConversation.updateMany({ where: { id: row.conversationId, tenantId: ctx.tenantId }, data: { updatedAt: new Date() } });
    return true;
  });
  if (!done) return { ok: false, error: "not_pending", message: MSG.not_pending }; // แพ้การแข่ง (มีคนอนุมัติ/ปิดก่อน)
  // HRAPI-INT-2B ▸ งานบุคคลที่มีเรื่องเงิน/เรื่องส่วนตัว (รวมงานของตัวพนักงานเองทุกชนิด): ตีกลับแล้วจบ — ไม่มีแถวชุดฝึก ความจำของร้าน หรือบทเรียน ◂
  //   HRAPI-FINAL-FIX (N6) ▸ รวม approval_decide ที่ตัดสินคำขอของงานบุคคล (ใบลา · สลับกะ · แก้เวลา) ◂
  if (await isHrPrivateProposal(ctx.tenantId, row)) return { ok: true };

  await recordOutcome(ctx.tenantId, { proposalId: row.id, conversationId: row.conversationId, kind: row.kind, outcome: "REJECTED", note, before: isRec(row.payload) ? row.payload.input : undefined });
  if (!rule) return { ok: true };

  let memoryId: string | undefined;
  try {
    // OWNER ⇒ ข้อเท็จจริงของร้านยืนยันทันที · คนอื่น ⇒ `o~<ผู้ตีกลับ>~` status PENDING รอ OWNER (R-K3)
    memoryId = (await rememberFact(ctx, note, { pending: !isOwner(actor) })).id;
  } catch (e) {
    // ข้อเสนอถูกตีกลับแล้ว — จดไม่สำเร็จ (เช่น ความจำของร้านเต็ม 100) ไม่ย้อนการตีกลับ · ผู้เรียกเห็นว่าไม่มี memoryId
    await logOps("WARN", "ai", "secretary.teach: จดกติกาจากการตีกลับไม่สำเร็จ", { tenantId: ctx.tenantId, detail: String(e).slice(0, 300) }).catch(() => {});
  }
  try {
    const roomId = (await tenantDb({ tenantId: ctx.tenantId }).aiRoom.findFirst({ where: { conversationId: row.conversationId }, select: { id: true } }))?.id ?? null;
    await noteLesson(ctx.tenantId, { kind: row.kind, pattern: note, example: row.summary, sourceRoomId: roomId, sourceUserId: actor.userId });
  } catch (e) {
    await logOps("WARN", "ai", "secretary.teach: บันทึกบทเรียนไม่สำเร็จ", { tenantId: ctx.tenantId, detail: String(e).slice(0, 300) }).catch(() => {});
  }
  return memoryId ? { ok: true, memoryId } : { ok: true };
}

// ─────────────────────────────── แก้ก่อนอนุมัติ (Q9) ───────────────────────────────

/** ทะเบียน op ที่แก้ก่อนอนุมัติได้ — prefix ของ kind → op ที่เปิดเป็นเครื่องมือ (แหล่งเดียวกับ dispatch ของแต่ละโมดูล) */
const EDITABLE_REGISTRIES: { prefix: string; ops: () => ApiOp[] }[] = [
  { prefix: "account.", ops: accountToolOps },
  { prefix: "kanban.", ops: kanbanToolOps },
  { prefix: "member.", ops: memberToolOps },
  { prefix: "crm.", ops: () => crmSvc.crmApi.CRM_OPS.filter((o) => o.tool) },
  { prefix: "pos.", ops: posToolOps },
];

/** op ของทะเบียนที่ตรงกับ kind (`<prefix><op id>` · ไม่ใช่ read · มี schema) — ไม่ตรง = null */
function editableOpOf(kind: string): ApiOp | null {
  const reg = EDITABLE_REGISTRIES.find((r) => kind.startsWith(r.prefix));
  if (!reg) return null;
  const opId = kind.slice(reg.prefix.length);
  const op = reg.ops().find((o) => o.id === opId);
  return op && op.kind !== "read" && op.input ? op : null;
}

/** ข้อความไทยของ issue แรก ๆ ของ zod */
function issuesTh(issues: { path: PropertyKey[]; message: string }[]): string {
  const head = issues.slice(0, 3).map((i) => (i.path.length > 0 ? `${i.path.map(String).join(".")}: ${i.message}` : i.message));
  return `${MSG.invalid} — ${head.join(" · ")}`;
}

/** ตรวจ input ของข้อเสนอด้วย zod ของ op ในทะเบียน (`op.input.safeParse`) — kind เขียนมือ = not_editable */
export function validateProposalInput(kind: string, input: unknown): { ok: true; input: unknown } | { ok: false; error: "not_editable" | "invalid"; message: string } {
  const op = editableOpOf(String(kind ?? ""));
  if (!op?.input) return { ok: false, error: "not_editable", message: MSG.not_editable };
  const parsed = op.input.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid", message: issuesTh(parsed.error.issues) };
  return { ok: true, input: parsed.data };
}

const RESERVED_TOP = new Set(["opId", "input", "params", "systemId", "_edited", "requestedByUserId"]);

/**
 * H2-R3 (ก4) ▸ คนที่จะอ่านการ์ดหลังแก้: คนที่แก้ + เจ้าของห้อง/สมาชิกห้อง — ชื่อแถวที่คนใดคนหนึ่งมองไม่เห็นไม่ขึ้นการ์ด
 *   (ใบของพนักงานที่เจ้าของร้านแก้ ต้องไม่เผยลูกค้าของทีมอื่นให้พนักงานคนนั้น) ◂
 */
async function cardViewers(ctx: ConvCtx, actor: AiMemberActor, conversationId: string): Promise<{ userId: string; role: AiMemberActor["membership"]["role"]; unitAccess: string[]; permissions: Record<string, unknown> }[]> {
  const room = await tenantDb({ tenantId: ctx.tenantId }).aiRoom.findFirst({ where: { conversationId }, select: { members: { select: { userId: true } } } });
  const creator = conversationCreatorOf(conversationId);
  const others = new Set([...(room?.members ?? []).map((m) => m.userId), ...(creator?.kind === "member" ? [creator.id] : [])]);
  others.delete(actor.userId);
  const rows = others.size ? await tenantDb({ tenantId: ctx.tenantId }).membership.findMany({ where: { tenantId: ctx.tenantId, userId: { in: [...others] } }, select: { userId: true, role: true, unitAccess: true, permissions: true } }) : [];
  const m = actor.membership;
  return [
    { userId: actor.userId, role: m.role, unitAccess: m.unitAccess, permissions: m.permissions },
    ...rows.map((x) => ({ userId: x.userId, role: x.role, unitAccess: Array.isArray(x.unitAccess) ? (x.unitAccess as string[]) : [], permissions: (x.permissions ?? {}) as Record<string, unknown> })),
  ];
}

/** ค่าที่เปลี่ยนไป (ใบไม้ของช่องที่แก้) ในรูปข้อความ — ใช้คัดบรรทัดเดิมที่ค้างค่าเก่าทิ้ง */
function staleValues(before: Record<string, unknown>, after: Record<string, unknown>): string[] {
  const leaves = (v: unknown): string[] => (Array.isArray(v) ? v.flatMap(leaves) : isRec(v) ? Object.values(v).flatMap(leaves) : v === null || v === undefined || typeof v === "boolean" ? [] : [cardText(v)]);
  const keep = new Set(leaves(after));
  return Object.keys(after).filter((k) => JSON.stringify(before[k]) !== JSON.stringify(after[k])).flatMap((k) => leaves(before[k])).filter((x) => x && !keep.has(x));
}

const isIdKey = (k: string): boolean => k === "id" || /Ids?$/.test(k);
/**
 * ส่วนของช่องที่แก้ซึ่งเป็น **ค่าใหม่จริง** — รหัสที่ใบเดิมอ้างไว้แล้ว **ในช่องชื่อเดียวกัน** ตัดออก (คนที่เสนอเป็นคนอ้าง ไม่ใช่คนแก้) ·
 *   ค่าในช่องอื่น (หมายเหตุ รายละเอียด) ไม่นับเป็นของเดิม — ไม่งั้นฝากรหัสไว้ในช่องข้อความก่อนแล้วแก้อีกครั้งก็ข้ามด่านได้
 */
function addedValues(before: Record<string, unknown>, after: Record<string, unknown>): Record<string, unknown> {
  const old = new Set<string>(); // "<ชื่อช่อง>\u0000<รหัส>"
  const note = (v: unknown, key: string): void => {
    if (typeof v === "string") { if (isIdKey(key)) old.add(`${key}\u0000${v}`); }
    else if (Array.isArray(v)) for (const x of v) note(x, key);
    else if (isRec(v)) for (const [k, x] of Object.entries(v)) note(x, k);
  };
  note(before, "");
  const prune = (v: unknown, key: string): unknown =>
    typeof v === "string" ? (old.has(`${key}\u0000${v}`) ? undefined : v)
    : Array.isArray(v) ? v.map((x) => prune(x, key)).filter((x) => x !== undefined)
    : isRec(v) ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, prune(x, k)]).filter(([, x]) => x !== undefined))
    : v;
  return prune(Object.fromEntries(Object.entries(after).filter(([k, v]) => JSON.stringify(before[k]) !== JSON.stringify(v))), "") as Record<string, unknown>;
}

/**
 * Q2 (รวม B2) ▸ แก้ใบให้ชี้ของที่ **คนแก้** มองไม่เห็น = ปฏิเสธ (คนนั้นทำเองบนจอไม่ได้) — ตอบเหมือนรหัสที่ไม่มีจริง · ตัวตัดสินการมองเห็นของแต่ละโมดูลเอง ·
 *   ขายหน้าร้านไม่มีของที่มองเห็นรายคนในช่องที่แก้ได้ (ปลายทางอยู่ใน path ซึ่งแก้ไม่ได้) ◂
 */
async function pointsAtUnseen(tenantId: string, actor: AiMemberActor, kind: string, op: ApiOp, systemId: string, added: Record<string, unknown>): Promise<boolean> {
  if (Object.keys(added).length === 0) return false;
  const { role, unitAccess, permissions } = actor.membership;
  const viewer = { userId: actor.userId, role, unitAccess, permissions };
  if (kind.startsWith("account.")) return (await unseenAccountIds(op.id, actor.membership, added, tenantId, systemId)).length > 0;
  if (kind.startsWith("kanban.")) return (await unseenInKanbanEdit(op.id, { userId: actor.userId, membership: actor.membership }, added, tenantId, systemId)) !== null;
  if (kind.startsWith("member.")) return (await unseenMemberIds(viewer, added, tenantId, systemId)).length > 0;
  if (kind.startsWith("crm.")) return (await crmSvc.crmApi.unseenCrmIds(viewer, added, tenantId, systemId)).length > 0;
  return false;
}

/**
 * H2-R3 (ก4) ▸ คำสรุปของงานที่ไม่ใช่บัญชีหลังแก้ = ตัวสร้างคำสรุปของโมดูลนั้นเอง (ตัวเดียวกับตอนเสนอ) จากค่าที่แก้แล้ว ·
 *   โมดูล/แถวที่สร้างไม่ได้ = ชื่องาน + ทุกช่องของค่าใหม่ — ไม่มีทางไหนคงบรรทัดที่ขัดกับค่าที่จะลงมือ ◂
 */
async function rebuiltSummary(ctx: ConvCtx, actor: AiMemberActor, row: { kind: string; summary: string; conversationId: string }, op: ApiOp, payload: Record<string, unknown>, before: Record<string, unknown>, input: Record<string, unknown>): Promise<string> {
  const systemId = typeof payload.systemId === "string" ? payload.systemId : "";
  const params = Object.fromEntries(Object.entries(isRec(payload.params) ? payload.params : {}).filter((e): e is [string, string] => typeof e[1] === "string"));
  const p = { opId: op.id, input, params, systemId };
  let text: string | null = null;
  try {
    if (row.kind.startsWith("crm.")) text = await crmSvc.crmApi.summarizeCrmPayload(ctx.tenantId, await cardViewers(ctx, actor, row.conversationId), p);
    else if (row.kind.startsWith("member.")) text = await summarizeMemberPayload(ctx.tenantId, await cardViewers(ctx, actor, row.conversationId), p);
    else {
      const m = actor.membership;
      const head = row.kind.startsWith("kanban.") ? await summarizeKanbanPayload(ctx.tenantId, (await cardViewers(ctx, actor, row.conversationId)).map(({ userId, ...membership }) => ({ userId, membership })), p) : row.kind.startsWith("pos.") ? await summarizePosPayload(ctx.tenantId, { userId: actor.userId, role: m.role, unitAccess: m.unitAccess, permissions: m.permissions }, p) : null;
      // ตัวสร้างของสองโมดูลนี้ให้บรรทัดเดียว — บรรทัดถัดไปของใบเดิม (ถ้ามี) คงไว้เฉพาะที่ไม่มีค่าเก่า
      //   การ์ดจากแชท (Q6) สร้างครบทุกบรรทัดเองแล้ว ⇒ ไม่ต่อของเดิม
      const stale = staleValues(before, input);
      const cut = row.summary.lastIndexOf(" (แก้แล้ว: ");
      if (head) text = op.id === "cards.fromChat" ? head : [head, ...(cut >= 0 ? row.summary.slice(0, cut) : row.summary).split("\n").slice(1).filter((l) => !stale.some((v) => l.includes(v)))].join("\n");
    }
  } catch (e) {
    await logOps("WARN", "ai", "secretary.teach: สร้างคำสรุปใหม่หลังแก้ไม่สำเร็จ — ใช้รายละเอียดจากค่าที่แก้แทน", { tenantId: ctx.tenantId, detail: String(e).slice(0, 300) }).catch(() => {});
  }
  return safeCardSummary(text ?? [op.label, ...detailLines({ ...params, ...input }, new IdNameMap()).map((d) => `${d.label}: ${d.value}`)].join("\n"), { ...payload, input }, text != null && (row.kind.startsWith("crm.") || row.kind.startsWith("member."))); // บรรทัดที่โมดูลสร้างเอง (ทุกค่าเป็นบรรทัดเดียว) เท่านั้นที่ข้ามการต่อบรรทัด · ทางสำรอง (สร้างคำสรุปใหม่ไม่สำเร็จ) ยังผ่านตาข่ายเต็ม
}

export async function editProposal(
  ctx: ConvCtx,
  proposalId: string,
  patch: Record<string, unknown>,
): Promise<{ ok: true; payload: unknown; summary: string } | { ok: false; error: EditError; message: string }> {
  const actor = memberActorOf(ctx);
  const row = await visibleProposal(ctx, proposalId);
  if (!actor || !row) return { ok: false, error: "not_found", message: MSG.not_found };
  if (row.status !== "PENDING") return { ok: false, error: "not_pending", message: MSG.not_pending };
  const payload = isRec(row.payload) ? row.payload : {};
  // kind เขียนมือ (รวม chat.send · R-S1.12e) หรือ payload ที่ opId ไม่ตรง kind = แก้ไม่ได้
  const op = editableOpOf(row.kind);
  if (!op || (typeof payload.opId === "string" && !row.kind.endsWith(`.${payload.opId}`)) || !isRec(payload.input)) {
    return { ok: false, error: "not_editable", message: MSG.not_editable };
  }
  if (!isRec(patch) || Object.keys(patch).length === 0) return { ok: false, error: "invalid", message: `${MSG.invalid} — ไม่มีช่องที่แก้` };

  const before = payload.input;
  const merged: Record<string, unknown> = { ...before, ...patch };
  const checked = validateProposalInput(row.kind, merged);
  if (!checked.ok) return { ok: false, error: checked.error, message: checked.message };

  if (typeof payload.systemId === "string" && (await pointsAtUnseen(ctx.tenantId, actor, row.kind, op, payload.systemId, addedValues(before, isRec(checked.input) ? checked.input : merged)))) {
    return { ok: false, error: "invalid", message: `${MSG.invalid} — ${MSG.unseen}` };
  }

  const prevEdited = isRec(payload._edited) ? payload._edited : null;
  const next: Record<string, unknown> = { ...payload, input: merged };
  // ช่องที่ทะเบียนแตกไว้ชั้นบนของ payload (การ์ดแสดงผล) ให้ตรงกับ input ใหม่
  for (const k of Object.keys(patch)) if (k in payload && !RESERVED_TOP.has(k)) next[k] = merged[k];
  next._edited = { at: new Date().toISOString(), byUserId: actor.userId, before: prevEdited && "before" in prevEdited ? prevEdited.before : before };

  const cap = Math.max(SUMMARY_MAX, row.summary.length + 600); // สรุปเดิมที่ยาวกว่าเพดานไม่ถูกตัดท้ายเพราะการแก้
  // S1.14 R-S1.14i ▸ ผู้อนุมัติเห็นว่าแก้อะไร: ต่อท้าย "(แก้แล้ว: <ช่อง>=<ค่า> …)" ของช่องที่ค่าเปลี่ยนจากต้นฉบับ (แทนวงเล็บเดิมของการแก้ครั้งก่อน) ◂
  const original = isRec(next._edited) && isRec((next._edited as Record<string, unknown>).before) ? ((next._edited as Record<string, unknown>).before as Record<string, unknown>) : before;
  const changed = Object.keys(merged).filter((k) => JSON.stringify(merged[k]) !== JSON.stringify(original[k]));
  let base: string; // N3: สร้างใหม่ทุกครั้ง = ไม่มีวงเล็บของการแก้ครั้งก่อนค้าง (แก้ซ้ำ = ไม่ซ้อน · แก้กลับเป็นค่าเดิม = ไม่มีวงเล็บ)
  // H2-R1 ข้อ 2 ▸ งานบัญชี: คำสรุป/ยอดเด่นมาจาก payload ⇒ คิดใหม่จากค่าที่แก้ (ไม่งั้นการ์ดแสดงยอดเดิม แต่ลงมือด้วยยอดใหม่) ◂
  // H2-R2 (S4 · M3) ▸ คิดใหม่ **ทุกครั้งที่แก้** (รวมแก้กลับเป็นค่าเดิม) และทั้งรั้ว: ยอด · กลับไม่ได้ · เดือนที่ยื่นแล้ว · คำเตือน · ชั้นยืนยัน —
  //   ตัวสร้างเดียวกับตอนเสนอ · ส่วนที่ไม่ขึ้นกับค่าที่แก้ (ผู้ถาม วงเงินผู้ถาม ที่มา ชุด) คงเดิม ◂
  let risk: "NORMAL" | "DESTRUCTIVE" | null = null;
  if (row.kind.startsWith("account.") && typeof payload.systemId === "string") {
    const params = Object.fromEntries(Object.entries(isRec(payload.params) ? payload.params : {}).filter((e): e is [string, string] => typeof e[1] === "string"));
    const { acknowledge: _ack, ...real } = (await fillDocVatDefaults(op.id, ctx.tenantId, payload.systemId, merged)) as Record<string, unknown>; // = input ที่จะลงมือจริง
    void _ack;
    const prefix = isRec(payload._fence) && isRec(payload._fence.batch) ? /^(.{1,300}?) — /.exec(row.summary)?.[1] : undefined; // ใบในชุด: หัวข้อของรายการนำหน้าคำสรุป (proposeBatch)
    base = `${prefix ? `${prefix} — ` : ""}${await summarizeAccountOp(op.id, real, params, ctx.tenantId, payload.systemId, await cardViewers(ctx, actor, row.conversationId))}`;
    const facts = await accountFenceFacts(op.id, real, params, ctx.tenantId, payload.systemId);
    const { amountUnknown: _old, ...kept } = isRec(payload._fence) ? payload._fence : {};
    void _old;
    next._fence = { ...kept, ...facts.fence };
    risk = facts.twoStep || DESTRUCTIVE_KINDS.has(row.kind) ? "DESTRUCTIVE" : "NORMAL";
  } else base = await rebuiltSummary(ctx, actor, row, op, payload, before, isRec(checked.input) ? checked.input : merged);
  let summary = base;
  if (changed.length > 0) {
    const show = (v: unknown) => cardText(typeof v === "string" ? v : (JSON.stringify(v) ?? "")).slice(0, 40);
    const note = ` (แก้แล้ว: ${changed.slice(0, 5).map((k) => `${cardText(k)}=${show(merged[k])}`).join(" · ")}${changed.length > 5 ? " …" : ""})`;
    summary = `${base.slice(0, Math.max(0, Math.max(cap, base.length + note.length) - note.length))}${note}`;
  }
  const res = await tenantDb({ tenantId: ctx.tenantId }).aiProposal.updateMany({
    where: { id: row.id, status: "PENDING" },
    data: { payload: next as never, summary, ...(risk ? { risk } : {}) },
  });
  if (res.count !== 1) return { ok: false, error: "not_pending", message: MSG.not_pending };
  return { ok: true, payload: next, summary };
}

// ─────────────────────────────── ความจำที่รอเจ้าของยืนยัน ───────────────────────────────

/** ความจำ PENDING ของร้าน (เก่า→ใหม่) — OWNER เท่านั้น (คนอื่น = []) */
export async function pendingMemories(ctx: ConvCtx): Promise<{ id: string; content: string; createdAt: Date; byUserId: string | null }[]> {
  if (!isOwner(memberActorOf(ctx))) return [];
  const sight = memorySightOf(ctx);
  const rows = await tenantDb({ tenantId: ctx.tenantId }).aiMemory.findMany({
    where: { status: MEMORY_PENDING },
    orderBy: { createdAt: "asc" },
    take: 200,
    select: { id: true, content: true, createdAt: true },
  });
  return rows.filter((r) => canSeeMemory(sight, r)).map((r) => ({ id: r.id, content: r.content, createdAt: r.createdAt, byUserId: memoryAuthorOf(r.id) }));
}

/** OWNER · PENDING → null (ยืนยันแล้ว — เข้า prompt ของทุกคนในร้าน) · อื่น/ไม่พบ = false */
export async function confirmMemory(ctx: ConvCtx, id: string): Promise<boolean> {
  if (!isOwner(memberActorOf(ctx))) return false;
  const res = await tenantDb({ tenantId: ctx.tenantId }).aiMemory.updateMany({ where: { id: String(id ?? ""), status: MEMORY_PENDING }, data: { status: null } });
  return res.count > 0;
}

/** OWNER · ลบความจำของร้าน (รอยืนยันหรือยืนยันแล้ว — ไม่รวมความจำส่วนตัวของคนอื่น) · อื่น/ไม่พบ = false */
export async function rejectMemory(ctx: ConvCtx, id: string): Promise<boolean> {
  if (!isOwner(memberActorOf(ctx))) return false;
  const memId = String(id ?? "").trim();
  if (!memId || !canForgetMemory(memorySightOf(ctx), memId)) return false;
  const res = await tenantDb({ tenantId: ctx.tenantId }).aiMemory.deleteMany({ where: { id: memId } });
  return res.count > 0;
}
