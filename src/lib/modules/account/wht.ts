import { pndCertGuardInTx } from "./filed-guard";
import { FILING_AUDIT, filingSnapshot } from "./filing-history";
import { prisma } from "@/lib/core/db";
import { safeReason } from "./errors";
// CRM C5.4-N ▸ เลข WTI / 50 ทวิ จองท้ายธุรกรรม (LOCK ORDER ขั้น 7 · service.ts หัวไฟล์) ◂
import { deferDocNo, finalizeDocNos, openDocNumbering } from "./doc-numbering";
import { fallbackPrefixOf } from "./settings-schema";
import { csvCell } from "@/lib/core/csv";
import type { AccountWhtIncomeType, AccountLegalType, AccountDocDirection, AccountDocStatus, Prisma } from "@prisma/client";
import { legalWarning, type LegalWarning } from "@/lib/core/settings/legal/warnings";
import { SYSTEM_WHT_FORM_ROWS } from "@/lib/core/settings/legal/th-tax-2569";
import { PND_FORM_LABEL_TH, whtConditionOf, whtFormOf, type PndFormNumber, type RecipientFacts } from "./wht-forms";

// ─────────────────────────────────────────────────────────────
// wht.ts — ภาษีหัก ณ ที่จ่าย (WHT) สองขา — §3.5 + F5 (P2)
// ① WHT ถูกหัก (ลูกค้าหักเรา): payment ฝั่ง OUT มี whtAmountSatang → Dr 1160 (โพสต์ที่ gl.postPayment)
//    → wht.ts ทำ "รายงานเครดิตภาษีถูกหัก" (list payment + สำเนา 50 ทวิรับ) รายเดือน/ปี
// ② WHT เราหัก vendor: payment ฝั่ง IN → Cr 2130 (โพสต์ที่ gl) + ออกหนังสือรับรอง 50 ทวิ
//    (AccountDocument docType=WHT_CERT — เลขรัน WHT, whtIncomeType ม.40, whtRateBp, ผูก payment.whtCertDocId)
// ③ ภ.ง.ด.3 (บุคคล) / 53 (นิติ) รายเดือน: สรุป WHT_CERT ตามประเภทเงินได้ + export CSV
// WHT_CERT ไม่โพสต์ GL (metadata — 2130 โพสต์ตอน payment แล้ว · อยู่ NO_GL ใน gl.ts)
// เงิน Int สตางค์ · scope = tenantId + systemId · owner = Finance-WHT agent
// ─────────────────────────────────────────────────────────────

type Ctx = { tenantId: string; systemId: string };

// ประเภทเงินได้ 50 ทวิ (มาตรา 40)
export const WHT_INCOME_LABEL: Record<AccountWhtIncomeType, string> = {
  M40_1: "40(1) เงินเดือน ค่าจ้าง",
  M40_2: "40(2) ค่าธรรมเนียม ค่านายหน้า",
  M40_3: "40(3) ค่าแห่งลิขสิทธิ์/goodwill",
  M40_4: "40(4) ดอกเบี้ย เงินปันผล",
  M40_5: "40(5) ค่าเช่าทรัพย์สิน",
  M40_6: "40(6) วิชาชีพอิสระ",
  M40_7: "40(7) ค่ารับเหมา",
  M40_8: "40(8) ค่าบริการ/อื่นๆ",
};

// ─────────────────── ตัวช่วยงวด (TZ ไทย) ───────────────────

/** "2026-07" → ช่วง [start, next-month-start) เวลาไทย (เก็บ UTC) */
function periodRange(period: string): { gte: Date; lt: Date } {
  const [y, m] = period.split("-").map((x) => parseInt(x, 10));
  // Asia/Bangkok = UTC+7 → 1 ก.ค. 00:00 ไทย = 30 มิ.ย. 17:00 UTC
  const gte = new Date(Date.UTC(y, m - 1, 1, -7, 0, 0));
  const lt = new Date(Date.UTC(y, m, 1, -7, 0, 0));
  return { gte, lt };
}

function baseFromWht(whtAmount: number, rateBp: number | null): number | null {
  if (!rateBp || rateBp <= 0) return null;
  return Math.round((whtAmount * 10000) / rateBp);
}

// ─────────────────── ① รายงานเครดิตภาษีถูกหัก (ลูกค้าหักเรา) ───────────────────

export type WhtCreditRow = {
  paymentId: string;
  documentId: string;
  paidAt: Date;
  docNo: string | null;
  docType: string;
  contactName: string;
  contactTaxId: string | null;
  base: number | null; // ฐานเงินได้ (คำนวณย้อนจากอัตรา)
  whtRateBp: number | null;
  whtAmount: number; // ภาษีถูกหัก (สตางค์) — สะสมเป็นเครดิต 1160
  hasCertCopy: boolean; // มีไฟล์แนบที่เอกสารต้นทาง (ข้อมูลประกอบเท่านั้น — ACC T3.5: สถานะรับดูที่ certReceivedAt)
  /** ACC T3.5 ▸ WTI ของการรับเงินนี้ + วันที่ทำเครื่องหมาย "ได้รับ 50 ทวิ แล้ว" (ธงจริง ไม่เดาจากไฟล์แนบ) ◂ */
  certId: string | null;
  certReceivedAt: Date | null;
};

/** WHT ถูกหัก: payment ฝั่ง OUT (ลูกหนี้เรา) ที่มี whtAmountSatang > 0 */
export async function listWhtCredits(
  tenantId: string,
  systemId: string,
  opts?: { period?: string; year?: string },
): Promise<{ rows: WhtCreditRow[]; totalWht: number; totalBase: number }> {
  let paidRange: { gte?: Date; lt?: Date } = {};
  if (opts?.period) paidRange = periodRange(opts.period);
  else if (opts?.year) {
    const y = parseInt(opts.year, 10);
    paidRange = { gte: new Date(Date.UTC(y, 0, 1, -7)), lt: new Date(Date.UTC(y + 1, 0, 1, -7)) };
  }

  const payments = await prisma.accountDocumentPayment.findMany({
    where: {
      tenantId,
      systemId,
      whtAmountSatang: { gt: 0 },
      voidedAt: null,
      document: { direction: "OUT" },
      ...(paidRange.gte ? { paidAt: { gte: paidRange.gte, lt: paidRange.lt } } : {}),
    },
    include: {
      document: {
        select: {
          id: true,
          docNo: true,
          docType: true,
          contactSnapshot: true,
          contact: { select: { name: true, taxId: true } },
          attachments: { select: { id: true } },
        },
      },
    },
    // WO 9.3: ตัวตัดสินลำดับ (paidAt เป็นวันที่ ⇒ รับชำระวันเดียวกันเรียงสลับได้) — รายงานต้องนิ่ง
    orderBy: [{ paidAt: "asc" }, { createdAt: "asc" }, { id: "asc" }],
  });

  const wtiIds = payments.map((p) => p.whtCertDocId).filter((x): x is string => !!x);
  const wtis = wtiIds.length ? await prisma.accountDocument.findMany({ where: { systemId, id: { in: wtiIds } }, select: { id: true, whtCertReceivedAt: true } }) : [];
  const recvById = new Map(wtis.map((w) => [w.id, w.whtCertReceivedAt]));
  let totalWht = 0;
  let totalBase = 0;
  const rows: WhtCreditRow[] = payments.map((p) => {
    const snap = (p.document.contactSnapshot as Record<string, unknown> | null) ?? null;
    const base = baseFromWht(p.whtAmountSatang, p.whtRateBp);
    totalWht += p.whtAmountSatang;
    totalBase += base ?? 0;
    return {
      paymentId: p.id,
      documentId: p.document.id,
      paidAt: p.paidAt,
      docNo: p.document.docNo,
      docType: p.document.docType,
      contactName: (snap?.name as string) ?? p.document.contact?.name ?? "—",
      contactTaxId: (snap?.taxId as string) ?? p.document.contact?.taxId ?? null,
      base,
      whtRateBp: p.whtRateBp,
      whtAmount: p.whtAmountSatang,
      hasCertCopy: p.document.attachments.length > 0,
      certId: p.whtCertDocId,
      certReceivedAt: p.whtCertDocId ? (recvById.get(p.whtCertDocId) ?? null) : null,
    };
  });
  return { rows, totalWht, totalBase };
}

/**
 * WO 1.4 — บันทึก "เอกสารภาษีถูกหัก ณ ที่จ่าย" ฝั่งขาย (WTI) จาก payment ที่ลูกค้าหักภาษีไว้
 *
 * ต่างจาก 50 ทวิ ฝั่งซื้อ (`issueWhtCert` / prefix `WHT-`) ตรงที่ใบนี้ **เราเป็นผู้ถูกหัก**
 * ⇒ เป็นหลักฐานเครดิตภาษี 1160 ที่ต้องเก็บไว้ยื่นภาษีปลายปี (ภาพ g2 เรียก `WTI-…`)
 * ไม่โพสต์ GL (1160 ลงตอน `postPayment` แล้ว — WHT_CERT อยู่ใน NO_GL ของ gl.ts)
 *
 * 🔴 เรียกได้เฉพาะ "ใน transaction เดียวกับการสร้าง payment" (รับ tx เข้ามา) —
 *    ไม่งั้น payment เกิดแล้วแต่ cert ล้ม = เครดิตภาษีหาย
 */
export async function issueWhtCreditCert(
  tx: Prisma.TransactionClient,
  ctx: Ctx,
  input: {
    documentId: string;
    paymentId: string;
    whtAmount: number;
    whtRateBp: number | null;
    incomeType: AccountWhtIncomeType;
    /** ฐานเงินได้จริงของงวดนี้ (ก่อน VAT) — ไม่ย้อนจาก wht/rate เพราะปัดเศษแล้วเพี้ยน */
    base: number;
    issueDate: Date; // = paidAt (tax point)
  },
): Promise<{ id: string }> {
  const doc = await tx.accountDocument.findFirst({
    where: { id: input.documentId, tenantId: ctx.tenantId, systemId: ctx.systemId },
    select: { id: true, contactId: true, contactSnapshot: true },
  });
  if (!doc) throw new Error("ไม่พบเอกสารต้นทางของภาษีถูกหัก ณ ที่จ่าย");
  // CRM C5.4-N ▸ สร้างแบบยังไม่มีเลข — เลข WTI-YYYYMM-NNNN (เดือนไทย) ออกที่ finalizeDocNos ท้ายธุรกรรมของตัวห่อ ◂
  const cert = await tx.accountDocument.create({
    data: {
      tenantId: ctx.tenantId,
      systemId: ctx.systemId,
      docType: "WHT_CERT",
      status: "ISSUED",
      // 🔴 direction = OUT คือตัวแยกว่า "ถูกหัก (เครดิตเรา)" ไม่ใช่ "เราหักเขา (ต้องนำส่ง)"
      //    ภ.ง.ด.3/53 อ่านเฉพาะ direction IN ⇒ ใบนี้ไม่หลุดเข้ารายงานนำส่ง
      direction: "OUT",
      docNo: null,
      issueDate: input.issueDate,
      contactId: doc.contactId,
      contactSnapshot: (doc.contactSnapshot ?? undefined) as Prisma.InputJsonValue | undefined,
      vatMode: "NONE",
      subTotal: input.base,
      vatAmount: 0,
      grandTotal: input.base,
      whtIncomeType: input.incomeType,
      whtRateBp: input.whtRateBp,
      whtAmount: input.whtAmount,
      sourceDocId: doc.id,
      sourcePaymentId: input.paymentId,
      note: "เอกสารภาษีถูกหัก ณ ที่จ่าย (เครดิตภาษี)",
    },
    select: { id: true },
  });
  deferDocNo(tx, { docId: cert.id, tenantId: ctx.tenantId, systemId: ctx.systemId, date: input.issueDate, series: { kind: "wti" } });
  await tx.accountDocumentPayment.update({
    where: { id: input.paymentId },
    data: { whtCertDocId: cert.id, whtRateBp: input.whtRateBp },
  });
  await tx.accountDocumentRelation.create({
    data: { tenantId: ctx.tenantId, systemId: ctx.systemId, fromId: doc.id, toId: cert.id, type: "TAX_FOR", amount: input.whtAmount },
  });
  return { id: cert.id };
}

/** เวอร์ชันที่เปิด transaction เอง — ใช้ตอนออกใบให้ payment ที่สร้างไปแล้ว (ใบเสร็จขายสด §5.2 F) */
export async function issueWhtCreditCertStandalone(
  ctx: Ctx,
  input: {
    documentId: string;
    paymentId: string;
    whtAmount: number;
    whtRateBp: number | null;
    incomeType: AccountWhtIncomeType;
    base: number;
    issueDate: Date;
  },
): Promise<{ ok: true; docNo: string } | { ok: false; reason: string }> {
  try {
    const docNo = await prisma.$transaction(async (tx) => {
      openDocNumbering(tx);
      const cert = await issueWhtCreditCert(tx, ctx, input);
      const nos = await finalizeDocNos(tx); // CRM C5.4-N ▸ คำสั่งสุดท้าย ◂
      return nos.get(cert.id) ?? "";
    });
    return { ok: true, docNo };
  } catch (e) {
    return { ok: false, reason: safeReason(e, "ออกเอกสารภาษีถูกหัก ณ ที่จ่ายไม่สำเร็จ") };
  }
}

// CRM C5.4-N ▸ เลขรันเอกสารภาษีถูกหัก ฝั่งขาย (WTI-YYYYMM-NNNN · periodKey "WTI:YYYY-MM" ในตารางเลขรันร่วม) ย้ายไป
//   doc-numbering.ts finalizeDocNos ชุด "wti" — เดือนตาม**เวลาไทย** (เดิม date.getFullYear()/getMonth() = UTC ⇒ 00:00–06:59 ของวันที่ 1
//   ได้เลขของเดือนก่อน) · จองท้ายธุรกรรม ◂

// ─────────────────── ② WHT เราหัก vendor: ทะเบียน + ออก 50 ทวิ ───────────────────

export type WhtDeductionRow = {
  paymentId: string;
  documentId: string;
  paidAt: Date;
  docNo: string | null;
  contactName: string;
  contactTaxId: string | null;
  legalType: AccountLegalType | null;
  base: number | null;
  whtRateBp: number | null;
  whtAmount: number;
  certDocId: string | null;
  certNo: string | null; // เลข 50 ทวิ (ถ้าออกแล้ว)
};

/** WHT เราหัก: payment ฝั่ง IN (เจ้าหนี้) ที่มี whtAmountSatang > 0 */
export async function listWhtDeductions(
  tenantId: string,
  systemId: string,
  opts?: { period?: string },
): Promise<{ rows: WhtDeductionRow[]; totalWht: number }> {
  const paidRange = opts?.period ? periodRange(opts.period) : null;
  const payments = await prisma.accountDocumentPayment.findMany({
    where: {
      tenantId,
      systemId,
      whtAmountSatang: { gt: 0 },
      voidedAt: null,
      document: { direction: "IN" },
      ...(paidRange ? { paidAt: { gte: paidRange.gte, lt: paidRange.lt } } : {}),
    },
    include: {
      document: {
        select: {
          id: true,
          docNo: true,
          contactSnapshot: true,
          contact: { select: { name: true, taxId: true, legalType: true } },
        },
      },
    },
    orderBy: { paidAt: "asc" },
  });

  // เลข 50 ทวิ ของ payment ที่ออกแล้ว (whtCertDocId → docNo)
  const certIds = payments.map((p) => p.whtCertDocId).filter((x): x is string => !!x);
  const certs = certIds.length
    ? await prisma.accountDocument.findMany({
        where: { systemId, id: { in: certIds } },
        select: { id: true, docNo: true },
      })
    : [];
  const certNoById = new Map(certs.map((c) => [c.id, c.docNo]));

  let totalWht = 0;
  const rows: WhtDeductionRow[] = payments.map((p) => {
    const snap = (p.document.contactSnapshot as Record<string, unknown> | null) ?? null;
    totalWht += p.whtAmountSatang;
    return {
      paymentId: p.id,
      documentId: p.document.id,
      paidAt: p.paidAt,
      docNo: p.document.docNo,
      contactName: (snap?.name as string) ?? p.document.contact?.name ?? "—",
      contactTaxId: (snap?.taxId as string) ?? p.document.contact?.taxId ?? null,
      legalType: p.document.contact?.legalType ?? null,
      base: baseFromWht(p.whtAmountSatang, p.whtRateBp),
      whtRateBp: p.whtRateBp,
      whtAmount: p.whtAmountSatang,
      certDocId: p.whtCertDocId,
      certNo: p.whtCertDocId ? certNoById.get(p.whtCertDocId) ?? null : null,
    };
  });
  return { rows, totalWht };
}

// CRM C5.4-N ▸ เลขรัน 50 ทวิ = ตัวออกเลขตัวเดียวกับ expense.ts (doc-numbering ชุด WHT_CERT ตามตั้งค่า · ค่าปริยาย WHT-{ปี}-{เดือน}-{0000}
//   เดือนไทย) — เดิม nextWhtCertNo ของไฟล์นี้ใช้เดือน UTC ⇒ คืนวันที่ 1 สองตัวออกเลขใช้คนละแถวตัวนับ ◂

/**
 * ออกหนังสือรับรองหัก ณ ที่จ่าย (50 ทวิ) จาก payment ฝั่ง IN ที่หัก WHT ไว้แล้ว
 * → สร้าง AccountDocument docType=WHT_CERT + ผูก payment.whtCertDocId (ไม่โพสต์ GL ซ้ำ)
 */
export async function issueWhtCert(
  tenantId: string,
  systemId: string,
  input: {
    paymentId: string;
    whtIncomeType: AccountWhtIncomeType;
    whtRateBp?: number | null; // ถ้า payment ไม่มีอัตรา
    createdById?: string | null;
  },
): Promise<{ ok: true; certId: string; docNo: string } | { ok: false; reason: string }> {
  try {
    const res = await prisma.$transaction(async (tx) => {
      // audit 1214 R2 กลาง 15 ▸ ล็อกแถวเอกสารต้นทาง (ลำดับเดียวกับการจ่าย/ยกเลิกการจ่าย: เอกสาร → แถวรับชำระ) แล้วอ่านแถวจ่ายใหม่ใต้ล็อก
      //   (เดิมอ่านแล้วเขียนโดยไม่ล็อก ⇒ กดพร้อมกันได้ 50 ทวิ สองใบที่ยังมีผลของการจ่ายเดียว) ◂
      const head = await tx.accountDocumentPayment.findFirst({ where: { id: input.paymentId, tenantId, systemId }, select: { documentId: true } });
      if (!head) throw new Error("ไม่พบรายการชำระ");
      await tx.$queryRaw`SELECT "id" FROM "AccountDocument" WHERE "id" = ${head.documentId} AND "tenantId" = ${tenantId} AND "systemId" = ${systemId} FOR UPDATE`;
      const pay = await tx.accountDocumentPayment.findFirst({
        where: { id: input.paymentId, tenantId, systemId },
        include: {
          document: { select: { id: true, direction: true, contactId: true, contactSnapshot: true } },
        },
      });
      if (!pay) throw new Error("ไม่พบรายการชำระ");
      if (pay.voidedAt) throw new Error("รายการชำระถูกยกเลิกแล้ว");
      if (pay.document.direction !== "IN") throw new Error("50 ทวิ ออกได้เฉพาะรายการจ่ายที่หักภาษีไว้");
      // audit 1214 R3 กลาง 3 ▸ ออกภาษีให้ (PAY_ALWAYS/PAY_ONCE) ภาษีอยู่ที่ whtBorneSatang — ทางอัตโนมัติออก 50 ทวิ ให้ได้ ทางนี้ต้องได้เหมือนกัน ◂
      const certTax = pay.whtAmountSatang > 0 ? pay.whtAmountSatang : pay.whtBorneSatang;
      if (certTax <= 0) throw new Error("รายการนี้ไม่มีภาษีหัก ณ ที่จ่าย");
      if (pay.whtCertDocId) throw new Error("ออก 50 ทวิ ให้รายการนี้แล้ว");
      const liveCert = await tx.accountDocument.findFirst({ where: { tenantId, systemId, docType: "WHT_CERT", sourcePaymentId: pay.id, status: { notIn: ["VOIDED", "CANCELLED"] } }, select: { id: true } });
      if (liveCert) throw new Error("ออก 50 ทวิ ให้รายการนี้แล้ว");

      const rateBp = pay.whtRateBp ?? input.whtRateBp ?? null;
      if (!rateBp || rateBp <= 0) throw new Error("กรุณาระบุอัตราภาษีหัก ณ ที่จ่าย");
      // audit 1214 R3 กลาง 3 ▸ ฐานเงินได้ = ฐานที่บันทึกตอนจ่าย (whtBaseSatang · เหมือนทางอัตโนมัติ expense.ts) — ย้อนจากภาษี/อัตรา
      //   เฉพาะรายการรุ่นเก่าที่ไม่มีฐาน (ปัดเศษเพี้ยนได้) · common-withholding-tax.md §7 ◂
      const base = pay.whtBaseSatang ?? baseFromWht(certTax, rateBp) ?? 0;
      const issueDate = pay.paidAt; // tax point = วันจ่าย
      openDocNumbering(tx); // CRM C5.4-N ▸ เลข 50 ทวิ จองท้ายธุรกรรม ◂
      const cert = await tx.accountDocument.create({
        data: {
          tenantId,
          systemId,
          docType: "WHT_CERT",
          status: "ISSUED",
          direction: "IN",
          docNo: null,
          issueDate,
          contactId: pay.document.contactId,
          contactSnapshot: (pay.document.contactSnapshot ?? undefined) as Prisma.InputJsonValue | undefined,
          vatMode: "NONE",
          whtIncomeType: input.whtIncomeType,
          whtRateBp: rateBp,
          whtAmount: certTax,
          // R3 กลาง 3 ▸ รหัสขยาย + เงื่อนไขที่บันทึกตอนจ่าย (เงื่อนไขพิมพ์เฉพาะออกภาษีให้ — กติกาเดียวกับทางอัตโนมัติ) ◂
          whtIncomeCode: pay.whtIncomeCode ?? null,
          whtCondition: pay.whtBorneSatang > 0 ? (pay.whtCondition ?? null) : null,
          subTotal: base, // ฐานเงินได้ที่จ่าย
          grandTotal: base,
          sourceDocId: pay.document.id,
          sourcePaymentId: pay.id,
          createdById: input.createdById ?? null,
        },
        select: { id: true },
      });
      // ACC T1.7 ▸ ออก 50 ทวิ ลงเดือนที่ทำเครื่องหมายนำส่ง ภ.ง.ด. แล้ว = คำเตือน+ยืนยัน (ไม่บล็อก) ◂
      await pndCertGuardInTx(tx, { tenantId, systemId }, { id: cert.id, issueDate, docNo: null, whtAmount: certTax }, "ISSUE");
      deferDocNo(tx, {
        docId: cert.id,
        tenantId,
        systemId,
        date: issueDate,
        series: { kind: "configured", docType: "WHT_CERT", fallbackPrefix: fallbackPrefixOf("WHT_CERT") },
      });
      const linked = await tx.accountDocumentPayment.updateMany({
        where: { id: pay.id, whtCertDocId: null },
        data: { whtCertDocId: cert.id, whtRateBp: rateBp },
      });
      if (linked.count !== 1) throw new Error("ออก 50 ทวิ ให้รายการนี้แล้ว");
      const nos = await finalizeDocNos(tx); // CRM C5.4-N ▸ คำสั่งสุดท้าย ◂
      return { certId: cert.id, docNo: nos.get(cert.id) ?? "" };
    });
    return { ok: true, ...res };
  } catch (e) {
    return { ok: false, reason: safeReason(e, "ออก 50 ทวิ ไม่สำเร็จ") };
  }
}

/** โหลด 50 ทวิ + payment ต้นทาง (สำหรับ print view ฟอร์มราชการ) */
export async function getWhtCert(tenantId: string, systemId: string, certId: string) {
  return prisma.accountDocument.findFirst({
    where: { id: certId, tenantId, systemId, docType: "WHT_CERT" },
    include: { contact: true },
  });
}

// ─────────────────── ③ ภ.ง.ด. แยกแบบ 1 / 2 / 3 / 53 / 54 (ACC T3.4) ───────────────────
// แบบของรายการ = ตัวจับแบบ `whtFormOf` (ตารางค่ากฎหมาย SYSTEM_WHT_FORM_ROWS) จาก ประเภทเงินได้ × ผู้รับ (สำเนาที่ตรึงตอนออก)
// แหล่ง: ① 50 ทวิ ฝั่งที่เราหัก (IN · ISSUED) ออกในเดือน ② การจ่ายที่หักแล้วแต่ยังไม่มีใบ (ท.ป.4/2528 ข้อ 13 — นำส่งไม่ว่าหักแล้วหรือไม่)
// design note ledger/wo-notes/T3.4.md

export type PndRow = {
  seq: number;
  /** null = การจ่ายที่หักแล้วแต่ยังไม่ออก 50 ทวิ */
  certId: string | null;
  certNo: string | null;
  /** การจ่ายต้นทาง (มีเสมอเมื่อยังไม่มีใบ) */
  paymentId: string | null;
  documentId: string | null;
  hasCert: boolean;
  paidAt: Date;
  recipientName: string;
  recipientTaxId: string | null;
  recipientBranch: string | null; // WO 5.4: สาขา (จาก snapshot.branchCode — ม.86/4 ต้องระบุ 00000=สนง.ใหญ่)
  recipientAddress: string | null; // M5: ที่อยู่ผู้รับเงิน (จาก snapshot)
  incomeType: AccountWhtIncomeType | null;
  incomeLabel: string;
  base: number;
  whtRateBp: number | null;
  whtAmount: number;
  condition: string; // M5: เงื่อนไขการหัก (1=หัก ณ ที่จ่าย · 2=ออกให้ตลอดไป · 3=ออกให้ครั้งเดียว · 4 อื่น ๆ)
  form: PndFormNumber;
  /** แถวตารางแบบที่ใช้ (ป้าย U = คำเตือน WHT_FORM_UNVERIFIED) */
  formRowId: string;
  formTag: string;
};

export type PndReport = {
  rows: PndRow[];
  byIncomeType: Array<{ incomeType: AccountWhtIncomeType; label: string; base: number; wht: number; count: number }>;
  grandBase: number;
  grandWht: number;
  /** แถวที่ยังไม่มี 50 ทวิ */
  uncertifiedCount: number;
  /**
   * ACC T3 merge ▸ การจ่ายที่หักแล้วแต่นำส่งทางอื่น — ไม่อยู่ในรายการ/ยอดของแบบที่ร้านยื่นเอง และไม่นับเป็น "ยังไม่ออก 50 ทวิ"
   *   EWHT = ธนาคารนำส่งผ่าน e-WHT (หลักฐานธนาคารแทน 50 ทวิ · skill WHT §14 "ไม่เข้าไฟล์ ภ.ง.ด.3/53 ที่ร้านยื่นเอง")
   *   AGENT = ผู้ขายเป็นตัวแทนหักภาษี (ผู้ขายยื่นแทน · ฉ.457/459 — WHT §16) · ยอดแยกให้เห็นบนจอ/REST
   */
  otherChannels: { EWHT: PndChannelTotal; AGENT: PndChannelTotal };
  warnings: LegalWarning[];
};
export type PndChannelTotal = { count: number; base: number; wht: number };
type PndAll = { rows: Omit<PndRow, "seq">[]; channels: Array<{ channel: "EWHT" | "AGENT"; form: PndFormNumber; base: number; wht: number }> };
const isOtherChannel = (c: string | null | undefined): c is "EWHT" | "AGENT" => c === "EWHT" || c === "AGENT";

type SnapRec = Record<string, unknown> | null;
const snapRec = (raw: unknown): SnapRec => (raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : null);
const sstr = (v: unknown): string | null => (typeof v === "string" ? v : null);
const CONTACT_FACTS = { name: true, taxId: true, address: true, legalType: true, branchCode: true, taxIdCountry: true, country: true, legalEntityType: true, whtRecipient: true } as const;
type ContactFacts = { name: string; taxId: string | null; address: string | null; legalType: AccountLegalType; branchCode: string | null; taxIdCountry: string | null; country: string | null; legalEntityType: string | null; whtRecipient?: string | null };

function factsOf(snap: SnapRec, c: ContactFacts | null): RecipientFacts {
  return {
    legalType: sstr(snap?.legalType) ?? c?.legalType ?? "COMPANY",
    taxIdCountry: sstr(snap?.taxIdCountry) ?? c?.taxIdCountry ?? null,
    country: sstr(snap?.country) ?? c?.country ?? null,
    legalEntityType: sstr(snap?.legalEntityType) ?? c?.legalEntityType ?? null,
    // ACC T3 merge ▸ ประเภทผู้รับที่ร้านตั้งต่อผู้ติดต่อ (T3.1 AccountContact.whtRecipient) — ตัวเดียวกับแผงจ่าย ◂
    whtRecipient: sstr(snap?.whtRecipient) ?? c?.whtRecipient ?? null,
  };
}

/** แบบ ภ.ง.ด. ของ 50 ทวิ ใบหนึ่ง (ใช้ร่วมกับหน้า WHT · ผลต่างหลังยื่น · หน้าพิมพ์) */
export function pndFormOfCert(c: { whtIncomeType: string | null; contactSnapshot: unknown; contact?: Partial<ContactFacts> | null }): PndFormNumber {
  return whtFormOf(c.whtIncomeType, factsOf(snapRec(c.contactSnapshot), (c.contact as ContactFacts | null) ?? null)).form;
}

/** รายการทั้งหมดของเดือน (ทุกแบบ) — แล้วผู้เรียกกรองแบบ */
async function pndAllRows(tenantId: string, systemId: string, period: string): Promise<Omit<PndRow, "seq">[]> {
  return (await pndAll(tenantId, systemId, period)).rows;
}
async function pndAll(tenantId: string, systemId: string, period: string): Promise<PndAll> {
  const { gte, lt } = periodRange(period);
  const [certs, pays] = await Promise.all([
    prisma.accountDocument.findMany({
      where: {
        tenantId,
        systemId,
        docType: "WHT_CERT",
        // 🔴 WO 1.4: เฉพาะ 50 ทวิ ที่ "เราหักเขา" (direction IN) — WTI (OUT = ลูกค้าหักเรา) เป็นเครดิตของเรา ห้ามเข้ารายงานนำส่ง
        direction: "IN",
        status: "ISSUED",
        issueDate: { gte, lt },
      },
      include: { contact: { select: CONTACT_FACTS } },
      orderBy: [{ issueDate: "asc" }, { docNo: "asc" }, { id: "asc" }],
    }),
    // ACC T3.4 ▸ หักแล้วแต่ยังไม่มีใบ ◂
    prisma.accountDocumentPayment.findMany({
      where: { tenantId, systemId, whtAmountSatang: { gt: 0 }, voidedAt: null, whtCertDocId: null, paidAt: { gte, lt }, document: { direction: "IN" } },
      include: {
        document: {
          select: {
            id: true,
            docNo: true,
            subTotal: true,
            grandTotal: true,
            contactSnapshot: true,
            contact: { select: CONTACT_FACTS },
            lines: { select: { whtIncomeType: true }, where: { whtIncomeType: { not: null } }, orderBy: { sortOrder: "asc" }, take: 1 },
          },
        },
      },
      orderBy: [{ paidAt: "asc" }, { id: "asc" }],
    }),
  ]);
  const out: Omit<PndRow, "seq">[] = [];
  const channels: PndAll["channels"] = [];
  for (const c of certs) {
    const snap = snapRec(c.contactSnapshot);
    const pick = whtFormOf(c.whtIncomeType, factsOf(snap, c.contact));
    out.push({
      certId: c.id,
      certNo: c.docNo,
      paymentId: c.sourcePaymentId,
      documentId: c.sourceDocId,
      hasCert: true,
      paidAt: c.issueDate,
      recipientName: sstr(snap?.name) ?? c.contact?.name ?? "—",
      recipientTaxId: sstr(snap?.taxId) ?? c.contact?.taxId ?? null,
      recipientBranch: sstr(snap?.branchCode) ?? c.contact?.branchCode ?? "00000",
      recipientAddress: sstr(snap?.address) ?? c.contact?.address ?? null,
      incomeType: c.whtIncomeType,
      incomeLabel: c.whtIncomeType ? WHT_INCOME_LABEL[c.whtIncomeType] : "—",
      base: c.subTotal,
      whtRateBp: c.whtRateBp,
      whtAmount: c.whtAmount,
      condition: String(whtConditionOf(c.whtCondition)),
      form: pick.form,
      formRowId: pick.row.id,
      formTag: pick.row.tag,
    });
  }
  for (const p of pays) {
    const d = p.document;
    const snap = snapRec(d.contactSnapshot);
    // ACC T3 merge ▸ ประเภทเงินได้/ฐานที่แผงจ่าย (T3.1/T3.2) เก็บไว้ที่การจ่ายชนะ · ไม่มี (การจ่ายก่อน T3) = บรรทัดแรกที่ระบุของเอกสาร ◂
    const incomeType = p.whtIncomeType ?? d.lines[0]?.whtIncomeType ?? null;
    const pick = whtFormOf(incomeType, factsOf(snap, d.contact));
    // ฐานโดยประมาณ: ย้อนจากภาษี/อัตรา (สูตรเดียวกับตอนออกใบ issueWhtCert) · ไม่มีอัตรา = สัดส่วนยอดจ่ายของใบ
    const base = p.whtBaseSatang ?? baseFromWht(p.whtAmountSatang, p.whtRateBp) ?? (d.grandTotal > 0 ? Math.round((d.subTotal * (p.amount + p.whtAmountSatang)) / d.grandTotal) : p.amount + p.whtAmountSatang);
    // ACC T3 merge ▸ e-WHT / ตัวแทนหักภาษี: ไม่มี 50 ทวิ โดยชอบ · ไม่เข้าแบบที่ร้านยื่นเอง → ยอดแยก ◂
    if (isOtherChannel(p.whtChannel)) {
      channels.push({ channel: p.whtChannel, form: pick.form, base, wht: p.whtAmountSatang });
      continue;
    }
    out.push({
      certId: null,
      certNo: null,
      paymentId: p.id,
      documentId: d.id,
      hasCert: false,
      paidAt: p.paidAt,
      recipientName: sstr(snap?.name) ?? d.contact?.name ?? "—",
      recipientTaxId: sstr(snap?.taxId) ?? d.contact?.taxId ?? null,
      recipientBranch: sstr(snap?.branchCode) ?? d.contact?.branchCode ?? "00000",
      recipientAddress: sstr(snap?.address) ?? d.contact?.address ?? null,
      incomeType,
      incomeLabel: incomeType ? WHT_INCOME_LABEL[incomeType] : "ยังไม่ระบุประเภทเงินได้",
      base,
      whtRateBp: p.whtRateBp,
      whtAmount: p.whtAmountSatang,
      condition: "1",
      form: pick.form,
      formRowId: pick.row.id,
      formTag: pick.row.tag,
    });
  }
  // เรียงนิ่ง: วันที่จ่าย → มีใบก่อน (เลขที่) → id
  out.sort((a, b) => a.paidAt.getTime() - b.paidAt.getTime() || Number(b.hasCert) - Number(a.hasCert) || (a.certNo ?? "").localeCompare(b.certNo ?? "") || (a.certId ?? a.paymentId ?? "").localeCompare(b.certId ?? b.paymentId ?? ""));
  return { rows: out, channels };
}

/**
 * สรุป ภ.ง.ด. รายเดือนของแบบหนึ่ง (1 · 2 · 3 · 53 · 54) — ACC T3.4
 * (เดิม: 3 = ผู้รับบุคคลธรรมดาทุกประเภทเงินได้ · 53 = อื่น ๆ — 40(1)/ดอกเบี้ยให้บุคคลไหลเข้า 3 และการจ่ายที่ไม่มีใบไม่ขึ้น · F9)
 */
export async function pnd(tenantId: string, systemId: string, input: { type: PndFormNumber; period: string }): Promise<PndReport> {
  const { rows: all, channels } = await pndAll(tenantId, systemId, input.period);
  const mine = all.filter((r) => r.form === input.type);
  const otherChannels: PndReport["otherChannels"] = { EWHT: { count: 0, base: 0, wht: 0 }, AGENT: { count: 0, base: 0, wht: 0 } };
  for (const c of channels) {
    if (c.form !== input.type) continue;
    const t = otherChannels[c.channel];
    t.count += 1;
    t.base += c.base;
    t.wht += c.wht;
  }
  let grandBase = 0;
  let grandWht = 0;
  const byMap = new Map<AccountWhtIncomeType, { base: number; wht: number; count: number }>();
  const rows: PndRow[] = mine.map((r, i) => {
    grandBase += r.base;
    grandWht += r.whtAmount;
    if (r.incomeType) {
      const cur = byMap.get(r.incomeType) ?? { base: 0, wht: 0, count: 0 };
      cur.base += r.base;
      cur.wht += r.whtAmount;
      cur.count += 1;
      byMap.set(r.incomeType, cur);
    }
    return { ...r, seq: i + 1 };
  });
  const byIncomeType = Array.from(byMap.entries()).map(([incomeType, v]) => ({ incomeType, label: WHT_INCOME_LABEL[incomeType], base: v.base, wht: v.wht, count: v.count }));
  const uncertifiedCount = rows.filter((r) => !r.hasCert).length;
  const warnings: LegalWarning[] = [];
  if (uncertifiedCount > 0) warnings.push(legalWarning("WHT_PAID_WITHOUT_CERT", { count: uncertifiedCount }));
  const unverified = rows.find((r) => r.formTag === "U" || r.formTag === "S");
  if (unverified) {
    const row = SYSTEM_WHT_FORM_ROWS.find((x) => x.id === unverified.formRowId);
    warnings.push(legalWarning("WHT_FORM_UNVERIFIED", { form: PND_FORM_LABEL_TH[input.type], note: row?.note ?? "" }, { citation: row?.source }));
  }
  return { rows, byIncomeType, grandBase, grandWht, uncertifiedCount, otherChannels, warnings };
}

/** จำนวนรายการต่อแบบของเดือน (ตัวเลือกแบบบนจอ) */
export async function pndFormCounts(tenantId: string, systemId: string, period: string): Promise<Record<PndFormNumber, number>> {
  const all = await pndAllRows(tenantId, systemId, period);
  const out = { 1: 0, 2: 0, 3: 0, 53: 0, 54: 0 } as Record<PndFormNumber, number>;
  for (const r of all) out[r.form] += 1;
  return out;
}

export type Pnd1kRow = { seq: number; recipientName: string; recipientTaxId: string | null; recipientAddress: string | null; base: number; whtAmount: number; count: number; certIds: string[]; uncertified: number };

/** ภ.ง.ด.1ก (รายปี) — รายการ ภ.ง.ด.1 ทั้งปีรวมต่อผู้รับ (เลข 13 หลัก หรือชื่อเมื่อไม่มีเลข) · ลำดับตามชื่อ */
export async function pnd1kAnnual(tenantId: string, systemId: string, input: { year: number }): Promise<{ year: number; rows: Pnd1kRow[]; grandBase: number; grandWht: number }> {
  const months = Array.from({ length: 12 }, (_, i) => `${input.year}-${String(i + 1).padStart(2, "0")}`);
  const perMonth = await Promise.all(months.map((m) => pndAllRows(tenantId, systemId, m)));
  const by = new Map<string, Omit<Pnd1kRow, "seq">>();
  for (const r of perMonth.flat()) {
    if (r.form !== 1) continue;
    const k = r.recipientTaxId ? `t:${r.recipientTaxId}` : `n:${r.recipientName}`;
    const cur = by.get(k) ?? { recipientName: r.recipientName, recipientTaxId: r.recipientTaxId, recipientAddress: r.recipientAddress, base: 0, whtAmount: 0, count: 0, certIds: [], uncertified: 0 };
    cur.base += r.base;
    cur.whtAmount += r.whtAmount;
    cur.count += 1;
    if (r.certId) cur.certIds.push(r.certId);
    else cur.uncertified += 1;
    by.set(k, cur);
  }
  const rows = [...by.values()].sort((a, b) => a.recipientName.localeCompare(b.recipientName, "th") || (a.recipientTaxId ?? "").localeCompare(b.recipientTaxId ?? "")).map((r, i) => ({ ...r, seq: i + 1 }));
  return { year: input.year, rows, grandBase: rows.reduce((s, r) => s + r.base, 0), grandWht: rows.reduce((s, r) => s + r.whtAmount, 0) };
}

// CSV ช่วยกรอกแบบ (BOM UTF-8 ให้ Excel เปิดไทยได้) — ยอดเป็นบาททศนิยม 2 · ชื่อตามความจริง (T2.10): ไม่ใช่ไฟล์ยื่นกรม
// 🔴 WO 9.2 ข้อ 7: ใช้ `csvCell` กลางของ core/csv.ts (กันสูตร + quote)
const bahtStr = (satang: number) => (satang / 100).toFixed(2);

export async function pndCsv(tenantId: string, systemId: string, input: { type: PndFormNumber; period: string }): Promise<string> {
  const { rows, grandBase, grandWht } = await pnd(tenantId, systemId, input);
  const header = [
    "ลำดับ",
    "เลขที่ 50 ทวิ",
    "วันที่จ่าย",
    "ชื่อผู้รับเงิน",
    "เลขประจำตัวผู้เสียภาษี",
    "สาขา",
    "ที่อยู่",
    "ประเภทเงินได้",
    "จำนวนเงินได้",
    "อัตรา (%)",
    "ภาษีที่หัก",
    "เงื่อนไขการหัก",
    "สถานะ 50 ทวิ",
  ];
  const lines = rows.map((r) =>
    [
      r.seq,
      r.certNo ?? "",
      dayKeyOf(r.paidAt),
      r.recipientName,
      r.recipientTaxId ?? "",
      r.recipientBranch ?? "00000",
      r.recipientAddress ?? "",
      r.incomeLabel,
      bahtStr(r.base),
      r.whtRateBp != null ? (r.whtRateBp / 100).toFixed(2) : "",
      bahtStr(r.whtAmount),
      r.condition,
      r.hasCert ? "ออกแล้ว" : "ยังไม่ออก 50 ทวิ",
    ]
      .map(csvCell)
      .join(","),
  );
  const totalLine = ["", "", "", "", "", "", "", "รวม", bahtStr(grandBase), "", bahtStr(grandWht), "", ""].map(csvCell).join(",");
  return "﻿" + [header.map(csvCell).join(","), ...lines, totalLine].join("\n");
}

/** CSV ช่วยกรอกแบบ ภ.ง.ด.1ก (รายปี) */
export async function pnd1kCsv(tenantId: string, systemId: string, input: { year: number }): Promise<string> {
  const { rows, grandBase, grandWht } = await pnd1kAnnual(tenantId, systemId, input);
  const header = ["ลำดับ", "ชื่อผู้มีเงินได้", "เลขประจำตัวผู้เสียภาษี", "ที่อยู่", "จำนวนเงินได้ทั้งปี", "ภาษีที่หักทั้งปี", "จำนวนครั้งที่จ่าย", "ยังไม่ออก 50 ทวิ"];
  const lines = rows.map((r) => [r.seq, r.recipientName, r.recipientTaxId ?? "", r.recipientAddress ?? "", bahtStr(r.base), bahtStr(r.whtAmount), r.count, r.uncertified].map(csvCell).join(","));
  const totalLine = ["", "รวม", "", "", bahtStr(grandBase), bahtStr(grandWht), "", ""].map(csvCell).join(",");
  return "﻿" + [header.map(csvCell).join(","), ...lines, totalLine].join("\n");
}

/** วันที่ไทย YYYY-MM-DD */
function dayKeyOf(d: Date): string {
  return new Date(d.getTime() + 7 * 3_600_000).toISOString().slice(0, 10);
}

// CSV ภาษีถูกหัก (เครดิต 1160) — สะสมทั้งปี/งวด สำหรับกระทบยอดเครดิตภาษี
export async function whtCreditsCsv(
  tenantId: string,
  systemId: string,
  opts?: { period?: string; year?: string },
): Promise<string> {
  const { rows, totalBase, totalWht } = await listWhtCredits(tenantId, systemId, opts);
  const header = [
    "วันที่จ่าย",
    "เอกสาร",
    "ผู้หักภาษี (ลูกค้า)",
    "เลขประจำตัวผู้เสียภาษี",
    "ฐานเงินได้",
    "อัตรา (%)",
    "ภาษีถูกหัก",
    "ได้รับ 50 ทวิ แล้ว",
    "วันที่ได้รับ",
  ];
  const lines = rows.map((r) =>
    [
      r.paidAt.toISOString().slice(0, 10),
      r.docNo ?? "",
      r.contactName,
      r.contactTaxId ?? "",
      r.base != null ? bahtStr(r.base) : "",
      r.whtRateBp != null ? (r.whtRateBp / 100).toFixed(2) : "",
      bahtStr(r.whtAmount),
      r.certReceivedAt ? "ได้รับแล้ว" : "ยังไม่ได้รับ",
      r.certReceivedAt ? dayKeyOf(r.certReceivedAt) : "",
    ]
      .map(csvCell)
      .join(","),
  );
  const totalLine = ["", "", "", "รวม", bahtStr(totalBase), "", bahtStr(totalWht), "", ""]
    .map(csvCell)
    .join(",");
  return "﻿" + [header.map(csvCell).join(","), ...lines, totalLine].join("\n");
}

// ─────────────────── ④ หน้ารายการ V2 (§10.5 · g11) ───────────────────
// รวม direction เดียว = ทั้ง PERSON+COMPANY ในตารางเดียว (ตรง g11 — คอลัมน์เดียวกัน ไม่แยกแบบ)
// ต่างจาก listWhtCredits/listWhtDeductions ("payment"-first, กรอง voidedAt:null) ตรงที่ตัวนี้เริ่มจาก
// AccountDocument WHT_CERT ตรง ๆ (เหมือน pnd()) → เห็นแถวที่ถูกยกเลิกด้วย (แท็บ "ยกเลิก" ต้องมีของจริงให้กรอง)

export type WhtCertStatusTab = "ALL" | "NORMAL" | "CANCELLED";

export type WhtCertRow = {
  id: string; // = certId (DocTable<T extends {id:string}> ต้องการชื่อนี้ — certId คงไว้เพื่ออ่านเข้าใจง่ายในโค้ดอื่น)
  certId: string;
  certNo: string | null;
  cancelled: boolean; // VOIDED หรือ CANCELLED
  paidAt: Date; // = issueDate ของ WHT_CERT (= payment.paidAt ตอนออก)
  /** WO B3: id ของผู้ติดต่อจริง (คู่กับ contactName/contactTaxId ที่แช่แข็งไว้ตอนออกใบ) */
  contactId: string | null;
  contactName: string;
  contactTaxId: string | null;
  legalType: AccountLegalType;
  /** ACC T3.4 ▸ แบบ ภ.ง.ด. จากตัวจับแบบ (ประเภทเงินได้ × ผู้รับ) · ใช้กับ direction IN เท่านั้น ◂ */
  form: PndFormNumber;
  /** ACC T3.5 ▸ ฝั่งถูกหัก: วันที่ได้รับ 50 ทวิ จากลูกค้า (null = ยังไม่ได้รับ) ◂ */
  certReceivedAt: Date | null;
  sourceDocId: string | null;
  sourceDocNo: string | null; // "อ้างอิงเอกสาร" (g11) — เอกสารต้นทาง (ใบแจ้งหนี้/บันทึกซื้อ ฯลฯ)
  sourceDocType: string | null; // ใช้ประกอบลิงก์ผ่าน editorDetailPath (ทำใน UI ไม่ทำใน wht.ts — คนละชั้น)
  incomeType: AccountWhtIncomeType | null;
  incomeLabel: string;
  base: number;
  whtRateBp: number | null;
  whtAmount: number;
  /** เฉพาะ direction IN — "53:2026-09" = ยื่นแล้วงวดนั้น · null = ยังไม่ยื่น */
  filedPeriodKey: string | null;
};

/** หน้ารายการ WHT V2 (ทั้ง 2 ขา) — ตัวกรอง: ช่วงวันที่ชำระ · แท็บสถานะ · ค้นหา · หน้า */
/**
 * WO 9.3: แปลงแถว WHT_CERT → WhtCertRow — สูตรเดียวใช้ทั้งทางที่ตัดหน้าที่ DB และทางที่มีคำค้น
 * (เดิมเขียน map ไว้ในตัวฟังก์ชัน — แยกออกมาเพื่อไม่ให้ 2 ทางคำนวณต่างกัน)
 */
function toWhtCertRow(
  c: {
    id: string;
    docNo: string | null;
    status: string;
    issueDate: Date;
    contactId: string | null;
    contactSnapshot: unknown;
    contact: { name: string; taxId: string | null; legalType: AccountLegalType; branchCode: string | null; taxIdCountry?: string | null; country?: string | null; legalEntityType?: string | null } | null;
    sourceDocId: string | null;
    whtIncomeType: AccountWhtIncomeType | null;
    subTotal: number;
    whtRateBp: number | null;
    whtAmount: number;
    whtFiledPeriodKey: string | null;
    whtCertReceivedAt?: Date | null;
  },
  sourceNoById: Map<string, string | null>,
  sourceTypeById: Map<string, string>,
): WhtCertRow {
  const snap = (c.contactSnapshot as Record<string, unknown> | null) ?? null;
  const legalType = (snap?.legalType as AccountLegalType) ?? c.contact?.legalType ?? "COMPANY";
  return {
    id: c.id,
    certId: c.id,
    certNo: c.docNo,
    cancelled: c.status === "VOIDED" || c.status === "CANCELLED",
    paidAt: c.issueDate,
    contactId: c.contactId,
    contactName: (snap?.name as string) ?? c.contact?.name ?? "—",
    contactTaxId: (snap?.taxId as string) ?? c.contact?.taxId ?? null,
    legalType,
    form: pndFormOfCert(c),
    certReceivedAt: c.whtCertReceivedAt ?? null,
    sourceDocId: c.sourceDocId,
    sourceDocNo: c.sourceDocId ? (sourceNoById.get(c.sourceDocId) ?? null) : null,
    sourceDocType: c.sourceDocId ? (sourceTypeById.get(c.sourceDocId) ?? null) : null,
    incomeType: c.whtIncomeType,
    incomeLabel: c.whtIncomeType ? WHT_INCOME_LABEL[c.whtIncomeType] : "—",
    base: c.subTotal,
    whtRateBp: c.whtRateBp,
    whtAmount: c.whtAmount,
    filedPeriodKey: c.whtFiledPeriodKey,
  };
}

export async function listWhtCertsV2(
  tenantId: string,
  systemId: string,
  input: {
    direction: AccountDocDirection; // IN = เราหักผู้ขาย (ต้องนำส่ง) · OUT = ลูกค้าหักเรา (เครดิตภาษี)
    from?: Date;
    to?: Date;
    status?: WhtCertStatusTab;
    q?: string;
    page?: number;
    pageSize?: number;
    /** ACC T3.5 ▸ ฝั่งถูกหัก: เฉพาะที่ยังไม่ได้รับ 50 ทวิ จากลูกค้า (ใบที่ยังมีผล) ◂ */
    owedOnly?: boolean;
  },
): Promise<{
  rows: WhtCertRow[];
  total: number;
  totalBase: number;
  totalWht: number;
  tabCounts: { ALL: number; NORMAL: number; CANCELLED: number };
}> {
  // 🔴 WO 9.3 (Part D "แบ่งหน้าที่ฝั่ง DB") — เดิมฟังก์ชันนี้ดึง **ทุกใบ 50 ทวิของระบบ** เข้าหน่วยความจำ
  //    (ไม่มี take) แล้วค่อย filter/slice ฝั่ง JS ⇒ ร้านที่ออก 50 ทวิหลักหมื่นใบจะโหลดหมื่นแถวทุกครั้ง
  //    ที่เปิดหน้า · ตอนนี้: ไม่มีคำค้น = ตัดหน้าที่ DB (นับ/รวมยอดด้วย groupBy+aggregate ทั้งชุด)
  //
  //    ⚠️ ยังเหลือทางเดิมไว้เมื่อ "มีคำค้น" เพราะคำค้นครอบ **เลขที่เอกสารต้นทาง** (`sourceDocId` เป็น
  //    scalar ไม่มี relation ในสคีมา ⇒ กรองใน SQL ไม่ได้) และชื่อผู้ติดต่อที่แช่แข็งใน JSON
  //    `contactSnapshot` ⇒ ถ้าตัดหน้าที่ DB ตอนมีคำค้น ผลลัพธ์จะเปลี่ยน (หาไม่เจอ) — ทางแก้จริงคือ
  //    denormalise `sourceDocNo`/`contactName` ลงคอลัมน์ (งานสคีมา → ยกไป 10.x)
  const baseWhere: Prisma.AccountDocumentWhereInput = {
    tenantId,
    systemId,
    docType: "WHT_CERT",
    direction: input.direction,
    status: input.owedOnly ? "ISSUED" : { in: ["ISSUED", "VOIDED", "CANCELLED"] },
    ...(input.owedOnly ? { whtCertReceivedAt: null } : {}),
    ...(input.from || input.to
      ? { issueDate: { ...(input.from ? { gte: input.from } : {}), ...(input.to ? { lt: input.to } : {}) } }
      : {}),
  };
  const qRaw = (input.q ?? "").trim();
  const pageSizeIn = input.pageSize ?? 20;
  const pageIn = Math.max(1, input.page ?? 1);

  if (qRaw.length === 0) {
    const statusTab = input.status ?? "ALL";
    const CANCELLED_STATES: AccountDocStatus[] = ["VOIDED", "CANCELLED"];
    const statusWhere: Prisma.AccountDocumentWhereInput =
      statusTab === "ALL"
        ? {}
        : statusTab === "NORMAL"
          ? { status: { notIn: CANCELLED_STATES } }
          : { status: { in: CANCELLED_STATES } };
    const where: Prisma.AccountDocumentWhereInput = { ...baseWhere, ...statusWhere };
    const [byStatus, agg, pageRows] = await Promise.all([
      prisma.accountDocument.groupBy({ by: ["status"], where: baseWhere, _count: { _all: true } }),
      prisma.accountDocument.aggregate({ where, _count: { _all: true }, _sum: { subTotal: true, whtAmount: true } }),
      prisma.accountDocument.findMany({
        where,
        include: { contact: { select: { name: true, taxId: true, legalType: true, branchCode: true, taxIdCountry: true, country: true, legalEntityType: true } } },
        orderBy: { issueDate: "desc" },
        skip: (pageIn - 1) * pageSizeIn,
        take: pageSizeIn,
      }),
    ]);
    const cancelledCount = byStatus
      .filter((g) => (CANCELLED_STATES as string[]).includes(g.status))
      .reduce((s, g) => s + (g._count?._all ?? 0), 0);
    const allCount = byStatus.reduce((s, g) => s + (g._count?._all ?? 0), 0);
    const srcIds = pageRows.map((c) => c.sourceDocId).filter((x): x is string => !!x);
    const srcRows = srcIds.length
      ? await prisma.accountDocument.findMany({
          where: { systemId, id: { in: srcIds } },
          select: { id: true, docNo: true, docType: true },
        })
      : [];
    const srcNo = new Map(srcRows.map((s) => [s.id, s.docNo]));
    const srcType = new Map(srcRows.map((s) => [s.id, s.docType as string]));
    return {
      rows: pageRows.map((c) => toWhtCertRow(c, srcNo, srcType)),
      total: agg._count?._all ?? 0,
      totalBase: agg._sum?.subTotal ?? 0,
      totalWht: agg._sum?.whtAmount ?? 0,
      tabCounts: { ALL: allCount, NORMAL: allCount - cancelledCount, CANCELLED: cancelledCount },
    };
  }

  const certs = await prisma.accountDocument.findMany({
    where: baseWhere,
    include: { contact: { select: { name: true, taxId: true, legalType: true, branchCode: true, taxIdCountry: true, country: true, legalEntityType: true } } },
    orderBy: { issueDate: "desc" },
  });

  const sourceIds = certs.map((c) => c.sourceDocId).filter((x): x is string => !!x);
  const sources = sourceIds.length
    ? await prisma.accountDocument.findMany({ where: { systemId, id: { in: sourceIds } }, select: { id: true, docNo: true, docType: true } })
    : [];
  const sourceNoById = new Map(sources.map((s) => [s.id, s.docNo]));
  const sourceTypeById = new Map(sources.map((s) => [s.id, s.docType as string]));

  const q = qRaw.toLowerCase();
  const allRows: WhtCertRow[] = certs
    .map((c) => toWhtCertRow(c, sourceNoById, sourceTypeById))
    .filter((r) =>
      q.length === 0
        ? true
        : r.contactName.toLowerCase().includes(q) ||
          (r.certNo ?? "").toLowerCase().includes(q) ||
          (r.sourceDocNo ?? "").toLowerCase().includes(q),
    );

  const tabCounts = {
    ALL: allRows.length,
    NORMAL: allRows.filter((r) => !r.cancelled).length,
    CANCELLED: allRows.filter((r) => r.cancelled).length,
  };

  const status = input.status ?? "ALL";
  const filtered = allRows.filter((r) => (status === "ALL" ? true : status === "NORMAL" ? !r.cancelled : r.cancelled));
  const totalBase = filtered.reduce((s, r) => s + r.base, 0);
  const totalWht = filtered.reduce((s, r) => s + r.whtAmount, 0);

  const pageSize = input.pageSize ?? 20;
  const page = Math.max(1, input.page ?? 1);
  const rows = filtered.slice((page - 1) * pageSize, page * pageSize);

  return { rows, total: filtered.length, totalBase, totalWht, tabCounts };
}

/** เครดิตภาษีถูกหักสะสมปีนี้ (Σ WHT_CERT direction OUT, ISSUED, ปีนี้) — ไทล์บนหน้า WHT ทั้ง 2 ขา (g11) */
export async function whtCreditYearTotal(tenantId: string, systemId: string, year: number): Promise<number> {
  const gte = new Date(Date.UTC(year, 0, 1, -7));
  const lt = new Date(Date.UTC(year + 1, 0, 1, -7));
  const agg = await prisma.accountDocument.aggregate({
    where: { tenantId, systemId, docType: "WHT_CERT", direction: "OUT", status: "ISSUED", issueDate: { gte, lt } },
    _sum: { whtAmount: true },
  });
  return agg._sum.whtAmount ?? 0;
}

/**
 * ทำเครื่องหมายนำส่งแล้ว (§10.5 "(งวด)") — คำนวณผลรวมสดจาก `pnd()` เสมอแล้ว upsert (ไม่ increment)
 * ⇒ idempotent ต่อ (systemId, form, periodKey): เรียกซ้ำได้ผลเดิมเป๊ะ ไม่นับซ้ำ
 * stamp `whtFiledPeriodKey = "<form>:<periodKey>"` เฉพาะ cert ที่ยังไม่ stamp (cert เก่าที่ stamp ไปแล้วข้ามเงียบ)
 */
/**
 * audit 1214 B2 (R4 S4-M7 · R3 กลาง 4) ▸ ส่วนเงินเดือนของ ภ.ง.ด.1 เดือนหนึ่ง — จากระบบ HR ที่เชื่อมกับสมุดนี้ (AccountSystemLink HR · ทุกตัวที่ไม่เก็บ)
 *   ตัวเลขคิดที่ HR (`hr.payrollPnd1Part`: รอบที่จ่ายจริงแล้ว ตามวันจ่ายจริง) · ส่วนของบัญชี = 40(1) ที่จ่ายผ่านเอกสารรายจ่าย/50 ทวิ (`pnd` แบบ 1)
 *   จอ ภ.ง.ด.1 ของทั้งสองระบบแสดงยอดรวม + สองส่วนติดป้าย · `markFiled` แบบ 1 บันทึกยอดรวม · กฎ: CWT §8 §15 (ยื่นแบบเดียวต่อเดือนที่จ่าย — รวมทุกการจ่ายเงินได้ 40(1))
 *   HR ใช้ไม่ได้/ไม่ได้เชื่อม = ส่วนเงินเดือน 0 พร้อมรายชื่อระบบที่อ่านไม่สำเร็จ (ไม่เงียบ)
 */
export async function pnd1PayrollPart(tenantId: string, systemId: string, period: string): Promise<{ incomeSatang: number; taxSatang: number; lineCount: number; hrSystems: { id: string; name: string }[]; failed: string[]; notFinal: string[] }> {
  const links = await prisma.accountSystemLink.findMany({ where: { tenantId, systemId, linkedKind: "HR", archivedAt: null }, select: { linkedId: true } });
  const out = { incomeSatang: 0, taxSatang: 0, lineCount: 0, hrSystems: [] as { id: string; name: string }[], failed: [] as string[], notFinal: [] as string[] };
  if (!links.length) return out;
  const syss = await prisma.appSystem.findMany({ where: { tenantId, id: { in: links.map((l) => l.linkedId) }, type: "HR" }, select: { id: true, name: true } });
  const hr = await import("@/lib/modules/hr");
  for (const sys of syss) {
    out.hrSystems.push({ id: sys.id, name: sys.name });
    try {
      const r = await hr.payrollPnd1Part({ tenantId, systemId: sys.id }, period);
      out.incomeSatang += r.incomeSatang;
      out.taxSatang += r.taxSatang;
      out.lineCount += r.lineCount;
      out.notFinal.push(...r.notFinal);
    } catch {
      out.failed.push(sys.name);
    }
  }
  return out;
}

/** audit 1214 B2 (R4 S4-M7) ▸ ส่วน 40(1) ที่จ่ายผ่านเอกสาร/50 ทวิ ของ ภ.ง.ด.1 ในสมุดที่เชื่อมกับระบบ HR หนึ่ง — ให้จอแบบยื่นของ HR แสดงคู่กับส่วนเงินเดือน */
export async function pnd1DocumentPartForHr(tenantId: string, hrSystemId: string, period: string): Promise<{ books: { systemId: string; name: string; baseSatang: number; taxSatang: number; rows: number; filed: boolean }[] }> {
  const links = await prisma.accountSystemLink.findMany({ where: { tenantId, linkedKind: "HR", linkedId: hrSystemId, archivedAt: null }, select: { systemId: true } });
  const books: { systemId: string; name: string; baseSatang: number; taxSatang: number; rows: number; filed: boolean }[] = [];
  for (const l of links) {
    const sys = await prisma.appSystem.findFirst({ where: { tenantId, id: l.systemId, type: "ACCOUNT" }, select: { id: true, name: true } });
    if (!sys) continue;
    const r = await pnd(tenantId, sys.id, { type: 1, period });
    const f = await prisma.accountWhtFiling.findFirst({ where: { systemId: sys.id, form: 1, periodKey: period, unmarkedAt: null }, select: { id: true } });
    books.push({ systemId: sys.id, name: sys.name, baseSatang: r.grandBase, taxSatang: r.grandWht, rows: r.rows.length, filed: !!f });
  }
  return { books };
}

/** audit 1214 B2 ▸ ยอดที่ใช้ยื่น/เทียบหลังยื่นของแบบหนึ่ง — แบบ 1 = ส่วนเอกสาร + ส่วนเงินเดือน (HR) · แบบอื่น = รายงานเดิม */
export async function pndFilingTotals(tenantId: string, systemId: string, form: PndFormNumber, period: string): Promise<{ grandBase: number; grandWht: number; rowCount: number }> {
  const r = await pnd(tenantId, systemId, { type: form, period });
  if (form !== 1) return { grandBase: r.grandBase, grandWht: r.grandWht, rowCount: r.rows.length };
  const p = await pnd1PayrollPart(tenantId, systemId, period);
  return { grandBase: r.grandBase + p.incomeSatang, grandWht: r.grandWht + p.taxSatang, rowCount: r.rows.length + p.lineCount };
}

export async function markFiled(
  tenantId: string,
  systemId: string,
  input: { form: PndFormNumber; periodKey: string; filedById?: string | null; note?: string | null },
): Promise<{ ok: true; certCount: number; totalBaseSatang: number; totalTaxSatang: number } | { ok: false; reason: string }> {
  try {
    const report0 = await pnd(tenantId, systemId, { type: input.form, period: input.periodKey });
    // audit 1214 B2 (R4 S4-M7) ▸ แบบ 1 = ยอดรวมของสองส่วน (40(1) ผ่านเอกสาร + เงินเดือนจาก HR ตามวันจ่ายจริง) — certCount = แถวของบัญชี + จำนวนคนในส่วนเงินเดือน ◂
    const pay = input.form === 1 ? await pnd1PayrollPart(tenantId, systemId, input.periodKey) : null;
    if (pay && pay.failed.length) return { ok: false, reason: `อ่านยอดเงินเดือนจากระบบ ${pay.failed.join(", ")} ไม่สำเร็จ — ยังทำเครื่องหมายยื่น ภ.ง.ด.1 ไม่ได้ (ยอดจะขาดส่วนเงินเดือน)` };
    const report = pay ? { ...report0, grandBase: report0.grandBase + pay.incomeSatang, grandWht: report0.grandWht + pay.taxSatang } : report0;
    const lineCount = report0.rows.length + (pay?.lineCount ?? 0);
    if (lineCount === 0) return { ok: false, reason: "ไม่มี 50 ทวิ ที่ต้องนำส่งในงวดนี้" };
    const key = `${input.form}:${input.periodKey}`;
    await prisma.$transaction(async (tx) => {
      // ACC T1.7 ▸ ทำซ้ำ/ทำใหม่หลังยกเลิก = ใช้แถวเดิม · ภาพเดิมเก็บใน AuditLog ◂
      // audit 1214 R2 กลาง 16 ▸ ล็อกแถวยื่น (ถ้ามี) แล้วอ่านใหม่ — งวดที่ทำเครื่องหมายยื่นแล้วและยังมีผล = ปฏิเสธ (เดิมทับวันที่ยื่น + ยอด
      //   ⇒ ผลต่างหลังยื่นหายไป) · กติกาเดียวกับ ภ.พ.30 (pp30-filing.ts) — ยื่นผิดให้ยื่นเพิ่มเติม · ยกเลิกเครื่องหมายแล้ว = ทำใหม่ได้ (แถวเดิม) ◂
      await tx.$queryRaw`SELECT "id" FROM "AccountWhtFiling" WHERE "systemId" = ${systemId} AND "form" = ${input.form} AND "periodKey" = ${input.periodKey} FOR UPDATE`;
      const prev = await tx.accountWhtFiling.findFirst({ where: { systemId, form: input.form, periodKey: input.periodKey } });
      if (prev && !prev.unmarkedAt) {
        // กดซ้ำด้วยยอดเดิม = ผลเดิม (idempotent ไม่เขียนอะไร · ประทับ 50 ทวิ ที่ยังไม่ประทับด้านล่างยังทำ) · ยอดเปลี่ยนหลังยื่น = ปฏิเสธ ไม่ทับวันที่/ยอดที่ยื่น
        if (prev.totalTaxSatang !== report.grandWht || prev.totalBaseSatang !== report.grandBase || prev.certCount !== lineCount)
          throw new Error(`ภ.ง.ด.${input.form} งวด ${input.periodKey} ทำเครื่องหมายนำส่งไปแล้ว และยอดเปลี่ยนหลังยื่น — บันทึกเป็นแบบยื่นเพิ่มเติมแทน (ไม่ทับวันที่/ยอดที่ยื่น)`);
        await tx.accountDocument.updateMany({
          where: { systemId, docType: "WHT_CERT", id: { in: report.rows.map((r) => r.certId).filter((x): x is string => !!x) }, whtFiledPeriodKey: null },
          data: { whtFiledPeriodKey: key },
        });
        return;
      }
      const saved = await tx.accountWhtFiling.upsert({
        where: { systemId_form_periodKey: { systemId, form: input.form, periodKey: input.periodKey } },
        create: {
          tenantId,
          systemId,
          form: input.form,
          periodKey: input.periodKey,
          filedById: input.filedById ?? null,
          totalBaseSatang: report.grandBase,
          totalTaxSatang: report.grandWht,
          certCount: lineCount,
          note: input.note ?? null,
        },
        update: {
          filedAt: new Date(),
          filedById: input.filedById ?? null,
          totalBaseSatang: report.grandBase,
          totalTaxSatang: report.grandWht,
          certCount: lineCount,
          note: input.note ?? null,
          unmarkedAt: null,
          unmarkedById: null,
          unmarkReason: null,
        },
        select: { id: true },
      });
      await tx.auditLog.create({
        data: {
          tenantId,
          actorType: "USER",
          actorId: input.filedById ?? null,
          action: prev ? FILING_AUDIT.whtRefile : FILING_AUDIT.whtMark,
          targetType: "AccountWhtFiling",
          targetId: saved.id,
          before: prev ? (filingSnapshot(prev) as object) : undefined,
          after: { periodKey: input.periodKey, form: input.form, totalBaseSatang: report.grandBase, totalTaxSatang: report.grandWht, certCount: lineCount, ...(pay ? { payrollPart: { incomeSatang: pay.incomeSatang, taxSatang: pay.taxSatang, lineCount: pay.lineCount, hrSystemIds: pay.hrSystems.map((h) => h.id) }, documentPart: { baseSatang: report0.grandBase, taxSatang: report0.grandWht, rows: report0.rows.length } } : {}), certIds: report.rows.map((r) => r.certId).filter(Boolean), uncertifiedPaymentIds: report.rows.filter((r) => !r.certId).map((r) => r.paymentId) } as object,
        },
      });
      await tx.accountDocument.updateMany({
        where: { systemId, docType: "WHT_CERT", id: { in: report.rows.map((r) => r.certId).filter((x): x is string => !!x) }, whtFiledPeriodKey: null },
        data: { whtFiledPeriodKey: key },
      });
    });
    return { ok: true, certCount: lineCount, totalBaseSatang: report.grandBase, totalTaxSatang: report.grandWht };
  } catch (e) {
    return { ok: false, reason: safeReason(e, "ทำเครื่องหมายนำส่งแล้วไม่สำเร็จ") };
  }
}

/**
 * ยกเลิกเครื่องหมายนำส่งแล้ว (สิทธิ์ระดับเจ้าของ — `account.wht.unmark` ตรวจที่ actions.ts)
 * ACC T1.7 ▸ ไม่ลบแถว: ตั้ง unmarkedAt/โดยใคร/เหตุผล · ล้างตราประทับ 50 ทวิ (สถานะปัจจุบัน) · รายชื่อ 50 ทวิ ที่เคยประทับเก็บในภาพ AuditLog ◂
 */
export async function unmarkFiled(
  tenantId: string,
  systemId: string,
  input: { form: PndFormNumber; periodKey: string; userId?: string | null; reason?: string | null; actorType?: "USER" | "PLATFORM_USER" | "SYSTEM" | "API_KEY" },
): Promise<{ ok: true } | { ok: false; reason: string }> {
  const key = `${input.form}:${input.periodKey}`;
  const reason = (input.reason ?? "").trim().slice(0, 500) || null;
  try {
    await prisma.$transaction(async (tx) => {
      const filing = await tx.accountWhtFiling.findFirst({
        where: { tenantId, systemId, form: input.form, periodKey: input.periodKey, unmarkedAt: null },
      });
      if (!filing) throw new Error("งวดนี้ยังไม่ได้ทำเครื่องหมายนำส่ง");
      const stamped = await tx.accountDocument.findMany({ where: { systemId, docType: "WHT_CERT", whtFiledPeriodKey: key }, select: { id: true } });
      await tx.accountDocument.updateMany({
        where: { systemId, docType: "WHT_CERT", whtFiledPeriodKey: key },
        data: { whtFiledPeriodKey: null },
      });
      const at = new Date();
      await tx.accountWhtFiling.update({ where: { id: filing.id }, data: { unmarkedAt: at, unmarkedById: input.userId ?? null, unmarkReason: reason } });
      await tx.auditLog.create({
        data: {
          tenantId,
          actorType: input.actorType ?? "USER",
          actorId: input.userId ?? null,
          action: FILING_AUDIT.whtUnmark,
          targetType: "AccountWhtFiling",
          targetId: filing.id,
          before: { ...filingSnapshot(filing), certIds: stamped.map((c) => c.id) } as object,
          after: { periodKey: input.periodKey, form: input.form, reason, unmarkedAt: at.toISOString() } as object,
        },
      });
    });
    return { ok: true };
  } catch (e) {
    return { ok: false, reason: safeReason(e, "ยกเลิกเครื่องหมายนำส่งไม่สำเร็จ") };
  }
}

/** งวดที่ทำเครื่องหมายนำส่งแล้วทั้งหมดของระบบ — ใช้เช็คสถานะในหน้ารายการ/modal (ไม่ query ทีละ cert) */
export function listWhtFilings(tenantId: string, systemId: string) {
  return prisma.accountWhtFiling.findMany({ where: { tenantId, systemId, unmarkedAt: null }, orderBy: [{ periodKey: "desc" }, { form: "asc" }] });
}

const PERIOD_LABEL_TH = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];
export function periodKeyLabel(periodKey: string): string {
  const [y, m] = periodKey.split("-").map((x) => parseInt(x, 10));
  return `${PERIOD_LABEL_TH[m - 1] ?? periodKey} ${y}`;
}

/** เดือนย่อไม่มีปี "ก.ย." — ใช้กับชิป "ยื่นแล้ว …" ในตาราง (g11: "ยื่นแล้ว ก.ย." ไม่มีปี ต่างจาก modal ที่มีปี) */
export function periodKeyMonthShort(periodKey: string): string {
  const m = parseInt(periodKey.split("-")[1] ?? "", 10);
  return PERIOD_LABEL_TH[m - 1] ?? periodKey;
}

/**
 * ตรวจแถวที่ผู้ใช้เลือกไว้ (จาก bulk bar g11) ก่อนเปิด modal "ทำเครื่องหมายนำส่งแล้ว" —
 * ต้องอยู่แบบ (ภ.ง.ด.3/53) และงวด (เดือนที่ออก) เดียวกันทั้งหมด ไม่งั้น markFiled ไม่รู้จะยื่นงวดไหน
 */
export async function validateMarkFiledSelection(
  tenantId: string,
  systemId: string,
  certIds: string[],
): Promise<
  | { ok: true; form: PndFormNumber; periodKey: string; periodLabel: string; certCount: number; totalBaseSatang: number; totalTaxSatang: number; alreadyFiled: boolean }
  | { ok: false; reason: string }
> {
  if (certIds.length === 0) return { ok: false, reason: "ยังไม่ได้เลือกรายการ" };
  const certs = await prisma.accountDocument.findMany({
    where: { tenantId, systemId, docType: "WHT_CERT", direction: "IN", id: { in: certIds } },
    include: { contact: { select: { legalType: true, taxIdCountry: true, country: true, legalEntityType: true } } },
  });
  if (certs.length === 0) return { ok: false, reason: "ไม่พบรายการที่เลือก" };
  // ACC T3.4 ▸ แบบจากตัวจับแบบ (1/2/3/53/54) · เดือนตามเวลาไทย (เดิม UTC — ใบที่จ่ายช่วง 00:00–06:59 วันที่ 1 ตกเดือนก่อน) ◂
  const forms = new Set(certs.map((c) => pndFormOfCert(c)));
  const periods = new Set(certs.map((c) => dayKeyOf(c.issueDate).slice(0, 7)));
  if (forms.size > 1) return { ok: false, reason: "เลือกรายการที่เป็นแบบ ภ.ง.ด. เดียวกันเท่านั้น (แต่ละแบบยื่นแยกกัน)" };
  if (periods.size > 1) return { ok: false, reason: "เลือกรายการในงวด (เดือน) เดียวกันเท่านั้น" };
  const form = [...forms][0] as PndFormNumber;
  const periodKey = [...periods][0];
  const report = await pnd(tenantId, systemId, { type: form, period: periodKey });
  const existing = await prisma.accountWhtFiling.findFirst({ where: { tenantId, systemId, form, periodKey, unmarkedAt: null } });
  return {
    ok: true,
    form,
    periodKey,
    periodLabel: `ภ.ง.ด.${form} · ${periodKeyLabel(periodKey)}`,
    certCount: report.rows.length,
    totalBaseSatang: report.grandBase,
    totalTaxSatang: report.grandWht,
    alreadyFiled: !!existing,
  };
}
