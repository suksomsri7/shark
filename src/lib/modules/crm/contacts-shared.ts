// contacts-shared.ts — ค่าคงที่ · ชนิด · ตัวตรวจของ "ผู้ติดต่อ" CRM v2 ที่หน้า 'use client' import ได้ (ใบ C1.4)
//
// 🔴 ไฟล์นี้บริสุทธิ์: ห้าม import prisma / core db / server-only / `./contacts` (ข้อสอบ C1.4-S0.4 · COMMON "use client")
//    ตัวตรวจชุดเดียวกันใช้ทั้งฝั่งฟอร์ม (ตรวจก่อนส่ง) และฝั่งบริการ (ตัดสินจริง) — ข้อความไทยตรงกันสองฝั่ง
// 🔴 เพดาน (CONTRACT BLOCK ของข้อสอบ): นำเข้า 50,000 แถว / 10 MB · bulk ≤ 500 · เหตุผล ≥ 5 · แท็ก ≤ 50 (ตัวละ ≤ 64) · ชื่อ ≤ 200

import { emailProblem, phoneProblem, type CompanyContactRole } from "./companies-shared";
import { CRM_HARD_CAPS } from "./limits-shared"; // CRM C3.9 ▸ เพดานตายตัวของโค้ดอยู่ที่เดียว ◂

export { emailProblem, phoneProblem };
import { CRM_ERASED_NAME } from "./privacy-shared"; // CRM C3.9 ▸ ชื่อสงวน ◂

// ───────────────────────── เพดาน ─────────────────────────

export const CONTACT_IMPORT_MAX_ROWS = CRM_HARD_CAPS.importRows; // CRM C3.9 ▸ ค่าเดิม 50,000 ◂
/** ขนาดไบต์ (UTF-8) ของ `JSON.stringify(rows)` */
export const CONTACT_IMPORT_MAX_BYTES = 10 * 1024 * 1024;
/**
 * เพดานชั่วคราวของการนำเข้าแบบ "ตอบผลทันที" (รีวิว C1.4 S4) — งานเบื้องหลังจริง (ตาราง job) มากับ C2.0 ·
 * 50,000 แถว / 10 MB ข้างบนคือเพดานของ job · ระหว่างนี้เกิน 5,000 แถว = ให้แบ่งไฟล์
 */
export const CONTACT_IMPORT_INLINE_MAX_ROWS = 5_000;
/** นำเข้าทีละชุด (มติผู้คุมงาน C1.4 ข้อ 4) */
export const CONTACT_IMPORT_BATCH = 200;
/** แถวผิดที่รายงานกลับได้สูงสุด (ที่เหลือนับใน failed) */
export const CONTACT_IMPORT_ERRORS_MAX = 500;
/**
 * CRM C5.5-fix7 ▸ R2F-1: บริษัทหลักปัจจุบันของผู้ติดต่ออยู่นอกการมองเห็นของผู้แก้ — ข้อความเดียวทั้งบรรทัดอธิบายในแผ่นแก้ไข (แทนช่องเลือกที่
 *   กดอะไรก็ถูกปฏิเสธ) และคำปฏิเสธของบริการ (เดิม "ไม่พบบริษัทนี้ … รีเฟรชหน้า" ซึ่งรีเฟรชแล้วก็ไม่หาย) · ไม่บอกชื่อ/รหัสบริษัท ·
 *   "มีบริษัทหลักที่มองไม่เห็น" ผู้ใช้รู้อยู่แล้วจาก companyId ใน DTO ของผู้ติดต่อ ◂
 */
export const CONTACT_PRIMARY_COMPANY_HIDDEN_MSG =
  "บริษัทหลักปัจจุบันของผู้ติดต่อนี้อยู่นอกขอบเขตที่บัญชีนี้มองเห็น จึงย้ายหรือถอดบริษัทหลักจากบัญชีนี้ไม่ได้ — ให้หัวหน้าทีมหรือเจ้าของร้านย้ายให้";
/**
 * CRM C5.5-fix12 ▸ RV10-1: เบอร์/อีเมลที่กรอกตรงกับผู้ติดต่อที่ "ผู้สร้าง/ผู้แก้มองไม่เห็น" — ยังกันตัวซ้ำ (พิมพ์เขียว C1.4: ตัวซ้ำจับด้วยเบอร์/อีเมล)
 *   แต่ไม่บอกอะไรของคนนั้น (ไม่มีชื่อ · รหัส · เบอร์ · บริษัท) · ส่ง force มาก็ไม่สร้างซ้ำ (ผู้ใช้ตรวจไม่ได้ว่าเป็นคนเดียวกันไหม) ◂
 */
export const CONTACT_DUPLICATE_HIDDEN_MSG =
  "มีผู้ติดต่อที่ใช้เบอร์โทรหรืออีเมลนี้อยู่แล้ว แต่อยู่นอกขอบเขตที่บัญชีนี้มองเห็น จึงสร้างหรือบันทึกซ้ำไม่ได้ — ขอให้หัวหน้าทีมหรือเจ้าของร้านตรวจ/มอบผู้ติดต่อนั้นให้";
/** CRM C5.5-fix12 ▸ RV10-1: เพดานการกรอกเบอร์/อีเมลของ "คน" (หน้าจอ · ผู้ช่วย AI) ต่อร้าน — คีย์ API ใช้ถัง write ของ REST (300/นาที) อยู่แล้ว ◂ */
export const CONTACT_IDENT_RATE = { limit: 120, windowMs: 10 * 60_000 } as const;
/**
 * CRM C5.5-fix12 r2 ▸ RV12-1: ข้อความของ "ขอถี่" (รหัส RATE_LIMITED — คนละเรื่องกับเพดานของระบบ LIMIT) · บอกว่ายังไม่ได้บันทึก +
 *   รอกี่นาที · ไม่โทษผู้ใช้ · REST = 429 rate_limited (ไม่เก็บไว้ตอบซ้ำ ⇒ ลองคีย์เดิมได้เมื่อพ้นเวลา) ◂
 */
export const CONTACT_IDENT_RATE_MSG = (retryAfterSec?: number) =>
  `มีการเพิ่มหรือแก้เบอร์โทร/อีเมลของผู้ติดต่อหลายครั้งในเวลาสั้น ๆ ระบบจึงพักรายการนี้ไว้ก่อน (ยังไม่ได้บันทึก) — รออีก${retryAfterSec ? `ประมาณ ${Math.max(1, Math.ceil(retryAfterSec / 60))} นาที` : "สักครู่"}แล้วลองใหม่ได้เลย (ถ้าต้องเพิ่มทีละมาก ๆ ใช้ "นำเข้าไฟล์")`;
export const CONTACT_BULK_MAX = CRM_HARD_CAPS.contactBulk; // CRM C3.9 ▸ ค่าเดิม 500 ◂
export const CONTACT_REASON_MIN = 5;
export const CONTACT_TAGS_MAX = 50;
export const CONTACT_TAG_MAX = 64;
export const CONTACT_NAME_MAX = 200;
/** ตำแหน่ง · แผนก · คำนำหน้า ฯลฯ */
export const CONTACT_TEXT_MAX = 200;
export const CONTACT_PAGE_MAX = 200;
export const CONTACT_EXPORT_MAX_ROWS = 20_000;
/** ความยาวสูงสุดของค่าแต่ละช่องใน sourceDetail (utm / url) */
export const CONTACT_SOURCE_TEXT_MAX = 500;

// ───────────────────────── ป้าย ─────────────────────────

export const LIFECYCLE_STAGES = ["LEAD", "PROSPECT", "CUSTOMER", "LOST", "CHURNED"] as const;
export type ContactLifecycle = (typeof LIFECYCLE_STAGES)[number];
export const LIFECYCLE_LABEL: Record<ContactLifecycle, string> = {
  LEAD: "ผู้สนใจ (lead)",
  PROSPECT: "มีโอกาส (prospect)",
  CUSTOMER: "ลูกค้า",
  LOST: "ไม่ไปต่อ",
  CHURNED: "เลิกเป็นลูกค้า",
};

export const LEAD_STATUSES = ["NEW", "CONTACTED", "QUALIFIED", "UNQUALIFIED", "NURTURE"] as const;
export type ContactLeadStatus = (typeof LEAD_STATUSES)[number];
export const LEAD_STATUS_LABEL: Record<ContactLeadStatus, string> = {
  NEW: "ใหม่",
  CONTACTED: "ติดต่อแล้ว",
  QUALIFIED: "มีโอกาส",
  UNQUALIFIED: "ไม่ตรงกลุ่ม",
  NURTURE: "รอบ่มเพาะ",
};

export const SCORE_BANDS = ["HOT", "WARM", "COLD"] as const;
export type ContactScoreBand = (typeof SCORE_BANDS)[number];
export const SCORE_BAND_LABEL: Record<ContactScoreBand, string> = { HOT: "ร้อน", WARM: "อุ่น", COLD: "เย็น" };

/** ที่มา (enum MemberSource — ชุดเดียวกับสมาชิก D10) */
export const CONTACT_SOURCES = [
  "WALK_IN", "POS", "BOOKING", "LINE_OA", "LIFF", "WEB_FORM", "CHAT", "REFERRAL", "IMPORT", "CRM", "CAMPAIGN", "API", "MARKETPLACE", "APP", "OTHER",
] as const;
export type ContactSource = (typeof CONTACT_SOURCES)[number];
export const CONTACT_SOURCE_LABEL: Record<ContactSource, string> = {
  WALK_IN: "เดินเข้าร้าน",
  POS: "ขายหน้าร้าน",
  BOOKING: "ระบบจอง",
  LINE_OA: "LINE OA",
  LIFF: "LINE (LIFF)",
  WEB_FORM: "ฟอร์มบนเว็บ",
  CHAT: "แชท",
  REFERRAL: "เพื่อนแนะนำ",
  IMPORT: "นำเข้าไฟล์",
  CRM: "เพิ่มใน CRM",
  CAMPAIGN: "แคมเปญ",
  API: "ระบบภายนอก (API)",
  MARKETPLACE: "มาร์เก็ตเพลส",
  APP: "แอป",
  OTHER: "อื่น ๆ",
};

/** ที่มาของความยินยอมที่บันทึกฝั่ง CRM (ค่าที่ตรงกับ enum ของสมาชิกส่งต่อได้ตรง ๆ · ที่เหลือแปลงตอนเขียนฝั่งสมาชิก) */
export const CONSENT_SOURCES = ["STAFF", "IMPORT", "API", "SIGNUP_FORM", "LIFF", "CUSTOMER_SELF", "WEB_FORM", "CHAT", "PORTAL", "UNSUBSCRIBE"] as const;
export type ContactConsentSource = (typeof CONSENT_SOURCES)[number];
export const CONSENT_SOURCE_LABEL: Record<ContactConsentSource, string> = {
  STAFF: "พนักงานบันทึก",
  IMPORT: "นำเข้าไฟล์",
  API: "ระบบภายนอก (API)",
  SIGNUP_FORM: "ฟอร์มสมัคร",
  LIFF: "LINE (LIFF)",
  CUSTOMER_SELF: "ลูกค้าตั้งเอง",
  WEB_FORM: "ฟอร์มบนเว็บ",
  CHAT: "แชท",
  PORTAL: "พอร์ทัลลูกค้า",
  UNSUBSCRIBE: "กดเลิกรับข่าวสาร",
};
/**
 * แถวประวัติ "ไม่รับข่าวสารการตลาด" (setOptOut) ใช้ช่องทางเทียมนี้ — ไม่ใช่ความยินยอมรายช่องทาง
 * (granted=false = ขอไม่รับ · true = ยกเลิกการขอไม่รับ) · ไม่ปรากฏใน current() และไม่ถูกคัดลอกไปฝั่งสมาชิก
 */
export const OPT_OUT_CHANNEL = "MARKETING";

/** เป้าหมายของคอลัมน์ตอนนำเข้า ("" = ข้ามคอลัมน์นี้ · `f.<key>` = ฟิลด์กำหนดเอง) */
export const IMPORT_TARGETS = ["firstName", "lastName", "phone", "email", "jobTitle", "tags", "company"] as const;
export type ImportTarget = (typeof IMPORT_TARGETS)[number] | `f.${string}` | "";
export const IMPORT_TARGET_LABEL: Record<(typeof IMPORT_TARGETS)[number], string> = {
  firstName: "ชื่อจริง",
  lastName: "นามสกุล",
  phone: "เบอร์โทร",
  email: "อีเมล",
  jobTitle: "ตำแหน่ง",
  tags: "แท็ก (คั่นด้วย ; หรือ ,)",
  company: "บริษัท (สร้าง/ผูกให้)",
};
export const IMPORT_DUPLICATE_MODES = ["update", "skip", "candidate"] as const;
export type ImportDuplicateMode = (typeof IMPORT_DUPLICATE_MODES)[number];
export const IMPORT_DUPLICATE_LABEL: Record<ImportDuplicateMode, string> = {
  update: "อัปเดตคนเดิม",
  skip: "ข้ามแถวนั้น",
  candidate: "สร้างใหม่แล้วตั้งเป็นคู่สงสัยซ้ำ",
};

export const CONTACT_SORTS = ["-createdAt", "createdAt", "name", "-lastActivityAt", "-score"] as const;
export type ContactSort = (typeof CONTACT_SORTS)[number];

// ───────────────────────── error ─────────────────────────

// CRM C3.9 ▸ LIMIT = เกินเพดาน (ถาวร · retry ไม่ช่วย) ◂ · CRM C5.5-fix12 r2 ▸ RV12-1: RATE_LIMITED = ขอถี่ (ชั่วคราว · ยังไม่ได้เขียน · retryAfterSec) ◂
export type ContactsErrorCode = "NOT_FOUND" | "VALIDATION" | "DUPLICATE" | "CONFIRM_REQUIRED" | "CONFLICT" | "FORBIDDEN" | "LIMIT" | "RATE_LIMITED";
export type DuplicateHit = { contactId: string; name: string; reason: "PHONE" | "EMAIL" };

/** error ของบริการผู้ติดต่อ — ข้อความไทยที่ไม่โทษผู้ใช้ · `.code` ตาม CONTRACT BLOCK · ไม่มีข้อมูลของร้าน/ระบบอื่นในข้อความ */
export class ContactsError extends Error {
  readonly code: ContactsErrorCode;
  readonly duplicates?: DuplicateHit[];
  /** C4.3-fix part 2 ▸ ช่องที่ข้อความเป็นของ (fieldErrors key เช่น `cf:<fieldKey>`) ◂ */
  readonly field?: string;
  /** CRM C5.5-fix12 r2 ▸ RV12-1: RATE_LIMITED — กี่วินาทีจึงลองใหม่ได้ (ถ้าตัวจำกัดบอก) ◂ */
  readonly retryAfterSec?: number;
  /** native C2b ▸ CONFLICT ของ `expected`: ค่าปัจจุบันของช่องนั้น (ไม่ใช่ข้อมูลส่วนบุคคล) ◂ */
  readonly current?: string;
  constructor(code: ContactsErrorCode, message: string, extra: { duplicates?: DuplicateHit[]; field?: string; retryAfterSec?: number; current?: string } = {}) {
    super(message);
    this.name = "ContactsError";
    this.code = code;
    if (extra.duplicates) this.duplicates = extra.duplicates;
    if (extra.field) this.field = extra.field;
    if (extra.current) this.current = extra.current;
    if (typeof extra.retryAfterSec === "number" && Number.isFinite(extra.retryAfterSec)) this.retryAfterSec = extra.retryAfterSec;
  }
}

/**
 * CRM C5.5-fix12 r3 ▸ RV12r-1/2: ข้อปฏิเสธของบริการผู้ติดต่อที่ต้อง "บอกผู้ใช้ตรง ๆ" (ไม่ใช่ระบบขัดข้อง · กดซ้ำไม่ช่วย) สำหรับทางที่ปกติ
 *   ซ่อน error ไว้หลังข้อความกลาง (กดรับนามบัตร: action เว็บ `calls-actions.ts` · แอป `mobile.ts mobileErrorOf`):
 *   DUPLICATE = ข้อความกลางของตัวซ้ำที่มองไม่เห็น (ไม่มีชื่อ/รหัส/เบอร์/อีเมล/บริษัท) → 409 · LIMIT = เพดานของระบบ → 409 ·
 *   RATE_LIMITED = ขอถี่ → 429 · คืนเฉพาะรหัส + ข้อความไทย — **ไม่ส่ง `duplicates[]` ต่อ** · อื่น ๆ = null (ผู้เรียกใช้ทางเดิม) ◂
 */
export function contactRefusalOf(e: unknown): { code: "DUPLICATE" | "LIMIT" | "RATE_LIMITED"; status: 409 | 429; message: string } | null {
  if (!(e instanceof ContactsError) || !/[ก-๙]/.test(e.message)) return null;
  if (e.code === "DUPLICATE" || e.code === "LIMIT") return { code: e.code, status: 409, message: e.message };
  if (e.code === "RATE_LIMITED") return { code: e.code, status: 429, message: e.message };
  return null;
}

// ───────────────────────── ชนิด DTO ─────────────────────────

export type ContactDto = {
  id: string;
  systemId: string;
  partyId: string | null;
  name: string;
  firstName: string | null;
  lastName: string | null;
  titleTh: string | null;
  phone: string | null;
  email: string | null;
  lineUserId: string | null;
  jobTitle: string | null;
  department: string | null;
  companyId: string | null;
  /** ข้อความบริษัทแบบเดิม (v1) — ใช้เมื่อยังไม่ผูก CrmCompany */
  companyText: string | null;
  lifecycleStage: ContactLifecycle;
  leadStatus: ContactLeadStatus;
  score: number;
  scoreBand: ContactScoreBand | null;
  ownerUserId: string | null;
  teamId: string | null;
  assignedAt: Date | null;
  tags: string[];
  sourceKind: ContactSource | null;
  sourceChannel: string | null;
  marketingOptOut: boolean;
  emailOptOut: boolean;
  /** C5.4-B L5-M4: ลูกค้าขอ "ไม่ให้ติดตามการเปิดอ่าน/คลิก" (pixel + ห่อลิงก์ + web tracking) — ยังรับอีเมลได้ */
  trackingOptOut: boolean;
  emailBouncedAt: Date | null;
  memberCustomerId: string | null;
  convertedAt: Date | null;
  lastActivityAt: Date | null;
  mergedIntoId: string | null;
  archivedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

export type ContactListItem = ContactDto & { companyName: string | null; ownerName: string | null };
export type ContactListResult = { items: ContactListItem[]; nextCursor: string | null };

export type ContactListInput = {
  q?: string | null;
  stage?: string | null;
  leadStatus?: string | null;
  owner?: string | null;
  team?: string | null;
  scoreBand?: string | null;
  source?: string | null;
  companyId?: string | null;
  f?: Record<string, string> | null;
  savedViewId?: string | null;
  /** CRM C3.2 ▸ (รีวิว N9) คะแนนขั้นต่ำ — ลิงก์ KPI "lead ร้อน" ของหน้าแรกเปิดชุดเดียวกับที่นับ (score ≥ เกณฑ์ร้อน ไม่ใช่ scoreBand ที่อาจค้าง) ◂ */
  minScore?: number | null;
  includeArchived?: boolean | null;
  /** native C2b ▸ เฉพาะที่เก็บถาวร (ชนะ includeArchived) ◂ */
  archivedOnly?: boolean | null;
  sort?: string | null;
  cursor?: string | null;
  pageSize?: number | null;
};

export type CreateContactResult = { contact: ContactDto; created: boolean; duplicates: DuplicateHit[] };

export type ConsentState = { channel: string; label: string; granted: boolean | null; source: string | null; at: Date | null };
export type ConsentHistoryRow = { id: string; channel: string; granted: boolean; source: string; note: string | null; createdAt: Date; createdById: string | null };
export type ConsentView = { memberLinked: boolean; optOut: boolean; emailBounced: boolean; /** C5.4-B L5-M4 */ trackingOptOut: boolean; channels: ConsentState[] };

export type Contact360Field = { key: string; label: string; type: string; value: unknown; display: string; hidden: boolean };
export type Contact360Section = { key: string; label: string; sensitive: boolean; isSystem: boolean; fields: Contact360Field[] };
/**
 * สมาชิกที่ผู้ติดต่อผูกอยู่ (ไม่ผูก / ผู้ดูไม่เห็นสมาชิกคนนี้ = `null` ทั้งก้อน)
 * `missing: true` = ผูกไว้แต่ไม่มีสมาชิกที่ใช้งานได้แล้ว (ถูกลบ · ปิด · รวมไปแล้ว) ⇒ ช่องอื่น null · `systemId` null เมื่อไม่เหลือแถวให้รู้ว่าอยู่ระบบไหน
 */
export type Contact360Member = {
  customerId: string;
  systemId: string | null;
  memberCode: string | null;
  /** ตามนโยบายปิดบังชื่อของระบบสมาชิก (สมาชิกสาขาอื่น: ชื่อที่เป็นเบอร์/อีเมลถูกปิด) */
  name: string | null;
  tierName: string | null;
  /** สีระดับที่ร้านตั้ง (SLATE · BLUE · GREEN · AMBER · RED · PURPLE) */
  tierColor: string | null;
  /** แต้มคงเหลือ · ร้านที่ไม่มีระบบแต้ม = 0 */
  points: number | null;
  status: string | null;
  phoneMasked: string | null;
  missing?: true;
};
export type Contact360Company = { id: string; name: string; role: string; jobTitle: string | null; isPrimary: boolean; current: boolean };
export type Contact360Deal = { id: string; title: string; stageName: string; kind: "OPEN" | "WON" | "LOST"; valueSatang: number; expectedCloseAt: Date | null; pipelineName: string };
export type Contact360TimelineItem = {
  id: string;
  at: Date;
  type: string;
  title: string;
  source: string;
  done: boolean;
  /** CRM C5.5 ▸ (fix3b r2 · RV-1) มีเฉพาะกิจกรรม EMAIL ขาเข้าที่ระบบยืนยันผู้ส่งไม่ได้ ⇒ ป้าย "ไม่ยืนยันผู้ส่ง" ◂ */
  unverifiedFrom?: true;
};

export type Contact360 = {
  contact: ContactDto;
  owner: { id: string; name: string } | null;
  member: Contact360Member | null;
  company: Contact360Company | null;
  companies: Contact360Company[];
  deals: Contact360Deal[];
  fields: { sections: Contact360Section[] };
  timeline: Contact360TimelineItem[];
  consent: ConsentView;
  objectTabs: { objectKey: string; label: string; labelPlural: string; count: number }[];
  previousEmails: string[];
  sourceDetail: Record<string, unknown> | null;
};

export type ConvertInput = {
  idempotencyKey: string;
  member?: { systemId: string } | null;
  // C4.4-fix ▸ US2: บริษัทใหม่ใส่เลขภาษีได้ (ตัวตรวจชุดเดียวกับ companies.createCompany) · `role` = บทบาทของผู้ติดต่อในบริษัท
  //   (เช่น DECISION_MAKER · ไม่ส่ง = ค่าเดิมของลิงก์ / OTHER) ใช้ได้ทั้งบริษัทใหม่และบริษัทที่เลือก ◂
  company?: (({ id: string } | { new: { name: string; taxId?: string | null } }) & { role?: CompanyContactRole | null }) | null;
  deal?: { pipelineId: string; stageId?: string | null; title: string; valueSatang?: number | null } | null;
};
// C4.4-fix รอบ 2 (S2) ▸ `reusedCompany` = ขอ "สร้างบริษัทใหม่" แต่เลขภาษีตรงกับบริษัทที่มีอยู่ (ที่ผู้กดมองเห็น) ⇒ ใช้บริษัทนั้นแทน — บอกชื่อให้ผู้ใช้เห็น ◂
export type ConvertResult = { contactId: string; customerId: string | null; companyId: string | null; dealId: string | null; replayed: boolean; reusedCompany?: { id: string; name: string } | null };
export type ConvertOptions = {
  memberSystems: { id: string; name: string }[];
  pipelines: { id: string; name: string; isDefault: boolean; stages: { id: string; name: string }[] }[];
};

export type ImportRow = Record<string, string>;
export type ImportMapping = Record<string, string>;
export type ImportContactsInput = {
  rows: ImportRow[];
  mapping: ImportMapping;
  options?: { onDuplicate?: ImportDuplicateMode | null; source?: string | null } | null;
};
export type ImportContactsResult = {
  created: number;
  updated: number;
  skipped: number;
  candidates: number;
  failed: number;
  /**
   * CRM C5.5-fix7 ▸ R2F-3: `kind` แยกแถวที่ล้มจริง ("error" · นับใน failed) ออกจากหมายเหตุของแถวที่บันทึกแล้ว ("note" · เช่น ผูกบริษัทไม่ได้)
   *   แถวที่ล้มจริงเรียงก่อนเสมอ (เพดาน CONTACT_IMPORT_ERRORS_MAX และหน้าจอที่แสดง 50 แถวแรกจึงไม่ดันมันหาย) · เพิ่มช่องอย่างเดียว (row/message เดิม) ◂
   */
  errors: ImportResultEntry[];
};
export type ImportResultEntry = { row: number; message: string; kind: "error" | "note" };
export type ImportJobStatus = "PENDING" | "RUNNING" | "DONE" | "FAILED";
export type ImportJob = { jobId: string; status: ImportJobStatus; result: ImportContactsResult };

export type DuplicatePairItem = { a: string; b: string; aName: string; bName: string; reason: "PHONE" | "EMAIL" | "NAME" };
export const MERGE_CHOICE_FIELDS = ["firstName", "lastName", "titleTh", "phone", "email", "lineUserId", "jobTitle", "department"] as const;
export type MergeChoiceField = (typeof MERGE_CHOICE_FIELDS)[number];
// CRM C1.11 ▸ ป้ายไทยของฟิลด์ที่เลือกค่าได้ตอนรวม (หน้าตัวซ้ำ · แผ่นรวมในผู้ติดต่อ 360) ◂
export const MERGE_CHOICE_LABEL: Record<MergeChoiceField, string> = {
  firstName: "ชื่อ",
  lastName: "นามสกุล",
  titleTh: "คำนำหน้า",
  phone: "เบอร์โทร",
  email: "อีเมล",
  lineUserId: "LINE",
  jobTitle: "ตำแหน่ง",
  department: "แผนก",
};

// ───────────────────────── ตัวช่วยบริสุทธิ์ ─────────────────────────

/** แยกชื่อเต็มแบบ v1 ที่ช่องว่างแรก ("สมชาย ธนพร ใจดี" → สมชาย / ธนพร ใจดี) */
export function splitFullName(full: string | null | undefined): { firstName: string; lastName: string | null } {
  const s = String(full ?? "").trim().replace(/\s+/g, " ");
  const at = s.indexOf(" ");
  if (at < 0) return { firstName: s, lastName: null };
  return { firstName: s.slice(0, at), lastName: s.slice(at + 1) || null };
}

/** ชื่อแสดง (legacy `name`) = "ชื่อ นามสกุล" */
// CRM C3.9 ▸ ชื่อแทนที่ระบบใส่ให้เองเมื่อไม่รู้ชื่อ (ฟอร์ม/แชท/อีเมล/v1) + คำเรียกทั่วไปที่ระบบใช้แทนชื่อ — ไม่ใช่ "ตัวตน" ของใคร
//   ⇒ ตัวปิดข้อความของการลบ PDPA ห้ามใช้เป็นคำระบุตัว (ไม่งั้น "ไม่ระบุชื่อ" ในข้อความของทุกคนถูกปิดทิ้ง — รีวิวรอบ 2 SF2) ◂
export const CONTACT_NAME_PLACEHOLDER = "ไม่ระบุชื่อ";
export const CONTACT_NAME_PLACEHOLDERS: readonly string[] = Object.freeze([CONTACT_NAME_PLACEHOLDER, "ไม่ระบุ", "ไม่มีชื่อ", "ลูกค้า", "ผู้ติดต่อ", "ผู้ติดต่อใหม่", "lead", "unknown"]);
export function isPlaceholderContactName(name: string | null | undefined): boolean {
  const norm = (v: string) => v.trim().replace(/\s+/g, " ").toLowerCase();
  return typeof name === "string" && CONTACT_NAME_PLACEHOLDERS.some((p) => norm(p) === norm(name));
}

// CRM C3.9 ▸ ชื่อสงวนของผู้ติดต่อที่ถูกลบตาม PDPA (รีวิว S2) — เทียบหลังตัดช่องว่าง/ยุบช่องว่างซ้ำ ไม่สนตัวพิมพ์ ◂
export function isReservedContactName(name: string | null | undefined): boolean {
  const norm = (v: string) => v.trim().replace(/\s+/g, " ").toLowerCase();
  return typeof name === "string" && norm(name) === norm(CRM_ERASED_NAME);
}

export function joinName(firstName: string | null | undefined, lastName: string | null | undefined): string {
  return [firstName, lastName].map((x) => String(x ?? "").trim()).filter(Boolean).join(" ");
}

/** แท็ก: ตัดช่องว่าง · ทิ้งค่าว่าง · ไม่ซ้ำ (ไม่สนตัวพิมพ์) — คืนปัญหาถ้าเกินเพดาน (ผู้เรียกตัดสินว่าจะปฏิเสธ) */
export function cleanTags(input: readonly unknown[] | null | undefined): { tags: string[]; problem: string | null } {
  const out: string[] = [];
  const seen = new Set<string>();
  let problem: string | null = null;
  for (const raw of input ?? []) {
    if (typeof raw !== "string" && typeof raw !== "number") continue;
    const t = String(raw).trim().replace(/\s+/g, " ");
    if (!t) continue;
    if (t.length > CONTACT_TAG_MAX) {
      problem = `แท็กแต่ละอันยาวได้ไม่เกิน ${CONTACT_TAG_MAX} ตัวอักษร — ย่อแท็ก "${t.slice(0, 20)}…" ให้สั้นลง`;
      continue;
    }
    const k = t.toLowerCase();
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(t);
  }
  if (out.length > CONTACT_TAGS_MAX) problem = `ผู้ติดต่อหนึ่งคนมีแท็กได้ไม่เกิน ${CONTACT_TAGS_MAX} แท็ก — ลบแท็กที่ไม่ใช้แล้วออกก่อน`;
  return { tags: out, problem };
}

/** ปัญหาของชื่อ (ว่าง/ยาวเกิน) · null = ใช้ได้ */
export function nameProblem(raw: unknown, label: string, required: boolean): string | null {
  const s = typeof raw === "string" || typeof raw === "number" ? String(raw).trim() : "";
  if (!s) return required ? `ใส่${label}ก่อนบันทึก` : null;
  if (s.length > CONTACT_NAME_MAX) return `${label}ยาวได้ไม่เกิน ${CONTACT_NAME_MAX} ตัวอักษร — ย่อให้สั้นลง`;
  return null;
}

/** เบอร์โทร: รูปแบบตัวอักษร (ตัวตรวจเดียวกับบริษัท) + จำนวนหลัก 9–15 */
/**
 * C5.4 (L6-m7 · มติผู้คุมงานรอบ 2): เบอร์ที่ฟอร์ม v1/ฟอร์มสาธารณะรับมาแต่รูปแบบไม่ผ่าน (เช่นมีเบอร์ต่อ "… ต่อ 12" หรือไม่ครบหลัก)
 * **ไม่เข้าคอลัมน์ `phone`** (คอลัมน์นั้นต้องเป็นเบอร์ที่ถูกต้องเสมอ — สะพาน/ตัวจับซ้ำ/หน้าแก้ไข v2 พึ่งมัน) แต่เก็บตามที่กรอกไว้ในโน้ต
 * ด้วยหัวข้อนี้ ⇒ จอ v1 (`CrmContactsSection`) อ่านกลับมาแสดงแทน/ข้างเบอร์ เหมือนก่อนมี C1.x
 */
export const LEGACY_NOTE_PREFIX = "ข้อมูลติดต่อจากฟอร์มที่รูปแบบยังไม่ถูกต้อง (เก็บตามที่กรอก) — ";
export function legacyTypedPhone(note: string | null | undefined): string | null {
  // hunter H5: พนักงานเขียนโน้ตต่อท้ายได้ (บรรทัดใหม่) ⇒ อ่านเฉพาะบรรทัดแรกที่ระบบเขียนไว้
  const n = String(note ?? "").split(/\r?\n/, 1)[0] ?? "";
  if (!n.startsWith(LEGACY_NOTE_PREFIX)) return null;
  const m = /(?:^|\s)เบอร์: (.+?)(?: · อีเมล: |$)/.exec(n.slice(LEGACY_NOTE_PREFIX.length));
  return m?.[1]?.trim() || null;
}

export function contactPhoneProblem(raw: string | null | undefined): string | null {
  const p = String(raw ?? "").trim();
  if (!p) return null;
  const shape = phoneProblem(p);
  if (shape) return shape;
  const digits = p.replace(/\D/g, "");
  if (digits.length < 9) return `เบอร์โทร "${p}" ยังไม่ครบจำนวนหลัก — กรอกเบอร์ 10 หลัก เช่น 0812345678`;
  if (digits.length > 15) return "เบอร์โทรยาวเกิน 15 หลัก — ตรวจตัวเลขอีกครั้ง";
  return null;
}

export function contactLabel(c: { name?: string | null; firstName?: string | null; lastName?: string | null }): string {
  return joinName(c.firstName, c.lastName) || String(c.name ?? "").trim() || "ไม่ระบุชื่อ";
}

/**
 * ปิดบังข้อมูลติดต่อในข้อความ (audit · ข้อความผิดพลาดของการนำเข้า — X8): อีเมล → x…@โดเมน · เลขยาว ≥ 5 หลัก → เหลือ 2 หลักท้าย
 */
export function maskPii(text: string | null | undefined): string {
  return String(text ?? "")
    // CRM C5.5-fix5 ▸ `(?<![^\s@"'<>])` = เริ่มที่ต้นกลุ่มอักขระเท่านั้น (เดิมลองทุกตัวกลางกลุ่มที่ไม่มี `@` = n²) — ผลเท่าเดิมทุกกรณี:
    //   ส่วนโดเมนกินถึงขอบกลุ่มเสมอ จึงไม่มีการจับที่จบกลางกลุ่ม (probe-cf6-linear SW.maskPii) ◂
    .replace(/(?<![^\s@"'<>])[^\s@"'<>]+@([^\s@"'<>]+)/g, (_m, d: string) => `x…@${d}`)
    .replace(/\+?\d[\d\s-]{3,}\d/g, (m) => {
      const digits = m.replace(/\D/g, "");
      return digits.length >= 5 ? `${"x".repeat(Math.max(0, digits.length - 2))}${digits.slice(-2)}` : m;
    });
}
