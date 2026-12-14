// undo-core.ts — แกนของ soft-undo 5 นาที (WO 9.4 §0.3 ข้อ 8) · ไม่ใช่ไฟล์ "use server"
// audit 1214 S-M3 ▸ ย้ายจาก undo-stack.ts: `createUndoToken`/`consumeUndoToken` รับ tenant+system+user จากผู้เรียก ไม่มีด่านสิทธิ์
//   ⇒ ผู้เรียกต้องผูกค่าจาก session (undoAction / *WithUndoAction ใน undo-stack.ts) — ห้าม re-export จากไฟล์ "use server" ◂
import { tenantDb } from "@/lib/core/db";
import type { Prisma } from "@prisma/client";
import { writeAudit } from "./access";
import { archiveProduct } from "./product";
import { restoreAttachment, moveAttachment, setDocTypeHint, linkAttachment } from "./attachment";
import { setPinnedFinanceAccounts } from "./finance";
import { setPinnedLedgerAccounts } from "./coa";
import { safeReason, ERR } from "./errors";

const TTL_MS = 5 * 60 * 1000;

export type UndoKind =
  | "contact.archive"
  | "product.archive"
  | "attachment.archive"
  | "doc.tagRemove"
  | "merge.dismiss"
  | "attachment.notAccounting"
  | "attachment.moveFolder"
  | "attachment.docTypeHint"
  | "attachment.unlink"
  | "doc.cancelDraft"
  | "pin.finance"
  | "pin.ledger";

export type UndoResult = { ok: true; undoToken: string } | { ok: false; reason: string };

/**
 * สร้าง undo token — เอ็กซ์พอร์ตแยกจาก `*WithUndoAction` เพื่อให้ทดสอบ core lifecycle (สร้าง→เลิกทำ→คืนสภาพ ·
 * หมดอายุ · ใช้ซ้ำ · ข้าม user/tenant) ได้ตรง ๆ จาก QC script โดยไม่ต้องผ่าน `loadAccountSystem` (ต้องมี Next.js
 * request context — เรียกจากสคริปต์ธรรมดาไม่ได้ เหมือน `*Action` อื่นทั้งหมดในโมดูลนี้)
 * `ttlMs` เปิดให้ QC จำลอง "หมดอายุ" ได้ตรง ๆ (ส่งค่าติดลบ) แทนต้องรอจริง 5 นาที
 */
export async function createUndoToken(
  ctx: { tenantId: string; systemId: string; userId: string },
  kind: UndoKind,
  payload: Record<string, unknown>,
  ttlMs: number = TTL_MS,
): Promise<string> {
  const db = tenantDb(ctx);
  const row = await db.accountUndoToken.create({
    data: {
      userId: ctx.userId,
      kind,
      payload: payload as Prisma.InputJsonObject,
      expiresAt: new Date(Date.now() + ttlMs),
    } as Prisma.AccountUndoTokenUncheckedCreateInput,
    select: { id: true },
  });
  return row.id;
}

// ─────────────────────────── ตัวย้อนกลับ ต่อ kind (เรียกจาก undoAction เท่านั้น) ───────────────────────────

async function restore(ctx: { tenantId: string; systemId: string }, kind: UndoKind, payload: unknown): Promise<void> {
  const p = payload as Record<string, unknown>;
  const { tenantId, systemId } = ctx;
  const db = tenantDb(ctx);
  switch (kind) {
    case "contact.archive":
      await db.accountContact.updateMany({ where: { id: p.id as string }, data: { archivedAt: null } });
      return;
    case "product.archive":
      await archiveProduct(tenantId, systemId, p.id as string, false);
      return;
    case "attachment.archive":
      await restoreAttachment(tenantId, systemId, p.id as string, null);
      return;
    case "doc.tagRemove": {
      const doc = await db.accountDocument.findFirst({ where: { id: p.docId as string }, select: { id: true, tags: true } });
      if (!doc) return;
      if (!doc.tags.includes(p.tag as string)) {
        await db.accountDocument.update({ where: { id: doc.id }, data: { tags: { push: p.tag as string } } });
      }
      return;
    }
    case "merge.dismiss":
      // Party/PartyMergeCandidate เป็น tenant-scoped (ไม่มี systemId) — tenantDb ใช้แค่แกน tenant ให้เอง
      await db.partyMergeCandidate.updateMany({
        where: { partyAId: p.partyAId as string, partyBId: p.partyBId as string },
        data: { status: "OPEN" },
      });
      return;
    case "attachment.notAccounting":
      await db.accountAttachment.updateMany({
        where: { id: p.id as string },
        data: { status: (p.prevStatus as string) ?? "UNLINKED" },
      });
      return;
    case "attachment.moveFolder":
      await moveAttachment(tenantId, systemId, p.id as string, (p.prevFolder as string | null) ?? null);
      return;
    case "attachment.docTypeHint":
      await setDocTypeHint(tenantId, systemId, p.id as string, (p.prevHint as string | null) ?? null, null);
      return;
    case "attachment.unlink":
      if (p.prevDocumentId) await linkAttachment(tenantId, systemId, p.id as string, p.prevDocumentId as string, null);
      return;
    case "doc.cancelDraft":
      await db.accountDocument.updateMany({
        where: { id: p.id as string, status: "CANCELLED" },
        data: { status: "DRAFT", voidedAt: null, voidReason: null },
      });
      return;
    case "pin.finance":
      await setPinnedFinanceAccounts(tenantId, systemId, (p.ids as string[]) ?? []);
      return;
    case "pin.ledger":
      await setPinnedLedgerAccounts({ tenantId, systemId }, (p.ids as string[]) ?? []);
      return;
  }
}

/**
 * เลิกทำ (core) — one-shot: token ต้องยังไม่หมดอายุ ยังไม่ถูกใช้ และเป็นของ tenant+system+**user เดียวกัน**เท่านั้น
 * (คนอื่นในร้าน/ระบบเดียวกันเลิกทำแทนไม่ได้แม้มีสิทธิ์ระดับสูงกว่า — กันกดเลิกทำงานของเพื่อนร่วมงานผิดคน)
 * แยกจาก `undoAction` (ไม่มี `revalidatePath` — เรียกได้ตรงจาก QC script เพื่อทดสอบ lifecycle เต็มรูป)
 */
export async function consumeUndoToken(
  ctx: { tenantId: string; systemId: string; userId: string },
  tokenId: string,
): Promise<UndoResult> {
  const { tenantId, systemId, userId } = ctx;
  const db = tenantDb(ctx);
  const token = await db.accountUndoToken.findFirst({ where: { id: tokenId } });
  if (!token) return { ok: false, reason: ERR.UNDO_INVALID_TOKEN };
  if (token.userId !== userId) return { ok: false, reason: ERR.UNDO_NOT_ALLOWED };
  if (token.usedAt) return { ok: false, reason: ERR.UNDO_ALREADY_USED };
  if (token.expiresAt.getTime() < Date.now()) return { ok: false, reason: ERR.UNDO_EXPIRED };

  // อะตอมมิก: claim ก่อนทำจริง กันกดเลิกทำพร้อมกัน 2 ครั้ง (เช่น 2 แท็บ) แย่งกันย้อนสภาพซ้ำ
  const claim = await db.accountUndoToken.updateMany({ where: { id: tokenId, usedAt: null }, data: { usedAt: new Date() } });
  if (claim.count === 0) return { ok: false, reason: ERR.UNDO_ALREADY_USED };

  try {
    await restore({ tenantId, systemId }, token.kind as UndoKind, token.payload);
  } catch (e) {
    return { ok: false, reason: safeReason(e, ERR.GENERIC_ACTION_FAILED) };
  }
  await writeAudit({
    tenantId,
    actorId: userId,
    action: `account.undo.${token.kind}`,
    targetType: "AccountUndoToken",
    targetId: tokenId,
    after: token.payload as object,
  });
  return { ok: true, undoToken: tokenId };
}
