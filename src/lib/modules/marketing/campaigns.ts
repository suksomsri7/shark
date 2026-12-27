// campaigns.ts — แคมเปญ v2 (M3.2 · พิมพ์เขียว §4.1 §4.3 §5.9 §7.1 §11.6)
//
// ── สิ่งที่ไฟล์นี้รับผิดชอบ ──────────────────────────────────────────────────
//   กลุ่มเป้าหมาย (M3.1) → แบ่งกลุ่มเทียบ/ข้อความ A-B แบบ **คงที่** → เลือกช่องทางที่ลูกค้ายินยอม
//   **ณ เวลาส่ง** → แนบ voucher รายคน → ส่ง → นับผล (เปิด/ใช้สิทธิ์/ยอด/ต้นทุน/ROI/uplift)
//
// ── กติกาที่ห้ามหัก ────────────────────────────────────────────────────────
// 1) **ห้ามสุ่มสด**: กลุ่มเทียบและข้อความ A/B ตัดสินด้วย hash ของ (แคมเปญ, สมาชิก)
//    ⇒ รันซ้ำ/ส่งต่อ/ดูย้อนหลังได้ผลเดิมเสมอ · ถ้าสุ่มสด วันหนึ่ง "ผลการทดลอง" จะพิสูจน์อะไรไม่ได้เลย
// 2) **ความยินยอมอ่านตอนส่ง ไม่ใช่ตอนสร้าง**: คนที่ถอนความยินยอมหลังกดตั้งเวลา ต้องไม่ได้รับข้อความ
// 3) **คนเดิมในแคมเปญเดิมได้ข้อความครั้งเดียว**: unique(campaignId, customerId) ที่ฐานข้อมูลเป็นด่านจริง
// 4) **ยกเลิกกลางทาง = หยุดคิว ไม่ถอนของที่ส่งไปแล้ว** (ถอนไม่ได้จริงอยู่แล้วในโลกจริง)
// 5) **ตัวเลขห้ามโกหก**: `sent` นับเฉพาะใบที่ตัวส่งตอบว่าสำเร็จ · ล้ม = FAILED พร้อมเหตุผลไทย
//
// ── ทำไมอ่าน Customer / MemberConsent / Voucher ตรงจากที่นี่ ────────────────
//   คำถามของแคมเปญเป็นคำถาม "ของทั้งชุด" (คน 5,000 คนพร้อมกัน) ซึ่ง facade รายคนตอบไม่ไหว
//   (`getConsents` = 2 คำสั่งต่อคน ⇒ 10,000 คำสั่งต่อแคมเปญ) — precedent เดียวกับ `member/segments.ts`
//   ที่อ่าน Voucher/PointBalance ตรง (wo-notes M3.1 §4 ข้อ 10) · ความหมายของค่าเหมือน `getConsents` เป๊ะ:
//   **ไม่มีแถว = ยังไม่ยินยอม**
//
// ── การจองใบก่อนส่ง (สองรอบซ้อน · คนแก้/ยกเลิกชนกับงานตามเวลา) ──────────────
//   จอง = เขียน `sendClaimedAt` + `sendClaimId` (รหัสสุ่มของรอบ) ในคำสั่งเดียวที่ต้องไม่มีใครถืออยู่ · `status` คงเดิมจนส่งจบจึงเป็น SENT + `sentAt`
//   ผู้ส่งต่ออายุเป็นระยะ และทุกการเขียนของรอบผูก `sendClaimId` ของตัวเอง ⇒ ถูกยกเลิก/รอบอื่นรับช่วง = เขียนไม่ลง แล้วหยุด
//   โปรเซสดับ = การจองหมดอายุเอง (`CAMPAIGN_LEASE_MS`) ⇒ งานตามเวลารอบถัดไปส่งต่อเฉพาะคนที่เหลือ (ใบที่คนกดส่งเอง = ด้วยสิทธิ์ของคนนั้น)
//   `sendStartedAt` = เริ่มส่งครั้งแรก (ยังไม่จบ): เกิน `RESUME_MS` = ปิดเป็น "ส่งไม่ครบ" + แจ้ง
//   ผู้รับก็จองทีละคน (`status = "SENDING"`) ⇒ คนที่ไม่รู้ผลไม่ถูกส่งซ้ำ
//
// ── ใบที่ตั้งเวลาไว้ส่งด้วยสิทธิ์ของใคร (มติเจ้าของ 27 ธ.ค.) ──────────────
//   `scheduledBy` = ผู้รับผิดชอบการส่ง: คนล่าสุดที่ **ส่งสาระการส่งมาเอง** (เวลา · ผู้รับ · voucher · ช่องทาง · ข้อความ) หรือกดส่งใบที่ยังไม่ถึงเวลา · แก้ชื่ออย่างเดียว = คนเดิม
//     ⇒ คนสิทธิ์สูงไม่รับผิดชอบของที่ตัวเองไม่ได้ตั้งโดยไม่รู้ตัว · คำตอบและการ์ดบอกทุกครั้งว่าจะส่งด้วยสิทธิ์ของใคร แนบ voucher อะไร (`scheduledNote`)
//   `segmentJson.voucherMark` = แบบ voucher ตอนที่เขายืนยัน: แบบถูกแก้ทีหลัง = ไม่ส่ง (คนแก้แบบไม่ต้องมีเพดาน — ปล่อยไว้ = ของเขาออกด้วยสิทธิ์คนตั้งเวลา)
//   ถึงเวลา = สร้างสิทธิ์ **ปัจจุบัน** ของคน/คีย์นั้นใหม่ (`senderActor`) ผลจึงเท่ากับเขากดส่งเองตอนนั้น · ไม่มีสิทธิ์แล้ว/ไม่รู้ว่าใคร = ไม่ส่ง กลับเป็นร่าง + แจ้งร้าน
//   🔴 ค่านี้มาจากตัวตนของผู้เรียกเท่านั้น (`actingAs`) — ห้ามรับจากคำขอ
//
//   ส่วน "การตัดสินใจ" ทุกอย่าง (ใครเข้ากลุ่ม · ออก voucher · ส่งไลน์) ยังผ่าน facade เท่านั้น

import { randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import { prisma } from "./db";
import { sha256 } from "@/lib/core/hash";
import { getSmsProvider, SMS_COST_SATANG } from "@/lib/core/sms";
import { sendPushToCustomerTokens } from "@/lib/core/push";
import { emitOutboxOutsideTx } from "@/lib/core/outbox";
import { errDetail, logOps } from "@/lib/core/ops";
import { nothingWritten } from "@/lib/api/respond";
import {
  AudienceError,
  audienceProblem,
  audienceView,
  audienceWhere,
  CAMPAIGN_LEASE_MS,
  campaignMessage,
  campaignOwner,
  campaignSending,
  frozenAudience,
  isFirstGen,
  MEMBER_LIMITS,
  memberLimitError,
  canReadMember,
  hasMemberPerm,
  getSegment,
  ONE_AUDIENCE_TH,
  twoAudiences,
  knownCouponCode,
  listTierDefs,
  memberActorForKey,
  MemberConflictError,
  MemberForbiddenError,
  MemberInputError,
  MemberNotFoundError,
  UNKNOWN_COUPON_TH,
  takesOver,
  toMemberActor,
  UNREADABLE_TH,
  voucherMark,
  type MemberActor,
} from "@/lib/modules/member";
import { describeTemplate, issue as issueVoucher, VoucherForbiddenError, VoucherInputError, VoucherNotFoundError } from "@/lib/modules/voucher";
import { pushToContact } from "@/lib/modules/chat";
import {
  ATTRIBUTION_DAYS,
  CAMPAIGN_CHANNELS,
  CAMPAIGN_CHANNEL_LABELS,
  CHANNEL_SEND_COST_SATANG,
  DEFAULT_EXPECTED_USE_PCT,
  HOLDOUT_MAX_PCT,
  hasContentFor,
  isCampaignChannel,
  parseContent,
  renderMessage,
  roiOf,
  type CampaignChannel,
  type CampaignContent,
  type CampaignDto,
  type CampaignListRow,
  type CampaignPreview,
  type CampaignRecipientRow,
  type CampaignStatsView,
  type CampaignStatus,
  type CampaignVariant,
  type CampaignVariantStatView,
  type RecipientStatus,
  type SaveCampaignInput,
} from "./campaigns-shared";

// ───────────────────────── ชนิดข้อมูล / ctx ─────────────────────────

export type CampaignCtx = {
  tenantId: string;
  /** ระบบ MARKETING ของร้าน (ที่เก็บตัวแคมเปญ) */
  systemId: string;
  /** ระบบสมาชิกที่แคมเปญนี้เล็ง */
  memberSystemId: string;
  actorUserId?: string | null;
};

/** คำขอส่ง 1 ฉบับที่ตัวส่งของแต่ละช่องทางได้รับ (ฉีดแทนได้ทั้งชุดเพื่อทดสอบ) */
export type SendRequest = {
  campaignId: string;
  recipientId: string;
  customerId: string;
  channel: CampaignChannel;
  variant: CampaignVariant;
  /** ปลายทางจริง: LINE = id ช่องทาง · EMAIL = อีเมล · SMS = เบอร์ · PUSH = token */
  to: string;
  /** ข้อความที่แทนตัวแปรแล้ว (อีเมล = เนื้อความ · push = body) */
  body: string;
  subject?: string;
  title?: string;
  /** ลิงก์รูปจุดเดียว 1×1 สำหรับนับ "เปิดอ่าน" ของอีเมล */
  trackPixelUrl?: string;
};

export type SendResult = { ok: boolean; error?: string };
export type SendFn = (req: SendRequest) => Promise<SendResult>;
/** `wait` = การรอก่อนลองส่งอีเมลซ้ำ (ฉีดแทนได้เพื่อทดสอบโดยไม่รอจริง) */
export type CampaignDeps = { line?: SendFn; email?: SendFn; sms?: SendFn; push?: SendFn; wait?: (ms: number) => Promise<void> };
type Senders = Required<Omit<CampaignDeps, "wait">>;

export type SendCampaignResult = {
  sent: number;
  failed: number;
  skipped: number;
  holdout: number;
  /** สถานะจริงของใบเมื่อรอบนี้จบ (ถูกคนแก้/ยกเลิกตัดหน้า = ไม่ใช่ SENT) */
  status: CampaignStatus;
  /** ใบที่ยังไม่ถึงเวลา: จะส่งด้วยสิทธิ์ของใคร/ระบบจะไม่ส่งเอง (ใบรุ่นเก่า) — อังกฤษ/ไทย */
  note?: string;
  note_th?: string;
  /** voucher ที่แนบไปกับรอบนี้ · null = ไม่ได้แนบ */
  voucher: AttachedView | null;
};

/** ชื่อ/มูลค่า null = ไม่พบแบบนี้ หรือผู้เรียกไม่มีสิทธิ์ดูแบบ voucher */
type AttachedView = { templateId: string; name: string | null; worth: string | null; worth_th: string | null };

/** สิ่งที่ผู้เรียกเห็นก่อนสั่ง — ไม่ตรงกับของตอนลงมือ = 409 ไม่เขียน ไม่ส่ง · ไม่ส่งมา = ไม่เทียบ */
export type CampaignSeenBy = {
  /** `updatedAt` ของใบ */
  seenAt?: Date;
  /** ลายนิ้วมือของแบบ voucher ที่จะแนบ (`describeTemplate().mark` · null = ไม่ได้แนบ/ไม่พบแบบ) */
  seenVoucher?: string | null;
};

// ───────────────────────── ตัวช่วยพื้นฐาน ─────────────────────────

const DAY_MS = 86_400_000;
const BKK_OFFSET_MS = 7 * 60 * 60 * 1000;

/** ต้นวันตามปฏิทินไทย — โควตา "ต่อวัน" ต้องตรงกับวันที่เจ้าของร้านดู ไม่ใช่วัน UTC */
function thaiDayStart(now: Date): Date {
  return new Date(Math.floor((now.getTime() + BKK_OFFSET_MS) / DAY_MS) * DAY_MS - BKK_OFFSET_MS);
}

function thaiMonthStart(now: Date): Date {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok", year: "numeric", month: "2-digit" }).format(now);
  return new Date(`${parts}-01T00:00:00+07:00`);
}

/**
 * ตำแหน่งของสมาชิกคนนี้บนเส้น 0–100 ของแคมเปญนี้ (คงที่ตลอดกาล)
 * 4 ไบต์แรกของ sha256("<แคมเปญ>:<สมาชิก>") mod 10000 แล้วหาร 100
 */
function hashPct(campaignId: string, customerId: string): number {
  return (parseInt(sha256(`${campaignId}:${customerId}`).slice(0, 8), 16) % 10000) / 100;
}

/** ข้อความ A หรือ B (คงที่) — ไม่มีข้อความ B = A ทุกคน */
function variantOf(campaignId: string, customerId: string, hasB: boolean): "A" | "B" {
  if (!hasB) return "A";
  return parseInt(sha256(`${campaignId}:v:${customerId}`).slice(0, 2), 16) % 2 === 1 ? "B" : "A";
}

function asJson(v: unknown): Prisma.InputJsonValue {
  return (v ?? {}) as Prisma.InputJsonValue;
}

function num(v: unknown): number {
  return typeof v === "bigint" ? Number(v) : typeof v === "number" ? v : 0;
}

const appUrl = (): string => (process.env.APP_URL ?? "http://localhost:3000").replace(/\/+$/, "");

/** ลายเซ็นของลิงก์นับการเปิดอ่าน — กันคนเดายิงนับให้คนอื่น */
function openSig(tenantId: string, recipientId: string): string {
  return sha256(`${tenantId}:${recipientId}:campaign-open`).slice(0, 16);
}

export function openToken(tenantId: string, recipientId: string): string {
  return `${recipientId}.${openSig(tenantId, recipientId)}`;
}

// ───────────────────────── สิทธิ์ ─────────────────────────

function requireRead(actor: MemberActor): void {
  if (!canReadMember(actor)) {
    throw new MemberForbiddenError("บัญชีของคุณยังไม่ได้รับสิทธิ์เข้าโมดูลสมาชิก — ขอสิทธิ์จากเจ้าของร้านก่อน");
  }
}

/**
 * สร้าง/ส่ง/ยกเลิกแคมเปญได้ไหม
 * 🔴 คีย์หลักคือ `member.promo.manage` (§6.1) **หรือ** `marketing.campaign.create` —
 *    เหตุผลเดียวกับกลุ่มลูกค้าของ M3.1: คนที่ร้านมอบหมายให้ทำแคมเปญต้องทำงานของตัวเองจนจบได้
 */
export function canManageCampaigns(actor: MemberActor): boolean {
  return hasMemberPerm(actor, "member.promo.manage") || hasMemberPerm(actor, "marketing.campaign.create");
}

function requireManage(actor: MemberActor): void {
  if (!canManageCampaigns(actor)) {
    throw new MemberForbiddenError("บัญชีของคุณยังไม่ได้รับสิทธิ์จัดการแคมเปญ — ขอสิทธิ์ member.promo.manage จากเจ้าของร้านก่อน");
  }
}

// ───────────────────────── อ่าน/เขียนตัวแคมเปญ ─────────────────────────

type CampaignRow = {
  id: string;
  tenantId: string;
  systemId: string;
  name: string;
  status: string;
  /** ใบรุ่นแรก: ช่องทางเดียว + ข้อความเดียว (`campaignMessage` แปลงเป็นสองช่องล่าง) */
  channel?: string;
  message?: string;
  /** ใบจากหน้าการตลาดรุ่นแรก (คอลัมน์ `channels` ว่าง หรือเคยว่างแล้วถูกแก้ที่นี่ = `segmentJson.firstGen`) — แก้ได้ แต่ส่งไม่ได้ */
  firstGen?: boolean;
  channels: string[];
  content: Prisma.JsonValue;
  variantB: Prisma.JsonValue | null;
  holdoutPct: number;
  segmentId: string | null;
  segmentJson: Prisma.JsonValue;
  memberSystemId: string | null;
  attachVoucherTemplateId: string | null;
  couponCode: string | null;
  scheduledAt: Date | null;
  scheduledBy: string | null;
  sentAt: Date | null;
  sendClaimedAt: Date | null;
  sendClaimId: string | null;
  sendClaimBy: string | null;
  sendStartedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

/** แคมเปญนี้เป็นของระบบสมาชิกของผู้เรียกไหม (ใบเก่าที่ไม่ได้บันทึกเจ้าของไว้เลย = เห็นได้เหมือนเดิม) */
const ownsRow = (ctx: CampaignCtx, row: CampaignRow): boolean => (campaignOwner(row) ?? ctx.memberSystemId) === ctx.memberSystemId;

/** ใบรุ่นแรกอ่านช่องทาง/ข้อความเป็นรูป v2 */
const readRow = (row: CampaignRow): CampaignRow => ({ ...row, firstGen: isFirstGen(row), ...(campaignMessage(row) as { channels: string[]; content: Prisma.JsonValue }) });

/** 🔴 ทุกทางที่รับรหัสแคมเปญผ่านตัวนี้: ของร้านอื่น ระบบการตลาดอื่น หรือระบบสมาชิกอื่น = ไม่พบ */
async function loadRow(ctx: CampaignCtx, id: string): Promise<CampaignRow> {
  const row = await prisma.mktCampaign.findFirst({ where: { id, tenantId: ctx.tenantId, systemId: ctx.systemId } }) as unknown as CampaignRow | null;
  if (!row || !ownsRow(ctx, row)) throw new MemberNotFoundError("ไม่พบแคมเปญนี้ — อาจถูกลบไปแล้ว");
  return readRow(row);
}

const SENDING_TH = "แคมเปญกำลังถูกส่ง แก้ไม่ได้ — ยกเลิกเพื่อหยุดคนที่เหลือได้";
const SENDING_AGAIN_TH = "แคมเปญกำลังถูกส่งอยู่แล้ว สั่งส่งซ้ำไม่ได้จนกว่าจะส่งจบ — ยกเลิกเพื่อหยุดคนที่เหลือได้";
const CLASH_TH = "แคมเปญกำลังถูกส่งหรือเพิ่งถูกแก้ ลองใหม่";
/** คนที่กำลังบันทึก/ตั้งเวลายังไม่เห็นของที่เพิ่งเปลี่ยน ⇒ ไม่รับผิดชอบแทน ไม่เขียนทับ */
const EDITED_TH = "แคมเปญนี้เพิ่งถูกแก้หรือเพิ่งเริ่มส่งระหว่างที่คุณทำรายการ — โหลดแคมเปญใหม่ ตรวจของที่เปลี่ยน แล้วทำอีกครั้ง";
/** แบบ voucher ไม่ใช่อย่างที่ผู้เรียก (หรือการ์ดที่เขากดยืนยัน) เห็น */
const VOUCHER_CHANGED_TH = "แบบ voucher ที่แนบถูกแก้หลังจากที่คุณเปิดดู จึงยังไม่ได้ทำรายการนี้ — เปิดดูใหม่ ตรวจมูลค่า แล้วทำอีกครั้ง (รายการที่ผู้ช่วยเสนอ ให้เสนอใหม่)";
const refuse = (message: string): MemberConflictError => nothingWritten(new MemberConflictError(message));
const clash = (): MemberConflictError => refuse(CLASH_TH);

/** ผู้ส่งต่ออายุการจองทุกช่วงเท่านี้ (น้อยกว่าอายุการจองมาก) */
const RENEW_MS = 60_000;
/** ส่งต่อเองภายในเท่านี้นับจากเริ่มส่งครั้งแรก — เก่ากว่านี้ข้อความอาจไม่ทันเหตุแล้ว: ปิดเป็น "ส่งไม่ครบ" + แจ้ง ให้คนสั่งเอง */
const RESUME_MS = 48 * 60 * 60_000;
/** ใครสั่งส่ง · `hand` = คนกดส่งเอง (ไม่ใช่ใบที่ถึงเวลาที่ตั้งไว้) · `by` = User.id หรือ `apikey:<id>` (สิทธิ์เป็นของคีย์ ไม่ใช่ของคนออกคีย์) */
type Sender = { by: string | null; hand: boolean };
const KEY_PREFIX = "apikey:";
/** ไม่มีตัวตนให้จำ — หาสิทธิ์ไม่เจอเสมอ */
const NOBODY = "ไม่ทราบ";
/** ใบที่ถอยเป็นร่างเพราะแบบ voucher ถูกแก้: ค่านี้แทนตัวตนใน `scheduledBy` (ร่างไม่ถูกส่งเอง จึงไม่มีใครอ่านเป็นสิทธิ์) */
const VOUCHER_DRAFTED = "แบบ voucher ถูกแก้";
/** ตัวตนที่จำไว้กับใบ (`scheduledBy` · `sendClaimBy`): คีย์ API = ตัวคีย์ ไม่ใช่คนออกคีย์ */
const actingAs = (ctx: CampaignCtx, actor: MemberActor): string => (actor.keyId ? `${KEY_PREFIX}${actor.keyId}` : ctx.actorUserId || actor.userId || NOBODY);
const NOT_SENDING = { sendClaimedAt: null, sendClaimId: null };
const SEND_OVER = { ...NOT_SENDING, sendClaimBy: null, sendStartedAt: null };
/** เงื่อนไข "ไม่มีรอบไหนส่งอยู่" */
const free = (now: Date): Prisma.MktCampaignWhereInput => ({ OR: [{ sendClaimedAt: null }, { sendClaimedAt: { lt: new Date(now.getTime() - CAMPAIGN_LEASE_MS) } }] });
/** งานตามเวลาต้องทำใบนี้ไหม: ถึงเวลาที่ตั้งไว้ (เฉพาะใบที่คอลัมน์ `memberSystemId` มีค่า) หรือคนกดส่งเองแล้วค้าง */
const isDue = (row: CampaignRow, now: Date): boolean =>
  row.status !== "CANCELLED" && !campaignSending(row, now) && ((row.status === "SCHEDULED" && !!row.memberSystemId && !!row.scheduledAt && row.scheduledAt.getTime() <= now.getTime()) || (!!row.sendClaimBy && !!row.sendStartedAt && row.sendStartedAt.getTime() <= now.getTime()));
/** ส่วนของใบที่แผนส่งคิดจากมัน (รวมคนที่ให้สิทธิ์) — เปลี่ยนระหว่างอ่านกับจอง = แผนใช้ไม่ได้ */
const sendable = (row: CampaignRow): string =>
  JSON.stringify([row.name, row.channels, row.content, row.variantB, row.holdoutPct, row.segmentJson, row.memberSystemId, row.attachVoucherTemplateId, row.couponCode, row.scheduledAt, row.scheduledBy]);

type AttachedVoucher = Awaited<ReturnType<typeof describeTemplate>>;
/** แบบ voucher ที่แนบ (ตอนนี้) · null = ไม่ได้แนบ/ไม่พบแบบ */
const attachedVoucher = async (ctx: CampaignCtx, row: { memberSystemId: string | null; attachVoucherTemplateId: string | null }): Promise<AttachedVoucher> =>
  row.attachVoucherTemplateId ? describeTemplate({ tenantId: ctx.tenantId, systemId: row.memberSystemId ?? ctx.memberSystemId }, row.attachVoucherTemplateId) : null;
/** `segmentJson` ที่จำแบบ voucher นี้ไว้ (null = ล้างของเดิม) */
const withMark = (segmentJson: unknown, voucher: AttachedVoucher): Record<string, unknown> => {
  const { voucherMark: _old, ...rest } = segmentJson as Record<string, unknown>;
  return voucher ? { ...rest, voucherMark: voucher.mark } : rest;
};
/** แบบ voucher ไม่ใช่อย่างที่ผู้รับผิดชอบยืนยันไว้แล้ว */
const voucherEdited = (segmentJson: unknown, voucher: AttachedVoucher): boolean => voucherMark(segmentJson) !== null && voucherMark(segmentJson) !== voucher?.mark;
/** 🔴 เรียกกับแบบที่เพิ่งอ่านและกำลังจะใช้จริงเท่านั้น (ตัวเดียวกับที่จำลงใบ/ออกให้ลูกค้า) — เทียบกับการอ่านคนละครั้ง = มีช่องให้แก้แทรก */
const sameVoucher = (seen: string | null | undefined, voucher: AttachedVoucher): void => { if (seen !== undefined && seen !== (voucher?.mark ?? null)) throw refuse(VOUCHER_CHANGED_TH); };
const seesTemplates = (actor: MemberActor): boolean => hasMemberPerm(actor, "member.promo.manage");
const attachedView = (actor: MemberActor, templateId: string | null, voucher: AttachedVoucher): AttachedView | null => {
  if (!templateId) return null;
  const v = seesTemplates(actor) ? voucher : null;
  return { templateId, name: v?.name ?? null, worth: v?.worthEn ?? null, worth_th: v?.worth ?? null };
};

function channelsOf(row: { channels: string[] }): CampaignChannel[] {
  return row.channels.filter(isCampaignChannel);
}

function statusOf(row: { status: string }): CampaignStatus {
  const s = row.status;
  return s === "SCHEDULED" || s === "SENT" || s === "CANCELLED" ? s : "DRAFT";
}

function assertInput(input: SaveCampaignInput): {
  name: string;
  channels: CampaignChannel[];
  content: CampaignContent;
  variantB: CampaignContent | null;
  holdoutPct: number;
  scheduledAt: Date | null;
} {
  const name = String(input?.name ?? "").trim();
  if (!name) throw new MemberInputError("ตั้งชื่อแคมเปญก่อนบันทึก — ชื่อช่วยให้ทีมรู้ว่าแคมเปญนี้ทำอะไร");
  if (name.length > 120) throw new MemberInputError("ชื่อแคมเปญยาวเกินไป — ใช้ได้ไม่เกิน 120 ตัวอักษร");

  const channels = [...new Set((input?.channels ?? []).map((c) => String(c).toUpperCase()))].filter(isCampaignChannel);
  if (channels.length === 0) {
    throw new MemberInputError("เลือกช่องทางอย่างน้อย 1 ช่องก่อน (LINE / อีเมล / SMS / push)");
  }

  const content = parseContent(input?.content);
  const missing = channels.filter((c) => !hasContentFor(content, c));
  if (missing.length === channels.length) {
    throw new MemberInputError("ยังไม่ได้พิมพ์ข้อความของช่องทางที่เลือกไว้เลย — พิมพ์อย่างน้อย 1 ช่องก่อนบันทึก");
  }

  const rawHoldout = Number(input?.holdoutPct ?? 0);
  if (!Number.isFinite(rawHoldout) || rawHoldout < 0) throw new MemberInputError("สัดส่วนกลุ่มเทียบต้องเป็นตัวเลข 0 ขึ้นไป");
  const holdoutPct = Math.round(rawHoldout);
  if (holdoutPct > HOLDOUT_MAX_PCT) {
    throw new MemberInputError(`กันกลุ่มเทียบได้ไม่เกิน ${HOLDOUT_MAX_PCT}% ของกลุ่มเป้าหมาย — มากกว่านี้แคมเปญจะเหลือคนรับน้อยเกินกว่าจะวัดผลได้`);
  }

  const variantBRaw = input?.variantB ? parseContent(input.variantB) : null;
  const variantB = variantBRaw && Object.keys(variantBRaw).length > 0 ? variantBRaw : null;

  const scheduledAt = input?.scheduledAt ? new Date(input.scheduledAt) : null;
  if (scheduledAt && Number.isNaN(scheduledAt.getTime())) throw new MemberInputError("วันเวลาที่ตั้งส่งไม่ถูกต้อง — เลือกใหม่อีกครั้ง");

  return { name, channels, content, variantB, holdoutPct, scheduledAt };
}

async function segmentSnapshot(
  ctx: CampaignCtx,
  actor: MemberActor,
  input: SaveCampaignInput,
): Promise<{ segmentId: string | null; segmentJson: Prisma.InputJsonValue }> {
  const memberCtx = { tenantId: ctx.tenantId, systemId: ctx.memberSystemId, actorUserId: ctx.actorUserId ?? null };
  if (twoAudiences(input)) throw new MemberInputError(ONE_AUDIENCE_TH);
  if (input?.segmentId) {
    const seg = await getSegment(memberCtx, actor, input.segmentId);
    // เงื่อนไขดิบ: `getSegment` อ่านนิยามที่เสียเป็น "ทุกคน" (ไว้แสดงรายการ) — แช่แข็งลงแคมเปญไม่ได้
    const raw = await prisma.memberSegment.findFirst({ where: { id: seg.id, tenantId: ctx.tenantId, systemId: ctx.memberSystemId }, select: { definition: true } });
    const segmentJson = { segmentId: seg.id, name: seg.name, definition: raw?.definition ?? null };
    const problem = await audienceProblem(memberCtx, segmentJson);
    if (problem) throw new AudienceError(`กลุ่ม "${seg.name}" ใช้ไม่ได้ — ${problem === UNREADABLE_TH ? "อ่านเงื่อนไขของกลุ่มไม่ออก" : problem} · เปิดกลุ่มนี้แก้เงื่อนไขก่อน หรือเลือกกลุ่มอื่น`);
    return { segmentId: seg.id, segmentJson: asJson(segmentJson) };
  }
  if (input?.definition) {
    const problem = await audienceProblem(memberCtx, { definition: input.definition });
    if (problem) throw new AudienceError(`เงื่อนไขกลุ่มเป้าหมายใช้ไม่ได้ — ${problem === UNREADABLE_TH ? "ต้องอยู่ในรูป { groups: [{ conditions: [...] }] } และไม่มีช่องอื่น" : problem}`);
    return { segmentId: null, segmentJson: asJson({ definition: input.definition }) };
  }
  throw new MemberInputError("ยังไม่ได้เลือกกลุ่มเป้าหมาย — เลือกกลุ่มที่บันทึกไว้ หรือตั้งเงื่อนไขเองก่อน");
}

/**
 * โค้ดคูปองที่จะบันทึก — ต้องเป็นคูปองที่มีจริงของร้าน (ตัวส่งเอาไปแทน `{voucher}` ในข้อความถึงลูกค้าตรง ๆ ⇒ ห้ามเป็นข้อความอิสระ)
 * คืนโค้ดตามที่อยู่ในคูปอง (พิมพ์เล็กมา = ได้ตัวใหญ่) · คูปองที่ปิด/ยังไม่เริ่ม/หมดอายุ บันทึกได้ (ร้านเตรียมแคมเปญล่วงหน้า)
 */
async function couponToSave(ctx: CampaignCtx, input: SaveCampaignInput): Promise<string | null> {
  const typed = input?.couponCode?.trim();
  if (!typed) return null;
  const code = await knownCouponCode(ctx.tenantId, ctx.memberSystemId, typed);
  if (!code) throw new MemberInputError(UNKNOWN_COUPON_TH);
  return code;
}

export async function createCampaignV2(ctx: CampaignCtx, actor: MemberActor, input: SaveCampaignInput): Promise<{ id: string; note?: string; note_th?: string }> {
  requireManage(actor);
  const v = assertInput(input);
  const couponCode = await couponToSave(ctx, input);
  const seg = await segmentSnapshot(ctx, actor, input);

  // §11.9 — เพดาน campaignsPerMonth ต่อระบบ (เดือนไทย) · แพ็กเกจของร้านทับค่าปริยายได้
  const monthCap = await limitOf(ctx.tenantId, "campaignsPerMonth", MEMBER_LIMITS.campaignsPerMonth);
  const usedThisMonth = await prisma.mktCampaign.count({
    where: { tenantId: ctx.tenantId, systemId: ctx.systemId, createdAt: { gte: thaiMonthStart(new Date()) } },
  });
  if (usedThisMonth >= monthCap) {
    throw memberLimitError(`สร้างแคมเปญได้เดือนละ ${monthCap} ใบ — เดือนนี้ครบแล้ว รอเดือนหน้าหรืออัปแพ็กเกจ`);
  }

  const attachVoucherTemplateId = input?.attachVoucherTemplateId?.trim() || null;
  const voucher = v.scheduledAt ? await attachedVoucher(ctx, { memberSystemId: ctx.memberSystemId, attachVoucherTemplateId }) : null;
  const row = await prisma.mktCampaign.create({
    data: {
      tenantId: ctx.tenantId,
      systemId: ctx.systemId,
      memberSystemId: ctx.memberSystemId,
      name: v.name,
      channel: v.channels[0]!,
      channels: v.channels,
      content: asJson(v.content),
      variantB: v.variantB ? asJson(v.variantB) : undefined,
      holdoutPct: v.holdoutPct,
      segmentId: seg.segmentId,
      segmentJson: voucher ? asJson(withMark(seg.segmentJson, voucher)) : seg.segmentJson,
      attachVoucherTemplateId,
      couponCode,
      scheduledAt: v.scheduledAt,
      status: v.scheduledAt ? "SCHEDULED" : "DRAFT",
      scheduledBy: v.scheduledAt ? actingAs(ctx, actor) : null,
      message: v.content.line ?? v.content.sms ?? v.content.email?.body ?? "",
    },
  });
  return { id: row.id, ...(v.scheduledAt ? scheduledNote(actor, attachVoucherTemplateId, voucher, "you") : {}) };
}

/** เพิ่มในคำตอบเมื่อบันทึกแล้วแคมเปญจะไม่ถูกส่งเอง (`note` อังกฤษ · `note_th` ไทย) */
const LAPSED_NOTE = {
  note: "The send time has already passed - the campaign is back to draft and will not be sent. Create a new campaign to send it, or set a new scheduledAt through this API.",
  note_th: "เวลาส่งเดิมผ่านไปแล้ว — กลับเป็นร่าง สร้างแคมเปญใหม่เพื่อส่งอีกครั้ง",
};
const OWNERLESS_NOTE = {
  note: "This older campaign will not be sent on its own, even with a send time set - create a new campaign to send it.",
  note_th: "แคมเปญรุ่นเก่านี้ระบบจะไม่ส่งเอง แม้ตั้งเวลาไว้ — สร้างแคมเปญใหม่เพื่อส่ง",
};
/** ใบจากหน้าการตลาดรุ่นแรก: กดส่งเองก็ไม่ได้ (`sendRefusal`) */
const FIRST_GEN_NOTE = {
  note: "This older campaign cannot be sent - create a new campaign to send it.",
  note_th: "แคมเปญรุ่นเก่านี้ส่งไม่ได้ — สร้างแคมเปญใหม่เพื่อส่ง",
};
/** คนตั้งเวลาไม่มีสิทธิ์แล้ว/ไม่รู้ว่าใคร — ใบที่ยังรอเวลาอยู่ และใบที่ถูกดึงกลับเป็นร่างเพราะเหตุนี้ */
const SCHEDULER_NOTE = {
  waiting: {
    note: "This campaign will not be sent at its scheduled time: whoever scheduled it is unknown, has left the shop or can no longer manage campaigns. Create a new campaign to send it with your own permissions, or set scheduledAt again through this API.",
    note_th: "แคมเปญนี้จะไม่ถูกส่งตามเวลา เพราะคนที่ตั้งเวลาไว้ไม่ได้อยู่ในร้าน ไม่มีสิทธิ์จัดการแคมเปญแล้ว หรือไม่รู้ว่าเป็นใคร — ถ้ายังต้องการส่ง สร้างแคมเปญใหม่ด้วยบัญชีของคุณ",
  },
  drafted: {
    note: "This campaign was not sent at its scheduled time and went back to draft: whoever scheduled it is unknown, had left the shop or could no longer manage campaigns. Create a new campaign to send it with your own permissions, or set scheduledAt again through this API.",
    note_th: "แคมเปญนี้ไม่ได้ถูกส่งตามเวลาและกลับเป็นร่าง เพราะคนที่ตั้งเวลาไว้ไม่ได้อยู่ในร้าน ไม่มีสิทธิ์จัดการแคมเปญแล้ว หรือไม่รู้ว่าเป็นใคร — สร้างแคมเปญใหม่เพื่อส่งอีกครั้ง",
  },
};
const VOUCHER_EDITED_NOTE = {
  waiting: {
    note: "This campaign will not be sent at its scheduled time: the attached voucher template was changed after the campaign was scheduled. Check the template, then create a new campaign to send it, or set scheduledAt again through this API.",
    note_th: "แคมเปญนี้จะไม่ถูกส่งตามเวลา เพราะแบบ voucher ที่แนบถูกแก้หลังตั้งเวลา — ตรวจแบบ voucher แล้วสร้างแคมเปญใหม่เพื่อส่งอีกครั้ง",
  },
  drafted: {
    note: "This campaign was not sent and went back to draft: the attached voucher template was changed after the campaign was scheduled or sent. Check the template, then create a new campaign to send it, or set scheduledAt again through this API.",
    note_th: "แคมเปญนี้ไม่ได้ถูกส่งและกลับเป็นร่าง เพราะแบบ voucher ที่แนบถูกแก้หลังตั้งเวลาหรือสั่งส่ง — ตรวจแบบ voucher แล้วสร้างแคมเปญใหม่เพื่อส่งอีกครั้ง",
  },
};

/** ใบที่บันทึกแล้วจะส่งเองตามเวลา: ด้วยสิทธิ์ของใคร แนบ voucher อะไร (ชื่อ/มูลค่าแบบบอกเฉพาะคนที่ดูแบบ voucher ได้ — สิทธิ์เดียวกับรายการแบบ) */
function scheduledNote(actor: MemberActor, templateId: string | null, voucher: AttachedVoucher, by: "you" | "same" | "other"): { note: string; note_th: string } {
  const sees = seesTemplates(actor);
  const [en, th] = !templateId ? ["", ""] : !sees ? [" A voucher is attached.", " · แนบ voucher อยู่ (คุณไม่มีสิทธิ์ดูแบบ voucher)"] : !voucher ? [" The attached voucher template cannot be found.", " · ไม่พบแบบ voucher ที่แนบ"] : [` Attached voucher: "${voucher.name}" - ${voucher.worthEn} for each recipient.`, ` · voucher ที่แนบ: "${voucher.name}" ${voucher.worth} ต่อคน`];
  return {
    note: `At the send time this campaign is sent with ${by === "other" ? "the permissions of whoever scheduled it, not yours" : "your permissions"}.${en}`,
    note_th: `ถึงเวลาแล้วจะส่งด้วยสิทธิ์ของ${by === "you" ? "คุณ" : by === "same" ? "คุณ (ผู้ตั้งเวลาเดิม)" : "ผู้ตั้งเวลาเดิม ไม่ใช่ของคุณ"}${th}`,
  };
}

/**
 * 🔴 สองช่องที่ "ไม่ส่งมา" (`undefined`) = คงของเดิม ไม่ใช่ค่าว่าง:
 *   กลุ่มเป้าหมาย (ไม่มีทั้ง `segmentId` และ `definition`) — ไม่แตะ `segmentJson` ที่แช่แข็งไว้ และไม่ดึงกลุ่มที่บันทึกไว้ฉบับล่าสุดมาแทน
 *     กลุ่มเดิมใช้ไม่ได้ = ปฏิเสธ ให้ส่งกลุ่มใหม่มาด้วย (บันทึกต่อไปก็ส่งไม่ได้อยู่ดี)
 *   `scheduledAt` — คงเวลาเดิม
 * 🔴 ผู้รับผิดชอบการส่งของใบที่ตั้งเวลาไว้: ผู้เรียกส่งสาระการส่งมาเอง (`takesOver`) = ผู้เรียก (ไม่งั้นพนักงานแก้ voucher/กลุ่มในใบของเจ้าของแล้วได้สิทธิ์เจ้าของ)
 *   แก้ชื่ออย่างเดียว = คนเดิม และแบบ voucher ที่เขายืนยันไว้คงเดิม (ไม่งั้นเจ้าของแก้ชื่อใบของพนักงานแล้ว voucher ของพนักงานออกด้วยสิทธิ์เจ้าของ)
 *   `opts.sent` = ช่องที่ผู้เรียกส่งมาจริง (ช่องเสียบ API เติมค่าเดิมทุกช่องก่อนถึงที่นี่) · ไม่บอก = ทุกช่องใน `input`
 * 🔴 การแก้เฉย ๆ ต้องไม่ทำให้ใบที่รอบส่งไม่ส่งกลายเป็นใบที่ถูกส่งเอง:
 *   ใบมีเจ้าของ: เวลาเดิมผ่านไปแล้วและไม่มีเวลาใหม่ในอนาคต = กลับเป็นร่าง + หมายเหตุ
 *   ใบรุ่นเก่า (คอลัมน์ `memberSystemId` ว่าง) รอบส่งข้ามเสมอ ⇒ **ห้ามเขียนคอลัมน์นี้ที่นี่ไม่ว่ากรณีใด** (เขียนที่ `createCampaignV2` ที่เดียว) · ตั้งกลุ่มใหม่ = จำเจ้าของไว้ใน `segmentJson` (`campaignOwner` อ่านได้)
 *     ใบจากหน้าการตลาดรุ่นแรก: การแก้เติม `channels` ⇒ จำไว้ใน `segmentJson.firstGen` ว่ายังส่งไม่ได้ (ระบบเดิมส่งใบแบบนี้ไม่ถึงใคร — แก้ชื่อแล้วต้องไม่กลายเป็นใบที่ส่งได้)
 * 🔴 เขียนผูกสถานะและ "ไม่มีรอบไหนส่งอยู่": กำลังส่ง/เพิ่งส่งจบ/เพิ่งถูกยกเลิก · หรือใบ/แบบ voucher ไม่ใช่อย่างที่ผู้เรียกเห็น (`opts.seenAt` · `opts.seenVoucher`) = 409 ให้โหลดใหม่ ไม่ทับ · ใบที่ส่งค้างแล้วถูกแก้ = ระบบไม่ส่งต่อเอง
 */
export async function updateCampaignV2(ctx: CampaignCtx, actor: MemberActor, id: string, input: SaveCampaignInput, opts: CampaignSeenBy & { sent?: readonly string[] } = {}): Promise<{ id: string; note?: string; note_th?: string }> {
  requireManage(actor);
  const row = await loadRow(ctx, id);
  if (campaignSending(row, new Date())) throw refuse(SENDING_TH);
  if (row.status === "SENT" || row.status === "CANCELLED") {
    throw new MemberInputError("แคมเปญที่ส่งหรือยกเลิกไปแล้วแก้ไม่ได้ — ทำสำเนาแล้วแก้ใบใหม่แทน");
  }
  if (opts.seenAt && opts.seenAt.getTime() !== row.updatedAt.getTime()) throw refuse(EDITED_TH);
  const v = assertInput(input);
  const couponCode = await couponToSave(ctx, input);
  const ownerless = !row.memberSystemId;
  const keep = input.segmentId === undefined && input.definition === undefined;
  const problem = keep ? await audienceProblem({ tenantId: ctx.tenantId, systemId: ctx.memberSystemId, actorUserId: ctx.actorUserId ?? null }, row.segmentJson) : null;
  if (problem) throw new AudienceError(`${problem === UNREADABLE_TH ? "อ่านกลุ่มเป้าหมายเดิมของแคมเปญนี้ไม่ออก" : `กลุ่มเป้าหมายเดิมของแคมเปญนี้ใช้ไม่ได้ (${problem})`} — ส่งกลุ่มเป้าหมายใหม่มาด้วย (segmentId หรือ definition)`);
  const picked = keep ? null : await segmentSnapshot(ctx, actor, input);
  const mark = { ...(picked && ownerless ? { memberSystemId: ctx.memberSystemId } : {}), ...(row.firstGen ? { firstGen: true } : {}) };
  const wanted = input.scheduledAt === undefined ? row.scheduledAt : v.scheduledAt;
  const past = (d: Date | null): boolean => d !== null && d.getTime() <= Date.now();
  const lapsed = !ownerless && past(row.scheduledAt) && past(wanted);
  const scheduledAt = lapsed ? null : wanted;
  const takes = takesOver(opts.sent ?? Object.entries(input).flatMap(([k, x]) => (x === undefined ? [] : [k])));
  const attachVoucherTemplateId = input?.attachVoucherTemplateId?.trim() || null;
  const attached = scheduledAt || opts.seenVoucher !== undefined ? await attachedVoucher(ctx, { ...row, attachVoucherTemplateId }) : null;
  sameVoucher(opts.seenVoucher, attached);
  const voucher = scheduledAt ? attached : null; // ร่างไม่จำแบบ — คนกดส่ง/ตั้งเวลาคือคนที่ยืนยัน
  const base = { ...((picked?.segmentJson ?? row.segmentJson) as Record<string, unknown>), ...mark };
  const segmentJson = takes ? withMark(base, voucher) : base;
  const seg = { ...(picked ?? {}), ...(picked || Object.keys(mark).length > 0 || voucherMark(segmentJson) !== voucherMark(row.segmentJson) ? { segmentJson: asJson(segmentJson) } : {}) };
  const scheduledBy = scheduledAt ? (takes ? actingAs(ctx, actor) : row.scheduledBy) : null;
  const saved = await prisma.mktCampaign.updateMany({
    where: { id: row.id, tenantId: ctx.tenantId, status: row.status as CampaignStatus, updatedAt: row.updatedAt, ...free(new Date()) },
    data: {
      ...SEND_OVER,
      name: v.name,
      channel: v.channels[0]!,
      channels: v.channels,
      content: asJson(v.content),
      variantB: v.variantB ? asJson(v.variantB) : Prisma.DbNull,
      holdoutPct: v.holdoutPct,
      ...seg,
      attachVoucherTemplateId,
      couponCode,
      scheduledAt,
      status: scheduledAt ? "SCHEDULED" : "DRAFT",
      scheduledBy,
      message: v.content.line ?? v.content.sms ?? v.content.email?.body ?? "",
    },
  });
  if (saved.count === 0) throw refuse(EDITED_TH);
  if (ownerless && scheduledAt) return { id: row.id, ...OWNERLESS_NOTE };
  if (row.firstGen) return { id: row.id, ...FIRST_GEN_NOTE };
  if (!scheduledAt) return { id: row.id, ...(lapsed ? LAPSED_NOTE : {}) };
  const stopped = takes ? {} : await schedulerNote(ctx, { ...row, status: "SCHEDULED", scheduledBy, sendClaimBy: null }); // รับผิดชอบเอง = ผ่านด่านสิทธิ์และเพิ่งจำแบบ voucher
  return { id: row.id, ...("note" in stopped ? stopped : scheduledNote(actor, attachVoucherTemplateId, voucher, takes ? "you" : scheduledBy === actingAs(ctx, actor) ? "same" : "other")) };
}

async function toDto(ctx: CampaignCtx, row: CampaignRow): Promise<CampaignDto> {
  const seg = (row.segmentJson ?? {}) as Record<string, unknown>;
  return {
    id: row.id,
    name: row.name,
    status: statusOf(row),
    sending: campaignSending(row, new Date()),
    segmentId: row.segmentId,
    segmentName: typeof seg.name === "string" ? seg.name : null,
    audience: await audienceView({ tenantId: ctx.tenantId, systemId: row.memberSystemId ?? ctx.memberSystemId }, row.segmentJson),
    channels: channelsOf(row),
    content: parseContent(row.content),
    variantB: row.variantB ? parseContent(row.variantB) : null,
    holdoutPct: row.holdoutPct,
    attachVoucherTemplateId: row.attachVoucherTemplateId,
    couponCode: row.couponCode,
    scheduledAt: row.scheduledAt,
    sentAt: row.sentAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

/**
 * หา (หรือเปิดใช้) "ระบบการตลาด" ของร้าน แล้วประกอบ ctx ให้ผู้เรียก
 *
 * 🔴 แคมเปญเป็นของระบบ MARKETING แต่ผู้ใช้เข้ามาจากหน้าระบบสมาชิก ⇒ ต้องแปลให้ตรงนี้ที่เดียว
 *    (ถ้าปล่อยให้แต่ละหน้าหาเอง วันหนึ่งจะมี 2 ระบบการตลาดในร้านเดียวโดยไม่มีใครตั้งใจ)
 * 🔴 `create` = true ได้เฉพาะคนที่จัดการแคมเปญได้ — คนที่แค่เปิดดูต้องไม่สร้างระบบใหม่ให้ร้าน
 */
export async function resolveCampaignCtx(
  tenantId: string,
  memberSystemId: string,
  actorUserId: string | null,
  opts: { create?: boolean } = {},
): Promise<CampaignCtx> {
  const found = await prisma.appSystem.findFirst({
    where: { tenantId, type: "MARKETING" },
    orderBy: { createdAt: "asc" },
    select: { id: true },
  });
  if (found) return { tenantId, systemId: found.id, memberSystemId, actorUserId };
  if (!opts.create) return { tenantId, systemId: "", memberSystemId, actorUserId };
  const made = await prisma.appSystem.create({ data: { tenantId, type: "MARKETING", name: "แคมเปญการตลาด" } });
  return { tenantId, systemId: made.id, memberSystemId, actorUserId };
}

export async function getCampaign(ctx: CampaignCtx, actor: MemberActor, id: string): Promise<CampaignDto> {
  requireRead(actor);
  const row = await loadRow(ctx, id);
  return { ...(await toDto(ctx, row)), voucherMark: seesTemplates(actor) ? ((await attachedVoucher(ctx, row))?.mark ?? null) : null, ...(await schedulerNote(ctx, row)) };
}

/** ร่างที่ไม่มีเวลาแต่ยังมี `scheduledBy` = ถูกดึงกลับเพราะคนตั้งเวลา หรือแบบ voucher ถูกแก้ (`VOUCHER_DRAFTED`) — `backToDraft` เขียนที่เดียว ทางอื่นล้างช่องนี้ */
async function schedulerNote(ctx: CampaignCtx, row: CampaignRow): Promise<{ note?: string; note_th?: string }> {
  if (row.status === "DRAFT") return !row.scheduledBy || row.scheduledAt ? {} : row.scheduledBy === VOUCHER_DRAFTED ? VOUCHER_EDITED_NOTE.drafted : SCHEDULER_NOTE.drafted;
  if (row.status !== "SCHEDULED" || !row.memberSystemId || row.sendClaimBy) return {};
  if (!(await senderActor(ctx.tenantId, { by: row.scheduledBy, hand: false }, new Date()))) return SCHEDULER_NOTE.waiting;
  return voucherMark(row.segmentJson) && voucherEdited(row.segmentJson, await attachedVoucher(ctx, row)) ? VOUCHER_EDITED_NOTE.waiting : {};
}

// ───────────────────────── กลุ่มเป้าหมาย + ที่อยู่ปลายทาง ─────────────────────────

type AudienceMember = {
  id: string;
  name: string;
  memberCode: string;
  email: string | null;
  phone: string | null;
  tierDefId: string | null;
  tier: string;
};

/** 🔴 กลุ่มอ่านไม่ออก/ใช้ไม่ได้ = ไม่ส่งใคร (ไม่ใช่ส่งทุกคน) */
async function whereOf(ctx: CampaignCtx, row: CampaignRow): Promise<Prisma.CustomerWhereInput> {
  try {
    return await audienceWhere({ tenantId: ctx.tenantId, systemId: row.memberSystemId ?? ctx.memberSystemId, actorUserId: ctx.actorUserId ?? null }, frozenAudience(row.segmentJson));
  } catch (e) {
    if (!(e instanceof MemberInputError)) throw e;
    throw blocked(e.message === UNREADABLE_TH ? "อ่านกลุ่มเป้าหมายไม่ออก" : `กลุ่มเป้าหมายใช้ไม่ได้ (${e.message})`, "campaign-audience", "กลุ่มเป้าหมายใช้ไม่ได้", false, "ต้องตั้งกลุ่มใหม่ก่อนส่ง หรือสร้างแคมเปญใหม่");
  }
}

async function audienceOf(ctx: CampaignCtx, row: CampaignRow): Promise<AudienceMember[]> {
  const memberSystemId = row.memberSystemId ?? ctx.memberSystemId;
  const where = await whereOf(ctx, row);
  const rows = await prisma.customer.findMany({
    where: { ...where, tenantId: ctx.tenantId, memberSystemId },
    select: { id: true, name: true, firstName: true, lastName: true, memberCode: true, email: true, phone: true, tierDefId: true, tier: true },
    orderBy: { id: "asc" },
  });
  return rows.map((c) => ({
    id: c.id,
    name: [c.firstName, c.lastName].filter(Boolean).join(" ").trim() || c.name || "สมาชิก",
    memberCode: c.memberCode ?? "",
    email: c.email,
    phone: c.phone,
    tierDefId: c.tierDefId,
    tier: c.tier,
  }));
}

type AddressBook = {
  consent: Map<string, Set<string>>;
  line: Map<string, string>;
  push: Map<string, string[]>;
  tierName: Map<string, string>;
  smsOpen: boolean;
};

async function addressBookOf(ctx: CampaignCtx, row: CampaignRow, members: AudienceMember[]): Promise<AddressBook> {
  const ids = members.map((m) => m.id);
  const memberSystemId = row.memberSystemId ?? ctx.memberSystemId;
  const [consents, identities, devices, tiers] = await Promise.all([
    prisma.memberConsent.findMany({
      where: { tenantId: ctx.tenantId, customerId: { in: ids }, granted: true },
      select: { customerId: true, channel: true },
    }),
    prisma.memberChannelIdentity.findMany({
      where: { tenantId: ctx.tenantId, channel: "LINE", customerId: { in: ids } },
      select: { customerId: true, externalId: true },
    }),
    prisma.memberPushDevice.findMany({
      where: { tenantId: ctx.tenantId, customerId: { in: ids } },
      select: { customerId: true, token: true },
    }),
    listTierDefs({ tenantId: ctx.tenantId, systemId: memberSystemId, actorUserId: ctx.actorUserId ?? null }),
  ]);

  const consent = new Map<string, Set<string>>();
  for (const c of consents) {
    const set = consent.get(c.customerId) ?? new Set<string>();
    set.add(c.channel);
    consent.set(c.customerId, set);
  }
  const line = new Map<string, string>();
  for (const i of identities) if (!line.has(i.customerId)) line.set(i.customerId, i.externalId);
  const push = new Map<string, string[]>();
  for (const d of devices) push.set(d.customerId, [...(push.get(d.customerId) ?? []), d.token]);
  const tierName = new Map<string, string>();
  for (const t of tiers) tierName.set(t.id, t.name);

  return { consent, line, push, tierName, smsOpen: getSmsProvider() !== null };
}

type Pick = { channel: CampaignChannel; to: string };

/**
 * ช่องทางแรกใน `channels` ที่ลูกค้า **ยินยอม ณ ตอนนี้** และมีที่อยู่ให้ส่งจริง
 * คืน `null` พร้อมเหตุผลไทยเมื่อไม่มีช่องไหนใช้ได้ (ผู้เรียกบันทึกเป็น SKIPPED)
 */
function pickChannel(
  channels: CampaignChannel[],
  content: CampaignContent,
  m: AudienceMember,
  book: AddressBook,
): { pick: Pick | null; reason: string } {
  const granted = book.consent.get(m.id) ?? new Set<string>();
  const notes: string[] = [];
  for (const ch of channels) {
    if (!hasContentFor(content, ch)) {
      notes.push(`${CAMPAIGN_CHANNEL_LABELS[ch]}: ยังไม่ได้พิมพ์ข้อความ`);
      continue;
    }
    if (!granted.has(ch)) {
      notes.push(`${CAMPAIGN_CHANNEL_LABELS[ch]}: ยังไม่ได้ยินยอมรับข่าวสาร`);
      continue;
    }
    if (ch === "LINE") {
      const id = book.line.get(m.id);
      if (id) return { pick: { channel: "LINE", to: id }, reason: "" };
      notes.push("LINE: ยังไม่ได้ผูกบัญชีไลน์กับสมาชิกคนนี้");
      continue;
    }
    if (ch === "EMAIL") {
      if (m.email?.trim()) return { pick: { channel: "EMAIL", to: m.email.trim() }, reason: "" };
      notes.push("อีเมล: ยังไม่มีอีเมลในโปรไฟล์");
      continue;
    }
    if (ch === "SMS") {
      if (!book.smsOpen) {
        notes.push("SMS: ร้านยังไม่ได้เชื่อมเกตเวย์ SMS");
        continue;
      }
      if (m.phone?.trim()) return { pick: { channel: "SMS", to: m.phone.trim() }, reason: "" };
      notes.push("SMS: ยังไม่มีเบอร์ในโปรไฟล์");
      continue;
    }
    const tokens = book.push.get(m.id) ?? [];
    if (tokens.length > 0) return { pick: { channel: "PUSH", to: tokens.join(",") }, reason: "" };
    notes.push("push: ยังไม่ได้ลงแอปหรือปิดแจ้งเตือนไว้");
  }
  // 🔴 ข้อความนี้ต้องบอกครบทั้งสองเหตุผลเสมอ (ยังไม่ได้ผูกช่องทาง / ยกเลิกรับข่าวสาร)
  //    หน้ารายละเอียดแคมเปญคือที่เดียวที่ทีมจะรู้ว่า "ทำไมคนนี้ไม่ได้รับ" — ต้องตอบให้ตรงจุด
  return {
    pick: null,
    reason: `ยังไม่ได้ส่ง — ไม่มีช่องทางที่ส่งถึงคนนี้ได้ (ยังไม่ได้ผูกช่องทาง หรือยกเลิกรับข่าวสารไว้)${notes.length ? ` · ${notes.join(" · ")}` : ""}`,
  };
}

// ───────────────────────── เพดาน ─────────────────────────

async function limitOf(tenantId: string, key: "messagesPerDay" | "campaignsPerMonth", fallback: number): Promise<number> {
  const t = await prisma.tenant.findUnique({ where: { id: tenantId }, select: { limits: true } });
  const limits = (t?.limits ?? {}) as Record<string, unknown>;
  const member = (limits.member ?? {}) as Record<string, unknown>;
  const v = Number(member[key]);
  return Number.isFinite(v) && v >= 0 ? v : fallback;
}

async function remainingMessagesToday(tenantId: string, now: Date): Promise<{ cap: number; remaining: number }> {
  const cap = await limitOf(tenantId, "messagesPerDay", MEMBER_LIMITS.messagesPerDay);
  const sentToday = await prisma.mktRecipient.count({
    where: { tenantId, status: "SENT", sentAt: { gte: thaiDayStart(now) } },
  });
  return { cap, remaining: Math.max(0, cap - sentToday) };
}

// ───────────────────────── วางแผนส่ง (ใช้ร่วมกันระหว่าง preview กับ send) ─────────────────────────

type Plan =
  | { kind: "HOLDOUT"; member: AudienceMember; existingId: string | null }
  | { kind: "SKIP"; member: AudienceMember; reason: string; existingId: string | null }
  | { kind: "SEND"; member: AudienceMember; pick: Pick; variant: "A" | "B"; existingId: string | null };

type RecipientRow = { id: string; customerId: string | null; status: string; sentAt: Date | null; variant: string | null; channel: string | null; error: string | null };

const VOUCHER_PENDING_TH = "voucher ของแคมเปญนี้เกินเพดานที่ออกได้เอง — รออนุมัติก่อนแล้วส่งอีกครั้ง";
const VOUCHER_REFUSED_TH = "ออก voucher ให้คนนี้ไม่ได้: ";
/** ถูกปฏิเสธด้วยกติกา/เพดาน/สิทธิ์ของคนสั่ง (ไม่ใช่ระบบสะดุด) */
const ruledOut = (r: RecipientRow): boolean => r.status === "FAILED" && !!r.error && (r.error === VOUCHER_PENDING_TH || r.error.startsWith(VOUCHER_REFUSED_TH));

async function buildPlan(
  ctx: CampaignCtx,
  row: CampaignRow,
  skipRuledOut = false,
): Promise<{ plans: Plan[]; audience: AudienceMember[]; book: AddressBook; done: RecipientRow[] }> {
  const audience = await audienceOf(ctx, row);
  const book = await addressBookOf(ctx, row, audience);
  const existing = (await prisma.mktRecipient.findMany({
    where: { tenantId: ctx.tenantId, campaignId: row.id },
    select: { id: true, customerId: true, status: true, sentAt: true, variant: true, channel: true, error: true },
  })) as RecipientRow[];
  const byCustomer = new Map<string, RecipientRow>();
  for (const r of existing) if (r.customerId) byCustomer.set(r.customerId, r);

  const channels = channelsOf(row);
  const content = parseContent(row.content);
  const hasB = !!row.variantB;
  const plans: Plan[] = [];
  const done: RecipientRow[] = [];

  for (const m of audience) {
    const ex = byCustomer.get(m.id) ?? null;
    // ทำไปแล้ว (ส่งแล้ว/ข้ามแล้ว/กลุ่มเทียบ/กำลังส่ง) — ส่งซ้ำได้เฉพาะ PENDING/FAILED ที่ไม่มีเวลาส่ง (ปุ่มส่งรุ่นแรกทิ้งแถว PENDING ที่มี `sentAt`)
    if (ex && ((ex.status !== "PENDING" && ex.status !== "FAILED") || ex.sentAt || (skipRuledOut && ruledOut(ex)))) {
      done.push(ex);
      continue;
    }

    if (!ex && row.holdoutPct > 0 && hashPct(row.id, m.id) < row.holdoutPct) {
      plans.push({ kind: "HOLDOUT", member: m, existingId: null });
      continue;
    }
    const { pick, reason } = pickChannel(channels, content, m, book);
    if (!pick) {
      plans.push({ kind: "SKIP", member: m, reason, existingId: ex?.id ?? null });
      continue;
    }
    plans.push({ kind: "SEND", member: m, pick, variant: variantOf(row.id, m.id, hasB), existingId: ex?.id ?? null });
  }
  return { plans, audience, book, done };
}

/** มูลค่าต่อใบของ voucher ที่แคมเปญนี้แนบ (0 = ไม่ได้แนบ) */
async function attachedVoucherValue(ctx: CampaignCtx, row: CampaignRow): Promise<number> {
  if (!row.attachVoucherTemplateId) return 0;
  const tpl = await prisma.voucherTemplate.findFirst({
    where: { id: row.attachVoucherTemplateId, tenantId: ctx.tenantId, systemId: row.memberSystemId ?? ctx.memberSystemId },
    select: { value: true },
  });
  return tpl?.value ?? 0;
}

/** ค่ากลางของ "% ใช้สิทธิ์" จากแคมเปญก่อนหน้าของระบบนี้ (ไม่มีสถิติ = ค่าปริยาย) */
async function expectedUsePct(ctx: CampaignCtx, excludeCampaignId: string): Promise<number> {
  const rows = await prisma.campaignVariantStat.findMany({
    where: { tenantId: ctx.tenantId, systemId: ctx.systemId, sent: { gt: 0 }, campaignId: { not: excludeCampaignId } },
    select: { sent: true, used: true },
  });
  if (rows.length === 0) return DEFAULT_EXPECTED_USE_PCT;
  const pcts = rows.map((r) => (r.used / r.sent) * 100).sort((a, b) => a - b);
  const mid = Math.floor(pcts.length / 2);
  const median = pcts.length % 2 === 1 ? pcts[mid]! : ((pcts[mid - 1]! + pcts[mid]!) / 2);
  return Math.round(median * 10) / 10;
}

export async function previewCampaign(ctx: CampaignCtx, actor: MemberActor, id: string): Promise<CampaignPreview> {
  requireRead(actor);
  const row = await loadRow(ctx, id);
  const { plans, audience, done } = await buildPlan(ctx, row);
  const refusal = await sendRefusal(ctx, row);

  const byChannel = { LINE: 0, EMAIL: 0, SMS: 0, PUSH: 0, none: 0 };
  let willSend = 0;
  let holdout = 0;
  let smsCount = 0;
  for (const p of plans) {
    if (p.kind === "HOLDOUT") holdout += 1;
    else if (p.kind === "SKIP") byChannel.none += 1;
    else {
      willSend += 1;
      byChannel[p.pick.channel] += 1;
      if (p.pick.channel === "SMS") smsCount += 1;
    }
  }
  // คนที่ตัดสินไปแล้วรอบก่อน (ส่ง/ข้าม/กลุ่มเทียบ) ไม่อยู่ใน plans — ยังต้องนับให้ครบกลุ่มเป้าหมาย
  // 🔴 "จะส่งจริง" นับเฉพาะข้อความที่ **ยังไม่ได้ส่ง** (ที่ส่งแล้วไม่ถูกส่งซ้ำ) ⇒ เข้าช่อง none
  for (const d of done) {
    if (d.status === "HOLDOUT") holdout += 1;
    else byChannel.none += 1;
  }

  const voucherValue = await attachedVoucherValue(ctx, row);
  const { remaining } = await remainingMessagesToday(ctx.tenantId, new Date());

  return {
    audience: audience.length,
    willSend,
    holdout,
    byChannel,
    maxCostSatang: willSend * voucherValue + smsCount * SMS_COST_SATANG,
    expectedUsePct: await expectedUsePct(ctx, row.id),
    remainingToday: remaining,
    overCap: willSend > remaining,
    ...(refusal ? { blocked: refusal.message } : {}),
  };
}

// ───────────────────────── ตัวส่งจริง (ปริยาย · ฉีดแทนได้) ─────────────────────────

/** เหตุจาก `sendEmailRich` → ข้อความในรายชื่อผู้รับ */
function mailErrorTh(code = ""): string {
  if (code === "INVALID_HEADER" || code === "NO_RECIPIENT") return "ที่อยู่อีเมลหรือหัวเรื่องใช้ส่งไม่ได้";
  if (code === "TRANSPORT_ERROR") return "ติดต่อผู้ให้บริการอีเมลไม่ได้";
  if (code === "PROVIDER_429") return "ผู้ให้บริการอีเมลยังไม่รับเพิ่มในตอนนี้ (ส่งถี่เกินหรือเกินโควตา)";
  return `ผู้ให้บริการอีเมลไม่รับอีเมลฉบับนี้ (${code.replace("PROVIDER_", "")})`;
}

/** ผู้ให้บริการขอให้ช้าลง (429) หรือล่มชั่วคราว (5xx): รอก่อนลองครั้งที่สอง/สาม */
const MAIL_RETRY_MS = [1_000, 3_000];
/** `Retry-After` นานกว่านี้ = เกินโควตา ไม่ใช่ส่งถี่ — รอไปก็ไม่ทัน ไม่ลองซ้ำ */
const RETRY_AFTER_MAX_MS = 5_000;
/** 🔴 รอรวมต่อรอบ (งานตามเวลาหนึ่งครั้งรวมทุกใบ · กดส่งเองหนึ่งครั้ง): คำขอ/cron มีเวลา 300 วิ รวมงานอื่น — หมดแล้วยิงคนละครั้งเดียว */
const MAIL_WAIT_TOTAL_MS = 45_000;
type MailPace = { left: number };
const mailPace = (): MailPace => ({ left: MAIL_WAIT_TOTAL_MS });

/**
 * ส่งอีเมลข้อความล้วนหนึ่งฉบับแล้วบอกผลจริง · `retry` = ลองใหม่เมื่อผู้ให้บริการขอให้ช้าลง (กุญแจกันส่งซ้ำเดิม ⇒ ฉบับที่รับไปแล้วไม่ออกซ้ำ) · `code` = รหัสเหตุล้วน (ไม่มีที่อยู่ผู้รับ)
 * 🔴 ไม่ใช่ `sendEmail`: ตัวนั้นไม่บอกผล ⇒ อีเมลที่ถูกปฏิเสธถูกนับว่าส่งแล้ว
 */
export async function sendPlainMail(mail: { to: [string]; subject: string; text: string }, idempotencyKey?: string, retry?: { pace: MailPace; wait: (ms: number) => Promise<void> }): Promise<SendResult & { code?: string }> {
  // 🔴 import แบบ dynamic โดยตั้งใจ: `core/email` ลากถึง `@/lib/env` ซึ่ง **ตรวจ env ตอนโหลดไฟล์**
  //    ไฟล์นี้ถูกดึงเข้ากราฟของ `outbox-consumers.ts` (ทะเบียนคิว) ที่ต้องอ่านได้แม้ไม่มี env
  //    (fitness รัน 2 โหมด · บทเรียน `reference_shark_precommit_fitness_no_env`)
  const [{ sendEmailRich }, { emailEnabled }] = await Promise.all([import("@/lib/core/email"), import("@/lib/env")]);
  let after = 0;
  const viaFetch: typeof fetch = async (url, init) => {
    const res = await fetch(url, init);
    after = Number(res.headers?.get("retry-after") ?? 0) * 1_000 || 0;
    return res;
  };
  for (let i = 0; ; i++) {
    after = 0;
    // `html` เว้นไว้ = คำขอถึงผู้ให้บริการเป็นข้อความล้วน ผู้ส่ง หัวเรื่อง เนื้อความ เท่ากับ `sendEmail` ทุกช่อง (ข้อสอบ RT.8 เทียบสองตัวกัน) · ไม่มีกุญแจผู้ให้บริการ (dev) = ไม่ฉีด fetch ไม่งั้นข้ามทางจำลองของ `sendEmailRich`
    const r = await sendEmailRich({ ...mail, ...(idempotencyKey ? { idempotencyKey } : {}) } as unknown as Parameters<typeof sendEmailRich>[0], emailEnabled ? { fetch: viaFetch } : undefined);
    if (r.ok) return { ok: true };
    const ms = Math.max(MAIL_RETRY_MS[i] ?? Infinity, after);
    if (!retry || !/^PROVIDER_(429|5\d\d)$/.test(r.error ?? "") || after > RETRY_AFTER_MAX_MS || ms > retry.pace.left) return { ok: false, error: mailErrorTh(r.error), code: r.error };
    retry.pace.left -= ms;
    await retry.wait(ms);
  }
}

function defaultDeps(tenantId: string, systemId: string | null, pace: MailPace, wait: CampaignDeps["wait"], refused: Map<string, number>): Senders {
  return {
    line: async (req) => {
      const r = await pushToContact({ tenantId, channel: "LINE", externalUserId: req.to, text: req.body, customerId: req.customerId, systemId });
      return { ok: r.ok, error: r.reason };
    },
    email: async (req) => {
      if (/@phone\.shark\.in\.th$/i.test(req.to)) return { ok: false, error: "สมาชิกคนนี้สมัครด้วยเบอร์โทร ยังไม่มีอีเมลจริง" };
      const mail = { to: [req.to] as [string], subject: req.subject ?? "ข่าวสารจากร้าน", text: req.body };
      const r = await sendPlainMail(mail, `campaign-${sha256(JSON.stringify([req.recipientId, mail]))}`, { pace, wait: wait ?? ((ms) => new Promise((done) => setTimeout(done, ms))) });
      if (r.code) refused.set(r.code, (refused.get(r.code) ?? 0) + 1);
      return { ok: r.ok, error: r.error };
    },
    sms: async (req) => {
      const provider = getSmsProvider();
      if (!provider) return { ok: false, error: "ร้านยังไม่ได้เชื่อมเกตเวย์ SMS" };
      const r = await provider.send({ to: req.to, text: req.body });
      return { ok: r.ok, error: r.error };
    },
    push: async (req) => {
      const r = await sendPushToCustomerTokens(tenantId, req.to.split(","), { title: req.title ?? "ข่าวสารจากร้าน", body: req.body });
      return { ok: r.sent > 0, error: r.sent > 0 ? undefined : (r.failures[0] ?? "ส่งแจ้งเตือนไม่ถึงเครื่องของลูกค้า") };
    },
  };
}

function bodyFor(content: CampaignContent, channel: CampaignChannel): { body: string; subject?: string; title?: string } {
  if (channel === "LINE") return { body: content.line ?? "" };
  if (channel === "SMS") return { body: content.sms ?? "" };
  if (channel === "EMAIL") return { body: content.email?.body ?? "", subject: content.email?.subject ?? "" };
  return { body: content.push?.body ?? "", title: content.push?.title ?? "" };
}

// ───────────────────────── ส่ง ─────────────────────────

export type SendOptions = CampaignSeenBy & { now?: Date; deps?: CampaignDeps };

/** ส่งไม่ได้จนกว่าคนจะแก้ใบ — โยนก่อนเขียนอะไรทั้งสิ้น · งานตามเวลาถอยใบเป็นร่าง + แจ้ง (`backToDraft`) */
class CampaignBlockedError extends MemberInputError {
  constructor(
    /** เกิดอะไรขึ้น (ไม่รวมวิธีแก้) */
    readonly reason: string,
    /** แหล่งเหตุใน OpsEvent */
    readonly source: string,
    /** เหตุสั้น ๆ ใน OpsEvent (ไม่ทวนค่าของร้าน) */
    readonly why: string,
    /** ข้อความยังไม่บอกว่าให้ทำอะไรต่อ — ขึ้นกับว่ามีคนได้รับไปแล้วหรือยัง (`backToDraft` ต่อให้) */
    readonly open = false,
    /** วิธีแก้เมื่อยังไม่มีใครได้รับ — ต่อท้ายข้อความถึงคนกดส่งเอง · มีคนได้รับไปแล้ว `backToDraft` ใช้คำอื่น (สร้างใบใหม่เฉย ๆ = คนเดิมได้ซ้ำ) */
    readonly fix = "",
  ) {
    super(fix ? `${reason} — ${fix}` : reason);
  }
}
const blocked = (reason: string, source: string, why: string, open = false, fix = ""): CampaignBlockedError => nothingWritten(new CampaignBlockedError(reason, source, why, open, fix));

/**
 * ใบรุ่นแรก: ปุ่มส่งของหน้าการตลาดรุ่นแรกแค่บันทึกรายชื่อแล้วขึ้นว่า "ส่งแล้ว" (แถวผู้รับ PENDING ที่มี `sentAt` — ระบบนี้ไม่มีวันสร้างแถวแบบนั้น)
 * ⇒ ส่งต่อจากใบนั้น = โปรเก่าออกจริงถึงทุกคน · ใบจากหน้านั้นส่งไม่ได้เลย (แก้แล้วก็ตาม) ต้องสร้างใบใหม่ — ระบบเดิมส่งใบแบบนี้แล้วไม่ถึงใคร
 */
async function sendRefusal(ctx: CampaignCtx, row: CampaignRow): Promise<CampaignBlockedError | null> {
  const fake = row.status === "SENT" && (row.firstGen || (await prisma.mktRecipient.findFirst({ where: { tenantId: ctx.tenantId, campaignId: row.id, status: "PENDING", sentAt: { not: null } }, select: { id: true } })));
  if (fake) return blocked("แคมเปญนี้ถูกกดส่งจากหน้าการตลาดรุ่นแรก ซึ่งบันทึกรายชื่อไว้แต่ไม่ได้ส่งข้อความจริง จึงส่งต่อจากใบนี้ไม่ได้ — สร้างแคมเปญใหม่แล้วส่งใบใหม่แทน", "campaign-first-gen", "ใบรุ่นแรกที่ถูกกดส่งไปแล้ว");
  if (row.firstGen) return blocked("แคมเปญรุ่นเก่านี้สร้างจากหน้าการตลาดรุ่นแรก ส่งจากใบนี้ไม่ได้ — สร้างแคมเปญใหม่เพื่อส่ง", "campaign-first-gen", "ใบจากหน้าการตลาดรุ่นแรก");
  return null;
}

export async function sendCampaignV2(
  ctx: CampaignCtx,
  actor: MemberActor,
  id: string,
  opts: SendOptions = {},
): Promise<SendCampaignResult> {
  requireManage(actor);
  const row = await loadRow(ctx, id);
  if (row.status === "CANCELLED") {
    throw new MemberInputError("แคมเปญนี้ถูกยกเลิกไปแล้ว — ทำสำเนาแล้วส่งใบใหม่ได้");
  }
  const now = opts.now ?? new Date();
  if (campaignSending(row, now)) throw refuse(SENDING_AGAIN_TH);
  const refusal = await sendRefusal(ctx, row);
  if (refusal) throw refusal;
  if (opts.seenAt && opts.seenAt.getTime() !== row.updatedAt.getTime()) throw refuse(EDITED_TH);

  // ตั้งเวลาไว้ข้างหน้า → ยังไม่ส่ง (cron รายชั่วโมงมารับช่วงเมื่อถึงเวลา)
  //   ใบรุ่นเก่าที่ส่งแล้วแต่มีเวลาในอนาคต: ระบบเดิมก็ไม่ส่ง
  if ((row.status !== "SENT" || !row.memberSystemId) && row.scheduledAt && row.scheduledAt.getTime() > now.getTime()) {
    await whereOf(ctx, row);
    const voucher = await attachedVoucher(ctx, row);
    sameVoucher(opts.seenVoucher, voucher);
    const set = await prisma.mktCampaign.updateMany({
      where: { id: row.id, tenantId: ctx.tenantId, status: row.status as CampaignStatus, scheduledAt: row.scheduledAt, updatedAt: row.updatedAt, ...free(now) }, // คนอื่นเพิ่งแก้ = คนกดยังไม่เห็นของใหม่ ไม่รับผิดชอบแทน
      data: { ...SEND_OVER, status: "SCHEDULED", scheduledBy: actingAs(ctx, actor), ...(voucher || voucherMark(row.segmentJson) ? { segmentJson: asJson(withMark(row.segmentJson, voucher)) } : {}) },
    });
    if (set.count === 0) throw refuse(EDITED_TH);
    return { sent: 0, failed: 0, skipped: 0, holdout: 0, status: "SCHEDULED", voucher: attachedView(actor, row.attachVoucherTemplateId, voucher), ...(row.memberSystemId ? scheduledNote(actor, row.attachVoucherTemplateId, voucher, "you") : OWNERLESS_NOTE) };
  }

  return runSend(ctx, row, actor, { by: actingAs(ctx, actor), hand: true }, now, opts.deps, false, opts.seenVoucher);
}

/**
 * ค่าของ `{voucher}` เมื่อไม่ได้แนบแบบ voucher — ตรวจซ้ำตอนส่ง (แคมเปญเก่าที่บันทึกก่อนมีด่าน · คูปองถูกลบหลังตั้งเวลา)
 * 🔴 ข้อความใช้ `{voucher}` แต่โค้ดไม่มีจริง = **ไม่ส่งทั้งแคมเปญ**: ส่งไปแล้วเรียกคืนไม่ได้ และแทนด้วยค่าว่างก็ได้ข้อความชวนใช้โค้ดที่ไม่มีโค้ด
 *    ข้อความไม่ใช้ `{voucher}` = ส่งตามปกติ (โค้ดไม่ออกไปถึงลูกค้า)
 */
async function couponToSend(ctx: CampaignCtx, row: CampaignRow): Promise<string> {
  const saved = row.couponCode?.trim();
  if (!saved || row.attachVoucherTemplateId) return ""; // แนบแบบ voucher: ออกใบไม่ได้ = ไม่ส่งคนนั้น ⇒ ไม่มีวันใช้โค้ดคูปอง
  const code = await knownCouponCode(ctx.tenantId, row.memberSystemId ?? ctx.memberSystemId, saved);
  if (code) return code;
  const uses = (t: string) => renderMessage(t, { voucher: "A" }) !== renderMessage(t, { voucher: "B" });
  const texts = [parseContent(row.content), parseContent(row.variantB)].flatMap((c) => channelsOf(row).flatMap((ch) => Object.values(bodyFor(c, ch))));
  if (!texts.some(uses)) return "";
  throw blocked("ยังไม่ได้ส่ง — ข้อความใช้ {voucher} แต่โค้ดคูปองของแคมเปญนี้ไม่มีในระบบคูปองของร้าน", "campaign-coupon", "โค้ดคูปองไม่มีจริง", false, "แก้โค้ดคูปองหรือเอา {voucher} ออกจากข้อความ แล้วส่งอีกครั้ง หรือสร้างแคมเปญใหม่");
}

/**
 * สิทธิ์ปัจจุบันของคนที่ตั้งเวลา/กดส่งเอง — งานตามเวลาทำใบของเขาด้วยสิทธิ์นี้ ไม่ใช่สิทธิ์เจ้าของร้าน (เพดาน/การขออนุมัติออก voucher ต้องยังมีผล)
 * ออกจากร้าน คีย์ถูกปิด/หมดอายุ ไม่รู้ว่าใคร หรือจัดการแคมเปญไม่ได้แล้ว = null (ไม่ส่ง)
 */
async function senderActor(tenantId: string, sender: Sender, now: Date): Promise<MemberActor | null> {
  let actor: MemberActor | null = null;
  if (sender.by?.startsWith(KEY_PREFIX)) {
    const key = await prisma.apiKey.findFirst({ where: { id: sender.by.slice(KEY_PREFIX.length), tenantId, revokedAt: null, OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] }, select: { id: true, scopesJson: true, createdById: true } });
    if (key) actor = memberActorForKey({ keyId: key.id, scopes: Array.isArray(key.scopesJson) ? key.scopesJson.filter((x): x is string => typeof x === "string") : [], createdById: key.createdById });
  } else if (sender.by) {
    const m = await prisma.membership.findFirst({ where: { tenantId, userId: sender.by, acceptedAt: { not: null } }, select: { role: true, unitAccess: true, permissions: true } });
    if (m) actor = toMemberActor(sender.by, m);
  }
  return actor && canManageCampaigns(actor) ? actor : null;
}

/** คนตั้งเวลาไม่มีสิทธิ์แล้ว/ไม่รู้ว่าใคร */
const SCHEDULER_SOURCE = "campaign-scheduler", VOUCHER_SOURCE = "campaign-voucher";
const noScheduler = (row: CampaignRow): CampaignBlockedError => {
  const known = !!row.scheduledBy && row.scheduledBy !== NOBODY;
  return known
    ? blocked(`คนที่ตั้งเวลาส่งแคมเปญนี้ไม่ได้อยู่ในร้านหรือไม่มีสิทธิ์จัดการแคมเปญแล้ว ระบบจึงไม่ส่งให้เอง`, SCHEDULER_SOURCE, "คนตั้งเวลาไม่มีสิทธิ์แล้ว", true)
    : blocked(`ระบบไม่รู้ว่าใครเป็นคนตั้งเวลาส่งแคมเปญนี้ จึงไม่ส่งให้เอง`, SCHEDULER_SOURCE, "ไม่รู้ว่าใครตั้งเวลา", true);
};

/** ใบถูกปิด: ส่งใบเดิมซ้ำได้เฉพาะเหตุที่ไม่ได้อยู่ในตัวใบ (`open` — ใบที่ปิดแล้วแก้ไม่ได้) · 🔴 `got` คนได้รับไปแล้ว ⇒ ห้ามแนะให้สร้างใบใหม่โดยไม่บอกให้กันคนกลุ่มนี้ออก */
const againTh = (open: boolean, got: string | null): string =>
  `${open ? "สั่งส่งแคมเปญนี้อีกครั้งเพื่อส่งเฉพาะคนที่เหลือ " : ""}${got ? `${open ? "หรือถ้า" : "ถ้า"}สร้างแคมเปญใหม่ ให้เลือกกลุ่มที่ไม่รวม ${got} ไม่อย่างนั้นคนเดิมจะได้ข้อความซ้ำ` : `${open ? "หรือ" : ""}สร้างแคมเปญใหม่`}`;
/** ยังไม่มีใครได้รับ (ใบกลับเป็นร่าง — หน้าเว็บตั้งเวลาใบเดิมซ้ำไม่ได้) */
const RENEW_TH = "ตรวจข้อความ กลุ่มผู้รับ และ voucher ที่แนบ แล้วสร้างแคมเปญใหม่เพื่อส่งอีกครั้ง";

/** แจ้งคนสั่ง/คนตั้งเวลา (ไม่รู้ว่าใคร หรือออกจากร้านแล้ว = ทั้งร้าน) · แจ้งไม่ได้ = บันทึกเหตุ ไม่โยน */
async function tellScheduler(ctx: CampaignCtx, row: CampaignRow, source: string, title: string, body: string): Promise<void> {
  try {
    const here = ctx.actorUserId ? await prisma.membership.findFirst({ where: { tenantId: ctx.tenantId, userId: ctx.actorUserId, acceptedAt: { not: null } }, select: { id: true } }) : null;
    await prisma.appNotification.create({ data: { tenantId: ctx.tenantId, ...(here && ctx.actorUserId ? { recipientUserId: ctx.actorUserId } : {}), title, body } });
  } catch (e) {
    await logOps("WARN", source, "แจ้งคนตั้งเวลาแคมเปญไม่ได้", { tenantId: ctx.tenantId, detail: `campaignId=${row.id} ${errDetail(e)}` });
  }
}

/**
 * แคมเปญที่ตั้งเวลาไว้แต่ส่งไม่ได้จนกว่าคนจะแก้ (โค้ดคูปอง · กลุ่มเป้าหมาย · ใบรุ่นแรก · คนตั้งเวลาไม่มีสิทธิ์แล้ว): กลับเป็นร่าง (แก้ได้ · ไม่ถูกลองซ้ำเงียบ ๆ ทุกชั่วโมง) + แจ้งคนตั้งเวลา · ไม่โยน (ไม่ลากแคมเปญอื่น) และไม่เงียบ
 *   สถานะกับบันทึกเหตุสำเร็จหรือล้มด้วยกัน — แจ้งเตือนทำทีหลัง
 *   ถอย/ปิดเฉพาะแถวที่ยังเหมือนตอนตัดสิน: คนเพิ่งแก้โค้ด/ข้อความ/เวลา = ไม่แตะ รอบถัดไปตัดสินใหม่จากของใหม่
 *   🔴 ใบที่มีคนได้รับไปแล้ว (นับจากแถวผู้รับเสมอ — `sendStartedAt` ว่างได้: กดส่งเองแล้วสะดุด ใบคืนให้คนตั้งเวลาเดิม) กลับเป็นร่างไม่ได้ = ปิดเป็นส่งแล้ว + แจ้งว่าส่งไม่ครบ พร้อมจำนวนที่ออกไปแล้ว/ที่เหลือ (แถวที่เหลือยัง "รอส่ง" ⇒ คนสั่งส่งอีกครั้งได้เฉพาะคนที่เหลือ)
 */
async function backToDraft(ctx: CampaignCtx, row: CampaignRow, { message, reason, source, why, open, fix }: CampaignBlockedError, now: Date): Promise<void> {
  const tenantId = ctx.tenantId;
  const gone = await prisma.mktRecipient.count({ where: { tenantId, campaignId: row.id, status: { in: ["SENT", "SENDING"] } } });
  const half = gone > 0 || row.status === "SENT";
  let detail = `campaignId=${row.id}`;
  let tally = "", again = "";
  try {
    const done = await prisma.$transaction(async (tx) => {
      const still = { id: row.id, tenantId, status: row.status as CampaignStatus, updatedAt: row.updatedAt, ...free(now) };
      const res = half
        ? await tx.mktCampaign.updateMany({ where: still, data: { ...SEND_OVER, status: "SENT", sentAt: row.sentAt ?? now } })
        : await tx.mktCampaign.updateMany({ where: { ...still, couponCode: row.couponCode }, data: { ...SEND_OVER, status: "DRAFT", scheduledAt: null, scheduledBy: source === SCHEDULER_SOURCE ? (row.scheduledBy ?? NOBODY) : source === VOUCHER_SOURCE ? VOUCHER_DRAFTED : null } }); // เหลือไว้ = `schedulerNote` บอกเหตุตอนเปิดดูใบ
      if (res.count === 0) return false;
      if (half) {
        const unknown = await settleUnknown(tx, ctx, row.id);
        const n = async (status: RecipientStatus) => tx.mktRecipient.count({ where: { tenantId, campaignId: row.id, status } });
        const [out, left, failed] = [await n("SENT"), await n("PENDING"), await n("FAILED")];
        const people = (k: number) => `${k.toLocaleString("th-TH")} คน`;
        again = againTh(open, out + unknown > 0 ? `${people(out + unknown)}ที่ได้รับ${unknown ? "หรืออาจได้รับ" : ""}ไปแล้ว` : null);
        detail += ` sent=${out} left=${left} unknown=${unknown} failed=${failed}`;
        tally = ` · ส่งไปแล้ว ${people(out)} ยังไม่ได้ส่ง ${people(left)}${unknown ? ` ไม่ทราบผล ${people(unknown)}` : ""}${failed ? ` ส่งไม่สำเร็จ ${people(failed)}` : ""}`;
      }
      await tx.opsEvent.create({ data: { level: "WARN", source, message: half ? `แคมเปญส่งไม่ครบ: ${why}` : `แคมเปญตั้งเวลาไม่ได้ส่ง: ${why} — กลับเป็นร่าง`, detail, tenantId } });
      return true;
    });
    if (!done) return;
  } catch (e) {
    await logOps("WARN", source, `${half ? "ปิดแคมเปญที่ส่งค้าง" : "ถอยแคมเปญกลับเป็นร่าง"}ไม่ได้ (${why}) — รอบถัดไปลองใหม่`, { tenantId, detail: `campaignId=${row.id} ${errDetail(e)}` });
    return;
  }
  await tellScheduler(ctx, row, source, half ? `แคมเปญ "${row.name}" ส่งไม่ครบ` : `แคมเปญ "${row.name}" ยังไม่ได้ส่งตามเวลา`, `${half ? (open || fix ? `${reason} — ${again}` : message) : open ? `${message} — ${RENEW_TH}` : message}${tally}`);
}

/**
 * ตรวจทุกอย่างที่ทำให้ส่งไม่ได้ → จองใบ → ส่ง
 * 🔴 จองได้รอบเดียว (คำสั่งเดียว ต้องไม่มีใครถืออยู่ และ `sendStartedAt` ยังเท่าที่อ่านไว้: การแก้ใบล้างช่องนี้ ⇒ ใบค้างที่เพิ่งถูกแก้จองไม่ได้ — จองได้ = เขียนรอย "คนกดส่งเองค้าง" กลับ แล้วรอบถัดไปส่งเนื้อหาที่เพิ่งแก้) · จองแล้วแก้ใบไม่ได้ ⇒ อ่านใบซ้ำ: เนื้อหาเปลี่ยนไปจากตอนคิดแผน = ปล่อยใบ ไม่ส่งใคร (`clash`)
 */
async function runSend(
  ctx: CampaignCtx,
  row: CampaignRow,
  actor: MemberActor,
  sender: Sender,
  now: Date,
  depsIn?: CampaignDeps,
  /** งานตามเวลา: คนที่ออก voucher ให้ไม่ได้เพราะเพดาน/สิทธิ์ ไม่ถูกลองใหม่เอง (รอคนที่มีสิทธิ์สั่ง) */
  auto = false,
  seenVoucher?: string | null,
  pace: MailPace = mailPace(),
): Promise<SendCampaignResult> {
  // แบบ voucher ที่จะออกทั้งรอบ: ตามเวลา/ส่งต่อ = แบบที่คนสั่งยืนยันไว้ (ถูกแก้แล้ว = ไม่ส่ง) · กดส่งเอง = แบบตอนนี้ · แก้แบบระหว่างรอบ = คนที่เหลือไม่ได้ (`issue` ตรวจซ้ำทุกคน)
  const voucher = await attachedVoucher(ctx, row);
  sameVoucher(seenVoucher, voucher);
  if (auto && voucherEdited(row.segmentJson, voucher)) throw blocked(`แบบ voucher ที่แนบถูกแก้หลัง${sender.hand ? "สั่งส่ง" : "ตั้งเวลา"} ระบบจึงไม่ส่งให้เอง`, VOUCHER_SOURCE, "แบบ voucher ถูกแก้หลังตั้งเวลา", true);
  const couponCode = await couponToSend(ctx, row);
  const { plans } = await buildPlan(ctx, row, auto);
  const sendPlans = plans.filter((p): p is Extract<Plan, { kind: "SEND" }> => p.kind === "SEND");

  // §11.6 — เพดานข้อความต่อวันของร้าน · ตรวจ **ก่อน** สร้างแถวผู้รับใด ๆ
  const { cap, remaining } = await remainingMessagesToday(ctx.tenantId, now);
  if (sendPlans.length > remaining) {
    // งานตามเวลาลองใหม่ทุกชั่วโมง (พรุ่งนี้โควตาคืน) แต่ไม่ตลอดไป: เลยเวลาที่ตั้งไว้เกิน `RESUME_MS` = หยุด บอกคนสั่ง
    const since = row.sendStartedAt ?? row.scheduledAt;
    if (auto && since && since.getTime() < now.getTime() - RESUME_MS) {
      throw blocked(`ร้านส่งข้อความถึงลูกค้าได้วันละ ${cap.toLocaleString("th-TH")} ข้อความ แต่แคมเปญนี้ต้องส่ง ${sendPlans.length.toLocaleString("th-TH")} ข้อความ และส่งไม่ได้ภายใน 48 ชั่วโมงหลังเวลาที่ตั้งไว้ ระบบจึงหยุดลอง`, "campaign-quota", "ผู้รับเกินเพดานข้อความต่อวันนานเกิน 48 ชั่วโมง", false, "สร้างแคมเปญใหม่ที่แบ่งกลุ่มเป้าหมายให้เล็กลงเพื่อส่งอีกครั้ง");
    }
    throw memberLimitError(
      `ร้านส่งข้อความถึงลูกค้าได้วันละ ${cap.toLocaleString("th-TH")} ข้อความ — วันนี้เหลือ ${remaining.toLocaleString("th-TH")} ข้อความ แต่แคมเปญนี้ต้องส่ง ${sendPlans.length.toLocaleString("th-TH")} ข้อความ (ตั้งเวลาเป็นพรุ่งนี้ หรือแบ่งส่งเป็นรอบได้)`,
    );
  }

  const t0 = Date.now();
  const clock = (): Date => new Date(now.getTime() + Date.now() - t0); // `now` ของผู้เรียก + เวลาที่ผ่านไปจริง
  const claimId = randomUUID();
  const got = await prisma.mktCampaign.updateMany({
    where: { id: row.id, tenantId: ctx.tenantId, status: row.status as CampaignStatus, ...(row.status === "SCHEDULED" ? { scheduledAt: { lte: now } } : {}), sendStartedAt: row.sendStartedAt, ...free(now) },
    data: { sendClaimedAt: now, sendClaimId: claimId, sendClaimBy: sender.hand ? sender.by : null, sendStartedAt: (auto && row.sendStartedAt) || now },
  });
  if (got.count === 0) throw clash();
  let changed = false, marked = false;
  const { wait, ...senders } = depsIn ?? {}, refused = new Map<string, number>();
  try {
    changed = sendable(await loadRow(ctx, row.id)) !== sendable(row);
    if (changed) throw clash();
    // โปรเซสดับแล้วงานตามเวลาส่งต่อด้วยสิทธิ์คนกด ⇒ ต้องเป็นแบบ voucher ที่เขาเห็นตอนกด (ใบอยู่ในมือรอบนี้ ไม่มีใครแก้แทรกได้)
    marked = !auto && voucher !== null && voucher.mark !== voucherMark(row.segmentJson);
    if (marked) await prisma.mktCampaign.updateMany({ where: { id: row.id, tenantId: ctx.tenantId, sendClaimId: claimId }, data: { segmentJson: asJson(withMark(row.segmentJson, voucher)) } });
    const done = await deliver(ctx, row, { id: claimId, clock, auto, voucherMark: voucher?.mark ?? null }, actor, now, plans, couponCode, { ...defaultDeps(ctx.tenantId, null, pace, wait, refused), ...senders });
    return { ...done, voucher: attachedView(actor, row.attachVoucherTemplateId, voucher) };
  } catch (e) {
    // ล้มก่อนจบ = ปล่อยใบ สถานะคงเดิม (ส่งต่อได้ คนที่ได้ไปแล้วไม่ได้ซ้ำ) · คนกดเองเห็นข้อผิดพลาดแล้ว ⇒ ไม่ส่งต่อเอง ใบกลับไปอยู่กับผู้รับผิดชอบเดิม **พร้อมแบบ voucher ที่เขายืนยัน** (ไม่งั้นแบบที่ถูกแก้ผ่านด่านแล้วออกด้วยสิทธิ์เขา) · เนื้อหาเปลี่ยนไปแล้ว = ล้างรอยส่งค้างเหมือนการแก้ใบ (รอยเดิมเป็นของเนื้อหาเก่า) · ถูกยกเลิก/รับช่วงไปแล้ว = ไม่ตรงเงื่อนไข ไม่แตะ
    await prisma.mktCampaign
      .updateMany({ where: { id: row.id, tenantId: ctx.tenantId, sendClaimId: claimId }, data: changed ? SEND_OVER : { ...NOT_SENDING, ...(auto ? {} : { sendClaimBy: row.sendClaimBy, sendStartedAt: row.sendStartedAt, ...(marked ? { segmentJson: asJson(row.segmentJson) } : {}) }) } })
      .catch(() => null);
    throw e;
  } finally {
    // บันทึกของ `sendEmailRich` ไม่รู้ว่าเป็นร้านไหน — หนึ่งรายการต่อรอบ มีแค่รหัสเหตุกับจำนวน (ไม่มีที่อยู่ลูกค้า)
    if (refused.size > 0) await logOps("WARN", "campaign-email", "ผู้ให้บริการไม่รับอีเมลแคมเปญบางฉบับ", { tenantId: ctx.tenantId, detail: `campaignId=${row.id} ${[...refused].map(([code, k]) => `${code}=${k}`).join(" ")}` });
  }
}

/** รอบส่งที่ถือใบอยู่ */
type Round = { id: string; clock: () => Date; auto: boolean; voucherMark: string | null };

const UNKNOWN_OUTCOME_TH = "ระบบหยุดกลางคันตอนส่งถึงคนนี้ ไม่ทราบว่าได้รับหรือไม่ — ไม่ส่งซ้ำ";

/** แถวที่ค้าง "กำลังส่ง" จากรอบที่ดับไปแล้ว — ไม่รู้ผล จึงไม่ส่งซ้ำ */
const settleUnknown = async (db: { mktRecipient: Prisma.TransactionClient["mktRecipient"] }, ctx: CampaignCtx, campaignId: string): Promise<number> =>
  (await db.mktRecipient.updateMany({ where: { tenantId: ctx.tenantId, campaignId, status: "SENDING" }, data: { status: "SKIPPED", error: UNKNOWN_OUTCOME_TH } })).count;

/** ส่งใบที่จองแล้ว */
async function deliver(ctx: CampaignCtx, row: CampaignRow, round: Round, actor: MemberActor, now: Date, plans: Plan[], couponCode: string, deps: Senders): Promise<Omit<SendCampaignResult, "voucher">> {
  const sendPlans = plans.filter((p) => p.kind === "SEND");
  const mine = { id: row.id, tenantId: ctx.tenantId, sendClaimId: round.id };
  /** ต่ออายุการจอง — ไม่ได้ = ถูกยกเลิก/รอบอื่นรับช่วงไปแล้ว ต้องหยุดทันที */
  let renewedAt = round.clock().getTime();
  const renew = async (): Promise<boolean> => {
    const at = round.clock();
    const ok = (await prisma.mktCampaign.updateMany({ where: mine, data: { sendClaimedAt: at } })).count > 0;
    if (ok) renewedAt = at.getTime();
    return ok;
  };
  let held = await renew();
  if (held) await settleUnknown(prisma, ctx, row.id);

  // สร้างแถวที่ยังไม่มี (ครั้งเดียวต่อคน — ฐานข้อมูลกันซ้ำด้วย unique(campaignId, customerId))
  const newRows = plans.filter((p) => !p.existingId);
  if (held && newRows.length > 0) {
    await prisma.mktRecipient.createMany({
      data: newRows.map((p) => ({
        tenantId: ctx.tenantId,
        systemId: ctx.systemId,
        campaignId: row.id,
        customerId: p.member.id,
        contact: p.kind === "SEND" ? p.pick.to.slice(0, 190) : (p.member.phone ?? p.member.email ?? ""),
        channel: p.kind === "SEND" ? p.pick.channel : null,
        variant: p.kind === "HOLDOUT" ? "HOLDOUT" : p.kind === "SEND" ? p.variant : variantOf(row.id, p.member.id, !!row.variantB),
        holdout: p.kind === "HOLDOUT",
        status: p.kind === "HOLDOUT" ? "HOLDOUT" : p.kind === "SKIP" ? "SKIPPED" : "PENDING",
        error: p.kind === "SKIP" ? p.reason : null,
      })),
      skipDuplicates: true,
    });
  }
  // รอบส่งซ้ำ: คนที่เคย PENDING/FAILED แล้วตอนนี้ส่งไม่ได้แล้ว → ข้ามพร้อมเหตุผลใหม่
  for (const p of plans) {
    if (held && p.kind === "SKIP" && p.existingId) {
      // 🔴 แผนคิดก่อนจองใบ: ระหว่างนั้นรอบอื่นอาจส่งถึงคนนี้ไปแล้ว ⇒ เขียนได้เฉพาะแถวที่ยังไม่ส่ง และใบยังอยู่ในมือรอบนี้ (เงื่อนไขเดียวกับ `sendOne`)
      await prisma.mktRecipient.updateMany({ where: unsent(ctx, round, p.existingId), data: { status: "SKIPPED", error: p.reason } });
    }
  }

  // id ของแถวที่ต้องส่งจริง
  const ids = new Map<string, string>();
  if (sendPlans.length > 0) {
    const rows = await prisma.mktRecipient.findMany({
      where: { tenantId: ctx.tenantId, campaignId: row.id, customerId: { in: sendPlans.map((p) => p.member.id) } },
      select: { id: true, customerId: true },
    });
    for (const r of rows) if (r.customerId) ids.set(r.customerId, r.id);
  }

  const content = parseContent(row.content);
  const contentB = row.variantB ? parseContent(row.variantB) : content;
  const book = await addressBookOf(ctx, row, sendPlans.map((p) => p.member));
  const voucherByCustomer = await existingCampaignVouchers(ctx, row);

  // ยกเลิกแทรกระหว่างจองใบกับสร้างแถวผู้รับ: `cancelCampaign` ไม่เห็นแถวพวกนี้ ⇒ ตรวจใบซ้ำก่อนส่งคนแรก
  held = held && (await renew());
  let sent = 0;
  let failed = 0;
  for (const p of sendPlans) {
    if (held && round.clock().getTime() - renewedAt >= RENEW_MS) held = await renew();
    if (!held) break;
    const recipientId = ids.get(p.member.id);
    if (!recipientId) continue;
    const result = await sendOne(ctx, row, round, actor, p, recipientId, p.variant === "B" ? contentB : content, book, voucherByCustomer, couponCode, deps, now);
    if (result) sent += 1;
    else if (result === false) failed += 1;
    else held = await renew(); // จองคนนี้ไม่ได้: คนอื่นทำไปแล้ว หรือใบไม่ได้อยู่ในมือเราแล้ว
  }

  // ใบที่จองแล้วแก้ไม่ได้ ⇒ ไม่ตรงเงื่อนไข = ถูกยกเลิกระหว่างส่ง หรือการจองหมดอายุจนรอบอื่นรับช่วงไป: ไม่ทับสถานะ · แถวที่สร้างหลังคำสั่งยกเลิกต้องไม่ค้าง "รอส่ง"
  const audienceCount = await prisma.mktRecipient.count({ where: { tenantId: ctx.tenantId, campaignId: row.id } });
  const closed = await prisma.mktCampaign.updateMany({
    where: mine,
    data: { ...SEND_OVER, status: "SENT", sentAt: row.sentAt ?? now, audienceCount },
  });
  const left = closed.count > 0 ? null : await prisma.mktCampaign.findFirst({ where: { id: row.id, tenantId: ctx.tenantId }, select: { status: true, sendClaimId: true } });
  const status: CampaignStatus = closed.count > 0 ? "SENT" : left ? statusOf(left) : "CANCELLED";
  const cancelled = closed.count === 0 && status === "CANCELLED";
  if (cancelled) await dropQueue(ctx, row.id, ["PENDING"]);
  else if (closed.count === 0) await logOps("WARN", "campaign-resume", left?.sendClaimId || status === "SENT" ? "รอบส่งหยุดนานเกินอายุการจอง รอบใหม่รับช่วงไปแล้ว" : "รอบส่งหยุดนานเกินอายุการจอง แล้วแคมเปญถูกแก้ — หยุดส่งให้คนที่เหลือ", { tenantId: ctx.tenantId, detail: `campaignId=${row.id}` });

  const counts = await prisma.mktRecipient.groupBy({
    by: ["status"],
    where: { tenantId: ctx.tenantId, campaignId: row.id },
    _count: { _all: true },
  });
  const countOf = (s: RecipientStatus): number => counts.find((c) => c.status === s)?._count._all ?? 0;

  if (cancelled && sent > 0) {
    const out = countOf("SENT").toLocaleString("th-TH");
    await logOps("WARN", "campaign-cancel", "แคมเปญถูกยกเลิกระหว่างส่ง", { tenantId: ctx.tenantId, detail: `campaignId=${row.id} sent=${countOf("SENT")}` });
    await tellScheduler(ctx, row, "campaign-cancel", `แคมเปญ "${row.name}" ถูกยกเลิกระหว่างส่ง`, `ส่งข้อความออกไปแล้ว ${out} คนก่อนถูกยกเลิก (ถอนคืนไม่ได้) — คนที่เหลือไม่ได้รับ`);
  }
  // งานตามเวลาไม่มีใครดูผลอยู่ ⇒ มีคนส่งไม่สำเร็จต้องบอก (คนกดส่งเองเห็นจำนวนในคำตอบแล้ว)
  if (round.auto && closed.count > 0 && countOf("FAILED") > 0) await tellFailed(ctx, row, countOf("SENT"), countOf("FAILED"));
  await refreshStats(ctx.tenantId, row.id);

  // §7.1 — event ยิงเฉพาะเมื่อ "มีอะไรถูกส่งจริง" (ส่งซ้ำแล้วไม่มีใครใหม่ = ไม่ใช่เหตุการณ์)
  if (sent > 0) {
    const variants = await prisma.mktRecipient.groupBy({
      by: ["variant"],
      where: { tenantId: ctx.tenantId, campaignId: row.id, status: "SENT" },
      _count: { _all: true },
    });
    await emitOutboxOutsideTx({
      tenantId: ctx.tenantId,
      type: "campaign.sent",
      idempotencyKey: `campaign.sent#${row.id}#${now.getTime()}`,
      systemId: ctx.systemId,
      payload: {
        campaignId: row.id,
        name: row.name,
        sent,
        holdout: countOf("HOLDOUT"),
        variants: Object.fromEntries(variants.map((v) => [v.variant ?? "A", v._count._all])),
      },
    });
  }

  return { sent, failed, skipped: countOf("SKIPPED"), holdout: countOf("HOLDOUT"), status };
}

/** ส่งตามเวลาจบแล้วแต่มีคนไม่ได้รับ: บันทึกเหตุ + แจ้งผู้รับผิดชอบครั้งเดียว (ใบปิดแล้ว งานตามเวลาไม่กลับมาทำอีก) */
async function tellFailed(ctx: CampaignCtx, row: CampaignRow, out: number, failed: number): Promise<void> {
  const people = (k: number) => `${k.toLocaleString("th-TH")} คน`;
  await logOps("WARN", "campaign-failed", "แคมเปญตั้งเวลาส่งไม่สำเร็จบางคน", { tenantId: ctx.tenantId, detail: `campaignId=${row.id} sent=${out} failed=${failed}` });
  const why = await prisma.mktRecipient.groupBy({ by: ["error"], where: { tenantId: ctx.tenantId, campaignId: row.id, status: "FAILED" }, _count: { _all: true } }).catch(() => []);
  const top = [...why].sort((a, b) => b._count._all - a._count._all)[0]?.error;
  await tellScheduler(ctx, row, "campaign-failed", out > 0 ? `แคมเปญ "${row.name}" ส่งไม่สำเร็จบางคน` : `แคมเปญ "${row.name}" ส่งไม่สำเร็จ`, `ส่งได้ ${people(out)} ส่งไม่สำเร็จ ${people(failed)}${top ? ` · เหตุหลัก: ${top}` : ""} — ดูรายชื่อในหน้าแคมเปญ`);
}

/** voucher ของแคมเปญนี้ที่เคยออกไปแล้ว (กันออกซ้ำตอนส่งรอบสอง) */
async function existingCampaignVouchers(ctx: CampaignCtx, row: CampaignRow): Promise<Map<string, { id: string; code: string }>> {
  const out = new Map<string, { id: string; code: string }>();
  if (!row.attachVoucherTemplateId) return out;
  const rows = await prisma.voucher.findMany({
    where: { tenantId: ctx.tenantId, origin: "CAMPAIGN", originRef: { path: ["campaignId"], equals: row.id } },
    select: { id: true, code: true, customerId: true },
  });
  for (const v of rows) if (v.customerId) out.set(v.customerId, { id: v.id, code: v.code });
  return out;
}

/** แถวผู้รับที่ยังไม่ส่ง ของใบที่อยู่ในมือรอบนี้ */
const unsent = (ctx: CampaignCtx, round: Round, id: string): Prisma.MktRecipientWhereInput => ({ id, tenantId: ctx.tenantId, status: { in: ["PENDING", "FAILED"] }, sentAt: null, campaign: { sendClaimId: round.id } });

/** ส่งถึงคนเดียว — จองแถวผู้รับก่อน (`SENDING`) ในคำสั่งเดียวกับการตรวจว่าใบยังอยู่ในมือรอบนี้ · `null` = จองไม่ได้ (ถูกยกเลิก/รอบอื่นรับช่วง/มีคนทำไปแล้ว) ไม่ส่ง */
async function sendOne(
  ctx: CampaignCtx,
  row: CampaignRow,
  round: Round,
  actor: MemberActor,
  plan: Extract<Plan, { kind: "SEND" }>,
  recipientId: string,
  content: CampaignContent,
  book: AddressBook,
  voucherByCustomer: Map<string, { id: string; code: string }>,
  couponCode: string,
  deps: Senders,
  now: Date,
): Promise<boolean | null> {
  const m = plan.member;
  const mine = await prisma.mktRecipient.updateMany({ where: unsent(ctx, round, recipientId), data: { status: "SENDING" } });
  if (mine.count === 0) return null;

  // 1) แนบ voucher รายคน (idempotent ต่อ สมาชิก+แคมเปญ) — ต้องมีก่อนเขียนข้อความ เพราะข้อความอ้างรหัสใบ
  let voucher = voucherByCustomer.get(m.id) ?? null;
  if (row.attachVoucherTemplateId && !voucher) {
    try {
      const res = await issueVoucher(
        { tenantId: ctx.tenantId, systemId: row.memberSystemId ?? ctx.memberSystemId, actorUserId: ctx.actorUserId ?? null },
        actor,
        {
          customerIds: [m.id],
          templateId: row.attachVoucherTemplateId,
          origin: "CAMPAIGN",
          originRef: { campaignId: row.id },
          reason: `แคมเปญ ${row.name}`,
          mark: round.voucherMark,
        },
      );
      if ("pending" in res && res.pending) {
        await prisma.mktRecipient.update({
          where: { id: recipientId, tenantId: ctx.tenantId },
          data: { status: "FAILED", error: VOUCHER_PENDING_TH },
        });
        return false;
      }
      const issued = res.vouchers[0];
      if (issued) {
        voucher = { id: issued.id, code: issued.code };
        voucherByCustomer.set(m.id, voucher);
      }
    } catch (e) {
      const rule = e instanceof VoucherForbiddenError || e instanceof VoucherInputError || e instanceof VoucherNotFoundError;
      await prisma.mktRecipient.update({
        where: { id: recipientId, tenantId: ctx.tenantId },
        data: { status: "FAILED", error: `${rule ? VOUCHER_REFUSED_TH : "ออก voucher ให้คนนี้ไม่สำเร็จ: "}${(e instanceof Error ? e.message : String(e)).slice(0, 200)}` },
      });
      return false;
    }
  }

  // 2) ข้อความที่แทนตัวแปรแล้ว
  const vars = {
    ชื่อ: m.name,
    ระดับ: (m.tierDefId ? book.tierName.get(m.tierDefId) : null) ?? m.tier,
    voucher: voucher?.code ?? couponCode,
    รหัสสมาชิก: m.memberCode,
  };
  const raw = bodyFor(content, plan.pick.channel);
  const req: SendRequest = {
    campaignId: row.id,
    recipientId,
    customerId: m.id,
    channel: plan.pick.channel,
    variant: plan.variant,
    to: plan.pick.to,
    body: renderMessage(raw.body, vars),
    ...(raw.subject !== undefined ? { subject: renderMessage(raw.subject, vars) } : {}),
    ...(raw.title !== undefined ? { title: renderMessage(raw.title, vars) } : {}),
    ...(plan.pick.channel === "EMAIL"
      ? { trackPixelUrl: `${appUrl()}/api/m/track/o/${openToken(ctx.tenantId, recipientId)}.gif` }
      : {}),
  };

  // 3) ส่ง — ตัวส่งล้ม (คืน ok:false หรือโยน) = FAILED ของคนนี้เท่านั้น ห้ามล้มทั้งแคมเปญ
  let result: SendResult;
  try {
    result = await deps[plan.pick.channel.toLowerCase() as "line" | "email" | "sms" | "push"](req);
  } catch (e) {
    result = { ok: false, error: (e instanceof Error ? e.message : String(e)).slice(0, 200) };
  }

  await prisma.mktRecipient.update({
    where: { id: recipientId, tenantId: ctx.tenantId },
    data: {
      status: result.ok ? "SENT" : "FAILED",
      channel: plan.pick.channel,
      variant: plan.variant,
      contact: plan.pick.to.slice(0, 190),
      sentAt: result.ok ? now : null,
      error: result.ok ? null : (result.error ?? "ส่งไม่สำเร็จ"),
      voucherId: voucher?.id ?? null,
    },
  });
  return result.ok;
}

// ───────────────────────── ตั้งเวลา / ยกเลิก ─────────────────────────

/**
 * cron รายชั่วโมง — แคมเปญที่ตั้งเวลาไว้และถึงเวลาแล้ว + ใบที่คนกดส่งเองแล้วค้างกลางคัน (ทุกร้าน)
 * 🔴 ข้ามใบที่ถูกยกเลิก/ส่งแล้ว/มีรอบอื่นส่งอยู่เสมอ · ร้านเดียวพังต้องไม่ล้มทั้งรอบ และต้องไม่เงียบ (OpsEvent)
 * 🔴 รายการที่ดึงมาเก่าได้เสมอ (ใบก่อนหน้าใช้เวลาหลายนาที): ตรวจซ้ำจากแถวที่อ่านใหม่ แล้ว `runSend` จองใบก่อนส่ง
 * 🔴 ใบรุ่นเก่า (คอลัมน์ `memberSystemId` ว่าง) ไม่ถูกส่งตามเวลา แม้ `segmentJson` จะจำเจ้าของไว้ — ระบบเดิมข้ามใบแบบนี้เสมอ · กรองในคำสั่งค้น ไม่ให้กินที่คิว · คนกดส่งเองแล้วค้าง = ส่งต่อได้ (ระบบเดิมยอมให้กดส่ง)
 * ส่งต่อใบที่ค้าง: คนที่ได้ไปแล้ว/ไม่รู้ผลไม่ถูกส่งซ้ำ · ทุกใบทำด้วยสิทธิ์ปัจจุบันของคนที่ตั้งเวลา/กดส่ง (`senderActor`) ไม่มีสิทธิ์เจ้าของร้านแทนให้ · เกิน `RESUME_MS` = ปิด + แจ้ง
 */
export async function sendDueCampaigns(opts: { now?: Date; limit?: number; deps?: CampaignDeps } = {}): Promise<{ campaigns: number; sent: number }> {
  const start = opts.now ?? new Date();
  const t0 = Date.now();
  const due = await prisma.mktCampaign.findMany({
    where: {
      AND: [
        free(start),
        {
          OR: [
            { status: "SCHEDULED", memberSystemId: { not: null }, scheduledAt: { not: null, lte: start } },
            { status: { not: "CANCELLED" }, sendClaimBy: { not: null }, sendStartedAt: { not: null, lte: start } },
          ],
        },
      ],
    },
    select: { id: true, tenantId: true, systemId: true, memberSystemId: true, segmentJson: true },
    orderBy: { scheduledAt: "asc" },
    take: opts.limit ?? 50,
  });
  let campaigns = 0;
  let sent = 0;
  const pace = mailPace();
  for (const c of due) {
    const now = new Date(start.getTime() + Date.now() - t0); // ใบก่อนหน้าอาจใช้หลายนาที — อายุการจองต้องนับจากตอนจองจริง
    const ctx: CampaignCtx = {
      tenantId: c.tenantId,
      systemId: c.systemId,
      memberSystemId: campaignOwner(c) ?? "",
      actorUserId: null,
    };
    let row: CampaignRow | null = null;
    try {
      row = await loadRow(ctx, c.id);
      if (!isDue(row, now)) continue;
      const sender: Sender = row.sendClaimBy ? { by: row.sendClaimBy, hand: true } : { by: row.scheduledBy, hand: false };
      ctx.actorUserId = sender.by?.startsWith(KEY_PREFIX) ? null : sender.by;
      const refusal = ctx.memberSystemId ? await sendRefusal(ctx, row) : blocked(`แคมเปญรุ่นเก่านี้หยุดกลางคันระหว่างส่ง และไม่ได้บันทึกไว้ว่าเป็นของระบบสมาชิกใด ระบบจึงส่งต่อเองไม่ได้`, "campaign-first-gen", "ไม่มีระบบสมาชิกเจ้าของใบ", true);
      if (refusal) throw refusal;
      if (row.sendStartedAt && row.sendStartedAt.getTime() < now.getTime() - RESUME_MS) throw blocked(`ระบบหยุดกลางคันระหว่างส่งและส่งต่อไม่สำเร็จภายใน 48 ชั่วโมง จึงหยุดส่ง (ข้อความอาจไม่ทันเหตุแล้ว)`, "campaign-stuck", "ค้างเกิน 48 ชั่วโมง", true);
      const actor = await senderActor(c.tenantId, sender, now);
      if (!actor) {
        ctx.actorUserId = null; // คนสั่งรับแจ้งไม่ได้แล้ว = แจ้งทั้งร้าน
        throw sender.hand ? blocked(`คนที่สั่งส่งแคมเปญนี้ไม่ได้อยู่ในร้านหรือไม่มีสิทธิ์จัดการแคมเปญแล้ว ระบบจึงไม่ส่งต่อให้เอง`, "campaign-resume", "คนสั่งส่งไม่มีสิทธิ์แล้ว", true) : noScheduler(row);
      }
      ctx.actorUserId = actor.userId || null;
      const r = await runSend(ctx, row, actor, sender, now, opts.deps, true, undefined, pace);
      campaigns += 1;
      sent += r.sent;
    } catch (e) {
      // ส่งไม่ได้จนกว่าคนจะแก้ → ถอยเป็นร่าง/ปิดใบ + แจ้ง · อีกรอบจองไปแล้ว/คนเพิ่งแก้ = ปกติ · นอกนั้น (เพดานเต็ม · ระบบสะดุด) → บันทึกเหตุ แล้วไปต่อใบถัดไป
      if (row && e instanceof CampaignBlockedError) await backToDraft(ctx, row, e, now);
      else if (!(e instanceof MemberConflictError && e.message === CLASH_TH)) await logOps("WARN", "campaign-due", "งานตามเวลาส่งแคมเปญไม่ได้ — รอบถัดไปลองใหม่", { tenantId: c.tenantId, detail: `campaignId=${c.id} ${errDetail(e)}` });
    }
  }
  return { campaigns, sent };
}

/** ยกเลิกแล้ว = คนที่ยังไม่ถึงคิวไม่ได้รับ (ทำเฉพาะเมื่อใบถูกยกเลิกจริง) */
async function dropQueue(ctx: CampaignCtx, campaignId: string, status: RecipientStatus[]): Promise<number> {
  const r = await prisma.mktRecipient.updateMany({
    where: { tenantId: ctx.tenantId, campaignId, status: { in: status }, campaign: { status: "CANCELLED" } },
    data: { status: "SKIPPED", error: "ยกเลิกแคมเปญก่อนถึงคิวของคนนี้" },
  });
  return r.count;
}

/** รอบส่งขยับช่องจองได้ถี่สุดตอนเริ่ม (จอง · ต่ออายุสองครั้ง) หลังจากนั้นนาทีละครั้ง ⇒ เกินนี้ไม่ใช่จังหวะชนธรรมดา ให้คนกดใหม่ */
const CANCEL_TRIES = 6;

/** `alreadySent` = ข้อความที่ออกไปแล้ว (ถอนไม่ได้) · `inFlight` = กำลังออกตอนที่กดยกเลิก (รู้ผลทีหลัง) */
export async function cancelCampaign(ctx: CampaignCtx, actor: MemberActor, id: string, opts: { now?: Date } = {}): Promise<{ status: CampaignStatus; stopped: number; alreadySent: number; inFlight: number }> {
  requireManage(actor);
  let row = await loadRow(ctx, id);
  for (let tries = CANCEL_TRIES; ; ) {
    // ล้าง `sendClaimId` ในคำสั่งเดียวกัน ⇒ รอบที่กำลังส่งจองคนถัดไปไม่ได้และหยุดเอง (เหลือได้แค่คนที่กำลังออกอยู่พอดี)
    // 🔴 ผูกช่องจองที่อ่านไว้ (รวม null): รอบส่งเพิ่งเริ่ม/ต่ออายุหลังจากนั้น = "ไม่มีรอบส่งอยู่" ที่ตัดสินจากแถวเก่าข้างล่างผิด แล้วฉบับที่กำลังออกหายจากคำตอบ
    const set = await prisma.mktCampaign.updateMany({ where: { id: row.id, tenantId: ctx.tenantId, status: row.status as CampaignStatus, sendClaimId: row.sendClaimId, sendClaimedAt: row.sendClaimedAt }, data: { ...SEND_OVER, status: "CANCELLED" } });
    if (set.count > 0) break;
    const was = row.status;
    row = await loadRow(ctx, id);
    if (--tries === 0 || (was !== "SENT" && row.status === "SENT")) throw clash(); // เพิ่งส่งจบ: ไม่มีคนให้หยุดแล้ว — ไม่เปลี่ยน "ส่งแล้ว" เป็น "ยกเลิก" โดยที่คนกดยังไม่รู้
  }
  // ที่ส่งไปแล้วถอนไม่ได้ (โลกจริงก็ถอนไม่ได้) — หยุดเฉพาะคิวที่ยังไม่ถึง
  const stopped = await dropQueue(ctx, row.id, ["PENDING", "FAILED"]);
  // ไม่มีรอบไหนส่งอยู่ ⇒ แถว "กำลังส่ง" คือของรอบที่ดับไปแล้ว ไม่มีใครมาบันทึกผลให้
  if (!campaignSending(row, opts.now ?? new Date())) await settleUnknown(prisma, ctx, row.id);
  // 🔴 คำสั่งเดียว: นับทีละสถานะ = ฉบับที่เพิ่งออกเสร็จระหว่างสองคำสั่งหายจากทั้งสองช่อง
  const counts = await prisma.mktRecipient.groupBy({ by: ["status"], where: { tenantId: ctx.tenantId, campaignId: row.id }, _count: { _all: true } });
  const countOf = (status: RecipientStatus): number => counts.find((c) => c.status === status)?._count._all ?? 0;
  const [alreadySent, inFlight] = [countOf("SENT"), countOf("SENDING")];
  await refreshStats(ctx.tenantId, row.id);
  return { status: "CANCELLED", stopped, alreadySent, inFlight };
}

// ───────────────────────── นับผล: เปิดอ่าน / ใช้สิทธิ์ ─────────────────────────

/** นับ "เปิดอ่าน" ครั้งแรกเท่านั้น — เปิดซ้ำไม่ทำให้ตัวเลขบวมและไม่เปลี่ยนเวลาที่บันทึกไว้ */
export async function trackOpen(tenantId: string, ref: string): Promise<{ opened: boolean; recipientId: string | null }> {
  const clean = String(ref ?? "").trim().replace(/\.gif$/i, "");
  if (!clean) return { opened: false, recipientId: null };
  const [id, sig] = clean.includes(".") ? clean.split(".") : [clean, null];
  if (!id) return { opened: false, recipientId: null };
  if (sig !== null && sig !== openSig(tenantId, id)) return { opened: false, recipientId: null };

  const res = await prisma.mktRecipient.updateMany({
    where: { id, tenantId, openedAt: null },
    data: { openedAt: new Date() },
  });
  return { opened: res.count > 0, recipientId: id };
}

/** ลูกค้าใช้ voucher ที่แคมเปญแนบไป → ยกความดีให้แคมเปญนั้น */
export async function trackUseFromVoucher(evt: { tenantId: string; payload: unknown }): Promise<void> {
  const p = (evt.payload ?? {}) as { voucherId?: unknown; customerId?: unknown; saleId?: unknown };
  const voucherId = typeof p.voucherId === "string" ? p.voucherId : null;
  if (!voucherId) return;

  let rec = await prisma.mktRecipient.findFirst({
    where: { tenantId: evt.tenantId, voucherId, usedAt: null },
    select: { id: true, campaignId: true },
  });
  if (!rec) {
    const v = await prisma.voucher.findFirst({
      where: { id: voucherId, tenantId: evt.tenantId, origin: "CAMPAIGN" },
      select: { originRef: true, customerId: true },
    });
    const ref = (v?.originRef ?? {}) as Record<string, unknown>;
    const campaignId = typeof ref.campaignId === "string" ? ref.campaignId : null;
    if (!campaignId || !v?.customerId) return;
    rec = await prisma.mktRecipient.findFirst({
      where: { tenantId: evt.tenantId, campaignId, customerId: v.customerId, usedAt: null },
      select: { id: true, campaignId: true },
    });
  }
  if (!rec) return;

  const saleId = typeof p.saleId === "string" ? p.saleId : null;
  const sale = saleId
    ? await prisma.posSale.findFirst({ where: { id: saleId, tenantId: evt.tenantId }, select: { grandTotalSatang: true } })
    : null;
  await prisma.mktRecipient.update({
    where: { id: rec.id },
    data: { usedAt: new Date(), saleId, ...(sale ? { saleSatang: BigInt(sale.grandTotalSatang) } : {}) },
  });
  await refreshStats(evt.tenantId, rec.campaignId);
}

/**
 * ลูกค้าซื้อของหลังได้รับแคมเปญ (≤ 30 วัน) → ยกยอดบิล **ใบแรก** ให้แคมเปญนั้น
 * 🔴 ไม่ใช่ "แคมเปญทำให้เขาซื้อ" แบบพิสูจน์ได้ — เป็นการยกความดีตามหน้าต่างเวลา (industry standard)
 *    ค่าที่เทียบได้จริงคือ **uplift** เทียบกับกลุ่มเทียบ ซึ่งคิดจากตัวเลขชุดเดียวกันนี้
 */
export async function trackUseFromSale(tenantId: string, saleId: string): Promise<void> {
  const sale = await prisma.posSale.findFirst({
    where: { id: saleId, tenantId },
    select: { memberId: true, grandTotalSatang: true, paidAt: true, createdAt: true },
  });
  if (!sale?.memberId) return;
  const at = sale.paidAt ?? sale.createdAt ?? new Date();
  const since = new Date(at.getTime() - ATTRIBUTION_DAYS * DAY_MS);

  const recs = await prisma.mktRecipient.findMany({
    where: { tenantId, customerId: sale.memberId, status: "SENT", usedAt: null, sentAt: { gte: since, lte: at } },
    select: { id: true, campaignId: true },
  });
  if (recs.length === 0) return;
  await prisma.mktRecipient.updateMany({
    where: { id: { in: recs.map((r) => r.id) } },
    data: { usedAt: at, saleId, saleSatang: BigInt(sale.grandTotalSatang) },
  });
  for (const campaignId of new Set(recs.map((r) => r.campaignId))) await refreshStats(tenantId, campaignId);
}

// ───────────────────────── สถิติ ─────────────────────────

type StatBucket = { sent: number; opened: number; used: number; saleSatang: number; costSatang: number; reach: number };

async function collectStats(tenantId: string, campaignIds: string[]): Promise<Map<string, Map<CampaignVariant, StatBucket>>> {
  const out = new Map<string, Map<CampaignVariant, StatBucket>>();
  if (campaignIds.length === 0) return out;

  const recs = await prisma.mktRecipient.findMany({
    where: { tenantId, campaignId: { in: campaignIds } },
    select: { campaignId: true, variant: true, status: true, channel: true, openedAt: true, usedAt: true, saleSatang: true, voucherId: true },
  });
  const voucherIds = recs.map((r) => r.voucherId).filter((v): v is string => !!v);
  const usedVouchers = new Map<string, number>();
  if (voucherIds.length > 0) {
    const vs = await prisma.voucher.findMany({
      where: { tenantId, id: { in: voucherIds }, status: "USED" },
      select: { id: true, value: true },
    });
    for (const v of vs) usedVouchers.set(v.id, v.value);
  }

  for (const r of recs) {
    const variant = (r.variant === "B" ? "B" : r.variant === "HOLDOUT" ? "HOLDOUT" : "A") as CampaignVariant;
    const perCampaign = out.get(r.campaignId) ?? new Map<CampaignVariant, StatBucket>();
    const b = perCampaign.get(variant) ?? { sent: 0, opened: 0, used: 0, saleSatang: 0, costSatang: 0, reach: 0 };
    b.reach += 1;
    if (r.status === "SENT") {
      b.sent += 1;
      const ch = r.channel;
      if (ch && isCampaignChannel(ch)) b.costSatang += CHANNEL_SEND_COST_SATANG[ch];
    }
    if (r.openedAt) b.opened += 1;
    if (r.usedAt) b.used += 1;
    b.saleSatang += num(r.saleSatang);
    if (r.voucherId && usedVouchers.has(r.voucherId)) b.costSatang += usedVouchers.get(r.voucherId)!;
    perCampaign.set(variant, b);
    out.set(r.campaignId, perCampaign);
  }
  return out;
}

function viewOf(variant: CampaignVariant, b: StatBucket): CampaignVariantStatView {
  // 🔴 ฐานของ "% ใช้สิทธิ์" ต่างกันตามธรรมชาติของกลุ่ม: กลุ่มที่ได้ข้อความใช้ "คนที่ได้รับจริง"
  //    ส่วนกลุ่มเทียบไม่มีใครได้รับเลย ⇒ ใช้ "คนในกลุ่ม" — ไม่งั้น uplift จะหารด้วยศูนย์เสมอ
  const base = variant === "HOLDOUT" ? b.reach : b.sent;
  return {
    variant,
    sent: b.sent,
    opened: b.opened,
    used: b.used,
    usePct: base > 0 ? (b.used / base) * 100 : 0,
    saleSatang: b.saleSatang,
    costSatang: b.costSatang,
    roi: roiOf(b.saleSatang, b.costSatang),
  };
}

const VARIANT_ORDER: CampaignVariant[] = ["A", "B", "HOLDOUT"];

/** คำนวณใหม่จากผู้รับแล้วเขียนลง CampaignVariantStat + สรุปที่ตัวแคมเปญ (เรียกซ้ำได้เสมอ · ไม่ขยับ `updatedAt` ของแคมเปญ) */
async function refreshStats(tenantId: string, campaignId: string): Promise<CampaignStatsView | null> {
  const camp = await prisma.mktCampaign.findFirst({ where: { id: campaignId, tenantId }, select: { id: true, systemId: true } });
  if (!camp) return null;
  const buckets = (await collectStats(tenantId, [campaignId])).get(campaignId) ?? new Map<CampaignVariant, StatBucket>();

  const variants: CampaignVariantStatView[] = [];
  for (const v of VARIANT_ORDER) {
    const b = buckets.get(v);
    if (!b) continue;
    const view = viewOf(v, b);
    variants.push(view);
    await prisma.campaignVariantStat.upsert({
      where: { campaignId_variant: { campaignId, variant: v } },
      create: {
        tenantId,
        systemId: camp.systemId,
        campaignId,
        variant: v,
        sent: view.sent,
        opened: view.opened,
        used: view.used,
        saleSatang: Math.round(view.saleSatang),
        costSatang: Math.round(view.costSatang),
      },
      update: {
        sent: view.sent,
        opened: view.opened,
        used: view.used,
        saleSatang: Math.round(view.saleSatang),
        costSatang: Math.round(view.costSatang),
      },
    });
  }

  const reached = variants.filter((v) => v.variant !== "HOLDOUT");
  const hold = variants.find((v) => v.variant === "HOLDOUT") ?? null;
  const sum = (pick: (v: CampaignVariantStatView) => number, list: CampaignVariantStatView[]): number => list.reduce((n, v) => n + pick(v), 0);

  const sentAll = sum((v) => v.sent, reached);
  const usedAll = sum((v) => v.used, reached);
  const saleAll = sum((v) => v.saleSatang, reached);
  const costAll = sum((v) => v.costSatang, variants);
  const usePctAll = sentAll > 0 ? (usedAll / sentAll) * 100 : 0;
  const holdReach = hold ? buckets.get("HOLDOUT")?.reach ?? 0 : 0;

  const total = {
    audience: [...buckets.values()].reduce((n, b) => n + b.reach, 0),
    sent: sentAll,
    opened: sum((v) => v.opened, variants),
    used: sum((v) => v.used, variants),
    saleSatang: sum((v) => v.saleSatang, variants),
    costSatang: costAll,
    roi: roiOf(sum((v) => v.saleSatang, variants), costAll),
  };

  const view: CampaignStatsView = {
    variants,
    uplift: {
      usePct: usePctAll - (hold?.usePct ?? 0),
      saleSatangPerHead: (sentAll > 0 ? saleAll / sentAll : 0) - (holdReach > 0 ? (hold?.saleSatang ?? 0) / holdReach : 0),
    },
    total,
  };

  // คำสั่งดิบ: เขียนเฉพาะสรุปผล ไม่ขยับ `updatedAt` (= เวลาที่คนแก้ใบ) และไม่แตะช่องจองใบ
  const summary = JSON.stringify({ sent: total.sent, opened: total.opened, used: total.used, saleSatang: total.saleSatang, costSatang: total.costSatang, roi: total.roi });
  await prisma.$executeRaw`UPDATE "MktCampaign" SET "stats" = ${summary}::jsonb WHERE "id" = ${campaignId} AND "tenantId" = ${tenantId}`;
  return view;
}

export async function campaignStats(ctx: CampaignCtx, actor: MemberActor, id: string): Promise<CampaignStatsView> {
  requireRead(actor);
  const row = await loadRow(ctx, id);
  const view = await refreshStats(ctx.tenantId, row.id);
  return (
    view ?? {
      variants: [],
      uplift: { usePct: 0, saleSatangPerHead: 0 },
      total: { audience: 0, sent: 0, opened: 0, used: 0, saleSatang: 0, costSatang: 0, roi: 0 },
    }
  );
}

export async function listCampaignsV2(ctx: CampaignCtx, actor: MemberActor): Promise<CampaignListRow[]> {
  requireRead(actor);
  const found = (await prisma.mktCampaign.findMany({
    where: { tenantId: ctx.tenantId, systemId: ctx.systemId, OR: [{ memberSystemId: ctx.memberSystemId }, { memberSystemId: null }] },
    orderBy: { createdAt: "desc" },
    take: 200,
  })) as unknown as CampaignRow[];
  const rows = found.filter((r) => ownsRow(ctx, r)).map(readRow);
  const stats = await collectStats(ctx.tenantId, rows.map((r) => r.id));

  return rows.map((r) => {
    const buckets = stats.get(r.id) ?? new Map<CampaignVariant, StatBucket>();
    const all = [...buckets.values()];
    const seg = (r.segmentJson ?? {}) as Record<string, unknown>;
    const saleSatang = all.reduce((n, b) => n + b.saleSatang, 0);
    const costSatang = all.reduce((n, b) => n + b.costSatang, 0);
    return {
      id: r.id,
      name: r.name,
      status: statusOf(r),
      segmentId: r.segmentId,
      segmentName: typeof seg.name === "string" ? seg.name : null,
      channels: channelsOf(r),
      audience: all.reduce((n, b) => n + b.reach, 0),
      sent: all.reduce((n, b) => n + b.sent, 0),
      opened: all.reduce((n, b) => n + b.opened, 0),
      used: all.reduce((n, b) => n + b.used, 0),
      saleSatang,
      costSatang,
      roi: roiOf(saleSatang, costSatang),
      scheduledAt: r.scheduledAt,
      sentAt: r.sentAt,
      createdAt: r.createdAt,
    };
  });
}

/** ผู้รับของแคมเปญ 1 ใบ (หน้ารายละเอียด) */
export async function listRecipients(ctx: CampaignCtx, actor: MemberActor, id: string, take = 200): Promise<CampaignRecipientRow[]> {
  requireRead(actor);
  const row = await loadRow(ctx, id);
  const recs = await prisma.mktRecipient.findMany({
    where: { tenantId: ctx.tenantId, campaignId: row.id },
    orderBy: [{ status: "asc" }, { createdAt: "asc" }],
    take,
  });
  const ids = recs.map((r) => r.customerId).filter((v): v is string => !!v);
  const customers = await prisma.customer.findMany({
    where: { tenantId: ctx.tenantId, id: { in: ids } },
    select: { id: true, name: true, firstName: true, lastName: true },
  });
  const nameOf = new Map(customers.map((c) => [c.id, [c.firstName, c.lastName].filter(Boolean).join(" ").trim() || c.name || "สมาชิก"]));

  return recs.map((r) => ({
    id: r.id,
    customerId: r.customerId,
    name: (r.customerId ? nameOf.get(r.customerId) : null) ?? "สมาชิก",
    variant: (r.variant === "B" ? "B" : r.variant === "HOLDOUT" ? "HOLDOUT" : "A") as CampaignVariant,
    status: (["PENDING", "SENDING", "SENT", "FAILED", "SKIPPED", "HOLDOUT"].includes(r.status) ? r.status : "PENDING") as RecipientStatus,
    channel: isCampaignChannel(r.channel ?? "") ? (r.channel as CampaignChannel) : null,
    error: r.error,
    sentAt: r.sentAt,
    openedAt: r.openedAt,
    usedAt: r.usedAt,
    saleSatang: num(r.saleSatang),
  }));
}

export { CAMPAIGN_CHANNELS };
