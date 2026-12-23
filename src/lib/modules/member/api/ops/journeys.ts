// ops/journeys.ts — op ของ "journey อัตโนมัติ" (MEMBER-API §2.15 · M3.10 · บริการ M3.3 `member/journeys.ts`)
//
// 🔴 สร้างได้ 2 ทาง: จากสำเร็จรูป (`presetKey` — 6 แบบของ `JOURNEY_PRESETS`) หรือประกอบเองทั้งเส้น
//    (`trigger` + `conditions` + `actions`) — เอนจินตรวจทุกขั้นเหมือนหน้าจอ (ข้อความผิดเป็นไทยจากบริการ)
// 🔴 ปิด journey = ขั้นที่ "รอ n วัน" อยู่ถูกยกเลิกทันที (§11.6) · คำตอบบอกจำนวนที่ถูกยกเลิก
// 🔴 อ่าน = `member.promo.read` · สร้าง/แก้/เปิดปิด = `member.promo.manage`

import { z } from "zod";
import * as journeys from "../../journeys";
import { memberActorOf, memberCtxOf } from "../actor";
import { audited, defineMemberOp, type ApiOp } from "../op";
import { jsonSafe } from "../serialize";

const TEST = "M3.10-S3.3";

const triggerSchema = z
  .object({
    event: z.string().trim().min(1).max(80).describe("Trigger event, for example `member.birthday.upcoming`, `member.inactive`, `member.created`, `pos.sale.paid`."),
    params: z.record(z.string(), z.unknown()).optional().describe("Trigger parameters such as { daysBefore: 7 } or { days: 60 }."),
  })
  .strict();

const actionSchema = z
  .object({
    type: z.string().trim().min(1).max(40).describe("ISSUE_VOUCHER · SEND_LINE · SEND_EMAIL · SEND_SMS · SEND_PUSH · GIVE_POINTS · ADD_TAG · WAIT_THEN · REQUEST_REVIEW · CREATE_TASK."),
    params: z.record(z.string(), z.unknown()).optional(),
  })
  .strict();

const daysQuery = z
  .object({ days: z.coerce.number().int().min(1).max(365).optional().describe("Window in days (default 30).") })
  .strict();

const list = defineMemberOp({
  id: "journeys.list",
  method: "GET",
  path: "/journeys",
  kind: "read",
  action: "member.promo.read",
  summary: "Journeys of this member system with a Thai one-line summary and this month's results (entered, used, sales, cost, ROI).",
  label: "journey ทั้งหมด",
  tool: { name: "journey_list", hint: "Use to see which automations are running before proposing a new one." },
  test: TEST,
  async handler({ actor }) {
    const items = await journeys.listJourneys(memberCtxOf(actor), memberActorOf(actor));
    return jsonSafe({ items, total: items.length });
  },
});

const presets = defineMemberOp({
  id: "journeys.presets",
  method: "GET",
  path: "/journeys/presets",
  kind: "read",
  action: "member.promo.read",
  summary: "The ready-made journeys (birthday, new member, inactive, at risk, no show, ask for a review): key, Thai name, what it does, trigger, steps and holdout. Create one with POST /journeys { presetKey }.",
  label: "journey สำเร็จรูป",
  tool: { name: "journey_presets", hint: "Offer one of these before building a journey from scratch." },
  test: TEST,
  async handler() {
    const items = journeys.JOURNEY_PRESETS.map((p) => ({
      key: p.key,
      name: p.name,
      desc: p.desc,
      trigger: p.trigger,
      actions: p.actions.map((a) => a.type),
      holdoutPct: p.holdoutPct,
      reentryDays: p.reentryDays,
    }));
    return jsonSafe({ items, total: items.length });
  },
});

const get = defineMemberOp({
  id: "journeys.get",
  method: "GET",
  path: "/journeys/{id}",
  kind: "read",
  action: "member.promo.read",
  summary: "One journey: trigger, conditions, steps, holdout, re-entry window and whether it is enabled.",
  label: "ดู journey",
  tool: { name: "journey_get", hint: "Read one automated journey (trigger, steps, status) by its id from journey_list." },
  test: TEST,
  async handler({ actor, params }) {
    return jsonSafe(await journeys.getJourney(memberCtxOf(actor), memberActorOf(actor), params.id ?? ""));
  },
});

const create = defineMemberOp({
  id: "journeys.create",
  method: "POST",
  path: "/journeys",
  kind: "write",
  action: "member.promo.manage",
  summary: "Create a journey, either from a ready-made one (`presetKey`, optionally with `templateId` for its voucher step) or from `trigger` + `conditions` + `actions`. The journey limit of the shop's plan applies.",
  label: "สร้าง journey",
  tool: { name: "journey_create", hint: "Use to set up an automated journey such as a birthday or win-back flow, usually from a preset key (journey_presets). It is always created switched off; switching on is a separate confirmed step (journey_toggle). Needs a human to confirm.", force: { enabled: false } },
  input: z
    .object({
      presetKey: z.string().trim().max(40).optional().describe("Key from GET /journeys/presets. When sent, trigger/conditions/actions are taken from the preset."),
      templateId: z.string().trim().max(40).nullish().describe("Voucher template for the preset's voucher step. Default: the shop's first active template."),
      name: z.string().trim().min(1).max(120).optional(),
      trigger: triggerSchema.optional(),
      conditions: z.unknown().optional().describe("Segment definition (same shape as POST /segments/count). Omit for every member."),
      actions: z.array(actionSchema).max(20).optional(),
      holdoutPct: z.coerce.number().int().min(0).max(50).optional(),
      reentryDays: z.coerce.number().int().min(1).max(3650).nullish().describe("A member may enter again after this many days. Null means once in a lifetime."),
      enabled: z.boolean().optional().describe("Default true."),
    })
    .strict(),
  test: TEST,
  async handler({ actor, input }) {
    const ctx = memberCtxOf(actor);
    const who = memberActorOf(actor);
    if (input.presetKey) {
      return jsonSafe(
        await journeys.createFromPreset(ctx, who, input.presetKey, {
          templateId: input.templateId ?? null,
          name: input.name ?? null,
          enabled: input.enabled !== false,
        }),
      );
    }
    return jsonSafe(
      await journeys.createJourney(ctx, who, {
        name: input.name ?? "",
        trigger: input.trigger ?? { event: "" },
        conditions: input.conditions ?? { groups: [] },
        actions: input.actions ?? [],
        holdoutPct: input.holdoutPct ?? 0,
        reentryDays: input.reentryDays ?? null,
        enabled: input.enabled !== false,
      }),
    );
  },
});

const update = defineMemberOp({
  id: "journeys.update",
  method: "PATCH",
  path: "/journeys/{id}",
  kind: "write",
  action: "member.promo.manage",
  summary: "Change a journey. Fields you leave out keep their value. Disabling it cancels every step that is still waiting.",
  label: "แก้ journey",
  tool: { name: "journey_update", hint: "Use to change a journey's steps or name by its id. It cannot switch the journey on or off (use journey_toggle). Needs a human to confirm.", omit: ["enabled"] },
  input: z
    .object({
      name: z.string().trim().min(1).max(120).optional(),
      trigger: triggerSchema.optional(),
      conditions: z.unknown().optional(),
      actions: z.array(actionSchema).max(20).optional(),
      holdoutPct: z.coerce.number().int().min(0).max(50).optional(),
      reentryDays: z.coerce.number().int().min(1).max(3650).nullish(),
      enabled: z.boolean().optional(),
    })
    .strict(),
  test: TEST,
  async handler({ actor, params, input }) {
    const ctx = memberCtxOf(actor);
    const who = memberActorOf(actor);
    const cur = await journeys.getJourney(ctx, who, params.id ?? "");
    return jsonSafe(
      await journeys.updateJourney(ctx, who, cur.id, {
        name: input.name ?? cur.name,
        trigger: input.trigger ?? cur.trigger,
        conditions: input.conditions ?? cur.conditions,
        actions: input.actions ?? cur.actions,
        holdoutPct: input.holdoutPct ?? cur.holdoutPct,
        reentryDays: input.reentryDays !== undefined ? input.reentryDays : cur.reentryDays,
        enabled: input.enabled ?? cur.enabled,
      }),
    );
  },
});

const toggle = defineMemberOp({
  id: "journeys.toggle",
  method: "POST",
  path: "/journeys/{id}/toggle",
  kind: "write",
  action: "member.promo.manage",
  summary: "Switch a journey on or off. Off cancels every step that is still waiting (`cancelled` says how many).",
  label: "เปิด/ปิด journey",
  tool: { name: "journey_toggle", hint: "Use to switch a journey on or off by its id. Switching on starts messaging members. Needs a human to confirm.", risk: "DESTRUCTIVE" },
  input: z.object({ enabled: z.boolean() }).strict(),
  test: TEST,
  async handler({ actor, params, input }) {
    return jsonSafe(await journeys.toggleJourney(memberCtxOf(actor), memberActorOf(actor), params.id ?? "", input.enabled));
  },
});

// ชั้น 2 (M3) — สำเนาปิดไว้เสมอ ไม่มีข้อความถึงลูกค้าจนกว่าจะเปิด
const duplicate = defineMemberOp({
  id: "journeys.duplicate",
  method: "POST",
  path: "/journeys/{id}/duplicate",
  kind: "write",
  action: "member.promo.manage",
  summary: "Copy a journey with its trigger, conditions and steps. The copy is always switched off, so nothing is sent until somebody turns it on.",
  label: "ทำสำเนา journey",
  test: "M20.1-S5.1",
  async handler({ actor, params }) {
    const sourceId = params.id ?? "";
    const copy = await journeys.duplicateJourney(memberCtxOf(actor), memberActorOf(actor), sourceId);
    return audited(jsonSafe(copy), "AutomationRule", copy.id, { sourceId });
  },
});

// ชั้น 1 (M3) — ไม่เขียนอะไรเลย · POST เพราะร่าง journey ซ้อนลึก
// 🔴 `asViewer`: คนที่จำกัดสาขานับได้เฉพาะสมาชิกสาขาตน + ห้ามตั้งเงื่อนไขจากฟิลด์อ่อนไหวที่ตัวเองไม่มีสิทธิ์เห็น
//    (จำนวนที่นับได้ = คำตอบของคำถาม "ใครเป็นโรคนี้บ้าง") — หน้าเว็บเดิมไม่ส่งธงนี้
const dryRun = defineMemberOp({
  id: "journeys.dryRun",
  method: "POST",
  path: "/journeys/dry-run",
  kind: "read",
  action: "member.promo.manage",
  rate: "report",
  summary:
    "Count who would enter a journey over the last days, per step, without sending or saving anything. Send `journeyId` for a saved journey or `journey` for a draft, not both. Staff limited to some branches only get the members of those branches. Conditions on a sensitive field the caller may not see are refused (403).",
  label: "ทดลองรัน journey",
  input: z
    .object({
      journeyId: z.string().trim().min(1).max(40).optional(),
      journey: z
        .object({
          name: z.string().trim().min(1).max(120).optional(),
          trigger: triggerSchema,
          conditions: z.unknown().optional().describe("Only the full form `{ groups: [{ conditions: [{ field, op, value }] }] }`: groups are OR-ed, conditions inside a group are AND-ed. The plain list accepted by POST /segments/count is not accepted here, and choice values must match GET /segments/fields exactly. Omit for every member."),
          actions: z.array(actionSchema).max(20),
          holdoutPct: z.coerce.number().int().min(0).max(50).optional(),
          reentryDays: z.coerce.number().int().min(1).max(3650).nullish(),
        })
        .strict()
        .optional(),
      days: z.coerce.number().int().min(1).max(365).optional().describe("Window in days (default 30)."),
    })
    .strict()
    .refine((v) => (v.journeyId === undefined) !== (v.journey === undefined), { message: "ส่ง journeyId หรือ journey อย่างใดอย่างหนึ่ง", path: ["journeyId"] }),
  test: "M20.1-S5.3",
  async handler({ actor, input }) {
    const ctx = memberCtxOf(actor);
    const who = memberActorOf(actor);
    if (input.journey) {
      const d = input.journey;
      return jsonSafe(
        await journeys.dryRunDraft(
          ctx,
          who,
          { name: d.name ?? "ร่าง journey", trigger: d.trigger, conditions: d.conditions ?? { groups: [] }, actions: d.actions, holdoutPct: d.holdoutPct ?? 0, reentryDays: d.reentryDays ?? null, enabled: false },
          { days: input.days, asViewer: true },
        ),
      );
    }
    return jsonSafe(await journeys.dryRun(ctx, who, input.journeyId ?? "", { days: input.days, asViewer: true }));
  },
});

const stats = defineMemberOp({
  id: "journeys.stats",
  method: "GET",
  path: "/journeys/{id}/stats",
  kind: "read",
  action: "member.promo.read",
  rate: "report",
  summary: "Results of a journey over a window: members who entered, count per step, holdout conversion, sent/used/sales/cost/ROI, uplift over the holdout, daily use and the latest entries.",
  label: "ผลของ journey",
  input: daysQuery,
  tool: { name: "journey_stats", hint: "Use to answer whether an automation is worth keeping." },
  test: TEST,
  async handler({ actor, params, input }) {
    return jsonSafe(await journeys.journeyStats(memberCtxOf(actor), memberActorOf(actor), params.id ?? "", { days: input.days }));
  },
});

const runs = defineMemberOp({
  id: "journeys.runs",
  method: "GET",
  path: "/journeys/{id}/runs",
  kind: "read",
  action: "member.promo.read",
  rate: "report",
  summary: "The latest members who went through the journey in the window: when they entered, the step they are at, its status and whether they used what they got.",
  label: "สมาชิกที่เข้า journey ล่าสุด",
  tool: { name: "journey_runs", hint: "Use to see who went through a journey and where each member is." },
  input: daysQuery,
  test: TEST,
  async handler({ actor, params, input }) {
    const s = await journeys.journeyStats(memberCtxOf(actor), memberActorOf(actor), params.id ?? "", { days: input.days });
    return jsonSafe({ items: s.recent, total: s.recent.length });
  },
});

export const JOURNEYS_OPS: ApiOp[] = [list, presets, get, create, update, toggle, duplicate, dryRun, stats, runs];
