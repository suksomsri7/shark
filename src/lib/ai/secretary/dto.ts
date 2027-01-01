// dto.ts — รูปข้อมูลที่ส่งถึงแอป/เว็บของเลขา (ใบ S1.14 · pure · ไม่อ่านฐาน · ไม่ import อะไรนอกจากชนิด + ตัวช่วย pure)
//
// 🔴 X10 (COMMON §C.6 · docs/api/SECRETARY-API.md กติกาข้อ 5): ไม่มี token/คีย์/codeHash/เบอร์เต็มของคนอื่น/ต้นทุน/micro-dollar · ไม่มี payload ดิบของข้อเสนอ
//    (ยกเว้น `input` ของ kind ที่แก้ก่อนอนุมัติได้ — ข้อมูลที่ผู้อนุมัติต้องเห็นเพื่อแก้) · เวลาเป็น ISO (Response.json แปลง Date เอง) · เงินเป็นสตางค์
// route (`src/app/api/mobile/secretary/**`) และ server actions (`./server-actions.ts`) ใช้ตัวเดียวกัน — รูปเดียวทั้งแอปและเว็บ
import { attachmentsOf } from "./attachments-shared";
import { pageContextDto } from "./page-context";
import type { AiActionLog, AiLesson, AiMessage, AiPlan, AiProposal, AiScheduledTask } from "@prisma/client";
import { classOfKind } from "./kind-class";
import { opKindLabelTh } from "../op-kind-label"; // H2-R1 ▸ ครบทุกทะเบียน (HRAPI-SYNC: hr.* · บัญชี · บอร์ดงาน · สมาชิก · CRM · POS) ◂
import { confirmKindField, confirmKindOf, DESTRUCTIVE_KINDS, kindAccessOf, planConfirmKindField, type ConfirmKind, type PlanConfirmFields } from "../kind-tables";
import { cardText } from "@/lib/core/card-text"; // H2-R2 ◂
import type { DetailLine } from "../payload-detail";
import type { ProposalOrigin } from "../key-room-pending";
import { isAiModule, MODULE_LABEL_TH } from "./access-rules";
import { FREE_PACK } from "./pack";
import { chatSendSignature } from "./chat-send";
import type { RoomCard, RoomFailed, RoomStatus } from "./rooms";
import type { RoomMemberRow } from "./members";
import type { InboxItem } from "./inbox";
import type { QuotaStatus } from "./quota";
import type { SecretaryIdentity } from "./identity";

/**
 * MCP มือถือ (20 ธ.ค.) ▸ ชื่อไทยของชนิดงาน + ระบบ (แอปใช้เมื่อไม่มีคำของตัวเอง — kind ใหม่ไม่ต้องรอออกแอป) · ไม่รู้จัก = ไม่ส่ง ◂
 */
export function kindLabelsOf(kind: string | null | undefined): { kindLabel?: string; moduleLabel?: string } {
  if (!kind) return {};
  const label = opKindLabelTh(kind);
  const mod = kindAccessOf(kind)?.module ?? "";
  const ml = isAiModule(mod) ? MODULE_LABEL_TH[mod] : null;
  return { ...(label ? { kindLabel: label } : {}), ...(ml ? { moduleLabel: ml } : {}) };
}

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

export function secretaryDto(identity: SecretaryIdentity, sample: string, saved: boolean) {
  return { name: identity.name, suffix: identity.suffix, tone: identity.tone, languages: identity.languages, sample, saved };
}

/** ชั้นรวมของหลาย kind (แผน) — ชั้นใดจริงในขั้นใดขั้นหนึ่ง = จริง */
export function classesOf(kinds: readonly string[], confirmKind?: ConfirmKind) {
  const out = { money: false, customerFacing: false, destructive: false, cancels: false };
  for (const k of kinds) {
    const c = classOfKind(k, confirmKind);
    out.money ||= c.money;
    out.customerFacing ||= c.customerFacing;
    out.destructive ||= c.destructive;
    out.cancels ||= c.cancels; // HRAPI-FINAL-FIX L2 ▸ แท็บ "ลบ/ยกเลิก" ของแอป (แอปรุ่นเก่าไม่อ่าน) ◂
  }
  return out;
}

/** ชั้นรวมของแผน + ประเภทของแผนที่อ่านจากค่าจริงของขั้น (`planConfirmKindField`): มีลบ/ยกเลิก = อยู่แท็บ "ลบ/ยกเลิก" */
export const planClassesOf = (kinds: readonly string[], f: PlanConfirmFields) => {
  const c = classesOf(kinds);
  return { ...c, cancels: c.cancels || f.confirmKind === "remove" };
};

/** การ์ดห้อง · `pendingProposals` = ข้อเสนอ+แผนที่รออนุมัติของห้อง (ตัวนับ — ผู้เรียกส่งมา) */
export function roomCardDto(r: RoomCard, pendingProposals = 0) {
  return {
    id: r.id,
    conversationId: r.conversationId,
    title: r.title,
    status: r.status,
    systems: r.systems,
    startedById: r.startedById,
    startedByName: r.startedByName,
    memberIds: r.memberIds,
    unread: r.unread,
    /** 17 พ.ย. ▸ งานล่าสุดล้มและยังไม่มีคำตอบ (แอปรุ่นเก่าไม่อ่าน · `status` คงค่าเดิม) */
    failed: r.failed,
    pendingProposals,
    updatedAt: r.updatedAt,
    closedAt: r.closedAt,
  };
}

export function memberDto(m: RoomMemberRow) {
  return { userId: m.userId, name: m.name, role: m.role, addedById: m.addedById, addedAt: m.addedAt, seeHistory: m.seeHistory };
}

/** ห้องเดียว — contextJson ส่งเฉพาะรหัสห้องลูกค้า/ผู้ติดต่อ (ids) */
export function roomDto(
  r: { id: string; conversationId: string; title: string; startedById: string; systems: string[]; contextJson: unknown; pageContext?: unknown; closedAt: Date | null; createdAt: Date; updatedAt: Date; status: RoomStatus; members: RoomMemberRow[] },
  viewer: { userId: string; role: string },
  failed: RoomFailed | null = null,
) {
  const c = obj(r.contextJson);
  const context =
    typeof c.chatConversationId === "string"
      ? { chatConversationId: c.chatConversationId, ...(typeof c.contactId === "string" ? { contactId: c.contactId } : {}) }
      : null;
  void viewer.role; // Lekaa FAB: ผู้ดูแลห้อง = ผู้เปิดห้องเท่านั้น (ไม่ใช่ OWNER ทุกห้องแล้ว)
  const manage = viewer.userId === r.startedById;
  return {
    id: r.id,
    conversationId: r.conversationId,
    title: r.title,
    status: r.status,
    systems: r.systems,
    startedById: r.startedById,
    context,
    members: r.members.map(memberDto),
    canManage: manage,
    /** Lekaa FAB ▸ ชวนคนเข้าห้องไม่ได้แล้ว (แอปซ่อนปุ่มเพิ่มคน) */
    canAddMembers: false,
    /** Lekaa FAB ▸ หน้าที่เปิดอยู่ตอนสั่ง (ป้าย · สถานะ · ข้อความที่อ้าง/ถาม) — null = ไม่มี */
    pageContext: pageContextDto(r.pageContext),
    /**
     * 17 พ.ย. ▸ งานล่าสุดของห้องล้ม (ยังไม่มีคำตอบหลังข้อความนั้น) — ข้อความไทยของ job (ไม่มีชื่อผู้ให้บริการ/รหัส) ·
     *   `reason` = ai_unavailable | gave_up | other (แอปแปล th/en เอง · other = แสดง `error` ไทยของเซิร์ฟเวอร์) ·
     *   `canRetry` = ผู้เปิดห้อง ∧ ห้องยังเปิด ∧ ยังขึ้นรุ่นได้ · null = ไม่ล้ม · `status` คงค่าเดิม (แอปรุ่นเก่าไม่อ่านช่องนี้) ◂
     */
    failed: failed && !r.closedAt ? { jobId: failed.jobId, messageId: failed.messageId, error: failed.error, reason: failed.reason, at: failed.at, canRetry: manage && failed.retryable } : null,
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
    closedAt: r.closedAt,
  };
}

/** ข้อความในห้อง — ไม่มีจำนวน token (ต้นทุน) · ข้อความระบบ (`authorUserId = "system"`) ติดธง `system` */
export function messageDto(m: Pick<AiMessage, "id" | "role" | "content" | "authorUserId" | "createdAt">) {
  return { id: m.id, role: m.role, content: m.content, authorUserId: m.authorUserId ?? null, system: m.authorUserId === "system", createdAt: m.createdAt };
}

/**
 * 14 พ.ย. ▸ ข้อความของห้องเลขาสำหรับแอป = `messageDto` + `attachments` (ชื่อ · ชนิด · ขนาด · `url` = เส้นแอปที่ตรวจสิทธิ์ห้อง —
 *   ไม่มี URL CDN เพราะไฟล์เป็นแบบส่วนตัว · แอปแนบ Bearer + x-tenant-id ตอนโหลดรูป) ◂
 */
export function roomMessageDto(m: Pick<AiMessage, "id" | "role" | "content" | "authorUserId" | "createdAt" | "attachments">, roomId: string) {
  const atts = attachmentsOf(m.attachments).map((a) => ({
    id: a.fileId,
    name: a.name,
    mimeType: a.mimeType,
    size: a.size,
    kind: a.kind,
    url: `/api/mobile/secretary/rooms/${encodeURIComponent(roomId)}/files/${encodeURIComponent(a.fileId)}`,
  }));
  return { ...messageDto(m), ...(atts.length ? { attachments: atts } : {}) };
}

/** ข้อเสนอรออนุมัติ — ไม่มี payload ดิบ · `input` เฉพาะ kind ของทะเบียน op (แก้ก่อนอนุมัติได้ · Q9) · ชั้นความเสี่ยงจาก `classOfKind` */
export function proposalDto(p: Pick<AiProposal, "id" | "kind" | "risk" | "summary" | "payload" | "createdAt" | "expiresAt">, why?: string, origin?: ProposalOrigin | null) {
  const payload = obj(p.payload);
  // HRAPI-24-FIX (F9) ▸ kind งานบุคคล: ไม่ส่ง input ดิบ (เหตุผล/หมายเหตุที่การ์ดซ่อนไว้) และแก้ก่อนอนุมัติไม่ได้ (editProposal ไม่รู้จัก hr.*) — การ์ดบอกครบทุกช่องอยู่แล้ว ◂
  const input = typeof payload.opId === "string" && payload.opId && !p.kind.startsWith("hr.") ? obj(payload.input) : null;
  const k = classOfKind(p.kind, confirmKindOf(p.kind, p.payload));
  return {
    id: p.id,
    type: "proposal" as const,
    kind: p.kind,
    ...kindLabelsOf(p.kind),
    risk: p.risk === "DESTRUCTIVE" ? "DESTRUCTIVE" : "NORMAL",
    /** ประเภทของการยืนยันสองชั้น (remove | important | send) — แอปเลือกข้อความจากช่องนี้ · แอปรุ่นเก่าไม่อ่าน */
    ...confirmKindField(p),
    summary: p.summary,
    /** MCP มือถือ ▸ ที่มา (ห้องของคีย์ API ฯลฯ) · ไม่ส่ง = งานจากคนในร้าน ◂ */
    ...(origin ? { origin } : {}),
    class: { destructive: k.destructive, money: k.money, customerFacing: k.customerFacing, piiExport: k.piiExport },
    /** สัญญาจอ A3/A4 (ผู้คุม S2.4) — ชั้นที่การ์ดแสดงป้าย */
    classes: { money: k.money, customerFacing: k.customerFacing, destructive: k.destructive, cancels: k.cancels },
    /** chat.send: บรรทัดลงชื่อที่ระบบต่อท้ายตอนส่งจริง (R-S1.12c) — การ์ดแสดงให้ผู้อนุมัติเห็นทั้งฉบับ */
    ...(p.kind === "chat.send" && chatSendSignature() ? { signature: chatSendSignature() } : {}), // H1-R1 ▸ สวิตช์ปิด = ไม่มีบรรทัดลงชื่อ ไม่ส่งช่องนี้ ◂
    /** เหตุผลไทยว่าทำไมต้องอนุมัติ (`whyApproval` + กฎของร้าน — ข้อความเดียวกับกล่องรวม) · ไม่ส่ง = ไม่มี */
    ...(why ? { why } : {}),
    /** แก้ก่อนอนุมัติได้ = kind ของทะเบียน op เท่านั้น (Q9) · chat.send / kind เขียนมือ = false */
    editable: input !== null,
    ...(input !== null ? { input } : {}),
    edited: !!payload._edited,
    createdAt: p.createdAt,
    expiresAt: p.expiresAt,
  };
}

/**
 * แผนหลายขั้นรออนุมัติ — H2-R2 (M6): `summary` ของขั้นเป็นข้อความที่ AI เขียน ⇒ ส่งชื่องานจากเซิร์ฟเวอร์ (`kindLabel`) + ย้อนกลับไม่ได้ (`destructive`) ทุกคน ·
 *   ค่าจริงจาก payload (`details`) เฉพาะเมื่อผู้เรียกส่งมา (= ผู้ดูอนุมัติได้) · ช่องใหม่ล้วน แอปรุ่นเดิมอ่าน kind + summary เหมือนเดิม
 */
export function planDto(p: Pick<AiPlan, "id" | "title" | "hasDestructive" | "stepsJson" | "createdAt" | "expiresAt">, details?: readonly (readonly DetailLine[])[]) {
  const steps = (Array.isArray(p.stepsJson) ? p.stepsJson : [])
    .map((s, n) => ({ ...obj(s), n }) as Record<string, unknown> & { n: number })
    .filter((s) => typeof s.kind === "string" && typeof s.summary === "string")
    .map((s) => ({ kind: s.kind as string, summary: cardText(s.summary), kindLabel: opKindLabelTh(s.kind as string) ?? "งานที่ระบบไม่รู้จัก", destructive: DESTRUCTIVE_KINDS.has(s.kind as string), ...confirmKindField({ kind: s.kind as string, risk: DESTRUCTIVE_KINDS.has(s.kind as string) ? "DESTRUCTIVE" : null, payload: s.payload }), ...(details?.[s.n] ? { details: details[s.n] } : {}) }));
  return { id: p.id, type: "plan" as const, title: p.title, hasDestructive: p.hasDestructive, ...planConfirmKindField(p.stepsJson), steps, createdAt: p.createdAt, expiresAt: p.expiresAt };
}

export type PlanStepStatus = "PENDING" | "RUNNING" | "DONE" | "FAILED" | "SKIPPED";
/**
 * แผนสำหรับการ์ดขั้น (A3) — สถานะขั้นจาก stepsJson (PENDING/DONE/FAILED ที่ executePlan เขียน) +
 *   แผน RUNNING: ขั้น PENDING แรก = RUNNING · ขั้น PENDING หลังขั้นที่ FAILED = SKIPPED (executePlan หยุดที่ขั้นล้ม)
 */
export function planCardDto(p: Pick<AiPlan, "id" | "title" | "status" | "stepsJson" | "hasDestructive" | "createdAt">) {
  let failed = false;
  let runningSet = false;
  const steps = (Array.isArray(p.stepsJson) ? p.stepsJson : [])
    .map((x) => obj(x))
    .filter((x) => typeof x.kind === "string" && typeof x.summary === "string")
    .map((x) => {
      const raw = x.status === "DONE" || x.status === "FAILED" ? (x.status as PlanStepStatus) : "PENDING";
      let status: PlanStepStatus = raw;
      if (raw === "FAILED") failed = true;
      else if (raw === "PENDING" && failed) status = "SKIPPED";
      else if (raw === "PENDING" && p.status === "RUNNING" && !runningSet) {
        status = "RUNNING";
        runningSet = true;
      }
      return { kind: x.kind as string, summary: x.summary as string, status };
    });
  return { id: p.id, title: p.title, status: p.status, hasDestructive: p.hasDestructive, createdAt: p.createdAt, steps };
}

/** บันทึกการกระทำ (B5) — ไม่มี payload (ids ภายใน) · `canUndo` = ยังอยู่ในกรอบ 24 ชม. และยังไม่ย้อน (สิทธิ์จริงตรวจตอนกด) */
export function logDto(l: AiActionLog, now: Date, link: string | null = null) {
  return {
    id: l.id,
    kind: l.kind,
    module: l.module,
    summary: l.summary,
    roomId: l.roomId,
    proposalId: l.proposalId,
    userId: l.userId,
    approverId: l.approverId,
    entity: l.entityType && l.entityId ? { type: l.entityType, id: l.entityId } : null,
    /** ทางเปิดของจริงในแอป (WebView `?open=` · พาธใต้ /app) — ไม่รู้ = null */
    link,
    undoableUntil: l.undoableUntil,
    undoneAt: l.undoneAt,
    canUndo: !l.undoneAt && !!l.undoableUntil && l.undoableUntil.getTime() >= now.getTime(),
    createdAt: l.createdAt,
  };
}

export function taskDto(t: AiScheduledTask, viewerId: string, describe: string) {
  return {
    id: t.id,
    instruction: t.instruction,
    hourBkk: t.hourBkk,
    frequency: t.frequency ?? "DAILY",
    days: t.days,
    channels: t.channels,
    describe,
    active: t.active,
    ownerUserId: t.ownerUserId,
    mine: t.ownerUserId === viewerId,
    lastRunDay: t.lastRunDay,
    createdAt: t.createdAt,
    updatedAt: t.updatedAt,
  };
}

export function lessonDto(l: AiLesson) {
  return { id: l.id, kind: l.kind, pattern: l.pattern, example: l.example, status: l.status, occurrences: l.occurrences, sourceRoomId: l.sourceRoomId, sourceUserId: l.sourceUserId, createdAt: l.createdAt, updatedAt: l.updatedAt };
}

export function inboxItemDto(i: InboxItem) {
  return {
    tenantId: i.tenantId,
    tenantName: i.tenantName,
    type: i.type,
    id: i.id,
    roomId: i.roomId,
    conversationId: i.conversationId,
    summary: i.summary,
    /** MCP มือถือ (20 ธ.ค.) ▸ summary ถูกตัดไหม + ความยาวเต็ม ◂ */
    summaryTruncated: i.summaryTruncated,
    summaryLength: i.summaryLength,
    /** แอปเปิดใบเต็มก่อนอนุมัติ · ประตู approve ขอ seenFull ด้วยกติกาเดียวกัน (แผน = เสมอ · ข้อเสนอ = หลายบรรทัด/ยาว · full-view.ts) ◂ */
    requiresFullView: i.requiresFullView,
    ...(i.origin ? { origin: i.origin } : {}),
    ...(i.kind ? { kind: i.kind, ...kindLabelsOf(i.kind) } : {}),
    ...(i.kinds ? { kinds: i.kinds } : {}),
    classes: i.kind ? classesOf([i.kind], i.confirmKind) : planClassesOf(i.kinds ?? [], i),
    ...(i.risk ? { risk: i.risk } : {}),
    ...(i.confirmKind ? { confirmKind: i.confirmKind } : {}),
    ...(i.alsoSends ? { alsoSends: true } : {}),
    canApprove: i.canApprove,
    canOpenRoom: i.canOpenRoom, // Lekaa FAB: false = ผู้อนุมัติไม่ได้อ่านห้อง (แอปไม่เปิดห้อง)
    ...(i.why ? { why: i.why } : {}),
    createdAt: i.createdAt,
    expiresAt: i.expiresAt,
  };
}

/**
 * โควตา (R-S1.13i wire shape) — อ่านอย่างเดียว · ตัวเลขผู้ใช้ = งาน/%/วันรีเซ็ต · `credit` ไม่มียอดเงิน (บอกแค่ว่าใช้ต่อได้ไหมเมื่องานหมด)
 *   `assist` = ต้นทุนผู้ช่วยแบบเดิมของวันนี้เทียบเพดานแพ็กฟรี (หน่วยไมโคร — แอปแสดงเป็น % เท่านั้น · ตามมติ R-S1.13i)
 */
export function quotaDto(q: QuotaStatus) {
  return {
    jobs: { used: q.jobsUsed, limit: q.jobsLimit, left: q.jobsLeft, pct: q.pct, level: q.level, text: q.text, resetAt: q.resetAt, month: q.month },
    assist: { usedMicro: q.assist.usedMicro, capMicro: q.assist.capMicro, pct: q.assist.capMicro > 0 ? Math.min(100, Math.round((q.assist.usedMicro / q.assist.capMicro) * 100)) : 0 },
    credit: { blocked: q.blocked },
    pack: { enabled: FREE_PACK.enabled, jobsPerMonth: FREE_PACK.jobsPerMonth, scheduledMax: FREE_PACK.scheduledMax, approversMax: FREE_PACK.approversMax },
  };
}

type Att = { name?: unknown; url?: unknown; kind?: unknown };
/** ไฟล์แนบของเรื่องช่วยเหลือ — รูปที่เก็บเป็น data URL ยาวมาก ⇒ ส่งได้ (เป็นของผู้แจ้งเอง) แต่ตัดเฉพาะฟิลด์ที่รู้จัก */
export function attachmentsDto(v: unknown): { name: string; url: string; kind: string }[] {
  return (Array.isArray(v) ? (v as Att[]) : [])
    .filter((a) => a && typeof a.url === "string")
    .map((a) => ({ name: typeof a.name === "string" ? a.name : "ไฟล์แนบ", url: a.url as string, kind: a.kind === "image" ? "image" : "file" }));
}
