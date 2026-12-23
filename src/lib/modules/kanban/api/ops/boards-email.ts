// ops/boards-email.ts — "อีเมลเข้าบอร์ด" (K3.9 · เปิดผ่าน REST ใน K2b)
//
// 🔴 ที่อยู่นี้ = สิทธิ์เขียนที่ส่งต่อกันได้ (ใครรู้ก็ส่งการ์ดเข้าบอร์ดได้) ⇒ ด่านเท่าปุ่มเว็บ: `kanban.board.member.manage` + ADMIN ของบอร์ด
//    (ตรวจใน `boards-email.ts` เอง) และต้องไม่ไปโผล่ที่อื่น:
//      `replaySecrets` — ไม่เก็บลงตารางกันซ้ำ และคำตอบซ้ำได้ null (อ่านใหม่ด้วย GET ได้เสมอ)
//      AuditLog/ประวัติบอร์ด — จดแค่ว่าเปิด/หมุน ไม่จดที่อยู่
import { z } from "zod";
import { ensureEmailKey, getBoardEmailKey, rotateEmailKey } from "../../boards-email";
import { kanbanActorOf, kanbanCtxOf } from "../actor";
import { defineKanbanOp, type ApiOp } from "../op";

const ACTION = "kanban.board.member.manage";
const SECRETS = ["key", "address"] as const;
const boardTarget = ({ params }: { params: Record<string, string> }) => ({ targetType: "KanbanBoard", targetId: params.id! });

const boardsEmailGet = defineKanbanOp({
  id: "boards.email.get",
  method: "GET",
  path: "/boards/{id}/email",
  kind: "read",
  action: ACTION,
  summary: "The secret e-mail address of a board: mail sent to it becomes a card. enabled is false and address is null while nobody has turned it on. Treat the address as a password. Requires the ADMIN role on the board.",
  label: "ดูที่อยู่อีเมลของบอร์ด",
  test: "NK2B-7.S1",
  async handler({ actor, params }) {
    const r = await getBoardEmailKey(kanbanCtxOf(actor), kanbanActorOf(actor), params.id!);
    return { boardId: params.id!, enabled: r !== null, key: r?.key ?? null, address: r?.address ?? null };
  },
});

const boardsEmailEnable = defineKanbanOp({
  id: "boards.email.enable",
  method: "POST",
  path: "/boards/{id}/email",
  kind: "write",
  action: ACTION,
  summary: "Give a board its secret e-mail address, or return the one it already has. Mail only becomes cards while the cardFromEmail switch in PATCH /settings/integrations is on. Requires the ADMIN role on the board.",
  label: "เปิดที่อยู่อีเมลของบอร์ด",
  test: "NK2B-7.S1",
  replaySecrets: SECRETS,
  auditTarget: boardTarget,
  async handler({ actor, params }) {
    const r = await ensureEmailKey(kanbanCtxOf(actor), kanbanActorOf(actor), params.id!);
    return { boardId: params.id!, enabled: true, key: r.key, address: r.address };
  },
});

const boardsEmailRotate = defineKanbanOp({
  id: "boards.email.rotate",
  method: "POST",
  path: "/boards/{id}/email/rotate",
  // ที่อยู่เดิมตายทันทีและกู้คืนไม่ได้ (ทุกที่ที่แปะไว้ต้องแก้ตาม) ⇒ danger
  kind: "danger",
  action: ACTION,
  summary: "Replace the secret e-mail address of a board. The old address stops working at once and cannot be brought back. Requires the ADMIN role on the board.",
  label: "สร้างที่อยู่อีเมลของบอร์ดใหม่",
  input: z.object({ reason: z.string().min(5).describe("Why the address is being replaced. Stored in the audit log.") }).strict(),
  test: "NK2B-7.S5",
  replaySecrets: SECRETS,
  auditTarget: boardTarget,
  async handler({ actor, params }) {
    const r = await rotateEmailKey(kanbanCtxOf(actor), kanbanActorOf(actor), params.id!);
    return { boardId: params.id!, enabled: true, key: r.key, address: r.address };
  },
});

export const BOARDS_EMAIL_OPS: ApiOp[] = [boardsEmailGet, boardsEmailEnable, boardsEmailRotate];
