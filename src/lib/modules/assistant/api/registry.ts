// registry.ts — คำสั่งตั้งค่าผู้ช่วย "ให้ AI ทำทันที" ที่จอแอปเรียก (native B2c)
//
// ทางเข้าเดียว = ประตูแอป `/api/mobile/v1/assistant/*` (B2f · `api/app-access.ts`) · เครื่องมือให้ AI เสนอเปิด = B2g · 🔴 **ไม่มีทาง REST ของคีย์ API ตลอดไป**
// 🔴 ตั้งค่าได้เฉพาะคนที่กดเองในแอป — คีย์ API ผู้ช่วย และคนที่กดยืนยันข้อเสนอถูกปฏิเสธ (B2g เป็นคนเปิดทางหลังพร้อมข้อความที่ระบบเขียนเอง)
//    สิทธิ์จริง (เจ้าของร้าน / เจ้าของการเชื่อม) ตรวจจากฐานในบริการทุกครั้ง

import { z } from "zod";
import type { ApiActor } from "@/lib/api/actor";
import { defineOp, type ApiOp } from "@/lib/api/op";
import { ApiError, nothingWritten } from "@/lib/api/respond";
import { withRisk } from "@/lib/api/risk";
import { ASSISTANT_RISK } from "./risk-tiers";

/** สมาชิกที่ใช้ผู้ช่วยได้ (คีย์เดียวกับแผงผู้ช่วย) */
const ACTION = "ai.chat.send";
const TEST = "SW-7.3";
const enabled = z
  .object({
    enabled: z.boolean().describe("true turns immediate actions on, false turns them off."),
    commands: z.array(z.string().min(1).max(80)).max(200).optional().describe("Required when turning on: the ids of every command the person was shown (`commands` of the matching GET). A list that is not the current one answers 409 and changes nothing."),
  })
  .strict();

function personInApp(actor: ApiActor): string {
  if (actor.kind === "user" && actor.via === "app" && actor.userId && !actor.keyId) return actor.userId;
  throw nothingWritten(new ApiError(403, "human_confirmation_required", "ต้องกดเองในแอป — คีย์ API และผู้ช่วยตั้งค่านี้ไม่ได้", "Only a person using the app can do this."));
}

const immediateGet = defineOp({
  id: "immediate.get",
  module: "assistant",
  method: "GET",
  path: "/immediate",
  kind: "read",
  action: ACTION,
  summary: "Which systems of this shop let connected AI apps act at once, who turned it on, and which commands it covers. `paused` = the platform has stopped immediate actions everywhere for now.",
  label: "ดูการตั้งค่าให้ AI ทำทันที",
  test: TEST,
  async handler({ actor }) {
    personInApp(actor);
    const { immediateView } = await import("@/lib/ai/secretary/immediate");
    return { items: await immediateView(actor.tenantId), canChange: actor.membership.role === "OWNER", paused: process.env.LEKHA_MCP_IMMEDIATE !== "1" };
  },
});

const immediateSet = defineOp({
  id: "immediate.set",
  module: "assistant",
  method: "PUT",
  path: "/immediate/{module}",
  kind: "write",
  action: ACTION,
  auditAction: "assistant.api.immediate.set",
  summary: "Turn immediate actions on or off for one system. Shop owner only.",
  label: "เปิด/ปิดให้ AI ทำทันทีในระบบนี้",
  input: enabled,
  test: TEST,
  async handler({ actor, params, input }) {
    const userId = personInApp(actor);
    const { setImmediate } = await import("@/lib/ai/secretary/immediate");
    return setImmediate(actor.tenantId, userId, params.module ?? "", input.enabled, input.commands);
  },
});

const connectionsList = defineOp({
  id: "connections.list",
  module: "assistant",
  method: "GET",
  path: "/connections",
  kind: "read",
  action: ACTION,
  summary: "AI apps connected to this shop: your own, or everyone's for the shop owner, with the name (ours when recognised), host, who connected it and its switch. `shopOn` = the shop owner has turned immediate actions on for at least one system; without it the switch of a connection has no effect. Connections that act at once come first. `commands` = everything turning a connection on agrees to, across every system; show it before asking.",
  label: "แอป AI ที่เชื่อมไว้",
  input: z
    .object({
      take: z.coerce.number().int().min(1).max(100).optional().describe("How many to return. Default 30."),
      cursor: z.string().max(100).optional().describe("nextCursor of the previous page."),
    })
    .strict(),
  test: TEST,
  async handler({ actor, input }) {
    const userId = personInApp(actor);
    const { connectionsWithSwitch } = await import("@/lib/oauth/immediate");
    const { immediateView } = await import("@/lib/ai/secretary/immediate");
    const [page, shop] = await Promise.all([connectionsWithSwitch(actor.tenantId, userId, input), immediateView(actor.tenantId)]);
    return { ...page, shopOn: shop.some((r) => r.enabled) };
  },
});

const connectionsImmediateSet = defineOp({
  id: "connections.immediate.set",
  module: "assistant",
  method: "PUT",
  path: "/connections/{id}/immediate",
  kind: "write",
  action: ACTION,
  auditAction: "assistant.api.connections.immediate.set",
  summary: "Let one connected app act at once in your name, or stop it. Only the person who connected the app can turn it on; the shop owner can also turn it off.",
  label: "ให้แอปนี้ทำทันทีในนามฉัน",
  input: enabled,
  test: TEST,
  async handler({ actor, params, input }) {
    const userId = personInApp(actor);
    const { setGrantImmediate } = await import("@/lib/oauth/immediate");
    return setGrantImmediate(actor.tenantId, params.id ?? "", userId, input.enabled, input.commands);
  },
});

const connectionsRevoke = defineOp({
  id: "connections.revoke",
  module: "assistant",
  method: "POST",
  path: "/connections/{id}/revoke",
  kind: "write",
  action: ACTION,
  auditAction: "assistant.api.connections.revoke",
  summary: "Disconnect one AI app: it loses access at once and has to be connected again. Your own connection, or anyone's for the shop owner. What it already did stays in the list and can still be undone.",
  label: "ตัดการเชื่อมแอป AI",
  input: z.object({}).strict(),
  test: "R6-RV.1",
  async handler({ actor, params }) {
    const userId = personInApp(actor);
    const { cutConnection } = await import("@/lib/oauth/immediate");
    return cutConnection(actor.tenantId, params.id ?? "", userId);
  },
});

const LOG_TEST = "IL-1.1";
const viewer = (actor: ApiActor) => ({ tenantId: actor.tenantId, userId: personInApp(actor) });

const actionsList = defineOp({
  id: "actions.list",
  module: "assistant",
  method: "GET",
  path: "/actions",
  kind: "read",
  action: ACTION,
  summary: "What connected AI apps did at once in this shop, newest first: your own connections, or everyone's for the shop owner. Includes which app (host and whether it is recognised), who connected it, the state and whether it can be undone.",
  label: "งานที่ AI ทำไปแล้ว",
  input: z
    .object({
      take: z.coerce.number().int().min(1).max(100).optional().describe("How many to return. Default 30."),
      cursor: z.string().max(100).optional().describe("nextCursor of the previous page."),
      connectionId: z.string().max(60).optional().describe("Only this connection."),
      state: z.enum(["done", "undone", "unknown", "working"]).optional().describe("Only actions in this state. unknown = it ran but the result is not known."),
    })
    .strict(),
  test: LOG_TEST,
  async handler({ actor, input }) {
    const v = viewer(actor);
    const { listAtOnce } = await import("@/lib/ai/immediate-log");
    return listAtOnce(v, input);
  },
});

const actionsUndo = defineOp({
  id: "actions.undo",
  module: "assistant",
  method: "POST",
  path: "/actions/undo",
  kind: "write",
  action: ACTION,
  auditAction: "assistant.api.actions.undo",
  summary: "Undo changes an AI app did at once (up to 50, all of one connection, within 24 hours). Works even after immediate actions were turned off. Each id gets its own result. Notifications, webhooks and automation effects are not taken back.",
  label: "ย้อนงานที่ AI ทำ",
  input: z
    .object({
      ids: z.array(z.string().min(1).max(60)).min(1).max(50).describe("Action ids from GET /actions."),
      confirmChanged: z.array(z.string().min(1).max(60)).max(50).optional().describe("Ids the person was warned about: somebody kept working on that card. Without it such an id answers needsConfirm and is not undone."),
    })
    .strict(),
  test: LOG_TEST,
  async handler({ actor, input }) {
    const v = viewer(actor);
    const { undoAtOnce } = await import("@/lib/ai/immediate-log");
    const r = await undoAtOnce(v, input.ids, { confirmChanged: input.confirmChanged });
    // ทุกใบล้มชั่วคราว = 409 ที่ไม่ถูกเก็บเป็นคำตอบซ้ำ (B2-R6 B-2) · มีผลอื่นปน (ย้อนได้ · ต้องรับทราบ · ย้อนไม่ได้) = ตอบรายใบ ใบที่ลองใหม่ได้ติดธง `retry` (B2-R7 S-6)
    if (r.items.length > 0 && r.items.every((x) => x.retry)) throw nothingWritten(new ApiError(409, "state_conflict", r.items[0]!.note, "The undo did not complete. Read the list again, then retry."));
    return r;
  },
});

const actionsSummary = defineOp({
  id: "actions.summary",
  module: "assistant",
  method: "GET",
  path: "/actions/summary",
  kind: "read",
  action: ACTION,
  summary: "How many changes AI apps did at once on one day (Thailand time), how many were undone and how many have an unknown result.",
  label: "สรุปงานที่ AI ทำของวัน",
  input: z.object({ day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().describe("Day as YYYY-MM-DD. Default today.") }).strict(),
  test: LOG_TEST,
  async handler({ actor, input }) {
    const v = viewer(actor);
    const { atOnceSummary } = await import("@/lib/ai/immediate-log");
    return atOnceSummary(v, input.day);
  },
});

export const ASSISTANT_OPS: ApiOp[] = withRisk([immediateGet, immediateSet, connectionsList, connectionsImmediateSet, connectionsRevoke, actionsList, actionsUndo, actionsSummary], ASSISTANT_RISK);
