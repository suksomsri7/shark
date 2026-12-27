// ops/settings.ts — หน้า "บอร์ดงาน › ตั้งค่า": การแจ้งเตือนของฉัน (K2.11) · การเชื่อมต่อ (K3.2) · คีย์ API (K1.15) — เปิดผ่านทะเบียนใน K2b

import { z } from "zod";
import { KanbanNotFoundError } from "../../access";
import { assertCanManageKanbanKeys, issueKanbanApiKey, KANBAN_BUNDLE_IDS, KEY_NOT_IN_SYSTEM_TH, listKanbanApiKeys, revokeKanbanApiKey } from "../../api-keys";
import { getIntegrations, INTEGRATION_KEYS, listTaskTargetBoards, setIntegrations, type IntegrationKey, type IntegrationsPatch, type KanbanIntegrations } from "../../integrations";
import { assertBoardRole } from "../../members";
import { getUserPreferences, setUserPreferences } from "../../preferences";
import { listBoardsFor } from "../../service";
import type { ApiActor } from "@/lib/api/actor";
import { kanbanActorOf, kanbanCtxOf } from "../actor";
import { hideNotFound, requirePerson } from "../guards";
import { defineKanbanOp, type ApiOp } from "../op";

// ───────────────────────── การแจ้งเตือนของฉัน ─────────────────────────
// 🔴 ค่านี้เก็บที่ `User.prefs` = ของ "คน" ใช้ทุกร้านที่เขาอยู่ ⇒ คีย์ของร้านหนึ่งต้องเปลี่ยน/อ่านไม่ได้ (แม้รู้ผู้ออกคีย์)
//    ไม่มีช่อง userId ใน input — ตั้งได้เฉพาะของผู้เรียกเอง

const mePerson = (actor: ApiActor): string =>
  requirePerson(actor, "person_required", "ค่าการแจ้งเตือนเป็นของแต่ละคน ต้องทำด้วยบัญชีของตัวเอง คีย์ API ทำแทนไม่ได้", "Notification settings belong to a person and need that person's own account. API keys cannot read or change them.");

const settingsNotifyGet = defineKanbanOp({
  id: "settings.notify.get",
  method: "GET",
  path: "/settings/notifications",
  kind: "read",
  action: "kanban.board.read",
  summary: "The caller's own task board e-mail settings. Belongs to a person and applies in every shop they work in, so API keys get 403 person_required.",
  label: "ดูการแจ้งเตือนของฉัน",
  test: "NK2B-8.S1",
  async handler({ actor }) {
    const p = await getUserPreferences(mePerson(actor));
    return { emailMode: p.kanbanEmailMode, digest: p.kanbanDigest };
  },
});

const settingsNotifySet = defineKanbanOp({
  id: "settings.notify.set",
  method: "PATCH",
  path: "/settings/notifications",
  kind: "write",
  action: "kanban.board.read",
  summary: "Change the caller's own task board e-mail settings. Fields that are not sent keep their value. API keys get 403 person_required.",
  label: "ตั้งการแจ้งเตือนของฉัน",
  input: z
    .object({
      emailMode: z.enum(["OFF", "HOURLY", "INSTANT"]).optional().describe("Notification e-mails: OFF, HOURLY (one bundle per hour) or INSTANT."),
      digest: z.enum(["OFF", "DAILY", "WEEKLY"]).optional().describe("Work summary e-mail: overdue, due today, due this week and newly assigned cards. Covers cards assigned to the caller and cards they watch directly, not every card of a watched board or column."),
    })
    .strict()
    .refine((v) => v.emailMode !== undefined || v.digest !== undefined, "Send emailMode or digest."),
  test: "NK2B-8.S1",
  async handler({ actor, input }) {
    const p = await setUserPreferences(mePerson(actor), {
      ...(input.emailMode ? { kanbanEmailMode: input.emailMode } : {}),
      ...(input.digest ? { kanbanDigest: input.digest } : {}),
    });
    return { emailMode: p.kanbanEmailMode, digest: p.kanbanDigest };
  },
});

// ───────────────────────── การเชื่อมต่อ ─────────────────────────

type Target = { enabled?: boolean; boardId?: string | null; columnId?: string | null };

/** บอร์ดที่ผู้เรียกมองเห็น (รวมที่เก็บเข้าคลัง) */
const visibleBoardIds = async (actor: ApiActor): Promise<Set<string>> => new Set((await listBoardsFor(kanbanCtxOf(actor), kanbanActorOf(actor), true)).map((b) => b.id));

/** ผลที่คืน: ค่าสวิตช์ + บอร์ดที่ผู้เรียกตั้งเป็นปลายทางได้ · ปลายทางที่ผู้เรียกมองไม่เห็น = null + ชื่อสวิตช์ใน `hiddenTargets` */
async function integrationsView(actor: ApiActor, raw: KanbanIntegrations) {
  const ctx = kanbanCtxOf(actor);
  const self = kanbanActorOf(actor);
  const [ids, targets] = await Promise.all([visibleBoardIds(actor), listTaskTargetBoards(ctx, self, "ADMIN")]);
  const hiddenTargets: IntegrationKey[] = [];
  const integrations: KanbanIntegrations = { ...raw };
  for (const k of INTEGRATION_KEYS) {
    const t: Target = raw[k];
    if (!t.boardId || ids.has(t.boardId)) continue;
    hiddenTargets.push(k);
    Object.assign(integrations, { [k]: { ...t, boardId: null, ...("columnId" in t ? { columnId: null } : {}) } });
  }
  return { integrations, hiddenTargets, boards: targets.map((b) => ({ id: b.id, name: b.name, columns: b.columns })) };
}

const settingsIntegrationsGet = defineKanbanOp({
  id: "settings.integrations.get",
  method: "GET",
  path: "/settings/integrations",
  kind: "read",
  action: "kanban.board.read",
  summary: "The switches that let other parts of the shop create or close cards (chat, forms, approvals, accounting documents, leave, voided sales, e-mail), with their target board and column, plus the boards the caller may choose as a target. A target board the caller cannot see is returned as null and its switch is named in hiddenTargets.",
  label: "ดูการเชื่อมต่อของบอร์ดงาน",
  test: "NK2B-9.S1",
  async handler({ actor }) {
    return integrationsView(actor, await getIntegrations(actor.tenantId, actor.systemId));
  },
});

const enabled = z.boolean().optional();
const boardId = z.string().min(1).max(40).nullable().optional().describe("Target board. The caller must have the ADMIN role on it. null clears it, except for a switch listed in hiddenTargets: there null keeps the current target.");
const columnId = z.string().min(1).max(40).nullable().optional().describe("Target column on that board; send it together with boardId. Changing boardId without columnId clears the column (cards then go to the first column).");
const withColumn = { enabled, boardId, columnId };
const COLUMN_NEEDS_BOARD = { message: "Send boardId together with columnId.", path: ["columnId"] };
const columnHasBoard = (v: Target) => !v.columnId || !!v.boardId;

const integrationsInput = z
  .object({
    openTaskFromChat: z.object({ ...withColumn, unassignedMinutes: z.number().int().min(1).max(10_080).nullable().optional().describe("Open a card when a chat has had no owner for this many minutes.") }).strict().refine(columnHasBoard, COLUMN_NEEDS_BOARD),
    cardFromForm: z.object(withColumn).strict().refine(columnHasBoard, COLUMN_NEEDS_BOARD),
    cardFromApproval: z.object({ enabled, boardId }).strict(),
    closeCardOnDocApproved: z.object({ enabled }).strict(),
    cardOnLeave: z.object({ enabled, boardId }).strict(),
    cardOnVoidedSale: z.object({ enabled, boardId, minSatang: z.number().int().min(0).max(1_000_000_000).nullable().optional().describe("Only bills of at least this amount, in satang.") }).strict(),
    cardFromEmail: z.object({ enabled, boardId }).strict(),
  })
  .partial()
  .strict()
  .refine((v) => Object.values(v).some((x) => x !== undefined), "Send at least one switch.");

/** บอร์ดปลายทางก่อน→หลังของคำสั่งหนึ่งครั้ง — ฝากจาก handler ให้ `auditExtra` (ได้ `input` ก้อนเดียวกัน) โดยไม่เพิ่มช่องในคำตอบ */
const targetChanges = new WeakMap<object, Record<string, { from: string | null; to: string | null }>>();

const settingsIntegrationsSet = defineKanbanOp({
  id: "settings.integrations.set",
  method: "PATCH",
  path: "/settings/integrations",
  kind: "write",
  action: "kanban.automation.manage",
  summary: "Change the integration switches. Only the fields that are sent change. Everything is checked first: if any target board or column is refused, nothing is saved. Requires the shop owner or the kanban.automation.manage permission, and the ADMIN role on the target board of every switch that is turned on or edited, including a target that was set earlier. Turning a switch off does not need that role. Sending back what GET returned changes nothing: targets the caller cannot see are kept.",
  label: "ตั้งการเชื่อมต่อของบอร์ดงาน",
  input: integrationsInput,
  test: "NK2B-9.S1",
  // ค่าที่เปลี่ยนไม่มีประวัติที่อื่น ⇒ จดชื่อสวิตช์ + ที่เปิด/ปิด + id บอร์ดปลายทางก่อน→หลัง (ไม่จดยอดเงิน/ที่อยู่อีเมล)
  auditExtra: ({ input }) => {
    const sent = Object.entries(input as Record<string, Target>);
    return { switches: sent.map(([k]) => k), enabled: Object.fromEntries(sent.filter(([, t]) => t.enabled !== undefined).map(([k, t]) => [k, t.enabled])), boards: targetChanges.get(input as object) ?? {} };
  },
  async handler({ actor, input }) {
    const ctx = kanbanCtxOf(actor);
    const current = await getIntegrations(actor.tenantId, actor.systemId);
    const visible = await visibleBoardIds(actor);
    const patch: Partial<Record<IntegrationKey, Target>> = {};
    const mustAdmin = new Set<string>();
    for (const k of INTEGRATION_KEYS) {
      const sent: Target | undefined = input[k];
      if (!sent) continue;
      const was: Target = current[k];
      const next: Target = { ...sent };
      // W2: ผู้เรียกอ่านปลายทางที่มองไม่เห็นได้เป็น null ⇒ null ที่ส่งกลับมา = "ไม่ได้แตะ" ไม่ใช่คำสั่งล้าง
      if (was.boardId && !visible.has(was.boardId) && !next.boardId) {
        delete next.boardId;
        delete next.columnId;
      }
      // เปลี่ยนบอร์ดโดยไม่บอกคอลัมน์: service merge ทีละช่อง ⇒ คอลัมน์ของบอร์ดเก่าจะค้างอยู่กับบอร์ดใหม่
      if ("columnId" in was && next.boardId !== undefined && next.columnId === undefined) next.columnId = null;
      // W1: ผลสุดท้ายยังชี้ไปบอร์ดเดิม ⇒ ต้องเป็นผู้ดูแลบอร์ดนั้นเหมือนเลือกเอง · ยกเว้นปิดสวิตช์ (เท่าเว็บ) และค่าที่เท่าเดิมทุกช่อง
      const target = next.boardId === undefined ? was.boardId : next.boardId;
      const edits = Object.entries(next).some(([f, v]) => v !== undefined && v !== (was as Record<string, unknown>)[f] && !(f === "enabled" && v === false));
      if (target && (next.boardId || edits)) mustAdmin.add(target);
      // เปิดสวิตช์: ส่งบอร์ด/คอลัมน์เดิมไปด้วยแบบปุ่มเว็บ ⇒ service ตรวจซ้ำว่าทั้งคู่ยังใช้งานอยู่
      if (target && next.enabled && !was.enabled && next.boardId === undefined) {
        next.boardId = target;
        if ("columnId" in was && next.columnId === undefined) next.columnId = was.columnId;
      }
      patch[k] = next;
    }
    // service เดิมบอก "ต้องเป็นผู้ดูแลบอร์ด" กับบอร์ดที่ผู้เรียกมองไม่เห็น (= ยืนยันว่ามีบอร์ดนั้น) ⇒ ตรวจบทบาทที่นี่ก่อน: มองไม่เห็น/ร้านอื่น/ไม่มี = 404 เดียวกัน
    for (const id of mustAdmin) await hideNotFound("ไม่พบบอร์ดปลายทาง", () => assertBoardRole(ctx, id, "ADMIN"));
    const saved = await setIntegrations(ctx, kanbanActorOf(actor), patch as IntegrationsPatch);
    const targetOf = (v: KanbanIntegrations, k: IntegrationKey) => (v[k] as Target).boardId ?? null;
    targetChanges.set(input, Object.fromEntries(INTEGRATION_KEYS.filter((k) => input[k] && "boardId" in current[k]).map((k) => [k, { from: targetOf(current, k), to: targetOf(saved, k) }])));
    return integrationsView(actor, saved);
  },
});

// ───────────────────────── คีย์ API ─────────────────────────
// 🔴 คีย์ออก/เพิกถอน/ดูรายการคีย์ไม่ได้ ไม่ว่าจะติ๊กสิทธิ์อะไรไว้ (คีย์ที่หลุดต้องไม่ต่ออายุตัวเองหรือตัดคีย์อื่นได้)
//    ⇒ `requirePerson` เป็นบรรทัดแรกของทั้ง 3 op · จากนั้นด่าน 2 ชั้นเดียวกับหน้าเว็บ (`assertCanManageKanbanKeys`)
//    · เรียกได้เฉพาะเมื่อผู้เรียกเป็นคน (ทางเข้าแอป / คนกดยืนยันข้อเสนอ) — REST วันนี้มีแต่คีย์ จึงได้ 403 เสมอ

const KEY_ACTION = "kanban.board.member.manage";
const keyPerson = (actor: ApiActor): string =>
  requirePerson(actor, "human_confirmation_required", "คีย์ API จัดการคีย์ด้วยกันเองไม่ได้ — ต้องให้คนในร้านทำในแอปหรือหน้าตั้งค่า", "API keys cannot list, create or revoke API keys. A person in the shop must do this in the app or on the settings page.");

const settingsApiKeysList = defineKanbanOp({
  id: "settings.apiKeys.list",
  method: "GET",
  path: "/settings/api-keys",
  kind: "read",
  action: KEY_ACTION,
  summary: "Active API keys of this task board system: name, first characters, permission set, expiry and last use. Never returns a key itself. Only for people; API keys get 403 human_confirmation_required.",
  label: "รายการคีย์ API ของบอร์ดงาน",
  test: "NK2B-10.S3",
  async handler({ actor }) {
    keyPerson(actor);
    return listKanbanApiKeys(actor.tenantId, actor.systemId);
  },
});

const settingsApiKeysCreate = defineKanbanOp({
  id: "settings.apiKeys.create",
  method: "POST",
  path: "/settings/api-keys",
  kind: "write",
  action: KEY_ACTION,
  summary: "Create an API key bound to this task board system. rawKey is shown once and cannot be read again. Needs kanban.board.member.manage and api.key.create. Only for people; API keys get 403 human_confirmation_required.",
  label: "สร้างคีย์ API ของบอร์ดงาน",
  input: z
    .object({
      name: z.string().trim().min(1).max(120).describe("Name to recognise the key by."),
      bundle: z.enum(KANBAN_BUNDLE_IDS).optional().describe("Permission set. Default kanban-read."),
      ttlDays: z.number().int().min(0).max(3650).optional().describe("Days until the key expires. Default 365, 0 = never."),
    })
    .strict(),
  test: "NK2B-10.S1",
  replaySecrets: ["rawKey"],
  async handler({ actor, input }) {
    const userId = keyPerson(actor);
    assertCanManageKanbanKeys(actor.membership, "api.key.create");
    const r = await issueKanbanApiKey({ tenantId: actor.tenantId, systemId: actor.systemId, userId }, input);
    if (!r.ok) throw new Error(r.reason);
    return { id: r.id, name: input.name, prefix: r.prefix, scopes: r.scopes, expiresAt: r.expiresAt?.toISOString() ?? null, rawKey: r.rawKey };
  },
});

const settingsApiKeysRevoke = defineKanbanOp({
  id: "settings.apiKeys.revoke",
  method: "DELETE",
  path: "/settings/api-keys/{id}",
  kind: "danger",
  action: KEY_ACTION,
  summary: "Revoke an API key of this task board system. It stops working at once and cannot be restored. Keys that belong to the whole shop or to another system are 404 here. Needs kanban.board.member.manage and api.key.revoke. Only for people; API keys get 403 human_confirmation_required.",
  label: "เพิกถอนคีย์ API ของบอร์ดงาน",
  input: z.object({ reason: z.string().min(5).describe("Why the key is being revoked. Stored in the audit log.") }).strict(),
  test: "NK2B-10.S1r",
  async handler({ actor, params }) {
    const userId = keyPerson(actor);
    assertCanManageKanbanKeys(actor.membership, "api.key.revoke");
    const r = await revokeKanbanApiKey({ tenantId: actor.tenantId, systemId: actor.systemId, userId }, params.id!);
    if (!r.ok) throw r.reason === KEY_NOT_IN_SYSTEM_TH ? new KanbanNotFoundError("ไม่พบคีย์นี้ในระบบบอร์ดงานนี้") : new Error(r.reason);
    return { ok: true, keyId: params.id! };
  },
});

export const SETTINGS_OPS: ApiOp[] = [
  settingsNotifyGet,
  settingsNotifySet,
  settingsIntegrationsGet,
  settingsIntegrationsSet,
  settingsApiKeysList,
  settingsApiKeysCreate,
  settingsApiKeysRevoke,
];
