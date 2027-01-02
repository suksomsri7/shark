// profile.ts — หัวใจของ "ระบบสมาชิก v2": สมัคร · แก้ไข · หน้า 360 · ตัวตนหลายช่องทาง · คนซ้ำ/รวมคน
// (WO M1.4 · พิมพ์เขียว docs/modules/06-member-v2.md §5.2 §6.1–6.4 §7.1 §11.1 §11.8)
//
// กติกาประจำไฟล์
//   • ctx = { tenantId, systemId (= ระบบสมาชิก), actorUserId } · actor = สิทธิ์ของคนที่กด (access.ts)
//   • ทุก mutation อยู่ใน transaction เดียว → emit outbox ใน tx เดียวกัน (event รอดพร้อมข้อมูล)
//   • 404-not-403 (§6.4): สมาชิกที่อยู่นอกสาขาที่ actor ดูแล = "ไม่พบ" เสมอ ห้ามบอกว่ามีอยู่จริง
//   • ข้อมูลอ่อนไหวตัดสินที่ `privacy.ts` — ดูไม่ได้ = **ไม่ส่งค่าลง DTO เลย** (ไม่ใช่ซ่อนด้วย CSS)
//   • ข้ามโมดูลผ่าน facade เท่านั้น: `party` (ตัวตนกลาง) · `point` (แต้ม) · `approval` (สายอนุมัติ)
//     · `system` (resolve ระบบแต้มที่ผูกสาขาเดียวกัน) — ห้าม import chat/pos/kanban/บัญชี/CRM/HR
//     ตัวเลข "การเชื่อมต่อ" ของหน้า 360 จึงเป็น **การอ่านอย่างเดียว** ผ่าน prisma (ดูคอมเมนต์ที่ฟังก์ชัน)
//   • prisma ดิบผ่าน `./db` (จุดเดียวของโมดูลที่ล้วง core — ดู member/db.ts)

import type { MemberSource, MemberStatus, Prisma } from "@prisma/client";
import { z } from "zod";
import { emitOutbox } from "@/lib/core/outbox";
import { writeAudit } from "@/lib/core/audit";
import { getChannel, isChannelKey } from "@/lib/core/channels";
import { randomCode } from "@/lib/core/hash";
import { formatThaiDateTime, THAI_MONTH_SHORT } from "@/lib/ui/date";
import * as party from "@/lib/modules/party";
import * as point from "@/lib/modules/point";
import * as approval from "@/lib/modules/approval/service";
import { systemForUnit, unitsForSystem } from "@/lib/modules/system/service";
import { checkRateLimitDb } from "@/lib/core/rate-limit-db";
import { prisma } from "./db";
import { canReadMember, coversUnit, hasMemberPerm, isUnitScoped, type MemberActor } from "./access";
import { lockMembersForMerge } from "./alive";
import { actorScopeWhere, inOwnBranches, mayTakeRoom, seesAllBranches } from "./visibility";
import { maskContactText, maskContactValue, maskIdentity, maskPhone, maskStrangerPhone } from "./contact-mask";
import { changesCustomerKey, crmRefusedOf, erasedNoLink, goneWhileWaiting, holdConsents, isErased, LEGACY_CONSENT_CHANNELS, lockCustomer, lockWritable, retryTxConflict, signupUntickedOf, syncMarketingFlag } from "./consent-lock";
import { MemberConflictError, MemberForbiddenError, MemberInputError, MemberNotFoundError, MemberRateLimitError } from "./errors";
import * as fields from "./fields";
import * as sources from "./sources";
import * as tiers from "./tiers";
import { evaluateSensitiveAccess, logAccess, type MemberCtx } from "./privacy";
import { uniqueMemberCode } from "./service";
import type { HistoryItem } from "./history";

type Tx = Prisma.TransactionClient;

export type { MemberCtx };

// ───────────────────────── ชนิดข้อมูลสาธารณะ ─────────────────────────

export type MemberTierBrief = { id: string; key: string; name: string; color: string };

/** การ์ดสมาชิกแบบย่อ — ใช้ในแผงข้างของโมดูลอื่น (แชท/บอร์ดงาน) และในผลลัพธ์ "คนซ้ำ" */
export type MemberBrief = {
  id: string;
  memberCode: string;
  name: string;
  tier: MemberTierBrief | null;
  points: number;
  /** เบอร์แบบปิดบัง (081-xxx-1234) — facade ไม่เคยส่งเบอร์เต็มออกนอกโมดูล */
  phoneMasked: string;
  status: MemberStatus;
};

export type CreateMemberInput = {
  phone?: string | null;
  email?: string | null;
  firstName?: string | null;
  lastName?: string | null;
  name?: string | null;
  nickname?: string | null;
  birthDate?: string | null;
  gender?: string | null;
  fields?: Record<string, unknown>;
  consents?: { channel: string; granted: boolean; source?: string }[];
  source: string;
  sourceDetail?: Record<string, unknown>;
  sourceChannel?: string | null;
  referralCode?: string | null;
  /**
   * M3.5 — ข้อมูลอุปกรณ์ตอนสมัครด้วยโค้ดแนะนำ (LIFF join ส่ง fingerprint มา) ใช้กันโกงเบอร์/อุปกรณ์ซ้ำ
   * 🔴 AUDIT M14 (ชุด S4): เพิ่ม `ip`/`ipHash` — fingerprint มาจาก client จึงปลอมได้ ต้องนับ IP ควบด้วย
   *    ที่นี่เป็น **ชนิดอย่างเดียว** (ก้อนนี้ถูกส่งต่อทั้งก้อนให้ `referrals.attach()` อยู่แล้ว)
   */
  device?: { fingerprint?: string | null; phone?: string | null; ip?: string | null; ipHash?: string | null } | null;
  homeUnitId?: string | null;
  tags?: string[];
  idempotencyKey?: string | null;
};

export type CreateMemberResult = {
  created: boolean;
  customerId: string;
  memberCode: string;
  partyId: string | null;
  duplicate?: MemberBrief;
};

export type UpdateMemberInput = {
  fields?: Record<string, unknown>;
  tags?: string[];
  status?: string;
  ownerUserId?: string | null;
  homeUnitId?: string | null;
};

export type Member360Field = {
  /** MemberField.id — หน้าตั้งค่า/นโยบายอ่อนไหวอ้างฟิลด์ด้วย id ไม่ใช่ key */
  id: string;
  key: string;
  label: string;
  type: string;
  /** M1.7 — ฟิลด์อ่อนไหวที่ actor คนนี้ดูไม่ได้: `hidden: true` + `value: null` (ค่าไม่เคยถูกส่งออกไป) */
  hidden: boolean;
  /** `null` = ว่าง · `hidden` · หรือ `masked` (ห้ามเอา `display` ของฟิลด์แบบนั้นไปเขียนกลับ) */
  value: fields.MemberFieldValueInput;
  display: string;
  /** native M5a — ช่องทางติดต่อของสมาชิกนอกสาขาตน (เห็นเพราะสวิตช์): `display` = แบบปิดบัง · มีคีย์นี้เฉพาะเมื่อปิดบัง */
  masked?: true;
};

export type Member360Section = {
  id: string;
  key: string;
  label: string;
  sensitive: boolean;
  isSystem: boolean;
  sortOrder: number;
  columns: number;
  /** false = ส่วนอ่อนไหวที่ actor คนนี้ดูไม่ได้ → `fields` ว่างเสมอ (ค่าไม่เคยถูกส่งออกไป) */
  visible: boolean;
  fields: Member360Field[];
};

export type MemberIdentityDto = {
  id: string;
  channel: string;
  channelLabel: string;
  externalId: string;
  displayName: string | null;
  verified: boolean;
  linkedBy: string;
  linkedAt: Date;
  lastSeenAt: Date | null;
};

export type MemberConsentDto = {
  channel: string;
  channelLabel: string;
  granted: boolean;
  source: string;
  policyVersion: number | null;
  grantedAt: Date | null;
  revokedAt: Date | null;
};

export type MemberAttributionDto = {
  touch: string;
  source: string;
  linkId: string | null;
  campaignId: string | null;
  staffUserId: string | null;
  referrerCustomerId: string | null;
  unitId: string | null;
  occurredAt: Date;
};

export type Member360 = {
  profile: {
    id: string;
    memberCode: string;
    name: string;
    firstName: string | null;
    lastName: string | null;
    nickname: string | null;
    phone: string | null;
    phoneMasked: string;
    email: string | null;
    birthDate: Date | null;
    gender: string | null;
    status: MemberStatus;
    tags: string[];
    ownerUserId: string | null;
    ownerName: string | null;
    /** M1.5 — เพิ่มควบคู่ ownerUserId/ownerName เดิม (additive) ให้หน้า 360 ไม่ต้อง join เอง */
    owner: { name: string } | null;
    homeUnitId: string | null;
    homeUnit: { id: string; name: string } | null;
    partyId: string | null;
    source: string | null;
    referralCode: string | null;
    referredById: string | null;
    createdAt: Date;
    tier: MemberTierBrief | null;
  };
  sections: Member360Section[];
  stats: {
    spent12mSatang: number;
    visits12m: number;
    points: number;
    totalSpentSatang: number;
    visitCount: number;
    lastActivityAt: Date | null;
    /** M1.5 — ยังไม่มีตาราง voucher (M2.5) → คงที่ 0 จนกว่าใบนั้นจะมา */
    vouchers: number;
    /** M1.5 — อ่านจาก `Customer.reviewAvg` ตรง ๆ (คอลัมน์มีตั้งแต่ M1.1 · ยังไม่มีใครเขียนจนกว่า M3.4) */
    reviewAvg: number | null;
  };
  tier: {
    current: MemberTierBrief | null;
    next: MemberTierBrief | null;
    /** ตีกลับรอบ 1 ข้อ 6 — ความคืบหน้าไปสู่ `next` (เกณฑ์แรกของกฎเลื่อนระดับ) เอามาจาก `tiers.evaluateMember` ตรง ๆ
     *  หน่วยของ `current`/`target` ตามฟิลด์ของเกณฑ์ (spent12m = สตางค์) — ไม่มี = ไม่มีระดับถัดไป/เอนจินล้ม */
    progressToNext: tiers.TierProgress | null;
  };
  identities: MemberIdentityDto[];
  consents: MemberConsentDto[];
  attribution: { first: MemberAttributionDto | null; last: MemberAttributionDto | null };
  connections: { chat: number; crm: number; account: number; kanbanCards: number };
  /**
   * ตัวเลขสรุปต่อคนที่ใบงานถัด ๆ ไปเติมเพิ่ม (M3.4 รีวิว · M3.5 แนะนำเพื่อน · M3.7 ประวัติ)
   * M3.4 — `reviewAvg` = ค่าเฉลี่ยรีวิวที่ส่งแล้วและไม่ถูกซ่อนของคนนี้ (cache `Customer.reviewAvg` ที่ reviews.ts เขียน)
   */
  counters: {
    reviewAvg: number | null;
    /** M3.7 — จำนวนครั้งที่มาตามนัดจริง (แถวไทม์ไลน์ booking/VISIT) */
    visits: number;
  };
  /** M3.7 — ไทม์ไลน์ล่าสุด 5 รายการ (ตัวเดียวกับแท็บ "ประวัติ" · `listHistory`) — อ่านไม่ได้ = [] (หน้า 360 ต้องเปิดได้) */
  history: HistoryItem[];
  mergedIntoId: string | null;
  /** M3.5 — แนะนำเพื่อนของคนนี้ (โค้ด · แนะนำแล้ว (ไม่นับที่ถูกปฏิเสธ) · สำเร็จ) — การ์ดเต็มอยู่ที่ `referralsForMember` */
  referrals: { code: string | null; referred: number; converted: number };
};

export type LinkIdentityInput = {
  channel: string;
  externalId: string;
  phone?: string | null;
  email?: string | null;
  displayName?: string | null;
  contactId?: string | null;
  verified?: boolean;
};

export type LinkIdentityResult = {
  customerId: string | null;
  matchedBy: "PHONE" | "EMAIL" | "CHANNEL_ID" | null;
  identityId?: string;
  candidates: MemberBrief[];
};

export type DuplicatePairDto = {
  id: string;
  a: MemberBrief;
  b: MemberBrief;
  reason: string;
  score: number;
};

export type MergeInput = {
  keepId: string;
  mergeId: string;
  /** เลือกว่าจะเอาค่าฟิลด์ของใคร: { nickname: "B" } = ใช้ค่าของคนที่ถูกรวม */
  fieldChoices?: Record<string, "A" | "B">;
  confirm?: string;
};

export type MergeResult = { keptId: string } | { pending: true; approvalRequestId: string };

// ───────────────────────── ตัวช่วยพื้นฐาน ─────────────────────────

const SOURCES: readonly string[] = [
  "WALK_IN", "POS", "BOOKING", "LINE_OA", "LIFF", "WEB_FORM", "CHAT",
  "REFERRAL", "IMPORT", "CRM", "CAMPAIGN", "API", "MARKETPLACE", "APP", "OTHER",
];
const STATUSES: readonly string[] = ["ACTIVE", "SUSPENDED", "CLOSED", "MERGED"];
const GENDERS: readonly string[] = ["MALE", "FEMALE", "OTHER", "UNSPECIFIED"];
const CONSENT_SOURCES: readonly string[] = ["SIGNUP_FORM", "LIFF", "STAFF", "IMPORT", "API", "CUSTOMER_SELF"];
/** ตัวอักษรของโค้ดแนะนำเพื่อน (ตัดตัวสับสน 0/O/1/I เหมือนรหัสสมาชิก) */
const REFERRAL_ALPHABET = "ACDEFGHJKLMNPQRSTUVWXY3456789";

const ymdRe = /^\d{4}-\d{2}-\d{2}$/;

function normEmail(v: unknown): string | null {
  return typeof v === "string" && v.trim() ? v.trim().toLowerCase() : null;
}
function normPhone(v: unknown): string | null {
  return typeof v === "string" && v.trim() ? v.trim() : null;
}
function trimOrNull(v: unknown): string | null {
  return typeof v === "string" && v.trim() ? v.trim() : null;
}

/** วันที่ไทยแบบ "YYYY-MM-DD" → เที่ยงคืน UTC (คอลัมน์เป็น @db.Date — อ่านกลับด้วย getUTC*) */
function parseYmd(value: string): Date {
  const [y, m, d] = value.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d));
}

export { maskPhone };

/** รูปแบบเบอร์ที่โมดูลอื่นอาจเก็บไว้ (0…, +66…, 66…) — ใช้ตอนนับ "ห้องแชทของคนนี้" */
export function phoneVariants(phone: string | null | undefined): string[] {
  const raw = (phone ?? "").trim();
  if (!raw) return [];
  const norm = party.normalizePartyPhone(raw);
  const out = new Set<string>([raw]);
  if (norm) {
    out.add(norm);
    if (norm.startsWith("0")) {
      out.add(`+66${norm.slice(1)}`);
      out.add(`66${norm.slice(1)}`);
    }
  }
  return [...out];
}

type CustomerRow = Prisma.CustomerGetPayload<Record<string, never>>;

function tierBriefOf(row: { id: string; key: string; name: string; color: string } | null | undefined): MemberTierBrief | null {
  return row ? { id: row.id, key: row.key, name: row.name, color: row.color } : null;
}

// ตีกลับรอบ 1 ข้อ 5 — display เป็นหน้าที่ของ DTO ไม่ใช่ UI: ต้องคืนป้ายไทย ไม่ใช่ค่าดิบที่เก็บใน DB
// (SELECT/MULTI_SELECT ใช้ options.choices ของฟิลด์เอง — ครอบคลุมเพศ/ที่มา/ระดับใบรับรอง ฯลฯ ทุกฟิลด์
//  ที่ผ่านตัวออกแบบฟิลด์ M1.3 โดยอัตโนมัติ เพราะป้ายไทยถูกตั้งไว้ที่ตัวเลือกอยู่แล้ว)
const COUNTRY_NAMES_TH: Record<string, string> = {
  TH: "ไทย", US: "สหรัฐอเมริกา", GB: "สหราชอาณาจักร", CN: "จีน", JP: "ญี่ปุ่น", KR: "เกาหลีใต้",
  DE: "เยอรมนี", FR: "ฝรั่งเศส", AU: "ออสเตรเลีย", RU: "รัสเซีย", IN: "อินเดีย", SG: "สิงคโปร์",
  MY: "มาเลเซีย", MM: "เมียนมา", LA: "ลาว", KH: "กัมพูชา", VN: "เวียดนาม",
};
const LOCALE_NAMES_TH: Record<string, string> = { th: "ไทย", en: "อังกฤษ", zh: "จีน", ja: "ญี่ปุ่น", ko: "เกาหลี" };

/** "YYYY-MM-DD" (DATE เก็บเที่ยงคืน UTC — อ่านจากสตริง ไม่ผ่าน timezone) → "12 ก.พ. 2533" (พ.ศ.) */
function thaiDateOf(ymd: string): string {
  const [y, m, d] = ymd.split("-").map(Number);
  if (!y || !m || !d) return ymd;
  return `${d} ${THAI_MONTH_SHORT[m - 1] ?? ""} ${y + 543}`;
}

/** อายุปีนี้จากวันเกิด "YYYY-MM-DD" — null ถ้ารูปแบบผิด */
function ageOf(ymd: string): number | null {
  const [y, m, d] = ymd.split("-").map(Number);
  if (!y || !m || !d) return null;
  const now = new Date();
  let age = now.getUTCFullYear() - y;
  if (now.getUTCMonth() + 1 < m || (now.getUTCMonth() + 1 === m && now.getUTCDate() < d)) age--;
  return age;
}

/**
 * ค่า display ไทยของฟิลด์ 1 ตัว — export ให้ `list.ts` (ตาราง/ส่งออก) ใช้ตัวเดียวกัน (ไม่พิมพ์ตรรกะซ้ำ)
 * `lookupNames` (ตีกลับรอบ 2 ข้อ 2) — แผนที่ id→ชื่อของฟิลด์ LOOKUP ที่ resolve มาก่อนแล้ว (แบบ batch — ดู
 * `resolveLookupNames`) ไม่ส่งมา = ฟิลด์ LOOKUP คืน id ดิบเหมือนเดิม (list.ts ยังไม่ต้อง resolve ทุกจุด)
 */
export function displayOf(
  field: Pick<fields.FieldDef, "key" | "type" | "options">,
  value: fields.MemberFieldValueInput,
  lookupNames?: Map<string, string>,
): string {
  if (value === null || value === undefined || value === "") return "";
  if (field.type === "BOOLEAN") return value ? "ใช่" : "ไม่ใช่";
  if (field.type === "SELECT") {
    const choice = field.options.choices?.find((c) => c.value === value);
    return choice?.label ?? String(value);
  }
  if (field.type === "MULTI_SELECT" && Array.isArray(value)) {
    return value.map((v) => field.options.choices?.find((c) => c.value === v)?.label ?? v).join(", ");
  }
  if (field.type === "LOOKUP" && typeof value === "string" && lookupNames) {
    return lookupNames.get(value) ?? "(ถูกลบ)";
  }
  if (field.type === "DATE" && typeof value === "string") {
    const date = thaiDateOf(value);
    if (field.key === "birthDate") {
      const age = ageOf(value);
      return age !== null ? `${date} (${age} ปี)` : date;
    }
    return date;
  }
  if (field.type === "DATETIME" && typeof value === "string") return formatThaiDateTime(value);
  // ฟิลด์ระบบบางตัวเป็น TEXT เก็บรหัส (ISO ประเทศ/ภาษา/คีย์ช่องทาง) — จับคู่เป็นชื่อไทยตามทะเบียนที่มี
  if (field.key === "nationality" && typeof value === "string") return COUNTRY_NAMES_TH[value.toUpperCase()] ?? value;
  if (field.key === "locale" && typeof value === "string") return LOCALE_NAMES_TH[value.toLowerCase()] ?? value;
  if (field.key === "preferredChannel" && typeof value === "string") return getChannel(value)?.label ?? value;
  if (Array.isArray(value)) return value.join(", ");
  return String(value);
}

/** ชื่อพนักงานที่ออกนอกหน้าเว็บของร้าน (คีย์ API · MCP · แอป · ลูกค้า) — ไม่ส่ง = แบบหน้าเว็บ: ไม่มีชื่อใช้อีเมล */
export type StaffNameView = (name: string | null) => string;

/**
 * ตีกลับรอบ 2 ข้อ 2 — resolve id→ชื่อของฟิลด์ LOOKUP แบบ batch (1 query ต่อ target ที่ใช้จริงในหน้านั้น
 * ไม่ใช่ 1 query ต่อฟิลด์) ใช้ได้ทั้งฟิลด์ระบบ (homeUnitId target UNIT · ownerUserId target USER) และ
 * ฟิลด์กำหนดเอง (เช่น instructorId target EMPLOYEE) — id ที่หาไม่เจอ (ถูกลบไปแล้ว) ไม่ใส่ลง map
 * (`displayOf` คืน "(ถูกลบ)" เอง) · `viewer` = คนดู: ปลายทางที่เป็นสมาชิกสาขาอื่น (เห็นเพราะสวิตช์) ชื่อที่เป็นเบอร์/อีเมลถูกปิดบัง · อ่านอย่างเดียวข้ามโมดูล (แบบเดียวกับ `connectionsOf`/`privacy.ts` — ดูหมายเหตุหัวไฟล์)
 */
export async function resolveLookupNames(ctx: MemberCtx, entries: { target: string | undefined; id: string }[], viewer?: MemberActor, staffName?: StaffNameView): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  const byTarget = new Map<string, string[]>();
  for (const e of entries) {
    if (!e.target || !e.id) continue;
    const list = byTarget.get(e.target) ?? [];
    list.push(e.id);
    byTarget.set(e.target, list);
  }
  if (byTarget.size === 0) return out;

  await Promise.all(
    [...byTarget.entries()].map(async ([target, rawIds]) => {
      const ids = [...new Set(rawIds)];
      switch (target) {
        case "UNIT": {
          const rows = await prisma.businessUnit.findMany({ where: { tenantId: ctx.tenantId, id: { in: ids } }, select: { id: true, name: true } });
          for (const r of rows) out.set(r.id, r.name);
          return;
        }
        case "USER": {
          const rows = await prisma.user.findMany({ where: { id: { in: ids } }, select: { id: true, name: true, email: true } });
          for (const r of rows) out.set(r.id, staffName ? staffName(r.name) : (r.name ?? r.email));
          return;
        }
        case "EMPLOYEE": {
          const rows = await prisma.hrEmployee.findMany({ where: { tenantId: ctx.tenantId, id: { in: ids } }, select: { id: true, name: true } });
          for (const r of rows) out.set(r.id, staffName ? staffName(r.name) : r.name);
          return;
        }
        case "PRODUCT": {
          const rows = await prisma.invItem.findMany({ where: { tenantId: ctx.tenantId, id: { in: ids } }, select: { id: true, name: true } });
          for (const r of rows) out.set(r.id, r.name);
          return;
        }
        case "SERVICE": {
          const rows = await prisma.bookingService.findMany({ where: { tenantId: ctx.tenantId, id: { in: ids } }, select: { id: true, name: true } });
          for (const r of rows) out.set(r.id, r.name);
          return;
        }
        case "CUSTOMER": {
          const rows = await prisma.customer.findMany({ where: { tenantId: ctx.tenantId, id: { in: ids } }, select: { id: true, name: true, firstName: true, lastName: true, memberCode: true, homeUnitId: true } });
          const hide = !!viewer && (await seesAllBranches(ctx));
          for (const r of rows) {
            const name = r.name ?? ([r.firstName, r.lastName].filter(Boolean).join(" ") || r.memberCode || r.id);
            out.set(r.id, hide && !(await inOwnBranches(ctx, viewer, r)) ? maskContactText(name) : name);
          }
          return;
        }
        default:
          return;
      }
    }),
  );
  return out;
}

function tagsOf(row: { tags: Prisma.JsonValue }): string[] {
  return Array.isArray(row.tags) ? row.tags.filter((t): t is string => typeof t === "string") : [];
}

function sourceDetailOf(row: { sourceDetail: Prisma.JsonValue }): Record<string, unknown> {
  const v = row.sourceDetail;
  return v && typeof v === "object" && !Array.isArray(v) ? { ...(v as Record<string, unknown>) } : {};
}

const db = (tx?: Tx) => tx ?? prisma;

// ───────────────────────── สิทธิ์ + ขอบเขตสาขา ─────────────────────────

function requirePerm(actor: MemberActor, key: string, what: string): void {
  if (!hasMemberPerm(actor, key)) {
    throw new MemberForbiddenError(`บัญชีของคุณยังไม่ได้รับสิทธิ์${what} — ขอสิทธิ์จากเจ้าของร้านก่อน`);
  }
}

const NOT_FOUND_MSG = "ไม่พบสมาชิกคนนี้ในระบบสมาชิกที่เปิดอยู่ (อาจอยู่คนละสาขาหรือถูกลบไปแล้ว)";

async function loadCustomer(ctx: MemberCtx, id: string, tx?: Tx): Promise<CustomerRow> {
  const row = await db(tx).customer.findFirst({
    where: { id, tenantId: ctx.tenantId, memberSystemId: ctx.systemId },
  });
  if (!row) throw new MemberNotFoundError(NOT_FOUND_MSG);
  return row;
}

/** ลูกค้าที่ล็อกอินเอง = ของตัวเองเท่านั้น · พนักงาน = สมาชิกในสาขาตน (`inOwnBranches`) */
async function isOwn(ctx: MemberCtx, actor: MemberActor, customer: CustomerRow): Promise<boolean> {
  if (actor.role === "CUSTOMER") return actor.customerId === customer.id;
  return inOwnBranches(ctx, actor, customer);
}

/**
 * ด่าน **มองเห็น** (§6.1): STAFF/MANAGER ที่ถูกจำกัดสาขา เห็นสมาชิกที่ **สาขาหลัก** อยู่ในสิทธิ์ตน
 * หรือสมาชิกที่ **เคยมาใช้บริการที่สาขาตน** (MemberActivity.unitId) — นอกนั้น = ไม่พบ (ไม่ใช่ 403)
 * เว้นแต่ร้านเปิดสวิตช์ให้เห็นทุกสาขา (`visibility.ts`) · คืน `own: false` = เห็นเพราะสวิตช์ ⇒ ผู้เรียกต้องปิดข้อมูลอ่อนไหว + ช่องทางติดต่อ (`contact-mask.ts`)
 */
async function assertVisible(ctx: MemberCtx, actor: MemberActor, customer: CustomerRow): Promise<{ own: boolean }> {
  const own = await isOwn(ctx, actor, customer);
  if (!own && (actor.role === "CUSTOMER" || !(await seesAllBranches(ctx)))) throw new MemberNotFoundError(NOT_FOUND_MSG);
  return { own };
}

/**
 * ด่าน **แก้ไขได้** — ทางเขียนข้อมูลสมาชิกใช้ตัวนี้เสมอ: คนที่ถูกจำกัดสาขา = สมาชิกที่ **สังกัด** สาขาที่ดูแลเท่านั้น
 * 🔴 รอบ 16: นิยามเดียวกับ `visibility.mayHandleValue` — ไม่ถามสวิตช์ ไม่นับ "เคยใช้บริการ" (แก้ได้ = ย้ายสังกัด/ผูกไลน์/รวมคนได้ ⇒ ถึงมูลค่าของเขา)
 */
function assertEditable(actor: MemberActor, customer: CustomerRow): void {
  const ok = actor.role === "CUSTOMER" ? actor.customerId === customer.id : coversUnit(actor, customer.homeUnitId);
  if (!ok) throw new MemberNotFoundError(NOT_FOUND_MSG);
}

/** ด่าน **ติดแท็กได้** — แท็กไม่ใช่มูลค่า: ยังนับ "เคยใช้บริการที่สาขาตน" (รอบ 16) · ไม่ถามสวิตช์ */
async function assertTaggable(ctx: MemberCtx, actor: MemberActor, customer: CustomerRow): Promise<void> {
  if (!(await isOwn(ctx, actor, customer))) throw new MemberNotFoundError(NOT_FOUND_MSG);
}

/**
 * M3.7 — "actor คนนี้มองเห็นสมาชิกคนนี้ไหม" แบบเบา (ด่านเดียวกับ `briefFor`/หน้า 360 แต่ไม่โหลดระดับ/แต้ม)
 * ไม่เห็น/ไม่มี = `MemberNotFoundError` เสมอ (§6.4) · ใช้ในโมดูลเท่านั้น (ไม่เปิดผ่าน facade)
 */
export async function loadVisibleMember(
  ctx: MemberCtx,
  actor: MemberActor,
  customerId: string,
): Promise<{ id: string; partyId: string | null; homeUnitId: string | null; memberCode: string; name: string; own: boolean }> {
  const row = await loadCustomer(ctx, String(customerId ?? ""));
  const { own } = await assertVisible(ctx, actor, row);
  const name = row.name ?? ([row.firstName, row.lastName].filter(Boolean).join(" ") || row.memberCode || "");
  return {
    id: row.id,
    partyId: row.partyId,
    homeUnitId: row.homeUnitId,
    memberCode: row.memberCode ?? "",
    name: own ? name : maskContactText(name),
    own,
  };
}

/** ตั้งสาขาหลักได้เฉพาะสาขาที่ actor ดูแล (ไม่งั้นพนักงานสาขาหนึ่งย้ายสมาชิกไปอีกสาขาแล้วมองไม่เห็นต่อ) */
function assertUnitAllowed(actor: MemberActor, unitId: string | null | undefined): void {
  if (!unitId) return;
  if (!coversUnit(actor, unitId)) {
    throw new MemberForbiddenError("ตั้งสาขาหลักเป็นสาขาที่คุณไม่ได้ดูแลไม่ได้ — เลือกสาขาที่คุณมีสิทธิ์");
  }
}

/** สาขาหลักที่ส่งมาทาง `fields` (ฟิลด์ระบบ `homeUnitId` ชี้คอลัมน์เดียวกัน) — ไม่ได้ส่ง = undefined */
function homeInFields(fields: Record<string, unknown> | null | undefined): string | null | undefined {
  if (!fields || !Object.hasOwn(fields, "homeUnitId")) return undefined;
  const v = fields.homeUnitId;
  return v === null || v === undefined ? null : trimOrNull(String(v));
}

/**
 * ย้ายสาขาสังกัดได้ไหม (รอบ 16) — สังกัด = ใครทำงานมูลค่ากับคนนี้ได้ ⇒ ต้องดูแลทั้งสาขาเดิมและสาขาใหม่
 * ไม่มีสังกัดเดิม: คนที่ถูกจำกัดสาขาตั้งให้ไม่ได้ (ยกเว้นตอนสมัครใหม่ ซึ่งไม่ผ่านที่นี่)
 */
function assertHomeMove(actor: MemberActor, from: string | null, to: string | null): void {
  if (from === to) return;
  if (!coversUnit(actor, from)) throw new MemberNotFoundError(NOT_FOUND_MSG);
  assertUnitAllowed(actor, to);
}

// ───────────────────────── ระดับ · แต้ม · การ์ดย่อ ─────────────────────────

async function defaultTier(ctx: MemberCtx, tx?: Tx) {
  return db(tx).memberTierDef.findFirst({
    where: { tenantId: ctx.tenantId, systemId: ctx.systemId, isDefault: true, archivedAt: null },
    orderBy: { sortOrder: "asc" },
  });
}

/**
 * ระบบแต้มของร้านที่ผูก "สาขาเดียวกับระบบสมาชิกนี้" (§5.5) — ไม่มี = ร้านยังไม่เปิดใช้แต้ม
 * resolve ผ่าน facade ของโมดูลระบบ (เส้น member→system มีอยู่แล้วตั้งแต่ WO-Wave4-D)
 */
async function pointSystemOf(ctx: MemberCtx): Promise<string | null> {
  const units = await unitsForSystem(ctx.tenantId, ctx.systemId);
  for (const unitId of units) {
    const id = await systemForUnit(ctx.tenantId, unitId, "POINT");
    if (id) return id;
  }
  return null;
}

/** แต้มคงเหลือของหลายคนพร้อมกัน (§5.5 facade) — M1.5 (`list.ts`) เรียกต่อเพื่อคอลัมน์ "แต้ม" ของตาราง/CSV */
export async function pointsOfMany(ctx: MemberCtx, customerIds: string[]): Promise<Record<string, number>> {
  const out: Record<string, number> = {};
  for (const id of customerIds) out[id] = 0;
  if (customerIds.length === 0) return out;
  const systemId = await pointSystemOf(ctx);
  if (!systemId) return out;
  const rows = await prisma.pointBalance.findMany({
    where: { systemId, customerId: { in: customerIds } },
    select: { customerId: true, balance: true },
  });
  for (const r of rows) out[r.customerId] = (out[r.customerId] ?? 0) + r.balance;
  return out;
}

async function briefsOf(ctx: MemberCtx, rows: CustomerRow[]): Promise<MemberBrief[]> {
  if (rows.length === 0) return [];
  const tierIds = [...new Set(rows.map((r) => r.tierDefId).filter((x): x is string => !!x))];
  const tiers = tierIds.length
    ? await prisma.memberTierDef.findMany({ where: { tenantId: ctx.tenantId, id: { in: tierIds } } })
    : [];
  const tierById = new Map(tiers.map((t) => [t.id, t]));
  const points = await pointsOfMany(ctx, rows.map((r) => r.id));
  return rows.map((r) => ({
    id: r.id,
    memberCode: r.memberCode ?? "",
    name: r.name ?? ([r.firstName, r.lastName].filter(Boolean).join(" ") || r.memberCode || ""),
    tier: tierBriefOf(tierById.get(r.tierDefId ?? "") ?? null),
    points: points[r.id] ?? 0,
    phoneMasked: maskPhone(r.phone),
    status: r.status,
  }));
}

async function briefOf(ctx: MemberCtx, row: CustomerRow): Promise<MemberBrief> {
  const [brief] = await briefsOf(ctx, [row]);
  return brief as MemberBrief;
}

/** การ์ดของคนที่ซ้ำ: คนที่ผู้สมัครเห็นเพราะสวิตช์ ต้องปิดบังเหมือนทุกทาง · คนที่มองไม่เห็นเลย = พฤติกรรมเดิม (ทางแอปตัดเองที่ op) */
async function duplicateBrief(ctx: MemberCtx, actor: MemberActor, row: CustomerRow): Promise<MemberBrief> {
  return (await briefFor(ctx, actor, [row.id]))[0] ?? briefOf(ctx, row);
}

// ───────────────────────── กิจกรรม · audit · event ─────────────────────────

async function writeActivity(
  ctx: MemberCtx,
  tx: Tx,
  input: { customerId: string; type: string; summary: string; unitId?: string | null; data?: Prisma.InputJsonValue },
): Promise<string> {
  const row = await tx.memberActivity.create({
    data: {
      tenantId: ctx.tenantId,
      customerId: input.customerId,
      unitId: input.unitId ?? null,
      module: "member",
      type: input.type,
      summary: input.summary,
      data: input.data,
      actorUserId: ctx.actorUserId,
    },
  });
  return row.id;
}

// ───────────────────────── สมัครสมาชิก (createMember) ─────────────────────────

const createSchema = z.object({
  phone: z.string().trim().optional().nullable(),
  email: z.string().trim().optional().nullable(),
  firstName: z.string().trim().max(120).optional().nullable(),
  lastName: z.string().trim().max(120).optional().nullable(),
  name: z.string().trim().max(240).optional().nullable(),
  nickname: z.string().trim().max(120).optional().nullable(),
  birthDate: z.string().trim().optional().nullable(),
  gender: z.string().trim().optional().nullable(),
  source: z.string().trim().min(1),
  sourceChannel: z.string().trim().optional().nullable(),
  referralCode: z.string().trim().optional().nullable(),
  homeUnitId: z.string().trim().optional().nullable(),
  idempotencyKey: z.string().trim().max(120).optional().nullable(),
});

function normalizeSource(raw: string): MemberSource {
  const value = raw.trim().toUpperCase();
  if (!SOURCES.includes(value)) {
    throw new MemberInputError(`ช่องทางที่มา "${raw}" ไม่อยู่ในรายการของระบบ — เลือกจากช่องทางที่มีในหน้าสมัคร`);
  }
  return value as MemberSource;
}

function normalizeConsents(input: CreateMemberInput["consents"]): { channel: string; granted: boolean; source: string }[] {
  const out: { channel: string; granted: boolean; source: string }[] = [];
  for (const c of input ?? []) {
    const channel = String(c?.channel ?? "").trim().toUpperCase();
    const def = getChannel(channel);
    if (!def) {
      throw new MemberInputError(`ช่องทาง "${c?.channel}" ยังไม่มีในทะเบียนช่องทางของระบบ — เลือกจากรายการที่มี`);
    }
    if (!def.canConsent) {
      throw new MemberInputError(`ช่องทาง "${def.label}" ยังขอความยินยอมรับข่าวสารไม่ได้ — เลือกช่องทางอื่น`);
    }
    const source = String(c?.source ?? "SIGNUP_FORM").trim().toUpperCase();
    if (!CONSENT_SOURCES.includes(source)) {
      throw new MemberInputError(`ที่มาของความยินยอม "${c?.source}" ไม่อยู่ในรายการของระบบ`);
    }
    if (!out.some((x) => x.channel === channel)) out.push({ channel, granted: !!c?.granted, source });
  }
  return out;
}

/** โค้ดแนะนำเพื่อน 8 ตัว unique ต่อร้าน (partial unique index จาก M1.1) */
async function uniqueReferralCode(tx: Tx, tenantId: string): Promise<string> {
  for (let i = 0; i < 6; i++) {
    const code = randomCode(8, REFERRAL_ALPHABET);
    const exists = await tx.customer.findFirst({ where: { tenantId, referralCode: code }, select: { id: true } });
    if (!exists) return code;
  }
  return randomCode(8, REFERRAL_ALPHABET) + randomCode(4, REFERRAL_ALPHABET);
}

/** สมาชิกที่ "เป็นคนเดียวกันแน่ ๆ" ตามเบอร์/อีเมล (ไม่รวมคนที่ถูกรวมไปแล้ว) */
async function findExisting(ctx: MemberCtx, keys: { phone?: string | null; email?: string | null }, tx?: Tx): Promise<CustomerRow | null> {
  const client = db(tx);
  const base = { tenantId: ctx.tenantId, memberSystemId: ctx.systemId, status: { not: "MERGED" as MemberStatus } };
  if (keys.phone) {
    const byPhone = await client.customer.findFirst({ where: { ...base, phone: keys.phone } });
    if (byPhone) return byPhone;
  }
  if (keys.email) {
    const byEmail = await client.customer.findFirst({ where: { ...base, email: keys.email } });
    if (byEmail) return byEmail;
  }
  return null;
}

/** native M5a — id ของสมาชิกที่ใช้เบอร์/อีเมลนี้อยู่ในระบบนี้ (ผู้เรียกต้องตรวจการมองเห็นเอง) */
export async function memberIdByContact(ctx: MemberCtx, keys: { phone?: string | null; email?: string | null }): Promise<string | null> {
  return (await findExisting(ctx, { phone: normPhone(keys.phone), email: normEmail(keys.email) }))?.id ?? null;
}

/**
 * สมัครสมาชิกใหม่ (§5.2)
 *
 * ลำดับตายตัว: idempotencyKey → ซ้ำเบอร์/อีเมล → ผู้แนะนำ → สร้างทุกอย่างใน transaction เดียว
 * ซ้ำ = **ไม่สร้างแถวใหม่** และคืน `{ created: false, duplicate }` ให้หน้าจอถามคนใช้ว่า "ใช่คนนี้ไหม"
 * (การสร้างคนซ้ำเงียบ ๆ คือหนี้ที่ตามเก็บยากที่สุดของระบบสมาชิก)
 *
 * CRM C1.4 ▸ `tx` (ไม่บังคับ · มติผู้คุมงาน C1.4 ข้อ 1) = เข้าร่วม transaction ของผู้เรียก ("แปลง lead" ของ CRM สร้างสมาชิก +
 *   บริษัท + ดีล ในธุรกรรมเดียว) — ไม่ส่ง = พฤติกรรมเดิมทุกตัวอักษร · ส่งมา = ทุกการอ่าน/เขียนวิ่งบน tx นั้น (ไม่เปิด connection ที่สอง)
 *   และ **ผู้เรียกเขียน audit `member.created` เองหลัง commit** (audit เขียนนอก tx — เขียนก่อน commit แล้ว rollback = audit ของสมาชิกที่ไม่มีจริง) ·
 *   การ์ดย่อของคนซ้ำ (`duplicate`) ไม่ถูกประกอบ (อ่านนอก tx) · ผู้แนะนำ: คิว `member.created` เป็นคนจ่ายรางวัล (ไม่เรียกทันที)
 * ◂ CRM C1.4
 */
export async function createMember(ctx: MemberCtx, actor: MemberActor, input: CreateMemberInput, tx?: Tx): Promise<CreateMemberResult> {
  requirePerm(actor, "member.customer.create", "เพิ่มสมาชิกใหม่");
  const parsed = createSchema.safeParse(input);
  if (!parsed.success) throw new MemberInputError("ข้อมูลที่ส่งมายังไม่ครบตามแบบฟอร์มสมัครสมาชิก — ตรวจอีกครั้งแล้วลองใหม่");

  const phone = normPhone(input.phone);
  const email = normEmail(input.email);
  if (!phone && !email) {
    throw new MemberInputError("ต้องมีเบอร์โทรหรืออีเมลอย่างน้อย 1 อย่าง เพื่อใช้ยืนยันตัวสมาชิกครั้งต่อไป");
  }
  if (phone) {
    const norm = party.normalizePartyPhone(phone);
    if (norm.length < 9) throw new MemberInputError(`เบอร์โทร "${phone}" ยังไม่ครบจำนวนหลัก — กรอกเบอร์ 10 หลัก เช่น 0812345678`);
  }
  const birthDate = trimOrNull(input.birthDate);
  if (birthDate && !ymdRe.test(birthDate)) {
    throw new MemberInputError("วันเกิดต้องเป็นรูปแบบ ปี-เดือน-วัน เช่น 1992-05-20");
  }
  const gender = trimOrNull(input.gender)?.toUpperCase() ?? null;
  if (gender && !GENDERS.includes(gender)) throw new MemberInputError(`เพศ "${input.gender}" ไม่อยู่ในตัวเลือกของระบบ`);
  const sourceChannel = trimOrNull(input.sourceChannel)?.toUpperCase() ?? null;
  if (sourceChannel && !isChannelKey(sourceChannel)) {
    throw new MemberInputError(`ช่องทาง "${input.sourceChannel}" ยังไม่มีในทะเบียนช่องทางของระบบ`);
  }
  const tags = (input.tags ?? []).map((t) => String(t).trim()).filter(Boolean);
  const consents = normalizeConsents(input.consents);
  let source = normalizeSource(input.source);
  const homeUnitId = trimOrNull(input.homeUnitId);
  assertUnitAllowed(actor, homeUnitId);
  assertUnitAllowed(actor, homeInFields(input.fields));

  const idempotencyKey = trimOrNull(input.idempotencyKey);
  if (idempotencyKey) {
    const already = await db(tx).customer.findFirst({
      where: {
        tenantId: ctx.tenantId,
        memberSystemId: ctx.systemId,
        sourceDetail: { path: ["idempotencyKey"], equals: idempotencyKey },
      },
    });
    if (already) {
      return {
        created: false,
        customerId: already.id,
        memberCode: already.memberCode ?? "",
        partyId: already.partyId,
        duplicate: tx ? undefined : await duplicateBrief(ctx, actor, already),
      };
    }
  }

  const existing = await findExisting(ctx, { phone, email }, tx);
  if (existing) {
    return {
      created: false,
      customerId: existing.id,
      memberCode: existing.memberCode ?? "",
      partyId: existing.partyId,
      duplicate: tx ? undefined : await duplicateBrief(ctx, actor, existing),
    };
  }

  // ที่มาจากลิงก์/QR (D10 · M1.8) — `sourceDetail.linkCode` คือค่า `?src=` ที่ลูกค้าเปิดเข้ามา
  // 🔴 ลิงก์เป็นคนบอกช่องทางของตัวเอง (เช่น QR โปสเตอร์ตั้งไว้ว่าเป็น CAMPAIGN) ⇒ ทับค่าที่ฟอร์มเลือกมา
  //    ลิงก์ที่ถูกปิด/ไม่มีจริง = เหมือนไม่มี `?src=` (ไม่ throw — ลูกค้าไม่ได้ทำอะไรผิด) แต่ยังเก็บ
  //    `linkCode` ไว้ใน sourceDetail เพื่อสืบย้อนว่าโปสเตอร์ใบไหนยังมีคนสแกนอยู่
  const linkCode = typeof input.sourceDetail?.linkCode === "string" ? input.sourceDetail.linkCode : null;
  const fromLink = linkCode
    ? await sources.resolveSignupSource(ctx, {
        source,
        linkCode,
        unitId: homeUnitId,
        campaignId: typeof input.sourceDetail?.campaignId === "string" ? input.sourceDetail.campaignId : null,
      })
    : null;
  if (fromLink) source = fromLink.source;

  // ผู้แนะนำ (D6) — โค้ดไม่มีจริง = หยุดตั้งแต่ยังไม่สร้างอะไร (สมัครไปแล้วค่อยรู้ว่าโค้ดผิด = แก้ยาก)
  let referrer: CustomerRow | null = null;
  const referralCode = trimOrNull(input.referralCode)?.toUpperCase() ?? null;
  if (referralCode) {
    referrer = await db(tx).customer.findFirst({
      where: { tenantId: ctx.tenantId, memberSystemId: ctx.systemId, referralCode },
    });
    if (!referrer) {
      throw new MemberInputError(`ไม่พบรหัสแนะนำเพื่อน "${referralCode}" ในร้านนี้ — ตรวจตัวอักษรอีกครั้ง`);
    }
    source = "REFERRAL";
  }

  const firstName = trimOrNull(input.firstName);
  const lastName = trimOrNull(input.lastName);
  const name = trimOrNull(input.name) ?? ([firstName, lastName].filter(Boolean).join(" ") || phone || email || "");
  const tier = await defaultTier(ctx, tx);
  const now = new Date();

  const run = async (tx: Tx) => {
      const memberCode = await uniqueMemberCode(tx, ctx.systemId);
      const ownReferral = await uniqueReferralCode(tx, ctx.tenantId);
      // ตัวตนกลาง (D12) — ล้มเหลวไม่ทำให้สมัครไม่ได้ (safeFindOrCreate คืน null)
      const partyId = name
        ? await party.safeFindOrCreate(ctx.tenantId, { name, phone, email, kind: "PERSON" }, tx)
        : null;

      const sourceDetail: Record<string, unknown> = { ...(input.sourceDetail ?? {}) };
      if (ctx.actorUserId && actor.role !== "CUSTOMER") sourceDetail.staffUserId = ctx.actorUserId;
      if (referrer) sourceDetail.referrerCustomerId = referrer.id;
      if (fromLink?.linkId) sourceDetail.linkId = fromLink.linkId;
      if (idempotencyKey) sourceDetail.idempotencyKey = idempotencyKey;

      const marketingConsent = consents.some((c) => c.granted && LEGACY_CONSENT_CHANNELS.includes(c.channel));

      const customer = await tx.customer.create({
        data: {
          tenantId: ctx.tenantId,
          memberSystemId: ctx.systemId,
          memberCode,
          name: name || null,
          firstName,
          lastName,
          nickname: trimOrNull(input.nickname),
          birthDate: birthDate ? parseYmd(birthDate) : null,
          gender: gender ? (gender as "MALE" | "FEMALE" | "OTHER" | "UNSPECIFIED") : null,
          phone,
          email,
          status: "ACTIVE",
          homeUnitId,
          source,
          sourceDetail: sourceDetail as Prisma.InputJsonValue,
          sourceChannel,
          tags: tags as Prisma.InputJsonValue,
          referralCode: ownReferral,
          referredById: referrer?.id ?? null,
          marketingConsent,
          consentAt: marketingConsent ? now : null,
          partyId,
          tierDefId: tier?.id ?? null,
          tierSince: tier ? now : null,
          tier: tier?.legacyTier ?? "MEMBER",
        },
      });

      if (tier) {
        await tx.memberTierHistory.create({
          data: {
            tenantId: ctx.tenantId,
            customerId: customer.id,
            fromTierDefId: null,
            toTierDefId: tier.id,
            reason: "INITIAL",
            evidence: { source, at: now.toISOString() } as Prisma.InputJsonValue,
            byUserId: ctx.actorUserId,
          },
        });
      }

      for (const c of consents) {
        await tx.memberConsent.create({
          data: {
            tenantId: ctx.tenantId,
            customerId: customer.id,
            channel: c.channel,
            granted: c.granted,
            source: c.source as "SIGNUP_FORM",
            grantedAt: c.granted ? now : null,
            revokedAt: c.granted ? null : now,
            byUserId: ctx.actorUserId,
          },
        });
      }

      // ที่มา (D10 · §7.2): สมัครใหม่ = first touch และ last touch เป็นเหตุการณ์เดียวกัน
      // ลิงก์/QR ที่พาเข้ามา (M1.8) ผูกไว้ทั้งสองแถว + บวกตัวนับ `signups` ของลิงก์ในทรานแซกชันเดียวกัน
      // (นับนอกทรานแซกชัน = สมัครล้มเหลวแต่ตัวนับขึ้นแล้ว — รายงานจะเชื่อไม่ได้ทันที)
      for (const touch of ["FIRST", "LAST"]) {
        await tx.memberAttribution.create({
          data: {
            tenantId: ctx.tenantId,
            customerId: customer.id,
            touch,
            source,
            linkId: fromLink?.linkId ?? null,
            campaignId:
              fromLink?.campaignId ??
              (typeof input.sourceDetail?.campaignId === "string" ? input.sourceDetail.campaignId : null),
            staffUserId: actor.role === "CUSTOMER" ? null : ctx.actorUserId,
            referrerCustomerId: referrer?.id ?? null,
            unitId: homeUnitId ?? fromLink?.unitId ?? null,
            occurredAt: now,
          },
        });
      }
      if (fromLink?.linkId) await sources.countSignup(fromLink.linkId, tx);

      if (input.fields && Object.keys(input.fields).length > 0) {
        await fields.setFieldValues(
          ctx,
          customer.id,
          input.fields,
          { via: actor.role === "CUSTOMER" ? "CUSTOMER_SELF" : "STAFF", byUserId: ctx.actorUserId },
          tx,
        );
      }

      await writeActivity(ctx, tx, {
        customerId: customer.id,
        type: "CREATED",
        summary: `สมัครสมาชิก (${source})`,
        unitId: homeUnitId,
        data: { source, memberCode } as Prisma.InputJsonValue,
      });

      await emitOutbox(tx, {
        tenantId: ctx.tenantId,
        type: "member.created",
        idempotencyKey: `member.created#${customer.id}`,
        payload: { customerId: customer.id, partyId, source, referrerId: referrer?.id ?? null },
        systemId: ctx.systemId,
        unitId: homeUnitId,
      });

      return { customerId: customer.id, memberCode, partyId };
  };
  const result = tx ? await run(tx) : await prisma.$transaction(run, { timeout: 30_000, maxWait: 15_000 });

  if (tx) return { created: true, ...result };

  await writeAudit({
    tenantId: ctx.tenantId,
    actorId: ctx.actorUserId,
    action: "member.created",
    targetType: "Customer",
    targetId: result.customerId,
    after: { memberCode: result.memberCode, source, phone: maskPhone(phone) },
  });

  // M3.5 — สมัครด้วยโค้ดแนะนำ → ผูก Referral + (โปรแกรม SIGNUP) จ่ายรางวัลสองฝั่ง **ทันที**
  //   (ผู้แนะนำเห็นในไทม์ไลน์ตอนนั้นเลย ไม่ต้องรอคิว) · คิว `member.created` เรียกซ้ำเป็นตาข่ายเก็บตก (idempotent)
  //   🔴 สมัครสำเร็จไปแล้ว — ฝั่งแนะนำเพื่อนพังต้องไม่ทำให้การสมัครล้ม (คิวจะลองให้อีกรอบ)
  //   dynamic import: referrals → voucher/point facade → … → โมดูลนี้ = วงกลมตอนโหลดไฟล์
  if (referrer && referralCode) {
    try {
      const { onMemberJoined } = await import("./referrals");
      await onMemberJoined(ctx, { refereeCustomerId: result.customerId, code: referralCode, device: input.device ?? null });
    } catch {
      // เก็บตกที่คิว `member.created` (payload.referrerId)
    }
  }

  return { created: true, ...result };
}

// ───────────────────────── แก้ไขข้อมูล ─────────────────────────

async function afterMutation(
  ctx: MemberCtx,
  customerId: string,
  changedKeys: string[],
  audit: { action: string; before?: unknown; after?: unknown },
): Promise<void> {
  await writeAudit({
    tenantId: ctx.tenantId,
    actorId: ctx.actorUserId,
    action: audit.action,
    targetType: "Customer",
    targetId: customerId,
    before: audit.before,
    after: audit.after ?? { changedKeys },
  });
}

type PatchOutcome = { changedKeys: string[]; summary: string; type: string };

async function applyPatch(
  ctx: MemberCtx,
  actor: MemberActor,
  customer: CustomerRow,
  patch: UpdateMemberInput,
  tx: Tx,
): Promise<PatchOutcome> {
  const changedKeys: string[] = [];
  const data: Prisma.CustomerUpdateInput = {};
  const isCustomer = actor.role === "CUSTOMER";

  const viaFields = homeInFields(patch.fields);
  if (viaFields !== undefined) assertHomeMove(actor, customer.homeUnitId, viaFields);
  if (patch.homeUnitId !== undefined) assertHomeMove(actor, customer.homeUnitId, trimOrNull(patch.homeUnitId));

  if (patch.fields && Object.keys(patch.fields).length > 0) {
    const res = await fields.setFieldValues(
      ctx,
      customer.id,
      patch.fields,
      { via: isCustomer ? "CUSTOMER_SELF" : "STAFF", byUserId: ctx.actorUserId },
      tx,
    );
    changedKeys.push(...res.changed);
  }

  if (patch.tags !== undefined) {
    const tags = (patch.tags ?? []).map((t) => String(t).trim()).filter(Boolean);
    data.tags = tags as Prisma.InputJsonValue;
    changedKeys.push("tags");
  }

  if (patch.status !== undefined) {
    data.status = normalizeStatus(patch.status);
    changedKeys.push("status");
  }

  if (patch.ownerUserId !== undefined) {
    const ownerUserId = trimOrNull(patch.ownerUserId);
    if (ownerUserId) await assertUserOfTenant(ctx, ownerUserId, tx);
    data.ownerUserId = ownerUserId;
    changedKeys.push("ownerUserId");
  }

  if (patch.homeUnitId !== undefined) {
    data.homeUnitId = trimOrNull(patch.homeUnitId);
    changedKeys.push("homeUnitId");
  }

  if (Object.keys(data).length > 0) {
    await tx.customer.update({ where: { id: customer.id }, data });
  }
  return { changedKeys, summary: `แก้ไขข้อมูลสมาชิก (${changedKeys.join(", ") || "ไม่มีการเปลี่ยนแปลง"})`, type: "UPDATED" };
}

function normalizeStatus(raw: string): MemberStatus {
  const value = String(raw ?? "").trim().toUpperCase();
  if (!STATUSES.includes(value)) throw new MemberInputError(`สถานะ "${raw}" ไม่อยู่ในรายการของระบบ`);
  if (value === "MERGED") {
    throw new MemberInputError('สถานะ "ถูกรวมแล้ว" ตั้งเองไม่ได้ — เกิดขึ้นเองเมื่อรวมสมาชิกซ้ำเข้าด้วยกันเท่านั้น');
  }
  return value as MemberStatus;
}

/** ผู้ดูแลต้องเป็น "ผู้ใช้ที่มี Membership ในร้านนี้" (ไม่ใช่ id ของพนักงาน HR หรือผู้ใช้ร้านอื่น) */
async function assertUserOfTenant(ctx: MemberCtx, userId: string, tx?: Tx): Promise<void> {
  const n = await db(tx).membership.count({ where: { tenantId: ctx.tenantId, userId } });
  if (n === 0) {
    throw new MemberInputError("ไม่พบผู้ใช้คนนี้ในร้าน — เลือกผู้ดูแลจากรายชื่อพนักงานที่มีบัญชีเข้าระบบ");
  }
}

/**
 * มติเจ้าของ 31 ธ.ค.: รหัสที่ถูกรวมแล้วห้ามเปิดกลับ — ถือคิวเดียวกับการรวมก่อนอ่าน (การรวมที่กำลังทำอยู่ต้องจบก่อน)
 * รหัสที่เคยถูกเปิดกลับไว้ก่อนมีกฎนี้ (มี `mergedIntoId` แต่สถานะไม่ใช่ MERGED) ยังระงับ/ปิดได้ แต่เปิดไม่ได้
 */
async function assertStatusOpen(tx: Tx, ctx: MemberCtx, customerId: string, next: MemberStatus): Promise<void> {
  await holdConsents(tx, ctx.tenantId, [customerId]);
  const live = await tx.customer.findFirst({ where: { id: customerId, tenantId: ctx.tenantId }, select: { status: true, mergedIntoId: true } });
  if (live?.status === "MERGED" || (live?.mergedIntoId && next === "ACTIVE")) {
    throw new MemberConflictError(`สมาชิกรายนี้ถูกรวมเข้ากับอีกรายการแล้ว ${next === "ACTIVE" ? "เปิดกลับ" : "เปลี่ยนสถานะ"}ไม่ได้ — ใช้งานต่อที่สมาชิกที่เก็บไว้`);
  }
}

async function mutate(
  ctx: MemberCtx,
  actor: MemberActor,
  id: string,
  patch: UpdateMemberInput,
  opts: { action: string; type?: string; summary?: string; gate?: "tags" },
): Promise<MemberBrief> {
  const isCustomer = actor.role === "CUSTOMER";
  if (isCustomer) {
    if (patch.tags !== undefined || patch.status !== undefined || patch.ownerUserId !== undefined || patch.homeUnitId !== undefined) {
      throw new MemberForbiddenError("แก้ได้เฉพาะข้อมูลส่วนตัวที่ร้านเปิดให้กรอกเองเท่านั้น");
    }
  } else {
    requirePerm(actor, "member.customer.update", "แก้ไขข้อมูลสมาชิก");
  }
  const customer = await loadCustomer(ctx, id);
  if (opts.gate === "tags") await assertTaggable(ctx, actor, customer);
  else assertEditable(actor, customer);

  const outcome = await retryTxConflict(() => prisma.$transaction(
    async (tx) => {
      if (patch.status !== undefined) await assertStatusOpen(tx, ctx, customer.id, normalizeStatus(patch.status));
      await holdConsents(tx, ctx.tenantId, [customer.id]); // การลบข้อมูล/การรวมที่กำลังทำอยู่ต้องจบก่อน
      const live = await lockWritable(tx, customer, (row) => changesCustomerKey(row, patch.fields));
      // ถูกย้ายสาขาระหว่างรอ
      if (opts.gate !== "tags") assertEditable(actor, live);
      else if (!(await inOwnBranches(ctx, actor, live, tx))) throw new MemberNotFoundError(NOT_FOUND_MSG);
      const res = await applyPatch(ctx, actor, live, patch, tx);
      const activityId = await writeActivity(ctx, tx, {
        customerId: customer.id,
        type: opts.type ?? res.type,
        summary: opts.summary ?? res.summary,
        unitId: live.homeUnitId,
        data: { changedKeys: res.changedKeys } as Prisma.InputJsonValue,
      });
      await emitOutbox(tx, {
        tenantId: ctx.tenantId,
        type: "member.updated",
        idempotencyKey: `member.updated#${activityId}`,
        payload: { customerId: customer.id, changedKeys: res.changedKeys },
        systemId: ctx.systemId,
        unitId: live.homeUnitId,
      });
      return { ...res, homeBefore: live.homeUnitId };
    },
    { timeout: 30_000, maxWait: 15_000 },
  ));

  // เปลี่ยนสาขาประจำ = จดสาขาเดิมกับใหม่ไว้ด้วย (ย้ายผิดแล้วต้องหาทางกลับได้)
  const home = patch.homeUnitId !== undefined ? trimOrNull(patch.homeUnitId) : homeInFields(patch.fields);
  const moved = home !== undefined && home !== outcome.homeBefore && outcome.changedKeys.includes("homeUnitId");
  await afterMutation(ctx, customer.id, outcome.changedKeys, {
    action: opts.action,
    ...(moved ? { before: { homeUnitId: outcome.homeBefore }, after: { changedKeys: outcome.changedKeys, homeUnitId: home } } : {}),
  });
  return briefOf(ctx, await loadCustomer(ctx, id));
}

/** แก้ไขข้อมูลสมาชิก (ฟิลด์ระบบ/ฟิลด์กำหนดเอง + แท็ก/สถานะ/ผู้ดูแล/สาขาหลัก) */
export async function updateMember(
  ctx: MemberCtx,
  actor: MemberActor,
  id: string,
  patch: UpdateMemberInput,
): Promise<MemberBrief> {
  return mutate(ctx, actor, id, patch, { action: "member.updated" });
}

/** เปลี่ยนสถานะสมาชิก (ระงับ/ปิด/กลับมาใช้งาน) — เหตุผลจะถูกบันทึกลงไทม์ไลน์ */
export async function setStatus(
  ctx: MemberCtx,
  actor: MemberActor,
  id: string,
  status: string,
  reason?: string,
): Promise<MemberBrief> {
  const value = normalizeStatus(status);
  const label: Record<string, string> = { ACTIVE: "เปิดใช้งาน", SUSPENDED: "ระงับชั่วคราว", CLOSED: "ปิดบัญชีสมาชิก" };
  const brief = await mutate(ctx, actor, id, { status: value }, {
    action: "member.status.changed",
    type: "STATUS_CHANGED",
    summary: `${label[value] ?? value}${reason ? ` — ${reason}` : ""}`,
  });
  // 🔴 AUDIT M6: ระงับ/ปิดบัญชีแล้ว session ลูกค้าที่ออกไปแล้วต้องตายทันที — เดิม `revokeAllCustomerSessions`
  //    ไม่มีผู้เรียกเลย ⇒ คนที่ถูกระงับยังเปิด `/m/<slug>/*` ต่อได้อีก 30 วันจนกว่า cookie หมดอายุ
  //    (ฝั่งพนักงานไม่กระทบ — หน้าจอของร้านยังเปิดดู/แก้สมาชิกที่ถูกระงับได้เหมือนเดิม)
  //    ปลดระงับ (ACTIVE) ไม่เพิกถอนอะไร และล็อกอินใหม่ได้ทันที
  if (value === "SUSPENDED" || value === "CLOSED") {
    const { revokeAllCustomerSessions } = await import("./customer-session");
    await revokeAllCustomerSessions(id);
  }
  return brief;
}

/** ตั้ง/ถอดผู้ดูแลสมาชิก (ต้องเป็นผู้ใช้ที่มีบัญชีในร้าน) */
export async function setOwner(ctx: MemberCtx, actor: MemberActor, id: string, userId: string | null): Promise<MemberBrief> {
  return mutate(ctx, actor, id, { ownerUserId: userId }, {
    action: "member.owner.changed",
    type: "OWNER_CHANGED",
    summary: userId ? "เปลี่ยนผู้ดูแลสมาชิก" : "ถอดผู้ดูแลสมาชิก",
  });
}

/** เพิ่ม/เอาแท็กออก (คงลำดับเดิม แล้วต่อท้ายด้วยแท็กใหม่) */
export async function setTags(
  ctx: MemberCtx,
  actor: MemberActor,
  id: string,
  input: { add?: string[]; remove?: string[] },
): Promise<MemberBrief> {
  const customer = await loadCustomer(ctx, id);
  await assertTaggable(ctx, actor, customer);
  const remove = new Set((input.remove ?? []).map((t) => String(t).trim()));
  const current = tagsOf(customer).filter((t) => !remove.has(t));
  for (const raw of input.add ?? []) {
    const t = String(raw).trim();
    if (t && !current.includes(t)) current.push(t);
  }
  return mutate(ctx, actor, id, { tags: current }, {
    gate: "tags",
    action: "member.tags.changed",
    type: "TAGS_CHANGED",
    summary: `แก้ไขแท็ก (${current.join(", ") || "ไม่มีแท็ก"})`,
  });
}

// ───────────────────────── หน้า 360 ─────────────────────────

/**
 * นับ "การเชื่อมต่อ" ของสมาชิกกับโมดูลอื่น (การ์ดขวาของหน้า 360)
 *
 * 🔴 อ่านอย่างเดียวด้วย prisma ตรง ไม่ผ่าน facade ของโมดูลปลายทางโดยตั้งใจ: เป็นการ **นับแถว**
 *    ที่ผูกกับตัวตนกลางเดียวกัน (partyId) ไม่มีตรรกะธุรกิจของโมดูลนั้นเข้ามาเกี่ยว — ถ้าเรียกผ่าน
 *    facade จะกลายเป็นเส้น import ข้ามโมดูลถาวร member→chat/crm/account/kanban เพื่อเลข 4 ตัว
 *    (วิธีเดียวกับที่ `fields.ts#lookupExists` และ `privacy.ts#hrOf` ใช้)
 * 🔴 ห้องแชทนับจาก partyId/customerId **หรือเบอร์ที่ตรงกัน** เพราะกล่องแชทเก็บเบอร์ของลูกค้าไว้
 *    ตั้งแต่ก่อนจะมีตัวตนกลาง (ยังไม่ได้เรียก linkIdentity) — ไม่นับเบอร์ = การ์ดโชว์ 0 ทั้งที่มีห้องอยู่
 */
async function connectionsOf(ctx: MemberCtx, customer: CustomerRow): Promise<Member360["connections"]> {
  const partyId = customer.partyId;
  const phones = phoneVariants(customer.phone);
  const chatOr: Prisma.ChatContactWhereInput[] = [{ customerId: customer.id }];
  if (partyId) chatOr.push({ partyId });
  if (phones.length) chatOr.push({ phone: { in: phones } });

  const [chat, crm, account, kanbanCards] = await Promise.all([
    prisma.chatContact.count({ where: { tenantId: ctx.tenantId, OR: chatOr } }),
    prisma.crmContact.count({
      where: {
        tenantId: ctx.tenantId,
        OR: partyId ? [{ memberCustomerId: customer.id }, { partyId }] : [{ memberCustomerId: customer.id }],
      },
    }),
    partyId ? prisma.accountContact.count({ where: { tenantId: ctx.tenantId, partyId } }) : Promise.resolve(0),
    partyId
      ? prisma.kanbanCardLink.count({ where: { tenantId: ctx.tenantId, linkType: "PARTY", linkId: partyId, removedAt: null } })
      : Promise.resolve(0),
  ]);
  return { chat, crm, account, kanbanCards };
}

/**
 * โปรไฟล์ 360° ของสมาชิก 1 คน (§5.2 · §6.3)
 * ส่วน/ฟิลด์อ่อนไหวที่ actor ดูไม่ได้ → `visible: false` + `fields: []` (ค่าไม่ถูกใส่ลง DTO เลย)
 * ส่วนที่ดูได้และนโยบายสั่งให้บันทึก → เขียน `MemberAccessLog` + ยิง `member.sensitive.viewed`
 * สมาชิกที่เห็นเพราะสวิตช์ "เห็นทุกสาขา" เท่านั้น → ช่องทางติดต่อทุกช่องเป็นแบบปิดบัง (`contact-mask.ts`)
 */
export async function getMember360(ctx: MemberCtx, actor: MemberActor, id: string, staffName?: StaffNameView): Promise<Member360> {
  const customer = await loadCustomer(ctx, id);
  const { own } = await assertVisible(ctx, actor, customer);

  const [layout, values, tier, identities, consents, attributions, connections, points, owner, homeUnitRow] = await Promise.all([
    fields.listLayout(ctx),
    fields.getFieldValues(ctx, [customer.id]),
    customer.tierDefId ? prisma.memberTierDef.findFirst({ where: { tenantId: ctx.tenantId, id: customer.tierDefId } }) : Promise.resolve(null),
    prisma.memberChannelIdentity.findMany({ where: { tenantId: ctx.tenantId, customerId: customer.id }, orderBy: { linkedAt: "asc" } }),
    prisma.memberConsent.findMany({ where: { tenantId: ctx.tenantId, customerId: customer.id }, orderBy: { channel: "asc" } }),
    prisma.memberAttribution.findMany({ where: { tenantId: ctx.tenantId, customerId: customer.id } }),
    connectionsOf(ctx, customer),
    pointsOfMany(ctx, [customer.id]),
    customer.ownerUserId
      ? prisma.user.findUnique({ where: { id: customer.ownerUserId }, select: { name: true, email: true } })
      : Promise.resolve(null),
    // M1.5 — สาขาหลักแบบวัตถุ {id,name} ให้หน้า 360 (แถบขวา/หัวโปรไฟล์) ไม่ต้อง join เอง
    customer.homeUnitId
      ? prisma.businessUnit.findUnique({ where: { id: customer.homeUnitId }, select: { id: true, name: true } })
      : Promise.resolve(null),
  ]);

  // M3.5 — ตัวเลขแนะนำเพื่อนย่อ (2 count ไม่โหลดแถว) · การ์ดเต็ม/ต้นไม้อยู่ที่ `referrals.referralsForMember`
  // M3.7 — ไทม์ไลน์ล่าสุด 5 รายการ (ตัวเดียวกับแท็บประวัติ) + จำนวนครั้งที่มาตามนัด
  //   dynamic import: history.ts import ไฟล์นี้ (loadVisibleMember) — โหลดตอนใช้ ไม่ใช่ตอนโหลดไฟล์
  //   ไทม์ไลน์อ่านไม่ได้ = [] (หน้า 360 ต้องเปิดได้เสมอ · แท็บประวัติจะบอกเองถ้ามีปัญหา)
  const [referralsReferred, referralsConverted, visitsCount, recentHistory] = await Promise.all([
    prisma.referral.count({ where: { tenantId: ctx.tenantId, referrerCustomerId: customer.id, status: { not: "REJECTED" }, NOT: { refereeCustomerId: customer.id } } }),
    prisma.referral.count({ where: { tenantId: ctx.tenantId, referrerCustomerId: customer.id, status: { in: ["CONVERTED", "REWARDED"] } } }),
    prisma.memberActivity.count({ where: { tenantId: ctx.tenantId, customerId: customer.id, module: "booking", type: "VISIT" } }),
    import("./history").then((h) => h.listHistory(ctx, actor, customer.id, { take: 5, staffName })).then((r) => r.items).catch(() => [] as HistoryItem[]),
  ]);

  // ระดับถัดไปบนบันได (ปิดหนี้ M1.4) — อ่านอย่างเดียว (`noCache`) เพื่อไม่ให้การ "เปิดดูโปรไฟล์"
  // ไปเขียนแคชยอด 12 เดือนของสมาชิก · เอนจินระดับล้ม = หน้า 360 ต้องยังเปิดได้ (แค่ไม่มีระดับถัดไป)
  let nextTier: MemberTierBrief | null = null;
  let progressToNext: tiers.TierProgress | null = null;
  try {
    const ev = await tiers.evaluateMember(ctx, customer.id, { noCache: true });
    const row = ev.next ? await prisma.memberTierDef.findFirst({ where: { id: ev.next.id, tenantId: ctx.tenantId } }) : null;
    nextTier = tierBriefOf(row);
    progressToNext = ev.progressToNext;
  } catch {
    nextTier = null; // เอนจินระดับล้ม = หน้าโปรไฟล์ยังต้องเปิดได้ (แค่ไม่บอกว่าระดับถัดไปคืออะไร)
    progressToNext = null;
  }

  /** ข้อความที่คนพิมพ์เอง (ชื่อ · แท็ก) — สมัครด้วยเบอร์อย่างเดียว ชื่อ = เบอร์ */
  const typed = (v: string): string => (own ? v : maskContactText(v));
  const typedOrNull = (v: string | null): string | null => (v === null ? null : typed(v));
  const bag = values[customer.id] ?? {};
  // ตีกลับรอบ 2 ข้อ 2 — resolve ชื่อของทุกฟิลด์ LOOKUP ในเลย์เอาต์นี้ครั้งเดียว (ไม่ query ต่อฟิลด์ตอนวนลูป)
  const lookupNames = await resolveLookupNames(
    ctx,
    layout.sections
      .flatMap((s) => s.fields)
      .filter((f) => f.type === "LOOKUP")
      .map((f) => ({ target: f.options.target, id: typeof bag[f.key] === "string" ? (bag[f.key] as string) : "" })),
    actor.role === "CUSTOMER" ? undefined : actor,
    staffName,
  );
  const sections: Member360Section[] = [];
  for (const s of layout.sections) {
    const base = {
      id: s.id,
      key: s.key,
      label: s.label,
      sensitive: s.sensitive,
      isSystem: s.isSystem,
      sortOrder: s.sortOrder,
      columns: s.columns,
    };
    if (s.sensitive) {
      const decision = await evaluateSensitiveAccess(ctx, actor, { targetType: "SECTION", targetId: s.id, customerId: customer.id });
      if (!own || !decision.allowed) {
        sections.push({ ...base, visible: false, fields: [] });
        continue;
      }
      if (decision.shouldLog) {
        await logAccess(ctx, actor, {
          customerId: customer.id,
          targetType: "SECTION",
          targetId: s.id,
          page: "member.360",
          decision,
        });
      }
    }
    const list: Member360Field[] = [];
    for (const f of s.fields) {
      // ฟิลด์อ่อนไหวเดี่ยว ๆ ในส่วนที่ไม่อ่อนไหว — ตัดสินทีละฟิลด์ (D8 ตั้งได้ทั้งระดับส่วนและฟิลด์)
      if (f.sensitive && !s.sensitive) {
        const ok = await evaluateSensitiveAccess(ctx, actor, { targetType: "FIELD", targetId: f.id, customerId: customer.id });
        // M1.7 — ดูไม่ได้ ≠ ไม่มีฟิลด์: ส่งหัวฟิลด์ไปให้หน้าจอวาดกล่อง "ซ่อน" ได้ (§6.4)
        //   แต่ **ค่าไม่ถูกใส่ลง DTO เลย** (null) เหมือนกติกาของส่วนอ่อนไหวทั้งกล่อง
        if (!own || !ok.allowed) {
          list.push({ id: f.id, key: f.key, label: f.label, type: f.type, hidden: true, value: null, display: "ซ่อน" });
          continue;
        }
        if (ok.shouldLog) {
          await logAccess(ctx, actor, {
            customerId: customer.id,
            targetType: "FIELD",
            targetId: f.id,
            page: "member.360",
            decision: ok,
          });
        }
      }
      const value = bag[f.key] ?? null;
      const display = displayOf(f, value, lookupNames);
      const shown = own ? display : maskContactValue(f, display);
      list.push({ id: f.id, key: f.key, label: f.label, type: f.type, hidden: false, ...(shown === display ? { value, display } : { value: null, display: shown, masked: true as const }) });
    }
    sections.push({ ...base, visible: true, fields: list });
  }

  const attributionOf = (touch: string): MemberAttributionDto | null => {
    const row = attributions.find((a) => a.touch === touch);
    return row
      ? {
          touch: row.touch,
          source: row.source,
          linkId: row.linkId,
          campaignId: row.campaignId,
          staffUserId: row.staffUserId,
          referrerCustomerId: row.referrerCustomerId,
          unitId: row.unitId,
          occurredAt: row.occurredAt,
        }
      : null;
  };

  return {
    profile: {
      id: customer.id,
      memberCode: customer.memberCode ?? "",
      name: typed(customer.name ?? [customer.firstName, customer.lastName].filter(Boolean).join(" ")),
      firstName: typedOrNull(customer.firstName),
      lastName: typedOrNull(customer.lastName),
      nickname: typedOrNull(customer.nickname),
      phone: own ? customer.phone : null,
      phoneMasked: own ? maskPhone(customer.phone) : maskStrangerPhone(customer.phone),
      email: own ? customer.email : null,
      birthDate: customer.birthDate,
      gender: customer.gender,
      status: customer.status,
      tags: tagsOf(customer).map(typed),
      ownerUserId: customer.ownerUserId,
      ownerName: owner ? (staffName ? staffName(owner.name) : (owner.name ?? owner.email ?? null)) : null,
      owner: owner ? { name: staffName ? staffName(owner.name) : (owner.name ?? owner.email ?? "") } : null,
      homeUnitId: customer.homeUnitId,
      homeUnit: homeUnitRow ? { id: homeUnitRow.id, name: homeUnitRow.name } : null,
      partyId: customer.partyId,
      source: customer.source,
      referralCode: customer.referralCode,
      referredById: customer.referredById,
      createdAt: customer.createdAt,
      tier: tierBriefOf(tier),
    },
    sections,
    stats: {
      spent12mSatang: Number(customer.spent12mSatang),
      visits12m: customer.visits12m,
      points: points[customer.id] ?? 0,
      totalSpentSatang: customer.totalSpentSatang,
      visitCount: customer.visitCount,
      lastActivityAt: customer.lastActivityAt,
      vouchers: 0,
      reviewAvg: customer.reviewAvg !== null ? Number(customer.reviewAvg) : null,
    },
    // M1.9 — `next` = ระดับถัดไปตามบันไดของร้าน (เอนจินระดับเป็นคนตอบ · ไม่เขียนอะไรลง DB ที่นี่)
    tier: { current: tierBriefOf(tier), next: nextTier, progressToNext },
    identities: identities.map((i) => ({
      id: i.id,
      channel: i.channel,
      channelLabel: getChannel(i.channel)?.label ?? i.channel,
      ...(own ? { externalId: i.externalId, displayName: i.displayName } : maskIdentity({ externalId: i.externalId, displayName: i.displayName })),
      verified: i.verified,
      linkedBy: i.linkedBy,
      linkedAt: i.linkedAt,
      lastSeenAt: i.lastSeenAt,
    })),
    consents: consents.map((c) => ({
      channel: c.channel,
      channelLabel: getChannel(c.channel)?.label ?? c.channel,
      granted: c.granted,
      source: c.source,
      policyVersion: c.policyVersion,
      grantedAt: c.grantedAt,
      revokedAt: c.revokedAt,
    })),
    attribution: { first: attributionOf("FIRST"), last: attributionOf("LAST") },
    connections,
    counters: { reviewAvg: customer.reviewAvg !== null ? Number(customer.reviewAvg) : null, visits: visitsCount },
    history: recentHistory,
    mergedIntoId: customer.mergedIntoId,
    referrals: { code: customer.referralCode, referred: referralsReferred, converted: referralsConverted },
  };
}

/** ชื่อ+รหัสสมาชิกแบบสั้นที่สุด (ไม่มีข้อมูลติดต่อเลย) — ผลของ `memberRefs` */
export type MemberRef = { id: string; memberCode: string; name: string };

/**
 * M2.6 — "id นี้เป็นสมาชิกของระบบนี้จริงไหม และชื่ออะไร" (คืนเฉพาะคนที่มีจริงในระบบนี้)
 *
 * 🔴 ทำไมไม่ใช้ `briefFor`: ตัวนั้นต้องมี `actor` และกรองตามขอบเขตสาขา — เหมาะกับ "แผงข้างที่คนเปิดดู"
 *    แต่ผู้ถือของมีมูลค่า (บัตรกำนัล/voucher) ต้องรู้ชื่อเจ้าของบัตรเพื่อพิมพ์ลงตาราง/บัตร แม้ในงาน
 *    เบื้องหลังที่ไม่มีคนกด (cron หมดอายุ · consumer) ⇒ แยกทางเข้าที่ **ไม่คืนข้อมูลติดต่อ**
 *    (ไม่มีเบอร์/อีเมล/ระดับ/แต้ม) จึงไม่มีอะไรอ่อนไหวให้รั่วแม้ผู้เรียกไม่ได้ตรวจสิทธิ์
 * 🔴 id ที่ไม่ใช่สมาชิกของระบบนี้ = **ไม่อยู่ในผลลัพธ์** (ผู้เรียกใช้ความยาวที่หายไปเป็นด่านตรวจได้)
 */
export async function memberRefs(ctx: MemberCtx, customerIds: string[]): Promise<MemberRef[]> {
  const ids = [...new Set((customerIds ?? []).filter((x) => typeof x === "string" && x))];
  if (ids.length === 0) return [];
  const rows = await prisma.customer.findMany({
    where: { id: { in: ids }, tenantId: ctx.tenantId, memberSystemId: ctx.systemId },
    select: { id: true, memberCode: true, name: true, firstName: true, lastName: true },
  });
  return rows.map((r) => ({
    id: r.id,
    memberCode: r.memberCode ?? "",
    name: r.name ?? ([r.firstName, r.lastName].filter(Boolean).join(" ") || r.memberCode || ""),
  }));
}

/**
 * การ์ดย่อของสมาชิกหลายคน (กรองตามขอบเขตสาขาของ actor) — facade ให้แผงข้างของโมดูลอื่น
 * `ownBranches` = ไม่ถามสวิตช์ "เห็นทุกสาขา" (สาขาตน + เคยใช้บริการ — แผงสมาชิกในแชท)
 * `editable` = ผู้เรียกกำลังจะเขียน/ผูกของให้คนนี้ ⇒ ด่านแก้ไขได้ (สังกัดสาขาตนเท่านั้น · รอบ 16)
 */
export async function briefFor(ctx: MemberCtx, actor: MemberActor, customerIds: string[], opts: { ownBranches?: boolean; editable?: boolean } = {}): Promise<MemberBrief[]> {
  const ids = [...new Set((customerIds ?? []).filter((x) => typeof x === "string" && x))];
  if (ids.length === 0) return [];
  // CRM C5.5-fix14 r3 (รีวิว RV14-1) ▸ ด่านซ้อน: อ่านโมดูลสมาชิกไม่ได้ = ไม่เห็นใครเลย (เดิมตรวจแค่ขอบเขตสาขา ⇒ ผู้เรียกจากโมดูลอื่น
  //   ที่ส่ง actor ไม่มีคีย์สมาชิก (การ์ดสมาชิกใน 360 ของ CRM) ได้ชื่อ/รหัส/เบอร์ปิดบัง) · ผู้เรียกในโมดูลสมาชิกผ่านด่านคีย์สมาชิกมาก่อนแล้ว ◂
  if (!canReadMember(actor)) return [];
  const rows = await prisma.customer.findMany({
    where: { id: { in: ids }, tenantId: ctx.tenantId, memberSystemId: ctx.systemId },
  });
  const visible: CustomerRow[] = [];
  const strangers = new Set<string>();
  for (const row of rows) {
    try {
      if (opts.editable) assertEditable(actor, row);
      else if (opts.ownBranches) await assertTaggable(ctx, actor, row);
      else if (!(await assertVisible(ctx, actor, row)).own) strangers.add(row.id);
      visible.push(row);
    } catch {
      // มองไม่เห็น = ไม่อยู่ในผลลัพธ์ (เงียบ — ไม่บอกว่ามีคนนี้อยู่จริง §6.4)
    }
  }
  const phoneOf = new Map(visible.map((r) => [r.id, r.phone]));
  return (await briefsOf(ctx, visible)).map((b) => (strangers.has(b.id) ? { ...b, name: maskContactText(b.name), phoneMasked: maskStrangerPhone(phoneOf.get(b.id)) } : b));
}

// ───────────────────────── ตัวตนหลายช่องทาง (D18) ─────────────────────────

function assertChannel(channel: string): string {
  const key = String(channel ?? "").trim().toUpperCase();
  if (!isChannelKey(key)) {
    throw new MemberInputError(`ช่องทาง "${channel}" ยังไม่มีในทะเบียนช่องทางของระบบ — เพิ่มที่ทะเบียนกลางก่อนจึงผูกได้`);
  }
  return key;
}

/** สมาชิกที่ชื่อคล้ายกับชื่อที่แสดงในช่องทางนั้น (ไว้ให้คนเลือกเองเมื่อระบบไม่กล้าเดา) · `viewer` ที่ถูกจำกัดสาขา = เฉพาะคนในสาขาตน (รายชื่อนี้มีไว้ผูก ไม่ใช่แค่ดู ⇒ ไม่ถามสวิตช์ "เห็นทุกสาขา") */
async function nameCandidates(ctx: MemberCtx, displayName: string | null | undefined, viewer?: MemberActor): Promise<MemberBrief[]> {
  const q = (displayName ?? "").trim();
  if (q.length < 2) return [];
  const own = viewer ? actorScopeWhere(viewer) : null;
  const rows = await prisma.customer.findMany({
    where: {
      tenantId: ctx.tenantId,
      memberSystemId: ctx.systemId,
      status: { not: "MERGED" },
      ...(own ? { AND: [own] } : {}),
      OR: [
        { name: { contains: q, mode: "insensitive" } },
        { firstName: { contains: q, mode: "insensitive" } },
        { nickname: { contains: q, mode: "insensitive" } },
      ],
    },
    orderBy: { createdAt: "asc" },
    take: 5,
  });
  return briefsOf(ctx, rows);
}

/**
 * ผูก "id ของช่องทางภายนอก" เข้ากับสมาชิก (D18 · §11.1)
 *
 * กติกาจับคู่ **ตายตัว** (ห้ามสลับลำดับ): เบอร์ → อีเมล → id ช่องทางที่เคยผูก → ไม่ตรง = คืนรายชื่อให้เลือกเอง
 * ชนกัน (id นี้เป็นของคนหนึ่ง แต่เบอร์/อีเมลชี้อีกคน) → CONFLICT + บันทึกคู่ "อาจเป็นคนเดียวกัน"
 * ทางเข้าของระบบ (แชท/อีคอมเมิร์ซ/LIFF) ไม่มี actor — ด่านสิทธิ์อยู่ที่ผู้เรียก
 * native M5a รอบแก้ที่หก ▸ `viewer` = คนที่สั่ง (`members.resolve`): ถูกจำกัดสาขาแล้วเบอร์/อีเมล **หรือ** id ช่องทางเป็นของคนสาขาอื่น = "ไม่ตรงกับใคร" และไม่ผูกอะไร
 *   (ผูกช่องทาง = แก้ไขสมาชิก ⇒ ไม่ถามสวิตช์) · ลำดับจับคู่ไม่เปลี่ยน: เบอร์เป็นของคนสาขาอื่น = ไม่เลื่อนไปลองอีเมล/id ช่องทาง ◂
 * รอบ 16: ผูกได้ = ล็อกอินเป็นลูกค้าคนนั้นได้ ⇒ `viewer` ผูกได้เฉพาะคนที่**สังกัด**สาขาตน · แค่เคยแวะ = ตอบว่าเป็นใคร (ไม่มี `identityId`) แต่ไม่เขียนอะไร
 * `onlyId` = ผู้เรียกรู้แล้วว่าจะผูกให้ใคร: เบอร์/อีเมลชี้คนอื่น = โยนก่อนเขียน · คนนั้นถูกรวมไปแล้ว = "ไม่พบ" · id ช่องทาง/ห้องเป็นของคนที่ `viewer` มองไม่เห็น = "ไม่พบ" (ไม่บอกว่ามีคนผูกอยู่)
 */
export async function linkIdentity(ctx: MemberCtx, input: LinkIdentityInput, viewer?: MemberActor, onlyId?: string): Promise<LinkIdentityResult> {
  const channel = assertChannel(input.channel);
  const externalId = String(input.externalId ?? "").trim();
  if (!externalId) throw new MemberInputError("ไม่มีรหัสผู้ใช้ของช่องทางนี้ส่งมา จึงผูกกับสมาชิกไม่ได้");
  const phone = normPhone(input.phone);
  const email = normEmail(input.email);
  const displayName = trimOrNull(input.displayName);

  const existing = await prisma.memberChannelIdentity.findFirst({
    where: { tenantId: ctx.tenantId, channel, externalId },
  });

  const byPhone = phone ? await findExisting(ctx, { phone }) : null;
  const byEmail = !byPhone && email ? await findExisting(ctx, { email }) : null;
  let matched = byPhone ?? byEmail;
  if (onlyId && matched?.id !== onlyId) {
    if (matched) throw new MemberInputError("เบอร์หรืออีเมลของสมาชิกคนนี้ตรงกับสมาชิกอีกคนในระบบ — รวมคนซ้ำให้เรียบร้อยก่อนแล้วค่อยผูกช่องทาง");
    matched = await prisma.customer.findFirst({ where: { id: onlyId, tenantId: ctx.tenantId, memberSystemId: ctx.systemId, status: { not: "MERGED" } } }); // อีเมลเก่าที่เก็บเป็นตัวพิมพ์ใหญ่ค้นไม่เจอ
    if (!matched) throw new MemberNotFoundError();
  }
  const matchedBy: LinkIdentityResult["matchedBy"] = byPhone ? "PHONE" : matched ? "EMAIL" : existing ? "CHANNEL_ID" : null;

  let mayLink = true;
  if (viewer && isUnitScoped(viewer)) {
    // ตรวจทั้งคนที่เบอร์/อีเมลชี้ และเจ้าของ id ช่องทางเดิม ก่อนกติกาชนกันข้างล่าง (ซึ่งบอกว่ามีคนผูกอยู่และเขียนคู่ซ้ำ)
    const holder = existing && existing.customerId !== matched?.id ? await prisma.customer.findFirst({ where: { id: existing.customerId, tenantId: ctx.tenantId }, select: { id: true, homeUnitId: true } }) : null;
    for (const hit of [matched, holder]) {
      if (hit && onlyId && !(await inOwnBranches(ctx, viewer, hit))) throw new MemberNotFoundError();
      if (hit && !(await inOwnBranches(ctx, viewer, hit))) return { customerId: null, matchedBy: null, candidates: await nameCandidates(ctx, displayName, viewer) };
      if (hit && !coversUnit(viewer, hit.homeUnitId)) mayLink = false;
    }
    // ห้องแชทที่แนบมา (หรือบัญชีแชทของห้องนั้น) เป็นของลูกค้าสาขาอื่นอยู่ = ไม่ย้ายห้อง — ด่านเดียวกับแผงแชท
    const roomId = trimOrNull(input.contactId);
    const room = roomId ? await prisma.chatContact.findFirst({ where: { id: roomId, tenantId: ctx.tenantId }, select: { channel: true, externalUserId: true, customerId: true } }) : null;
    if (room && !(await mayTakeRoom(ctx, viewer, room))) mayLink = false;
  }

  // ชนกัน: id ช่องทางนี้เป็นของอีกคน — ระบบไม่เดา ให้คนตัดสิน (พร้อมคู่ "อาจเป็นคนเดียวกัน")
  if (existing && matched && matched.id !== existing.customerId) {
    const other = await prisma.customer.findFirst({ where: { id: existing.customerId, tenantId: ctx.tenantId } });
    if (mayLink && other?.partyId && matched.partyId) {
      await party.recordMergeCandidatePair(ctx.tenantId, other.partyId, matched.partyId, byPhone ? "PHONE" : "NAME_SIMILAR");
    }
    throw new MemberConflictError(
      `รหัส ${getChannel(channel)?.label ?? channel} นี้ผูกกับสมาชิกคนหนึ่งอยู่แล้ว แต่${byPhone ? "เบอร์" : "อีเมล"}ที่ส่งมาตรงกับสมาชิกอีกคน — ` +
        "ตรวจก่อนว่าเป็นคนเดียวกันหรือไม่ แล้วค่อยรวมคนซ้ำ",
    );
  }

  const customerId = matched?.id ?? existing?.customerId ?? null;
  if (!customerId) {
    return { customerId: null, matchedBy: null, candidates: await nameCandidates(ctx, displayName, viewer) };
  }
  if (!mayLink) return { customerId, matchedBy, candidates: [] };

  const now = new Date();
  const identityId = await retryTxConflict(() => prisma.$transaction(async (tx) => {
    // ก่อนแถวช่องทางและห้องแชท — ลำดับเดียวกับการลบข้อมูล/การรวม · ถูกลบข้อมูลหลังจับคู่ได้ = ไม่ผูก
    const live = await lockCustomer(tx, customerId, () => false);
    if (live && isErased(live)) throw erasedNoLink();
    let rowId: string;
    if (existing) {
      const updated = await tx.memberChannelIdentity.update({
        where: { id: existing.id },
        data: {
          displayName: displayName ?? existing.displayName,
          contactId: trimOrNull(input.contactId) ?? existing.contactId,
          verified: input.verified ?? existing.verified,
          lastSeenAt: now,
        },
      });
      rowId = updated.id;
    } else {
      const created = await tx.memberChannelIdentity.create({
        data: {
          tenantId: ctx.tenantId,
          customerId,
          channel,
          externalId,
          displayName,
          contactId: trimOrNull(input.contactId),
          verified: input.verified ?? false,
          linkedBy: matchedBy ?? "MANUAL",
          linkedAt: now,
          lastSeenAt: now,
        },
      });
      rowId = created.id;
    }

    // ห้องแชทที่ส่ง contactId มาด้วย → เขียนกลับให้กล่องแชทรู้ว่าห้องนี้คือสมาชิกคนไหน (§9.3)
    const contactId = trimOrNull(input.contactId);
    if (contactId) {
      await tx.chatContact.updateMany({
        where: { id: contactId, tenantId: ctx.tenantId },
        data: {
          customerId,
          partyId: live?.partyId ?? null,
          linkedBy: matchedBy ?? "MANUAL",
          linkedAt: now,
        },
      });
    }

    await emitOutbox(tx, {
      tenantId: ctx.tenantId,
      type: "member.identity.linked",
      idempotencyKey: `member.identity.linked#${rowId}#${now.getTime()}`,
      payload: { customerId, channel, externalId, method: matchedBy, identityId: rowId },
      systemId: ctx.systemId,
    });
    return rowId;
  }, { timeout: 30_000, maxWait: 15_000 }));

  return { customerId, matchedBy, identityId, candidates: [] };
}

/** ช่องทางที่ผูกกับสมาชิกคนนี้ (การ์ด "ช่องทางที่ผูก" ของหน้า 360) */
export async function listIdentities(ctx: MemberCtx, customerId: string): Promise<MemberIdentityDto[]> {
  const rows = await prisma.memberChannelIdentity.findMany({
    where: { tenantId: ctx.tenantId, customerId },
    orderBy: { linkedAt: "asc" },
  });
  return rows.map((i) => ({
    id: i.id,
    channel: i.channel,
    channelLabel: getChannel(i.channel)?.label ?? i.channel,
    externalId: i.externalId,
    displayName: i.displayName,
    verified: i.verified,
    linkedBy: i.linkedBy,
    linkedAt: i.linkedAt,
    lastSeenAt: i.lastSeenAt,
  }));
}

/** ถอดการผูกช่องทาง — ผู้จัดการขึ้นไปเท่านั้น (§11.1: ถอดผิดคน = ประวัติแชทของลูกค้าหลุดไปคนอื่น) */
export async function unlinkIdentity(ctx: MemberCtx, actor: MemberActor, identityId: string): Promise<{ ok: true }> {
  if (actor.role !== "OWNER" && actor.role !== "MANAGER") {
    throw new MemberForbiddenError("ถอดการผูกช่องทางได้เฉพาะผู้จัดการขึ้นไป — แจ้งผู้จัดการสาขาให้ช่วยดำเนินการ");
  }
  const row = await prisma.memberChannelIdentity.findFirst({ where: { id: identityId, tenantId: ctx.tenantId } });
  // รอบ 16: เจ้าของแถวต้องอยู่ในระบบสมาชิกนี้และสังกัดสาขาที่คนนี้ดูแล — ไม่ใช่ = เหมือนไม่มีแถวนี้
  const holder = row && (await prisma.customer.findFirst({ where: { id: row.customerId, tenantId: ctx.tenantId, memberSystemId: ctx.systemId }, select: { homeUnitId: true } }));
  if (!row || !holder || !coversUnit(actor, holder.homeUnitId)) throw new MemberNotFoundError("ไม่พบการผูกช่องทางนี้ (อาจถูกถอดไปแล้ว)");
  await prisma.memberChannelIdentity.delete({ where: { id: row.id } });
  await writeAudit({
    tenantId: ctx.tenantId,
    actorId: ctx.actorUserId,
    action: "member.identity.unlinked",
    targetType: "Customer",
    targetId: row.customerId,
    before: { channel: row.channel },
  });
  return { ok: true };
}

// ───────────────────────── คนซ้ำ / รวมคน ─────────────────────────

/** เพดานการสแกนต่อร้าน — เทียบชื่อทุกคู่ของผู้ติดต่อทั้งร้าน (ทางหน้าเว็บไม่นับ เหมือนเดิม) */
const DUP_SCAN_RATE = { limit: 2, windowMs: 5 * 60_000 } as const;

/**
 * สแกนผู้ติดต่อทั้งร้านแล้วบันทึกคู่ที่ยังไม่เคยเจอ → id ของแถวใหม่ · แถวเดิม (รวมที่ตัดสินแล้ว) ไม่ถูกแตะ
 * แทรกแบบข้ามคีย์ซ้ำ ⇒ สแกนพร้อมกันหลายคำขอไม่ชน (`party.recordMergeCandidates` อ่านก่อนเขียนทีละแถว จึงชนได้)
 */
async function recordDuplicatePairs(tenantId: string): Promise<Set<string>> {
  const pairs = await party.findDuplicateCandidates(tenantId);
  const made = new Set<string>();
  for (let i = 0; i < pairs.length; i += 1000) {
    const rows = await prisma.partyMergeCandidate.createManyAndReturn({
      data: pairs.slice(i, i + 1000).map((p) => ({ tenantId, ...p })),
      skipDuplicates: true,
      select: { id: true },
    });
    for (const r of rows) made.add(r.id);
  }
  return made;
}

/** ทางของหน้าเว็บ "ตัวซ้ำ": สแกนก่อนแล้วคืนรายการสด — **เขียนฐาน** ⇒ คำสั่งอ่านของ API/เครื่องมือห้ามใช้ ให้ใช้ `listDuplicates` */
export async function findDuplicates(ctx: MemberCtx, actor: MemberActor, opts: { status?: string } = {}): Promise<DuplicatePairDto[]> {
  requirePerm(actor, "member.customer.merge", "รวมสมาชิกที่ซ้ำกัน");
  await recordDuplicatePairs(ctx.tenantId);
  return listDuplicates(ctx, actor, opts);
}

/** สแกนหาคู่ซ้ำใหม่ (คำสั่งเขียน · จำกัดความถี่ต่อร้าน) — ตัวเลขนับเฉพาะคู่ที่ผู้เรียกมองเห็นใน `listDuplicates` */
export async function scanDuplicates(ctx: MemberCtx, actor: MemberActor): Promise<{ newPairs: number; openPairs: number }> {
  requirePerm(actor, "member.customer.merge", "สแกนหาสมาชิกที่ซ้ำกัน");
  const rl = await checkRateLimitDb(`member:dup-scan:${ctx.tenantId}`, DUP_SCAN_RATE);
  if (!rl.ok) {
    const min = Math.max(1, Math.ceil((rl.retryAfterSec ?? 60) / 60));
    throw new MemberRateLimitError(`ร้านนี้เพิ่งสแกนหาสมาชิกซ้ำไป — ดูรายการที่มีอยู่ได้เลย หรือรออีกประมาณ ${min} นาทีแล้วสแกนใหม่`);
  }
  const made = await recordDuplicatePairs(ctx.tenantId);
  const open = await listDuplicates(ctx, actor);
  return { newPairs: open.filter((p) => made.has(p.id)).length, openPairs: open.length };
}

/**
 * คู่สมาชิกที่ระบบสงสัยว่าเป็นคนเดียวกัน — 🔴 **อ่านแถวที่บันทึกไว้แล้วเท่านั้น ไม่สแกน ไม่เขียน**
 * `pairId` = เจาะจงคู่เดียว (ไม่ติดเพดาน 200 แถวล่าสุดของร้าน)
 */
export async function listDuplicates(
  ctx: MemberCtx,
  actor: MemberActor,
  opts: { status?: string; pairId?: string } = {},
): Promise<DuplicatePairDto[]> {
  requirePerm(actor, "member.customer.merge", "รวมสมาชิกที่ซ้ำกัน");
  const status = (opts.status ?? "OPEN").toUpperCase();
  const rows = await prisma.partyMergeCandidate.findMany({
    where: { tenantId: ctx.tenantId, status: status as "OPEN", ...(opts.pairId ? { id: opts.pairId } : {}) },
    orderBy: { createdAt: "desc" },
    take: 200,
  });
  if (rows.length === 0) return [];

  const partyIds = [...new Set(rows.flatMap((r) => [r.partyAId, r.partyBId]))];
  const customers = await prisma.customer.findMany({
    where: { tenantId: ctx.tenantId, memberSystemId: ctx.systemId, partyId: { in: partyIds }, mergedIntoId: null }, // เคยถูกรวมแล้ว = รวมอีกไม่ได้
  });
  const byParty = new Map<string, CustomerRow>();
  for (const c of customers) if (c.partyId && !byParty.has(c.partyId)) byParty.set(c.partyId, c);

  const visible: CustomerRow[] = [];
  for (const c of customers) {
    try {
      assertEditable(actor, c); // เฉพาะคู่ที่คนนี้กดรวมได้จริง
      visible.push(c);
    } catch {
      // นอกขอบเขตสาขา — ไม่โผล่ในรายการคนซ้ำ
    }
  }
  const visibleIds = new Set(visible.map((c) => c.id));
  const briefs = new Map((await briefsOf(ctx, visible)).map((b) => [b.id, b]));

  const out: DuplicatePairDto[] = [];
  for (const row of rows) {
    const a = byParty.get(row.partyAId);
    const b = byParty.get(row.partyBId);
    if (!a || !b || !visibleIds.has(a.id) || !visibleIds.has(b.id)) continue;
    if (a.status === "MERGED" || b.status === "MERGED") continue;
    out.push({
      id: row.id,
      a: briefs.get(a.id) as MemberBrief,
      b: briefs.get(b.id) as MemberBrief,
      reason: row.reason,
      score: Number(party.nameSimilarity(a.name ?? "", b.name ?? "").toFixed(3)),
    });
  }
  return out;
}

/** "ไม่ใช่คนเดียวกัน" — คู่นี้จะไม่ขึ้นในรายการอีก (ยังค้นย้อนหลังได้ด้วย status DISMISSED) */
export async function dismissDuplicate(ctx: MemberCtx, actor: MemberActor, pairId: string): Promise<{ ok: true }> {
  requirePerm(actor, "member.customer.merge", "จัดการรายการสมาชิกซ้ำ");
  const res = await prisma.partyMergeCandidate.updateMany({
    where: { id: pairId, tenantId: ctx.tenantId, status: "OPEN" },
    data: { status: "DISMISSED" },
  });
  if (res.count === 0) throw new MemberNotFoundError("ไม่พบคู่สมาชิกซ้ำรายการนี้ (อาจถูกจัดการไปแล้ว)");
  return { ok: true };
}

/**
 * hook ตอนรวมคน — โมดูลที่ถือ "ของมีมูลค่า" ของสมาชิก (voucher/สแตมป์/บัตรกำนัล ที่จะมาใน M2.x)
 * ลงทะเบียนย้ายของตัวเองที่นี่ แล้วโค้ดรวมคนไม่ต้องรู้จักโมดูลเหล่านั้นเลย
 * 🔴 ทุกตัวรันใน transaction เดียวกับการรวม (พังตัวใดตัวหนึ่ง = ไม่รวมเลย ไม่ใช่รวมครึ่ง ๆ)
 */
export type MergeHook = (input: { ctx: MemberCtx; keepId: string; mergeId: string; tx: Tx }) => Promise<void>;
const mergeHooks: MergeHook[] = [];

/** ลงทะเบียน hook ตอนรวมคน (เรียกตอนบูตของ composition root — idempotent ต่อฟังก์ชันเดียวกัน) */
export function onMerge(hook: MergeHook): void {
  if (!mergeHooks.includes(hook)) mergeHooks.push(hook);
}

/** คอลัมน์ของสมาชิกที่ "เติมช่องว่างของคนที่เก็บไว้ ด้วยค่าของคนที่ถูกรวม" ได้ (§11.1) */
const FILL_COLUMNS = [
  "email", "phone", "firstName", "lastName", "nickname", "titleTh", "birthDate", "gender",
  "nationality", "avatarFileId", "lineUserId", "phone2", "facebook", "note", "homeUnitId",
  "ownerUserId", "preferredChannel",
] as const;

/** คอลัมน์ที่ถ้าย้ายไปคนที่เก็บไว้ ต้อง **ล้างของเดิม** ด้วย (มี unique/ใช้จับคู่ตัวตน) */
const EXCLUSIVE_COLUMNS = new Set<string>(["phone", "email"]);

/** รหัสที่เคยถูกรวมแล้ว (แม้ถูกเปิดกลับเป็นใช้งาน) รวมอีกไม่ได้ทั้งสองฝั่ง — ไม่งั้นสายการรวมวนกันเอง */
function assertNeverMerged(...rows: { mergedIntoId: string | null }[]): void {
  if (rows.some((r) => r.mergedIntoId)) {
    throw new MemberConflictError("สมาชิกคู่นี้มีคนที่เคยถูกรวมเข้ากับสมาชิกอื่นไปแล้ว จึงรวมอีกไม่ได้ — เปิดโปรไฟล์ของคนที่เก็บไว้ครั้งนั้นแทน");
  }
}

/** คนที่เก็บไว้ต้องไม่ใช่คนที่ลบข้อมูลส่วนบุคคลไปแล้ว — รวมเข้าไป = เบอร์/อีเมล/ความยินยอมของอีกคนกลับไปอยู่บนรหัสที่ลูกค้าขอลบ */
function assertKeepNotErased(keep: Pick<CustomerRow, "name" | "status">): void {
  if (isErased(keep)) {
    throw new MemberConflictError("สมาชิกที่เลือกให้เก็บไว้ถูกลบข้อมูลส่วนบุคคลไปแล้ว จึงรวมคนอื่นเข้ามาไม่ได้ — เลือกอีกคนเป็นคนที่เก็บไว้แทน");
  }
}

/** ล็อกไขว้ = ทำใหม่ทั้งก้อนรวมการอ่านยอดแต้มก่อนธุรกรรม (รอบที่ล้มย้อนครบแล้ว) */
const doMerge = (...args: Parameters<typeof mergeOnce>): ReturnType<typeof mergeOnce> => retryTxConflict(() => mergeOnce(...args));

async function mergeOnce(
  ctx: MemberCtx,
  actor: MemberActor,
  input: { keepId: string; mergeId: string; fieldChoices?: Record<string, "A" | "B"> },
): Promise<{ keptId: string }> {
  const keep = await loadCustomer(ctx, input.keepId);
  const merge = await loadCustomer(ctx, input.mergeId);
  if (keep.id === merge.id) throw new MemberInputError("เลือกสมาชิกคนเดียวกันทั้งสองฝั่ง — เลือกอีกคนที่จะรวมเข้ามา");
  if (merge.status === "MERGED" || keep.status === "MERGED") {
    throw new MemberInputError("สมาชิกคู่นี้ถูกรวมไปแล้ว — เปิดโปรไฟล์ของคนที่เก็บไว้เพื่อดูข้อมูลรวม");
  }
  assertEditable(actor, keep); // ก่อนด่านประวัติการรวม/การลบข้อมูล — สมาชิกนอกสาขา = "ไม่พบ" ไม่ใช่บอกว่าเคยถูกรวม/ลบ
  assertEditable(actor, merge);
  assertNeverMerged(keep, merge);
  assertKeepNotErased(keep);

  const pointSystemId = await pointSystemOf(ctx);
  let mergeBalance = 0;

  /** ช่องทางที่สองคนตอบไม่ตรงกัน — ลงประวัติ/สมุดตรวจว่าผลมาจากการรวม: ถอนจริงชนะ (`from` = คนที่ถอน) */
  const refused: { channel: string; from: string; source: string; revokedAt: string }[] = [];
  /** ทั้งสองคนถอนจริง: แถวเก็บของคนที่เก็บไว้ — หลักฐานของอีกคน (แถวที่กำลังถูกลบ) ลงประวัติไว้ */
  const alsoRefused: { channel: string; from: string; source: string; revokedAt: string; byUserId: string | null }[] = [];
  /** … หรือความยินยอมชนะ เพราะอีกฝั่งแค่ไม่ได้ติ๊กตอนสมัคร (`from` = คนที่ยินยอม) */
  const agreed: { channel: string; from: string; source: string; grantedAt: string | null }[] = [];

  // `await import` ด้วยเหตุผลเดียวกับ `mergeProgress` ข้างล่าง (วงกลมตอนโหลดโมดูล)
  const { lockStampsForMerge } = await import("@/lib/modules/stamp");
  await prisma.$transaction(
    async (tx) => {
      // ของจากบิลที่คิวกำลังให้อยู่ต้องลงให้เสร็จก่อน แล้วค่อยอ่านยอดที่จะโอน (อ่านก่อนล็อก = แต้มที่เพิ่งได้ค้างในบัญชีที่ถูกรวม)
      await lockMembersForMerge(tx, ctx.tenantId, [keep.id, merge.id]);
      if (pointSystemId) {
        mergeBalance = (await tx.pointBalance.findUnique({ where: { systemId_customerId: { systemId: pointSystemId, customerId: merge.id } }, select: { balance: true } }))?.balance ?? 0;
      }
      await lockStampsForMerge(ctx, { keepId: keep.id, mergeId: merge.id }, tx); // 🔴 ก่อนแตะแถวสมาชิก/แต้ม — ลำดับล็อกเดียวกับการประทับ (stamp/service.ts `lockHolder`)
      await holdConsents(tx, ctx.tenantId, [keep.id, merge.id]); // ก่อนอ่านความยินยอม — การถอนที่กำลังบันทึกอยู่ต้องจบก่อน ไม่ถูกทับด้วยค่าที่อ่านไว้
      const live = new Map((await tx.customer.findMany({ where: { id: { in: [keep.id, merge.id] } }, select: { id: true, name: true, status: true, mergedIntoId: true } })).map((c) => [c.id, c]));
      if (goneWhileWaiting(keep, live.get(keep.id) ?? null) || goneWhileWaiting(merge, live.get(merge.id) ?? null)) {
        throw new MemberConflictError("สมาชิกคู่นี้มีคนเพิ่งถูกรวมหรือปิดไปเมื่อครู่ ระบบจึงยังไม่รวม — เปิดหน้าสมาชิกใหม่แล้วตรวจอีกครั้ง");
      }
      assertNeverMerged(...live.values()); // ถูกรวมแล้วเปิดกลับระหว่างรอ

      // (1) ค่าฟิลด์ที่คนเลือกให้ใช้ของฝั่ง B
      const chosen = Object.entries(input.fieldChoices ?? {}).filter(([, side]) => side === "B").map(([key]) => key);
      if (chosen.length > 0) {
        const both = await fields.getFieldValues(ctx, [keep.id, merge.id], tx);
        const patch: Record<string, unknown> = {};
        for (const key of chosen) {
          const value = both[merge.id]?.[key];
          if (value !== undefined && value !== null) patch[key] = value;
        }
        if (Object.keys(patch).length > 0) {
          await fields.setFieldValues(ctx, keep.id, patch, { via: "STAFF", byUserId: ctx.actorUserId }, tx);
        }
      }

      // (2) เติมช่องว่างของคนที่เก็บไว้ด้วยข้อมูลของคนที่ถูกรวม
      const fresh = await tx.customer.findFirst({ where: { id: keep.id } });
      const keepRow = (fresh ?? keep) as unknown as Record<string, unknown>;
      const mergeRow = merge as unknown as Record<string, unknown>;
      const fill: Record<string, unknown> = {};
      const clear: Record<string, unknown> = {};
      for (const col of FILL_COLUMNS) {
        if (keepRow[col] === null || keepRow[col] === undefined || keepRow[col] === "") {
          const value = mergeRow[col];
          if (value !== null && value !== undefined && value !== "") {
            fill[col] = value;
            if (EXCLUSIVE_COLUMNS.has(col)) clear[col] = null;
          }
        }
      }
      // ล้างค่าที่ย้ายออกจากฝั่ง B **ก่อน** เขียนฝั่ง A (คอลัมน์เบอร์มี unique ต่อระบบสมาชิก)
      if (Object.keys(clear).length > 0) {
        await tx.customer.update({ where: { id: merge.id }, data: clear as Prisma.CustomerUpdateInput });
      }
      if (Object.keys(fill).length > 0) {
        await tx.customer.update({ where: { id: keep.id }, data: fill as Prisma.CustomerUpdateInput });
      }

      // (3) ค่าฟิลด์กำหนดเองที่ฝั่ง A ยังว่าง → ย้ายแถวมาเลย (ไม่ทับของเดิม)
      const mergeValues = await tx.memberFieldValue.findMany({ where: { tenantId: ctx.tenantId, customerId: merge.id } });
      for (const row of mergeValues) {
        const taken = await tx.memberFieldValue.count({ where: { customerId: keep.id, fieldId: row.fieldId } });
        if (taken === 0) await tx.memberFieldValue.update({ where: { id: row.id }, data: { customerId: keep.id } });
      }

      // (4) แต้ม: โอนยอดคงเหลือทั้งก้อนเป็นรายการที่มีเหตุผลว่า "MERGE" ทั้งสองฝั่ง (ตรวจสอบย้อนหลังได้)
      if (pointSystemId && mergeBalance > 0) {
        await point.credit(
          {
            tenantId: ctx.tenantId,
            systemId: pointSystemId,
            customerId: keep.id,
            points: mergeBalance,
            reason: `MERGE รับโอนแต้มจากสมาชิกที่ถูกรวม (${merge.memberCode ?? merge.id})`,
            refType: "MEMBER_MERGE",
            refId: `${keep.id}:${merge.id}`,
            idempotencyKey: `member-merge-in-${keep.id}-${merge.id}`,
          },
          tx,
        );
        await point.adjust(
          {
            tenantId: ctx.tenantId,
            systemId: pointSystemId,
            customerId: merge.id,
            delta: -mergeBalance,
            reason: `MERGE โอนแต้มไปสมาชิกที่เก็บไว้ (${keep.memberCode ?? keep.id})`,
            idempotencyKey: `member-merge-out-${keep.id}-${merge.id}`,
          },
          { system: "รวมสมาชิก (ตรวจสิทธิ์ที่ mergeMembers แล้ว)" },
          tx,
        );
      }

      // (5) ตัวตนช่องทาง · ยินยอม · ที่อยู่ · ไทม์ไลน์
      await tx.memberChannelIdentity.updateMany({
        where: { tenantId: ctx.tenantId, customerId: merge.id },
        data: { customerId: keep.id, linkedBy: "MERGE" },
      });
      const mergeConsents = await tx.memberConsent.findMany({ where: { tenantId: ctx.tenantId, customerId: merge.id } });
      const [keepUnticked, mergeUnticked] = [await signupUntickedOf(tx, ctx, keep.id), await signupUntickedOf(tx, ctx, merge.id)];
      const [keepRefused, mergeRefused] = [await crmRefusedOf(tx, ctx, keep.id), await crmRefusedOf(tx, ctx, merge.id)];
      // ที่มา STAFF ไม่มีชื่อผู้ทำ (เหมือนที่ CRM ถอนให้เอง · ไม่มีค่า CRM ในทะเบียนที่มา) — คงที่มาของฟอร์มสมัครไว้ = อ่านเหมือนลูกค้ากดถอนเอง
      const crmStamp = () => ({ revokedAt: new Date(), source: "STAFF" as const, byUserId: null });
      const crmOff = (channel: string) => keepRefused(channel) || mergeRefused(channel);
      const keepBefore = new Map((await tx.memberConsent.findMany({ where: { tenantId: ctx.tenantId, customerId: keep.id }, select: { channel: true, granted: true } })).map((r) => [r.channel, r.granted]));
      const changed = (row: { id: string }, c: { channel: string; granted: boolean; source: string; policyVersion: number | null }) =>
        emitOutbox(tx, {
          tenantId: ctx.tenantId,
          type: "member.consent.changed",
          idempotencyKey: `member.consent.changed#${row.id}#merge#${merge.id}`,
          payload: { customerId: keep.id, channel: c.channel, granted: c.granted, source: c.source, policyVersion: c.policyVersion },
          systemId: ctx.systemId,
          unitId: keep.homeUnitId,
        });
      for (const c of mergeConsents) {
        const own = await tx.memberConsent.findFirst({ where: { customerId: keep.id, channel: c.channel } });
        if (own) {
          // มติเจ้าของ 31 ธ.ค.: ฝั่งใด **ถอนจริง** = ไม่ยินยอม · ไม่งั้นฝั่งใดยินยอม = ยินยอม · ไม่ติ๊กตอนสมัคร/ไม่เคยมีแถว ไม่นับเป็นการถอน
          const cReal = !c.granted && !mergeUnticked(c);
          const ownReal = !own.granted && !keepUnticked(own);
          const quit = cReal || ownReal;
          // CRM ขอไม่รับและยังไม่มีใครถอนจริง = ไม่ต้องเทียบสองฝั่ง — ประทับเป็นไม่ยินยอมข้างล่าง
          if (quit || !crmOff(c.channel)) {
            if (c.granted !== own.granted) {
              const yes = c.granted ? c : own;
              const no = c.granted ? own : c;
              if (quit) refused.push({ channel: c.channel, from: c.granted ? keep.id : merge.id, source: no.source, revokedAt: (no.revokedAt ?? no.updatedAt).toISOString() });
              else agreed.push({ channel: c.channel, from: c.granted ? merge.id : keep.id, source: yes.source, grantedAt: yes.grantedAt?.toISOString() ?? null });
            }
            if (cReal && ownReal) alsoRefused.push({ channel: c.channel, from: merge.id, source: c.source, revokedAt: (c.revokedAt ?? c.updatedAt).toISOString(), byUserId: c.byUserId });
            // แถวผลรวมใช้หลักฐานของฝั่งที่ชนะ — ถอนจริงทับ "ไม่ติ๊ก" ด้วยแม้ค่าเท่ากัน (ไม่งั้นการรวมครั้งหน้ามองไม่เห็นการถอน)
            if (!ownReal && (cReal || (c.granted && !own.granted))) {
              await tx.memberConsent.update({
                where: { id: own.id },
                data: {
                  granted: c.granted,
                  grantedAt: c.granted ? c.grantedAt ?? new Date() : null,
                  revokedAt: c.granted ? null : c.revokedAt ?? c.updatedAt,
                  source: c.source,
                  policyVersion: c.policyVersion,
                  byUserId: c.byUserId,
                },
              });
              if (c.granted !== own.granted) await changed(own, c);
            }
          }
          await tx.memberConsent.delete({ where: { id: c.id } });
        } else {
          await tx.memberConsent.update({ where: { id: c.id }, data: { customerId: keep.id } });
        }
      }
      // CRM มีบันทึกว่าคนใดคนหนึ่งไม่รับช่องนี้ = ผลรวมไม่ยินยอม แม้ฝั่งนั้นไม่เคยมีแถวสมาชิก · ไม่มีแถวทั้งสองฝั่ง = ไม่สร้าง (ไม่มีความยินยอมให้ปิด)
      const kept = await tx.memberConsent.findMany({ where: { tenantId: ctx.tenantId, customerId: keep.id } });
      for (const r of kept) {
        const real = !r.granted && !keepUnticked(r) && !mergeUnticked(r);
        if (real || !crmOff(r.channel)) continue;
        const stamp = crmStamp();
        await tx.memberConsent.update({ where: { id: r.id }, data: { granted: false, grantedAt: null, ...stamp } });
        refused.push({ channel: r.channel, from: keepRefused(r.channel) ? keep.id : merge.id, source: "CRM", revokedAt: stamp.revokedAt.toISOString() });
        if (keepBefore.get(r.channel) === true) await changed(r, { ...r, granted: false, source: stamp.source });
      }
      if (kept.some((c) => LEGACY_CONSENT_CHANNELS.includes(c.channel))) await syncMarketingFlag(tx, keep.id, new Date());
      await tx.memberAddress.updateMany({ where: { tenantId: ctx.tenantId, customerId: merge.id }, data: { customerId: keep.id } });
      await tx.memberActivity.updateMany({ where: { tenantId: ctx.tenantId, customerId: merge.id }, data: { customerId: keep.id } });
      // M3.4 — รีวิวย้ายตามคน (unique ต่อบิล/นัด ไม่ชนกัน) + คิดคะแนนเฉลี่ยของคนที่เก็บไว้ใหม่ในคำสั่งเดียว
      await tx.memberReview.updateMany({ where: { tenantId: ctx.tenantId, customerId: merge.id }, data: { customerId: keep.id } });
      await tx.$executeRaw`UPDATE "Customer" SET "reviewAvg" = (SELECT round(avg("rating")::numeric, 2) FROM "MemberReview" WHERE "customerId" = ${keep.id} AND "status"::text IN ('NEW', 'REPLIED', 'ESCALATED') AND "rating" >= 1) WHERE "id" = ${keep.id}`;

      // (6) ที่มา: first touch ของคนที่เก็บไว้ห้ามเปลี่ยน · last touch เอาอันที่ใหม่กว่า
      const mergeLast = await tx.memberAttribution.findFirst({ where: { customerId: merge.id, touch: "LAST" } });
      if (mergeLast) {
        const keepLast = await tx.memberAttribution.findFirst({ where: { customerId: keep.id, touch: "LAST" } });
        if (!keepLast) {
          await tx.memberAttribution.update({ where: { id: mergeLast.id }, data: { customerId: keep.id } });
        } else if (mergeLast.occurredAt > keepLast.occurredAt) {
          await tx.memberAttribution.update({
            where: { id: keepLast.id },
            data: {
              source: mergeLast.source,
              linkId: mergeLast.linkId,
              campaignId: mergeLast.campaignId,
              staffUserId: mergeLast.staffUserId,
              referrerCustomerId: mergeLast.referrerCustomerId,
              unitId: mergeLast.unitId,
              occurredAt: mergeLast.occurredAt,
            },
          });
        }
      }

      // (7) ปิดฝั่ง B + ชี้ทางไปคนที่เก็บไว้ (ไม่ลบแถว — ลิงก์เก่าทุกที่ยังตามมาถึงคนที่ถูกต้อง)
      await tx.customer.update({
        where: { id: merge.id },
        // รหัสที่ลบข้อมูลแล้วไม่เหลือตัวตน — ถือ Party ต่อ = ตัวนับผู้ถือนับเป็น MERGED แล้ว Party ไม่มีวันถูกล้าง (แบบเดียวกับรหัสเก่าใน `eraseMember`)
        data: { status: "MERGED", mergedIntoId: keep.id, ...(isErased(merge) ? { partyId: null } : {}) },
      });
      if (keep.partyId && merge.partyId) {
        await party.mergeParties(ctx.tenantId, keep.partyId, merge.partyId, tx);
      }
      await tx.partyMergeCandidate.updateMany({
        where: {
          tenantId: ctx.tenantId,
          OR: [
            { partyAId: keep.partyId ?? "", partyBId: merge.partyId ?? "" },
            { partyAId: merge.partyId ?? "", partyBId: keep.partyId ?? "" },
          ],
        },
        data: { status: "MERGED" },
      });

      for (const hook of mergeHooks) await hook({ ctx, keepId: keep.id, mergeId: merge.id, tx });

      // M2.6 — บัตรกำนัลของคนที่ถูกรวม (ทั้งฐานะผู้ซื้อและเจ้าของ) ย้ายไปคนที่เก็บไว้ (§11.1)
      // 🔴 `await import` ไม่ใช่ import ที่หัวไฟล์โดยตั้งใจ: `giftcard/service` อ่านชื่อสมาชิกผ่าน
      //    facade `member/index` (ซึ่ง re-export ไฟล์นี้) ⇒ ผูกแบบ static จะเป็นวงกลมตั้งแต่ตอนโหลดโมดูล
      //    วิธีเดียวกับที่ `outbox-consumers.ts` ใช้กับสะพานบอร์ดงาน
      const { mergeGiftCards } = await import("@/lib/modules/giftcard");
      await mergeGiftCards(ctx, { keepId: keep.id, mergeId: merge.id }, tx);

      // M2.5 — voucher ของคนที่ถูกรวม ย้ายไปเป็นของคนที่เก็บไว้ (§11.1 "voucher เปลี่ยน customerId")
      // 🔴 `await import` ด้วยเหตุผลเดียวกับบัตรกำนัลข้างบน (voucher/service อ่านชื่อ/สิทธิ์ผ่าน facade
      //    `member/index` ซึ่ง re-export ไฟล์นี้ ⇒ ผูกแบบ static จะเป็นวงกลมตั้งแต่ตอนโหลดโมดูล)
      const { mergeVouchers } = await import("@/lib/modules/voucher");
      await mergeVouchers(ctx, { keepId: keep.id, mergeId: merge.id }, tx);

      // M2.3 — ใบสะสมตราของคนที่ถูกรวม: บวกเข้าใบที่คนเก็บไว้ถืออยู่ (StampEvent MERGE) หรือย้ายทั้งใบ
      // 🔴 `await import` ด้วยเหตุผลเดียวกับบัตรกำนัลข้างบน (โมดูลสแตมป์อ่านสิทธิ์/ระดับผ่านไฟล์ของสมาชิก)
      const { mergeProgress } = await import("@/lib/modules/stamp");
      await mergeProgress(ctx, { keepId: keep.id, mergeId: merge.id }, tx);

      await writeActivity(ctx, tx, {
        customerId: keep.id,
        type: "MERGED_IN",
        summary: `รวมสมาชิกซ้ำเข้ามา (${merge.memberCode ?? merge.id})${refused.length ? ` · คงการไม่รับข่าวสารทาง ${refused.map((r) => getChannel(r.channel)?.label ?? r.channel).join(" ")}` : ""}`,
        unitId: keep.homeUnitId,
        data: { mergedId: merge.id, points: mergeBalance, ...(refused.length ? { consentRefused: refused } : {}), ...(agreed.length ? { consentAgreed: agreed } : {}), ...(alsoRefused.length ? { consentAlsoRefused: alsoRefused } : {}) } as Prisma.InputJsonValue,
      });
      await emitOutbox(tx, {
        tenantId: ctx.tenantId,
        type: "member.merged",
        idempotencyKey: `member.merged#${keep.id}#${merge.id}`,
        payload: { keepId: keep.id, mergedId: merge.id },
        systemId: ctx.systemId,
      });
    },
    { timeout: 60_000, maxWait: 20_000 },
  );

  await writeAudit({
    tenantId: ctx.tenantId,
    actorId: ctx.actorUserId,
    action: "member.merged",
    targetType: "Customer",
    targetId: keep.id,
    after: { mergedId: merge.id, points: mergeBalance, ...(refused.length ? { consentRefused: refused } : {}), ...(agreed.length ? { consentAgreed: agreed } : {}) },
  });
  return { keptId: keep.id };
}

/**
 * รวมสมาชิกซ้ำ (§11.1) — ทำได้ครั้งเดียว ย้อนไม่ได้ จึงบังคับพิมพ์ยืนยัน "MERGE"
 * เจ้าของร้าน = รวมทันที · ผู้จัดการ = ยื่นเข้าสายอนุมัติ (ไม่มีนโยบาย = ผ่านอัตโนมัติ → รวมทันที)
 * พนักงาน = ทำไม่ได้
 */
export async function mergeMembers(ctx: MemberCtx, actor: MemberActor, input: MergeInput): Promise<MergeResult> {
  if (input.confirm !== "MERGE") {
    throw new MemberInputError('การรวมสมาชิกย้อนกลับไม่ได้ — พิมพ์ "MERGE" เพื่อยืนยันก่อนทำรายการ');
  }
  if (input.keepId === input.mergeId) {
    throw new MemberInputError("เลือกสมาชิกคนเดียวกันทั้งสองฝั่ง — เลือกอีกคนที่จะรวมเข้ามา");
  }
  requirePerm(actor, "member.customer.merge", "รวมสมาชิกที่ซ้ำกัน");
  if (actor.role !== "OWNER" && actor.role !== "MANAGER") {
    throw new MemberForbiddenError("รวมสมาชิกได้เฉพาะผู้จัดการขึ้นไป — แจ้งผู้จัดการสาขาให้ช่วยดำเนินการ");
  }

  if (actor.role === "MANAGER") {
    // ตรวจให้ครบก่อนยื่น (ยื่นคำขอที่ทำไม่ได้อยู่แล้ว = ผู้อนุมัติเสียเวลาเปล่า)
    const keep = await loadCustomer(ctx, input.keepId);
    const merge = await loadCustomer(ctx, input.mergeId);
    assertEditable(actor, keep);
    assertEditable(actor, merge);
    if (merge.status === "MERGED" || keep.status === "MERGED") {
      throw new MemberInputError("สมาชิกคู่นี้ถูกรวมไปแล้ว — เปิดโปรไฟล์ของคนที่เก็บไว้เพื่อดูข้อมูลรวม");
    }
    assertNeverMerged(keep, merge);
    assertKeepNotErased(keep);
    const res = await approval.submitForApproval(
      { tenantId: ctx.tenantId },
      {
        entityType: "member.merge",
        entityId: `${input.keepId}:${input.mergeId}`,
        systemId: ctx.systemId,
        requestedById: actor.userId,
      },
    );
    if ("requestId" in res) return { pending: true, approvalRequestId: res.requestId };
  }

  return doMerge(ctx, actor, input);
}

/**
 * รวมสมาชิกหลังคำขอ "ผ่าน" สายอนุมัติแล้ว — เรียกจาก composition root `src/lib/approval-effects.ts`
 * 🔴 ไม่ตรวจสิทธิ์ของผู้กดอนุมัติซ้ำ: ด่านสิทธิ์อยู่ที่โมดูลอนุมัติแล้ว (ใครตัดสิน step ไหนได้)
 *    แต่ยังตรวจ "รวมไปแล้ว/ไม่พบ" ตามปกติ ⇒ replay ของ outbox ปลอดภัย
 */
export async function mergeMembersApproved(
  ctx: MemberCtx,
  input: { keepId: string; mergeId: string; approvedById?: string | null },
): Promise<{ keptId: string } | null> {
  const actor: MemberActor = {
    userId: input.approvedById ?? "",
    role: "OWNER",
    unitAccess: ["*"],
    permissions: { "member.*": true },
  };
  const merge = await prisma.customer.findFirst({
    where: { id: input.mergeId, tenantId: ctx.tenantId, memberSystemId: ctx.systemId },
    select: { status: true },
  });
  if (!merge || merge.status === "MERGED") return null; // ทำไปแล้ว/ไม่มีอยู่ — เงียบ (idempotent)
  return doMerge({ ...ctx, actorUserId: input.approvedById ?? null }, actor, input);
}

// ───────────────────────── facade ย่อยให้โมดูลอื่น ─────────────────────────
//
// 🔴 M1.12 — `linkContact` (ผูกห้องแชท ↔ สมาชิก จาก ChatContact.id) ย้ายไปอยู่ที่ `./chat-bridge.ts`
//    แล้ว (สัญญาใหม่: contactId/customerId/method · เขียน event `chat.contact.linked`) — ตัวเดิมของ
//    ที่นี่ (คีย์ partyId/phone/lineUserId ตรง ๆ) ไม่มีผู้เรียกใช้จริงในโค้ด (ตรวจแล้ว 10 ก.ย. 2569)
//    ลบเพื่อไม่ให้มีสองชื่อเดียวกันทำหน้าที่คาบเกี่ยวกัน — `member/index.ts` ยังคง export ชื่อ
//    `linkContact` เหมือนเดิม (แค่เปลี่ยนต้นทางมาเป็น chat-bridge.ts) ตัวเลข "phoneVariants" ยังใช้
//    อยู่ที่ฟังก์ชันอื่นด้านล่างของไฟล์นี้ (ห้ามลบ)
