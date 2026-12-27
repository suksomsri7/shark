// member-api-ports.ts — composition root ของ "ช่องเสียบ" ใน REST ระบบสมาชิก (M3.10)
//
// ทำไมอยู่นอก modules: op `campaigns.*` อยู่ในทะเบียน REST ของระบบสมาชิก แต่ตัวจริงของแคมเปญเป็นของ
// โมดูล marketing (M3.2) — ให้โมดูลสมาชิก import marketing ตรง = เส้น member→marketing ใหม่ใน fitness F2
// + วงจร marketing ⇄ member ตอนโหลดไฟล์ ⇒ ต่อสายที่นี่แทน (แบบเดียวกับ `member-hooks.ts` / `approval-effects.ts`)
//
// 🔴 `registerMemberApiPorts()` idempotent — ถูกเรียกจาก `campaign-port.ts` ครั้งแรกที่มี op แคมเปญถูกเรียก
// 🔴 ไฟล์นี้ห่อบาง ๆ: ตรรกะของแคมเปญทั้งหมดอยู่ที่ marketing · ที่นี่แปลงรูปขาเข้า/ctx อย่างเดียว
//    ยกเว้น `testSend` (ส่งตัวอย่างหาอีเมลของคนที่ออกคีย์/คนกดยืนยัน — ไม่มี service ของ marketing ที่รับ id แคมเปญ)

import { prisma } from "@/lib/core/db";
import {
  cancelCampaign,
  campaignStats,
  createCampaignV2,
  getCampaign,
  listCampaignsV2,
  parseContent,
  previewCampaign,
  renderMessage,
  resolveCampaignCtx,
  sendCampaignV2,
  sendPlainMail,
  updateCampaignV2,
  type CampaignCtx,
  type SaveCampaignInput,
  type CampaignSeenBy,
} from "@/lib/modules/marketing";
import {
  audienceChange,
  registerMemberCampaignPort,
  sentFields,
  type CampaignPortCtx,
  type CampaignPortInput,
  type CampaignSendInput,
  type MemberActor,
} from "@/lib/modules/member";

let registered = false;

function toCtx(c: CampaignPortCtx, create: boolean): Promise<CampaignCtx> {
  return resolveCampaignCtx(c.tenantId, c.memberSystemId, c.actorUserId, { create });
}

/** ร้านที่ยังไม่มีระบบการตลาด = ยังไม่มีแคมเปญ (อ่าน) — ไม่สร้างระบบใหม่ให้เพียงเพราะมีคนเปิดดู */
function noSystem(ctx: CampaignCtx): boolean {
  return !ctx.systemId;
}

/** `base` = ค่าเดิมของใบที่กำลังแก้ (ไม่มี = สร้างใหม่) · กลุ่มเป้าหมายและเวลาส่งไม่อยู่ใน `base`: ไม่ส่งมา = ไม่ใส่ ให้บริการคงของที่บันทึกไว้เอง */
function asSaveInput(input: CampaignPortInput, base?: Omit<SaveCampaignInput, "segmentId" | "definition" | "scheduledAt">): SaveCampaignInput {
  const pick = <K extends keyof CampaignPortInput>(k: K) => (Object.prototype.hasOwnProperty.call(input, k) ? input[k] : undefined);
  const { keep, ...audience } = audienceChange(input);
  const scheduledAt = pick("scheduledAt");
  return {
    name: input.name ?? base?.name ?? "",
    // สร้างโดยไม่บอกกลุ่ม = สมาชิกทุกคนของระบบ (แคมเปญเกิดเป็นร่างเสมอ — ยังไม่ส่งใครจนกว่าจะสั่ง send หรือตั้งเวลา)
    ...(keep ? (base ? {} : { definition: { groups: [] } }) : audience),
    channels: input.channels ?? base?.channels ?? [],
    content: input.content ?? base?.content ?? {},
    variantB: pick("variantB") !== undefined ? input.variantB : base?.variantB,
    holdoutPct: input.holdoutPct ?? base?.holdoutPct ?? 0,
    attachVoucherTemplateId: pick("attachVoucherTemplateId") !== undefined ? input.attachVoucherTemplateId : (base?.attachVoucherTemplateId ?? null),
    couponCode: pick("couponCode") !== undefined ? input.couponCode : (base?.couponCode ?? null),
    ...(scheduledAt !== undefined ? { scheduledAt } : {}),
  };
}

const seenOf = (input: CampaignSendInput = {}): CampaignSeenBy => ({ seenVoucher: input.expectedVoucherMark, ...(input.expectedUpdatedAt ? { seenAt: new Date(input.expectedUpdatedAt) } : {}) });

const mask = (email: string): string => {
  const [name = "", domain = ""] = email.split("@");
  return `${name.slice(0, 2)}${"*".repeat(Math.max(3, name.length - 2))}@${domain}`;
};

export function registerMemberApiPorts(): void {
  if (registered) return;
  registered = true;

  registerMemberCampaignPort({
    async list(c, actor: MemberActor) {
      const ctx = await toCtx(c, false);
      if (noSystem(ctx)) return [];
      return listCampaignsV2(ctx, actor);
    },
    async get(c, actor, id) {
      return getCampaign(await toCtx(c, false), actor, id);
    },
    async create(c, actor, input) {
      return createCampaignV2(await toCtx(c, true), actor, asSaveInput(input));
    },
    async update(c, actor, id, input) {
      const ctx = await toCtx(c, false);
      const cur = await getCampaign(ctx, actor, id);
      const base = {
        name: cur.name,
        channels: cur.channels,
        content: cur.content,
        variantB: cur.variantB ?? undefined,
        holdoutPct: cur.holdoutPct,
        attachVoucherTemplateId: cur.attachVoucherTemplateId,
        couponCode: cur.couponCode,
      };
      // `base` เติมค่าเดิมทุกช่อง ⇒ บริการแยกไม่ออกว่าผู้เรียกส่งช่องไหนมาเอง: บอกรายชื่อช่องไปด้วย · `seenAt` = ใบที่ `base` มาจาก (ถูกแก้หลังจากนี้ = ไม่เขียนทับ)
      return updateCampaignV2(ctx, actor, id, asSaveInput(input, base), { ...seenOf(input), sent: sentFields(input), seenAt: input.expectedUpdatedAt ? new Date(input.expectedUpdatedAt) : cur.updatedAt });
    },
    async preview(c, actor, id) {
      return previewCampaign(await toCtx(c, false), actor, id);
    },
    async testSend(c, actor, id, input) {
      const ctx = await toCtx(c, false);
      const cur = await getCampaign(ctx, actor, id);
      const content = parseContent(cur.content);
      const vars = { ชื่อ: "สมชาย", ระดับ: "Gold", voucher: "V-TEST01", รหัสสมาชิก: "M000001" };
      const want = String(input.channel ?? "").toUpperCase();
      const channel = want === "LINE" || want === "SMS" || want === "PUSH" || want === "EMAIL" ? want : content.email ? "EMAIL" : (cur.channels[0] ?? "LINE");
      const body =
        channel === "EMAIL" ? content.email?.body ?? "" : channel === "SMS" ? content.sms ?? "" : channel === "PUSH" ? content.push?.body ?? "" : content.line ?? "";
      const subject = channel === "EMAIL" ? renderMessage(content.email?.subject ?? "", vars) : undefined;
      const preview = { channel, ...(subject ? { subject } : {}), body: renderMessage(body, vars) };
      // ส่งจริงได้ทางเดียวที่ปลอดภัย: อีเมลของ "คนที่อยู่เบื้องหลัง" (ผู้ออกคีย์/คนกดยืนยัน) — ไม่ส่งหาลูกค้าจริง
      const user = c.actorUserId ? await prisma.user.findUnique({ where: { id: c.actorUserId }, select: { email: true } }) : null;
      const to = user?.email ?? "";
      if (!to || !preview.body) {
        return {
          preview,
          sent: false,
          sentTo: null,
          note: !preview.body
            ? "แคมเปญนี้ยังไม่มีข้อความของช่องทางนี้ — ใส่ข้อความก่อนแล้วลองทดสอบใหม่"
            : "ส่งตัวอย่างได้เฉพาะทางอีเมลของผู้ออกคีย์ — บัญชีผู้ออกคีย์ยังไม่มีอีเมล จึงแสดงตัวอย่างข้อความให้ดูแทน",
        };
      }
      if (/@phone\.shark\.in\.th$/i.test(to)) return { preview, sent: false, sentTo: null, note: "บัญชีผู้ออกคีย์สมัครด้วยเบอร์โทร ยังไม่มีอีเมลจริง จึงแสดงตัวอย่างข้อความให้ดูแทน" };
      const r = await sendPlainMail({ to: [to], subject: preview.subject ?? `ทดสอบข้อความแคมเปญ: ${cur.name}`, text: preview.body });
      return { preview, sent: r.ok, sentTo: mask(to), note: r.ok ? null : `ส่งอีเมลตัวอย่างไม่สำเร็จ: ${r.error} — ตัวอย่างข้อความอยู่ด้านบน ลองใหม่อีกครั้งภายหลัง` };
    },
    async send(c, actor, id, input) {
      return sendCampaignV2(await toCtx(c, false), actor, id, seenOf(input));
    },
    async cancel(c, actor, id) {
      return cancelCampaign(await toCtx(c, false), actor, id);
    },
    async stats(c, actor, id) {
      return campaignStats(await toCtx(c, false), actor, id);
    },
  });
}
