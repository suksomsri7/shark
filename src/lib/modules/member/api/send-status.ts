// send-status.ts — "ของที่กำลังจะแก้นี้ จะถูกส่งถึงลูกค้าเองเมื่อไร" → บรรทัดของการ์ดยืนยัน
//   ทำไม: แคมเปญที่ตั้งเวลาไว้ · journey ที่เปิดอยู่ · แม่แบบที่เปิดอยู่ ส่งเองโดยไม่ถามอีก ⇒ "แก้แคมเปญ" เฉย ๆ ทำให้คนกดนึกว่าแก้ร่าง
//   🔴 ทุกค่าอ่านจากฐาน (ร้าน + ระบบสมาชิกของผู้เรียก) ไม่ใช้ค่าที่ผู้เรียกอ้าง · อ่านไม่ได้/ไม่พบ = บอกว่าไม่ทราบ ห้ามเงียบ
import { tenantDb } from "@/lib/core/db";
import { getNotifEvent } from "../notification-events";
import type { NotifTemplateConfig } from "../notifications-shared";
import { couponsByCode } from "./campaign-coupon";
import { campaignOwner } from "./campaign-port";

export type StoredCampaign = { memberSystemId: string | null; status: string; scheduledAt: Date | null; segmentId: string | null; segmentJson: unknown; content: unknown; variantB: unknown; couponCode: string | null; attachVoucherTemplateId: string | null };

/** ระบบการตลาดของร้าน — ตัวเดียวกับตอนลงมือ (`resolveCampaignCtx`) */
async function marketingDb(tenantId: string) {
  const home = await tenantDb({ tenantId }).appSystem.findFirst({ where: { type: "MARKETING" }, orderBy: { createdAt: "asc" }, select: { id: true } });
  return home ? tenantDb({ tenantId, systemId: home.id }) : null;
}

/** แคมเปญที่บันทึกไว้ — เฉพาะของระบบสมาชิกนี้ (ของระบบอื่น = null) */
export async function storedCampaign(tenantId: string, systemId: string, id: string | undefined): Promise<StoredCampaign | null> {
  if (!id) return null;
  const db = await marketingDb(tenantId);
  const row = await db?.mktCampaign.findFirst({ where: { id }, select: { memberSystemId: true, status: true, scheduledAt: true, segmentId: true, segmentJson: true, content: true, variantB: true, couponCode: true, attachVoucherTemplateId: true } });
  return row && (campaignOwner(row) ?? systemId) === systemId ? row : null;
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

/** แคมเปญ: ตามที่ `updateCampaignV2`/`sendDueCampaigns` ทำจริง — แก้แล้วเวลาเดิมในอนาคตคงอยู่ (แถวที่มีเวลา = ตั้งเวลาส่ง) · เวลาที่ผ่านไปแล้ว = กลับเป็นร่าง · ใบรุ่นแรกที่ไม่มีเจ้าของ = รอบส่งข้ามเสมอ (ทางเครื่องมือส่งเวลาใหม่ไม่ได้) */
async function campaignStatus({ opId, input, params, tenantId, systemId }: Ask): Promise<string[]> {
  const c = await storedCampaign(tenantId, systemId, params.id);
  if (!c) return [UNKNOWN_SEND_STATUS];
  const at = c.scheduledAt ? shopTime(c.scheduledAt) : null;
  if (opId === "campaigns.cancel") {
    if (c.status === "SCHEDULED" && at) return [`ตั้งเวลาส่งไว้ ${at} — ยกเลิกแล้วจะไม่ส่ง`];
    return [c.status === "SENT" ? "ส่งไปแล้ว — ถอนข้อความคืนไม่ได้" : c.status === "DRAFT" ? "ร่าง — ยังไม่ส่ง" : c.status === "CANCELLED" ? "ยกเลิกไปแล้ว" : UNKNOWN_SEND_STATUS];
  }
  if (c.status === "SENT") return ["ส่งไปแล้ว — แก้ไม่ได้ คำสั่งนี้จะไม่สำเร็จ"];
  if (c.status === "CANCELLED") return ["ยกเลิกไปแล้ว — แก้ไม่ได้ คำสั่งนี้จะไม่สำเร็จ"];
  if (c.status !== "DRAFT" && c.status !== "SCHEDULED") return [UNKNOWN_SEND_STATUS];
  const out = [
    !at
      ? "ร่าง — ยังไม่ส่ง"
      : !c.memberSystemId
        ? "⚠ แคมเปญนี้ตั้งเวลาไว้ก่อนระบบแยกแคมเปญตามระบบสมาชิก — ระบบจะไม่ส่งใบนี้เอง ตั้งเวลาใหม่ (เวลาอื่นในอนาคต) เพื่อส่ง"
        : c.scheduledAt!.getTime() <= Date.now()
          ? `⚠ เวลาส่งเดิม ${at} ผ่านไปแล้ว — แก้แล้วกลับเป็นร่าง ไม่ส่งจนกว่าจะตั้งเวลาใหม่`
          : c.status === "DRAFT"
            ? `⚠ ร่างนี้มีเวลาส่ง ${at} ค้างอยู่ — แก้แล้วจะส่งตามเวลานี้ ไม่มีการถามอีก`
            : `⚠ ตั้งเวลาส่งไว้ ${at} — แก้แล้วจะส่งตามเวลานี้ ไม่มีการถามอีก`,
  ];
  // ช่องเสียบของแคมเปญ (`member-api-ports.ts` `update`) ไม่พาเงื่อนไขที่ตั้งเองไปด้วย ⇒ ไม่ส่งกลุ่มมา = บันทึกเป็นสมาชิกทุกคน
  const own = (c.segmentJson as { definition?: { groups?: unknown } } | null)?.definition?.groups;
  if (!c.segmentId && !input.segmentId && (input.definition === undefined || input.definition === null) && Array.isArray(own) && own.length > 0) {
    out.push("⚠ กลุ่มเป้าหมายจะกลายเป็นสมาชิกทุกคน — แคมเปญนี้ตั้งเงื่อนไขกลุ่มไว้เอง และคำสั่งนี้ไม่ได้ส่งเงื่อนไขมาด้วย");
  }
  return out;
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

/** แบบ voucher/คูปองที่แคมเปญตั้งเวลาหรือ journey ที่เปิดอยู่ใช้ — ไม่มีใครใช้ = ไม่มีบรรทัด */
async function usedBySends({ opId, params, tenantId, systemId }: Ask): Promise<string[]> {
  const id = params.id;
  if (!id) return [UNKNOWN_SEND_STATUS];
  const template = opId.startsWith("vouchers.");
  const scheduled = (await (await marketingDb(tenantId))?.mktCampaign.findMany({
    where: { memberSystemId: systemId, status: "SCHEDULED", scheduledAt: { not: null }, ...(template ? { attachVoucherTemplateId: id } : { couponCode: { not: null }, attachVoucherTemplateId: null }) },
    select: { scheduledAt: true, couponCode: true },
    orderBy: { scheduledAt: "asc" },
  })) ?? [];
  let campaigns = scheduled;
  if (!template) {
    const mine = new Set<string>();
    for (const code of new Set(scheduled.flatMap((c) => c.couponCode?.trim() || []))) if ((await couponsByCode(tenantId, systemId, code)).some((x) => x.id === id)) mine.add(code);
    campaigns = scheduled.filter((c) => mine.has(c.couponCode?.trim() ?? ""));
  }
  const journeys = template ? (await tenantDb({ tenantId }).automationRule.findMany({ where: { memberSystemId: systemId, scope: "MEMBER_JOURNEY", enabled: true }, select: { actions: true } })).filter((j) => issues(j.actions, id)).length : 0;
  const used = [
    ...(campaigns.length > 0 ? [`แคมเปญที่ตั้งเวลาส่ง ${campaigns.length.toLocaleString("th-TH")} ใบ${campaigns[0]!.scheduledAt ? ` (ใบแรก ${shopTime(campaigns[0]!.scheduledAt)})` : ""}`] : []),
    ...(journeys > 0 ? [`journey ที่เปิดอยู่ ${journeys.toLocaleString("th-TH")} ชุด`] : []),
  ];
  return used.length > 0 ? [`⚠ ใช้อยู่ใน${used.join(" และ ")} — เปลี่ยนแล้ว${NEXT_TIME}`] : [];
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
