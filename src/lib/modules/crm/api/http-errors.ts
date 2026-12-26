// http-errors.ts — error ของชั้นบริการ CRM → รหัส REST ตามสัญญาใบ C1.10 (CONTRACT BLOCK "ERRORS" ของ qc-crm-c1.10)
//
// แกนกลาง (`mapError` ของ `@/lib/api/respond`) รู้จักแค่ 403/404/409 ที่โมดูลประกาศเอง + การเดาจากคำไทย
// ⇒ บริการของ CRM โยน error ที่มี `.code` ชัดเจนอยู่แล้ว (ContactsError · CompaniesError · DealsError · ActivitiesError ·
//   ObjectsError · VisibilityError · CrmForbiddenError · TeamError) — แปลที่นี่ที่เดียวให้ตรงสัญญา:
//     NOT_FOUND → 404 not_found · FORBIDDEN → 403 forbidden · VALIDATION → 422 validation (มติผู้คุมงาน C1.10 ข้อ 2) ·
//     DUPLICATE → 409 duplicate · CONFLICT/PARTIAL → 409 state_conflict · CONFIRM_REQUIRED → 409 confirm_required ·
//     RATE_LIMITED → 429 rate_limited (nothingWritten · C5.5-fix12 r2) ·
//     STAGE_REQUIREMENTS → 409 stage_requirements (+ รายการที่ขาดใน hint) · APPROVAL_REQUIRED → 409 approval_required (+ approvalRequestId)
// 🔴 ไม่แตะแกนกลาง: เปลี่ยนความหมายของ `mapError` = เปลี่ยนคำตอบของบัญชี/บอร์ดงาน/สมาชิกไปด้วย
// 🔴 รหัส 3 ตัวของ CRM (`stage_requirements` · `approval_required` · `crm_v2_disabled`) ยังไม่อยู่ใน `API_ERROR_CODES` ของแกน
//    (ไฟล์นั้นไม่ใช่ของใบนี้) ⇒ ประกาศเป็นรายการของโมดูลที่นี่ · คู่มือ/OpenAPI ของ CRM อ่านจาก `CRM_ERROR_CODES`

import { ApiError, nothingWritten, type ApiErrorCode, type ApiErrorDetail } from "@/lib/api/respond"; // CRM C5.5 ▸ RV-2 +nothingWritten ◂

/** รหัสเพิ่มเติมที่ REST ของ CRM ตอบได้ (นอกเหนือจากรหัสกลางของแกน) */
export const CRM_ERROR_CODES = ["stage_requirements", "approval_required", "crm_v2_disabled", "payload_too_large"] as const;
export type CrmErrorCode = ApiErrorCode | (typeof CRM_ERROR_CODES)[number];

/** error ของ REST CRM ที่ระบุ status/code เอง (รวมรหัสของโมดูล) */
export function crmApiError(status: number, code: CrmErrorCode, th: string, en: string, hint?: string, details?: ApiErrorDetail[]): ApiError {
  // รหัสของโมดูลเก็บในช่องเดียวกับรหัสกลาง — ซอง `{ error: { code } }` เป็นสตริงอยู่แล้ว
  return new ApiError(status, code as ApiErrorCode, th, en, hint, details);
}

const EN: Record<string, string> = {
  NOT_FOUND: "The requested CRM record was not found in this CRM system.",
  FORBIDDEN: "This API key or user is not allowed to do that in the CRM.",
  VALIDATION: "The request was understood but a value cannot be accepted.",
  DUPLICATE: "A conflicting CRM record already exists.",
  CONFLICT: "The record is not in a state that allows this operation.",
  PARTIAL: "The operation stopped part-way; part of it was saved.",
  CONFIRM_REQUIRED: "This operation needs confirm: true and a reason.",
  STAGE_REQUIREMENTS: "The deal is missing what the target stage requires.",
  APPROVAL_REQUIRED: "The change waits for approval; nothing was applied yet.",
  // CRM C2.11 ▸ รหัสของบริการชุดที่สอง (อีเมล · มอบหมาย · คะแนน) ◂
  EMAIL_BLOCKED: "The customer asked not to be contacted by e-mail, so nothing was sent.",
  NOT_CONFIGURED: "The shop has not finished setting this up yet, so the request cannot be carried out.",
  CRM_V2_DISABLED: "This CRM system still runs the previous version.",
  // CRM C3.9 ▸ เพดานของระบบ (`limits.ts` · CrmLimitError) ◂
  LIMIT: "This CRM system reached one of its limits, so nothing was saved.",
  // CRM C5.5-fix12 r2 ▸ RV12-1: ขอถี่ของคน (กรอกเบอร์/อีเมลผู้ติดต่อ) — ไม่ใช่เพดานของระบบ ◂
  RATE_LIMITED: "Too many attempts in a short time, so nothing was saved. Wait a few minutes and try again.",
};

function thai(m: unknown): string | null {
  return typeof m === "string" && /[ก-๙]/.test(m) ? m : null;
}

/** native C2b ▸ ข้อความถึงผู้ใช้ทาง API/แอปใช้คำว่า "สายงานขาย" — ชื่อที่ร้านตั้งเอง (อยู่ในเครื่องหมายคำพูด) ไม่ถูกแก้ · ข้อความของหน้าเว็บอยู่ในบริการ ไม่แตะ ◂ */
export function salesLineWord(th: string): string {
  return th.split('"').map((s, i) => (i % 2 ? s : s.replace(/ ?pipeline ?/gi, "สายงานขาย"))).join('"');
}

function codeOf(e: unknown): string | null {
  if (typeof e !== "object" || e === null) return null;
  const c = (e as { code?: unknown }).code;
  if (typeof c === "string" && c) return c;
  // error ของ engine ฟิลด์ (member facade) ไม่มี `.code` แต่ชื่อชนิดบอกความหมาย
  const n = e instanceof Error ? e.name : "";
  if (n === "MemberNotFoundError") return "NOT_FOUND";
  if (n === "MemberInputError") return "VALIDATION";
  if (n === "MemberForbiddenError" || n === "ForbiddenError") return "FORBIDDEN";
  if (n === "MemberConflictError") return "CONFLICT";
  return null;
}

/**
 * AUDIT-CLASS X2: error ใด ๆ จากบริการ CRM → `ApiError` ตามสัญญา (ไม่รู้จัก = ปล่อยผ่านให้ `mapError` ของแกนจัดการ —
 * ข้อความที่ไม่ใช่ไทยไม่มีวันหลุดถึงผู้เรียก)
 */
export function toCrmApiError(e: unknown): unknown {
  if (e instanceof ApiError) return e;
  const raw = thai(e instanceof Error ? e.message : null);
  const th = raw && salesLineWord(raw);
  const code = codeOf(e);
  if (!th || !code) return e;
  switch (code) {
    case "NOT_FOUND":
      return crmApiError(404, "not_found", th, EN.NOT_FOUND!);
    case "FORBIDDEN":
      return crmApiError(403, "forbidden", th, EN.FORBIDDEN!);
    case "VALIDATION":
      return crmApiError(422, "validation", th, EN.VALIDATION!);
    case "DUPLICATE":
      return crmApiError(409, "duplicate", th, EN.DUPLICATE!);
    case "CONFLICT":
    case "PARTIAL": {
      // native C2b ▸ `expected` ไม่ตรง: บอกค่าปัจจุบันใน hint (ซองของคำสั่งเขียนไม่เก็บ details) · ยังไม่ได้เขียนอะไร ◂
      const current = (e as { current?: unknown }).current;
      if (typeof current === "string" && current) return nothingWritten(crmApiError(409, "state_conflict", th, "The value was changed by someone else, so nothing was saved.", `current: ${current}`));
      return crmApiError(409, "state_conflict", th, EN[code]!);
    }
    // CRM C5.5 ▸ RV-2: รหัสที่ผู้โยนในบริการ CRM ใช้ "ก่อนเขียนอะไร" เสมอ (ด่านยืนยัน · ด่าน uiVersion ต้นบริการ · ด่านเงื่อนไขขั้น
    //   "ไม่เขียนอะไรเลย" deals.ts moveCore) ⇒ ติดธง nothingWritten ให้การจอง idempotency ถูกปล่อย · รหัสอื่น = เก็บ + ตอบซ้ำ ◂
    case "CONFIRM_REQUIRED":
      return nothingWritten(crmApiError(409, "confirm_required", th, EN.CONFIRM_REQUIRED!));
    // CRM C2.11 ▸ บริการอีเมล (`EmailError`) มีรหัสของตัวเองอีก 2 ตัว · มอบหมาย/คะแนนมี `CRM_V2_DISABLED`
    //   🔴 ไม่แปลที่นี่ = `mapError` ของแกนเดาไม่ออก ⇒ ผู้เรียกได้ 500 ทั้งที่เป็นสถานะปกติของร้าน
    //      (ยังไม่ตั้งค่าผู้ส่ง / ลูกค้าขอไม่รับอีเมล) — 500 ทำให้ผู้เชื่อมต่อ retry ทั้งที่ retry ไม่ช่วย ◂
    case "EMAIL_BLOCKED":
      return crmApiError(409, "state_conflict", th, EN.EMAIL_BLOCKED!);
    case "NOT_CONFIGURED":
      return crmApiError(409, "state_conflict", th, EN.NOT_CONFIGURED!);
    case "CRM_V2_DISABLED":
      return nothingWritten(crmApiError(409, "crm_v2_disabled", th, EN.CRM_V2_DISABLED!));
    // CRM C3.9 ▸ เกินเพดาน = สถานะของร้าน (409 · retry ไม่ช่วย) — ไม่ใช่ 500 ◂
    case "LIMIT":
      return crmApiError(409, "state_conflict", th, EN.LIMIT!);
    // CRM C5.5-fix12 r2 ▸ RV12-1: ขอถี่ = ปฏิเสธก่อนเขียนอะไร ⇒ 429 rate_limited + nothingWritten (แบบเดียวกับ portal-lane.ts · member/api/http-errors.ts)
    //   ⇒ การจอง idempotency ถูกปล่อย · คีย์เดิมลองใหม่ได้เมื่อพ้นเวลา (ไม่ตอบซ้ำคำปฏิเสธ) · hint บอกวินาทีที่ต้องรอ ◂
    case "RATE_LIMITED": {
      const sec = (e as { retryAfterSec?: unknown }).retryAfterSec;
      return nothingWritten(crmApiError(429, "rate_limited", th, EN.RATE_LIMITED!, typeof sec === "number" && Number.isFinite(sec) ? `retryAfterSec=${Math.max(1, Math.ceil(sec))}` : undefined));
    }
    case "STAGE_REQUIREMENTS": {
      const missing = Array.isArray((e as { missing?: unknown }).missing) ? ((e as { missing: unknown[] }).missing.filter((x): x is string => typeof x === "string")) : [];
      return nothingWritten(crmApiError(409, "stage_requirements", th, EN.STAGE_REQUIREMENTS!, missing.length ? `missing: ${missing.join(", ")}` : undefined,
        missing.map((m) => ({ path: m, message: "ต้องกรอกก่อนย้ายเข้าขั้นนี้" }))));
    }
    case "APPROVAL_REQUIRED": {
      const id = (e as { approvalRequestId?: unknown }).approvalRequestId;
      return approvalRequired(th, typeof id === "string" ? id : null);
    }
    default:
      return e;
  }
}

/** 409 approval_required — `hint` บอก id ของคำขออนุมัติ (ซองของ idempotency เก็บเฉพาะ hint ไม่เก็บ details) */
export function approvalRequired(th: string, approvalRequestId: string | null): ApiError {
  return crmApiError(409, "approval_required", th, EN.APPROVAL_REQUIRED!, approvalRequestId ? `approvalRequestId=${approvalRequestId}` : undefined);
}
