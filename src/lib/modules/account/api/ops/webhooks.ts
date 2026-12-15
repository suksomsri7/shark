// ops/webhooks.ts — CRUD/test/deliveries ของปลายทาง webhook ขาออก (WO D4)
//
// เหตุการณ์ที่สมัครรับได้ = `WEBHOOK_EVENTS` (แหล่งความจริงเดียว — เพิ่ม event ใหม่ที่
// `src/lib/webhooks/labels.ts` + consumer ที่ `src/lib/outbox-consumers.ts` เท่านั้น ไม่ใช่ที่นี่)
//
// 🔴 `secret` คืนให้เห็นครั้งเดียวตอน `POST /webhooks` (สร้างใหม่) — `GET /webhooks`/`PATCH` ไม่มี field
//    นี้ในผลลัพธ์เด็ดขาด (สูญหายแล้วต้องลบสร้างใหม่ ตั้งใจให้เป็นแบบนั้นเหมือนคีย์ API)
// 🔴 `WebhookEndpoint` เป็น tenant-scoped ล้วน (ไม่มี systemId) — endpoint เดียวรับ event ได้ทุกสมุดบัญชี
//    ของร้าน ⇒ ทุก op ที่นี่ใช้ `{ tenantId: actor.tenantId }` เป็น ctx ไม่ใช่ `ctxOf(actor)` แบบไฟล์อื่น

import { z } from "zod";
import {
  createEndpoint,
  deleteEndpoint,
  getEndpoint,
  listDeliveries,
  listEndpoints,
  setEndpointActive,
  setEndpointEvents,
  testEndpoint,
  webhookAuthorOfApi, // CRM C5.5 ▸ ผู้ทำของคำขอ REST ◂
} from "@/lib/webhooks/service";
import { WEBHOOK_EVENTS } from "@/lib/webhooks/labels";
import { defineOp, type ApiOp } from "../op";
import { ApiError } from "../respond";
import { iso } from "../serialize";

const EVENT_VALUES = new Set(WEBHOOK_EVENTS.map((e) => e.value));

function notFound(message_th: string): ApiError {
  return new ApiError(404, "not_found", message_th, "No such webhook endpoint.");
}

function unknownEvent(event: string): ApiError {
  return new ApiError(422, "validation", `ไม่รู้จักเหตุการณ์ "${event}"`, `Unknown event "${event}".`, undefined, [
    { path: "events", message: `ไม่รู้จักเหตุการณ์ "${event}"` },
  ]);
}

// CRM C5.5-fix8 ▸ (รีวิว authz-sweep F5 — คู่ REST ของ S2) ยิงทดสอบจากที่นี่ได้เฉพาะเหตุการณ์ของระบบบัญชี (`account.*` ที่มีในทะเบียน) —
//   เดิมรับทุกเหตุการณ์ที่รู้จัก ⇒ คีย์บัญชีที่ถือ `account.settings.manage` ยิง `crm.deal.won` / `member.*` (ประทับ test) ใส่ปลายทางของ
//   CRM/สมาชิกได้ · เหตุการณ์ที่ไม่รู้จักยังตอบ 422 ข้อความเดิม ◂
function notAccountEvent(event: string): ApiError {
  return new ApiError(422, "validation", "ยิงทดสอบได้เฉพาะเหตุการณ์ของระบบบัญชี", `Only account events (account.*) can be tested here; "${event}" belongs to another system.`, undefined, [
    { path: "event", message: "ยิงทดสอบได้เฉพาะเหตุการณ์ของระบบบัญชี" },
  ]);
}

/**
 * audit 1214 S2-A (R2 กลาง 8) — REST บัญชี (คีย์/AI ที่ถือ account.settings.manage) จัดการได้เฉพาะปลายทางที่รับ "เหตุการณ์บัญชีล้วน"
 *   ปลายทางเป็นของทั้งร้าน (CRM · HR เงินเดือน · แชท · สมาชิก) — เดิมคีย์บัญชีสร้าง/แก้/ลบ/ดูปลายทางของระบบอื่น และสมัคร `hr.payroll.*` ได้
 *   รายการว่าง (= ทุกเหตุการณ์) ไม่ใช่ "บัญชีล้วน" · ปลายทางของระบบอื่น = 404 (เหมือนไม่มี) · หน้าตั้งค่าของร้าน (UI) ยังจัดการทุกปลายทางด้วยสิทธิ์ webhook.endpoint.*
 */
function accountOnly(events: readonly string[]): boolean {
  return events.length > 0 && events.every((e) => e.startsWith("account."));
}
function notAccountOnly(): ApiError {
  return new ApiError(422, "validation", "API บัญชีสมัครรับได้เฉพาะเหตุการณ์ของระบบบัญชี (account.*) และต้องระบุอย่างน้อย 1 เหตุการณ์ — ปลายทางที่รับเหตุการณ์ของระบบอื่นจัดการที่หน้าตั้งค่า › การเชื่อมต่อ", "The accounting API can only manage endpoints that receive account.* events, listed explicitly.", undefined, [
    { path: "events", message: "เฉพาะเหตุการณ์ account.* และต้องระบุอย่างน้อย 1 เหตุการณ์" },
  ]);
}

function eventsOf(eventsJson: unknown): string[] {
  return Array.isArray(eventsJson) ? eventsJson.filter((x): x is string => typeof x === "string") : [];
}

/** endpoint (ไม่มี secret) — ใช้ทั้ง list/create/update */
function endpointView(ep: { id: string; url: string; eventsJson: unknown; active: boolean; createdAt: Date }) {
  return { id: ep.id, url: ep.url, events: eventsOf(ep.eventsJson), active: ep.active, createdAt: iso(ep.createdAt) };
}

function deliveryView(d: { id: string; eventType: string; status: string; attempts: number; createdAt: Date; lastError: string | null }) {
  return { id: d.id, event: d.eventType, status: d.status, attempts: d.attempts, at: iso(d.createdAt), lastError: d.lastError };
}

async function requireEndpoint(tenantId: string, id: string) {
  const ep = await getEndpoint({ tenantId }, id);
  if (!ep) throw notFound("ไม่พบปลายทาง webhook นี้");
  if (!accountOnly(eventsOf((ep as { eventsJson?: unknown }).eventsJson))) throw notFound("ไม่พบปลายทาง webhook นี้"); // audit 1214 S2-A ▸ ปลายทางของระบบอื่น ◂
  return ep;
}

// ═══════════════════════════ list / create ═══════════════════════════

const webhooksList = defineOp({
  id: "webhooks.list",
  method: "GET",
  path: "/webhooks",
  kind: "read",
  action: "account.settings.manage",
  summary: "Webhook endpoints of this shop. Never includes the signing secret.",
  label: "รายการ webhook",
  test: "D4-S6.4",
  async handler({ actor }) {
    const rows = await listEndpoints({ tenantId: actor.tenantId });
    return rows.filter((r) => accountOnly(eventsOf(r.eventsJson))).map(endpointView); // audit 1214 S2-A ▸ เฉพาะปลายทางบัญชีล้วน ◂
  },
});

const webhooksCreateInput = z
  .object({
    url: z.string().max(500).describe("Destination URL. Must start with http:// or https://."),
    events: z
      .array(z.string())
      .max(50)
      .default([])
      .describe("Event types to receive. Must each be one of the values in GET /help/glossary's webhook list. Account events only (account.*), at least one."),
  })
  .strict()
  .superRefine((v, ctx) => {
    if (!/^https?:\/\//i.test(v.url.trim())) {
      ctx.addIssue({ code: "custom", path: ["url"], message: "ที่อยู่ปลายทางต้องขึ้นต้นด้วย http:// หรือ https://" });
    }
    for (const e of v.events) {
      if (!EVENT_VALUES.has(e)) ctx.addIssue({ code: "custom", path: ["events"], message: `ไม่รู้จักเหตุการณ์ "${e}"` });
    }
  });

const webhooksCreate = defineOp({
  id: "webhooks.create",
  method: "POST",
  path: "/webhooks",
  kind: "write",
  action: "account.settings.manage",
  summary: "Register a new webhook endpoint and get its signing secret. The secret is only ever shown here - store it now.",
  label: "เพิ่มปลายทาง webhook",
  input: webhooksCreateInput,
  test: "D4-S6.1",
  async handler({ actor, input }) {
    if (!accountOnly(input.events)) throw notAccountOnly(); // audit 1214 S2-A (R2 กลาง 8) ◂
    const res = await createEndpoint({ tenantId: actor.tenantId }, { url: input.url.trim(), events: input.events, by: webhookAuthorOfApi(actor) }); // CRM C5.5 ▸ by: ตัวกันเหตุการณ์กลาง (เหตุการณ์ CRM/ทุกเหตุการณ์) ◂
    return { id: res.id, url: input.url.trim(), events: input.events, active: true, secret: res.secret };
  },
});

// ═══════════════════════════ update / delete ═══════════════════════════

const webhooksUpdateInput = z
  .object({
    events: z.array(z.string()).max(50).optional().describe("Replace the subscribed events. Account events only (account.*), at least one."),
    active: z.boolean().optional(),
  })
  .strict();

const webhooksUpdate = defineOp({
  id: "webhooks.update",
  method: "PATCH",
  path: "/webhooks/{id}",
  kind: "write",
  action: "account.settings.manage",
  summary: "Change which events an endpoint receives, or pause/resume it. The signing secret never changes here.",
  label: "แก้ปลายทาง webhook",
  input: webhooksUpdateInput,
  test: "D4-S6.5",
  async handler({ actor, params, input }) {
    const id = params.id ?? "";
    await requireEndpoint(actor.tenantId, id);
    if (input.events !== undefined) {
      for (const e of input.events) if (!EVENT_VALUES.has(e)) throw unknownEvent(e);
      if (!accountOnly(input.events)) throw notAccountOnly(); // audit 1214 S2-A (R2 กลาง 8) ◂
      await setEndpointEvents({ tenantId: actor.tenantId }, id, input.events, webhookAuthorOfApi(actor)); // CRM C5.5 ▸ by ◂
    }
    if (input.active !== undefined) await setEndpointActive({ tenantId: actor.tenantId }, id, input.active, webhookAuthorOfApi(actor)); // CRM C5.5 ▸ by ◂
    const fresh = await requireEndpoint(actor.tenantId, id);
    return endpointView(fresh);
  },
});

const webhooksDeleteInput = z.object({ reason: z.string().min(5).max(500).describe("Why this endpoint is being removed. At least 5 characters.") }).strict();

const webhooksDelete = defineOp({
  id: "webhooks.delete",
  method: "DELETE",
  path: "/webhooks/{id}",
  kind: "danger",
  action: "account.settings.manage",
  summary: "Remove a webhook endpoint. Its delivery history is removed with it.",
  label: "ลบปลายทาง webhook",
  input: webhooksDeleteInput,
  test: "D4-S6.8",
  async handler({ actor, params }) {
    const id = params.id ?? "";
    await requireEndpoint(actor.tenantId, id);
    await deleteEndpoint({ tenantId: actor.tenantId }, id);
    return { id, deleted: true };
  },
});

// ═══════════════════════════ test / deliveries ═══════════════════════════

const webhooksTestInput = z.object({ event: z.string().describe("Account event type to simulate (account.*). Must be a known event type.") }).strict();

const webhooksTest = defineOp({
  id: "webhooks.test",
  method: "POST",
  path: "/webhooks/{id}/test",
  kind: "write",
  action: "account.settings.manage",
  summary: "Send one test delivery to this endpoint with a fake payload of the given account event type (account.* only), regardless of its subscription list.",
  label: "ทดสอบ webhook",
  input: webhooksTestInput,
  test: "D4-S6.6",
  async handler({ actor, params, input }) {
    if (!EVENT_VALUES.has(input.event)) throw unknownEvent(input.event);
    if (!input.event.startsWith("account.")) throw notAccountEvent(input.event); // CRM C5.5-fix8 ◂
    const id = params.id ?? "";
    await requireEndpoint(actor.tenantId, id);
    const res = await testEndpoint({ tenantId: actor.tenantId }, id, input.event);
    return { delivered: res.delivered ? 1 : 0, error: res.error };
  },
});

const deliveriesInput = z.object({ take: z.coerce.number().int().min(1).max(100).optional().describe("1-100. Default 20.") }).strict();

const webhooksDeliveries = defineOp({
  id: "webhooks.deliveries",
  method: "GET",
  path: "/webhooks/{id}/deliveries",
  kind: "read",
  action: "account.settings.manage",
  summary: "Recent delivery attempts to one endpoint, newest first.",
  label: "ประวัติการส่ง webhook",
  input: deliveriesInput,
  test: "D4-S6.7",
  async handler({ actor, params, input }) {
    const id = params.id ?? "";
    await requireEndpoint(actor.tenantId, id);
    const rows = await listDeliveries({ tenantId: actor.tenantId }, input.take ?? 20, id);
    return rows.map(deliveryView);
  },
});

export const WEBHOOKS_OPS: ApiOp[] = [webhooksList, webhooksCreate, webhooksUpdate, webhooksDelete, webhooksTest, webhooksDeliveries];
