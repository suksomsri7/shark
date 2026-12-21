// ops/ai-coverage.ts — op ของงาน AI-COVERAGE (20 ธ.ค.): ความสามารถของจอ CRM ที่เดิมไม่มี REST (GAP-AUDIT ข้อ 4 · 7 · 8)
//   · ออกใบแจ้งหนี้จากดีล (= ปุ่มบนหน้าดีล `deals-actions.ts:issueInvoiceAction` · บริการ `deals.issueInvoice` ตัวเดียวกัน)
//       สิทธิ์ CRM = crm.deal.quote (เท่าปุ่ม) **และ** สิทธิ์ฝั่งบัญชี account.doc.create (คนกดยืนยัน = ของเขาเอง · คีย์ API = Membership สดของผู้ออกคีย์ — คีย์ CRM ถือ account.* ไม่ได้) (ใบแจ้งหนี้เกิดในสมุดบัญชี)
//       idempotent: บริการล็อกต่อดีลแล้วคืนใบเดิม (`invoiceDocId` · ใบที่แปลงจากใบเสนอราคาเดิม · คีย์อ้างอิง CrmDeal/<id> ของ createExternalInvoice — audit 1214)
//   · ไปป์ไลน์และขั้น: สร้าง/แก้ไปป์ไลน์ · เพิ่ม/แก้/เรียงขั้น (= `pipelines-actions.ts` · บริการ `pipelines.ts`) — สิทธิ์ crm.settings.manage เท่าหน้าตั้งค่า
//       🔴 ลบขั้น/เก็บไปป์ไลน์ **ไม่เปิด** (ดีลในขั้นต้องย้าย · ซ่อนทั้งไปป์ไลน์) — คนทำเองบนหน้าตั้งค่า
//   · แก้กิจกรรม (ชื่อเรื่อง · เนื้อหา · ผล · ปักหมุดโน้ต) (= `updateActivityAction` · บริการ `activities.updateActivity`) — สิทธิ์ crm.activity.create
//       + ผู้แก้ต้องเป็นเจ้าของกิจกรรม/ผู้ดูแล (assertEditor ในบริการ เท่าหน้าจอ)
import { z } from "zod";
import * as activities from "../../activities";
import * as deals from "../../deals";
import * as pipelines from "../../pipelines";
import { tenantDb } from "@/lib/core/db";
import { ApiError } from "@/lib/api/respond";
import { crmActorOf, crmCtxOf } from "../actor";
import { defineCrmOp, type ApiOp } from "../op";
import { idStr, optText } from "../schema";

const KINDS = ["OPEN", "WON", "LOST"] as const;
const stageIn = z
  .object({
    name: z.string().trim().min(1).max(60).describe("Stage name as the team says it, e.g. 'Site visit booked'."),
    kind: z.enum(KINDS).nullable().optional().describe("OPEN (default), WON or LOST."),
    probability: z.number().int().min(0).max(100).nullable().optional().describe("Win probability in percent (0-100)."),
    staleDays: z.number().int().min(1).max(365).nullable().optional().describe("Days without activity before a deal in this stage counts as stale."),
    requireFields: z.array(z.string().min(1).max(80)).max(30).nullable().optional().describe("Deal fields that must be filled before entering the stage."),
    requireLines: z.boolean().nullable().optional().describe("Deal must have product lines before entering the stage."),
    requireQuotation: z.boolean().nullable().optional().describe("Deal must have a quotation before entering the stage."),
    color: z.string().max(20).nullable().optional(),
    description: optText(300),
  })
  .strict();

const invoice = defineCrmOp({
  id: "deals.invoice",
  method: "POST",
  path: "/deals/{id}/invoice",
  kind: "write",
  action: "crm.deal.quote",
  summary:
    "Issue the invoice of a deal in the accounting book: converts the deal's issued quotation when there is one, otherwise creates the invoice from the deal's lines (or value). A repeat call returns the same document (created: false). The accounting right to create documents (account.doc.create) is also needed: a person (assistant/MCP confirmation) needs it themselves; an API key uses the live rights of the person who created the key, and a key with no recorded creator is refused.",
  label: "ออกใบแจ้งหนี้จากดีล",
  tool: { name: "crm_issue_invoice", hint: "Use when a won deal should be billed; read crm_deal_360 first (lines and value). Creates a document in the accounting book, so it needs a human to confirm. Calling it again never creates a second invoice." },
  input: z.object({}).strict(),
  test: "C6.0-S1",
  async handler({ actor, params }) {
    // ดีลต้องเห็นได้ก่อน (ของระบบอื่น/ร้านอื่น/มองไม่เห็น = 404 — AUDIT-CLASS X1 · C1.10-X1.x) แล้วจึงตรวจสิทธิ์ฝั่งบัญชี
    await deals.getDeal360(crmCtxOf(actor), crmActorOf(actor), params.id ?? "");
    // ฝั่งบัญชี: ใบแจ้งหนี้เกิดในสมุดบัญชี ⇒ ต้องมีสิทธิ์สร้างเอกสารบัญชี (ตาราง IMPLIES เดียวกับหน้าบัญชี)
    //   REVIEW-FIX S1: คีย์ CRM ถือสิทธิ์บัญชีไม่ได้ (ห้ามมี account.* บนคีย์ CRM) ⇒ ตัดสินจาก Membership **ปัจจุบัน** ของคนออกคีย์ (อ่านสดทุกคำขอ)
    //   · คีย์ที่ไม่รู้ผู้ออก = ปฏิเสธพร้อมข้อความชัด · คนกดยืนยัน (ผู้ช่วย/MCP) ใช้สิทธิ์ของตัวเองเหมือนเดิม
    const { accountCanMember } = await import("@/lib/modules/account");
    let mayCreateDoc: boolean;
    if (actor.kind === "apikey") {
      const issuer = actor.userId ?? "";
      if (!issuer) {
        throw new ApiError(403, "scope_missing", "คีย์นี้ไม่ระบุผู้ออกคีย์ จึงตรวจสิทธิ์สร้างเอกสารบัญชีไม่ได้ — ให้เจ้าของร้านออกคีย์ใหม่ (ผู้ออกคีย์ต้องมีสิทธิ์สร้างเอกสารบัญชี)", "This API key has no issuer on record, so the accounting right account.doc.create cannot be checked. Create a new key.", "ต้องมีผู้ออกคีย์ที่มีสิทธิ์ account.doc.create");
      }
      const m = await tenantDb({ tenantId: actor.tenantId }).membership.findFirst({ where: { userId: issuer, tenantId: actor.tenantId, acceptedAt: { not: null } }, select: { role: true, unitAccess: true, permissions: true } });
      mayCreateDoc = !!m && accountCanMember({ role: m.role, unitAccess: Array.isArray(m.unitAccess) ? (m.unitAccess as string[]) : [], permissions: (m.permissions && typeof m.permissions === "object" && !Array.isArray(m.permissions) ? m.permissions : {}) as Record<string, unknown> }, "account.doc.create");
    } else {
      mayCreateDoc = accountCanMember(actor.membership, "account.doc.create");
    }
    if (!mayCreateDoc) {
      throw new ApiError(403, "scope_missing", "ไม่มีสิทธิ์สร้างเอกสารในสมุดบัญชี — ขอให้เจ้าของร้านเปิดสิทธิ์สร้างเอกสารบัญชีให้ก่อน (สำหรับคีย์ API คือสิทธิ์ของผู้ออกคีย์)", "Issuing an invoice also needs the accounting permission account.doc.create (for an API key: held by the person who created the key).", "ต้องการสิทธิ์ account.doc.create");
    }
    const r = await deals.issueInvoice(crmCtxOf(actor), crmActorOf(actor), params.id ?? "");
    return { dealId: params.id ?? "", documentId: r.docId, created: r.created };
  },
});

const pipelineCreate = defineCrmOp({
  id: "pipelines.create",
  method: "POST",
  path: "/pipelines",
  kind: "write",
  action: "crm.settings.manage",
  summary: "Create a pipeline with its stages in order (at least one OPEN stage; WON and LOST stages are added when missing).",
  label: "สร้าง pipeline",
  tool: { name: "crm_create_pipeline", hint: "Use to set up a new sales pipeline (for example one per product line). Needs a human to confirm." },
  input: z.object({ name: z.string().trim().min(1).max(60), stages: z.array(stageIn).min(1).max(30), isDefault: z.boolean().nullable().optional() }).strict(),
  test: "C6.0-S2",
  async handler({ actor, input }) {
    const p = await pipelines.createPipeline(crmCtxOf(actor), crmActorOf(actor), input);
    return { pipelineId: p.id, pipeline: p };
  },
});

const pipelineUpdate = defineCrmOp({
  id: "pipelines.update",
  method: "PATCH",
  path: "/pipelines/{id}",
  kind: "write",
  action: "crm.settings.manage",
  summary: "Rename a pipeline, make it the default, or set the stage deals move to when the customer accepts or rejects the quotation (a stage of this pipeline; null = do not move).",
  label: "แก้ pipeline",
  tool: { name: "crm_update_pipeline", hint: "Use to rename a pipeline or make it the default (ids from crm_pipelines). Needs a human to confirm." },
  input: z
    .object({
      name: z.string().trim().min(1).max(60).nullable().optional(),
      isDefault: z.boolean().nullable().optional(),
      stageOnQuoteAcceptedId: idStr.nullable().optional(),
      stageOnQuoteRejectedId: idStr.nullable().optional(),
    })
    .strict(),
  test: "C6.0-S3",
  async handler({ actor, params, input }) {
    const p = await pipelines.updatePipeline(crmCtxOf(actor), crmActorOf(actor), params.id ?? "", input);
    return { pipelineId: p.id, pipeline: p };
  },
});

const stageAdd = defineCrmOp({
  id: "stages.add",
  method: "POST",
  path: "/pipelines/{id}/stages",
  kind: "write",
  action: "crm.settings.manage",
  summary: "Add a stage to a pipeline (placed before the WON/LOST stages). Use stages.reorder to move it.",
  label: "เพิ่มขั้นในไปป์ไลน์",
  tool: { name: "crm_add_stage", hint: "Use for requests like 'add a Site visit stage'; read crm_pipelines first for the pipeline id. Needs a human to confirm." },
  input: stageIn,
  test: "C6.0-S4",
  async handler({ actor, params, input }) {
    const s = await pipelines.addStage(crmCtxOf(actor), crmActorOf(actor), params.id ?? "", input);
    return { stageId: s.id, stage: s };
  },
});

const stageUpdate = defineCrmOp({
  id: "stages.update",
  method: "PATCH",
  path: "/stages/{id}",
  kind: "write",
  action: "crm.settings.manage",
  summary: "Change a stage: name, win probability, stale days, entry requirements (fields, lines, quotation), colour or description. Send only what changes.",
  label: "แก้ขั้น",
  tool: { name: "crm_update_stage", hint: "Use to rename a stage or change its probability or entry rules (stage id from crm_pipelines). Needs a human to confirm." },
  input: stageIn.partial().strict(),
  test: "C6.0-S5",
  async handler({ actor, params, input }) {
    const s = await pipelines.updateStage(crmCtxOf(actor), crmActorOf(actor), params.id ?? "", input);
    return { stageId: s.id, stage: s };
  },
});

const stageReorder = defineCrmOp({
  id: "stages.reorder",
  method: "PUT",
  path: "/pipelines/{id}/stage-order",
  kind: "write",
  action: "crm.settings.manage",
  summary: "Set the order of a pipeline's stages: send every stage id of the pipeline, first stage first.",
  label: "เรียงขั้น",
  tool: { name: "crm_reorder_stages", hint: "Send the full list of the pipeline's stage ids in the new order (from crm_pipelines). Needs a human to confirm." },
  input: z.object({ stageIds: z.array(idStr).min(1).max(60) }).strict(),
  test: "C6.0-S6",
  async handler({ actor, params, input }) {
    const p = await pipelines.reorderStages(crmCtxOf(actor), crmActorOf(actor), params.id ?? "", input.stageIds);
    return { pipelineId: p.id, pipeline: p };
  },
});

const activityUpdate = defineCrmOp({
  id: "activities.update",
  method: "PATCH",
  path: "/activities/{id}",
  kind: "write",
  action: "crm.activity.create",
  summary: "Edit an activity: title, body, outcome, pin a note, or the colleagues mentioned in a note. Only the activity's owner (or a manager) may edit it. Send only what changes.",
  label: "แก้กิจกรรม",
  tool: { name: "crm_update_activity", hint: "Use to correct the text or outcome of a call, meeting, note or task by its id. To move its time use crm_reschedule_activity. Needs a human to confirm." },
  input: z
    .object({
      title: optText(200),
      body: optText(8_000),
      outcome: optText(60),
      pinned: z.boolean().nullable().optional(),
      mentions: z.array(idStr).max(20).nullable().optional(),
    })
    .strict(),
  test: "C6.0-S7",
  async handler({ actor, params, input }) {
    const a = await activities.updateActivity(crmCtxOf(actor), crmActorOf(actor), params.id ?? "", input);
    return { activityId: a.id, activity: a };
  },
});

export const AI_COVERAGE_OPS: ApiOp[] = [invoice, pipelineCreate, pipelineUpdate, stageAdd, stageUpdate, stageReorder, activityUpdate];
