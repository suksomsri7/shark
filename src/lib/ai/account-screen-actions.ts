"use server";

// account-screen-actions.ts — ACC T7.3/T7.4 ปุ่ม "ให้เลขาแก้" / "เตรียมชุดปิดเดือน" บนจอบัญชี
//   สร้างข้อเสนอผ่านชั้นเครื่องมือของเลขาตัวเดียวกับแชท (runTool → รั้ว T7.6 ทุกข้อ: สิทธิ์ผู้ถาม · วงเงิน · สองชั้น · ตัด acknowledge)
//   ในบทสนทนาของผู้ใช้ (หัวข้อคงที่ต่อเรื่อง) แล้วให้จอเปิดแผงผู้ช่วยดูการ์ด — ไม่มีอะไรลงบัญชีจนกว่าคนกดยืนยัน

import { requireTenant } from "@/lib/core/context";
import { ownAiEnabled, OWN_AI_OFF_TH } from "@/lib/core/own-ai"; // H2 ◂
import { tenantDb } from "@/lib/core/db";
import { assertCan } from "@/lib/core/rbac";
import { aiMemberActor } from "./actor";
import { newConversationId } from "./conversation-owner";
import { runTool } from "./tools";
import { listBatchProposals } from "./proposals";
import { fenceOf } from "./account-fence";

export type ScreenProposeResult = { ok: boolean; note: string; batchId?: string; count?: number };

/** บทสนทนาของผู้ใช้ตามหัวข้อ (มีแล้วใช้ต่อ · ไม่มี = สร้าง) — ขยับเวลาให้เป็นบทล่าสุด (แผงผู้ช่วยเปิดบทล่าสุด) */
async function conversationFor(tenantId: string, actor: ReturnType<typeof aiMemberActor>, title: string): Promise<string> {
  const db = tenantDb({ tenantId });
  const prefix = newConversationId({ tenantId, actor }).slice(0, -24);
  const found = await db.aiConversation.findFirst({ where: { title, deletedAt: null, id: { startsWith: prefix } }, orderBy: { updatedAt: "desc" }, select: { id: true } });
  if (found) {
    await db.aiConversation.update({ where: { id: found.id }, data: { title } });
    return found.id;
  }
  const row = await db.aiConversation.create({ data: { id: newConversationId({ tenantId, actor }), tenantId, title } });
  return row.id;
}

async function propose(systemId: string, tool: string, args: Record<string, unknown>, title: string): Promise<ScreenProposeResult> {
  const auth = await requireTenant();
  if (!ownAiEnabled()) return { ok: false, note: OWN_AI_OFF_TH }; // H2 ▸ ปุ่ม "ให้เลขาทำ" ไม่มีบนจอแล้ว — ยิงตรงก็ไม่สร้างข้อเสนอ ◂
  assertCan({ role: auth.active.role, unitAccess: auth.active.unitAccess as string[], permissions: auth.active.permissions as Record<string, unknown> }, { module: "ai", action: "ai.chat.send" });
  const tenantId = auth.active.tenantId;
  const sys = await tenantDb({ tenantId }).appSystem.findFirst({ where: { id: systemId, type: "ACCOUNT" }, select: { id: true } });
  if (!sys) return { ok: false, note: "ไม่พบสมุดบัญชีนี้" };
  const actor = aiMemberActor(tenantId, auth.user.id, auth.active);
  const conversationId = await conversationFor(tenantId, actor, title);
  const raw = await runTool({ tenantId, actor, conversationId, systemId }, tool, args);
  let out: Record<string, unknown> = {};
  try {
    out = JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return { ok: false, note: "เลขาเตรียมข้อเสนอไม่สำเร็จ" };
  }
  if (typeof out.error === "string") return { ok: false, note: out.error };
  const list = Array.isArray(out.proposals) ? (out.proposals as { proposalId?: string; error?: string }[]) : [];
  const made = list.filter((p) => p.proposalId).length;
  if (made === 0) return { ok: false, note: typeof out.noteTh === "string" ? out.noteTh : list.find((p) => p.error)?.error ?? "ไม่มีรายการที่ต้องให้เลขาทำ" };
  const failed = list.filter((p) => p.error).length;
  return { ok: true, note: `เลขาเตรียมข้อเสนอ ${made} รายการ${failed ? ` (เสนอไม่ได้ ${failed})` : ""} — ตรวจและกดยืนยันที่แผงผู้ช่วย`, batchId: typeof out.batchId === "string" ? out.batchId : undefined, count: made };
}

/** "ให้เลขาแก้" ข้อค้นพบหนึ่งรายการของการตรวจสมุด */
export async function proposeAuditFixAction(systemId: string, check: string, key: string): Promise<ScreenProposeResult> {
  return propose(systemId, "account_audit_propose_fix", { check, key }, "ตรวจสมุดบัญชี — แก้ข้อค้นพบ");
}

/** "เตรียมชุดปิดเดือน" — ชุดข้อเสนอตามลำดับขั้น (ปิดงวดท้ายสุด) */
export async function prepareMonthCloseAction(systemId: string, period: string): Promise<ScreenProposeResult> {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(period)) return { ok: false, note: "งวดไม่ถูกต้อง" };
  return propose(systemId, "account_month_close_prepare", { period }, `ปิดเดือน ${period}`);
}

export type BatchItemView = { id: string; index: number; summary: string; status: string; risk: "NORMAL" | "DESTRUCTIVE"; resultNote: string | null; irreversible: { titleTh: string; cannotUndoTh: string } | null };

/** รายการในชุดข้อเสนอ (จอปิดเดือนแสดงทีละใบ) — เฉพาะชุดในบทสนทนาที่ผู้ใช้เห็น */
export async function listBatchAction(batchId: string): Promise<BatchItemView[]> {
  const auth = await requireTenant();
  const tenantId = auth.active.tenantId;
  const actor = aiMemberActor(tenantId, auth.user.id, auth.active);
  const prefix = newConversationId({ tenantId, actor }).slice(0, -24);
  const rows = await listBatchProposals(tenantId, String(batchId ?? ""));
  return rows
    .filter((r) => r.conversationId.startsWith(prefix))
    .map((r) => {
      const f = fenceOf(r.payload);
      return { id: r.id, index: f?.batch?.index ?? 0, summary: r.summary, status: r.status, risk: r.risk === "DESTRUCTIVE" ? "DESTRUCTIVE" : "NORMAL", resultNote: r.resultNote, irreversible: f?.irreversible ? { titleTh: f.irreversible.titleTh, cannotUndoTh: f.irreversible.cannotUndoTh } : null };
    });
}

// ── ACC T7.5 ▸ งานประจำวันจากการ์ดหน้าหลักบัญชี (ข้อเสนอผ่านชั้นเครื่องมือเดียวกับแชท) ◂

/** "ให้เลขาร่างรายจ่ายจากบิลในกล่องขาเข้า" — บิลที่อ่านแล้ว → ข้อเสนอบันทึกค่าใช้จ่ายทีละใบ (บิลซ้ำ/ขาดข้อมูลไม่เสนอ) */
export async function proposeInboxDraftsAction(systemId: string): Promise<ScreenProposeResult> {
  return propose(systemId, "account_inbox_draft_expenses", {}, "กล่องขาเข้า — ร่างรายจ่ายจากบิล");
}

/** "ให้เลขาตามหนี้" — ลูกหนี้เกินกำหนดที่มีอีเมล → ข้อเสนอส่งเตือนทีละใบ (ตัดหนี้สูญ/โต้แย้ง/มีมัดจำรอหัก ไม่เสนอ) */
export async function proposeCollectionsAction(systemId: string): Promise<ScreenProposeResult> {
  return propose(systemId, "account_collections_followup", {}, "ตามหนี้ลูกค้า");
}
