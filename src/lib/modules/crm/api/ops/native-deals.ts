// ops/native-deals.ts — คำสั่งที่จอดีลของแอปต้องใช้แต่เดิมไม่มีในทะเบียน (native C2a)
//
//   deals.lostReasons.list  GET  /deals/lost-reasons   ตัวเลือก "แพ้เพราะอะไร" (= `lostReasonOptions` ที่หน้าดีลใช้)
//   deals.stageFields.list  GET  /deals/stage-fields   ป้าย/ชนิดของช่องที่ขั้นบังคับได้ (= `dealFieldLayout` + ป้ายช่องระบบชุดเดียวกับหน้าต่างของเว็บ)
//   deals.owners.list       GET  /deals/owners         คนที่เป็นผู้ดูแลได้ — ไม่มีเบอร์/อีเมลพนักงาน
//   deals.reopen            POST /deals/{id}/reopen    เปิดดีลที่ปิดแล้ว (= `reopenDealAction` · ยืนยัน + เหตุผล · ผู้จัดการขึ้นไป)
// 🔴 ไม่มีตรรกะของตัวเอง — เรียกบริการ `deals.ts` ตัวเดียวกับหน้าเว็บ (การมองเห็น/คีย์อยู่ในบริการ)

import { z } from "zod";
import * as deals from "../../deals";
import { STAGE_FILLABLE_SYSTEM_KEYS, STAGE_REQUIRABLE_LABEL, STAGE_REQUIRABLE_SYSTEM_KEYS } from "../../deals-shared";
import { crmActorOf, crmCtxOf } from "../actor";
import { defineCrmOp, type ApiOp } from "../op";
import { optId, reason } from "../schema";

const lostReasons = defineCrmOp({
  id: "deals.lostReasons.list",
  method: "GET",
  path: "/deals/lost-reasons",
  kind: "read",
  action: "crm.deal.read",
  summary: "The active lost reasons of this CRM system (id and label), in the shop's order. Moving a deal to a lost stage needs one of them.",
  label: "เหตุผลที่แพ้",
  input: z.object({}).strict(),
  test: "C7.1-S6.1",
  tool: { name: "crm_lost_reasons", hint: "Use before crm_move_deal to a lost stage: it needs one of these reason ids." },
  async handler({ actor }) {
    return { items: await deals.lostReasonOptions(crmCtxOf(actor), crmActorOf(actor)) };
  },
});

/** ช่องระบบที่กรอกในแผ่นย้ายขั้นได้ → ชนิดของช่อง (ชุดเดียวกับหน้าต่างของเว็บ) */
const SYSTEM_TYPE: Record<(typeof STAGE_FILLABLE_SYSTEM_KEYS)[number], string> = { expectedCloseAt: "DATE", probabilityOverride: "NUMBER", nextStep: "TEXT" };
const NOT_IN_SHEET = new Set(["FILE", "LOOKUP"]);

const stageFields = defineCrmOp({
  id: "deals.stageFields.list",
  method: "GET",
  path: "/deals/stage-fields",
  kind: "read",
  action: "crm.deal.read",
  summary:
    "Label and type of every key a stage may require (requireFields, LINES, QUOTATION). fillable = true means the value can be sent in requireFieldsValues of the stage move; " +
    "false means it must be changed on the deal itself first.",
  label: "ช่องที่ขั้นบังคับได้",
  input: z.object({}).strict(),
  test: "C7.1-S6.1",
  tool: { name: "crm_stage_fields", hint: "Use when a stage requires data (requireFields in crm_pipelines) to learn the label, type and choices of each key." },
  async handler({ actor }) {
    const layout = await deals.dealFieldLayout(crmCtxOf(actor), crmActorOf(actor));
    const system = STAGE_REQUIRABLE_SYSTEM_KEYS.map((key) => {
      const type = (SYSTEM_TYPE as Record<string, string>)[key] ?? null;
      return { key, label: STAGE_REQUIRABLE_LABEL[key], type, choices: [] as { value: string; label: string }[], fillable: type !== null };
    });
    return {
      items: [
        ...system,
        { key: "LINES", label: "รายการสินค้า", type: null, choices: [], fillable: false },
        { key: "QUOTATION", label: "ใบเสนอราคา", type: null, choices: [], fillable: false },
        ...layout.filter((f) => !f.isSystem).map((f) => ({ key: f.key, label: f.label, type: f.type, choices: f.choices, fillable: !NOT_IN_SHEET.has(f.type) })),
      ],
    };
  },
});

const owners = defineCrmOp({
  id: "deals.owners.list",
  method: "GET",
  path: "/deals/owners",
  kind: "read",
  action: "crm.deal.read",
  summary: "The people who can own CRM records: accepted members of this shop who can use the CRM. Id and display name only; me marks the caller. No staff phone or e-mail.",
  label: "รายชื่อผู้ดูแลได้",
  input: z.object({}).strict(),
  test: "C7.1-S4.1",
  tool: { name: "crm_owners", hint: "Use to turn a salesperson's name into the user id that crm_assign, crm_reassign_deal and crm_set_company_owner need." },
  async handler({ actor }) {
    return { items: await deals.assignableOwners(crmCtxOf(actor), crmActorOf(actor)) };
  },
});

const reopen = defineCrmOp({
  id: "deals.reopen",
  method: "POST",
  path: "/deals/{id}/reopen",
  kind: "danger",
  // บริการรับเฉพาะผู้จัดการขึ้นไป ⇒ REST ต้องเป็นคีย์ชุดผู้ดูแล (ชุด operate มี move แต่ไม่มี reassign) · ประตูแอปใช้คีย์ของปุ่มเว็บ = crm.deal.move (ช่อง `can`)
  action: "crm.deal.reassign",
  summary: "Reopen a won or lost deal at an open stage (the first one unless stageId is given). Managers and owners only (API keys: the admin bundle). Needs confirm: true and a reason.",
  label: "เปิดดีลที่ปิดแล้วใหม่",
  input: z.object({ stageId: optId, reason }).strict(),
  test: "C7.1-S6.6",
  async handler({ actor, params, input }) {
    const deal = await deals.reopenDeal(crmCtxOf(actor), crmActorOf(actor), params.id ?? "", { stageId: input.stageId ?? null, confirm: true, reason: input.reason });
    return { dealId: deal.id, deal };
  },
});

export const NATIVE_DEALS_OPS: ApiOp[] = [lostReasons, stageFields, owners, reopen];
