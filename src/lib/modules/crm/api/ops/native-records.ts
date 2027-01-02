// ops/native-records.ts — คำสั่งของจอลูกค้า/บริษัท/บันทึกสาย ที่เดิมมีแค่บนเว็บหรือเส้นเขียนมือของแอป (native C2a)
//
//   activities.calls.prompt  GET  /activities/calls/prompt     ข้อมูลเปิดแผ่นบันทึกสาย (= GET /api/mobile/crm/call-log)
//   activities.calls.log     POST /activities/calls            บันทึกสาย (= `logCallAction` · ไม่รับไฟล์เสียง)
//   deals.pipeline.set       PUT  /deals/{id}/pipeline         ย้ายดีลไปสายงานอื่น (= `changePipelineAction`)
//   contacts.restore         POST /contacts/{id}/restore       กู้คืนลูกค้าที่เก็บถาวร (= `archiveContactAction(…, restore)`)
//   contacts.consents.set    PUT  /contacts/{id}/consents      ความยินยอมรายช่องทาง (= `setConsentAction`)
//   companies.restore        POST /companies/{id}/restore      กู้คืนบริษัท (= `restoreCompanyAction`)
//   companies.setParent      PUT  /companies/{id}/parent       ตั้งบริษัทแม่ (= `setParentAction`)
// 🔴 ไม่มีตรรกะของตัวเอง — เรียกบริการตัวเดียวกับปุ่มเว็บ (การมองเห็น/คีย์อยู่ในบริการ)

import { z } from "zod";
import { actorRefId } from "@/lib/api/actor";
import * as calls from "../../calls";
import * as companies from "../../companies";
import * as consents from "../../consents";
import * as contacts from "../../contacts";
import * as deals from "../../deals";
import * as mobile from "../../mobile";
import { crmActorOf, crmCtxOf, recordedConsentSource } from "../actor";
import { assertActivityOwnerInFilter } from "../filters";
import { crmApiError } from "../http-errors";
import { defineCrmOp, type ApiOp } from "../op";
import { contactCan } from "../viewer-can";
import { idStr, isoDate, optId, optText, reason, text } from "../schema";

const callPrompt = defineCrmOp({
  id: "activities.calls.prompt",
  method: "GET",
  path: "/activities/calls/prompt",
  kind: "read",
  action: "crm.activity.create",
  summary: "What a call-log sheet needs: the contact's name, the deal (when dealId is given), the shop's call outcomes and the directions. No phone number.",
  label: "ข้อมูลแผ่นบันทึกสาย",
  input: z.object({ contactId: idStr, dealId: idStr.optional() }).strict(),
  test: "C7.1-S10.1",
  tool: { name: "crm_call_options", hint: "Use before crm_log_call: outcome must be one of the shop's call outcomes returned here." },
  async handler({ actor, input }) {
    const c = crmCtxOf(actor);
    const r = await mobile.callPrompt({ ...c, actorUserId: c.actorUserId ?? "" }, crmActorOf(actor), input).catch((e: unknown) => {
      throw e instanceof mobile.MobileCrmError && e.status === 404 ? crmApiError(404, "not_found", e.message, "The contact or deal was not found in this CRM system.") : e;
    });
    return { ...r, canUpdateContact: (await contactCan(actor, false)).update };
  },
});

const logCall = defineCrmOp({
  id: "activities.calls.log",
  method: "POST",
  path: "/activities/calls",
  kind: "write",
  action: "crm.activity.create",
  summary:
    "Log one phone call on a contact, deal or company: direction, outcome (from the shop's list), length and note, optionally with a follow-up task. " +
    "Without startAt the call is taken to have just ended. No audio file.",
  label: "บันทึกสาย",
  input: z
    .object({
      contactId: optId,
      dealId: optId,
      companyId: optId,
      direction: z.enum(["IN", "OUT"]),
      outcome: text(60).min(1),
      durationSec: z.number().int().min(0).max(86_400).nullable().optional(),
      startAt: isoDate.nullable().optional(),
      body: optText(8000),
      remindAt: isoDate.nullable().optional(),
      nextTask: z.object({ title: text(300).min(1), dueAt: isoDate, type: z.enum(["TASK", "CALL", "MEETING"]).optional() }).strict().nullable().optional(),
    })
    .strict(),
  test: "C7.1-S10.2",
  tool: { name: "crm_log_call", hint: "Use to record a phone call that took place, with an outcome from crm_call_options. Needs a human to confirm." },
  async handler({ actor, input, idempotencyKey }) {
    await assertActivityOwnerInFilter(actor);
    const startAt = input.startAt ?? new Date(Date.now() - (input.durationSec ?? 0) * 1000);
    // แอปสุ่มรหัสต่อการกดหนึ่งครั้ง ⇒ กันซ้ำที่แถวกิจกรรมด้วย (เกิน 24 ชม. ก็ยังแถวเดียว) · คีย์ API ใช้ซ้ำรายวันได้ จึงกันแค่ชั้น REST
    const r = await calls.logCall(crmCtxOf(actor), crmActorOf(actor), { ...input, startAt }, undefined, actor.via === "app" && idempotencyKey ? { sourceRef: `app-call:${actorRefId(actor)}:${idempotencyKey}` } : undefined);
    return { activityId: r.activity.id, activity: r.activity, nextTaskId: r.nextTaskId };
  },
});

const setPipeline = defineCrmOp({
  id: "deals.pipeline.set",
  method: "PUT",
  path: "/deals/{id}/pipeline",
  kind: "write",
  action: "crm.deal.reassign", // เหตุผลเดียวกับ `deals.reopen`: ผู้จัดการขึ้นไป ⇒ คีย์ชุดผู้ดูแล · ประตูแอปใช้ `can: crm.deal.move`
  summary: "Move an open deal to another pipeline (it lands on that pipeline's first open stage). Managers and owners only (API keys: the admin bundle).",
  label: "ย้ายดีลไปสายงานอื่น",
  input: z.object({ pipelineId: idStr }).strict(),
  test: "C7.1-S10.3",
  tool: { name: "crm_set_deal_pipeline", hint: "Use to move an open deal to another pipeline (ids from crm_pipelines). To change stage in the same pipeline use crm_move_deal. Needs a human to confirm." },
  async handler({ actor, params, input }) {
    const deal = await deals.changePipeline(crmCtxOf(actor), crmActorOf(actor), params.id ?? "", input);
    return { dealId: deal.id, deal };
  },
});

const contactRestore = defineCrmOp({
  id: "contacts.restore",
  method: "POST",
  path: "/contacts/{id}/restore",
  kind: "danger",
  action: "crm.contact.delete",
  summary: "Bring an archived contact back to the lists. Needs confirm: true and a reason.",
  label: "กู้คืนผู้ติดต่อ",
  input: z.object({ reason }).strict(),
  test: "C7.1-S11.4",
  async handler({ actor, params, input }) {
    const c = await contacts.restoreContact(crmCtxOf(actor), crmActorOf(actor), params.id ?? "", { confirm: true, reason: input.reason });
    return { contactId: c.id, archivedAt: c.archivedAt };
  },
});

const consentSet = defineCrmOp({
  id: "contacts.consents.set",
  method: "PUT",
  path: "/contacts/{id}/consents",
  kind: "write",
  action: "crm.contact.update",
  summary: "Record that the contact gives (granted: true) or withdraws consent for one channel (EMAIL, LINE, SMS ...). Every change is kept as evidence. A contact linked to a member is written to the membership consent, which CRM API keys may not change (403). If that member was merged into another one, granting answers 409 (record it on the surviving member) and withdrawing is saved on the surviving member. With expected (granted and at of this channel as last read in contacts.get) a newer record answers 409 state_conflict and nothing is saved. Always send at exactly as read, null included: without it only granted is compared, so an old request can still pass.",
  label: "ตั้งความยินยอมรายช่องทาง",
  input: z.object({ channel: text(40).min(1), granted: z.boolean(), expected: z.object({ granted: z.boolean().nullable(), at: isoDate.nullable().optional() }).strict().optional() }).strict(),
  test: "C7.1-S11.3",
  tool: { name: "crm_set_contact_consent", hint: "Use only when the customer has said so: record that the contact gives or withdraws consent for one channel. Needs a human to confirm twice.", risk: "DESTRUCTIVE" },
  async handler({ actor, params, input: { expected, ...input } }) {
    // ที่มาของความยินยอมมาจากช่องทางที่เรียก — ผู้เรียกเลือกเองไม่ได้
    const r = await consents.set(crmCtxOf(actor), crmActorOf(actor), params.id ?? "", { ...input, source: recordedConsentSource(actor) }, { crmOnly: actor.kind === "apikey", expected });
    return { contactId: params.id ?? "", channel: r.channel, granted: r.granted, at: r.at ?? null };
  },
});

const companyRestore = defineCrmOp({
  id: "companies.restore",
  method: "POST",
  path: "/companies/{id}/restore",
  kind: "danger",
  action: "crm.company.delete",
  summary: "Bring an archived company back to the lists. A tax id now used by another active company answers 409. Needs confirm: true and a reason.",
  label: "กู้คืนบริษัท",
  input: z.object({ reason }).strict(),
  test: "C7.1-S12.4",
  async handler({ actor, params, input }) {
    const c = await companies.restoreCompany(crmCtxOf(actor), crmActorOf(actor), params.id ?? "", { confirm: true, reason: input.reason });
    return { companyId: c.id, archivedAt: c.archivedAt };
  },
});

const setParent = defineCrmOp({
  id: "companies.setParent",
  method: "PUT",
  path: "/companies/{id}/parent",
  kind: "write",
  action: "crm.company.update",
  summary: "Set the parent company (a company of this CRM system), or null for none. A loop is refused.",
  label: "ตั้งบริษัทแม่",
  input: z.object({ parentCompanyId: idStr.nullable() }).strict(),
  test: "C7.1-S12.3",
  tool: { name: "crm_set_company_parent", hint: "Use to set or clear the parent company (both ids from crm_search). Needs a human to confirm." },
  async handler({ actor, params, input }) {
    const c = await companies.setParent(crmCtxOf(actor), crmActorOf(actor), params.id ?? "", input.parentCompanyId);
    return { companyId: c.id, parentCompanyId: c.parentCompanyId };
  },
});

export const NATIVE_RECORDS_OPS: ApiOp[] = [callPrompt, logCall, setPipeline, contactRestore, consentSet, companyRestore, setParent];
