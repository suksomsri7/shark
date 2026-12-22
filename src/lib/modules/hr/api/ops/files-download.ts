// ops/files-download.ts — ดาวน์โหลดไฟล์ที่สร้าง/ออกไว้แล้ว (ใบ HRAPI-9 · B6 F8 F9 C5) — REST ด้วยคีย์ที่ถือ hr.files.read เท่านั้น
//   ไม่มีเครื่องมือ (ผู้ช่วย/MCP/คน เรียกไม่ได้ — คนดาวน์โหลดที่หน้าจอ) · บริการตัวเดียวกับปุ่มดาวน์โหลด: หมดอายุ/ข้อมูลเปลี่ยน/ถูกยกเลิก = ไม่ส่งไฟล์
//   🔴 เนื้อไฟล์มีเลขบัญชี/เลขบัตร — ออกในช่อง contentBase64 ของคำตอบเท่านั้น · ประวัติ = ชนิด + id + คีย์ · dispatch.ts ใส่ Cache-Control: no-store ให้ทุก op ของ scope นี้
import { z } from "zod";
import { tenantDb } from "@/lib/core/db";
import { ApiError, nothingWritten } from "@/lib/api/respond";
import { auditPayRead, hrOpViewer } from "../actor";
import type { HrViewer } from "../access";
import { RESULT_CODE_HINT } from "../http-errors";
import { defineHrOp, type HrApiOp } from "../op";
import { ctxOf } from "../read-scope";
import { serializeFile, type FileFlags } from "../serialize-statutory";
import { assertDone, STATUTORY_TEST } from "../statutory-card";
import { downloadBankFile } from "../../bank-files/service";

/** ไฟล์ดิบสูงสุดที่ส่งในคำตอบ JSON (base64 โต 4/3 — โฮสต์จำกัดคำตอบประมาณ 4.5 MB) */
export const FILE_MAX_BYTES = 3_000_000;
export function assertFileSize(bytes: number): void {
  if (bytes > FILE_MAX_BYTES)
    throw nothingWritten(new ApiError(422, "unprocessable", `ไฟล์นี้ใหญ่เกินกว่าจะส่งผ่าน API ได้ (เกิน ${FILE_MAX_BYTES / 1_000_000} MB) — ดาวน์โหลดที่หน้าเงินเดือน`, `The file is larger than ${FILE_MAX_BYTES} bytes and cannot be sent over the API. Download it on the payroll screen.`, `${RESULT_CODE_HINT}FILE_TOO_LARGE`));
}

type Ctx = { tenantId: string; systemId: string };
type Got = { ok: true; fileName: string; contentType: string; bytes: Uint8Array } | { ok: false; code: string; reason: string };
type Def = { id: string; path: string; param: "fileId" | "certId"; label: string; what: string; says: string; target: string; get: (ctx: Ctx, v: HrViewer, id: string) => Promise<Got>; size?: (ctx: Ctx, id: string) => Promise<number | undefined>; flags: (ctx: Ctx, v: HrViewer, id: string) => Promise<FileFlags> };
/** มีไฟล์ใหม่กว่าของเรื่องเดียวกันไหม (N14: สร้างซ้ำได้ไม่มีรุ่น — ผู้หยิบไฟล์ต้องรู้ว่าไม่ใช่ใบล่าสุด) */
const noNewer = async (n: Promise<number> | undefined): Promise<FileFlags> => ({ latest: (await n) === 0 });

const download = (d: Def): HrApiOp =>
  defineHrOp({
    id: d.id,
    method: "GET",
    path: d.path,
    kind: "read",
    rate: "report",
    action: "hr.files.read",
    summary: `Download ${d.what} as { filename, contentType, contentBase64, sha256, bytes, ${d.says} }. sha256 checks this transfer only (a PDF is drawn again each time, so its sha256 differs between downloads). The content is personal data (names with bank accounts, national ids or pay): store it safely. Files over 3 MB answer 422. Every download is audited and counted like the button on the screen.`,
    label: d.label,
    test: STATUTORY_TEST,
    input: z.object({}).strict(),
    hr: { channel: "rest", exposes: ["filename", "contentType", "contentBase64", "sha256", "bytes"] },
    async handler({ actor, params }) {
      const ctx = ctxOf(actor);
      const id = params[d.param] ?? "";
      assertFileSize((await d.size?.(ctx, id)) ?? 0); // รู้ขนาดก่อน = ไม่นับดาวน์โหลด
      const viewer = await hrOpViewer(actor);
      const r = await d.get(ctx, viewer, id);
      assertDone(r);
      assertFileSize(r.bytes.length);
      await auditPayRead(actor, "hr.api.file.download", d.target, id, { opId: d.id, keyId: actor.keyId ?? null, bytes: r.bytes.length });
      return serializeFile(r.fileName, r.contentType, r.bytes, await d.flags(ctx, viewer, id));
    },
  });

export const FILE_DOWNLOAD_OPS: HrApiOp[] = [
  download({
    id: "bankFiles.download", path: "/payroll/bank-files/{fileId}/content", param: "fileId", label: "ดาวน์โหลดไฟล์โอนเงินเดือน", target: "HrBankFile",
    what: "a bank transfer file already made (fileId from bankFiles.list). 409 with hint code=EXPIRED after 7 days, code=CHANGED when the run or a bank account changed since, code=STATUS when the run was reversed, code=FORMAT_OFF when the owner turned the format off: make a new file. This does not mark the run paid",
    says: "latest (false = a newer file of the same payroll run exists: do not send both to the bank)",
    get: (ctx, v, fileId) => downloadBankFile(ctx, v, { fileId }),
    flags: async (ctx, _v, id) => {
      const f = await tenantDb(ctx).hrBankFile.findFirst({ where: { id }, select: { runId: true, createdAt: true } });
      return noNewer(f ? tenantDb(ctx).hrBankFile.count({ where: { runId: f.runId, createdAt: { gt: f.createdAt } } }) : undefined);
    },
    size: async (ctx, id) => (await tenantDb(ctx).hrBankFile.findFirst({ where: { id }, select: { byteLength: true } }))?.byteLength,
  }),
  download({
    id: "filings.download", path: "/payroll/filings/{fileId}/content", param: "fileId", label: "ดาวน์โหลดไฟล์แบบยื่น", target: "HrFilingFile",
    what: "a statutory filing file already made: PND1, PND1A or SSO110 (fileId from filings.list). 409 with hint code=EXPIRED after 7 days, code=CHANGED when the figures or details changed since: make a new file",
    says: "latest (false = a newer file of the same form and period exists)",
    get: async (ctx, v, fileId) => (await import("../../filings/service")).downloadFiling(ctx, v, { fileId }),
    flags: async (ctx, _v, id) => {
      const f = await tenantDb(ctx).hrFilingFile.findFirst({ where: { id }, select: { kind: true, period: true, runId: true, createdAt: true } });
      return noNewer(f ? tenantDb(ctx).hrFilingFile.count({ where: { kind: f.kind, period: f.period, runId: f.runId, createdAt: { gt: f.createdAt } } }) : undefined);
    },
    size: async (ctx, id) => (await tenantDb(ctx).hrFilingFile.findFirst({ where: { id }, select: { byteLength: true } }))?.byteLength,
  }),
  download({
    id: "taxCerts.download", path: "/payroll/tax-certs/{certId}/pdf", param: "certId", label: "ดาวน์โหลดหนังสือรับรองการหักภาษี (50 ทวิ)", target: "HrTaxCertificate",
    what: "the PDF of an issued 50 Tawi certificate (certId from taxCerts.list). A voided certificate answers 409 with hint code=VOIDED",
    says: "outdated (true = the pay figures of that year changed after it was issued: void it and issue a new one)",
    get: async (ctx, v, certId) => (await import("../../filings/service")).downloadTaxCertificate(ctx, v, { certId }),
    flags: async (ctx, v, certId) => ({ outdated: await (await import("../../filings/service")).taxCertOutdated(ctx, v, certId) }),
  }),
  download({
    id: "salaryCerts.download", path: "/payroll/salary-certs/{certId}/pdf", param: "certId", label: "ดาวน์โหลดหนังสือรับรองเงินเดือน", target: "HrSalaryCertificate",
    what: "the PDF of an issued salary certificate (certId from salaryCerts.list). A voided certificate answers 409 with hint code=VOIDED",
    says: "latest (false = a newer certificate for the same purpose exists), outdated (true = the payroll run it was based on was reversed)",
    get: async (ctx, v, certId) => (await import("../../payslip")).downloadSalaryCertificate(ctx, v, { certId }),
    flags: async (ctx, v, certId) => (await import("../../payslip")).salaryCertFlags(ctx, v, certId),
  }),
];
