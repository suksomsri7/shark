// ops/campaigns.ts — op ของ "แคมเปญ" (MEMBER-API §2.14 · M3.10 · บริการ M3.2 ของโมดูล marketing)
//
// 🔴 ตัวจริงอยู่โมดูล marketing — op ที่นี่เรียกผ่าน "ช่องเสียบ" `campaign-port.ts` เท่านั้น
//    (ห้าม import `@/lib/modules/marketing` ตรง: fitness F2 อนุญาตทิศเดียว marketing→member · ดูหัวไฟล์ campaign-port)
// 🔴 อ่าน/พรีวิว/สถิติ = `member.promo.read` · สร้าง/แก้/ส่ง/ยกเลิก/ทดสอบ = `member.promo.manage`
// 🔴 แคมเปญเกิดเป็น **ร่าง** เสมอ (หรือ "ตั้งเวลา" ถ้าส่ง `scheduledAt`) — ไม่มีใครได้ข้อความจนกว่าจะเรียก send
//    ⇒ ผู้ช่วย AI "ร่างแคมเปญ" ได้ด้วยการเสนอ `campaign_draft_message` (คนกดยืนยันแล้วได้แค่ร่าง ไม่ใช่ส่ง)

import { z } from "zod";
import type { ApiActor } from "@/lib/api/actor";
import { memberActorOf } from "../actor";
import { audience422, requireOneAudience } from "../campaign-audience";
import { requireKnownCoupon } from "../campaign-coupon";
import { campaignPort, type CampaignPortCtx } from "../campaign-port";
import { defineMemberOp, type ApiOp } from "../op";
import { jsonSafe } from "../serialize";

const TEST = "M3.10-S3.2";

function portCtx(actor: ApiActor): CampaignPortCtx {
  return { tenantId: actor.tenantId, memberSystemId: actor.systemId, actorUserId: actor.userId ?? null };
}

const CHANNELS = ["LINE", "EMAIL", "SMS", "PUSH"] as const;

const contentSchema = z
  .object({
    line: z.string().max(2000).optional().describe("LINE message. Variables: {ชื่อ} {ระดับ} {voucher} {รหัสสมาชิก}."),
    email: z.object({ subject: z.string().max(200), body: z.string().max(20_000) }).strict().optional(),
    sms: z.string().max(500).optional(),
    push: z.object({ title: z.string().max(100), body: z.string().max(500) }).strict().optional(),
  })
  .strict()
  .describe("Message per channel. Every channel listed in `channels` needs its text here.");

const fields = {
  name: z.string().trim().min(1).max(120).describe("Campaign name as the owner will read it in the report."),
  segmentId: z.string().trim().max(40).nullish().describe("A saved segment (GET /segments). The audience is frozen into the campaign when it is created. A segment whose conditions cannot be evaluated is refused (422)."),
  definition: z.unknown().optional().describe("An ad-hoc segment definition instead of `segmentId` (same shape as POST /segments/count). Send one or the other, not both (422). Unknown fields or operators are refused (422). Omit both to target every member of the system."),
  channels: z.array(z.enum(CHANNELS)).min(1).max(4).describe("Channels in order of preference; each member gets the first channel they can receive and consented to."),
  content: contentSchema,
  variantB: contentSchema.nullish().describe("Optional A/B variant. Members are split deterministically."),
  holdoutPct: z.coerce.number().int().min(0).max(50).optional().describe("Share of the audience kept as a control group that receives nothing (0-50, default 0)."),
  attachVoucherTemplateId: z.string().trim().max(40).nullish().describe("Voucher template issued to each recipient (GET /vouchers/templates)."),
  couponCode: z.string().trim().max(40).nullish().describe("Existing coupon code of the shop; it replaces {voucher} when no voucher template is attached. An unknown code, or a personal code issued to one member, is refused (422)."),
  scheduledAt: z.string().datetime().nullish().describe("ISO time to send automatically. Leave out to keep it as a draft until POST /campaigns/{id}/send."),
};

/** สิ่งที่ผู้เรียกเห็นก่อนแก้/ส่ง — ผู้ช่วย AI ไม่มีสองช่องนี้ (การ์ดที่คนยืนยันใส่ให้เอง) */
const seenFields = {
  expectedUpdatedAt: z.string().datetime().optional().describe("`updatedAt` of the campaign you read before this call. If the campaign changed since then the answer is 409 and nothing is saved or sent."),
  expectedVoucherMark: z.string().max(100).nullable().optional().describe("`voucherMark` of the campaign you read before this call (`null` = no voucher). If the voucher template this campaign would hand out is not that one any more (value, kind, conditions or validity edited, or another template) the answer is 409 and nothing is saved or sent. Leave it out when you attach another template in the same call."),
};

const list = defineMemberOp({
  id: "campaigns.list",
  method: "GET",
  path: "/campaigns",
  kind: "read",
  action: "member.promo.read",
  summary: "Campaigns of this member system with their results per row: audience, sent, opened, used, sales, cost and ROI.",
  label: "แคมเปญทั้งหมด",
  tool: { name: "campaign_list", hint: "Use to answer how past campaigns performed." },
  test: TEST,
  async handler({ actor }) {
    const port = await campaignPort();
    const items = (await port.list(portCtx(actor), memberActorOf(actor))) as unknown[];
    return jsonSafe({ items, total: items.length });
  },
});

const get = defineMemberOp({
  id: "campaigns.get",
  method: "GET",
  path: "/campaigns/{id}",
  kind: "read",
  action: "member.promo.read",
  summary: "One campaign: status, target segment, channels, message content, variant B, holdout, attached voucher and schedule. `audience` is the frozen audience the send will really use: `kind` (`everyone`, `definition`, `segment`, `legacy`, or `unreadable` - it cannot be sent until a new audience is saved), its `definition` when there is one, and a Thai sentence in `summary_th`. While messages are going out `sending` is `true`; `status` changes to `SENT` (with `sentAt`) only when the last message is out. `note` and `note_th` appear when a scheduled campaign will not be sent, or went back to draft, because whoever scheduled it is unknown, left the shop or can no longer manage campaigns, or because the attached voucher template was changed after the campaign was scheduled. `voucherMark` is a fingerprint of the attached voucher template as it is now (`null` when there is none, or when you may not see templates); send it back as `expectedVoucherMark`.",
  label: "ดูแคมเปญ",
  tool: { name: "campaign_get", hint: "Read one campaign (audience, channels, message, schedule, status) by its id from campaign_list." },
  test: TEST,
  async handler({ actor, params }) {
    const port = await campaignPort();
    return jsonSafe(await port.get(portCtx(actor), memberActorOf(actor), params.id ?? ""));
  },
});

const create = defineMemberOp({
  id: "campaigns.create",
  method: "POST",
  path: "/campaigns",
  kind: "write",
  action: "member.promo.manage",
  summary: "Create a campaign as a draft (or scheduled, with `scheduledAt`). Nobody receives anything until POST /campaigns/{id}/send or the scheduled time. A scheduled campaign is sent with the permissions the person or API key that scheduled it has at that time, not the shop owner's; the answer says so in `note` (English) and `note_th` (Thai), with the voucher it hands out. Monthly campaign limits of the shop's plan apply.",
  label: "สร้างแคมเปญ (ร่าง)",
  input: z.object(fields).strict(),
  tool: {
    name: "campaign_draft_message",
    hint: "Draft a campaign with its message for the owner to review. It is created as a draft only (no send time can be set here); sending and scheduling are done on screen. Write the message in Thai and use {ชื่อ} for the member name.",
    omit: ["scheduledAt"],
  },
  test: TEST,
  async handler({ actor, input }) {
    requireOneAudience(input);
    await requireKnownCoupon(actor.tenantId, actor.systemId, input);
    const port = await campaignPort();
    return jsonSafe(await audience422(port.create(portCtx(actor), memberActorOf(actor), input)));
  },
});

const update = defineMemberOp({
  id: "campaigns.update",
  method: "PATCH",
  path: "/campaigns/{id}",
  kind: "write",
  action: "member.promo.manage",
  summary: "Change a draft or scheduled campaign. Fields you leave out keep their value, including the audience frozen into the campaign. If the stored send time has already passed and no new `scheduledAt` in the future is sent, the campaign goes back to draft; the answer says so in `note` (English) and `note_th` (Thai). The same two fields say when a saved older campaign will not be sent on its own, or cannot be sent at all (create a new one). A sent or cancelled campaign cannot change. If the campaign is being sent the answer is 409 (it can still be cancelled); if it was sent, cancelled or edited by somebody else while you were editing the answer is 409 too and nothing is saved - read it again. Send `expectedUpdatedAt` (the `updatedAt` you read) to be refused when it changed since then, and `expectedVoucherMark` (the `voucherMark` you read) to be refused when the attached voucher template was edited since then. A stored audience that cannot be read must be replaced in the same call (422). A scheduled campaign is sent with the permissions of the last person or API key that sent what goes out - time, audience, voucher, channels or message: sending any field other than `name` makes that you, for the whole campaign as saved. Changing only `name` leaves it with whoever scheduled it before. `note` and `note_th` say whose permissions count and which voucher is attached.",
  label: "แก้แคมเปญ",
  tool: { name: "campaign_update", hint: "Use to change a draft campaign's wording or audience by its id. It cannot set or change a send time (scheduling is done on screen) and never sends anything. Needs a human to confirm.", omit: ["scheduledAt", "expectedUpdatedAt", "expectedVoucherMark"] },
  input: z
    .object({
      name: fields.name.optional(),
      segmentId: fields.segmentId.describe("Switch to a saved segment; its current conditions are frozen into the campaign. Leave out `segmentId` and `definition` to keep the current audience. `null` without `definition` targets every member of the system."),
      definition: fields.definition.describe("Switch to an ad-hoc segment definition (same shape as POST /segments/count); the campaign is no longer tied to a saved segment. Not together with `segmentId` (422)."),
      channels: fields.channels.optional(),
      content: contentSchema.optional(),
      variantB: fields.variantB,
      holdoutPct: fields.holdoutPct,
      attachVoucherTemplateId: fields.attachVoucherTemplateId,
      couponCode: fields.couponCode,
      scheduledAt: fields.scheduledAt.describe("New ISO time to send automatically. Leave out to keep the stored time; `null` returns the campaign to draft."),
      ...seenFields,
    })
    .strict(),
  test: TEST,
  async handler({ actor, params, input }) {
    requireOneAudience(input);
    await requireKnownCoupon(actor.tenantId, actor.systemId, input);
    const port = await campaignPort();
    return jsonSafe(await audience422(port.update(portCtx(actor), memberActorOf(actor), params.id ?? "", input)));
  },
});

const preview = defineMemberOp({
  id: "campaigns.preview",
  method: "POST",
  path: "/campaigns/{id}/preview",
  kind: "read",
  action: "member.promo.read",
  summary: "What would happen if the campaign were sent now: audience, how many would actually receive it, holdout, split by channel, maximum cost in satang, expected use rate and today's remaining message quota. Changes nothing.",
  label: "พรีวิวแคมเปญ",
  tool: { name: "campaign_preview", hint: "Use to show how many members a campaign would reach and its maximum cost before anyone sends it. Writes nothing." },
  test: TEST,
  async handler({ actor, params }) {
    const port = await campaignPort();
    return jsonSafe(await port.preview(portCtx(actor), memberActorOf(actor), params.id ?? ""));
  },
});

const testSend = defineMemberOp({
  id: "campaigns.testSend",
  method: "POST",
  path: "/campaigns/{id}/test",
  kind: "write",
  action: "member.promo.manage",
  summary: "Render the campaign message with sample values and email it to the person behind the API key (never to a member). Answers the rendered preview even when no email could be sent; `note` and `note_th` (both Thai) then say why.",
  label: "ทดสอบส่งแคมเปญ",
  tool: { name: "campaign_test_send", hint: "Sends a rendered test of the campaign to the person confirming (never to a member). Needs a human to confirm." },
  input: z.object({ channel: z.enum(CHANNELS).optional().describe("Which channel's text to render. Default: email if the campaign has one, else its first channel.") }).strict(),
  test: TEST,
  async handler({ actor, params, input }) {
    const port = await campaignPort();
    const r = (await port.testSend(portCtx(actor), memberActorOf(actor), params.id ?? "", { channel: input.channel ?? null })) as { note?: string | null };
    return jsonSafe({ ...r, note_th: r.note ?? null }); // `note` เดิมเป็นไทยอยู่แล้ว — คงไว้ และตอบ `note_th` ชื่อเดียวกับคำสั่งอื่น
  },
});

const send = defineMemberOp({
  id: "campaigns.send",
  method: "POST",
  path: "/campaigns/{id}/send",
  // 🔴 AUDIT M15: ยิงถึงลูกค้าทั้งกลุ่มและ "เรียกคืนไม่ได้" ⇒ เป็นคำสั่งอันตรายเหมือนรวมสมาชิก/ลบข้อมูล
  //    (kind danger ⇒ แกน REST บังคับ `confirm: true` + `reason` ≥ 5 ตัวอักษร และเก็บเหตุผลลง audit ·
  //     ฝั่งผู้ช่วย AI ข้อเสนอจะกลายเป็น DESTRUCTIVE = ต้องกดยืนยัน 2 ชั้น · ทะเบียน/OpenAPI หยิบจาก
  //     `op.kind` เองทั้งคู่ ไม่ต้องแก้ไฟล์อื่น)
  kind: "danger",
  action: "member.promo.manage",
  summary: "Send the campaign now (or hand it to the scheduler when `scheduledAt` is in the future). Hard to undo: messages already delivered cannot be recalled, so this needs `confirm: true` and a `reason`. Consent is checked per member and channel at the moment of sending; members already handled are never sent twice. Refused when the campaign is being sent right now (409), when its audience cannot be read, and for a campaign made on the first-generation marketing page, edited or not (create a new campaign to send it). An older campaign with no member system recorded on it is never sent by the scheduler: with a `scheduledAt` in the future nobody receives it and the answer carries `note` (English) and `note_th` (Thai). A campaign handed to the scheduler is sent with the permissions you have at the send time (`note` and `note_th` say so). `voucher` in the answer is the voucher template handed out with this send - `name` and `worth` (English) / `worth_th` (Thai) per recipient - or `null` when none is attached. Send `expectedUpdatedAt` and `expectedVoucherMark` (the `updatedAt` and `voucherMark` you read) to be refused (409, nothing is sent) when the campaign or its voucher template changed since then. `status` in the answer is the campaign's real status when this call ended.",
  label: "ส่งแคมเปญ",
  input: z.object({ reason: z.string().optional(), ...seenFields }).strict(),
  test: TEST,
  async handler({ actor, params, input }) {
    const port = await campaignPort();
    return jsonSafe(await port.send(portCtx(actor), memberActorOf(actor), params.id ?? "", { expectedUpdatedAt: input?.expectedUpdatedAt, expectedVoucherMark: input?.expectedVoucherMark }));
  },
});

const cancel = defineMemberOp({
  id: "campaigns.cancel",
  method: "POST",
  path: "/campaigns/{id}/cancel",
  kind: "write",
  action: "member.promo.manage",
  summary: "Stop a campaign: queued messages that were not sent yet are dropped. Messages already delivered cannot be recalled: `alreadySent` counts them, `stopped` counts the members dropped from the queue and `inFlight` the messages going out at that very moment. Works while the campaign is being sent, also when sending starts at the same moment. 409 = it finished or was changed at the same moment - call again.",
  label: "ยกเลิกแคมเปญ",
  tool: { name: "campaign_cancel", hint: "Use to stop a scheduled campaign before it goes out. Needs a human to confirm." },
  test: TEST,
  async handler({ actor, params }) {
    const port = await campaignPort();
    return jsonSafe(await port.cancel(portCtx(actor), memberActorOf(actor), params.id ?? ""));
  },
});

const stats = defineMemberOp({
  id: "campaigns.stats",
  method: "GET",
  path: "/campaigns/{id}/stats",
  kind: "read",
  action: "member.promo.read",
  summary: "Results per variant and for the holdout group (sent, opened, used, sales, cost, ROI) plus the uplift over the holdout. Recomputed from the recipients on every call.",
  label: "ผลของแคมเปญ",
  tool: { name: "campaign_stats", hint: "Use to report how one campaign did against its holdout group." },
  test: TEST,
  async handler({ actor, params }) {
    const port = await campaignPort();
    return jsonSafe(await port.stats(portCtx(actor), memberActorOf(actor), params.id ?? ""));
  },
});

export const CAMPAIGNS_OPS: ApiOp[] = [list, get, create, update, preview, testSend, send, cancel, stats];
