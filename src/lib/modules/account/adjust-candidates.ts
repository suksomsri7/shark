// adjust-candidates.ts — ขั้น ① ของ wizard CN/DN/CNR/DNR: รายการเอกสารอ้างอิงที่เลือกได้ (WO 1.6 §5.2 J)
// audit 1214 S-M3 ▸ ย้ายออกจาก editor-actions.ts ("use server") — ตัวนี้รับ tenantId และไม่มีด่านสิทธิ์
//   ⇒ ผู้เรียกต้องผ่าน loadAccountSystem + สิทธิ์ก่อนเสมอ (searchAdjustCandidatesAction · หน้า new ของ CN/DN/CNR/DNR) ◂
import type { AccountDocType } from "@prisma/client";
import { listDocumentsPaged, STATUS_LABEL } from "./service";
import { listExpenseDocsPaged } from "./expense";
import { sideOf, isAdjustType, adjustRefDocTypesFor } from "./doc-editor-config";

const trim = (v: unknown, max: number) => String(v ?? "").trim().slice(0, max);

export type AdjustCandidateRow = {
  id: string;
  docNo: string | null;
  issueDate: Date;
  dueDate: Date | null;
  contactName: string | null;
  grandTotalSatang: number;
  outstandingSatang: number;
  statusLabel: string;
};

export type AdjustCandidatePage = {
  rows: AdjustCandidateRow[];
  total: number;
  page: number;
  pageCount: number;
};

const EMPTY_CANDIDATES: AdjustCandidatePage = { rows: [], total: 0, page: 1, pageCount: 1 };

/**
 * แกนของขั้น ① (ไม่มีด่านสิทธิ์ — เรียกได้ตรง ๆ จากข้อสอบ house harness เพราะไม่แตะ `next/headers`)
 * `searchAdjustCandidatesAction` ด้านล่างคือชั้นห่อที่ผ่านด่าน loadAccountSystem/assertAccountCan ก่อนเรียกตัวนี้
 */
export async function buildAdjustCandidatePage(
  tenantId: string,
  systemId: string,
  docType: string,
  refDocType: string,
  filters: { contactId?: string; from?: string; to?: string; q?: string; page?: number },
): Promise<AdjustCandidatePage> {
  const dt = trim(docType, 40) as AccountDocType;
  const refDt = trim(refDocType, 40) as AccountDocType;
  if (!isAdjustType(dt) || !adjustRefDocTypesFor(dt).includes(refDt)) return EMPTY_CANDIDATES;

  const input = {
    docType: refDt,
    status: "ALL" as const,
    contactId: filters.contactId ? trim(filters.contactId, 40) : undefined,
    from: filters.from,
    to: filters.to,
    q: filters.q ? trim(filters.q, 80) : undefined,
    page: filters.page ?? 1,
    pageSize: 20,
    sort: "issueDate" as const,
  };
  const page =
    sideOf(dt) === "revenue"
      ? await listDocumentsPaged(tenantId, systemId, input)
      : await listExpenseDocsPaged(tenantId, systemId, input);

  return {
    rows: page.rows
      // ร่าง/ยกเลิก ไม่ใช่เอกสารที่อ้างอิงได้ (ยังไม่มีผลทางบัญชี หรือถูกยกเลิกไปแล้ว)
      .filter((r) => r.status !== "DRAFT" && r.status !== "CANCELLED" && r.status !== "VOIDED")
      .map((r) => ({
        id: r.id,
        docNo: r.docNo,
        issueDate: r.issueDate,
        dueDate: r.dueDate,
        contactName: r.contact?.name ?? null,
        grandTotalSatang: r.grandTotal,
        outstandingSatang: Math.max(0, r.grandTotal - r.paidTotal),
        statusLabel: STATUS_LABEL[r.status] ?? r.status,
      })),
    total: page.total,
    page: page.page,
    pageCount: page.pageCount,
  };
}
