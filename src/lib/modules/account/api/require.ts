// require.ts — ด่านหน้าของทุกคำขอ REST บัญชี (WO A3 · แกนย้ายไป `src/lib/api/require.ts` ตอน K1.15)
//
// ไฟล์นี้เหลือแค่ "บัญชีต่อเข้าแกนกลางอย่างไร": ชนิดระบบ · ถังเพดานอัตรา · วิธีทำ actor · ข้อความไทย
// ลำดับด่านและตัวเลขทั้งหมดยังเป็นของเดิมทุกอย่าง (ข้อสอบ qc-account-api-* เฝ้าไว้)

import { requireApi, API_RATE_LIMITS, type ApiModuleConfig, type RequireResult } from "@/lib/api/require";
import type { ApiOp } from "@/lib/api/op";
import { fail, newRequestId } from "@/lib/api/respond";
import { tenantDb } from "@/lib/core/db";
import { accountKeyCreatorRefusal } from "../access";
import { accountApiKeyActor } from "./actor";
import { ensureJournalSequences } from "../gl";

export { API_RATE_LIMITS };
export type { RequireOk, RequireResult } from "@/lib/api/require";

/** บัญชีต่อเข้าแกน REST ของกลาง — ข้อความไทย/อังกฤษเป็นชุดเดิมของ WO A3 (ห้ามเปลี่ยนคำ) */
const ACCOUNT_API_BASE: ApiModuleConfig = {
  module: "account",
  systemType: "ACCOUNT",
  scopePrefix: "account.",
  rateNs: "acct",
  makeActor: accountApiKeyActor,
  messages: {
    keyExpiredTh: "คีย์ API หมดอายุแล้ว — กรุณาหมุนคีย์ใหม่ที่หน้าตั้งค่าบัญชี › การเชื่อมต่อ",
    keyExpiredEn: "This API key has expired. Rotate it from the accounting settings page.",
    systemMismatchTh: "สมุดบัญชีที่ระบุใช้กับคีย์นี้ไม่ได้",
    systemMismatchEn: "The requested accounting book is not available to this API key.",
    systemRequiredTh: "คีย์นี้ไม่ได้ผูกสมุดบัญชี — ต้องส่งส่วนหัว X-Shark-System บอกว่าจะทำงานกับสมุดเล่มไหน",
    systemRequiredEn: "This key is not bound to a book. Send the X-Shark-System header with the AppSystem id.",
    scopeMissingTh: "คีย์นี้ไม่มีสิทธิ์ทำรายการนี้",
    scopeMissingEn: "This API key does not have the scope required for this operation.",
    notFoundTh: "ไม่พบปลายทางนี้ใน API บัญชี",
    notFoundEn: "No API operation matches this path.",
  },
};

export const ACCOUNT_KEY_CREATOR_EN =
  "This API key is no longer usable: its scopes are wider than the current accounting permissions of the person who created it, or that person left the shop.";

/**
 * audit 1214 รอบ 2 (C6 · S-M5) — ด่านแกน (คีย์/เพดาน/scope) แล้วตามด้วย "คีย์ตายตามสิทธิ์ปัจจุบันของผู้ออก" ทุกคำขอ (REST + MCP ใช้ config นี้)
 *   แบบเดียวกับ CRM_API_CONFIG.altAuth (crmKeyCreatorStillEntitled) · เจ้าของร้าน/ผู้จัดการที่ออกคีย์ = ผ่านเสมอ (ถือทุกสิทธิ์บัญชี)
 */
export const ACCOUNT_API_CONFIG: ApiModuleConfig = {
  ...ACCOUNT_API_BASE,
  altAuth: async (req, op, requestId) => {
    const auth = await requireApi(req, op, ACCOUNT_API_BASE, requestId);
    if (!auth.ok || auth.actor.kind !== "apikey" || !auth.actor.keyId) return auth;
    const key = await tenantDb({ tenantId: auth.actor.tenantId }).apiKey.findFirst({ where: { id: auth.actor.keyId, tenantId: auth.actor.tenantId }, select: { createdById: true } });
    const why = await accountKeyCreatorRefusal({ tenantId: auth.actor.tenantId, createdById: key?.createdById ?? null, scopes: auth.actor.scopes });
    if (why) return { ok: false, response: fail(403, "forbidden", why, ACCOUNT_KEY_CREATOR_EN, requestId) };
    return auth;
  },
};

export async function requireAccountApi(
  req: Request,
  op: ApiOp,
  requestId: string = newRequestId(),
): Promise<RequireResult> {
  const r = await requireApi(req, op, ACCOUNT_API_CONFIG, requestId);
  // CRM C5.4-N r2 ▸ sequence เลขที่ใบสำคัญของสมุดเล่มนี้ สร้าง autocommit ก่อน handler เปิดธุรกรรมเงิน (จำต่อโปรเซส · ล้มไม่ขวาง) ◂
  if (r.ok) await ensureJournalSequences(r.actor.systemId);
  return r;
}
