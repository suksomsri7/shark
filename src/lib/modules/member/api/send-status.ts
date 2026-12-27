// send-status.ts — "ของที่กำลังจะแก้นี้ จะถูกส่งถึงลูกค้าเองเมื่อไร" → บรรทัดของการ์ดยืนยัน
//   ทำไม: แคมเปญที่ตั้งเวลาไว้ · journey ที่เปิดอยู่ · แม่แบบที่เปิดอยู่ ส่งเองโดยไม่ถามอีก ⇒ "แก้แคมเปญ" เฉย ๆ ทำให้คนกดนึกว่าแก้ร่าง
//   🔴 ทุกค่าอ่านจากฐาน (ร้าน + ระบบสมาชิกของผู้เรียก) ไม่ใช้ค่าที่ผู้เรียกอ้าง · อ่านไม่ได้/ไม่พบ = บอกว่าไม่ทราบ ห้ามเงียบ
import { tenantDb } from "@/lib/core/db";
import { getNotifEvent } from "../notification-events";
import type { NotifTemplateConfig } from "../notifications-shared";
import { describeTemplate } from "@/lib/modules/voucher";
import { hasMemberPerm, type MemberActor } from "../access";
import { campaignMessage, isFirstGen, sentFields, takesOver, voucherMark } from "./campaign-audience";
import { couponsByCode } from "./campaign-coupon";
import { campaignOwner, campaignSending } from "./campaign-port";

export type StoredCampaign = { memberSystemId: string | null; firstGen: boolean; status: string; scheduledAt: Date | null; scheduledBy: string | null; updatedAt: Date; sendClaimedAt: Date | null; sendStartedAt: Date | null; sendClaimBy: string | null; segmentId: string | null; segmentJson: unknown; content: unknown; variantB: unknown; couponCode: string | null; attachVoucherTemplateId: string | null };

/** ระบบการตลาดของร้าน — ตัวเดียวกับตอนลงมือ (`resolveCampaignCtx`) */
async function marketingDb(tenantId: string) {
  const home = await tenantDb({ tenantId }).appSystem.findFirst({ where: { type: "MARKETING" }, orderBy: { createdAt: "asc" }, select: { id: true } });
  return home ? tenantDb({ tenantId, systemId: home.id }) : null;
}

/** แคมเปญที่บันทึกไว้ — เฉพาะของระบบสมาชิกนี้ (ของระบบอื่น = null) */
export async function storedCampaign(tenantId: string, systemId: string, id: string | undefined): Promise<StoredCampaign | null> {
  if (!id) return null;
  const db = await marketingDb(tenantId);
  const row = await db?.mktCampaign.findFirst({ where: { id }, select: { memberSystemId: true, status: true, scheduledAt: true, scheduledBy: true, updatedAt: true, sendClaimedAt: true, sendStartedAt: true, sendClaimBy: true, segmentId: true, segmentJson: true, channel: true, message: true, channels: true, content: true, variantB: true, couponCode: true, attachVoucherTemplateId: true } });
  return row && (campaignOwner(row) ?? systemId) === systemId ? { ...row, firstGen: isFirstGen(row), ...campaignMessage(row) } : null;
}

/** รหัสแคมเปญที่เป็นของระบบสมาชิกนี้ (ตัวตัดสินเดียวกับ `storedCampaign`) */
export async function ownCampaignIds(tenantId: string, systemId: string, ids: string[]): Promise<Set<string>> {
  const rows = (await (await marketingDb(tenantId))?.mktCampaign.findMany({ where: { id: { in: ids } }, select: { id: true, memberSystemId: true, segmentJson: true } })) ?? [];
  return new Set(rows.filter((r) => (campaignOwner(r) ?? systemId) === systemId).map((r) => r.id));
}

export const UNKNOWN_SEND_STATUS = "ไม่ทราบสถานะการส่ง — เปิดดูก่อนอนุมัติ";
const NEXT_TIME = "มีผลกับการส่งครั้งถัดไปทันที";
const NEXT_NOTICE = "มีผลกับการแจ้งเตือนครั้งถัดไปทันที";

/** เวลาตามเขตเวลาของร้าน — ทั้งระบบใช้เวลาไทย (ไม่มีค่าเขตเวลาต่อร้าน) เหมือนหน้าแคมเปญและโควตาต่อวัน */
function shopTime(d: Date): string {
  const f = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("th-TH-u-ca-buddhist-nu-latn", { timeZone: "Asia/Bangkok", ...o }).formatToParts(d);
  const day = f({ day: "numeric", month: "short", year: "numeric" });
  const time = f({ hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  const of = (parts: Intl.DateTimeFormatPart[], type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${of(day, "day")} ${of(day, "month")} ${of(day, "year")} ${of(time, "hour")}:${of(time, "minute")} น.`;
}

type Ask = { opId: string; input: Record<string, unknown>; params: Record<string, string>; tenantId: string; systemId: string };

/** แคมเปญ: ตามที่ `updateCampaignV2`/`sendDueCampaigns` ทำจริง — แก้แล้วเวลาเดิมในอนาคตคงอยู่ (แถวที่มีเวลา = ตั้งเวลาส่ง) · เวลาที่ผ่านไปแล้ว = กลับเป็นร่าง · ใบรุ่นแรกที่ไม่มีเจ้าของ = รอบส่งข้ามเสมอ แม้ตั้งเวลาใหม่ (กลุ่มเป้าหมายอยู่ใน card-audience.ts) */
async function campaignStatus({ opId, input, params, tenantId, systemId }: Ask): Promise<string[]> {
  const c = await storedCampaign(tenantId, systemId, params.id);
  if (!c) return [UNKNOWN_SEND_STATUS];
  const at = c.scheduledAt ? shopTime(c.scheduledAt) : null;
  const sending = campaignSending(c, new Date()), stuck = !sending && !!c.sendStartedAt; // ส่งค้างกลางคัน งานตามเวลาจะส่งต่อเอง (marketing/campaigns.ts)
  if (opId === "campaigns.cancel") {
    if (sending) return ["⚠ กำลังส่งอยู่ — ยกเลิกแล้วจะหยุดคนที่เหลือ"];
    if (stuck) return ["⚠ ส่งไปบางส่วนแล้วค้าง ระบบจะส่งต่อเอง — ยกเลิกแล้วจะหยุดคนที่เหลือ"];
    if (c.status === "SCHEDULED" && at) return [`ตั้งเวลาส่งไว้ ${at} — ยกเลิกแล้วจะไม่ส่ง`];
    return [c.status === "SENT" ? "ส่งไปแล้ว — ถอนข้อความคืนไม่ได้" : c.status === "DRAFT" ? "ร่าง — ยังไม่ส่ง" : c.status === "CANCELLED" ? "ยกเลิกไปแล้ว" : UNKNOWN_SEND_STATUS];
  }
  if (sending) return ["⚠ กำลังส่งอยู่ — แก้ไม่ได้จนกว่าจะส่งจบ (ยกเลิกเพื่อหยุดคนที่เหลือได้)"];
  if (c.status === "SENT") return ["ส่งไปแล้ว — แก้ไม่ได้ คำสั่งนี้จะไม่สำเร็จ"];
  if (c.status === "CANCELLED") return ["ยกเลิกไปแล้ว — แก้ไม่ได้ คำสั่งนี้จะไม่สำเร็จ"];
  if (c.status !== "DRAFT" && c.status !== "SCHEDULED") return [UNKNOWN_SEND_STATUS];
  if (stuck && (!at || c.scheduledAt!.getTime() <= Date.now())) return [`⚠ ส่งไปบางส่วนแล้วค้าง — แก้แล้ว${at && !c.memberSystemId ? "" : "กลับเป็นร่าง "}ระบบจะไม่ส่งต่อให้คนที่เหลือเอง`];
  if (c.firstGen && !(at && !c.memberSystemId)) return ["⚠ แคมเปญรุ่นเก่านี้ส่งไม่ได้ — สร้างแคมเปญใหม่เพื่อส่ง"]; // กดส่งเองก็ถูกปฏิเสธ (`sendRefusal`) · มีเวลาส่งและไม่มีเจ้าของ = ข้อความด้านล่าง
  return [
    !at
      ? "ร่าง — ยังไม่ส่ง"
      : !c.memberSystemId
        ? "⚠ แคมเปญรุ่นเก่านี้ระบบจะไม่ส่งเอง แม้ตั้งเวลาไว้ — สร้างแคมเปญใหม่เพื่อส่ง"
        : c.scheduledAt!.getTime() <= Date.now()
          ? `⚠ เวลาส่งเดิม ${at} ผ่านไปแล้ว — แก้แล้วกลับเป็นร่าง ไม่ส่งเอง สร้างแคมเปญใหม่เพื่อส่ง`
          : !c.scheduledBy && !takesOver(sentFields(input))
            ? `⚠ ตั้งเวลาส่งไว้ ${at} — แต่ระบบจะไม่ส่งเอง เพราะไม่รู้ว่าใครตั้งเวลา`
          : c.status === "DRAFT"
            ? `⚠ ร่างนี้มีเวลาส่ง ${at} ค้างอยู่ — แก้แล้วจะส่งตามเวลานี้ ไม่มีการถามอีก`
            : `⚠ ตั้งเวลาส่งไว้ ${at} — แก้แล้วจะส่งตามเวลานี้ ไม่มีการถามอีก`,
  ];
}

/** แคมเปญตามที่การ์ดแสดง — ตอนลงมือต้องยังเป็นใบนี้และแบบ voucher นี้ (`campaignUnchanged`) */
export type CampaignSeen = { updatedAt: string; templateId: string | null; voucher: string | null };

/**
 * แก้แล้วยังเป็นใบที่ตั้งเวลาไว้: ถึงเวลาจะแนบ voucher อะไร และส่งด้วยสิทธิ์ของใคร (กติกาเดียวกับ `updateCampaignV2` — `takesOver`) → บรรทัดรายละเอียดของการ์ด
 *   `people` = จำนวนคนที่บรรทัดกลุ่มเป้าหมายบอกแล้ว · ชื่อ/มูลค่าแบบบอกเฉพาะคนที่ดูแบบ voucher ได้
 */
export async function campaignSendLines(c: StoredCampaign, input: Record<string, unknown>, ctx: { tenantId: string; systemId: string }, viewers: readonly { userId?: string | null; role: string; unitAccess: string[]; permissions: Record<string, unknown> }[], clean: (v: string) => string, people?: number): Promise<{ lines: string[]; seen: CampaignSeen }> {
  const sent = input.attachVoucherTemplateId, templateId = (typeof sent === "string" ? sent.trim() : sent === undefined ? c.attachVoucherTemplateId : null) || null;
  const voucher = templateId ? await describeTemplate(ctx, templateId) : null;
  const seen: CampaignSeen = { updatedAt: c.updatedAt.toISOString(), templateId, voucher: voucher?.mark ?? null };
  const goes = (c.status === "SCHEDULED" || c.status === "DRAFT") && !!c.memberSystemId && !c.firstGen && !!c.scheduledAt && c.scheduledAt.getTime() > Date.now() && !campaignSending(c, new Date());
  if (!goes) return { lines: [], seen };
  const mine = takesOver(sentFields(input)), old = voucherMark(c.segmentJson);
  const sees = viewers.every((v) => hasMemberPerm(v as MemberActor, "member.promo.manage"));
  const edited = !mine && templateId && old && old !== voucher?.mark ? " · ⚠ แบบ voucher ถูกแก้หลังตั้งเวลา ถึงเวลาแล้วระบบจะไม่ส่ง" : "";
  return {
    lines: [
      ...(templateId ? [`voucher ที่แนบ: ${!sees ? "มี (คุณไม่มีสิทธิ์ดูแบบ voucher)" : voucher ? `"${clean(voucher.name)}" ${voucher.worth} ต่อคน${people === undefined ? "" : ` · ผู้รับประมาณ ${people.toLocaleString("th-TH")} คน`}` : "ไม่พบแบบ voucher นี้"}${edited}`] : []),
      `สิทธิ์ที่ใช้ส่ง: ${mine ? "ถึงเวลาแล้วจะส่งด้วยสิทธิ์ของคุณ (คนที่กดยืนยัน)" : c.scheduledBy ? "ถึงเวลาแล้วจะส่งด้วยสิทธิ์ของผู้ตั้งเวลาเดิม (เขาไม่มีสิทธิ์แล้ว = ไม่ส่ง)" : "ไม่รู้ว่าใครตั้งเวลา ระบบจะไม่ส่งเอง"}`,
    ],
    seen,
  };
}

/** แคมเปญและแบบ voucher ที่แนบยังตรงกับที่การ์ดแสดงไหม (คนแก้ใบเสนอให้แนบแบบอื่น = ไม่มีตัวเทียบของแบบ) */
export async function campaignUnchanged(ctx: { tenantId: string; systemId: string }, id: string | undefined, seen: CampaignSeen, input: Record<string, unknown>): Promise<boolean> {
  const c = await storedCampaign(ctx.tenantId, ctx.systemId, id);
  if (!c) return true; // ไม่พบใบ = ให้คำสั่งจริงตอบ
  if (c.updatedAt.toISOString() !== seen.updatedAt) return false;
  const next = input.attachVoucherTemplateId === undefined ? c.attachVoucherTemplateId : input.attachVoucherTemplateId;
  return !seen.templateId || next !== seen.templateId || ((await describeTemplate(ctx, seen.templateId))?.mark ?? null) === seen.voucher;
}

async function journeyStatus({ params, tenantId, systemId }: Ask): Promise<string[]> {
  const row = params.id ? await tenantDb({ tenantId }).automationRule.findFirst({ where: { id: params.id, memberSystemId: systemId, scope: "MEMBER_JOURNEY" }, select: { enabled: true } }) : null;
  return [typeof row?.enabled !== "boolean" ? UNKNOWN_SEND_STATUS : row.enabled ? "⚠ ชุดข้อความนี้เปิดใช้อยู่ — แก้แล้วมีผลกับการส่งทันที" : "ปิดอยู่ — ยังไม่ส่ง"];
}

const sends = (enabled: boolean, channels: { enabled: boolean }[]): boolean => enabled && channels.some((c) => c.enabled);

async function noticeStatus({ opId, input, params, tenantId, systemId }: Ask): Promise<string[]> {
  const { templates } = await (await import("../notifications")).getNotificationSettings({ tenantId, systemId, actorUserId: null });
  if (opId === "notifications.settings.set") {
    const on = Object.values(templates).filter((t) => sends(t.enabled, Object.values(t.channels))).length;
    return [on > 0 ? `⚠ แม่แบบแจ้งเตือนที่เปิดใช้อยู่ ${on.toLocaleString("th-TH")} แบบ — ${NEXT_NOTICE}` : "แม่แบบแจ้งเตือนทุกแบบปิดอยู่ — ยังไม่ส่ง"];
  }
  const event = getNotifEvent((params.key ?? "").toUpperCase());
  const cur: NotifTemplateConfig | undefined = event && templates[event.key];
  if (!cur) return [UNKNOWN_SEND_STATUS];
  const sent = (input.channels ?? {}) as Record<string, { enabled?: unknown } | undefined>;
  const before = sends(cur.enabled, Object.values(cur.channels));
  const after = sends(
    typeof input.enabled === "boolean" ? input.enabled : cur.enabled,
    Object.entries(cur.channels).map(([ch, c]) => ({ enabled: typeof sent[ch]?.enabled === "boolean" ? (sent[ch]!.enabled as boolean) : c.enabled })),
  );
  if (before) return [after ? `⚠ แม่แบบนี้เปิดใช้อยู่ — ${NEXT_NOTICE}` : "แม่แบบนี้เปิดใช้อยู่ — คำสั่งนี้หยุดส่ง"];
  return [after ? `⚠ แม่แบบนี้ปิดอยู่ — คำสั่งนี้เปิดใช้ ${NEXT_NOTICE}` : "แม่แบบนี้ปิดอยู่ — ยังไม่ส่ง"];
}

/** รหัสแบบ voucher อยู่ในขั้นของ journey ไหม (รวมขั้นที่ซ้อนใน "รอ n วัน") */
const issues = (actions: unknown, templateId: string): boolean =>
  Array.isArray(actions) && actions.some((a: { params?: { templateId?: unknown; thenActions?: unknown } } | null) => a?.params?.templateId === templateId || issues(a?.params?.thenActions, templateId));

/** แบบ voucher/คูปองที่แคมเปญตั้งเวลาหรือ journey ที่เปิดอยู่ใช้ — ไม่มีใครใช้ = ไม่มีบรรทัด · คูปองใช้ร่วมกันได้ทั้งร้าน ⇒ แคมเปญของระบบสมาชิกอื่นบอกแค่จำนวน */
async function usedBySends({ opId, params, tenantId, systemId }: Ask): Promise<string[]> {
  const id = params.id;
  if (!id) return [UNKNOWN_SEND_STATUS];
  const template = opId.startsWith("vouchers.");
  const scheduled = (await (await marketingDb(tenantId))?.mktCampaign.findMany({
    where: { status: "SCHEDULED", scheduledAt: { not: null }, ...(template ? { memberSystemId: systemId, attachVoucherTemplateId: id } : { couponCode: { not: null }, attachVoucherTemplateId: null }) },
    select: { memberSystemId: true, segmentJson: true, scheduledAt: true, couponCode: true },
    orderBy: { scheduledAt: "asc" },
  })) ?? [];
  const mine = scheduled.filter((c) => (campaignOwner(c) ?? systemId) === systemId);
  /** โค้ดเดียวกันอาจเป็นคนละใบในคนละระบบ ⇒ ถามด้วยระบบสมาชิกเจ้าของแคมเปญ */
  const usesCoupon = async (list: typeof scheduled) => {
    const known = new Map<string, boolean>();
    const out: typeof scheduled = [];
    for (const c of list) {
      const code = c.couponCode?.trim() ?? "", owner = campaignOwner(c) ?? systemId, key = `${owner} ${code}`;
      if (!known.has(key)) known.set(key, code !== "" && (await couponsByCode(tenantId, owner, code)).some((x) => x.id === id));
      if (known.get(key)) out.push(c);
    }
    return out;
  };
  const campaigns = template ? mine : await usesCoupon(mine);
  const elsewhere = template ? 0 : (await usesCoupon(scheduled.filter((c) => !mine.includes(c)))).length;
  const journeys = template ? (await tenantDb({ tenantId }).automationRule.findMany({ where: { memberSystemId: systemId, scope: "MEMBER_JOURNEY", enabled: true }, select: { actions: true } })).filter((j) => issues(j.actions, id)).length : 0;
  const used = [
    ...(campaigns.length > 0 ? [`แคมเปญที่ตั้งเวลาส่ง ${campaigns.length.toLocaleString("th-TH")} ใบ${campaigns[0]!.scheduledAt ? ` (ใบแรก ${shopTime(campaigns[0]!.scheduledAt)})` : ""}`] : []),
    ...(journeys > 0 ? [`journey ที่เปิดอยู่ ${journeys.toLocaleString("th-TH")} ชุด`] : []),
  ];
  return [
    ...(used.length > 0 ? [`⚠ ใช้อยู่ใน${used.join(" และ ")} — ${elsewhere > 0 ? "มีผลทันที" : `เปลี่ยนแล้ว${NEXT_TIME}`}`] : []), // สองคำเตือนต้องจบใน 200 ตัวแรกด้วยกัน
    ...(elsewhere > 0 ? [`⚠ มีแคมเปญของระบบสมาชิกอื่นในร้านใช้คูปองนี้อยู่ ${elsewhere.toLocaleString("th-TH")} ใบ`] : []),
  ];
}

/** ขอรีวิวเอง: เปิดเมื่อร้านเคยบันทึกการตั้งค่ารีวิว (`member-bridges.ts` `reviewEnabled`) ⇒ บันทึกครั้งแรก = เปิด */
async function reviewStatus({ tenantId, systemId }: Ask): Promise<string[]> {
  const sys = await tenantDb({ tenantId }).appSystem.findFirst({ where: { id: systemId, type: "MEMBER" }, select: { settings: true } });
  if (!sys) return [UNKNOWN_SEND_STATUS];
  const saved = (sys.settings as { member?: { review?: unknown } } | null)?.member?.review;
  return [typeof saved === "object" && saved !== null ? `⚠ ระบบส่งข้อความขอรีวิวเองอยู่ — แก้แล้ว${NEXT_TIME}` : "⚠ ยังไม่เคยตั้งค่ารีวิว — บันทึกแล้วระบบเริ่มส่งข้อความขอรีวิวเองหลังลูกค้ามาตามนัด"];
}

async function referralStatus({ input, tenantId, systemId }: Ask): Promise<string[]> {
  const { enabled } = await (await import("../referrals")).getProgram({ tenantId, systemId, actorUserId: null });
  const after = typeof input.enabled === "boolean" ? input.enabled : enabled;
  if (enabled) return [after ? "⚠ โปรแกรมแนะนำเพื่อนเปิดใช้อยู่ — แก้แล้วมีผลกับสมาชิกทันที" : "โปรแกรมแนะนำเพื่อนเปิดใช้อยู่ — คำสั่งนี้ปิด"];
  return [after ? "⚠ โปรแกรมแนะนำเพื่อนปิดอยู่ — คำสั่งนี้เปิดใช้ มีผลกับสมาชิกทันที" : "โปรแกรมแนะนำเพื่อนปิดอยู่"];
}

const READERS: Record<string, (ask: Ask) => Promise<string[]>> = {
  "campaigns.update": campaignStatus,
  "campaigns.cancel": campaignStatus,
  "journeys.update": journeyStatus,
  "notifications.templates.set": noticeStatus,
  "notifications.settings.set": noticeStatus,
  "vouchers.templates.update": usedBySends,
  "vouchers.templates.toggle": usedBySends,
  "coupons.update": usedBySends,
  "coupons.toggle": usedBySends,
  "reviews.settings.set": reviewStatus,
  "referrals.program.set": referralStatus,
};

/** สถานะการส่งของสิ่งที่คำสั่งนี้แก้ — ขึ้นหัวถัดจากเป้าหมาย และซ้ำเป็นบรรทัดของตัวเอง · ว่าง = คำสั่งนี้ไม่กระทบสิ่งที่จะส่งเอง */
export async function sendStatus(ask: Ask): Promise<string[]> {
  const read = Object.hasOwn(READERS, ask.opId) ? READERS[ask.opId]! : null;
  if (!read) return [];
  try {
    return await read(ask);
  } catch {
    return [UNKNOWN_SEND_STATUS];
  }
}

export const sendStatusLine = (text: string): string => `${text.startsWith("⚠") || text === UNKNOWN_SEND_STATUS ? "คำเตือน" : "สถานะการส่ง"}: ${text}`;
