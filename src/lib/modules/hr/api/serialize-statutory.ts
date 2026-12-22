// serialize-statutory.ts — คำตอบของ op ไฟล์โอน/แบบยื่น/หนังสือรับรอง (ใบ HRAPI-9) — ทีละช่อง ไม่กระจายแถว
//   ไม่มีเลขบัญชี เลขผู้เสียภาษี เลขบัตร หรือชื่อไฟล์ (ชื่อไฟล์แบบยื่นมีเลข 13 หลัก) · ยกเว้น `serializeFile` = เนื้อไฟล์ที่ผู้เรียกขอดาวน์โหลดโดยตรง (REST · hr.files.read)
import { createHash } from "node:crypto";
import type { BankPresetDto, BankProfileDto, GenerateOk as BankOk } from "../bank-files/service";
import type { BulkOk, CertRowDto, GenerateOk as FilingOk } from "../filings/service";

export const serializeBankMade = (r: BankOk) => ({ fileId: r.fileId, itemCount: r.itemCount, totalSatang: r.totalSatang, leftOut: r.notIncluded.length });
export const serializeFilingMade = (r: FilingOk) => ({ fileId: r.fileId, lineCount: r.lineCount, totalSatang: r.totalSatang, taxSatang: r.taxSatang, leftOut: r.notIncluded.length });

/** ออกทั้งชุด: `complete` = เดินจนครบรายชื่อ (ไม่ได้แปลว่าทุกคนได้ใบ — ดู `skipped`) */
export const serializeBulk = (r: BulkOk) => ({
  complete: !r.stopped,
  issued: r.issued.map((x) => ({ employeeId: x.employeeId, certId: x.certId, docNo: x.docNo })),
  skipped: r.skipped.map((x) => ({ employeeId: x.employeeId, cause: x.cause, missingFields: [...x.fields] })),
  hasUnpaidRun: [...r.notPaid],
  notIssued: [...(r.notIssued ?? [])],
  ...(r.stopped ? { stopped: { code: r.stopped.code, message: r.stopped.reason } } : {}),
});

export const serializeTaxCertRow = (r: CertRowDto, voidedAt: Date | null) => ({
  certId: r.id,
  employeeId: r.employeeId,
  taxYear: r.taxYear,
  kind: r.kind,
  status: r.voided ? "VOIDED" : "VALID",
  outdated: r.stale,
  issuedAt: r.issuedAt,
  voidedAt: voidedAt?.toISOString() ?? null,
});

export const serializePreset = (p: BankPresetDto) => ({
  presetId: p.id,
  name: p.name,
  kind: p.kind,
  columns: p.columns.map(([field, header]) => (field.startsWith("const:") ? { field: "const", value: field.slice(6), header } : { field, header })),
  includeHeader: p.includeHeader,
  includeSummary: p.includeSummary,
  amountStyle: p.amountStyle,
  dateStyle: p.dateStyle,
  encoding: p.encoding,
});
export const serializeBankSettings = (p: BankProfileDto | null, presets: readonly BankPresetDto[]) => ({
  payerAccountSet: p !== null,
  formatsEnabled: [...(p?.formatsEnabled ?? [])],
  builtInPresets: ["GENERIC", "KTB_BUSINESS"],
  presets: presets.map(serializePreset),
});

/** ความเป็นปัจจุบันของไฟล์/ใบที่ดาวน์โหลด (N12 N14) — ช่องที่ไม่เกี่ยวกับชนิดนั้นไม่ส่ง */
export type FileFlags = { latest?: boolean; outdated?: boolean };
export const serializeFile = (fileName: string, contentType: string, bytes: Uint8Array, flags: FileFlags) => ({
  filename: fileName.replace(/[^A-Za-z0-9_.-]/g, "_"),
  contentType,
  contentBase64: Buffer.from(bytes).toString("base64"),
  sha256: createHash("sha256").update(bytes).digest("hex"),
  bytes: bytes.length,
  ...(flags.latest === undefined ? {} : { latest: flags.latest }),
  ...(flags.outdated === undefined ? {} : { outdated: flags.outdated }),
});
