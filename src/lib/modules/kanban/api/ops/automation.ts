// ops/automation.ts — op ของ "กฎอัตโนมัติ" ของบอร์ด (K2.9 · เปิดผ่าน REST ใน K2.12)
//
// 🔴 `automation.ts` ตรวจสิทธิ์เองครบแล้ว (`assertRuleAdmin` = ADMIN ของบอร์ด **และ** คีย์
//    `kanban.automation.manage` — สองชั้นจริง ๆ ดูหัวไฟล์ automation.ts) ⇒ ไม่ต้องตรวจซ้ำที่นี่
// 🔴 เงื่อนไข/การกระทำของกฎ (`conditions`/`actions`) เป็น discriminated union ที่ซับซ้อน — สคีมาที่นี่รับ
//    แบบหลวม (`z.record`) แล้วปล่อยให้ `automation.ts#parseRuleInput` ตรวจซ้ำอย่างเข้มด้วย zod ของตัวเอง
//    (ข้อความ error ไทยเดิมเป๊ะ ๆ ไม่ต้องเขียนซ้ำที่นี่)

import { z } from "zod";
import { ApiError, nothingWritten } from "@/lib/api/respond";
import { isSafeUserMessage } from "@/lib/core/errors";
import {
  assertButtonRunnable,
  buttonCardIsMirror,
  createRule,
  deleteRule,
  describeAction,
  dryRun,
  listRules,
  listRunsPage,
  runButton,
  type SkippedStep,
  toggleRule,
  updateRule,
  usageThisMonth,
  withoutNotices,
  type KanbanRuleAction,
} from "../../automation";
import { maskRuleUrls } from "../../webhook-mask";
import { isAssistantCaller, kanbanActorOf, kanbanCtxOf } from "../actor";
import { commentText, commentTexts } from "../../people";
import { assertKeyScope, hideNotFound, seesBoardMembers } from "../guards";
import type { ApiActor } from "@/lib/api/actor";
import { defineKanbanOp, type ApiOp } from "../op";
import { CARDS_OPS } from "./cards";
import { CHECKLISTS_OPS } from "./checklists";
import { COMMENTS_OPS } from "./comments";

const RULE_KINDS = ["RULE", "CARD_BUTTON", "BOARD_BUTTON", "SCHEDULED", "DUE_DATE"] as const;

/** ผลของ op ที่ผ่านด่านผู้ดูแลแล้ว: คน/คีย์ = เดิมทุกไบต์ · ผู้ช่วย AI = ปิดบัง URL */
const forCaller = <T>(actor: ApiActor, value: T, actions: unknown): T => (isAssistantCaller(actor) ? maskRuleUrls(value, actions) : value);

/** ก้อนซอด (shape) ของกฎ ใช้ร่วมกันระหว่าง create/dryRun — ไม่ใช่ ZodObject (spread เข้า `.object()` ทีหลัง) */
const ruleBodyShape = {
  name: z.string().trim().min(1).max(120).describe("Rule name."),
  kind: z.enum(RULE_KINDS).describe("RULE (fires on an event) · CARD_BUTTON · BOARD_BUTTON · SCHEDULED (Thai-time cron subset) · DUE_DATE (N days before/after a card's due date)."),
  event: z.string().max(80).optional().describe("Required when kind is RULE — one of the task board events (GET /boards/{id} does not list them; see the app's rule builder or the docs)."),
  scheduleCron: z.string().max(80).optional().describe("Required when kind is SCHEDULED — subset of cron: 'minute hour * * weekdays', for example '0 8 * * 3' (every Wednesday 08:00 Thai time)."),
  dueOffsetDays: z.number().int().min(-30).max(30).optional().describe("Required when kind is DUE_DATE — negative = before the due date, positive = after."),
  conditions: z
    .array(z.record(z.string(), z.unknown()))
    .max(20)
    .optional()
    .describe("Extra AND conditions on top of the trigger, for example { field: 'label', op: 'has', value: '<labelId>' }."),
  actions: z
    .array(z.record(z.string(), z.unknown()))
    .min(1)
    .describe("What the rule does, for example [{ type: 'move_column', params: { columnId: '<columnId>' } }]. At least one action."),
};

const automationRulesList = defineKanbanOp({
  id: "automation.rules.list",
  method: "GET",
  path: "/boards/{id}/automation/rules",
  kind: "read",
  // ใครเห็นบอร์ดอ่านได้ · ที่อยู่เว็บฮุคเหลือแค่โดเมน เว้นแต่คนที่ตั้งกฎได้ (`listRules` + `webhook-mask.ts`) · ผู้ช่วย = ปิดเสมอ
  action: "kanban.board.read",
  summary: "List the automation rules of a board with their plain-language sentence, whether they are enabled, and how many times each ran this month. Webhook addresses are cut down to their domain unless the caller has the ADMIN role on the board and the automation.manage permission (a key needs both kanban.board.member.manage and kanban.automation.manage); assistant tools always get the domain only.",
  label: "รายการกฎอัตโนมัติ",
  tool: { name: "kanban_list_rules", hint: "Use this to answer 'what automations does this board have' or to find a rule's id before toggling it." },
  test: "K2.12-S3.1",
  async handler({ actor, params }) {
    const ctx = kanbanCtxOf(actor);
    return listRules(ctx, kanbanActorOf(actor), params.id!, { hideWebhooks: isAssistantCaller(actor) });
  },
});

const automationRulesCreateInput = z.object(ruleBodyShape).strict();

const automationRulesCreate = defineKanbanOp({
  id: "automation.rules.create",
  method: "POST",
  path: "/boards/{id}/automation/rules",
  kind: "write",
  action: "kanban.automation.manage",
  summary: "Create an automation rule on a board. Requires the ADMIN role on that board and the automation.manage permission.",
  label: "สร้างกฎอัตโนมัติ",
  input: automationRulesCreateInput,
  test: "K2.12-S3.1",
  async handler({ actor, params, input }) {
    const ctx = kanbanCtxOf(actor);
    // 🔴 ไม่คืน tenantId/systemId — กติกาข้อ 2 ของ serialize.ts (K3b)
    const { tenantId: _t, systemId: _s, ...rule } = await createRule(ctx, kanbanActorOf(actor), { ...input, boardId: params.id! });
    return forCaller(actor, rule, rule.actions);
  },
});

const automationRulesToggleInput = z.object({ enabled: z.boolean().describe("true = turn the rule on, false = turn it off without deleting it.") }).strict();

const automationRulesToggle = defineKanbanOp({
  id: "automation.rules.toggle",
  method: "PUT",
  path: "/automation/rules/{id}/toggle",
  kind: "write",
  action: "kanban.automation.manage",
  summary: "Turn an automation rule on or off.",
  label: "เปิด/ปิดกฎอัตโนมัติ",
  input: automationRulesToggleInput,
  test: "K2.12-S3.1",
  async handler({ actor, params, input }) {
    const ctx = kanbanCtxOf(actor);
    const rule = await hideNotFound(RULE_NOT_FOUND_TH, () => toggleRule(ctx, kanbanActorOf(actor), params.id!, input.enabled));
    return { ok: true, ruleId: rule.id, enabled: rule.enabled };
  },
});

const automationRulesDryRunInput = z
  .object({
    ...ruleBodyShape,
    days: z.number().int().min(1).max(365).optional().describe("How many days back (RULE) or forward (DUE_DATE) to look for matching cards. Default 30."),
  })
  .strict();

const automationRulesDryRun = defineKanbanOp({
  id: "automation.rules.dryRun",
  method: "POST",
  path: "/boards/{id}/automation/rules/dry-run",
  // อ่านอย่างเดียว: ตรวจว่ากฎ (ที่ยังไม่บันทึก) จะจับการ์ดใบไหนบ้าง — ไม่เขียนอะไรลง DB
  kind: "read",
  action: "kanban.automation.manage",
  summary: "Preview which existing cards a not-yet-saved rule would match, and what it would do to them. Nothing is written.",
  label: "ทดลองรันกฎก่อนบันทึก",
  input: automationRulesDryRunInput,
  test: "K2.12-S3.1",
  async handler({ actor, params, input }) {
    const ctx = kanbanCtxOf(actor);
    const { days, ...rule } = input;
    return forCaller(actor, await dryRun(ctx, kanbanActorOf(actor), { ...rule, boardId: params.id! }, days !== undefined ? { days } : undefined), rule.actions);
  },
});

// ───────────────────────── K2a: แก้/ลบกฎ · บันทึกการทำงาน · กดปุ่ม ─────────────────────────

const RULE_NOT_FOUND_TH = "ไม่พบกฎอัตโนมัตินี้";

const automationRulesUpdateInput = z
  .object(ruleBodyShape)
  .partial()
  .strict()
  .refine((v) => Object.values(v).some((x) => x !== undefined), "Send at least one field to change.");

const automationRulesUpdate = defineKanbanOp({
  id: "automation.rules.update",
  method: "PATCH",
  path: "/automation/rules/{id}",
  kind: "write",
  action: "kanban.automation.manage",
  summary: "Change an automation rule. Fields that are not sent keep their value, and the whole rule is validated again. Requires the ADMIN role on the board and the automation.manage permission.",
  label: "แก้ไขกฎอัตโนมัติ",
  input: automationRulesUpdateInput,
  test: "NK2A-2.S1",
  async handler({ actor, params, input }) {
    const r = await hideNotFound(RULE_NOT_FOUND_TH, () => updateRule(kanbanCtxOf(actor), kanbanActorOf(actor), params.id!, input));
    // 🔴 ไม่คืนแถวดิบ (tenantId/systemId) — กติกาข้อ 2 ของ serialize.ts
    const out = {
      id: r.id,
      boardId: r.boardId,
      name: commentText(r.name),
      kind: r.kind,
      event: r.event || null,
      enabled: r.enabled,
      // ช่องที่ผู้เรียกไม่ได้ส่งมาคือข้อความเดิมในฐาน — กติกาเดียวกับ `listRules` (K4b R1)
      conditions: commentTexts(r.conditions),
      actions: commentTexts(r.actions),
      scheduleCron: r.scheduleCron,
      dueOffsetDays: r.dueOffsetDays,
    };
    return forCaller(actor, out, r.actions);
  },
});

const automationRulesDelete = defineKanbanOp({
  id: "automation.rules.delete",
  method: "DELETE",
  path: "/automation/rules/{id}",
  kind: "danger",
  action: "kanban.automation.manage",
  summary: "Delete an automation rule for good. Its past runs stay in the run log. To stop a rule without losing it, turn it off instead.",
  label: "ลบกฎอัตโนมัติ",
  input: z.object({ reason: z.string().min(5).describe("Why the rule is being deleted. Stored in the audit log.") }).strict(),
  test: "NK2A-3.S1",
  async handler({ actor, params }) {
    await hideNotFound(RULE_NOT_FOUND_TH, () => deleteRule(kanbanCtxOf(actor), kanbanActorOf(actor), params.id!));
    return { ok: true, ruleId: params.id! };
  },
});

const automationRunsList = defineKanbanOp({
  id: "automation.runs.list",
  method: "GET",
  path: "/boards/{id}/automation/runs",
  kind: "read",
  action: "kanban.automation.manage",
  summary: "Run log of a board's automation rules, newest first, with this month's usage against the quota. A rule that cannot create its new card because the target board or column is archived is always `FAILED`, and none of its steps is done: the targets are checked before the first step. `skippedSteps` is true when some step (a notification nobody could receive) was passed over: on an `OK` run `detail` says which and why, on a `FAILED` run `detail` gives the failure first and only the numbers of the skipped steps after it (in Thai). `morningNotice` is set when a rule ran in the nightly round before the shop's morning: because a repeating task created its card, because a card was overdue or reached a due date rule's day, or because another rule of that same night created, moved or completed the card. Its notify steps wait for the shop's morning while every other step runs at once. `waiting` = not sent yet, `sent` = sent in the morning to at least one person (`detail` says so when the rest did not get it), `notSent` = not sent (`detail` says why, for example the card was finished or its due date was moved first). Notices still waiting at the shop's evening (when its quiet hours for messages start, 21:00 by default) are given up: `status` becomes `FAILED` and `detail` says so. Otherwise null. For an API key whose creator cannot open the board `skippedSteps` and `morningNotice` are always null and `detail` leaves out which notifications were sent, put off or passed over. Requires the ADMIN role on the board.",
  label: "บันทึกการทำงานของกฎอัตโนมัติ",
  input: z
    .object({
      take: z.coerce.number().int().min(1).max(200).optional().describe("How many runs to return. Default 50."),
      cursor: z.string().max(200).optional().describe("`nextCursor` of the previous page."),
    })
    .strict(),
  test: "NK2A-4.S1",
  async handler({ actor, params, input }) {
    const ctx = kanbanCtxOf(actor);
    // ด่านสิทธิ์อยู่ใน listRunsPage — ต้องผ่านก่อนจึงอ่านโควตา
    const page = await listRunsPage(ctx, kanbanActorOf(actor), params.id!, { take: input.take, cursor: input.cursor ?? null });
    const sees = await seesBoardMembers(actor, params.id!);
    return {
      items: page.items.map((r) => ({ ...r, ...(sees ? {} : { detail: (r.detail && withoutNotices(r.detail)) || null, skippedSteps: null, morningNotice: null }), createdAt: r.createdAt.toISOString() })),
      nextCursor: page.nextCursor,
      usage: await usageThisMonth(ctx, params.id!),
    };
  },
});

/**
 * การกระทำของกฎ → op ที่ทำสิ่งเดียวกันตรง ๆ (R2) — คีย์ API กดปุ่มได้ต่อเมื่อถือสิทธิ์ของ op นั้นครบทุกการกระทำ
 * สิทธิ์อ่านจาก `op.action` ของทะเบียนจริง ไม่พิมพ์ซ้ำ ⇒ op ตรงเปลี่ยนสิทธิ์เมื่อไร ปุ่มเปลี่ยนตาม
 * `null` = ไม่มี op ตรงเทียบได้ (แจ้งเตือนพนักงาน · เปิดคำขออนุมัติ · ยิงข้อมูลออกนอกระบบ) ⇒ `kanban.automation.manage`
 */
const DIRECT_OP: Record<KanbanRuleAction["type"], string | null> = {
  move_column: "cards.move",
  add_label: "cards.labels.set",
  remove_label: "cards.labels.set",
  assign: "cards.assignees.set",
  unassign_all: "cards.assignees.set",
  set_due: "cards.setDue",
  add_checklist: "checklists.create",
  archive: "cards.archive",
  comment: "comments.create",
  create_card: "cards.create",
  notify: null,
  open_approval: null,
  webhook: null,
};
const DIRECT_OP_BY_TYPE = new Map<string, string | null>(Object.entries(DIRECT_OP));
const DIRECT_SCOPES = new Map([...CARDS_OPS, ...CHECKLISTS_OPS, ...COMMENTS_OPS].map((op) => [op.id, op.action]));

/** ป้ายของขั้นเว็บฮุคใน `AutomationRun.detail` (คำแรกของ `describeAction`) */
const WEBHOOK_LABEL = describeAction({ type: "webhook", params: { url: "" } }).split(" ")[0];

/** สิทธิ์ที่คีย์ต้องมีเพื่อให้ปุ่มทำการกระทำนี้ · ชนิดที่ไม่รู้จัก/เพิ่มทีหลัง = ปิดไว้ก่อน */
export function scopeForAction(type: string | undefined): string {
  const opId = DIRECT_OP_BY_TYPE.get(type ?? "");
  return (opId ? DIRECT_SCOPES.get(opId) : undefined) || "kanban.automation.manage";
}

/**
 * ข้อความที่ `runButton` โยนเมื่อขั้นหนึ่งล้ม = `AutomationRun.detail` ซึ่งต่อท้ายด้วย error ดิบ (ชั้นเครือข่าย/ฐานข้อมูล)
 * บอกผู้กดแค่ขั้นที่ล้ม + เหตุผลเฉพาะที่เป็นข้อความของเราเอง · เว็บฮุคไม่บอกเหตุเลย (อาจมีโฮสต์/IP ปลายทาง)
 * คืน `null` = ไม่ใช่ข้อความรูปนี้ · รายละเอียดเต็มอยู่ที่ `automation.runs.list` (ADMIN)
 */
export function buttonStepMessage(detail: string): string | null {
  const m = /^การกระทำที่ (\d+) \(([^)]*)\): ([\s\S]*)$/.exec(detail);
  if (!m) return null;
  const why = m[3]!;
  const ours = m[2] !== WEBHOOK_LABEL && isSafeUserMessage(why) && !/[\r\n`]/.test(why);
  return `ปุ่มทำงานไม่สำเร็จที่การกระทำที่ ${m[1]}${ours ? ` — ${why}` : " — ให้ผู้ดูแลบอร์ดดูรายละเอียดในบันทึกการทำงานของกฎ"}`;
}

/** การกระทำที่อ่าน/แทนที่ผู้รับผิดชอบหรือป้ายทั้งชุด — ใช้กับการ์ดสะท้อนไม่ได้ */
const TOUCHES_PEOPLE_OR_LABELS = new Set<string>(["assign", "unassign_all", "add_label", "remove_label"] satisfies KanbanRuleAction["type"][]);

const automationButtonsRun = defineKanbanOp({
  id: "automation.buttons.run",
  method: "POST",
  path: "/automation/buttons/{id}/run",
  kind: "write",
  action: "kanban.card.update",
  summary: "Press an automation button (a rule of kind CARD_BUTTON or BOARD_BUTTON). The caller is recorded as the person who did it. Requires the EDITOR role on the board. If one step fails, the steps before it stay done and the answer names the step; the full reason is in the run log. When the board or column of a card to create is archived or gone, the button answers 422 before the first step and does nothing: this card is not moved, finished or archived. A notification nobody can receive because they cannot open this board is passed over and listed in `skipped` (`step` counts from 1, with the reason in Thai); the other steps still run. For an API key whose creator cannot open the board `skipped` is always null. A mirrored card is refused (409, nothing changed) when the button changes assignees or labels: run it on the source card. A key also needs the scope of every action in the rule (for example kanban.card.delete when the button archives), and kanban.automation.manage when the rule notifies people, opens an approval request or calls a webhook; otherwise 403 and nothing runs.",
  label: "กดปุ่มอัตโนมัติ",
  input: z.object({ cardId: z.string().min(1).max(40).optional().describe("Card to act on. Required for CARD_BUTTON, ignored for BOARD_BUTTON.") }).strict(),
  test: "NK2A-1.S1",
  async handler({ actor, params, input }) {
    const ctx = kanbanCtxOf(actor);
    const self = kanbanActorOf(actor);
    const { boardId, enabled, onCard, actions } = await hideNotFound(RULE_NOT_FOUND_TH, () => assertButtonRunnable(ctx, self, params.id!));
    assertKeyScope(actor, ...actions.map((a) => scopeForAction(a.type)));
    if (!enabled) throw new ApiError(409, "state_conflict", "ปุ่มนี้ถูกปิดใช้งานอยู่", "This button is turned off.");
    // ตัวสะท้อน: กฎอ่านคน/ป้ายเดิมจาก id ตัวสะท้อน (ว่างเสมอ) — ติดป้ายจะแทนที่ทั้งชุดหรือล้ม · ปลดป้ายตอบสำเร็จทั้งที่ไม่ทำอะไร · มอบ/ปลดคนทำกับต้นฉบับจริงแล้ว (K3y R1/R2) แต่คงการปฏิเสธไว้ทั้งกลุ่ม
    //   ⇒ ปฏิเสธทั้งคนและคีย์ (N1) · ปุ่มเว็บเรียก `runButton` ตรง ไม่ผ่านที่นี่
    if (onCard && input.cardId && actions.some((a) => TOUCHES_PEOPLE_OR_LABELS.has(a.type ?? "")) && (await buttonCardIsMirror(ctx, params.id!, input.cardId))) {
      throw nothingWritten(new ApiError(409, "state_conflict", "การ์ดนี้เป็นการ์ดสะท้อน — ปุ่มที่แตะผู้รับผิดชอบหรือป้ายต้องกดที่ต้นฉบับ", "This card is a mirror. Buttons that change assignees or labels must be run on the source card. Nothing was changed."));
    }
    // K4b R1: ขั้นที่ข้าม = คนนั้นเปิดบอร์ดไม่ได้ ⇒ บอกเฉพาะผู้เรียกที่รู้ได้ว่าใครอยู่ในบอร์ด · ไม่บอก = null เสมอ ไม่ว่าข้ามหรือไม่
    const sees = await seesBoardMembers(actor, boardId);
    let skipped: SkippedStep[];
    try {
      ({ skipped } = await runButton(ctx, self, params.id!, input.cardId ? { cardId: input.cardId } : {}));
    } catch (e) {
      const message = e instanceof Error ? buttonStepMessage(sees ? e.message : withoutNotices(e.message)) : null;
      if (!message) throw e;
      throw new ApiError(422, "unprocessable", message, "One step of this button failed. Steps before it stay done, except when the target of a card to create is not usable or could not be checked: then no step was started. A board ADMIN can read the reason in GET /boards/{id}/automation/runs.");
    }
    return { ok: true, ruleId: params.id!, skipped: sees ? skipped : null };
  },
});

export const AUTOMATION_OPS: ApiOp[] = [
  automationRulesList,
  automationRulesCreate,
  automationRulesToggle,
  automationRulesDryRun,
  automationRulesUpdate,
  automationRulesDelete,
  automationRunsList,
  automationButtonsRun,
];
