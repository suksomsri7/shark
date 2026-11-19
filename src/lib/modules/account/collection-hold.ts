// collection-hold.ts — ACC T7.9 (Job C) "พักการตามหนี้" ต่อเอกสาร (แทนธรรมเนียมป้าย "โต้แย้ง")
//
// ธงจริงบน AccountDocument (collectionHoldAt / collectionHoldById / collectionHoldReason · migration 20270112100000):
//   • เลขาตามหนี้ (`collectionsFollowUp`) ไม่เสนอส่งเตือนลูกค้าที่มีใบพัก — บอกเหตุผลแทน
//   • การเตือนชำระ (กติกาของเลน 2 · T6.1) อ่านได้ด้วย `isCollectionHeld` / `collectionHoldView` — ไฟล์นี้ไม่ส่งอะไรเอง
//   • อายุหนี้ "แสดง" ใบที่พัก (นับยอดตามเดิม + บอกจำนวนใบพัก) — ไม่ตัดออก เพราะยังเป็นลูกหนี้จริง
// ป้ายเดิม (`DISPUTE_TAGS` ใน assistant-daily.ts) ยังอ่านเป็นทางเข้ากันได้ย้อนหลังของร้านที่ติดป้ายไว้แล้ว
// ตั้ง/เลิกพัก = op `documents.collection-hold` / `documents.collection-hold.clear` (REST · เมนู ⋯ ของเอกสาร · ข้อเสนอของเลขา) · AuditLog ทุกครั้ง
import type { Prisma } from "@prisma/client";
import { tenantDb } from "@/lib/core/db";
import { publicNameOf } from "@/lib/core/phone-auth";
import { safeReason } from "./errors";

type Ctx = { tenantId: string; systemId: string };

/** ชนิดเอกสารที่ตามหนี้ได้ (ฝั่งขาย · มียอดค้างรับ) — ชุดเดียวกับเอกสารที่ระบบส่งเตือนชำระ */
export const COLLECTION_HOLD_DOC_TYPES = ["INVOICE", "BILLING_NOTE", "DEBIT_NOTE"] as const; // = PAYMENT_REMINDER_TYPES ของ service.ts (ไม่ import ไฟล์ใหญ่)

export type CollectionHoldFields = { collectionHoldAt: Date | null; collectionHoldById: string | null; collectionHoldReason: string | null };
export type CollectionHoldView = { reason: string; byId: string | null; at: string } | null;

/** ใบนี้พักการตามหนี้อยู่ไหม (บริสุทธิ์ · ใช้ได้ทั้งเลขา การเตือนชำระ และหน้าจอ) */
export function isCollectionHeld(d: Partial<CollectionHoldFields> | null | undefined): boolean {
  return !!d?.collectionHoldAt;
}

export function collectionHoldView(d: Partial<CollectionHoldFields> | null | undefined): CollectionHoldView {
  if (!d?.collectionHoldAt) return null;
  return { reason: d.collectionHoldReason ?? "", byId: d.collectionHoldById ?? null, at: d.collectionHoldAt.toISOString() };
}

export type SetHoldResult =
  | { ok: true; documentId: string; hold: CollectionHoldView; changed: boolean }
  | { ok: false; reason: string; code?: "NOT_FOUND" | "WRONG_TYPE" | "NOT_OPEN" | "VALIDATION" };

/** ตั้ง (hold=true + เหตุผล) หรือเลิก (hold=false) การพักตามหนี้ — ซ้ำค่าเดิม = ไม่เปลี่ยน (idempotent) */
export async function setCollectionHold(
  ctx: Ctx,
  documentId: string,
  input: { hold: boolean; reason?: string | null; actorId?: string | null; actorType?: "USER" | "API_KEY" | "SYSTEM" | "PLATFORM_USER" },
): Promise<SetHoldResult> {
  const reason = (input.reason ?? "").trim().slice(0, 300);
  if (input.hold && reason.length < 3) return { ok: false, code: "VALIDATION", reason: "ต้องระบุเหตุผลที่พักการตามหนี้ (อย่างน้อย 3 ตัวอักษร)" };
  try {
    return await tenantDb(ctx).$transaction(async (etx) => {
      const tx = etx as unknown as Prisma.TransactionClient;
      const d = await tx.accountDocument.findFirst({
        where: { id: documentId, tenantId: ctx.tenantId, systemId: ctx.systemId },
        select: { id: true, docType: true, status: true, voidedAt: true, collectionHoldAt: true, collectionHoldById: true, collectionHoldReason: true },
      });
      if (!d) return { ok: false as const, code: "NOT_FOUND" as const, reason: "ไม่พบเอกสาร" };
      if (!(COLLECTION_HOLD_DOC_TYPES as readonly string[]).includes(d.docType)) return { ok: false as const, code: "WRONG_TYPE" as const, reason: "พักการตามหนี้ได้เฉพาะใบแจ้งหนี้ ใบวางบิล และใบเพิ่มหนี้" };
      if (input.hold && (d.voidedAt || ["VOIDED", "CANCELLED", "PAID", "DRAFT"].includes(d.status))) return { ok: false as const, code: "NOT_OPEN" as const, reason: "พักการตามหนี้ได้เฉพาะใบที่ออกแล้วและยังค้างชำระ" };
      if (input.hold && d.collectionHoldAt && d.collectionHoldReason === reason) return { ok: true as const, documentId: d.id, hold: collectionHoldView(d), changed: false };
      if (!input.hold && !d.collectionHoldAt) return { ok: true as const, documentId: d.id, hold: null, changed: false };
      const next: CollectionHoldFields = input.hold
        ? { collectionHoldAt: d.collectionHoldAt ?? new Date(), collectionHoldById: input.actorId ?? null, collectionHoldReason: reason }
        : { collectionHoldAt: null, collectionHoldById: null, collectionHoldReason: null };
      await tx.accountDocument.update({ where: { id: d.id }, data: next });
      await tx.auditLog.create({
        data: {
          tenantId: ctx.tenantId,
          actorType: input.actorType ?? "USER",
          actorId: input.actorId ?? null,
          action: input.hold ? "account.document.collection_hold" : "account.document.collection_hold_clear",
          targetType: "AccountDocument",
          targetId: d.id,
          before: { holdAt: d.collectionHoldAt?.toISOString() ?? null, reason: d.collectionHoldReason } as object,
          after: { holdAt: next.collectionHoldAt?.toISOString() ?? null, reason: input.hold ? reason : null, ...(input.hold ? {} : { clearReason: reason || null }) } as object,
        },
      });
      return { ok: true as const, documentId: d.id, hold: collectionHoldView(next), changed: true };
    });
  } catch (e) {
    return { ok: false, reason: safeReason(e, "บันทึกการพักการตามหนี้ไม่สำเร็จ") };
  }
}

/** ใบนี้ตั้งพักได้ไหม (ชนิด + สถานะค้างชำระ) — ใช้ซ่อน/แสดงเมนู */
export function collectionHoldEligible(docType: string, status: string): boolean {
  return (COLLECTION_HOLD_DOC_TYPES as readonly string[]).includes(docType) && (status === "AWAITING_PAYMENT" || status === "PARTIAL");
}

/** ชื่อผู้ตั้งพัก (สมาชิกของร้านนี้เท่านั้น · คีย์ API/ระบบ = null) — หน้าเอกสารเรียกเฉพาะใบที่พักอยู่ */
export async function collectionHoldSetterName(tenantId: string, userId: string | null): Promise<string | null> {
  if (!userId) return null;
  const m = await tenantDb({ tenantId }).membership.findFirst({ where: { tenantId, userId }, select: { user: { select: { name: true, email: true } } } });
  return m ? publicNameOf(m.user) : null;
}
