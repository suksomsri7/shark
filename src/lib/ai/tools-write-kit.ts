// tools-write-kit.ts — ตัวช่วยร่วมของเครื่องมือ "เสนอ" ชุด B (MCP batch B · 16 ธ.ค.)
//
// เครื่องมือชุด B ไม่เขียนอะไรเอง: ตรวจว่าแถวเป้าหมายอยู่ในร้านและผู้เสนอมองเห็น (ตัวตัดสินเดียวกับเครื่องมืออ่านชุด A) →
//   สร้างสรุปภาษาไทยจากค่าในฐาน → `createProposal` (กันซ้ำด้วย tool-call-key อัตโนมัติ — ตัวเดียวกับ `propose` ของ tools.ts) →
//   คนที่มีสิทธิ์กดยืนยัน → proposals-batch-b.ts ตรวจซ้ำด้วยสิทธิ์ของคนกดแล้วเรียก service ของปุ่มเว็บ
// ด่านคีย์ของผู้เสนอ (= คีย์ของคนกดของ kind) อยู่ที่ tool-access.ts (toolVerdict) ก่อนถึงไฟล์นี้แล้ว — ที่นี่ตรวจ "รายสาขา/รายแถว"

import type { MembershipCtx } from "@/lib/core/rbac";
import { actorProblem, aiActorMembership } from "./actor";
import type { BatchBKind } from "./kind-tables";
import { summaryHead } from "./summary-head";
import type { AiTool, ToolCtx } from "./tools";
import { asArgs, json } from "./tools-read-kit";

/** สร้างข้อเสนอ (PENDING) — คืน JSON มาตรฐานแบบ `propose` ของ tools.ts (โมเดลได้หัวสั้น · สรุปเต็มอยู่ที่ข้อเสนอ) */
export async function proposeB(ctx: ToolCtx, kind: BatchBKind, summary: string, payload: Record<string, unknown>): Promise<string> {
  if (!ctx.conversationId) return json({ error: "ต้องอยู่ในบทสนทนาก่อนจึงจะเสนอการกระทำได้" });
  const { createProposal } = await import("./proposals");
  const p = await createProposal({ tenantId: ctx.tenantId }, { conversationId: ctx.conversationId, kind, summary, payload });
  return json({ proposalId: p.id, summary: summaryHead(summary), waiting: "user_confirm" });
}

/** เครื่องมือเสนอ (action) — ด่าน actor ซ้ำแบบ readTool */
export function writeTool(def: AiTool["def"], exec: (ctx: ToolCtx, a: Record<string, unknown>) => Promise<string>): AiTool {
  return {
    action: true,
    def,
    async execute(ctx: ToolCtx, args: unknown): Promise<string> {
      const bad = actorProblem(ctx);
      if (bad) return json({ error: bad });
      return exec(ctx, asArgs(args));
    },
  };
}

/** membership ของผู้เสนอ — null = คีย์ API กลาง (ระดับร้าน: ไม่จำกัดสาขา แบบเครื่องมืออ่าน) */
export const proposerMembership = (ctx: ToolCtx): MembershipCtx | null => (ctx.actor.kind === "apiKey" ? null : aiActorMembership(ctx.actor));

/** ผู้เสนอผ่านด่านรายสาขาของปุ่มนี้ไหม — คีย์ API กลาง = ผ่าน (ด่านคีย์กลางอยู่ที่ toolVerdict แล้ว) */
export function proposerPasses(ctx: ToolCtx, check: (m: MembershipCtx) => boolean): boolean {
  if (ctx.actor.kind === "apiKey") return true;
  const m = aiActorMembership(ctx.actor);
  return !!m && check(m);
}

export const NOT_ALLOWED = json({ error: "คุณไม่มีสิทธิ์ทำรายการนี้ที่สาขานี้ — ให้ผู้มีสิทธิ์เป็นผู้สั่ง" });

/** ข้อความรอยืนยันมาตรฐานท้ายคำอธิบายเครื่องมือ */
export const PROPOSAL_NOTE = "Nothing changes until a person with permission confirms the proposal.";
