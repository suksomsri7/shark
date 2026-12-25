// registry.ts — ทะเบียนกลางของทุก endpoint บัญชี + ตัวจับคู่ path (WO A3)
//
// 🔴 "ทะเบียนเดียว หลายทางออก": op ที่ลงทะเบียนที่นี่คือแหล่งความจริงเดียวของ
//    (1) REST `/api/v1/account/*`  (2) OpenAPI + คู่มือ EN (WO A4)  (3) tool ของสกิล AI (WO E1)
//    ⇒ เพิ่ม endpoint = เพิ่ม op ที่ไฟล์ `ops/*.ts` แล้วต่อเข้าทะเบียนนี้ที่เดียว
//    (บทเรียน outbox: เพิ่ม event แล้วลืมลงทะเบียน consumer = คิวตันเงียบ ๆ)

import { allowedMethodsIn, matchOpIn } from "@/lib/api/dispatch";
import type { ApiOp } from "./op";
import { CORE_OPS } from "./ops/core";
import { DOCUMENTS_READ_OPS } from "./ops/documents-read";
import { DOCUMENTS_WRITE_OPS } from "./ops/documents-write";
import { PAYMENTS_WRITE_OPS } from "./ops/payments-write";
import { CONTACTS_READ_OPS } from "./ops/contacts-read";
import { CONTACTS_WRITE_OPS } from "./ops/contacts-write";
import { PRODUCTS_READ_OPS } from "./ops/products-read";
import { PRODUCTS_WRITE_OPS } from "./ops/products-write";
import { FINANCE_READ_OPS } from "./ops/finance-read";
import { FINANCE_WRITE_OPS } from "./ops/finance-write";
import { GL_READ_OPS } from "./ops/gl-read";
import { GL_WRITE_OPS } from "./ops/gl-write";
import { SETTINGS_READ_OPS } from "./ops/settings-read";
import { RECONCILE_WRITE_OPS } from "./ops/reconcile-write";
import { FILES_WRITE_OPS } from "./ops/files-write";
import { IMPORT_OPS } from "./ops/import";
import { SETTINGS_WRITE_OPS } from "./ops/settings-write";
import { WEBHOOKS_OPS } from "./ops/webhooks";
import { COMPLIANCE_OPS } from "./ops/compliance"; // ACC T4.4 T4.5 T4.7 T4.8 (เลน 1) ◂
import { T5B_OPS } from "./ops/t5b"; // ACC T5.8–T5.11 (เลน 1) ◂
import { TAX_T5_OPS } from "./ops/tax-t5"; // ACC T5 (เลน 2) ◂
import { ETAX_OPS } from "./ops/etax"; // ACC T5.4 (เลน 2) ◂
import { T6A_OPS } from "./ops/t6a"; // ACC T6.5 T6.6 T6.7 T6.11 (เลน 2) ◂
import { ASSISTANT_T7_OPS } from "./ops/assistant-t7"; // ACC T7.3 T7.4 T7.6 T7.7 (เลน 1) ◂
import { ASSISTANT_DAILY_OPS } from "./ops/assistant-daily"; // ACC T7.5 (เลน 1) ◂
import { T6B_OPS } from "./ops/t6b"; // ACC T6.1 T6.3 T6.4 T6.8 T6.9 (เลน 2) ◂
import { T6C_OPS } from "./ops/t6c"; // ACC T6.13 T6.10 (งานปิดท้าย RUN ภาษี) ◂
import { AI_COVERAGE_OPS } from "./ops/ai-coverage"; // AI-COVERAGE (20 ธ.ค.) ▸ คิวลงบัญชี · PDF เอกสาร ◂
import { withDocSideGuard } from "./side-guard";
import { withRisk } from "@/lib/api/risk";
import { ACCOUNT_RISK } from "./risk-tiers";

export * from "./op";

/** ทุก op ของ API บัญชี — เรียงตามไฟล์ที่มา */
export const ACCOUNT_OPS: ApiOp[] = withRisk([
  ...CORE_OPS,
  ...DOCUMENTS_READ_OPS,
  ...DOCUMENTS_WRITE_OPS,
  ...PAYMENTS_WRITE_OPS,
  ...CONTACTS_READ_OPS,
  ...CONTACTS_WRITE_OPS,
  ...PRODUCTS_READ_OPS,
  ...PRODUCTS_WRITE_OPS,
  ...FINANCE_READ_OPS,
  ...FINANCE_WRITE_OPS,
  ...GL_READ_OPS,
  ...GL_WRITE_OPS,
  ...SETTINGS_READ_OPS,
  ...RECONCILE_WRITE_OPS,
  ...FILES_WRITE_OPS,
  ...IMPORT_OPS,
  ...SETTINGS_WRITE_OPS,
  ...WEBHOOKS_OPS,
  ...COMPLIANCE_OPS,
  ...T5B_OPS,
  ...TAX_T5_OPS,
  ...ETAX_OPS,
  ...T6A_OPS,
  ...ASSISTANT_T7_OPS,
  ...ASSISTANT_DAILY_OPS,
  ...T6B_OPS,
  ...T6C_OPS,
  ...AI_COVERAGE_OPS,
].map(withDocSideGuard), ACCOUNT_RISK); // audit 1214 รอบ 2 (A) ▸ op ที่ทำกับเอกสารใบเดียว: เอกสารฝั่งจ่ายต้องมีคีย์ฝั่งรายจ่าย (side-guard.ts) ◂

// ── การจับคู่ path (ตรรกะจริงอยู่แกนกลาง `src/lib/api/dispatch.ts` ตั้งแต่ K1.15) ──────────

/** หา op ที่ตรงทั้ง method และ path · เจอหลายตัว → เลือกตัวที่ "คงที่มากที่สุด" (param น้อยสุด) */
export function matchOp(method: string, segments: string[]): { op: ApiOp; params: Record<string, string> } | null {
  return matchOpIn(ACCOUNT_OPS, method, segments);
}

/** method ที่ path นี้รองรับ (ใช้ทำหัว `Allow` ของ 405) — [] = ไม่มี op ที่ path นี้เลย */
export function allowedMethods(segments: string[]): string[] {
  return allowedMethodsIn(ACCOUNT_OPS, segments);
}
