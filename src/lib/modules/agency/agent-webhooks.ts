// ─────────────────────────────────────────────────────────────
// agency/agent-webhooks.ts — webhook ขาออกของเอเจนซี่: บริการฮุค (พอร์ทัล) · ตัวรับเหตุ (จองแถว) · งานส่งรายนาที · RUN TRIPS A2.4 c1
//   ใบ ledger/trips-briefs/A2.4.md §4 · เหตุผลรายข้อ A2.4c-review.md · มติ OQ280 OQ287
//
// 🔴 import ได้จาก agency/agent-side (บริการพอร์ทัล · PortalScope จากประตูเท่านั้น) และ agency/index (onAgentWebhookEvent · runAgentWebhookDeliveries) — F-AG4
// 🔴 ตัวรับเหตุ "จองแถวอย่างเดียว" ห้ามยิงเครือข่าย (คิว outbox ใช้ร่วมทุกร้าน ทีละใบ) · ผู้ส่ง = งานรายนาที agency.webhookDeliver + ปุ่มทดสอบ
// 🔴 ส่งผ่าน sendOnce ที่เดียว: transport "pinned" ทุกครั้ง (ไม่ขึ้นกับ APP_ENV — งานวิ่งบน crontab ของ VPS ซึ่ง env คนละชุดกับ Vercel) · ไม่ตาม 3xx · 5 วิ · ≤ 64 KB ·
//    ไม่มีช่องฉีดตัวส่ง
// 🔴 lastError / ผลที่คืนให้เอเจนซี่ = รหัสจากชุดปิดเท่านั้น (AGENT_WEBHOOK_ERROR) — ข้อความ error ดิบมี IP:พอร์ตที่แปลงชื่อได้ ⇒ ห้ามเก็บ/คืน/log · log มีแค่ id ฮุค + ชื่อ error
// 🔴 ข้อมูลออกนอกระบบ: สร้าง body ทีละช่องจาก agentWebhookFactsOf (แถวจริง) — จาก payload ของร้านใช้แค่ id อ้างอิงกับสถานะของเหตุ · Liveaboard และลิงก์ขายไม่ส่ง
// 🔴 secret: แสดงครั้งเดียวตอนสร้าง · ฐานเก็บ secretBox (AAD ผูกร้าน+ฮุค) · ไม่ขึ้น audit/log/รายการ/ผลส่งซ้ำ
// 🔴 เปิดกล่องลับไม่ได้ = ปัญหาฝั่งเรา (กุญแจ env ไม่ตรง) ⇒ ไม่นับครั้ง ไม่ DEAD ไม่แตะ failCount
// ─────────────────────────────────────────────────────────────
import { createHash, createHmac, randomBytes } from "node:crypto";
import { z } from "zod";
import { tenantDb } from "@/lib/core/db";
import { integrationSecretKeyConfigured, openIntegrationSecret, sealIntegrationSecret } from "@/lib/core/integrations/secret-box";
import { logOps } from "@/lib/core/ops";
import { checkRateLimitDb } from "@/lib/core/rate-limit-db";
import type { AgentWebhookFacts, AgentWebhookRef } from "@/lib/modules/trips";
import { privateTargetsAllowed } from "@/lib/webhooks/private-targets";
import { outboundFetch, retryDueAt, webhookSaveProblem } from "@/lib/webhooks/service";
import { agencyFail, type AgencyFail } from "./accounts-core";
import { agentDevAccountOf, agentDevSwitchesOf, agentWebhookDueOf, purgeAgentWebhookDeliveries, type AgentDevAccount, type AgentWebhookDueRow } from "./entry";
import { PORTAL_FORM_KEY_RE, type PortalScope } from "./portal-core";
import { SellAbort, agencyTx, guarded, halt, nowOf, parseIn, trips } from "./requests";

// ═══════════════ ค่าคงที่ ═══════════════
export const AGENT_WEBHOOK_SETTING = "agency.webhook.enabled" as const;
/** เพดานฮุคต่อบัญชี (นับทุกแถวรวมที่ปิดอยู่) */
export const AGENT_WEBHOOK_MAX = 3;
/** เหตุที่เลือกรับได้ (OQ280 Q9 · OQ287 CQ3) — ลำดับ = ลำดับที่จอแสดง */
export const AGENT_WEBHOOK_EVENTS = [
  "trips.booking.confirmed",
  "trips.booking.changed",
  "trips.booking.cancelled",
  "trips.booking.expired",
  "trips.booking.travelled",
  "trips.booking.cancel_choice_offered",
  "trips.hold.expired",
  "agency.request.decided",
  "agency.request.expired",
] as const;
export type AgentWebhookEventType = (typeof AGENT_WEBHOOK_EVENTS)[number];
const TEST_EVENT = "agency.webhook.test";
/** ชุดปิดของ lastError (+ เลขรหัส HTTP): ความหมาย/ข้อความจอ = wo-notes/trips-A2.4c1.md */
export type AgentWebhookError = `HTTP_${number}` | `REDIRECT_${number}` | "TIMEOUT" | "CONNECT" | "CLOSED" | "EVENT_GONE";
const MAX_ATTEMPTS = 5;
/** DEAD จากการส่งล้มติดกันกี่เหตุ ⇒ ปิดฮุค */
const DISABLE_AFTER = 3;
const TEST_RATE = { limit: 10, windowMs: 3_600_000 } as const;
const SEND_TIMEOUT_MS = 5_000;
const SEND_MAX_BYTES = 65_536;
/** เพดานเวลาของเราเองต่อการส่ง (DNS 1.5 + ส่ง 5 + เผื่อ) — ตัวส่งกลางไม่จบเองได้ เช่น ปลายทางตอบ 101 แล้ว Node ปิด socket โดยไม่แจ้งผล · ต้องน้อยกว่า MIN_SEND_MS */
const SEND_HARD_MS = 6_600;
/** ส่งถึงแต่ช้ากว่านี้ ⇒ พักคิวที่เหลือของฮุค (ฮุคช้าไม่กี่ตัวกินช่องส่งของทุกร้านได้ทั้งรอบ) */
const SLOW_MS = 2_000;
/** ผลทดสอบที่ต่อไม่ติดตอบไม่เร็วกว่านี้ — เวลาตอบบอกไม่ได้ว่าเป็นที่อยู่ภายใน/ปฏิเสธ/ไม่มีชื่อ */
const TEST_CONNECT_FLOOR_MS = 2_000;
/** แถวที่จองแล้วแต่ผู้ส่งตายกลางทาง กลับเข้าคิวหลังเวลานี้ (ต้องมากกว่าเวลาส่งสูงสุด) */
const LEASE_MS = 2 * 60_000;
const KEY_RETRY_MS = 5 * 60_000;
const RUN_BUDGET_MS = 12_000;
/** ไม่เริ่มแถวใหม่เมื่อเหลือน้อยกว่านี้ (DNS 1.5 + ส่ง 5 วิ + บันทึก) */
const MIN_SEND_MS = 7_000;
const PER_RUN = 100;
const PER_HOOK = 10;
const PARALLEL = 5;
/** บัญชีเดียวถือช่องส่งพร้อมกันได้ไม่เกินนี้ (ฮุคช้า 3 ตัวของเอเจนซี่รายเดียวห้ามกินช่องส่วนใหญ่) */
const PARALLEL_PER_ACCOUNT = 2;
/** อายุสูงสุดของข่าว นับจากเวลาของเหตุ — เกิน = ทิ้ง (CLOSED) กันข่าวเก่าทะลักเมื่อกุญแจ/งานส่งกลับมา */
const MAX_AGE_MS = 72 * 3_600_000;
const KEEP_MS = 30 * 86_400_000;
const PURGE_MAX = 500;
const URL_MAX = 500;
const SRC = "agency.webhook";
const MANAGERS: ReadonlySet<string> = new Set(["OWNER", "ADMIN"]);
const ID_RE = /^[A-Za-z0-9_-]{1,128}$/;
const isId = (v: unknown): v is string => typeof v === "string" && ID_RE.test(v);
const isRec = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const errName = (e: unknown): string => (e instanceof Error ? e.name : "Error").slice(0, 60);
const isoOf = (d: Date | null): string | null => (d instanceof Date && Number.isFinite(d.getTime()) ? d.toISOString() : null);
const isEventType = (v: unknown): v is AgentWebhookEventType => (AGENT_WEBHOOK_EVENTS as readonly unknown[]).includes(v);

// ═══════════════ ตัวช่วย ═══════════════
/** ถังของพอร์ทัล (โหลดเมื่อใช้ — facade agency ไม่ลากบริการพอร์ทัลเข้าไปในตัวรับเหตุ) */
const portal = () => import("./agent-portal");
const managerOrStop = (s: PortalScope): void => {
  if (!MANAGERS.has(s.role)) halt("FORBIDDEN"); // ก่อนแตะ id/ถัง/ฐาน ⇒ id จริง/มั่ว ผลเท่ากัน
};
const boxAad = (tenantId: string, id: string): string => `${tenantId}:agent-webhook:${id}`;
/** ต้องรู้ id ก่อนปิดกล่อง (id อยู่ใน AAD) · ผูก (ร้าน · บัญชี · formKey) ⇒ ส่งซ้ำ = แถวเดิม */
const hookIdOf = (s: PortalScope, formKey: string): string =>
  `awh_${createHash("sha256").update(`agent-webhook|${s.tenantId}|${s.agentAccountId}|${formKey}`, "utf8").digest("base64url").slice(0, 24)}`;
async function enabledOf(tenantId: string, agentAccountId: string, acc: AgentDevAccount): Promise<boolean> {
  return (await agentDevSwitchesOf(tenantId, agentAccountId, acc, [AGENT_WEBHOOK_SETTING], new Date()))[AGENT_WEBHOOK_SETTING];
}
async function accountOrStop(s: PortalScope): Promise<AgentDevAccount> {
  return (await agentDevAccountOf(s.tenantId, s.agentAccountId)) ?? halt("NOT_FOUND");
}
async function enabledOrStop(s: PortalScope): Promise<AgentDevAccount> {
  const acc = await accountOrStop(s);
  if (!(await enabledOf(s.tenantId, s.agentAccountId, acc))) halt("FORBIDDEN", "WEBHOOK_DISABLED");
  return acc;
}
/** ฮุคของบัญชีนี้ในร้านนี้ · อื่น ⇒ NOT_FOUND รูปเดียว */
async function hookOrStop(s: PortalScope, id: string): Promise<{ id: string; url: string; secretBox: string }> {
  const h = isId(id) ? await tenantDb({ tenantId: s.tenantId }).agentWebhook.findFirst({ where: { id, tenantId: s.tenantId, agentAccountId: s.agentAccountId }, select: { id: true, url: true, secretBox: true } }) : null;
  return h ?? halt("NOT_FOUND");
}
/** URL ที่บันทึกได้ (ตัด #fragment) · ไม่ผ่าน ⇒ null — https · ≤ 500 · ไม่มี user:pass@ · พอร์ต 443 · ปลายทางไม่ใช่เครือข่ายภายใน */
async function cleanUrl(raw: string): Promise<string | null> {
  if (raw.length > URL_MAX) return null;
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return null;
  }
  if (u.protocol !== "https:" || u.username || u.password) return null;
  if (u.port !== "" && !privateTargetsAllowed()) return null; // URL ตัด :443 ออกเองแล้ว
  u.hash = "";
  const url = u.toString();
  return url.length > URL_MAX || (await webhookSaveProblem(url)) ? null : url;
}
const secretOf = (tenantId: string, id: string, box: string): string | null => {
  const s = openIntegrationSecret(box, boxAad(tenantId, id))?.s;
  return typeof s === "string" && s ? s : null;
};

// ═══════════════ ส่งหนึ่งครั้ง (จุดเดียวที่ต่อเครือข่าย) ═══════════════
type SendResult = { delivered: boolean; slow: boolean; code: number | null; error: AgentWebhookError | null };
const hmac = (secret: string, msg: string): string => createHmac("sha256", secret).update(msg).digest("hex");
const isTimeout = (e: unknown): boolean => isRec(e) && (e.name === "TimeoutError" || e.name === "AbortError" || e.code === "ABORT_ERR" || e.code === "ETIMEDOUT");
/** ส่งหนึ่งครั้ง — จบเสมอภายใน SEND_HARD_MS · ไม่ throw · หัวชุดเดียวกับ webhook ของร้าน (webhooks/service.ts deliver) */
async function sendOnce(h: { tenantId: string; id: string; url: string; secret: string }, type: string, eventId: string, body: string): Promise<SendResult> {
  const started = Date.now();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const res = await Promise.race([
      post(h, type, eventId, body),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(Object.assign(new Error("send hard timeout"), { name: "TimeoutError" })), SEND_HARD_MS);
      }),
    ]);
    const slow = Date.now() - started > SLOW_MS;
    if (res.status >= 300 && res.status < 400) return { delivered: true, slow, code: res.status, error: `REDIRECT_${res.status}` };
    return res.ok ? { delivered: true, slow, code: res.status, error: null } : { delivered: false, slow, code: res.status, error: `HTTP_${res.status}` };
  } catch (e) {
    await logOps("WARN", SRC, "ส่ง webhook ของเอเจนซี่ไม่ถึงปลายทาง", { tenantId: h.tenantId, detail: `hook=${h.id} err=${errName(e)}` });
    return { delivered: false, slow: true, code: null, error: isTimeout(e) ? "TIMEOUT" : "CONNECT" };
  } finally {
    clearTimeout(timer);
  }
}
function post(h: { url: string; secret: string }, type: string, eventId: string, body: string): Promise<Response> {
  const ts = Math.floor(Date.now() / 1000).toString();
  return outboundFetch(
    h.url,
    {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "X-Shark-Signature": hmac(h.secret, body),
        "X-Shark-Timestamp": ts,
        "X-Shark-Signature-V2": hmac(h.secret, `${ts}.${body}`),
        "X-Shark-Event": type,
        "X-Shark-Event-Id": eventId,
      },
      body,
      timeoutMs: SEND_TIMEOUT_MS,
      maxBytes: SEND_MAX_BYTES,
    },
    { transport: "pinned" },
  );
}

// ═══════════════ บริการฮุค (พอร์ทัล · session) ═══════════════
export type AgentWebhookRow = { id: string; url: string; events: string[]; active: boolean; failCount: number; disabledAt: string | null; lastDeliveredAt: string | null; createdAt: string };
export type AgentWebhookList = { ok: true; enabled: boolean; max: number; events: readonly AgentWebhookEventType[]; hooks: AgentWebhookRow[] };
/** รายการฮุคของบัญชี (ไม่มี secret) · สวิตช์ปิด ⇒ enabled:false (ยังเห็นรายการเพื่อปิด/ลบ) */
export async function portalWebhooksOf(s: PortalScope, input: unknown, opts?: { now?: Date }) {
  return guarded("portalWebhooks", s.tenantId, async (): Promise<AgentWebhookList | AgencyFail> => {
    managerOrStop(s);
    parseIn(z.strictObject({}), input ?? {});
    await (await portal()).readGate(s, nowOf(opts));
    const enabled = await enabledOf(s.tenantId, s.agentAccountId, await accountOrStop(s));
    const rows = await tenantDb({ tenantId: s.tenantId }).agentWebhook.findMany({
      where: { tenantId: s.tenantId, agentAccountId: s.agentAccountId },
      select: { id: true, url: true, events: true, active: true, failCount: true, disabledAt: true, lastDeliveredAt: true, createdAt: true },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      take: 50,
    });
    const hooks = rows.map((r): AgentWebhookRow => ({
      id: r.id, url: r.url, events: r.events, active: r.active, failCount: r.failCount, disabledAt: isoOf(r.disabledAt), lastDeliveredAt: isoOf(r.lastDeliveredAt), createdAt: r.createdAt.toISOString(),
    }));
    return { ok: true as const, enabled, max: AGENT_WEBHOOK_MAX, events: AGENT_WEBHOOK_EVENTS, hooks };
  });
}

const EVENTS_IN = z.array(z.enum(AGENT_WEBHOOK_EVENTS)).min(1).refine((x) => new Set(x).size === x.length);
const CREATE_IN = z.strictObject({ url: z.string(), events: EVENTS_IN, formKey: z.string().regex(PORTAL_FORM_KEY_RE) });
type HookPublic = { ok: true; id: string; url: string; events: string[]; createdAt: string };
export type AgentWebhookCreated = HookPublic & { secret: string };
export type AgentWebhookReplay = HookPublic & { replayed: true };
/** สร้างฮุค — secret คืนครั้งเดียว · formKey ซ้ำ ⇒ แถวเดิมไม่มี secret · ≤ 3 ต่อบัญชี (นับใต้ล็อกแถวบัญชี) · ไม่มีกุญแจกล่องลับ ⇒ สร้างไม่ได้ */
export async function portalCreateWebhookOf(s: PortalScope, input: unknown, opts?: { now?: Date }) {
  return guarded("portalCreateWebhook", s.tenantId, async (): Promise<AgentWebhookCreated | AgentWebhookReplay | AgencyFail> => {
    managerOrStop(s);
    const i = parseIn(CREATE_IN, input);
    await (await portal()).writeGate(s, nowOf(opts));
    await enabledOrStop(s);
    const id = hookIdOf(s, i.formKey);
    const replay = async (): Promise<AgentWebhookReplay | null> => {
      const r = await tenantDb({ tenantId: s.tenantId }).agentWebhook.findFirst({ where: { id, tenantId: s.tenantId, agentAccountId: s.agentAccountId }, select: { url: true, events: true, createdAt: true } });
      return r ? { ok: true as const, id, url: r.url, events: r.events, createdAt: r.createdAt.toISOString(), replayed: true as const } : null;
    };
    const prior = await replay();
    if (prior) return prior;
    const url = (await cleanUrl(i.url)) ?? halt("VALIDATION", "URL");
    if (!integrationSecretKeyConfigured()) {
      await logOps("ERROR", SRC, "สร้าง webhook ของเอเจนซี่ไม่ได้ — ระบบยังไม่ตั้งกุญแจกล่องลับ", { tenantId: s.tenantId });
      throw new SellAbort({ ...agencyFail("BAD_STATE", { reason: "SECRET_KEY" }), message: "ระบบยังไม่พร้อมเก็บรหัสลับของ webhook จึงยังสร้างไม่ได้ — แจ้งร้านให้ติดต่อผู้ดูแลระบบ" });
    }
    const secret = `whsec_${randomBytes(32).toString("base64url")}`;
    const secretBox = sealIntegrationSecret({ s: secret }, boxAad(s.tenantId, id));
    const createdAt = new Date();
    try {
      await agencyTx(s.tenantId, async (tx) => {
        const lock = await tx.$queryRaw<{ id: string }[]>`
          SELECT "id" FROM "AgentAccount" WHERE "id" = ${s.agentAccountId} AND "tenantId" = ${s.tenantId} AND "status" = 'ACTIVE' FOR UPDATE`;
        if (!lock[0]) return halt("NOT_FOUND");
        // ส่งซ้ำพร้อมกันด้วย formKey เดียว: ผู้แพ้เห็นแถวของผู้ชนะใต้ล็อก ⇒ ผลเดิม (ไม่ใช่ HOOK_LIMIT)
        if (await tx.agentWebhook.findFirst({ where: { id, tenantId: s.tenantId }, select: { id: true } })) throw new ReplayHook();
        if ((await tx.agentWebhook.count({ where: { tenantId: s.tenantId, agentAccountId: s.agentAccountId } })) >= AGENT_WEBHOOK_MAX) return halt("BAD_STATE", "HOOK_LIMIT");
        await tx.agentWebhook.create({ data: { id, tenantId: s.tenantId, agentAccountId: s.agentAccountId, url, secretBox, events: i.events, createdAt }, select: { id: true } });
        await auditHook(tx, s, "created", id, { host: new URL(url).hostname, events: i.events });
      });
    } catch (e) {
      if (e instanceof ReplayHook) {
        const again = await replay();
        if (again) return again;
      }
      throw e;
    }
    return { ok: true as const, id, url, events: i.events, createdAt: createdAt.toISOString(), secret };
  });
}
class ReplayHook extends Error {}
type Tx = Parameters<Parameters<typeof agencyTx>[1]>[0];
/** audit: id · โฮสต์ · events เท่านั้น (ไม่มี path/query/secret) */
const auditHook = (tx: Tx, s: PortalScope, what: "created" | "updated" | "deleted", id: string, after: Record<string, string | string[] | boolean>) =>
  tx.auditLog.create({
    data: { tenantId: s.tenantId, actorType: "SYSTEM", actorId: s.memberId, action: `agency.webhook.${what}`, targetType: "AgentWebhook", targetId: id, after: { memberId: s.memberId, agentAccountId: s.agentAccountId, ...after, actorKind: "AGENT" } },
  });
/** ล็อกแถวฮุคของบัญชีนี้ใน tx · ไม่ใช่ของบัญชี ⇒ NOT_FOUND */
async function lockHook(tx: Tx, s: PortalScope, id: string): Promise<{ url: string }> {
  const rows = await tx.$queryRaw<{ url: string }[]>`
    SELECT "url" FROM "AgentWebhook" WHERE "id" = ${id} AND "tenantId" = ${s.tenantId} AND "agentAccountId" = ${s.agentAccountId} FOR UPDATE`;
  return rows[0] ?? halt("NOT_FOUND");
}

const UPDATE_IN = z.strictObject({ id: z.string(), events: EVENTS_IN.optional(), active: z.boolean().optional() }).refine((x) => x.events !== undefined || x.active !== undefined);
/** แก้เหตุที่รับ / เปิด-ปิด (URL แก้ไม่ได้) — เปิดใหม่ล้าง failCount + disabledAt และต้องเปิดสวิตช์ · ปิดทำได้เสมอ */
export async function portalUpdateWebhookOf(s: PortalScope, input: unknown, opts?: { now?: Date }) {
  return guarded("portalUpdateWebhook", s.tenantId, async (): Promise<{ ok: true } | AgencyFail> => {
    managerOrStop(s);
    const i = parseIn(UPDATE_IN, input);
    await (await portal()).writeGate(s, nowOf(opts));
    await hookOrStop(s, i.id);
    if (i.active === true) await enabledOrStop(s);
    await agencyTx(s.tenantId, async (tx) => {
      const h = await lockHook(tx, s, i.id);
      await tx.agentWebhook.updateMany({
        where: { id: i.id, tenantId: s.tenantId },
        data: { ...(i.events ? { events: i.events } : {}), ...(i.active === undefined ? {} : i.active ? { active: true, failCount: 0, disabledAt: null } : { active: false }) },
      });
      await auditHook(tx, s, "updated", i.id, { host: new URL(h.url).hostname, ...(i.events ? { events: i.events } : {}), ...(i.active === undefined ? {} : { active: i.active }) });
    });
    return { ok: true as const };
  });
}

const ONE_IN = z.strictObject({ id: z.string() });
/** ลบฮุค + แถวการส่งทั้งหมดของฮุค (ตารางไม่มี FK) · ทำได้แม้สวิตช์ปิด */
export async function portalDeleteWebhookOf(s: PortalScope, input: unknown, opts?: { now?: Date }) {
  return guarded("portalDeleteWebhook", s.tenantId, async (): Promise<{ ok: true } | AgencyFail> => {
    managerOrStop(s);
    const i = parseIn(ONE_IN, input);
    await (await portal()).writeGate(s, nowOf(opts));
    await hookOrStop(s, i.id);
    await agencyTx(s.tenantId, async (tx) => {
      const h = await lockHook(tx, s, i.id);
      await tx.agentWebhookDelivery.deleteMany({ where: { tenantId: s.tenantId, webhookId: i.id } });
      await tx.agentWebhook.deleteMany({ where: { id: i.id, tenantId: s.tenantId } });
      await auditHook(tx, s, "deleted", i.id, { host: new URL(h.url).hostname });
    });
    return { ok: true as const };
  });
}

export type AgentWebhookTestResult = { ok: true; delivered: boolean; responseCode: number | null; error: AgentWebhookError | null };
/** ส่งข่าวทดสอบ 1 ครั้ง (ฮุคที่ปิดอยู่ก็ได้) — ไม่ลองซ้ำ ไม่แตะ failCount · 10 ครั้ง/ชม. ต่อบัญชี · ผลไม่บอกเหตุที่ต่อไม่ติด */
export async function portalTestWebhookOf(s: PortalScope, input: unknown, opts?: { now?: Date }) {
  return guarded("portalTestWebhook", s.tenantId, async (): Promise<AgentWebhookTestResult | AgencyFail> => {
    managerOrStop(s);
    const now = nowOf(opts);
    const i = parseIn(ONE_IN, input);
    await (await portal()).writeGate(s, now);
    const h = await hookOrStop(s, i.id);
    const acc = await enabledOrStop(s);
    const rl = await checkRateLimitDb(`agency:webhook:test:${s.tenantId}:${s.agentAccountId}`, TEST_RATE, now.getTime());
    if (!rl.ok) throw new SellAbort(agencyFail("RATE_LIMITED", { retryAfterSec: Math.max(1, Math.ceil(rl.retryAfterSec ?? 60)) }));
    const secret = secretOf(s.tenantId, h.id, h.secretBox);
    if (!secret) {
      await keyTrouble(s.tenantId, h.id);
      return halt("BUSY", "SECRET_KEY");
    }
    const eventId = `evt_test_${randomBytes(12).toString("hex")}`;
    const at = new Date();
    const r = await sendOnce({ tenantId: s.tenantId, id: h.id, url: h.url, secret }, TEST_EVENT, eventId, envelope({ id: eventId, type: TEST_EVENT, shop: acc.shopSlug, occurredAt: at, data: {} }));
    // nextAttemptAt null ⇒ ไม่มีวันเข้าคิวลองซ้ำ (แถวทดสอบไม่มี OutboxEvent)
    await tenantDb({ tenantId: s.tenantId }).agentWebhookDelivery.create({
      data: { tenantId: s.tenantId, webhookId: h.id, eventId, eventType: TEST_EVENT, status: r.delivered ? "OK" : "FAILED", attempts: 1, nextAttemptAt: null, lastError: r.error, responseCode: r.code }, select: { id: true },
    });
    if (r.error === "CONNECT") await new Promise((done) => setTimeout(done, Math.max(0, at.getTime() + TEST_CONNECT_FLOOR_MS - Date.now())));
    return { ok: true as const, delivered: r.delivered, responseCode: r.code, error: r.error };
  });
}

export type AgentWebhookDeliveryRow = { eventId: string; type: string; status: string; attempts: number; responseCode: number | null; error: string | null; at: string };
/** การส่ง 20 รายการล่าสุดของฮุค (at = เวลาของความคืบหน้าล่าสุด) */
export async function portalWebhookDeliveriesOf(s: PortalScope, input: unknown, opts?: { now?: Date }) {
  return guarded("portalWebhookDeliveries", s.tenantId, async (): Promise<{ ok: true; items: AgentWebhookDeliveryRow[] } | AgencyFail> => {
    managerOrStop(s);
    const i = parseIn(ONE_IN, input);
    await (await portal()).readGate(s, nowOf(opts));
    await hookOrStop(s, i.id);
    const rows = await tenantDb({ tenantId: s.tenantId }).agentWebhookDelivery.findMany({
      where: { tenantId: s.tenantId, webhookId: i.id },
      select: { eventId: true, eventType: true, status: true, attempts: true, responseCode: true, lastError: true, updatedAt: true },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: 20,
    });
    return { ok: true as const, items: rows.map((r) => ({ eventId: r.eventId, type: r.eventType, status: r.status, attempts: r.attempts, responseCode: r.responseCode, error: r.lastError, at: r.updatedAt.toISOString() })) };
  });
}

// ═══════════════ เหตุ → ข้อเท็จจริง → body ═══════════════
/** อ้างอิงของเหตุ (id จาก payload เท่านั้น — บัญชี/สินค้า/รหัสอ่านจากแถว) */
function refOf(type: AgentWebhookEventType, p: Record<string, unknown>): AgentWebhookRef | null {
  if (type === "trips.hold.expired") return isId(p.holdId) ? { holdId: p.holdId } : null;
  if (type === "agency.request.decided" || type === "agency.request.expired") return isId(p.requestId) ? { requestId: p.requestId } : null;
  if (type === "trips.booking.cancel_choice_offered" && p.recipient !== "AGENT") return null;
  const id = p.bookingId ?? p.id;
  return isId(id) ? { bookingId: id } : null;
}
/** เหตุนี้เป็นข่าวของเอเจนซี่ไหม — ลิงก์ขาย (X-12) · Liveaboard (จนถึง L1.12) ไม่ส่ง · hold ที่มีข่าวของการจอง/คำขอแล้วไม่ส่งซ้ำ (CQ3) */
function sendable(type: AgentWebhookEventType, f: AgentWebhookFacts): f is AgentWebhookFacts & { agentAccountId: string } {
  if (!f.agentAccountId || f.linkId || f.productType === "LIVEABOARD") return false;
  return type !== "trips.hold.expired" || (f.holdPurpose === "AGENT_HOLD" && !f.holdHasBooking);
}
async function factsOf(tenantId: string, type: AgentWebhookEventType, payload: Record<string, unknown>): Promise<AgentWebhookFacts | null> {
  const ref = refOf(type, payload);
  return ref ? (await trips()).agentWebhookFactsOf({ tenantId, ...ref }) : null;
}
const BOOKING_STATUSES: ReadonlySet<unknown> = new Set(["HOLD", "PENDING", "CONFIRMED", "PART_PAID", "PAID", "EXPIRED", "CANCELLED", "TRAVELLED", "NO_SHOW"]);
const REQUEST_STATUSES: ReadonlySet<unknown> = new Set(["APPROVED", "REJECTED", "CANCELLED"]);
type HookData = { bookingCode?: string; agentRef?: string; status?: string; travelDate?: string; productId?: string; pax?: number; holdExpiresAt?: string; requestStatus?: string };
/** ช่องอนุญาตทีละช่อง · status/requestStatus = ของเหตุ (payload) ไม่ใช่สถานะแถว ณ เวลาส่ง — ข่าวที่ส่งซ้ำช้าต้องไม่ขัดกับชนิดเหตุ */
function dataOf(type: AgentWebhookEventType, p: Record<string, unknown>, f: AgentWebhookFacts): HookData {
  const d: HookData = {};
  if (f.bookingCode) d.bookingCode = f.bookingCode;
  if (f.agentRef) d.agentRef = f.agentRef;
  if (f.ref === "BOOKING" && BOOKING_STATUSES.has(p.status)) d.status = String(p.status);
  d.travelDate = f.travelDate;
  d.productId = f.productId;
  d.pax = f.pax;
  const hold = isoOf(f.holdExpiresAt);
  if (hold) d.holdExpiresAt = hold;
  if (type === "agency.request.expired") d.requestStatus = "EXPIRED";
  else if (type === "agency.request.decided" && REQUEST_STATUSES.has(p.status)) d.requestStatus = String(p.status);
  return d;
}
const envelope = (e: { id: string; type: string; shop: string; occurredAt: Date; data: HookData }): string =>
  JSON.stringify({ v: 1, id: e.id, type: e.type, shop: e.shop, occurredAt: e.occurredAt.toISOString(), data: e.data });

// ═══════════════ ตัวรับเหตุ (outbox · ผ่าน compose) ═══════════════
/** จองแถวการส่ง 1 แถวต่อฮุคที่สมัครเหตุนี้ (unique webhookId+eventId กันซ้ำ) — ไม่ยิงเครือข่าย · ไม่ throw · ล้ม ⇒ ops ERROR (เหตุนั้นไม่ถูกส่ง · CQ7) */
export async function onAgentWebhookEvent(evt: { id?: string; tenantId: string; type: string; payload: unknown }): Promise<void> {
  try {
    if (!evt || !isEventType(evt.type) || !isId(evt.id) || !isId(evt.tenantId)) return;
    const { id: eventId, tenantId, type } = evt;
    const payload = isRec(evt.payload) ? evt.payload : {};
    if (!refOf(type, payload)) return;
    const db = tenantDb({ tenantId });
    const hooks = await db.agentWebhook.findMany({ where: { tenantId, active: true, events: { has: type } }, select: { id: true, agentAccountId: true } });
    if (!hooks.length) return; // ร้านส่วนใหญ่ไม่มีฮุค ⇒ จบในคิวรีเดียว
    const f = await factsOf(tenantId, type, payload);
    if (!f || !sendable(type, f)) return;
    const mine = hooks.filter((h) => h.agentAccountId === f.agentAccountId);
    if (!mine.length || !(await accountOpen(tenantId, f.agentAccountId))) return;
    const now = new Date();
    await db.agentWebhookDelivery.createMany({
      data: mine.map((h) => ({ tenantId, webhookId: h.id, eventId, eventType: type, status: "PENDING", attempts: 0, nextAttemptAt: now })),
      skipDuplicates: true,
    });
  } catch (e) {
    await logOps("ERROR", SRC, "จองแถวส่ง webhook ของเอเจนซี่ไม่ได้ — เหตุนี้จะไม่ถูกส่ง", { tenantId: isId(evt?.tenantId) ? evt.tenantId : undefined, detail: `event=${String(evt?.id ?? "").slice(0, 60)} type=${String(evt?.type ?? "").slice(0, 60)} err=${errName(e)}` });
  }
}
/** บัญชี + ตัวตน ACTIVE และสวิตช์เปิด */
async function accountOpen(tenantId: string, agentAccountId: string): Promise<boolean> {
  const acc = await agentDevAccountOf(tenantId, agentAccountId);
  return acc !== null && acc.status === "ACTIVE" && acc.identityStatus === "ACTIVE" && (await enabledOf(tenantId, agentAccountId, acc));
}

// ═══════════════ งานส่ง (agency.webhookDeliver · ทุกนาที) ═══════════════
export type AgentWebhookRunOpts = { now?: Date; signal?: AbortSignal; deadline?: number; tenantIds?: readonly string[] | null; limit?: number };
export type AgentWebhookRunResult = { scanned: number; sent: number; failed: number; dead: number; skipped: number; more: boolean };
const OPEN = ["PENDING", "FAILED"];
type Lane = { tenantId: string; webhookId: string; account: string; deferred: boolean; rows: AgentWebhookDueRow[]; hook: { id: string; url: string; secret: string; tenantId: string; agentAccountId: string } | null };

/** กล่องลับเปิดไม่ได้ (กุญแจ env ไม่มี/ไม่ตรงกับตอนสร้าง) */
const keyTrouble = (tenantId: string, hookId: string): Promise<void> =>
  logOps("ERROR", SRC, "เปิดรหัสลับของ webhook เอเจนซี่ไม่ได้ — ตรวจ INTEGRATIONS_CREDENTIALS_KEY ให้ตรงกันทุกเครื่อง (ยังไม่นับเป็นความล้มของปลายทาง)", { tenantId, detail: `hook=${hookId}` });

/**
 * ส่งแถวที่ถึงเวลา — แถวละ: ฮุค/บัญชี/สวิตช์ยังเปิด (ไม่ = DEAD CLOSED) → เปิดกล่องลับ + สร้าง body (ล้ม = ไม่นับครั้ง) → จอง CAS → ส่ง → บันทึก ·
 * ฮุคต่างกันขนาน ≤ 5 (≤ 2 ต่อบัญชี) สลับทีละแถว · ฮุคที่ล้มครั้งแรกของรอบ หรือส่งถึงแต่ช้ากว่า 2 วิ ถูกพักที่เหลือ 2 นาที · หยุดเริ่มแถวใหม่เมื่อ signal/เหลือ < 7 วิ · ไม่ throw
 */
export async function runAgentWebhookDeliveries(opts: AgentWebhookRunOpts = {}): Promise<AgentWebhookRunResult> {
  const out: AgentWebhookRunResult = { scanned: 0, sent: 0, failed: 0, dead: 0, skipped: 0, more: false };
  const now = nowOf(opts);
  const deadline = typeof opts.deadline === "number" && Number.isFinite(opts.deadline) ? opts.deadline : Date.now() + RUN_BUDGET_MS;
  const canStart = () => !opts.signal?.aborted && deadline - Date.now() >= MIN_SEND_MS;
  const tenantIds = Array.isArray(opts.tenantIds) ? opts.tenantIds.filter(isId) : null;
  if (!canStart() || (tenantIds && !tenantIds.length)) return out;
  try {
    const limit = Math.max(1, Math.min(opts.limit ?? PER_RUN, PER_RUN));
    const rows = await agentWebhookDueOf({ now, tenantIds, perHook: PER_HOOK, limit });
    out.scanned = rows.length;
    const byHook = new Map<string, Lane>();
    for (const r of rows) {
      const lane = byHook.get(r.webhookId) ?? { tenantId: r.tenantId, webhookId: r.webhookId, account: r.agentAccountId ?? "", deferred: r.deferred, rows: [], hook: null };
      lane.rows.push(r);
      byHook.set(r.webhookId, lane);
    }
    const queue = [...byHook.values()];
    const busy = new Map<string, number>();
    const ctx: RunCtx = { now, out, keyWarned: new Set() };
    /** ฮุคปกติก่อนฮุคที่ถูกพัก (ช้า/ล้ม) — ยกเว้นช่องที่ 0 ซึ่งหยิบฮุคที่ถูกพักก่อน ⇒ ไม่มีฝ่ายใดอดถาวร */
    const nextAt = (deferredFirst: boolean): number => {
      const free = (l: Lane) => (busy.get(l.account) ?? 0) < PARALLEL_PER_ACCOUNT;
      const at = queue.findIndex((l) => free(l) && l.deferred === deferredFirst);
      return at >= 0 ? at : queue.findIndex(free);
    };
    const worker = async (_: unknown, slot: number): Promise<void> => {
      while (canStart()) {
        const at = nextAt(slot === 0);
        if (at < 0) return; // ที่เหลือเป็นของบัญชีที่เต็มช่องแล้ว — ผู้ที่ถืออยู่จะทำต่อเอง
        const lane = queue.splice(at, 1)[0]!;
        busy.set(lane.account, (busy.get(lane.account) ?? 0) + 1);
        let again = false;
        try {
          again = await stepLane(lane, ctx);
        } catch (e) {
          // ฐานล้มกลางแถว: แถวที่จองแล้วกลับมาเองหลัง lease · ที่เหลือของฮุครอรอบหน้า
          out.skipped += lane.rows.length;
          await logOps("WARN", SRC, "งานส่ง webhook ของเอเจนซี่ล้มที่ฮุคหนึ่ง — ลองรอบถัดไป", { tenantId: lane.tenantId, detail: `hook=${lane.webhookId} err=${errName(e)}` });
        } finally {
          busy.set(lane.account, (busy.get(lane.account) ?? 1) - 1);
        }
        if (again && lane.rows.length) queue.push(lane);
      }
    };
    await Promise.all(Array.from({ length: PARALLEL }, worker));
    out.skipped += queue.reduce((n, l) => n + l.rows.length, 0);
    out.more = (rows[0]?.total ?? 0) > rows.length || out.skipped > 0;
    // ล้างประวัติเฉพาะนาทีแรกของชั่วโมง (ไม่มีดัชนี createdAt) · ทีละ 500 จนหมดหรือหมดเวลา
    if (now.getUTCMinutes() === 0) while (!opts.signal?.aborted && deadline - Date.now() > 1_000 && (await purgeAgentWebhookDeliveries({ before: new Date(Date.now() - KEEP_MS), tenantIds, limit: PURGE_MAX })) === PURGE_MAX);
  } catch (e) {
    out.more = true;
    await logOps("WARN", SRC, "งานส่ง webhook ของเอเจนซี่ล้มทั้งรอบ — ลองรอบถัดไป", { detail: `err=${errName(e)}` });
  }
  return out;
}

type RunCtx = { now: Date; out: AgentWebhookRunResult; keyWarned: Set<string> };
/** ทำแถวถัดไปของฮุค · คืน true = ฮุคนี้ทำต่อได้ในรอบนี้ (rows ที่เหลืออยู่ใน lane) */
async function stepLane(lane: Lane, c: RunCtx): Promise<boolean> {
  const { tenantId, webhookId } = lane;
  const db = tenantDb({ tenantId });
  const plus = (ms: number) => new Date(c.now.getTime() + ms);
  /** พักแถวที่ถึงเวลาของฮุคนี้ทั้งหมด (ไม่นับครั้ง) — ฮุคที่มีปัญหาไม่กินที่ของฮุคอื่นในรอบถัดไป */
  const park = async (ms: number): Promise<false> => {
    c.out.skipped += lane.rows.length;
    lane.rows = [];
    await db.agentWebhookDelivery.updateMany({ where: { tenantId, webhookId, status: { in: OPEN }, nextAttemptAt: { lte: c.now } }, data: { nextAttemptAt: plus(ms) } });
    return false;
  };
  const kill = async (ids: string[], error: AgentWebhookError): Promise<void> => {
    c.out.dead += (await db.agentWebhookDelivery.updateMany({ where: { tenantId, id: { in: ids }, status: { in: OPEN } }, data: { status: "DEAD", lastError: error, nextAttemptAt: null } })).count;
  };

  if (!lane.hook) {
    const h = await db.agentWebhook.findFirst({ where: { id: webhookId, tenantId, active: true }, select: { id: true, url: true, secretBox: true, agentAccountId: true } });
    if (!h || !(await accountOpen(tenantId, h.agentAccountId))) {
      const ids = lane.rows.map((r) => r.id);
      lane.rows = [];
      await kill(ids, "CLOSED");
      return false;
    }
    const secret = secretOf(tenantId, h.id, h.secretBox);
    if (!secret) {
      if (!c.keyWarned.has(tenantId)) {
        c.keyWarned.add(tenantId);
        await keyTrouble(tenantId, h.id);
      }
      // แถวที่เกินอายุไม่ต้องรอกุญแจ (ไม่ค้างตลอดไปเมื่อกล่องเสียถาวร) · เวลาของแถว = ตอนจองหลังเหตุเกิดไม่นาน
      c.out.dead += (await db.agentWebhookDelivery.updateMany({ where: { tenantId, webhookId, status: { in: OPEN }, nextAttemptAt: { not: null }, createdAt: { lt: plus(-MAX_AGE_MS) } }, data: { status: "DEAD", lastError: "CLOSED", nextAttemptAt: null } })).count;
      return park(KEY_RETRY_MS);
    }
    lane.hook = { id: h.id, url: h.url, secret, tenantId, agentAccountId: h.agentAccountId };
  }
  const hook = lane.hook;
  const row = lane.rows.shift()!;
  if (row.attempts >= MAX_ATTEMPTS) {
    // จองครั้งสุดท้ายแล้วผู้ส่งตายก่อนบันทึก — ไม่รู้ผลจริง ⇒ จบแถว ไม่นับเป็นความล้มของปลายทาง
    await kill([row.id], (row.lastError as AgentWebhookError | null) ?? "TIMEOUT");
    return true;
  }
  const evt = await db.outboxEvent.findFirst({ where: { id: row.eventId, tenantId }, select: { type: true, payload: true, createdAt: true } });
  if (evt && evt.createdAt < plus(-MAX_AGE_MS)) {
    await kill([row.id], "CLOSED");
    return true;
  }
  const payload = isRec(evt?.payload) ? evt.payload : {};
  const f = evt && isEventType(evt.type) && evt.type === row.eventType ? await factsOf(tenantId, evt.type, payload) : null;
  if (!evt || !isEventType(evt.type) || !f) {
    await kill([row.id], "EVENT_GONE");
    return true;
  }
  if (!sendable(evt.type, f) || f.agentAccountId !== hook.agentAccountId) {
    await kill([row.id], "CLOSED");
    return true;
  }
  const body = envelope({ id: row.eventId, type: evt.type, shop: f.shopSlug, occurredAt: evt.createdAt, data: dataOf(evt.type, payload, f) });
  const attempts = row.attempts + 1;
  // จองก่อนส่ง: ตัวส่งอื่นที่หยิบแถวเดียวกันได้ 0 แถว · ฮุคที่เพิ่งถูกปิด/ลบหรือบัญชีที่เพิ่งถูกระงับ = 0 แถว (รอบหน้าปิดเป็น CLOSED)
  const claimed = await db.$executeRaw`
    UPDATE "AgentWebhookDelivery" SET "attempts" = ${attempts}, "nextAttemptAt" = ${plus(LEASE_MS)}, "updatedAt" = ${new Date()}
    WHERE "id" = ${row.id} AND "tenantId" = ${tenantId} AND "status" = ${row.status} AND "attempts" = ${row.attempts} AND "nextAttemptAt" <= ${c.now}
      AND EXISTS (SELECT 1 FROM "AgentWebhook" w JOIN "AgentAccount" a ON a."id" = w."agentAccountId" AND a."tenantId" = w."tenantId" AND a."status" = 'ACTIVE'
        WHERE w."id" = ${webhookId} AND w."tenantId" = ${tenantId} AND w."active")`;
  if (claimed !== 1) {
    c.out.skipped++;
    return true;
  }
  const r = await sendOnce(hook, evt.type, row.eventId, body);
  const mine = { id: row.id, tenantId, status: { in: OPEN }, attempts }; // เจ้าของการจองครั้งนี้เท่านั้น
  if (r.delivered) {
    c.out.sent++;
    const n = await db.agentWebhookDelivery.updateMany({ where: mine, data: { status: "OK", lastError: r.error, responseCode: r.code, nextAttemptAt: null } });
    if (n.count === 1) await db.agentWebhook.updateMany({ where: { id: webhookId, tenantId }, data: { failCount: 0, lastDeliveredAt: new Date() } });
    return r.slow && lane.rows.length ? park(LEASE_MS) : true; // พักด้วยเวลาใหม่ ⇒ แถวเก่าของฮุคช้าถอยหลังข่าวของฮุคอื่น
  }
  if (attempts < MAX_ATTEMPTS) {
    c.out.failed++;
    await db.agentWebhookDelivery.updateMany({ where: mine, data: { status: "FAILED", lastError: r.error, responseCode: r.code, nextAttemptAt: retryDueAt({ attempts, updatedAt: c.now }) } });
    return park(LEASE_MS);
  }
  if (await deadRow(tenantId, webhookId, mine, r)) c.out.dead++;
  return park(LEASE_MS);
}
/** ครั้งที่ 5 ล้ม: แถว DEAD + failCount+1 · ครบ 3 เหตุติดกัน ⇒ ปิดฮุค + แถวค้างของฮุค = DEAD CLOSED (tx เดียว) */
async function deadRow(tenantId: string, webhookId: string, mine: { id: string; tenantId: string; status: { in: string[] }; attempts: number }, r: SendResult): Promise<boolean> {
  const res = await agencyTx(tenantId, async (tx) => {
    const n = await tx.agentWebhookDelivery.updateMany({ where: mine, data: { status: "DEAD", lastError: r.error, responseCode: r.code, nextAttemptAt: null } });
    if (n.count !== 1) return { dead: false, closed: false };
    const at = new Date();
    const h = await tx.$queryRaw<{ failCount: number; active: boolean }[]>`
      UPDATE "AgentWebhook" SET "failCount" = "failCount" + 1, "updatedAt" = ${at} WHERE "id" = ${webhookId} AND "tenantId" = ${tenantId} RETURNING "failCount", "active"`;
    if (!h[0]?.active || h[0].failCount < DISABLE_AFTER) return { dead: true, closed: false };
    await tx.agentWebhook.updateMany({ where: { id: webhookId, tenantId }, data: { active: false, disabledAt: at } });
    await tx.agentWebhookDelivery.updateMany({ where: { tenantId, webhookId, status: { in: OPEN }, nextAttemptAt: { not: null } }, data: { status: "DEAD", lastError: "CLOSED", nextAttemptAt: null } });
    return { dead: true, closed: true };
  });
  if (res.closed) await logOps("WARN", SRC, `ปิด webhook ของเอเจนซี่อัตโนมัติ — ส่งไม่ถึงติดกัน ${DISABLE_AFTER} เหตุ`, { tenantId, detail: `hook=${webhookId}` });
  return res.dead;
}
