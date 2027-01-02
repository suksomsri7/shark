// viewer-can.ts — ธง "คนที่เปิดกดปุ่มนี้ได้ไหม" ในคำตอบของคำสั่งอ่าน (native C2b)
//
// 🔴 ไม่มีกฎสิทธิ์ของตัวเอง — ธงหนึ่งตัว = สองด่านที่คำสั่งเขียนตัวนั้นเจอจริง:
//    (1) ด่านของประตู: คีย์ของ op ในทะเบียน (ประตูแอป = ช่อง `can` ของตาราง `app-access.ts` ถ้ามี · คีย์อ่านอย่างเดียวเขียนไม่ได้)
//    (2) ด่านของบริการ: `dealRights` `contactRights` `companyRights` `activityRights` `mayConsent` — ค่าที่คำสั่งเขียนใช้เอง
// ความหมาย: true = คำสั่งนั้นไม่ตอบ 403 · false = ตอบ 403 · เหตุอื่น (422 ดีลปิดแล้ว · 409 · 404 ของปลายทาง) ไม่อยู่ในธง
// ผู้ช่วย AI: ธงเป็นของ "คนที่ถาม" (คนกดยืนยันข้อเสนอ) ไม่ใช่ของผู้ช่วยเอง

import { actorVia, type ApiActor } from "@/lib/api/actor";
import { crmCan } from "../access";
import { activityRights } from "../activities";
import { companyRights } from "../companies";
import { mayConsent } from "../consents";
import { contactRights } from "../contacts";
import { dealRights } from "../deals";
import type { DealKind } from "../deals-shared";
import * as visibility from "../visibility";
import { crmActorOf, crmCtxOf } from "./actor";
import { mayCreateAccountDoc } from "./key-guard";
import { apiRoleOfActor } from "./serialize";

/** ด่านของประตูต่อ op — โหลดทะเบียนตอนใช้ (ทะเบียน → ops → ไฟล์นี้) */
async function doorOf(actor: ApiActor): Promise<(opId: string) => boolean> {
  const [{ CRM_OPS }, { CRM_APP_ACCESS }] = await Promise.all([import("./registry"), import("./app-access")]);
  const [who, app, readOnly] = [crmActorOf(actor), actorVia(actor) === "app", apiRoleOfActor(actor) === "READONLY"];
  return (opId) => {
    const op = CRM_OPS.find((o) => o.id === opId);
    if (!op) throw new Error(`viewer-can: ไม่มี op ${opId}`);
    const keys = (app && CRM_APP_ACCESS.open[opId]?.can) || [op.action, ...(op.altActions ?? [])];
    return !readOnly && keys.some((k) => crmCan(who, k));
  };
}

export async function contactCan(actor: ApiActor, memberLinked: boolean) {
  const [door, r] = [await doorOf(actor), contactRights(crmActorOf(actor))];
  const erase = r.archive && actor.kind !== "apikey" && !!actor.userId; // คีย์ API ขอ/ยกเลิกการลบไม่ได้ (erase-wait.ts#needPerson)
  return {
    update: door("contacts.update") && r.update, // ทุกช่องยกเว้น `companyId` (มีธงของตัวเอง)
    linkCompany: door("contacts.update") && r.linkCompany,
    setLeadStatus: door("contacts.setLeadStatus") && r.update,
    setConsents: door("contacts.consents.set") && (await mayConsent(crmActorOf(actor), memberLinked, actor.kind === "apikey")),
    archive: door("contacts.archive") && r.archive,
    restore: door("contacts.restore") && r.archive,
    eraseRequest: door("contacts.privacy.eraseRequest") && erase,
    eraseCancel: door("contacts.privacy.eraseCancel") && erase,
    setOwner: door("contacts.assign") && r.update,
  };
}

export async function companyCan(actor: ApiActor) {
  const [door, r] = [await doorOf(actor), companyRights(crmActorOf(actor))];
  return {
    update: door("companies.update") && r.update,
    archive: door("companies.archive") && r.archive,
    restore: door("companies.restore") && r.archive,
    setOwner: door("companies.setOwner") && r.update,
    setParent: door("companies.setParent") && r.update,
  };
}

export async function activityCan(actor: ApiActor) {
  const [door, r] = [await doorOf(actor), activityRights(crmActorOf(actor))];
  return { complete: door("activities.complete") && r.complete, create: door("activities.log") && r.create };
}

export async function dealCan(actor: ApiActor, kind: DealKind) {
  const [door, r, act] = [await doorOf(actor), dealRights(crmActorOf(actor), kind), await activityCan(actor)];
  return {
    move: door("deals.move") && r.move,
    completeTask: act.complete,
    note: act.create,
    edit: door("deals.update") && r.edit,
    reopen: door("deals.reopen") && r.reopen,
    lines: door("deals.lines.set") && r.lines,
    quote: door("deals.quote") && r.quote,
    invoice: door("deals.invoice") && r.invoice && (await mayCreateAccountDoc(actor)),
    reassign: door("deals.reassign") && r.reassign,
    forecast: door("deals.update") && r.forecast,
    delete: door("deals.delete") && r.delete,
    changePipeline: door("deals.pipeline.set") && r.changePipeline,
  };
}

/** กระดาน: `move` = การ์ดที่ยังเปิดอยู่ (การ์ดชนะ/แพ้ย้ายได้เฉพาะผู้จัดการ — ดูธงของดีลใบนั้น) */
export async function boardCan(actor: ApiActor, pipelineId: string) {
  const door = await doorOf(actor);
  return {
    move: door("deals.move") && dealRights(crmActorOf(actor), "OPEN").move,
    create: door("deals.create"),
    seesOthers: await visibility.seesOthers(crmCtxOf(actor), crmActorOf(actor), "DEAL", { pipelineId }),
  };
}

export const seesOthers = (actor: ApiActor, entity: "CONTACT" | "COMPANY"): Promise<boolean> => visibility.seesOthers(crmCtxOf(actor), crmActorOf(actor), entity);
