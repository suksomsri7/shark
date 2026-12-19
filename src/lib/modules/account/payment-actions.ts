"use server";

import { screenAck, withScreenLegal } from "./legal-gate";
import type { LegalAckRequired, LegalWarning } from "@/lib/core/settings/legal/warnings";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { AccountDocType } from "@prisma/client";
import { loadAccountSystem } from "./guard";
import { assertAccountCan, writeAudit, assertAccountCanDoc, assertAccountCanDocId } from "./access";
// 🔴 ไฟล์นี้ **ไม่ import prisma** — ทุกการแตะ DB ผ่านชั้น payment/service/expense (fitness F5)
import {
  approveReceiptWithPayments,
  paymentPanelData,
  recordPayments,
  voidPaymentAny,
  type PaymentDraft,
  type PaymentPanelData,
} from "./payment";
import { listDeductibleDeposits, setDocDeposits, refundDeposit, forfeitDeposit } from "./service";
import { listDeductiblePaidDeposits, setExpenseDocDeposits } from "./expense";
import { editorDetailPath } from "./doc-editor-config";
// WO 5.5 — ลิงก์ชำระเงิน / QR PromptPay
import {
  createPaymentRequest,
  confirmStaticPaymentRequest,
  cancelPaymentRequest,
  type PaymentRequestView,
} from "./payment-request";
import { listFinanceAccounts } from "./finance";
import { CANCEL_REASON_REQUIRED_TH } from "./cancel-reason"; // ACC T4.4 ◂

// ─────────────────────────────────────────────────────────────
// payment-actions.ts — server actions ของส่วน D (เงินมัดจำ) และ F (รับชำระ/บันทึกจ่าย) · WO 1.4
//
// กติกาความปลอดภัยที่ทุก action ต้องทำ **ตามลำดับนี้เสมอ** (เหมือน editor-actions.ts):
//   1) loadAccountSystem(systemId)  → ผูก tenant + ยืนยันว่าระบบนี้เป็น ACCOUNT ของ tenant ที่ล็อกอิน
//   2) assertAccountCan(auth, …)    → สิทธิ์ (`account.payment.record` / `.void` / `account.doc.create`)
//   3) ทุก query ผูก { tenantId, systemId } — id จาก client เป็นแค่ "คำขอ"
//   4) ตัวเลขทั้งหมดคำนวณ/ตรวจใหม่ฝั่ง server (ยอดคงเหลือ · เพดานมัดจำ · ยอดเกิน)
// ─────────────────────────────────────────────────────────────

const trim = (v: unknown, max: number) => String(v ?? "").trim().slice(0, max);
import { accountDocHrefFor } from "./doc-links";

export type DepositOption = {
  id: string;
  docNo: string | null;
  issueDate: string;
  available: number;
  appliedHere: number;
};

/** รายการใบมัดจำที่ยังหักได้ของผู้ติดต่อนี้ (modal "+ เลือกเงินมัดจำ" §5.2 D) */
export async function listDepositOptionsAction(
  systemId: string,
  docType: string,
  contactId: string,
  docId?: string,
): Promise<DepositOption[]> {
  const { auth, tenantId } = await loadAccountSystem(trim(systemId, 40));
  assertAccountCanDoc(auth, "account.doc.create", trim(docType, 40)); // audit 1214 รอบ 2 (A) ▸ ตามฝั่งของเอกสาร ◂
  const cid = trim(contactId, 40);
  if (!cid) return [];
  const dt = trim(docType, 40) as AccountDocType;
  const id = docId ? trim(docId, 40) : undefined;
  const rows =
    dt === "PURCHASE" || dt === "EXPENSE"
      ? (await listDeductiblePaidDeposits(tenantId, systemId, cid, id)).map((d) => ({
          id: d.id,
          docNo: d.docNo,
          issueDate: d.issueDate.toISOString().slice(0, 10),
          available: d.available,
          appliedHere: d.appliedHere,
        }))
      : (await listDeductibleDeposits(tenantId, systemId, cid, id)).map((d) => ({
          id: d.id,
          docNo: d.docNo,
          issueDate: d.issueDate.toISOString().slice(0, 10),
          available: d.available,
          appliedHere: d.appliedHere,
        }));
  return rows;
}

/** บันทึก "หักเงินมัดจำ" ของร่าง (หลายใบ · บางส่วนได้) → คืนยอดใหม่ให้ฟอร์มอัปเดตบล็อกสรุป */
export async function setDepositsAction(
  systemId: string,
  docId: string,
  picks: { depositId: string; amountSatang: number }[],
): Promise<{ ok: true; depositDeducted: number; grandTotal: number } | { ok: false; reason: string }> {
  const sys = trim(systemId, 40);
  const { auth, tenantId } = await loadAccountSystem(sys);
  await assertAccountCanDocId(auth, "account.doc.create", { tenantId, systemId: sys }, trim(docId, 40)); // audit 1214 รอบ 2 (A) ▸ ตามฝั่งของเอกสาร ◂
  const id = trim(docId, 40);
  const clean = (Array.isArray(picks) ? picks : []).slice(0, 50).map((p) => ({
    depositId: trim(p.depositId, 40),
    amountSatang: Math.max(0, Math.round(Number(p.amountSatang) || 0)),
  }));
  // ชนิดเอกสารตัดสินจาก DB (ไม่เชื่อ client) — service/expense ตรวจซ้ำอีกชั้น
  const panel = await paymentPanelData(tenantId, sys, id);
  if (!panel) return { ok: false, reason: "ไม่พบเอกสาร" };
  const res =
    panel.docType === "PURCHASE" || panel.docType === "EXPENSE"
      ? await setExpenseDocDeposits(tenantId, sys, id, clean)
      : await setDocDeposits(tenantId, sys, id, clean);
  return res;
}

/** ข้อมูลตั้งต้นของแผง "รับชำระเงิน/บันทึกจ่าย" (ใช้ทั้งใน SlideOver และหน้าใบเสร็จ) */
export async function paymentPanelDataAction(systemId: string, docId: string): Promise<PaymentPanelData | null> {
  const sys = trim(systemId, 40);
  const { auth, tenantId } = await loadAccountSystem(sys);
  await assertAccountCanDocId(auth, "account.doc.view", { tenantId, systemId: sys }, trim(docId, 40)); // audit 1214 รอบ 2 (A) ▸ ตามฝั่งของเอกสาร ◂
  return paymentPanelData(tenantId, sys, trim(docId, 40));
}

export type RecordPaymentsActionResult =
  | { ok: true; status: string; outstanding: number; certNos: string[]; recorded: number; warnings?: LegalWarning[] }
  | { ok: false; reason: string; legal?: LegalAckRequired };

/** §5.2 F — บันทึกการรับชำระ/จ่ายหลายครั้งในคำสั่งเดียว */
export async function recordPaymentsAction(
  systemId: string,
  docId: string,
  payments: PaymentDraft[],
  idempotencyKey?: string,
  /** ACC T1.7 — รหัสคำเตือนที่ผู้ใช้ติ๊กยืนยัน (เดือนที่ยื่นแล้ว) */
  ackCodes: string[] = [],
): Promise<RecordPaymentsActionResult> {
  const sys = trim(systemId, 40);
  const { auth, tenantId, userId } = await loadAccountSystem(sys);
  assertAccountCan(auth, "account.payment.record");
  const id = trim(docId, 40);
  const rows = (Array.isArray(payments) ? payments : []).slice(0, 30);
  const res = await withScreenLegal(screenAck(ackCodes, userId), () =>
    recordPayments(tenantId, sys, id, rows, {
      userId,
      keyBase: idempotencyKey ? trim(idempotencyKey, 80) : null,
    }),
  );
  await writeAudit({
    tenantId,
    actorId: userId,
    action: "account.payment.record",
    targetType: "AccountDocument",
    targetId: id,
    after: res.ok ? { recorded: res.recorded, status: res.status, certNos: res.certNos } : { error: res.reason },
  });
  if (!res.ok) return res;
  revalidatePath(`/app/sys/${sys}/account`, "layout");
  return { ok: true, status: res.status, outstanding: res.outstanding, certNos: res.certNos, recorded: res.recorded, ...(res.warnings ? { warnings: res.warnings } : {}) };
}

/** §5.2 F — "อนุมัติใบเสร็จรับเงิน" พร้อมรายการรับชำระที่กรอกไว้ (ภาพ g2) */
export async function approveReceiptWithPaymentsAction(
  systemId: string,
  docId: string,
  payments: PaymentDraft[],
  idempotencyKey?: string,
  ackCodes: string[] = [],
): Promise<{ ok: true; docNo: string; certNos: string[]; href: string } | { ok: false; reason: string; legal?: LegalAckRequired }> {
  const sys = trim(systemId, 40);
  const { auth, tenantId, userId } = await loadAccountSystem(sys);
  assertAccountCan(auth, "account.doc.issue");
  assertAccountCan(auth, "account.payment.record");
  const id = trim(docId, 40);
  const res = await withScreenLegal(screenAck(ackCodes, userId), () =>
    approveReceiptWithPayments(tenantId, sys, id, (Array.isArray(payments) ? payments : []).slice(0, 30), {
      userId,
      keyBase: idempotencyKey ? trim(idempotencyKey, 80) : null,
    }),
  );
  await writeAudit({
    tenantId,
    actorId: userId,
    action: "account.doc.issue",
    targetType: "AccountDocument",
    targetId: id,
    after: res.ok ? { docNo: res.docNo, certNos: res.certNos } : { error: res.reason },
  });
  if (!res.ok) return res;
  revalidatePath(`/app/sys/${sys}/account`, "layout");
  return { ok: true, docNo: res.docNo, certNos: res.certNos, href: editorDetailPath(`/app/sys/${sys}/account`, "RECEIPT", id) };
}

/** §5.2 F — ยกเลิกการชำระ (reversal ไม่ลบ · ยกเลิกใบภาษีหัก ณ ที่จ่ายตาม · ถอยสถานะ) */
export async function voidPaymentV2Action(
  systemId: string,
  docId: string,
  paymentId: string,
  reason: string,
  ackCodes: string[] = [],
): Promise<{ ok: true } | { ok: false; reason: string; legal?: LegalAckRequired }> {
  const sys = trim(systemId, 40);
  const { auth, tenantId, userId } = await loadAccountSystem(sys);
  assertAccountCan(auth, "account.payment.void");
  const id = trim(docId, 40);
  const pid = trim(paymentId, 40);
  const why = trim(reason, 200);
  if (!why) return { ok: false, reason: CANCEL_REASON_REQUIRED_TH }; // ACC T4.4 (G2) ▸ เหตุผลต้องมี (เดิมเติม "ยกเลิกการชำระ" ให้เอง) ◂
  const res = await withScreenLegal(screenAck(ackCodes, userId), () => voidPaymentAny(tenantId, sys, id, pid, why));
  await writeAudit({
    tenantId,
    actorId: userId,
    action: "account.payment.void",
    targetType: "AccountDocumentPayment",
    targetId: pid,
    after: res.ok ? { ok: true, reason: why } : { error: res.reason },
  });
  if (res.ok) revalidatePath(`/app/sys/${sys}/account`, "layout");
  return res;
}

/** §3 ทำรายการ — "คืนมัดจำ" เวอร์ชัน `<form action>` สำหรับ ConfirmDialog บนหน้าเอกสาร */
export async function refundDepositFormAction(formData: FormData) {
  const systemId = trim(formData.get("systemId"), 40);
  const docId = trim(formData.get("id"), 40);
  const res = await refundDepositAction(systemId, docId, trim(formData.get("reason"), 200), { date: trim(formData.get("date"), 10), ack: formData.getAll("ack") });
  // ACCOUNT-FIX A3: เดิมต่อสตริง `docs/<docType>/<id>` ⇒ ใบมัดจำจ่าย (DEPOSIT_PAYMENT) ไป 404 (route จริง = `deposit-payment/<id>`)
  //   ⇒ ใช้ตัวสร้าง path กลางตามชนิดเอกสาร (ฝั่งรับ `docs/DEPOSIT_RECEIPT/<id>` · ฝั่งจ่าย `deposit-payment/<id>`)
  const docType = trim(formData.get("docType"), 40) as AccountDocType;
  const path = editorDetailPath(`/app/sys/${systemId}/account`, docType, docId);
  // ACC T2.4 ▸ ออกใบลดหนี้ ⇒ พาไปหน้าใบลดหนี้ที่เพิ่งออก ◂
  if (res.ok && "creditNoteId" in res && res.creditNoteId) redirect(editorDetailPath(`/app/sys/${systemId}/account`, "CREDIT_NOTE", res.creditNoteId));
  redirect(res.ok ? path : `${path}?err=${encodeURIComponent(res.reason)}`);
}

/** ACC T2.4 ▸ วันที่จากฟอร์ม (YYYY-MM-DD) → Date (UTC เที่ยงคืน แบบเดียวกับวันที่เอกสาร) · ว่าง/ผิด = null (service ใช้วันนี้) */
const formDay = (v: string | undefined) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? new Date(`${v}T00:00:00.000Z`) : null);

/** §3 ทำรายการ — "คืนมัดจำ" (DR/DP) · ACC T2.4: ใบรับมัดจำที่มีใบกำกับ = ใบลดหนี้ (วันที่ที่เลือก) · อื่น ๆ = กลับรายการ JV + ปิดใบ */
export async function refundDepositAction(
  systemId: string,
  docId: string,
  reason: string,
  extra: { date?: string; ack?: readonly unknown[] } = {},
) {
  const sys = trim(systemId, 40);
  const { auth, tenantId, userId } = await loadAccountSystem(sys);
  assertAccountCan(auth, "account.payment.void");
  const id = trim(docId, 40);
  const why = trim(reason, 200) || "คืนเงินมัดจำให้ผู้ติดต่อ";
  const res = await withScreenLegal(screenAck(extra.ack ?? [], userId), () => refundDeposit(tenantId, sys, id, why, { date: formDay(extra.date), createdById: userId }));
  await writeAudit({
    tenantId,
    actorId: userId,
    action: "account.payment.void",
    targetType: "AccountDocument",
    targetId: id,
    after: res.ok ? { refunded: res.refunded, reason: why, creditNoteId: "creditNoteId" in res ? res.creditNoteId : undefined } : { error: res.reason },
  });
  if (res.ok) revalidatePath(`/app/sys/${sys}/account`, "layout");
  return res;
}

/** ACC T2.4 ▸ "ริบมัดจำ" (ใบรับมัดจำที่รับครบ) — ค่าตั้ง deposit.forfeit (ค่าเริ่มไม่ออกใบลดหนี้ [U]) */
export async function forfeitDepositFormAction(formData: FormData) {
  const sys = trim(formData.get("systemId"), 40);
  const id = trim(formData.get("id"), 40);
  const { auth, tenantId, userId } = await loadAccountSystem(sys);
  assertAccountCan(auth, "account.payment.void");
  const why = trim(formData.get("reason"), 200) || "ริบเงินมัดจำ";
  const res = await withScreenLegal(screenAck(formData.getAll("ack"), userId), () => forfeitDeposit(tenantId, sys, id, why, { date: formDay(trim(formData.get("date"), 10)), createdById: userId }));
  await writeAudit({
    tenantId,
    actorId: userId,
    action: "account.deposit.forfeit",
    targetType: "AccountDocument",
    targetId: id,
    after: res.ok ? { forfeited: "forfeited" in res ? res.forfeited : 0, mode: "mode" in res ? res.mode : undefined, reason: why, creditNoteId: "creditNoteId" in res ? res.creditNoteId : undefined } : { error: res.reason },
  });
  const base = `/app/sys/${sys}/account`;
  if (res.ok) revalidatePath(base, "layout");
  if (res.ok && "creditNoteId" in res && res.creditNoteId) redirect(editorDetailPath(base, "CREDIT_NOTE", res.creditNoteId));
  const path = editorDetailPath(base, "DEPOSIT_RECEIPT", id);
  redirect(res.ok ? path : `${path}?err=${encodeURIComponent(res.reason)}`);
}

// ─────────────────────────────────────────────────────────────
// WO 5.5 · §0.3 ข้อ 5 — ลิงก์ชำระเงิน / QR PromptPay (หน้าเอกสาร)
// ด่านเดียวกับการรับชำระจริง: `account.payment.record` (สร้างลิงก์ = ตั้งใจจะรับเงิน)
// ─────────────────────────────────────────────────────────────

export type PaymentRequestActionResult =
  | { ok: true; request: PaymentRequestView; reused: boolean }
  | { ok: false; reason: string };

/** สร้าง (หรือคืนใบเดิม) ลิงก์+QR เก็บเงินของเอกสารนี้ — คืนค่าตรง ๆ ให้ modal ใช้ ไม่ redirect */
export async function createPaymentRequestAction(
  systemId: string,
  docId: string,
  financeId: string,
  expiresInDays?: number,
): Promise<PaymentRequestActionResult> {
  const sys = trim(systemId, 40);
  const { auth, tenantId, userId } = await loadAccountSystem(sys);
  assertAccountCan(auth, "account.payment.record");
  const res = await createPaymentRequest({ tenantId, systemId: sys }, trim(docId, 40), {
    financeId: trim(financeId, 40),
    expiresInDays,
    userId,
  });
  if (res.ok) revalidatePath(`/app/sys/${sys}/account`, "layout");
  return res;
}

/** ช่องทางที่ใช้รับเงินได้ (dropdown ในโมดัล) */
export async function listReceiveChannelsAction(
  systemId: string,
): Promise<{ id: string; name: string; hasPromptPay: boolean }[]> {
  const sys = trim(systemId, 40);
  const { auth, tenantId } = await loadAccountSystem(sys);
  assertAccountCan(auth, "account.payment.record");
  const rows = await listFinanceAccounts(tenantId, sys);
  return rows
    .filter((r) => r.useForReceive)
    .map((r) => ({ id: r.id, name: r.name, hasPromptPay: !!r.promptpayId }));
}

/** "ยืนยันรับเงินแล้ว" ของคำขอโหมด QR นิ่ง → บันทึกรับชำระ + JV เส้นทางเดียวกับ webhook */
export async function confirmPaymentRequestAction(formData: FormData): Promise<void> {
  const systemId = trim(formData.get("systemId"), 40);
  const requestId = trim(formData.get("requestId"), 40);
  const docType = trim(formData.get("docType"), 40);
  const docId = trim(formData.get("docId"), 40);
  const { auth, tenantId, userId } = await loadAccountSystem(systemId);
  assertAccountCan(auth, "account.payment.record");
  const res = await confirmStaticPaymentRequest({ tenantId, systemId }, requestId, { userId });
  // encode ค่าที่มาจากฟอร์ม — กันคนแก้ hidden field ให้ redirect ออกนอกเส้นทางที่ตั้งใจ
  const path = accountDocHrefFor(systemId, encodeURIComponent(docType), encodeURIComponent(docId)); // UR8
  if (res.ok) revalidatePath(`/app/sys/${systemId}/account`, "layout");
  redirect(res.ok ? `${path}?msg=${encodeURIComponent("บันทึกรับเงินแล้ว")}` : `${path}?err=${encodeURIComponent(res.reason)}`);
}

/** ยกเลิกลิงก์ที่ยังรอชำระ (ลิงก์ที่ส่งออกไปแล้วใช้ไม่ได้ทันที) */
export async function cancelPaymentRequestAction(formData: FormData): Promise<void> {
  const systemId = trim(formData.get("systemId"), 40);
  const requestId = trim(formData.get("requestId"), 40);
  const docType = trim(formData.get("docType"), 40);
  const docId = trim(formData.get("docId"), 40);
  const { auth, tenantId, userId } = await loadAccountSystem(systemId);
  assertAccountCan(auth, "account.payment.record");
  const res = await cancelPaymentRequest({ tenantId, systemId }, requestId, userId);
  const path = accountDocHrefFor(systemId, encodeURIComponent(docType), encodeURIComponent(docId)); // UR8
  if (res.ok) revalidatePath(`/app/sys/${systemId}/account`, "layout");
  redirect(res.ok ? `${path}?msg=${encodeURIComponent("ยกเลิกลิงก์แล้ว")}` : `${path}?err=${encodeURIComponent(res.reason)}`);
}
