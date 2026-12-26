// at-once-tools.ts — `leka_actions` / `leka_undo`: AI ดูและย้อนงานที่ **การเชื่อมของตัวเอง** ทำทันทีไป (native B2e)
//
// เครื่องมือระดับ MCP แบบเดียวกับเครื่องมือแจ้งทีม (feedback.ts) — ไม่อยู่ในทะเบียนของแชทเรา · คีย์ API ไม่มี
// เห็นเฉพาะการเชื่อมที่ทำทันทีได้ตอนนี้หรือเคยทำ (การเชื่อมอื่นได้รายการเครื่องมือเดิมทุกไบต์)
// 🔴 `leka_undo` ปิดไว้ก่อน (B2-R4 · รอเจ้าของตัดสิน): ไม่ประกาศและเรียกไม่ได้จนตั้ง env `LEKHA_MCP_AGENT_UNDO=1` — โค้ดและด่านอยู่ครบ
// 🔴 คำตอบไม่มีชื่องาน ชื่อบอร์ด หรือชื่อคน (การ์ดอาจมีข้อมูลที่แอปนี้ไม่ได้รับอนุญาตให้เห็น)
import { prisma } from "@/lib/core/db";
import { agentUndoGate, agentUndoOn } from "@/lib/ai/immediate";
import { AT_ONCE_STATES, UNDO_MAX, listAtOnce, undoAtOnce, type AtOnceState } from "@/lib/ai/immediate-log";
import type { OAuthPrincipal } from "@/lib/oauth/grants";
import { ownAiEnabled } from "@/lib/core/own-ai"; // Q5 (รวม B2) ▸ คำตามสวิตช์ ◂
import type { McpToolDef } from "./protocol";
import { INTENT_PROPERTY } from "./tools";

const AT_ONCE_TOOLS: McpToolDef[] = [
  {
    name: "leka_actions",
    title: "What this connection did at once",
    description:
      "List what this connection did in the shop without waiting for a person (newest first): the action id, what kind of change, when, its state (done, undone, unknown result, still working) and whether a person in the shop can still undo it. Proposals that wait for a person are not listed.",
    inputSchema: {
      type: "object",
      properties: {
        state: { type: "string", enum: [...AT_ONCE_STATES], description: "Only actions in this state." },
        take: { type: "integer", minimum: 1, maximum: 50, description: "How many to return. Default 20." },
        cursor: { type: "string", maxLength: 60, description: "nextCursor of the previous page." },
        intent: { ...INTENT_PROPERTY },
      },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
  {
    name: "leka_undo",
    title: "Undo what this connection did at once",
    description:
      "Undo changes this same connection did at once, within 24 hours, by their action ids (from leka_actions or the `actionId` of the answer). Several ids are undone newest first and each gets its own result. Notifications, webhooks and automation effects that already happened are not taken back; say so. When a change can no longer be undone here, tell the user to look at the record in the Leka app.",
    inputSchema: {
      type: "object",
      properties: {
        ids: { type: "array", items: { type: "string", minLength: 1, maxLength: 60 }, minItems: 1, maxItems: UNDO_MAX, description: "Action ids to undo." },
        intent: { ...INTENT_PROPERTY },
      },
      required: ["ids"],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
];
/** เครื่องมือที่ประกาศและเรียกได้ตอนนี้ */
export const atOnceTools = (): McpToolDef[] => (agentUndoOn() ? AT_ONCE_TOOLS : AT_ONCE_TOOLS.filter((t) => t.annotations.readOnlyHint));

/** การเชื่อมนี้เคยทำทันทีไหม · 🔴 ถามไม่ได้ (คอลัมน์ยังไม่มี/ฐานล้ม) = ไม่ — รายการเครื่องมือของทุกร้านต้องไม่พังเพราะข้อนี้ (B2-R4 N1) */
export async function didAtOnce(p: Pick<OAuthPrincipal, "tenantId" | "grantId">): Promise<boolean> {
  try {
    return (await prisma.aiProposal.findFirst({ where: { tenantId: p.tenantId, autoGrantId: p.grantId }, select: { id: true } })) !== null;
  } catch {
    return false;
  }
}

export type AtOnceOut = { ok: true; write: boolean; text: string; data: Record<string, unknown> } | { ok: false; write: boolean; code: string; message: string };

export async function runAtOnceTool(p: OAuthPrincipal, name: string, args: Record<string, unknown>): Promise<AtOnceOut> {
  const v = { tenantId: p.tenantId, userId: p.userId, grantId: p.grantId };
  const write = name === "leka_undo";
  const bad = (message: string): AtOnceOut => ({ ok: false, write, code: "invalid_arguments", message });
  const known = write ? ["ids"] : ["state", "take", "cursor"];
  const odd = Object.keys(args).filter((k) => !known.includes(k));
  if (odd.length) return bad(`ไม่รู้จักช่อง ${odd.slice(0, 5).join(", ")}`);
  if (write && !p.propose) return { ok: false, write, code: "insufficient_scope", message: `การเชื่อมหรือปลายทางนี้เป็นแบบอ่านอย่างเดียว — ให้คนกดย้อนใน${ownAiEnabled() ? "แอปเลขา" : "แอป"} (Read-only connection.)` };
  if (write) {
    const ids = args.ids;
    if (!Array.isArray(ids) || ids.length === 0 || ids.length > UNDO_MAX || !ids.every((x) => typeof x === "string" && x.length > 0 && x.length <= 60)) return bad(`ids ต้องเป็นรายการรหัส 1–${UNDO_MAX} รายการ`);
    const r = await undoAtOnce(v, ids as string[], { byAgent: agentUndoGate(p) });
    return { ok: true, write, text: `ย้อนสำเร็จ ${r.undone} จาก ${r.items.length} รายการ · ${r.warning} (Undone ${r.undone} of ${r.items.length}. Notifications, webhooks and automation effects are not taken back.)`, data: { ...r } };
  }
  const { state, take, cursor } = args;
  if (state !== undefined && !(AT_ONCE_STATES as readonly unknown[]).includes(state)) return bad(`state ต้องเป็น ${AT_ONCE_STATES.join(" / ")}`);
  if (take !== undefined && (!Number.isInteger(take) || (take as number) < 1 || (take as number) > 50)) return bad("take ต้องเป็นจำนวนเต็ม 1–50");
  if (cursor !== undefined && typeof cursor !== "string") return bad("cursor ต้องเป็นข้อความ");
  const r = await listAtOnce(v, { take: (take as number | undefined) ?? 20, ...(state ? { state: state as AtOnceState } : {}), ...(cursor ? { cursor } : {}) });
  const items = r.items.map((i) => ({ id: i.id, at: i.at, action: i.kind, state: i.state, ...(i.entity ? { entity: i.entity } : {}), undoable: i.undoable, ...(i.undoUntil ? { undoUntil: i.undoUntil } : {}) }));
  return { ok: true, write, text: `${items.length} รายการที่การเชื่อมนี้ทำทันที (actions this connection did at once)`, data: { items, nextCursor: r.nextCursor } };
}
