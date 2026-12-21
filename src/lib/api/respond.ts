// respond.ts — ซองจดหมายกลางของ REST ทุกโมดูล (ยกเป็นของกลางตอน K1.15): สำเร็จ · ผิดพลาด · แปลง error ไทยเป็นรหัส
//
// สัญญาที่ผู้เรียกยึดได้ (ทั้งคู่มือ EN และสกิล AI อ่านจากที่เดียวกัน):
//   สำเร็จ  { data, page?, requestId }
//   ผิดพลาด { error: { code, message_th, message_en, hint?, details? }, requestId }
// ทุกคำตอบมีหัว `X-Request-Id` ตรงกับ `requestId` ในตัว body (ไว้ให้เจ้าของร้านอ้างเวลามาถาม)
//
// 🔴 ห้ามให้ข้อความดิบจากภายใน (Prisma / SDK / stack) หลุดถึงผู้เรียก — `mapError` กรองด้วย
//    `isSafeUserMessage` ของ errors.ts (ข้อความที่เราเขียนเองเป็นภาษาไทยเสมอ ⇒ ไม่มีไทย = ของนอก)

import { contentDisposition } from "@/lib/core/content-disposition";
import { randomBytes } from "node:crypto";
import { GENERIC_ACTION_FAILED, isSafeUserMessage, safeReason } from "@/lib/core/errors";
import { isLegalAckRequiredError, legalWarningsText, LEGAL_ACK_REASON_TH, type LegalWarning } from "@/lib/core/settings/legal/warnings";

/**
 * รหัส error ทั้งหมดของ REST — คู่มือ/OpenAPI/สกิล AI ของทุกโมดูลอ้างรายการนี้
 * 🔴 เก็บเป็น "ค่าจริง" ไม่ใช่แค่ type: generator ของ OpenAPI (WO A4) ต้องแจงเป็น enum ได้
 *    ⇒ เพิ่มรหัสใหม่ที่นี่ที่เดียว แล้วทั้ง type · enum ใน spec · ตารางในคู่มือ ขยับตามทันที
 */
export const API_ERROR_CODES = [
  "unauthorized",
  "key_expired",
  "system_required",
  "system_mismatch",
  "scope_missing",
  "invalid_json",
  "validation",
  "idempotency_required",
  "idempotency_conflict",
  "idempotency_in_progress",
  "confirm_required",
  // M1.11 — op ที่เป็นของ "ตัวลูกค้าเอง" (`/me/*` ของระบบสมาชิก) ต้องมี session ลูกค้า
  // ไม่ใช่คีย์ API ของร้าน ⇒ คีย์ที่ยิงมาได้ 401 พร้อมรหัสนี้ (ไม่ใช่ 403 scope_missing
  // ซึ่งจะทำให้ผู้เชื่อมต่อไล่เติม scope ไปเรื่อย ๆ ทั้งที่ไม่มี scope ไหนเปิดทางนี้ได้เลย)
  "customer_session_required",
  // M2.10 — ตรงกันข้ามกับตัวบน: **ลูกค้า** ถือ session อยู่จริง แต่ไปเรียก op ของร้าน
  // (อ่านแต้มของสมาชิกคนอื่น · ไล่รายชื่อสมาชิกทั้งร้าน) ⇒ 403 ไม่ใช่ 401 เพราะการล็อกอินใหม่ไม่ช่วย
  // และต้องไม่ใช่ `scope_missing` ซึ่งจะชวนให้ผู้เรียกไปไล่เติม scope ทั้งที่ไม่มี scope ไหนเปิดทางนี้
  "customer_scope",
  "not_found",
  "method_not_allowed",
  "rate_limited",
  "period_locked",
  "state_conflict",
  "duplicate",
  "forbidden",
  "unprocessable",
  "upstream_unavailable",
  // C5.5-fix1 (H55-1) — งานเขียนเริ่มไปแล้วแต่ฐานข้อมูล/เครือข่ายสะดุดกลางทาง ⇒ ไม่รู้ว่าบันทึกสำเร็จหรือไม่ · คีย์เดิมตอบรหัสนี้ซ้ำ
  //   (ไม่รันซ้ำ) จนหมดอายุ — ผู้เรียกต้องตรวจว่ารายการมีแล้วหรือยัง แล้วส่งใหม่ด้วยคีย์ใหม่
  "idempotency_outcome_unknown",
  // T0.4 — การกระทำมีคำเตือนตามกฎหมายที่ต้องกดยืนยันก่อน (ไม่ใช่การบล็อก) ⇒ 409 + `error.warnings[]` (รูปเดียวกับจอ/เลขา AI)
  //   ส่งซ้ำพร้อม `acknowledge: [code…]` ใน body (ใช้ Idempotency-Key เดิมได้ — ยังไม่ได้เขียนอะไร)
  "legal_ack_required",
  // HRAPI-0 — งานที่ต้องมี "คน" กดยืนยันในแอปเสมอ (เงินเดือน · แบบยื่น · ย้อนกลับไม่ได้): คีย์ API เรียก REST ตรงไม่ได้ ใช้เครื่องมือ MCP เสนอแทน
  "human_confirmation_required",
  // HRAPI-0 — op ของ "ตัวพนักงานเอง" (`/me/*`): คีย์ API ไม่ใช่คน จึงไม่มีสิทธิ์ใดเปิดทางนี้ได้
  "person_required",
] as const;

export type ApiErrorCode = (typeof API_ERROR_CODES)[number];

export type ApiErrorDetail = { path: string; message: string };

const JSON_HEADERS = { "content-type": "application/json; charset=utf-8" } as const;

/** requestId ของคำขอ — `req_` + 16 hex (ผู้เรียกยกไปแปะในตั๋วแจ้งปัญหาได้เลย) */
export function newRequestId(): string {
  return `req_${randomBytes(8).toString("hex")}`;
}

function jsonResponse(body: unknown, status: number, requestId: string, headers?: Record<string, string>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...JSON_HEADERS, "X-Request-Id": requestId, ...(headers ?? {}) },
  });
}

// ── ซองแบ่งหน้า (WO B1) ────────────────────────────────────────────────────
//
// ปัญหา: handler บางตัวต้องคืน "ของระดับบนสุด" นอกจาก `data` (page ของรายการ · tabCounts ของแท็บ)
// แต่ลายเซ็นของ handler คืน `unknown` ตัวเดียว ⇒ ต้องมีวิธีบอก dispatch ว่า "ก้อนนี้คือซอง ไม่ใช่ data"
// วิธีที่เลือก: marker เป็น **symbol** ไม่ใช่คีย์สตริง — เพราะ symbol ไม่ถูก `JSON.stringify` เก็บ
// ⇒ ต่อให้มีบั๊กปล่อยซองดิบออกไป ผู้เรียกก็ไม่เห็นคีย์ประหลาด และ handler ที่คืน object ธรรมดา
//   (เช่น `{ ok: true }` ของ /ping) ไม่มีทางชนกับ marker โดยบังเอิญ
export const ENVELOPE = Symbol("shark.api.envelope");

export type PagedInfo = {
  page: number;
  pageSize: number;
  pageCount: number;
  total: number;
  hasMore: boolean;
};

export type ApiEnvelope = {
  [ENVELOPE]: true;
  data: unknown;
  page?: PagedInfo;
  extra?: Record<string, unknown>;
};

/** ให้ handler คืนแบบนี้เมื่อต้องส่ง `page` (และฟิลด์ระดับบนสุดอื่น ๆ) — dispatch จะแกะเอง */
export function paged(data: unknown, page: PagedInfo, extra?: Record<string, unknown>): ApiEnvelope {
  return { [ENVELOPE]: true, data, page, ...(extra ? { extra } : {}) };
}

/**
 * ซองที่มีฟิลด์ระดับบนสุดเสริม แต่ **ไม่ใช่รายการแบ่งหน้า** (WO B3 — เช่น `groups`/`totalSatang`
 * ของ `finance-accounts.list`) ⇒ ไม่มี `page` ในคำตอบเลย (ต่างจาก `paged()` ที่มี `page` เสมอ)
 */
export function withExtra(data: unknown, extra: Record<string, unknown>): ApiEnvelope {
  return { [ENVELOPE]: true, data, extra };
}

function isEnvelope(v: unknown): v is ApiEnvelope {
  return typeof v === "object" && v !== null && (v as Record<symbol, unknown>)[ENVELOPE] === true;
}

/** ผลลัพธ์จาก handler → ชิ้นส่วนของซอง (ค่าธรรมดา = data ล้วน) */
export function unwrapEnvelope(v: unknown): { data: unknown; page?: PagedInfo; extra?: Record<string, unknown> } {
  return isEnvelope(v) ? { data: v.data, page: v.page, extra: v.extra } : { data: v };
}

/** body ของซองสำเร็จ (แยกออกมาเพราะ idempotency ต้องเก็บลง DB ไว้ตอบซ้ำ) */
export function okBody(
  data: unknown,
  requestId: string,
  extra: { page?: unknown; extra?: Record<string, unknown> } = {},
): Record<string, unknown> {
  const body: Record<string, unknown> = { data };
  if (extra.page !== undefined) body.page = extra.page;
  // ฟิลด์เสริมระดับบนสุด (เช่น tabCounts) — ห้ามทับ data/page/requestId
  for (const [k, v] of Object.entries(extra.extra ?? {})) {
    if (k === "data" || k === "page" || k === "requestId") continue;
    body[k] = v;
  }
  body.requestId = requestId;
  return body;
}

/** ซองสำเร็จ — `page` ใส่เฉพาะ endpoint ที่แบ่งหน้า */
export function ok(
  data: unknown,
  requestId: string,
  extra: { page?: unknown; extra?: Record<string, unknown>; headers?: Record<string, string> } = {},
): Response {
  return jsonResponse(okBody(data, requestId, extra), 200, requestId, extra.headers);
}

/** body ของซองผิดพลาด (แยกออกมาเพราะ idempotency ต้องเก็บลง DB ไว้ตอบซ้ำ) */
export function failBody(
  code: ApiErrorCode,
  message_th: string,
  message_en: string,
  requestId: string,
  extra: { hint?: string; details?: ApiErrorDetail[]; warnings?: LegalWarning[] } = {},
): Record<string, unknown> {
  const error: Record<string, unknown> = { code, message_th, message_en };
  if (extra.hint) error.hint = extra.hint;
  if (extra.details) error.details = extra.details;
  if (extra.warnings) error.warnings = extra.warnings;
  return { error, requestId };
}

// ── CSV (WO B3) ────────────────────────────────────────────────────────────
//
// op ที่ประกาศ `csv` ใน registry ตอบ CSV แทน JSON เมื่อ `Accept` มี `text/csv` — ใช้ที่เดียว (dispatch.ts)
// BOM `﻿` นำหน้าเสมอ (Excel เปิดไฟล์ UTF-8 ที่มีอักษรไทยได้ถูกต้อง) · แนบเป็นไฟล์ดาวน์โหลด
const CSV_BOM = "﻿";

/** ซอง CSV — `body` มาจาก `op.csv(ctx, data)` แล้ว (ไม่ใส่ BOM ซ้ำถ้ามีอยู่แล้ว) */
export function csvResponse(body: string, filename: string, requestId: string): Response {
  const withBom = body.startsWith(CSV_BOM) ? body : CSV_BOM + body;
  return new Response(withBom, {
    status: 200,
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": contentDisposition(filename, { fallback: "export.csv" }),
      "X-Request-Id": requestId,
    },
  });
}

/** header `Accept` บอกว่าอยากได้ CSV ไหม — เทียบแบบหลวม (คนอาจส่ง "text/csv" ปนกับตัวรับอื่น) */
export function wantsCsv(req: Request): boolean {
  return /text\/csv/i.test(req.headers.get("accept") ?? "");
}

/** ซองผิดพลาด */
export function fail(
  status: number,
  code: ApiErrorCode,
  message_th: string,
  message_en: string,
  requestId: string,
  extra: { hint?: string; details?: ApiErrorDetail[]; headers?: Record<string, string> } = {},
): Response {
  return jsonResponse(failBody(code, message_th, message_en, requestId, extra), status, requestId, extra.headers);
}

export type MappedError = {
  status: number;
  code: ApiErrorCode;
  message_th: string;
  message_en: string;
  /** มีเฉพาะเมื่อ handler โยน `ApiError` ที่ระบุมาเอง — ผู้เรียกเห็นเป็น `error.hint` */
  hint?: string;
  /** ช่องที่ผิดรายตัว — มีเฉพาะเมื่อ handler โยน `ApiError` ที่แนบ `details` มา */
  details?: ApiErrorDetail[];
  /** T0.4 — คำเตือนกฎหมายที่ต้องยืนยัน (มีเฉพาะรหัส `legal_ack_required`) */
  warnings?: LegalWarning[];
};

/**
 * error ที่ handler ต้องการชี้ status/code ตรง ๆ (WO B2 — DBD ไม่มีกุญแจ/ล่ม ⇒ 503 `upstream_unavailable`,
 * ไม่ใช่ 422 ทั่วไปที่ `mapError` เดาจากคำไทย) · `mapError` มองหาชนิดนี้ก่อนสิ่งอื่นเสมอ
 */
// CRM C5.5 ▸ RV-2 (มติผู้คุมงาน r2): สัญญาณชัดเจนจาก "ผู้โยน" ว่า error นี้เกิด **ก่อนเขียนอะไรเลย** — `withIdempotency` ปล่อยการจอง
//   ของคำตอบ 409/429/503 ที่โยนออกมาก็ต่อเมื่อมีธงนี้เท่านั้น (ไม่มีธง = เก็บ + ตอบซ้ำคำตอบเดิม เพราะงานอาจเขียนไปแล้ว —
//   เช่น `deals.reassign` ยื่นคำขออนุมัติแล้วจึงโยน 409 approval_required) · ใส่ธงเฉพาะจุดที่พิสูจน์ได้ว่าไม่มีการเขียนก่อนหน้า
const NOTHING_WRITTEN = new WeakSet<object>();
/** ติดธง "ยังไม่ได้เขียนอะไร" ให้ error (คืนตัวเดิม) — ใช้ตรงจุดโยนที่พิสูจน์ได้ว่าอยู่ก่อนการเขียนทุกอย่าง */
export function nothingWritten<E extends object>(e: E): E {
  NOTHING_WRITTEN.add(e);
  return e;
}
export function isNothingWritten(e: unknown): boolean {
  // T0.4: ด่านคำเตือนกฎหมายโยนก่อนเขียน (หรือในธุรกรรมที่ rollback) เสมอ ⇒ ยังไม่ได้เขียนอะไร
  return typeof e === "object" && e !== null && (NOTHING_WRITTEN.has(e) || isLegalAckRequiredError(e));
}
// ◂ CRM C5.5

export class ApiError extends Error {
  readonly status: number;
  readonly code: ApiErrorCode;
  readonly message_th: string;
  readonly message_en: string;
  /**
   * ทางออกที่ทำได้ทันทีเมื่อมีทางเดียวชัด ๆ (WO C1 — เช่น 409 `duplicate` บอก id ของใบเดิม
   * ที่ `refType`/`refId` ชุดนี้สร้างไว้แล้ว ⇒ ผู้เรียกไปอ่านใบนั้นต่อได้โดยไม่ต้องค้นเอง)
   */
  readonly hint?: string;
  /**
   * ช่องที่ผิดเป็นรายตัว (WO D2) — บริการฝั่งบัญชีคืน `fields: { code: "...", name: "..." }` มาแล้ว
   * ⇒ ต้องส่งต่อให้ผู้เรียกเห็นเป็น `error.details[{ path, message }]` แบบเดียวกับที่ zod ให้
   *   ไม่งั้นแอปที่ยิงมาไม่รู้ว่าต้องแก้ช่องไหน (ข้อความรวมบอกได้แค่ว่า "มีบางอย่างผิด")
   */
  readonly details?: ApiErrorDetail[];
  /** T0.4 — คำเตือนกฎหมายที่ต้องยืนยัน (ใช้กับรหัส `legal_ack_required`) */
  readonly warnings?: LegalWarning[];
  constructor(
    status: number,
    code: ApiErrorCode,
    message_th: string,
    message_en: string,
    hint?: string,
    details?: ApiErrorDetail[],
    warnings?: LegalWarning[],
  ) {
    super(message_en);
    this.status = status;
    this.code = code;
    this.message_th = message_th;
    this.message_en = message_en;
    this.hint = hint;
    this.details = details;
    this.warnings = warnings;
  }
}

/**
 * T0.4 — คำเตือนกฎหมายที่ต้องกดยืนยัน → 409 `legal_ack_required` (ติดธง "ยังไม่ได้เขียนอะไร" ⇒ ส่งซ้ำด้วยคีย์เดิมได้)
 * รูป `error.warnings[]` = LegalWarning ของทะเบียนกลาง (ชุดเดียวกับจอและเลขา AI)
 */
export function legalAckApiError(warnings: LegalWarning[]): ApiError {
  return nothingWritten(
    new ApiError(
      409,
      "legal_ack_required",
      `${LEGAL_ACK_REASON_TH}: ${legalWarningsText(warnings)}`,
      "This action has legal warnings that must be acknowledged first. Show them to the user, then resend with `acknowledge` listing the warning codes.",
      `ส่งซ้ำพร้อม acknowledge: [${warnings.map((w) => `"${w.code}"`).join(", ")}] เมื่อผู้ใช้รับทราบแล้ว`,
      undefined,
      warnings,
    ),
  );
}

/** ข้อความไทยกลางเมื่อ error ไม่ปลอดภัยพอจะโชว์ (กันข้อความเทคนิครั่ว) */
const GENERIC_TH = GENERIC_ACTION_FAILED;
const GENERIC_EN = "The request could not be processed.";

/** status ที่โมดูลประกาศเองได้ → รหัสในซอง (ตัวอื่นให้ตกไปทางเดาจากข้อความเหมือนเดิม) */
const STATUS_CODE: Record<number, ApiErrorCode | undefined> = {
  403: "forbidden",
  404: "not_found",
  409: "state_conflict",
};

const STATUS_EN: Record<number, string | undefined> = {
  403: "This API key is not allowed to do that.",
  404: "The requested resource was not found.",
  409: "The record is not in a state that allows this operation.",
};

function isZodError(e: unknown): boolean {
  if (typeof e !== "object" || e === null) return false;
  const o = e as { name?: unknown; issues?: unknown };
  return o.name === "ZodError" || Array.isArray(o.issues);
}

/** C5.4 (hunter H3): รหัส Prisma ที่แปลว่า "ลองใหม่แล้วอาจผ่าน" ไม่ใช่ "ข้อมูลผิด" */
const TRANSIENT_PRISMA_CODES = new Set(["P1001", "P1002", "P1008", "P1017", "P2024", "P2028", "P2034"]);
const TRANSIENT_NET_CODES = new Set(["ECONNRESET", "ECONNREFUSED", "ETIMEDOUT", "EPIPE", "EAI_AGAIN", "UND_ERR_SOCKET", "UND_ERR_CONNECT_TIMEOUT"]);
export function isTransientInfraError(e: unknown, depth = 0): boolean {
  if (typeof e !== "object" || e === null || depth > 3) return false;
  const o = e as { code?: unknown; name?: unknown; cause?: unknown; errorCode?: unknown };
  const code = typeof o.code === "string" ? o.code : typeof o.errorCode === "string" ? o.errorCode : "";
  if (TRANSIENT_PRISMA_CODES.has(code) || TRANSIENT_NET_CODES.has(code)) return true;
  if (o.name === "PrismaClientInitializationError") return true;
  return o.cause !== undefined ? isTransientInfraError(o.cause, depth + 1) : false;
}

/**
 * error จากชั้น service (ข้อความไทยที่เราเขียนเอง) → status + รหัสที่ผู้เรียกแยกแยะได้
 *
 * กติกาการจับคำ (เรียงจากเฉพาะเจาะจงไปกว้าง — ลำดับนี้มีผลจริง):
 *   ขึ้นต้น "ไม่พบ"           → 404 not_found
 *   มี "ไม่มีสิทธิ์"           → 403 forbidden
 *   มี "ปิดแล้ว"/"ปิดงวด"/"ล็อก" → 409 period_locked
 *   มี "ร่าง"/"สถานะ"          → 409 state_conflict
 *   มี "ซ้ำ"                  → 409 duplicate
 *   ไทยอื่น ๆ                 → 422 unprocessable (ข้อความไทยเดิมส่งต่อได้)
 *   ไม่ใช่ไทย/ไม่รู้จัก         → 422 unprocessable + ข้อความไทยกลาง (ห้ามส่งของดิบออก)
 */
export function mapError(e: unknown): MappedError {
  if (e instanceof ApiError) {
    return {
      status: e.status,
      code: e.code,
      message_th: e.message_th,
      message_en: e.message_en,
      ...(e.hint ? { hint: e.hint } : {}),
      ...(e.details ? { details: e.details } : {}),
      ...(e.warnings ? { warnings: e.warnings } : {}),
    };
  }
  // T0.4 — service โยนคำเตือนที่ต้องยืนยันหลุดมาตรง ๆ (ทางที่ไม่ได้แปลงเป็น `{ ok:false, legal }`) → ซองเดียวกับ legalAckApiError
  if (isLegalAckRequiredError(e)) return mapError(legalAckApiError(e.warnings));
  if (isZodError(e)) {
    return {
      status: 422,
      code: "validation",
      message_th: "ข้อมูลที่ส่งมาไม่ถูกต้องตามรูปแบบที่กำหนด",
      message_en: "Request payload failed validation.",
    };
  }
  // C5.4 (hunter H3): ฐานข้อมูล/เครือข่ายสะดุดชั่วคราว (write conflict/deadlock · pool หมดเวลา · ต่อฐานไม่ได้ · connection reset)
  //   = 503 ให้ลองใหม่ — เดิมตกไปเป็น 422 "ข้อมูลไม่ถูกต้อง" แล้ว idempotency เก็บตอบซ้ำ 24 ชม. ⇒ คำขอที่ถูกต้องไม่เคยได้ทำ
  //   (503 ไม่ถูกเก็บ — ดู `isTransientStatus` ใน idempotency.ts) · ต้องเช็คก่อน status ที่ประกาศเองและก่อนตัวจับคำไทย
  if (isTransientInfraError(e)) {
    return {
      status: 503,
      code: "upstream_unavailable", // รหัสเดิมของ 503 (ไม่เพิ่มรหัสใหม่ในสัญญา)
      // C5.5-fix1 (H55-1): ตัวแปลงกลางไม่รู้ว่า error เกิด "ก่อน" หรือ "หลัง" งานเขียน commit ⇒ ห้ามบอกว่า "ยังไม่ได้บันทึก" ·
      //   คำขอเขียนที่มีคีย์กันซ้ำได้คำตอบเฉพาะทางจาก `withIdempotency` (ยังไม่เริ่ม = 503 ลองคีย์เดิม · เริ่มแล้ว = 409 outcome_unknown)
      message_th: "ระบบไม่ว่างชั่วคราว — กรุณาลองใหม่อีกครั้งในอีกสักครู่",
      message_en: "Temporarily unavailable. Please try again shortly.",
    };
  }
  const raw = e instanceof Error ? e.message : "";
  // error ของโมดูลที่ประกาศ `status` ของตัวเองมาแล้ว (เช่น `KanbanNotFoundError` 404 /
  // `KanbanForbiddenError` 403) — เชื่อค่าที่มันบอก ไม่ต้องเดาจากคำในข้อความ
  // 🔴 เชื่อเฉพาะเมื่อข้อความ "ปลอดภัย" (ไทย) เท่านั้น ⇒ error ของไลบรารีนอกที่บังเอิญมีฟิลด์ชื่อ
  //    เดียวกันจะไม่ถูกส่งข้อความดิบออกไป
  const declaredStatus = typeof e === "object" && e !== null ? (e as { status?: unknown }).status : undefined;
  if (typeof declaredStatus === "number" && isSafeUserMessage(raw) && STATUS_CODE[declaredStatus]) {
    return {
      status: declaredStatus,
      code: STATUS_CODE[declaredStatus]!,
      message_th: raw,
      message_en: STATUS_EN[declaredStatus]!,
    };
  }
  if (!isSafeUserMessage(raw)) {
    return { status: 422, code: "unprocessable", message_th: GENERIC_TH, message_en: GENERIC_EN };
  }
  const th = safeReason(e, GENERIC_TH);
  if (th.startsWith("ไม่พบ")) {
    return { status: 404, code: "not_found", message_th: th, message_en: "The requested resource was not found." };
  }
  if (th.includes("ไม่มีสิทธิ์")) {
    return { status: 403, code: "forbidden", message_th: th, message_en: "This API key is not allowed to do that." };
  }
  if (th.includes("ปิดแล้ว") || th.includes("ปิดงวด") || th.includes("ล็อก")) {
    return { status: 409, code: "period_locked", message_th: th, message_en: "The accounting period is closed or locked." };
  }
  if (th.includes("ร่าง") || th.includes("สถานะ")) {
    return { status: 409, code: "state_conflict", message_th: th, message_en: "The record is not in a state that allows this operation." };
  }
  if (th.includes("ซ้ำ")) {
    return { status: 409, code: "duplicate", message_th: th, message_en: "A conflicting record already exists." };
  }
  return { status: 422, code: "unprocessable", message_th: th, message_en: "The request could not be completed." };
}
