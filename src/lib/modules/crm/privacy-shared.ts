// privacy-shared.ts — ค่าคงที่ · ชนิด · error ของ PDPA ฝั่ง CRM (ใบ C3.9) — ไฟล์บริสุทธิ์ (ไม่มี prisma) ใช้ได้ทั้งหน้า 'use client'

/** ชื่อที่แทนตัวตนของผู้ติดต่อที่ถูกลบ (และ Party ที่ไม่มีผู้ถืออื่น) — ตัวบอก "ลบแล้ว" ของแถว */
export const CRM_ERASED_NAME = "ลบตามคำขอ PDPA";
/** ชื่อเรคคอร์ดกำหนดเองของผู้ติดต่อที่ถูกลบ (R-E.10 — ชื่อเดิมมักเป็นสำเนาค่าฟิลด์ของคนนั้น) */
export const CRM_ERASED_RECORD_TITLE = "(ข้อมูลถูกลบตามคำขอ PDPA)";
/** ข้อความที่แทนคำที่ระบุตัวคนในข้อความที่คงแถวไว้ (แจ้งเตือน · หัวข้อกิจกรรม · ไทม์ไลน์) */
export const CRM_ERASED_MASK = "[ข้อมูลถูกลบ]";
/** เหตุผลของการลบ (X9) — อย่างน้อย 5 ตัวอักษร · ยาวไม่เกิน 500 */
export const PRIVACY_REASON_MIN = 5;
export const PRIVACY_REASON_MAX = 500;
/** ชนิดงานบนเลนส่งออกของ C3.1 (`CrmImportJob.kind`) */
export const CRM_EXPORT_KIND = "CRM_EXPORT";
export const CRM_EXPORT_FORMATS = ["CSV", "JSON"] as const;
export type CrmExportFormat = (typeof CRM_EXPORT_FORMATS)[number];
/** lease ของงานส่งออก (AUDIT-CLASS X5 · ≤ 15 นาที) */
export const CRM_EXPORT_LEASE_MS = 15 * 60_000;
/** ช่วงที่ lead ได้คำเตือนก่อนถูกลบตามอายุเก็บ (มติ C21) */
export const LEAD_RETENTION_WARN_DAYS = 30;
/** คำที่ต้องพิมพ์เมื่อลดอายุเก็บ lead (รีวิว C3.9 S4 ก · X9) */
export const LEAD_RETENTION_CONFIRM_WORD = "ลดอายุเก็บ";

export const ERASE_SOURCES = ["REQUEST", "MEMBER", "RETENTION"] as const;
export type EraseSource = (typeof ERASE_SOURCES)[number];

export type EraseCounts = {
  emails: number;
  activities: number;
  recordings: number;
  files: number;
  webSessions: number;
  clicks: number;
  portal: number;
  proposals: number;
  notifications: number;
  customValues: number;
  records: number;
  consents: number;
  fileLinks: number;
  mergedContacts: number;
  partyAnonymised: boolean;
  memberErased: boolean;
  // CRM C3.9-fix ▸ ขอบเขตที่เพิ่มจากการล่าความปลอดภัย (H1–H4 · H8 · H9) ◂
  formSubmissions: number;
  aiMessages: number;
  kanban: number;
  auditScrubbed: number;
  exportsWithdrawn: number;
};

/** `followUp` (รีวิว C3.9 B3): ขั้นหลัง commit (ไฟล์บนที่เก็บ · คำขออนุมัติของพอร์ทัล · สมาชิกที่ผูก) — DONE = เสร็จในคำขอนี้ ·
 *  PENDING = ข้อมูลในฐานถูกลบแล้ว ส่วนที่เหลือทำต่อโดยตัวรับ `crm.contact.erased` (ส่งใหม่จนสำเร็จ) · null = ไม่ได้ลบรอบนี้ */
/** CRM C3.9-fix ▸ H5 (มติผู้คุมงาน): สมาชิกที่ผูกไว้ถูกลบตามกติกาของระบบสมาชิกเท่านั้น — `memberSkipped` = ผู้ลบไม่มีคีย์
 *  `member.customer.delete` (ผู้ติดต่อถูกลบ · สมาชิกไม่ถูกแตะ · OpsEvent WARN) · `memberPending` = ร้านตั้งสายอนุมัติ `member.erase`
 *  (ยื่นคำขอลบของระบบสมาชิกแล้ว รออนุมัติ) ◂ */
export type EraseResult = {
  contactId: string;
  partyId: string | null;
  erased: boolean;
  counts: EraseCounts | null;
  followUp: "DONE" | "PENDING" | null;
  memberSkipped: boolean;
  memberPending: boolean;
};
/** action ของหน้าจอบอกผลนี้เมื่อ followUp = PENDING (มติผู้คุมงาน C3.9 B3) */
export const ERASE_PENDING_MESSAGE = "ลบแล้ว · กำลังล้างข้อมูลที่เชื่อมโยง";
/** ชื่อ action ของแถว AuditLog ที่เป็นธง "ลบแล้ว" (รีวิว C3.9 S2 — ชื่อผู้ติดต่อเป็นแค่ป้ายแสดงผล) */
export const CRM_ERASE_AUDIT_ACTION = "crm.contact.erase";

export type ContactExportBundle = {
  exportedAt: string;
  /** CRM C5.5-fix9 (hunt-3 H3-2 · r2 M1): true = ทุกแถวของทุกตารางของคนนี้ (รวมสายที่ถูกรวม) อยู่ในไฟล์ · false = มีตารางถูกตัดที่เพดานขนาดไฟล์
   *  (`truncated`) หรือมีแถว/ค่าที่ผู้ขอมองไม่เห็น (`scope.limitedByRequesterVisibility`) หรือสายที่ถูกรวมยาวเกินเพดาน */
  complete: boolean;
  /** เฉพาะเมื่อไม่ครบ: ตารางที่ถูกตัด → จำนวนที่อยู่ในไฟล์ (แถวใหม่สุด) และยอดจริงของเขาในระบบ */
  truncated?: Record<string, { exported: number; total: number }>;
  /**
   * C5.5-fix9 r2 (review M1) — มีเมื่อขอบเขตของไฟล์ไม่ใช่ "ผู้ติดต่อคนนี้คนเดียว ทุกแถว":
   *   `mergedContactIds` = ผู้ติดต่อที่ถูกรวมเข้ามาในคนนี้ (ไฟล์รวมข้อมูลของพวกเขาแล้ว — ขอบเขตเดียวกับการลบ) · `mergedChainIncomplete` = สายยาวเกินเพดาน ·
   *   `limitedByRequesterVisibility` + `withheldTables` = ผู้ขอมองไม่เห็นบางแถว/บางค่า (ไม่อยู่ในไฟล์ · จำนวนอยู่ในแถว audit เท่านั้น)
   */
  scope?: { mergedContactIds?: string[]; mergedChainIncomplete?: true; limitedByRequesterVisibility?: true; withheldTables?: string[] };
  contact: Record<string, unknown>;
  /** แต่ละตารางเรียงคงที่ (ส่วนใหญ่ id ใหม่→เก่า · ความยินยอมเรียงตามเวลา) — ส่งออกซ้ำได้ไฟล์เดียวกัน */
  tables: Record<string, Record<string, unknown>[]>;
};

export type CrmExportStatus = "QUEUED" | "RUNNING" | "DONE" | "FAILED" | "EXPIRED";
export type CrmExportDto = {
  jobId: string;
  status: CrmExportStatus;
  format: CrmExportFormat | null;
  filename: string | null;
  rowCount: number;
  /** ลิงก์ชั่วคราว (≤ 15 นาที) ของ `/api/files/<id>` ที่ผูกกับผู้ขอ — ไม่มีที่อยู่ไฟล์จริง/โดเมน CDN (X10) */
  url: string | null;
  error: string | null;
  createdAt: string;
};

export type PurgeSummary = { emails: number; recordings: number; webSessions: number; exports: number; leadsErased: number; leadsWarned: number };

/** TOO_LARGE (C5.5-fix9 r2): การลบไม่เสร็จภายในเวลาของธุรกรรมเดียว — ยกเลิกทั้งหมด (ไม่มีอะไรถูกลบ) · OpsEvent ERROR + audit แถวล้มเหลวแล้ว */
/** CONFLICT (ใบ ง-E1) = สถานะของคำขอลบไม่ตรงกับคำสั่ง (ลบไปแล้ว · ไม่มีคำขอที่รออยู่) */
export type PrivacyErrorCode = "NOT_FOUND" | "FORBIDDEN" | "VALIDATION" | "CONFIRM_REQUIRED" | "TOO_LARGE" | "CONFLICT";
/**
 * C5.5-fix11 (review fix9-r2 R2-3): ธุรกรรม interactive ของ Prisma **หมดเวลา** เท่านั้น — P2028 ที่ข้อความเป็น "… cannot be executed on an expired
 * transaction" (คำสั่งหรือ commit หลังหมดเวลา · ข้อความของ transaction manager ใน @prisma/client runtime) · P2028 แบบอื่น (Transaction not found ·
 * rolled back · committed · ภายใน · "Unable to start a transaction" = รอ pool) ไม่ใช่ "ข้อมูลใหญ่เกิน" ⇒ false (ผู้เรียกโยนต่อเป็นความขัดข้องทั่วไป)
 * ตรวจแบบ duck-type (ไฟล์นี้บริสุทธิ์ — ไม่ import Prisma)
 */
export function isExpiredTransactionError(e: unknown): boolean {
  const code = e && typeof e === "object" && "code" in e ? (e as { code?: unknown }).code : null;
  const msg = e instanceof Error ? e.message : "";
  return code === "P2028" && /cannot be executed on an expired transaction/i.test(msg);
}

export class PrivacyError extends Error {
  readonly code: PrivacyErrorCode;
  constructor(code: PrivacyErrorCode, message: string) {
    super(message);
    this.name = "PrivacyError";
    this.code = code;
  }
}

// ───────────────────────── ระยะรอ 7 วันก่อนลบ (ใบ ง-E1) ─────────────────────────

/** ชนิดแถว `CrmImportJob` ของคำขอลบ — options/result ดูที่ `erase-wait.ts` */
export const CONTACT_ERASE_KIND = "CONTACT_ERASE";
/** คำขอที่ยังไม่จบ (คนยังรอลบ) · FAILED รวมด้วย: ลูกค้าขอลบไว้แล้วแต่ระบบลบไม่สำเร็จ — ต้องไม่กลับไปส่งข่าวสารหรือรวม/แปลงคนนี้ */
export const ERASE_OPEN_STATUSES = ["QUEUED", "RUNNING", "FAILED"] as const;
/** ยกเลิกได้ถึงสิ้นวันที่เท่านี้นับถัดจากวันที่ขอ (วันตามเวลาไทย) */
export const ERASE_WAIT_DAYS = 7;
/** เลยกำหนดเกินเท่านี้แล้วยังไม่ถูกลบ = "เลยกำหนด" (งานรายวันพลาดไปอย่างน้อยหนึ่งรอบ) */
export const ERASE_OVERDUE_MS = 48 * 3_600_000;
/** ห้ามใช้ชื่อ `crm.contact.erase` — ชื่อนั้นคือธง "ลบแล้ว" */
export const ERASE_REQUESTED_AUDIT_ACTION = "crm.contact.erase_requested";
export const ERASE_CANCELLED_AUDIT_ACTION = "crm.contact.erase_cancelled";

const TH_OFFSET_MS = 7 * 3_600_000;
/** เวลาที่ลบได้ = เที่ยงคืนไทยหลังสิ้นวันที่ 7 ถัดจากวันที่ขอ ⇒ ไม่มีทางน้อยกว่า 168 ชม. */
export function eraseDueAt(requestedAt: Date): Date {
  const th = new Date(requestedAt.getTime() + TH_OFFSET_MS);
  return new Date(Date.UTC(th.getUTCFullYear(), th.getUTCMonth(), th.getUTCDate() + ERASE_WAIT_DAYS + 1) - TH_OFFSET_MS);
}
/** วันตามเวลาไทย "YYYY-MM-DD": วันสุดท้ายที่ยกเลิกได้ และวันที่ลบ (เช้ามืด) */
export function eraseDays(dueAt: Date): { cancelUntil: string; eraseOn: string } {
  const day = (ms: number) => new Date(ms + TH_OFFSET_MS).toISOString().slice(0, 10);
  return { cancelUntil: day(dueAt.getTime() - 1), eraseOn: day(dueAt.getTime()) };
}

export type EraseRequestState = "WAITING" | "ERASING" | "FAILED";
export type EraseRequestDto = {
  requestId: string;
  contactId: string;
  state: EraseRequestState;
  requestedAt: string;
  /** วันสุดท้ายที่ยกเลิกได้ (สิ้นวัน · เวลาไทย) */
  cancelUntil: string;
  /** วันที่จะถูกลบ (เช้ามืด · เวลาไทย) */
  eraseOn: string;
  /** เวลาที่ลบได้ (UTC) */
  eraseAfter: string;
  /** ตอนขอมีสมาชิกผูกอยู่ · `memberWillErase` = ผู้ขอมีสิทธิ์ลบสมาชิก ⇒ ยื่นลบสมาชิกด้วยเมื่อถึงกำหนด */
  memberLinked: boolean;
  memberWillErase: boolean;
  overdue: boolean;
};
/**
 * คำขอ + ผู้ขอ (ชื่อที่เป็นอีเมลถูกปิดแล้ว) + สภาพปัจจุบันของสมาชิก
 *   `memberLinked` ที่นี่ = **ตอนนี้** ผูกสมาชิกอยู่ไหม · `memberWillErase` = การลบครั้งนี้จะรวมสมาชิกจริงไหม: สิทธิ์ของผู้ขอตัดสินตอนขอ (ไม่ยกระดับทีหลัง) และสมาชิกที่จดไว้ตอนขอต้องยังผูกอยู่ ·
 *   `memberEraseNeedsApproval` = ส่วนของสมาชิกต้องผ่านสายอนุมัติของร้านก่อน ตามการตั้งค่าตอนนี้ (เป็นจริงได้เฉพาะเมื่อ `memberWillErase`)
 */
export type EraseRequestInfo = EraseRequestDto & { requestedById: string | null; requestedByName: string | null; memberEraseNeedsApproval: boolean };
export type EraseRequestListItem = EraseRequestInfo & { contactName: string };
/** สิ่งที่จะเกิดถ้าคนนี้กดขอลบตอนนี้ (แผ่นยืนยันแสดงก่อนกด) */
export type ErasePreview = Pick<EraseRequestInfo, "cancelUntil" | "eraseOn" | "memberLinked" | "memberWillErase" | "memberEraseNeedsApproval">;
export type DueErasureSummary = { claimed: number; erased: number; skipped: number; retried: number; failed: number; overdue: number; cutOff: boolean };

/** ด่านยืนยัน + เหตุผลของการลบ (ลบทันที · ขอลบ) — คืนเหตุผลที่ตัดช่องว่างแล้ว */
export function confirmedEraseReason(confirm: unknown, reason: unknown): string {
  if (confirm !== true) throw new PrivacyError("CONFIRM_REQUIRED", "การลบข้อมูลส่วนบุคคลย้อนกลับไม่ได้ — ติ๊กยืนยันก่อนแล้วลองอีกครั้ง");
  const why = typeof reason === "string" ? reason.trim() : "";
  if (why.length < PRIVACY_REASON_MIN) throw new PrivacyError("VALIDATION", `ใส่เหตุผลของการลบอย่างน้อย ${PRIVACY_REASON_MIN} ตัวอักษร (เช่น "ลูกค้าขอลบข้อมูลทางอีเมล") เพื่อเก็บเป็นหลักฐาน`);
  if (why.length > PRIVACY_REASON_MAX) throw new PrivacyError("VALIDATION", `เหตุผลยาวเกิน ${PRIVACY_REASON_MAX} ตัวอักษร — ย่อให้สั้นลงแล้วลองใหม่`);
  return why;
}

/** ป้ายไทยของตารางในชุดส่งออก (หน้าจอ + หัวตารางใน CSV) */
export const EXPORT_TABLE_LABEL: Readonly<Record<string, string>> = Object.freeze({
  CrmContact: "ผู้ติดต่อ",
  CrmCompany: "บริษัท",
  CrmCompanyContact: "บริษัทของผู้ติดต่อ",
  CrmContactConsent: "ความยินยอม",
  CrmDeal: "ดีล",
  CrmActivity: "กิจกรรม",
  CrmEmailMessage: "อีเมล (หัวจดหมาย)",
  CrmWebSession: "การเข้าชมเว็บ",
  CrmWebEvent: "เหตุการณ์การเข้าชมเว็บ",
  CrmTrackedClick: "การกดลิงก์ติดตาม",
  CrmPortalAccess: "สิทธิ์พอร์ทัล",
  CrmPortalRequest: "คำขอผ่านพอร์ทัล",
  CrmScoreLog: "ประวัติคะแนน",
  CrmSequenceEnrollment: "ลำดับการติดตาม",
  CustomRecord: "ข้อมูลกำหนดเอง",
  CustomRecordValue: "ค่าฟิลด์กำหนดเอง",
  CrmFileLink: "ไฟล์แนบ",
  FormSubmission: "คำตอบฟอร์มบนเว็บ", // CRM C3.9-fix ▸ H1 ◂
});
